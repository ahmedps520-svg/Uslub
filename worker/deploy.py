#!/usr/bin/env python3
"""Deploy the Uslub attendance API to Cloudflare (free plan): D1 database, R2 bucket, Worker, cron.

    CF_API_TOKEN=…  python3 worker/deploy.py              # create what is missing, upload the code
    CF_API_TOKEN=…  python3 worker/deploy.py --schema     # also (re)apply worker/schema.sql (safe: IF NOT EXISTS)

Everything is idempotent. Secrets PIN_KEY and FILE_KEY are generated once (never stored in this
repository) and kept by Cloudflare across deploys. BREVO_API_KEY is added by the owner in the
Cloudflare dashboard. On the very first deploy an initial admin password is generated and printed
once; the dashboard asks for a new one at the first sign-in.
"""
import base64, hashlib, json, os, secrets, sys, urllib.error, urllib.request, uuid

SCRIPT = 'uslub-api'
DB_NAME = 'uslub'
BUCKET = 'uslub-files'
SITE_ORIGIN = 'https://ahmedps520-svg.github.io'
SITE_URL = 'https://ahmedps520-svg.github.io/Uslub/attendance/'
CRON = '0 9 * * *'          # 12:00 Riyadh: attendance summary to HR, after both offices have opened
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN = os.environ.get('CF_API_TOKEN', 'injected-by-proxy')
API = 'https://api.cloudflare.com/client/v4'
UA = 'Mozilla/5.0 (X11; Linux x86_64) uslub-deploy/1.0'  # Cloudflare blocks Python's default agent (error 1010)


def req(method, path, data=None, ctype='application/json', ok404=False, soft=False):
    body = data if isinstance(data, (bytes, type(None))) else json.dumps(data).encode()
    r = urllib.request.Request(API + path, data=body, method=method,
                               headers={'Authorization': f'Bearer {TOKEN}', 'Content-Type': ctype, 'User-Agent': UA})
    try:
        with urllib.request.urlopen(r, timeout=90) as res:
            return json.load(res)
    except urllib.error.HTTPError as e:
        text = e.read().decode()[:1200]
        if ok404 and e.code == 404:
            return None
        if soft:
            raise RuntimeError(text)
        sys.exit(f'{method} {path} -> {e.code}: {text}')


def account():
    accs = req('GET', '/accounts')['result']
    if not accs:
        sys.exit('No Cloudflare account visible to this token')
    return accs[0]['id']


def d1(acc):
    found = [d for d in req('GET', f'/accounts/{acc}/d1/database?name={DB_NAME}')['result'] if d['name'] == DB_NAME]
    if found:
        return found[0]['uuid'], False
    r = req('POST', f'/accounts/{acc}/d1/database', {'name': DB_NAME})['result']
    print('created D1 database', r['uuid'])
    return r['uuid'], True


def d1_query(acc, db, sql, params=None):
    return req('POST', f'/accounts/{acc}/d1/database/{db}/query', {'sql': sql, 'params': params or []})['result']


def r2(acc):
    """R2 bucket if R2 is enabled on the account, else None (then Workers KV is used)."""
    try:
        names = [b['name'] for b in req('GET', f'/accounts/{acc}/r2/buckets', soft=True)['result'].get('buckets', [])]
    except RuntimeError as e:
        print('R2 not available (' + str(e)[:80] + ') — using Workers KV for files')
        return None
    if BUCKET not in names:
        req('POST', f'/accounts/{acc}/r2/buckets', {'name': BUCKET})
        print('created R2 bucket', BUCKET)
    return BUCKET


def kv(acc):
    found = [n for n in req('GET', f'/accounts/{acc}/storage/kv/namespaces?per_page=100')['result'] if n['title'] == BUCKET]
    if found:
        return found[0]['id']
    r = req('POST', f'/accounts/{acc}/storage/kv/namespaces', {'title': BUCKET})['result']
    print('created KV namespace', r['id'])
    return r['id']


def subdomain(acc):
    r = req('GET', f'/accounts/{acc}/workers/subdomain', ok404=True)
    sub = r and r.get('result') and r['result'].get('subdomain')
    if not sub:
        sub = os.environ.get('CF_SUBDOMAIN', 'uslub-' + secrets.token_hex(2))
        req('PUT', f'/accounts/{acc}/workers/subdomain', {'subdomain': sub})
        print('created workers.dev subdomain', sub)
    return sub


