import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db';
import { staffSearch, phoneTail, latinVariants } from '@/server/staff-search';

// Staff search «🔍» (2026-11-29): one function, each role sees only its part; phones never come back in full.
const dbUrl = process.env.DATABASE_URL || '';
let fleetId = '', otherFleetId = '', ownerId = '', otherOwnerId = '', mariaId = '', mariaFleet: string | null = null;

beforeAll(async () => {
  if (!new URL(dbUrl).pathname.endsWith('_test')) throw new Error('Refusing: not a _test database.');
  const maria = await prisma.driver.findFirst({ where: { publicName: 'Maria' } });
  if (!maria) throw new Error('fixture Maria missing');
  mariaId = maria.id; mariaFleet = maria.fleetId;
  const stamp = Date.now();
  const o1 = await prisma.staffUser.create({ data: { login: `srch-own1-${stamp}`, passwordHash: 'x', role: 'FLEET_OWNER', displayName: 'Search Owner 1' } });
  const o2 = await prisma.staffUser.create({ data: { login: `srch-own2-${stamp}`, passwordHash: 'x', role: 'FLEET_OWNER', displayName: 'Search Owner 2' } });
  ownerId = o1.id; otherOwnerId = o2.id;
  fleetId = (await prisma.fleet.create({ data: { name: `Searchfleet ${stamp}`, ownerId } })).id;
  otherFleetId = (await prisma.fleet.create({ data: { name: `Otherfleet ${stamp}`, ownerId: otherOwnerId } })).id;
  await prisma.driver.update({ where: { id: mariaId }, data: { fleetId } });
});
afterAll(async () => {
  await prisma.driver.update({ where: { id: mariaId }, data: { fleetId: mariaFleet } });
  await prisma.fleet.deleteMany({ where: { id: { in: [fleetId, otherFleetId] } } });
  await prisma.staffUser.deleteMany({ where: { id: { in: [ownerId, otherOwnerId] } } });
});

