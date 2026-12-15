#!/bin/bash
# Run from a verified checkout on a dedicated new Ubuntu 24.04 host.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $EUID == 0 && $PWD == /opt/avanco && -d .git ]]
source /etc/os-release
[[ $ID = ubuntu && $VERSION_ID = 24.04 && $(dpkg --print-architecture) = amd64 ]]
[[ $(stat -c %U .) = avanco ]]
as_app() { runuser -u avanco -- "$@"; }
[[ $(as_app git branch --show-current) = dev-kamatera ]]
as_app git diff --quiet HEAD
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y ca-certificates curl python3 nginx certbot restic openssl util-linux
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod 644 /etc/apt/keyrings/docker.asc
  printf '%s\n' 'deb [arch=amd64 signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable' > /etc/apt/sources.list.d/avanco-docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
dpkg --compare-versions "$(docker compose version --short | sed 's/^v//')" ge 2.30.0
docker buildx version
usermod -aG docker avanco
systemctl enable --now docker nginx
as_app docker info --format '{{.Architecture}}'
install -d -m 700 /etc/avanco
install -m 644 kamatera/avanco@.service kamatera/*.timer /etc/systemd/system/
systemctl daemon-reload
case "${1:-setup}" in
  setup)
    if [[ ! -e kamatera/.env && ! -e kamatera/app.env ]]; then
      as_app python3 kamatera/init.py
    fi
    [[ -f kamatera/.env && -f kamatera/app.env ]]
    as_app bash kamatera/dc config -q
    echo 'Configure kamatera/.env e kamatera/app.env antes de iniciar o banco.'
    ;;
  recovery) echo 'Recuperação sem gerar segredos. Use backup.sh restore.' ;;
  *) exit 2 ;;
esac
