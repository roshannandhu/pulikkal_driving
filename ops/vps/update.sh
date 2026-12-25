#!/usr/bin/env bash
set -euo pipefail

cd /opt/pulikkal
git pull
pnpm install --frozen-lockfile --filter . --filter wa-gateway...
pnpm --filter @pulikkal/wa-gateway build
sudo systemctl restart wa-gateway
systemctl status wa-gateway --no-pager
