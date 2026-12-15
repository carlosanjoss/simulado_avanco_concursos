"""Local deploy checks. Never emit values of private variables."""
from pathlib import Path
import re


def config(path):
    f = Path(path)
    if f.is_symlink() or f.stat().st_mode & 0o077:
        raise SystemExit(f'Use arquivo regular com chmod 600 em {path}')
    result = {}
    for line in f.read_text().splitlines():
        if not line or line.startswith('#'):
            continue
        key, sep, value = line.partition('=')
        if not sep or not re.fullmatch(r'[A-Z][A-Z0-9_]*', key) or key in result:
            raise SystemExit(f'Linha inválida ou duplicada em {path}')
        result[key] = value
    return result


infra = config('kamatera/.env')
app = config('kamatera/app.env')
host = infra.get('DOMAIN', '')
if not re.fullmatch(r'([a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}', host):
    raise SystemExit('Configure DOMAIN com o domínio de homologação')
if len(infra.get('JWT_SECRET', '')) < 32:
    raise SystemExit('JWT_SECRET precisa de pelo menos 32 caracteres')
if not app.get('OPENROUTER_API_KEY') or not (app.get('RESEND_API_KEY') or
        (app.get('SMTP_USER') and app.get('SMTP_PASS'))):
    raise SystemExit('Configure OpenRouter e email')
if any(value == 'offline-test-only' for value in app.values()):
    raise SystemExit('Credenciais de teste não podem ser implantadas')
if any(k.startswith(('VERCEL', 'SUPABASE_', 'NEXT_PUBLIC_', 'UPSTASH_', 'KAMATERA_'))
       or k in ('DATABASE_URL', 'DIRECT_URL', 'DEV_USER_EMAIL', 'NODE_OPTIONS') or k in infra
       for k in app):
    raise SystemExit('Remova variáveis de infraestrutura de kamatera/app.env')
