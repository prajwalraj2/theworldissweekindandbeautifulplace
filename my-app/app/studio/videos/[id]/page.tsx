'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { api, type ApiCategory, type CreatorVideo } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type CatNode = ApiCategory & { children?: CatNode[] };
type FlatCat = ApiCategory & { depth: number };
function flatten(nodes: CatNode[], depth = 0, out: FlatCat[] = []): FlatCat[] {
  for (const n of nodes) {
    out.push({ ...n, depth });
    if (n.children?.length) flatten(n.children, depth + 1, out);
  }
  return out;
}

export default function VideoEdit() {
  const router = useRouter();
  const params = useParams();
  const videoId = params.id as string;
  const { authFetch, status } = useAuth();

  const [video, setVideo] = useState<CreatorVideo | null>(null);
  const [cats, setCats] = useState<FlatCat[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === 'authenticated') {
      Promise.all([
        authFetch<CreatorVideo>(`/videos/id/${videoId}`),
        api.getCategoryTree(),
      ])
        .then(([v, tree]) => {
          setVideo(v);
          setTitle(v.title);
          setDescription(v.description || '');
          setSelected(new Set(v.categories.map((c) => c.id)));
          setCats(flatten(tree as CatNode[]));
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Failed to load video');
        })
        .finally(() => setLoading(false));
    }
  }, [status, videoId, authFetch]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!video) return;
    setError('');
    setSaving(true);
    try {
      await authFetch(`/videos/${videoId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          description: description || undefined,
          categoryIds: [...selected],
        }),
      });
      router.push('/studio');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!video) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-6">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/studio/videos">
            <ChevronLeft className="mr-2 h-4 w-4" />
            Back
          </Link>
        </Button>
        <div className="mt-4 rounded-lg border border-destructive bg-destructive/10 p-4 text-destructive">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>Video not found</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <Button variant="ghost" size="sm" asChild className="mb-6">
        <Link href="/studio/videos">
          <ChevronLeft className="mr-2 h-4 w-4" />
          Back to Videos
        </Link>
      </Button>

      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold">{video.title}</h1>
          <div className="mt-2 flex gap-2">
            <Badge variant="outline">{video.status}</Badge>
            {video.publishedAt && <Badge variant="secondary">Published</Badge>}
          </div>
        </div>
      </div>

      {video.thumbnailUrl && (
        <div className="mb-6 aspect-video overflow-hidden rounded-lg bg-muted">
          <img src={video.thumbnailUrl} alt={video.title} className="h-full w-full object-cover" />
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Edit Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="desc">Description</Label>
              <textarea
                id="desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="flex min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <div className="space-y-2">
              <Label>Categories</Label>
              <div className="max-h-48 overflow-y-auto rounded-md border p-3">
                {cats.map((c) => (
                  <label
                    key={c.id}
                    className="flex cursor-pointer items-center gap-2 py-1 text-sm"
                    style={{ paddingLeft: `${c.depth * 16}px` }}
                  >
                    <Checkbox checked={selected.has(c.id)} onCheckedChange={() => toggle(c.id)} />
                    {c.name}
                  </label>
                ))}
              </div>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-3">
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save Changes'}
              </Button>
              <Button variant="outline" asChild>
                <Link href="/studio/videos">Cancel</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="mt-6 space-y-2">
        <h2 className="text-sm font-semibold">Video Info</h2>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Uploaded: {new Date(video.createdAt).toLocaleDateString()}</p>
          <p>Views: {video.viewCount}</p>
          {video.duration && <p>Duration: {Math.round(video.duration)}s</p>}
        </div>
      </div>
    </div>
  );
}
