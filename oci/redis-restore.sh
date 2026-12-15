#!/bin/sh
# Redis 7 starts with appendonly=yes. Bootstrap its base file from a verified RDB.
set -eu
cd /data
test ! -e appendonlydir
mkdir appendonlydir
cd appendonlydir
base=appendonly.aof.1.base.rdb
cat > "$base"
redis-check-rdb "$base"
printf 'file %s seq 1 type b\n' "$base" > appendonly.aof.manifest
chown -R redis:redis /data/appendonlydir
