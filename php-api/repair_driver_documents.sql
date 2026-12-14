-- Apply on an existing production MySQL/MariaDB database after a backup.
-- Safe to run again if the table already exists. The original driver migration
-- creates this table after an ALTER TABLE, which may have stopped on a duplicate column.
CREATE TABLE IF NOT EXISTS driver_documents (
  driver_id VARCHAR(64) NOT NULL,
  kind VARCHAR(32) NOT NULL,
  mime VARCHAR(32) NOT NULL,
  content MEDIUMBLOB NOT NULL,
  uploaded_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (driver_id, kind),
  CONSTRAINT fk_driver_document_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
