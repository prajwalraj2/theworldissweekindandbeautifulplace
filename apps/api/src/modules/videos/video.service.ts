import { prisma } from '../../lib/db';
import { ApiError } from '../../lib/errors';
import { slugify } from '../../lib/slug';
import {
  originalKey as buildOriginalKey,
  videoPrefix,
  presignUpload,
  deletePrefix,
  objectExists,
} from '../../lib/storage';
import { enqueueVideoProcessing } from '../../lib/queue';
import type { PresignInput, UpdateVideoInput } from './video.schemas';

const cardSelect = {
  id: true,
  title: true,
  slug: true,
  thumbnailUrl: true,
  duration: true,
  publishedAt: true,
  viewCount: true,
  categories: { select: { category: { select: { id: true, name: true, slug: true } } } },
} as const;

const detailSelect = {
  ...cardSelect,
  description: true,
  status: true,
  hlsMasterUrl: true,
  renditions: { select: { height: true, bitrate: true, playlistKey: true } },
} as const;

type CardRow = {
  id: string;
  title: string;
  slug: string;
  thumbnailUrl: string | null;
  duration: number | null;
  publishedAt: Date | null;
  viewCount: number;
  categories: { category: { id: string; name: string; slug: string } }[];
};

function mapCard(v: CardRow) {
  const { categories, ...rest } = v;
  return { ...rest, categories: categories.map((c) => c.category) };
}

function buildPage<T extends { id: string }>(rows: T[], limit: number) {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return {
    items: page,
    nextCursor: hasMore ? page[page.length - 1]!.id : null,
    hasMore,
  };
}

async function uniqueVideoSlug(base: string): Promise<string> {
  const root = base || 'video';
  let candidate = root;
  let n = 1;
  for (;;) {
    const existing = await prisma.video.findUnique({ where: { slug: candidate } });
    if (!existing) return candidate;
    n += 1;
    candidate = `${root}-${n}`;
  }
}

function assertCanModify(video: { createdById: string | null }, userId: string, role: string) {
  if (role === 'ADMIN') return;
  if (video.createdById && video.createdById === userId) return;
  throw ApiError.forbidden('You do not have permission to modify this video');
}

/** Gather a category id + all of its active descendants. */
async function categorySubtreeIds(rootId: string): Promise<string[]> {
  const all = await prisma.category.findMany({
    where: { isActive: true },
    select: { id: true, parentId: true },
  });
  const childrenOf = new Map<string, string[]>();
  for (const c of all) {
    if (c.parentId) {
      const arr = childrenOf.get(c.parentId) ?? [];
      arr.push(c.id);
      childrenOf.set(c.parentId, arr);
    }
  }
  const ids: string[] = [];
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop()!;
    ids.push(id);
    const kids = childrenOf.get(id);
    if (kids) stack.push(...kids);
  }
  return ids;
}

// ---------- upload lifecycle ----------

export async function createUploadIntent(userId: string, role: string, input: PresignInput) {
  const count = await prisma.category.count({ where: { id: { in: input.categoryIds } } });
  if (count !== input.categoryIds.length) {
    throw ApiError.badRequest('One or more categories do not exist');
  }

  // Untrusted (USER) uploads await moderation; trusted roles skip it.
  const moderation = role === 'USER' ? 'PENDING' : 'NONE';

  const slug = await uniqueVideoSlug(slugify(input.title));
  const video = await prisma.video.create({
    data: {
      title: input.title,
      slug,
      description: input.description ?? null,
      status: 'PENDING',
      moderation,
      fileSize: BigInt(input.fileSize),
      createdById: userId,
      categories: {
        create: input.categoryIds.map((categoryId) => ({ categoryId })),
      },
    },
  });

  const key = buildOriginalKey(video.id, input.filename);
  await prisma.video.update({ where: { id: video.id }, data: { originalKey: key } });
  const uploadUrl = await presignUpload(key, input.contentType);

  return { videoId: video.id, uploadUrl, key };
}

export async function completeUpload(userId: string, role: string, videoId: string) {
  const video = await prisma.video.findUnique({ where: { id: videoId } });
  if (!video) throw ApiError.notFound('Video not found');
  assertCanModify(video, userId, role);
  if (!video.originalKey) throw ApiError.badRequest('No upload was initiated for this video');

  // Confirm the client's PUT actually reached storage. Without this a failed upload
  // still enqueues a job, and the error only appears minutes later as a worker retry.
  if (!(await objectExists(video.originalKey))) {
    throw ApiError.badRequest(
      'The uploaded file was not found in storage. Upload the file to the presigned URL before completing.',
    );
  }

  await prisma.video.update({ where: { id: videoId }, data: { status: 'UPLOADED' } });
  await enqueueVideoProcessing({ videoId, originalKey: video.originalKey, requestedBy: userId });

  return { videoId, status: 'UPLOADED' as const };
}

