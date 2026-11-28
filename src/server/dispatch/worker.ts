import { prisma } from '@/lib/db';
import { config } from '@/lib/config';
import { findBestCandidate, RADIUS_STAGES_KM } from './eligibility';
import { startSearchTx, searchDeadline } from './search';
import { FREE_BOARD_SEC } from './free-orders';

/** Offer rounds before the free-orders board (operator 2026-11-27: «два круга»). */
export const OFFER_ROUNDS = 2;
import { runPreassignments } from './preassign';
import { createOffer, expireOffer, acceptOffer } from './offers';
import { rematchBooking } from './lifecycle';
import { enqueuePassenger } from '@/server/push';
import { recordEvent } from '@/server/events';
import { heartbeat } from '@/server/workers/heartbeat';
import { runPassengerReminders } from './passenger-reminders';
import { purgePassengerLocations } from '@/server/passenger-location';
import { tryLiveShare, expireShares, matchPrebookings, dissolveUnclaimedTx } from '@/server/share';

// Supervised worker loop (Task 012 §4, restructured for Task 016 §4). Postgres-backed jobs with
// a lease so multiple instances/ticks are safe; recovers on restart because state lives in the DB.
// One tick runs FOUR isolated sections in priority order — dispatch first (never blocked by the
// others), then notifications, analytics export, and (on a slow cadence) maintenance. Each writes
// a WorkerHeartbeat so cross-process health is real, not a module-local timer. External calls
// (Google, push, ClickHouse) happen outside DB transactions.

const TICK_MS = 2000;
const LEASE_MS = 10_000;
const TICK_JOB_BUDGET_MS = 6000; // stop starting new jobs after this much of a tick
const MAINTENANCE_EVERY_TICKS = Math.max(1, Math.round(300_000 / TICK_MS)); // ~5 min

// Next.js compiles instrumentation.ts and route handlers into SEPARATE bundles, so a
// plain module-level singleton would be duplicated. Anchor the worker state on globalThis
// so the health route and the worker (started from instrumentation) share one instance,
// and the timer is never started twice.
interface DispatchState { running: boolean; timer: ReturnType<typeof setInterval> | null; lastTickAt: number; workerId: string; tickCount: number; }
const g = globalThis as unknown as { __ilyasDispatch?: DispatchState };
const state: DispatchState = (g.__ilyasDispatch ??= { running: false, timer: null, lastTickAt: 0, workerId: `w-${Math.floor(Date.now() % 1e9)}-${process.pid}`, tickCount: 0 });

// In-process view (used only in the legacy single-process mode). In dedicated-worker mode the
// health route reads WorkerHeartbeat instead, because the worker ticks in a different process.
export function getDispatchHealth() {
  return { workerId: state.workerId, lastTickAt: state.lastTickAt, alive: state.lastTickAt > 0 && Date.now() - state.lastTickAt < TICK_MS * 5 };
}

export function startWorkers() {
  if (state.timer) return; // already started
  state.timer = setInterval(() => { void runOnce(); }, TICK_MS);
   
  console.log(`[worker] ${state.workerId} started (tick ${TICK_MS}ms)`);
}
// Back-compat alias (older callers / tests).
export const startDispatchWorker = startWorkers;

