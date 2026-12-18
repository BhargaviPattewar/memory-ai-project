# MemoryAI Setup & Deployment Guide

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | Yes | Backend API port (default `5000`) |
| `NODE_ENV` | Yes | `development`, `test`, or `production` |
| `CLIENT_URL` | Yes | Allowed CORS origin(s), e.g. `http://localhost:5173` or your Vercel domain |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Secret for signing short-lived JWT access tokens |
| `JWT_REFRESH_SECRET` | Yes | Separate secret for signing refresh tokens |
| `OPENAI_API_KEY` | For live AI | OpenAI API key (`sk-...`). If omitted and `ALLOW_DEV_MOCKS=true`, deterministic dev mock AI runs instead |
| `OPENAI_MODEL` | Yes | OpenAI model name (default `gpt-4o-mini`) |
| `HINDSIGHT_API_URL` | For live memory | Hindsight base URL (`https://api.hindsight.vectorize.io` or self-hosted `http://localhost:8888`) |
| `HINDSIGHT_API_KEY` | For Hindsight Cloud | Bearer API key (`hsk_...`) when connecting to authenticated Hindsight |
| `HINDSIGHT_BANK_PREFIX` | Yes | Prefix for per-customer Hindsight bank IDs (`memoryai-customer`) |
| `ALLOW_DEV_MOCKS` | Local dev only | Set `"true"` locally without external keys; set `"false"` in production |

## Running Live Hindsight (Optional Self-Hosted Docker)

If you want to connect a live self-hosted Hindsight server locally:

```bash
docker run -p 8888:8888 -e OPENAI_API_KEY=$OPENAI_API_KEY ghcr.io/vectorize-io/hindsight:latest
```

Then set `HINDSIGHT_API_URL=http://localhost:8888` in `server/.env`.

## Deployment

### Database (Managed PostgreSQL — Render / Neon / Supabase)
1. Provision a managed PostgreSQL instance and copy its `DATABASE_URL`.
2. Run `npx prisma migrate deploy` and `npx tsx prisma/seed.ts`.

### Backend (Render)
- Root directory: `server`
- Build command: `npm install && npx prisma generate && npm run build`
- Start command: `npm start`
- Set `ALLOW_DEV_MOCKS=false` and configure `OPENAI_API_KEY`, `HINDSIGHT_API_URL`, `HINDSIGHT_API_KEY`, `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `CLIENT_URL`.

### Frontend (Vercel)
- Root directory: `client`
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `VITE_API_URL=https://your-render-backend.onrender.com/api`
