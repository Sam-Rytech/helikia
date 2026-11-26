#!/usr/bin/env bash
# Codespace setup for Helikia (no local Docker/WSL needed).
# Pins come from toolchain.json in midnight-examples: npm CLI 11.21.0, Compact CLI 0.5.3, compiler 0.36.1.
set -euo pipefail

npm install -g npm@11.21.0

curl --proto '=https' --tlsv1.2 -LsSf \
  https://github.com/midnightntwrk/compact/releases/download/compact-v0.5.3/compact-installer.sh | sh
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"
compact update 0.36.1

echo "node $(node --version) | npm $(npm --version) | $(compact compile --version)"
docker --version

if [ -f package.json ]; then npm install; fi
