'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { VideoGrid } from '@/components/video';
import type { Video } from '@/types';

function Spinner() {
  return (
    <div className="flex justify-center py-20">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

function Section({ videos, empty }: { videos: Video[] | null; empty: string }) {
  if (videos === null) return <Spinner />;
  if (videos.length === 0) {
    return <p className="py-16 text-center text-muted-foreground">{empty}</p>;
  }
  return <VideoGrid videos={videos} />;
}

export default function LibraryPage() {
  const { status, authFetch } = useAuth();
  const router = useRouter();
  const [saved, setSaved] = useState<Video[] | null>(null);
  const [liked, setLiked] = useState<Video[] | null>(null);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/login');
      return;
    }
    if (status !== 'authenticated') return;
    const withStatus = (d: Video[]) => d.map((v) => ({ ...v, status: 'READY' as const }));
    authFetch<Video[]>('/users/me/saves').then((d) => setSaved(withStatus(d))).catch(() => setSaved([]));
    authFetch<Video[]>('/users/me/likes').then((d) => setLiked(withStatus(d))).catch(() => setLiked([]));
  }, [status, authFetch, router]);

  if (status !== 'authenticated') return <Spinner />;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="mb-4 text-2xl font-semibold">Your Library</h1>
      <Tabs defaultValue="saved">
        <TabsList>
          <TabsTrigger value="saved">Saved</TabsTrigger>
          <TabsTrigger value="liked">Liked</TabsTrigger>
        </TabsList>
        <TabsContent value="saved" className="mt-6">
          <Section videos={saved} empty="You haven't saved any videos yet." />
        </TabsContent>
        <TabsContent value="liked" className="mt-6">
          <Section videos={liked} empty="You haven't liked any videos yet." />
        </TabsContent>
      </Tabs>
    </div>
  );
}
