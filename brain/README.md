# Uslub Brain · عقل أسلوب

A persistent memory for Claude, built for the CEO of **Uslub Al-Umran Engineering Consultancy**. It is a remote **MCP server** (Cloudflare Worker + D1) that is added to Claude once as a *custom connector*. After that, every new chat (claude.ai web, the desktop app, the phone app and Claude Code) starts already knowing who he is, the company, his signatures, contacts, preferences, pinned items, open tasks and recent notes. Claude keeps the memory up to date with tools such as `remember`, `note` and `highlight`.

| Part | Where |
|---|---|
| MCP server | `https://uslub-brain.uslub.workers.dev/mcp/<secret-key>` (code: `brain/server/worker.js`) |
| Brain dashboard | `https://ahmedps520-svg.github.io/Uslub/brain/` (`brain/index.html`) |
| Hand-over guide (no secrets) | `https://ahmedps520-svg.github.io/Uslub/brain/connect.html` |
| Ecosystem hub | `https://ahmedps520-svg.github.io/Uslub/hub/` |

## How the automatic context works
- The MCP `initialize` result carries an `instructions` text that is generated **per brain on every connection**: how to use the brain (call `brain_load` first, save lasting facts, use the signatures, wrap up long chats), followed by a compact summary (about 6–9k characters). The summary lists identity, company facts, pinned and highlighted items, standing preferences, signatures, key contacts, active projects, open tasks and recent notes, with pinned and recent items first.
- `brain_load` (tool) and the `uslub-brain://context` resource return the full picture (up to 60k characters).
- Optional backup: a one-line text for claude.ai → Settings → Profile (shown in the dashboard and guide).

## Tools
`brain_load` · `remember` · `note` · `highlight` (pin / unpin) · `recall` (search) · `list_items` · `update_item` · `forget` (soft delete + restore) · `profile_get` / `profile_set` · `signature_get` / `signature_set` · `contact_save` / `contact_find` · `project_save` · `task_add` / `task_done` · `session_summary` · `history` · `export_brain` (JSON / Markdown). Every tool declares `readOnlyHint` / `destructiveHint`.

## Attendance system and Excel (added later)
Claude can work with the company attendance system through the Brain. The access level is set per brain in Brain dashboard → Settings: **Off**, **Read only** or **Full**. Changing it needs the dashboard password.
- **Read:** `attendance_today`, `attendance_employees`, `attendance_report` (same rules as the HR dashboard: late, early, absent, excused, missing check-out, hours, overtime, %), `attendance_employee_log`, `attendance_excuses`, `attendance_issues`, and `attendance_export`, which returns real .xlsx files (report, payroll, daily, employees, today, excuses).
- **Full:** also `attendance_save_employee` (shows the new PIN once), `attendance_import_employees` (always a preview first, then `confirm=true`), `attendance_review_excuse` and `attendance_fix_day`.
- **For every brain:** `make_excel` (any list or table → .xlsx), `contacts_import` (bulk contacts), `export_brain` format `excel`.
- **Files:** Excel files are stored in D1 (`files`) and downloaded from `/f/<token>`. Links last 7 days. Every attendance change is written to the brain's activity history.
- **The link:** a Cloudflare service binding `ATTENDANCE` → worker `uslub-api`, plus one shared key (`ATTENDANCE_KEY` here = `BRAIN_SERVICE_KEY` there). The attendance worker accepts that key only for `SERVICE_ACTIONS`: overview, day, list, report, punches, excuses, issues, review excuse, save and import employees, fix day. It never allows settings, passwords, PIN resets or deletions. Employee PINs are removed before anything reaches Claude.
- **Reliability:** D1 occasionally returns a passing "internal error" for a few seconds. The Brain retries attendance calls up to 4 times.
- **Deploy order:** `python3 worker/deploy.py`, then `python3 brain/server/deploy.py [--attendance full|read|off] [--relink]`.

## Prompts (slash commands)
`brief`, `remember`, `note`, `highlight`, `recall`, `signature`, `wrapup`, and `attendance` when attendance access is on.
- **Claude Code**: `/mcp__uslub-brain__brief`, `/mcp__uslub-brain__wrapup`, …
- **claude.ai / desktop**: MCP prompts appear in the “+” menu under the connector, where the app version supports them. Plain words work everywhere (“احفظ…”, “لخّص الجلسة واحفظها”), because the tool descriptions and the server instructions teach Claude those phrases.

## Search
Search uses a normalised text column plus LIKE (Arabic-aware: أإآٱ→ا, ة→ه, ى→ي, ؤ→و, ئ→ي, no diacritics, Arabic digits → 0-9, a leading «ال» is optional). Every number is also stored without spaces, so `0599997373`, `059 999 7373` and `+966 59 999 7373` all match. FTS5 was not used because D1 exports do not support virtual tables.

## Authentication
- **Secret link (default)**: `/mcp/<key>`, with no sign-in; this is the "No sign-in" choice in claude.ai's custom-connector dialog. The key (43 characters) is stored only as a SHA-256 hash, plus an AES-GCM-sealed copy (secret `BRAIN_SECRET`) so the dashboard can show it again. The dashboard can create a new link, which disables the old one.
- **OAuth 2.1 fallback** at `/mcp`: an unauthenticated request gets `401` with `WWW-Authenticate: Bearer resource_metadata=…`, RFC 9728 protected-resource metadata, RFC 8414 authorization-server metadata, dynamic client registration (`/register`), PKCE S256, rotating refresh tokens and a branded sign-in page (dashboard password or the secret link). Redirect URIs: `https://claude.ai/api/mcp/auth_callback`, plus any-port loopback for Claude Code.
- **Dashboard**: on the first visit (or after a forgotten password) you paste the secret link and choose a password. Passwords use PBKDF2 at 10,000 rounds (the free-plan CPU limit). Sign-in attempts are rate-limited (8 per 15 minutes per IP).

## Data (D1 database `uslub-brain`)
`brains`, `items` (memory, note, highlight, preference, task, project, summary; tags, pinned, status, due date, details), `contacts`, `signatures`, `profile` (key/value, `company.*` for company facts), `history` (every change with the previous version), `sessions`, `oauth_*`, `attempts`. All deletes are soft (Trash in the dashboard). Brain data never goes into this public repository.

## Deploy and test
```
python3 brain/server/deploy.py                       # schema + code (idempotent)
python3 brain/server/deploy.py --new-brain "اسم|Name|المسمى|Title"   # create a brain; prints its secret link once
node tests/brain.test.mjs                            # MCP session, tools, search, dashboard API, OAuth (local D1)
node tests/brain-attendance.test.mjs                 # Brain ↔ attendance worker (both local), Excel files opened with openpyxl
node tests/brain-dev.mjs                             # local server: http://localhost:8790/brain/ (prints a test link)
NODE_PATH=$(npm root -g) node tests/brain-ui.mjs     # browser walkthrough, screenshots in tests/out/brain/
```
