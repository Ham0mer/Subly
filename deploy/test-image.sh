#!/usr/bin/env bash
set -euo pipefail

image=${1:?Usage: bash deploy/test-image.sh IMAGE}
cid=$(docker run --detach --init --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --tmpfs /app/data:rw,uid=1000,gid=1000,mode=0700 \
  --health-interval 2s --health-retries 10 "$image")
trap 'docker rm -f "$cid" >/dev/null' EXIT

for attempt in {1..30}; do
  status=$(docker inspect --format '{{.State.Health.Status}}' "$cid")
  case "$status" in
    healthy|unhealthy) break ;;
  esac
  sleep 1
done
if [[ "$status" != healthy ]]; then
  docker logs "$cid"
  exit 1
fi

docker exec -i "$cid" node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
assert.deepEqual(readdirSync('node_modules/better-sqlite3/prebuilds'), [`linuxmusl-${process.arch}.node`])
const base = 'http://127.0.0.1:4319'
const home = await fetch(base)
assert.equal(home.status, 200)
const html = await home.text()
assert.match(html, /id="root"/)
const script = html.match(/src="(\/static\/js\/[^"]+\.js)"/)
assert.ok(script)
assert.equal((await fetch(base + script[1])).status, 200)
assert.equal((await fetch(base + '/api/items')).status, 401)
JS
