import type { Response, NextFunction } from 'express';
import {
  ComplaintStatus,
  MemoryOperationStatus,
  SolutionOutcome,
  UserRole,
} from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { createCategorySchema, updateCategorySchema } from '../validators/schemas.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { buildCustomerBankId, hindsightService } from '../services/hindsight.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function getAdminDashboard(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [
      totalCustomers,
      totalConversations,
      totalComplaints,
      openComplaints,
      resolvedComplaints,
      successfulResolutions,
      failedResolutions,
      recentRegistrations,
      recentComplaints,
      recentConversations,
      recentlyResolved,
      failedMemoryOps,
    ] = await Promise.all([
      prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
      prisma.conversation.count(),
      prisma.complaint.count(),
      prisma.complaint.count({
        where: { status: { in: [ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS, ComplaintStatus.ESCALATED] } },
      }),
      prisma.complaint.count({
        where: { status: { in: [ComplaintStatus.RESOLVED, ComplaintStatus.CLOSED] } },
      }),
      prisma.solution.count({ where: { outcome: SolutionOutcome.SUCCESSFUL } }),
      prisma.solution.count({ where: { outcome: SolutionOutcome.UNSUCCESSFUL } }),
      prisma.user.findMany({
        where: { role: UserRole.CUSTOMER },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, name: true, email: true, isActive: true, createdAt: true },
      }),
      prisma.complaint.findMany({
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: { customer: { select: { id: true, name: true, email: true } } },
      }),
      prisma.conversation.findMany({
        orderBy: { lastMessageAt: 'desc' },
        take: 6,
        include: {
          customer: { select: { id: true, name: true, email: true } },
          _count: { select: { messages: true } },
        },
      }),
      prisma.complaint.findMany({
        where: { status: ComplaintStatus.RESOLVED },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        include: { customer: { select: { id: true, name: true, email: true } } },
      }),
      prisma.memoryOperationLog.count({ where: { status: MemoryOperationStatus.FAILED } }),
    ]);

    res.json({
      success: true,
      data: {
        stats: {
          totalCustomers,
          totalConversations,
          totalComplaints,
          openComplaints,
          resolvedComplaints,
          successfulResolutions,
          failedResolutions,
          failedMemoryOps,
        },
        recentActivity: {
          recentRegistrations,
          recentComplaints,
          recentConversations,
          recentlyResolved,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getAdminAnalytics(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [conversations, complaints, solutions, feedbacks, memoryLogs] = await Promise.all([
      prisma.conversation.findMany({ select: { createdAt: true, status: true } }),
      prisma.complaint.findMany({ select: { createdAt: true, categoryName: true, status: true } }),
      prisma.solution.findMany({ select: { outcome: true, strategyType: true } }),
      prisma.feedback.findMany({ select: { rating: true, createdAt: true } }),
      prisma.memoryOperationLog.findMany({
        select: { operation: true, status: true, mode: true, latencyMs: true },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    ]);

    // Daily conversation volume (last 14 days from real records)
    const dailyMap = new Map<string, number>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      dailyMap.set(d, 0);
    }
    for (const c of conversations) {
      const key = c.createdAt.toISOString().slice(0, 10);
      if (dailyMap.has(key)) {
        dailyMap.set(key, (dailyMap.get(key) ?? 0) + 1);
      }
    }
    const dailyConversationVolume = Array.from(dailyMap.entries()).map(([date, count]) => ({
      date,
      conversations: count,
    }));

    // Complaint category distribution
    const catMap = new Map<string, number>();
    for (const comp of complaints) {
      catMap.set(comp.categoryName, (catMap.get(comp.categoryName) ?? 0) + 1);
    }
    const categoryDistribution = Array.from(catMap.entries()).map(([category, count]) => ({
      category,
      count,
    }));

    // Resolution outcomes
    const outcomeCounts = {
      SUCCESSFUL: 0,
      PARTIAL: 0,
      UNSUCCESSFUL: 0,
      PENDING: 0,
    };
    for (const s of solutions) {
      outcomeCounts[s.outcome] += 1;
    }
    const resolutionComparison = [
      { outcome: 'Successful', count: outcomeCounts.SUCCESSFUL },
      { outcome: 'Partial', count: outcomeCounts.PARTIAL },
      { outcome: 'Unsuccessful', count: outcomeCounts.UNSUCCESSFUL },
      { outcome: 'Pending', count: outcomeCounts.PENDING },
    ];

    // Customer satisfaction breakdown
    const satMap = new Map<string, { date: string; resolved: number; partial: number; unresolved: number }>();
    for (const fb of feedbacks) {
      const date = fb.createdAt.toISOString().slice(0, 10);
      const entry = satMap.get(date) ?? { date, resolved: 0, partial: 0, unresolved: 0 };
      if (fb.rating === 'RESOLVED') entry.resolved += 1;
      else if (fb.rating === 'PARTIALLY_RESOLVED') entry.partial += 1;
      else entry.unresolved += 1;
      satMap.set(date, entry);
    }
    const satisfactionTrends = Array.from(satMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    // Monthly complaint trends
    const monthMap = new Map<string, number>();
    for (const comp of complaints) {
      const month = comp.createdAt.toISOString().slice(0, 7);
      monthMap.set(month, (monthMap.get(month) ?? 0) + 1);
    }
    const monthlyComplaintTrends = Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, complaintsCount]) => ({ month, complaints: complaintsCount }));

    res.json({
      success: true,
      data: {
        dailyConversationVolume,
        categoryDistribution,
        resolutionComparison,
        satisfactionTrends,
        monthlyComplaintTrends,
        memoryMetrics: {
          totalOperations: memoryLogs.length,
          liveCount: memoryLogs.filter((m) => m.mode === 'live').length,
          fallbackCount: memoryLogs.filter((m) => m.mode === 'fallback').length,
          failedCount: memoryLogs.filter((m) => m.status === 'FAILED').length,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listAdminCustomers(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const customers = await prisma.user.findMany({
      where: {
        role: UserRole.CUSTOMER,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        name: true,
        isActive: true,
        createdAt: true,
        customerProfile: true,
        _count: {
          select: { conversations: true, complaints: true, orders: true, feedbacks: true },
        },
      },
    });

    res.json({ success: true, data: { customers } });
  } catch (err) {
    next(err);
  }
}

export async function getAdminCustomerDetail(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const customer = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        customerProfile: true,
        orders: { orderBy: { createdAt: 'desc' } },
        conversations: {
          orderBy: { lastMessageAt: 'desc' },
          include: { _count: { select: { messages: true } } },
        },
        complaints: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!customer) throw new NotFoundError('Customer not found');

    res.json({ success: true, data: { customer } });
  } catch (err) {
    next(err);
  }
}

export async function toggleCustomerActive(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id);
    const isActive = Boolean(req.body?.isActive);

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing || existing.role === UserRole.ADMIN) {
      throw new NotFoundError('Customer account not found');
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { isActive },
      select: { id: true, email: true, name: true, isActive: true },
    });

    if (!isActive) {
      await prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: isActive ? 'CUSTOMER_ACTIVATED' : 'CUSTOMER_DEACTIVATED',
      targetType: 'User',
      targetId: id,
      ipAddress: req.ip,
    });

    res.json({ success: true, data: { customer: updated } });
  } catch (err) {
    next(err);
  }
}

