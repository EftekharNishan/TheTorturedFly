#!/usr/bin/env bash
set -euo pipefail

PORT="${1:-8080}"
URL="http://127.0.0.1:${PORT}"

# Stop any prior FlyMapServer instance cleanly on this port
curl -s -X POST "${URL}/api/shutdown" >/dev/null 2>&1 || true
sleep 0.3

echo "[FlyMAP] Compiling pure-Java backend..."
mkdir -p build
find src -name "*.java" > build/sources.txt
javac -d build @build/sources.txt

echo "[FlyMAP] Starting local engine on ${URL} ..."
java -cp build com.flymap.bridge.FlyMapServer --port "${PORT}" --web web &
JAVA_PID=$!

cleanup() {
    echo ""
    echo "[FlyMAP] Shutting down..."
    curl -s -X POST "${URL}/api/shutdown" >/dev/null 2>&1 || true
    kill "${JAVA_PID}" >/dev/null 2>&1 || true
}
trap cleanup INT TERM EXIT

# Wait until /api/health responds
for _ in $(seq 1 40); do
    if curl -sf "${URL}/api/health" >/dev/null 2>&1; then
        break
    fi
    sleep 0.15
done

echo "[FlyMAP] Opening ${URL} ..."
if [ "$(uname -s)" = "Darwin" ]; then
    if [ -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ]; then
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --app="${URL}" --start-maximized >/dev/null 2>&1 &
    elif [ -x "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" ]; then
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" --app="${URL}" --start-maximized >/dev/null 2>&1 &
    else
        open "${URL}"
    fi
elif command -v google-chrome >/dev/null 2>&1; then
    google-chrome --app="${URL}" --start-maximized >/dev/null 2>&1 &
elif command -v chromium >/dev/null 2>&1; then
    chromium --app="${URL}" --start-maximized >/dev/null 2>&1 &
elif command -v chromium-browser >/dev/null 2>&1; then
    chromium-browser --app="${URL}" --start-maximized >/dev/null 2>&1 &
elif command -v microsoft-edge >/dev/null 2>&1; then
    microsoft-edge --app="${URL}" --start-maximized >/dev/null 2>&1 &
elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "${URL}" >/dev/null 2>&1 &
else
    echo "[FlyMAP] Open ${URL} in your browser."
fi

echo "[FlyMAP] Running. Press Ctrl+C to stop."
wait "${JAVA_PID}"