export async function runOnce(): Promise<void> {
  if (state.running) return; // never overlap ticks in this process
  state.running = true;
  try {
    state.lastTickAt = Date.now();
    state.tickCount++;
    const now = new Date();

    // --- Section 1: DISPATCH (highest priority; isolated so a slow section never delays it) ---
    try {
      await runDispatchSection(now);
      await heartbeat('dispatch', state.workerId, { tick: state.tickCount });
    } catch (e) { console.error('[dispatch] section error', e); }

    // --- Section 2: NOTIFICATIONS (durable outbox drain) ---
    try {
      const { drainOutbox } = await import('@/server/outbox');
      const r = await drainOutbox(now);
      await heartbeat('notifications', state.workerId, { claimed: r.claimed });
    } catch (e) { console.error('[outbox] drain error', e); }

    // --- Section 2b: RECEIPT E-MAILS (no-op until an e-mail provider is configured) ---
    try {
      const { drainReceiptEmails } = await import('@/server/email/receipts');
      await drainReceiptEmails(now);
    } catch (e) { console.error('[receipt-email] drain error', e); }
    try {
      const { drainReceiptDigests } = await import('@/server/email/receipt-digest');
      await drainReceiptDigests(now);
    } catch (e) { console.error('[receipt-digest] drain error', e); }

    // --- Section 3: ANALYTICS EXPORT (no-op unless ClickHouse configured; never blocks ops) ---
    try {
      const { drainAnalytics } = await import('@/server/analytics/exporter');
      const r = await drainAnalytics(now);
      await heartbeat('analytics', state.workerId, r);
    } catch (e) { console.error('[analytics] export error', e); }

    // --- Section 4: MAINTENANCE (slow cadence: retention, doc-expiry enforcement) ---
    if (state.tickCount % MAINTENANCE_EVERY_TICKS === 0) {
      try {
        const { runMaintenance } = await import('@/server/workers/maintenance');
        const r = await runMaintenance(now);
        try { const { enforceDocumentExpiries } = await import('@/server/applications'); await enforceDocumentExpiries(now); } catch (e) { console.error('[expiry] error', e); }
        try { const { runKycRetention } = await import('@/server/kyc-retention'); await runKycRetention(now); } catch (e) { console.error('[kyc-retention] error', e); }
        // Weekly / monthly receipt summaries (2026-11-26).
        try { const { scheduleReceiptDigests } = await import('@/server/email/receipt-digest'); await scheduleReceiptDigests(now); } catch (e) { console.error('[receipt-digest] schedule error', e); }
        try { const { rescanPendingDocuments } = await import('@/server/scan'); await rescanPendingDocuments(); } catch (e) { console.error('[rescan] error', e); }
        // Own Cyprus address base: weekly OpenStreetMap refresh in a child process (2026-11-19).
        try { const { maybeStartOsmImport } = await import('@/server/osm/schedule'); const s = await maybeStartOsmImport(now); if (s === 'started') console.log('[osm-import] started'); } catch (e) { console.error('[osm-import] error', e); }
        await heartbeat('maintenance', state.workerId, r);
      } catch (e) { console.error('[maintenance] error', e); }
    }
  } catch (e) {
     
    console.error('[worker] tick error', e);
  } finally {
    state.running = false;
  }
}

