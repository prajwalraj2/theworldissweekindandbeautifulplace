import { Router } from 'express';
import * as controller from './video.controller';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../middleware/async-handler';
import { requireAuth } from '../../middleware/auth';
import { presignSchema, updateVideoSchema, publishSchema } from './video.schemas';

export const videosRouter = Router();

// public reads — order matters: specific paths before '/:slug'
videosRouter.get('/', asyncHandler(controller.feed));
videosRouter.get('/search', asyncHandler(controller.search));
videosRouter.get('/category/:slug', asyncHandler(controller.byCategory));
videosRouter.get('/mine', requireAuth, asyncHandler(controller.mine));
videosRouter.get('/id/:id', requireAuth, asyncHandler(controller.byId));

// upload lifecycle (authenticated)
videosRouter.post(
  '/uploads/presign',
  requireAuth,
  validate(presignSchema),
  asyncHandler(controller.presign),
);
videosRouter.post('/uploads/:id/complete', requireAuth, asyncHandler(controller.complete));

// detail (must come after the specific GET routes above)
videosRouter.get('/:slug', asyncHandler(controller.detail));

// owner/admin writes
videosRouter.patch('/:id', requireAuth, validate(updateVideoSchema), asyncHandler(controller.update));
videosRouter.post('/:id/publish', requireAuth, validate(publishSchema), asyncHandler(controller.publish));
videosRouter.delete('/:id', requireAuth, asyncHandler(controller.remove));
