# Fantasy VM — Nginx Configuration
# Main server block

# Rate limiting zones
limit_req_zone $binary_remote_addr zone=api:10m rate=30r/s;
limit_req_zone $binary_remote_addr zone=auth:10m rate=5r/m;

# ═══════════════════════════════════════════════════════════════
# UPSTREAM — PHP-FPM
# ═══════════════════════════════════════════════════════════════

upstream php_fantasyvm {
    server unix:/run/php/php8.3-fpm-fantasyvm.sock;
    keepalive 16;
}

# ═══════════════════════════════════════════════════════════════
# HTTP → HTTPS redirect
# ═══════════════════════════════════════════════════════════════

server {
    listen 80;
    listen [::]:80;
    server_name fantasyvm.io www.fantasyvm.io;
    return 301 https://$host$request_uri;
}

# ═══════════════════════════════════════════════════════════════
# MAIN APP — fantasyvm.io
# ═══════════════════════════════════════════════════════════════

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name fantasyvm.io;

    # SSL
    ssl_certificate /etc/letsencrypt/live/fantasyvm.io/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fantasyvm.io/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256;
    ssl_prefer_server_ciphers off;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://api.fantasyvm.io;" always;

    # Root
    root /var/www/fantasyvm/backend/public;
    index index.php;

    # Logging
    access_log /var/log/nginx/fantasyvm_access.log;
    error_log /var/log/nginx/fantasyvm_error.log;

    # ─── Static files (direct serve, no PHP) ─────────────────

    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|webp|glb|gltf|mp3|ogg|wav)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
        access_log off;
        try_files $uri =404;
    }

    # ─── API endpoints ───────────────────────────────────────

    location /api/ {
        limit_req zone=api burst=20 nodelay;
        
        try_files $uri /index.php$is_args$args;
    }

    # ─── Auth endpoints (stricter rate limit) ────────────────

    location ~ ^/api/auth/(login|register)$ {
        limit_req zone=auth burst=5 nodelay;
        
        try_files $uri /index.php$is_args$args;
    }

    # ─── Published exercises (cached) ────────────────────────

    location ~ ^/play/([a-zA-Z0-9_-]+)$ {
        # Published exercises are public — aggressive cache
        expires 1h;
        add_header Cache-Control "public";
        
        # If not found in static cache, proxy to PHP
        try_files /exercises/$1/index.html /index.php?exercise=$1;
    }

    # ─── PHP processing ──────────────────────────────────────

    location ~ \.php$ {
        fastcgi_pass php_fantasyvm;
        fastcgi_index index.php;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        include fastcgi_params;
        
        # Timeouts
        fastcgi_read_timeout 60s;
        fastcgi_send_timeout 60s;
        
        # Buffer
        fastcgi_buffer_size 8k;
        fastcgi_buffers 16 8k;
    }

    # ─── Deny access to sensitive files ──────────────────────

    location ~ /\. {
        deny all;
    }
    location ~ /\.(env|git|htaccess|htpasswd) {
        deny all;
    }
    location ~ /storage/ {
        deny all;
    }
    location ~ /vendor/ {
        deny all;
    }

    # ─── Status page ─────────────────────────────────────────

    location /health {
        access_log off;
        try_files /index.php$is_args$args =404;
    }
}

# ═══════════════════════════════════════════════════════════════
# EDITOR SUBDOMAIN — editor.fantasyvm.io
# ═══════════════════════════════════════════════════════════════

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name editor.fantasyvm.io;

    ssl_certificate /etc/letsencrypt/live/fantasyvm.io/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fantasyvm.io/privkey.pem;

    root /var/www/fantasyvm/editor/web-export;
    index index.html;

    # Editor is a SPA — all routes → index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Static assets with hash — cache forever
    location ~* \.[a-f0-9]{8,}\.(js|css|png|jpg|svg|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Proxy API calls to main domain
    location /api/ {
        proxy_pass https://fantasyvm.io;
        proxy_set_header Host fantasyvm.io;
        proxy_set_header X-Real-IP $remote_addr;
    }
}

# ═══════════════════════════════════════════════════════════════
# STATUS PAGE — status.fantasyvm.io
# ═══════════════════════════════════════════════════════════════

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name status.fantasyvm.io;

    ssl_certificate /etc/letsencrypt/live/fantasyvm.io/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fantasyvm.io/privkey.pem;

    root /var/www/fantasyvm/status;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
