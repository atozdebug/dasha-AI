#!/bin/bash

set -e

# Configuration - UPDATE THESE VALUES
DOCKERHUB_USERNAME="YOUR_DOCKERHUB_USERNAME"  # Change this!

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🐳 Docker Hub Pull and Run Script${NC}"
echo ""

# Check if username is set
if [ "$DOCKERHUB_USERNAME" == "YOUR_DOCKERHUB_USERNAME" ]; then
    echo -e "${RED}❌ Error: Please set DOCKERHUB_USERNAME in the script!${NC}"
    echo "   Edit pull-and-run.sh and replace YOUR_DOCKERHUB_USERNAME"
    exit 1
fi

# Check if logged in (for private repos)
if docker info | grep -q "Username"; then
    echo -e "${GREEN}✅ Logged in as: $(docker info | grep Username | awk '{print $2}')${NC}"
else
    echo -e "${YELLOW}⚠️  Not logged in to Docker Hub${NC}"
    echo "   (This is OK if images are public)"
    echo ""
fi

# Update docker-compose.prod.yml with username
echo -e "${GREEN}📝 Updating docker-compose.prod.yml with your username...${NC}"
sed -i.bak "s/YOUR_DOCKERHUB_USERNAME/${DOCKERHUB_USERNAME}/g" docker-compose.prod.yml
echo "   Updated docker-compose.prod.yml"

echo ""

# Pull images
echo -e "${GREEN}📥 Pulling images from Docker Hub...${NC}"
docker-compose -f docker-compose.prod.yml pull

echo ""

# Check if .env exists
if [ ! -f ".env" ]; then
    echo -e "${YELLOW}⚠️  .env file not found!${NC}"
    echo "   Creating from example..."
    cp env.docker.example .env
    echo -e "${YELLOW}   Please edit .env with your configuration:${NC}"
    echo "   - DASHA_API_KEY=your_dasha_api_key"
    echo "   - NEXT_PUBLIC_API_URL=http://140.238.243.178:8081/api (VM IP - browser needs this)"
    echo "   - CORS_ORIGIN=http://140.238.243.178:8080 (VM IP - where frontend is accessed)"
    echo ""
    echo -e "${YELLOW}   ⚠️  IMPORTANT: Use VM IP (140.238.243.178), NOT localhost!${NC}"
    echo "      The browser runs on user's machine and needs to reach your VM"
    echo ""
    read -p "Press Enter after editing .env file..."
fi

# Start services
echo -e "${GREEN}🚀 Starting services...${NC}"
docker-compose -f docker-compose.prod.yml up -d

echo ""
echo -e "${GREEN}✅ Services started!${NC}"
echo ""
echo "📊 Service status:"
docker-compose -f docker-compose.prod.yml ps

echo ""
echo "📝 View logs:"
echo "   docker-compose -f docker-compose.prod.yml logs -f"
echo ""
echo "🌐 Access application:"
echo "   Frontend: http://140.238.243.178:8080"
echo "   Backend:  http://140.238.243.178:8081/api"

