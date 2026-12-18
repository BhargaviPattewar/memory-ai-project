import { z } from 'zod';
import { ComplaintPriority, ComplaintStatus, FeedbackRating } from '@prisma/client';

export const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long')
    .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  phone: z.string().trim().max(30).optional(),
  company: z.string().trim().max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Invalid reset token'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  company: z.string().trim().max(100).nullable().optional(),
  preferredContact: z.enum(['email', 'chat', 'phone']).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
});

export const createConversationSchema = z.object({
  title: z.string().trim().min(2).max(150).optional(),
  initialMessage: z.string().trim().min(1).max(4000).optional(),
});

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty').max(4000),
});

export const createComplaintSchema = z.object({
  subject: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(4000),
  categoryName: z.string().trim().min(2).max(100).default('Delivery & Shipping'),
  priority: z.nativeEnum(ComplaintPriority).default(ComplaintPriority.MEDIUM),
  conversationId: z.string().optional(),
  orderNumber: z.string().trim().optional(),
});

export const updateComplaintSchema = z.object({
  status: z.nativeEnum(ComplaintStatus).optional(),
  priority: z.nativeEnum(ComplaintPriority).optional(),
  assignedAdminId: z.string().nullable().optional(),
  resolutionNotes: z.string().trim().max(2000).nullable().optional(),
});

export const createFeedbackSchema = z.object({
  conversationId: z.string().min(1),
  solutionId: z.string().min(1),
  rating: z.nativeEnum(FeedbackRating),
  comment: z.string().trim().max(1000).optional(),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const memoryRetainSchema = z.object({
  customerId: z.string().optional(),
  content: z.string().trim().min(3).max(4000),
  context: z.string().trim().max(500).optional(),
  tags: z.array(z.string().trim().max(64)).max(10).optional(),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const memoryRecallSchema = z.object({
  customerId: z.string().optional(),
  query: z.string().trim().min(1).max(1000),
  limit: z.coerce.number().int().min(1).max(25).optional(),
});
