import { prisma } from '@/lib/db';
import type { Prisma, TicketKind, TicketStatus } from '@prisma/client';
import { googleConfigured, googleTranslate } from '@/server/google';

// Support tickets (2026-11-30, operator mockups s03/s04/t01–t04).
// - A passenger: price, complaint about the driver, lost item, other. A driver: complaint about the passenger, found
//   item, other.
// - Lost / found item = a thread between the passenger and the driver of that trip (no money — operator), within 48 h
//   after the trip. It reaches the staff only when one of them presses «write to support» (needsStaff).
// - Every other kind goes to the staff at once. The other side of the trip never sees a complaint.
// - Staff: status (new / in progress / resolved), who handles it, replies and internal notes nobody else sees.
// Every reply is pushed to the person in their language (public/sw.js MSG_TEXT «support.*»).

export type Actor = { type: 'PASSENGER'; passengerId: string } | { type: 'DRIVER'; driverId: string };
export const ITEM_WINDOW_MS = 48 * 3600_000;
/** After this long without an answer from the other side the app offers a phone call (operator t01). */
export const CALL_AFTER_MS = 10 * 60_000;
const MAX_LEN = 2000;
const PHOTO_MAX = 600_000; // a small JPEG as a data URL

const PAX_KINDS: TicketKind[] = ['LOST_ITEM', 'PRICE', 'COMPLAINT_DRIVER', 'OTHER'];
const DRV_KINDS: TicketKind[] = ['FOUND_ITEM', 'COMPLAINT_PASSENGER', 'OTHER'];
const ITEM: TicketKind[] = ['LOST_ITEM', 'FOUND_ITEM'];

export interface NewTicket {
  kind: TicketKind; bookingId?: string | null; text: string; botTopic?: string | null; lang?: string | null;
  itemWhat?: string | null; itemWhere?: string | null; itemPickup?: string | null; itemPhoto?: string | null;
}
type Err = { ok: false; status: number; code: string };

const clean = (s: string | null | undefined, n = 300) => (s ?? '').trim().slice(0, n) || null;

/** The trip the item / complaint is about: who drove it and when it ended. */
async function tripOf(bookingId: string) {
  const b = await prisma.booking.findUnique({ where: { id: bookingId }, select: { id: true, passengerId: true, reference: true, updatedAt: true } });
  if (!b) return null;
  const a = await prisma.assignment.findFirst({ where: { bookingId }, orderBy: { assignedAt: 'desc' }, select: { driverId: true, endedAt: true } });
  return { ...b, driverId: a?.driverId ?? null, endedAt: a?.endedAt ?? null };
}

