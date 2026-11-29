import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db';
import { config } from '@/lib/config';
import { TARIFF, computeMeterEstimate } from '@/lib/tariff';
import * as tariffMod from '@/lib/tariff';
import { proposeTariff, decideTariff, tariffPage } from '@/server/admin-tariffs';
import { DEFAULT_TARIFF_VALUES, loadActiveTariff, activeTariff } from '@/server/tariff-store';

// Admin «Тарифы» (2026-11-29): admin proposes → superadmin approves → every rule follows; one proposal at a time.
const dbUrl = process.env.DATABASE_URL || '';
let adminId = '', ownerId = '';
const clean = () => prisma.tariffVersion.deleteMany({});

beforeAll(async () => {
  if (!new URL(dbUrl).pathname.endsWith('_test')) throw new Error('Refusing: not a _test database.');
  await clean();
  const s = Date.now();
  adminId = (await prisma.staffUser.create({ data: { login: `tar-adm-${s}`, passwordHash: 'x', role: 'ADMIN', displayName: 'Tariff Admin' } })).id;
  ownerId = (await prisma.staffUser.create({ data: { login: `tar-own-${s}`, passwordHash: 'x', role: 'ADMIN', displayName: 'Tariff Owner', isOwner: true } })).id;
  await loadActiveTariff();
});
afterAll(async () => {
  await clean();
  await loadActiveTariff(); // back to the built-in values for the other tests
  await prisma.staffUser.deleteMany({ where: { id: { in: [adminId, ownerId] } } });
});

describe('admin tariffs', () => {
  it('starts from the built-in values', () => {
    expect(activeTariff().version).toBe(0);
    expect(activeTariff().values).toEqual(DEFAULT_TARIFF_VALUES);
    expect(config.share.discountPct).toBe(DEFAULT_TARIFF_VALUES.shareDiscountPct);
  });

  it('refuses out-of-range and unchanged values', async () => {
    expect(await proposeTariff(adminId, false, { ...DEFAULT_TARIFF_VALUES, markupPct: 300 }, null)).toMatchObject({ ok: false, code: 'FIELD', field: 'markupPct' });
    expect(await proposeTariff(adminId, false, { ...DEFAULT_TARIFF_VALUES }, null)).toMatchObject({ ok: false, code: 'SAME' });
  });

  it('an admin proposal changes nothing until the superadmin approves; only one waits', async () => {
    const r = await proposeTariff(adminId, false, { ...DEFAULT_TARIFF_VALUES, shareDiscountPct: 25 }, 'test');
    expect(r).toMatchObject({ ok: true, status: 'PROPOSED' });
    expect(config.share.discountPct).toBe(DEFAULT_TARIFF_VALUES.shareDiscountPct);
    expect(await proposeTariff(adminId, false, { ...DEFAULT_TARIFF_VALUES, shareDiscountPct: 20 }, null)).toMatchObject({ ok: false, code: 'PENDING' });
    const page = await tariffPage(true);
    expect(page.pending?.diff).toEqual([{ key: 'shareDiscountPct', from: DEFAULT_TARIFF_VALUES.shareDiscountPct, to: 25 }]);
    expect(page.pending?.proposedBy).toBe('Tariff Admin');
    expect(await decideTariff(ownerId, page.pending!.id, true)).toBe('OK');
    expect(config.share.discountPct).toBe(25);
    expect(activeTariff().version).toBeGreaterThan(0);
    expect(await decideTariff(ownerId, page.pending!.id, true)).toBe('NOT_FOUND');
  });

  it('the superadmin change is active at once and moves the meter and the quote version', async () => {
    const before = computeMeterEstimate({ distanceMeters: 10000, at: new Date('2026-11-30T10:00:00Z'), passengerCount: 1 }).totalCents;
    const r = await proposeTariff(ownerId, true, { ...activeTariff().values, markupPct: 10, lateCancelFeeCents: 500 }, null);
    expect(r).toMatchObject({ ok: true, status: 'ACTIVE' });
    expect(config.dispatch.lateCancelFeeCents).toBe(500);
    expect(TARIFF.day.initialCents).toBe(Math.round(380 * 1.1));
    expect(tariffMod.TARIFF_VERSION).toContain('+own10+admin-v');
    const after = computeMeterEstimate({ distanceMeters: 10000, at: new Date('2026-11-30T10:00:00Z'), passengerCount: 1 }).totalCents;
    expect(after).toBeGreaterThan(before);
    expect((await prisma.tariffVersion.count({ where: { status: 'ACTIVE' } }))).toBe(1);
  });

  it('a rejected proposal changes nothing', async () => {
    const r = await proposeTariff(adminId, false, { ...activeTariff().values, xlPct: 50 }, null);
    expect(r.ok).toBe(true);
    const id = (await tariffPage(true)).pending!.id;
    expect(await decideTariff(ownerId, id, false)).toBe('OK');
    expect(TARIFF.xlPct).toBe(0.4);
  });
});
