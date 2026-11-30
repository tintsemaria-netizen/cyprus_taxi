import { prisma } from '@/lib/db';
import { resolveFinal, currentSettlements } from '@/server/driver/earnings';
import { isValidIban, normalizeIban } from '@/lib/iban';

// Card money of a fleet (2026-11-30, operator: «выплаты картой собственнику таксопарка от заработка его водителей.
// Если он дал кому-то независимому водителю доступ к своей машине, то это уже идёт самому водителю»).
// Who is owed a trip's card money is fixed on the trip when it is completed (Assignment.payFleetId). Cash is
// always the driver's — he took it in the car. Shown to the fleet owner; read with the same fare rules as the
// driver's earnings (resolveFinal), so both screens always agree.

interface Row { driverId: string; name: string; trips: number; totalCents: number; cashCents: number; cardCents: number }
const isCard = (m: string | null | undefined) => /CARD/i.test(m ?? '');

async function rows(where: object) {
  const asgs = await prisma.assignment.findMany({
    where: { reason: 'completed', ...where },
    select: { bookingId: true, driverId: true, driverPublicName: true, booking: { select: { fare: { select: { priceType: true, estimateCents: true, waitingCents: true, finalCents: true, currency: true, paymentStatus: true, paymentMethod: true } } } } },
  });
  const settle = await currentSettlements(asgs.map((a) => a.bookingId));
  const by = new Map<string, Row>();
  for (const a of asgs) {
    const r = resolveFinal(a.booking.fare, settle.get(a.bookingId) ?? null);
    const row = by.get(a.driverId) ?? { driverId: a.driverId, name: a.driverPublicName, trips: 0, totalCents: 0, cashCents: 0, cardCents: 0 };
    row.trips += 1;
    if (r.finalCents != null && r.currency === 'EUR') {
      row.totalCents += r.finalCents;
      if (isCard(a.booking.fare?.paymentMethod)) row.cardCents += r.finalCents; else row.cashCents += r.finalCents;
    }
    by.set(a.driverId, row);
  }
  // Today's name of each driver (the trip keeps the name it had then; a rename shows the new one here).
  const names = await prisma.driver.findMany({ where: { id: { in: [...by.keys()] } }, select: { id: true, publicName: true } });
  for (const d of names) { const r = by.get(d.id); if (r) r.name = d.publicName; }
  return [...by.values()].sort((x, y) => y.cardCents - x.cardCents || y.totalCents - x.totalCents);
}

const dayRe = /^\d{4}-\d{2}-\d{2}$/;
const cyDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Nicosia' }).format(d);

export function payoutView(p: { id: string; fromDay: string; toDay: string; amountCents: number; paidAt: Date; note: string | null; source: string }) {
  return { id: p.id, fromDay: p.fromDay, toDay: p.toDay, amountCents: p.amountCents, paidAt: p.paidAt.toISOString(), note: p.note, auto: p.source === 'AUTO' };
}

/** «Вам выплатили» push to the fleet owner (2026-11-30, operator), in his language (public/sw.js MSG_TEXT 'fleet.paid'). */
async function tellOwner(fleetId: string, payoutId: string, cents: number, fromDay: string, toDay: string) {
  const f = await prisma.fleet.findUnique({ where: { id: fleetId }, select: { owner: { select: { id: true, role: true } } } });
  if (!f) return;
  const amount = (cents / 100).toFixed(2);
  const { enqueue } = await import('@/server/outbox');
  // An owner who also drives signs in with his driver login: his phone is subscribed as a driver.
  await enqueue(prisma, {
    audience: f.owner.role === 'DRIVER' ? `DRIVER:${f.owner.id}` : `STAFF:${f.owner.id}`,
    title: 'IL-Y payout', body: `€${amount} paid · ${fromDay} — ${toDay}`, url: '/fleet/payouts', tag: `fleet-paid-${payoutId}`,
    msg: { k: 'fleet.paid', p: { amount, from: fromDay, to: toDay } }, dedupeKey: `fleetpaid:${payoutId}`,
  });
}

/**
 * The automatic payout (2026-11-30, operator: «в основном автоматическая выплата») writes its own record here when the
 * bank / payment system confirms it — the same list the superadmin marks by hand. Reported twice = written once.
 */
