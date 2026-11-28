#!/usr/bin/env bash
# Build the hosted demo (Vercel) into examples/helikia/ui/.hosted:
#  - preprod reads go through the site's own /api/preprod-indexer function, so
#    no Blockfrost key is baked into the page (ui/.env.local is set aside);
#  - VITE_HOSTED_DEMO shows the wallet page's "proving isn't available here" note;
#  - the proving keys (*.prover, 235 MB for provePass) are left out: the hosted
#    site never proves, and joining the contract needs only verifier keys and IR.
# Deploy: cd .hosted && vercel deploy --prod   (BLOCKFROST_PROJECT_ID set in the Vercel project)
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env.local ]; then
  mv .env.local .env.local.hosted-build-aside
  trap 'mv .env.local.hosted-build-aside .env.local' EXIT
fi

VITE_PREPROD_INDEXER_PROXY=/api/preprod-indexer VITE_HOSTED_DEMO=1 npm run build

rm -rf .hosted
cp -r dist .hosted
find .hosted -name '*.prover' -delete
mkdir -p .hosted/api
cp vercel/api/preprod-indexer.js .hosted/api/
cp vercel/vercel.json .hosted/
# The Blockfrost key must not be in the page. Check for the real value where we know it.
for f in "$HOME/.blockfrost-preprod"; do
  if [ -s "$f" ] && grep -rqF -- "$(cat "$f")" .hosted; then
    echo "The Blockfrost key ended up in the bundle; not deploying this build." >&2
    rm -rf .hosted
    exit 1
  fi
done
du -sh .hosted
