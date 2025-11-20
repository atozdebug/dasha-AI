# Installation Guide for 512MB RAM Server

This guide explains how to install the Dasha VOIP application on a server with limited resources (512MB RAM, 10GB storage) without Docker.

## Prerequisites

- Ubuntu/Debian-based Linux server
- Root or sudo access
- At least 512MB RAM (400MB+ recommended)
- At least 5GB free disk space
- Internet connection

**Note**: The installation includes PostgreSQL database server. On a 512MB RAM server, PostgreSQL is configured to use minimal memory (~64-96MB) to ensure all services can run together.

## Quick Installation

1. **Upload the project to your server** (or clone from repository):
   ```bash
   # If using git
   git clone <your-repo-url> /opt/dasha-voip-source
   cd /opt/dasha-voip-source
   
   # Or upload files via SCP/SFTP
   ```

2. **Run the installation script**:
   ```bash
   sudo bash install.sh
   ```

3. **Database credentials** (already configured):
   ```bash
   # View database password
   sudo cat /tmp/dasha_voip_db_password.txt
   ```
   - Database: `dasha_voip`
   - User: `dasha_voip`
   - Password: Saved in `/tmp/dasha_voip_db_password.txt`
   - `DATABASE_URL` is already configured in `.env`

4. **Configure environment variables**:
   ```bash
   sudo nano /opt/dasha-voip/backend/.env
   ```
   
   Update these required values:
   - `DASHA_API_KEY` - Your Dasha API key
   - `DATABASE_URL` - Already configured (local PostgreSQL), no change needed
   - `CORS_ORIGIN` - Frontend URL (e.g., `http://your-server-ip:3001`)
   - `JWT_SECRET` - Already generated, but you can change it

5. **Configure frontend API URL**:
   ```bash
   sudo nano /opt/dasha-voip/frontend/.env
   ```
   
   Update:
   - `VITE_API_URL` - Backend API URL (e.g., `http://your-server-ip:3000/api`)

6. **Rebuild frontend** (if you changed .env):
   ```bash
   cd /opt/dasha-voip/frontend
   sudo -u dasha-voip npm run build
   ```

7. **Create a user account** (registration is disabled in UI):
   ```bash
   cd /opt/dasha-voip/backend
   sudo -u dasha-voip node scripts/create-user.js <username> <password> [email]
   ```
   
   Example:
   ```bash
   sudo -u dasha-voip node scripts/create-user.js admin mypassword123
   sudo -u dasha-voip node scripts/create-user.js admin mypassword123 admin@example.com
   ```

8. **Restart services**:
   ```bash
   sudo dasha-voip restart
   ```

## What the Installation Script Does

1. ✅ Updates system packages
2. ✅ Installs PostgreSQL and configures for minimal memory usage
3. ✅ Creates PostgreSQL database and user
4. ✅ Installs and configures nginx (reverse proxy)
5. ✅ Installs Node.js 18.x LTS
6. ✅ Installs PM2 process manager
7. ✅ Creates `dasha-voip` system user
8. ✅ Copies application files to `/opt/dasha-voip`
9. ✅ Installs dependencies for backend and frontend
10. ✅ Builds production versions
11. ✅ Creates environment configuration files
12. ✅ Sets up PM2 for process management
13. ✅ Configures auto-start on boot
14. ✅ Optimizes memory settings for 512MB RAM

## Memory Optimization

The installation script configures:
- **nginx**: ~10-20MB (lightweight reverse proxy)
- **PostgreSQL**: ~64-96MB (heavily optimized)
  - `shared_buffers = 32MB` (default: 128MB)
  - `max_connections = 20` (default: 100)
  - `work_mem = 2MB` (default: 4MB)
  - `maintenance_work_mem = 16MB` (default: 64MB)
- **Backend**: Max 200MB memory, auto-restart if exceeded
- **Frontend**: Max 150MB memory, auto-restart if exceeded
- **Node.js heap size** limited to prevent OOM

**Total Memory Usage**: ~474-546MB out of 512MB (comfortable margin)

## Management Commands

