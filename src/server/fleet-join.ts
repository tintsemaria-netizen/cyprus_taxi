import { prisma } from '@/lib/db';
import { Prisma } from '@prisma/client';
import { generateToken, sessionDigest } from '@/lib/crypto';
import { config } from '@/lib/config';
import { normalizePhone } from '@/server/applicant';
import { readDocument, saveDocument } from '@/server/storage';
import { randomUUID } from 'crypto';

// Fleets and driver accounts (2026-11-30, operator):
//  • a driver joins a fleet ONLY by the owner's invitation (a link for his phone number);
//  • in a fleet he brings only his own documents — ID / passport, selfie, driving licence, taxi licence; the cars,
//    their papers and the IBAN are the fleet's;
//  • leaving a fleet (or joining another one) = a NEW account: the old one is closed and stays with the fleet with all
//    its trips and reports; his own documents are carried into the new application and the admin checks them again;
//  • working for himself he also brings his car and its papers; a driver already in the base continues by his phone.

export const INVITE_DAYS = 14;
/** His own documents — carried into a new account. Everything else belongs to a car. */
export const PERSONAL_SLOTS = ['id_front', 'id_back', 'passport', 'selfie', 'right_to_work', 'licence_front', 'licence_back', 'taxi_licence'];

type Tx = Prisma.TransactionClient;
const mask = (p: string) => `${p.slice(0, 4)} •••• ${p.slice(-3)}`;

// ---- Invitations (the fleet owner) ----

