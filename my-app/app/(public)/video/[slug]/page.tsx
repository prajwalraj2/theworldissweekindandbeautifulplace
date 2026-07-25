import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { Badge } from '@/components/ui/badge';
import { VideoPlayer } from '@/components/video/video-player';
import { VideoCard } from '@/components/video/video-card';
import { ShareButton } from '@/components/video/share-button';
import { VideoActions } from '@/components/video/video-actions';
import { ViewTracker } from '@/components/video/view-tracker';
import { api } from '@/lib/api';
import type { Video } from '@/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const video = await api.getVideoBySlug(slug).catch(() => null);
  if (!video) return { title: 'Video not found' };
  return {
    title: `${video.title} · Sweet Kind Beautiful`,
    description: video.description ?? undefined,
    openGraph: {
      title: video.title,
      description: video.description ?? undefined,
      images: video.thumbnailUrl ? [video.thumbnailUrl] : [],
    },
  };
}

export default async function VideoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const video = await api.getVideoBySlug(slug).catch(() => null);
  if (!video || video.status !== 'READY') notFound();

  // "More like this": same first category, excluding this video.
  const firstCat = video.categories[0]?.slug;
  const relatedRaw = firstCat ? await api.getVideosByCategory(firstCat, 12).catch(() => []) : [];
  const related: Video[] = relatedRaw
    .filter((v) => v.id !== video.id)
    .slice(0, 10)
    .map((v) => ({ ...v, status: 'READY' as const }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <ViewTracker videoId={video.id} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,400px)_1fr]">
        <div>
          <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-black">
            {video.hlsMasterUrl && (
              <VideoPlayer src={video.hlsMasterUrl} poster={video.thumbnailUrl ?? undefined} autoplay />
            )}
          </div>
        </div>

        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{video.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{video.viewCount} views</p>

          {video.categories.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {video.categories.map((c) => (
                <Link key={c.id} href={`/?category=${c.slug}`}>
                  <Badge variant="secondary" className="hover:bg-secondary/80">
                    {c.name}
                  </Badge>
                </Link>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <VideoActions videoId={video.id} />
            <ShareButton />
          </div>

          {video.description && (
            <p className="mt-4 whitespace-pre-line text-sm text-foreground/80">{video.description}</p>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold">More like this</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {related.map((v) => (
              <Link key={v.id} href={`/video/${v.slug}`} className="block">
                <VideoCard video={v} />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
