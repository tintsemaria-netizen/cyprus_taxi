'use client';

import { useEffect } from 'react';
import { applyOwnTariff } from '@/lib/tariff';
import { useRefreshOnReturn } from '@/components/useRefreshOnReturn';

// Admin «Тарифы» (2026-11-29): the app's estimate and the driver's GPS meter use the same active markup / XL as the
// server. Loaded once and again when an installed app comes back to the screen. Nothing changes until it loads
// (the built-in values = version 0).
export function TariffSync() {
  const load = () => {
    void fetch('/api/v1/public/config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const t = (j?.data ?? j)?.tariff as { version: number; markupPct: number; xlPct: number } | undefined;
        if (t && Number.isFinite(t.markupPct) && Number.isFinite(t.xlPct)) applyOwnTariff(t, t.version);
      })
      .catch(() => {});
  };
  useEffect(load, []);
  useRefreshOnReturn(load);
  return null;
}
