-- Migration 001: Seed initial gallon_stock_logs entries
-- Aman dijalankan pada database yang sudah ter-publish (idempoten, tidak mengubah data stok yang ada).

USE zakihu_water;

INSERT IGNORE INTO gallon_stock_logs (id, movement_type, quantity, notes, created_by, movement_date) VALUES
(1, 'kosong_masuk', 114, 'Stok awal galon depo Zakihu Water', 1, CURDATE() - INTERVAL 7 DAY),
(2, 'pengisian', 65, 'Pengisian galon siap jual (RO & Alkaline)', 3, CURDATE() - INTERVAL 1 DAY),
(3, 'rusak', 3, 'Galon pecah / retak saat pencucian', 2, CURDATE() - INTERVAL 1 DAY),
(4, 'hilang', 1, 'Galon belum kembali dari pelanggan', 2, CURDATE());
