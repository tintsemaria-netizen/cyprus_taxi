import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getStaff, VIEW_COOKIE } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { sessionDigest } from '@/lib/crypto';

export const dynamic = 'force-dynamic';

// Leave «Глазами водителя» (2026-11-30): the token ends, the cookie goes, the end is logged. Back to the driver's card.
export async function POST() {
  const tok = (await cookies()).get(VIEW_COOKIE)?.value;
  let driverId: string | null = null;
  if (tok) {
    const v = await prisma.viewAsSession.findUnique({ where: { tokenDigest: sessionDigest(tok) } });
    if (v && !v.endedAt) {
      await prisma.viewAsSession.update({ where: { id: v.id }, data: { endedAt: new Date() } });
      await prisma.auditEvent.create({ data: { actorId: v.staffId, actorRole: 'ADMIN', action: 'VIEW_AS_DRIVER_END', detail: `driver ${v.driverId}` } }).catch(() => {});
    }
    driverId = v?.driverId ?? null;
  }
  const me = await getStaff();
  const res = NextResponse.json({ url: me && driverId ? `/admin/drivers/${driverId}` : '/admin/drivers' });
  res.cookies.set(VIEW_COOKIE, '', { path: '/', maxAge: 0 });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
