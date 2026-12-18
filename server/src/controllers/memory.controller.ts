import type { Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { memoryRecallSchema, memoryRetainSchema } from '../validators/schemas.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { buildCustomerBankId, hindsightService } from '../services/hindsight.service.js';
import { openaiService } from '../services/openai.service.js';

async function resolveScopedCustomer(req: AuthenticatedRequest, requestedCustomerId?: string) {
  if (
    requestedCustomerId &&
    requestedCustomerId !== req.user!.id &&
    req.user!.role !== UserRole.ADMIN
  ) {
    throw new ForbiddenError('Customers cannot access or modify another customer’s memory bank');
  }

  const targetCustomerId =
    req.user!.role === UserRole.ADMIN && requestedCustomerId
      ? requestedCustomerId
      : req.user!.id;

  const user = await prisma.user.findUnique({
    where: { id: targetCustomerId },
    include: { customerProfile: true },
  });

  if (!user) throw new NotFoundError('Target customer not found');

  const bankId = user.customerProfile?.hindsightBankId ?? buildCustomerBankId(user.id);
  return { customerId: user.id, bankId };
}

export async function retainMemoryEndpoint(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = memoryRetainSchema.parse(req.body);
    const { customerId, bankId } = await resolveScopedCustomer(req, data.customerId);

    const result = await hindsightService.retainMemory({
      customerId,
      bankId,
      content: data.content,
      context: data.context,
      tags: data.tags,
      idempotencyKey: data.idempotencyKey,
    });

    res.status(result.retained ? 201 : 503).json({
      success: result.retained,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function recallMemoryEndpoint(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = memoryRecallSchema.parse(req.body);
    const { customerId, bankId } = await resolveScopedCustomer(req, data.customerId);

    const result = await hindsightService.recallMemories({
      customerId,
      bankId,
      query: data.query,
      limit: data.limit,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function reflectMemoryEndpoint(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = memoryRecallSchema.parse(req.body);
    const { customerId, bankId } = await resolveScopedCustomer(req, data.customerId);

    const result = await hindsightService.reflectOnCustomer({
      customerId,
      bankId,
      query: data.query,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function memoryStatusEndpoint(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [hindsightStatus, openaiStatus] = await Promise.all([
      hindsightService.getStatus(),
      Promise.resolve(openaiService.getStatus()),
    ]);

    const isAdmin = req.user?.role === UserRole.ADMIN;

    res.json({
      success: true,
      data: {
        hindsight: {
          configured: hindsightStatus.configured,
          reachable: hindsightStatus.reachable,
          mode: hindsightStatus.mode,
          ...(isAdmin && hindsightStatus.apiVersion ? { apiVersion: hindsightStatus.apiVersion } : {}),
        },
        openai: openaiStatus,
      },
    });
  } catch (err) {
    next(err);
  }
}
