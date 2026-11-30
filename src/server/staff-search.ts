import { prisma } from '@/lib/db';
import { latinVariants } from '@/lib/translit';
export { latinVariants };

// Staff search «🔍» (2026-11-29, operator: «раздел поиск с лупой … всё что угодно в системе»).
// One server function for the admin and the dispatcher (the fleet owner has no search — operator 2026-11-29); each sees only what his
// role may open. Phones are searched by digits but never returned in full (last 4 digits only).

export type SearchRole = 'ADMIN' | 'DISPATCHER';
export interface SearchHit {
  kind: 'booking' | 'driver' | 'passenger' | 'vehicle' | 'fleet' | 'application' | 'zone' | 'ticket' | 'news' | 'staff';
  id: string;
  title: string;
  sub: string | null;
  status: string | null;
  href: string | null;
  at: string | null;
}
/** `more`: there are more of this kind — the window loads the next ones when the list is scrolled to the end. */
export interface SearchResult { q: string; groups: { kind: SearchHit['kind']; hits: SearchHit[]; more: boolean }[] }

const TAKE = 15; // per kind; the window shows one kind at a time (tabs)
const ins = (s: string) => ({ contains: s, mode: 'insensitive' as const });

/** One text condition for every spelling of the query. */
const anyIns = (vs: string[], field: (v: string) => object) => vs.map(field);
/** «•••• 1234»: enough to tell two people apart on the phone, not the number itself. */
export const phoneTail = (p: string | null | undefined) => (p ? `•••• ${p.replace(/\D/g, '').slice(-4)}` : null);