### Using the management script:
```bash
sudo dasha-voip start      # Start services
sudo dasha-voip stop       # Stop services
sudo dasha-voip restart    # Restart services
sudo dasha-voip status     # Check status
sudo dasha-voip logs       # View logs
```

### Using PM2 directly:
```bash
# Switch to application user
sudo su - dasha-voip

# PM2 commands
pm2 list              # List all processes
pm2 logs              # View logs
pm2 monit             # Monitor resources
pm2 restart all       # Restart all
pm2 stop all          # Stop all
pm2 delete all        # Remove all (use with caution)
```

## Service Management

The application runs as a systemd service managed by PM2:

```bash
# Check service status
sudo systemctl status dasha-voip

# Start on boot (already enabled)
sudo systemctl enable dasha-voip

# Manual control
sudo systemctl start dasha-voip
sudo systemctl stop dasha-voip
sudo systemctl restart dasha-voip
```

## Ports

- **nginx**: Port 80 (HTTP) - Main entry point for the application
- **PostgreSQL**: Port 5432 (default, localhost only)
- **Backend**: Port 3000 (configurable via `PORT` in `.env`, proxied through nginx)
- **Frontend**: Port 3001 (configurable in `vite.config.ts`, proxied through nginx)

**Note**: The installation script configures nginx as a reverse proxy. Access the application via port 80 (HTTP). The backend and frontend ports (3000, 3001) are only accessible locally.

Make sure port 80 is open in your firewall:
```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp  # For HTTPS if you set up SSL
```

If you need direct access to backend/frontend (not recommended in production):
```bash
sudo ufw allow 3000/tcp
sudo ufw allow 3001/tcp
```

## Firewall Configuration

If using UFW:
```bash
sudo ufw allow 22/tcp      # SSH
sudo ufw allow 80/tcp      # HTTP (nginx)
sudo ufw allow 443/tcp     # HTTPS (if using SSL)
sudo ufw enable
```

**Note**: With nginx as reverse proxy, you only need ports 80 (and 443 for HTTPS). The backend (3000) and frontend (3001) ports are only accessible locally.

## Nginx Management

### Check nginx status:
```bash
sudo systemctl status nginx
```

### View nginx configuration:
```bash
sudo nano /etc/nginx/sites-available/dasha-voip
```

### Test nginx configuration:
```bash
sudo nginx -t
```

### Reload nginx (after config changes):
```bash
sudo systemctl reload nginx
# or
sudo nginx -s reload
```

### Restart nginx:
```bash
sudo systemctl restart nginx
```

### View nginx logs:
```bash
# Access logs
sudo tail -f /var/log/nginx/access.log

# Error logs
sudo tail -f /var/log/nginx/error.log
```

### Update domain name in nginx config:
```bash
sudo nano /etc/nginx/sites-available/dasha-voip
# Change: server_name _;
# To: server_name your-domain.com;
sudo nginx -t
sudo systemctl reload nginx
```

## PostgreSQL Management

### Check PostgreSQL status:
```bash
sudo systemctl status postgresql
```

### Connect to database:
```bash
sudo -u postgres psql -d dasha_voip
# Or with the app user:
sudo -u postgres psql -U dasha_voip -d dasha_voip
```

### View database size:
```bash
sudo -u postgres psql -d dasha_voip -c "SELECT pg_size_pretty(pg_database_size('dasha_voip'));"
```

### Backup database:
```bash
sudo -u postgres pg_dump dasha_voip > /tmp/dasha_voip_backup_$(date +%Y%m%d).sql
```

### Restore database:
```bash
sudo -u postgres psql dasha_voip < /tmp/dasha_voip_backup_YYYYMMDD.sql
```

### View PostgreSQL memory usage:
```bash
sudo -u postgres psql -c "SHOW shared_buffers;"
sudo -u postgres psql -c "SHOW max_connections;"
```

### Adjust PostgreSQL memory (if needed):
```bash
sudo nano /etc/postgresql/*/main/postgresql.conf
# Edit memory settings, then:
sudo systemctl restart postgresql
```

