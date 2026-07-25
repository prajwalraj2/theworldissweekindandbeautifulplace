import Link from 'next/link';
import { CategoryBar } from '@/components/layout';
import { VideoGrid } from '@/components/video';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { api } from '@/lib/api';
import type { Video } from '@/types';

export const dynamic = 'force-dynamic';

type CategoryPill = { id: string; name: string; slug: string };

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string | string[] }>;
}) {
  const sp = await searchParams;
  const slug = Array.isArray(sp.category) ? sp.category[0] : sp.category;

  let pills: CategoryPill[] = [];
  let feed: Awaited<ReturnType<typeof api.getFeed>> = [];
  let activeSlug: string | null = null;
  let showAll = false;
  let breadcrumb: { id: string; name: string; slug: string }[] = [];
  let currentName: string | null = null;

  if (!slug) {
    const [categories, videos] = await Promise.all([
      api.getRootCategories().catch(() => []),
      api.getFeed(20).catch(() => []),
    ]);
    pills = categories;
    feed = videos;
    showAll = true;
  } else {
    const [cat, videos] = await Promise.all([
      api.getCategory(slug).catch(() => null),
      api.getVideosByCategory(slug).catch(() => []),
    ]);
    feed = videos;
    if (cat) {
      breadcrumb = cat.breadcrumb;
      currentName = cat.name;
      if (cat.children.length > 0) {
        pills = cat.children; // drill-down options
      } else {
        activeSlug = cat.slug; // leaf
      }
    }
  }

  const videos: Video[] = feed.map((v) => ({ ...v, status: 'READY' as const }));

  return (
    <>
      {pills.length > 0 && <CategoryBar categories={pills} activeSlug={activeSlug} showAll={showAll} />}

      <div className="mx-auto max-w-7xl px-4 py-6">
        {slug && currentName && (
          <Breadcrumb className="mb-4">
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link href="/">Home</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              {breadcrumb.map((c) => (
                <span key={c.id} className="contents">
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbLink asChild>
                      <Link href={`/?category=${c.slug}`}>{c.name}</Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                </span>
              ))}
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{currentName}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        )}

        {videos.length > 0 ? (
          <VideoGrid videos={videos} />
        ) : (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="mb-4 text-6xl">🎬</div>
            <h2 className="text-xl font-semibold">{slug ? 'No videos here yet' : 'Welcome!'}</h2>
            <p className="mt-2 text-center text-muted-foreground">
              {slug
                ? 'This category has no published videos yet.'
                : 'No videos published yet. Upload one from the Admin Panel to get started.'}
            </p>
          </div>
        )}
      </div>
    </>
  );
}
