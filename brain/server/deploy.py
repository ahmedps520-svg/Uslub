#!/usr/bin/env python3
"""Deploy Uslub Brain (remote MCP server) to Cloudflare: its own D1 database + Worker on workers.dev.

    python3 brain/server/deploy.py                          # create what is missing, apply the schema, upload the code
    python3 brain/server/deploy.py --new-brain "مشاري الغامدي|Meshari Alghamdi|الرئيس التنفيذي|Chief Executive Officer (CEO)"
                                                            # create a brain (only if none exists, unless --another)
    python3 brain/server/deploy.py --attendance full        # attendance access for every brain: off / read / full
    python3 brain/server/deploy.py --relink                 # new shared key between the Brain and the attendance worker

Attendance link: a service binding ATTENDANCE → worker "uslub-api", plus one random key stored as the secret
ATTENDANCE_KEY here and BRAIN_SERVICE_KEY on the attendance worker (which only accepts it for a fixed list of
HR actions). Deploy the attendance worker (worker/deploy.py) first so it knows that key.

The API token comes from CF_API_TOKEN (in Claude cloud sessions the network proxy injects it).
Idempotent. BRAIN_SECRET is generated once and kept by Cloudflare. The connector key of a new brain
is printed ONCE: it is stored only as a hash (and sealed with BRAIN_SECRET). Never commit it.
"""
import json, os, secrets, sys, time, urllib.error, urllib.request, uuid, hashlib, datetime

SCRIPT = 'uslub-brain'
ATT_SCRIPT = 'uslub-api'
DB_NAME = 'uslub-brain'
ACCOUNT = os.environ.get('CF_ACCOUNT_ID', 'd7fc6679f42701f411e594972e7d2563')
SITE_ORIGIN = 'https://ahmedps520-svg.github.io'
DASH_URL = 'https://ahmedps520-svg.github.io/Uslub/brain/'
HERE = os.path.dirname(os.path.abspath(__file__))
TOKEN = os.environ.get('CF_API_TOKEN', 'injected-by-proxy')
API = 'https://api.cloudflare.com/client/v4'
UA = 'Mozilla/5.0 (X11; Linux x86_64) uslub-deploy/1.0'  # Cloudflare blocks Python's default agent (error 1010)


def req(method, path, data=None, ctype='application/json', ok404=False):
    body = data if isinstance(data, (bytes, type(None))) else json.dumps(data).encode()
    for attempt in range(6):
        r = urllib.request.Request(API + path, data=body, method=method,
                                   headers={'Authorization': f'Bearer {TOKEN}', 'Content-Type': ctype, 'User-Agent': UA})
        try:
            with urllib.request.urlopen(r, timeout=90) as res:
                return json.load(res)
        except urllib.error.HTTPError as e:
            text = e.read().decode()[:1200]
            if ok404 and e.code == 404:
                return None
            if e.code == 429 or (e.code >= 500 and attempt < 5):   # D1 rate limit (code 971) or a hiccup
                time.sleep(2 + attempt * 3)
                continue
            sys.exit(f'{method} {path} -> {e.code}: {text}')
    sys.exit(f'{method} {path}: gave up after retries')


def d1():
    found = [d for d in req('GET', f'/accounts/{ACCOUNT}/d1/database?name={DB_NAME}')['result'] if d['name'] == DB_NAME]
    if found:
        return found[0]['uuid']
    r = req('POST', f'/accounts/{ACCOUNT}/d1/database', {'name': DB_NAME})['result']
    print('created D1 database', r['uuid'])
    return r['uuid']


def d1_query(db, sql, params=None):
    return req('POST', f'/accounts/{ACCOUNT}/d1/database/{db}/query', {'sql': sql, 'params': params or []})['result']


def subdomain():
    r = req('GET', f'/accounts/{ACCOUNT}/workers/subdomain', ok404=True)
    sub = r and r.get('result') and r['result'].get('subdomain')
    if not sub:
        sys.exit('No workers.dev subdomain on this account')
    return sub


