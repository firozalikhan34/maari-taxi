-- Existing production database only. Take a backup before applying.
-- Safe to run more than once; existing tables and rows are preserved.
-- Includes the document table so this file also works when that repair was not run.

CREATE TABLE IF NOT EXISTS driver_documents (
  driver_id VARCHAR(64) NOT NULL,
  kind VARCHAR(32) NOT NULL,
  mime VARCHAR(32) NOT NULL,
  content MEDIUMBLOB NOT NULL,
  uploaded_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (driver_id, kind),
  CONSTRAINT fk_driver_document_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS driver_ride_rejections (
  driver_id VARCHAR(64) NOT NULL,
  booking_id VARCHAR(64) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (driver_id, booking_id),
  CONSTRAINT fk_rejection_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS driver_locations (
  driver_id VARCHAR(64) PRIMARY KEY,
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_location_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS coupons (
  code VARCHAR(24) PRIMARY KEY,
  discount_type ENUM('fixed', 'percent') NOT NULL,
  discount_value DECIMAL(10,2) NOT NULL,
  max_discount DECIMAL(10,2) NOT NULL DEFAULT 0,
  expires_at VARCHAR(10) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
