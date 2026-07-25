// Client for the backend API (apps/api). Used from both server and client components.
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

interface PaginatedResponse<T> {
  data: T[];
  meta: {
    nextCursor: string | null;
    hasMore: boolean;
  };
}

async function request<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts?.headers || {}) },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || `Request failed (${res.status})`);
  }
  return json.data as T;
}

async function requestPaginated<T>(path: string, opts?: RequestInit): Promise<PaginatedResponse<T>> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts?.headers || {}) },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || `Request failed (${res.status})`);
  }
  return { data: json.data as T[], meta: json.meta };
}

const get = <T>(path: string, opts?: RequestInit) => request<T>(path, { ...opts, method: 'GET' });
const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });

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

export interface VideoDetail extends FeedVideo {
  description: string | null;
  status: string;
  hlsMasterUrl: string | null;
  renditions: { height: number; bitrate: number; playlistKey: string }[];
}

export interface CategoryDetail extends ApiCategory {
  children: ApiCategory[];
  breadcrumb: { id: string; name: string; slug: string }[];
}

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
