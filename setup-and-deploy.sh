#!/bin/bash

# Complete Hosting Setup and Deployment Script
# This script sets up everything needed to host the Dasha VOIP app
# - Checks prerequisites
# - Sets up environment
# - Configures nginx
# - Deploys Docker containers
# - Tests the setup

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
DOMAIN="smartmailer.ai"
DOCKER_SERVER_IP="140.238.243.178"
NGINX_CONFIG_PATH="/etc/nginx/sites-available/${DOMAIN}"
NGINX_ENABLED_PATH="/etc/nginx/sites-enabled/${DOMAIN}"
BACKEND_PORT=8082
FRONTEND_PORT=8083

# Ask if nginx is on separate server
echo -e "${BLUE}Is nginx running on a separate server? (y/n)${NC}"
echo -e "${YELLOW}Default: n (same server)${NC}"
read -r SEPARATE_NGINX
if [[ "$SEPARATE_NGINX" =~ ^([yY][eE][sS]|[yY])$ ]]; then
    echo -e "${YELLOW}⚠ Nginx setup will be skipped on this server${NC}"
    echo -e "${YELLOW}Run setup-nginx-separate-server.sh on your nginx server instead${NC}"
    echo ""
    SKIP_NGINX=true
else
    SKIP_NGINX=false
    echo -e "${GREEN}✓ Using same server setup (nginx + Docker together)${NC}"
    echo -e "${GREEN}✓ Domain: ${DOMAIN}${NC}"
    echo -e "${GREEN}✓ Server IP: ${DOCKER_SERVER_IP}${NC}"
    echo ""
