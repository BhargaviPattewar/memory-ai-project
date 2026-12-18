import type { Response, NextFunction } from 'express';
import {
  ComplaintPriority,
  ComplaintStatus,
  ConversationStatus,
  MessageSender,
  Prisma,
} from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { createConversationSchema, sendMessageSchema } from '../validators/schemas.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { openaiService } from '../services/openai.service.js';
import { buildCustomerBankId, hindsightService } from '../services/hindsight.service.js';

async function resolveCustomerBank(userId: string): Promise<{ bankId: string; name: string }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      name: true,
      customerProfile: { select: { hindsightBankId: true } },
    },
  });
  if (!user) throw new NotFoundError('Customer account not found');
  if (user.customerProfile?.hindsightBankId) {
    return { bankId: user.customerProfile.hindsightBankId, name: user.name };
  }
  const bankId = buildCustomerBankId(userId);
  await prisma.customerProfile.upsert({
    where: { userId },
    update: {},
    create: { userId, hindsightBankId: bankId },
  });
  return { bankId, name: user.name };
}

function mapUrgencyToPriority(urgency: string): ComplaintPriority {
  switch (urgency) {
    case 'critical':
      return ComplaintPriority.CRITICAL;
    case 'high':
      return ComplaintPriority.HIGH;
    case 'low':
      return ComplaintPriority.LOW;
    default:
      return ComplaintPriority.MEDIUM;
  }
}