export async function createInvite(fleetId: string, byUserId: string, rawPhone: string, base = config.appBaseUrl) {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { error: 'PHONE' as const };
  const already = await prisma.driver.findFirst({ where: { fleetId, phone, active: true }, select: { id: true } });
  if (already) return { error: 'ALREADY' as const };
  const token = generateToken(24);
  // The same number again = a fresh link; the old one stops working.
  await prisma.fleetInvite.updateMany({ where: { fleetId, phone, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  const inv = await prisma.fleetInvite.create({ data: { fleetId, phone, tokenDigest: sessionDigest(token), createdById: byUserId, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) } });
  // The token travels in the #fragment: never in server logs or a Referer.
  return { invite: await inviteView(inv), link: `${base.replace(/\/$/, '')}/driver/join#${token}` };
}

async function inviteView(i: { id: string; phone: string; createdAt: Date; expiresAt: Date; usedAt: Date | null; revokedAt: Date | null; applicationId: string | null }) {
  const app = i.applicationId ? await prisma.driverApplication.findUnique({ where: { id: i.applicationId }, select: { status: true } }) : null;
  const state = i.revokedAt ? 'REVOKED' : app ? app.status : i.usedAt ? 'USED' : i.expiresAt < new Date() ? 'EXPIRED' : 'OPEN';
  return { id: i.id, phone: i.phone, createdAt: i.createdAt.toISOString(), expiresAt: i.expiresAt.toISOString(), state };
}

export async function listInvites(fleetId: string) {
  const rows = await prisma.fleetInvite.findMany({ where: { fleetId, revokedAt: null }, orderBy: { createdAt: 'desc' }, take: 50 });
  return Promise.all(rows.map(inviteView));
}

export async function revokeInvite(fleetId: string, id: string): Promise<boolean> {
  const r = await prisma.fleetInvite.updateMany({ where: { id, fleetId, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  return r.count === 1;
}

async function openInvite(token: string | null | undefined) {
  if (!token || token.length < 20 || token.length > 200) return null;
  const i = await prisma.fleetInvite.findUnique({ where: { tokenDigest: sessionDigest(token) }, include: { fleet: { select: { name: true, active: true } } } });
  if (!i || i.revokedAt || i.usedAt || i.expiresAt < new Date() || !i.fleet.active) return null;
  return i;
}

/** The invitation page: which fleet, for which number (masked). */
export async function invitePreview(token: string | null | undefined) {
  const i = await openInvite(token);
  return i ? { fleet: i.fleet.name, phone: mask(i.phone) } : null;
}

// ---- A new account's application ----

/** The newest usable copy of each of his own documents in an application (renewals included). */
async function personalDocs(applicationId: string) {
  const docs = await prisma.applicationDocument.findMany({ where: { applicationId, slot: { in: PERSONAL_SLOTS }, decision: { not: 'CHANGES' }, scanStatus: 'CLEAN' }, orderBy: { createdAt: 'desc' } });
  const by = new Map<string, (typeof docs)[number]>();
  for (const d of docs) if (!by.has(d.slot)) by.set(d.slot, d);
  return [...by.values()];
}

/**
 * Start a new application for this applicant: his previous one (an approved account or anything else) is moved
 * aside — it stays linked to the old account — and his own documents and details are copied in, to be checked
 * again. `fleetId` = joining that fleet (no car asked); null = working for himself.
 */
export async function startNewApplication(applicantId: string, fleetId: string | null, inviteId: string | null) {
  const a = await prisma.driverApplicant.findUniqueOrThrow({ where: { id: applicantId }, include: { application: true } });
  // Where his documents come from: his current application, or the one his driver account was made from.
  let from = a.application;
  if (!from) {
    const user = await prisma.staffUser.findUnique({ where: { login: a.phone }, select: { id: true } });
    const d = user ? await prisma.driver.findUnique({ where: { userId: user.id }, select: { applicationId: true } }) : null;
    from = d?.applicationId ? await prisma.driverApplication.findUnique({ where: { id: d.applicationId } }) : null;
  }
  // Still being filled in or reviewed: keep it, only say which fleet it is for.
  if (a.application && ['DRAFT', 'CHANGES_REQUESTED', 'SUBMITTED', 'IN_REVIEW'].includes(a.application.status)) {
    await prisma.driverApplication.update({ where: { id: a.application.id }, data: { fleetId, fleetInviteId: inviteId } });
    return a.application.id;
  }
  const docs = from ? await personalDocs(from.id) : [];
  const files = await Promise.all(docs.map(async (d) => ({ d, buf: await readDocument(d.storageKey) })));
  const appId = await prisma.$transaction(async (tx) => {
    if (a.application) {
      // Move the old application aside under a stand-in applicant: the old account keeps pointing at it.
      const aside = await tx.driverApplicant.create({ data: { phone: `${a.phone}~${Date.now()}`, legalName: a.legalName, email: a.email } });
      await tx.driverApplication.update({ where: { id: a.application.id }, data: { applicantId: aside.id } });
    }
    const app = await tx.driverApplication.create({ data: { applicantId, fleetId, fleetInviteId: inviteId, carriedFromId: from?.id ?? null, identity: from?.identity ?? null, driving: from?.driving ?? null } });
    await tx.applicationEvent.create({ data: { applicationId: app.id, type: 'CARRIED_OVER', actorType: 'SYSTEM', visibility: 'INTERNAL', detail: from ? `from ${from.id}: ${docs.map((d) => d.slot).join(',')}` : 'new', revision: 1 } });
    return app.id;
  });
  // Copies of the files (the old account keeps its own); unchecked — the admin checks them again.
  for (const { d, buf } of files) {
    if (!buf) continue;
    const id = randomUUID();
    const saved = await saveDocument(appId, id, buf);
    if ('error' in saved) continue;
    await prisma.applicationDocument.create({ data: { id, applicationId: appId, slot: d.slot, storageKey: saved.storageKey, mime: saved.mime, sizeBytes: saved.sizeBytes, sha256: saved.sha256, scanStatus: d.scanStatus, decision: 'PENDING', expiresAt: d.expiresAt, revision: 1 } });
  }
  return appId;
}

/** The applicant (signed in by his phone) accepts the invitation sent to that phone. */
export async function acceptInvite(applicantId: string, token: string) {
  const i = await openInvite(token);
  if (!i) return { error: 'INVALID' as const };
  const a = await prisma.driverApplicant.findUniqueOrThrow({ where: { id: applicantId } });
  if (a.phone !== i.phone) return { error: 'OTHER_PHONE' as const };
  const appId = await startNewApplication(applicantId, i.fleetId, i.id);
  await prisma.fleetInvite.update({ where: { id: i.id }, data: { usedAt: new Date(), applicationId: appId } });
  return { applicationId: appId, fleet: i.fleet.name };
}

// ---- Closing an account ----

/**
 * Close a driver account (inside the approval of his new one, or when the admin takes him out of a fleet): signed out,
 * off duty, no car, the login freed for the new account. Its trips, reports and fleet stay — the fleet keeps seeing
 * them. Never during a trip: the caller checks.
 */
export async function closeDriverAccountTx(tx: Tx, driverId: string, reason: string, actorId: string | null) {
  const d = await tx.driver.findUnique({ where: { id: driverId }, include: { user: true } });
  if (!d || !d.active) return false;
  const stamp = new Date().toISOString().slice(0, 10);
  await tx.staffUser.update({ where: { id: d.userId }, data: { active: false, login: `${d.user.login}~closed-${stamp}-${d.id.slice(0, 6)}`, sessionVersion: { increment: 1 } } });
  await tx.authSession.updateMany({ where: { userId: d.userId, revokedAt: null }, data: { revokedAt: new Date() } });
  await tx.driver.update({ where: { id: driverId }, data: { active: false, onDuty: false, available: false } });
  await tx.driverVehicleBinding.updateMany({ where: { driverId, endedAt: null }, data: { endedAt: new Date(), activeDriverId: null, activeVehicleId: null } });
  await tx.dutySession.updateMany({ where: { activeDriverId: driverId }, data: { offlineAt: new Date(), activeDriverId: null } });
  await tx.auditEvent.create({ data: { actorId: actorId ?? 'SYSTEM', actorRole: actorId ? 'ADMIN' : 'DRIVER', action: 'DRIVER_ACCOUNT_CLOSED', target: driverId, detail: reason } });
  return true;
}

export async function hasActiveTrip(driverId: string): Promise<boolean> {
  return !!(await prisma.assignment.findFirst({ where: { activeDriverId: driverId }, select: { id: true } }));
}

/**
 * The admin takes a driver out of his fleet (2026-11-30): his fleet account closes; a new application «for himself»
 * starts with his own documents carried over — he signs in by his phone and adds his car to continue.
 */
export async function leaveFleet(driverId: string, actorId: string) {
  const d = await prisma.driver.findUnique({ where: { id: driverId }, include: { user: true, fleet: { select: { name: true } } } });
  if (!d || !d.active || !d.fleetId) return { error: 'NOT_IN_FLEET' as const };
  if (await hasActiveTrip(driverId)) return { error: 'ON_TRIP' as const };
  const phone = d.phone;
  // Tell him first, while his phone is still subscribed to this account.
  const { enqueueDriver } = await import('@/server/push');
  await enqueueDriver(prisma, driverId, 'IL-Y: you left the fleet', `You were moved out of ${d.fleet?.name ?? 'the fleet'}. Sign in with your phone to work for yourself.`, { url: '/driver/register', tag: 'account', dedupeKey: `leftfleet:${driverId}`, msg: { k: 'driver.leftFleet', p: { fleet: d.fleet?.name ?? '' } } });
  // His next sign-in by phone opens the registration with his documents already there (made before the account
  // closes, while his login still finds the old documents).
  const applicant = (await prisma.driverApplicant.findUnique({ where: { phone } })) ?? (await prisma.driverApplicant.create({ data: { phone, legalName: d.user.displayName } }));
  await startNewApplication(applicant.id, null, null);
  await prisma.$transaction((tx) => closeDriverAccountTx(tx, driverId, `left fleet ${d.fleetId}`, actorId));
  return { ok: true as const };
}
