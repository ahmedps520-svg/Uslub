-- Employees allowed to check in from anywhere (site supervisors on field visits, the App Store review account).
ALTER TABLE employees ADD COLUMN geofence_exempt INTEGER NOT NULL DEFAULT 0;
