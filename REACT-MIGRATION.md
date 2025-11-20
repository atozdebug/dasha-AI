# React Migration Guide

I've started converting your Next.js app to React with Vite. Here's what's been created and what you need to do:

## What's Been Created

1. **New React app structure** in `frontend-react/` directory
2. **API utility** (`src/api.ts`) - handles all API calls using `VITE_API_URL`
3. **Basic setup files** (package.json, vite.config.ts, etc.)

## What You Need to Do

### Step 1: Copy Components and Utils

```bash
# Copy components
cp -r frontend/components frontend-react/src/
cp -r frontend/utils frontend-react/src/

# Copy public assets (if any)
cp -r frontend/public/* frontend-react/public/ 2>/dev/null || true
```

### Step 2: Convert Pages to React Router Components

The pages need to be converted from Next.js to React Router:

1. **Remove Next.js imports**: Replace `useRouter` from `next/router` with `useNavigate` from `react-router-dom`
2. **Update routing**: Replace `router.push('/path')` with `navigate('/path')`
3. **Update API calls**: Replace `/api/...` with `api.getCampaigns()`, etc. (see `src/api.ts`)
4. **Update links**: Replace `<a href="/path">` with `<Link to="/path">` from react-router-dom

### Step 3: Create App.tsx with Routes

See the example in `frontend-react/src/App.tsx` (to be created)

### Step 4: Update Environment Variable

In your `.env` file, change:
```bash
NEXT_PUBLIC_API_URL=https://app.waplify.io/dasha-api
```

To:
```bash
VITE_API_URL=https://app.waplify.io/dasha-api
```

### Step 5: Update Dockerfile

The new Dockerfile builds a static React app and serves it with nginx (much simpler than Next.js).

### Step 6: Test Locally

```bash
cd frontend-react
npm install
npm run dev
```

### Step 7: Build and Deploy

```bash
# Build
npm run build

# The build output will be in frontend-react/dist/
# This will be served by nginx in Docker
```

## Key Differences

1. **API Calls**: Use `api.getCampaigns()` instead of `fetch('/api/campaigns')`
2. **Routing**: Use React Router instead of Next.js file-based routing
3. **Environment Variables**: Use `VITE_` prefix instead of `NEXT_PUBLIC_`
4. **Build Output**: Static files in `dist/` instead of Next.js server

## Benefits

- ✅ Simpler deployment (static files)
- ✅ Faster builds
- ✅ No server-side rendering complexity
- ✅ Easier to debug
- ✅ Smaller Docker image

