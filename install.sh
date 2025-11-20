#!/bin/bash

###############################################################################
# Dasha VOIP Installation Script
# For servers with 512MB RAM and 10GB storage
# Direct system installation (no Docker)
###############################################################################

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
APP_DIR="/opt/dasha-voip"
APP_USER="dasha-voip"
NODE_VERSION="18"  # LTS version
BACKEND_PORT=3000
FRONTEND_PORT=3001

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Dasha VOIP Installation Script${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}Please run as root (use sudo)${NC}"
    exit 1
fi

# Check system resources
echo -e "${YELLOW}Checking system resources...${NC}"
TOTAL_RAM=$(free -m | awk '/^Mem:/{print $2}')
TOTAL_DISK=$(df -BG / | awk 'NR==2 {print $4}' | sed 's/G//')

if [ "$TOTAL_RAM" -lt 400 ]; then
    echo -e "${YELLOW}Warning: System has less than 400MB RAM. Installation may be slow.${NC}"
fi

if [ "$TOTAL_DISK" -lt 5 ]; then
    echo -e "${RED}Error: Less than 5GB disk space available. Need at least 5GB.${NC}"
    exit 1
fi

echo -e "${GREEN}System resources OK${NC}"
echo ""

# Update system packages
echo -e "${YELLOW}Updating system packages...${NC}"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get upgrade -y -qq

# Install essential packages
echo -e "${YELLOW}Installing essential packages...${NC}"
apt-get install -y -qq \
    curl \
    wget \
    git \
    build-essential \
    python3 \
    ca-certificates \
    gnupg \
    lsb-release

# Install PostgreSQL
echo -e "${YELLOW}Installing PostgreSQL...${NC}"
if ! command -v psql &> /dev/null; then
    apt-get install -y -qq postgresql postgresql-contrib
    echo -e "${GREEN}PostgreSQL installed${NC}"
else
    echo -e "${GREEN}PostgreSQL already installed${NC}"
fi

# Configure PostgreSQL for minimal memory usage (512MB server)
echo -e "${YELLOW}Configuring PostgreSQL for low memory usage...${NC}"
PG_VERSION=$(psql --version | awk '{print $3}' | cut -d'.' -f1)
PG_CONF="/etc/postgresql/${PG_VERSION}/main/postgresql.conf"
PG_HBA="/etc/postgresql/${PG_VERSION}/main/pg_hba.conf"

if [ -f "$PG_CONF" ]; then
    # Backup original config
    cp "$PG_CONF" "${PG_CONF}.backup.$(date +%Y%m%d_%H%M%S)"
    
    # Optimize for 512MB RAM server
    # PostgreSQL will use ~64-96MB with these settings
    sed -i "s/#shared_buffers = 128MB/shared_buffers = 32MB/" "$PG_CONF"
    sed -i "s/#effective_cache_size = 4GB/effective_cache_size = 128MB/" "$PG_CONF"
    sed -i "s/#maintenance_work_mem = 64MB/maintenance_work_mem = 16MB/" "$PG_CONF"
    sed -i "s/#work_mem = 4MB/work_mem = 2MB/" "$PG_CONF"
    sed -i "s/#max_connections = 100/max_connections = 20/" "$PG_CONF"
    
    # Add minimal memory settings if not present
    if ! grep -q "shared_buffers = 32MB" "$PG_CONF"; then
        echo "" >> "$PG_CONF"
        echo "# Memory settings optimized for 512MB RAM server" >> "$PG_CONF"
        echo "shared_buffers = 32MB" >> "$PG_CONF"
        echo "effective_cache_size = 128MB" >> "$PG_CONF"
        echo "maintenance_work_mem = 16MB" >> "$PG_CONF"
        echo "work_mem = 2MB" >> "$PG_CONF"
        echo "max_connections = 20" >> "$PG_CONF"
    fi
    
    # Disable unnecessary features to save memory
    if ! grep -q "# Disable for low memory" "$PG_CONF"; then
        echo "" >> "$PG_CONF"
        echo "# Disable for low memory" >> "$PG_CONF"
        echo "shared_preload_libraries = ''" >> "$PG_CONF"
        echo "wal_buffers = 1MB" >> "$PG_CONF"
        echo "default_statistics_target = 50" >> "$PG_CONF"
    fi
    
    echo -e "${GREEN}PostgreSQL configured for minimal memory usage${NC}"
    echo -e "${YELLOW}PostgreSQL will use approximately 64-96MB RAM${NC}"
else
    echo -e "${YELLOW}Warning: Could not find PostgreSQL config file. Using defaults.${NC}"