async function processCustomerTurn(params: {
  conversationId: string;
  customerId: string;
  content: string;
}) {
  const { bankId, name: customerName } = await resolveCustomerBank(params.customerId);

  // 1. Understand query via OpenAI structured output
  const { analysis, mode: analysisMode } = await openaiService.analyzeCustomerQuery(params.content);

  // 2. Persist customer message
  const customerMessage = await prisma.message.create({
    data: {
      conversationId: params.conversationId,
      sender: MessageSender.CUSTOMER,
      content: params.content,
      intentData: analysis as unknown as Prisma.InputJsonValue,
      aiMode: analysisMode,
    },
  });

  // 3. Recall long-term memories from Hindsight (isolated per customer bankId)
  const recallResult = await hindsightService.recallMemories({
    customerId: params.customerId,
    bankId,
    query: `${params.content} ${analysis.category} ${analysis.intent}`,
    tags: [`category:${analysis.category}`],
    limit: 6,
  });

  // 4. Query verified live orders and recent messages from PostgreSQL
  const [orders, recentMessages] = await Promise.all([
    prisma.order.findMany({
      where: { customerId: params.customerId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.message.findMany({
      where: { conversationId: params.conversationId },
      orderBy: { createdAt: 'asc' },
      take: 12,
      select: { sender: true, content: true },
    }),
  ]);

  // 5. Generate personalized response grounded in memories + live orders
  const { plan, mode: responseMode } = await openaiService.generateSupportResponse({
    customerName,
    message: params.content,
    analysis,
    memories: recallResult.memories,
    orders,
    recentMessages,
  });

  // 6. Execute verified backend side-effects (order escalation / complaint creation)
  let escalatedOrder = null;
  if (plan.escalateOrderNumber) {
    const order = orders.find(
      (o) => o.orderNumber.toUpperCase() === plan.escalateOrderNumber!.toUpperCase()
    );
    if (order) {
      escalatedOrder = await prisma.order.update({
        where: { id: order.id },
        data: {
          escalatedToTeam: true,
          status: 'ESCALATED_TO_DELIVERY_TEAM',
        },
      });
    }
  }

  let complaint = await prisma.complaint.findFirst({
    where: { conversationId: params.conversationId, customerId: params.customerId },
  });

  if (plan.shouldCreateComplaint && !complaint) {
    const category = await prisma.complaintCategory.findFirst({
      where: { slug: analysis.category },
    });
    const matchedOrder =
      escalatedOrder ??
      orders.find(
        (o) =>
          analysis.entities.orderId &&
          o.orderNumber.toUpperCase() === analysis.entities.orderId.toUpperCase()
      ) ??
      orders.find((o) => o.isDelayed);

    complaint = await prisma.complaint.create({
      data: {
        customerId: params.customerId,
        conversationId: params.conversationId,
        categoryId: category?.id,
        categoryName: category?.name ?? analysis.category,
        orderId: matchedOrder?.id,
        subject: plan.complaintSubject ?? analysis.summary,
        description: params.content,
        priority: mapUrgencyToPriority(analysis.urgency),
        status: escalatedOrder ? ComplaintStatus.ESCALATED : ComplaintStatus.IN_PROGRESS,
      },
    });
  } else if (complaint && escalatedOrder) {
    complaint = await prisma.complaint.update({
      where: { id: complaint.id },
      data: { status: ComplaintStatus.ESCALATED },
    });
  }

  // 7. Persist AI response message
  const aiMessage = await prisma.message.create({
    data: {
      conversationId: params.conversationId,
      sender: MessageSender.AI,
      content: plan.reply,
      retrievedMemories: recallResult.memories as unknown as Prisma.InputJsonValue,
      aiMode: responseMode,
    },
  });

  // 8. Persist Solution record so customer can provide feedback on it
  const solution = await prisma.solution.create({
    data: {
      conversationId: params.conversationId,
      messageId: aiMessage.id,
      complaintId: complaint?.id,
      title: plan.proposedSolution.title,
      description: plan.proposedSolution.description,
      strategyType: plan.proposedSolution.strategyType,
    },
  });

  // 9. Update conversation timestamp & status
  const updatedConversation = await prisma.conversation.update({
    where: { id: params.conversationId },
    data: {
      lastMessageAt: new Date(),
      status: escalatedOrder ? ConversationStatus.ESCALATED : ConversationStatus.ACTIVE,
      title:
        recentMessages.length <= 1 && plan.complaintSubject
          ? plan.complaintSubject.slice(0, 120)
          : undefined,
    },
  });

  // 10. Retain conversation interaction in Hindsight (strictly scoped to customer's bankId)
  const retainContent = `Customer reported (${analysis.category}, ${analysis.urgency} urgency): "${params.content}". AI offered solution "${plan.proposedSolution.title}" (${plan.proposedSolution.strategyType}).`;
  const retainResult = await hindsightService.retainMemory({
    customerId: params.customerId,
    bankId,
    content: retainContent,
    context: `Conversation ${params.conversationId}`,
    tags: [
      `category:${analysis.category}`,
      `intent:${analysis.intent}`,
      `strategy:${plan.proposedSolution.strategyType}`,
      ...(analysis.entities.orderId ? [`order:${analysis.entities.orderId}`] : []),
    ],
    metadata: {
      conversationId: params.conversationId,
      category: analysis.category,
      strategy: plan.proposedSolution.strategyType,
    },
    idempotencyKey: `retain-msg-${customerMessage.id}`,
  });

  return {
    conversation: updatedConversation,
    customerMessage,
    aiMessage: {
      ...aiMessage,
      solutions: [solution],
    },
    solution,
    analysis,
    recall: {
      memories: recallResult.memories,
      mode: recallResult.mode,
      degraded: recallResult.degraded,
    },
    memoryRetained: retainResult,
    complaint,
  };
}

export async function createConversation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = createConversationSchema.parse(req.body ?? {});
    const customerId = req.user!.id;

    const conversation = await prisma.conversation.create({
      data: {
        customerId,
        title: data.title ?? 'New Support Conversation',
        status: ConversationStatus.ACTIVE,
      },
    });

    if (data.initialMessage) {
      const turn = await processCustomerTurn({
        conversationId: conversation.id,
        customerId,
        content: data.initialMessage,
      });

      res.status(201).json({
        success: true,
        data: turn,
      });
      return;
    }

    res.status(201).json({
      success: true,
      data: { conversation },
    });
  } catch (err) {
    next(err);
  }
}

export async function listConversations(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversations = await prisma.conversation.findMany({
      where: { customerId: req.user!.id },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        _count: {
          select: { messages: true, complaints: true },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { content: true, sender: true, createdAt: true },
        },
      },
    });

    res.json({ success: true, data: { conversations } });
  } catch (err) {
    next(err);
  }
}

export async function getConversation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = String(req.params.id);
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          include: {
            solutions: {
              include: { feedbacks: true },
            },
          },
        },
        complaints: true,
      },
    });

    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    if (req.user!.role !== 'ADMIN' && conversation.customerId !== req.user!.id) {
      throw new ForbiddenError('You do not have access to this conversation');
    }

    res.json({ success: true, data: { conversation } });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = String(req.params.id);
    const { content } = sendMessageSchema.parse(req.body);

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    if (conversation.customerId !== req.user!.id) {
      throw new ForbiddenError('You cannot post to another customer’s conversation');
    }

    const turn = await processCustomerTurn({
      conversationId,
      customerId: req.user!.id,
      content,
    });

    res.status(201).json({
      success: true,
      data: turn,
    });
  } catch (err) {
    next(err);
  }
}
