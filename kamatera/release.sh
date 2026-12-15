#!/bin/bash
# Called by deploy.sh while holding the deployment lock.
set -euo pipefail
umask 077
dc() { bash kamatera/dc "$@"; }
tag() { sed -n "s/^$1=//p" kamatera/.env; }
current=$(tag RELEASE)
valid() { [[ $1 =~ ^[0-9a-f]{40}-[0-9]+$ ]]; }
available() { valid "$1" && docker image inspect "avanco-kamatera:$1" >/dev/null; }
activate() {
  RELEASE="$1" dc up --no-deps --no-build --wait --wait-timeout 210 -d app &&
    RELEASE="$1" dc exec -T app node kamatera/probe.mjs
}
dc config -q
if [[ $current != local ]]; then available "$current"; fi
if [[ ${1:-} == --rollback ]]; then
  next=$(tag PREVIOUS_RELEASE)
  available "$next" || { echo 'Nenhuma imagem anterior válida disponível.' >&2; exit 1; }
else
  dc exec -T db psql -U supabase_admin -d postgres -X -v ON_ERROR_STOP=1 < kamatera/verify.sql
  next="$(git rev-parse HEAD)-$(date +%s)"
  [[ $next != "$current" ]]
  RELEASE="$next" dc build app
fi
state=$(mktemp kamatera/.env.XXXXXXXX)
trap 'rm -f -- "$state"' EXIT
sed '/^RELEASE=/d; /^PREVIOUS_RELEASE=/d' kamatera/.env > "$state"
printf '\nRELEASE=%s\nPREVIOUS_RELEASE=%s\n' "$next" "$current" >> "$state"
if activate "$next" && mv -- "$state" kamatera/.env; then
  printf 'Versão ativa %s. Anterior %s.\n' "$next" "$current"
  exit 0
fi
echo 'Falha de ativação.' >&2
if available "$current"; then
  activate "$current" || { echo 'Rollback falhou. Intervenção necessária.' >&2; exit 2; }
  echo "Imagem recuperada $current" >&2
fi
exit 1
