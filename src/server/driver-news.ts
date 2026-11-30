import { prisma } from '@/lib/db';
import type { Prisma } from '@prisma/client';
import { SHARE_TOWNS } from '@/lib/share';
import { haversineMeters } from '@/lib/geo';
import { googleConfigured, googleTranslate } from '@/server/google';

// Announcements to drivers (2026-11-30, operator mockups s06/s07/t05).
// - To all drivers, to the drivers in a town (their last known position within the town, last 14 days) or of a fleet.
// - Each driver gets a push and reads it in his language (Google translation, cached per language).
// - «Important» opens over the screen until «Read», but never during a trip (then a thin line at the top).
// - The admin sees how many read it and who did not.

// PICK (2026-11-30, operator): one driver or several chosen by name.
export type Audience = { audience: 'ALL' } | { audience: 'CITY'; city: string } | { audience: 'FLEET'; fleetId: string } | { audience: 'PICK'; driverIds: string[] };
export const TOWNS = SHARE_TOWNS.map((t) => t.key);
const RECENT_MS = 14 * 86_400_000;

/** The audience from a request body / query. */
export function audienceOf(b: Record<string, unknown>): Audience | null {
  if (b.audience === 'ALL') return { audience: 'ALL' };
  if (b.audience === 'CITY' && typeof b.city === 'string' && TOWNS.includes(b.city as never)) return { audience: 'CITY', city: b.city };
  if (b.audience === 'FLEET' && typeof b.fleetId === 'string') return { audience: 'FLEET', fleetId: b.fleetId };
  if (b.audience === 'PICK') {
    const raw = Array.isArray(b.driverIds) ? b.driverIds : typeof b.driverIds === 'string' ? b.driverIds.split(',') : [];
    const ids = [...new Set(raw.filter((x): x is string => typeof x === 'string' && x.length > 0))].slice(0, 500);
    return ids.length ? { audience: 'PICK', driverIds: ids } : null;
  }
  return null;
}


export async function recipientIds(a: Audience): Promise<string[]> {
  const base: Prisma.DriverWhereInput = { active: true, user: { active: true } };
  if (a.audience === 'FLEET') return (await prisma.driver.findMany({ where: { ...base, fleetId: a.fleetId }, select: { id: true } })).map((d) => d.id);
  if (a.audience === 'PICK') return (await prisma.driver.findMany({ where: { ...base, id: { in: a.driverIds } }, select: { id: true } })).map((d) => d.id);
  if (a.audience === 'ALL') return (await prisma.driver.findMany({ where: base, select: { id: true } })).map((d) => d.id);
  const town = SHARE_TOWNS.find((t) => t.key === a.city);
  if (!town) return [];
  const rows = await prisma.driver.findMany({
    where: { ...base, location: { sampledAt: { gte: new Date(Date.now() - RECENT_MS) } } },
    select: { id: true, location: { select: { lat: true, lng: true } } },
  });
  // A little wider than the co-rider town area: drivers wait on the edges of town too.
  return rows.filter((d) => d.location && haversineMeters(d.location, town) <= town.radiusM * 1.5).map((d) => d.id);
}

export type SendInput = Audience & { title: string; body: string; important?: boolean; lang?: string | null };
export async function sendNews(staffId: string, input: SendInput): Promise<{ ok: true; id: string; count: number } | { ok: false; code: 'EMPTY' | 'NOBODY' }> {
  const title = input.title.trim().slice(0, 120);
  const body = input.body.trim().slice(0, 3000);
  if (!title || !body) return { ok: false, code: 'EMPTY' };
  const ids = await recipientIds(input);
  if (!ids.length) return { ok: false, code: 'NOBODY' };
  const drivers = await prisma.driver.findMany({ where: { id: { in: ids } }, select: { id: true, userId: true } });
  const { enqueue } = await import('@/server/outbox');
  const row = await prisma.$transaction(async (tx) => {
    const n = await tx.driverNews.create({ data: {
      title, body, lang: input.lang?.slice(0, 8) ?? null, important: !!input.important, createdById: staffId, audience: input.audience,
      city: input.audience === 'CITY' ? input.city : null, fleetId: input.audience === 'FLEET' ? input.fleetId : null,
    } });
    await tx.driverNewsRecipient.createMany({ data: ids.map((driverId) => ({ newsId: n.id, driverId })) });
    // The push title is in the driver's language (public/sw.js «news.new»), the subject as written.
    for (const d of drivers) await enqueue(tx, { audience: `DRIVER:${d.userId}`, title: 'IL-Y announcement', body: title, url: `/driver/news?id=${n.id}`, tag: `news-${n.id}`, msg: { k: 'news.new', p: { title } } });
    return n;
  });
  return { ok: true, id: row.id, count: ids.length };
}

