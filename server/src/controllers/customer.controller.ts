import type { Response, NextFunction } from 'express';
import { prisma } from '../config/prisma.js';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { updateProfileSchema } from '../validators/schemas.js';
import { NotFoundError } from '../utils/errors.js';
import { buildCustomerBankId, hindsightService } from '../services/hindsight.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function getProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        customerProfile: true,
      },
    });
    if (!user) throw new NotFoundError('Profile not found');

    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = updateProfileSchema.parse(req.body);
    const userId = req.user!.id;

    if (data.name) {
      await prisma.user.update({
        where: { id: userId },
        data: { name: data.name },
      });
    }

    const bankId = req.user!.hindsightBankId ?? buildCustomerBankId(userId);

    const profile = await prisma.customerProfile.upsert({
      where: { userId },
      update: {
        phone: data.phone,
        company: data.company,
        preferredContact: data.preferredContact,
        timezone: data.timezone,
      },
      create: {
        userId,
        phone: data.phone ?? null,
        company: data.company ?? null,
        preferredContact: data.preferredContact ?? 'email',
        timezone: data.timezone ?? 'UTC',
        hindsightBankId: bankId,
      },
    });

    if (data.preferredContact || data.timezone) {
      await hindsightService.retainMemory({
        customerId: userId,
        bankId: profile.hindsightBankId,
        content: `Customer updated preferences: preferred contact channel is ${profile.preferredContact}, timezone is ${profile.timezone}.`,
        context: 'Profile preference update',
        tags: ['preference', 'profile'],
        idempotencyKey: `profile-pref-${userId}-${profile.preferredContact}-${profile.timezone}`,
      });
    }

    const updatedUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        customerProfile: true,
      },
    });

    res.json({ success: true, data: { user: updatedUser } });
  } catch (err) {
    next(err);
  }
}

export async function requestDataDeletion(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const profile = await prisma.customerProfile.findUnique({ where: { userId } });
    const bankId = profile?.hindsightBankId ?? buildCustomerBankId(userId);

    // 1. Delete Hindsight long-term memory bank
    const memoryDeleteResult = await hindsightService.deleteCustomerBank({
      customerId: userId,
      bankId,
    });

    // 2. Scrub stored retrievedMemories / PII snapshots in messages and mark deletion timestamp
    await prisma.$transaction([
      prisma.customerProfile.upsert({
        where: { userId },
        update: {
          phone: null,
          company: null,
          dataDeletionRequestedAt: new Date(),
        },
        create: {
          userId,
          hindsightBankId: bankId,
          dataDeletionRequestedAt: new Date(),
        },
      }),
      prisma.message.updateMany({
        where: { conversation: { customerId: userId } },
        data: { retrievedMemories: [] },
      }),
    ]);

    await recordAuditLog({
      actorId: userId,
      actorRole: req.user!.role,
      action: 'CUSTOMER_DATA_DELETION',
      targetType: 'CustomerProfile',
      targetId: userId,
      details: { hindsightDeleted: memoryDeleteResult.deleted, mode: memoryDeleteResult.mode },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      data: {
        message: 'Your long-term AI memories and personal profile details have been deleted.',
        memoryDeletion: memoryDeleteResult,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getCustomerOrders(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const orders = await prisma.order.findMany({
      where: { customerId: req.user!.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: { orders } });
  } catch (err) {
    next(err);
  }
}

export async function getCustomerDashboard(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const customerId = req.user!.id;

    const [
      conversationsCount,
      complaintsCount,
      openComplaintsCount,
      resolvedComplaintsCount,
      orders,
      recentConversations,
      recentComplaints,
    ] = await Promise.all([
      prisma.conversation.count({ where: { customerId } }),
      prisma.complaint.count({ where: { customerId } }),
      prisma.complaint.count({
        where: { customerId, status: { in: ['OPEN', 'IN_PROGRESS', 'ESCALATED'] } },
      }),
      prisma.complaint.count({
        where: { customerId, status: { in: ['RESOLVED', 'CLOSED'] } },
      }),
      prisma.order.findMany({
        where: { customerId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      prisma.conversation.findMany({
        where: { customerId },
        orderBy: { lastMessageAt: 'desc' },
        take: 5,
        include: { _count: { select: { messages: true } } },
      }),
      prisma.complaint.findMany({
        where: { customerId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    res.json({
      success: true,
      data: {
        stats: {
          conversationsCount,
          complaintsCount,
          openComplaintsCount,
          resolvedComplaintsCount,
          ordersCount: orders.length,
        },
        orders,
        recentConversations,
        recentComplaints,
      },
    });
  } catch (err) {
    next(err);
  }
}
