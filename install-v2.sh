#!/bin/bash

###############################################################################
# Dasha VOIP v2 Installation Script
# For upgrading from v1 to v2 on existing server
# Installs v2 in separate directory, stops v1, starts v2
###############################################################################

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
APP_DIR="/opt/dasha-voip-v2"
APP_USER="dasha-voip"
V1_DIR="/opt/dasha-voip"
NODE_VERSION="18"  # LTS version
BACKEND_PORT=3000
FRONTEND_PORT=3001

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Dasha VOIP v2 Installation Script${NC}"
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

# Check if v1 exists
if [ -d "$V1_DIR" ]; then
    echo -e "${GREEN}Found v1 installation at $V1_DIR${NC}"
    echo -e "${YELLOW}v1 files will be preserved and can be restored if needed${NC}"
else
    echo -e "${YELLOW}No v1 installation found at $V1_DIR${NC}"
    echo -e "${YELLOW}This will be a fresh installation${NC}"
fi
echo ""

# Update system packages (skip if already up to date)
echo -e "${YELLOW}Updating system packages...${NC}"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq

# Install essential packages (if not already installed)
echo -e "${YELLOW}Checking essential packages...${NC}"
apt-get install -y -qq \
    curl \
    wget \
    git \
    build-essential \
    python3 \
    ca-certificates \
    gnupg \
    lsb-release 2>/dev/null || true

# Install nginx (if not installed)
echo -e "${YELLOW}Checking nginx...${NC}"
if ! command -v nginx &> /dev/null; then
    apt-get install -y -qq nginx
    echo -e "${GREEN}nginx installed${NC}"
else
    echo -e "${GREEN}nginx already installed${NC}"
fi

# Configure nginx for the application (update existing config)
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

# Install Node.js 18.x LTS (if not installed)
echo -e "${YELLOW}Checking Node.js ${NODE_VERSION}.x LTS...${NC}"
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

# Install PM2 globally (if not installed)
echo -e "${YELLOW}Checking PM2 process manager...${NC}"
if ! command -v pm2 &> /dev/null; then
    npm install -g pm2@latest
    echo -e "${GREEN}PM2 installed${NC}"
else
    echo -e "${GREEN}PM2 already installed${NC}"
fi

# Create application user (if not exists)
echo -e "${YELLOW}Checking application user...${NC}"
if ! id "$APP_USER" &>/dev/null; then
    useradd -r -s /bin/bash -d "$APP_DIR" -m "$APP_USER"
    echo -e "${GREEN}User $APP_USER created${NC}"
else
    echo -e "${GREEN}User $APP_USER already exists${NC}"
fi

# Create application directory
echo -e "${YELLOW}Setting up v2 application directory...${NC}"
mkdir -p "$APP_DIR"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

# Get the current script directory (where the app source is)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Copy application files
echo -e "${YELLOW}Copying application files to v2 directory...${NC}"
if [ -d "$SCRIPT_DIR/backend" ] && [ -d "$SCRIPT_DIR/frontend" ]; then
    # Copy from current directory
    cp -r "$SCRIPT_DIR/backend" "$APP_DIR/"
    cp -r "$SCRIPT_DIR/frontend" "$APP_DIR/"
    cp "$SCRIPT_DIR/README.md" "$APP_DIR/" 2>/dev/null || true
    echo -e "${GREEN}Application files copied to $APP_DIR${NC}"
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

# Generate Prisma Client
echo -e "${YELLOW}Generating Prisma Client...${NC}"
sudo -u "$APP_USER" npx prisma generate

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

# Create environment file template
echo -e "${YELLOW}Setting up environment configuration...${NC}"
if [ ! -f "$APP_DIR/backend/.env" ]; then
    if [ -f "$APP_DIR/backend/env.example" ]; then
        cp "$APP_DIR/backend/env.example" "$APP_DIR/backend/.env"
        chown "$APP_USER:$APP_USER" "$APP_DIR/backend/.env"
        echo -e "${GREEN}Created .env file from template${NC}"
        echo -e "${YELLOW}IMPORTANT: You must set DATABASE_URL in $APP_DIR/backend/.env${NC}"
    else
        # Create minimal .env file
        cat > "$APP_DIR/backend/.env" <<EOF
# Server Configuration
PORT=$BACKEND_PORT
NODE_ENV=production

# Dasha Cloud Configuration
DASHA_API_KEY=your_dasha_api_key_here

# Campaign Configuration
CALL_BATCH_SIZE=100
CALL_BATCH_DELAY_MS=1000
CALL_MAX_RETRIES=2
CALL_RETRY_DELAY_MS=5000
CALL_DEFAULT_DEADLINE_HOURS=24

# Database Configuration
# IMPORTANT: Set your DATABASE_URL here (you created a new database)
DATABASE_URL=postgresql://user:password@host:port/database?sslmode=require

# Logging Configuration
LOG_LEVEL=info

# Security
CORS_ORIGIN=http://localhost:$FRONTEND_PORT
JWT_SECRET=$(openssl rand -hex 32)
JWT_EXPIRES_IN=7d
EOF
        chown "$APP_USER:$APP_USER" "$APP_DIR/backend/.env"
        echo -e "${GREEN}Created minimal .env file${NC}"
    fi
fi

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