async function inLang(rows: { id: string; title: string; body: string; lang: string | null; translations: Prisma.JsonValue }[], lang?: string | null) {
  const out = new Map<string, { title: string; body: string } | null>();
  if (!lang || !googleConfigured()) return out;
  await Promise.all(rows.filter((r) => r.lang !== lang).map(async (r) => {
    const cache = (r.translations && typeof r.translations === 'object' && !Array.isArray(r.translations) ? r.translations : {}) as Record<string, { title: string; body: string } | null>;
    if (lang in cache) { out.set(r.id, cache[lang]); return; }
    try {
      const [t, b] = await Promise.all([googleTranslate(r.title, lang, r.lang), googleTranslate(r.body, lang, r.lang)]);
      const v = t && b ? { title: t, body: b } : null;
      await prisma.driverNews.update({ where: { id: r.id }, data: { translations: { ...cache, [lang]: v } } });
      out.set(r.id, v);
    } catch { /* the original is shown */ }
  }));
  return out;
}

export async function newsForDriver(driverId: string, lang?: string | null) {
  const rows = await prisma.driverNewsRecipient.findMany({
    where: { driverId }, orderBy: { news: { createdAt: 'desc' } }, take: 50,
    select: { readAt: true, news: { select: { id: true, title: true, body: true, lang: true, translations: true, important: true, createdAt: true } } },
  });
  const tr = await inLang(rows.map((r) => r.news), lang);
  return rows.map((r) => {
    const t = tr.get(r.news.id);
    return { id: r.news.id, title: t?.title ?? r.news.title, body: t?.body ?? r.news.body, translated: !!t, original: t ? { title: r.news.title, body: r.news.body } : null,
      important: r.news.important, at: r.news.createdAt.toISOString(), read: !!r.readAt };
  });
}

/** For the driver's screen: how many are unread, and the first unread «important» one to open over the screen. */
export async function newsBadge(driverId: string): Promise<{ unread: number; importantId: string | null }> {
  const [unread, imp] = await Promise.all([
    prisma.driverNewsRecipient.count({ where: { driverId, readAt: null } }),
    prisma.driverNewsRecipient.findFirst({ where: { driverId, readAt: null, news: { important: true } }, orderBy: { news: { createdAt: 'asc' } }, select: { newsId: true } }),
  ]);
  return { unread, importantId: imp?.newsId ?? null };
}

export async function markNewsRead(driverId: string, newsId: string): Promise<boolean> {
  const r = await prisma.driverNewsRecipient.updateMany({ where: { driverId, newsId, readAt: null }, data: { readAt: new Date() } });
  return r.count > 0 || !!(await prisma.driverNewsRecipient.findUnique({ where: { newsId_driverId: { newsId, driverId } }, select: { newsId: true } }));
}

export async function newsSent() {
  const rows = await prisma.driverNews.findMany({ orderBy: { createdAt: 'desc' }, take: 30 });
  const counts = await prisma.driverNewsRecipient.groupBy({ by: ['newsId'], where: { newsId: { in: rows.map((r) => r.id) } }, _count: { _all: true, readAt: true } });
  const c = new Map(counts.map((x) => [x.newsId, { total: x._count._all, read: x._count.readAt }]));
  const fleets = new Map((await prisma.fleet.findMany({ where: { id: { in: rows.map((r) => r.fleetId).filter(Boolean) as string[] } }, select: { id: true, name: true } })).map((f) => [f.id, f.name]));
  return rows.map((r) => ({ id: r.id, title: r.title, body: r.body, important: r.important, at: r.createdAt.toISOString(), audience: r.audience, city: r.city,
    fleet: r.fleetId ? fleets.get(r.fleetId) ?? '—' : null, total: c.get(r.id)?.total ?? 0, read: c.get(r.id)?.read ?? 0 }));
}

export async function newsUnreadDrivers(newsId: string) {
  const rows = await prisma.driverNewsRecipient.findMany({ where: { newsId, readAt: null }, select: { driverId: true } });
  const d = await prisma.driver.findMany({ where: { id: { in: rows.map((r) => r.driverId) } }, select: { id: true, publicName: true }, orderBy: { publicName: 'asc' } });
  return d.map((x) => ({ id: x.id, name: x.publicName }));
}
