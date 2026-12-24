#!/usr/bin/env bash
# Run from the repo root. Use only a build compiled for the local fixture.
set -euo pipefail
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55321 NEXT_PUBLIC_SUPABASE_ANON_KEY=local-test-only NEXT_TELEMETRY_DISABLED=1
grep -q -r -F "$NEXT_PUBLIC_SUPABASE_URL" .next/static || { echo "Build with the fixture URL first."; exit 1; }
node tests/browser/fixture.cjs &
mock=$!
node node_modules/next/dist/bin/next start -p 3111 -H 127.0.0.1 &
web=$!
trap 'kill "$web" "$mock" || true' EXIT
for i in {1..30}; do
  kill -0 "$web" "$mock"
  if curl -sf http://127.0.0.1:3111/offline >/dev/null; then break; fi
  sleep 1
done
node tests/browser/session.cjs
node tests/browser/offline.cjs
node tests/browser/training.cjs
node tests/browser/superset.cjs
node tests/browser/measurements.cjs
node tests/browser/program.cjs
node tests/browser/library.cjs
node tests/browser/transfer.cjs
node tests/browser/coaching.cjs
node tests/browser/quality.cjs
node tests/browser/public.cjs
