#!/usr/bin/env bash
# 내 컴퓨터에서만 돌린다. Cloudflare 계정에는 접속하지 않는다.
# 준비: app에서 private-character를 만들고, config.js의 statsApi를 '/stats'로 바꾼 뒤 npm run build
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"; export CI=1 WRANGLER_SEND_METRICS=false
[ -f .dev.vars ] || { (umask 077; printf 'ADMIN_TOKEN=%s\n' "$(openssl rand -hex 32)" > .dev.vars); echo ".dev.vars에 관리자 비밀번호를 만들었습니다"; }
npx wrangler d1 migrations apply room-stats --local
for k in rig mesh maps; do npx wrangler r2 object put "room-character/$k.bin" --file "../app/private-character/$k.bin" --local; done
echo "방: http://localhost:8787  통계: http://localhost:8787/stats/admin (비밀번호는 site-worker/.dev.vars)"
exec npx wrangler dev --ip 127.0.0.1 --port 8787
