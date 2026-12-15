#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
domain=$(sed -n 's/^DOMAIN=//p' oci/.env)
case "$1" in
  cleanup) bash oci/dc exec -T app node oci/probe.mjs cleanup ;;
  backup) bash oci/backup.sh backup ;;
  monitor)
    curl --fail --silent --show-error --max-time 15 "https://$domain/api/health" >/dev/null
    bash oci/dc exec -T app node oci/probe.mjs
    [[ $(df --output=pcent /var/lib/docker | tail -1 | tr -dc 0-9) -lt 85 ]]
    [[ $(( $(date +%s) - $(cat /var/lib/avanco-last-backup) )) -lt 93600 ]]
    openssl x509 -checkend 604800 -noout -in "/etc/letsencrypt/live/$domain/fullchain.pem"
    ;;
  *) exit 2 ;;
esac
