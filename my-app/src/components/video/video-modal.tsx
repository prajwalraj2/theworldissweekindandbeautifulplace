'use client';

import { useEffect, useCallback, useState } from 'react';
import Link from 'next/link';
import { X, Loader2, ExternalLink } from 'lucide-react';
import { VideoPlayer } from './video-player';
import { VideoActions } from './video-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, type VideoDetail } from '@/lib/api';

interface VideoModalProps {
  video: {
    id: string;
    title: string;
    slug: string;
    thumbnailUrl?: string | null;
    categories?: Array<{ id: string; name: string; slug: string }>;
  };
  onClose: () => void;
}

export function VideoModal({ video, onClose }: VideoModalProps) {
  const [detail, setDetail] = useState<VideoDetail | null>(null);
  const [error, setError] = useState(false);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    },
    [onClose],
  );

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [handleKeyDown]);

  useEffect(() => {
    let active = true;
    setDetail(null);
    setError(false);
    api
      .getVideoBySlug(video.slug)
      .then((d) => active && setDetail(d))
      .catch(() => active && setError(true));
    return () => {
      active = false;
    };
  }, [video.slug]);

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  const categories = detail?.categories ?? video.categories ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4"
      onClick={handleBackdropClick}
    >
      <div className="relative flex max-h-[92vh] w-auto max-w-[95vw] flex-col overflow-hidden rounded-2xl bg-card shadow-2xl md:flex-row">
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-2 top-2 z-10 h-8 w-8 rounded-full bg-black/50 text-white hover:bg-black/70"
          onClick={onClose}
        >
          <X className="h-5 w-5" />
        </Button>

        {/* Portrait player — height-driven so it never overflows the viewport */}
        <div className="relative aspect-[9/16] h-[60vh] max-h-[92vh] shrink-0 bg-black md:h-[82vh]">
          {detail?.hlsMasterUrl ? (
            <VideoPlayer src={detail.hlsMasterUrl} poster={video.thumbnailUrl || undefined} autoplay />
          ) : (
            <div className="flex h-full items-center justify-center text-white">
              {error ? (
                <span className="text-sm text-red-300">Failed to load video</span>
              ) : (
                <Loader2 className="h-8 w-8 animate-spin" />
              )}
            </div>
          )}
        </div>

        {/* Info panel — below on mobile, beside on desktop */}
        <div className="flex w-full flex-col overflow-y-auto p-4 md:w-80">
          <h2 className="pr-8 text-lg font-semibold">{video.title}</h2>

          {categories.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {categories.map((category) => (
                <Badge key={category.id} variant="secondary" className="text-xs">
                  {category.name}
                </Badge>
              ))}
            </div>
          )}

          <div className="mt-3">
            <VideoActions videoId={video.id} />
          </div>

          {detail?.description && (
            <p className="mt-3 text-sm text-muted-foreground">{detail.description}</p>
          )}

          <Link
            href={`/video/${video.slug}`}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            Open full page
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
