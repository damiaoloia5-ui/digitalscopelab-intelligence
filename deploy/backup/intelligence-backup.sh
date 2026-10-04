#!/usr/bin/env bash
# DigitalScope Intelligence 备份脚本（mysqldump，对齐生态 Runbook 结构）
# cron 示例（每日 03:20）：20 3 * * * /opt/digitalscopelab/intelligence-server/backup/intelligence-backup.sh
# 恢复与最小权限账户说明：工作区根 DATABASE_BACKUP_RESTORE_RUNBOOK.md
#
# Phase 6.7 审计修复 + 6.8 envelope 接入（V0.14 收尾，2026-10-04）：
# 1) fail-closed——NODE_ENV/APP_ENV=production 且未配置 DSL_KEYS_DIR（Envelope
#    密钥环）时，在任何 dump 产生之前非零退出，禁止静默生成明文生产备份。
#    开发/测试保留显式明文（日志标记）。
# 2) 生产配置密钥环后产物为 dsl_intelligence_<ts>.sql.gz.dslenc
#    （X25519+HKDF+ChaCha20-Poly1305 envelope，复用 api 仓 backup-crypto 工具，
#    与 deploy/backup/mysql-backup.sh 同一封装链），封口后立即删除明文。
# 3) 凭据不出现在命令行（ps 可见面）——mysqldump 原生 MYSQL_PWD。
set -euo pipefail

BACKUP_DIR="${DSL_BACKUP_DIR:-/var/backups/digitalscopelab/intelligence}"
RETENTION_DAYS=7
DB_NAME="dsl_intelligence"
DB_USER="${DSL_BACKUP_DB_USER:-dsl_backup}"
DB_HOST="${DSL_BACKUP_DB_HOST:-127.0.0.1}"
DB_PORT="${DSL_BACKUP_DB_PORT:-3306}"
KEYS_DIR="${DSL_KEYS_DIR:-}"

IS_PRODUCTION_ENV="false"
if [ "${NODE_ENV:-}" = "production" ] || [ "${APP_ENV:-}" = "production" ]; then
  IS_PRODUCTION_ENV="true"
fi

# fail-closed 守卫先于一切副作用（含凭据检查）：生产无密钥环 → 直接拒绝
if [ "$IS_PRODUCTION_ENV" = "true" ] && [ -z "${KEYS_DIR}" ]; then
  echo "!!! ERROR: NODE_ENV/APP_ENV=production 且未配置 DSL_KEYS_DIR——拒绝产生明文备份（fail-closed）。" >&2
  echo "!!!        配置 DSL_KEYS_DIR 指向密钥环目录（与 api 仓共用 /etc/digitalscopelab/keys）后重试。" >&2
  echo "!!!        开发/测试环境请 unset NODE_ENV/APP_ENV（保留显式明文降级）。" >&2
  exit 1
fi

# backup-crypto 入口解析（与生态共享同一封装工具，所有者=api 仓）：
# 1) 显式指定 node 入口；2) api 常规发布位；3) api 时间戳发布位（1G 实机形态）
resolve_seal_script() {
  if [ -n "${DSL_BACKUP_CRYPTO_SCRIPT:-}" ] && [ -f "${DSL_BACKUP_CRYPTO_SCRIPT}" ]; then
    echo "${DSL_BACKUP_CRYPTO_SCRIPT}"
    return 0
  fi
  local candidate
  for candidate in \
    /opt/digitalscopelab/api-server/dist/scripts/backup-crypto.js \
    /opt/digitalscopelab/api-release-*/api-server/dist/scripts/backup-crypto.js; do
    if [ -f "$candidate" ]; then
      echo "$candidate"
      return 0
    fi
  done
  return 1
}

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

ENCRYPTION_MARK="plaintext（dev/test 显式降级）"

if [ -n "${KEYS_DIR}" ]; then
  if SEAL_SCRIPT="$(resolve_seal_script)"; then
    echo "[backup] sealing with ${SEAL_SCRIPT}"
    node "$SEAL_SCRIPT" seal --keys "${KEYS_DIR}" --file "$FILE"
    rm -f "$FILE"
    FILE="${FILE}.dslenc"
    ENCRYPTION_MARK="envelope（X25519+HKDF+ChaCha20-Poly1305）"
  else
    if [ "$IS_PRODUCTION_ENV" = "true" ]; then
      echo "!!! ERROR: 配置了 DSL_KEYS_DIR 但找不到 backup-crypto 工具（api 仓发布件）——" >&2
      echo "!!!        拒绝保留明文产物，中止（可用 DSL_BACKUP_CRYPTO_SCRIPT 显式指定入口）。" >&2
      rm -f "$FILE"
      exit 1
    fi
    echo "!!! WARNING: 开发环境未找到 backup-crypto 入口——${FILE} 以明文保留。"
  fi
fi

# 保留期滚动（明文与密文两种后缀一并清理）
find "$BACKUP_DIR" -name "${DB_NAME}_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete
find "$BACKUP_DIR" -name "${DB_NAME}_*.sql.gz.dslenc" -mtime "+${RETENTION_DAYS}" -delete

echo "[backup] wrote $FILE ($(du -h "$FILE" | cut -f1)); encryption=${ENCRYPTION_MARK}; retained $(ls -1 "$BACKUP_DIR" | wc -l) files"
