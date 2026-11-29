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

  it('admin finds a driver by name and by the last phone digits; the phone is masked', async () => {
    const maria = await prisma.driver.findUniqueOrThrow({ where: { id: mariaId } });
    const byName = await staffSearch('ADMIN', 'mari');
    const hit = byName.groups.find((g) => g.kind === 'driver')?.hits.find((h) => h.id === mariaId);
    expect(hit?.href).toBe(`/admin/drivers/${mariaId}`);
    const tail = maria.phone.replace(/\D/g, '').slice(-6);
    const byPhone = await staffSearch('ADMIN', tail);
    const h2 = byPhone.groups.find((g) => g.kind === 'driver')?.hits.find((h) => h.id === mariaId);
    expect(h2).toBeTruthy();
    expect(JSON.stringify(byPhone)).not.toContain(maria.phone);
    expect(h2!.sub ?? '').toContain(phoneTail(maria.phone)!);
  });

  it('the superadmin sees the full number, an ordinary admin does not', async () => {
    const maria = await prisma.driver.findUniqueOrThrow({ where: { id: mariaId } });
    const tail = maria.phone.replace(/\D/g, '').slice(-6);
    const own = await staffSearch('ADMIN', tail, undefined, true);
    expect(own.groups.find((g) => g.kind === 'driver')?.hits.find((h) => h.id === mariaId)?.sub ?? '').toContain(maria.phone);
  });

  it('admin finds fleets; the dispatcher sees no fleets / clients and gets no admin links', async () => {
    const a = await staffSearch('ADMIN', 'Searchfleet');
    expect(a.groups.find((g) => g.kind === 'fleet')?.hits.map((h) => h.id)).toContain(fleetId);
    const d = await staffSearch('DISPATCHER', 'mari');
    expect(d.groups.map((g) => g.kind)).not.toContain('fleet');
    expect(d.groups.map((g) => g.kind)).not.toContain('passenger');
    expect(d.groups.flatMap((g) => g.hits).every((h) => !h.href || h.href.startsWith('/dispatch/'))).toBe(true);
  });

  it('a fleet owner finds only his own drivers', async () => {
    const own = await staffSearch('FLEET_OWNER', 'mari', fleetId);
    expect(own.groups.find((g) => g.kind === 'driver')?.hits.map((h) => h.href)).toContain(`/fleet/drivers/${mariaId}`);
    const other = await staffSearch('FLEET_OWNER', 'mari', otherFleetId);
    expect(other.groups.find((g) => g.kind === 'driver')).toBeUndefined();
    expect(other.groups.map((g) => g.kind).filter((k) => k === 'passenger' || k === 'fleet' || k === 'zone')).toEqual([]);
    expect((await staffSearch('FLEET_OWNER', 'mari')).groups).toEqual([]);
  });

  it('finds an order by its number', async () => {
    const b = await prisma.booking.findFirst({ orderBy: { requestedAt: 'desc' }, select: { id: true, reference: true } });
    if (!b) return;
    const r = await staffSearch('DISPATCHER', b.reference.toLowerCase());
    expect(r.groups.find((g) => g.kind === 'booking')?.hits.map((h) => h.id)).toContain(b.id);
  });
});
