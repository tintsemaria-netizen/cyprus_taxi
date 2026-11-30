'use client';

import { BackArrow } from '@/components/BackArrow';

// The driver's support pages (2026-11-30): a plain top line with the back arrow «‹» and a title.
export function DriverSupportShell({ title, back, children }: { title: React.ReactNode; back: string; children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-page">
      <header className="sticky top-0 z-30 flex items-center gap-1 border-b border-edge bg-page px-2 py-2" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.5rem)' }}>
        <BackArrow fallback={back} />
        <h1 className="truncate text-base font-bold">{title}</h1>
      </header>
      <main className="mx-auto max-w-xl px-4 py-4">{children}</main>
    </div>
  );
}
