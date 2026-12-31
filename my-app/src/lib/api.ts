// Client for the backend API (apps/api). Used from both server and client components.
//
// Two halves, matching how the app is wired:
//   - `api.*`      unauthenticated reads, safe from Server Components
//   - `authed.*`   authenticated calls, driven by AuthProvider's `authFetch`
//
// Shared domain types live here so pages stop redeclaring them inline.

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

interface PaginatedResponse<T> {
  data: T[];
  meta: {
    nextCursor: string | null;
    hasMore: boolean;
  };
}

/** A non-2xx response, or a 2xx carrying `success: false`. Preserves the API's error code. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }
  get isForbidden(): boolean {
    return this.status === 403;
  }
  get isNotFound(): boolean {
    return this.status === 404;
  }
}

async function parseEnvelope(res: Response, raw: string) {
  let json: { success?: boolean; data?: unknown; meta?: unknown; error?: { code?: string; message?: string; details?: unknown } } | null = null;
  if (raw) {
    try {
      json = JSON.parse(raw);
    } catch {
      throw new ApiRequestError(
        res.status,
        'INVALID_RESPONSE',
        `Expected JSON from the API but received: ${raw.slice(0, 200)}`,
      );
    }
  }
  if (!res.ok || !json?.success) {
    throw new ApiRequestError(
      res.status,
      json?.error?.code || 'HTTP_ERROR',
      json?.error?.message || `Request failed (${res.status})`,
      json?.error?.details,
    );
  }
  return json;
}

async function request<T>(path: string, opts?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(opts?.headers || {}) },
    });
  } catch (err) {
    throw new ApiRequestError(
      0,
      'NETWORK_ERROR',
      err instanceof Error ? err.message : 'Could not reach the API',
    );
  }
  const json = await parseEnvelope(res, await res.text());
  return json.data as T;
}

async function requestPaginated<T>(path: string, opts?: RequestInit): Promise<PaginatedResponse<T>> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(opts?.headers || {}) },
    });
  } catch (err) {
    throw new ApiRequestError(
      0,
      'NETWORK_ERROR',
      err instanceof Error ? err.message : 'Could not reach the API',
    );
  }
  const json = await parseEnvelope(res, await res.text());
  return {
    data: (json.data ?? []) as T[],
    meta: (json.meta as PaginatedResponse<T>['meta']) ?? { nextCursor: null, hasMore: false },
  };
}

const get = <T>(path: string, opts?: RequestInit) => request<T>(path, { ...opts, method: 'GET' });
const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });

// ---------------------------------------------------------------------------
// domain types
// ---------------------------------------------------------------------------

export type UserRole = 'USER' | 'CREATOR' | 'MODERATOR' | 'ADMIN';

export type VideoStatus =
  | 'PENDING'
  | 'UPLOADED'
  | 'PROCESSING'
  | 'READY'
  | 'FAILED'
  | 'ARCHIVED';

export type ModerationStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ApiUser {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  image: string | null;
  createdAt?: string;
  _count?: { videos: number };
}

export interface ApiCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  order: number;
  isActive: boolean;
  _count?: { children: number; videos: number };
}

export interface FeedVideo {
  id: string;
  title: string;
  slug: string;
  thumbnailUrl: string | null;
  duration: number | null;
  publishedAt: string | null;
  viewCount: number;
  categories: { id: string; name: string; slug: string }[];
}

export interface CreatorVideo extends FeedVideo {
  status: string;
  moderation: string;
  createdAt: string;
  description: string | null;
}

export interface VideoRendition {
  height: number;
  bitrate: number;
  playlistKey: string;
}

export interface VideoDetail extends FeedVideo {
  description: string | null;
  status: string;
  hlsMasterUrl: string | null;
  renditions: VideoRendition[];
}

/** `GET /videos/id/:id` — owner/admin view, adds moderation + failure info. */
export interface VideoOwnerDetail extends VideoDetail {
  moderation: ModerationStatus;
  createdAt: string;
  processingError: string | null;
}

export interface CategoryDetail extends ApiCategory {
  children: ApiCategory[];
  breadcrumb: { id: string; name: string; slug: string }[];
}

export interface ModerationQueueItem {
  id: string;
  title: string;
  slug: string;
  status: VideoStatus;
  createdAt: string;
  createdBy: { id: string; email: string } | null;
  categories: { id: string; name: string; slug: string }[];
}

// ---------------------------------------------------------------------------
// upload constants — must match apps/api/src/modules/videos/video.schemas.ts
// ---------------------------------------------------------------------------

export const VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
] as const;

export type VideoMimeType = (typeof VIDEO_MIME_TYPES)[number];

export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

export interface PresignRequest {
  title: string;
  description?: string | null;
  filename: string;
  contentType: string;
  fileSize: number;
  categoryIds: string[];
}

export interface PresignResult {
  videoId: string;
  uploadUrl: string;
  key: string;
}

// ---------------------------------------------------------------------------
// public (unauthenticated) reads
// ---------------------------------------------------------------------------

export const api = {
  getRootCategories: () => get<ApiCategory[]>('/categories', { cache: 'no-store' }),
  getCategoryTree: () => get<ApiCategory[]>('/categories?tree=true', { cache: 'no-store' }),
  getCategory: (slug: string) => get<CategoryDetail>(`/categories/${slug}`, { cache: 'no-store' }),
  getFeed: (limit = 20) => get<FeedVideo[]>(`/videos?limit=${limit}`, { cache: 'no-store' }),
  getVideosByCategory: (slug: string, limit = 50) =>
    get<FeedVideo[]>(`/videos/category/${slug}?limit=${limit}`, { cache: 'no-store' }),
  searchVideos: (q: string, limit = 50) =>
    get<FeedVideo[]>(`/videos/search?q=${encodeURIComponent(q)}&limit=${limit}`, { cache: 'no-store' }),
  getVideoBySlug: (slug: string) => get<VideoDetail>(`/videos/${slug}`),
  getVideosMine: (cursor?: string, limit = 20) =>
    requestPaginated<CreatorVideo>(`/videos/mine?limit=${limit}${cursor ? `&cursor=${cursor}` : ''}`, {
      cache: 'no-store',
    }),
  recordView: (id: string) => post<{ viewCount: number }>(`/videos/${id}/view`),
};

