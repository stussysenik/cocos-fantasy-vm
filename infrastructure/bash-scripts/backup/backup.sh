#!/bin/bash
# Fantasy VM — Backup Script
# Runs daily via cron. Backs up:
# - SQLite database (hot backup via .backup command)
# - Exercise data (scene files, assets)
# - Configuration files
#
# Usage: ./backup.sh [full|incremental]
# Cron: 0 3 * * * /var/www/fantasyvm/infrastructure/bash-scripts/backup.sh

set -euo pipefail

# ═══════════════════════════════════════════════════════════════
# CONFIG
# ═══════════════════════════════════════════════════════════════

BACKUP_DIR="/var/backups/fantasyvm"
STORAGE_DIR="/var/www/fantasyvm/storage"
DB_PATH="/var/www/fantasyvm/storage/fantasyvm.db"
CONFIG_DIR="/var/www/fantasyvm/backend"
RETENTION_DAYS=30
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
HOSTNAME=$(hostname)
BACKUP_TYPE="${1:-full}"

# Remote backup (optional — configure in .env)
REMOTE_ENABLED="${REMOTE_BACKUP_ENABLED:-false}"
REMOTE_PATH="${REMOTE_BACKUP_PATH:-}"  # e.g., user@backup-server:/backups/fantasyvm

# ═══════════════════════════════════════════════════════════════
# FUNCTIONS
# ═══════════════════════════════════════════════════════════════

log() {
    echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] [backup] $1"
}

cleanup() {
    # Remove temporary files on exit
    rm -f "$BACKUP_DIR"/tmp_*
}

trap cleanup EXIT

ensure_dir() {
    mkdir -p "$BACKUP_DIR"
}

# ═══════════════════════════════════════════════════════════════
# BACKUP EXECUTION
# ═══════════════════════════════════════════════════════════════

log "Starting $BACKUP_TYPE backup..."

ensure_dir

BACKUP_NAME="fantasyvm_${HOSTNAME}_${TIMESTAMP}"
BACKUP_PATH="$BACKUP_DIR/$BACKUP_NAME"
mkdir -p "$BACKUP_PATH"

# ─── 1. Database backup ──────────────────────────────────────

log "Backing up database..."
sqlite3 "$DB_PATH" ".backup '$BACKUP_PATH/fantasyvm.db'"

# Verify backup
if [ -f "$BACKUP_PATH/fantasyvm.db" ]; then
    DB_SIZE=$(stat -f%z "$BACKUP_PATH/fantasyvm.db" 2>/dev/null || stat --format=%s "$BACKUP_PATH/fantasyvm.db" 2>/dev/null || echo "unknown")
    log "Database backup complete: $DB_SIZE bytes"
else
    log "ERROR: Database backup failed!"
    exit 1
fi

# ─── 2. Storage backup ───────────────────────────────────────

log "Backing up storage (exercises, assets)..."
if [ "$BACKUP_TYPE" = "full" ] || [ ! -f "$BACKUP_DIR/last_full_backup" ]; then
    # Full backup: everything
    tar czf "$BACKUP_PATH/storage.tar.gz" -C "$STORAGE_DIR" \
        --exclude='*.tmp' \
        --exclude='cache/*' \
        exercises/ assets/ 2>/dev/null
    
    echo "$TIMESTAMP" > "$BACKUP_DIR/last_full_backup"
    log "Full storage backup complete"
else
    # Incremental: only files modified since last backup
    LAST_BACKUP=$(cat "$BACKUP_DIR/last_full_backup")
    find "$STORAGE_DIR" -newer "$BACKUP_DIR/last_full_backup" -type f \
        ! -name "*.tmp" ! -path "*/cache/*" \
        -print0 | tar czf "$BACKUP_PATH/storage_incremental.tar.gz" --null -T - 2>/dev/null
    
    log "Incremental storage backup complete"
fi

# ─── 3. Config backup ────────────────────────────────────────

log "Backing up configuration..."
tar czf "$BACKUP_PATH/config.tar.gz" \
    -C "$CONFIG_DIR" .env 2>/dev/null || true
tar czf "$BACKup_PATH/nginx.tar.gz" \
    -C /etc/nginx sites-available/fantasyvm.io 2>/dev/null || true

# ─── 4. Create manifest ──────────────────────────────────────

cat > "$BACKUP_PATH/manifest.json" << EOF
{
    "version": "1.0",
    "type": "$BACKUP_TYPE",
    "timestamp": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
    "hostname": "$HOSTNAME",
    "files": {
        "database": "fantasyvm.db",
        "storage": "$([ "$BACKUP_TYPE" = "full" ] && echo "storage.tar.gz" || echo "storage_incremental.tar.gz")",
        "config": "config.tar.gz"
    },
    "sizes": {
        "database": $(stat -f%z "$BACKUP_PATH/fantasyvm.db" 2>/dev/null || stat --format=%s "$BACKUP_PATH/fantasyvm.db" 2>/dev/null || echo 0)
    }
}
EOF

# ─── 5. Compress entire backup ───────────────────────────────

log "Compressing backup archive..."
cd "$BACKUP_DIR"
tar czf "${BACKUP_NAME}.tar.gz" "$BACKUP_NAME"
rm -rf "$BACKUP_NAME"

FINAL_SIZE=$(stat -f%z "${BACKUP_NAME}.tar.gz" 2>/dev/null || stat --format=%s "${BACKUP_NAME}.tar.gz" 2>/dev/null || echo "unknown")
log "Backup archive: ${BACKUP_NAME}.tar.gz ($FINAL_SIZE bytes)"

# ─── 6. Upload to remote (if configured) ─────────────────────

if [ "$REMOTE_ENABLED" = "true" ] && [ -n "$REMOTE_PATH" ]; then
    log "Uploading to remote: $REMOTE_PATH"
    rsync -az --timeout=60 \
        "${BACKUP_NAME}.tar.gz" \
        "$REMOTE_PATH/" 2>/dev/null || \
    log "WARNING: Remote upload failed (will retry next backup)"
fi

# ─── 7. Cleanup old backups ──────────────────────────────────

log "Cleaning up backups older than $RETENTION_DAYS days..."
find "$BACKUP_DIR" -name "fantasyvm_*.tar.gz" -mtime +$RETENTION_DAYS -delete

# Count remaining backups
BACKUP_COUNT=$(find "$BACKUP_DIR" -name "fantasyvm_*.tar.gz" | wc -l)
log "Cleanup complete. $BACKUP_COUNT backups remaining."

log "✅ Backup complete: ${BACKUP_NAME}.tar.gz"
