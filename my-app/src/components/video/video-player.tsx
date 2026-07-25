'use client';

import { useEffect, useRef } from 'react';
import videojs from 'video.js';
import type Player from 'video.js/dist/types/player';
import 'video.js/dist/video-js.css';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  autoplay?: boolean;
}

export function VideoPlayer({ src, poster, autoplay = true }: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Player | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const videoEl = document.createElement('video-js');
    videoEl.classList.add('vjs-big-play-centered');
    containerRef.current.appendChild(videoEl);

    const player = videojs(videoEl, {
      autoplay,
      muted: autoplay, // browsers block unmuted autoplay; user can unmute via controls
      controls: true,
      playsinline: true,
      preload: 'auto',
      fill: true, // fill the (aspect-ratio) container instead of imposing the video's own ratio
      playbackRates: [0.5, 1, 1.5, 2],
      sources: [
        {
          src,
          type: src.endsWith('.m3u8') ? 'application/x-mpegURL' : 'video/mp4',
        },
      ],
      poster,
      html5: { vhs: { overrideNative: true }, nativeAudioTracks: false, nativeVideoTracks: false },
    });

    playerRef.current = player;

    return () => {
      if (playerRef.current && !playerRef.current.isDisposed()) {
        playerRef.current.dispose();
        playerRef.current = null;
      }
    };
  }, [src, poster, autoplay]);

  return <div ref={containerRef} data-vjs-player className="h-full w-full" />;
}
