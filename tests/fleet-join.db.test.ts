import { describe, it, expect } from 'vitest';

// Fleets and accounts (2026-11-30, operator): a driver joins a fleet only by the owner's invitation, with only his own
// documents; a new account closes the old one (its trips stay with its fleet); his documents are carried over and
// checked again; taken out of a fleet he continues «for himself» by his phone.
import { prisma } from '@/lib/db';
import { createInvite, acceptInvite, invitePreview, leaveFleet } from '@/server/fleet-join';
import { verifiedApplicant } from '@/server/applicant';
import { submitApplication, approveApplication, missingRequirements } from '@/server/applications';
import { saveDocument } from '@/server/storage';
import { randomUUID } from 'crypto';

const RUN = String(Date.now()).slice(-8);
const PHONE = `+3579${RUN}`;
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const tokenOf = (link: string) => link.split('#')[1];

async function fleet(name: string) {
  const owner = await prisma.staffUser.create({ data: { login: `fj-${name}-${RUN}`, passwordHash: 'x', role: 'FLEET_OWNER', displayName: name } });
  return { owner, fleet: await prisma.fleet.create({ data: { name: `${name} ${RUN}`, ownerId: owner.id } }) };
}

/** Fill a fleet application with his own documents (accepted, clean, dated) and approve it. */
async function fillAndApprove(applicationId: string, adminId: string) {
  await prisma.driverApplication.update({ where: { id: applicationId }, data: {
    identity: JSON.stringify({ legalName: `Kostas ${RUN}`, dateOfBirth: '1990-01-01', address: 'Limassol', country: 'CY' }),
    driving: JSON.stringify({ licenceNumber: 'L1', licenceCountry: 'CY', licenceExpiry: '2030-01-01', taxiLicenceNumber: 'T1' }) } });
  const have = new Set((await prisma.applicationDocument.findMany({ where: { applicationId } })).map((d) => d.slot));
  for (const slot of ['passport', 'selfie', 'licence_front', 'taxi_licence']) {
    if (have.has(slot)) continue;
    const id = randomUUID();
    const s = await saveDocument(applicationId, id, jpeg);
    if ('error' in s) throw new Error(s.error);
    await prisma.applicationDocument.create({ data: { id, applicationId, slot, storageKey: s.storageKey, mime: s.mime, sizeBytes: s.sizeBytes, sha256: s.sha256, scanStatus: 'CLEAN', decision: 'PENDING', revision: 1, expiresAt: new Date('2030-01-01') } });
  }
  await prisma.applicationDocument.updateMany({ where: { applicationId }, data: { decision: 'ACCEPTED', scanStatus: 'CLEAN', expiresAt: new Date('2030-01-01') } });
  const app = await prisma.driverApplication.findUniqueOrThrow({ where: { id: applicationId }, include: { applicant: true } });
  const sub = await submitApplication(app.applicantId);
  expect(sub.ok).toBe(true);
  const fresh = await prisma.driverApplication.findUniqueOrThrow({ where: { id: applicationId } });
  const r = await approveApplication(applicationId, adminId, fresh.revision);
  if (!r.ok) throw new Error(`${r.code} ${r.message}`);
  return (r.data as { driverId: string }).driverId;
}

