import { Router } from 'express';
import { getFeedback, submitFeedback } from '../controllers/feedback.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/', submitFeedback);
router.get('/:id', getFeedback);

export default router;
