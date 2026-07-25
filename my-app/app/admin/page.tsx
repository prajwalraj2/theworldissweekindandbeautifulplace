'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Film, CheckCircle, Clock, ShieldAlert, XCircle, Users, FolderTree } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface Stats {
  videos: number;
  published: number;
  processing: number;
  pendingModeration: number;
  failed: number;
  users: number;
  categories: number;
}

export default function AdminDashboard() {
  const { authFetch, status } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    if (status === 'authenticated') authFetch<Stats>('/admin/stats').then(setStats).catch(() => {});
  }, [status, authFetch]);

  const cards = [
    { label: 'Total videos', value: stats?.videos, icon: Film },
    { label: 'Published', value: stats?.published, icon: CheckCircle },
    { label: 'Processing', value: stats?.processing, icon: Clock },
    { label: 'Pending review', value: stats?.pendingModeration, icon: ShieldAlert, href: '/admin/moderation' },
    { label: 'Failed', value: stats?.failed, icon: XCircle },
    { label: 'Users', value: stats?.users, icon: Users, href: '/admin/users' },
    { label: 'Categories', value: stats?.categories, icon: FolderTree, href: '/admin/categories' },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-6 text-2xl font-semibold">Dashboard</h1>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          const inner = (
            <Card className={c.href ? 'transition-colors hover:bg-accent/50' : ''}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">{c.label}</CardTitle>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent className="text-3xl font-bold">{c.value ?? '—'}</CardContent>
            </Card>
          );
          return c.href ? (
            <Link key={c.label} href={c.href}>
              {inner}
            </Link>
          ) : (
            <div key={c.label}>{inner}</div>
          );
        })}
      </div>
    </div>
  );
}
