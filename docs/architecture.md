# MemoryAI System Architecture

## High-Level Flow

```text
React Client (Vite + TanStack Query)
   │  HTTPS / JSON + JWT Bearer + HttpOnly Refresh Cookie
   ▼
Express REST API (Helmet, CORS, Rate Limiters, Zod Validation)
   ├── Auth & RBAC Middleware (JWT + Active User Check)
   ├── Conversation Orchestrator
   │     ├── 1. OpenAIService.analyzeCustomerQuery() -> Structured Intent JSON
   │     ├── 2. HindsightService.recallMemories(customerBankId) -> Past Issues & Outcomes
   │     ├── 3. Prisma Order Lookup -> Verified Live Order Data
   │     ├── 4. OpenAIService.generateSupportResponse() -> Grounded Reply + Solution Plan
   │     ├── 5. Verified Side Effects -> Order Escalation / Complaint Ticket
   │     └── 6. HindsightService.retainMemory(customerBankId) -> Idempotent Retain
   ├── Feedback Learning Loop
   │     ├── Updates Solution.outcome & Complaint/Conversation status in PostgreSQL
   │     └── Retains outcome observation in Hindsight for future sessions
   └── Admin Console APIs
         ├── Real-time aggregations over PostgreSQL tables
         ├── Customer Hindsight bank inspection & reflection
         └── AuditLog & MemoryOperationLog failure monitoring
```

## Hindsight Memory Isolation & Reliability

1. **Server-Side Bank Scoping**: Every customer has a unique `CustomerProfile.hindsightBankId` stored in PostgreSQL. Customers can never specify or override another customer's `bankId`.
2. **Official SDK Integration**: Uses `@vectorize-io/hindsight-client` (`HindsightClient` with `createBank`, `retain`, `recall`, `reflect`, `listMemories`, `deleteBank`, `getVersion`).
3. **Idempotent Retries & Graceful Degradation**:
   - Write operations accept an `idempotencyKey` recorded in `MemoryOperationLog` to prevent duplicate memories on retries.
   - Read operations (`recall`, `reflect`) retry transient capacity errors with backoff.
   - When `HINDSIGHT_API_URL` is unset and `ALLOW_DEV_MOCKS=true`, the service explicitly runs in `fallback` mode using `.hindsight-dev-store.json` and reports `mode: "fallback"` in `/api/memory/status` and `MemoryOperationLog`.
4. **Data Deletion**: `DELETE /api/customers/data` invokes `client.deleteBank(bankId)` and clears PII fields from `CustomerProfile` and cached memory snapshots from `Message`.
