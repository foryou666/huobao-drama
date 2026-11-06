#!/bin/bash
# Wait for current remaining_run to exit, then start patched retry loop.
LOG=/tmp/tailor-retry-watch.log
echo "[$(date -Is)] watch start" >> "$LOG"
while pgrep -f 'node.*scripts/_tailor_remaining_run.mjs' >/dev/null 2>&1; do
  echo "[$(date -Is)] waiting for current remaining_run" >> "$LOG"
  sleep 20
done
echo "[$(date -Is)] starting remaining_run retry" >> "$LOG"
cd /opt/hongguoduanju/backend || exit 1
rm -f /tmp/tailor-remaining.stop
exec env TAILOR_CHANNEL=xyq TAILOR_LOG=/tmp/tailor-remaining-retry.log \
  npx tsx scripts/_tailor_remaining_run.mjs >> /tmp/tailor-remaining-retry.log 2>&1
