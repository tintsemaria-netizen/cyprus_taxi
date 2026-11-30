import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db';
import { sendNews, recipientIds, newsBadge, markNewsRead, newsForDriver, newsSent, newsUnreadDrivers } from '@/server/driver-news';

// Announcements to drivers (2026-11-30): audiences, push per driver, the bell count, «important», who read it.
const dbUrl = process.env.DATABASE_URL || '';
let staffId = '', fleetId = '', ownerId = '', mariaId = '', mariaFleet: string | null = null, andreasId = '';
const sentIds: string[] = [];

beforeAll(async () => {
  if (!new URL(dbUrl).pathname.endsWith('_test')) throw new Error('Refusing: not a _test database.');
  staffId = (await prisma.staffUser.findUniqueOrThrow({ where: { login: 'admin' } })).id;
  const m = await prisma.driver.findFirstOrThrow({ where: { publicName: 'Maria' } });
  mariaId = m.id; mariaFleet = m.fleetId;
  andreasId = (await prisma.driver.findFirstOrThrow({ where: { publicName: 'Andreas' } })).id;
  ownerId = (await prisma.staffUser.create({ data: { login: `news-own-${Date.now()}`, passwordHash: 'x', role: 'FLEET_OWNER', displayName: 'N' } })).id;
  fleetId = (await prisma.fleet.create({ data: { name: `News fleet ${Date.now()}`, ownerId } })).id;
  await prisma.driver.update({ where: { id: mariaId }, data: { fleetId } });
});
afterAll(async () => {
  await prisma.notificationOutbox.deleteMany({ where: { tag: { in: sentIds.map((i) => `news-${i}`) } } });
  await prisma.driverNews.deleteMany({ where: { id: { in: sentIds } } });
  await prisma.driver.update({ where: { id: mariaId }, data: { fleetId: mariaFleet } });
  await prisma.fleet.delete({ where: { id: fleetId } });
  await prisma.staffUser.delete({ where: { id: ownerId } });
});

describe('driver announcements', () => {
  it('a fleet announcement reaches only that fleet, with a push to each driver', async () => {
    expect(await recipientIds({ audience: 'FLEET', fleetId })).toEqual([mariaId]);
    const r = await sendNews(staffId, { audience: 'FLEET', fleetId, title: 'Marathon tomorrow', body: 'Centre closed 9–15', important: true });
    expect(r).toMatchObject({ ok: true, count: 1 });
    const id = (r as { id: string }).id; sentIds.push(id);
    expect(await prisma.notificationOutbox.count({ where: { tag: `news-${id}` } })).toBe(1);
    expect(await newsBadge(mariaId)).toMatchObject({ unread: expect.any(Number), importantId: id });
    expect((await newsForDriver(andreasId)).map((x) => x.id)).not.toContain(id);
    expect(await markNewsRead(andreasId, id)).toBe(false); // not his
    expect((await newsUnreadDrivers(id)).map((d) => d.id)).toEqual([mariaId]);
    expect(await markNewsRead(mariaId, id)).toBe(true);
    expect((await newsBadge(mariaId)).importantId).not.toBe(id);
    expect((await newsSent()).find((x) => x.id === id)).toMatchObject({ total: 1, read: 1 });
  });

  it('a town announcement goes by the last known position', async () => {
    await prisma.latestDriverLocation.upsert({ where: { driverId: andreasId }, update: { lat: 34.69, lng: 33.04, sampledAt: new Date() },
      create: { driverId: andreasId, lat: 34.69, lng: 33.04, accuracyM: 5, sampledAt: new Date(), gpsSession: 't', sequence: 1 } });
    expect(await recipientIds({ audience: 'CITY', city: 'LIMASSOL' })).toContain(andreasId);
    expect(await recipientIds({ audience: 'CITY', city: 'PAPHOS' })).not.toContain(andreasId);
  });

  it('to chosen drivers only', async () => {
    expect((await recipientIds({ audience: 'PICK', driverIds: [andreasId, mariaId, 'nope'] })).sort()).toEqual([andreasId, mariaId].sort());
    const r = await sendNews(staffId, { audience: 'PICK', driverIds: [andreasId], title: 'Hi Andreas', body: 'Please call the office' }) as { id: string; count: number };
    sentIds.push(r.id);
    expect(r.count).toBe(1);
    expect((await newsForDriver(mariaId)).map((x) => x.id)).not.toContain(r.id);
  });

  it('refuses an empty one', async () => {
    expect(await sendNews(staffId, { audience: 'ALL', title: ' ', body: 'x' })).toMatchObject({ ok: false, code: 'EMPTY' });
  });
});
