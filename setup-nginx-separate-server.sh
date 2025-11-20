#!/bin/bash

# Nginx Setup Script for Separate Server
# Use this script on the server where nginx is running (domain server)
# This server will proxy requests to the Docker server

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

DOMAIN="smartmailer.ai"
NGINX_CONFIG_PATH="/etc/nginx/sites-available/${DOMAIN}"
NGINX_ENABLED_PATH="/etc/nginx/sites-enabled/${DOMAIN}"

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Nginx Setup for Separate Server${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""

# Get Docker server IP
echo -e "${BLUE}Enter the IP address or hostname of your Docker server:${NC}"
echo -e "${YELLOW}Default: 140.238.243.178${NC}"
read -r DOCKER_SERVER_IP

if [ -z "$DOCKER_SERVER_IP" ]; then
    DOCKER_SERVER_IP="140.238.243.178"
fi

echo -e "${GREEN}✓ Domain: ${DOMAIN}${NC}"
echo -e "${GREEN}✓ Docker server: ${DOCKER_SERVER_IP}${NC}"
echo ""

# Check nginx
if ! command -v nginx >/dev/null 2>&1; then
    echo -e "${YELLOW}Installing nginx...${NC}"
    if command -v apt-get >/dev/null 2>&1; then
        sudo apt-get update
        sudo apt-get install -y nginx
    elif command -v yum >/dev/null 2>&1; then
        sudo yum install -y nginx
    else
        echo -e "${RED}Error: Cannot install nginx. Please install manually.${NC}"
        exit 1
    fi
fi

# Create nginx config
echo -e "${BLUE}Creating nginx configuration...${NC}"

if [ -f "$NGINX_CONFIG_PATH" ]; then
    echo -e "${YELLOW}⚠ Config file already exists: ${NGINX_CONFIG_PATH}${NC}"
    echo -e "${YELLOW}Do you want to add Dasha VOIP blocks to existing config? (y/n)${NC}"
    read -r response
    if [[ ! "$response" =~ ^([yY][eE][sS]|[yY])$ ]]; then
        echo -e "${YELLOW}Exiting. You can add the configuration manually.${NC}"
        exit 0
    fi
    ADD_TO_EXISTING=true
else
    ADD_TO_EXISTING=false
fi

if [ "$ADD_TO_EXISTING" = false ]; then
    # Create new config
    sudo tee "$NGINX_CONFIG_PATH" > /dev/null <<EOF
# Dasha VOIP App Configuration
# Domain: ${DOMAIN}
# Docker Server: ${DOCKER_SERVER_IP}

# HTTP server - redirect to HTTPS
server {
    listen 80;
    server_name ${DOMAIN};
    
    # Let's Encrypt challenge
    location /.well-known/acme-challenge/ {
        root /var/www/html;
    }
    
    # Redirect all other HTTP traffic to HTTPS
    location / {
        return 301 https://\$server_name\$request_uri;
    }
}

# HTTPS server
server {
    listen 443 ssl http2;
    server_name ${DOMAIN};

    # SSL Certificate paths (Let's Encrypt)
    # These will be automatically configured by certbot
    ssl_certificate /etc/letsencrypt/live/${DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${DOMAIN}/privkey.pem;
    
    # SSL Configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;
    
    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Dasha VOIP Backend API (must come before location /)
    # Proxies to Docker server backend (port 8082)
    location /api/ {
        proxy_pass http://${DOCKER_SERVER_IP}:8082;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Forwarded-Port \$server_port;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
    }

    # Dasha VOIP Frontend (root - must come after /api/)
    # Proxies to Docker server frontend (port 8083)
    location / {
        proxy_pass http://${DOCKER_SERVER_IP}:8083/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Forwarded-Port \$server_port;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
    }

    # Health check
    location /health {
        access_log off;
        return 200 "healthy\n";
        add_header Content-Type text/plain;
    }
}
EOF
    echo -e "${GREEN}✓ Created nginx configuration${NC}"
else
    echo ""
    echo -e "${YELLOW}Add these location blocks to your existing nginx config:${NC}"
    echo -e "${YELLOW}File: ${NGINX_CONFIG_PATH}${NC}"
    echo ""
    cat <<LOCATION_BLOCKS
    # Dasha VOIP Backend API (must come before location /)
    location /api/ {
        proxy_pass http://${DOCKER_SERVER_IP}:8082;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Forwarded-Port \$server_port;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
    }

    # Dasha VOIP Frontend (root - must come after /api/)
    location / {
        proxy_pass http://${DOCKER_SERVER_IP}:8083/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Forwarded-Port \$server_port;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
    }
LOCATION_BLOCKS
    echo ""
    echo -e "${YELLOW}Press Enter after adding the blocks...${NC}"
    read
fi

# Enable site
if [ ! -L "$NGINX_ENABLED_PATH" ]; then
    sudo ln -s "$NGINX_CONFIG_PATH" "$NGINX_ENABLED_PATH"
    echo -e "${GREEN}✓ Enabled nginx site${NC}"
fi

# Test nginx
echo -e "${BLUE}Testing nginx configuration...${NC}"
if sudo nginx -t; then
    echo -e "${GREEN}✓ Nginx configuration is valid${NC}"
else
    echo -e "${RED}✗ Nginx configuration has errors${NC}"
    exit 1
fi

# Reload nginx
echo -e "${BLUE}Reloading nginx...${NC}"
if sudo systemctl reload nginx; then
    echo -e "${GREEN}✓ Nginx reloaded successfully${NC}"
else
    echo -e "${YELLOW}⚠ Could not reload nginx. Restart manually:${NC}"
    echo -e "   ${YELLOW}sudo systemctl restart nginx${NC}"
fi

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Nginx Setup Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "Configuration:"
echo -e "  ${YELLOW}Domain:${NC} ${DOMAIN}"
echo -e "  ${YELLOW}Docker Server:${NC} ${DOCKER_SERVER_IP}"
echo -e "  ${YELLOW}Backend Proxy:${NC} http://${DOCKER_SERVER_IP}:8082"
echo -e "  ${YELLOW}Frontend Proxy:${NC} http://${DOCKER_SERVER_IP}:8083"
echo ""
echo -e "Access URLs:"
echo -e "  ${YELLOW}Frontend:${NC} https://${DOMAIN}/"
echo -e "  ${YELLOW}Backend:${NC} https://${DOMAIN}/api/health"
echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo -e "  1. Ensure ports 8082 and 8083 are open on Docker server"
echo -e "  2. Test connection: curl http://${DOCKER_SERVER_IP}:8082/health"
echo -e "  3. Set up SSL: sudo certbot --nginx -d ${DOMAIN}"
echo ""

