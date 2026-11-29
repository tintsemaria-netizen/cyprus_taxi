import { prisma } from '@/lib/db';
import { latinVariants } from '@/lib/translit';
export { latinVariants };

// Staff search «🔍» (2026-11-29, operator: «раздел поиск с лупой … всё что угодно в системе»).
// One server function for the admin, the dispatcher and the fleet owner; each sees only what his
// role may open. Phones are searched by digits but never returned in full (last 4 digits only).

export type SearchRole = 'ADMIN' | 'DISPATCHER' | 'FLEET_OWNER';
export interface SearchHit {
  kind: 'booking' | 'driver' | 'passenger' | 'vehicle' | 'fleet' | 'application' | 'zone';
  id: string;
  title: string;
  sub: string | null;
  status: string | null;
  href: string | null;
  at: string | null;
}
export interface SearchResult { q: string; groups: { kind: SearchHit['kind']; hits: SearchHit[] }[] }

const TAKE = 6;
const ins = (s: string) => ({ contains: s, mode: 'insensitive' as const });

/** One text condition for every spelling of the query. */
const anyIns = (vs: string[], field: (v: string) => object) => vs.map(field);
/** «•••• 1234»: enough to tell two people apart on the phone, not the number itself. */
export const phoneTail = (p: string | null | undefined) => (p ? `•••• ${p.replace(/\D/g, '').slice(-4)}` : null);

