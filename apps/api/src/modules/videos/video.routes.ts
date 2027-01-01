import { Router } from 'express';
import * as controller from './video.controller';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../middleware/async-handler';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { presignSchema, updateVideoSchema, publishSchema } from './video.schemas';

export const videosRouter = Router();

// public reads — order matters: specific paths before '/:slug'
videosRouter.get('/', asyncHandler(controller.feed));
videosRouter.get('/search', asyncHandler(controller.search));
videosRouter.get('/category/:slug', asyncHandler(controller.byCategory));
videosRouter.get('/mine', requireAuth, asyncHandler(controller.mine));
videosRouter.get('/id/:id', requireAuth, asyncHandler(controller.byId));

// Upload lifecycle — ADMIN only.
//
// `requireAuth` alone is NOT enough here: /auth/register is public, so any stranger could
// otherwise obtain a presigned URL, put a file in the R2 bucket and enqueue a transcode job.
// The `moderation: PENDING` they would receive only hides the result — it does not prevent
// the storage write or the ffmpeg work. Moderation protects publication, not compute.
//
// Widen to 'CREATOR' when creator uploads become a real feature; today only the admin uploads.
videosRouter.post(
  '/uploads/presign',
  requireAuth,
  requireRole('ADMIN'),
  validate(presignSchema),
  asyncHandler(controller.presign),
);
videosRouter.post(
  '/uploads/:id/complete',
  requireAuth,
  requireRole('ADMIN'),
  asyncHandler(controller.complete),
);

// detail (must come after the specific GET routes above)
videosRouter.get('/:slug', asyncHandler(controller.detail));

// owner/admin writes
videosRouter.patch('/:id', requireAuth, validate(updateVideoSchema), asyncHandler(controller.update));
videosRouter.post('/:id/publish', requireAuth, validate(publishSchema), asyncHandler(controller.publish));
videosRouter.delete('/:id', requireAuth, asyncHandler(controller.remove));