# Stop existing v1 processes gracefully
echo -e "${YELLOW}Checking for existing v1 processes...${NC}"
V1_RUNNING=false
if sudo -u "$APP_USER" pm2 list | grep -q "dasha-voip-backend.*online"; then
    V1_RUNNING=true
    echo -e "${YELLOW}Found running v1 processes, stopping them...${NC}"
    sudo -u "$APP_USER" pm2 stop dasha-voip-backend dasha-voip-frontend 2>/dev/null || true
    sleep 2
    sudo -u "$APP_USER" pm2 delete dasha-voip-backend dasha-voip-frontend 2>/dev/null || true
    echo -e "${GREEN}✓ v1 processes stopped and removed${NC}"
    echo -e "${YELLOW}Note: v1 files are safe in ${V1_DIR}${NC}"
else
    echo -e "${GREEN}No existing processes found${NC}"
fi

# Start applications with PM2
echo -e "${YELLOW}Starting v2 applications...${NC}"
cd "$APP_DIR"
sudo -u "$APP_USER" pm2 start ecosystem.config.js
sudo -u "$APP_USER" pm2 save

# Wait a moment for services to start
sleep 3

# Check if services are running
if sudo -u "$APP_USER" pm2 list | grep -q "dasha-voip-backend.*online"; then
    echo -e "${GREEN}Backend service started successfully${NC}"
else
    echo -e "${RED}Warning: Backend service may not have started properly${NC}"
    echo -e "${YELLOW}Check logs: sudo -u $APP_USER pm2 logs dasha-voip-backend${NC}"
fi

if sudo -u "$APP_USER" pm2 list | grep -q "dasha-voip-frontend.*online"; then
    echo -e "${GREEN}Frontend service started successfully${NC}"
else
    echo -e "${RED}Warning: Frontend service may not have started properly${NC}"
    echo -e "${YELLOW}Check logs: sudo -u $APP_USER pm2 logs dasha-voip-frontend${NC}"
fi

# Create rollback script
echo -e "${YELLOW}Creating rollback script...${NC}"
cat > /usr/local/bin/dasha-voip-rollback <<'ROLLBACK_SCRIPT'
#!/bin/bash
# Rollback script to switch back to v1

APP_USER="dasha-voip"
V1_DIR="/opt/dasha-voip"
V2_DIR="/opt/dasha-voip-v2"

echo "🔄 Rolling back to v1..."

# Stop v2 processes
echo "Stopping v2 processes..."
sudo -u "$APP_USER" pm2 stop dasha-voip-backend dasha-voip-frontend 2>/dev/null || true
sudo -u "$APP_USER" pm2 delete dasha-voip-backend dasha-voip-frontend 2>/dev/null || true

# Start v1 processes
if [ -f "$V1_DIR/ecosystem.config.js" ]; then
    echo "Starting v1 processes..."
    cd "$V1_DIR"
    sudo -u "$APP_USER" pm2 start ecosystem.config.js
    sudo -u "$APP_USER" pm2 save
    echo "✅ Rolled back to v1"
    echo "v1 is now running on ports 3000 and 3001"
    echo "v2 files are safe in $V2_DIR"
else
    echo "❌ Error: v1 ecosystem.config.js not found at $V1_DIR"
    echo "Cannot rollback - v1 installation may not exist"
    exit 1
fi
ROLLBACK_SCRIPT

chmod +x /usr/local/bin/dasha-voip-rollback

# Summary
echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}v2 Installation Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "v2 Application directory: ${GREEN}$APP_DIR${NC}"
if [ -d "$V1_DIR" ]; then
    echo -e "v1 Application directory: ${GREEN}$V1_DIR${NC} (preserved)"
fi
echo -e "Backend URL: ${GREEN}http://localhost:$BACKEND_PORT${NC}"
echo -e "Frontend URL: ${GREEN}http://localhost:$FRONTEND_PORT${NC}"
echo ""
echo -e "${YELLOW}IMPORTANT NEXT STEPS:${NC}"
echo ""
echo "1. Configure database connection:"
echo "   ${GREEN}sudo nano $APP_DIR/backend/.env${NC}"
echo "   - Set DATABASE_URL to your new database"
echo "   - Set DASHA_API_KEY"
echo "   - Update CORS_ORIGIN if needed"
echo ""
echo "2. Run Prisma migrations on your new database:"
echo "   ${GREEN}cd $APP_DIR/backend${NC}"
echo "   ${GREEN}sudo -u $APP_USER npx prisma db push${NC}"
echo "   ${YELLOW}This will create all tables in your new database${NC}"
echo ""
echo "3. Edit frontend API URL (if needed):"
echo "   ${GREEN}sudo nano $APP_DIR/frontend/.env${NC}"
echo "   - Update VITE_API_URL with your server's IP/domain"
echo "   - Then rebuild: cd $APP_DIR/frontend && sudo -u $APP_USER npm run build"
echo ""
echo "4. Restart services:"
echo "   ${GREEN}sudo dasha-voip restart${NC}"
echo ""
if [ "$V1_RUNNING" = true ]; then
    echo -e "${YELLOW}ROLLBACK AVAILABLE:${NC}"
    echo "   If v2 has issues, rollback to v1:"
    echo "   ${GREEN}sudo dasha-voip-rollback${NC}"
    echo ""
fi
echo -e "${YELLOW}Management Commands:${NC}"
echo "  ${GREEN}dasha-voip start${NC}    - Start services"
echo "  ${GREEN}dasha-voip stop${NC}     - Stop services"
echo "  ${GREEN}dasha-voip restart${NC}  - Restart services"
echo "  ${GREEN}dasha-voip status${NC}   - Check status"
echo "  ${GREEN}dasha-voip logs${NC}     - View logs"
echo ""
echo -e "${GREEN}v2 installation completed successfully!${NC}"
echo ""

