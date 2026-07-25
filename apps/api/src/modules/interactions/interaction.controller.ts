import type { Request, Response } from 'express';
import * as service from './interaction.service';
import { getCursor, getLimit } from '../../lib/pagination';

export async function like(req: Request, res: Response) {
  res.json({ success: true, data: await service.toggle(req.user!.id, req.params.id as string, 'LIKE') });
}

export async function save(req: Request, res: Response) {
  res.json({ success: true, data: await service.toggle(req.user!.id, req.params.id as string, 'SAVE') });
}

export async function view(req: Request, res: Response) {
  res.json({ success: true, data: await service.recordView(req.params.id as string) });
}

export async function myState(req: Request, res: Response) {
  res.json({ success: true, data: await service.getMyState(req.user!.id, req.params.id as string) });
}

export async function saved(req: Request, res: Response) {
  const d = await service.listByType(req.user!.id, 'SAVE', getCursor(req.query.cursor), getLimit(req.query.limit));
  res.json({ success: true, data: d.items, meta: { nextCursor: d.nextCursor, hasMore: d.hasMore } });
}

export async function liked(req: Request, res: Response) {
  const d = await service.listByType(req.user!.id, 'LIKE', getCursor(req.query.cursor), getLimit(req.query.limit));
  res.json({ success: true, data: d.items, meta: { nextCursor: d.nextCursor, hasMore: d.hasMore } });
}