// The dispatch work of a single tick: promote scheduled, rematch on GPS loss, resolve expired
// offers, and advance SEARCHING bookings that have no live offer.
async function runDispatchSection(now: Date): Promise<void> {
  const started = Date.now();
  // Pre-assignments first: a commitment that lapses at the scheduled lead is promoted to normal
  // search in the same tick.
  await runPreassignments(now);
  await runPassengerReminders(now); // passenger "ride in ~1 hour" push for pre-bookings
  await purgePassengerLocations(now); // shared passenger location: kept only until pickup
  await promoteScheduled(now);
  await rematchOnGpsLoss(now);
  await repairSearchWithoutJob(now);
  // Ride-share (Task 022): unanswered proposals lapse; pre-bookings are paired every ~30 s.
  await expireShares(now);
  if (state.tickCount % 15 === 1) await matchPrebookings(now);

  const expired = await prisma.driverOffer.findMany({ where: { status: 'OFFERED', expiresAt: { lt: now } }, select: { id: true } });
  for (const o of expired) await expireOffer(o.id);

  const jobs = await prisma.dispatchJob.findMany({
    where: { booking: { status: 'SEARCHING' }, OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
    select: { id: true, bookingId: true },
    take: 25,
  });
  for (const j of jobs) {
    // Time budget: a slow tick (e.g. degraded Google routing) must not starve offer expiry,
    // promotion and GPS-loss handling — the remaining jobs are picked up next tick.
    if (Date.now() - started > TICK_JOB_BUDGET_MS) break;
    const active = await prisma.driverOffer.findFirst({ where: { activeBookingId: j.bookingId } });
    if (active) continue; // waiting on an outstanding offer
    // Claim a short lease so only one worker/tick processes this job.
    const claimed = await prisma.dispatchJob.updateMany({
      where: { id: j.id, OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
      data: { leaseOwner: state.workerId, leaseUntil: new Date(Date.now() + LEASE_MS) },
    });
    if (claimed.count === 0) continue;
    try {
      await processJob(j.id);
    } catch (e) {
      // Isolate per-job failure (e.g. a slow/erroring route lookup) so it never stops
      // deadline handling for the rest of the queue this tick.
       
      console.error(`[dispatch] job ${j.id} error`, e);
    } finally {
      await prisma.dispatchJob.updateMany({ where: { id: j.id, leaseOwner: state.workerId }, data: { leaseUntil: null, leaseOwner: null } });
    }
  }
}

async function processJob(jobId: string): Promise<void> {
  const job = await prisma.dispatchJob.findUnique({ where: { id: jobId }, include: { booking: true } });
  if (!job || job.booking.status !== 'SEARCHING') return;
  const now = new Date();

  // Search flow (2026-11-12): offer to nearby drivers one by one → when nobody is left to offer
  // (or the offering phase hits its deadline) the ride is OPENED on the drivers' free-orders
  // board for FREE_BOARD_SEC → still untaken → NO_DRIVER (the passenger re-orders).
  if (!job.openedAt && job.deadlineAt < now) { await openJob(jobId, now, 'deadline'); return; }
  if (job.openedAt && job.deadlineAt >= now) return; // on the free-orders board; no more offers

  // Ride-share (Task 022): an opted-in airport/intercity ride first tries to join a running trip
  // on its way: every fitting co-rider car gets it at once for 60 s (2026-11-23); meanwhile no ordinary offers.
  if (!job.openedAt && (await tryLiveShare(job.bookingId, now))) return;

  // Board window over without anyone taking it → give up (NO_DRIVER).
  if (job.deadlineAt < now) {
    const gaveUp = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Booking" WHERE id = ${job.bookingId} FOR UPDATE`;
      const b = await tx.booking.findUnique({ where: { id: job.bookingId } });
      let flagged = false;
      if (b && b.status === 'SEARCHING') {
        const ub = await tx.booking.update({ where: { id: job.bookingId }, data: { status: 'NO_DRIVER', revision: { increment: 1 } } });
        await tx.bookingEvent.create({ data: { bookingId: job.bookingId, type: 'NO_DRIVER', actorType: 'SYSTEM', beforeStatus: 'SEARCHING', afterStatus: 'NO_DRIVER' } });
        await recordEvent(tx, { eventType: 'booking.no_driver', aggregateType: 'booking', aggregateId: job.bookingId, aggregateVersion: ub.revision, correlationId: job.bookingId, payload: { bookingId: job.bookingId, status: 'NO_DRIVER' } });
        await enqueuePassenger(tx, job.bookingId, 'No driver available', 'We couldn’t find a driver right now. Tap to try again.', { msg: { k: 'ride.noDriver' } });
        flagged = true;
      }
      await tx.dispatchJob.deleteMany({ where: { id: jobId } });
      return flagged;
    });
    void gaveUp;
    return;
  }

  // Find the best candidate, expanding the radius in stages if the closer ring is empty.
  // ETAs are cached across stages so an inner-ring driver is road-routed at most once per job.
  // Pre-booked ride-share pair (Task 022): the host's ride is offered to online drivers who take
  // co-riders and have seats for both; the co-rider joins on acceptance. If no such driver is left,
  // the pair splits into two normal rides (full price) and both are searched as usual.
  const pair = await prisma.shareGroup.findFirst({ where: { activeHostBookingId: job.bookingId, status: 'MATCHED' }, include: { guest: { select: { passengerCount: true } } } });
  const target = pair ? { ...job.booking, passengerCount: job.booking.passengerCount + pair.guest.passengerCount, requireAcceptsShared: true } : job.booking;
  const etaCache = new Map<string, { etaSec: number; approx: boolean; roadM?: number }>();
  let stage = job.radiusStage;
  let candidate = await findBestCandidate(target, RADIUS_STAGES_KM[Math.min(stage, RADIUS_STAGES_KM.length - 1)], job.triedDriverIds, etaCache);
  while (!candidate && stage < RADIUS_STAGES_KM.length - 1) {
    stage++;
    candidate = await findBestCandidate(target, RADIUS_STAGES_KM[stage], job.triedDriverIds, etaCache);
  }
  if (stage !== job.radiusStage) await prisma.dispatchJob.update({ where: { id: jobId }, data: { radiusStage: stage } });
  if (!candidate && pair) {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Booking" WHERE id = ${job.bookingId} FOR UPDATE`;
      await dissolveUnclaimedTx(tx, job.bookingId);
    });
    return; // next tick: the host searches alone; the co-rider is promoted by promoteScheduled
  }
  if (!candidate && job.offerRound < OFFER_ROUNDS && job.triedDriverIds.length > job.blockedDriverIds.length) {
    // Second round (operator 2026-11-27): everyone nearby declined or missed it → offer it to them once more,
    // nearest first, from the first radius again. A driver who released / lost this ride stays out.
    await prisma.dispatchJob.update({ where: { id: jobId }, data: { offerRound: { increment: 1 }, triedDriverIds: job.blockedDriverIds, radiusStage: 0 } });
    await prisma.bookingEvent.create({ data: { bookingId: job.bookingId, type: 'OFFER_ROUND', actorType: 'SYSTEM', beforeStatus: 'SEARCHING', afterStatus: 'SEARCHING', reason: `round ${job.offerRound + 1}` } });
    return; // next tick searches again
  }
  if (!candidate) {
    // Every eligible nearby driver has been offered the ride (or there is none): open it to all
    // drivers. A scheduled ride searched ahead of its time keeps retrying until its deadline.
    if (job.booking.scheduledAt && job.booking.scheduledAt > now) return;
    await openJob(jobId, now, 'no-candidates');
    return;
  }
  const offer = await createOffer(job.bookingId, candidate);
  // «Автопринятие заказов» (2026-11-28, operator): accept at once for a driver who switched it on. If the accept
  // is refused (he just went offline, car unbound…), the offer stays and he can still answer it himself.
  if (offer) {
    const d = await prisma.driver.findUnique({ where: { id: candidate.driverId }, select: { autoAccept: true } });
    if (d?.autoAccept) await acceptOffer(offer.id, candidate.driverId, { auto: true });
  }
}

