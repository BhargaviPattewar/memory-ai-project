import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';

export interface AuditEntryInput {
  actorId?: string;
  actorRole?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export async function recordAuditLog(input: AuditEntryInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        details: input.details as Prisma.InputJsonValue | undefined,
        ipAddress: input.ipAddress,
      },
    });
  } catch (error) {
    // Audit log failures should not crash business requests, but must be logged
    console.error('[AuditLog] Failed to persist audit entry:', error);
  }
}
