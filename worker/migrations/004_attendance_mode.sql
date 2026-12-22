-- How an employee's attendance is counted: 'normal' (set hours), 'flexible' (any time, never late) or 'none' (in the
-- records only, no check-in needed). exempt_periods keeps past 'none' periods so those days never turn into absences.
ALTER TABLE employees ADD COLUMN attendance_mode TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE employees ADD COLUMN exempt_periods TEXT;