describe('staff search', () => {
  it('Cyrillic and Greek queries are also tried in Latin letters', async () => {
    expect(latinVariants('Мари')).toContain('mari');
    expect(latinVariants('Λεμεσός')).toContain('lemesos');
    const r = await staffSearch('ADMIN', 'Мари');
    expect(r.groups.find((g) => g.kind === 'driver')?.hits.map((h) => h.id)).toContain(mariaId);
  });

  it('too short a query finds nothing', async () => {
    expect((await staffSearch('ADMIN', 'M')).groups).toEqual([]);
  });

  it('admin finds a driver by name and by the last phone digits; a dispatcher sees the phone masked', async () => {
    const maria = await prisma.driver.findUniqueOrThrow({ where: { id: mariaId } });
    const byName = await staffSearch('ADMIN', 'mari');
    const hit = byName.groups.find((g) => g.kind === 'driver')?.hits.find((h) => h.id === mariaId);
    expect(hit?.href).toBe(`/admin/drivers/${mariaId}`);
    const tail = maria.phone.replace(/\D/g, '').slice(-6);
    const byPhone = await staffSearch('DISPATCHER', tail);
    const h2 = byPhone.groups.find((g) => g.kind === 'driver')?.hits.find((h) => h.id === mariaId);
    expect(h2).toBeTruthy();
    expect(JSON.stringify(byPhone)).not.toContain(maria.phone);
    expect(h2!.sub ?? '').toContain(phoneTail(maria.phone)!);
  });

  it('every admin sees a driver number in full; a client number only the superadmin', async () => {
    const maria = await prisma.driver.findUniqueOrThrow({ where: { id: mariaId } });
    const tail = maria.phone.replace(/\D/g, '').slice(-6);
    const adm = await staffSearch('ADMIN', tail);
    expect(adm.groups.find((g) => g.kind === 'driver')?.hits.find((h) => h.id === mariaId)?.sub ?? '').toContain(maria.phone);
    const pax = await prisma.passenger.findFirst({ where: { phone: { not: null } }, select: { id: true, phone: true } });
    if (!pax?.phone) return;
    const pt = pax.phone.replace(/\D/g, '').slice(-6);
    const plain = await staffSearch('ADMIN', pt);
    const hitPlain = plain.groups.find((g) => g.kind === 'passenger')?.hits.find((h) => h.id === pax.id);
    expect(hitPlain).toBeTruthy();
    expect(JSON.stringify(hitPlain)).not.toContain(pax.phone);
    const own = await staffSearch('ADMIN', pt, true);
    expect(own.groups.find((g) => g.kind === 'passenger')?.hits.find((h) => h.id === pax.id)?.sub ?? '').toContain(pax.phone);
  });

  it('a dispatcher sees full numbers only as the superadmin allows', async () => {
    const maria = await prisma.driver.findUniqueOrThrow({ where: { id: mariaId } });
    const tail = maria.phone.replace(/\D/g, '').slice(-6);
    const off = await staffSearch('DISPATCHER', tail, false, { drivers: false, clients: false });
    expect(JSON.stringify(off)).not.toContain(maria.phone);
    const on = await staffSearch('DISPATCHER', tail, false, { drivers: true, clients: false });
    expect(on.groups.find((g) => g.kind === 'driver')?.hits.find((h) => h.id === mariaId)?.sub ?? '').toContain(maria.phone);
  });

  it('a plate is found written with or without the space', async () => {
    for (const q of ['KXY248', 'kxy 248', 'KXY-248']) {
      const r = await staffSearch('ADMIN', q);
      expect(r.groups.find((g) => g.kind === 'vehicle')?.hits.map((h) => h.title), q).toContain('KXY 248');
    }
  });

  it('pages a kind: first 15 with «more», then the next part without repeats', async () => {
    const stamp = Date.now();
    const ids: string[] = [];
    for (let i = 0; i < 17; i++) ids.push((await prisma.vehicle.create({ data: { plate: `ZQP ${stamp % 1000}${String(i).padStart(2, '0')}`, make: 'Toyota', model: 'Prius', color: 'White', vClass: 'COMFORT', seats: 4 } })).id);
    try {
      const first = await staffSearch('ADMIN', `ZQP ${stamp % 1000}`);
      const g1 = first.groups.find((g) => g.kind === 'vehicle')!;
      expect(g1.hits).toHaveLength(15);
      expect(g1.more).toBe(true);
      const next = await staffSearch('ADMIN', `ZQP ${stamp % 1000}`, false, undefined, { kind: 'vehicle', offset: 15 });
      const g2 = next.groups.find((g) => g.kind === 'vehicle')!;
      expect(g2.hits).toHaveLength(2);
      expect(g2.more).toBe(false);
      expect(new Set([...g1.hits, ...g2.hits].map((h) => h.id)).size).toBe(17);
      expect(next.groups.map((g) => g.kind)).toEqual(['vehicle']);
    } finally { await prisma.vehicle.deleteMany({ where: { id: { in: ids } } }); }
  });

  it('admin finds fleets; the dispatcher sees no fleets / clients and gets no admin links', async () => {
    const a = await staffSearch('ADMIN', 'Searchfleet');
    expect(a.groups.find((g) => g.kind === 'fleet')?.hits.map((h) => h.id)).toContain(fleetId);
    const d = await staffSearch('DISPATCHER', 'mari');
    expect(d.groups.map((g) => g.kind)).not.toContain('fleet');
    expect(d.groups.map((g) => g.kind)).not.toContain('passenger');
    expect(d.groups.flatMap((g) => g.hits).every((h) => !h.href || h.href.startsWith('/dispatch/'))).toBe(true);
  });

  it('finds an order by its number', async () => {
    const b = await prisma.booking.findFirst({ orderBy: { requestedAt: 'desc' }, select: { id: true, reference: true } });
    if (!b) return;
    const r = await staffSearch('DISPATCHER', b.reference.toLowerCase());
    expect(r.groups.find((g) => g.kind === 'booking')?.hits.map((h) => h.id)).toContain(b.id);
  });

  it('finds a request by #number or text, an announcement, and staff only for the superadmin (2026-11-30)', async () => {
    const RUN = String(Date.now()).slice(-7);
    const t = await prisma.supportTicket.create({ data: { kind: 'LOST_ITEM', openedBy: 'PASSENGER', itemWhat: `Zontik${RUN}` } });
    const n = await prisma.driverNews.create({ data: { title: `Newstitle${RUN}`, body: 'b', audience: 'ALL', createdById: (await prisma.staffUser.findFirstOrThrow({ where: { login: 'admin' } })).id } });
    try {
      expect((await staffSearch('ADMIN', `#${t.number}`)).groups.find((g) => g.kind === 'ticket')?.hits.map((h) => h.id)).toContain(t.id);
      expect((await staffSearch('ADMIN', `zontik${RUN}`)).groups.find((g) => g.kind === 'ticket')?.hits[0]).toMatchObject({ href: `/admin/tickets/${t.id}`, status: 'T_NEW' });
      expect((await staffSearch('ADMIN', `newstitle${RUN}`)).groups.find((g) => g.kind === 'news')?.hits.map((h) => h.id)).toContain(n.id);
      expect((await staffSearch('ADMIN', 'admin', false)).groups.map((g) => g.kind)).not.toContain('staff');
      expect((await staffSearch('ADMIN', 'admin', true)).groups.map((g) => g.kind)).toContain('staff');
      expect((await staffSearch('DISPATCHER', `#${t.number}`)).groups.map((g) => g.kind)).not.toContain('ticket');
    } finally {
      await prisma.supportTicket.delete({ where: { id: t.id } });
      await prisma.driverNews.delete({ where: { id: n.id } });
    }
  });
});
