'use client';

import { useRef, useState, useEffect } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CategoryPill {
  id: string;
  name: string;
  slug: string;
}

interface CategoryBarProps {
  categories: CategoryPill[];
  /** slug of the currently-selected category (highlights its pill), or null */
  activeSlug?: string | null;
  /** show the "All" pill (root level only) */
  showAll?: boolean;
}

export function CategoryBar({ categories, activeSlug = null, showAll = false }: CategoryBarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(false);

  const checkScroll = () => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    setShowLeftArrow(scrollLeft > 0);
    setShowRightArrow(scrollLeft < scrollWidth - clientWidth - 10);
  };

  useEffect(() => {
    checkScroll();
    const ref = scrollRef.current;
    ref?.addEventListener('scroll', checkScroll);
    window.addEventListener('resize', checkScroll);
    return () => {
      ref?.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
    };
  }, [categories]);

  const scroll = (direction: 'left' | 'right') => {
    scrollRef.current?.scrollBy({ left: direction === 'left' ? -200 : 200, behavior: 'smooth' });
  };

  const pillClass = (active: boolean) =>
    cn(
      'shrink-0 rounded-md border px-4 py-1.5 text-sm font-medium transition-colors',
      active
        ? 'border-primary bg-primary text-primary-foreground'
        : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
    );

  return (
    <div className="sticky top-16 z-20 border-b bg-background">
      <div className="relative mx-auto max-w-7xl px-4">
        {showLeftArrow && (
          <button
            onClick={() => scroll('left')}
            className="absolute left-0 top-1/2 z-10 -translate-y-1/2 bg-gradient-to-r from-background via-background to-transparent py-3 pl-2 pr-6"
            aria-label="Scroll left"
          >
            <ChevronLeft className="h-5 w-5 text-muted-foreground" />
          </button>
        )}

        <div ref={scrollRef} className="scrollbar-hide flex gap-2 overflow-x-auto py-3">
          {showAll && (
            <Link href="/" className={pillClass(!activeSlug)}>
              All
            </Link>
          )}
          {categories.map((category) => (
            <Link
              key={category.id}
              href={`/?category=${category.slug}`}
              className={pillClass(activeSlug === category.slug)}
            >
              {category.name}
            </Link>
          ))}
        </div>

        {showRightArrow && (
          <button
            onClick={() => scroll('right')}
            className="absolute right-0 top-1/2 z-10 -translate-y-1/2 bg-gradient-to-l from-background via-background to-transparent py-3 pl-6 pr-2"
            aria-label="Scroll right"
          >
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </button>
        )}
      </div>
    </div>
  );
}
