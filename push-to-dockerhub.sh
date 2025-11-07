#!/bin/bash

set -e

# Configuration - UPDATE THESE VALUES
DOCKERHUB_USERNAME="nitish192"  # Change this!
VERSION="${1:-latest}"  # Use version from command line or default to 'latest'

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🐳 Docker Hub Push Script${NC}"
echo ""

# Check if username is set
if [ "$DOCKERHUB_USERNAME" == "YOUR_DOCKERHUB_USERNAME" ]; then
    echo -e "${RED}❌ Error: Please set DOCKERHUB_USERNAME in the script!${NC}"
    echo "   Edit push-to-dockerhub.sh and replace YOUR_DOCKERHUB_USERNAME"
    exit 1
fi

# Check if logged in
if ! docker info | grep -q "Username"; then
    echo -e "${YELLOW}⚠️  Not logged in to Docker Hub${NC}"
    echo "Logging in..."
    docker login
fi

echo -e "${GREEN}✅ Logged in as: $(docker info | grep Username | awk '{print $2}')${NC}"
echo ""

# Build images
echo -e "${GREEN}🔨 Building Docker images...${NC}"
docker-compose build

echo ""

# Tag images
echo -e "${GREEN}🏷️  Tagging images...${NC}"
docker tag dasha-voip-backend:latest ${DOCKERHUB_USERNAME}/dasha-voip-backend:${VERSION}
docker tag dasha-voip-frontend:latest ${DOCKERHUB_USERNAME}/dasha-voip-frontend:${VERSION}

# Also tag as latest if version is not latest
if [ "$VERSION" != "latest" ]; then
    docker tag dasha-voip-backend:latest ${DOCKERHUB_USERNAME}/dasha-voip-backend:latest
    docker tag dasha-voip-frontend:latest ${DOCKERHUB_USERNAME}/dasha-voip-frontend:latest
fi

echo "   Backend: ${DOCKERHUB_USERNAME}/dasha-voip-backend:${VERSION}"
echo "   Frontend: ${DOCKERHUB_USERNAME}/dasha-voip-frontend:${VERSION}"
if [ "$VERSION" != "latest" ]; then
    echo "   (Also tagged as :latest)"
fi

echo ""

# Push images
echo -e "${GREEN}📤 Pushing images to Docker Hub...${NC}"
docker push ${DOCKERHUB_USERNAME}/dasha-voip-backend:${VERSION}
docker push ${DOCKERHUB_USERNAME}/dasha-voip-frontend:${VERSION}

if [ "$VERSION" != "latest" ]; then
    docker push ${DOCKERHUB_USERNAME}/dasha-voip-backend:latest
    docker push ${DOCKERHUB_USERNAME}/dasha-voip-frontend:latest
fi

echo ""
echo -e "${GREEN}✅ Successfully pushed images to Docker Hub!${NC}"
echo ""
echo "📋 Next steps on VM:"
echo "   1. SSH to VM: ssh ubuntu@140.238.243.178"
echo "   2. cd ~/projects/dasha-voip"
echo "   3. Update docker-compose.prod.yml with your Docker Hub username"
echo "   4. docker-compose -f docker-compose.prod.yml pull"
echo "   5. docker-compose -f docker-compose.prod.yml up -d"
echo ""
echo "🔗 View images at:"
echo "   https://hub.docker.com/r/${DOCKERHUB_USERNAME}/dasha-voip-backend"
echo "   https://hub.docker.com/r/${DOCKERHUB_USERNAME}/dasha-voip-frontend"

