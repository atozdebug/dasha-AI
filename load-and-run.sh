#!/bin/bash

set -e

IMAGE_FILE="dasha-voip-images.tar"

echo "📥 Loading Docker images from ${IMAGE_FILE}..."

if [ ! -f "${IMAGE_FILE}" ]; then
    echo "❌ Error: ${IMAGE_FILE} not found!"
    echo "   If the file is compressed, first run: gunzip ${IMAGE_FILE}.gz"
    exit 1
fi

docker load -i ${IMAGE_FILE}

echo "✅ Images loaded successfully!"
echo ""
echo "🔍 Verifying images..."
docker images | grep dasha-voip || echo "⚠️  Images not found with 'dasha-voip' name"
echo ""

echo "🚀 Starting services..."
docker-compose -f docker-compose.prod.yml up -d

echo ""
echo "✅ Services started!"
echo ""
echo "📊 Service status:"
docker-compose -f docker-compose.prod.yml ps

echo ""
echo "📝 View logs:"
echo "   docker-compose -f docker-compose.prod.yml logs -f"

