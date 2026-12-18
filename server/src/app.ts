import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { apiLimiter } from './middleware/rateLimit.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { hindsightService } from './services/hindsight.service.js';
import { openaiService } from './services/openai.service.js';

import authRoutes from './routes/auth.routes.js';
import conversationRoutes from './routes/conversation.routes.js';
import complaintRoutes from './routes/complaint.routes.js';
import feedbackRoutes from './routes/feedback.routes.js';
import customerRoutes from './routes/customer.routes.js';
import adminRoutes from './routes/admin.routes.js';
import memoryRoutes from './routes/memory.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', apiLimiter);

  app.get('/api/health', async (_req, res) => {
    let dbConnected = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbConnected = true;
    } catch {
      dbConnected = false;
    }

    const [hindsightStatus, openaiStatus] = await Promise.all([
      hindsightService.getStatus(),
      Promise.resolve(openaiService.getStatus()),
    ]);

    res.json({
      success: true,
      data: {
        status: dbConnected ? 'healthy' : 'degraded',
        database: { connected: dbConnected },
        openai: openaiStatus,
        hindsight: {
          configured: hindsightStatus.configured,
          reachable: hindsightStatus.reachable,
          mode: hindsightStatus.mode,
        },
      },
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/conversations', conversationRoutes);
  app.use('/api/complaints', complaintRoutes);
  app.use('/api/feedback', feedbackRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/memory', memoryRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
