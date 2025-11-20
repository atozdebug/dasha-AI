# Quick Start Guide - Deploy Dasha VOIP App

## Step-by-Step Deployment Instructions

### Prerequisites
- Docker and Docker Compose installed on your server
- Domain `app.waplify.io` pointing to your server
- Access to your nginx configuration file

---

## Step 1: Navigate to Project Directory

```bash
cd /home/luffy/work/internship/dasha-voip
```

---

## Step 2: Create Environment File

```bash
cp env.docker.example .env
nano .env
```

**Required settings in `.env`:**
```bash
# REQUIRED - Your Dasha API key
DASHA_API_KEY=your_actual_api_key_here

# REQUIRED - Set to your domain
CORS_ORIGIN=https://app.waplify.io

# REQUIRED - Set to your domain with /dasha-api path
NEXT_PUBLIC_API_URL=https://app.waplify.io/dasha-api

# Optional - Adjust these as needed
CALL_CONCURRENCY=5
CALL_BATCH_SIZE=50
LOG_LEVEL=info
```

Save and exit (Ctrl+X, then Y, then Enter)

---

## Step 3: Add Nginx Configuration

Edit your nginx config file (usually located at `/etc/nginx/sites-available/app.waplify.io` or similar):

```bash
sudo nano /etc/nginx/sites-available/app.waplify.io
```

**Add these two location blocks BEFORE the `location /` block:**

```nginx
    # Dasha VOIP Backend API
    location /dasha-api/ {
        rewrite ^/dasha-api(.*)$ /api$1 break;
        proxy_pass http://localhost:8082;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Port $server_port;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
    }

    # Dasha VOIP Frontend
    location /dasha/ {
        proxy_pass http://localhost:8083/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Port $server_port;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
    }
```

Save and exit.

---

## Step 4: Test Nginx Configuration

```bash
sudo nginx -t
```

If successful, you should see:
```
nginx: configuration file /etc/nginx/nginx.conf test is successful
```

---

## Step 5: Reload Nginx

```bash
sudo systemctl reload nginx
```

---

## Step 6: Deploy the Application

Make sure you're in the project directory, then run:

```bash
./deploy-server.sh
```

This script will:
- Check for Docker
- Build the Docker images
- Start the containers on ports 8082 (backend) and 8083 (frontend)
- Show status

**Expected output:**
```
========================================
Dasha VOIP Server Deployment Script
========================================

Step 1: Stopping existing containers (if any)...
Step 2: Building Docker images...
Step 3: Starting containers...
Step 4: Waiting for services to be healthy...
✓ Backend container is running
✓ Frontend container is running

========================================
Deployment Complete!
========================================
```

---

## Step 7: Verify Services Are Running

Check container status:
```bash
docker ps | grep dasha-voip
```

You should see both `dasha-voip-backend` and `dasha-voip-frontend` running.

---

## Step 8: Access Your Application

- **Frontend**: `https://app.waplify.io/dasha/`
- **Backend API**: `https://app.waplify.io/dasha-api/health` (should return healthy status)

---

## Troubleshooting

### Check Logs

**Backend logs:**
```bash
docker logs dasha-voip-backend
```

**Frontend logs:**
```bash
docker logs dasha-voip-frontend
```

**All logs:**
```bash
docker-compose -f docker-compose.server.yml logs -f
```

### Restart Services

```bash
docker-compose -f docker-compose.server.yml restart
```

### Stop Services

```bash
docker-compose -f docker-compose.server.yml down
```

### Rebuild After Changing .env

If you change `NEXT_PUBLIC_API_URL` in `.env`, you need to rebuild the frontend:

```bash
docker-compose -f docker-compose.server.yml build frontend
docker-compose -f docker-compose.server.yml up -d
```

### Check Port Availability

```bash
sudo lsof -i :8082
sudo lsof -i :8083
```

If ports are in use, edit `docker-compose.server.yml` to use different ports.

---

## Common Issues

### Containers won't start
- Check `.env` file has `DASHA_API_KEY` set
- Check Docker is running: `docker info`
- Check logs: `docker logs dasha-voip-backend`

### Frontend can't reach backend
- Verify `NEXT_PUBLIC_API_URL` in `.env` matches nginx path (`/dasha-api`)
- Rebuild frontend after changing `.env`: `docker-compose -f docker-compose.server.yml build frontend`

### Nginx errors
- Test config: `sudo nginx -t`
- Check nginx logs: `sudo tail -f /var/log/nginx/error.log`

---

## Next Steps

Once deployed, you can:
1. Access the frontend at `https://app.waplify.io/dasha/`
2. Upload CSV files with phone numbers
3. Create and manage campaigns
4. Monitor call logs and statistics