fi

# Start and enable PostgreSQL
systemctl start postgresql
systemctl enable postgresql

# Create database and user
echo -e "${YELLOW}Setting up PostgreSQL database...${NC}"
DB_NAME="dasha_voip"
DB_USER="dasha_voip"
DB_PASSWORD=$(openssl rand -base64 32 | tr -d "=+/" | cut -c1-25)

# Create user and database
sudo -u postgres psql <<EOF
-- Create user if not exists
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_user WHERE usename = '$DB_USER') THEN
    CREATE USER $DB_USER WITH PASSWORD '$DB_PASSWORD';
  END IF;
END
\$\$;

-- Create database if not exists
SELECT 'CREATE DATABASE $DB_NAME OWNER $DB_USER'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '$DB_NAME')\gexec

-- Grant privileges
GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;
\q
EOF

echo -e "${GREEN}PostgreSQL database '$DB_NAME' created${NC}"
echo -e "${GREEN}Database user '$DB_USER' created${NC}"

# Restart PostgreSQL to apply config changes
systemctl restart postgresql
sleep 2

# Verify PostgreSQL is running
if systemctl is-active --quiet postgresql; then
    echo -e "${GREEN}PostgreSQL is running${NC}"
else
    echo -e "${RED}Warning: PostgreSQL failed to start. Check logs: journalctl -u postgresql${NC}"
fi

# Install nginx (reverse proxy)
echo -e "${YELLOW}Installing nginx...${NC}"
if ! command -v nginx &> /dev/null; then
    apt-get install -y -qq nginx
    echo -e "${GREEN}nginx installed${NC}"
else
    echo -e "${GREEN}nginx already installed${NC}"
fi

# Configure nginx for the application
echo -e "${YELLOW}Configuring nginx...${NC}"
NGINX_CONF="/etc/nginx/sites-available/dasha-voip"
cat > "$NGINX_CONF" <<EOF
# Dasha VOIP Application - Nginx Configuration
# This configuration proxies requests to the backend and frontend

upstream backend {
    server localhost:$BACKEND_PORT;
}

upstream frontend {
    server localhost:$FRONTEND_PORT;
}