// ---------- public reads ----------

export async function getFeed(cursor: string | undefined, limit: number) {
  const rows = await prisma.video.findMany({
    where: { status: 'READY', visibility: 'PUBLIC', publishedAt: { not: null } },
    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: cardSelect,
  });
  const page = buildPage(rows, limit);
  return { ...page, items: page.items.map(mapCard) };
}

export async function getByCategory(slug: string, cursor: string | undefined, limit: number) {
  const category = await prisma.category.findUnique({ where: { slug }, select: { id: true } });
  if (!category) throw ApiError.notFound('Category not found');
  const ids = await categorySubtreeIds(category.id);

  const rows = await prisma.video.findMany({
    where: {
      status: 'READY',
      visibility: 'PUBLIC',
      publishedAt: { not: null },
      categories: { some: { categoryId: { in: ids } } },
    },
    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: cardSelect,
  });
  const page = buildPage(rows, limit);
  return { ...page, items: page.items.map(mapCard) };
}

export async function search(q: string, cursor: string | undefined, limit: number) {
  const rows = await prisma.video.findMany({
    where: {
      status: 'READY',
      visibility: 'PUBLIC',
      publishedAt: { not: null },
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ],
    },
    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: cardSelect,
  });
  const page = buildPage(rows, limit);
  return { ...page, items: page.items.map(mapCard) };
}

export async function getBySlug(slug: string) {
  const video = await prisma.video.findUnique({ where: { slug }, select: detailSelect });
  if (!video || video.status !== 'READY') throw ApiError.notFound('Video not found');
  const { categories, ...rest } = video;
  return { ...rest, categories: categories.map((c) => c.category) };
}

// ---------- creator reads ----------

export async function getByOwner(userId: string, cursor: string | undefined, limit: number) {
  const rows = await prisma.video.findMany({
    where: { createdById: userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      moderation: true,
      thumbnailUrl: true,
      duration: true,
      viewCount: true,
      publishedAt: true,
      createdAt: true,
      categories: { select: { category: { select: { id: true, name: true, slug: true } } } },
    },
  });
  const page = buildPage(rows, limit);
  return { ...page, items: page.items.map(mapCard) };
}

export async function getByIdForOwner(userId: string, role: string, id: string) {
  const video = await prisma.video.findUnique({ where: { id } });
  if (!video) throw ApiError.notFound('Video not found');
  if (role !== 'ADMIN' && video.createdById !== userId) {
    throw ApiError.forbidden('You do not have permission to view this video');
  }
  const full = await prisma.video.findUnique({
    where: { id },
    select: {
      // reuse the public detail shape (includes hlsMasterUrl + renditions) and add
      // the owner/admin-only fields on top, so this can't drift from detailSelect again.
      ...detailSelect,
      moderation: true,
      createdAt: true,
      processingError: true,
    },
  });
  if (!full) throw ApiError.notFound('Video not found');
  const { categories, ...rest } = full;
  return { ...rest, categories: categories.map((c) => c.category) };
}

// ---------- owner/admin writes ----------

export async function updateVideo(
  userId: string,
  role: string,
  id: string,
  input: UpdateVideoInput,
) {
  const video = await prisma.video.findUnique({ where: { id } });
  if (!video) throw ApiError.notFound('Video not found');
  assertCanModify(video, userId, role);

  if (input.categoryIds) {
    const count = await prisma.category.count({ where: { id: { in: input.categoryIds } } });
    if (count !== input.categoryIds.length) {
      throw ApiError.badRequest('One or more categories do not exist');
    }
  }

  return prisma.video.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.categoryIds
        ? {
            categories: {
              deleteMany: {},
              create: input.categoryIds.map((categoryId) => ({ categoryId })),
            },
          }
        : {}),
    },
    select: detailSelect,
  });
}

export async function setPublished(userId: string, role: string, id: string, publish: boolean) {
  const video = await prisma.video.findUnique({ where: { id } });
  if (!video) throw ApiError.notFound('Video not found');
  assertCanModify(video, userId, role);
  if (publish && video.status !== 'READY') {
    throw ApiError.badRequest('Only READY videos can be published');
  }
  return prisma.video.update({
    where: { id },
    data: { publishedAt: publish ? new Date() : null },
    select: { id: true, slug: true, publishedAt: true },
  });
}

export async function deleteVideo(userId: string, role: string, id: string) {
  const video = await prisma.video.findUnique({ where: { id } });
  if (!video) throw ApiError.notFound('Video not found');
  assertCanModify(video, userId, role);

  await deletePrefix(videoPrefix(id)).catch(() => {}); // best-effort storage cleanup
  await prisma.video.delete({ where: { id } });
}
