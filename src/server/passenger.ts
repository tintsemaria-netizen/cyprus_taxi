import { cookies, headers } from 'next/headers';
import { prisma } from '@/lib/db';
import { generateToken, sessionDigest } from '@/lib/crypto';
import type { Passenger } from '@prisma/client';

// Passenger account + session (Task 014). Verified phone; owns booking history.
const COOKIE = 'tc_passenger';
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const secure = (process.env.APP_BASE_URL || '').startsWith('https');

export async function verifiedPassenger(phone: string): Promise<Passenger> {
  const existing = await prisma.passenger.findUnique({ where: { phone } });
  const fill = await fromDriver(phone, existing);
  if (existing) return prisma.passenger.update({ where: { id: existing.id }, data: { phoneVerifiedAt: new Date(), ...fill } });
  return prisma.passenger.create({ data: { phone, phoneVerifiedAt: new Date(), ...fill } });
}

/**
 * A driver signs in to the passenger app with the same number (operator 2026-11-25): the SMS code has just proved
 * the number is his, so the name (and e-mail, if no other passenger uses it) come from his driver account — he
 * does not type them again. Only fills what is empty; never the other way round (a passenger never becomes a driver).
 */
async function fromDriver(phone: string, p: Passenger | null): Promise<{ name?: string; email?: string }> {
  if (p?.name && p?.email) return {};
  const user = await prisma.staffUser.findUnique({ where: { login: phone }, select: { role: true, displayName: true, driver: { select: { id: true } } } });
  if (!user || user.role !== 'DRIVER' || !user.driver) return {};
  const out: { name?: string; email?: string } = {};
  if (!p?.name && user.displayName && user.displayName !== 'Driver') out.name = user.displayName;
  if (!p?.email) {
    const email = (await prisma.driverApplicant.findUnique({ where: { phone }, select: { email: true } }))?.email?.trim().toLowerCase();
    if (email && !(await prisma.passenger.findUnique({ where: { email }, select: { id: true } }))) out.email = email;
  }
  return out;
}

// Attach email + password to a phone-verified passenger (Task 018 register). The phone is SMS-
// verified before this runs, so upserting by phone (attaching to an existing account) is safe.
// Throws 'email-taken' if the email already belongs to a DIFFERENT passenger.
export async function upsertPassengerCredentials(phone: string, opts: { email: string; passwordHash: string; name?: string | null }): Promise<Passenger> {
  const byEmail = await prisma.passenger.findUnique({ where: { email: opts.email } });
  if (byEmail && byEmail.phone !== phone) throw new Error('email-taken');
  const existing = await prisma.passenger.findUnique({ where: { phone } });
  const data = { phoneVerifiedAt: new Date(), email: opts.email, passwordHash: opts.passwordHash, ...(opts.name ? { name: opts.name } : {}) };
  if (existing) return prisma.passenger.update({ where: { id: existing.id }, data });
  return prisma.passenger.create({ data: { phone, ...data } });
}

// Email + password sign-up without a phone (phone is optional while SMS is unavailable). An
// unverified number is never stored on the account: phone OTP sign-in finds accounts by phone,
// so a typed-in number could otherwise hand someone else's account to the number's owner.
export async function createEmailPassenger(opts: { email: string; passwordHash: string; name: string }): Promise<Passenger> {
  try {
    return await prisma.passenger.create({ data: { email: opts.email, passwordHash: opts.passwordHash, name: opts.name } });
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') throw new Error('email-taken');
    throw e;
  }
}

export async function passengerByEmail(email: string): Promise<Passenger | null> {
  return prisma.passenger.findUnique({ where: { email } });
}

export async function createPassengerSession(passengerId: string): Promise<void> {
  const token = generateToken();
  await prisma.passengerSession.create({ data: { passengerId, sessionDigest: sessionDigest(token), expiresAt: new Date(Date.now() + TTL_MS) } });
  const jar = await cookies();
  jar.set(COOKIE, token, { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: TTL_MS / 1000 });
}

export async function getPassenger(): Promise<Passenger | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const s = await prisma.passengerSession.findUnique({ where: { sessionDigest: sessionDigest(token) } });
  if (!s || s.revokedAt || s.expiresAt < new Date()) return null;
  const p = await prisma.passenger.findUnique({ where: { id: s.passengerId } });
  // A temporary password from an admin reset (2026-11-29) must be replaced first: until then the session works only
  // for «me», «password» and logout. Outside a request (no header) nothing is blocked.
  if (p?.mustChangePassword) {
    let path: string | null = null;
    try { path = (await headers()).get('x-ily-path'); } catch { /* outside a request */ }
    if (path && !PW_FREE.has(path)) return null;
  }
  return p;
}
const PW_FREE = new Set(['/api/v1/passenger/me', '/api/v1/passenger/password', '/api/v1/passenger/logout']);

export async function destroyPassengerSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await prisma.passengerSession.updateMany({ where: { sessionDigest: sessionDigest(token), revokedAt: null }, data: { revokedAt: new Date() } });
  jar.delete(COOKIE);
}