server {
    listen 80;
    server_name _;  # Change this to your domain name

    # Increase body size limit for file uploads
    client_max_body_size 10M;

    # Frontend (React/Vite)
    location / {
        proxy_pass http://frontend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }

    # Backend API
    location /api {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        
        # CORS headers (if needed)
        add_header Access-Control-Allow-Origin * always;
        add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS" always;
        add_header Access-Control-Allow-Headers "Authorization, Content-Type" always;
        
        if (\$request_method = OPTIONS) {
            return 204;
        }
    }

    # Health check endpoint
    location /health {
        access_log off;
        return 200 "healthy\n";
        add_header Content-Type text/plain;
    }
}
EOF

# Enable the site
if [ -f /etc/nginx/sites-enabled/default ]; then
    rm /etc/nginx/sites-enabled/default
fi
ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/dasha-voip

# Test nginx configuration
if nginx -t 2>/dev/null; then
    echo -e "${GREEN}nginx configuration is valid${NC}"
    systemctl restart nginx
    systemctl enable nginx
    echo -e "${GREEN}nginx configured and started${NC}"
else
    echo -e "${YELLOW}Warning: nginx configuration test failed. Please check manually.${NC}"
fi

# Install Node.js 18.x LTS
echo -e "${YELLOW}Installing Node.js ${NODE_VERSION}.x LTS...${NC}"
if ! command -v node &> /dev/null || [ "$(node -v | cut -d'v' -f2 | cut -d'.' -f1)" != "$NODE_VERSION" ]; then
    curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | bash -
    apt-get install -y -qq nodejs
else
    echo -e "${GREEN}Node.js ${NODE_VERSION}.x already installed${NC}"
fi

# Verify Node.js installation
NODE_VER=$(node -v)
NPM_VER=$(npm -v)
echo -e "${GREEN}Node.js ${NODE_VER} installed${NC}"
echo -e "${GREEN}npm ${NPM_VER} installed${NC}"

# Install nginx (reverse proxy)
echo -e "${YELLOW}Installing nginx...${NC}"
if ! command -v nginx &> /dev/null; then
    apt-get install -y -qq nginx
    echo -e "${GREEN}nginx installed${NC}"
else
    echo -e "${GREEN}nginx already installed${NC}"
fi

# Install PM2 globally (process manager)
echo -e "${YELLOW}Installing PM2 process manager...${NC}"
npm install -g pm2@latest

# Create application user
echo -e "${YELLOW}Creating application user...${NC}"
if ! id "$APP_USER" &>/dev/null; then
    useradd -r -s /bin/bash -d "$APP_DIR" -m "$APP_USER"
    echo -e "${GREEN}User $APP_USER created${NC}"
else
    echo -e "${GREEN}User $APP_USER already exists${NC}"
fi

# Create application directory
echo -e "${YELLOW}Setting up application directory...${NC}"
mkdir -p "$APP_DIR"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

# Get the current script directory (where the app source is)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Copy application files
echo -e "${YELLOW}Copying application files...${NC}"
if [ -d "$SCRIPT_DIR/backend" ] && [ -d "$SCRIPT_DIR/frontend" ]; then
    # Copy from current directory
    cp -r "$SCRIPT_DIR/backend" "$APP_DIR/"
    cp -r "$SCRIPT_DIR/frontend" "$APP_DIR/"
    cp "$SCRIPT_DIR/README.md" "$APP_DIR/" 2>/dev/null || true
    echo -e "${GREEN}Application files copied${NC}"
else
    echo -e "${RED}Error: backend and frontend directories not found in $SCRIPT_DIR${NC}"
    echo -e "${YELLOW}Please run this script from the dasha-voip project root${NC}"
    exit 1
fi

# Set ownership
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

# Install backend dependencies
echo -e "${YELLOW}Installing backend dependencies...${NC}"
cd "$APP_DIR/backend"
sudo -u "$APP_USER" npm install --production=false

# Build backend
echo -e "${YELLOW}Building backend...${NC}"
sudo -u "$APP_USER" npm run build

# Install frontend dependencies
echo -e "${YELLOW}Installing frontend dependencies...${NC}"
cd "$APP_DIR/frontend"
sudo -u "$APP_USER" npm install

# Create frontend .env file BEFORE building (Vite reads it at build time)
echo -e "${YELLOW}Creating frontend environment file...${NC}"
if [ ! -f "$APP_DIR/frontend/.env" ]; then
    # Try to detect server IP
    SERVER_IP=$(hostname -I | awk '{print $1}' 2>/dev/null || echo "localhost")
    
    cat > "$APP_DIR/frontend/.env" <<EOF
VITE_API_URL=http://${SERVER_IP}:${BACKEND_PORT}/api
EOF
    chown "$APP_USER:$APP_USER" "$APP_DIR/frontend/.env"
    echo -e "${GREEN}Created frontend .env file with detected IP: ${SERVER_IP}${NC}"
    echo -e "${YELLOW}If this is incorrect, edit $APP_DIR/frontend/.env and rebuild:${NC}"
    echo -e "${YELLOW}  sudo nano $APP_DIR/frontend/.env${NC}"
    echo -e "${YELLOW}  cd $APP_DIR/frontend && sudo -u $APP_USER npm run build${NC}"
fi

# Build frontend
echo -e "${YELLOW}Building frontend for production...${NC}"
sudo -u "$APP_USER" npm run build

# Save database credentials for later use
echo "$DB_PASSWORD" > /tmp/dasha_voip_db_password.txt
chmod 600 /tmp/dasha_voip_db_password.txt

# Create environment file template
echo -e "${YELLOW}Setting up environment configuration...${NC}"
if [ ! -f "$APP_DIR/backend/.env" ]; then
    if [ -f "$APP_DIR/backend/env.example" ]; then
        cp "$APP_DIR/backend/env.example" "$APP_DIR/backend/.env"
        # Update DATABASE_URL with local PostgreSQL credentials
        sed -i "s|DATABASE_URL=.*|DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@localhost:5432/${DB_NAME}|" "$APP_DIR/backend/.env"
        chown "$APP_USER:$APP_USER" "$APP_DIR/backend/.env"
        echo -e "${GREEN}Created .env file from template${NC}"
        echo -e "${GREEN}DATABASE_URL configured for local PostgreSQL${NC}"
        echo -e "${YELLOW}IMPORTANT: Edit $APP_DIR/backend/.env with your actual configuration${NC}"
    else
        # Create minimal .env file
        cat > "$APP_DIR/backend/.env" <<EOF
# Server Configuration
PORT=$BACKEND_PORT
NODE_ENV=production

# Dasha Cloud Configuration
DASHA_API_KEY=your_dasha_api_key_here
DASHA_APP_ID=your_dasha_app_id_optional
DASHA_AGENT_ID=your_dasha_agent_id_optional

# Campaign Configuration
CALL_CONCURRENCY=5
CALL_BATCH_SIZE=50
CALL_BATCH_DELAY_MS=1000
CALL_MAX_RETRIES=5
CALL_RETRY_DELAY_MS=5000
CALL_DEFAULT_PRIORITY=1
CALL_DEFAULT_DEADLINE_HOURS=24

# Database Configuration
# Local PostgreSQL (created during installation)
# Password saved in: /tmp/dasha_voip_db_password.txt
DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@localhost:5432/${DB_NAME}

# Logging Configuration
LOG_LEVEL=info
LOG_FILE_PATH=./logs/call_logs.json

# Security
CORS_ORIGIN=http://localhost:$FRONTEND_PORT
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
JWT_SECRET=$(openssl rand -hex 32)
JWT_EXPIRES_IN=7d
EOF
        chown "$APP_USER:$APP_USER" "$APP_DIR/backend/.env"
        echo -e "${GREEN}Created minimal .env file${NC}"
    fi
fi

# Frontend .env already created before build

# Create logs directory
mkdir -p "$APP_DIR/backend/logs"
chown "$APP_USER:$APP_USER" "$APP_DIR/backend/logs"

# Create PM2 ecosystem file
echo -e "${YELLOW}Creating PM2 configuration...${NC}"
cat > "$APP_DIR/ecosystem.config.js" <<EOF
module.exports = {
  apps: [
    {
      name: 'dasha-voip-backend',
      script: './backend/dist/server.js',
      cwd: '$APP_DIR',
      user: '$APP_USER',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: $BACKEND_PORT
      },
      // Memory optimization for 512MB RAM server
      max_memory_restart: '200M',
      node_args: '--max-old-space-size=150',
      error_file: '$APP_DIR/logs/backend-error.log',
      out_file: '$APP_DIR/logs/backend-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      autorestart: true,
      watch: false,
      max_restarts: 10,
      min_uptime: '10s'
    },
    {
      name: 'dasha-voip-frontend',
      script: 'npx',
      args: 'vite preview --port $FRONTEND_PORT --host 0.0.0.0',
      cwd: '$APP_DIR/frontend',
      user: '$APP_USER',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production'
      },
      // Memory optimization
      max_memory_restart: '150M',
      node_args: '--max-old-space-size=100',
      error_file: '$APP_DIR/logs/frontend-error.log',
      out_file: '$APP_DIR/logs/frontend-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      autorestart: true,
      watch: false,
      max_restarts: 10,
      min_uptime: '10s'
    }
  ]
};
EOF

