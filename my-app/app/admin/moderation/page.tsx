'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, X, Loader2 } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface PendingVideo {
  id: string;
  title: string;
  slug: string;
  status: string;
  createdAt: string;
  createdBy: { id: string; email: string } | null;
  categories: { id: string; name: string; slug: string }[];
}

export default function AdminModeration() {
  const { authFetch, status } = useAuth();
  const [items, setItems] = useState<PendingVideo[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    authFetch<PendingVideo[]>('/moderation/queue?limit=100')
      .then(setItems)
      .catch(() => setItems([]));
  }, [authFetch]);

  useEffect(() => {
    if (status === 'authenticated') load();
  }, [status, load]);

  const approve = async (id: string) => {
    setBusy(id);
    try {
      await authFetch(`/moderation/${id}/approve`, { method: 'POST' });
      load();
    } finally {
      setBusy(null);
    }
  };

  const reject = async (id: string) => {
    const reason = window.prompt('Reason for rejection?');
    if (!reason) return;
    setBusy(id);
    try {
      await authFetch(`/moderation/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
      load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-1 text-2xl font-semibold">Moderation queue</h1>
      <p className="mb-6 text-sm text-muted-foreground">User uploads awaiting review.</p>

      {items === null ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : items.length === 0 ? (
        <p className="py-16 text-center text-muted-foreground">Nothing awaiting review. 🎉</p>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Uploader</TableHead>
                <TableHead>Categories</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-medium">{v.title}</TableCell>
                  <TableCell className="text-muted-foreground">{v.createdBy?.email ?? '—'}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {v.categories.map((c) => c.name).join(', ') || '—'}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" onClick={() => approve(v.id)} disabled={busy === v.id}>
                        <Check className="mr-1 h-4 w-4" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => reject(v.id)}
                        disabled={busy === v.id}
                      >
                        <X className="mr-1 h-4 w-4" />
                        Reject
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
