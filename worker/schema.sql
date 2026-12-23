-- Uslub Al-Umran · attendance — Cloudflare D1 (SQLite) schema.
-- Only the Worker (worker/worker.js) talks to this database; the website never sees it directly.
-- Check-in selfies and excuse PDFs live in the private R2 bucket and are served through
-- short-lived signed links made by the Worker.

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  company_ar TEXT NOT NULL DEFAULT 'شركة أسلوب العمران للاستشارات الهندسية',
  company_en TEXT NOT NULL DEFAULT 'Uslub Al-Umran Engineering Consultancy',
  timezone TEXT NOT NULL DEFAULT 'Asia/Riyadh',
  grace_minutes INTEGER NOT NULL DEFAULT 15,
  weekend_days TEXT NOT NULL DEFAULT '5,6',        -- 0=Sunday … 6=Saturday
  default_start TEXT NOT NULL DEFAULT '08:00',
  default_end TEXT NOT NULL DEFAULT '17:00',
  office_lat REAL, office_lng REAL,                -- the office pin; NULL until the admin sets it
  office_radius INTEGER NOT NULL DEFAULT 250,      -- metres allowed around the pin
  office_label TEXT,
  company_email TEXT,                              -- unused (email features were removed)
  company_phone TEXT,
  email_sender TEXT,                               -- unused
  admin_username TEXT NOT NULL DEFAULT 'admin',
  admin_pass_hash TEXT,
  must_change_password INTEGER NOT NULL DEFAULT 1,
  email_code_hash TEXT, email_code_expires TEXT, email_code_tries INTEGER NOT NULL DEFAULT 0, -- unused
  recovery_hash TEXT,
  digest_enabled INTEGER NOT NULL DEFAULT 1,       -- unused
  last_digest TEXT,                                -- unused
  start_date TEXT                                  -- attendance counts from this date (set by "Start fresh"); NULL = since each employee was added
);
INSERT OR IGNORE INTO settings (id) VALUES (1);

-- Office locations. Each one has its own pin, allowed radius and weekly schedule
-- ({"0":["08:00","17:00"], …} keyed by weekday, 0 = Sunday; a missing day is a day off).
CREATE TABLE IF NOT EXISTS offices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL, name_en TEXT, address TEXT,
  lat REAL NOT NULL, lng REAL NOT NULL,
  radius INTEGER NOT NULL DEFAULT 250,
  schedule TEXT,
  shifts TEXT,                     -- flexible shifts the employee picks from daily: [["10:00","18:00"],["11:00","19:00"]]
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS employees (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,              -- Arabic name
  name_en TEXT,                    -- optional English name (shown in English mode)
  national_id TEXT UNIQUE,         -- national ID / Iqama, 10 digits — the sign-in number
  phone TEXT, phone_key TEXT UNIQUE,
  email TEXT,
  job_title TEXT, department TEXT,
  pin_hash TEXT NOT NULL,
  pin_enc TEXT,                    -- AES-GCM copy (PIN_KEY secret) so HR can show it again
  shift_start TEXT NOT NULL DEFAULT '08:00',
  shift_end TEXT NOT NULL DEFAULT '17:00',
  office_id TEXT,                  -- the office this employee checks in at (NULL = any office)
  custom_hours INTEGER NOT NULL DEFAULT 0,  -- 1 = use shift_start/shift_end instead of the office times
  geofence_exempt INTEGER NOT NULL DEFAULT 0, -- 1 = may check in from anywhere (field visits, App Store review account)
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  attendance_mode TEXT NOT NULL DEFAULT 'normal', -- normal | flexible (any time, never late) | none (no check-in needed)
  exempt_periods TEXT,             -- JSON [[from, to|null], …]: days spent in mode 'none'
  salary REAL                      -- monthly salary (SAR), HR dashboard only
);

