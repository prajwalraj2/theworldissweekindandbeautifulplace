'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api';

/** Fires a single view event when the video page mounts. Renders nothing. */
export function ViewTracker({ videoId }: { videoId: string }) {
  useEffect(() => {
    api.recordView(videoId).catch(() => {});
  }, [videoId]);
  return null;
}
