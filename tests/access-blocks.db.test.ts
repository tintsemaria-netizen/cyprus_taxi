import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db';
import { placeBlock, liftBlock, liftExpired, activeBlock, blockHistory } from '@/server/access-blocks';

// Temporary block with a reason (2026-11-30, operator): a driver goes SUSPENDED and gets his state back when it ends;
// a client cannot order; the reason is required; the history keeps who and why.
const dbUrl = process.env.DATABASE_URL || '';
let drvId = '', prevElig = '', paxId = '', staffId = '';

beforeAll(async () => {
  if (!new URL(dbUrl).pathname.endsWith('_test')) throw new Error('Refusing: not a _test database.');
  const d = await prisma.driver.findFirstOrThrow({ where: { publicName: 'Andreas' } });
  drvId = d.id; prevElig = d.eligibility;
  await prisma.driver.update({ where: { id: drvId }, data: { onDuty: true } });
  paxId = (await prisma.passenger.create({ data: { email: `blk-${Date.now()}@example.test` } })).id;
  staffId = (await prisma.staffUser.findUniqueOrThrow({ where: { login: 'admin' } })).id;
});
afterAll(async () => {
  await prisma.accessBlock.deleteMany({ where: { OR: [{ driverId: drvId }, { passengerId: paxId }] } });
  await prisma.driver.update({ where: { id: drvId }, data: { eligibility: prevElig as 'APPROVED', onDuty: false } });
  await prisma.passenger.delete({ where: { id: paxId } });
});

describe('access blocks', () => {
  it('needs a reason and a future end', async () => {
    expect(await placeBlock(staffId, { driverId: drvId }, { days: 3, reason: '' })).toMatchObject({ ok: false, code: 'REASON' });
    expect(await placeBlock(staffId, { driverId: drvId }, { until: '2020-01-01T00:00:00Z', reason: 'late' })).toMatchObject({ ok: false, code: 'UNTIL' });
  });

  it('a driver block stops the work now and gives the former state back when opened', async () => {
    const r = await placeBlock(staffId, { driverId: drvId }, { days: 3, reason: '3 no-shows this week', note: 'called him' });
    expect(r.ok).toBe(true);
    const d = await prisma.driver.findUniqueOrThrow({ where: { id: drvId } });
    expect(d.eligibility).toBe('SUSPENDED');
    expect(d.onDuty).toBe(false);
    const b = await activeBlock({ driverId: drvId });
    expect(b?.reason).toBe('3 no-shows this week');
    expect(await liftBlock(staffId, b!.id)).toBe(true);
    expect((await prisma.driver.findUniqueOrThrow({ where: { id: drvId } })).eligibility).toBe(prevElig);
    const h = await blockHistory({ driverId: drvId });
    expect(h[0]).toMatchObject({ reason: '3 no-shows this week', note: 'called him', active: false, endedBy: expect.any(String) });
  });

  it('a block ends by itself when its time is up', async () => {
    const r = await placeBlock(staffId, { driverId: drvId }, { days: 1, reason: 'late' }) as { id: string };
    await prisma.accessBlock.update({ where: { id: r.id }, data: { until: new Date(Date.now() - 1000) } });
    expect(await liftExpired()).toBeGreaterThanOrEqual(1);
    expect((await prisma.driver.findUniqueOrThrow({ where: { id: drvId } })).eligibility).toBe(prevElig);
    expect(await activeBlock({ driverId: drvId })).toBeNull();
  });

  it('a client block is in force until opened; for good has no end', async () => {
    const r = await placeBlock(staffId, { passengerId: paxId }, { forever: true, reason: 'abuse of drivers' });
    expect(r).toMatchObject({ ok: true, until: null });
    expect((await activeBlock({ passengerId: paxId }))?.reason).toBe('abuse of drivers');
    expect(await liftBlock(staffId, (r as { id: string }).id)).toBe(true);
    expect(await activeBlock({ passengerId: paxId })).toBeNull();
  });
});
