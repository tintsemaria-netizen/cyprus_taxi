import { prisma } from '@/lib/db';
import { apiOk, Errors } from '@/lib/http';
import { earningsSummary, earningsDaily } from '@/server/driver/earnings';
import { driverAnalytics, mondayOf } from '@/server/driver/analytics';
import { dutyToday, orderKmInWindow } from '@/server/driver/duty';
import { driverWindow } from '@/server/driver/window';
import { listDriverTrips } from '@/server/driver/trips';
import { nicosiaDayKey, nicosiaMidnightUtc, startOfNicosiaDay } from '@/lib/timezone';

// Driver reports are ONE shared tool (2026-11-20, operator): the driver sees his own, the admin sees
// any driver's, and a fleet owner (next) will see his own drivers'. Every role's route only decides
// WHICH driver it may look at, then calls these — the figures and their shapes are identical.

/** Earnings for today / week / month (or a custom window): summary + per-day bars. */
export async function reportEarnings(driverId: string, url: URL) {
  const w = driverWindow(url.searchParams.get('range'), url.searchParams.get('from'), url.searchParams.get('to'));
  // Not done (driver-cancelled + missed offers) for the ✓ / ✕ tile, as on the today card (2026-11-21).
  const days = w.range === 'week' ? 7 : w.range === 'month' ? 30 : w.range === 'today' ? 1 : 0;
  const [summary, daily, an] = await Promise.all([
    earningsSummary(driverId, w.from, w.to), earningsDaily(driverId, w.from, w.to),
    days ? driverAnalytics(driverId, nicosiaDayKey(w.from), days) : Promise.resolve(null),
  ]);
  // His fleet now (2026-11-30): its owner receives the card money of his trips — said under the card tile.
  const d = await prisma.driver.findUnique({ where: { id: driverId }, select: { fleet: { select: { name: true, active: true } } } });
  return { range: w.range, summary, daily, notDone: an ? an.driverCanceled.count + an.missedOffers.count : null, cardToFleet: d?.fleet?.active ? d.fleet.name : null };
}

/** Hours online, on orders and km — today and Monday → Sunday of this week. */
export async function reportDuty(driverId: string, now: Date = new Date()) {
  return dutyToday(driverId, startOfNicosiaDay(now), nicosiaMidnightUtc(mondayOf(nicosiaDayKey(now))), now);
}

/** Done / not done for a Cyprus day or the Monday–Sunday week around it. */
export async function reportAnalytics(driverId: string, url: URL) {
  const raw = url.searchParams.get('day');
  const day = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : nicosiaDayKey(new Date());
  const week = url.searchParams.get('period') === 'week';
  return driverAnalytics(driverId, week ? mondayOf(day) : day, week ? 7 : 1);
}

