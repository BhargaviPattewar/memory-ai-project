import { Router } from 'express';
import {
  memoryStatusEndpoint,
  recallMemoryEndpoint,
  reflectMemoryEndpoint,
  retainMemoryEndpoint,
} from '../controllers/memory.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/retain', retainMemoryEndpoint);
router.post('/recall', recallMemoryEndpoint);
router.post('/reflect', reflectMemoryEndpoint);
router.get('/status', memoryStatusEndpoint);

export default router;
