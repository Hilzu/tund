-- The database now enforces the app's validation rules as a backstop, so a
-- bug or a manual edit cannot store clearly invalid values:
--
-- - usernames, project names and billing codes are not blank and are at most
--   256 characters, and code labels are at most 256 characters
-- - user start dates are on or after 2000-01-01
-- - dates are valid YYYY-MM-DD dates. strftime() returns NULL for text that
--   is not a date, and a CHECK that evaluates to NULL passes, so the date
--   checks compare with IS instead of =
-- - time entries have a positive number of minutes
-- - time entry descriptions are either NULL or non-blank and at most 500
--   characters
--
-- The checks are looser than the app's validation, never stricter. SQLite's
-- trim() removes only spaces by default, so the blank checks also strip tabs
-- and line breaks, but not other Unicode whitespace such as U+00A0 that
-- JavaScript's trim() removes. length() counts characters, while the app
-- counts UTF-16 code units, so text with characters outside the Basic
-- Multilingual Plane can be longer here than the app allows.
--
-- SQLite cannot add CHECK constraints to existing tables, so the tables are
-- rebuilt. The migration runner disables foreign keys for the rebuild and runs
-- PRAGMA foreign_key_check before committing. Existing rows that break a new
-- constraint make the migration fail and roll back.

CREATE TABLE app_user_new (
  user_id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL
    DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT
    CHECK (updated_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  username TEXT NOT NULL UNIQUE COLLATE NOCASE
    CHECK (
      length(trim(username, char(9, 10, 13, 32))) > 0
      AND length(username) <= 256
    ),
  password_hash TEXT NOT NULL,
  start_date TEXT NOT NULL
    DEFAULT '2026-01-01'
    CHECK (strftime('%F', start_date) IS start_date AND start_date >= '2000-01-01'),
  is_admin INTEGER NOT NULL DEFAULT 0 CHECK (is_admin IN (0, 1))
) STRICT;

INSERT INTO app_user_new (
  user_id,
  created_at,
  updated_at,
  username,
  password_hash,
  start_date,
  is_admin
)
SELECT
  user_id,
  created_at,
  updated_at,
  username,
  password_hash,
  start_date,
  is_admin
FROM app_user;

DROP TABLE app_user;

ALTER TABLE app_user_new RENAME TO app_user;

CREATE TRIGGER tg_user_updated_at
AFTER UPDATE ON app_user FOR EACH ROW
WHEN OLD.updated_at = NEW.updated_at OR NEW.updated_at IS NULL
BEGIN
  UPDATE app_user
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE user_id = OLD.user_id;
END;


CREATE TABLE customer_new (
  customer_id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL
    DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT
    CHECK (updated_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  created_by INTEGER NOT NULL REFERENCES app_user(user_id),
  name TEXT NOT NULL
    CHECK (length(trim(name, char(9, 10, 13, 32))) > 0 AND length(name) <= 256),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
) STRICT;

INSERT INTO customer_new (
  customer_id,
  created_at,
  updated_at,
  created_by,
  name,
  is_active
)
SELECT
  customer_id,
  created_at,
  updated_at,
  created_by,
  name,
  is_active
FROM customer;

DROP TABLE customer;

ALTER TABLE customer_new RENAME TO customer;

CREATE TRIGGER tg_customer_updated_at
AFTER UPDATE ON customer FOR EACH ROW
WHEN OLD.updated_at = NEW.updated_at OR NEW.updated_at IS NULL
BEGIN
  UPDATE customer
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE customer_id = OLD.customer_id;
END;


CREATE TABLE code_new (
  code_id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL
    DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT
    CHECK (updated_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  created_by INTEGER NOT NULL REFERENCES app_user(user_id),
  customer_id INTEGER NOT NULL REFERENCES customer(customer_id),
  code_text TEXT NOT NULL
    CHECK (
      length(trim(code_text, char(9, 10, 13, 32))) > 0
      AND length(code_text) <= 256
    ),
  label TEXT CHECK (label IS NULL OR length(label) <= 256),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  UNIQUE (customer_id, code_text)
) STRICT;

INSERT INTO code_new (
  code_id,
  created_at,
  updated_at,
  created_by,
  customer_id,
  code_text,
  label,
  is_active
)
SELECT
  code_id,
  created_at,
  updated_at,
  created_by,
  customer_id,
  code_text,
  label,
  is_active
FROM code;

DROP TABLE code;

ALTER TABLE code_new RENAME TO code;

CREATE TRIGGER tg_code_updated_at
AFTER UPDATE ON code FOR EACH ROW
WHEN OLD.updated_at = NEW.updated_at OR NEW.updated_at IS NULL
BEGIN
  UPDATE code
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE code_id = OLD.code_id;
END;

CREATE INDEX idx_code_customer_id ON code(customer_id);


CREATE TABLE time_entry_new (
  time_entry_id INTEGER PRIMARY KEY,
  created_at TEXT NOT NULL
    DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT
    CHECK (updated_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  user_id INTEGER NOT NULL REFERENCES app_user(user_id),
  code_id INTEGER NOT NULL REFERENCES code(code_id),
  entry_date TEXT NOT NULL
    CHECK (strftime('%F', entry_date) IS entry_date),
  minutes INTEGER NOT NULL CHECK (minutes > 0 AND minutes <= 1440),
  description TEXT
    CHECK (
      description IS NULL
      OR (
        length(trim(description, char(9, 10, 13, 32))) > 0
        AND length(description) <= 500
      )
    )
) STRICT;

INSERT INTO time_entry_new (
  time_entry_id,
  created_at,
  updated_at,
  user_id,
  code_id,
  entry_date,
  minutes,
  description
)
SELECT
  time_entry_id,
  created_at,
  updated_at,
  user_id,
  code_id,
  entry_date,
  minutes,
  -- Early entries could store an empty description. The app stores blank
  -- descriptions as NULL, and the unique index already treats them the same.
  CASE
    WHEN trim(description, char(9, 10, 13, 32)) = '' THEN NULL
    ELSE description
  END
FROM time_entry;

DROP TABLE time_entry;

ALTER TABLE time_entry_new RENAME TO time_entry;

CREATE TRIGGER tg_time_entry_updated_at
AFTER UPDATE ON time_entry FOR EACH ROW
WHEN OLD.updated_at = NEW.updated_at OR NEW.updated_at IS NULL
BEGIN
  UPDATE time_entry
  SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE time_entry_id = OLD.time_entry_id;
END;

-- Also serves the per-user month queries (user_id, entry_date range).
CREATE UNIQUE INDEX idx_time_entry_user_date_code_description
ON time_entry(user_id, entry_date, code_id, ifnull(description, ''));

CREATE INDEX idx_time_entry_code_id ON time_entry(code_id);
