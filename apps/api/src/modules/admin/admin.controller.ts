import type { Request, Response } from 'express';
import * as service from './admin.service';
import { getCursor, getLimit } from '../../lib/pagination';

export async function stats(_req: Request, res: Response) {
  res.json({ success: true, data: await service.getStats() });
}

export async function videos(req: Request, res: Response) {
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const d = await service.listVideos(status, getCursor(req.query.cursor), getLimit(req.query.limit));
  res.json({ success: true, data: d.items, meta: { nextCursor: d.nextCursor, hasMore: d.hasMore } });
}
