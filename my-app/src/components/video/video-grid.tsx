'use client';

import { useState } from 'react';
import { VideoCard } from './video-card';
import { VideoSkeleton } from './video-skeleton';
import { VideoModal } from './video-modal';
import type { FeedVideo } from '@/lib/api';

interface VideoGridProps {
  videos: FeedVideo[];
  isLoading?: boolean;
}

// CSS multi-column masonry: inherently responsive, never overflows horizontally.
const columnsClass = 'columns-2 gap-4 sm:columns-3 lg:columns-4 xl:columns-5';

export function VideoGrid({ videos, isLoading = false }: VideoGridProps) {
  const [selectedVideo, setSelectedVideo] = useState<FeedVideo | null>(null);

  if (isLoading) {
    return (
      <div className={columnsClass}>
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={`skeleton-${i}`} className="mb-4 break-inside-avoid">
            <VideoSkeleton />
          </div>
        ))}
      </div>
    );
  }

  if (videos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="mb-4 text-6xl">🎬</div>
        <h3 className="text-lg font-medium">No videos yet</h3>
        <p className="mt-1 text-muted-foreground">Check back later for inspiring content</p>
      </div>
    );
  }

  return (
    <>
      <div className={columnsClass}>
        {videos.map((video) => (
          <div key={video.id} className="masonry-grid-item mb-4 break-inside-avoid">
            <VideoCard video={video} onClick={() => setSelectedVideo(video)} />
          </div>
        ))}
      </div>

      {selectedVideo && <VideoModal video={selectedVideo} onClose={() => setSelectedVideo(null)} />}
    </>
  );
}
