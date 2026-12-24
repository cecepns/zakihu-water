-- Reset Production Data (Menghapus seluruh data transaksi dummy sebelum serah terima ke client)
-- Akun user, pengaturan depo, dan daftar mesin tetap dipertahankan.

USE zakihu_water;

SET FOREIGN_KEY_CHECKS = 0;

TRUNCATE TABLE sales;
TRUNCATE TABLE finances;
TRUNCATE TABLE gallon_stock_logs;
TRUNCATE TABLE productions;
TRUNCATE TABLE machine_maintenance_logs;
TRUNCATE TABLE attendances;
TRUNCATE TABLE attendance_requests;
TRUNCATE TABLE branch_savings;
TRUNCATE TABLE activity_logs;

-- Reset ringkasan stok galon ke 0
UPDATE gallon_stock
SET empty_count = 0, filled_count = 0, damaged_count = 0, lost_count = 0
WHERE id = 1;

-- Pertahankan hanya "Pelanggan Umum" (id = 1)
DELETE FROM customers WHERE id > 1;
ALTER TABLE customers AUTO_INCREMENT = 2;

SET FOREIGN_KEY_CHECKS = 1;
