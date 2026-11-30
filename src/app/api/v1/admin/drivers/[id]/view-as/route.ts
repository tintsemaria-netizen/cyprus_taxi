import { NextResponse } from 'next/server';
import { Errors } from '@/lib/http';
import { requireStaff, isStaffCtx, VIEW_COOKIE } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { generateToken, sessionDigest } from '@/lib/crypto';

export const dynamic = 'force-dynamic';
const MINUTES = 30;

// «Глазами водителя» (2026-11-30, operator s08): the superadmin only. A 30-minute read-only view; start in the log.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff(['ADMIN']);
  if (!isStaffCtx(ctx)) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  if (!ctx.user.isOwner) return Errors.forbidden();
  const { id } = await params;
  const d = await prisma.driver.findUnique({ where: { id }, select: { id: true, publicName: true } });
  if (!d) return Errors.notFound();
  const token = generateToken(32);
  const expiresAt = new Date(Date.now() + MINUTES * 60_000);
  await prisma.viewAsSession.updateMany({ where: { staffId: ctx.user.id, endedAt: null }, data: { endedAt: new Date() } });
  await prisma.viewAsSession.create({ data: { tokenDigest: sessionDigest(token), staffId: ctx.user.id, driverId: d.id, expiresAt } });
  await prisma.auditEvent.create({ data: { actorId: ctx.user.id, actorRole: 'ADMIN', action: 'VIEW_AS_DRIVER_START', detail: `driver ${d.id}` } }).catch(() => {});
  const res = NextResponse.json({ url: '/driver' });
  res.cookies.set(VIEW_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: MINUTES * 60 });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