// ---------------------------------------------------------------------------
// authenticated calls
//
// These take AuthProvider's `authFetch` as their first argument, so the token
// stays owned by the provider. Usage:
//
//   const { authFetch } = useAuth();
//   const videos = await authed.listMyVideos(authFetch);
// ---------------------------------------------------------------------------

export type AuthFetch = <T = unknown>(path: string, init?: RequestInit) => Promise<T>;

const jsonBody = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

export const authed = {
  // --- me ---
  me: (f: AuthFetch) => f<ApiUser>('/auth/me'),
  updateMe: (f: AuthFetch, input: { name?: string; image?: string | null }) =>
    f<ApiUser>('/users/me', { method: 'PATCH', ...jsonBody(input) }),

  // --- videos (owner/admin) ---
  listMyVideos: (f: AuthFetch, limit = 100) => f<CreatorVideo[]>(`/videos/mine?limit=${limit}`),
  getVideo: (f: AuthFetch, id: string) => f<VideoOwnerDetail>(`/videos/id/${id}`),
  updateVideo: (
    f: AuthFetch,
    id: string,
    input: { title?: string; description?: string | null; categoryIds?: string[] },
  ) => f<VideoDetail>(`/videos/${id}`, { method: 'PATCH', ...jsonBody(input) }),
  setPublished: (f: AuthFetch, id: string, publish: boolean) =>
    f<VideoDetail>(`/videos/${id}/publish`, { method: 'POST', ...jsonBody({ publish }) }),
  deleteVideo: (f: AuthFetch, id: string) =>
    f<{ deleted: boolean }>(`/videos/${id}`, { method: 'DELETE' }),

  // --- upload lifecycle ---
  presign: (f: AuthFetch, input: PresignRequest) =>
    f<PresignResult>('/videos/uploads/presign', { method: 'POST', ...jsonBody(input) }),
  /** The API verifies the object exists in storage, so a failed PUT fails here. */
  completeUpload: (f: AuthFetch, videoId: string) =>
    f<{ videoId: string; status: string }>(`/videos/uploads/${videoId}/complete`, {
      method: 'POST',
    }),

  // --- interactions ---
  toggleLike: (f: AuthFetch, videoId: string) =>
    f<{ type: 'LIKE'; active: boolean }>(`/videos/${videoId}/like`, { method: 'POST' }),
  toggleSave: (f: AuthFetch, videoId: string) =>
    f<{ type: 'SAVE'; active: boolean }>(`/videos/${videoId}/save`, { method: 'POST' }),

  // --- categories (ADMIN) ---
  createCategory: (
    f: AuthFetch,
    input: { name: string; description?: string | null; parentId?: string | null; order?: number },
  ) => f<ApiCategory>('/categories', { method: 'POST', ...jsonBody(input) }),
  updateCategory: (
    f: AuthFetch,
    id: string,
    input: { name?: string; description?: string | null; parentId?: string | null; order?: number },
  ) => f<ApiCategory>(`/categories/${id}`, { method: 'PATCH', ...jsonBody(input) }),
  deleteCategory: (f: AuthFetch, id: string) =>
    f<{ deleted: boolean }>(`/categories/${id}`, { method: 'DELETE' }),

  // --- users (ADMIN) ---
  listUsers: (f: AuthFetch, limit = 100) => f<ApiUser[]>(`/users?limit=${limit}`),
  setUserRole: (f: AuthFetch, id: string, role: UserRole) =>
    f<ApiUser>(`/users/${id}/role`, { method: 'PATCH', ...jsonBody({ role }) }),
  deleteUser: (f: AuthFetch, id: string) =>
    f<{ deleted: boolean }>(`/users/${id}`, { method: 'DELETE' }),

  // --- moderation (MODERATOR | ADMIN) ---
  moderationQueue: (f: AuthFetch, limit = 50) =>
    f<ModerationQueueItem[]>(`/moderation/queue?limit=${limit}`),
  approve: (f: AuthFetch, videoId: string) =>
    f<{ id: string; moderation: string }>(`/moderation/${videoId}/approve`, { method: 'POST' }),
  reject: (f: AuthFetch, videoId: string, reason: string) =>
    f<{ id: string; moderation: string }>(`/moderation/${videoId}/reject`, {
      method: 'POST',
      ...jsonBody({ reason }),
    }),
};

// ---------------------------------------------------------------------------
// direct-to-storage upload (step 2 of the upload flow)
// ---------------------------------------------------------------------------

/**
 * PUT a file straight to R2 using a presigned URL.
 *
 * Uses XMLHttpRequest because fetch cannot report upload progress.
 * Browser-only, and requires a CORS policy on the bucket allowing PUT from this origin.
 */
export function uploadToStorage(
  uploadUrl: string,
  file: File,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Upload failed with status ${xhr.status}`));
    });
    xhr.addEventListener('error', () =>
      reject(new Error('Upload failed — check the bucket CORS policy allows PUT from this origin')),
    );
    xhr.addEventListener('abort', () => reject(new Error('Upload cancelled')));
    signal?.addEventListener('abort', () => xhr.abort());

    xhr.open('PUT', uploadUrl);
    // Must match the contentType sent to /presign or the signature won't validate.
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.send(file);
  });
}