## Troubleshooting

### Check if services are running:
```bash
sudo dasha-voip status
# or
sudo -u dasha-voip pm2 list
```

### View logs:
```bash
# All logs
sudo dasha-voip logs

# Backend only
sudo -u dasha-voip pm2 logs dasha-voip-backend

# Frontend only
sudo -u dasha-voip pm2 logs dasha-voip-frontend

# System logs
sudo journalctl -u dasha-voip -f
```

### Check memory usage:
```bash
free -h
sudo -u dasha-voip pm2 monit

# Check PostgreSQL memory
ps aux | grep postgres

# Check nginx memory
ps aux | grep nginx
```

### Nginx issues:
```bash
# Check nginx status
sudo systemctl status nginx

# Test configuration
sudo nginx -t

# View error logs
sudo tail -f /var/log/nginx/error.log

# Check if nginx is listening on port 80
sudo netstat -tlnp | grep :80
# or
sudo ss -tlnp | grep :80

# Reload nginx after config changes
sudo nginx -t && sudo systemctl reload nginx
```

### PostgreSQL connection issues:
```bash
# Check if PostgreSQL is running
sudo systemctl status postgresql

# Check PostgreSQL logs
sudo journalctl -u postgresql -f

# Test connection
sudo -u postgres psql -d dasha_voip -c "SELECT 1;"
```

### Restart if memory issues:
```bash
sudo dasha-voip restart
```

### Rebuild after code changes:
```bash
# Backend
cd /opt/dasha-voip/backend
sudo -u dasha-voip npm run build
sudo dasha-voip restart

# Frontend
cd /opt/dasha-voip/frontend
sudo -u dasha-voip npm run build
sudo dasha-voip restart
```

## Uninstallation

To remove the application:

```bash
# Stop and remove PM2 processes
sudo -u dasha-voip pm2 delete all
sudo -u dasha-voip pm2 kill

# Remove systemd service
sudo systemctl stop dasha-voip
sudo systemctl disable dasha-voip
sudo rm /etc/systemd/system/dasha-voip.service
sudo systemctl daemon-reload

# Remove application files
sudo rm -rf /opt/dasha-voip

# Remove user (optional)
sudo userdel -r dasha-voip

# Remove management script
sudo rm /usr/local/bin/dasha-voip

# Remove PM2 (optional, if not used elsewhere)
sudo npm uninstall -g pm2

# Remove PostgreSQL database (optional, if not used elsewhere)
# WARNING: This will delete all data!
sudo -u postgres psql -c "DROP DATABASE IF EXISTS dasha_voip;"
sudo -u postgres psql -c "DROP USER IF EXISTS dasha_voip;"

# Remove PostgreSQL (optional, if not used elsewhere)
# sudo apt-get remove --purge postgresql postgresql-contrib
# sudo apt-get autoremove
```

## Production Recommendations

For production use:

1. **Use a reverse proxy** (nginx or Caddy) for SSL/TLS:
   ```nginx
   # nginx example
   server {
       listen 80;
       server_name your-domain.com;
       
       location / {
           proxy_pass http://localhost:3001;
       }
       
       location /api {
           proxy_pass http://localhost:3000;
       }
   }
   ```

2. **Set up SSL certificate** (Let's Encrypt):
   ```bash
   sudo apt install certbot python3-certbot-nginx
   sudo certbot --nginx -d your-domain.com
   ```

3. **Monitor disk space**:
   ```bash
   df -h
   # Clean old logs if needed
   sudo -u dasha-voip pm2 flush
   ```

4. **Set up log rotation**:
   ```bash
   sudo nano /etc/logrotate.d/dasha-voip
   ```
   ```
   /opt/dasha-voip/logs/*.log {
       daily
       rotate 7
       compress
       missingok
       notifempty
       create 0640 dasha-voip dasha-voip
   }
   ```

## Support

For issues or questions:
- Check logs: `sudo dasha-voip logs`
- Check PM2 status: `sudo -u dasha-voip pm2 list`
- Check system resources: `free -h && df -h`

