-- Migration 005: Add point_limit to point_settings for traffic-light alarm & cashback reset
USE zakihu_water;

ALTER TABLE point_settings
  ADD COLUMN IF NOT EXISTS point_limit INT NOT NULL DEFAULT 1000 AFTER points_per_gallon;
