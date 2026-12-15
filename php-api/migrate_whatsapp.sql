-- Run once after a backup, before setting WHATSAPP_OTP_ENABLED=1.
-- Safe to run again; existing OTP requests remain intact.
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