chown "$APP_USER:$APP_USER" "$APP_DIR/ecosystem.config.js"

# Create logs directory for PM2
mkdir -p "$APP_DIR/logs"
chown "$APP_USER:$APP_USER" "$APP_DIR/logs"

# Setup PM2 startup script
echo -e "${YELLOW}Setting up PM2 startup script...${NC}"
sudo -u "$APP_USER" pm2 startup systemd -u "$APP_USER" --hp /home/$APP_USER || true
# Alternative method if above fails
env PATH=$PATH:/usr/bin pm2 startup systemd -u "$APP_USER" --hp /home/$APP_USER || true

# Start applications with PM2
echo -e "${YELLOW}Starting applications...${NC}"
cd "$APP_DIR"
sudo -u "$APP_USER" pm2 delete all 2>/dev/null || true
sudo -u "$APP_USER" pm2 start ecosystem.config.js
sudo -u "$APP_USER" pm2 save

# Wait a moment for services to start
sleep 3

# Check if services are running
if sudo -u "$APP_USER" pm2 list | grep -q "dasha-voip-backend.*online"; then
    echo -e "${GREEN}Backend service started successfully${NC}"
else
    echo -e "${RED}Warning: Backend service may not have started properly${NC}"
fi

if sudo -u "$APP_USER" pm2 list | grep -q "dasha-voip-frontend.*online"; then
    echo -e "${GREEN}Frontend service started successfully${NC}"
else
    echo -e "${RED}Warning: Frontend service may not have started properly${NC}"
fi

# Create systemd service as backup (optional, PM2 should handle it)
echo -e "${YELLOW}Creating systemd service (backup)...${NC}"
cat > /etc/systemd/system/dasha-voip.service <<EOF
[Unit]
Description=Dasha VOIP Application (PM2)
After=network.target

[Service]
Type=forking
User=$APP_USER
WorkingDirectory=$APP_DIR
ExecStart=/usr/bin/pm2 resurrect
ExecReload=/usr/bin/pm2 reload all
ExecStop=/usr/bin/pm2 kill
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable dasha-voip.service