fi

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Dasha VOIP Complete Hosting Setup${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "${YELLOW}Note: If nginx is on a separate server, use:${NC}"
echo -e "${YELLOW}  - This script: For Docker server setup${NC}"
echo -e "${YELLOW}  - setup-nginx-separate-server.sh: For nginx server setup${NC}"
echo ""

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Step 1: Check prerequisites
echo -e "${BLUE}Step 1: Checking prerequisites...${NC}"

if ! command_exists docker; then
    echo -e "${RED}Error: Docker is not installed${NC}"
    echo -e "${YELLOW}Install Docker: https://docs.docker.com/get-docker/${NC}"
    exit 1
fi

if ! command_exists docker-compose && ! docker compose version &> /dev/null; then
    echo -e "${RED}Error: docker-compose is not installed${NC}"
    exit 1
fi

if ! command_exists nginx; then
    echo -e "${YELLOW}Warning: nginx is not installed${NC}"
    echo -e "${YELLOW}Installing nginx...${NC}"
    if command_exists apt-get; then
        sudo apt-get update
        sudo apt-get install -y nginx
    elif command_exists yum; then
        sudo yum install -y nginx
    else
        echo -e "${RED}Error: Cannot install nginx automatically. Please install it manually.${NC}"
        exit 1
    fi
fi

echo -e "${GREEN}✓ Prerequisites check passed${NC}"
echo ""

# Step 2: Check Docker is running
echo -e "${BLUE}Step 2: Checking Docker service...${NC}"
if ! docker info > /dev/null 2>&1; then
    echo -e "${RED}Error: Docker is not running${NC}"
    echo -e "${YELLOW}Starting Docker service...${NC}"
    sudo systemctl start docker
    sudo systemctl enable docker
fi
echo -e "${GREEN}✓ Docker is running${NC}"
echo ""

# Step 3: Setup environment file
echo -e "${BLUE}Step 3: Setting up environment file...${NC}"
if [ ! -f .env ]; then
    if [ -f env.docker.example ]; then
        cp env.docker.example .env
        echo -e "${GREEN}✓ Created .env from env.docker.example${NC}"
        echo -e "${YELLOW}⚠ IMPORTANT: Please edit .env file with your actual values:${NC}"
        echo -e "   - DASHA_API_KEY (required)"
        echo -e "   - DATABASE_URL (required)"
        echo -e "   - CORS_ORIGIN=https://${DOMAIN} (or http://${DOMAIN} if no SSL)"
        echo -e "   - VITE_API_URL=https://${DOMAIN}/api (or http://${DOMAIN}/api if no SSL)"
        echo ""
        echo -e "${YELLOW}Press Enter to continue after editing .env, or Ctrl+C to exit...${NC}"
        read
    else
        echo -e "${RED}Error: env.docker.example not found${NC}"
        exit 1
    fi
else
    echo -e "${GREEN}✓ .env file already exists${NC}"
fi

# Validate required variables
if ! grep -q "DASHA_API_KEY=" .env || grep -q "DASHA_API_KEY=your_" .env; then
    echo -e "${YELLOW}⚠ Warning: DASHA_API_KEY not set or using placeholder${NC}"
fi

if ! grep -q "DATABASE_URL=" .env || grep -q "DATABASE_URL=postgresql://user:password" .env; then
    echo -e "${YELLOW}⚠ Warning: DATABASE_URL not set or using placeholder${NC}"
fi

echo ""

# Step 4: Setup nginx configuration
if [ "$SKIP_NGINX" = true ]; then
    echo -e "${BLUE}Step 4: Skipping nginx setup (separate server)${NC}"
    echo -e "${YELLOW}⚠ Please run setup-nginx-separate-server.sh on your nginx server${NC}"
    echo ""
else
echo -e "${BLUE}Step 4: Setting up nginx configuration...${NC}"

# Ask about SSL type
echo -e "${BLUE}What SSL are you using?${NC}"
echo -e "  1) Cloudflare Flexible SSL (HTTP on origin, Cloudflare handles SSL)"
echo -e "  2) Cloudflare Full SSL (HTTPS on origin, needs SSL certificate)"
echo -e "  3) Let's Encrypt (direct SSL, no Cloudflare)"
echo -e "  4) No SSL (HTTP only)"
echo -e "${YELLOW}Enter choice (1-4, default: 2 for Cloudflare Full):${NC}"
read -r SSL_CHOICE
SSL_CHOICE=${SSL_CHOICE:-2}

# Check if nginx config already exists
if [ -f "$NGINX_CONFIG_PATH" ]; then
    echo -e "${YELLOW}⚠ Nginx config already exists at ${NGINX_CONFIG_PATH}${NC}"
    echo -e "${YELLOW}Do you want to add Dasha VOIP location blocks to existing config? (y/n)${NC}"
    read -r response
    if [[ "$response" =~ ^([yY][eE][sS]|[yY])$ ]]; then
        ADD_TO_EXISTING=true
    else
        echo -e "${YELLOW}Skipping nginx configuration. You can add it manually later.${NC}"
        ADD_TO_EXISTING=false
    fi
else
    ADD_TO_EXISTING=false
fi

if [ "$ADD_TO_EXISTING" = false ] && [ ! -f "$NGINX_CONFIG_PATH" ]; then
    # Create new nginx config based on SSL choice
    if [ "$SSL_CHOICE" = "1" ]; then
        # Cloudflare SSL configuration
        sudo tee "$NGINX_CONFIG_PATH" > /dev/null <<EOF
# Dasha VOIP App Configuration
# Domain: ${DOMAIN}
# Cloudflare SSL - Origin server uses HTTP (Flexible SSL) or HTTPS (Full SSL)

# Cloudflare IP ranges for real IP detection
set_real_ip_from 173.245.48.0/20;
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 103.22.200.0/22;
set_real_ip_from 103.31.4.0/22;
set_real_ip_from 141.101.64.0/18;
set_real_ip_from 108.162.192.0/18;
set_real_ip_from 190.93.240.0/20;
set_real_ip_from 188.114.96.0/20;
set_real_ip_from 197.234.240.0/22;
set_real_ip_from 198.41.128.0/17;
set_real_ip_from 162.158.0.0/15;
set_real_ip_from 104.16.0.0/13;
set_real_ip_from 104.24.0.0/14;
set_real_ip_from 172.64.0.0/13;
set_real_ip_from 131.0.72.0/22;
set_real_ip_from 2400:cb00::/32;
set_real_ip_from 2606:4700::/32;
set_real_ip_from 2803:f800::/32;
set_real_ip_from 2405:b500::/32;
set_real_ip_from 2405:8100::/32;
set_real_ip_from 2a06:98c0::/29;
set_real_ip_from 2c0f:f248::/32;
real_ip_header CF-Connecting-IP;

# HTTP server (Cloudflare Flexible SSL - Cloudflare handles SSL, origin uses HTTP)
server {
    listen 80;
    server_name ${DOMAIN};
    
    # Trust Cloudflare's X-Forwarded-Proto header
    map \$http_cf_visitor \$forwarded_proto {
        default \$http_x_forwarded_proto;
        ~*"scheme":"https" https;
    }

    # Dasha VOIP Backend API (must come before location /)
    location /api/ {
        proxy_pass http://localhost:${BACKEND_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header CF-Connecting-IP \$http_cf_connecting_ip;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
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
        proxy_pass http://localhost:${FRONTEND_PORT}/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header CF-Connecting-IP \$http_cf_connecting_ip;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$forwarded_proto;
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
    elif [ "$SSL_CHOICE" = "2" ]; then
        # Cloudflare Full SSL configuration (HTTPS on origin)
        echo -e "${BLUE}Cloudflare Full SSL mode selected${NC}"
        echo -e "${YELLOW}You need SSL certificates on the origin server.${NC}"
        echo ""
        echo -e "${BLUE}Where are your SSL certificates?${NC}"
        echo -e "  1) Cloudflare Origin Certificate (recommended)"
        echo -e "  2) Let's Encrypt certificate"
        echo -e "  3) Custom certificate path"
        echo -e "${YELLOW}Enter choice (1-3, default: 1):${NC}"
        read -r CERT_CHOICE
        CERT_CHOICE=${CERT_CHOICE:-1}
        
        if [ "$CERT_CHOICE" = "1" ]; then
            # Cloudflare Origin Certificate
            echo -e "${YELLOW}Cloudflare Origin Certificate setup:${NC}"
            echo -e "  1. Go to Cloudflare Dashboard → SSL/TLS → Origin Server"
            echo -e "  2. Click 'Create Certificate'"
            echo -e "  3. Download the certificate and private key"
            echo -e "  4. Save them to:"
            echo -e "     Certificate: /etc/ssl/cloudflare/${DOMAIN}.pem"
            echo -e "     Private Key: /etc/ssl/cloudflare/${DOMAIN}.key"
            echo ""
            echo -e "${YELLOW}Press Enter after you've placed the certificates, or Ctrl+C to exit...${NC}"
            read
            
            # Create directory if it doesn't exist
            sudo mkdir -p /etc/ssl/cloudflare
            
            CERT_PATH="/etc/ssl/cloudflare/${DOMAIN}.pem"
            KEY_PATH="/etc/ssl/cloudflare/${DOMAIN}.key"
            
            if [ ! -f "$CERT_PATH" ] || [ ! -f "$KEY_PATH" ]; then
                echo -e "${RED}Error: Certificates not found at:${NC}"
                echo -e "  Certificate: ${CERT_PATH}"
                echo -e "  Private Key: ${KEY_PATH}"
                echo -e "${YELLOW}Please place the certificates and run the script again.${NC}"
                exit 1
            fi
            
            echo -e "${GREEN}✓ Found certificates${NC}"
        elif [ "$CERT_CHOICE" = "2" ]; then
            # Let's Encrypt
            CERT_PATH="/etc/letsencrypt/live/${DOMAIN}/fullchain.pem"
            KEY_PATH="/etc/letsencrypt/live/${DOMAIN}/privkey.pem"
            echo -e "${YELLOW}Using Let's Encrypt certificates${NC}"
            echo -e "${YELLOW}If certificates don't exist, run: sudo certbot --nginx -d ${DOMAIN}${NC}"
        else
            # Custom path
            echo -e "${YELLOW}Enter full path to SSL certificate file:${NC}"
            read -r CERT_PATH
            echo -e "${YELLOW}Enter full path to SSL private key file:${NC}"
            read -r KEY_PATH
            
            if [ ! -f "$CERT_PATH" ] || [ ! -f "$KEY_PATH" ]; then
                echo -e "${RED}Error: Certificates not found${NC}"
                exit 1
            fi
        fi
        
        # Cloudflare Full SSL configuration
        sudo tee "$NGINX_CONFIG_PATH" > /dev/null <<EOF
# Dasha VOIP App Configuration
# Domain: ${DOMAIN}
# Cloudflare Full SSL - Origin server uses HTTPS

# Cloudflare IP ranges for real IP detection
set_real_ip_from 173.245.48.0/20;
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 103.22.200.0/22;
set_real_ip_from 103.31.4.0/22;
set_real_ip_from 141.101.64.0/18;
set_real_ip_from 108.162.192.0/18;
set_real_ip_from 190.93.240.0/20;
set_real_ip_from 188.114.96.0/20;
set_real_ip_from 197.234.240.0/22;
set_real_ip_from 198.41.128.0/17;
set_real_ip_from 162.158.0.0/15;
set_real_ip_from 104.16.0.0/13;
set_real_ip_from 104.24.0.0/14;
set_real_ip_from 172.64.0.0/13;
set_real_ip_from 131.0.72.0/22;
set_real_ip_from 2400:cb00::/32;
set_real_ip_from 2606:4700::/32;
set_real_ip_from 2803:f800::/32;
set_real_ip_from 2405:b500::/32;
set_real_ip_from 2405:8100::/32;
set_real_ip_from 2a06:98c0::/29;
set_real_ip_from 2c0f:f248::/32;
real_ip_header CF-Connecting-IP;

# HTTP server - redirect to HTTPS
server {
    listen 80;
    server_name ${DOMAIN};
    
    # Let's Encrypt challenge (if using Let's Encrypt)
    location /.well-known/acme-challenge/ {
        root /var/www/html;
    }
    
    # Redirect all HTTP traffic to HTTPS
    location / {
        return 301 https://\$server_name\$request_uri;
    }
}

# HTTPS server
server {
    listen 443 ssl http2;
    server_name ${DOMAIN};

    # SSL Certificate paths
    ssl_certificate ${CERT_PATH};
    ssl_certificate_key ${KEY_PATH};
    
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
    location /api/ {
        proxy_pass http://localhost:${BACKEND_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header CF-Connecting-IP \$http_cf_connecting_ip;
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
        proxy_pass http://localhost:${FRONTEND_PORT}/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header CF-Connecting-IP \$http_cf_connecting_ip;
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
    elif [ "$SSL_CHOICE" = "4" ]; then
        # HTTP only (no SSL)
        sudo tee "$NGINX_CONFIG_PATH" > /dev/null <<EOF
# Dasha VOIP App Configuration
# Domain: ${DOMAIN}
# HTTP only (no SSL)

server {
    listen 80;
    server_name ${DOMAIN};

    # Dasha VOIP Backend API (must come before location /)
    location /api/ {
        proxy_pass http://localhost:${BACKEND_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header CF-Connecting-IP \$http_cf_connecting_ip;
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
        proxy_pass http://localhost:${FRONTEND_PORT}/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header CF-Connecting-IP \$http_cf_connecting_ip;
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
    fi
    echo -e "${GREEN}✓ Created nginx configuration${NC}"
    
    # Enable the site
    if [ ! -L "$NGINX_ENABLED_PATH" ]; then
        sudo ln -s "$NGINX_CONFIG_PATH" "$NGINX_ENABLED_PATH"
        echo -e "${GREEN}✓ Enabled nginx site${NC}"
    fi
else
    # Add location blocks to existing config
    if [ "$ADD_TO_EXISTING" = true ]; then
        echo -e "${YELLOW}Adding Dasha VOIP location blocks to existing nginx config...${NC}"
        echo ""
        echo -e "${YELLOW}Please manually add these location blocks to ${NGINX_CONFIG_PATH}:${NC}"
        echo -e "${YELLOW}IMPORTANT: /api/ must come BEFORE location /${NC}"
        echo ""
        cat <<LOCATION_BLOCKS
    # Dasha VOIP Backend API (must come before location /)
    location /api/ {
        proxy_pass http://localhost:${BACKEND_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header CF-Connecting-IP \$http_cf_connecting_ip;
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
        proxy_pass http://localhost:${FRONTEND_PORT}/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header CF-Connecting-IP \$http_cf_connecting_ip;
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
        echo -e "${YELLOW}Press Enter after adding the blocks to continue...${NC}"
        read
    fi
fi

# Test nginx configuration
echo -e "${BLUE}Testing nginx configuration...${NC}"
if sudo nginx -t 2>/dev/null; then
    echo -e "${GREEN}✓ Nginx configuration is valid${NC}"
else
    echo -e "${RED}✗ Nginx configuration has errors${NC}"
    echo -e "${YELLOW}Please fix the errors and run this script again${NC}"
    exit 1
fi

echo ""

# Step 5: Build and deploy Docker containers
echo -e "${BLUE}Step 5: Building and deploying Docker containers...${NC}"

# Use docker compose (newer) or docker-compose (older)
if docker compose version &> /dev/null; then
    COMPOSE_CMD="docker compose"
else
    COMPOSE_CMD="docker-compose"
fi

# Stop existing containers
echo -e "${YELLOW}Stopping existing containers...${NC}"
$COMPOSE_CMD -f docker-compose.server.yml down 2>/dev/null || true

# Build images
echo -e "${YELLOW}Building Docker images...${NC}"
$COMPOSE_CMD -f docker-compose.server.yml build --no-cache

# Start containers
echo -e "${YELLOW}Starting containers...${NC}"
$COMPOSE_CMD -f docker-compose.server.yml up -d

# Wait for services to be healthy
echo -e "${YELLOW}Waiting for services to be healthy...${NC}"
sleep 10

# Check container status
echo ""
echo -e "${BLUE}Checking container status...${NC}"
if docker ps | grep -q "dasha-voip-backend"; then
    BACKEND_STATUS=$(docker inspect --format='{{.State.Health.Status}}' dasha-voip-backend 2>/dev/null || echo "unknown")
    if [ "$BACKEND_STATUS" = "healthy" ]; then
        echo -e "${GREEN}✓ Backend container is running and healthy${NC}"
    else
        echo -e "${YELLOW}⚠ Backend container is running (health: ${BACKEND_STATUS})${NC}"
    fi
else
    echo -e "${RED}✗ Backend container failed to start${NC}"
    echo -e "${YELLOW}Check logs: docker logs dasha-voip-backend${NC}"
fi

if docker ps | grep -q "dasha-voip-frontend"; then
    FRONTEND_STATUS=$(docker inspect --format='{{.State.Health.Status}}' dasha-voip-frontend 2>/dev/null || echo "unknown")
    if [ "$FRONTEND_STATUS" = "healthy" ]; then
        echo -e "${GREEN}✓ Frontend container is running and healthy${NC}"
    else
        echo -e "${YELLOW}⚠ Frontend container is running (health: ${FRONTEND_STATUS})${NC}"
    fi
else
    echo -e "${RED}✗ Frontend container failed to start${NC}"
    echo -e "${YELLOW}Check logs: docker logs dasha-voip-frontend${NC}"
fi

echo ""

# Step 6: Reload nginx
if [ "$SKIP_NGINX" = false ]; then
    echo -e "${BLUE}Step 6: Reloading nginx...${NC}"
    if sudo systemctl reload nginx 2>/dev/null; then
        echo -e "${GREEN}✓ Nginx reloaded successfully${NC}"
    else
        echo -e "${YELLOW}⚠ Could not reload nginx. You may need to restart it manually:${NC}"
        echo -e "   ${YELLOW}sudo systemctl restart nginx${NC}"
    fi
else
    echo -e "${BLUE}Step 6: Skipping nginx reload (separate server)${NC}"
fi

echo ""
fi

# Step 7: Test endpoints
echo -e "${BLUE}Step 7: Testing endpoints...${NC}"

# Test backend health
if curl -s -f http://localhost:${BACKEND_PORT}/health > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Backend health check passed (localhost:${BACKEND_PORT})${NC}"
else
    echo -e "${RED}✗ Backend health check failed${NC}"
fi

# Test frontend
if curl -s -f http://localhost:${FRONTEND_PORT} > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Frontend is accessible (localhost:${FRONTEND_PORT})${NC}"
else
    echo -e "${RED}✗ Frontend is not accessible${NC}"
fi

echo ""

# Final summary
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Deployment Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "Services are running on:"
echo -e "  ${YELLOW}Backend:${NC}  http://localhost:${BACKEND_PORT}"
echo -e "  ${YELLOW}Frontend:${NC} http://localhost:${FRONTEND_PORT}"
echo ""
echo -e "Access your application:"
echo -e "  ${YELLOW}Frontend:${NC} https://${DOMAIN}/"
echo -e "  ${YELLOW}Backend API:${NC} https://${DOMAIN}/api/health"
echo ""
echo -e "Useful commands:"
echo -e "  ${YELLOW}View logs:${NC}        $COMPOSE_CMD -f docker-compose.server.yml logs -f"
echo -e "  ${YELLOW}Stop services:${NC}     $COMPOSE_CMD -f docker-compose.server.yml down"
echo -e "  ${YELLOW}Restart services:${NC} $COMPOSE_CMD -f docker-compose.server.yml restart"
echo -e "  ${YELLOW}View status:${NC}      $COMPOSE_CMD -f docker-compose.server.yml ps"
echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo -e "  1. Ensure DNS points ${DOMAIN} to this server"
echo -e "  2. Set up SSL certificate (Let's Encrypt):"
echo -e "     ${BLUE}sudo certbot --nginx -d ${DOMAIN}${NC}"
echo -e "     ${BLUE}(This will automatically update the SSL paths in nginx config)${NC}"
echo ""

