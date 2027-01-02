#!/usr/bin/env bash

status=0
rounds=${E2E_REPEAT:-1}
case $rounds in '' | *[!0-9]* | 0) echo "E2E_REPEAT must be a positive integer" >&2; exit 1 ;; esac
for project in "$@"; do
  for round in $(seq 1 "$rounds"); do
    node seed.ts || exit 1
    device="$project"
    [ "$rounds" -gt 1 ] && device="$project-$round"
    E2E_DEVICE="$device" pnpm exec playwright test ${E2E_ARGS:-} --project "$project" || status=1
  done
done
exit $status