# Create management script
echo -e "${YELLOW}Creating management script...${NC}"
cat > /usr/local/bin/dasha-voip <<'SCRIPT'
#!/bin/bash
case "$1" in
    start)
        sudo -u dasha-voip pm2 start /opt/dasha-voip/ecosystem.config.js
        ;;
    stop)
        sudo -u dasha-voip pm2 stop all
        ;;
    restart)
        sudo -u dasha-voip pm2 restart all
        ;;
    status)
        sudo -u dasha-voip pm2 status
        ;;
    logs)
        sudo -u dasha-voip pm2 logs
        ;;
    *)
        echo "Usage: $0 {start|stop|restart|status|logs}"
        exit 1
        ;;
esac
SCRIPT

chmod +x /usr/local/bin/dasha-voip

# Summary
echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Installation Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "Application directory: ${GREEN}$APP_DIR${NC}"
echo -e "Backend URL: ${GREEN}http://localhost:$BACKEND_PORT${NC}"
echo -e "Frontend URL: ${GREEN}http://localhost:$FRONTEND_PORT${NC}"
echo ""
echo -e "${YELLOW}IMPORTANT NEXT STEPS:${NC}"
echo ""
echo "1. Database credentials:"
echo "   ${GREEN}Database: dasha_voip${NC}"
echo "   ${GREEN}User: dasha_voip${NC}"
echo "   ${GREEN}Password saved in: /tmp/dasha_voip_db_password.txt${NC}"
echo "   ${YELLOW}View password: sudo cat /tmp/dasha_voip_db_password.txt${NC}"
echo ""
echo "2. Edit environment variables:"
echo "   ${GREEN}sudo nano $APP_DIR/backend/.env${NC}"
echo "   - Set DASHA_API_KEY"
echo "   - DATABASE_URL is already configured (local PostgreSQL)"
echo "   - Update CORS_ORIGIN if needed"
echo ""
echo "3. Edit frontend API URL:"
echo "   ${GREEN}sudo nano $APP_DIR/frontend/.env${NC}"
echo "   - Update VITE_API_URL with your server's IP/domain"
echo ""
echo "4. Rebuild frontend if you changed .env:"
echo "   ${GREEN}cd $APP_DIR/frontend && sudo -u $APP_USER npm run build${NC}"
echo ""
echo "5. Create a user account:"
echo "   ${GREEN}cd $APP_DIR/backend${NC}"
echo "   ${GREEN}sudo -u $APP_USER node scripts/create-user.js <username> <password> [email]${NC}"
echo "   ${YELLOW}Example: sudo -u $APP_USER node scripts/create-user.js admin mypassword123${NC}"
echo ""
echo "6. Restart services:"
echo "   ${GREEN}sudo dasha-voip restart${NC}"
echo ""
echo -e "${YELLOW}MEMORY USAGE SUMMARY (512MB server):${NC}"
echo "  - System: ~50-80MB"
echo "  - nginx: ~10-20MB (lightweight)"
echo "  - PostgreSQL: ~64-96MB (optimized)"
echo "  - Backend: ~200MB (limited)"
echo "  - Frontend: ~150MB (limited)"
echo "  - Total: ~474-546MB (within limits)"
echo ""
echo -e "${YELLOW}nginx Configuration:${NC}"
echo "  - Config file: ${GREEN}/etc/nginx/sites-available/dasha-voip${NC}"
echo "  - Access via: ${GREEN}http://your-server-ip${NC} (port 80)"
echo "  - Update server_name in nginx config if using a domain"
echo ""
echo -e "${YELLOW}Management Commands:${NC}"
echo "  ${GREEN}dasha-voip start${NC}    - Start services"
echo "  ${GREEN}dasha-voip stop${NC}     - Stop services"
echo "  ${GREEN}dasha-voip restart${NC}  - Restart services"
echo "  ${GREEN}dasha-voip status${NC}   - Check status"
echo "  ${GREEN}dasha-voip logs${NC}     - View logs"
echo ""
echo -e "${YELLOW}PM2 Commands (as $APP_USER):${NC}"
echo "  ${GREEN}sudo -u $APP_USER pm2 list${NC}           - List processes"
echo "  ${GREEN}sudo -u $APP_USER pm2 logs${NC}           - View logs"
echo "  ${GREEN}sudo -u $APP_USER pm2 monit${NC}          - Monitor"
echo ""
echo -e "${GREEN}Installation completed successfully!${NC}"
echo ""

