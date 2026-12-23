-- Permission to be away for part of a day (استئذان) and work missions outside the office (مهمة عمل), approved or rejected by HR.
CREATE TABLE IF NOT EXISTS permits (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('permission','mission')),
  date_from TEXT NOT NULL, date_to TEXT NOT NULL,
  time_from TEXT NOT NULL, time_to TEXT NOT NULL,   -- HH:MM, local time, the same hours every day of the range
  place TEXT, lat REAL, lng REAL, accuracy INTEGER, -- mission: where the work is
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  review_note TEXT, created_at TEXT NOT NULL, reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS permits_emp ON permits (employee_id, date_from);
