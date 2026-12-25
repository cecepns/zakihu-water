require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'zakihu_water_super_secret_key_2026';
const UPLOAD_DIR = path.join(__dirname, process.env.UPLOAD_DIR || 'uploads-zakihu-water');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOAD_DIR));

// MySQL Connection Pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'zakihu_water',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
});

// Multer Secure Upload Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Hanya file gambar yang diperbolehkan'));
    }
  },
});

// Helpers
const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
};

const haversineDistanceMeters = (lat1, lon1, lat2, lon2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
};

const logActivity = async ({ userId, userName, action, module, targetId = null, description, oldValue = null, newValue = null, ip = null }) => {
  try {
    await pool.query(
      `INSERT INTO activity_logs (user_id, user_name, action, module, target_id, description, old_value, new_value, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId || null,
        userName || 'System',
        action,
        module,
        targetId,
        description,
        oldValue ? JSON.stringify(oldValue) : null,
        newValue ? JSON.stringify(newValue) : null,
        ip || null,
      ]
    );
  } catch (err) {
    console.error('Activity log error:', err.message);
  }
};

// Auth Middlewares
const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ success: false, message: 'Token autentikasi tidak ditemukan' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Sesi telah berakhir, silakan login ulang' });
  }
};

const requireOwner = (req, res, next) => {
  if (req.user?.role !== 'owner') {
    return res.status(403).json({ success: false, message: 'Akses khusus Pemilik / Admin' });
  }
  next();
};

// Health Check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ success: true, status: 'online', database: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ success: false, status: 'error', message: err.message });
  }
});

// ==========================================
// 1. AUTHENTICATION
// ==========================================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username dan password wajib diisi' });
    }
    const [rows] = await pool.query(
      'SELECT id, name, username, email, phone, password_hash, role, position, is_active FROM users WHERE username = ? LIMIT 1',
      [String(username).trim()]
    );
    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ success: false, message: 'Username tidak ditemukan atau akun nonaktif' });
    }
    const valid = await bcrypt.compare(String(password), user.password_hash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Password salah' });
    }
    const token = jwt.sign(
      { id: user.id, name: user.name, username: user.username, role: user.role, position: user.position },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    await logActivity({
      userId: user.id,
      userName: user.name,
      action: 'LOGIN',
      module: 'auth',
      description: `${user.name} (${user.role}) masuk ke aplikasi`,
      ip: req.ip,
    });
    const { password_hash, ...safeUser } = user;
    res.json({ success: true, data: { token, user: safeUser } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/auth/profile', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, username, email, phone, role, position, is_active, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 2. DASHBOARD & SETTINGS
// ==========================================
app.get('/api/dashboard', authenticate, async (req, res) => {
  try {
    const [[salesToday]] = await pool.query(
      `SELECT COALESCE(SUM(quantity), 0) AS gallons_today,
              COALESCE(SUM(total_amount), 0) AS revenue_today,
              COUNT(*) AS transactions_today
       FROM sales WHERE sale_date = CURDATE() AND status != 'dibatalkan'`
    );
    const [[expenseToday]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS expense_today
       FROM finances WHERE transaction_date = CURDATE() AND type = 'keluar'`
    );
    const [[cashSummary]] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN type='masuk' THEN amount ELSE 0 END), 0) AS total_in,
              COALESCE(SUM(CASE WHEN type='keluar' THEN amount ELSE 0 END), 0) AS total_out
       FROM finances`
    );
    const [[stock]] = await pool.query('SELECT empty_count, filled_count, damaged_count, lost_count FROM gallon_stock WHERE id = 1');
    const [[settings]] = await pool.query('SELECT * FROM depot_settings WHERE id = 1');
    const [[savings]] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN type='setoran' THEN amount ELSE -amount END), 0) AS total_savings FROM branch_savings`
    );
    const [[machineAlert]] = await pool.query(
      `SELECT COUNT(*) AS need_service FROM machines WHERE status != 'normal' OR next_maintenance_date <= CURDATE()`
    );
    const [[attendanceToday]] = await pool.query(
      `SELECT COUNT(*) AS checked_in,
              SUM(CASE WHEN is_late = 1 THEN 1 ELSE 0 END) AS late_count
       FROM attendances WHERE attendance_date = CURDATE()`
    );
    const [[employeeCount]] = await pool.query(
      `SELECT COUNT(*) AS total_employees FROM users WHERE role = 'employee' AND is_active = 1`
    );
    const [[pendingRequests]] = await pool.query(
      `SELECT COUNT(*) AS pending_count FROM attendance_requests WHERE status = 'pending'`
    );
    const [recentSales] = await pool.query(
      `SELECT id, invoice_no, customer_name, water_type, quantity, total_amount, payment_method, transaction_type, created_at
       FROM sales WHERE status != 'dibatalkan' ORDER BY created_at DESC LIMIT 5`
    );

    const [[ptSettings]] = await pool.query('SELECT point_limit FROM point_settings WHERE id = 1');
    const ptLimit = Number(ptSettings?.point_limit || 1000);
    const [[warungLimitReached]] = await pool.query('SELECT COUNT(*) AS cnt FROM warungs WHERE points_balance >= ?', [ptLimit]);
    const [[custLimitReached]] = await pool.query('SELECT COUNT(*) AS cnt FROM customers WHERE id > 1 AND points_balance >= ?', [ptLimit]);

    const cashToday = Number(salesToday.revenue_today) - Number(expenseToday.expense_today);
    res.json({
      success: true,
      data: {
        gallonsToday: Number(salesToday.gallons_today),
        revenueToday: Number(salesToday.revenue_today),
        transactionsToday: Number(salesToday.transactions_today),
        expenseToday: Number(expenseToday.expense_today),
        cashToday,
        totalBalance: Number(cashSummary.total_in) - Number(cashSummary.total_out),
        stock: stock || { empty_count: 0, filled_count: 0, damaged_count: 0, lost_count: 0 },
        branchSavings: Number(savings.total_savings),
        branchSavingsTarget: Number(settings?.branch_savings_target || 25000000),
        machineNeedService: Number(machineAlert.need_service),
        pointLimitReached: Number(warungLimitReached?.cnt || 0) + Number(custLimitReached?.cnt || 0),
        pointLimit: ptLimit,
        attendanceToday: {
          checkedIn: Number(attendanceToday.checked_in || 0),
          lateCount: Number(attendanceToday.late_count || 0),
          totalEmployees: Number(employeeCount.total_employees || 0),
          pendingRequests: Number(pendingRequests.pending_count || 0),
        },
        settings,
        recentSales,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/settings', authenticate, async (req, res) => {
  try {
    const [[settings]] = await pool.query('SELECT * FROM depot_settings WHERE id = 1');
    res.json({ success: true, data: settings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/settings', authenticate, requireOwner, async (req, res) => {
  try {
    const {
      depot_name,
      address,
      latitude,
      longitude,
      radius_meters,
      work_start_time,
      work_end_time,
      late_tolerance_minutes,
      work_days,
      daily_sales_target,
      monthly_revenue_target,
      branch_savings_target,
      default_ro_price,
      default_alkaline_price,
    } = req.body;

    await pool.query(
      `UPDATE depot_settings SET
        depot_name = COALESCE(?, depot_name),
        address = COALESCE(?, address),
        latitude = COALESCE(?, latitude),
        longitude = COALESCE(?, longitude),
        radius_meters = COALESCE(?, radius_meters),
        work_start_time = COALESCE(?, work_start_time),
        work_end_time = COALESCE(?, work_end_time),
        late_tolerance_minutes = COALESCE(?, late_tolerance_minutes),
        work_days = COALESCE(?, work_days),
        daily_sales_target = COALESCE(?, daily_sales_target),
        monthly_revenue_target = COALESCE(?, monthly_revenue_target),
        branch_savings_target = COALESCE(?, branch_savings_target),
        default_ro_price = COALESCE(?, default_ro_price),
        default_alkaline_price = COALESCE(?, default_alkaline_price)
       WHERE id = 1`,
      [
        depot_name, address, latitude, longitude, radius_meters,
        work_start_time, work_end_time, late_tolerance_minutes, work_days,
        daily_sales_target, monthly_revenue_target, branch_savings_target,
        default_ro_price, default_alkaline_price,
      ]
    );
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'pengaturan',
      targetId: 1,
      description: 'Memperbarui pengaturan depo & jam kerja absensi',
      newValue: req.body,
    });
    const [[updated]] = await pool.query('SELECT * FROM depot_settings WHERE id = 1');
    res.json({ success: true, data: updated, message: 'Pengaturan berhasil disimpan' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 3. CUSTOMERS (for React-Select Async API Search)
// ==========================================
app.get('/api/customers', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const where = search ? 'WHERE name LIKE ? OR phone LIKE ? OR address LIKE ?' : '';
    const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM customers ${where}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM customers ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    const { attendance_date, clock_in_time, clock_out_time, status, notes } = req.body;
    const dateVal = attendance_date || existing.attendance_date;
    const formatDT = (timeStr) => {
      if (!timeStr) return null;
      if (String(timeStr).includes(' ')) return timeStr;
      return `${dateVal} ${String(timeStr).slice(0, 5)}:00`;
    };

    const newIn = clock_in_time !== undefined ? formatDT(clock_in_time) : existing.clock_in_time;
    const newOut = clock_out_time !== undefined ? formatDT(clock_out_time) : existing.clock_out_time;

    await pool.query(
      `UPDATE attendances SET attendance_date=?, clock_in_time=?, clock_out_time=?, status=?, notes=? WHERE id=?`,
      [dateVal, newIn, newOut, status || existing.status, notes ?? existing.notes, id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'absensi',
      targetId: Number(id),
      description: `Mengedit data absensi #${id} (${status || existing.status})`,
    });

    const [[updated]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data absensi berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    await pool.query('DELETE FROM attendances WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'absensi',
      targetId: Number(id),
      description: `Menghapus data absensi tanggal ${existing.attendance_date} (user #${existing.user_id})`,
    });
    res.json({ success: true, message: 'Data absensi berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


app.post('/api/customers', authenticate, async (req, res) => {
  try {
    const { name, phone, address, notes } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Nama pelanggan wajib diisi' });
    }
    const [result] = await pool.query(
      'INSERT INTO customers (name, phone, address, notes) VALUES (?, ?, ?, ?)',
      [String(name).trim(), phone || null, address || null, notes || null]
    );
    const [[created]] = await pool.query('SELECT * FROM customers WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/customers/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM customers WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Pelanggan tidak ditemukan' });
    const { name, phone, address, notes } = req.body;
    await pool.query(
      'UPDATE customers SET name=?, phone=?, address=?, notes=? WHERE id=?',
      [name ? String(name).trim() : existing.name, phone ?? existing.phone, address ?? existing.address, notes ?? existing.notes, id]
    );
    const [[updated]] = await pool.query('SELECT * FROM customers WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data pelanggan diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/customers/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (Number(id) === 1) {
      return res.status(400).json({ success: false, message: 'Pelanggan Umum tidak dapat dihapus' });
    }
    await pool.query('DELETE FROM customers WHERE id = ?', [id]);
    res.json({ success: true, message: 'Pelanggan berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 4. SALES (PENJUALAN GALON)
// ==========================================
app.get('/api/sales', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { payment_method, transaction_type, water_type, status, start_date, end_date, sortBy = 'created_at', sortOrder = 'DESC' } = req.query;

    const allowedSort = ['sale_date', 'total_amount', 'quantity', 'created_at', 'invoice_no'];
    const safeSort = allowedSort.includes(sortBy) ? sortBy : 'created_at';
    const safeOrder = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(s.invoice_no LIKE ? OR s.customer_name LIKE ? OR s.notes LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (payment_method) {
      conditions.push('s.payment_method = ?');
      params.push(payment_method);
    }
    if (transaction_type) {
      conditions.push('s.transaction_type = ?');
      params.push(transaction_type);
    }
    if (water_type) {
      conditions.push('s.water_type = ?');
      params.push(water_type);
    }
    if (status) {
      conditions.push('s.status = ?');
      params.push(status);
    }
    if (start_date) {
      conditions.push('s.sale_date >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('s.sale_date <= ?');
      params.push(end_date);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM sales s ${where}`, params);
    const [rows] = await pool.query(
      `SELECT s.*, u.name AS created_by_name
       FROM sales s
       LEFT JOIN users u ON s.created_by = u.id
       ${where}
       ORDER BY s.${safeSort} ${safeOrder}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    const { attendance_date, clock_in_time, clock_out_time, status, notes } = req.body;
    const dateVal = attendance_date || existing.attendance_date;
    const formatDT = (timeStr) => {
      if (!timeStr) return null;
      if (String(timeStr).includes(' ')) return timeStr;
      return `${dateVal} ${String(timeStr).slice(0, 5)}:00`;
    };

    const newIn = clock_in_time !== undefined ? formatDT(clock_in_time) : existing.clock_in_time;
    const newOut = clock_out_time !== undefined ? formatDT(clock_out_time) : existing.clock_out_time;

    await pool.query(
      `UPDATE attendances SET attendance_date=?, clock_in_time=?, clock_out_time=?, status=?, notes=? WHERE id=?`,
      [dateVal, newIn, newOut, status || existing.status, notes ?? existing.notes, id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'absensi',
      targetId: Number(id),
      description: `Mengedit data absensi #${id} (${status || existing.status})`,
    });

    const [[updated]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data absensi berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    await pool.query('DELETE FROM attendances WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'absensi',
      targetId: Number(id),
      description: `Menghapus data absensi tanggal ${existing.attendance_date} (user #${existing.user_id})`,
    });
    res.json({ success: true, message: 'Data absensi berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


app.post('/api/sales', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      customer_id = null,
      customer_name = 'Pelanggan Umum',
      water_type = 'RO',
      quantity,
      price_per_gallon = 5000,
      payment_method = 'tunai',
      transaction_type = 'ambil_di_depo',
      notes = '',
      sale_date,
    } = req.body;

    const qty = parseInt(quantity, 10);
    const price = parseFloat(price_per_gallon);
    if (!qty || qty <= 0 || isNaN(price) || price < 0) {
      return res.status(400).json({ success: false, message: 'Jumlah galon dan harga harus valid' });
    }

    const totalAmount = qty * price;
    const invoiceNo = `INV-ZW-${Date.now().toString().slice(-6)}`;
    const dateStr = sale_date || new Date().toISOString().slice(0, 10);

    await conn.beginTransaction();
    const [saleRes] = await conn.query(
      `INSERT INTO sales (invoice_no, customer_id, customer_name, water_type, quantity, price_per_gallon, total_amount, payment_method, transaction_type, status, notes, created_by, sale_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'selesai', ?, ?, ?)`,
      [invoiceNo, customer_id || null, String(customer_name).trim() || 'Pelanggan Umum', water_type, qty, price, totalAmount, payment_method, transaction_type, notes || null, req.user.id, dateStr]
    );

    // Auto insert to finances (Kas Masuk)
    await conn.query(
      `INSERT INTO finances (type, category, description, amount, payment_method, reference_sale_id, transaction_date, created_by)
       VALUES ('masuk', 'Penjualan Galon', ?, ?, ?, ?, ?, ?)`,
      [`${invoiceNo} - ${customer_name} (${qty} galon ${water_type})`, totalAmount, payment_method, saleRes.insertId, dateStr, req.user.id]
    );

    // Update gallon stock (filled - qty, empty + qty)
    await conn.query(
      'UPDATE gallon_stock SET filled_count = GREATEST(0, filled_count - ?), empty_count = empty_count + ? WHERE id = 1',
      [qty, qty]
    );
    await conn.query(
      `INSERT INTO gallon_stock_logs (movement_type, quantity, notes, created_by, movement_date)
       VALUES ('penjualan', ?, ?, ?, ?)`,
      [qty, `Penjualan ${invoiceNo}`, req.user.id, dateStr]
    );

    // Award points to retail customer (excluding generic Pelanggan Umum id=1)
    let pointsEarned = 0;
    if (customer_id && Number(customer_id) !== 1) {
      const [[cust]] = await conn.query('SELECT id, name, lifetime_points FROM customers WHERE id = ?', [customer_id]);
      if (cust) {
        const [[ptSettings]] = await conn.query('SELECT * FROM point_settings WHERE id = 1');
        const { bonusPct } = computeWarungLevel(cust.lifetime_points, ptSettings);
        const basePts = qty * Number(ptSettings?.points_per_gallon || 10);
        const multiplier = Number(ptSettings?.promo_multiplier || 1);
        pointsEarned = Math.round(basePts * multiplier * (1 + bonusPct / 100));

        if (pointsEarned > 0) {
          await conn.query(
            'UPDATE customers SET points_balance = points_balance + ?, lifetime_points = lifetime_points + ? WHERE id = ?',
            [pointsEarned, pointsEarned, cust.id]
          );
          await conn.query(
            `INSERT INTO point_logs (customer_id, type, points, description, created_by)
             VALUES (?, 'earn', ?, ?, ?)`,
            [cust.id, pointsEarned, `Belanja ecer ${invoiceNo} (${qty} galon ${water_type})`, req.user.id]
          );
        }
      }
    }

    await conn.commit();

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CREATE',
      module: 'penjualan',
      targetId: saleRes.insertId,
      description: `Input penjualan ${invoiceNo} (${qty} galon ${water_type} - Rp ${totalAmount.toLocaleString('id-ID')})${pointsEarned > 0 ? ` [+${pointsEarned} poin]` : ''}`,
      newValue: { invoiceNo, customer_name, water_type, qty, totalAmount, pointsEarned },
    });

    const [[created]] = await pool.query('SELECT * FROM sales WHERE id = ?', [saleRes.insertId]);
    res.status(201).json({
      success: true,
      data: created,
      pointsEarned,
      message: pointsEarned > 0
        ? `Penjualan disimpan! ${customer_name} mendapat +${pointsEarned} poin`
        : 'Transaksi penjualan berhasil disimpan',
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.put('/api/sales/:id', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const [[existing]] = await conn.query('SELECT * FROM sales WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });
    }
    const {
      customer_id = existing.customer_id,
      customer_name = existing.customer_name,
      water_type = existing.water_type,
      quantity = existing.quantity,
      price_per_gallon = existing.price_per_gallon,
      payment_method = existing.payment_method,
      transaction_type = existing.transaction_type,
      notes = existing.notes,
      sale_date = existing.sale_date,
    } = req.body;

    const qty = parseInt(quantity, 10);
    const price = parseFloat(price_per_gallon);
    const totalAmount = qty * price;

    await conn.beginTransaction();
    await conn.query(
      `UPDATE sales SET customer_id=?, customer_name=?, water_type=?, quantity=?, price_per_gallon=?, total_amount=?, payment_method=?, transaction_type=?, status='diedit', notes=?, updated_by=?, sale_date=? WHERE id=?`,
      [customer_id, customer_name, water_type, qty, price, totalAmount, payment_method, transaction_type, notes, req.user.id, sale_date, id]
    );
    await conn.query(
      'UPDATE finances SET amount=?, payment_method=?, description=?, transaction_date=? WHERE reference_sale_id=?',
      [totalAmount, payment_method, `${existing.invoice_no} - ${customer_name} (${qty} galon ${water_type})`, sale_date, id]
    );
    await conn.commit();

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'penjualan',
      targetId: Number(id),
      description: `Mengedit transaksi ${existing.invoice_no}`,
      oldValue: { quantity: existing.quantity, total_amount: existing.total_amount },
      newValue: { quantity: qty, total_amount: totalAmount },
    });

    const [[updated]] = await pool.query('SELECT * FROM sales WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Transaksi berhasil diperbarui' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.delete('/api/sales/:id', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const [[existing]] = await conn.query('SELECT * FROM sales WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Transaksi tidak ditemukan' });

    await conn.beginTransaction();
    await conn.query('DELETE FROM finances WHERE reference_sale_id = ?', [id]);

    if (req.user.role === 'owner') {
      if (existing.status !== 'dibatalkan') {
        const qty = Number(existing.quantity || 0);
        await conn.query(
          'UPDATE gallon_stock SET filled_count = filled_count + ?, empty_count = GREATEST(0, empty_count - ?) WHERE id = 1',
          [qty, qty]
        );
      }
      await conn.query('DELETE FROM sales WHERE id = ?', [id]);
      await conn.commit();

      await logActivity({
        userId: req.user.id,
        userName: req.user.name,
        action: 'DELETE',
        module: 'penjualan',
        targetId: Number(id),
        description: `Menghapus permanen transaksi ${existing.invoice_no} (Rp ${Number(existing.total_amount).toLocaleString('id-ID')})`,
        oldValue: existing,
      });

      return res.json({ success: true, message: 'Transaksi berhasil dihapus permanen' });
    }

    await conn.query("UPDATE sales SET status = 'dibatalkan', updated_by = ? WHERE id = ?", [req.user.id, id]);
    await conn.commit();

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CANCEL',
      module: 'penjualan',
      targetId: Number(id),
      description: `Membatalkan transaksi ${existing.invoice_no} (Rp ${Number(existing.total_amount).toLocaleString('id-ID')})`,
      oldValue: existing,
    });

    res.json({ success: true, message: 'Transaksi berhasil dibatalkan' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

// ==========================================
// 5. FINANCES (KEUANGAN: KAS MASUK & KELUAR)
// ==========================================
app.get('/api/finances', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { type, payment_method, start_date, end_date, sortBy = 'transaction_date', sortOrder = 'DESC' } = req.query;

    const allowedSort = ['transaction_date', 'amount', 'created_at', 'category'];
    const safeSort = allowedSort.includes(sortBy) ? sortBy : 'transaction_date';
    const safeOrder = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(f.category LIKE ? OR f.description LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (type) {
      conditions.push('f.type = ?');
      params.push(type);
    }
    if (payment_method) {
      conditions.push('f.payment_method = ?');
      params.push(payment_method);
    }
    if (start_date) {
      conditions.push('f.transaction_date >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('f.transaction_date <= ?');
      params.push(end_date);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM finances f ${where}`, params);
    const [rows] = await pool.query(
      `SELECT f.*, u.name AS created_by_name
       FROM finances f
       LEFT JOIN users u ON f.created_by = u.id
       ${where}
       ORDER BY f.${safeSort} ${safeOrder}, f.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const [[summary]] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN type='masuk' THEN amount ELSE 0 END), 0) AS total_in,
              COALESCE(SUM(CASE WHEN type='keluar' THEN amount ELSE 0 END), 0) AS total_out
       FROM finances f ${where}`,
      params
    );

    res.json({
      success: true,
      data: rows,
      summary: {
        totalIn: Number(summary.total_in),
        totalOut: Number(summary.total_out),
        balance: Number(summary.total_in) - Number(summary.total_out),
      },
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/finances', authenticate, async (req, res) => {
  try {
    const { type = 'keluar', category, description, amount, payment_method = 'tunai', transaction_date } = req.body;
    const amt = parseFloat(amount);
    if (!category || !description || isNaN(amt) || amt <= 0) {
      return res.status(400).json({ success: false, message: 'Kategori, deskripsi, dan nominal wajib valid' });
    }
    const dateStr = transaction_date || new Date().toISOString().slice(0, 10);
    const [result] = await pool.query(
      `INSERT INTO finances (type, category, description, amount, payment_method, transaction_date, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [type, String(category).trim(), String(description).trim(), amt, payment_method, dateStr, req.user.id]
    );
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CREATE',
      module: 'keuangan',
      targetId: result.insertId,
      description: `Catat kas ${type}: ${description} (Rp ${amt.toLocaleString('id-ID')})`,
    });
    const [[created]] = await pool.query('SELECT * FROM finances WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created, message: 'Catatan keuangan berhasil disimpan' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/finances/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM finances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data tidak ditemukan' });
    const { type, category, description, amount, payment_method, transaction_date } = req.body;
    await pool.query(
      `UPDATE finances SET type=?, category=?, description=?, amount=?, payment_method=?, transaction_date=? WHERE id=?`,
      [
        type || existing.type,
        category || existing.category,
        description || existing.description,
        amount ?? existing.amount,
        payment_method || existing.payment_method,
        transaction_date || existing.transaction_date,
        id,
      ]
    );
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'keuangan',
      targetId: Number(id),
      description: `Mengubah data keuangan #${id}`,
    });
    const [[updated]] = await pool.query('SELECT * FROM finances WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data keuangan diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/finances/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM finances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data tidak ditemukan' });
    await pool.query('DELETE FROM finances WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'keuangan',
      targetId: Number(id),
      description: `Menghapus catatan kas ${existing.type}: ${existing.description}`,
    });
    res.json({ success: true, message: 'Catatan keuangan berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 6. GALLON STOCK (STOK GALON)
// ==========================================
app.get('/api/stock', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { movement_type, start_date, end_date } = req.query;

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(l.notes LIKE ? OR u.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (movement_type) {
      conditions.push('l.movement_type = ?');
      params.push(movement_type);
    }
    if (start_date) {
      conditions.push('l.movement_date >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('l.movement_date <= ?');
      params.push(end_date);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[summary]] = await pool.query('SELECT * FROM gallon_stock WHERE id = 1');
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM gallon_stock_logs l LEFT JOIN users u ON l.created_by = u.id ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT l.*, u.name AS created_by_name
       FROM gallon_stock_logs l
       LEFT JOIN users u ON l.created_by = u.id
       ${where}
       ORDER BY l.movement_date DESC, l.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      summary,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/stock/adjust', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { movement_type, quantity, notes = '', movement_date, empty_count, filled_count, damaged_count, lost_count } = req.body;
    const qty = parseInt(quantity, 10) || 0;
    const dateStr = movement_date || new Date().toISOString().slice(0, 10);

    await conn.beginTransaction();
    if (movement_type === 'kosong_masuk') {
      await conn.query('UPDATE gallon_stock SET empty_count = empty_count + ? WHERE id = 1', [qty]);
    } else if (movement_type === 'pengisian') {
      await conn.query('UPDATE gallon_stock SET empty_count = GREATEST(0, empty_count - ?), filled_count = filled_count + ? WHERE id = 1', [qty, qty]);
    } else if (movement_type === 'rusak') {
      await conn.query('UPDATE gallon_stock SET empty_count = GREATEST(0, empty_count - ?), damaged_count = damaged_count + ? WHERE id = 1', [qty, qty]);
    } else if (movement_type === 'hilang') {
      await conn.query('UPDATE gallon_stock SET empty_count = GREATEST(0, empty_count - ?), lost_count = lost_count + ? WHERE id = 1', [qty, qty]);
    } else if (movement_type === 'penyesuaian') {
      await conn.query(
        'UPDATE gallon_stock SET empty_count = COALESCE(?, empty_count), filled_count = COALESCE(?, filled_count), damaged_count = COALESCE(?, damaged_count), lost_count = COALESCE(?, lost_count) WHERE id = 1',
        [empty_count, filled_count, damaged_count, lost_count]
      );
    } else {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Tipe mutasi stok tidak valid' });
    }

    const [logRes] = await conn.query(
      'INSERT INTO gallon_stock_logs (movement_type, quantity, notes, created_by, movement_date) VALUES (?, ?, ?, ?, ?)',
      [movement_type, qty, notes, req.user.id, dateStr]
    );
    await conn.commit();

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'stok_galon',
      targetId: logRes.insertId,
      description: `Mutasi stok galon (${movement_type}: ${qty}) - ${notes}`,
    });

    const [[summary]] = await pool.query('SELECT * FROM gallon_stock WHERE id = 1');
    res.json({ success: true, data: summary, message: 'Stok galon berhasil diperbarui' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.put('/api/stock/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM gallon_stock_logs WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Riwayat stok tidak ditemukan' });

    const { movement_type, quantity, notes, movement_date } = req.body;
    const qty = quantity !== undefined ? parseInt(quantity, 10) : existing.quantity;
    await pool.query(
      `UPDATE gallon_stock_logs SET movement_type=?, quantity=?, notes=?, movement_date=? WHERE id=?`,
      [movement_type || existing.movement_type, qty, notes ?? existing.notes, movement_date || existing.movement_date, id]
    );
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'stok_galon',
      targetId: Number(id),
      description: `Mengedit riwayat stok #${id} (${movement_type || existing.movement_type}: ${qty})`,
    });
    const [[updated]] = await pool.query('SELECT * FROM gallon_stock_logs WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Riwayat stok berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/stock/:id', authenticate, requireOwner, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const [[existing]] = await conn.query('SELECT * FROM gallon_stock_logs WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Riwayat stok tidak ditemukan' });

    await conn.beginTransaction();
    const qty = Number(existing.quantity || 0);
    if (existing.movement_type === 'kosong_masuk') {
      await conn.query('UPDATE gallon_stock SET empty_count = GREATEST(0, empty_count - ?) WHERE id = 1', [qty]);
    } else if (existing.movement_type === 'pengisian') {
      await conn.query('UPDATE gallon_stock SET filled_count = GREATEST(0, filled_count - ?), empty_count = empty_count + ? WHERE id = 1', [qty, qty]);
    } else if (existing.movement_type === 'rusak') {
      await conn.query('UPDATE gallon_stock SET damaged_count = GREATEST(0, damaged_count - ?), empty_count = empty_count + ? WHERE id = 1', [qty, qty]);
    } else if (existing.movement_type === 'hilang') {
      await conn.query('UPDATE gallon_stock SET lost_count = GREATEST(0, lost_count - ?), empty_count = empty_count + ? WHERE id = 1', [qty, qty]);
    }

    await conn.query('DELETE FROM gallon_stock_logs WHERE id = ?', [id]);
    await conn.commit();

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'stok_galon',
      targetId: Number(id),
      description: `Menghapus riwayat stok ${existing.movement_type} (${qty} galon)`,
    });
    res.json({ success: true, message: 'Riwayat stok berhasil dihapus' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

// ==========================================
// 7. PRODUCTIONS (PRODUKSI AIR HARIAN)
// ==========================================
app.get('/api/productions', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { water_type, start_date, end_date } = req.query;

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(p.source_water LIKE ? OR p.notes LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (water_type) {
      conditions.push('p.water_type = ?');
      params.push(water_type);
    }
    if (start_date) {
      conditions.push('p.production_date >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('p.production_date <= ?');
      params.push(end_date);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM productions p ${where}`, params);
    const [rows] = await pool.query(
      `SELECT p.*, u.name AS created_by_name
       FROM productions p
       LEFT JOIN users u ON p.created_by = u.id
       ${where}
       ORDER BY p.production_date DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    const { attendance_date, clock_in_time, clock_out_time, status, notes } = req.body;
    const dateVal = attendance_date || existing.attendance_date;
    const formatDT = (timeStr) => {
      if (!timeStr) return null;
      if (String(timeStr).includes(' ')) return timeStr;
      return `${dateVal} ${String(timeStr).slice(0, 5)}:00`;
    };

    const newIn = clock_in_time !== undefined ? formatDT(clock_in_time) : existing.clock_in_time;
    const newOut = clock_out_time !== undefined ? formatDT(clock_out_time) : existing.clock_out_time;

    await pool.query(
      `UPDATE attendances SET attendance_date=?, clock_in_time=?, clock_out_time=?, status=?, notes=? WHERE id=?`,
      [dateVal, newIn, newOut, status || existing.status, notes ?? existing.notes, id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'absensi',
      targetId: Number(id),
      description: `Mengedit data absensi #${id} (${status || existing.status})`,
    });

    const [[updated]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data absensi berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    await pool.query('DELETE FROM attendances WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'absensi',
      targetId: Number(id),
      description: `Menghapus data absensi tanggal ${existing.attendance_date} (user #${existing.user_id})`,
    });
    res.json({ success: true, message: 'Data absensi berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


app.post('/api/productions', authenticate, async (req, res) => {
  try {
    const { water_type = 'RO', quantity_gallons, volume_liters, tds_value, ph_value, source_water = 'Sumur Bor + RO', notes = '', production_date } = req.body;
    const qty = parseInt(quantity_gallons, 10);
    if (!qty || qty <= 0) {
      return res.status(400).json({ success: false, message: 'Jumlah galon produksi harus lebih dari 0' });
    }
    const liters = volume_liters || qty * 19;
    const dateStr = production_date || new Date().toISOString().slice(0, 10);
    const [result] = await pool.query(
      `INSERT INTO productions (water_type, quantity_gallons, volume_liters, tds_value, ph_value, source_water, notes, production_date, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [water_type, qty, liters, tds_value || null, ph_value || null, source_water, notes, dateStr, req.user.id]
    );
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CREATE',
      module: 'produksi',
      targetId: result.insertId,
      description: `Catat produksi ${water_type} ${qty} galon (${liters} L)`,
    });
    const [[created]] = await pool.query('SELECT * FROM productions WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created, message: 'Data produksi berhasil disimpan' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/productions/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM productions WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data produksi tidak ditemukan' });
    const { water_type, quantity_gallons, volume_liters, tds_value, ph_value, source_water, notes, production_date } = req.body;
    await pool.query(
      `UPDATE productions SET water_type=?, quantity_gallons=?, volume_liters=?, tds_value=?, ph_value=?, source_water=?, notes=?, production_date=? WHERE id=?`,
      [
        water_type || existing.water_type,
        quantity_gallons ?? existing.quantity_gallons,
        volume_liters ?? existing.volume_liters,
        tds_value ?? existing.tds_value,
        ph_value ?? existing.ph_value,
        source_water ?? existing.source_water,
        notes ?? existing.notes,
        production_date || existing.production_date,
        id,
      ]
    );
    const [[updated]] = await pool.query('SELECT * FROM productions WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data produksi diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/productions/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM productions WHERE id = ?', [id]);
    res.json({ success: true, message: 'Data produksi dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 7b. WATER METERS (METERAN AIR DEPO: m3 -> LITER -> GALON 19L)
// ==========================================
app.get('/api/water-meters', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { start_date, end_date } = req.query;

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(w.notes LIKE ? OR u.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (start_date) {
      conditions.push('w.reading_date >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('w.reading_date <= ?');
      params.push(end_date);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM water_meters w LEFT JOIN users u ON w.created_by = u.id ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT w.*, u.name AS created_by_name,
              COALESCE((SELECT SUM(s.quantity) FROM sales s WHERE s.sale_date = w.reading_date AND s.status != 'dibatalkan'), 0) AS app_gallons_sold
       FROM water_meters w
       LEFT JOIN users u ON w.created_by = u.id
       ${where}
       ORDER BY w.reading_date DESC, w.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/water-meters', authenticate, async (req, res) => {
  try {
    const { reading_date, meter_start, meter_end, notes = '' } = req.body;
    const startVal = parseFloat(meter_start);
    const endVal = parseFloat(meter_end);
    if (isNaN(startVal) || isNaN(endVal) || endVal < startVal) {
      return res.status(400).json({ success: false, message: 'Angka meteran akhir harus >= meteran awal' });
    }
    const usageM3 = Number((endVal - startVal).toFixed(3));
    const usageLiters = Number((usageM3 * 1000).toFixed(2));
    const estimatedGallons = Math.round(usageLiters / 19);
    const dateStr = reading_date || new Date().toISOString().slice(0, 10);

    const [result] = await pool.query(
      `INSERT INTO water_meters (reading_date, meter_start, meter_end, usage_m3, usage_liters, estimated_gallons, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [dateStr, startVal, endVal, usageM3, usageLiters, estimatedGallons, notes, req.user.id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CREATE',
      module: 'produksi',
      targetId: result.insertId,
      description: `Catat meteran depo ${usageM3} m³ (${usageLiters} L ≈ ${estimatedGallons} galon)`,
    });

    const [[created]] = await pool.query('SELECT * FROM water_meters WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created, message: 'Catatan meteran air berhasil disimpan' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/water-meters/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM water_meters WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data meteran tidak ditemukan' });

    const { reading_date, meter_start, meter_end, notes } = req.body;
    const startVal = parseFloat(meter_start ?? existing.meter_start);
    const endVal = parseFloat(meter_end ?? existing.meter_end);
    if (isNaN(startVal) || isNaN(endVal) || endVal < startVal) {
      return res.status(400).json({ success: false, message: 'Angka meteran akhir harus >= meteran awal' });
    }
    const usageM3 = Number((endVal - startVal).toFixed(3));
    const usageLiters = Number((usageM3 * 1000).toFixed(2));
    const estimatedGallons = Math.round(usageLiters / 19);

    await pool.query(
      `UPDATE water_meters SET reading_date=?, meter_start=?, meter_end=?, usage_m3=?, usage_liters=?, estimated_gallons=?, notes=? WHERE id=?`,
      [reading_date || existing.reading_date, startVal, endVal, usageM3, usageLiters, estimatedGallons, notes ?? existing.notes, id]
    );
    const [[updated]] = await pool.query('SELECT * FROM water_meters WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data meteran diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/water-meters/:id', authenticate, async (req, res) => {
  try {
    await pool.query('DELETE FROM water_meters WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Catatan meteran dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 8. MACHINES (MESIN RO & ALKALINE + FILTER)
// ==========================================
app.get('/api/machines', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { machine_type, status } = req.query;

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(name LIKE ? OR brand_model LIKE ? OR notes LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (machine_type) {
      conditions.push('machine_type = ?');
      params.push(machine_type);
    }
    if (status) {
      conditions.push('status = ?');
      params.push(status);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM machines ${where}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM machines ${where} ORDER BY next_maintenance_date ASC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    const { attendance_date, clock_in_time, clock_out_time, status, notes } = req.body;
    const dateVal = attendance_date || existing.attendance_date;
    const formatDT = (timeStr) => {
      if (!timeStr) return null;
      if (String(timeStr).includes(' ')) return timeStr;
      return `${dateVal} ${String(timeStr).slice(0, 5)}:00`;
    };

    const newIn = clock_in_time !== undefined ? formatDT(clock_in_time) : existing.clock_in_time;
    const newOut = clock_out_time !== undefined ? formatDT(clock_out_time) : existing.clock_out_time;

    await pool.query(
      `UPDATE attendances SET attendance_date=?, clock_in_time=?, clock_out_time=?, status=?, notes=? WHERE id=?`,
      [dateVal, newIn, newOut, status || existing.status, notes ?? existing.notes, id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'absensi',
      targetId: Number(id),
      description: `Mengedit data absensi #${id} (${status || existing.status})`,
    });

    const [[updated]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data absensi berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    await pool.query('DELETE FROM attendances WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'absensi',
      targetId: Number(id),
      description: `Menghapus data absensi tanggal ${existing.attendance_date} (user #${existing.user_id})`,
    });
    res.json({ success: true, message: 'Data absensi berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


app.post('/api/machines', authenticate, async (req, res) => {
  try {
    const { name, machine_type = 'RO', brand_model = '', status = 'normal', maintenance_interval_days = 30, last_maintenance_date, next_maintenance_date, notes = '' } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Nama mesin wajib diisi' });
    const [result] = await pool.query(
      `INSERT INTO machines (name, machine_type, brand_model, status, maintenance_interval_days, last_maintenance_date, next_maintenance_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, machine_type, brand_model, status, maintenance_interval_days, last_maintenance_date || null, next_maintenance_date || null, notes]
    );
    const [[created]] = await pool.query('SELECT * FROM machines WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created, message: 'Mesin berhasil ditambahkan' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/machines/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM machines WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Mesin tidak ditemukan' });
    const { name, machine_type, brand_model, status, maintenance_interval_days, last_maintenance_date, next_maintenance_date, notes } = req.body;
    await pool.query(
      `UPDATE machines SET name=?, machine_type=?, brand_model=?, status=?, maintenance_interval_days=?, last_maintenance_date=?, next_maintenance_date=?, notes=? WHERE id=?`,
      [
        name || existing.name,
        machine_type || existing.machine_type,
        brand_model ?? existing.brand_model,
        status || existing.status,
        maintenance_interval_days ?? existing.maintenance_interval_days,
        last_maintenance_date ?? existing.last_maintenance_date,
        next_maintenance_date ?? existing.next_maintenance_date,
        notes ?? existing.notes,
        id,
      ]
    );
    const [[updated]] = await pool.query('SELECT * FROM machines WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data mesin diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/machines/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM machines WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Mesin tidak ditemukan' });
    await pool.query('DELETE FROM machines WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'mesin_ro',
      targetId: Number(id),
      description: `Menghapus mesin/filter: ${existing.name}`,
    });
    res.json({ success: true, message: 'Mesin berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/machines/:id/maintenance', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const { action_type, description = '', cost = 0, maintenance_date } = req.body;
    const [[machine]] = await conn.query('SELECT * FROM machines WHERE id = ?', [id]);
    if (!machine) return res.status(404).json({ success: false, message: 'Mesin tidak ditemukan' });

    const dateStr = maintenance_date || new Date().toISOString().slice(0, 10);
    const nextDate = new Date(dateStr);
    nextDate.setDate(nextDate.getDate() + (Number(machine.maintenance_interval_days) || 30));
    const nextDateStr = nextDate.toISOString().slice(0, 10);

    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO machine_maintenance_logs (machine_id, action_type, description, cost, performed_by, maintenance_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, action_type || 'Perawatan Rutin', description, Number(cost) || 0, req.user.id, dateStr]
    );
    await conn.query(
      `UPDATE machines SET status = 'normal', last_maintenance_date = ?, next_maintenance_date = ? WHERE id = ?`,
      [dateStr, nextDateStr, id]
    );
    if (Number(cost) > 0) {
      await conn.query(
        `INSERT INTO finances (type, category, description, amount, payment_method, transaction_date, created_by)
         VALUES ('keluar', 'Perawatan Mesin', ?, ?, 'tunai', ?, ?)`,
        [`Servis ${machine.name}: ${action_type}`, Number(cost), dateStr, req.user.id]
      );
    }
    await conn.commit();

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'MAINTENANCE',
      module: 'mesin_ro',
      targetId: Number(id),
      description: `Perawatan ${machine.name}: ${action_type}`,
    });

    res.json({ success: true, message: 'Perawatan mesin berhasil dicatat' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.get('/api/machines/:id/logs', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT l.*, u.name AS performed_by_name
       FROM machine_maintenance_logs l
       LEFT JOIN users u ON l.performed_by = u.id
       WHERE l.machine_id = ?
       ORDER BY l.maintenance_date DESC, l.id DESC`,
      [req.params.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 9. EMPLOYEES (KARYAWAN)
// ==========================================
app.get('/api/employees', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { role, is_active } = req.query;

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(name LIKE ? OR username LIKE ? OR phone LIKE ? OR position LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (role) {
      conditions.push('role = ?');
      params.push(role);
    }
    if (is_active !== undefined && is_active !== '') {
      conditions.push('is_active = ?');
      params.push(Number(is_active));
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM users ${where}`, params);
    const [rows] = await pool.query(
      `SELECT id, name, username, email, phone, role, position, is_active, created_at
       FROM users ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    const { attendance_date, clock_in_time, clock_out_time, status, notes } = req.body;
    const dateVal = attendance_date || existing.attendance_date;
    const formatDT = (timeStr) => {
      if (!timeStr) return null;
      if (String(timeStr).includes(' ')) return timeStr;
      return `${dateVal} ${String(timeStr).slice(0, 5)}:00`;
    };

    const newIn = clock_in_time !== undefined ? formatDT(clock_in_time) : existing.clock_in_time;
    const newOut = clock_out_time !== undefined ? formatDT(clock_out_time) : existing.clock_out_time;

    await pool.query(
      `UPDATE attendances SET attendance_date=?, clock_in_time=?, clock_out_time=?, status=?, notes=? WHERE id=?`,
      [dateVal, newIn, newOut, status || existing.status, notes ?? existing.notes, id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'absensi',
      targetId: Number(id),
      description: `Mengedit data absensi #${id} (${status || existing.status})`,
    });

    const [[updated]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data absensi berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    await pool.query('DELETE FROM attendances WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'absensi',
      targetId: Number(id),
      description: `Menghapus data absensi tanggal ${existing.attendance_date} (user #${existing.user_id})`,
    });
    res.json({ success: true, message: 'Data absensi berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


app.post('/api/employees', authenticate, requireOwner, async (req, res) => {
  try {
    const { name, username, email, phone, password = 'password123', role = 'employee', position = 'Operator Depo' } = req.body;
    if (!name || !username) {
      return res.status(400).json({ success: false, message: 'Nama dan username wajib diisi' });
    }
    const hash = await bcrypt.hash(String(password), 10);
    const [result] = await pool.query(
      `INSERT INTO users (name, username, email, phone, password_hash, role, position)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, username, email || null, phone || null, hash, role, position]
    );
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CREATE',
      module: 'karyawan',
      targetId: result.insertId,
      description: `Menambahkan karyawan baru: ${name} (${position})`,
    });
    const [[created]] = await pool.query('SELECT id, name, username, email, phone, role, position, is_active FROM users WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created, message: 'Karyawan berhasil ditambahkan' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Username sudah digunakan' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/employees/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM users WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Karyawan tidak ditemukan' });
    const { name, email, phone, password, role, position, is_active } = req.body;
    let passwordHash = existing.password_hash;
    if (password && String(password).trim()) {
      passwordHash = await bcrypt.hash(String(password), 10);
    }
    await pool.query(
      `UPDATE users SET name=?, email=?, phone=?, password_hash=?, role=?, position=?, is_active=? WHERE id=?`,
      [
        name || existing.name,
        email ?? existing.email,
        phone ?? existing.phone,
        passwordHash,
        role || existing.role,
        position || existing.position,
        is_active !== undefined ? Number(is_active) : existing.is_active,
        id,
      ]
    );
    const [[updated]] = await pool.query('SELECT id, name, username, email, phone, role, position, is_active FROM users WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data karyawan diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/employees/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    if (Number(id) === req.user.id) {
      return res.status(400).json({ success: false, message: 'Tidak dapat menghapus akun sendiri' });
    }
    await pool.query('DELETE FROM users WHERE id = ?', [id]);
    res.json({ success: true, message: 'Karyawan berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 10. ATTENDANCE (ABSENSI GPS + SELFIE + KOREKSI)
// ==========================================
app.get('/api/attendance/today', authenticate, async (req, res) => {
  try {
    const [[todayRecord]] = await pool.query(
      'SELECT * FROM attendances WHERE user_id = ? AND attendance_date = CURDATE()',
      [req.user.id]
    );
    const [[settings]] = await pool.query('SELECT * FROM depot_settings WHERE id = 1');
    const [[monthStats]] = await pool.query(
      `SELECT COUNT(*) AS total_present,
              SUM(CASE WHEN is_late = 1 THEN 1 ELSE 0 END) AS total_late,
              SUM(CASE WHEN status = 'izin' THEN 1 ELSE 0 END) AS total_leave
       FROM attendances
       WHERE user_id = ? AND MONTH(attendance_date) = MONTH(CURDATE()) AND YEAR(attendance_date) = YEAR(CURDATE())`,
      [req.user.id]
    );
    res.json({
      success: true,
      data: {
        today: todayRecord || null,
        settings,
        monthStats: {
          present: Number(monthStats.total_present || 0),
          late: Number(monthStats.total_late || 0),
          leave: Number(monthStats.total_leave || 0),
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/attendance/clock-in', authenticate, upload.single('photo'), async (req, res) => {
  try {
    const { latitude, longitude, notes = '' } = req.body;
    if (!latitude || !longitude) {
      return res.status(400).json({ success: false, message: 'Koordinat GPS wajib aktif untuk absensi' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Foto selfie wajib diambil sebagai bukti kehadiran' });
    }

    const [[existing]] = await pool.query(
      'SELECT * FROM attendances WHERE user_id = ? AND attendance_date = CURDATE()',
      [req.user.id]
    );
    if (existing && existing.clock_in_time) {
      return res.status(400).json({ success: false, message: 'Anda sudah melakukan absen masuk hari ini' });
    }

    const [[settings]] = await pool.query('SELECT * FROM depot_settings WHERE id = 1');
    const distance = haversineDistanceMeters(
      Number(latitude),
      Number(longitude),
      Number(settings.latitude),
      Number(settings.longitude)
    );

    if (distance > Number(settings.radius_meters)) {
      return res.status(400).json({
        success: false,
        message: `Lokasi Anda (${distance}m) berada di luar radius area depo (${settings.radius_meters}m). Jika GPS bermasalah, gunakan menu Koreksi Absensi.`,
        distance,
        maxRadius: settings.radius_meters,
      });
    }

    const now = new Date();
    const [startH, startM] = String(settings.work_start_time || '08:00:00').split(':').map(Number);
    const workStart = new Date(now);
    workStart.setHours(startH, startM, 0, 0);
    const diffMinutes = Math.floor((now - workStart) / 60000);
    const tolerance = Number(settings.late_tolerance_minutes || 10);
    const isLate = diffMinutes > tolerance ? 1 : 0;
    const lateMinutes = diffMinutes > tolerance ? diffMinutes : 0;
    const status = isLate ? 'terlambat' : 'hadir';
    const photoPath = `/uploads/${req.file.filename}`;

    await pool.query(
      `INSERT INTO attendances (user_id, attendance_date, clock_in_time, clock_in_lat, clock_in_lng, clock_in_distance_m, clock_in_photo, status, is_late, late_minutes, notes)
       VALUES (?, CURDATE(), NOW(), ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, Number(latitude), Number(longitude), distance, photoPath, status, isLate, lateMinutes, notes]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CLOCK_IN',
      module: 'absensi',
      description: `${req.user.name} absen masuk (${status}, jarak ${distance}m)`,
    });

    const [[created]] = await pool.query(
      'SELECT * FROM attendances WHERE user_id = ? AND attendance_date = CURDATE()',
      [req.user.id]
    );
    res.status(201).json({ success: true, data: created, message: 'Absen masuk berhasil dicatat' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/attendance/clock-out', authenticate, upload.single('photo'), async (req, res) => {
  try {
    const { latitude, longitude, notes = '' } = req.body;
    if (!latitude || !longitude) {
      return res.status(400).json({ success: false, message: 'Koordinat GPS wajib aktif untuk absen pulang' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Foto selfie wajib diambil untuk absen pulang' });
    }

    const [[existing]] = await pool.query(
      'SELECT * FROM attendances WHERE user_id = ? AND attendance_date = CURDATE()',
      [req.user.id]
    );
    if (!existing || !existing.clock_in_time) {
      return res.status(400).json({ success: false, message: 'Anda belum melakukan absen masuk hari ini' });
    }
    if (existing.clock_out_time) {
      return res.status(400).json({ success: false, message: 'Anda sudah melakukan absen pulang hari ini' });
    }

    const [[settings]] = await pool.query('SELECT * FROM depot_settings WHERE id = 1');
    const distance = haversineDistanceMeters(
      Number(latitude),
      Number(longitude),
      Number(settings.latitude),
      Number(settings.longitude)
    );

    if (distance > Number(settings.radius_meters)) {
      return res.status(400).json({
        success: false,
        message: `Lokasi Anda (${distance}m) di luar radius depo (${settings.radius_meters}m). Gunakan Koreksi Absensi jika ada kendala GPS.`,
        distance,
      });
    }

    const photoPath = `/uploads/${req.file.filename}`;
    await pool.query(
      `UPDATE attendances SET clock_out_time = NOW(), clock_out_lat = ?, clock_out_lng = ?, clock_out_distance_m = ?, clock_out_photo = ?, notes = CONCAT(COALESCE(notes,''), ?) WHERE id = ?`,
      [Number(latitude), Number(longitude), distance, photoPath, notes ? ` | Pulang: ${notes}` : '', existing.id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CLOCK_OUT',
      module: 'absensi',
      description: `${req.user.name} absen pulang (jarak ${distance}m)`,
    });

    const [[updated]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [existing.id]);
    res.json({ success: true, data: updated, message: 'Absen pulang berhasil dicatat' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/attendance', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { user_id, status, start_date, end_date } = req.query;

    const conditions = [];
    const params = [];
    if (req.user.role !== 'owner') {
      conditions.push('a.user_id = ?');
      params.push(req.user.id);
    } else if (user_id) {
      conditions.push('a.user_id = ?');
      params.push(user_id);
    }
    if (search) {
      conditions.push('(u.name LIKE ? OR a.notes LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (status) {
      conditions.push('a.status = ?');
      params.push(status);
    }
    if (start_date) {
      conditions.push('a.attendance_date >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('a.attendance_date <= ?');
      params.push(end_date);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM attendances a JOIN users u ON a.user_id = u.id ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT a.*, u.name AS employee_name, u.position
       FROM attendances a
       JOIN users u ON a.user_id = u.id
       ${where}
       ORDER BY a.attendance_date DESC, a.clock_in_time DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    const { attendance_date, clock_in_time, clock_out_time, status, notes } = req.body;
    const dateVal = attendance_date || existing.attendance_date;
    const formatDT = (timeStr) => {
      if (!timeStr) return null;
      if (String(timeStr).includes(' ')) return timeStr;
      return `${dateVal} ${String(timeStr).slice(0, 5)}:00`;
    };

    const newIn = clock_in_time !== undefined ? formatDT(clock_in_time) : existing.clock_in_time;
    const newOut = clock_out_time !== undefined ? formatDT(clock_out_time) : existing.clock_out_time;

    await pool.query(
      `UPDATE attendances SET attendance_date=?, clock_in_time=?, clock_out_time=?, status=?, notes=? WHERE id=?`,
      [dateVal, newIn, newOut, status || existing.status, notes ?? existing.notes, id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'absensi',
      targetId: Number(id),
      description: `Mengedit data absensi #${id} (${status || existing.status})`,
    });

    const [[updated]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data absensi berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    await pool.query('DELETE FROM attendances WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'absensi',
      targetId: Number(id),
      description: `Menghapus data absensi tanggal ${existing.attendance_date} (user #${existing.user_id})`,
    });
    res.json({ success: true, message: 'Data absensi berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


app.put('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    const { attendance_date, clock_in_time, clock_out_time, status, notes } = req.body;
    const dateVal = attendance_date || existing.attendance_date;
    const formatDT = (timeStr) => {
      if (!timeStr) return null;
      if (String(timeStr).includes(' ')) return timeStr;
      return `${dateVal} ${String(timeStr).slice(0, 5)}:00`;
    };

    const newIn = clock_in_time !== undefined ? formatDT(clock_in_time) : existing.clock_in_time;
    const newOut = clock_out_time !== undefined ? formatDT(clock_out_time) : existing.clock_out_time;

    await pool.query(
      `UPDATE attendances SET attendance_date=?, clock_in_time=?, clock_out_time=?, status=?, notes=? WHERE id=?`,
      [dateVal, newIn, newOut, status || existing.status, notes ?? existing.notes, id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'absensi',
      targetId: Number(id),
      description: `Mengedit data absensi #${id} (${status || existing.status})`,
    });

    const [[updated]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data absensi berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    await pool.query('DELETE FROM attendances WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'absensi',
      targetId: Number(id),
      description: `Menghapus data absensi tanggal ${existing.attendance_date} (user #${existing.user_id})`,
    });
    res.json({ success: true, message: 'Data absensi berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Attendance Correction & Leave Requests
app.get('/api/attendance/requests', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { status } = req.query;
    const conditions = [];
    const params = [];
    if (req.user.role !== 'owner') {
      conditions.push('r.user_id = ?');
      params.push(req.user.id);
    }
    if (status) {
      conditions.push('r.status = ?');
      params.push(status);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM attendance_requests r ${where}`, params);
    const [rows] = await pool.query(
      `SELECT r.*, u.name AS employee_name, rev.name AS reviewer_name
       FROM attendance_requests r
       JOIN users u ON r.user_id = u.id
       LEFT JOIN users rev ON r.reviewed_by = rev.id
       ${where}
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    const { attendance_date, clock_in_time, clock_out_time, status, notes } = req.body;
    const dateVal = attendance_date || existing.attendance_date;
    const formatDT = (timeStr) => {
      if (!timeStr) return null;
      if (String(timeStr).includes(' ')) return timeStr;
      return `${dateVal} ${String(timeStr).slice(0, 5)}:00`;
    };

    const newIn = clock_in_time !== undefined ? formatDT(clock_in_time) : existing.clock_in_time;
    const newOut = clock_out_time !== undefined ? formatDT(clock_out_time) : existing.clock_out_time;

    await pool.query(
      `UPDATE attendances SET attendance_date=?, clock_in_time=?, clock_out_time=?, status=?, notes=? WHERE id=?`,
      [dateVal, newIn, newOut, status || existing.status, notes ?? existing.notes, id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'absensi',
      targetId: Number(id),
      description: `Mengedit data absensi #${id} (${status || existing.status})`,
    });

    const [[updated]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data absensi berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    await pool.query('DELETE FROM attendances WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'absensi',
      targetId: Number(id),
      description: `Menghapus data absensi tanggal ${existing.attendance_date} (user #${existing.user_id})`,
    });
    res.json({ success: true, message: 'Data absensi berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


app.post('/api/attendance/requests', authenticate, upload.single('photo'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { user_id, request_type, request_date, requested_time, reason } = req.body;
    if (!request_type || !request_date || !reason) {
      return res.status(400).json({ success: false, message: 'Jenis pengajuan, tanggal, dan alasan wajib diisi' });
    }
    const targetUserId = req.user.role === 'owner' && user_id ? Number(user_id) : req.user.id;
    const isOwnerAutoApprove = req.user.role === 'owner';
    const photoPath = req.file ? `/uploads/${req.file.filename}` : null;

    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO attendance_requests (user_id, request_type, request_date, requested_time, reason, attachment_photo, status, reviewed_by, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        targetUserId,
        request_type,
        request_date,
        requested_time || null,
        reason,
        photoPath,
        isOwnerAutoApprove ? 'approved' : 'pending',
        isOwnerAutoApprove ? req.user.id : null,
        isOwnerAutoApprove ? new Date() : null,
      ]
    );

    if (isOwnerAutoApprove) {
      const attStatus = ['izin', 'sakit'].includes(request_type) ? request_type : 'koreksi';
      const timeVal = requested_time ? `${request_date} ${requested_time}` : `${request_date} 08:00:00`;
      const [[att]] = await conn.query('SELECT * FROM attendances WHERE user_id=? AND attendance_date=?', [targetUserId, request_date]);
      if (!att) {
        await conn.query(
          `INSERT INTO attendances (user_id, attendance_date, clock_in_time, status, notes)
           VALUES (?, ?, ?, ?, ?)`,
          [targetUserId, request_date, attStatus === 'koreksi' ? timeVal : null, attStatus, `Koreksi Pemilik: ${reason}`]
        );
      } else if (request_type === 'koreksi_pulang') {
        await conn.query('UPDATE attendances SET clock_out_time=?, status=?, notes=? WHERE id=?', [timeVal, 'koreksi', `Koreksi pulang: ${reason}`, att.id]);
      } else {
        await conn.query('UPDATE attendances SET status=?, notes=? WHERE id=?', [attStatus, `Koreksi Pemilik: ${reason}`, att.id]);
      }
    }
    await conn.commit();

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CREATE',
      module: 'absensi_koreksi',
      targetId: result.insertId,
      description: `${isOwnerAutoApprove ? 'Koreksi langsung' : 'Mengajukan'} ${request_type} tanggal ${request_date}: ${reason}`,
    });
    res.status(201).json({
      success: true,
      message: isOwnerAutoApprove ? 'Koreksi / izin absensi berhasil diterapkan' : 'Pengajuan koreksi / izin berhasil dikirim',
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.put('/api/attendance/requests/:id/review', authenticate, requireOwner, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const { status, review_note = '' } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status review tidak valid' });
    }
    const [[reqRow]] = await conn.query('SELECT * FROM attendance_requests WHERE id = ?', [id]);
    if (!reqRow) return res.status(404).json({ success: false, message: 'Pengajuan tidak ditemukan' });

    await conn.beginTransaction();
    await conn.query(
      'UPDATE attendance_requests SET status=?, reviewed_by=?, review_note=?, reviewed_at=NOW() WHERE id=?',
      [status, req.user.id, review_note, id]
    );

    if (status === 'approved') {
      const attStatus = ['izin', 'sakit'].includes(reqRow.request_type) ? reqRow.request_type : 'koreksi';
      const timeVal = reqRow.requested_time ? `${reqRow.request_date} ${reqRow.requested_time}` : `${reqRow.request_date} 08:00:00`;
      const [[att]] = await conn.query('SELECT * FROM attendances WHERE user_id=? AND attendance_date=?', [reqRow.user_id, reqRow.request_date]);
      if (!att) {
        await conn.query(
          `INSERT INTO attendances (user_id, attendance_date, clock_in_time, status, notes)
           VALUES (?, ?, ?, ?, ?)`,
          [reqRow.user_id, reqRow.request_date, attStatus === 'koreksi' ? timeVal : null, attStatus, `Disetujui: ${reqRow.reason}`]
        );
      } else if (reqRow.request_type === 'koreksi_pulang') {
        await conn.query('UPDATE attendances SET clock_out_time=?, status=?, notes=? WHERE id=?', [timeVal, 'koreksi', `Koreksi pulang: ${reqRow.reason}`, att.id]);
      } else {
        await conn.query('UPDATE attendances SET status=?, notes=? WHERE id=?', [attStatus, `Disetujui: ${reqRow.reason}`, att.id]);
      }
    }
    await conn.commit();
    res.json({ success: true, message: `Pengajuan berhasil ${status === 'approved' ? 'disetujui' : 'ditolak'}` });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.delete('/api/attendance/requests/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendance_requests WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Pengajuan tidak ditemukan' });

    await pool.query('DELETE FROM attendance_requests WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'absensi_koreksi',
      targetId: Number(id),
      description: `Menghapus pengajuan ${existing.request_type} tanggal ${existing.request_date}`,
    });
    res.json({ success: true, message: 'Pengajuan izin / koreksi berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 11. BRANCH SAVINGS (TABUNGAN CABANG)
// ==========================================
app.get('/api/savings', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { type, start_date, end_date } = req.query;
    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('s.description LIKE ?');
      params.push(`%${search}%`);
    }
    if (type) {
      conditions.push('s.type = ?');
      params.push(type);
    }
    if (start_date) {
      conditions.push('s.saving_date >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('s.saving_date <= ?');
      params.push(end_date);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM branch_savings s ${where}`, params);
    const [rows] = await pool.query(
      `SELECT s.*, u.name AS created_by_name
       FROM branch_savings s
       LEFT JOIN users u ON s.created_by = u.id
       ${where}
       ORDER BY s.saving_date DESC, s.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const [[totals]] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN type='setoran' THEN amount ELSE -amount END), 0) AS accumulated FROM branch_savings`
    );
    const [[settings]] = await pool.query('SELECT branch_savings_target FROM depot_settings WHERE id = 1');

    res.json({
      success: true,
      summary: {
        accumulated: Number(totals.accumulated),
        target: Number(settings?.branch_savings_target || 25000000),
      },
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/savings', authenticate, requireOwner, async (req, res) => {
  try {
    const { type = 'setoran', amount, description, saving_date } = req.body;
    const amt = parseFloat(amount);
    if (!description || isNaN(amt) || amt <= 0) {
      return res.status(400).json({ success: false, message: 'Deskripsi dan nominal wajib diisi' });
    }
    const dateStr = saving_date || new Date().toISOString().slice(0, 10);
    const [result] = await pool.query(
      'INSERT INTO branch_savings (type, amount, description, saving_date, created_by) VALUES (?, ?, ?, ?, ?)',
      [type, amt, description, dateStr, req.user.id]
    );
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CREATE',
      module: 'tabungan_cabang',
      targetId: result.insertId,
      description: `${type === 'setoran' ? 'Setoran' : 'Penarikan'} tabungan cabang Rp ${amt.toLocaleString('id-ID')}: ${description}`,
    });
    res.status(201).json({ success: true, message: 'Tabungan cabang berhasil dicatat' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/savings/:id', authenticate, requireOwner, async (req, res) => {
  try {
    await pool.query('DELETE FROM branch_savings WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Catatan tabungan dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 12. REPORTS (LAPORAN OTOMATIS PEMILIK)
// ==========================================
app.get('/api/reports', authenticate, async (req, res) => {
  try {
    const { period = 'monthly', start_date, end_date } = req.query;
    let dateFilter = '';
    const params = [];

    if (start_date && end_date) {
      dateFilter = 'BETWEEN ? AND ?';
      params.push(start_date, end_date);
    } else if (period === 'daily') {
      dateFilter = '= CURDATE()';
    } else if (period === 'weekly') {
      dateFilter = '>= CURDATE() - INTERVAL 7 DAY';
    } else {
      dateFilter = '>= DATE_FORMAT(CURDATE(), "%Y-%m-01")';
    }

    const [[salesStats]] = await pool.query(
      `SELECT COALESCE(SUM(quantity), 0) AS total_gallons,
              COALESCE(SUM(total_amount), 0) AS total_revenue,
              COUNT(*) AS total_transactions,
              COALESCE(SUM(CASE WHEN water_type='RO' THEN quantity ELSE 0 END), 0) AS ro_gallons,
              COALESCE(SUM(CASE WHEN water_type='Alkaline' THEN quantity ELSE 0 END), 0) AS alkaline_gallons
       FROM sales WHERE status != 'dibatalkan' AND sale_date ${dateFilter}`,
      params
    );

    const [[financeStats]] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN type='masuk' THEN amount ELSE 0 END), 0) AS total_income,
              COALESCE(SUM(CASE WHEN type='keluar' THEN amount ELSE 0 END), 0) AS total_expense
       FROM finances WHERE transaction_date ${dateFilter}`,
      params
    );

    const [[productionStats]] = await pool.query(
      `SELECT COALESCE(SUM(quantity_gallons), 0) AS total_produced_gallons,
              COALESCE(SUM(volume_liters), 0) AS total_liters
       FROM productions WHERE production_date ${dateFilter}`,
      params
    );

    const [dailyBreakdown] = await pool.query(
      `SELECT sale_date AS date,
              COALESCE(SUM(quantity), 0) AS gallons,
              COALESCE(SUM(total_amount), 0) AS revenue
       FROM sales
       WHERE status != 'dibatalkan' AND sale_date ${dateFilter}
       GROUP BY sale_date
       ORDER BY sale_date ASC`,
      params
    );

    const [editedOrCancelled] = await pool.query(
      `SELECT id, invoice_no, customer_name, quantity, total_amount, status, sale_date, updated_at
       FROM sales WHERE status IN ('diedit', 'dibatalkan')
       ORDER BY updated_at DESC LIMIT 20`
    );

    const [[settings]] = await pool.query('SELECT daily_sales_target, monthly_revenue_target, branch_savings_target FROM depot_settings WHERE id = 1');
    const [[savings]] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN type='setoran' THEN amount ELSE -amount END), 0) AS total_savings FROM branch_savings`
    );

    const netProfit = Number(financeStats.total_income) - Number(financeStats.total_expense);

    res.json({
      success: true,
      data: {
        period,
        sales: {
          totalGallons: Number(salesStats.total_gallons),
          totalRevenue: Number(salesStats.total_revenue),
          totalTransactions: Number(salesStats.total_transactions),
          roGallons: Number(salesStats.ro_gallons),
          alkalineGallons: Number(salesStats.alkaline_gallons),
        },
        finances: {
          totalIncome: Number(financeStats.total_income),
          totalExpense: Number(financeStats.total_expense),
          netProfit,
        },
        productions: {
          totalProducedGallons: Number(productionStats.total_produced_gallons),
          totalLiters: Number(productionStats.total_liters),
        },
        targets: {
          dailySalesTarget: Number(settings?.daily_sales_target || 80),
          monthlyRevenueTarget: Number(settings?.monthly_revenue_target || 12000000),
          branchSavingsTarget: Number(settings?.branch_savings_target || 25000000),
          branchSavingsCollected: Number(savings.total_savings),
        },
        dailyBreakdown,
        editedOrCancelled,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// 13. ACTIVITY LOGS (PENGAWASAN KARYAWAN)
// ==========================================
app.get('/api/activity-logs', authenticate, requireOwner, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { user_id, module, action, start_date, end_date } = req.query;

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(user_name LIKE ? OR description LIKE ? OR module LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (user_id) {
      conditions.push('user_id = ?');
      params.push(user_id);
    }
    if (module) {
      conditions.push('module = ?');
      params.push(module);
    }
    if (action) {
      conditions.push('action = ?');
      params.push(action);
    }
    if (start_date) {
      conditions.push('DATE(created_at) >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('DATE(created_at) <= ?');
      params.push(end_date);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM activity_logs ${where}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM activity_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    const { attendance_date, clock_in_time, clock_out_time, status, notes } = req.body;
    const dateVal = attendance_date || existing.attendance_date;
    const formatDT = (timeStr) => {
      if (!timeStr) return null;
      if (String(timeStr).includes(' ')) return timeStr;
      return `${dateVal} ${String(timeStr).slice(0, 5)}:00`;
    };

    const newIn = clock_in_time !== undefined ? formatDT(clock_in_time) : existing.clock_in_time;
    const newOut = clock_out_time !== undefined ? formatDT(clock_out_time) : existing.clock_out_time;

    await pool.query(
      `UPDATE attendances SET attendance_date=?, clock_in_time=?, clock_out_time=?, status=?, notes=? WHERE id=?`,
      [dateVal, newIn, newOut, status || existing.status, notes ?? existing.notes, id]
    );

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'UPDATE',
      module: 'absensi',
      targetId: Number(id),
      description: `Mengedit data absensi #${id} (${status || existing.status})`,
    });

    const [[updated]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data absensi berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/attendance/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan' });

    await pool.query('DELETE FROM attendances WHERE id = ?', [id]);
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'DELETE',
      module: 'absensi',
      targetId: Number(id),
      description: `Menghapus data absensi tanggal ${existing.attendance_date} (user #${existing.user_id})`,
    });
    res.json({ success: true, message: 'Data absensi berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


// ==========================================
// 14. SISTEM TITIP GALON WARUNG & POIN REWARD
// ==========================================
const computeWarungLevel = (lifetimePoints, settings) => {
  const pts = Number(lifetimePoints || 0);
  const silverMin = Number(settings?.silver_min ?? 1000);
  const goldMin = Number(settings?.gold_min ?? 2500);
  const platinumMin = Number(settings?.platinum_min ?? 5000);
  if (pts >= platinumMin) return { level: 'Platinum', bonusPct: Number(settings?.platinum_bonus_pct ?? 30), nextMin: null };
  if (pts >= goldMin) return { level: 'Gold', bonusPct: Number(settings?.gold_bonus_pct ?? 20), nextMin: platinumMin };
  if (pts >= silverMin) return { level: 'Silver', bonusPct: Number(settings?.silver_bonus_pct ?? 10), nextMin: goldMin };
  return { level: 'Bronze', bonusPct: 0, nextMin: silverMin };
};

app.get('/api/warungs', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { has_receivable } = req.query;

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(name LIKE ? OR owner_name LIKE ? OR phone LIKE ? OR address LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (has_receivable === '1') {
      conditions.push('receivable_balance > 0');
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM warungs ${where}`, params);
    const [rows] = await pool.query(
      `SELECT * FROM warungs ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const [[summary]] = await pool.query(
      `SELECT COUNT(*) AS total_warungs,
              COALESCE(SUM(total_consigned), 0) AS total_consigned,
              COALESCE(SUM(total_sold), 0) AS total_sold,
              COALESCE(SUM(stock_filled), 0) AS total_stock_filled,
              COALESCE(SUM(stock_empty), 0) AS total_stock_empty,
              COALESCE(SUM(receivable_balance), 0) AS total_receivable
       FROM warungs`
    );
    const [[ptSettings]] = await pool.query('SELECT * FROM point_settings WHERE id = 1');

    const enriched = rows.map((w) => ({
      ...w,
      ...computeWarungLevel(w.lifetime_points, ptSettings),
    }));

    res.json({
      success: true,
      summary: {
        totalWarungs: Number(summary.total_warungs),
        totalConsigned: Number(summary.total_consigned),
        totalSold: Number(summary.total_sold),
        totalStockFilled: Number(summary.total_stock_filled),
        totalStockEmpty: Number(summary.total_stock_empty),
        totalReceivable: Number(summary.total_receivable),
      },
      data: enriched,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/warungs', authenticate, requireOwner, async (req, res) => {
  try {
    const { name, owner_name = '', phone = '', address = '', latitude = null, longitude = null, price_per_gallon = 5000 } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Nama warung wajib diisi' });
    }
    const [result] = await pool.query(
      `INSERT INTO warungs (name, owner_name, phone, address, latitude, longitude, price_per_gallon)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [String(name).trim(), owner_name, phone, address, latitude || null, longitude || null, Number(price_per_gallon) || 5000]
    );
    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CREATE',
      module: 'warung',
      targetId: result.insertId,
      description: `Menambahkan mitra warung: ${name}`,
    });
    const [[created]] = await pool.query('SELECT * FROM warungs WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, data: created, message: 'Warung berhasil ditambahkan' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/warungs/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const [[existing]] = await pool.query('SELECT * FROM warungs WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, message: 'Warung tidak ditemukan' });
    const { name, owner_name, phone, address, latitude, longitude, price_per_gallon, is_active } = req.body;
    await pool.query(
      `UPDATE warungs SET name=?, owner_name=?, phone=?, address=?, latitude=?, longitude=?, price_per_gallon=?, is_active=? WHERE id=?`,
      [
        name ? String(name).trim() : existing.name,
        owner_name ?? existing.owner_name,
        phone ?? existing.phone,
        address ?? existing.address,
        latitude ?? existing.latitude,
        longitude ?? existing.longitude,
        price_per_gallon !== undefined ? Number(price_per_gallon) : existing.price_per_gallon,
        is_active !== undefined ? Number(is_active) : existing.is_active,
        id,
      ]
    );
    const [[updated]] = await pool.query('SELECT * FROM warungs WHERE id = ?', [id]);
    res.json({ success: true, data: updated, message: 'Data warung diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/warungs/:id', authenticate, requireOwner, async (req, res) => {
  try {
    await pool.query('DELETE FROM warungs WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Warung berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Warung Transactions: titip | jual | bayar | kembali_kosong
app.get('/api/warung-transactions', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { warung_id, type, start_date, end_date } = req.query;

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(w.name LIKE ? OR t.notes LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (warung_id) {
      conditions.push('t.warung_id = ?');
      params.push(warung_id);
    }
    if (type) {
      conditions.push('t.type = ?');
      params.push(type);
    }
    if (start_date) {
      conditions.push('t.transaction_date >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('t.transaction_date <= ?');
      params.push(end_date);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM warung_transactions t JOIN warungs w ON t.warung_id = w.id ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT t.*, w.name AS warung_name, u.name AS created_by_name
       FROM warung_transactions t
       JOIN warungs w ON t.warung_id = w.id
       LEFT JOIN users u ON t.created_by = u.id
       ${where}
       ORDER BY t.transaction_date DESC, t.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/warung-transactions', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { warung_id, type, quantity = 0, paid_amount = 0, notes = '', transaction_date } = req.body;
    if (!warung_id || !['titip', 'jual', 'bayar', 'kembali_kosong'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Warung dan jenis transaksi wajib valid' });
    }
    const [[warung]] = await conn.query('SELECT * FROM warungs WHERE id = ?', [warung_id]);
    if (!warung) return res.status(404).json({ success: false, message: 'Warung tidak ditemukan' });

    const qty = parseInt(quantity, 10) || 0;
    const paid = parseFloat(paid_amount) || 0;
    const dateStr = transaction_date || new Date().toISOString().slice(0, 10);
    const price = Number(warung.price_per_gallon || 5000);
    let totalAmount = 0;
    let pointsEarned = 0;

    await conn.beginTransaction();

    if (type === 'titip') {
      if (qty <= 0) throw new Error('Jumlah galon titipan minimal 1');
      // Titip galon: stok warung bertambah, stok pusat berkurang, BELUM mendapat poin
      await conn.query(
        'UPDATE warungs SET stock_filled = stock_filled + ?, total_consigned = total_consigned + ? WHERE id = ?',
        [qty, qty, warung_id]
      );
      await conn.query(
        'UPDATE gallon_stock SET filled_count = GREATEST(0, filled_count - ?) WHERE id = 1',
        [qty]
      );
    } else if (type === 'jual') {
      if (qty <= 0) throw new Error('Jumlah galon terjual minimal 1');
      if (warung.stock_filled < qty) {
        throw new Error(`Stok galon titipan di ${warung.name} hanya tersisa ${warung.stock_filled} galon`);
      }
      totalAmount = qty * price;
      const receivableDelta = totalAmount - paid;

      // Hitung poin otomatis + bonus level + promo multiplier
      const [[ptSettings]] = await conn.query('SELECT * FROM point_settings WHERE id = 1');
      const { bonusPct } = computeWarungLevel(warung.lifetime_points, ptSettings);
      const basePts = qty * Number(ptSettings?.points_per_gallon || 10);
      const multiplier = Number(ptSettings?.promo_multiplier || 1);
      pointsEarned = Math.round(basePts * multiplier * (1 + bonusPct / 100));

      await conn.query(
        `UPDATE warungs SET
          stock_filled = stock_filled - ?,
          stock_empty = stock_empty + ?,
          total_sold = total_sold + ?,
          receivable_balance = GREATEST(0, receivable_balance + ?),
          points_balance = points_balance + ?,
          lifetime_points = lifetime_points + ?
         WHERE id = ?`,
        [qty, qty, qty, receivableDelta, pointsEarned, pointsEarned, warung_id]
      );

      if (paid > 0) {
        await conn.query(
          `INSERT INTO finances (type, category, description, amount, payment_method, transaction_date, created_by)
           VALUES ('masuk', 'Penjualan Warung', ?, ?, 'tunai', ?, ?)`,
          [`Setoran penjualan ${warung.name} (${qty} galon)`, paid, dateStr, req.user.id]
        );
      }

      if (pointsEarned > 0) {
        await conn.query(
          `INSERT INTO point_logs (warung_id, type, points, description, created_by)
           VALUES (?, 'earn', ?, ?, ?)`,
          [warung_id, pointsEarned, `Penjualan ${qty} galon (${ptSettings?.promo_name || 'Reguler'})`, req.user.id]
        );
      }
    } else if (type === 'bayar') {
      if (paid <= 0) throw new Error('Nominal pembayaran harus lebih dari 0');
      totalAmount = paid;
      await conn.query(
        'UPDATE warungs SET receivable_balance = GREATEST(0, receivable_balance - ?) WHERE id = ?',
        [paid, warung_id]
      );
      await conn.query(
        `INSERT INTO finances (type, category, description, amount, payment_method, transaction_date, created_by)
         VALUES ('masuk', 'Pelunasan Piutang Warung', ?, ?, 'tunai', ?, ?)`,
        [`Bayar tagihan ${warung.name}`, paid, dateStr, req.user.id]
      );
    } else if (type === 'kembali_kosong') {
      if (qty <= 0) throw new Error('Jumlah galon kosong kembali minimal 1');
      // Galon kosong kembali: tidak mendapat poin tambahan
      await conn.query(
        'UPDATE warungs SET stock_empty = GREATEST(0, stock_empty - ?), total_empty_returned = total_empty_returned + ? WHERE id = ?',
        [qty, qty, warung_id]
      );
      await conn.query('UPDATE gallon_stock SET empty_count = empty_count + ? WHERE id = 1', [qty]);
    }

    const [txRes] = await conn.query(
      `INSERT INTO warung_transactions (warung_id, type, quantity, price_per_gallon, total_amount, paid_amount, points_earned, notes, transaction_date, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [warung_id, type, qty, price, totalAmount, paid, pointsEarned, notes, dateStr, req.user.id]
    );

    await conn.commit();

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'CREATE',
      module: 'warung',
      targetId: txRes.insertId,
      description: `Transaksi warung ${warung.name} (${type}, qty ${qty}, bayar Rp ${paid.toLocaleString('id-ID')}, poin +${pointsEarned})`,
    });

    res.status(201).json({
      success: true,
      message: type === 'jual' && pointsEarned > 0
        ? `Penjualan dicatat! ${warung.name} mendapat +${pointsEarned} poin`
        : 'Transaksi warung berhasil dicatat',
    });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

// Points Settings, Rewards, Redeem & Logs
const getPointLimitStatus = (pointsBalance, pointLimit) => {
  const pts = Number(pointsBalance || 0);
  const limit = Math.max(1, Number(pointLimit || 1000));
  if (pts >= limit) return 'red';
  if (pts >= limit * 0.7) return 'yellow';
  return 'green';
};

app.get('/api/points/overview', authenticate, async (req, res) => {
  try {
    const [[settings]] = await pool.query('SELECT * FROM point_settings WHERE id = 1');
    const ptLimit = Number(settings?.point_limit || 1000);
    const [rewards] = await pool.query('SELECT * FROM point_rewards ORDER BY points_required ASC');
    const [warungs] = await pool.query('SELECT id, name, owner_name, points_balance, lifetime_points FROM warungs ORDER BY points_balance DESC');
    const [customers] = await pool.query('SELECT id, name, phone, points_balance, lifetime_points FROM customers WHERE id > 1 ORDER BY points_balance DESC');
    const enrichedWarungs = warungs.map((w) => ({
      ...w,
      ...computeWarungLevel(w.lifetime_points, settings),
      limitStatus: getPointLimitStatus(w.points_balance, ptLimit),
    }));
    const enrichedCustomers = customers.map((c) => ({
      ...c,
      ...computeWarungLevel(c.lifetime_points, settings),
      limitStatus: getPointLimitStatus(c.points_balance, ptLimit),
    }));
    res.json({
      success: true,
      data: { settings, rewards, warungs: enrichedWarungs, customers: enrichedCustomers },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/points/settings', authenticate, requireOwner, async (req, res) => {
  try {
    const { points_per_gallon, point_limit, silver_min, gold_min, platinum_min, silver_bonus_pct, gold_bonus_pct, platinum_bonus_pct, promo_multiplier, promo_name } = req.body;
    await pool.query(
      `UPDATE point_settings SET
        points_per_gallon = COALESCE(?, points_per_gallon),
        point_limit = COALESCE(?, point_limit),
        silver_min = COALESCE(?, silver_min),
        gold_min = COALESCE(?, gold_min),
        platinum_min = COALESCE(?, platinum_min),
        silver_bonus_pct = COALESCE(?, silver_bonus_pct),
        gold_bonus_pct = COALESCE(?, gold_bonus_pct),
        platinum_bonus_pct = COALESCE(?, platinum_bonus_pct),
        promo_multiplier = COALESCE(?, promo_multiplier),
        promo_name = COALESCE(?, promo_name)
       WHERE id = 1`,
      [points_per_gallon, point_limit, silver_min, gold_min, platinum_min, silver_bonus_pct, gold_bonus_pct, platinum_bonus_pct, promo_multiplier, promo_name]
    );
    const [[updated]] = await pool.query('SELECT * FROM point_settings WHERE id = 1');
    res.json({ success: true, data: updated, message: 'Pengaturan poin berhasil disimpan' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/points/rewards', authenticate, requireOwner, async (req, res) => {
  try {
    const { name, description = '', points_required } = req.body;
    if (!name || !points_required || Number(points_required) <= 0) {
      return res.status(400).json({ success: false, message: 'Nama hadiah dan poin wajib diisi' });
    }
    await pool.query('INSERT INTO point_rewards (name, description, points_required) VALUES (?, ?, ?)', [name, description, Number(points_required)]);
    res.status(201).json({ success: true, message: 'Hadiah poin berhasil ditambahkan' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/points/rewards/:id', authenticate, requireOwner, async (req, res) => {
  try {
    const { name, description, points_required, is_active } = req.body;
    await pool.query(
      'UPDATE point_rewards SET name=COALESCE(?, name), description=COALESCE(?, description), points_required=COALESCE(?, points_required), is_active=COALESCE(?, is_active) WHERE id=?',
      [name, description, points_required, is_active, req.params.id]
    );
    res.json({ success: true, message: 'Hadiah berhasil diperbarui' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/points/rewards/:id', authenticate, requireOwner, async (req, res) => {
  try {
    await pool.query('DELETE FROM point_rewards WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Hadiah berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/points/redeem', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { warung_id = null, customer_id = null, reward_id = null, cashback_mode = false } = req.body;
    const [[settings]] = await conn.query('SELECT point_limit FROM point_settings WHERE id = 1');
    const ptLimit = Number(settings?.point_limit || 1000);

    let reward = null;
    if (reward_id) {
      [[reward]] = await conn.query('SELECT * FROM point_rewards WHERE id = ? AND is_active = 1', [reward_id]);
      if (!reward) return res.status(404).json({ success: false, message: 'Hadiah tidak ditemukan' });
    } else if (!cashback_mode) {
      return res.status(400).json({ success: false, message: 'Pilih hadiah atau mode cashback' });
    }

    const requiredPts = reward ? Number(reward.points_required) : ptLimit;
    const label = reward ? reward.name : 'Cashback Limit Poin';

    if (customer_id) {
      const [[cust]] = await conn.query('SELECT * FROM customers WHERE id = ?', [customer_id]);
      if (!cust) return res.status(404).json({ success: false, message: 'Pelanggan tidak ditemukan' });
      if (cust.points_balance < requiredPts) {
        return res.status(400).json({ success: false, message: `Poin ${cust.name} (${cust.points_balance}) belum mencapai ${requiredPts} poin` });
      }
      const oldPts = Number(cust.points_balance);
      await conn.beginTransaction();
      // Reset poin ke 0 (poin lama dihapus / mulai dari awal setelah cashback diberikan)
      await conn.query('UPDATE customers SET points_balance = 0, lifetime_points = 0 WHERE id = ?', [customer_id]);
      await conn.query(
        `INSERT INTO point_logs (customer_id, type, points, reward_id, reward_name, description, created_by)
         VALUES (?, 'redeem', ?, ?, ?, ?, ?)`,
        [customer_id, -oldPts, reward?.id || null, label, `${label} diberikan — poin direset ke 0`, req.user.id]
      );
      await conn.commit();
      await logActivity({
        userId: req.user.id,
        userName: req.user.name,
        action: 'REDEEM',
        module: 'poin',
        targetId: Number(customer_id),
        description: `Pelanggan ${cust.name} menerima ${label} (${oldPts} poin direset ke 0)`,
      });
      return res.json({ success: true, message: `${label} diberikan untuk ${cust.name}! Poin otomatis direset ke 0.` });
    }

    const [[warung]] = await conn.query('SELECT * FROM warungs WHERE id = ?', [warung_id]);
    if (!warung) {
      return res.status(404).json({ success: false, message: 'Warung atau pelanggan tidak ditemukan' });
    }
    if (warung.points_balance < requiredPts) {
      return res.status(400).json({ success: false, message: `Poin ${warung.name} (${warung.points_balance}) belum mencapai ${requiredPts} poin` });
    }

    const oldPts = Number(warung.points_balance);
    await conn.beginTransaction();
    // Reset poin ke 0 (poin lama dihapus / mulai dari awal setelah cashback diberikan)
    await conn.query('UPDATE warungs SET points_balance = 0, lifetime_points = 0 WHERE id = ?', [warung_id]);
    await conn.query(
      `INSERT INTO point_logs (warung_id, type, points, reward_id, reward_name, description, created_by)
       VALUES (?, 'redeem', ?, ?, ?, ?, ?)`,
      [warung_id, -oldPts, reward?.id || null, label, `${label} diberikan — poin direset ke 0`, req.user.id]
    );
    await conn.commit();

    await logActivity({
      userId: req.user.id,
      userName: req.user.name,
      action: 'REDEEM',
      module: 'poin',
      targetId: Number(warung_id),
      description: `${warung.name} menerima ${label} (${oldPts} poin direset ke 0)`,
    });

    res.json({ success: true, message: `${label} diberikan untuk ${warung.name}! Poin otomatis direset ke 0.` });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
});

app.get('/api/points/logs', authenticate, async (req, res) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const { warung_id, customer_id, type, start_date, end_date } = req.query;

    const conditions = [];
    const params = [];
    if (search) {
      conditions.push('(COALESCE(w.name, c.name) LIKE ? OR l.description LIKE ? OR l.reward_name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (warung_id) {
      conditions.push('l.warung_id = ?');
      params.push(warung_id);
    }
    if (customer_id) {
      conditions.push('l.customer_id = ?');
      params.push(customer_id);
    }
    if (type) {
      conditions.push('l.type = ?');
      params.push(type);
    }
    if (start_date) {
      conditions.push('DATE(l.created_at) >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('DATE(l.created_at) <= ?');
      params.push(end_date);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM point_logs l LEFT JOIN warungs w ON l.warung_id = w.id LEFT JOIN customers c ON l.customer_id = c.id ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT l.*,
              COALESCE(w.name, c.name) AS member_name,
              IF(l.warung_id IS NOT NULL, 'Warung', 'Pelanggan Ecer') AS member_type,
              u.name AS created_by_name
       FROM point_logs l
       LEFT JOIN warungs w ON l.warung_id = w.id
       LEFT JOIN customers c ON l.customer_id = c.id
       LEFT JOIN users u ON l.created_by = u.id
       ${where}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ success: false, message: err.message || 'Terjadi kesalahan pada server' });
});

app.listen(PORT, () => {
  console.log(`Zakihu Water API running on http://localhost:${PORT}`);
});