export async function createTicket(actor: Actor, input: NewTicket): Promise<{ ok: true; id: string } | Err> {
  const kinds = actor.type === 'PASSENGER' ? PAX_KINDS : DRV_KINDS;
  if (!kinds.includes(input.kind)) return { ok: false, status: 422, code: 'KIND' };
  const text = (input.text ?? '').trim().slice(0, MAX_LEN);
  const item = ITEM.includes(input.kind);
  if (!text && !(item && clean(input.itemWhat))) return { ok: false, status: 422, code: 'EMPTY' };
  if (input.itemPhoto && (input.itemPhoto.length > PHOTO_MAX || !/^data:image\/(jpeg|png|webp);base64,/.test(input.itemPhoto))) return { ok: false, status: 422, code: 'PHOTO' };

  let passengerId: string | null = actor.type === 'PASSENGER' ? actor.passengerId : null;
  let driverId: string | null = actor.type === 'DRIVER' ? actor.driverId : null;
  const needTrip = item || input.kind === 'COMPLAINT_PASSENGER';
  if (needTrip && !input.bookingId) return { ok: false, status: 422, code: 'TRIP' };
  if (input.bookingId) {
    const trip = await tripOf(input.bookingId);
    if (!trip) return { ok: false, status: 404, code: 'TRIP' };
    // Only one's own trip: the passenger who ordered it, the driver who drove it.
    if (actor.type === 'PASSENGER' && trip.passengerId !== actor.passengerId) return { ok: false, status: 404, code: 'TRIP' };
    if (actor.type === 'DRIVER' && trip.driverId !== actor.driverId) return { ok: false, status: 404, code: 'TRIP' };
    if (item) {
      if (!trip.driverId || !trip.passengerId) return { ok: false, status: 409, code: 'TRIP' };
      const end = trip.endedAt ?? trip.updatedAt;
      if (Date.now() - end.getTime() > ITEM_WINDOW_MS) return { ok: false, status: 409, code: 'TOO_LATE' };
    }
    passengerId = trip.passengerId;
    driverId = trip.driverId;
  }
  const t = await prisma.$transaction(async (tx) => {
    const row = await tx.supportTicket.create({
      data: {
        kind: input.kind, openedBy: actor.type, bookingId: input.bookingId ?? null, passengerId, driverId,
        needsStaff: !item, botTopic: clean(input.botTopic, 40),
        itemWhat: item ? clean(input.itemWhat, 120) : null, itemWhere: item ? clean(input.itemWhere, 60) : null,
        itemPickup: item ? clean(input.itemPickup, 200) : null, itemPhoto: item ? input.itemPhoto ?? null : null,
      },
    });
    if (text) await tx.supportMessage.create({ data: { ticketId: row.id, author: actor.type, body: text, lang: clean(input.lang, 8) } });
    // The other side of the trip hears about a lost / found item at once.
    if (input.kind === 'LOST_ITEM' && driverId) await pushDriver(tx, driverId, row.id, 'support.lostItem', { what: row.itemWhat ?? text.slice(0, 80) });
    if (input.kind === 'FOUND_ITEM' && passengerId) await pushPassenger(tx, passengerId, row.id, 'support.foundItem', { what: row.itemWhat ?? text.slice(0, 80) });
    return row;
  });
  return { ok: true, id: t.id };
}

/** Who may see this ticket: the opener's side always; the other side of the trip only for a lost / found item. */
function sees(actor: Actor, t: { kind: TicketKind; openedBy: string; passengerId: string | null; driverId: string | null }): boolean {
  if (actor.type === 'PASSENGER') return t.passengerId === actor.passengerId && (t.openedBy === 'PASSENGER' || ITEM.includes(t.kind));
  return t.driverId === actor.driverId && (t.openedBy === 'DRIVER' || ITEM.includes(t.kind));
}
const mineWhere = (actor: Actor): Prisma.SupportTicketWhereInput => actor.type === 'PASSENGER'
  ? { passengerId: actor.passengerId, OR: [{ openedBy: 'PASSENGER' }, { kind: { in: ITEM } }] }
  : { driverId: actor.driverId, OR: [{ openedBy: 'DRIVER' }, { kind: { in: ITEM } }] };

export async function listMine(actor: Actor) {
  const rows = await prisma.supportTicket.findMany({
    where: mineWhere(actor), orderBy: { lastMessageAt: 'desc' }, take: 50,
    select: { id: true, number: true, kind: true, status: true, openedBy: true, itemWhat: true, createdAt: true, lastMessageAt: true, bookingId: true,
      messages: { where: { internal: false }, orderBy: { createdAt: 'desc' }, take: 1, select: { author: true, body: true } } },
  });
  const readField = actor.type === 'PASSENGER' ? 'readByPassengerAt' : 'readByDriverAt';
  const unread = await prisma.supportMessage.groupBy({
    by: ['ticketId'], _count: { _all: true },
    where: { ticketId: { in: rows.map((r) => r.id) }, internal: false, [readField]: null, author: { not: actor.type } },
  });
  const u = new Map(unread.map((x) => [x.ticketId, x._count._all]));
  return rows.map((r) => ({ id: r.id, number: r.number, kind: r.kind, status: r.status, mine: r.openedBy === actor.type, itemWhat: r.itemWhat,
    at: r.lastMessageAt.toISOString(), last: r.messages[0] ?? null, unread: u.get(r.id) ?? 0, bookingId: r.bookingId }));
}

