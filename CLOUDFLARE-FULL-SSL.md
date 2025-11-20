# Cloudflare Full SSL Setup Guide

This guide explains how to set up SSL certificates for Cloudflare Full SSL mode.

## What is Cloudflare Full SSL?

- **Cloudflare → Visitor**: HTTPS (Cloudflare handles SSL)
- **Cloudflare → Origin Server**: HTTPS (Origin server needs SSL certificate)
- **More secure**: End-to-end encryption

## Option 1: Cloudflare Origin Certificate (Recommended)

Cloudflare Origin Certificates are free and designed specifically for this use case.

### Step 1: Create Origin Certificate

1. Go to **Cloudflare Dashboard**
2. Select your domain (`smartmailer.ai`)
3. Go to **SSL/TLS** → **Origin Server**
4. Click **Create Certificate**
5. Configure:
   - **Private key type**: RSA (2048) or ECC (P-256)
   - **Hostnames**: `smartmailer.ai` and `*.smartmailer.ai` (if needed)
   - **Validity**: 15 years (default)
6. Click **Create**
7. **Copy both**:
   - **Origin Certificate** (the certificate)
   - **Private Key** (the key)

### Step 2: Save Certificates on Server

```bash
# Create directory for certificates
sudo mkdir -p /etc/ssl/cloudflare

# Save the certificate (paste the Origin Certificate content)
sudo nano /etc/ssl/cloudflare/smartmailer.ai.pem

# Save the private key (paste the Private Key content)
sudo nano /etc/ssl/cloudflare/smartmailer.ai.key

# Set proper permissions
sudo chmod 600 /etc/ssl/cloudflare/smartmailer.ai.key
sudo chmod 644 /etc/ssl/cloudflare/smartmailer.ai.pem
```

### Step 3: Run Setup Script

```bash
./setup-and-deploy.sh
```

When prompted:
1. **SSL type**: Select `2) Cloudflare Full SSL`
2. **Certificate location**: Select `1) Cloudflare Origin Certificate`

The script will automatically detect and use the certificates.

## Option 2: Let's Encrypt Certificate

If you prefer Let's Encrypt:

```bash
# Install certbot
sudo apt-get update
sudo apt-get install -y certbot python3-certbot-nginx

# Get certificate
sudo certbot certonly --standalone -d smartmailer.ai

# Certificates will be saved to:
# /etc/letsencrypt/live/smartmailer.ai/fullchain.pem
# /etc/letsencrypt/live/smartmailer.ai/privkey.pem
```

Then run `./setup-and-deploy.sh` and select:
- **SSL type**: `2) Cloudflare Full SSL`
- **Certificate location**: `2) Let's Encrypt certificate`

## Option 3: Custom Certificate

If you have your own SSL certificate:

1. Place certificate and key on server
2. Run `./setup-and-deploy.sh`
3. Select:
   - **SSL type**: `2) Cloudflare Full SSL`
   - **Certificate location**: `3) Custom certificate path`
4. Enter the full paths when prompted

## Certificate File Locations

### Cloudflare Origin Certificate (Recommended)
- **Certificate**: `/etc/ssl/cloudflare/smartmailer.ai.pem`
- **Private Key**: `/etc/ssl/cloudflare/smartmailer.ai.key`

### Let's Encrypt
- **Certificate**: `/etc/letsencrypt/live/smartmailer.ai/fullchain.pem`
- **Private Key**: `/etc/letsencrypt/live/smartmailer.ai/privkey.pem`

## Verify Certificates

After placing certificates, verify they exist:

```bash
# Check certificate
sudo ls -la /etc/ssl/cloudflare/smartmailer.ai.pem

# Check private key
sudo ls -la /etc/ssl/cloudflare/smartmailer.ai.key

# Test certificate (if using OpenSSL)
sudo openssl x509 -in /etc/ssl/cloudflare/smartmailer.ai.pem -text -noout
```

## Cloudflare Dashboard Settings

1. Go to **SSL/TLS** → **Overview**
2. Set **SSL/TLS encryption mode** to: **Full (strict)**
   - This ensures Cloudflare validates your origin certificate
   - Or use **Full** if using Let's Encrypt (validates but allows self-signed)

## Troubleshooting

### Certificate Not Found Error

If you get "certificates not found":
1. Check file paths are correct
2. Ensure files have proper permissions:
   ```bash
   sudo chmod 600 /etc/ssl/cloudflare/smartmailer.ai.key
   sudo chmod 644 /etc/ssl/cloudflare/smartmailer.ai.pem
   ```

### SSL Handshake Failed

1. Verify certificate and key match
2. Check Cloudflare SSL mode is set to "Full" or "Full (strict)"
3. Check nginx error logs: `sudo tail -f /var/log/nginx/error.log`

### Certificate Expired

- **Cloudflare Origin Certificate**: Valid for 15 years, renew manually
- **Let's Encrypt**: Auto-renewal with certbot (set up cron job)

## Summary

1. **Get certificate**: Cloudflare Origin Certificate (recommended) or Let's Encrypt
2. **Place on server**: `/etc/ssl/cloudflare/smartmailer.ai.pem` and `.key`
3. **Run script**: `./setup-and-deploy.sh` → Select Cloudflare Full SSL
4. **Set Cloudflare mode**: SSL/TLS → Full (strict)

The setup script will handle everything else automatically!


