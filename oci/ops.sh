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
    tls_warn=${AVANCO_TLS_WARN_SECONDS:-86400}
    if ! [[ $tls_warn =~ ^[1-9][0-9]{0,6}$ ]]; then
      printf '%s\n' 'Invalid AVANCO_TLS_WARN_SECONDS' >&2
      exit 2
    fi
    openssl x509 -checkend "$tls_warn" -noout -in "/etc/letsencrypt/live/$domain/fullchain.pem"
    ;;
  *) exit 2 ;;
esac
