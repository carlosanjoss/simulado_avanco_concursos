#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
dir=${2:?private absolute folder}
[[ $dir = /* && $dir != "$PWD"* ]]
case "$1" in
export)
  mkdir "$dir"
  read -rsp 'URI da origem (sessão, TLS): ' source_uri
  echo
  [[ $source_uri == postgres*://* && $source_uri == *sslmode=verify-full* ]]
  psql "$source_uri" -XAtq -f kamatera/inventory.sql > "$dir/source.txt"
  psql "$source_uri" -XAtq -f kamatera/acl.sql > "$dir/acl.sql"
  help=$(supabase db dump --help)
  if [[ $help == *--remote* ]]; then flag=--remote
  elif [[ $help == *--db-url* ]]; then flag=--db-url
  else echo 'Verifique supabase db dump --help'; exit 1; fi
  supabase db dump "$flag=$source_uri" --role-only -f "$dir/roles.sql"
  supabase db dump "$flag=$source_uri" -f "$dir/schema.sql"
  supabase db dump "$flag=$source_uri" --use-copy --data-only -f "$dir/data.sql"
  (cd "$dir" && sha256sum roles.sql schema.sql data.sql acl.sql source.txt > SHA256SUMS)
  ;;
import)
  [[ ${3:-} == FRESH_TARGET ]]
  (cd "$dir" && sha256sum -c SHA256SUMS)
  sql() { bash kamatera/dc exec -T db psql -U supabase_admin -d postgres -X -v ON_ERROR_STOP=1 "$@"; }
  [[ $(sql -Atc "select not exists(select from pg_tables where schemaname='public') and not exists(select from auth.users) and not exists(select from storage.objects) and not exists(select from storage.buckets)") == t ]]
  {
    cat "$dir/roles.sql"
    echo
    cat "$dir/schema.sql"
    echo
    echo 'SET LOCAL session_replication_role = replica;'
    cat "$dir/data.sql"
    echo
    echo 'SET LOCAL session_replication_role = origin;'
    cat "$dir/acl.sql" kamatera/grants.sql kamatera/verify.sql
  } | sql -1 -f -
  sql -Atq < kamatera/inventory.sql > "$dir/target.txt"
  diff -u "$dir/source.txt" "$dir/target.txt"
  ;;
*) exit 2;;
esac
