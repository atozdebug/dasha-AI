# Dasha VOIP - AI Outbound Call Orchestrator

A Node.js backend and React frontend for managing bulk outbound calls using Dasha AI with custom SIP/VOIP gateway integration.

## Features

- ✅ **Batch Calling**: Upload CSV files and initiate bulk outbound calls
- ✅ **SIP Integration**: One-time SIP/VOIP gateway configuration for all calls
- ✅ **Simple UI**: Easy-to-use interface for campaign management
- ✅ **Proven Code**: Reuses validated batch processing logic from [blackbox-cli](https://github.com/bloodcarter/blackbox-cli)

## Project Structure

```
dasha-voip/
├── frontend/          # Next.js React frontend
├── backend/           # Node.js Express backend
├── .env.example      # Environment variables template
└── README.md         # This file
```

## Server Installation (512MB RAM / 10GB Storage)

For production deployment on a server with limited resources:

1. **Run the installation script:**
   ```bash
   sudo bash install.sh
   ```

2. **Configure environment variables:**
   ```bash
   sudo nano /opt/dasha-voip/backend/.env
   sudo nano /opt/dasha-voip/frontend/.env
   ```

3. **Rebuild and restart:**
   ```bash
   cd /opt/dasha-voip/frontend
   sudo -u dasha-voip npm run build
   sudo dasha-voip restart
   ```

See [INSTALL.md](./INSTALL.md) for detailed installation instructions.

## Quick Start (Development)

### Prerequisites

- Node.js v18+
- npm or yarn
- Dasha API key from [Dasha Black Box](https://playground.dasha.ai/apikey)
- VOIP/SIP gateway credentials

### Setup

1. **Clone and install dependencies:**

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

2. **Configure environment variables:**

```bash
# Copy example env file
cp .env.example .env

# Edit .env with your credentials
# - DASHA_API_KEY
# - DASHA_AGENT_ID
# - VOIP_SIP_HOST, VOIP_SIP_PORT, VOIP_SIP_USERNAME, VOIP_SIP_PASSWORD
```

3. **Start the application:**

```bash
# Terminal 1: Backend
cd backend
npm run dev

# Terminal 2: Frontend
cd frontend
npm run dev
```

4. **Create a user account:**

```bash
cd backend
node scripts/create-user.js <username> <password> [email]
```

Example:
```bash
node scripts/create-user.js admin mypassword123
```

5. **Access the UI:**

Open http://localhost:3001 in your browser and login with your credentials

## Usage

1. Upload a CSV file with phone numbers (see CSV format below)
2. Click "Start Campaign"
3. View success/failure summary

## CSV Format

Required columns:
- `endpoint` (required): Phone number in E.164 format (e.g., +15551234567)
- `name` (optional): Contact name
- Additional columns will be passed as metadata

Example:
```csv
endpoint,name,campaignId
+15551234567,John Doe,campaign_001
+15559876543,Jane Smith,campaign_001
```

## API Endpoints

### POST `/api/start-bulk`
Start a batch campaign from uploaded CSV.

**Request:**
```json
{
  "leads": [
    {
      "endpoint": "+15551234567",
      "name": "John Doe",
      "metadata": {}
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "campaignId": "campaign_20240101_120000",
  "totalCalls": 100,
  "initiated": 98,
  "failed": 2
}
```

### POST `/api/start-call`
Initiate a single test call.

**Request:**
```json
{
  "endpoint": "+15551234567",
  "name": "Test Call"
}
```

## Architecture

- **Backend**: Express.js with TypeScript
- **Frontend**: Next.js with TailwindCSS
- **Batch Processing**: Reused from [blackbox-cli](https://github.com/bloodcarter/blackbox-cli)
- **SIP Configuration**: One-time setup at application startup

## SIP Configuration

SIP credentials are configured **once at startup** from environment variables. All campaigns use the same SIP gateway configuration. To change SIP settings:

1. Update `.env` file
2. Restart the application

## Development

See [FEASIBILITY_REPORT.md](./FEASIBILITY_REPORT.md) for detailed architecture and implementation notes.

## License

[Your License Here]

