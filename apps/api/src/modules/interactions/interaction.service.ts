import { prisma } from '../../lib/db';
import { ApiError } from '../../lib/errors';

type InteractionType = 'LIKE' | 'SAVE';

const videoCardSelect = {
  id: true,
  title: true,
  slug: true,
  thumbnailUrl: true,
  duration: true,
  publishedAt: true,
  viewCount: true,
  categories: { select: { category: { select: { id: true, name: true, slug: true } } } },
} as const;

/** Toggle a like/save: creates it if absent, removes it if present. */
export async function toggle(userId: string, videoId: string, type: InteractionType) {
  const video = await prisma.video.findUnique({ where: { id: videoId }, select: { id: true } });
  if (!video) throw ApiError.notFound('Video not found');

  const existing = await prisma.interaction.findUnique({
    where: { userId_videoId_type: { userId, videoId, type: type as never } },
  });

  if (existing) {
    await prisma.interaction.delete({ where: { id: existing.id } });
    return { type, active: false };
  }
  await prisma.interaction.create({ data: { userId, videoId, type: type as never } });
  return { type, active: true };
}

/** Record a view (increments the denormalized counter). */
export async function recordView(videoId: string) {
  const video = await prisma.video.findUnique({ where: { id: videoId }, select: { id: true } });
  if (!video) throw ApiError.notFound('Video not found');
  const updated = await prisma.video.update({
    where: { id: videoId },
    data: { viewCount: { increment: 1 } },
    select: { viewCount: true },
  });
  return { viewCount: updated.viewCount };
}

/** The current user's like/save state for a video. */
export async function getMyState(userId: string, videoId: string) {
  const rows = await prisma.interaction.findMany({
    where: { userId, videoId },
    select: { type: true },
  });
  return {
    liked: rows.some((r) => r.type === 'LIKE'),
    saved: rows.some((r) => r.type === 'SAVE'),
  };
}

/** Videos the user liked/saved (only visible READY+published ones), cursor-paginated by interaction id. */
export async function listByType(
  userId: string,
  type: InteractionType,
  cursor: string | undefined,
  limit: number,
) {
  const rows = await prisma.interaction.findMany({
    where: { userId, type: type as never, video: { status: 'READY', publishedAt: { not: null } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: { id: true, video: { select: videoCardSelect } },
  });
  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  return {
    items: slice.map((r) => ({
      ...r.video,
      categories: r.video.categories.map((c) => c.category),
    })),
    nextCursor: hasMore ? slice[slice.length - 1]!.id : null,
    hasMore,
  };
}
