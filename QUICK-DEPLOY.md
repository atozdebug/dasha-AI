# Quick Deploy Guide - smartmailer.ai

## Your Setup
- **Domain**: smartmailer.ai
- **Server IP**: 140.238.243.178
- **Same Server**: nginx + Docker together

## One-Command Deployment

Since everything is on the same server, just run:

```bash
./setup-and-deploy.sh
```

When asked "Is nginx running on a separate server?" → Press Enter (default: no)

The script will:
1. ✅ Setup `.env` file
2. ✅ Configure nginx for `smartmailer.ai`
3. ✅ Build and deploy Docker containers
4. ✅ Test everything

## Manual Steps (if needed)

### 1. Create .env file

```bash
cp env.docker.example .env
nano .env
```

Set:
```bash
DASHA_API_KEY=your_key
DATABASE_URL=your_database_url
CORS_ORIGIN=https://smartmailer.ai
VITE_API_URL=https://smartmailer.ai/api
```

### 2. Deploy

```bash
./deploy-server.sh
```

### 3. Add Nginx Config (if not done automatically)

The script should do this, but if you need to add manually to your existing nginx config:

```bash
sudo nano /etc/nginx/sites-available/smartmailer.ai
```

Add these location blocks (before your `location /` block):

```nginx
location /api/ {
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

location / {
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

Test and reload:
```bash
sudo nginx -t
sudo systemctl reload nginx
```

## Access URLs

- **Frontend**: `https://smartmailer.ai/`
- **Backend API**: `https://smartmailer.ai/api/health`

## SSL Setup

### Cloudflare SSL

#### Option 1: Cloudflare Flexible SSL
- ✅ No SSL certificate needed on origin server
- ✅ Cloudflare handles SSL termination
- ✅ Origin server uses HTTP (port 80)
- When running `setup-and-deploy.sh`, select option **1) Cloudflare Flexible SSL**

#### Option 2: Cloudflare Full SSL (Recommended for Security)
- ✅ End-to-end encryption
- ✅ Requires SSL certificate on origin server
- ✅ Origin server uses HTTPS (port 443)
- When running `setup-and-deploy.sh`, select option **2) Cloudflare Full SSL**

**For Cloudflare Full SSL, you need to:**
1. Get Cloudflare Origin Certificate (free, 15 years validity)
   - Go to Cloudflare Dashboard → SSL/TLS → Origin Server
   - Create certificate and download
2. Place certificates on server:
   ```bash
   sudo mkdir -p /etc/ssl/cloudflare
   sudo nano /etc/ssl/cloudflare/smartmailer.ai.pem  # Paste certificate
   sudo nano /etc/ssl/cloudflare/smartmailer.ai.key  # Paste private key
   sudo chmod 600 /etc/ssl/cloudflare/smartmailer.ai.key
   ```
3. Run setup script - it will detect the certificates automatically

See `CLOUDFLARE-FULL-SSL.md` for detailed instructions.

The configuration includes:
- Cloudflare IP ranges for real IP detection
- Proper X-Forwarded-Proto handling
- CF-Connecting-IP header support

### Let's Encrypt SSL (Direct SSL)

If you want direct SSL on the origin server:

```bash
# Install certbot if not already installed
sudo apt-get update
sudo apt-get install -y certbot python3-certbot-nginx

# Get SSL certificate (certbot will automatically update nginx config)
sudo certbot --nginx -d smartmailer.ai
```

When running `setup-and-deploy.sh`, select option **2) Let's Encrypt**.

### After SSL Setup

Update `.env`:
- `CORS_ORIGIN=https://smartmailer.ai`
- `VITE_API_URL=https://smartmailer.ai/api`

And rebuild frontend:
```bash
docker-compose -f docker-compose.server.yml build frontend
docker-compose -f docker-compose.server.yml up -d
```

**Note:** For Cloudflare SSL, you don't need to run certbot. Just ensure your Cloudflare SSL/TLS mode is set to "Flexible" or "Full" in the Cloudflare dashboard.

