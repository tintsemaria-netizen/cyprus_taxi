import { describe, it, expect, vi } from 'vitest';

// Accountants (2026-11-30): our accountant reads the books and changes nothing; the driver's accountant reads one
// driver's figures by a private link that the driver can take back.
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)! } : undefined),
    set: (n: string, v: string) => { jar.set(n, v); },
    delete: (n: string) => { jar.delete(n); },
  }),
  headers: async () => new Headers(),
}));

import { prisma } from '@/lib/db';
import { createStaffSession } from '@/lib/auth';
import { customRange } from '@/server/accounting';
import { grantAccess, revokeAccess, driverForToken, MAX_ACCOUNTANTS } from '@/server/driver-books';
import * as books from '@/app/api/v1/admin/accounting/route';
import * as part from '@/app/api/v1/books/[part]/route';

async function as(login: string) { jar.clear(); await createStaffSession(await prisma.staffUser.findUniqueOrThrow({ where: { login } })); }

describe('our accountant', () => {
  it('reads the books, cannot add an entry; a plain admin cannot read', async () => {
    const acc = await prisma.staffUser.create({ data: { login: `acc-${Date.now()}`, passwordHash: 'x', role: 'ACCOUNTANT', displayName: 'Acc' } });
    const plain = await prisma.staffUser.create({ data: { login: `pl-${Date.now()}`, passwordHash: 'x', role: 'ADMIN', displayName: 'Plain' } });
    try {
      await as(acc.login);
      const r = await books.GET(new Request('http://localhost/api/v1/admin/accounting?period=custom&from=2026-11-03&to=2026-11-17'));
      expect(r.status).toBe(200);
      const j = await r.json();
      expect(j.data?.readOnly ?? j.readOnly).toBe(true);
      expect((j.data ?? j).period).toMatchObject({ from: '2026-11-03', to: '2026-11-18', key: '2026-11-03..2026-11-17' });
      expect((j.data ?? j).commission).toMatchObject({ pct: 0, cents: 0 });
      const post = await books.POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify({ kind: 'INCOME', day: '2026-11-10', amountCents: 100, category: 'misc' }) }));
      expect(post.status).toBe(403);
      await as(plain.login);
      expect((await books.GET(new Request('http://localhost/api/v1/admin/accounting'))).status).toBe(403);
    } finally {
      await prisma.authSession.deleteMany({ where: { userId: { in: [acc.id, plain.id] } } });
      await prisma.staffUser.deleteMany({ where: { id: { in: [acc.id, plain.id] } } });
    }
  });

  it('own dates: both days included, ‹ › move by the same length, swapped days fixed', () => {
    const p = customRange('2026-11-10', '2026-11-01', new Date('2026-11-30T10:00:00Z'));
    expect(p).toMatchObject({ from: '2026-11-01', to: '2026-11-11', days: 10, prev: '2026-10-22..2026-10-31', next: '2026-11-11..2026-11-20' });
  });
});

describe("the driver's accountant", () => {
  it('a link works until the driver takes it back; same e-mail = new link; a limit', async () => {
    const maria = await prisma.driver.findFirstOrThrow({ where: { publicName: 'Maria' } });
    await prisma.driverAccountant.deleteMany({ where: { driverId: maria.id } });
    try {
      const bad = await grantAccess(maria.id, 'not-an-email', 'ru');
      expect(bad).toEqual({ error: 'EMAIL' });
      const g = await grantAccess(maria.id, 'Books@Example.com', 'ru', 'https://il-y.taxi');
      if ('error' in g) throw new Error('grant failed');
      expect(g.access.email).toBe('books@example.com');
      const token = g.link.split('#')[1];
      expect(g.link.startsWith('https://il-y.taxi/accountant#')).toBe(true);
      expect(await driverForToken(token)).toMatchObject({ driverId: maria.id });

      // The public API answers with the driver's figures for the token, nothing without it.
      const head = await part.GET(new Request('http://localhost/api/v1/books/head', { headers: { 'x-books-token': token } }), { params: Promise.resolve({ part: 'head' }) });
      expect(head.status).toBe(200);
      const hj = await head.json();
      expect(JSON.stringify(hj)).not.toContain(maria.phone);
      const earn = await part.GET(new Request('http://localhost/api/v1/books/earnings?range=custom&from=2026-01-01&to=2026-12-31', { headers: { 'x-books-token': token } }), { params: Promise.resolve({ part: 'earnings' }) });
      expect(earn.status).toBe(200);
      const mon = await part.GET(new Request('http://localhost/api/v1/books/monthly?month=2026-11', { headers: { 'x-books-token': token } }), { params: Promise.resolve({ part: 'monthly' }) });
      expect(mon.status).toBe(200);
      expect(JSON.stringify(await mon.json())).not.toContain(maria.phone);
      expect((await part.GET(new Request('http://localhost/api/v1/books/trips', { headers: { 'x-books-token': token } }), { params: Promise.resolve({ part: 'trips' }) })).status).toBe(404);
      expect((await part.GET(new Request('http://localhost/api/v1/books/head'), { params: Promise.resolve({ part: 'head' }) })).status).toBe(404);

      // Same e-mail again: a fresh link, the old one stops.
      const g2 = await grantAccess(maria.id, 'books@example.com', 'en');
      if ('error' in g2) throw new Error('regrant failed');
      expect(await driverForToken(token)).toBeNull();
      const token2 = g2.link.split('#')[1];
      expect(await driverForToken(token2)).not.toBeNull();

      for (let i = 1; i < MAX_ACCOUNTANTS; i++) expect('error' in (await grantAccess(maria.id, `b${i}@example.com`, 'en'))).toBe(false);
      expect(await grantAccess(maria.id, 'one-more@example.com', 'en')).toEqual({ error: 'LIMIT' });

      expect(await revokeAccess(maria.id, g2.access.id)).toBe(true);
      expect(await driverForToken(token2)).toBeNull();
      expect(await revokeAccess(maria.id, g2.access.id)).toBe(false);
    } finally {
      await prisma.driverAccountant.deleteMany({ where: { driverId: maria.id } });
    }
  });
});
