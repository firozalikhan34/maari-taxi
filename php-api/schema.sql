-- MaariGadi PHP API MySQL/MariaDB Schema
-- Compatible with MySQL 8.0+ / MariaDB 10.4+

CREATE DATABASE IF NOT EXISTS maarigadi CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE maarigadi;

CREATE TABLE IF NOT EXISTS admin_users (
  id VARCHAR(64) PRIMARY KEY,
  email VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cities (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  state VARCHAR(120) NOT NULL,
  airport VARCHAR(255) DEFAULT '',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vehicle_types (
  id VARCHAR(64) PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  tagline VARCHAR(255) NOT NULL,
  models VARCHAR(255) NOT NULL,
  seating_capacity INT NOT NULL,
  luggage_capacity INT NOT NULL,
  ac TINYINT(1) NOT NULL DEFAULT 1,
  rate_per_km DECIMAL(10,2) NOT NULL,
  base_fare_multiplier DECIMAL(6,2) NOT NULL DEFAULT 1.00,
  image VARCHAR(255) NOT NULL,
  features_json JSON NOT NULL,
  recommended_for VARCHAR(255) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS drivers (
  id VARCHAR(64) PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  mobile VARCHAR(20) NOT NULL UNIQUE,
  email VARCHAR(191) DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  dl_number VARCHAR(64) NOT NULL,
  vehicle_category VARCHAR(64) NOT NULL,
  vehicle_reg_number VARCHAR(64) NOT NULL,
  city VARCHAR(120) NOT NULL,
  address TEXT NOT NULL,
  experience_years INT NOT NULL DEFAULT 1,
  rating DECIMAL(3,2) NOT NULL DEFAULT 0,
  badge_number VARCHAR(64) DEFAULT '',
  documents_json JSON NOT NULL,
  approval_status ENUM('pending', 'approved', 'declined', 'blocked') NOT NULL DEFAULT 'pending',
  status_note TEXT,
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  applied_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vehicles (
  id VARCHAR(64) PRIMARY KEY,
  vehicle_type_id VARCHAR(64) NOT NULL,
  reg_number VARCHAR(64) NOT NULL UNIQUE,
  model_name VARCHAR(150) NOT NULL,
  color VARCHAR(64) NOT NULL,
  city_name VARCHAR(120) NOT NULL,
  driver_id VARCHAR(64) NULL,
  fuel_type VARCHAR(64) NOT NULL DEFAULT 'Petrol/CNG',
  status ENUM('active', 'maintenance', 'inactive') NOT NULL DEFAULT 'active',
  created_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_vehicle_type FOREIGN KEY (vehicle_type_id) REFERENCES vehicle_types(id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicle_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(32) NOT NULL UNIQUE,
  email VARCHAR(191) DEFAULT '',
  city VARCHAR(120) DEFAULT '',
  created_at VARCHAR(40) NOT NULL,
  last_active_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS otp_requests (
  id CHAR(32) PRIMARY KEY,
  phone VARCHAR(20) NOT NULL,
  purpose VARCHAR(32) NOT NULL,
  code_hash CHAR(64) NOT NULL,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  consumed_at BIGINT NULL,
  KEY idx_otp_phone_created (phone, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS whatsapp_consents (
  recipient_type VARCHAR(16) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  opted_in_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (recipient_type, phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bookings (
  id VARCHAR(64) PRIMARY KEY,
  created_at VARCHAR(40) NOT NULL,
  category VARCHAR(32) NOT NULL,
  trip_type VARCHAR(48) NOT NULL,
  pickup_city VARCHAR(120) NOT NULL,
  pickup_address VARCHAR(255) NOT NULL,
  destination_city VARCHAR(120) NOT NULL,
  destination_address VARCHAR(255) NOT NULL,
  pickup_date VARCHAR(32) NOT NULL,
  pickup_time VARCHAR(32) NOT NULL,
  return_date VARCHAR(32) NULL,
  return_time VARCHAR(32) NULL,
  passengers INT NOT NULL,
  luggage INT NOT NULL,
  flight_number VARCHAR(64) NULL,
  vehicle_type_id VARCHAR(64) NOT NULL,
  vehicle_json JSON NOT NULL,
  estimated_distance_km INT NOT NULL,
  estimated_hours INT NOT NULL DEFAULT 4,
  fare_breakdown_json JSON NOT NULL,
  driver_paid_at VARCHAR(40) NULL,
  cash_collected_at VARCHAR(40) NULL,
  coupon_code VARCHAR(24) NULL,
  discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(16) NOT NULL DEFAULT 'cash',
  payment_status VARCHAR(16) NOT NULL DEFAULT 'unpaid',
  razorpay_order_id VARCHAR(80) NULL,
  razorpay_payment_id VARCHAR(80) NULL,
  customer_id VARCHAR(64) NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_phone VARCHAR(32) NOT NULL,
  customer_email VARCHAR(191) DEFAULT '',
  special_instructions TEXT,
  status VARCHAR(48) NOT NULL,
  dispatch_mode VARCHAR(24) NOT NULL DEFAULT 'direct',
  status_note TEXT NOT NULL,
  assigned_driver_id VARCHAR(64) NULL,
  assigned_driver_json JSON NULL,
  ride_started_at VARCHAR(40) NULL,
  ride_completed_at VARCHAR(40) NULL,
  review_rating TINYINT NULL,
  review_text TEXT NULL,
  reviewed_at VARCHAR(40) NULL,
  driver_commission_percent DECIMAL(5,2) NULL,
  driver_net_earning DECIMAL(10,2) NULL,
  UNIQUE KEY idx_bookings_razorpay_order_id (razorpay_order_id),
  UNIQUE KEY idx_bookings_razorpay_payment_id (razorpay_payment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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

CREATE TABLE IF NOT EXISTS fare_rules (
  id VARCHAR(64) PRIMARY KEY,
  vehicle_type_id VARCHAR(64) NOT NULL,
  ride_category ENUM('outstation', 'local', 'airport') NOT NULL,
  billing_mode ENUM('km_and_hours', 'hours') NOT NULL,
  base_fare DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  per_km_rate DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  per_hour_rate DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  min_km INT NOT NULL DEFAULT 0,
  min_hours INT NOT NULL DEFAULT 1,
  driver_allowance DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  night_charge DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  toll_tax DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  extra_km_rate DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  extra_hour_rate DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  gst_percent DECIMAL(5,2) NOT NULL DEFAULT 5.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uniq_vt_category (vehicle_type_id, ride_category),
  CONSTRAINT fk_fare_rule_vt FOREIGN KEY (vehicle_type_id) REFERENCES vehicle_types(id) ON DELETE CASCADE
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

CREATE TABLE IF NOT EXISTS integration_settings (
  id INT PRIMARY KEY,
  encrypted_json TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
