#!/usr/bin/env bash
# ==============================================================================
# CARGOFLOW (FLEETORA) - PRODUCTION DATABASE BACKUP SCRIPT
# ==============================================================================
# Performs full PostgreSQL compressed backup, SHA256 checksum, and retention purge.
# Schedule via crontab: 0 2 * * * /app/scripts/backup_db.sh >> /app/logs/backup.log 2>&1
# ==============================================================================

set -euo pipefail

# Configuration
BACKUP_DIR="${BACKUP_DIR:-/backups/postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
DB_HOST="${DB_HOST:-db}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${POSTGRES_USER:-fleetora_user}"
DB_NAME="${POSTGRES_DB:-fleetora_db}"
PGPASSWORD="${POSTGRES_PASSWORD:-fleetora_password}"
export PGPASSWORD

mkdir -p "${BACKUP_DIR}"

BACKUP_FILE="${BACKUP_DIR}/fleetora_${DB_NAME}_${TIMESTAMP}.sql.gz"
CHECKSUM_FILE="${BACKUP_FILE}.sha256"

echo "===================================================================="
echo "[$(date)] Starting Fleetora PostgreSQL database backup..."
echo "Target Host: ${DB_HOST}:${DB_PORT} | Database: ${DB_NAME}"
echo "Destination: ${BACKUP_FILE}"

# Execute pg_dump with gzip compression
pg_dump -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -F p "${DB_NAME}" | gzip -9 > "${BACKUP_FILE}"

# Compute SHA256 verification checksum
sha256sum "${BACKUP_FILE}" > "${CHECKSUM_FILE}"

BACKUP_SIZE=$(du -h "${BACKUP_FILE}" | cut -f1)
echo "[$(date)] Backup successfully generated! File size: ${BACKUP_SIZE}"
echo "Checksum: $(cat "${CHECKSUM_FILE}")"

# Retention Enforcement: Purge backups older than RETENTION_DAYS
echo "[$(date)] Purging database dumps older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -type f -name "fleetora_${DB_NAME}_*.sql.gz*" -mtime "+${RETENTION_DAYS}" -exec rm -f {} +
echo "[$(date)] Backup and retention cycle completed successfully."
echo "===================================================================="
