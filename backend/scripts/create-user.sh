#!/bin/bash

###############################################################################
# Create User Script (Shell wrapper)
# Creates a new user in the database directly
# 
# Usage:
#   ./scripts/create-user.sh <username> <password> [email]
# 
# Example:
#   ./scripts/create-user.sh admin mypassword123
#   ./scripts/create-user.sh admin mypassword123 admin@example.com
###############################################################################

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$SCRIPT_DIR"

# Check if Node.js is available
if ! command -v node &> /dev/null; then
    echo "Error: Node.js is not installed or not in PATH"
    exit 1
fi

# Check if .env file exists
if [ ! -f "$SCRIPT_DIR/.env" ]; then
    echo "Error: .env file not found in $SCRIPT_DIR"
    echo "Please create a .env file with DATABASE_URL configured"
    exit 1
fi

# Run the Node.js script
node "$SCRIPT_DIR/scripts/create-user.js" "$@"

