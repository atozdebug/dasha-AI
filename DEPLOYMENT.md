# Server Deployment Guide

This guide explains how to deploy the Dasha VOIP app on your server with domain `app.waplify.io`.

## Prerequisites

- Docker and Docker Compose installed on your server
- Domain `app.waplify.io` pointing to your server's IP
- (Optional) Nginx or another reverse proxy for SSL/HTTPS

## Quick Start

1. **Clone or upload the project to your server**

2. **Create environment file:**
   ```bash
   cp env.docker.example .env
   nano .env
   ```

3. **Update the `.env` file with your configuration:**
   - Set `DASHA_API_KEY` (required)
   - Set `CORS_ORIGIN` to `https://app.waplify.io` (or `http://app.waplify.io` if no SSL)
   - Set `NEXT_PUBLIC_API_URL` to `https://app.waplify.io/api` (or `http://app.waplify.io/api` if no SSL)

4. **Run the deployment script:**
   ```bash
   ./deploy-server.sh
   ```

The script will:
- Build Docker images for frontend and backend
- Start containers on ports 8082 (backend) and 8083 (frontend)
- Configure health checks and auto-restart

## Port Configuration

The deployment uses these ports to avoid conflicts with existing services:
- **Backend API**: Port `8082` (maps to container port 3000)
- **Frontend**: Port `8083` (maps to container port 3001)

If you need different ports, edit `docker-compose.server.yml` and change the port mappings.

## Reverse Proxy Setup (Nginx)

**IMPORTANT:** If you already have an nginx configuration, DO NOT replace it. Just add the location blocks to your existing config.

### Option 1: Use `/dasha-api` path (Recommended - avoids conflicts)

1. **Edit your existing nginx config:**
   ```bash
   sudo nano /etc/nginx/sites-available/app.waplify.io
   ```

2. **Add these location blocks to your existing server block:**
   ```nginx
   # Dasha VOIP Backend API
   # Rewrites /dasha-api to /api for the backend
   location /dasha-api {
       rewrite ^/dasha-api(.*)$ /api$1 break;
       proxy_pass http://localhost:8082;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection 'upgrade';
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_cache_bypass $http_upgrade;
       proxy_connect_timeout 60s;
       proxy_send_timeout 60s;
       proxy_read_timeout 60s;
   }

   # Dasha VOIP Frontend
   # Trailing slash in proxy_pass strips /dasha prefix
   location /dasha/ {
       proxy_pass http://localhost:8083/;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection 'upgrade';
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_cache_bypass $http_upgrade;
   }
   ```

3. **Test and reload nginx:**
   ```bash
   sudo nginx -t
   sudo systemctl reload nginx
   ```

4. **Update `.env` file:**
   - Set `CORS_ORIGIN=https://app.waplify.io`
   - Set `NEXT_PUBLIC_API_URL=https://app.waplify.io/dasha-api`
   - Rebuild frontend: `docker-compose -f docker-compose.server.yml build frontend`
   - Restart: `docker-compose -f docker-compose.server.yml up -d`

### Option 2: Use `/api` path (Only if `/api` is NOT already used)

If your existing nginx config doesn't have a `/api` location, you can use `/api` instead of `/dasha-api`. Just change the location path in the nginx config and update `NEXT_PUBLIC_API_URL` to `https://app.waplify.io/api`.

### Option 3: Use subdomain

You can also use a subdomain like `api.waplify.io` for the backend. See `nginx.example.conf` for the full configuration.

**See `nginx.example.conf` for all configuration options and detailed instructions.**

## SSL/HTTPS Setup

To enable HTTPS:

1. **Install Certbot (Let's Encrypt):**
   ```bash
   sudo apt-get update
   sudo apt-get install certbot python3-certbot-nginx
   ```

2. **Get SSL certificate:**
   ```bash
   sudo certbot --nginx -d app.waplify.io
   ```

3. **Update nginx configuration** to use the SSL server block (uncomment in `nginx.example.conf`)

4. **Update `.env` file** to use `https://` URLs

## Managing the Deployment

### View logs:
```bash
docker-compose -f docker-compose.server.yml logs -f
```

### View specific service logs:
```bash
docker logs dasha-voip-backend
docker logs dasha-voip-frontend
```

### Stop services:
```bash
docker-compose -f docker-compose.server.yml down
```

### Restart services:
```bash
docker-compose -f docker-compose.server.yml restart
```

### View status:
```bash
docker-compose -f docker-compose.server.yml ps
```

### Rebuild and redeploy:
```bash
./deploy-server.sh
```

## Troubleshooting

### Containers not starting
- Check logs: `docker logs dasha-voip-backend` or `docker logs dasha-voip-frontend`
- Verify `.env` file has all required variables
- Check if ports 8082 and 8083 are available: `netstat -tulpn | grep -E '8082|8083'`

### CORS errors
- Ensure `CORS_ORIGIN` in `.env` matches the exact URL users access (including http/https)
- Restart backend after changing CORS_ORIGIN

### Frontend can't reach backend
- Verify `NEXT_PUBLIC_API_URL` in `.env` matches your nginx location path (e.g., `/dasha-api` or `/api`)
- If using reverse proxy, ensure the location path in nginx matches the URL in `.env`
- Rebuild frontend after changing `NEXT_PUBLIC_API_URL`: `docker-compose -f docker-compose.server.yml build frontend`

### Port conflicts
- Check what's using the ports: `sudo lsof -i :8082` or `sudo lsof -i :8083`
- Change ports in `docker-compose.server.yml` if needed

## Direct Access (Without Reverse Proxy)

If you're not using a reverse proxy, you can access:
- Frontend: `http://app.waplify.io:8083`
- Backend API: `http://app.waplify.io:8082/api`

Update `.env` accordingly:
- `CORS_ORIGIN=http://app.waplify.io:8083`
- `NEXT_PUBLIC_API_URL=http://app.waplify.io:8082/api`

