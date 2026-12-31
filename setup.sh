#!/bin/sh
set -e
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Install Node.js 20 or newer: https://nodejs.org"; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ] || { echo "Node.js 20 or newer is needed. You have $(node -v)."; exit 1; }
npm ci --no-audit --no-fund
command -v ffmpeg >/dev/null || { echo "Now install ffmpeg: https://ffmpeg.org/download.html"; exit 1; }
./mapstory check examples/chokepoints.json
