#!/bin/bash
# Run as root. No pruning, no restore into an existing project.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
exec 9>/run/avanco-backup.lock
flock -n 9
set -a
source /etc/avanco/restic.env
set +a
case "$RESTIC_REPOSITORY" in s3:https://*|sftp:*|rest:https://*) ;; *) exit 2;; esac
tmp=$(mktemp -d /var/tmp/avanco.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
dc() { bash kamatera/dc "$@"; }
case "${1:-}" in
backup)
  dc exec -T db pg_basebackup -U supabase_admin -h /var/run/postgresql -D - -Ft -X fetch -c fast > "$tmp/pg.tar"
  dc exec -T db tar cf - -C /etc/postgresql-custom . > "$tmp/pgconfig.tar"
  docker run --rm --network none --volumes-from "$(dc ps -q storage):ro" node:24-bookworm-slim \
    tar --xattrs -cf - -C /var/lib/storage . > "$tmp/objects.tar"
  dc exec -T redis sh -ec 'f=$(mktemp); redis-cli --rdb "$f"; cat "$f"; rm "$f"' > "$tmp/redis.rdb"
  git rev-parse HEAD > "$tmp/revision"
  uname -m > "$tmp/arch"
  cp kamatera/.env kamatera/app.env "$tmp/"
  cd "$tmp"
  sha256sum pg.tar pgconfig.tar objects.tar redis.rdb revision arch .env app.env > SHA256SUMS
  restic backup --tag avanco .
  restic check
  date +%s > /var/lib/avanco-last-backup
  ;;
restore)
  [[ ${2:-} =~ ^[0-9a-f]{8,64}$ && ${3:-} =~ ^dr-[a-z0-9-]+$ ]]
  [[ ! -e kamatera/.env && ! -e kamatera/app.env ]]
  export COMPOSE_PROJECT_NAME=$3
  for v in pg pgconfig objects redis; do
    if docker volume inspect "${3}_$v" &>/dev/null; then exit 3; fi
  done
  restic restore "$2" --target "$tmp" --verify
  data=$(dirname "$(find "$tmp" -name SHA256SUMS -print -quit)")
  [[ $data == "$tmp"* ]]
  (cd "$data" && sha256sum -c SHA256SUMS)
  [[ $(cat "$data/arch") == "$(uname -m)" ]]
  [[ $(cat "$data/revision") == "$(git rev-parse HEAD)" ]]
  install -m 600 "$data/.env" "$data/app.env" kamatera/
  dc create --no-build db storage redis
  for v in pg pgconfig objects; do
    docker run --rm --network none -i -v "${3}_$v:/dst" node:24-bookworm-slim tar --numeric-owner --xattrs -xf - -C /dst < "$data/$v.tar"
  done
  docker run --rm -i -v "${3}_redis:/data" -v "$PWD/kamatera/redis-restore.sh:/restore:ro" redis:7.4-alpine sh /restore < "$data/redis.rdb"
  dc up -d --wait gateway srh
  echo "Validar em rede isolada com COMPOSE_PROJECT_NAME=$3"
  ;;
*) exit 2;;
esac
