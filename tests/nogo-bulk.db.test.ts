import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
// A whole no-go group on / off at once (operator 2026-11-30): admin only, only NOGO zones change.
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
import * as route from '@/app/api/v1/admin/no-go/route';

const sq = [[34.9, 33.0], [34.9, 33.01], [34.91, 33.01]];
const patch = (b: unknown) => route.PATCH(new Request('http://localhost:3000/api/v1/admin/no-go', { method: 'PATCH', body: JSON.stringify(b), headers: { 'content-type': 'application/json' } }));
async function as(role: 'ADMIN' | 'DRIVER') {
  jar.clear();
  const u = await prisma.staffUser.findFirst({ where: { role, active: true } });
  if (!u) throw new Error(`no ${role}`);
  await createStaffSession(u);
}
let ids: string[] = []; let pointId = '';
beforeAll(async () => {
  const mk = (name: string, kind: 'NOGO' | 'POINT') => prisma.noGoZone.create({ data: { name, kind, polygon: sq, active: false } });
  ids = (await Promise.all([mk('bulk-test A', 'NOGO'), mk('bulk-test B', 'NOGO')])).map((z) => z.id);
  pointId = (await mk('bulk-test territory', 'POINT')).id;
});
afterAll(async () => { await prisma.noGoZone.deleteMany({ where: { name: { startsWith: 'bulk-test' } } }); });

describe('no-go group switch', () => {
  it('switches the given no-go zones on and off; a territory in the list is left alone; drivers are refused', async () => {
    await as('DRIVER');
    expect((await patch({ ids, active: true })).status).toBe(403);
    await as('ADMIN');
    const on = await (await patch({ ids: [...ids, pointId], active: true })).json();
    expect((on.data ?? on).changed).toBe(2);
    expect(await prisma.noGoZone.count({ where: { id: { in: ids }, active: true } })).toBe(2);
    expect((await prisma.noGoZone.findUniqueOrThrow({ where: { id: pointId } })).active).toBe(false);
    const off = await (await patch({ ids, active: false })).json();
    expect((off.data ?? off).changed).toBe(2);
    expect(await prisma.auditEvent.count({ where: { action: 'NO_GO_ZONES_BULK', detail: { contains: ids[0] } } })).toBe(2);
    expect((await patch({ ids: [], active: true })).status).toBe(422);
  });
});