// Put a searching ride on the drivers' free-orders board for FREE_BOARD_SEC.
async function openJob(jobId: string, now: Date, reason: 'no-candidates' | 'deadline'): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const job = await tx.dispatchJob.findUnique({ where: { id: jobId } });
    if (!job || job.openedAt) return;
    await tx.$executeRaw`SELECT 1 FROM "Booking" WHERE id = ${job.bookingId} FOR UPDATE`;
    const b = await tx.booking.findUnique({ where: { id: job.bookingId } });
    if (!b || b.status !== 'SEARCHING') return;
    // An outstanding offer (deadline case) is left to resolve; the board only opens without one.
    if (await tx.driverOffer.findFirst({ where: { activeBookingId: job.bookingId } })) return;
    await dissolveUnclaimedTx(tx, job.bookingId); // a ride-share pair goes to the board as a normal ride
    await tx.dispatchJob.update({ where: { id: jobId }, data: { openedAt: now, deadlineAt: new Date(now.getTime() + FREE_BOARD_SEC * 1000) } });
    await tx.bookingEvent.create({ data: { bookingId: job.bookingId, type: 'OPENED_TO_FREE_BOARD', actorType: 'SYSTEM', beforeStatus: 'SEARCHING', afterStatus: 'SEARCHING', reason } });
  });
}

// Invariant repair: a SEARCHING booking without a DispatchJob is never progressed by the worker
// (it would wait forever). Any such booking — from a legacy path or a future bug — gets a fresh
// job with a normal search deadline, and the repair is recorded on the booking's event trail.
export async function repairSearchWithoutJob(now: Date = new Date()): Promise<number> {
  const orphans = await prisma.booking.findMany({ where: { status: 'SEARCHING', dispatchJob: null }, select: { id: true }, take: 25 });
  let repaired = 0;
  for (const o of orphans) {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Booking" WHERE id = ${o.id} FOR UPDATE`;
      const b = await tx.booking.findUnique({ where: { id: o.id }, select: { status: true, dispatchJob: { select: { id: true } } } });
      if (!b || b.status !== 'SEARCHING' || b.dispatchJob) return;
      await startSearchTx(tx, o.id, { deadlineAt: searchDeadline(now) });
      await tx.bookingEvent.create({ data: { bookingId: o.id, type: 'SEARCH_REPAIRED', actorType: 'SYSTEM', beforeStatus: 'SEARCHING', afterStatus: 'SEARCHING', reason: 'missing dispatch job' } });
      repaired++;
    });
  }
  if (repaired) console.warn(`[dispatch] repaired ${repaired} SEARCHING booking(s) without a dispatch job`);
  return repaired;
}

