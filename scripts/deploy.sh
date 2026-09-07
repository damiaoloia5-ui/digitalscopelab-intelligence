#!/usr/bin/env bash
# DigitalScope Intelligence 发布脚本（对齐 blog deploy.sh 模式）：
# verify → build → rsync releases → symlink current → pm2 reload → 健康检查 → 失败回滚
# 用法：TARGET=user@host ./scripts/deploy.sh  （需配置 SSH 与远端目录约定）
set -euo pipefail

TARGET="${TARGET:?set TARGET=user@host}"
WEB_ROOT="/var/www/digitalscopelab/intelligence"
SERVER_ROOT="/opt/digitalscopelab/intelligence-server"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

echo "[deploy] 1/6 verify (local)"
pnpm verify

echo "[deploy] 2/6 build (local)"
pnpm --filter @dsl-intelligence/server build
pnpm --filter @dsl-intelligence/web build

echo "[deploy] 3/6 rsync artifacts"
ssh "$TARGET" "mkdir -p $WEB_ROOT/releases/$STAMP $SERVER_ROOT/releases/$STAMP"
rsync -a --delete apps/server/dist/ "$TARGET:$SERVER_ROOT/releases/$STAMP/dist/"
rsync -a apps/server/node_modules/ "$TARGET:$SERVER_ROOT/releases/$STAMP/node_modules/"
rsync -a apps/web/.next/standalone/ "$TARGET:$WEB_ROOT/releases/$STAMP/"
rsync -a apps/web/.next/static/ "$TARGET:$WEB_ROOT/releases/$STAMP/.next/static/"
rsync -a apps/web/public/ "$TARGET:$WEB_ROOT/releases/$STAMP/public/" 2>/dev/null || true

echo "[deploy] 4/6 switch symlink + pm2 reload"
ssh "$TARGET" "cd $WEB_ROOT && ln -sfn releases/$STAMP current && pm2 reload dsl-intelligence-web || pm2 start deploy/pm2/ecosystem.config.cjs --only dsl-intelligence-web"
ssh "$TARGET" "cd $SERVER_ROOT && ln -sfn releases/$STAMP current && ln -sfn current/dist dist && pm2 reload dsl-intelligence-server || pm2 start deploy/pm2/ecosystem.config.cjs --only dsl-intelligence-server"

echo "[deploy] 5/6 health checks"
PREV="$(ssh "$TARGET" "readlink $WEB_ROOT/releases_prev 2>/dev/null || true")"
ssh "$TARGET" "ln -sfn \$(readlink $WEB_ROOT/current | sed 's|releases/|releases/|') $WEB_ROOT/releases_prev 2>/dev/null || true"
if ! ssh "$TARGET" "curl -fsS http://127.0.0.1:3300/api/health >/dev/null && curl -fsS http://127.0.0.1:3200/api/v1/health >/dev/null"; then
  echo "[deploy] health check FAILED — rolling back"
  ssh "$TARGET" "cd $WEB_ROOT && ln -sfn \$([ -n '$PREV' ] && echo $PREV || echo releases) current; pm2 reload dsl-intelligence-web dsl-intelligence-server" || true
  exit 1
fi

echo "[deploy] 6/6 done: $STAMP"
