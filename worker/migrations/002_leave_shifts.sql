-- Leave requests (from the app or entered by HR), public holidays / long weekends, and flexible shifts.
CREATE TABLE IF NOT EXISTS leaves (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'annual',       -- annual | emergency | unpaid | other
  date_from TEXT NOT NULL, date_to TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending',    -- pending | approved | rejected
  review_note TEXT,                          -- HR's reason (required when rejecting)
  created_by TEXT NOT NULL DEFAULT 'employee', -- employee | hr
  created_at TEXT NOT NULL, reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS leaves_emp_idx ON leaves (employee_id, date_from);
CREATE INDEX IF NOT EXISTS leaves_status_idx ON leaves (status, date_from);
CREATE TABLE IF NOT EXISTS holidays (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL, name_en TEXT,
  date_from TEXT NOT NULL, date_to TEXT NOT NULL,
  office_id TEXT,                            -- NULL = every office
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS holidays_date_idx ON holidays (date_from, date_to);
ALTER TABLE offices ADD COLUMN shifts TEXT;           -- [["10:00","18:00"],["11:00","19:00"]] = the employee picks daily
ALTER TABLE attendance ADD COLUMN shift_start TEXT;   -- the shift picked that day
ALTER TABLE attendance ADD COLUMN shift_end TEXT;