export async function listAdminConversations(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversations = await prisma.conversation.findMany({
      orderBy: { lastMessageAt: 'desc' },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        _count: { select: { messages: true, complaints: true } },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { content: true, sender: true, aiMode: true, createdAt: true },
        },
      },
    });

    res.json({ success: true, data: { conversations } });
  } catch (err) {
    next(err);
  }
}

export async function listAdminComplaints(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const complaints = await prisma.complaint.findMany({
      where: status ? { status: status as ComplaintStatus } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        assignedAdmin: { select: { id: true, name: true, email: true } },
        order: true,
      },
    });

    res.json({ success: true, data: { complaints } });
  } catch (err) {
    next(err);
  }
}

export async function getAdminCustomerMemories(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const customerId = String(req.params.id);
    const customer = await prisma.user.findUnique({
      where: { id: customerId },
      include: { customerProfile: true },
    });

    if (!customer) throw new NotFoundError('Customer not found');

    const bankId = customer.customerProfile?.hindsightBankId ?? buildCustomerBankId(customer.id);
    const [memoriesResult, reflection, recentLogs] = await Promise.all([
      hindsightService.listCustomerMemories({ customerId, bankId, limit: 30 }),
      hindsightService.reflectOnCustomer({
        customerId,
        bankId,
        query: 'Summarize recurring issues, preferences, and what solutions worked or failed.',
      }),
      prisma.memoryOperationLog.findMany({
        where: { customerId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_INSPECTED_MEMORIES',
      targetType: 'User',
      targetId: customerId,
      details: { bankId, mode: memoriesResult.mode },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      data: {
        customer: { id: customer.id, name: customer.name, email: customer.email },
        bankId,
        mode: memoriesResult.mode,
        memories: memoriesResult.items,
        reflection: reflection.text,
        operationLogs: recentLogs,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listCategories(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const categories = await prisma.complaintCategory.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { complaints: true } } },
    });
    res.json({ success: true, data: { categories } });
  } catch (err) {
    next(err);
  }
}

export async function createCategory(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = createCategorySchema.parse(req.body);
    const slug = data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    const existing = await prisma.complaintCategory.findFirst({
      where: { OR: [{ name: data.name }, { slug }] },
    });
    if (existing) throw new ConflictError('Category already exists');

    const category = await prisma.complaintCategory.create({
      data: { name: data.name, slug, description: data.description },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'CATEGORY_CREATED',
      targetType: 'ComplaintCategory',
      targetId: category.id,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: { category } });
  } catch (err) {
    next(err);
  }
}

export async function updateCategory(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = updateCategorySchema.parse(req.body);
    const id = String(req.params.id);

    const category = await prisma.complaintCategory.update({
      where: { id },
      data,
    });

    res.json({ success: true, data: { category } });
  } catch (err) {
    next(err);
  }
}

export async function listFailedOperations(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [memoryFailures, auditLogs] = await Promise.all([
      prisma.memoryOperationLog.findMany({
        where: { status: { in: [MemoryOperationStatus.FAILED, MemoryOperationStatus.FALLBACK] } },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { customer: { select: { id: true, name: true, email: true } } },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: { actor: { select: { id: true, name: true, email: true } } },
      }),
    ]);

    res.json({
      success: true,
      data: {
        memoryOperations: memoryFailures,
        auditLogs,
      },
    });
  } catch (err) {
    next(err);
  }
}
