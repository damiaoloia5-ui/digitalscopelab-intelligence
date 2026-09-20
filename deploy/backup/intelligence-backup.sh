#!/usr/bin/env bash
# DigitalScope Intelligence 备份脚本（mysqldump，对齐生态 Runbook 结构）
# cron 示例（每日 03:20）：20 3 * * * /opt/digitalscopelab/intelligence-server/backup/intelligence-backup.sh
# 恢复与最小权限账户说明：工作区根 DATABASE_BACKUP_RESTORE_RUNBOOK.md
#
# Phase 6.7 审计修复：
# 1) fail-closed——NODE_ENV/APP_ENV=production 且未配置 DSL_KEYS_DIR（Envelope
#    密钥环，复用 api 仓 deploy/backup/backup-crypto）时，在任何 dump 产生之前
#    非零退出，禁止静默生成明文生产备份。开发/测试保留显式明文（日志标记）。
#    接入密文产物（*.sql.gz.age → DSL envelope）登记为 Phase 6.8 工作项。
# 2) 凭据不再出现在命令行（ps 可见面）——改用 mysqldump 原生支持的 MYSQL_PWD。
set -euo pipefail

BACKUP_DIR="${DSL_BACKUP_DIR:-/var/backups/digitalscopelab/intelligence}"
RETENTION_DAYS=7
DB_NAME="dsl_intelligence"
DB_USER="${DSL_BACKUP_DB_USER:-dsl_backup}"
DB_HOST="${DSL_BACKUP_DB_HOST:-127.0.0.1}"
DB_PORT="${DSL_BACKUP_DB_PORT:-3306}"
KEYS_DIR="${DSL_KEYS_DIR:-}"

# fail-closed 守卫先于一切副作用（含凭据检查）：生产无密钥环 → 直接拒绝
if [ "${NODE_ENV:-}" = "production" ] || [ "${APP_ENV:-}" = "production" ]; then
  if [ -z "${KEYS_DIR}" ]; then
    echo "!!! ERROR: NODE_ENV/APP_ENV=production 且未配置 DSL_KEYS_DIR——拒绝产生明文备份（fail-closed）。" >&2
    echo "!!!        Phase 6.8 接入 api 仓 backup-crypto envelope；配置 DSL_KEYS_DIR 指向密钥环目录后重试。" >&2
    echo "!!!        开发/测试环境请 unset NODE_ENV/APP_ENV（保留显式明文降级）。" >&2
    exit 1
  fi
  echo "!!! WARNING: DSL_KEYS_DIR 已配置但本脚本尚未接入 backup-crypto 封装（Phase 6.8 工作项）——本次产物仍为明文并在下方标记。" >&2
fi

DB_PASSWORD="${DSL_BACKUP_DB_PASSWORD:?DSL_BACKUP_DB_PASSWORD is required}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$BACKUP_DIR/${DB_NAME}_${STAMP}.sql.gz"

# MYSQL_PWD 环境变量由 mysqldump 原生支持：命令行/进程列表不出现口令
MYSQL_PWD="${DB_PASSWORD}" mysqldump \
  --host="$DB_HOST" --port="$DB_PORT" \
  --user="$DB_USER" \
  --single-transaction --no-tablespaces --routines --triggers \
  "$DB_NAME" | gzip > "$FILE"

# 保留期滚动
find "$BACKUP_DIR" -name "${DB_NAME}_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete

ENCRYPTION_MARK="plaintext（dev/test 显式降级）"
if [ "${NODE_ENV:-}" = "production" ] || [ "${APP_ENV:-}" = "production" ]; then
  ENCRYPTION_MARK="PLAINTEXT-IN-PRODUCTION（待 6.8 envelope 接入）"
fi
echo "[backup] wrote $FILE ($(du -h "$FILE" | cut -f1)); encryption=${ENCRYPTION_MARK}; retained $(ls -1 "$BACKUP_DIR" | wc -l) files"