export async function recordAutoPayout(input: { fleetId: string; fromDay: string; toDay: string; amountCents: number; providerRef: string; paidAt?: Date }) {
  if (!dayRe.test(input.fromDay) || !dayRe.test(input.toDay) || input.toDay < input.fromDay) return { error: 'DAYS' as const };
  if (!Number.isInteger(input.amountCents) || input.amountCents < 1) return { error: 'AMOUNT' as const };
  const ref = input.providerRef.trim().slice(0, 120);
  if (!ref) return { error: 'REF' as const };
  const was = await prisma.fleetPayout.findUnique({ where: { providerRef: ref } });
  if (was) return { payout: payoutView(was), duplicate: true };
  try {
    const p = await prisma.fleetPayout.create({ data: { fleetId: input.fleetId, fromDay: input.fromDay, toDay: input.toDay, amountCents: input.amountCents, source: 'AUTO', providerRef: ref, paidAt: input.paidAt ?? new Date() } });
    await tellOwner(p.fleetId, p.id, p.amountCents, p.fromDay, p.toDay);
    return { payout: payoutView(p), duplicate: false };
  } catch {
    const p = await prisma.fleetPayout.findUnique({ where: { providerRef: ref } }); // a parallel report won
    return p ? { payout: payoutView(p), duplicate: true } : { error: 'REF' as const };
  }
}

/** Payouts marked for days inside the period (a payout counts where its days overlap the period). */
async function paidIn(fleetId: string, fromDay: string, lastDay: string) {
  const rows = await prisma.fleetPayout.findMany({ where: { fleetId, voidedAt: null, fromDay: { lte: lastDay }, toDay: { gte: fromDay } }, orderBy: { paidAt: 'desc' } });
  return rows.map(payoutView);
}

/** «Отметить выплату» by hand (the superadmin) — next to the automatic ones. Any number, one after another. */
export async function markPayout(fleetId: string, by: string, raw: { fromDay?: unknown; toDay?: unknown; amountCents?: unknown; note?: unknown }) {
  const fromDay = typeof raw.fromDay === 'string' && dayRe.test(raw.fromDay) ? raw.fromDay : null;
  const toDay = typeof raw.toDay === 'string' && dayRe.test(raw.toDay) ? raw.toDay : null;
  const cents = typeof raw.amountCents === 'number' && Number.isInteger(raw.amountCents) ? raw.amountCents : 0;
  if (!fromDay || !toDay || toDay < fromDay) return { error: 'DAYS' as const };
  if (cents < 1 || cents > 100_000_000) return { error: 'AMOUNT' as const };
  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 200) || null : null;
  const p = await prisma.fleetPayout.create({ data: { fleetId, fromDay, toDay, amountCents: cents, paidById: by, note } });
  await tellOwner(fleetId, p.id, cents, fromDay, toDay);
  return { payout: payoutView(p) };
}

/** A mistaken mark is cancelled, never deleted. */
export async function voidPayout(fleetId: string, id: string, by: string): Promise<boolean> {
  const r = await prisma.fleetPayout.updateMany({ where: { id, fleetId, voidedAt: null }, data: { voidedAt: new Date(), voidedById: by } });
  return r.count === 1;
}

/** [from, to) — the fleet's drivers (card → the owner) and other drivers on the fleet's cars (card → themselves). */
export async function fleetPayouts(fleetId: string, from: Date, to: Date) {
  const endedAt = { gte: from, lt: to };
  const fromDay = cyDay(from), lastDay = cyDay(new Date(to.getTime() - 1));
  const [mine, guests, fleet, paid] = await Promise.all([
    rows({ payFleetId: fleetId, endedAt }),
    rows({ endedAt, vehicle: { fleetId }, OR: [{ payFleetId: null }, { payFleetId: { not: fleetId } }] }),
    prisma.fleet.findUnique({ where: { id: fleetId }, select: { iban: true, ibanHolder: true } }),
    paidIn(fleetId, fromDay, lastDay),
  ]);
  const sum = (xs: Row[], k: 'trips' | 'totalCents' | 'cashCents' | 'cardCents') => xs.reduce((s, x) => s + x[k], 0);
  return {
    from: from.toISOString(), to: to.toISOString(),
    totals: { trips: sum(mine, 'trips'), totalCents: sum(mine, 'totalCents'), cashCents: sum(mine, 'cashCents'), cardCents: sum(mine, 'cardCents') },
    drivers: mine,
    guests,
    payTo: { iban: fleet?.iban ?? null, ibanHolder: fleet?.ibanHolder ?? null },
    // «Выплачено» (2026-11-30): marks by the superadmin; «осталось» = card money − paid.
    fromDay, lastDay,
    paid,
    paidCents: paid.reduce((x, p) => x + p.amountCents, 0),
  };
}

export async function setFleetPayTo(fleetId: string, ibanRaw: unknown, holderRaw: unknown): Promise<{ ok: true } | { error: 'IBAN' }> {
  const iban = typeof ibanRaw === 'string' ? ibanRaw.trim() : '';
  const holder = typeof holderRaw === 'string' ? holderRaw.trim().slice(0, 80) : '';
  if (iban && !isValidIban(iban)) return { error: 'IBAN' };
  await prisma.fleet.update({ where: { id: fleetId }, data: { iban: iban ? normalizeIban(iban) : null, ibanHolder: holder || null } });
  return { ok: true };
}
