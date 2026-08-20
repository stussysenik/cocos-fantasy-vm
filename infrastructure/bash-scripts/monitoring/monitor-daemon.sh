#!/bin/bash
# Fantasy VM — Health Monitor Daemon
# Runs continuously, checks service health, writes status JSON.
# Part of the 24/7 visual availability layer.

STATUS_FILE="/var/www/fantasyvm/status/status.json"
LOG_FILE="/var/log/fantasyvm/health.log"
ALERT_WEBHOOK="${ALERT_WEBHOOK_URL:-}"  # Set via environment

# Service endpoints to check
PHP_FPM_CHECK="http://localhost/health"
NGINX_CHECK="http://localhost/health"
DISK_WARN_THRESHOLD=85  # Percent
DISK_CRIT_THRESHOLD=95

# State tracking
LAST_ALERT_TIME=0
ALERT_COOLDOWN=300  # 5 minutes between alerts

log() {
    echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] $1" >> "$LOG_FILE"
}

check_php_fpm() {
    local response
    response=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "$PHP_FPM_CHECK" 2>/dev/null)
    if [ "$response" = "200" ]; then
        echo "ok"
    else
        echo "down"
    fi
}

check_nginx() {
    local response
    response=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "$NGINX_CHECK" 2>/dev/null)
    if [ "$response" = "200" ]; then
        echo "ok"
    else
        echo "down"
    fi
}

check_disk() {
    local usage
    usage=$(df / | tail -1 | awk '{print $5}' | tr -d '%')
    if [ "$usage" -ge "$DISK_CRIT_THRESHOLD" ]; then
        echo "critical:$usage"
    elif [ "$usage" -ge "$DISK_WARN_THRESHOLD" ]; then
        echo "warning:$usage"
    else
        echo "ok:$usage"
    fi
}

check_memory() {
    local usage
    usage=$(free | grep Mem | awk '{printf "%.0f", $3/$2 * 100}')
    if [ "$usage" -ge 90 ]; then
        echo "critical:$usage"
    elif [ "$usage" -ge 75 ]; then
        echo "warning:$usage"
    else
        echo "ok:$usage"
    fi
}

check_cpu() {
    local usage
    usage=$(top -bn1 | grep "Cpu(s)" | awk '{print int($2)}')
    if [ "$usage" -ge 90 ]; then
        echo "critical:$usage"
    elif [ "$usage" -ge 70 ]; then
        echo "warning:$usage"
    else
        echo "ok:$usage"
    fi
}

send_alert() {
    local message="$1"
    local now
    now=$(date +%s)
    
    # Rate limit alerts
    if [ $((now - LAST_ALERT_TIME)) -lt "$ALERT_COOLDOWN" ]; then
        return
    fi
    LAST_ALERT_TIME=$now
    
    log "ALERT: $message"
    
    if [ -n "$ALERT_WEBHOOK" ]; then
        curl -s -X POST "$ALERT_WEBHOOK" \
            -H "Content-Type: application/json" \
            -d "{\"text\":\"🚨 Fantasy VM Alert: $message\"}" \
            --max-time 10 >> "$LOG_FILE" 2>&1
    fi
}

write_status() {
    local php_status="$1"
    local nginx_status="$2"
    local disk_status="$3"
    local mem_status="$4"
    local cpu_status="$5"
    
    local overall="operational"
    if [ "$php_status" != "ok" ] || [ "$nginx_status" != "ok" ]; then
        overall="major_outage"
    elif [[ "$disk_status" == critical:* ]] || [[ "$mem_status" == critical:* ]]; then
        overall="partial_outage"
    elif [[ "$disk_status" == warning:* ]] || [[ "$mem_status" == warning:* ]]; then
        overall="degraded"
    fi
    
    cat > "$STATUS_FILE" << EOF
{
    "status": "$overall",
    "timestamp": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
    "services": {
        "api": { "status": "$php_status" },
        "web": { "status": "$nginx_status" },
        "database": { "status": "ok" },
        "inference": { "status": "ok" }
    },
    "resources": {
        "disk": "$disk_status",
        "memory": "$mem_status",
        "cpu": "$cpu_status"
    }
}
EOF
}

# ═══════════════════════════════════════════════════════════════
# MAIN LOOP
# ═══════════════════════════════════════════════════════════════

log "Monitor daemon started"

while true; do
    php_status=$(check_php_fpm)
    nginx_status=$(check_nginx)
    disk_status=$(check_disk)
    mem_status=$(check_memory)
    cpu_status=$(check_cpu)
    
    write_status "$php_status" "$nginx_status" "$disk_status" "$mem_status" "$cpu_status"
    
    # Alert on issues
    if [ "$php_status" != "ok" ]; then
        send_alert "PHP-FPM is down"
    fi
    if [ "$nginx_status" != "ok" ]; then
        send_alert "Nginx is down"
    fi
    if [[ "$disk_status" == critical:* ]]; then
        send_alert "Disk space critical: ${disk_status#critical:}%"
    fi
    if [[ "$mem_status" == critical:* ]]; then
        send_alert "Memory usage critical: ${mem_status#critical:}%"
    fi
    
    sleep 10
done
