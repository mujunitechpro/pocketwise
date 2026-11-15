USE pocketwise;

ALTER TABLE users
  ADD COLUMN role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  ADD COLUMN status ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  ADD COLUMN last_login_at TIMESTAMP NULL DEFAULT NULL;