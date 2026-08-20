#!/bin/bash
# Fantasy VM — One-Click Deploy Script
# Deploys Fantasy VM to a fresh Ubuntu 22.04/24.04 VPS.
# 
# Usage: ./deploy.sh [init|update|rollback]
# 
# This is the "boring stack" deploy — no Docker, no Kubernetes,
# no orchestration. Just copy files, restart services.

set -euo pipefail

# ═══════════════════════════════════════════════════════════════
# CONFIGURATION
# ═══════════════════════════════════════════════════════════════

APP_DIR="/var/www/fantasyvm"
REPO_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
BACKUP_BEFORE_UPDATE=true
PHP_VERSION="8.3"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log() { echo -e "${GREEN}[deploy]${NC} $1"; }
warn() { echo -e "${YELLOW}[deploy]${NC} $1"; }
error() { echo -e "${RED}[deploy]${NC} $1"; exit 1; }

# ═══════════════════════════════════════════════════════════════
# INIT — Fresh server setup
# ═══════════════════════════════════════════════════════════════

do_init() {
    log "Initializing Fantasy VM on fresh server..."
    
    # ─── System packages ─────────────────────────────────────
    log "Installing system packages..."
    apt-get update -qq
    apt-get install -y -qq \
        nginx \
        php${PHP_VERSION}-fpm \
        php${PHP_VERSION}-sqlite3 \
        php${PHP_VERSION}-curl \
        php${PHP_VERSION}-mbstring \
        php${PHP_VERSION}-gd \
        sqlite3 \
        certbot \
        python3-certbot-nginx \
        curl \
        git \
        rsync \
        unzip \
        fail2ban
    
    # ─── Directory structure ─────────────────────────────────
    log "Creating directory structure..."
    mkdir -p "$APP_DIR"/{backend,editor,status}
    mkdir -p "$APP_DIR/backend"/{public,src,storage}
    mkdir -p "$APP_DIR/backend/storage"/{exercises,assets,backups}
    mkdir -p "$APP_DIR/editor/web-export"
    mkdir -p /var/log/fantasyvm
    mkdir -p /var/log/php
    mkdir -p /var/backups/fantasyvm
    mkdir -p /run/php
    
    # ─── Deploy code ─────────────────────────────────────────
    log "Deploying application code..."
    rsync -a --delete \
        "$REPO_DIR/product/backend/" "$APP_DIR/backend/"
    rsync -a --delete \
        "$REPO_DIR/product/editor/web-export/" "$APP_DIR/editor/web-export/"
    rsync -a --delete \
        "$REPO_DIR/infrastructure/bash-scripts/" "$APP_DIR/infrastructure/bash-scripts/"
    rsync -a --delete \
        "$REPO_DIR/infrastructure/nginx/" "$APP_DIR/infrastructure/nginx/"
    rsync -a --delete \
        "$REPO_DIR/infrastructure/php-fpm/" "$APP_DIR/infrastructure/php-fpm/"
    
    # ─── Permissions ─────────────────────────────────────────
    log "Setting permissions..."
    chown -R www-data:www-data "$APP_DIR"
    chmod -R 755 "$APP_DIR"
    chmod -R 775 "$APP_DIR/backend/storage"
    chmod +x "$APP_DIR/infrastructure/bash-scripts/"*.sh
    chmod +x "$APP_DIR/infrastructure/bash-scripts/"*/*.sh
    
    # ─── Nginx config ────────────────────────────────────────
    log "Configuring Nginx..."
    cp "$APP_DIR/infrastructure/nginx/sites-available/fantasyvm.io" \
        /etc/nginx/sites-available/
    ln -sf /etc/nginx/sites-available/fantasyvm.io \
        /etc/nginx/sites-enabled/fantasyvm.io
    rm -f /etc/nginx/sites-enabled/default
    nginx -t || error "Nginx config test failed"
    
    # ─── PHP-FPM config ──────────────────────────────────────
    log "Configuring PHP-FPM..."
    cp "$APP_DIR/infrastructure/php-fpm/fantasyvm.conf" \
        /etc/php/${PHP_VERSION}/fpm/pool.d/
    php-fpm${PHP_VERSION} -t || error "PHP-FPM config test failed"
    
    # ─── Systemd services ────────────────────────────────────
    log "Enabling systemd services..."
    cp "$REPO_DIR/infrastructure/systemd/"*.service /etc/systemd/system/
    systemctl daemon-reload
    systemctl enable php8.3-fpm-fantasyvm
    systemctl enable fantasyvm-worker
    systemctl enable fantasyvm-monitor
    
    # ─── Database ────────────────────────────────────────────
    log "Initializing database..."
    if [ ! -f "$APP_DIR/backend/storage/fantasyvm.db" ]; then
        sudo -u www-data sqlite3 "$APP_DIR/backend/storage/fantasyvm.db" \
            < "$REPO_DIR/product/database/migrations/001_initial_schema.sql"
        log "Database initialized"
    fi
    
    # ─── Cron jobs ───────────────────────────────────────────
    log "Setting up cron jobs..."
    (crontab -u www-data -l 2>/dev/null; echo "0 3 * * * $APP_DIR/infrastructure/bash-scripts/backup/backup.sh") | sort -u | crontab -u www-data -
    (crontab -u www-data -l 2>/dev/null; echo "0 2 * * 0 certbot renew --quiet") | sort -u | crontab -u www-data -
    
    # ─── Start services ──────────────────────────────────────
    log "Starting services..."
    systemctl start php8.3-fpm-fantasyvm
    systemctl start fantasyvm-worker
    systemctl start fantasyvm-monitor
    systemctl restart nginx
    
    # ─── SSL (if domain configured) ──────────────────────────
    read -p "Configure SSL with Certbot? (domain required) [y/N]: " configure_ssl
    if [ "$configure_ssl" = "y" ] || [ "$configure_ssl" = "Y" ]; then
        read -p "Enter domain (e.g., fantasyvm.io): " domain
        certbot --nginx -d "$domain" -d "www.$domain" --non-interactive --agree-tos -m "admin@$domain"
    fi
    
    log "✅ Init complete!"
    log ""
    log "Next steps:"
    log "  1. Copy .env.example to .env and fill in your keys"
    log "  2. Run: sudo systemctl status php8.3-fpm-fantasyvm"
    log "  3. Visit: https://$domain/health"
}

# ═══════════════════════════════════════════════════════════════
# UPDATE — Deploy new code
# ═══════════════════════════════════════════════════════════════

do_update() {
    log "Deploying update..."
    
    # ─── Pre-update backup ───────────────────────────────────
    if [ "$BACKUP_BEFORE_UPDATE" = true ]; then
        log "Creating pre-update backup..."
        bash "$REPO_DIR/infrastructure/bash-scripts/backup/backup.sh" full
    fi
    
    # ─── Deploy code ─────────────────────────────────────────
    log "Deploying backend code..."
    rsync -a --delete \
        "$REPO_DIR/product/backend/" "$APP_DIR/backend/"
    
    log "Deploying editor build..."
    rsync -a --delete \
        "$REPO_DIR/product/editor/web-export/" "$APP_DIR/editor/web-export/"
    
    # ─── Run migrations ──────────────────────────────────────
    log "Running database migrations..."
    for migration in "$REPO_DIR"/product/database/migrations/*.sql; do
        migration_name=$(basename "$migration")
        if [ ! -f "$APP_DIR/backend/storage/.migration_$migration_name" ]; then
            sudo -u www-data sqlite3 "$APP_DIR/backend/storage/fantasyvm.db" < "$migration"
            touch "$APP_DIR/backend/storage/.migration_$migration_name"
            log "Applied: $migration_name"
        fi
    done
    
    # ─── Restart services ────────────────────────────────────
    log "Restarting services..."
    systemctl reload php8.3-fpm-fantasyvm
    systemctl reload fantasyvm-worker
    systemctl reload nginx
    
    log "✅ Update complete!"
}

# ═══════════════════════════════════════════════════════════════
# ROLLBACK — Restore from backup
# ═══════════════════════════════════════════════════════════════

do_rollback() {
    log "Available backups:"
    ls -la /var/backups/fantasyvm/*.tar.gz 2>/dev/null || error "No backups found"
    
    read -p "Enter backup filename to restore: " backup_file
    BACKUP_PATH="/var/backups/fantasyvm/$backup_file"
    
    if [ ! -f "$BACKUP_PATH" ]; then
        error "Backup not found: $BACKUP_PATH"
    fi
    
    log "Restoring from $backup_file..."
    
    # Stop services
    systemctl stop fantasyvm-worker
    systemctl stop php8.3-fpm-fantasyvm
    
    # Extract backup
    RESTORE_DIR=$(mktemp -d)
    tar xzf "$BACKUP_PATH" -C "$RESTORE_DIR"
    
    # Restore database
    BACKUP_NAME=${backup_file%.tar.gz}
    if [ -f "$RESTORE_DIR/$BACKUP_NAME/fantasyvm.db" ]; then
        cp "$RESTORE_DIR/$BACKUP_NAME/fantasyvm.db" "$APP_DIR/backend/storage/fantasyvm.db"
        chown www-data:www-data "$APP_DIR/backend/storage/fantasyvm.db"
        log "Database restored"
    fi
    
    # Restore storage
    if [ -f "$RESTORE_DIR/$BACKUP_NAME/storage.tar.gz" ]; then
        tar xzf "$RESTORE_DIR/$BACKUP_NAME/storage.tar.gz" -C "$APP_DIR/backend/storage/"
        log "Storage restored"
    fi
    
    # Cleanup
    rm -rf "$RESTORE_DIR"
    
    # Restart services
    systemctl start php8.3-fpm-fantasyvm
    systemctl start fantasyvm-worker
    
    log "✅ Rollback complete!"
}

# ═══════════════════════════════════════════════════════════════
# MAIN
# ═══════════════════════════════════════════════════════════════

case "${1:-help}" in
    init)
        do_init
        ;;
    update)
        do_update
        ;;
    rollback)
        do_rollback
        ;;
    *)
        echo "Usage: $0 {init|update|rollback}"
        echo ""
        echo "  init     — Fresh server setup (install + configure everything)"
        echo "  update   — Deploy new code (backup → deploy → restart)"
        echo "  rollback — Restore from backup"
        exit 1
        ;;
esac
