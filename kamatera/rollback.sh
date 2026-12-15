#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
exec bash kamatera/deploy.sh --rollback
