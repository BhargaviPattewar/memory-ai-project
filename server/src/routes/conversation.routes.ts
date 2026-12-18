import { Router } from 'express';
import {
  createConversation,
  getConversation,
  listConversations,
  sendMessage,
} from '../controllers/conversation.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/', createConversation);
router.get('/', listConversations);
router.get('/:id', getConversation);
router.post('/:id/messages', sendMessage);

export default router;
