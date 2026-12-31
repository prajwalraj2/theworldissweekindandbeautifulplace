'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CreatorVideo } from '@/lib/api';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Plus } from 'lucide-react';

function statusVariant(s: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (s === 'READY') return 'default';
  if (s === 'FAILED') return 'destructive';
  if (s === 'UPLOADED' || s === 'PENDING') return 'secondary';
  return 'outline';
}

function moderationVariant(m: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (m === 'NONE') return 'default';
  if (m === 'PENDING') return 'secondary';
  return 'outline';
}

export default function StudioDashboard() {
  const { status, authFetch } = useAuth();
  const [videos, setVideos] = useState<CreatorVideo[] | null>(null);
  const [stats, setStats] = useState({ total: 0, published: 0, pending: 0, processing: 0 });

  useEffect(() => {
    if (status === 'authenticated') {
      authFetch<{ data?: CreatorVideo[] } | CreatorVideo[]>('/videos/mine?limit=100')
        .then((result: any) => {
          console.log('Studio videos loaded:', result);
          const videos = (result.data || result) as CreatorVideo[];
          setVideos(Array.isArray(videos) ? videos : []);
          const videoList = Array.isArray(videos) ? videos : [];
          const published = videoList.filter((v) => v.publishedAt).length;
          const pending = videoList.filter((v) => v.moderation === 'PENDING').length;
          const processing = videoList.filter((v) => v.status !== 'READY').length;
          setStats({
            total: videoList.length,
            published,
            pending,
            processing,
          });
        })
        .catch((err: Error) => {
          console.error('Failed to load studio videos:', err);
          setVideos([]);
        });
    }
  }, [status, authFetch]);

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Creator Studio</h1>
          <p className="mt-1 text-muted-foreground">Manage your videos and track their performance</p>
        </div>
        <Button asChild>
          <Link href="/studio/upload">
            <Plus className="mr-2 h-4 w-4" />
            Upload Video
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Total Videos</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Published</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.published}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Processing</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600 dark:text-yellow-500">{stats.processing}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Pending Review</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600 dark:text-orange-500">{stats.pending}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>My Videos</CardTitle>
        </CardHeader>
        <CardContent>
          {videos === null ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : videos.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-muted-foreground">No videos yet. Upload your first video to get started.</p>
              <Button asChild className="mt-4">
                <Link href="/studio/upload">Upload Video</Link>
              </Button>
            </div>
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
                      <TableCell className="max-w-[200px] truncate font-medium">{v.title}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(v.status)}>{v.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={moderationVariant(v.moderation)}>{v.moderation}</Badge>
                      </TableCell>
                      <TableCell className="text-right">{v.viewCount}</TableCell>
                      <TableCell>
                        {v.publishedAt ? (
                          <span className="text-green-600 dark:text-green-500">Yes</span>
                        ) : (
                          <span className="text-muted-foreground">No</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/studio/videos/${v.id}`}>Edit</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