def upload(db, public_url):
    meta = {
        'main_module': 'worker.js',
        'compatibility_date': '2025-09-01',
        'bindings': [
            {'type': 'd1', 'name': 'DB', 'id': db},
            {'type': 'service', 'name': 'ATTENDANCE', 'service': ATT_SCRIPT, 'environment': 'production'},
            {'type': 'plain_text', 'name': 'PUBLIC_URL', 'text': public_url},
            {'type': 'plain_text', 'name': 'DASH_URL', 'text': DASH_URL},
            {'type': 'plain_text', 'name': 'ALLOWED_ORIGINS', 'text': SITE_ORIGIN + ',https://projects.mamar.site,http://localhost:8790'},
            {'type': 'plain_text', 'name': 'HASH_ITER', 'text': '10000'},
        ],
        'keep_bindings': ['secret_text'],
        'observability': {'enabled': True},
    }
    b = uuid.uuid4().hex
    parts = [('metadata', 'metadata.json', 'application/json', json.dumps(meta).encode())] + [
        (m, m, 'application/javascript+module', open(os.path.join(HERE, m), 'rb').read()) for m in ('worker.js', 'attendance.js', 'xlsx.js')]
    body = b''.join(f'--{b}\r\nContent-Disposition: form-data; name="{n}"; filename="{f}"\r\nContent-Type: {t}\r\n\r\n'.encode() + c + b'\r\n'
                    for n, f, t, c in parts) + f'--{b}--\r\n'.encode()
    r = req('PUT', f'/accounts/{ACCOUNT}/workers/scripts/{SCRIPT}', body, f'multipart/form-data; boundary={b}')
    print('uploaded worker', r['result'].get('etag', '')[:12])
    req('POST', f'/accounts/{ACCOUNT}/workers/scripts/{SCRIPT}/subdomain', {'enabled': True, 'previews_enabled': False})


def ensure_secret():
    have = {s['name'] for s in req('GET', f'/accounts/{ACCOUNT}/workers/scripts/{SCRIPT}/secrets')['result']}
    if 'BRAIN_SECRET' not in have:
        req('PUT', f'/accounts/{ACCOUNT}/workers/scripts/{SCRIPT}/secrets', {'name': 'BRAIN_SECRET', 'text': secrets.token_urlsafe(32), 'type': 'secret_text'})
        print('secret created: BRAIN_SECRET')


def secret_names(script):
    return {x['name'] for x in req('GET', f'/accounts/{ACCOUNT}/workers/scripts/{script}/secrets')['result']}


def link_attendance(force):
    """One shared key: ATTENDANCE_KEY (this worker) = BRAIN_SERVICE_KEY (attendance worker)."""
    if not force and 'ATTENDANCE_KEY' in secret_names(SCRIPT) and 'BRAIN_SERVICE_KEY' in secret_names(ATT_SCRIPT):
        return
    key = 'svc_' + secrets.token_urlsafe(32)
    req('PUT', f'/accounts/{ACCOUNT}/workers/scripts/{ATT_SCRIPT}/secrets', {'name': 'BRAIN_SERVICE_KEY', 'text': key, 'type': 'secret_text'})
    req('PUT', f'/accounts/{ACCOUNT}/workers/scripts/{SCRIPT}/secrets', {'name': 'ATTENDANCE_KEY', 'text': key, 'type': 'secret_text'})
    print('attendance link key set on both workers')


def migrate(db):
    cols = {r['name'] for r in d1_query(db, 'PRAGMA table_info(brains)')[0]['results']}
    if 'attendance_access' not in cols:
        d1_query(db, "ALTER TABLE brains ADD COLUMN attendance_access TEXT NOT NULL DEFAULT 'off'")
        print('migration: brains.attendance_access')


def new_brain(db, public_url, spec, another):
    n = d1_query(db, 'SELECT COUNT(*) AS n FROM brains')[0]['results'][0]['n']
    if n and not another:
        print(f'{n} brain(s) already exist; nothing created (use --another to add one more)')
        return
    parts = (spec.split('|') + ['', '', '', ''])[:4]
    key = secrets.token_urlsafe(32)
    bid = 'b_' + secrets.token_hex(6)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    d1_query(db, 'INSERT INTO brains (id, owner_ar, owner_en, title_ar, title_en, key_hash, created_at) VALUES (?,?,?,?,?,?,?)',
             [bid, *[p.strip() or None for p in parts], hashlib.sha256(key.encode()).hexdigest(), now])
    print(f'\n  NEW BRAIN {bid} for {parts[1] or parts[0]}')
    print(f'  CONNECTOR LINK (shown once, keep it private):\n  {public_url}/mcp/{key}\n')


if __name__ == '__main__':
    db = d1()
    d1_query(db, open(os.path.join(HERE, 'schema.sql')).read())
    migrate(db)
    print('schema applied')
    public_url = f'https://{SCRIPT}.{subdomain()}.workers.dev'
    upload(db, public_url)
    ensure_secret()
    link_attendance('--relink' in sys.argv)
    if '--attendance' in sys.argv:
        level = sys.argv[sys.argv.index('--attendance') + 1]
        assert level in ('off', 'read', 'full'), 'level must be off, read or full'
        d1_query(db, 'UPDATE brains SET attendance_access = ?', [level])
        print('attendance access for all brains:', level)
    if '--new-brain' in sys.argv:
        new_brain(db, public_url, sys.argv[sys.argv.index('--new-brain') + 1], '--another' in sys.argv)
    print('live at', public_url)
