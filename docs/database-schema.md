# MemoryAI Database Schema (PostgreSQL + Prisma)

Defined in [server/prisma/schema.prisma](../server/prisma/schema.prisma).

## Core Models

1. **User**: Stores credentials (`email`, `passwordHash`), `name`, `role` (`CUSTOMER` | `ADMIN`), `isActive`, and password reset fields.
2. **RefreshToken**: Hashed JWT refresh tokens (`tokenHash`), expiration, and `revokedAt` for secure rotation and logout.
3. **CustomerProfile**: One-to-one with `User`, storing contact preferences, timezone, `hindsightBankId` (unique per customer), and `dataDeletionRequestedAt`.
4. **Order**: Ground-truth customer order records (`orderNumber`, `itemSummary`, `status`, `carrier`, `trackingNumber`, `isDelayed`, `escalatedToTeam`) used to ground AI responses without hallucination.
5. **Conversation**: Customer support session (`customerId`, `title`, `status`, `lastMessageAt`).
6. **Message**: Individual turns (`sender`, `content`, `intentData` JSON, `retrievedMemories` JSON, `aiMode`).
7. **ComplaintCategory**: Admin-managed complaint taxonomy (`name`, `slug`, `isActive`).
8. **Complaint**: Formal ticket (`customerId`, `conversationId`, `categoryId`, `orderId`, `subject`, `description`, `priority`, `status`, `assignedAdminId`, `resolutionNotes`).
9. **Solution**: AI-proposed resolution attached to a message/complaint (`title`, `description`, `strategyType`, `outcome`).
10. **Feedback**: Customer resolution rating (`RESOLVED`, `PARTIALLY_RESOLVED`, `UNRESOLVED`), `comment`, and `memorySynced` flag.
11. **MemoryOperationLog**: Synchronization status, latency, mode (`live` | `fallback`), `idempotencyKey`, and errors for every Hindsight operation.
12. **AuditLog**: Immutable security/admin action log (`actorId`, `action`, `targetType`, `targetId`, `details`, `ipAddress`).
