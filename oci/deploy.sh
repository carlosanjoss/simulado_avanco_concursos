#!/bin/bash
set -euo pipefail
cd /opt/avanco
exec 9>.git/oci.lock
flock -n 9
[[ $(git branch --show-current) == dev-oracle && $1 =~ ^[a-f0-9]{40}$ ]]
git diff --exit-code --quiet HEAD
git fetch origin dev-oracle
[[ $(git rev-parse FETCH_HEAD) == "$1" ]]
git merge --ff-only "$1"
dc() { bash oci/dc "$@"; }
previous=$(sed -n 's/^RELEASE=//p' oci/.env)
[[ $previous =~ ^[a-zA-Z0-9._-]+$ ]]
export RELEASE=$1
dc build app
if ! dc up --no-deps --no-build --wait --wait-timeout 180 -d app; then
  export RELEASE=$previous
  dc up --no-deps --no-build --wait -d app
  exit 1
fi
sed -i "s/^RELEASE=.*/RELEASE=$RELEASE/" oci/.env
printf 'Active %s, previous %s\n' "$RELEASE" "$previous"