describe('fleet invitations and new accounts', () => {
  it('invite → own documents only → in the fleet; another fleet → new account, old one closed; taken out → «for himself» with documents carried', async () => {
    const admin = await prisma.staffUser.findFirstOrThrow({ where: { login: 'admin' } });
    const A = await fleet('FleetA'), B = await fleet('FleetB');

    // A: the owner invites; a wrong number cannot use it; the right one joins with only his own documents.
    expect(await createInvite(A.fleet.id, A.owner.id, 'nope')).toEqual({ error: 'PHONE' });
    const invA = await createInvite(A.fleet.id, A.owner.id, PHONE, 'https://il-y.taxi');
    if ('error' in invA) throw new Error('invite');
    expect(invA.link.startsWith('https://il-y.taxi/driver/join#')).toBe(true);
    expect(await invitePreview(tokenOf(invA.link))).toMatchObject({ fleet: `FleetA ${RUN}` });
    const stranger = await verifiedApplicant(`+3579${String(Number(RUN) + 1).padStart(8, '0')}`);
    expect(await acceptInvite(stranger.id, tokenOf(invA.link))).toEqual({ error: 'OTHER_PHONE' });
    const me = await verifiedApplicant(PHONE);
    const j1 = await acceptInvite(me.id, tokenOf(invA.link));
    if ('error' in j1) throw new Error('join');
    expect(await acceptInvite(me.id, tokenOf(invA.link))).toEqual({ error: 'INVALID' }); // used once
    const app1 = await prisma.driverApplication.findUniqueOrThrow({ where: { id: j1.applicationId } });
    expect(app1.fleetId).toBe(A.fleet.id);
    expect(missingRequirements(app1, new Set(['passport', 'selfie', 'licence_front', 'taxi_licence'])).filter((m) => m.startsWith('vehicle') || m.startsWith('photo'))).toEqual([]);
    const d1 = await fillAndApprove(j1.applicationId, admin.id);
    const drv1 = await prisma.driver.findUniqueOrThrow({ where: { id: d1 }, include: { bindings: true } });
    expect(drv1).toMatchObject({ fleetId: A.fleet.id, active: true });
    expect(drv1.bindings).toHaveLength(0); // no car of his own — the fleet's cars
    expect(await createInvite(A.fleet.id, A.owner.id, PHONE)).toEqual({ error: 'ALREADY' });

    // B invites him while he works in A: a new application with his documents carried (unchecked);
    // approving it closes the A account, which stays with A.
    const invB = await createInvite(B.fleet.id, B.owner.id, PHONE);
    if ('error' in invB) throw new Error('inviteB');
    const j2 = await acceptInvite(me.id, tokenOf(invB.link));
    if ('error' in j2) throw new Error('joinB');
    expect(j2.applicationId).not.toBe(j1.applicationId);
    const carried = await prisma.applicationDocument.findMany({ where: { applicationId: j2.applicationId } });
    expect(carried.map((d) => d.slot).sort()).toEqual(['licence_front', 'passport', 'selfie', 'taxi_licence']);
    expect(carried.every((d) => d.decision === 'PENDING')).toBe(true);
    expect((await prisma.driver.findUniqueOrThrow({ where: { id: d1 } })).active).toBe(true); // still working meanwhile
    const d2 = await fillAndApprove(j2.applicationId, admin.id);
    const old = await prisma.driver.findUniqueOrThrow({ where: { id: d1 }, include: { user: true } });
    expect(old).toMatchObject({ active: false, fleetId: A.fleet.id });
    expect(old.user.active).toBe(false);
    expect(old.user.login).not.toBe(PHONE);
    const now2 = await prisma.driver.findUniqueOrThrow({ where: { id: d2 }, include: { user: true } });
    expect(now2).toMatchObject({ active: true, fleetId: B.fleet.id });
    expect(now2.user.login).toBe(PHONE);

    // The admin takes him out of B: that account closes; a new «for himself» application waits with his documents.
    expect(await leaveFleet(d2, admin.id)).toEqual({ ok: true });
    expect((await prisma.driver.findUniqueOrThrow({ where: { id: d2 } })).active).toBe(false);
    const app3 = await prisma.driverApplication.findUniqueOrThrow({ where: { applicantId: me.id }, include: { documents: true } });
    expect(app3.fleetId).toBeNull();
    expect(app3.carriedFromId).toBe(j2.applicationId);
    expect(app3.documents.map((d) => d.slot).sort()).toEqual(['licence_front', 'passport', 'selfie', 'taxi_licence']);
    expect(missingRequirements(app3, new Set(app3.documents.map((d) => d.slot)))).toContain('doc.vehicle_reg'); // his car now
  });
});
