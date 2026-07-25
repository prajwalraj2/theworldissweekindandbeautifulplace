import { prisma } from '../../lib/db';

export async function getStats() {
  const [videos, published, processing, pendingModeration, failed, users, categories] =
    await Promise.all([
      prisma.video.count(),
      prisma.video.count({ where: { status: 'READY', publishedAt: { not: null } } }),
      prisma.video.count({ where: { status: { in: ['PENDING', 'UPLOADED', 'PROCESSING'] } } }),
      prisma.video.count({ where: { moderation: 'PENDING' } }),
      prisma.video.count({ where: { status: 'FAILED' } }),
      prisma.user.count(),
      prisma.category.count(),
    ]);
  return { videos, published, processing, pendingModeration, failed, users, categories };
}

const adminVideoSelect = {
  id: true,
  title: true,
  slug: true,
  status: true,
  moderation: true,
  visibility: true,
  thumbnailUrl: true,
  duration: true,
  viewCount: true,
  publishedAt: true,
  createdAt: true,
  createdBy: { select: { id: true, email: true } },
  categories: { select: { category: { select: { id: true, name: true, slug: true } } } },
} as const;

/** All videos (any status), newest first — for the admin videos table. */
export async function listVideos(status: string | undefined, cursor: string | undefined, limit: number) {
  const rows = await prisma.video.findMany({
    where: status ? { status: status as never } : {},
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: adminVideoSelect,
  });
  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  return {
    items: slice.map((v) => ({ ...v, categories: v.categories.map((c) => c.category) })),
    nextCursor: hasMore ? slice[slice.length - 1]!.id : null,
    hasMore,
  };
}
