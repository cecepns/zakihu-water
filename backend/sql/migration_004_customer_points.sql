-- Migration 004: Support Poin Pelanggan Ecer (Depo) di customers & point_logs
USE zakihu_water;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS points_balance INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lifetime_points INT NOT NULL DEFAULT 0;

ALTER TABLE point_logs
  MODIFY COLUMN warung_id INT NULL,
  ADD COLUMN IF NOT EXISTS customer_id INT NULL AFTER warung_id;

ALTER TABLE point_logs
  ADD CONSTRAINT fk_point_logs_customer
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE;
