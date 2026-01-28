CREATE TABLE app_user (
  user_id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL
    DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT
    CHECK (updated_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  start_date TEXT NOT NULL
    DEFAULT '2026-01-01'
    CHECK (strftime('%F', start_date) = start_date)
) STRICT;

CREATE TRIGGER tg_user_updated_at
AFTER UPDATE ON app_user FOR EACH ROW
WHEN OLD.updated_at = NEW.updated_at OR NEW.updated_at IS NULL
BEGIN
  UPDATE app_user
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE user_id = OLD.user_id;
END;


CREATE TABLE session (
  session_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
    DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT
    CHECK (updated_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  user_id INTEGER NOT NULL REFERENCES app_user(user_id)
) STRICT;

CREATE TRIGGER tg_session_updated_at
AFTER UPDATE ON session FOR EACH ROW
WHEN OLD.updated_at = NEW.updated_at OR NEW.updated_at IS NULL
BEGIN
  UPDATE session
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE session_id = OLD.session_id;
END;


CREATE TABLE customer (
  customer_id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL
    DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT
    CHECK (updated_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  created_by INTEGER NOT NULL REFERENCES app_user(user_id),
  name TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
) STRICT;

CREATE TRIGGER tg_customer_updated_at
AFTER UPDATE ON customer FOR EACH ROW
WHEN OLD.updated_at = NEW.updated_at OR NEW.updated_at IS NULL
BEGIN
  UPDATE customer
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE customer_id = OLD.customer_id;
END;


CREATE TABLE code (
  code_id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL
    DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT
    CHECK (updated_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  created_by INTEGER NOT NULL REFERENCES app_user(user_id),
  customer_id INTEGER NOT NULL REFERENCES customer(customer_id),
  code_text TEXT NOT NULL,
  label TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  UNIQUE (customer_id, code_text)
) STRICT;

CREATE TRIGGER tg_code_updated_at
AFTER UPDATE ON code FOR EACH ROW
WHEN OLD.updated_at = NEW.updated_at OR NEW.updated_at IS NULL
BEGIN
  UPDATE code
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE code_id = OLD.code_id;
END;

CREATE INDEX idx_code_customer_id ON code(customer_id);


CREATE TABLE time_entry (
  time_entry_id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL
    DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT
    CHECK (updated_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  created_by INTEGER NOT NULL REFERENCES app_user(user_id),
  code_id INTEGER NOT NULL REFERENCES code(code_id),
  entry_date TEXT NOT NULL
    CHECK (strftime('%F', entry_date) = entry_date),
  minutes INTEGER NOT NULL CHECK (minutes >= 0 AND minutes <= 1440),
  description TEXT,

  UNIQUE (entry_date, code_id)
) STRICT;

CREATE TRIGGER tg_time_entry_updated_at
AFTER UPDATE ON time_entry FOR EACH ROW
WHEN OLD.updated_at = NEW.updated_at OR NEW.updated_at IS NULL
BEGIN
  UPDATE time_entry
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE time_entry_id = OLD.time_entry_id;
END;

