#!/usr/bin/env bash
# ==============================================================================
# CARGOFLOW (FLEETORA) - DATABASE RESTORE & DISASTER RECOVERY SCRIPT
# ==============================================================================
# Usage: ./scripts/restore_db.sh /backups/postgres/fleetora_fleetora_db_20261030_120000.sql.gz
# ==============================================================================

set -euo pipefail

if [ "$#" -lt 1 ]; then
    echo "Usage: $0 <path-to-gzipped-backup-file>"
    echo "Example: $0 /backups/postgres/fleetora_fleetora_db_20261030_120000.sql.gz"
    exit 1
fi

RESTORE_FILE="$1"
DB_HOST="${DB_HOST:-db}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${POSTGRES_USER:-fleetora_user}"
DB_NAME="${POSTGRES_DB:-fleetora_db}"
PGPASSWORD="${POSTGRES_PASSWORD:-fleetora_password}"
export PGPASSWORD

if [ ! -f "${RESTORE_FILE}" ]; then
    echo "ERROR: Backup archive '${RESTORE_FILE}' not found!"
    exit 1
fi

echo "===================================================================="
echo "WARNING: DISASTER RECOVERY DATABASE RESTORE OPERATION"
echo "Target Host: ${DB_HOST}:${DB_PORT} | Database: ${DB_NAME}"
echo "Source Dump: ${RESTORE_FILE}"
echo "===================================================================="
echo "THIS WILL OVERWRITE ALL EXISTING DATA IN DATABASE '${DB_NAME}'!"
read -p "Are you sure you want to proceed with restore? (yes/NO): " CONFIRMATION

if [ "${CONFIRMATION}" != "yes" ]; then
    echo "Restore aborted by operator."
    exit 0
fi

# Checksum Verification
CHECKSUM_FILE="${RESTORE_FILE}.sha256"
if [ -f "${CHECKSUM_FILE}" ]; then
    echo "[$(date)] Verifying SHA256 integrity checksum..."
    sha256sum -c "${CHECKSUM_FILE}" || {
        echo "ERROR: Backup checksum verification failed! File may be corrupted."
        exit 1
    }
    echo "Checksum OK."
fi

echo "[$(date)] Terminating active database connections..."
psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d postgres -c \
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${DB_NAME}' AND pid <> pg_backend_pid();" || true

echo "[$(date)] Dropping and recreating clean database '${DB_NAME}'..."
psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d postgres -c "DROP DATABASE IF EXISTS ${DB_NAME};"
psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d postgres -c "CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};"

echo "[$(date)] Streaming compressed archive into PostgreSQL..."
gunzip -c "${RESTORE_FILE}" | psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${DB_NAME}"

echo "[$(date)] Database restoration finished! Running vacuum analyze..."
psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${DB_NAME}" -c "VACUUM ANALYZE;"

echo "[$(date)] Database '${DB_NAME}' successfully restored from '${RESTORE_FILE}'."
echo "===================================================================="