async function translated(rows: { id: string; author: string; body: string; lang: string | null; translations: Prisma.JsonValue }[], reader: string, readerLang?: string | null) {
  const out = new Map<string, string>();
  if (!readerLang || !googleConfigured()) return out;
  await Promise.all(rows.filter((m) => m.author !== reader && m.author !== 'BOT' && m.lang !== readerLang).map(async (m) => {
    const cache = (m.translations && typeof m.translations === 'object' && !Array.isArray(m.translations) ? m.translations : {}) as Record<string, string>;
    if (typeof cache[readerLang] === 'string') { if (cache[readerLang] && cache[readerLang] !== m.body) out.set(m.id, cache[readerLang]); return; }
    try {
      const tr = await googleTranslate(m.body, readerLang, m.lang);
      await prisma.supportMessage.update({ where: { id: m.id }, data: { translations: { ...cache, [readerLang]: tr ?? '' } } });
      if (tr && tr !== m.body) out.set(m.id, tr);
    } catch { /* the original is shown */ }
  }));
  return out;
}

export async function threadFor(actor: Actor, id: string, readerLang?: string | null) {
  const t = await prisma.supportTicket.findUnique({ where: { id }, include: { messages: { where: { internal: false }, orderBy: { createdAt: 'asc' } } } });
  if (!t || !sees(actor, t)) return null;
  const readField = actor.type === 'PASSENGER' ? 'readByPassengerAt' : 'readByDriverAt';
  await prisma.supportMessage.updateMany({ where: { ticketId: id, internal: false, [readField]: null, author: { not: actor.type } }, data: { [readField]: new Date() } });
  const tr = await translated(t.messages, actor.type, readerLang);
  // A lost / found item: after 10 minutes without a word from the other side the phone number is offered.
  let call: string | null = null;
  const item = ITEM.includes(t.kind);
  if (item && t.status !== 'RESOLVED') {
    const other = actor.type === 'PASSENGER' ? 'DRIVER' : 'PASSENGER';
    const answered = t.messages.some((m) => m.author === other);
    if (!answered && Date.now() - t.createdAt.getTime() >= CALL_AFTER_MS) call = await phoneOfOther(actor, t);
  }
  const booking = t.bookingId ? await prisma.booking.findUnique({ where: { id: t.bookingId }, select: { reference: true, pickupLabel: true, dropoffLabel: true, requestedAt: true } }) : null;
  return {
    id: t.id, number: t.number, kind: t.kind, status: t.status, mine: t.openedBy === actor.type, needsStaff: t.needsStaff,
    createdAt: t.createdAt.toISOString(), callAfter: item ? new Date(t.createdAt.getTime() + CALL_AFTER_MS).toISOString() : null, call,
    item: item ? { what: t.itemWhat, where: t.itemWhere, pickup: t.itemPickup, photo: t.itemPhoto } : null,
    trip: booking ? { reference: booking.reference, from: booking.pickupLabel, to: booking.dropoffLabel, at: booking.requestedAt.toISOString() } : null,
    messages: t.messages.map((m) => ({ id: m.id, author: m.author, body: m.body, translated: tr.get(m.id) ?? null, at: m.createdAt.toISOString() })),
  };
}

