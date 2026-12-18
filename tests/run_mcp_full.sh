#!/usr/bin/env bash
# Runs tests/mcp_full.py against a throwaway Sprout on a free port with an empty
# data folder, then stops it. Run from anywhere: bash tests/run_mcp_full.sh
set -u
cd "$(dirname "$0")/.."
D=$(mktemp -d)
P=$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
PORT=$P HOST=127.0.0.1 DATA_DIR=$D SPROUT_KEY_FILE=$D/test.key node server.mjs >"$D/log" 2>&1 &
SP=$!
trap 'kill $SP 2>/dev/null; wait $SP 2>/dev/null; rm -rf "$D"' EXIT
for i in $(seq 1 50); do curl -sf "http://127.0.0.1:$P/api/settings" >/dev/null && break; sleep 0.2; done
MP=$(curl -s -X POST -H 'content-type: application/json' -d '{"action":"on"}' "http://127.0.0.1:$P/api/mcp" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).path')
python3 tests/mcp_full.py "http://127.0.0.1:$P" "$MP"
