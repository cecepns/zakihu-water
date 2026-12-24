-- Migration 003: Sistem Titip Galon Warung & Zakihu Reward Points
USE zakihu_water;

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
  warung_id INT NOT NULL,
  type ENUM('earn', 'redeem', 'adjust') NOT NULL,
  points INT NOT NULL,
  reward_id INT NULL,
  reward_name VARCHAR(120) NULL,
  description VARCHAR(255) NOT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warung_id) REFERENCES warungs(id) ON DELETE CASCADE,
  FOREIGN KEY (reward_id) REFERENCES point_rewards(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Seed default point settings & rewards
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
