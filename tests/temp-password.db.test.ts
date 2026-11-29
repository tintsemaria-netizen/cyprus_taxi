import { describe, it, expect, vi } from 'vitest';

// Temporary passwords (2026-11-29, operator): easy to read out («K7mP-x3Qa-9vHt») and replaced at the next sign-in;
// until then only «me», «password» and logout work.
const jar = vi.hoisted(() => new Map<string, string>());
const hdr = vi.hoisted(() => ({ h: new Headers() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)! } : undefined),
    set: (n: string, v: string) => { jar.set(n, v); },
    delete: (n: string) => { jar.delete(n); },
  }),
  headers: async () => hdr.h,
}));

import { prisma } from '@/lib/db';
import { createStaffSession, hashPassword } from '@/lib/auth';
import * as driverOne from '@/app/api/v1/admin/drivers/[id]/route';
import * as me from '@/app/api/v1/auth/me/route';
import * as pw from '@/app/api/v1/auth/password/route';
import * as profile from '@/app/api/v1/driver/profile/route';
import * as paxPw from '@/app/api/v1/passenger/password/route';
import { resetPassengerPassword } from '@/server/admin-passengers';
import { createPassengerSession, getPassenger } from '@/server/passenger';

const READABLE = /^[A-HJ-NP-Za-km-np-z2-9]{4}-[A-HJ-NP-Za-km-np-z2-9]{4}-[A-HJ-NP-Za-km-np-z2-9]{4}$/;
const json = (body: unknown, method = 'POST') => new Request('http://localhost:3000/x', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function as(login: string) {
  jar.clear();
  await createStaffSession((await prisma.staffUser.findUnique({ where: { login } }))!);
}

describe('temporary passwords', () => {
  it('a driver reset gives a readable password; the driver must choose a new one before anything else', async () => {
    const maria = await prisma.driver.findFirstOrThrow({ where: { publicName: 'Maria' }, include: { user: true } });
    const keepHash = maria.user.passwordHash;
    try {
      await as('admin');
      const r = await driverOne.PATCH(json({ resetPassword: true }, 'PATCH'), { params: Promise.resolve({ id: maria.id }) });
      expect(r.status).toBe(200);
      const { temporaryPassword } = await r.json();
      expect(temporaryPassword).toMatch(READABLE);
      expect((await prisma.staffUser.findUniqueOrThrow({ where: { id: maria.userId } })).mustChangePassword).toBe(true);

      await as(maria.user.login);
      expect((await profile.GET()).status).toBe(403);
      expect((await (await me.GET()).json()).mustChangePassword).toBe(true);
      expect((await pw.POST(json({ current: '', next: temporaryPassword }))).status).toBe(422); // not the same one
      expect((await pw.POST(json({ current: '', next: 'MyOwnPass-2026' }))).status).toBe(200);
      expect((await prisma.staffUser.findUniqueOrThrow({ where: { id: maria.userId } })).mustChangePassword).toBe(false);
      expect((await profile.GET()).status).toBe(200);
    } finally {
      await prisma.staffUser.update({ where: { id: maria.userId }, data: { passwordHash: keepHash, mustChangePassword: false } });
    }
  });

  it('a client after an admin reset: only «me» and «password» work until a new password is set', async () => {
    const pax = await prisma.passenger.create({ data: { email: `tmp-${Date.now()}@example.test`, passwordHash: await hashPassword('Old-pass-123') } });
    try {
      const admin = await prisma.staffUser.findUniqueOrThrow({ where: { login: 'admin' } });
      const temp = await resetPassengerPassword(pax.id, admin.id);
      expect(temp).toMatch(READABLE);
      jar.clear();
      await createPassengerSession(pax.id);
      hdr.h = new Headers({ 'x-ily-path': '/api/v1/passenger/rides' });
      expect(await getPassenger()).toBeNull();
      hdr.h = new Headers({ 'x-ily-path': '/api/v1/passenger/me' });
      expect((await getPassenger())?.id).toBe(pax.id);
      hdr.h = new Headers({ 'x-ily-path': '/api/v1/passenger/password' });
      expect((await paxPw.POST(json({ next: 'Brand-new-pass-1' }))).status).toBe(200);
      hdr.h = new Headers({ 'x-ily-path': '/api/v1/passenger/rides' });
      expect((await getPassenger())?.id).toBe(pax.id);
    } finally {
      hdr.h = new Headers();
      await prisma.passengerSession.deleteMany({ where: { passengerId: pax.id } });
      await prisma.passenger.delete({ where: { id: pax.id } });
    }
  });
});
