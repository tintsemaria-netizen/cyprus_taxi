import { apiOk, Errors, clientIp } from '@/lib/http';
import { config } from '@/lib/config';
import { rateLimit } from '@/lib/rate-limit';
import { driverForToken } from '@/server/driver-books';
import { driverHead, driverReportResponse, reportMonthly } from '@/server/reports/driver-report';
import { activeTariff } from '@/server/tariff-store';

export const dynamic = 'force-dynamic';

// The driver's accountant (2026-11-30): read-only figures of ONE driver, by the private link's token (header
// x-books-token — the page takes it from the link's #fragment). The same shared report functions the driver, the
// admin and the fleet owner use. Parts: head, earnings (?range=custom&from=&to=), monthly (?month=), export (CSV).
export async function GET(req: Request, { params }: { params: Promise<{ part: string }> }) {
  const rl = await rateLimit('books-view', clientIp(req, config.trustedProxyHops), 120, 60);
  if (!rl.ok) return Errors.throttled(rl.retryAfter);
  const who = await driverForToken(req.headers.get('x-books-token'));
  if (!who) return Errors.notFound('This link does not work any more.');
  const { part } = await params;
  if (part === 'head') {
    const h = await driverHead(who.driverId);
    if (!h) return Errors.notFound();
    // Name and car only — no phone, documents or login for the accountant.
    return apiOk({ name: h.publicName, vehicle: h.vehicle, email: who.email, commissionPct: activeTariff().values.commissionPct ?? 0 });
  }
  // The monthly statement without the driver's phone (2026-11-30, operator: «номер там не нужен»): name and car only.
  if (part === 'monthly') {
    const s = await reportMonthly(who.driverId, new URL(req.url));
    return apiOk({ ...s, driver: s.driver ? { ...s.driver, phone: null } : null });
  }
  if (!['earnings', 'export'].includes(part)) return Errors.notFound();
  return driverReportResponse(who.driverId, part, new URL(req.url));
}