/** CSV statement of one driver's trips in a window (amounts never converted between currencies). */
export async function reportStatementCsv(driverId: string, url: URL, label = 'driver'): Promise<Response> {
  const w = driverWindow(url.searchParams.get('range'), url.searchParams.get('from'), url.searchParams.get('to'));
  const rows: string[] = [];
  rows.push(['date_utc', 'reference', 'pickup', 'dropoff', 'class', 'passengers', 'status', 'fare_label', 'amount', 'currency', 'payment'].map(csvCell).join(','));
  let cursor: string | undefined;
  let guard = 0;
  do {
    const page = await listDriverTrips(driverId, { from: w.from, to: w.to, limit: 50, cursor });
    for (const t of page.items) {
      rows.push([
        t.at, t.reference, t.pickupLabel, t.dropoffLabel, t.vClass, t.passengerCount, t.driverStatus,
        t.fare.label, t.fare.cents != null ? (t.fare.cents / 100).toFixed(2) : '', t.fare.currency, t.payment ?? '',
      ].map(csvCell).join(','));
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor && ++guard < 40); // cap ~2000 rows
  const generatedAt = new Date().toISOString();
  const body = `# IL-Y ${label} statement · range=${w.range} · days=Europe/Nicosia · timestamps=UTC · generated=${generatedAt}\n${rows.join('\n')}\n`;
  const safe = label.replace(/[^a-z0-9-]/gi, '').slice(0, 30) || 'driver';
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="il-y-${safe}-${w.range}-${generatedAt.slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}

/** Monthly statement (2026-11-28, operator: «выписка за месяц для налоговой»): one Cyprus calendar month —
 *  earnings by currency (cash / card), trips done and not done, hours online, km on orders, per day. Shared by the
 *  driver, the admin and the fleet owner; the screen prints it to PDF. `month` = YYYY-MM (default: this month). */
export async function reportMonthly(driverId: string, url: URL) {
  const raw = url.searchParams.get('month');
  const nowKey = nicosiaDayKey(new Date()).slice(0, 7);
  const month = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) && raw <= nowKey ? raw : nowKey;
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const from = nicosiaMidnightUtc(first), end = nicosiaMidnightUtc(next);
  const to = end > new Date() ? new Date() : end;
  const days = Math.round((end.getTime() - from.getTime()) / 86_400_000);
  const [summary, daily, an, km, d] = await Promise.all([
    earningsSummary(driverId, from, to), earningsDaily(driverId, from, to), driverAnalytics(driverId, first, days),
    orderKmInWindow(driverId, from, to),
    prisma.driver.findUnique({ where: { id: driverId }, select: { publicName: true, phone: true, bindings: { where: { endedAt: null }, select: { vehicle: { select: { plate: true, make: true, model: true } } }, take: 1 } } }),
  ]);
  return {
    month, from: from.toISOString(), to: to.toISOString(), generatedAt: new Date().toISOString(),
    driver: d ? { name: d.publicName, phone: d.phone, vehicle: d.bindings[0] ? `${d.bindings[0].vehicle.make} ${d.bindings[0].vehicle.model} · ${d.bindings[0].vehicle.plate}` : null } : null,
    summary, daily, km,
    notDone: an.driverCanceled.count + an.missedOffers.count,
  };
}

export function csvCell(v: string | number | null): string {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralize spreadsheet formula injection
  if (/[",\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export interface DriverFigures {
  driverId: string;
  onlineSec: number; onTripSec: number; km: number; onlineNow: boolean;
  weekSec: number; weekKm: number;
  done: number; notDone: number; earnedCents: number;
}

/** Today + this week at a glance, for a list of drivers (admin list, fleet owner's list). */
export async function driverFigures(driverIds: string[], now: Date = new Date()): Promise<DriverFigures[]> {
  const today = nicosiaDayKey(now);
  return Promise.all(driverIds.map(async (driverId) => {
    const [duty, an] = await Promise.all([reportDuty(driverId, now), driverAnalytics(driverId, today, 1)]);
    return {
      driverId,
      onlineSec: duty.onlineSec, onTripSec: duty.onTripSec, km: duty.km, onlineNow: duty.onlineNow,
      weekSec: duty.weekSec, weekKm: duty.weekKm,
      done: an.completed.count, notDone: an.driverCanceled.count + an.missedOffers.count, earnedCents: an.completed.cents,
    };
  }));
}

export async function driverExists(driverId: string): Promise<boolean> {
  return !!(await prisma.driver.findUnique({ where: { id: driverId }, select: { id: true } }));
}

/** One driver's report part as an HTTP response — the caller has already checked it may see him. */
export async function driverReportResponse(driverId: string, part: string, url: URL): Promise<Response> {
  switch (part) {
    case 'earnings': return apiOk(await reportEarnings(driverId, url));
    case 'duty': return apiOk(await reportDuty(driverId));
    case 'analytics': return apiOk(await reportAnalytics(driverId, url));
    case 'monthly': return apiOk(await reportMonthly(driverId, url));
    // His trips by day and one trip with its route (2026-11-28, operator) — the driver's own «Поездки», read-only.
    case 'trips': {
      const { listDriverTrips } = await import('@/server/driver/trips');
      return apiOk(await listDriverTrips(driverId, { limit: Math.min(50, Number(url.searchParams.get('limit') ?? 20)), cursor: url.searchParams.get('cursor') ?? undefined }));
    }
    case 'trip': {
      const { driverTripDetail } = await import('@/server/driver/trips');
      const d = await driverTripDetail(driverId, url.searchParams.get('id') ?? '');
      return d ? apiOk({ ...d, canResume: false, canSettle: false }) : Errors.notFound();
    }
    case 'export': {
      const d = await prisma.driver.findUnique({ where: { id: driverId }, select: { user: { select: { login: true } } } });
      return reportStatementCsv(driverId, url, d?.user.login ?? 'driver');
    }
    default: return Errors.notFound();
  }
}

/** A driver's header (name, phone, status, car) for the per-driver report screens. */
export async function driverHead(driverId: string) {
  const d = await prisma.driver.findUnique({ where: { id: driverId }, include: { user: true, bindings: { where: { endedAt: null }, include: { vehicle: true } } } });
  if (!d) return null;
  const v = d.bindings[0]?.vehicle;
  // His documents with dates (2026-11-24): the same list the driver sees, for the admin's and the fleet owner's report.
  const { driverDocuments } = await import('@/server/driver/documents');
  const docs = await driverDocuments({ applicationId: d.applicationId });
  return { id: d.id, login: d.user.login.split('~')[0], publicName: d.publicName, phone: d.phone, active: d.active && d.user.active, onDuty: d.onDuty, fleetId: d.fleetId, vehicle: v ? { plate: v.plate, label: `${v.make} ${v.model}` } : null, documents: docs.available ? docs.documents : null };
}
