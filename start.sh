#!/usr/bin/env bash
# Starts the game at http://localhost:8080 (another port: ./start.sh 9000)
cd "$(dirname "$0")" || exit 1
PORT="${1:-8080}"
(sleep 1; xdg-open "http://localhost:$PORT" >/dev/null 2>&1) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
