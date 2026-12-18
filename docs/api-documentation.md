# MemoryAI REST API Documentation

Base URL: `http://localhost:5000/api`

All authenticated routes require `Authorization: Bearer <accessToken>`.

## Health & System Status

- `GET /api/health` — Returns PostgreSQL connectivity, OpenAI mode (`live` | `mock`), and Hindsight mode (`live` | `fallback`).

## Authentication (`/api/auth`)

- `POST /api/auth/register` — Register customer (`name`, `email`, `password`, optional `phone`, `company`). Returns `{ user, accessToken }` and sets `httpOnly` refresh cookie.
- `POST /api/auth/login` — Authenticate (`email`, `password`, optional `expectedRole`).
- `POST /api/auth/refresh` — Rotate refresh token cookie and issue new access token.
- `POST /api/auth/logout` — Revoke refresh token and clear cookie.
- `POST /api/auth/forgot-password` — Issue password reset token.
- `POST /api/auth/reset-password` — Consume reset token and update bcrypt password hash.
- `GET /api/auth/me` — Get current authenticated user profile.

## Conversations & AI Support (`/api/conversations`)

- `POST /api/conversations` — Create conversation (and optionally send `initialMessage` through the full AI + Hindsight pipeline).
- `GET /api/conversations` — List authenticated customer's conversations.
- `GET /api/conversations/:id` — Fetch conversation transcript, solutions, and feedbacks (owner or admin only).
- `POST /api/conversations/:id/messages` — Send customer message; triggers query analysis, Hindsight recall, live order lookup, AI response, solution creation, and Hindsight retain.

## Complaints (`/api/complaints`)

- `POST /api/complaints` — Create formal complaint (optionally linked to `orderNumber` or `conversationId`).
- `GET /api/complaints` — List complaints (customer sees own; admin sees all).
- `GET /api/complaints/:id` — Get single complaint (owner or admin only).
- `PATCH /api/complaints/:id` — **Admin only**: Update `status`, `priority`, `assignedAdminId`, and `resolutionNotes`.

## Feedback (`/api/feedback`)

- `POST /api/feedback` — Submit feedback (`conversationId`, `solutionId`, `rating`: `RESOLVED` | `PARTIALLY_RESOLVED` | `UNRESOLVED`, optional `comment`). Updates solution outcome and retains observation in Hindsight.
- `GET /api/feedback/:id` — Fetch feedback entry (owner or admin only).

## Customer Profile & Privacy (`/api/customers`)

- `GET /api/customers/dashboard` — Customer overview stats, orders, recent conversations, and complaints.
- `GET /api/customers/orders` — Customer's verified orders.
- `GET /api/customers/profile` — Get customer profile.
- `PATCH /api/customers/profile` — Update name, phone, company, preferred contact, timezone.
- `DELETE /api/customers/data` — Delete customer's Hindsight memory bank and personal metadata.

## Memory Endpoints (`/api/memory`)

- `GET /api/memory/status` — Authenticated status check for Hindsight & OpenAI.
- `POST /api/memory/retain` — Retain memory (strictly scoped to caller unless Admin).
- `POST /api/memory/recall` — Recall memories (strictly scoped to caller unless Admin).
- `POST /api/memory/reflect` — Reflect over memories (strictly scoped to caller unless Admin).

## Admin Endpoints (`/api/admin` — Admin Role Required)

- `GET /api/admin/dashboard` — Live database metrics and recent activity feeds.
- `GET /api/admin/analytics` — Time-series and categorical chart datasets.
- `GET /api/admin/customers` — Searchable customer directory.
- `GET /api/admin/customers/:id` — Customer details, orders, conversations, and complaints.
- `PATCH /api/admin/customers/:id/status` — Activate or deactivate customer account.
- `GET /api/admin/customers/:id/memories` — Inspect customer's Hindsight memory units, reflection summary, and operation logs.
- `GET /api/admin/conversations` — List all conversations.
- `GET /api/admin/complaints` — List/filter all complaints.
- `GET /api/admin/categories` / `POST /api/admin/categories` / `PATCH /api/admin/categories/:id` — Manage complaint categories.
- `GET /api/admin/failures` — Inspect failed/fallback memory operations and security audit logs.
