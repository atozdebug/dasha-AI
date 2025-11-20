# Separate Server Setup Guide

This guide is for when your **nginx server** (domain server) is **separate** from your **Docker server**.

## Architecture

```
┌─────────────────┐         ┌──────────────────┐
│  Nginx Server   │  ──────> │  Docker Server   │
│  (Domain)       │  Proxy   │  (Containers)    │
│  app.waplify.io │          │  Ports 8082/8083 │
└─────────────────┘          └──────────────────┘
```

## Setup Steps

### Step 1: Deploy on Docker Server

On your **Docker server** (where containers will run):

```bash
cd /home/luffy/work/internship/dasha-voip

# Run deployment script (skip nginx setup)
./setup-and-deploy.sh
# When asked "Is nginx running on a separate server?" → Answer: y

# Or use the simpler deploy script
./deploy-server.sh
```

This will:
- ✅ Setup environment file
- ✅ Build and start Docker containers
- ✅ Expose ports 8082 (backend) and 8083 (frontend)
- ⏭️ Skip nginx setup (since it's on separate server)

### Step 2: Configure Nginx on Domain Server

On your **nginx server** (where domain points):

```bash
# Copy the nginx setup script to your nginx server
# Or run it directly:

./setup-nginx-separate-server.sh
```

The script will:
1. Ask for your Docker server IP address
2. Create nginx configuration
3. Proxy `/dasha-api/` → `http://DOCKER_SERVER_IP:8082`
4. Proxy `/dasha/` → `http://DOCKER_SERVER_IP:8083`
5. Test and reload nginx

### Step 3: Manual Nginx Setup (Alternative)

If you prefer to set up nginx manually:

1. **Edit nginx config:**
   ```bash
   sudo nano /etc/nginx/sites-available/app.waplify.io
   ```

2. **Add these location blocks:**
   ```nginx
   # Replace DOCKER_SERVER_IP with your Docker server's IP
   
   location /dasha-api/ {
       rewrite ^/dasha-api(.*)$ /api$1 break;
       proxy_pass http://DOCKER_SERVER_IP:8082;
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

   location /dasha/ {
       proxy_pass http://DOCKER_SERVER_IP:8083/;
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

3. **Test and reload:**
   ```bash
   sudo nginx -t
   sudo systemctl reload nginx
   ```

## Firewall Configuration

### On Docker Server

Ensure ports 8082 and 8083 are open:

```bash
# Ubuntu/Debian (ufw)
sudo ufw allow 8082/tcp
sudo ufw allow 8083/tcp

# Or iptables
sudo iptables -A INPUT -p tcp --dport 8082 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 8083 -j ACCEPT
```

### On Nginx Server

Ensure ports 80 and 443 are open (standard HTTP/HTTPS).

## Testing

### Test from Nginx Server

```bash
# Test backend connection
curl http://DOCKER_SERVER_IP:8082/health

# Test frontend connection
curl http://DOCKER_SERVER_IP:8083
```

### Test from Browser

- Frontend: `https://app.waplify.io/dasha/`
- Backend: `https://app.waplify.io/dasha-api/health`

## Troubleshooting

### Connection Refused

**Problem:** Nginx can't connect to Docker server

**Solutions:**
1. Check firewall on Docker server (ports 8082, 8083)
2. Verify Docker server IP is correct
3. Test connection: `curl http://DOCKER_SERVER_IP:8082/health`
4. Check if Docker containers are running: `docker ps` on Docker server

### 502 Bad Gateway

**Problem:** Nginx connects but gets error

**Solutions:**
1. Check Docker server logs: `docker logs dasha-voip-backend`
2. Verify containers are healthy: `docker ps`
3. Check nginx error logs: `sudo tail -f /var/log/nginx/error.log`

### DNS Issues

**Problem:** Domain doesn't resolve

**Solutions:**
1. Verify DNS A record points to nginx server IP
2. Check DNS propagation: `dig app.waplify.io`
3. Wait for DNS propagation (can take up to 48 hours)

## Environment Variables

On **Docker server**, your `.env` should have:

```bash
# Backend will receive requests from nginx server
CORS_ORIGIN=https://app.waplify.io

# Frontend will call API through domain
VITE_API_URL=https://app.waplify.io/dasha-api
```

## SSL/HTTPS Setup

On **nginx server**, set up SSL:

```bash
sudo certbot --nginx -d app.waplify.io
```

This will:
- Get SSL certificate
- Update nginx config for HTTPS
- Set up automatic renewal

## Summary

1. **Docker Server**: Run `./deploy-server.sh` → Exposes ports 8082, 8083
2. **Nginx Server**: Run `./setup-nginx-separate-server.sh` → Proxies to Docker server
3. **Firewall**: Open ports 8082, 8083 on Docker server
4. **SSL**: Set up on nginx server with certbot

