import type { Response, NextFunction } from 'express';
import {
  ConversationStatus,
  FeedbackRating,
  SolutionOutcome,
  UserRole,
} from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { createFeedbackSchema } from '../validators/schemas.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { buildCustomerBankId, hindsightService } from '../services/hindsight.service.js';

function mapRatingToOutcome(rating: FeedbackRating): SolutionOutcome {
  switch (rating) {
    case FeedbackRating.RESOLVED:
      return SolutionOutcome.SUCCESSFUL;
    case FeedbackRating.PARTIALLY_RESOLVED:
      return SolutionOutcome.PARTIAL;
    case FeedbackRating.UNRESOLVED:
      return SolutionOutcome.UNSUCCESSFUL;
  }
}

export async function submitFeedback(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = createFeedbackSchema.parse(req.body);
    const customerId = req.user!.id;

    const [conversation, solution] = await Promise.all([
      prisma.conversation.findUnique({ where: { id: data.conversationId } }),
      prisma.solution.findUnique({ where: { id: data.solutionId } }),
    ]);

    if (!conversation || !solution || solution.conversationId !== conversation.id) {
      throw new NotFoundError('Conversation or solution not found');
    }

    if (conversation.customerId !== customerId) {
      throw new ForbiddenError('You can only submit feedback for your own conversations');
    }

    const outcome = mapRatingToOutcome(data.rating);

    const feedback = await prisma.feedback.create({
      data: {
        customerId,
        conversationId: conversation.id,
        solutionId: solution.id,
        rating: data.rating,
        comment: data.comment,
        memorySynced: false,
      },
    });

    await prisma.solution.update({
      where: { id: solution.id },
      data: { outcome },
    });

    if (data.rating === FeedbackRating.RESOLVED) {
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { status: ConversationStatus.RESOLVED },
      });
      if (solution.complaintId) {
        await prisma.complaint.update({
          where: { id: solution.complaintId },
          data: {
            status: 'RESOLVED',
            resolutionNotes: data.comment || `Customer confirmed solution "${solution.title}" resolved the issue.`,
          },
        });
      }
    }

    // Retain the learning outcome in Hindsight long-term memory
    const profile = await prisma.customerProfile.findUnique({ where: { userId: customerId } });
    const bankId = profile?.hindsightBankId ?? buildCustomerBankId(customerId);

    const outcomeLabel = outcome.toLowerCase();
    const memoryText = `Feedback outcome for solution "${solution.title}" (strategy: ${solution.strategyType}): Outcome was ${outcome}. ${data.comment ? `Customer note: "${data.comment}".` : ''} ${
      outcome === SolutionOutcome.UNSUCCESSFUL
        ? 'Avoid repeating this ineffective approach for similar future complaints.'
        : outcome === SolutionOutcome.SUCCESSFUL
          ? 'This resolution strategy worked effectively for this customer.'
          : 'This solution partially helped but may need follow-up.'
    }`.trim();

    const retainRes = await hindsightService.retainMemory({
      customerId,
      bankId,
      content: memoryText,
      context: `Feedback ${feedback.id} on solution ${solution.id}`,
      tags: [
        `strategy:${solution.strategyType}`,
        `outcome:${outcomeLabel}`,
        'feedback_outcome',
      ],
      metadata: {
        solutionId: solution.id,
        strategy: solution.strategyType,
        outcome: outcomeLabel,
      },
      idempotencyKey: `feedback-${feedback.id}`,
    });

    const updatedFeedback = await prisma.feedback.update({
      where: { id: feedback.id },
      data: { memorySynced: retainRes.retained },
    });

    res.status(201).json({
      success: true,
      data: {
        feedback: updatedFeedback,
        outcome,
        memorySync: retainRes,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getFeedback(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const feedback = await prisma.feedback.findUnique({
      where: { id: String(req.params.id) },
      include: { solution: true, conversation: true },
    });

    if (!feedback) {
      throw new NotFoundError('Feedback record not found');
    }

    if (req.user!.role !== UserRole.ADMIN && feedback.customerId !== req.user!.id) {
      throw new ForbiddenError('Access denied');
    }

    res.json({ success: true, data: { feedback } });
  } catch (err) {
    next(err);
  }
}