/** The other side's phone for a lost / found item — a direct call until Twilio calls are set up (operator t01). */
async function phoneOfOther(actor: Actor, t: { passengerId: string | null; driverId: string | null; bookingId: string | null }) {
  if (actor.type === 'PASSENGER') {
    const a = t.bookingId ? await prisma.assignment.findFirst({ where: { bookingId: t.bookingId }, orderBy: { assignedAt: 'desc' }, select: { driverPhone: true } }) : null;
    return a?.driverPhone ?? null;
  }
  const b = t.bookingId ? await prisma.booking.findUnique({ where: { id: t.bookingId }, select: { phone: true } }) : null;
  if (b?.phone) return b.phone;
  const p = t.passengerId ? await prisma.passenger.findUnique({ where: { id: t.passengerId }, select: { phone: true } }) : null;
  return p?.phone ?? null;
}

export async function postMine(actor: Actor, id: string, body: string, lang?: string | null): Promise<{ ok: true } | Err> {
  const text = (body ?? '').trim().slice(0, MAX_LEN);
  if (!text) return { ok: false, status: 422, code: 'EMPTY' };
  const t = await prisma.supportTicket.findUnique({ where: { id } });
  if (!t || !sees(actor, t)) return { ok: false, status: 404, code: 'NOT_FOUND' };
  await prisma.$transaction(async (tx) => {
    await tx.supportMessage.create({ data: { ticketId: id, author: actor.type, body: text, lang: clean(lang, 8) } });
    // A new word on a resolved ticket opens it again.
    await tx.supportTicket.update({ where: { id }, data: { lastMessageAt: new Date(), ...(t.status === 'RESOLVED' ? { status: 'IN_PROGRESS', resolvedAt: null } : {}) } });
    if (ITEM.includes(t.kind)) {
      if (actor.type === 'PASSENGER' && t.driverId) await pushDriver(tx, t.driverId, id, 'support.reply', { text: text.slice(0, 100) });
      if (actor.type === 'DRIVER' && t.passengerId) await pushPassenger(tx, t.passengerId, id, 'support.reply', { text: text.slice(0, 100) });
    }
  });
  return { ok: true };
}

/** «Write to support» on a lost / found item: the staff now see it (operator t01, step 4). */
export async function escalate(actor: Actor, id: string): Promise<boolean> {
  const t = await prisma.supportTicket.findUnique({ where: { id } });
  if (!t || !sees(actor, t)) return false;
  if (!t.needsStaff) {
    await prisma.$transaction([
      prisma.supportTicket.update({ where: { id }, data: { needsStaff: true, status: 'NEW', lastMessageAt: new Date() } }),
      prisma.supportMessage.create({ data: { ticketId: id, author: 'BOT', body: `escalated:${actor.type}` } }),
    ]);
  }
  return true;
}

// ——— Staff ———

export type StaffFilter = 'NEW' | 'IN_PROGRESS' | 'RESOLVED' | 'MINE' | 'ITEMS';
export async function staffList(filter: StaffFilter, staffId: string) {
  const where: Prisma.SupportTicketWhereInput =
    filter === 'MINE' ? { assigneeId: staffId, status: { not: 'RESOLVED' } }
    : filter === 'ITEMS' ? { kind: { in: ITEM }, needsStaff: false, status: { not: 'RESOLVED' } } // between the passenger and the driver, for a look
    : { status: filter as TicketStatus, needsStaff: true };
  const [rows, counts] = await Promise.all([
    prisma.supportTicket.findMany({ where, orderBy: { lastMessageAt: 'desc' }, take: 100,
      include: { messages: { where: { internal: false, author: { not: 'BOT' } }, orderBy: { createdAt: 'asc' }, take: 1, select: { body: true } } } }),
    Promise.all([
      prisma.supportTicket.count({ where: { status: 'NEW', needsStaff: true } }),
      prisma.supportTicket.count({ where: { status: 'IN_PROGRESS', needsStaff: true } }),
      prisma.supportTicket.count({ where: { assigneeId: staffId, status: { not: 'RESOLVED' } } }),
      prisma.supportTicket.count({ where: { kind: { in: ITEM }, needsStaff: false, status: { not: 'RESOLVED' } } }),
    ]),
  ]);
  const names = await peopleNames(rows);
  return {
    counts: { NEW: counts[0], IN_PROGRESS: counts[1], MINE: counts[2], ITEMS: counts[3] },
    items: rows.map((r) => ({
      id: r.id, number: r.number, kind: r.kind, status: r.status, openedBy: r.openedBy, at: r.lastMessageAt.toISOString(),
      first: r.itemWhat ?? r.messages[0]?.body ?? '', reference: names.refs.get(r.bookingId ?? '') ?? null,
      passenger: names.pax.get(r.passengerId ?? '') ?? null, driver: names.drv.get(r.driverId ?? '') ?? null,
      assignee: names.staff.get(r.assigneeId ?? '') ?? null,
    })),
  };
}

