'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Heart, Bookmark } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function VideoActions({ videoId }: { videoId: string }) {
  const { status, authFetch } = useAuth();
  const router = useRouter();
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState<null | 'like' | 'save'>(null);

  useEffect(() => {
    if (status !== 'authenticated') return;
    authFetch<{ liked: boolean; saved: boolean }>(`/videos/${videoId}/me`)
      .then((d) => {
        setLiked(d.liked);
        setSaved(d.saved);
      })
      .catch(() => {});
  }, [status, videoId, authFetch]);

  const toggle = async (kind: 'like' | 'save') => {
    if (status !== 'authenticated') {
      router.push('/login');
      return;
    }
    setBusy(kind);
    try {
      const d = await authFetch<{ active: boolean }>(`/videos/${videoId}/${kind}`, { method: 'POST' });
      if (kind === 'like') setLiked(d.active);
      else setSaved(d.active);
    } catch {
      /* ignore */
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex gap-2">
      <Button
        variant={liked ? 'default' : 'outline'}
        size="sm"
        onClick={() => toggle('like')}
        disabled={busy === 'like'}
      >
        <Heart className={cn('mr-2 h-4 w-4', liked && 'fill-current')} />
        {liked ? 'Liked' : 'Like'}
      </Button>
      <Button
        variant={saved ? 'default' : 'outline'}
        size="sm"
        onClick={() => toggle('save')}
        disabled={busy === 'save'}
      >
        <Bookmark className={cn('mr-2 h-4 w-4', saved && 'fill-current')} />
        {saved ? 'Saved' : 'Save'}
      </Button>
    </div>
  );
}
