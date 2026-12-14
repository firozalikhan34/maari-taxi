-- Run once on an existing MySQL/MariaDB database after a backup.
ALTER TABLE drivers MODIFY approval_status ENUM('pending', 'approved', 'declined', 'blocked') NOT NULL DEFAULT 'pending';
ALTER TABLE fare_rules ADD COLUMN toll_tax DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER night_charge;
ALTER TABLE bookings
  ADD COLUMN driver_paid_at VARCHAR(40) NULL,
  ADD COLUMN cash_collected_at VARCHAR(40) NULL;
ALTER TABLE bookings
  ADD COLUMN coupon_code VARCHAR(24) NULL,
  ADD COLUMN discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS coupons (
  code VARCHAR(24) PRIMARY KEY,
  discount_type ENUM('fixed', 'percent') NOT NULL,
  discount_value DECIMAL(10,2) NOT NULL,
  max_discount DECIMAL(10,2) NOT NULL DEFAULT 0,
  expires_at VARCHAR(10) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
