-- Drawings never need the upload throttle identifier.
ALTER TABLE drawings DROP COLUMN ip_hash;
DELETE FROM quota WHERE day < date('now');
CREATE TABLE upload_slots (id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TRIGGER complete_upload AFTER INSERT ON drawings
BEGIN
  DELETE FROM upload_slots WHERE id = NEW.id;
END;
