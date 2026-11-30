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

/** [from, to) — the fleet's drivers (card → the owner) and other drivers on the fleet's cars (card → themselves). */
export async function fleetPayouts(fleetId: string, from: Date, to: Date) {
  const endedAt = { gte: from, lt: to };
  const [mine, guests, fleet] = await Promise.all([
    rows({ payFleetId: fleetId, endedAt }),
    rows({ endedAt, vehicle: { fleetId }, OR: [{ payFleetId: null }, { payFleetId: { not: fleetId } }] }),
    prisma.fleet.findUnique({ where: { id: fleetId }, select: { iban: true, ibanHolder: true } }),
  ]);
  const sum = (xs: Row[], k: 'trips' | 'totalCents' | 'cashCents' | 'cardCents') => xs.reduce((s, x) => s + x[k], 0);
  return {
    from: from.toISOString(), to: to.toISOString(),
    totals: { trips: sum(mine, 'trips'), totalCents: sum(mine, 'totalCents'), cashCents: sum(mine, 'cashCents'), cardCents: sum(mine, 'cardCents') },
    drivers: mine,
    guests,
    payTo: { iban: fleet?.iban ?? null, ibanHolder: fleet?.ibanHolder ?? null },
  };
}

export async function setFleetPayTo(fleetId: string, ibanRaw: unknown, holderRaw: unknown): Promise<{ ok: true } | { error: 'IBAN' }> {
  const iban = typeof ibanRaw === 'string' ? ibanRaw.trim() : '';
  const holder = typeof holderRaw === 'string' ? holderRaw.trim().slice(0, 80) : '';
  if (iban && !isValidIban(iban)) return { error: 'IBAN' };
  await prisma.fleet.update({ where: { id: fleetId }, data: { iban: iban ? normalizeIban(iban) : null, ibanHolder: holder || null } });
  return { ok: true };
}
