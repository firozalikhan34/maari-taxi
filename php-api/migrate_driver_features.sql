-- Run once on an existing MySQL/MariaDB database after a backup.
ALTER TABLE bookings
  ADD COLUMN ride_started_at VARCHAR(40) NULL,
  ADD COLUMN ride_completed_at VARCHAR(40) NULL,
  ADD COLUMN review_rating TINYINT NULL,
  ADD COLUMN review_text TEXT NULL,
  ADD COLUMN reviewed_at VARCHAR(40) NULL,
  ADD COLUMN driver_commission_percent DECIMAL(5,2) NULL,
  ADD COLUMN driver_net_earning DECIMAL(10,2) NULL;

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
