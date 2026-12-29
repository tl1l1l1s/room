#!/usr/bin/env bash
# 사용: bash test/run.sh  (Cloudflare 계정은 쓰지 않는다)
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
export CI=1 WRANGLER_SEND_METRICS=false
[ ! -e test/.dev.vars ] || { echo "test/.dev.vars already exists"; exit 1; }
WORK="$(mktemp -d)"; PORT=18970; total_fail=0
node test/mock-siteverify.mjs 8799 > "$WORK/mock.log" 2>&1 & MOCK=$!
printf 'TURNSTILE_SECRET=test-secret\nIP_SALT=test-salt\n' > test/.dev.vars

run_group() {   # 이름, 설정 파일, 추가 인자...
  local g="$1" cfg="$2"; shift 2
  local persist="$WORK/state-$g"; PORT=$((PORT + 1))
  npx wrangler d1 migrations apply room-guestbook --local --persist-to "$persist" -c "$cfg" > "$WORK/mig-$g.log" 2>&1 || { echo "migration failed ($g)"; cat "$WORK/mig-$g.log"; total_fail=1; return; }
  # 이 시험이 띄운 프로세스만 묶음째 끝내려고 따로 띄운다
  python3 -c 'import os,sys; os.setsid(); os.execvp("npx",sys.argv[1:])' npx wrangler dev -c "$cfg" --port "$PORT" --ip 127.0.0.1 --persist-to "$persist" "$@" > "$WORK/dev-$g.log" 2>&1 & local dev=$!
  local up=0
  for _ in $(seq 1 80); do curl -s -o /dev/null --noproxy '*' "http://127.0.0.1:$PORT/drawings" && { up=1; break; }; sleep 0.5; done
  if [ "$up" = 1 ]; then node test/test.mjs "$g" "http://127.0.0.1:$PORT" "$persist" "$cfg" || total_fail=1; else echo "server did not start ($g)"; tail -20 "$WORK/dev-$g.log"; total_fail=1; fi
  kill -- "-$dev" 2>/dev/null; wait "$dev" 2>/dev/null
}
run_group A test/wrangler.test.jsonc
run_group B test/wrangler.test.jsonc --var REQUIRE_APPROVAL:0 --var DAILY_PER_IP:100 --var DAILY_TOTAL:2
run_group D test/wrangler.limit.jsonc
run_group E test/wrangler.test.jsonc --var MAX_STORED:1 --var DAILY_PER_IP:100
rm -f test/.dev.vars
run_group C test/wrangler.test.jsonc
kill "$MOCK" 2>/dev/null
echo "logs: $WORK"
[ "$total_fail" = 0 ] && echo "ALL PASS" || { echo "SOME FAILED"; exit 1; }
