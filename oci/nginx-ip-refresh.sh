#!/bin/bash
# Refresh the existing HTTPS configuration of the IP-only Vultr staging host.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
domain=$(sed -n 's/^DOMAIN=//p' oci/.env)
[[ $domain == 155.138.223.44 ]]
site=/etc/nginx/conf.d/avanco-ip.conf
[[ -f $site && ! -L $site && -r /etc/letsencrypt/live/$domain/fullchain.pem ]]
exec 9>/run/avanco-nginx-refresh.lock
flock -n 9
before=$(mktemp /etc/nginx/avanco-prev.XXXXXXXX)
candidate=$(mktemp /etc/nginx/avanco-candidate.XXXXXXXX)
trap 'rm -f -- "$before" "$candidate"' EXIT
cp -p -- "$site" "$before"
sed -e "s/DOMAIN/$domain/g" -e 's@/var/www/acme@/var/www/html@g' oci/nginx.conf > "$candidate"
install -m 644 -- "$candidate" "$site"
if ! nginx -t || ! systemctl reload nginx ||
   ! curl --fail --silent --show-error --max-time 12 "https://$domain/api/health" >/dev/null; then
  cp -p -- "$before" "$site"
  nginx -t && systemctl reload nginx
  printf '%s\n' 'Reverted Nginx configuration' >&2
  exit 1
fi
printf '%s\n' 'Vultr staging Nginx updated after HTTPS health check'
