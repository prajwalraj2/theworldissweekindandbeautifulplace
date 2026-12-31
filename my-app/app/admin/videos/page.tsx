'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2, Loader2, Eye } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface AdminVideo {
  id: string;
  title: string;
  slug: string;
  status: string;
  moderation: string;
  thumbnailUrl: string | null;
  viewCount: number;
  publishedAt: string | null;
  createdBy: { id: string; email: string } | null;
  categories: { id: string; name: string; slug: string }[];
}

function statusVariant(s: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (s === 'READY') return 'default';
  if (s === 'FAILED') return 'destructive';
  return 'secondary';
}

export default function AdminVideos() {
  const { authFetch, status } = useAuth();
  const [videos, setVideos] = useState<AdminVideo[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    authFetch<AdminVideo[]>('/admin/videos?limit=100')
      .then(setVideos)
      .catch(() => setVideos([]));
  }, [authFetch]);

  useEffect(() => {
    if (status === 'authenticated') load();
  }, [status, load]);

  const togglePublish = async (v: AdminVideo) => {
    setBusy(v.id);
    try {
      await authFetch(`/videos/${v.id}/publish`, {
        method: 'POST',
        body: JSON.stringify({ publish: !v.publishedAt }),
      });
      load();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (v: AdminVideo) => {
    if (!window.confirm(`Delete "${v.title}"? This removes its files from storage.`)) return;
    setBusy(v.id);
    try {
      await authFetch(`/videos/${v.id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to delete');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-6 text-2xl font-semibold">Videos</h1>
      {videos === null ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : videos.length === 0 ? (
        <p className="py-16 text-center text-muted-foreground">No videos yet. Upload one.</p>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Moderation</TableHead>
                <TableHead className="text-right">Views</TableHead>
                <TableHead>Published</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {videos.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="max-w-[280px] truncate font-medium">{v.title}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(v.status)}>{v.status}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{v.moderation}</TableCell>
                  <TableCell className="text-right">{v.viewCount}</TableCell>
                  <TableCell>
                    {v.publishedAt ? (
                      <span className="text-green-600 dark:text-green-500">Yes</span>
                    ) : (
                      <span className="text-muted-foreground">No</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => togglePublish(v)}
                        disabled={busy === v.id || (v.status !== 'READY' && !v.publishedAt)}
                        title={v.status !== 'READY' && !v.publishedAt ? 'Only READY videos can be published' : ''}
                      >
                        <Eye className="mr-1 h-4 w-4" />
                        {v.publishedAt ? 'Unpublish' : 'Publish'}
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => remove(v)} disabled={busy === v.id}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