-- One row per employee per day (summary). Several in/out pairs a day are allowed.
CREATE TABLE IF NOT EXISTS attendance (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  work_date TEXT NOT NULL,
  check_in TEXT, check_out TEXT,
  last_in TEXT,                    -- set while checked in
  worked_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'present',  -- present | late (from the first check-in)
  in_photo TEXT, out_photo TEXT,
  in_distance INTEGER, out_distance INTEGER,
  edited INTEGER NOT NULL DEFAULT 0,       -- corrected by HR
  note TEXT,
  office_id TEXT,
  shift_start TEXT, shift_end TEXT,          -- the shift picked that day
  UNIQUE (employee_id, work_date)
);
CREATE INDEX IF NOT EXISTS attendance_date_idx ON attendance (work_date);

-- Every check-in / check-out with its selfie and position.
CREATE TABLE IF NOT EXISTS punches (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  work_date TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('in','out')),
  at TEXT NOT NULL,
  lat REAL, lng REAL, accuracy REAL, distance INTEGER,
  photo TEXT,
  source TEXT NOT NULL DEFAULT 'app',      -- app | hr (manual correction)
  office_id TEXT
);
CREATE INDEX IF NOT EXISTS punches_emp_idx ON punches (employee_id, at);
CREATE INDEX IF NOT EXISTS punches_at_idx ON punches (at);

-- Check-in attempts refused because the phone was outside the office area (or GPS too weak).
CREATE TABLE IF NOT EXISTS geo_rejects (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  at TEXT NOT NULL,
  type TEXT,
  lat REAL, lng REAL, accuracy REAL, distance INTEGER,
  reason TEXT NOT NULL,                    -- out_of_range | location_weak
  device TEXT,
  office_id TEXT
);
CREATE INDEX IF NOT EXISTS geo_rejects_at_idx ON geo_rejects (at);

-- Location/camera problems reported by phones (permission denied, no signal …).
CREATE TABLE IF NOT EXISTS client_logs (
  id TEXT PRIMARY KEY,
  employee_id TEXT,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,
  code TEXT, message TEXT, device TEXT, platform TEXT, permission TEXT
);
CREATE INDEX IF NOT EXISTS client_logs_at_idx ON client_logs (at);

-- Sick notes and other excuses: photographed on the phone into one PDF, reviewed by HR.
CREATE TABLE IF NOT EXISTS excuses (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'sick',       -- sick | other
  date_from TEXT NOT NULL, date_to TEXT NOT NULL,
  note TEXT,
  pages INTEGER NOT NULL DEFAULT 1,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  path TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  reviewed_at TEXT, review_note TEXT
);
CREATE INDEX IF NOT EXISTS excuses_emp_idx ON excuses (employee_id, date_from);
CREATE INDEX IF NOT EXISTS excuses_created_idx ON excuses (created_at);

-- Leave: requested in the app (HR approves/rejects with a reason) or entered by HR (approved).
CREATE TABLE IF NOT EXISTS leaves (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'annual',       -- annual | emergency | unpaid | other
  date_from TEXT NOT NULL, date_to TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending',    -- pending | approved | rejected
  review_note TEXT,
  created_by TEXT NOT NULL DEFAULT 'employee',
  created_at TEXT NOT NULL, reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS leaves_emp_idx ON leaves (employee_id, date_from);
CREATE INDEX IF NOT EXISTS leaves_status_idx ON leaves (status, date_from);

-- Public holidays and long weekends: a day off for everyone (office_id NULL) or one office.
CREATE TABLE IF NOT EXISTS holidays (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL, name_en TEXT,
  date_from TEXT NOT NULL, date_to TEXT NOT NULL,
  office_id TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS holidays_date_idx ON holidays (date_from, date_to);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('admin','employee')),
  employee_id TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT, device TEXT, ip TEXT
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id INTEGER PRIMARY KEY,
  ident TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_attempts_idx ON login_attempts (ident, at);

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

-- Photos and PDFs waiting to be deleted from storage after a reset.
CREATE TABLE IF NOT EXISTS file_trash (path TEXT PRIMARY KEY);

CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, at TEXT NOT NULL);
