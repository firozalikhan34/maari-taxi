CREATE TABLE IF NOT EXISTS integration_settings (
  id INT PRIMARY KEY,
  encrypted_json TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