async function peopleNames(rows: { passengerId: string | null; driverId: string | null; assigneeId: string | null; bookingId: string | null }[]) {
  const ids = (k: 'passengerId' | 'driverId' | 'assigneeId' | 'bookingId') => [...new Set(rows.map((r) => r[k]).filter(Boolean) as string[])];
  const [pax, drv, staff, refs] = await Promise.all([
    prisma.passenger.findMany({ where: { id: { in: ids('passengerId') } }, select: { id: true, name: true, email: true } }),
    prisma.driver.findMany({ where: { id: { in: ids('driverId') } }, select: { id: true, publicName: true } }),
    prisma.staffUser.findMany({ where: { id: { in: ids('assigneeId') } }, select: { id: true, displayName: true } }),
    prisma.booking.findMany({ where: { id: { in: ids('bookingId') } }, select: { id: true, reference: true } }),
  ]);
  return {
    pax: new Map(pax.map((p) => [p.id, p.name || p.email || '—'])), drv: new Map(drv.map((d) => [d.id, d.publicName])),
    staff: new Map(staff.map((s) => [s.id, s.displayName])), refs: new Map(refs.map((b) => [b.id, b.reference])),
  };
}

export async function staffThread(id: string) {
  const t = await prisma.supportTicket.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
  if (!t) return null;
  await prisma.supportMessage.updateMany({ where: { ticketId: id, readByStaffAt: null }, data: { readByStaffAt: new Date() } });
  const names = await peopleNames([t]);
  const staffNames = await prisma.staffUser.findMany({ where: { id: { in: t.messages.map((m) => m.staffId).filter(Boolean) as string[] } }, select: { id: true, displayName: true } });
  const sn = new Map(staffNames.map((s) => [s.id, s.displayName]));
  const booking = t.bookingId ? await prisma.booking.findUnique({ where: { id: t.bookingId }, select: { reference: true, pickupLabel: true, dropoffLabel: true, fareCents: true } }) : null;
  const team = await prisma.staffUser.findMany({ where: { role: { in: ['ADMIN', 'DISPATCHER'] }, active: true }, select: { id: true, displayName: true }, orderBy: { displayName: 'asc' } });
  return {
    id: t.id, number: t.number, kind: t.kind, status: t.status, openedBy: t.openedBy, needsStaff: t.needsStaff, botTopic: t.botTopic,
    createdAt: t.createdAt.toISOString(), assigneeId: t.assigneeId,
    passenger: t.passengerId ? { id: t.passengerId, name: names.pax.get(t.passengerId) ?? '—' } : null,
    driver: t.driverId ? { id: t.driverId, name: names.drv.get(t.driverId) ?? '—' } : null,
    trip: booking && t.bookingId ? { id: t.bookingId, reference: booking.reference, from: booking.pickupLabel, to: booking.dropoffLabel, fareCents: booking.fareCents } : null,
    item: ITEM.includes(t.kind) ? { what: t.itemWhat, where: t.itemWhere, pickup: t.itemPickup, photo: t.itemPhoto } : null,
    team,
    messages: t.messages.map((m) => ({ id: m.id, author: m.author, staff: m.staffId ? sn.get(m.staffId) ?? '—' : null, body: m.body, internal: m.internal, at: m.createdAt.toISOString() })),
  };
}

