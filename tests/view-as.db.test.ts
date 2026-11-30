import { describe, it, expect, vi } from 'vitest';

// «Глазами водителя» (2026-11-30): only the superadmin; the driver APIs answer as the driver, the admin ones stay his;
// leaving ends it; the start and the end are in the log.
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
import { createStaffSession, getStaff, VIEW_COOKIE } from '@/lib/auth';
import * as start from '@/app/api/v1/admin/drivers/[id]/view-as/route';
import * as exit from '@/app/api/v1/admin/view-as/exit/route';

async function as(login: string) { jar.clear(); await createStaffSession((await prisma.staffUser.findUniqueOrThrow({ where: { login } }))); }
const P = (id: string) => ({ params: Promise.resolve({ id }) });

describe('view as driver', () => {
  it('only the superadmin; driver APIs answer as the driver; leaving ends it', async () => {
    const maria = await prisma.driver.findFirstOrThrow({ where: { publicName: 'Maria' }, include: { user: true } });
    const owner = await prisma.staffUser.findUniqueOrThrow({ where: { login: 'admin' } });
    const plain = await prisma.staffUser.create({ data: { login: `va-${Date.now()}`, passwordHash: 'x', role: 'ADMIN', displayName: 'Plain' } });
    try {
      await as(plain.login);
      expect((await start.POST(new Request('http://localhost/x', { method: 'POST' }), P(maria.id))).status).toBe(403);

      expect(owner.isOwner).toBe(true);
      await as('admin');
      const r = await start.POST(new Request('http://localhost/x', { method: 'POST' }), P(maria.id));
      expect(r.status).toBe(200);
      const tok = /tc_view=([^;]+)/.exec(r.headers.get('set-cookie') ?? '')?.[1];
      expect(tok).toBeTruthy();
      jar.set(VIEW_COOKIE, tok!);
      hdr.h = new Headers({ 'x-ily-path': '/api/v1/driver/dashboard' });
      const asDriver = await getStaff();
      expect(asDriver?.user.id).toBe(maria.userId);
      expect(asDriver?.viewAs?.staffId).toBe(owner.id);
      hdr.h = new Headers({ 'x-ily-path': '/api/v1/admin/drivers' });
      expect((await getStaff())?.user.id).toBe(owner.id);
      hdr.h = new Headers({ 'x-ily-path': '/api/v1/auth/me', referer: 'http://localhost/admin/drivers' });
      expect((await getStaff())?.user.id).toBe(owner.id); // admin pages in another tab stay the admin's
      expect((await exit.POST()).status).toBe(200);
      hdr.h = new Headers({ 'x-ily-path': '/api/v1/driver/dashboard' });
      expect((await getStaff())?.user.id).toBe(owner.id);
      expect(await prisma.auditEvent.count({ where: { actorId: owner.id, action: { in: ['VIEW_AS_DRIVER_START', 'VIEW_AS_DRIVER_END'] } } })).toBeGreaterThanOrEqual(2);
    } finally {
      hdr.h = new Headers();
      await prisma.viewAsSession.deleteMany({ where: { driverId: maria.id } });
      await prisma.authSession.deleteMany({ where: { userId: plain.id } });
      await prisma.staffUser.delete({ where: { id: plain.id } });
    }
  });
});
