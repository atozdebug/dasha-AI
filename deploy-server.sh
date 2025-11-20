#!/bin/bash

# Deployment script for Dasha VOIP app on server
# Domain: app.waplify.io
# Uses ports 8082 (backend) and 8083 (frontend) to avoid conflicts

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Dasha VOIP Server Deployment Script${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""

# Check if .env file exists
if [ ! -f .env ]; then
    echo -e "${YELLOW}Warning: .env file not found${NC}"
    echo -e "${YELLOW}Creating .env from env.docker.example...${NC}"
    if [ -f env.docker.example ]; then
        cp env.docker.example .env
        echo -e "${GREEN}.env file created. Please edit it with your configuration.${NC}"
        echo -e "${YELLOW}Press Enter to continue after editing .env, or Ctrl+C to exit...${NC}"
        read
    else
        echo -e "${RED}Error: env.docker.example not found${NC}"
        exit 1
    fi
fi

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo -e "${RED}Error: Docker is not running${NC}"
    exit 1
fi

# Check if docker-compose is available
if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
    echo -e "${RED}Error: docker-compose is not installed${NC}"
    exit 1
fi

# Use docker compose (newer) or docker-compose (older)
if docker compose version &> /dev/null; then
    COMPOSE_CMD="docker compose"
else
    COMPOSE_CMD="docker-compose"
fi

echo -e "${GREEN}Step 1: Stopping existing containers (if any)...${NC}"
$COMPOSE_CMD -f docker-compose.server.yml down 2>/dev/null || true

echo -e "${GREEN}Step 2: Building Docker images...${NC}"
$COMPOSE_CMD -f docker-compose.server.yml build --no-cache

echo -e "${GREEN}Step 3: Starting containers...${NC}"
$COMPOSE_CMD -f docker-compose.server.yml up -d

echo -e "${GREEN}Step 4: Waiting for services to be healthy...${NC}"
sleep 5

# Check if containers are running
if docker ps | grep -q "dasha-voip-backend"; then
    echo -e "${GREEN}✓ Backend container is running${NC}"
else
    echo -e "${RED}✗ Backend container failed to start${NC}"
    echo -e "${YELLOW}Check logs with: docker logs dasha-voip-backend${NC}"
fi

if docker ps | grep -q "dasha-voip-frontend"; then
    echo -e "${GREEN}✓ Frontend container is running${NC}"
else
    echo -e "${RED}✗ Frontend container failed to start${NC}"
    echo -e "${YELLOW}Check logs with: docker logs dasha-voip-frontend${NC}"
fi

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Deployment Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "Services are running on:"
echo -e "  ${YELLOW}Backend:${NC}  http://localhost:8082"
echo -e "  ${YELLOW}Frontend:${NC} http://localhost:8083"
echo ""
echo -e "For domain ${YELLOW}app.waplify.io${NC}, add these to your EXISTING nginx config:"
echo -e "  - Route ${YELLOW}/dasha-api${NC} → http://localhost:8082 (recommended to avoid conflicts)"
echo -e "  - Route ${YELLOW}/dasha${NC} → http://localhost:8083"
echo -e "  See ${YELLOW}nginx.example.conf${NC} for configuration snippets"
echo ""
echo -e "Useful commands:"
echo -e "  ${YELLOW}View logs:${NC}        $COMPOSE_CMD -f docker-compose.server.yml logs -f"
echo -e "  ${YELLOW}Stop services:${NC}     $COMPOSE_CMD -f docker-compose.server.yml down"
echo -e "  ${YELLOW}Restart services:${NC} $COMPOSE_CMD -f docker-compose.server.yml restart"
echo -e "  ${YELLOW}View status:${NC}       $COMPOSE_CMD -f docker-compose.server.yml ps"
echo ""