export async function staffReply(staffId: string, id: string, body: string, internal: boolean): Promise<boolean> {
  const text = (body ?? '').trim().slice(0, MAX_LEN);
  const t = await prisma.supportTicket.findUnique({ where: { id } });
  if (!t || !text) return false;
  await prisma.$transaction(async (tx) => {
    await tx.supportMessage.create({ data: { ticketId: id, author: 'STAFF', staffId, body: text, internal, readByStaffAt: new Date() } });
    if (internal) return;
    // A reply takes the ticket in hand: new → in progress, and it becomes this person's if nobody had it.
    await tx.supportTicket.update({ where: { id }, data: { lastMessageAt: new Date(), needsStaff: true,
      ...(t.status === 'NEW' ? { status: 'IN_PROGRESS' } : {}), ...(t.assigneeId ? {} : { assigneeId: staffId }) } });
    const toPax = t.passengerId && (t.openedBy === 'PASSENGER' || ITEM.includes(t.kind));
    const toDrv = t.driverId && (t.openedBy === 'DRIVER' || ITEM.includes(t.kind));
    if (toPax) await pushPassenger(tx, t.passengerId!, id, 'support.staffReply', { text: text.slice(0, 100) });
    if (toDrv) await pushDriver(tx, t.driverId!, id, 'support.staffReply', { text: text.slice(0, 100) });
  });
  return true;
}

export async function staffUpdate(id: string, data: { status?: TicketStatus; assigneeId?: string | null }): Promise<boolean> {
  const t = await prisma.supportTicket.findUnique({ where: { id }, select: { id: true } });
  if (!t) return false;
  if (data.assigneeId) {
    const s = await prisma.staffUser.findUnique({ where: { id: data.assigneeId }, select: { role: true, active: true } });
    if (!s || !s.active || (s.role !== 'ADMIN' && s.role !== 'DISPATCHER')) return false;
  }
  await prisma.supportTicket.update({ where: { id }, data: {
    ...(data.status ? { status: data.status, resolvedAt: data.status === 'RESOLVED' ? new Date() : null } : {}),
    ...(data.assigneeId !== undefined ? { assigneeId: data.assigneeId } : {}),
  } });
  return true;
}

export async function newTicketCount(): Promise<number> {
  return prisma.supportTicket.count({ where: { status: 'NEW', needsStaff: true } });
}

// Pushes in the person's language (public/sw.js MSG_TEXT); title/body here are the English fallback.
type Db = Prisma.TransactionClient;
const EN: Record<string, [string, string]> = {
  'support.lostItem': ['A passenger left something in your car', '{what}'],
  'support.foundItem': ['Your driver found your item', '{what}'],
  'support.reply': ['New message about the item', '{text}'],
  'support.staffReply': ['IL-Y support replied', '{text}'],
};
const fill = (s: string, p: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => p[k] ?? '');
async function pushPassenger(db: Db, passengerId: string, ticketId: string, k: string, p: Record<string, string>) {
  const { enqueue } = await import('@/server/outbox');
  await enqueue(db, { audience: `PASSENGER_ACCOUNT:${passengerId}`, title: EN[k][0], body: fill(EN[k][1], p), url: `/support/${ticketId}`, tag: `support-${ticketId}`, msg: { k, p } });
}
async function pushDriver(db: Db, driverId: string, ticketId: string, k: string, p: Record<string, string>) {
  const d = await db.driver.findUnique({ where: { id: driverId }, select: { userId: true } });
  if (!d) return;
  const { enqueue } = await import('@/server/outbox');
  await enqueue(db, { audience: `DRIVER:${d.userId}`, title: EN[k][0], body: fill(EN[k][1], p), url: `/driver/support/${ticketId}`, tag: `support-${ticketId}`, msg: { k, p } });
}
