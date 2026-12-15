#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
[[ $(git branch --show-current) == dev-kamatera ]]
exec 9>.git/kamatera.lock
flock -n 9
git diff --quiet HEAD
if [[ ${1:-} != --rollback ]]; then
  if [[ -n ${1:-} ]]; then
    [[ $1 =~ ^[a-f0-9]{40}$ ]]
    git fetch origin dev-kamatera
    [[ $(git rev-parse FETCH_HEAD) == "$1" ]]
    git merge --ff-only "$1"
  fi
  python3 kamatera/preflight.py
fi
bash kamatera/release.sh "${1:-}"
