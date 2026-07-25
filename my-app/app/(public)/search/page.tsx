import { VideoGrid } from '@/components/video';
import { api } from '@/lib/api';
import type { Video } from '@/types';

export const dynamic = 'force-dynamic';

function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="mb-4 text-6xl">🔍</div>
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-2 text-muted-foreground">{message}</p>
    </div>
  );
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : (sp.q ?? '')).trim();

  let results: Video[] = [];
  let failed = false;

  if (q.length >= 2) {
    const found = await api.searchVideos(q).catch(() => {
      failed = true;
      return [];
    });
    results = found.map((v) => ({ ...v, status: 'READY' as const }));
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="text-2xl font-semibold">{q ? `Results for “${q}”` : 'Search'}</h1>
      {q.length >= 2 && !failed && (
        <p className="mb-6 mt-1 text-sm text-muted-foreground">
          {results.length} video{results.length === 1 ? '' : 's'} found
        </p>
      )}

      {q.length < 2 ? (
        <EmptyState
          title="Search videos"
          message="Type at least 2 characters in the search box above to find videos."
        />
      ) : results.length > 0 ? (
        <div className="mt-2">
          <VideoGrid videos={results} />
        </div>
      ) : (
        <EmptyState title="No results" message={`No videos match “${q}”. Try a different search.`} />
      )}
    </div>
  );
}