// Scheduled rides sit as REQUESTED until their lead window, then enter live dispatch.
// The search deadline runs to pickup time (never reserving a driver for hours ahead).
export async function promoteScheduled(now: Date): Promise<void> {
  const leadMs = config.dispatch.scheduleLeadMinutes * 60 * 1000;
  // Ride-share pairs (Task 022) go online earlier than other pre-bookings.
  const pairLeadMs = config.share.pairSearchLeadMinutes * 60 * 1000;
  const due = await prisma.booking.findMany({
    // A ride a driver has pre-booked is handled by runPreassignments (converted or lapsed), never
    // searched in parallel.
    where: {
      status: 'REQUESTED', preAssignments: { none: { status: 'COMMITTED' } },
      OR: [
        { scheduledAt: { not: null, lte: new Date(now.getTime() + leadMs) } },
        { scheduledAt: { not: null, lte: new Date(now.getTime() + pairLeadMs) }, shareAsHost: { some: { status: 'MATCHED', activeHostBookingId: { not: null } } } },
      ],
    },
    select: { id: true },
    take: 25,
  });
  for (const s of due) {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Booking" WHERE id = ${s.id} FOR UPDATE`;
      const b = await tx.booking.findUnique({ where: { id: s.id } });
      if (!b || b.status !== 'REQUESTED' || !b.scheduledAt) return;
      // Ride-share pre-booked pair (Task 022): the co-rider never searches on its own while the pair
      // holds — it rides with whoever takes the host (pre-assigned, or offered online now). An
      // unanswered pre-booking proposal is dropped: the ride searches normally.
      const pair = await tx.shareGroup.findFirst({ where: { OR: [{ activeHostBookingId: b.id }, { activeGuestBookingId: b.id }] } });
      if (pair?.status === 'MATCHED' && pair.guestBookingId === b.id) return;
      if (pair?.status === 'PROPOSED') await dissolveUnclaimedTx(tx, b.id);
      const deadline = new Date(Math.max(now.getTime() + config.dispatch.searchDeadlineSeconds * 1000, b.scheduledAt.getTime()));
      await startSearchTx(tx, b.id, { deadlineAt: deadline });
      const ub = await tx.booking.update({ where: { id: b.id }, data: { status: 'SEARCHING', revision: { increment: 1 } } });
      await tx.bookingEvent.create({ data: { bookingId: b.id, type: 'SCHEDULED_PROMOTED', actorType: 'SYSTEM', beforeStatus: 'REQUESTED', afterStatus: 'SEARCHING' } });
      await recordEvent(tx, { eventType: 'booking.scheduled_promoted', aggregateType: 'booking', aggregateId: b.id, aggregateVersion: ub.revision, correlationId: b.id, payload: { bookingId: b.id, status: 'SEARCHING' } });
    });
  }
}

// Prolonged pre-pickup GPS loss expires the assignment and rematches. Only ASSIGNED /
// EN_ROUTE (never ARRIVED or IN_PROGRESS — an in-trip GPS drop must not reassign anyone).
async function rematchOnGpsLoss(now: Date): Promise<void> {
  const cutoff = now.getTime() - config.dispatch.gpsLossRematchSeconds * 1000;
  const active = await prisma.assignment.findMany({
    where: { activeBookingId: { not: null }, booking: { status: { in: ['ASSIGNED', 'EN_ROUTE'] } } },
    select: { id: true, activeBookingId: true, driverId: true, assignedAt: true },
  });
  for (const a of active) {
    const loc = await prisma.latestDriverLocation.findUnique({ where: { driverId: a.driverId } });
    const lastAt = loc ? Math.max(loc.sampledAt.getTime(), loc.receivedAt.getTime()) : a.assignedAt.getTime();
    if (lastAt >= cutoff) continue; // still fresh enough (cheap pre-check)
    const rematched = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Booking" WHERE id = ${a.activeBookingId!} FOR UPDATE`;
      const b = await tx.booking.findUnique({ where: { id: a.activeBookingId! } });
      if (!b || !['ASSIGNED', 'EN_ROUTE'].includes(b.status)) return false; // never ARRIVED/IN_PROGRESS
      // Guard against a stale observation: the active assignment must still be the exact
      // one we sampled (not a fresh replacement), and its driver's GPS still lost.
      const cur = await tx.assignment.findFirst({ where: { activeBookingId: b.id } });
      if (!cur || cur.id !== a.id || cur.driverId !== a.driverId) return false;
      const loc2 = await tx.latestDriverLocation.findUnique({ where: { driverId: cur.driverId } });
      const lastAt2 = loc2 ? Math.max(loc2.sampledAt.getTime(), loc2.receivedAt.getTime()) : cur.assignedAt.getTime();
      if (lastAt2 >= now.getTime() - config.dispatch.gpsLossRematchSeconds * 1000) return false; // GPS recovered under lock
      await rematchBooking(tx, b.id, cur.driverId, 'prolonged pre-pickup GPS loss', 'SYSTEM');
      return true;
    });
    void rematched; // passenger rematch notification is enqueued inside rematchBooking (atomic)
  }
}
