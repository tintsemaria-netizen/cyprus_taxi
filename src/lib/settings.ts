import { prisma } from './db';
import { config } from './config';
import { activeTariff } from '@/server/tariff-store';
import { DEMO_CYPRUS_POLYGON, LatLng } from './geo';

// Operator-configurable settings with safe defaults. Secrets are NEVER stored
// here or returned by settings APIs (SPEC §5).
export interface OperationalSettings {
  serviceAreaPolygon: LatLng[];
  scheduleMinMinutes: number;
  scheduleMaxDays: number;
  /** Pre-booking WITH a co-rider: at least this many minutes ahead (operator 2026-11-22: 3 h). */
  shareMinMinutes: number;
  /** Share board: a ride leaves the board this many minutes before pickup (operator 2026-11-22: 4 h). */
  shareBoardHideMinutes: number;
  /** «Попутчик»: arrival windows are offered in steps of this many minutes (operator 2026-11-24: 1 h). */
  shareSlotMinutes: number;
  /** «Попутчик» time choice (2026-11-25, operator): DEPART = departure hours (new); ARRIVE = «быть на месте с … до …»
   *  (the saved «Образец ПП: время прибытия», branch obrazec-pp-vremya-pribytiya). */
  shareTimeMode: 'DEPART' | 'ARRIVE';
  minStopDistanceMeters: number;
  gpsFreshSeconds: number;
  gpsStaleSeconds: number;
  supportPhone: string | null;
  supportEmail: string | null;
  /** Google review link (2026-11-17): a Place ID (ChIJ…) or a full https link. null = no review prompt. */
  googleReviewUrl: string | null;
  operatorName: string | null;
  /** The operator's address for the legal pages and «Поддержка» (2026-11-26; EU trader information). */
  operatorAddress: string | null;
  classes: { key: 'COMFORT' | 'XL'; label: string; maxPassengers: number }[];
  /** Phone numbers a dispatcher sees in full (2026-11-29, operator): set only by the superadmin. Off = «•••• 1234». */
  dispatcherDriverPhones: boolean;
  dispatcherClientPhones: boolean;
  /** Pre-booked pair re-planned from the car / reordered by the driver: a drop-off may get at most this many minutes later. */
  pairReplanMaxLateMin: number;
}

const DEFAULTS: OperationalSettings = {
  serviceAreaPolygon: DEMO_CYPRUS_POLYGON,
  scheduleMinMinutes: config.schedule.minMinutes,
  scheduleMaxDays: config.schedule.maxDays,
  shareMinMinutes: 180,
  shareBoardHideMinutes: 240,
  shareSlotMinutes: 60,
  shareTimeMode: 'DEPART',
  minStopDistanceMeters: config.minStopDistanceMeters,
  gpsFreshSeconds: config.gps.freshSeconds,
  gpsStaleSeconds: config.gps.staleSeconds,
  supportPhone: null,
  supportEmail: null,
  googleReviewUrl: null,
  operatorName: null,
  operatorAddress: null,
  classes: [
    { key: 'COMFORT', label: 'Comfort', maxPassengers: 4 },
    { key: 'XL', label: 'XL', maxPassengers: 6 },
  ],
  dispatcherDriverPhones: true,
  dispatcherClientPhones: true,
  pairReplanMaxLateMin: 15, // operator 2026-12-01: a pre-booked pair, not an ordinary ride
};

const KEY = 'operational';

export async function getSettings(): Promise<OperationalSettings> {
  const row = await prisma.setting.findUnique({ where: { key: KEY } });
  if (!row) return DEFAULTS;
  try {
    return { ...DEFAULTS, ...(JSON.parse(row.value) as Partial<OperationalSettings>) };
  } catch {
    return DEFAULTS;
  }
}

export async function saveSettings(patch: Partial<OperationalSettings>): Promise<OperationalSettings> {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await prisma.setting.upsert({
    where: { key: KEY },
    create: { key: KEY, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  });
  return next;
}

/** A Place ID becomes Google's «write a review» link; a full https link is used as given. */
export function reviewLink(v: string | null | undefined): string | null {
  const s = (v || '').trim();
  if (!s) return null;
  if (/^https:\/\//i.test(s)) return s;
  if (/^[A-Za-z0-9_-]{10,}$/.test(s)) return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(s)}`;
  return null;
}

// Safe public subset for GET /public/config.
export async function getPublicConfig() {
  const s = await getSettings();
  return {
    demoMode: config.demoMode,
    timezone: config.timezone,
    currency: config.currency,
    operatorName: s.operatorName,
    operatorAddress: s.operatorAddress,
    supportPhone: s.supportPhone,
    supportEmail: s.supportEmail,
    googleReviewUrl: reviewLink(s.googleReviewUrl),
    classes: s.classes,
    schedule: { minMinutes: s.scheduleMinMinutes, maxDays: s.scheduleMaxDays, shareMinMinutes: s.shareMinMinutes, shareSlotMinutes: s.shareSlotMinutes, shareTimeMode: s.shareTimeMode },
    serviceAreaPolygon: s.serviceAreaPolygon,
    fareWording: 'Metered fare estimate — settled with the driver',
    // Ride-share «Попутчик» (Task 022): offered on airport / intercity routes only.
    // Admin «Тарифы» (2026-11-29): the apps apply our markup / XL so the estimate and the GPS meter match the server.
    tariff: (() => { const t = activeTariff(); return { version: t.version, markupPct: t.values.markupPct, xlPct: t.values.xlPct }; })(),
    share: { discountPct: config.share.discountPct, defaultMaxExtraMin: config.share.defaultMaxExtraMin, defaultWaitMin: config.share.defaultWaitMin, termsVersion: config.share.termsVersion, termsMaxExtraMin: config.share.termsMaxExtraMin, noShowFeeCents: config.share.noShowFeeCents },
  };
}
