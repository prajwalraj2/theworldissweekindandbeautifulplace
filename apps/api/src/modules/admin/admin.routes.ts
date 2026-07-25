import { Router } from 'express';
import * as controller from './admin.controller';
import { asyncHandler } from '../../middleware/async-handler';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN', 'MODERATOR'));

adminRouter.get('/stats', asyncHandler(controller.stats));
adminRouter.get('/videos', asyncHandler(controller.videos));
