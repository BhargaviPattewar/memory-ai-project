import { Router } from 'express';
import {
  getCustomerDashboard,
  getCustomerOrders,
  getProfile,
  requestDataDeletion,
  updateProfile,
} from '../controllers/customer.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/profile', getProfile);
router.patch('/profile', updateProfile);
router.delete('/data', requestDataDeletion);
router.get('/orders', getCustomerOrders);
router.get('/dashboard', getCustomerDashboard);

export default router;
