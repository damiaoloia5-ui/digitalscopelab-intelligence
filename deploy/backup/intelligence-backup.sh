#!/usr/bin/env bash
# DigitalScope Intelligence 备份脚本（mysqldump，对齐生态 Runbook 结构）
# cron 示例（每日 03:20）：20 3 * * * /opt/digitalscopelab/intelligence-server/backup/intelligence-backup.sh
# 恢复与最小权限账户说明：工作区根 DATABASE_BACKUP_RESTORE_RUNBOOK.md
set -euo pipefail

BACKUP_DIR="${DSL_BACKUP_DIR:-/var/backups/digitalscopelab/intelligence}"
RETENTION_DAYS=7
DB_NAME="dsl_intelligence"
DB_USER="${DSL_BACKUP_DB_USER:-dsl_backup}"
DB_HOST="${DSL_BACKUP_DB_HOST:-127.0.0.1}"
DB_PORT="${DSL_BACKUP_DB_PORT:-3306}"
DB_PASSWORD="${DSL_BACKUP_DB_PASSWORD:?DSL_BACKUP_DB_PASSWORD is required}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$BACKUP_DIR/${DB_NAME}_${STAMP}.sql.gz"

mysqldump \
  --host="$DB_HOST" --port="$DB_PORT" \
  --user="$DB_USER" --password="$DB_PASSWORD" \
  --single-transaction --routines --triggers \
  "$DB_NAME" | gzip > "$FILE"

# 保留期滚动
find "$BACKUP_DIR" -name "${DB_NAME}_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete

echo "[backup] wrote $FILE ($(du -h "$FILE" | cut -f1)); retained $(ls -1 "$BACKUP_DIR" | wc -l) files"
