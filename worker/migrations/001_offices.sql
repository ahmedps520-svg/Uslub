-- Several office locations, each with its own pin, radius and weekly schedule; employees are assigned to one.
CREATE TABLE IF NOT EXISTS offices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL, name_en TEXT, address TEXT,
  lat REAL NOT NULL, lng REAL NOT NULL,
  radius INTEGER NOT NULL DEFAULT 250,
  schedule TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
ALTER TABLE employees ADD COLUMN office_id TEXT;
ALTER TABLE employees ADD COLUMN custom_hours INTEGER NOT NULL DEFAULT 0;
ALTER TABLE attendance ADD COLUMN office_id TEXT;
ALTER TABLE punches ADD COLUMN office_id TEXT;
ALTER TABLE geo_rejects ADD COLUMN office_id TEXT;
-- The two offices from the company's Google Maps listings (hours as listed there).
INSERT OR IGNORE INTO offices (id, name, name_en, address, lat, lng, radius, schedule, sort, created_at) VALUES
  ('jeddah', 'مكتب جدة', 'Jeddah office', 'حي الروضة، شارع الأمير سعود الفيصل · 4451', 21.5629439, 39.166641, 250,
   '{"0":["11:00","17:30"],"1":["11:00","17:30"],"2":["11:00","17:30"],"3":["11:00","17:30"],"4":["11:00","17:30"]}', 0, strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('makkah', 'مكتب مكة المكرمة', 'Makkah office', 'حي العوالي، تقاطع شارع إبراهيم الجفالي مع شارع الشيخ محمد بن مانع', 21.3554723, 39.8900609, 250,
   '{"6":["08:30","18:00"],"0":["08:30","18:00"],"1":["08:30","18:00"],"2":["08:30","18:00"],"3":["08:30","18:00"],"4":["08:00","14:00"]}', 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'));
