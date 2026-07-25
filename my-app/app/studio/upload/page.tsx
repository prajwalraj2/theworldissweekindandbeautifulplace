'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { UploadCloud, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { api, type ApiCategory } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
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

type Phase = 'idle' | 'presigning' | 'uploading' | 'processing' | 'done' | 'error';

export default function StudioUpload() {
  const { authFetch, status } = useAuth();
  const [cats, setCats] = useState<FlatCat[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (status === 'authenticated') {
      api.getCategoryTree().then((t) => setCats(flatten(t as CatNode[]))).catch(() => {});
    }
  }, [status]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const putFile = (url: string, f: File) =>
    new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url);
      xhr.setRequestHeader('Content-Type', f.type || 'video/mp4');
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () =>
        xhr.status >= 200 && xhr.status < 300
          ? resolve()
          : reject(new Error(`Storage upload failed (${xhr.status})`));
      xhr.onerror = () => reject(new Error('Storage upload network error'));
      xhr.send(f);
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!file) return setError('Choose a video file.');
    if (selected.size === 0) return setError('Select at least one category.');
    try {
      setPhase('presigning');
      setProgress(0);
      const { videoId, uploadUrl } = await authFetch<{ videoId: string; uploadUrl: string }>(
        '/videos/uploads/presign',
        {
          method: 'POST',
          body: JSON.stringify({
            title,
            description: description || undefined,
            filename: file.name,
            contentType: file.type || 'video/mp4',
            fileSize: file.size,
            categoryIds: [...selected],
          }),
        },
      );
      setPhase('uploading');
      await putFile(uploadUrl, file);
      setPhase('processing');
      await authFetch(`/videos/uploads/${videoId}/complete`, { method: 'POST' });
      setPhase('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
      setPhase('error');
    }
  };

  const busy = phase === 'presigning' || phase === 'uploading' || phase === 'processing';

  if (phase === 'done') {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-center">
        <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-green-500" />
        <h1 className="text-2xl font-semibold">Upload started</h1>
        <p className="mt-2 text-muted-foreground">
          Your video is uploading &amp; processing in the background. It&apos;ll appear once the worker
          finishes transcoding.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild>
            <Link href="/studio">Go to Dashboard</Link>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setPhase('idle');
              setTitle('');
              setDescription('');
              setFile(null);
              setSelected(new Set());
              setProgress(0);
            }}
          >
            Upload another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="mb-6 text-2xl font-semibold">Upload a video</h1>
      <Card>
        <CardHeader>
          <CardTitle>Video Details</CardTitle>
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
                placeholder="Tell viewers what your video is about..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="file">Video file (mp4, webm, mov, avi — max 500MB)</Label>
              <Input
                id="file"
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/x-msvideo"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Categories</Label>
              <div className="max-h-48 overflow-y-auto rounded-md border p-3">
                {cats.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No categories yet.</p>
                ) : (
                  cats.map((c) => (
                    <label
                      key={c.id}
                      className="flex cursor-pointer items-center gap-2 py-1 text-sm"
                      style={{ paddingLeft: `${c.depth * 16}px` }}
                    >
                      <Checkbox checked={selected.has(c.id)} onCheckedChange={() => toggle(c.id)} />
                      {c.name}
                    </label>
                  ))
                )}
              </div>
            </div>

            {busy && (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${phase === 'uploading' ? progress : phase === 'processing' ? 100 : 5}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {phase === 'presigning' && 'Preparing…'}
                  {phase === 'uploading' && `Uploading ${progress}%`}
                  {phase === 'processing' && 'Finalizing…'}
                </p>
              </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button type="submit" disabled={busy}>
              <UploadCloud className="mr-2 h-4 w-4" />
              {busy ? 'Uploading…' : 'Upload'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
