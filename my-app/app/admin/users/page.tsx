'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2, Loader2 } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface AdminUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
  createdAt: string;
}

const ROLES = ['USER', 'CREATOR', 'MODERATOR', 'ADMIN'];

export default function AdminUsers() {
  const { authFetch, status, user } = useAuth();
  const [users, setUsers] = useState<AdminUser[] | null>(null);

  const load = useCallback(() => {
    authFetch<AdminUser[]>('/users?limit=100')
      .then(setUsers)
      .catch(() => setUsers([]));
  }, [authFetch]);

  useEffect(() => {
    if (status === 'authenticated') load();
  }, [status, load]);

  const changeRole = async (id: string, role: string) => {
    await authFetch(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }).catch(
      (e) => alert(e instanceof Error ? e.message : 'Failed'),
    );
    load();
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this user? This cannot be undone.')) return;
    try {
      await authFetch(`/users/${id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to delete');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-6 text-2xl font-semibold">Users</h1>
      {users === null ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="w-40">Role</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.email}</TableCell>
                  <TableCell className="text-muted-foreground">{u.name ?? '—'}</TableCell>
                  <TableCell>
                    <Select value={u.role} onValueChange={(v) => changeRole(u.id, v)}>
                      <SelectTrigger className="h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLES.map((r) => (
                          <SelectItem key={r} value={r}>
                            {r}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => remove(u.id)}
                      disabled={u.id === user?.id}
                      title={u.id === user?.id ? 'You cannot delete yourself' : 'Delete user'}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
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
