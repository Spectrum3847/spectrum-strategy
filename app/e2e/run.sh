#!/usr/bin/env bash

set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
app=$(dirname "$here")
projects=${E2E_PROJECTS:-ipad iphone pixel laptop firefox safari}
export E2E_OUT=${E2E_OUT:-$here/out}
mkdir -p "$E2E_OUT"

cd "$app"
pnpm install --frozen-lockfile
(cd e2e && pnpm install --frozen-lockfile --ignore-workspace)

if [ -z "${E2E_PREBUILT:-}" ]; then

  VITE_FIREBASE_EMULATORS=true pnpm exec vite build --outDir dist-check --emptyOutDir
  node e2e/check-build.mjs dist-check absent
  rm -rf dist-check

  VITE_FIREBASE_EMULATORS=true pnpm exec vite build --mode e2e --outDir dist-e2e --emptyOutDir
  node e2e/check-build.mjs dist-e2e present
elif [ ! -d dist-e2e ]; then
  echo "E2E_PREBUILT is set but app/dist-e2e is missing" >&2
  exit 1
fi
[ -z "${E2E_BUILD_ONLY:-}" ] || exit 0

cp "$app/../firestore.rules" "$here/firestore.rules"
cd "$here"
status=0
"${FIREBASE_BIN:-firebase}" emulators:exec --project demo-spectrum-e2e \
  --only auth,firestore "bash ./run-devices.sh $projects" || status=1
node check-audit.mjs "$E2E_OUT" || status=1
exit $status
