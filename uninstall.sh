#!/bin/bash

###############################################################################
# Dasha VOIP Uninstallation Script
###############################################################################

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
APP_DIR="/opt/dasha-voip"
APP_USER="dasha-voip"

echo -e "${YELLOW}========================================${NC}"
echo -e "${YELLOW}Dasha VOIP Uninstallation Script${NC}"
echo -e "${YELLOW}========================================${NC}"
echo ""

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}Please run as root (use sudo)${NC}"
    exit 1
fi

# Confirm uninstallation
echo -e "${RED}WARNING: This will remove the Dasha VOIP application and all its data.${NC}"
read -p "Are you sure you want to continue? (yes/no): " confirm

if [ "$confirm" != "yes" ]; then
    echo -e "${GREEN}Uninstallation cancelled.${NC}"
    exit 0
fi

# Stop PM2 processes
echo -e "${YELLOW}Stopping PM2 processes...${NC}"
if id "$APP_USER" &>/dev/null; then
    sudo -u "$APP_USER" pm2 delete all 2>/dev/null || true
    sudo -u "$APP_USER" pm2 kill 2>/dev/null || true
    echo -e "${GREEN}PM2 processes stopped${NC}"
else
    echo -e "${YELLOW}User $APP_USER not found, skipping PM2 cleanup${NC}"
fi

# Stop and remove systemd service
echo -e "${YELLOW}Removing systemd service...${NC}"
if systemctl is-active --quiet dasha-voip 2>/dev/null; then
    systemctl stop dasha-voip
fi
if systemctl is-enabled --quiet dasha-voip 2>/dev/null; then
    systemctl disable dasha-voip
fi
if [ -f /etc/systemd/system/dasha-voip.service ]; then
    rm /etc/systemd/system/dasha-voip.service
    systemctl daemon-reload
    echo -e "${GREEN}Systemd service removed${NC}"
fi

# Remove management script
echo -e "${YELLOW}Removing management script...${NC}"
if [ -f /usr/local/bin/dasha-voip ]; then
    rm /usr/local/bin/dasha-voip
    echo -e "${GREEN}Management script removed${NC}"
fi

# Remove application directory
echo -e "${YELLOW}Removing application files...${NC}"
if [ -d "$APP_DIR" ]; then
    rm -rf "$APP_DIR"
    echo -e "${GREEN}Application directory removed${NC}"
fi

# Remove user (optional)
read -p "Remove system user '$APP_USER'? (yes/no): " remove_user
if [ "$remove_user" = "yes" ]; then
    if id "$APP_USER" &>/dev/null; then
        userdel -r "$APP_USER" 2>/dev/null || true
        echo -e "${GREEN}User $APP_USER removed${NC}"
    fi
fi

# Ask about PM2 removal
read -p "Remove PM2 globally? (yes/no): " remove_pm2
if [ "$remove_pm2" = "yes" ]; then
    npm uninstall -g pm2 2>/dev/null || true
    echo -e "${GREEN}PM2 removed${NC}"
fi

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Uninstallation Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "The Dasha VOIP application has been removed from your system."
echo ""

