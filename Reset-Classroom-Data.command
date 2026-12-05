#!/bin/zsh
# Wipes test votes and answers so a class starts empty. Keeps the staff key.
# Refuses to run while the classroom host is live.
DATA="$HOME/Library/Application Support/MACC7026/classroom"
if pgrep -f "host/(start|room)\.py" >/dev/null; then
  echo "The classroom host is running. Quit it first (Control-C in its window), then run this again."
  exit 1
fi
if [ ! -d "$DATA" ]; then
  echo "Nothing to reset — no classroom data on this Mac yet."
  exit 0
fi
rm -f "$DATA/class.sqlite" "$DATA/class.sqlite-shm" "$DATA/class.sqlite-wal"
echo "Classroom data cleared. The next Start recreates an empty room; your staff key is unchanged."
