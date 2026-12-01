-- Esquema inicial (plan §3). Base: Ordizia_Rugby/worker/migrations/0001_application.sql y 0002_smtp_receipts.sql.
-- Sin profiles, auth_operations ni private_settings. form_submissions sin key_version ni legacy_*.
PRAGMA foreign_keys = ON;
CREATE TABLE news (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL CHECK(json_valid(title)), date TEXT NOT NULL, summary TEXT NOT NULL CHECK(json_valid(summary)), content TEXT NOT NULL CHECK(json_valid(content)), image TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE sponsors (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, logo TEXT NOT NULL, url TEXT, tier TEXT NOT NULL DEFAULT 'partner' CHECK(tier IN ('main','partner')), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE instagram_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, html TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE gallery_categories (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT, featured_image TEXT, created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE photos (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, url TEXT NOT NULL, category_id INTEGER REFERENCES gallery_categories(id) ON DELETE CASCADE, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE INDEX photos_category_idx ON photos(category_id);
CREATE TABLE hero (id INTEGER PRIMARY KEY CHECK(id=1), season TEXT CHECK(season IS NULL OR json_valid(season)), title_prefix TEXT CHECK(title_prefix IS NULL OR json_valid(title_prefix)), title_highlight TEXT CHECK(title_highlight IS NULL OR json_valid(title_highlight)), description TEXT CHECK(description IS NULL OR json_valid(description)), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE pages_content (slug TEXT PRIMARY KEY, content TEXT NOT NULL CHECK(json_valid(content)), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE form_rate_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL);
-- Las columnas smtp_* (0002_smtp_receipts.sql) se mantienen mientras D2 no se decida.
CREATE TABLE form_submissions (id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','sent')), created_at INTEGER NOT NULL, ip_bucket TEXT, email_bucket TEXT, global_bucket TEXT, smtp_response_code INTEGER, smtp_queue_id TEXT, smtp_message_id TEXT, smtp_accepted_at INTEGER);
CREATE INDEX form_expiry_idx ON form_submissions(created_at);
-- El trigger y su INSERT comparten transacción: si falla un límite, no se suma ningún contador.
CREATE TRIGGER reserve_form BEFORE INSERT ON form_submissions WHEN NEW.global_bucket IS NOT NULL BEGIN
  SELECT (CASE WHEN COALESCE((SELECT attempts FROM form_rate_limits WHERE bucket=NEW.global_bucket),0)>=100 THEN RAISE(ABORT,'rate_limited') END);
  SELECT (CASE WHEN COALESCE((SELECT attempts FROM form_rate_limits WHERE bucket=NEW.ip_bucket),0)>=5 THEN RAISE(ABORT,'rate_limited') END);
  SELECT (CASE WHEN COALESCE((SELECT attempts FROM form_rate_limits WHERE bucket=NEW.email_bucket),0)>=3 THEN RAISE(ABORT,'rate_limited') END);
  INSERT INTO form_rate_limits VALUES(NEW.global_bucket,1,NEW.created_at+7200000) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1;
  INSERT INTO form_rate_limits VALUES(NEW.ip_bucket,1,NEW.created_at+7200000) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1;
  INSERT INTO form_rate_limits VALUES(NEW.email_bucket,1,NEW.created_at+7200000) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1;
END;
-- Se incrementa en cada escritura del panel: indica si hay cambios sin publicar.
CREATE TABLE content_revision (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL);
INSERT INTO content_revision VALUES(1,0);
CREATE TABLE form_requests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('contact','membership')),
  created_at INTEGER NOT NULL,
  name TEXT NOT NULL, email TEXT NOT NULL,
  data TEXT NOT NULL CHECK(json_valid(data)),
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','handled')),
  handled_at INTEGER, handled_by TEXT,
  mail_status TEXT NOT NULL DEFAULT 'pending' CHECK(mail_status IN ('pending','sent','failed','disabled'))
);
CREATE TABLE publications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requested_at INTEGER NOT NULL, requested_by TEXT NOT NULL,
  revision INTEGER NOT NULL,
  target TEXT NOT NULL CHECK(target IN ('local','preview','plesk'))
);
