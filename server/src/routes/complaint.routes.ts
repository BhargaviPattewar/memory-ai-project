import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  createComplaint,
  getComplaint,
  listComplaints,
  updateComplaint,
} from '../controllers/complaint.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/', createComplaint);
router.get('/', listComplaints);
router.get('/:id', getComplaint);
router.patch('/:id', requireRole(UserRole.ADMIN), updateComplaint);

export default router;
