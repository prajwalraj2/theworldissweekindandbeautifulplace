import { Router } from 'express';
import * as controller from './user.controller';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../middleware/async-handler';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { updateMeSchema, updateRoleSchema } from './user.schemas';
import * as interactions from '../interactions/interaction.controller';

export const usersRouter = Router();

usersRouter.get('/me', requireAuth, asyncHandler(controller.getMe));
usersRouter.patch('/me', requireAuth, validate(updateMeSchema), asyncHandler(controller.updateMe));
usersRouter.get('/me/saves', requireAuth, asyncHandler(interactions.saved));
usersRouter.get('/me/likes', requireAuth, asyncHandler(interactions.liked));

usersRouter.get('/', requireAuth, requireRole('ADMIN'), asyncHandler(controller.list));
usersRouter.patch(
  '/:id/role',
  requireAuth,
  requireRole('ADMIN'),
  validate(updateRoleSchema),
  asyncHandler(controller.setRole),
);
usersRouter.delete('/:id', requireAuth, requireRole('ADMIN'), asyncHandler(controller.remove));