def upload(acc, db, public_url, files):
    meta = {
        'main_module': 'worker.js',
        'compatibility_date': '2025-09-01',
        'compatibility_flags': ['nodejs_compat'],
        'bindings': [
            {'type': 'd1', 'name': 'DB', 'id': db},
            files,
            {'type': 'plain_text', 'name': 'PUBLIC_URL', 'text': public_url},
            {'type': 'plain_text', 'name': 'SITE_URL', 'text': SITE_URL},
            {'type': 'plain_text', 'name': 'ALLOWED_ORIGINS', 'text': SITE_ORIGIN + ',https://projects.mamar.site,http://localhost:8787'},
            {'type': 'plain_text', 'name': 'HASH_ITER', 'text': '10000'},
        ],
        'keep_bindings': ['secret_text'],
        'observability': {'enabled': True},
    }
    code = open(os.path.join(ROOT, 'worker/worker.js'), 'rb').read()
    b = uuid.uuid4().hex
    parts = [('metadata', 'metadata.json', 'application/json', json.dumps(meta).encode()),
             ('worker.js', 'worker.js', 'application/javascript+module', code)]
    body = b''.join(f'--{b}\r\nContent-Disposition: form-data; name="{n}"; filename="{f}"\r\nContent-Type: {t}\r\n\r\n'.encode() + c + b'\r\n'
                    for n, f, t, c in parts) + f'--{b}--\r\n'.encode()
    r = req('PUT', f'/accounts/{acc}/workers/scripts/{SCRIPT}', body, f'multipart/form-data; boundary={b}')
    print('uploaded worker', r['result'].get('etag', '')[:12])
    req('POST', f'/accounts/{acc}/workers/scripts/{SCRIPT}/subdomain', {'enabled': True, 'previews_enabled': False})
    req('PUT', f'/accounts/{acc}/workers/scripts/{SCRIPT}/schedules', [{'cron': CRON}])


def ensure_secrets(acc):
    have = {s['name'] for s in req('GET', f'/accounts/{acc}/workers/scripts/{SCRIPT}/secrets')['result']}
    for name, value in (('PIN_KEY', base64.b64encode(secrets.token_bytes(32)).decode()), ('FILE_KEY', secrets.token_urlsafe(32))):
        if name not in have:
            req('PUT', f'/accounts/{acc}/workers/scripts/{SCRIPT}/secrets', {'name': name, 'text': value, 'type': 'secret_text'})
            print('secret created:', name)
    if 'BREVO_API_KEY' not in have:
        print('note: BREVO_API_KEY not set yet (emails are off until the owner adds it in the dashboard)')


def bootstrap_admin(acc, db):
    rows = d1_query(acc, db, 'SELECT admin_pass_hash FROM settings WHERE id = 1')[0]['results']
    if rows and rows[0]['admin_pass_hash']:
        return
    pw = 'Uslub-' + secrets.token_urlsafe(6).replace('-', 'x').replace('_', 'y')
    salt = secrets.token_bytes(16)
    h = f"pbkdf2$10000${base64.b64encode(salt).decode()}${base64.b64encode(hashlib.pbkdf2_hmac('sha256', pw.encode(), salt, 10000)).decode()}"
    d1_query(acc, db, 'UPDATE settings SET admin_pass_hash = ?, must_change_password = 1 WHERE id = 1', [h])
    print(f'\n  INITIAL ADMIN LOGIN  →  username: admin   password: {pw}\n  (shown once; the dashboard asks for a new password at first sign-in)\n')


if __name__ == '__main__':
    acc = os.environ.get('CF_ACCOUNT_ID') or account()
    db, fresh = d1(acc)
    mig_dir = os.path.join(ROOT, 'worker/migrations')
    migs = sorted(f for f in os.listdir(mig_dir) if f.endswith('.sql')) if os.path.isdir(mig_dir) else []
    if fresh or '--schema' in sys.argv:
        d1_query(acc, db, open(os.path.join(ROOT, 'worker/schema.sql')).read())
        print('schema applied')
    d1_query(acc, db, 'CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, at TEXT NOT NULL)')
    if fresh:  # schema.sql already contains every migration
        for m in migs:
            d1_query(acc, db, "INSERT OR IGNORE INTO _migrations (name, at) VALUES (?, datetime('now'))", [m])
    done = {r['name'] for r in d1_query(acc, db, 'SELECT name FROM _migrations')[0]['results']}
    for m in migs:
        if m not in done:
            d1_query(acc, db, open(os.path.join(mig_dir, m)).read())
            d1_query(acc, db, "INSERT INTO _migrations (name, at) VALUES (?, datetime('now'))", [m])
            print('migration applied:', m)
    bucket = r2(acc)
    files = {'type': 'r2_bucket', 'name': 'FILES', 'bucket_name': bucket} if bucket else {'type': 'kv_namespace', 'name': 'KV', 'namespace_id': kv(acc)}
    sub = subdomain(acc)
    public_url = f'https://{SCRIPT}.{sub}.workers.dev'
    upload(acc, db, public_url, files)
    ensure_secrets(acc)
    bootstrap_admin(acc, db)
    print('live at', public_url)
