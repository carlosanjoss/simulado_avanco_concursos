"""Generate only local credentials, once. Never print keys."""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from pathlib import Path


def encode(obj):
    return base64.urlsafe_b64encode(obj).rstrip(b'=')


def token(role, key):
    now = int(time.time())
    payload = dict(role=role, iss='supabase', iat=now, exp=now + 365 * 86400)
    body = encode(b'{"alg":"HS256","typ":"JWT"}') + b'.' + encode(json.dumps(payload).encode())
    return (body + b'.' + encode(hmac.digest(key.encode(), body, hashlib.sha256))).decode()


os.umask(0o077)
values = {name: secrets.token_hex(32) for name in (
    'POSTGRES_PASSWORD', 'AUTH_PASSWORD', 'STORAGE_PASSWORD', 'REST_PASSWORD',
    'APP_PASSWORD', 'SB_JWT', 'REDIS_PASSWORD', 'SRH_TOKEN', 'CRON_SECRET', 'JWT_SECRET'
)}
for role in ('anon', 'service_role'):
    values[role.upper() + '_KEY'] = token(role, values['SB_JWT'])
with Path('kamatera/.env').open('x') as out:
    for name, value in values.items():
        print(f'{name}={value}', file=out)
    out.write('DOMAIN=localhost\nRELEASE=local\n')
with Path('kamatera/app.env').open('x') as out:
    out.write(Path('kamatera/app.env.example').read_text())
