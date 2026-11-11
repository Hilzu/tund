-- Time entries belong to a user. The old unique key (entry_date, code_id)
-- left the user out, so a second person's hours on the same code and day were
-- added to the first person's row. Entries are now unique per user, day, code
-- and description: the same description adds to the existing row, while a
-- different description creates a separate row.
--
-- SQLite cannot change a table's constraints in place, so the table is
-- rebuilt. The migration runner disables foreign keys for the rebuild and runs
-- PRAGMA foreign_key_check before committing.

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
    CHECK (strftime('%F', entry_date) = entry_date),
  minutes INTEGER NOT NULL CHECK (minutes >= 0 AND minutes <= 1440),
  description TEXT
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
  created_by,
  code_id,
  entry_date,
  minutes,
  description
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

CREATE INDEX idx_session_user_id ON session(user_id);
