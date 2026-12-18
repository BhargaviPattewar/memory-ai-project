import type { Response, NextFunction } from 'express';
import { ComplaintStatus, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { createComplaintSchema, updateComplaintSchema } from '../validators/schemas.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { buildCustomerBankId, hindsightService } from '../services/hindsight.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function createComplaint(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = createComplaintSchema.parse(req.body);
    const customerId = req.user!.id;

    if (data.conversationId) {
      const conv = await prisma.conversation.findUnique({ where: { id: data.conversationId } });
      if (!conv || conv.customerId !== customerId) {
        throw new ForbiddenError('Invalid conversation reference');
      }
    }

    let orderId: string | undefined;
    if (data.orderNumber) {
      const order = await prisma.order.findFirst({
        where: { orderNumber: data.orderNumber.toUpperCase(), customerId },
      });
      if (order) orderId = order.id;
    }

    const category = await prisma.complaintCategory.findFirst({
      where: {
        OR: [
          { name: { equals: data.categoryName, mode: 'insensitive' } },
          { slug: { equals: data.categoryName, mode: 'insensitive' } },
        ],
      },
    });

    const complaint = await prisma.complaint.create({
      data: {
        customerId,
        conversationId: data.conversationId,
        categoryId: category?.id,
        categoryName: category?.name ?? data.categoryName,
        orderId,
        subject: data.subject,
        description: data.description,
        priority: data.priority,
        status: ComplaintStatus.OPEN,
      },
      include: { order: true },
    });

    // Retain complaint in customer's Hindsight bank
    const profile = await prisma.customerProfile.findUnique({ where: { userId: customerId } });
    const bankId = profile?.hindsightBankId ?? buildCustomerBankId(customerId);
    await hindsightService.retainMemory({
      customerId,
      bankId,
      content: `Customer submitted formal complaint (${complaint.categoryName}, ${complaint.priority} priority): "${complaint.subject}" — ${complaint.description}`,
      context: `Complaint ${complaint.id}`,
      tags: [`category:${complaint.categoryName}`, 'complaint'],
      metadata: { complaintId: complaint.id, priority: complaint.priority },
      idempotencyKey: `complaint-create-${complaint.id}`,
    });

    res.status(201).json({ success: true, data: { complaint } });
  } catch (err) {
    next(err);
  }
}

export async function listComplaints(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const isAdmin = req.user!.role === UserRole.ADMIN;
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : undefined;

    const complaints = await prisma.complaint.findMany({
      where: {
        ...(isAdmin ? {} : { customerId: req.user!.id }),
        ...(statusFilter ? { status: statusFilter as ComplaintStatus } : {}),
      },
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

export async function getComplaint(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const complaint = await prisma.complaint.findUnique({
      where: { id: String(req.params.id) },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        assignedAdmin: { select: { id: true, name: true, email: true } },
        order: true,
        solutions: { include: { feedbacks: true } },
      },
    });

    if (!complaint) {
      throw new NotFoundError('Complaint not found');
    }

    if (req.user!.role !== UserRole.ADMIN && complaint.customerId !== req.user!.id) {
      throw new ForbiddenError('You do not have access to this complaint');
    }

    res.json({ success: true, data: { complaint } });
  } catch (err) {
    next(err);
  }
}

export async function updateComplaint(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.user!.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Only administrators can update complaint statuses');
    }

    const data = updateComplaintSchema.parse(req.body);
    const complaintId = String(req.params.id);

    const existing = await prisma.complaint.findUnique({ where: { id: complaintId } });
    if (!existing) {
      throw new NotFoundError('Complaint not found');
    }

    const updated = await prisma.complaint.update({
      where: { id: complaintId },
      data: {
        status: data.status,
        priority: data.priority,
        assignedAdminId: data.assignedAdminId === undefined ? req.user!.id : data.assignedAdminId,
        resolutionNotes: data.resolutionNotes,
      },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        assignedAdmin: { select: { id: true, name: true, email: true } },
        order: true,
      },
    });

    if (data.status === ComplaintStatus.RESOLVED && data.resolutionNotes) {
      const profile = await prisma.customerProfile.findUnique({
        where: { userId: existing.customerId },
      });
      const bankId = profile?.hindsightBankId ?? buildCustomerBankId(existing.customerId);
      await hindsightService.retainMemory({
        customerId: existing.customerId,
        bankId,
        content: `Complaint "${existing.subject}" resolved by support admin. Resolution notes: ${data.resolutionNotes}`,
        context: `Admin resolution for complaint ${existing.id}`,
        tags: [`category:${existing.categoryName}`, 'outcome:successful'],
        metadata: { complaintId: existing.id, outcome: 'successful' },
        idempotencyKey: `complaint-resolved-${existing.id}-${data.resolutionNotes.slice(0, 24)}`,
      });
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'COMPLAINT_UPDATED',
      targetType: 'Complaint',
      targetId: updated.id,
      details: { status: updated.status, priority: updated.priority },
      ipAddress: req.ip,
    });

    res.json({ success: true, data: { complaint: updated } });
  } catch (err) {
    next(err);
  }
}
