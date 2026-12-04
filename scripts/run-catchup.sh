#!/bin/zsh
# Jobcraft catch-up runner (LaunchAgent com.jobcraft.catchup: 11:45, 13:45, 15:45, 18:45 IST).
# Runs once a day: later runs that day do nothing after a successful one. --force runs anyway.
DIR="$HOME/jobcraft-catchup"
LOG="$HOME/jobcraft-catchup.log"
STAMP="$DIR/last-ok"
TODAY=$(date +%F)
NODE="__NODE__"
exec >> "$LOG" 2>&1
echo "---- $(date '+%F %T') ----"
if [[ "$1" != "--force" && -f "$STAMP" && "$(cat "$STAMP")" == "$TODAY" ]]; then echo "Already done today."; exit 0; fi
# after the Mac wakes, wait up to 10 minutes for the network
for i in {1..20}; do curl -s -o /dev/null -m 10 https://jobcraft-sooty.vercel.app && break; sleep 30; done
if "$NODE" "$DIR/catchup.mjs"; then echo "$TODAY" > "$STAMP"; echo "OK"; else echo "WARNING: catch-up failed, will retry at the next run"; fi
