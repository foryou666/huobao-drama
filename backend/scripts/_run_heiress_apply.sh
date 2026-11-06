#!/bin/bash
set -euo pipefail
stamp=$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p /opt/hongguoduanju/data/backups
cp -a /opt/hongguoduanju/data/huobao_drama.db "/opt/hongguoduanju/data/backups/huobao_drama.before-heiress-ep-${stamp}.db"
echo "backed_up_${stamp}"
cd /opt/hongguoduanju/backend
node scripts/_apply_heiress_episode_match.mjs /tmp/_heiress_script.txt --apply