// The superadmin (owner) sees full numbers in the results (2026-11-29, operator: option 1); everyone else «•••• 1234».
export async function staffSearch(role: SearchRole, rawQ: string, fleetId?: string, owner = false): Promise<SearchResult> {
  const tel = (p: string | null | undefined) => (owner ? p ?? null : phoneTail(p));
  const q = rawQ.trim().slice(0, 80);
  if (q.length < 2) return { q, groups: [] };
  const digits = q.replace(/\D/g, '');
  const byPhone = digits.length >= 4 && digits.length >= q.replace(/[\s+()-]/g, '').length - 1; // mostly digits
  const plate = q.replace(/[\s-]/g, '').toUpperCase();
  const fleet = role === 'FLEET_OWNER';
  const vs = latinVariants(q);
  if (fleet && !fleetId) return { q, groups: [] };

  // Orders: number CY-…, addresses, passenger name; phone by digits (not for the fleet owner).
  const bookingWhere = {
    AND: [
      { OR: [
        { reference: ins(q) }, { reference: ins(plate) },
        ...anyIns(vs, (v) => ({ pickupLabel: ins(v) })), ...anyIns(vs, (v) => ({ dropoffLabel: ins(v) })), ...anyIns(vs, (v) => ({ stopLabel: ins(v) })),
        ...(fleet ? [] : anyIns(vs, (v) => ({ passengerName: ins(v) }))),
        ...(byPhone && !fleet ? [{ phone: { contains: digits } }] : []),
        { assignments: { some: { OR: [{ vehiclePlate: ins(plate) }, ...anyIns(vs, (v) => ({ driverPublicName: ins(v) }))] } } },
      ] },
      ...(fleet ? [{ assignments: { some: { driver: { fleetId } } } }] : []),
    ],
  };
  const driverWhere = {
    AND: [
      { OR: [
        ...anyIns(vs, (v) => ({ publicName: ins(v) })), ...anyIns(vs, (v) => ({ user: { displayName: ins(v) } })), { user: { login: ins(q) } },
        ...(byPhone ? [{ phone: { contains: digits } }] : []),
        { bindings: { some: { vehicle: { plate: ins(plate) } } } },
      ] },
      ...(fleet ? [{ fleetId }] : []),
    ],
  };
  const vehicleWhere = {
    AND: [
      { OR: [{ plate: ins(plate) }, ...anyIns(vs, (v) => ({ make: ins(v) })), ...anyIns(vs, (v) => ({ model: ins(v) })), { vin: ins(plate) }] },
      ...(fleet ? [{ fleetId }] : []),
    ],
  };

  const [bookings, drivers, vehicles] = await Promise.all([
    prisma.booking.findMany({
      where: bookingWhere, orderBy: { requestedAt: 'desc' }, take: TAKE,
      select: { id: true, reference: true, status: true, pickupLabel: true, dropoffLabel: true, requestedAt: true, scheduledAt: true,
        assignments: { orderBy: { assignedAt: 'desc' }, take: 1, select: { driverId: true, driverPublicName: true, vehiclePlate: true } } },
    }),
    prisma.driver.findMany({
      where: driverWhere, orderBy: { publicName: 'asc' }, take: TAKE,
      select: { id: true, publicName: true, phone: true, active: true, onDuty: true,
        bindings: { where: { endedAt: null }, take: 1, select: { vehicle: { select: { plate: true } } } } },
    }),
    prisma.vehicle.findMany({
      where: vehicleWhere, orderBy: { plate: 'asc' }, take: TAKE,
      select: { id: true, plate: true, make: true, model: true, color: true, vClass: true, active: true },
    }),
  ]);

  const groups: SearchResult['groups'] = [];
  const push = (kind: SearchHit['kind'], hits: SearchHit[]) => { if (hits.length) groups.push({ kind, hits }); };

  push('booking', bookings.map((b) => {
    const a = b.assignments[0];
    return {
      kind: 'booking', id: b.id, title: b.reference, status: b.status,
      sub: `${b.pickupLabel} → ${b.dropoffLabel}${a ? ` · ${a.driverPublicName} · ${a.vehiclePlate}` : ''}`,
      at: (b.scheduledAt ?? b.requestedAt).toISOString(),
      // The fleet owner opens his driver's report (trips are there); staff open the order card.
      href: fleet ? (a ? `/fleet/drivers/${a.driverId}` : null) : `/dispatch/bookings/${b.id}`,
    };
  }));
  push('driver', drivers.map((d) => ({
    kind: 'driver', id: d.id, title: d.publicName,
    sub: [d.bindings[0]?.vehicle.plate, tel(d.phone)].filter(Boolean).join(' · ') || null,
    status: !d.active ? 'INACTIVE' : d.onDuty ? 'ON_DUTY' : 'OFF_DUTY', at: null,
    href: role === 'ADMIN' ? `/admin/drivers/${d.id}` : fleet ? `/fleet/drivers/${d.id}` : null,
  })));
  push('vehicle', vehicles.map((v) => ({
    kind: 'vehicle', id: v.id, title: v.plate, sub: `${v.make} ${v.model} · ${v.color} · ${v.vClass}`,
    status: v.active ? null : 'INACTIVE', at: null,
    href: role === 'ADMIN' ? `/admin/vehicles/${v.id}/documents` : fleet ? '/fleet' : null,
  })));

  if (role === 'ADMIN') {
    const [pax, fleets, apps, zones] = await Promise.all([
      prisma.passenger.findMany({
        where: { OR: [...anyIns(vs, (v) => ({ name: ins(v) })), { email: ins(q) }, ...(byPhone ? [{ phone: { contains: digits } }] : [])] },
        orderBy: { createdAt: 'desc' }, take: TAKE, select: { id: true, name: true, email: true, phone: true },
      }),
      prisma.fleet.findMany({ where: { OR: [...anyIns(vs, (v) => ({ name: ins(v) })), ...anyIns(vs, (v) => ({ owner: { displayName: ins(v) } }))] }, take: TAKE, select: { id: true, name: true, active: true, owner: { select: { displayName: true } } } }),
      prisma.driverApplication.findMany({
        where: { status: { not: 'DRAFT' }, applicant: { OR: [...anyIns(vs, (v) => ({ legalName: ins(v) })), { email: ins(q) }, ...(byPhone ? [{ phone: { contains: digits } }] : [])] } },
        orderBy: { updatedAt: 'desc' }, take: TAKE, select: { id: true, status: true, submittedAt: true, applicant: { select: { legalName: true, phone: true } } },
      }),
      prisma.noGoZone.findMany({ where: { OR: anyIns(vs, (v) => ({ name: ins(v) })) }, take: TAKE, select: { id: true, name: true, kind: true, active: true } }),
    ]);
    const [fixed, mins] = await Promise.all([
      prisma.fixedFareZone.findMany({ where: { OR: anyIns(vs, (v) => ({ name: ins(v) })) }, take: TAKE, select: { id: true, name: true } }),
      prisma.minFareZone.findMany({ where: { OR: anyIns(vs, (v) => ({ name: ins(v) })) }, take: TAKE, select: { id: true, name: true } }),
    ]);
    push('passenger', pax.map((p) => ({
      kind: 'passenger', id: p.id, title: p.name || p.email || tel(p.phone) || '—',
      sub: [p.name ? p.email : null, tel(p.phone)].filter(Boolean).join(' · ') || null, status: null, at: null,
      // The passengers page opens with this person found (?q=).
      href: `/admin/passengers?q=${encodeURIComponent(p.email || p.name || p.phone?.slice(-4) || '')}`,
    })));
    push('fleet', fleets.map((f) => ({ kind: 'fleet', id: f.id, title: f.name, sub: f.owner.displayName, status: f.active ? null : 'INACTIVE', at: null, href: '/admin/fleets' })));
    push('application', apps.map((a) => ({
      kind: 'application', id: a.id, title: a.applicant.legalName || tel(a.applicant.phone) || '—', sub: tel(a.applicant.phone),
      status: a.status, at: a.submittedAt?.toISOString() ?? null, href: `/admin/applications/${a.id}`,
    })));
    const zoneHref: Record<string, string> = { NOGO: '/admin/no-go', POINT: '/admin/pickup-points', STAND: '/admin/stands' };
    push('zone', [
      ...zones.map((z) => ({ kind: 'zone' as const, id: z.id, title: z.name, sub: z.kind, status: z.active ? null : 'INACTIVE', at: null, href: zoneHref[z.kind] ?? '/admin/no-go' })),
      ...fixed.map((z) => ({ kind: 'zone' as const, id: z.id, title: z.name, sub: 'FIXED', status: null, at: null, href: '/admin/fixed-prices' })),
      ...mins.map((z) => ({ kind: 'zone' as const, id: z.id, title: z.name, sub: 'MIN', status: null, at: null, href: '/admin/min-fares' })),
    ].slice(0, TAKE));
  }
  return { q, groups };
}
