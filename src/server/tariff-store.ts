import { prisma } from '@/lib/db';
import { config } from '@/lib/config';
import { applyOwnTariff, TARIFF_BASE, TARIFF } from '@/lib/tariff';
import { parseTariffValues, type TariffValues } from '@/lib/tariff-values';

// Admin «Тарифы» (2026-11-29, operator). The active version is read from the database and applied to the in-memory
// rules every process uses (estimate, GPS meter, stop waiting, cancel / no-show fees, co-rider discount). Every web and
// worker process re-reads it every 30 s, and at once after an approval in this process.

/** The values built into the code / server env — the starting point before any admin tariff. */
export const DEFAULT_TARIFF_VALUES: TariffValues = {
  markupPct: 5, xlPct: 40,
  lateCancelFeeCents: config.dispatch.lateCancelFeeCents, lateCancelAfterPaidMin: config.dispatch.lateCancelAfterPaidMin,
  prebookCancelFeeCents: config.dispatch.prebookCancelFeeCents, prebookCancelMin: config.dispatch.prebookCancelMin,
  shareDiscountPct: config.share.discountPct, shareNoShowFeeCents: config.share.noShowFeeCents, commissionPct: 0,
};

let active: { version: number; values: TariffValues } = { version: 0, values: { ...DEFAULT_TARIFF_VALUES } };

export function activeTariff(): { version: number; values: TariffValues } {
  return active;
}

// `config` is typed read-only (as const) but is a plain object: the active tariff overwrites these few numbers so every
// existing reader (late-cancel, no-show, co-rider discount, the texts that read them) follows without changes.
const live = config as unknown as { dispatch: Record<string, number>; share: Record<string, number> };

export function applyTariff(values: TariffValues, version: number): void {
  applyOwnTariff(values, version);
  live.dispatch.lateCancelFeeCents = values.lateCancelFeeCents;
  live.dispatch.lateCancelAfterPaidMin = values.lateCancelAfterPaidMin;
  live.dispatch.prebookCancelFeeCents = values.prebookCancelFeeCents;
  live.dispatch.prebookCancelMin = values.prebookCancelMin;
  live.share.discountPct = values.shareDiscountPct;
  live.share.noShowFeeCents = values.shareNoShowFeeCents;
  active = { version, values };
}

/** Read the active version and apply it (no row = the defaults). Errors keep the last good tariff. */
export async function loadActiveTariff(): Promise<void> {
  try {
    const row = await prisma.tariffVersion.findFirst({ where: { status: 'ACTIVE' }, orderBy: { version: 'desc' } });
    if (!row) { if (active.version !== 0) applyTariff({ ...DEFAULT_TARIFF_VALUES }, 0); return; }
    if (row.version === active.version) return;
    const p = parseTariffValues(row.values);
    if (p.ok) applyTariff(p.values, row.version);
  } catch (e) {
    console.error('[tariff] load failed, keeping the current tariff', e);
  }
}

let timer: ReturnType<typeof setInterval> | null = null;
export function startTariffRefresh(): void {
  if (timer) return;
  void loadActiveTariff();
  timer = setInterval(() => void loadActiveTariff(), 30_000);
  timer.unref?.();
}

/** The published meter as shown read-only on the page (cents, per hour). */
export function regulatedMeter() {
  return {
    day: { ...TARIFF_BASE.day }, night: { ...TARIFF_BASE.night }, waitingPerHourCents: { ...TARIFF_BASE.waitingPerHourCents },
    luggagePieceCents: TARIFF.luggagePieceCents, holidaySurchargeCents: TARIFF.holidaySurchargeCents,
  };
}
