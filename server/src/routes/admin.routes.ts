import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  createCategory,
  getAdminAnalytics,
  getAdminCustomerDetail,
  getAdminCustomerMemories,
  getAdminDashboard,
  listAdminComplaints,
  listAdminConversations,
  listAdminCustomers,
  listCategories,
  listFailedOperations,
  toggleCustomerActive,
  updateCategory,
} from '../controllers/admin.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth, requireRole(UserRole.ADMIN));

router.get('/dashboard', getAdminDashboard);
router.get('/analytics', getAdminAnalytics);
router.get('/customers', listAdminCustomers);
router.get('/customers/:id', getAdminCustomerDetail);
router.patch('/customers/:id/status', toggleCustomerActive);
router.get('/customers/:id/memories', getAdminCustomerMemories);
router.get('/conversations', listAdminConversations);
router.get('/complaints', listAdminComplaints);
router.get('/categories', listCategories);
router.post('/categories', createCategory);
router.patch('/categories/:id', updateCategory);
router.get('/failures', listFailedOperations);

export default router;
