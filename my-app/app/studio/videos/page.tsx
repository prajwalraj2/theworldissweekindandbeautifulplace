'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CreatorVideo } from '@/lib/api';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Loader2, Inbox } from 'lucide-react';

function statusVariant(s: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (s === 'READY') return 'default';
  if (s === 'FAILED') return 'destructive';
  if (s === 'UPLOADED' || s === 'PENDING') return 'secondary';
  return 'outline';
}

export default function StudioVideos() {
  const { status, authFetch } = useAuth();
  const [videos, setVideos] = useState<CreatorVideo[] | null>(null);

  useEffect(() => {
    if (status === 'authenticated') {
      authFetch<{ data?: CreatorVideo[] } | CreatorVideo[]>('/videos/mine?limit=100')
        .then((result: any) => {
          const videoList = (result.data || result) as CreatorVideo[];
          setVideos(Array.isArray(videoList) ? videoList : []);
        })
        .catch((err: Error) => {
          console.error('Failed to load videos:', err);
          setVideos([]);
        });
    }
  }, [status, authFetch]);

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-3xl font-bold">My Videos</h1>
        <p className="mt-1 text-muted-foreground">View and manage all your uploaded videos</p>
      </div>

      {videos === null ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : videos.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center">
            <Inbox className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
            <p className="text-muted-foreground">No videos yet. Upload your first video to get started.</p>
            <Button asChild className="mt-4">
              <Link href="/studio/upload">Upload Video</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="mb-4 text-sm text-muted-foreground">
            Loading {videos.length} videos
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((v) => (
              <div key={v.id} className="flex flex-col overflow-hidden rounded-lg border bg-card">
                {v.thumbnailUrl && (
                  <div className="relative h-64 w-full flex-shrink-0 overflow-hidden bg-muted">
                    <img
                      src={v.thumbnailUrl}
                      alt={v.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
                <div className="flex flex-1 flex-col space-y-3 p-4">
                  <div>
                    <h3 className="line-clamp-2 font-semibold">{v.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {new Date(v.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Badge variant={statusVariant(v.status)} className="text-xs">{v.status}</Badge>
                    {v.publishedAt && <Badge variant="outline" className="text-xs">Published</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">{v.viewCount} views</p>
                  <Button asChild size="sm" className="mt-auto w-full">
                    <Link href={`/studio/videos/${v.id}`}>Edit</Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
