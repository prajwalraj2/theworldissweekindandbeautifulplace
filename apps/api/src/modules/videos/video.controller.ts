import type { Request, Response } from 'express';
import * as service from './video.service';
import { ApiError } from '../../lib/errors';

function parseLimit(raw: unknown): number {
  const n = parseInt(String(raw ?? '20'), 10);
  if (Number.isNaN(n)) return 20;
  return Math.min(Math.max(n, 1), 50);
}

function cursorOf(req: Request): string | undefined {
  const c = req.query.cursor;
  return typeof c === 'string' && c.length > 0 ? c : undefined;
}

export async function feed(req: Request, res: Response) {
  const data = await service.getFeed(cursorOf(req), parseLimit(req.query.limit));
  res.json({ success: true, data: data.items, meta: { nextCursor: data.nextCursor, hasMore: data.hasMore } });
}

export async function byCategory(req: Request, res: Response) {
  const data = await service.getByCategory(req.params.slug as string, cursorOf(req), parseLimit(req.query.limit));
  res.json({ success: true, data: data.items, meta: { nextCursor: data.nextCursor, hasMore: data.hasMore } });
}

export async function search(req: Request, res: Response) {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2) throw ApiError.badRequest('Search query must be at least 2 characters');
  const data = await service.search(q, cursorOf(req), parseLimit(req.query.limit));
  res.json({ success: true, data: data.items, meta: { nextCursor: data.nextCursor, hasMore: data.hasMore } });
}

export async function detail(req: Request, res: Response) {
  const data = await service.getBySlug(req.params.slug as string);
  res.json({ success: true, data });
}

export async function mine(req: Request, res: Response) {
  const data = await service.getByOwner(req.user!.id, cursorOf(req), parseLimit(req.query.limit));
  res.json({ success: true, data: data.items, meta: { nextCursor: data.nextCursor, hasMore: data.hasMore } });
}

export async function byId(req: Request, res: Response) {
  const data = await service.getByIdForOwner(req.user!.id, req.user!.role, req.params.id as string);
  res.json({ success: true, data });
}

export async function presign(req: Request, res: Response) {
  const data = await service.createUploadIntent(req.user!.id, req.user!.role, req.body);
  res.status(201).json({ success: true, data });
}

export async function complete(req: Request, res: Response) {
  const data = await service.completeUpload(req.user!.id, req.user!.role, req.params.id as string);
  res.status(202).json({ success: true, data });
}

export async function update(req: Request, res: Response) {
  const data = await service.updateVideo(req.user!.id, req.user!.role, req.params.id as string, req.body);
  res.json({ success: true, data });
}

export async function publish(req: Request, res: Response) {
  const data = await service.setPublished(req.user!.id, req.user!.role, req.params.id as string, req.body.publish);
  res.json({ success: true, data });
}

export async function remove(req: Request, res: Response) {
  await service.deleteVideo(req.user!.id, req.user!.role, req.params.id as string);
  res.json({ success: true, data: { deleted: true } });
}
