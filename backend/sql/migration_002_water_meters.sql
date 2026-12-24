-- Migration 002: Add water_meters table for Depot Water Meter (m3 -> Liter -> 19L Gallon reconciliation)
USE zakihu_water;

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
