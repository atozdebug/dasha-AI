# Dasha VOIP Frontend (React + Vite)

React frontend for the Dasha VOIP campaign management system.

## Development Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Variables

Vite automatically loads environment files based on the mode:

- **`.env.development`** - Loaded when running `npm run dev` (development mode)
- **`.env.production`** - Loaded when running `npm run build` (production build)
- **`.env.local`** - Local overrides (gitignored, highest priority)

The `.env.development` file is already configured for local development.

### 3. Run Development Server

```bash
npm run dev
```

The app will be available at `http://localhost:3001`

## Environment Variables

### `VITE_API_URL`

The API URL that the frontend will use to communicate with the backend.

**Development options:**
- `http://localhost:3000/api` - Local backend (if running backend locally)
- `http://localhost:8082/api` - Docker backend (if backend is in Docker on port 8082)
- `https://app.waplify.io/dasha-api` - Production backend

**Default (in `.env.development`):**
```
VITE_API_URL=http://localhost:3000/api
```

### Customizing for Your Setup

1. **For local backend development:**
   - Edit `.env.development` or create `.env.local`
   - Set: `VITE_API_URL=http://localhost:3000/api`

2. **For Docker backend:**
   - Edit `.env.development` or create `.env.local`
   - Set: `VITE_API_URL=http://localhost:8082/api`

3. **For production testing:**
   - Edit `.env.development` or create `.env.local`
   - Set: `VITE_API_URL=https://app.waplify.io/dasha-api`

## Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build locally
- `npm run lint` - Run ESLint

## Building for Production

The production build uses environment variables from:
1. `.env.production` (if exists)
2. Docker build args (when building in Docker)
3. Default fallback

In Docker, `VITE_API_URL` is passed as a build argument from `docker-compose.server.yml`.

## Project Structure

```
frontend-react/
├── src/
│   ├── pages/          # Page components
│   ├── components/     # Reusable components
│   ├── utils/          # Utility functions
│   ├── api.ts          # API client
│   ├── App.tsx         # Main app component with routing
│   └── main.tsx        # Entry point
├── public/             # Static assets
├── .env.development    # Development environment variables
├── .env.example        # Example environment file
└── vite.config.ts      # Vite configuration
```

