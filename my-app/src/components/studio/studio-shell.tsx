'use client';

import { useAuth } from '@/components/providers/auth-provider';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { LogOut, Home, Upload, Video } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React from 'react';

const NAV_ITEMS = [
  { label: 'Dashboard', icon: Home, href: '/studio' },
  { label: 'Upload', icon: Upload, href: '/studio/upload' },
  { label: 'My Videos', icon: Video, href: '/studio/videos' },
];

export default function StudioShell({ children }: { children: React.ReactNode }) {
  const { user, logout, status } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  if (status !== 'authenticated') {
    return null;
  }

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="border-b px-4 py-3">
          <Link href="/studio" className="text-sm font-semibold">
            Creator Studio
          </Link>
          <p className="text-xs text-muted-foreground">{user?.email}</p>
        </SidebarHeader>
        <SidebarContent>
          <nav className="space-y-2 px-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Button key={item.href} asChild variant="ghost" className="w-full justify-start">
                  <Link href={item.href}>
                    <Icon className="mr-2 h-4 w-4" />
                    {item.label}
                  </Link>
                </Button>
              );
            })}
          </nav>
        </SidebarContent>
        <div className="border-t p-4">
          <Button onClick={handleLogout} variant="outline" className="w-full justify-start">
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        </div>
      </Sidebar>
      <SidebarInset>
        <div className="flex h-screen flex-col">
          <div className="border-b px-4 py-3">
            <SidebarTrigger />
          </div>
          <div className="flex-1 overflow-auto">{children}</div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
