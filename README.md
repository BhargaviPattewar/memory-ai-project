# MemoryAI — Customer Support That Remembers

MemoryAI is a full-stack AI customer support platform powered by **PostgreSQL + Prisma**, **OpenAI structured query understanding & response generation**, and **Hindsight (`@vectorize-io/hindsight-client`)** for cross-session long-term customer memory.

## Key Capabilities

- **Cross-Session Hindsight Long-Term Memory**: Dedicated backend service (`server/src/services/hindsight.service.ts`) using `@vectorize-io/hindsight-client` (`createBank`, `retain`, `recall`, `reflect`, `listMemories`, `deleteBank`) with strict per-customer memory bank isolation.
- **Structured AI Query Understanding**: Extracts intent, complaint category, sentiment, urgency, entities (such as `orderId`), and recommended action via OpenAI JSON mode + Zod validation.
- **Grounded Personalized Responses**: Combines customer message, structured intent, recalled Hindsight memories, live PostgreSQL order records, and verified support policies—never inventing orders or completed escalations.
- **Feedback & Memory Learning Loop**: Captures customer resolution outcomes (`RESOLVED`, `PARTIALLY_RESOLVED`, `UNRESOLVED`), updates solution records in PostgreSQL, and retains outcome observations in Hindsight so ineffective fixes are not repeated.
- **Customer & Admin Portals**: Separate JWT + bcrypt role-based experiences with refresh-token rotation, rate limiting, complaint lifecycle management, Recharts analytics, Hindsight memory inspection, and customer privacy data deletion.

---

## Project Structure

```text
memoryai/
├── client/                     # React + Vite + TypeScript + Tailwind CSS + Recharts
│   ├── src/
│   │   ├── components/         # UI primitives, route guards, live status pills
│   │   ├── context/            # AuthContext (JWT access + cookie refresh)
│   │   ├── layouts/            # CustomerLayout & AdminLayout
│   │   ├── pages/              # Landing, Auth, Customer & Admin pages
│   │   ├── services/           # Typed API client with automatic refresh
│   │   └── types/              # Shared TypeScript interfaces
│   └── package.json
├── server/                     # Node.js + Express + TypeScript + Prisma
│   ├── prisma/
│   │   ├── schema.prisma       # Normalized PostgreSQL schema
│   │   ├── migrations/         # SQL migration artifacts
│   │   └── seed.ts             # Demo admin, customers, orders & historical complaints
│   ├── src/
│   │   ├── config/             # Zod-validated env config & Prisma singleton
│   │   ├── controllers/        # Auth, Chat, Complaints, Feedback, Customer, Admin, Memory
│   │   ├── middleware/         # JWT auth, RBAC, rate limiting, centralized errors
│   │   ├── routes/             # REST API routers
│   │   ├── services/           # hindsight.service.ts, openai.service.ts, audit.service.ts
│   │   ├── scripts/            # Local PGlite PostgreSQL server & DB init helper
│   │   ├── utils/              # JWT helpers & AppError classes
│   │   └── validators/         # Zod request validation schemas
│   └── tests/                  # Vitest + Supertest unit & integration tests
├── docs/
│   ├── architecture.md
│   ├── api-documentation.md
│   ├── database-schema.md
│   └── setup-guide.md
├── .env.example
└── package.json
```

---

## Quick Start (Local Development)

### 1. Install Dependencies

```bash
npm install
npm --prefix server install
npm --prefix client install
```

### 2. Configure Environment Variables

Copy `.env.example` to `server/.env`:

```bash
cp .env.example server/.env
```

See [docs/setup-guide.md](docs/setup-guide.md) for all environment variables, live OpenAI/Hindsight credentials, and local development fallback behavior.

### 3. Initialize & Seed Database

If you do not have an external PostgreSQL server installed locally, MemoryAI includes an embedded PostgreSQL-compatible PGlite socket server (`server/src/scripts/local-pg.ts`) for local development:

```bash
# Terminal 1: Start local PostgreSQL server on 127.0.0.1:5432
npm --prefix server run db:local

# Terminal 2: Generate Prisma client, push schema, and seed demo accounts
npm --prefix server run db:generate
npm --prefix server run db:push
npm --prefix server run db:seed
```

*(Or run `node server/node_modules/tsx/dist/cli.mjs server/src/scripts/db-init.ts` from `server/` to push and seed in one command.)*

### 4. Run Backend & Frontend

```bash
# Terminal 2: Start Express API (http://localhost:5000)
npm --prefix server run dev

# Terminal 3: Start Vite React Client (http://localhost:5173)
npm --prefix client run dev
```

### 5. Demo Accounts (Seeded)

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| Customer (Returning) | `alex.rivera@example.com` | `Customer@123456` | Pre-seeded with `ORD-1042` history + active delayed `ORD-1089` |
| Customer | `maya.patel@example.com` | `Customer@123456` | Isolated second customer account |
| Administrator | `admin@memoryai.dev` | `Admin@123456` | Full admin analytics, complaints, and memory inspection |

---

## Testing

```bash
npm --prefix server test
```

## Documentation

- [Architecture Overview](docs/architecture.md)
- [API Documentation](docs/api-documentation.md)
- [Database Schema](docs/database-schema.md)
- [Setup & Deployment Guide](docs/setup-guide.md)
