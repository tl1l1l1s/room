#!/usr/bin/env bash
# 사용: bash test/worker.sh [rules,time,closed]
# 로컬 workerd, D1, R2, Durable Object만 쓴다. Cloudflare 계정에는 접속하지 않는다. time은 진짜로 45초를 기다린다
set -uo pipefail; set -m
cd "$(dirname "${BASH_SOURCE[0]}")/.."
export CI=1 WRANGLER_SEND_METRICS=false
ROOT="$(mktemp -d)"; fail=0; devs=(); names=(); ports=(); port=8801
trap 'for d in "${devs[@]:-}"; do [ -n "$d" ] && kill -- "-$d" 2>/dev/null; done' EXIT
prepare() {
  local W="$ROOT/$1" k; mkdir -p "$W/dist/projects/sample-1"; echo '<p>home</p>' > "$W/dist/index.html"; echo '<p>missing page</p>' > "$W/dist/404.html"; echo '<p>sample-1</p>' > "$W/dist/projects/sample-1/index.html"
  mkdir -p "$W/dist/assets"; cp ../app/public/_headers "$W/dist/"; echo 'export {}' > "$W/dist/assets/main-12345678.js"
  sed -e "s#\"src/worker.ts\"#\"$PWD/src/worker.ts\"#; s#\"../app/dist\"#\"$W/dist\"#; s#\"../stats/migrations\"#\"$PWD/../stats/migrations\"#; s#REPLACE_WITH_D1_DATABASE_ID#00000000-0000-0000-0000-000000000000#" wrangler.example.jsonc > "$W/wrangler.jsonc"
  [ "$1" = closed ] || echo 'ADMIN_TOKEN=worker-test-token-0123456789abcdefgh' > "$W/.dev.vars"
  npx wrangler d1 migrations apply room-stats --local --persist-to "$W/state" -c "$W/wrangler.jsonc" > "$W/prepare.log" 2>&1 || return 1
  for k in rig mesh; do echo "mock-$k" > "$W/$k"; npx wrangler r2 object put "room-character/$k.bin" --file "$W/$k" --local --persist-to "$W/state" -c "$W/wrangler.jsonc" >> "$W/prepare.log" 2>&1 || return 1; done
}
IFS=, read -ra want <<< "${1:-rules,time,closed}"
for m in "${want[@]}"; do prepare "$m" || { cat "$ROOT/$m/prepare.log"; exit 1; }; done
for m in "${want[@]}"; do                                     # 동시에 띄우면 wrangler가 안쪽 포트를 겹쳐 잡는 일이 있어 하나씩 띄운다
  npx wrangler dev -c "$ROOT/$m/wrangler.jsonc" --port "$port" --ip 127.0.0.1 --persist-to "$ROOT/$m/state" > "$ROOT/$m/dev.log" 2>&1 & devs+=($!)
  up=0; for _ in $(seq 1 60); do curl -s -o /dev/null --noproxy 127.0.0.1 "http://127.0.0.1:$port/" && { up=1; break; }; sleep 0.5; done
  [ "$up" = 1 ] || { echo "[$m] 서버가 뜨지 않음"; tail -20 "$ROOT/$m/dev.log"; exit 1; }
  names+=("$m"); ports+=("$port"); port=$((port + 1))
done
pids=(); for i in "${!names[@]}"; do node test/worker.mjs "${names[$i]}" "${ports[$i]}" "$ROOT/${names[$i]}" > "$ROOT/${names[$i]}/out.txt" 2>&1 & pids+=($!); done
for i in "${!pids[@]}"; do wait "${pids[$i]}" || fail=1; echo "[${names[$i]}]"; cat "$ROOT/${names[$i]}/out.txt"; done
[ "$fail" = 0 ] && echo "ALL PASS" || { echo "SOME FAILED ($ROOT)"; exit 1; }
