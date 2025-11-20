# Complete Hosting Setup Guide

This guide explains how to use the automated hosting setup script.

## Quick Start

Run the complete setup script:

```bash
./setup-and-deploy.sh
```

This script will:
1. ✅ Check prerequisites (Docker, nginx)
2. ✅ Setup environment file (.env)
3. ✅ Configure nginx automatically
4. ✅ Build and deploy Docker containers
5. ✅ Test the setup
6. ✅ Provide next steps

## What the Script Does

### 1. Prerequisites Check
- Verifies Docker and docker-compose are installed
- Installs nginx if missing
- Checks Docker service is running

### 2. Environment Setup
- Creates `.env` from `env.docker.example` if needed
- Prompts you to fill in required values:
  - `DASHA_API_KEY` (required)
  - `DATABASE_URL` (required)
  - `CORS_ORIGIN` (set to your domain)
  - `VITE_API_URL` (set to your domain with /dasha-api)

### 3. Nginx Configuration
- Creates nginx config at `/etc/nginx/sites-available/app.waplify.io`
- Adds location blocks for:
  - `/dasha-api/` → Backend (port 8082)
  - `/dasha/` → Frontend (port 8083)
- Tests nginx configuration
- Enables the site

### 4. Docker Deployment
- Stops existing containers
- Builds new images
- Starts containers with health checks
- Verifies services are running

### 5. Testing
- Tests backend health endpoint
- Tests frontend accessibility
- Reloads nginx

## Manual Setup (Alternative)

If you prefer to set up manually or the script doesn't work:

### Step 1: Environment File

```bash
cp env.docker.example .env
nano .env
```

Set:
- `DASHA_API_KEY=your_key`
- `DATABASE_URL=your_database_url`
- `CORS_ORIGIN=https://app.waplify.io`
- `VITE_API_URL=https://app.waplify.io/dasha-api`

### Step 2: Nginx Configuration

```bash
sudo nano /etc/nginx/sites-available/app.waplify.io
```

Add these location blocks (see `nginx-snippet-to-add.conf` for full config):

```nginx
location /dasha-api/ {
    rewrite ^/dasha-api(.*)$ /api$1 break;
    proxy_pass http://localhost:8082;
    # ... (see nginx-snippet-to-add.conf)
}

location /dasha/ {
    proxy_pass http://localhost:8083/;
    # ... (see nginx-snippet-to-add.conf)
}
```

Enable and test:
```bash
sudo ln -s /etc/nginx/sites-available/app.waplify.io /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### Step 3: Deploy

```bash
./deploy-server.sh
```

## SSL/HTTPS Setup

After deployment, set up SSL:

```bash
# Install Certbot
sudo apt-get update
sudo apt-get install -y certbot python3-certbot-nginx

# Get certificate
sudo certbot --nginx -d app.waplify.io

# Update nginx config to redirect HTTP to HTTPS
sudo nano /etc/nginx/sites-available/app.waplify.io
# Uncomment: return 301 https://$server_name$request_uri;
sudo nginx -t
sudo systemctl reload nginx
```

## Troubleshooting

### Containers not starting
```bash
# Check logs
docker logs dasha-voip-backend
docker logs dasha-voip-frontend

# Check status
docker-compose -f docker-compose.server.yml ps
```

### Nginx errors
```bash
# Test config
sudo nginx -t

# Check nginx logs
sudo tail -f /var/log/nginx/error.log
```

### Port conflicts
```bash
# Check what's using ports
sudo lsof -i :8082
sudo lsof -i :8083

# Change ports in docker-compose.server.yml if needed
```

### Environment variables not working
- Ensure `.env` file is in root directory (same as docker-compose.server.yml)
- Check variable names match exactly (case-sensitive)
- Rebuild containers after changing .env:
  ```bash
  docker-compose -f docker-compose.server.yml down
  docker-compose -f docker-compose.server.yml up -d --build
  ```

## Maintenance

### Update Application
```bash
git pull  # If using git
./setup-and-deploy.sh  # Re-run setup script
```

### View Logs
```bash
# All services
docker-compose -f docker-compose.server.yml logs -f

# Specific service
docker logs -f dasha-voip-backend
docker logs -f dasha-voip-frontend
```

### Restart Services
```bash
docker-compose -f docker-compose.server.yml restart
```

### Stop Services
```bash
docker-compose -f docker-compose.server.yml down
```

## Files Created/Modified

- `/etc/nginx/sites-available/app.waplify.io` - Nginx configuration
- `/etc/nginx/sites-enabled/app.waplify.io` - Symlink to enabled site
- `.env` - Environment variables (in project root)
- Docker containers: `dasha-voip-backend`, `dasha-voip-frontend`

