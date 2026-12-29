ALTER TABLE drawings ADD COLUMN moderation_key TEXT;
ALTER TABLE drawings ADD COLUMN deleting INTEGER NOT NULL DEFAULT 0;
CREATE TABLE restrictions (
  subject TEXT PRIMARY KEY,
  ticket TEXT UNIQUE NOT NULL,
  started INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX restriction_expiry ON restrictions(expires,ticket);
CREATE TABLE guest_settings (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
INSERT INTO guest_settings VALUES ('locked',0);
CREATE TRIGGER guard_upload BEFORE INSERT ON drawings
WHEN (SELECT value FROM guest_settings WHERE name='locked')=1 OR
 EXISTS(SELECT 1 FROM restrictions WHERE subject=NEW.moderation_key AND expires>unixepoch())
BEGIN SELECT RAISE(ABORT,'uploads paused'); END;
