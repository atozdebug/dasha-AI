# Nginx Integration Guide

## Quick Setup for Your Existing Nginx Config

Based on your current nginx configuration, here's exactly what to add:

### Step 1: Add Location Blocks

Add these two location blocks to your existing server block, **before** the `location /` block:

```nginx
    # Dasha VOIP Backend API
    # Routes /dasha-api/* to the Dasha backend service (localhost:8082)
    # Rewrites /dasha-api to /api for the backend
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
        
        # Timeouts for long-running API calls
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        
        # Buffer settings
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
    }

    # Dasha VOIP Frontend
    # Routes /dasha/* to the Dasha frontend service (localhost:8083)
    # Trailing slash in proxy_pass strips /dasha prefix
    location /dasha/ {
        proxy_pass http://localhost:8083/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Port $server_port;
        
        # Standard timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        
        # Buffer settings
        proxy_buffering on;
        proxy_buffer_size 4k;
        proxy_buffers 8 4k;
    }
```

### Step 2: Update Environment Variables

In your `.env` file (create from `env.docker.example` if needed):

```bash
CORS_ORIGIN=https://app.waplify.io
NEXT_PUBLIC_API_URL=https://app.waplify.io/dasha-api
```

### Step 3: Deploy

```bash
./deploy-server.sh
```

### Step 4: Test and Reload Nginx

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## Access URLs

After setup, your app will be accessible at:
- **Frontend**: `https://app.waplify.io/dasha/`
- **Backend API**: `https://app.waplify.io/dasha-api/`

## Why These Paths?

- `/dasha-api/` - Avoids conflict with your existing `/api/` location
- `/dasha/` - Separate path for the frontend to avoid conflicts
- Both use `localhost:8082` and `localhost:8083` (not Docker service names) because nginx runs on the host

## Files Reference

- **`nginx-snippet-to-add.conf`** - Just the location blocks to add
- **`nginx-complete-example.conf`** - Your full config with Dasha blocks added
- **`nginx.example.conf`** - General examples with multiple options

