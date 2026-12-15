#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
domain=$(sed -n 's/^DOMAIN=//p' oci/.env)
[[ $domain =~ ^[a-z0-9.-]+\.[a-z]+$ ]]
site=/etc/nginx/conf.d/avanco.conf
mkdir -p /var/www/acme
if [[ ! -e /etc/letsencrypt/live/$domain/fullchain.pem ]]; then
  [[ ! -e $site ]] || { echo "Inspecione $site antes de tentar novamente"; exit 1; }
  awk '/^server [\{]/{current++} current==1 {print}' oci/nginx.conf | sed "s/DOMAIN/$domain/g" > "$site"
  nginx -t && systemctl reload nginx
  certbot certonly --webroot -w /var/www/acme -d "$domain" -m "${1:?email}" --agree-tos -n
fi
sed "s/DOMAIN/$domain/g" oci/nginx.conf > "$site"
nginx -t
systemctl reload nginx
printf '#!/bin/sh\nnginx -t && systemctl reload nginx\n' > /etc/letsencrypt/renewal-hooks/deploy/avanco
chmod 750 /etc/letsencrypt/renewal-hooks/deploy/avanco
systemctl enable --now certbot.timer
