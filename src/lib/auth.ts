import { config } from '@/lib/config';
import { cookies, headers } from 'next/headers';
import bcrypt from 'bcryptjs';
import { prisma } from './db';
import { generateToken, sessionDigest } from './crypto';
import { Role, StaffUser } from '@prisma/client';

const STAFF_COOKIE = 'tc_staff';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12h

export async function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 12);
}
export async function verifyPassword(pw: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pw, hash);
}

const secureCookies = (process.env.APP_BASE_URL || '').startsWith('https');

export async function createStaffSession(user: StaffUser): Promise<void> {
  const token = generateToken();
  await prisma.authSession.create({
    data: {
      sessionDigest: sessionDigest(token),
      userId: user.id,
      sessionVersion: user.sessionVersion,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
  });
  const jar = await cookies();
  jar.set(STAFF_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function destroyStaffSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(STAFF_COOKIE)?.value;
  if (token) {
    await prisma.authSession.updateMany({
      where: { sessionDigest: sessionDigest(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  jar.delete(STAFF_COOKIE);
}

export interface StaffContext {
  user: StaffUser;
  /** «Глазами водителя» (2026-11-30): the superadmin looking at this driver's app; read-only. */
  viewAs?: { staffId: string; staffName: string; driverId: string; expiresAt: string };
}
export const VIEW_COOKIE = 'tc_view';
// The APIs the driver's app reads; only these answer as the driver while the superadmin is looking.
const VIEW_PATHS = /^\/api\/v1\/(driver\/|auth\/me$)/;

// Returns the authenticated staff user, honouring expiry/revocation and
// sessionVersion (bumped on password reset / deactivation → instant logout).
export async function getStaff(): Promise<StaffContext | null> {
  const jar = await cookies();
  const token = jar.get(STAFF_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.authSession.findUnique({
    where: { sessionDigest: sessionDigest(token) },
    include: { user: true },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
  if (!session.user.active) return null;
  if (session.sessionVersion !== session.user.sessionVersion) return null;
  // «Глазами водителя»: the superadmin's own session plus a live view token → the driver APIs answer as the driver.
  const viewTok = jar.get(VIEW_COOKIE)?.value;
  if (viewTok && session.user.role === 'ADMIN' && session.user.isOwner) {
    let path = '', from = '';
    try { const h = await headers(); path = h.get('x-ily-path') ?? ''; from = new URL(h.get('referer') ?? 'http://x/').pathname; } catch { /* outside a request */ }
    // «me» answers as the driver only for the driver's pages, so the admin pages in another tab stay the admin's.
    if (VIEW_PATHS.test(path) && (path !== '/api/v1/auth/me' || from.startsWith('/driver'))) {
      const v = await prisma.viewAsSession.findUnique({ where: { tokenDigest: sessionDigest(viewTok) } });
      if (v && v.staffId === session.user.id && !v.endedAt && v.expiresAt > new Date()) {
        const d = await prisma.driver.findUnique({ where: { id: v.driverId }, include: { user: true } });
        if (d) return { user: d.user, viewAs: { staffId: session.user.id, staffName: session.user.displayName, driverId: d.id, expiresAt: v.expiresAt.toISOString() } };
      }
    }
  }
  return { user: session.user };
}

export async function requireStaff(roles?: Role[]): Promise<StaffContext | { error: 401 | 403 }> {
  const ctx = await getStaff();
  if (!ctx) return { error: 401 };
  if (roles && !roles.includes(ctx.user.role)) return { error: 403 };
  // MFA enforcement (STAFF_MFA_ENFORCE): privileged accounts without TOTP may only use the
  // enrollment endpoints (which call getStaff directly), not any guarded staff API.
  if (config.staffMfaEnforce && (ctx.user.role === 'ADMIN' || ctx.user.role === 'DISPATCHER' || ctx.user.role === 'FLEET_OWNER' || ctx.user.role === 'ACCOUNTANT') && !ctx.user.totpEnabledAt) {
    return { error: 403 };
  }
  // A system-made password (new account / admin reset, 2026-11-29) must be replaced first: until then only /auth/me,
  // /auth/password and logout work (they call getStaff directly).
  if (ctx.user.mustChangePassword) return { error: 403 };
  // «Журнал изменений» (2026-11-23): an admin's change is logged and the owner is notified.
  if (ctx.user.role === 'ADMIN' && !ctx.user.isOwner) {
    let mutation: string | null = null;
    try { mutation = (await headers()).get('x-ily-mutation'); } catch { /* outside a request */ }
    if (mutation) await (await import('@/server/staff-log')).logStaffChange(ctx.user, mutation);
  }
  return ctx;
}

export function isStaffCtx(v: StaffContext | { error: 401 | 403 }): v is StaffContext {
  return (v as StaffContext).user !== undefined;
}
