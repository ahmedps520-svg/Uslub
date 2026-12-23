# Uslub Al-Umran · Attendance

Attendance and HR system for **Uslub Al-Umran Engineering Consultancy** (شركة أسلوب العمران للاستشارات الهندسية).

- **Employee app** (`index.html`): sign in with national ID / Iqama + PIN. Check-in and check-out need a live selfie and the phone's GPS position, and are accepted only **inside the office area** (geofence around the office pin; GPS accuracy is taken into account). Refused attempts are logged for HR. The app also has a monthly log and sick-leave and excuse uploads (photos become one PDF on the phone). Installable as a PWA.
- **HR dashboard** (`admin.html`): today's attendance (clickable tiles), a 14-day chart, day details with photos, HR corrections, employees (add, edit, Excel import and export, PIN sharing), a photo log, reports (summary, payroll file, Excel, print), excuse approvals, and settings (office map and radius, hours, weekend, security, location issues).
- **Attendance type per employee** (employee form): set hours (lateness counts), flexible hours (check in at any time, never late; a working day with no check-in is absent) or no check-in needed (records only, never late or absent).
- **Payroll** (Reports → Payroll): monthly salary ÷ days in the month ÷ 8 hours ÷ 60 = the value of a minute. Lateness past the grace period is deducted by the minute, absence and unpaid leave by the day; exports an Excel file with live formulas. Salaries are visible in the HR dashboard only, never in the employee app or Uslub Brain.
- **Start fresh** (bottom of Reports, needs the HR password): deletes every attendance record and photo, keeps employees, PINs, salaries, offices and holidays, and counts from a chosen date (`settings.start_date`); earlier days are never late or absent.
- **Permission and work missions** (Requests in the app, Leave → Permission & missions for HR): permission for part of a day, or a mission with its place and GPS location; HR approves, or rejects with a reason. Approved hours never count as late, early or absent, and on a mission check-in is also accepted within 500 m of its location.
- Arabic-first (RTL) with an English toggle, plus light and dark modes.

## Stack
- Static site on GitHub Pages (no build step). `.github/workflows/pages.yml` publishes every push to `main`.
- Server: one Cloudflare Worker (`worker/worker.js`) with D1 (`worker/schema.sql`) and file storage in R2, or Workers KV when R2 is not enabled. Deploy with `python3 worker/deploy.py`.
- No email service: the system sends no emails. HR sees new leave requests as a badge in the dashboard, and a forgotten HR password is reset with the backup recovery code (Settings → Security).

## Tests
```
node tests/api.test.mjs            # server logic against a local D1 (node:sqlite)
node tests/dev-server.mjs          # run everything locally on http://localhost:8787  (admin / Test-Admin-1)
NODE_PATH=$(npm root -g) node tests/ui.mjs   # browser walkthrough with screenshots in tests/out/
```

## Link with Uslub Brain (Claude)
The CEO's Claude connector (`brain/`) reads and manages attendance through a Cloudflare service binding. It uses one shared key, the `BRAIN_SERVICE_KEY` secret here, which `brain/server/deploy.py` sets. That key works only for the actions in `SERVICE_ACTIONS` in `worker/worker.js`: overview, day, list, report, punches, excuses, issues, review excuse, save and import employees, and fix day. It can never reach settings, passwords, PIN resets or deletions. See `brain/README.md`.