// Phones (2026-11-29, operator): drivers' and applicants' numbers are shown in full to every admin; a client's number
// only to the superadmin (owner). Everyone else sees «•••• 1234».
export async function staffSearch(role: SearchRole, rawQ: string, owner = false,
  dispatcherPhones: { drivers: boolean; clients: boolean } = { drivers: false, clients: false },
  page?: { kind: SearchHit['kind']; offset: number }): Promise<SearchResult> {
  // One kind, the next part of it (scrolling the list in the window), or the first part of every kind.
  const want = (k: SearchHit['kind']) => !page || page.kind === k;
  const off = Math.max(0, Math.min(page?.offset ?? 0, 2000));
  const none = Promise.resolve([] as never[]);
  // A dispatcher sees what the superadmin allowed in Settings (2026-11-29).
  const staffTel = (p: string | null | undefined) => (role === 'ADMIN' || (role === 'DISPATCHER' && dispatcherPhones.drivers) ? p ?? null : phoneTail(p));
  const clientTel = (p: string | null | undefined) => ((role === 'ADMIN' && owner) || (role === 'DISPATCHER' && dispatcherPhones.clients) ? p ?? null : phoneTail(p));
  const q = rawQ.trim().slice(0, 80);
  if (q.length < 2) return { q, groups: [] };
  const digits = q.replace(/\D/g, '');
  const byPhone = digits.length >= 4 && digits.length >= q.replace(/[\s+()-]/g, '').length - 1; // mostly digits
  const plate = q.replace(/[\s-]/g, '').toUpperCase();
  // Plates are kept as «KXY 248»: «KXY248», «kxy 248» and «KXY-248» all find it.
  const plates = [...new Set([q.trim().toUpperCase().replace(/[\s-]+/g, ' '), plate, plate.replace(/^([A-Z]+)(\d+)/, '$1 $2')])];
  const vs = latinVariants(q);

  // Orders: number CY-…, addresses, passenger name; phone by digits.
  const bookingWhere = {
    AND: [
      { OR: [
        { reference: ins(q) }, { reference: ins(plate) },
        ...anyIns(vs, (v) => ({ pickupLabel: ins(v) })), ...anyIns(vs, (v) => ({ dropoffLabel: ins(v) })), ...anyIns(vs, (v) => ({ stopLabel: ins(v) })),
        ...anyIns(vs, (v) => ({ passengerName: ins(v) })),
        ...(byPhone ? [{ phone: { contains: digits } }] : []),
        { assignments: { some: { OR: [...anyIns(plates, (v) => ({ vehiclePlate: ins(v) })), ...anyIns(vs, (v) => ({ driverPublicName: ins(v) }))] } } },
      ] },
    ],
  };
  const driverWhere = {
    AND: [
      { OR: [
        ...anyIns(vs, (v) => ({ publicName: ins(v) })), ...anyIns(vs, (v) => ({ user: { displayName: ins(v) } })), { user: { login: ins(q) } },
        ...(byPhone ? [{ phone: { contains: digits } }] : []),
        ...anyIns(plates, (v) => ({ bindings: { some: { vehicle: { plate: ins(v) } } } })),
      ] },
    ],
  };
  const vehicleWhere = {
    AND: [
      { OR: [...anyIns(plates, (v) => ({ plate: ins(v) })), ...anyIns(vs, (v) => ({ make: ins(v) })), ...anyIns(vs, (v) => ({ model: ins(v) })), { vin: ins(plate) }] },
    ],
  };

  const [bookings, drivers, vehicles] = await Promise.all([
    !want('booking') ? none : prisma.booking.findMany({
      where: bookingWhere, orderBy: { requestedAt: 'desc' }, skip: off, take: TAKE + 1,
      select: { id: true, reference: true, status: true, pickupLabel: true, dropoffLabel: true, requestedAt: true, scheduledAt: true,
        assignments: { orderBy: { assignedAt: 'desc' }, take: 1, select: { driverId: true, driverPublicName: true, vehiclePlate: true } } },
    }),
    !want('driver') ? none : prisma.driver.findMany({
      where: driverWhere, orderBy: [{ publicName: 'asc' }, { id: 'asc' }], skip: off, take: TAKE + 1,
      select: { id: true, publicName: true, phone: true, active: true, onDuty: true,
        bindings: { where: { endedAt: null }, take: 1, select: { vehicle: { select: { plate: true } } } } },
    }),
    !want('vehicle') ? none : prisma.vehicle.findMany({
      where: vehicleWhere, orderBy: [{ plate: 'asc' }, { id: 'asc' }], skip: off, take: TAKE + 1,
      select: { id: true, plate: true, make: true, model: true, color: true, vClass: true, active: true },
    }),
  ]);

  const groups: SearchResult['groups'] = [];
  const push = (kind: SearchHit['kind'], hits: SearchHit[]) => { if (hits.length) groups.push({ kind, hits: hits.slice(0, TAKE), more: hits.length > TAKE }); };

  push('booking', bookings.map((b) => {
    const a = b.assignments[0];
    return {
      kind: 'booking', id: b.id, title: b.reference, status: b.status,
      sub: `${b.pickupLabel} → ${b.dropoffLabel}${a ? ` · ${a.driverPublicName} · ${a.vehiclePlate}` : ''}`,
      at: (b.scheduledAt ?? b.requestedAt).toISOString(),
      href: `/dispatch/bookings/${b.id}`,
    };
  }));
  push('driver', drivers.map((d) => ({
    kind: 'driver', id: d.id, title: d.publicName,
    sub: [d.bindings[0]?.vehicle.plate, staffTel(d.phone)].filter(Boolean).join(' · ') || null,
    status: !d.active ? 'INACTIVE' : d.onDuty ? 'ON_DUTY' : 'OFF_DUTY', at: null,
    href: role === 'ADMIN' ? `/admin/drivers/${d.id}` : null,
  })));
  push('vehicle', vehicles.map((v) => ({
    kind: 'vehicle', id: v.id, title: v.plate, sub: `${v.make} ${v.model} · ${v.color} · ${v.vClass}`,
    status: v.active ? null : 'INACTIVE', at: null,
    href: role === 'ADMIN' ? `/admin/vehicles/${v.id}/documents` : null,
  })));

  if (role === 'ADMIN') {
    const zonesWanted = want('zone') && off === 0; // zones come from three lists: first part only
    const [pax, fleets, apps, zones] = await Promise.all([
      !want('passenger') ? none : prisma.passenger.findMany({
        where: { OR: [...anyIns(vs, (v) => ({ name: ins(v) })), { email: ins(q) }, ...(byPhone ? [{ phone: { contains: digits } }] : [])] },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: off, take: TAKE + 1, select: { id: true, name: true, email: true, phone: true },
      }),
      !want('fleet') ? none : prisma.fleet.findMany({ where: { OR: [...anyIns(vs, (v) => ({ name: ins(v) })), ...anyIns(vs, (v) => ({ owner: { displayName: ins(v) } }))] }, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip: off, take: TAKE + 1, select: { id: true, name: true, active: true, owner: { select: { displayName: true } } } }),
      !want('application') ? none : prisma.driverApplication.findMany({
        where: { status: { not: 'DRAFT' }, applicant: { OR: [...anyIns(vs, (v) => ({ legalName: ins(v) })), { email: ins(q) }, ...(byPhone ? [{ phone: { contains: digits } }] : [])] } },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], skip: off, take: TAKE + 1, select: { id: true, status: true, submittedAt: true, applicant: { select: { legalName: true, phone: true } } },
      }),
      !zonesWanted ? none : prisma.noGoZone.findMany({ where: { OR: anyIns(vs, (v) => ({ name: ins(v) })) }, take: TAKE + 1, select: { id: true, name: true, kind: true, active: true } }),
    ]);
    const [fixed, mins] = await Promise.all([
      !zonesWanted ? none : prisma.fixedFareZone.findMany({ where: { OR: anyIns(vs, (v) => ({ name: ins(v) })) }, take: TAKE + 1, select: { id: true, name: true } }),
      !zonesWanted ? none : prisma.minFareZone.findMany({ where: { OR: anyIns(vs, (v) => ({ name: ins(v) })) }, take: TAKE + 1, select: { id: true, name: true } }),
    ]);
    push('passenger', pax.map((p) => ({
      kind: 'passenger', id: p.id, title: p.name || p.email || clientTel(p.phone) || '—',
      sub: [p.name ? p.email : null, clientTel(p.phone)].filter(Boolean).join(' · ') || null, status: null, at: null,
      // The passengers page opens with this person found (?q=).
      href: `/admin/passengers?q=${encodeURIComponent(p.email || p.name || p.phone?.slice(-4) || '')}`,
    })));
    push('fleet', fleets.map((f) => ({ kind: 'fleet', id: f.id, title: f.name, sub: f.owner.displayName, status: f.active ? null : 'INACTIVE', at: null, href: '/admin/fleets' })));
    push('application', apps.map((a) => ({
      kind: 'application', id: a.id, title: a.applicant.legalName || staffTel(a.applicant.phone) || '—', sub: staffTel(a.applicant.phone),
      status: a.status, at: a.submittedAt?.toISOString() ?? null, href: `/admin/applications/${a.id}`,
    })));
    const zoneHref: Record<string, string> = { NOGO: '/admin/no-go', POINT: '/admin/pickup-points', STAND: '/admin/stands' };
    push('zone', [
      ...zones.map((z) => ({ kind: 'zone' as const, id: z.id, title: z.name, sub: z.kind, status: z.active ? null : 'INACTIVE', at: null, href: zoneHref[z.kind] ?? '/admin/no-go' })),
      ...fixed.map((z) => ({ kind: 'zone' as const, id: z.id, title: z.name, sub: 'FIXED', status: null, at: null, href: '/admin/fixed-prices' })),
      ...mins.map((z) => ({ kind: 'zone' as const, id: z.id, title: z.name, sub: 'MIN', status: null, at: null, href: '/admin/min-fares' })),
    ]);

    // «Лупа находит всё» (2026-11-30, operator): tickets (number «#12», the item, any message), announcements (subject or
    // text) and — the superadmin only — staff members (login or name).
    const num = /^#?\d{1,7}$/.test(q.trim()) ? Number(q.trim().replace('#', '')) : null;
    const [tickets, news, staff] = await Promise.all([
      !want('ticket') ? none : prisma.supportTicket.findMany({
        where: { OR: [...(num != null ? [{ number: num }] : []), ...anyIns(vs, (v) => ({ itemWhat: ins(v) })), ...anyIns(vs, (v) => ({ messages: { some: { body: ins(v) } } }))] },
        orderBy: [{ lastMessageAt: 'desc' }, { id: 'asc' }], skip: off, take: TAKE + 1,
        select: { id: true, number: true, kind: true, status: true, itemWhat: true, openedBy: true, lastMessageAt: true, messages: { orderBy: { createdAt: 'asc' }, take: 1, where: { internal: false }, select: { body: true } } },
      }),
      !want('news') ? none : prisma.driverNews.findMany({
        where: { OR: [...anyIns(vs, (v) => ({ title: ins(v) })), ...anyIns(vs, (v) => ({ body: ins(v) }))] },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: off, take: TAKE + 1, select: { id: true, title: true, body: true, createdAt: true },
      }),
      !want('staff') || !owner ? none : prisma.staffUser.findMany({
        where: { role: { in: ['ADMIN', 'DISPATCHER', 'ACCOUNTANT'] }, OR: [{ login: ins(q) }, ...anyIns(vs, (v) => ({ displayName: ins(v) }))] },
        orderBy: [{ displayName: 'asc' }, { id: 'asc' }], skip: off, take: TAKE + 1, select: { id: true, login: true, displayName: true, role: true, isOwner: true, active: true },
      }),
    ]);
    push('ticket', tickets.map((x) => ({
      kind: 'ticket', id: x.id, title: `#${x.number} · ${x.itemWhat ?? x.messages[0]?.body?.slice(0, 60) ?? x.kind}`, sub: `${x.kind} · ${x.openedBy}`,
      status: `T_${x.status}`, at: x.lastMessageAt.toISOString(), href: `/admin/tickets/${x.id}`,
    })));
    push('news', news.map((x) => ({ kind: 'news', id: x.id, title: x.title, sub: x.body.slice(0, 80), status: null, at: x.createdAt.toISOString(), href: '/admin/news' })));
    push('staff', staff.map((x) => ({ kind: 'staff', id: x.id, title: x.displayName, sub: `@${x.login} · ${x.isOwner ? 'OWNER' : x.role}`, status: x.active ? null : 'INACTIVE', at: null, href: '/admin/staff' })));
  }
  return { q, groups };
}
