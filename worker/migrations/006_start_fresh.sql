-- "Start fresh": attendance is counted from this date on (earlier days are never late or absent). NULL = since each employee was added.
ALTER TABLE settings ADD COLUMN start_date TEXT;
-- Photos and PDFs waiting to be deleted from storage after a reset (deleted in small batches).
CREATE TABLE IF NOT EXISTS file_trash (path TEXT PRIMARY KEY);
