#!/bin/bash

set -e

VM_USER="ubuntu"
VM_IP="140.238.243.178"
VM_PATH="~/projects/dasha-voip"
IMAGE_FILE="dasha-voip-images.tar"

echo "🚀 Building Docker images locally..."
docker-compose build

echo "💾 Saving images to ${IMAGE_FILE}..."
docker save dasha-voip-backend:latest dasha-voip-frontend:latest -o ${IMAGE_FILE}

echo "📦 Compressing image file..."
gzip -f ${IMAGE_FILE}
IMAGE_FILE="${IMAGE_FILE}.gz"

echo "📤 Transferring to VM (${VM_USER}@${VM_IP})..."
scp ${IMAGE_FILE} ${VM_USER}@${VM_IP}:${VM_PATH}/

echo "✅ Transfer complete!"
echo ""
echo "📋 Next steps on VM:"
echo "  1. SSH to VM: ssh ${VM_USER}@${VM_IP}"
echo "  2. cd ${VM_PATH}"
echo "  3. gunzip ${IMAGE_FILE}"
echo "  4. docker load -i ${IMAGE_FILE%.gz}"
echo "  5. docker-compose -f docker-compose.prod.yml up -d"
echo ""
echo "Or run the load script on VM if you've created it."

