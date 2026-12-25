-- Zakihu Water - Sistem Kontrol Depo Air & Absensi Karyawan
-- Database Schema & Sample Seed Data

CREATE DATABASE IF NOT EXISTS zakihu_water CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE zakihu_water;

-- 1. Users (Pemilik & Karyawan)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(100) NULL,
  phone VARCHAR(25) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('owner', 'employee') NOT NULL DEFAULT 'employee',
  position VARCHAR(60) NOT NULL DEFAULT 'Operator Depo',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 2. Depot & Attendance Settings
CREATE TABLE IF NOT EXISTS depot_settings (
  id INT PRIMARY KEY DEFAULT 1,
  depot_name VARCHAR(120) NOT NULL DEFAULT 'Zakihu Water',
  address TEXT NULL,
  latitude DECIMAL(10, 7) NOT NULL DEFAULT -6.2000000,
  longitude DECIMAL(10, 7) NOT NULL DEFAULT 106.8166667,
  radius_meters INT NOT NULL DEFAULT 150,
  work_start_time TIME NOT NULL DEFAULT '08:00:00',
  work_end_time TIME NOT NULL DEFAULT '17:00:00',
  late_tolerance_minutes INT NOT NULL DEFAULT 10,
  work_days ENUM('senin-sabtu', 'senin-minggu', 'senin-jumat') NOT NULL DEFAULT 'senin-sabtu',
  daily_sales_target INT NOT NULL DEFAULT 80,
  monthly_revenue_target DECIMAL(15,2) NOT NULL DEFAULT 12000000.00,
  branch_savings_target DECIMAL(15,2) NOT NULL DEFAULT 25000000.00,
  default_ro_price DECIMAL(12,2) NOT NULL DEFAULT 5000.00,
  default_alkaline_price DECIMAL(12,2) NOT NULL DEFAULT 7000.00,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 3. Customers
CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(25) NULL,
  address TEXT NULL,
  notes VARCHAR(255) NULL,
  points_balance INT NOT NULL DEFAULT 0,
  lifetime_points INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Sales (Penjualan Galon)
CREATE TABLE IF NOT EXISTS sales (
  id INT AUTO_INCREMENT PRIMARY KEY,
  invoice_no VARCHAR(40) NOT NULL UNIQUE,
  customer_id INT NULL,
  customer_name VARCHAR(100) NOT NULL DEFAULT 'Pelanggan Umum',
  water_type ENUM('RO', 'Alkaline') NOT NULL DEFAULT 'RO',
  quantity INT NOT NULL DEFAULT 1,
  price_per_gallon DECIMAL(12,2) NOT NULL DEFAULT 5000.00,
  total_amount DECIMAL(15,2) NOT NULL,
  payment_method ENUM('tunai', 'transfer') NOT NULL DEFAULT 'tunai',
  transaction_type ENUM('ambil_di_depo', 'antar_pelanggan') NOT NULL DEFAULT 'ambil_di_depo',
  status ENUM('selesai', 'diedit', 'dibatalkan') NOT NULL DEFAULT 'selesai',
  notes VARCHAR(255) NULL,
  created_by INT NULL,
  updated_by INT NULL,
  sale_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 5. Finances (Kas Masuk & Kas Keluar)
CREATE TABLE IF NOT EXISTS finances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type ENUM('masuk', 'keluar') NOT NULL,
  category VARCHAR(80) NOT NULL,
  description VARCHAR(255) NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  payment_method ENUM('tunai', 'transfer') NOT NULL DEFAULT 'tunai',
  reference_sale_id INT NULL,
  transaction_date DATE NOT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (reference_sale_id) REFERENCES sales(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 6. Gallon Stock Summary & Logs
CREATE TABLE IF NOT EXISTS gallon_stock (
  id INT PRIMARY KEY DEFAULT 1,
  empty_count INT NOT NULL DEFAULT 0,
  filled_count INT NOT NULL DEFAULT 0,
  damaged_count INT NOT NULL DEFAULT 0,
  lost_count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS gallon_stock_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  movement_type ENUM('kosong_masuk', 'pengisian', 'penjualan', 'rusak', 'hilang', 'penyesuaian') NOT NULL,
  quantity INT NOT NULL,
  notes VARCHAR(255) NULL,
  created_by INT NULL,
  movement_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 7. Productions (Produksi Air Harian)
CREATE TABLE IF NOT EXISTS productions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  water_type ENUM('RO', 'Alkaline') NOT NULL DEFAULT 'RO',
  quantity_gallons INT NOT NULL DEFAULT 0,
  volume_liters DECIMAL(10,2) NOT NULL DEFAULT 0,
  tds_value DECIMAL(6,2) NULL,
  ph_value DECIMAL(4,2) NULL,
  source_water VARCHAR(100) NULL DEFAULT 'Sumur Bor / PDAM',
  notes VARCHAR(255) NULL,
  production_date DATE NOT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 8. Machines (Mesin RO & Alkaline + Filter)
CREATE TABLE IF NOT EXISTS machines (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  machine_type ENUM('RO', 'Alkaline', 'Filter', 'UV') NOT NULL DEFAULT 'RO',
  brand_model VARCHAR(120) NULL,
  status ENUM('normal', 'perlu_servis', 'dalam_perawatan') NOT NULL DEFAULT 'normal',
  maintenance_interval_days INT NOT NULL DEFAULT 30,
  last_maintenance_date DATE NULL,
  next_maintenance_date DATE NULL,
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS machine_maintenance_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  machine_id INT NOT NULL,
  action_type VARCHAR(100) NOT NULL,
  description TEXT NULL,
  cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  performed_by INT NULL,
  maintenance_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE,
  FOREIGN KEY (performed_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 9. Attendances (Absensi GPS + Selfie + Waktu Otomatis)
CREATE TABLE IF NOT EXISTS attendances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  attendance_date DATE NOT NULL,
  clock_in_time DATETIME NULL,
  clock_in_lat DECIMAL(10, 7) NULL,
  clock_in_lng DECIMAL(10, 7) NULL,
  clock_in_distance_m INT NULL,
  clock_in_photo VARCHAR(255) NULL,
  clock_out_time DATETIME NULL,
  clock_out_lat DECIMAL(10, 7) NULL,
  clock_out_lng DECIMAL(10, 7) NULL,
  clock_out_distance_m INT NULL,
  clock_out_photo VARCHAR(255) NULL,
  status ENUM('hadir', 'terlambat', 'izin', 'sakit', 'alpha', 'koreksi') NOT NULL DEFAULT 'hadir',
  is_late TINYINT(1) NOT NULL DEFAULT 0,
  late_minutes INT NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_user_date (user_id, attendance_date),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 10. Attendance Corrections & Leave Requests
CREATE TABLE IF NOT EXISTS attendance_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  request_type ENUM('izin', 'sakit', 'koreksi_masuk', 'koreksi_pulang', 'koreksi_gps') NOT NULL,
  request_date DATE NOT NULL,
  requested_time TIME NULL,
  reason TEXT NOT NULL,
  attachment_photo VARCHAR(255) NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  reviewed_by INT NULL,
  review_note VARCHAR(255) NULL,
  reviewed_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 11. Branch Savings (Tabungan Cabang Baru)
CREATE TABLE IF NOT EXISTS branch_savings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type ENUM('setoran', 'penarikan') NOT NULL DEFAULT 'setoran',
  amount DECIMAL(15,2) NOT NULL,
  description VARCHAR(255) NOT NULL,
  saving_date DATE NOT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 12. Activity Logs (Pengawasan & Audit Trail)
CREATE TABLE IF NOT EXISTS activity_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  user_name VARCHAR(100) NULL,
  action VARCHAR(60) NOT NULL,
  module VARCHAR(60) NOT NULL,
  target_id INT NULL,
  description TEXT NOT NULL,
  old_value TEXT NULL,
  new_value TEXT NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 13. Water Meters (Meteran Air Depo: m3 -> Liter -> Galon 19L)
CREATE TABLE IF NOT EXISTS water_meters (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reading_date DATE NOT NULL,
  meter_start DECIMAL(12, 3) NOT NULL DEFAULT 0,
  meter_end DECIMAL(12, 3) NOT NULL DEFAULT 0,
  usage_m3 DECIMAL(12, 3) NOT NULL DEFAULT 0,
  usage_liters DECIMAL(12, 2) NOT NULL DEFAULT 0,
  estimated_gallons INT NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- ==========================================
-- SEED DATA
-- Password default untuk semua akun demo: "password123"
-- Hash bcryptjs: $2a$10$nMAHQFQLlBgzotzvM2WDFuHT9wzAB6g1f39ep8sVD.IC3B7fZBC3u
-- ==========================================

INSERT IGNORE INTO users (id, name, username, email, phone, password_hash, role, position, is_active) VALUES
(1, 'H. Ahmad (Pemilik)', 'pemilik', 'pemilik@zakihuwater.id', '081319834533', '$2a$10$nMAHQFQLlBgzotzvM2WDFuHT9wzAB6g1f39ep8sVD.IC3B7fZBC3u', 'owner', 'Pemilik Depo', 1),
(2, 'Budi Santoso', 'budi', 'budi@zakihuwater.id', '081234567890', '$2a$10$nMAHQFQLlBgzotzvM2WDFuHT9wzAB6g1f39ep8sVD.IC3B7fZBC3u', 'employee', 'Operator & Pengantar', 1),
(3, 'Rizky Pratama', 'rizky', 'rizky@zakihuwater.id', '081298765432', '$2a$10$nMAHQFQLlBgzotzvM2WDFuHT9wzAB6g1f39ep8sVD.IC3B7fZBC3u', 'employee', 'Operator Produksi', 1);

INSERT IGNORE INTO depot_settings (id, depot_name, address, latitude, longitude, radius_meters, work_start_time, work_end_time, late_tolerance_minutes, work_days, daily_sales_target, monthly_revenue_target, branch_savings_target, default_ro_price, default_alkaline_price) VALUES
(1, 'Depo Zakihu Water Pusat', 'Jl. Raya Depo Air No. 12, Jakarta', -6.2000000, 106.8166667, 150, '08:00:00', '17:00:00', 10, 'senin-sabtu', 80, 12000000.00, 25000000.00, 5000.00, 7000.00);

INSERT IGNORE INTO customers (id, name, phone, address, notes) VALUES
(1, 'Pelanggan Umum', '-', 'Ambil di Depo', 'Walk-in customer'),
(2, 'Ibu Siti Rahma', '081311223344', 'Blok A No. 14', 'Langganan RO 4 galon/minggu'),
(3, 'Warung Berkah', '081322334455', 'Jl. Melati No. 8', 'Antar pagi hari'),
(4, 'Pak Hendra', '081344556677', 'Perum Griya Asri B2', 'Langganan Alkaline'),
(5, 'Klinik Sehat Sentosa', '081355667788', 'Jl. Kesehatan No. 21', 'Langganan RO 10 galon');

INSERT IGNORE INTO gallon_stock (id, empty_count, filled_count, damaged_count, lost_count) VALUES
(1, 45, 65, 3, 1);

INSERT IGNORE INTO gallon_stock_logs (id, movement_type, quantity, notes, created_by, movement_date) VALUES
(1, 'kosong_masuk', 114, 'Stok awal galon depo Zakihu Water', 1, CURDATE() - INTERVAL 7 DAY),
(2, 'pengisian', 65, 'Pengisian galon siap jual (RO & Alkaline)', 3, CURDATE() - INTERVAL 1 DAY),
(3, 'rusak', 3, 'Galon pecah / retak saat pencucian', 2, CURDATE() - INTERVAL 1 DAY),
(4, 'hilang', 1, 'Galon belum kembali dari pelanggan', 2, CURDATE());

INSERT IGNORE INTO machines (id, name, machine_type, brand_model, status, maintenance_interval_days, last_maintenance_date, next_maintenance_date, notes) VALUES
(1, 'Mesin RO Utama 2000 GPD', 'RO', 'Aquatech RO-2000', 'normal', 30, CURDATE() - INTERVAL 15 DAY, CURDATE() + INTERVAL 15 DAY, 'Tekanan membran normal 150 PSI'),
(2, 'Mesin Alkaline Bio-Energy', 'Alkaline', 'Zakihu Alkaline Pro-8', 'normal', 30, CURDATE() - INTERVAL 20 DAY, CURDATE() + INTERVAL 10 DAY, 'pH stabil di 8.5 - 9.0'),
(3, 'Filter Sedimen & Carbon Block', 'Filter', 'CTO 20 Inch Dual Stage', 'perlu_servis', 14, CURDATE() - INTERVAL 15 DAY, CURDATE() - INTERVAL 1 DAY, 'Jadwal cuci/ganti filter sedimen'),
(4, 'Lampu UV Sterilizer 12 GPM', 'UV', 'Viqua Sterilight 12G', 'normal', 90, CURDATE() - INTERVAL 40 DAY, CURDATE() + INTERVAL 50 DAY, 'Intensitas UV baik');

INSERT IGNORE INTO sales (invoice_no, customer_id, customer_name, water_type, quantity, price_per_gallon, total_amount, payment_method, transaction_type, status, notes, created_by, sale_date) VALUES
('INV-ZW-001', 2, 'Ibu Siti Rahma', 'RO', 10, 5000.00, 50000.00, 'tunai', 'antar_pelanggan', 'selesai', 'Langganan mingguan', 2, CURDATE()),
('INV-ZW-002', 3, 'Warung Berkah', 'RO', 20, 5000.00, 100000.00, 'transfer', 'antar_pelanggan', 'selesai', 'Transfer BCA', 2, CURDATE()),
('INV-ZW-003', 4, 'Pak Hendra', 'Alkaline', 10, 7000.00, 70000.00, 'tunai', 'ambil_di_depo', 'selesai', 'Ambil langsung', 3, CURDATE()),
('INV-ZW-004', 1, 'Pelanggan Umum', 'RO', 10, 5000.00, 50000.00, 'tunai', 'ambil_di_depo', 'selesai', 'Walk-in sore', 2, CURDATE()),
('INV-ZW-005', 5, 'Klinik Sehat Sentosa', 'RO', 15, 5000.00, 75000.00, 'transfer', 'antar_pelanggan', 'selesai', 'Pengiriman rutin', 2, CURDATE() - INTERVAL 1 DAY);

INSERT IGNORE INTO finances (type, category, description, amount, payment_method, transaction_date, created_by) VALUES
('masuk', 'Penjualan Galon', 'Penjualan RO & Alkaline Harian', 270000.00, 'tunai', CURDATE(), 2),
('masuk', 'Penjualan Galon', 'Penjualan Klinik Sehat Sentosa', 75000.00, 'transfer', CURDATE() - INTERVAL 1 DAY, 2),
('keluar', 'Operasional', 'Bensin motor pengantar galon', 35000.00, 'tunai', CURDATE() - INTERVAL 1 DAY, 2),
('keluar', 'Listrik & Air', 'Token listrik depo', 150000.00, 'transfer', CURDATE() - INTERVAL 3 DAY, 1);

INSERT IGNORE INTO productions (water_type, quantity_gallons, volume_liters, tds_value, ph_value, source_water, notes, production_date, created_by) VALUES
('RO', 60, 1140.00, 12.5, 7.1, 'Sumur Bor + RO', 'Produksi pagi lancar', CURDATE(), 3),
('Alkaline', 25, 475.00, 45.0, 8.8, 'Output RO + Bio Alkaline', 'pH terukur 8.8', CURDATE(), 3),
('RO', 70, 1330.00, 11.8, 7.0, 'Sumur Bor + RO', 'Produksi kemarin', CURDATE() - INTERVAL 1 DAY, 3);

INSERT IGNORE INTO branch_savings (type, amount, description, saving_date, created_by) VALUES
('setoran', 5000000.00, 'Modal awal tabungan cabang ke-2', CURDATE() - INTERVAL 30 DAY, 1),
('setoran', 2500000.00, 'Sisihan laba bulan lalu', CURDATE() - INTERVAL 10 DAY, 1),
('setoran', 1000000.00, 'Tambahan kas tabungan cabang', CURDATE() - INTERVAL 2 DAY, 1);

INSERT IGNORE INTO attendances (user_id, attendance_date, clock_in_time, clock_in_lat, clock_in_lng, clock_in_distance_m, clock_out_time, clock_out_lat, clock_out_lng, clock_out_distance_m, status, is_late, late_minutes, notes) VALUES
(2, CURDATE() - INTERVAL 2 DAY, CONCAT(CURDATE() - INTERVAL 2 DAY, ' 07:55:00'), -6.2000100, 106.8166700, 12, CONCAT(CURDATE() - INTERVAL 2 DAY, ' 17:02:00'), -6.2000150, 106.8166800, 15, 'hadir', 0, 0, 'Hadir tepat waktu'),
(2, CURDATE() - INTERVAL 1 DAY, CONCAT(CURDATE() - INTERVAL 1 DAY, ' 08:15:00'), -6.2000200, 106.8166900, 22, CONCAT(CURDATE() - INTERVAL 1 DAY, ' 17:05:00'), -6.2000100, 106.8166750, 14, 'terlambat', 1, 15, 'Macet di jalan'),
(3, CURDATE() - INTERVAL 1 DAY, CONCAT(CURDATE() - INTERVAL 1 DAY, ' 07:58:00'), -6.2000050, 106.8166680, 8, CONCAT(CURDATE() - INTERVAL 1 DAY, ' 17:00:00'), -6.2000050, 106.8166680, 8, 'hadir', 0, 0, 'Hadir tepat waktu');

INSERT IGNORE INTO activity_logs (user_id, user_name, action, module, target_id, description) VALUES
(2, 'Budi Santoso', 'CREATE', 'penjualan', 1, 'Input penjualan INV-ZW-001 (10 galon RO - Rp 50.000)'),
(3, 'Rizky Pratama', 'CREATE', 'produksi', 1, 'Catat produksi RO 60 galon (1140 L, TDS 12.5)'),
(1, 'H. Ahmad (Pemilik)', 'CREATE', 'tabungan_cabang', 3, 'Setoran tabungan cabang Rp 1.000.000');

-- 14. Sistem Titip Galon Warung & Zakihu Reward Points
CREATE TABLE IF NOT EXISTS warungs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  owner_name VARCHAR(100) NULL,
  phone VARCHAR(25) NULL,
  address TEXT NULL,
  latitude DECIMAL(10, 7) NULL,
  longitude DECIMAL(10, 7) NULL,
  price_per_gallon DECIMAL(12, 2) NOT NULL DEFAULT 5000.00,
  stock_filled INT NOT NULL DEFAULT 0,
  stock_empty INT NOT NULL DEFAULT 0,
  total_consigned INT NOT NULL DEFAULT 0,
  total_sold INT NOT NULL DEFAULT 0,
  total_empty_returned INT NOT NULL DEFAULT 0,
  receivable_balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  points_balance INT NOT NULL DEFAULT 0,
  lifetime_points INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS warung_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  warung_id INT NOT NULL,
  type ENUM('titip', 'jual', 'bayar', 'kembali_kosong') NOT NULL,
  quantity INT NOT NULL DEFAULT 0,
  price_per_gallon DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  points_earned INT NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  transaction_date DATE NOT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warung_id) REFERENCES warungs(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS point_settings (
  id INT PRIMARY KEY DEFAULT 1,
  points_per_gallon INT NOT NULL DEFAULT 10,
  point_limit INT NOT NULL DEFAULT 1000,
  silver_min INT NOT NULL DEFAULT 1000,
  gold_min INT NOT NULL DEFAULT 2500,
  platinum_min INT NOT NULL DEFAULT 5000,
  silver_bonus_pct INT NOT NULL DEFAULT 10,
  gold_bonus_pct INT NOT NULL DEFAULT 20,
  platinum_bonus_pct INT NOT NULL DEFAULT 30,
  promo_multiplier DECIMAL(4, 2) NOT NULL DEFAULT 1.00,
  promo_name VARCHAR(120) NULL DEFAULT 'Reguler',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS point_rewards (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  points_required INT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS point_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  warung_id INT NULL,
  customer_id INT NULL,
  type ENUM('earn', 'redeem', 'adjust') NOT NULL,
  points INT NOT NULL,
  reward_id INT NULL,
  reward_name VARCHAR(120) NULL,
  description VARCHAR(255) NOT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warung_id) REFERENCES warungs(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  FOREIGN KEY (reward_id) REFERENCES point_rewards(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

INSERT IGNORE INTO point_settings (id, points_per_gallon, silver_min, gold_min, platinum_min, silver_bonus_pct, gold_bonus_pct, platinum_bonus_pct, promo_multiplier, promo_name)
VALUES (1, 10, 1000, 2500, 5000, 10, 20, 30, 1.00, 'Reguler');

INSERT IGNORE INTO point_rewards (id, name, description, points_required, is_active) VALUES
(1, 'Galon Gratis (1 Galon)', 'Tukar dengan 1 galon isi ulang gratis', 1000, 1),
(2, 'Voucher Potongan Harga Rp 25.000', 'Potongan tagihan setoran warung Rp 25.000', 500, 1),
(3, 'Paket Sembako', 'Paket kebutuhan pokok untuk mitra warung', 2000, 1),
(4, 'Merchandise Zakihu Water', 'Kaos / perlengkapan resmi Zakihu Water', 3000, 1);

INSERT IGNORE INTO warungs (id, name, owner_name, phone, address, price_per_gallon, stock_filled, stock_empty, total_consigned, total_sold, total_empty_returned, receivable_balance, points_balance, lifetime_points) VALUES
(1, 'Warung Rizki', 'Pak Rizki', '081311112222', 'Jl. Melati No. 10', 5000.00, 7, 0, 127, 120, 120, 50000.00, 1200, 1200),
(2, 'Warung Berkah', 'Bu Siti', '081333334444', 'Jl. Mawar Blok B2', 5000.00, 12, 3, 45, 30, 27, 25000.00, 300, 300);
