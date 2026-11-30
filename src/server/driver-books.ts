import { prisma } from '@/lib/db';
import { generateToken, sessionDigest } from '@/lib/crypto';
import { config } from '@/lib/config';
import { sendEmail, emailConfigured } from '@/server/email/provider';
import type { Locale } from '@/i18n/config';

// The driver's own accountant (2026-11-30, operator: «доступ давать каждому водителю для его бухгалтера»).
// The driver types the accountant's e-mail; the accountant gets a private link and reads the driver's figures —
// earnings, cash / card, trips, the monthly statement and the CSV — for any period he chooses. Read-only. The link
// keeps working until the driver takes it back. Only the token's digest is stored; the link is shown to the driver
// once (to copy) and e-mailed when e-mail is set up on the server.

export const MAX_ACCOUNTANTS = 3;
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function accessView(a: { id: string; email: string; createdAt: Date; lastSeenAt: Date | null }) {
  return { id: a.id, email: a.email, createdAt: a.createdAt.toISOString(), lastSeenAt: a.lastSeenAt?.toISOString() ?? null };
}

export async function listAccess(driverId: string) {
  const rows = await prisma.driverAccountant.findMany({ where: { driverId, revokedAt: null }, orderBy: { createdAt: 'asc' } });
  return rows.map(accessView);
}

/** The e-mail to the accountant, in the driver's language. */
const MAIL: Record<Locale, { subject: string; body: string; button: string; note: string }> = {
  en: { subject: '{name} gave you access to his IL-Y figures', body: '{name}, an IL-Y driver, gave you read-only access to his earnings, trips and monthly statements.', button: 'Open the figures', note: 'Keep this link private. The driver can take the access back at any time.' },
  ru: { subject: '{name} открыл вам доступ к своим цифрам в IL-Y', body: '{name}, водитель IL-Y, открыл вам доступ только для просмотра: заработок, поездки и выписки за месяц.', button: 'Открыть цифры', note: 'Не пересылайте эту ссылку. Водитель может закрыть доступ в любой момент.' },
  de: { subject: '{name} hat Ihnen Zugriff auf seine IL-Y-Zahlen gegeben', body: '{name}, Fahrer bei IL-Y, hat Ihnen Lesezugriff auf seine Einnahmen, Fahrten und Monatsauszüge gegeben.', button: 'Zahlen öffnen', note: 'Geben Sie diesen Link nicht weiter. Der Fahrer kann den Zugriff jederzeit entziehen.' },
  el: { subject: 'Ο/Η {name} σας έδωσε πρόσβαση στα στοιχεία του στο IL-Y', body: 'Ο/Η {name}, οδηγός του IL-Y, σας έδωσε πρόσβαση μόνο ανάγνωσης στα έσοδα, τις διαδρομές και τις μηνιαίες καταστάσεις.', button: 'Άνοιγμα στοιχείων', note: 'Μην προωθείτε αυτόν τον σύνδεσμο. Ο οδηγός μπορεί να ανακαλέσει την πρόσβαση οποιαδήποτε στιγμή.' },
  fr: { subject: '{name} vous a donné accès à ses chiffres IL-Y', body: '{name}, chauffeur IL-Y, vous a donné un accès en lecture seule à ses revenus, ses courses et ses relevés mensuels.', button: 'Ouvrir les chiffres', note: 'Ne transférez pas ce lien. Le chauffeur peut retirer l’accès à tout moment.' },
  he: { subject: '{name} נתן לך גישה לנתונים שלו ב-IL-Y', body: '{name}, נהג IL-Y, נתן לך גישת קריאה בלבד להכנסות, לנסיעות ולדוחות החודשיים שלו.', button: 'פתיחת הנתונים', note: 'אל תעביר קישור זה. הנהג יכול לבטל את הגישה בכל עת.' },
  pl: { subject: '{name} udostępnił Ci swoje dane w IL-Y', body: '{name}, kierowca IL-Y, dał Ci dostęp tylko do odczytu: zarobki, kursy i miesięczne zestawienia.', button: 'Otwórz dane', note: 'Nie przekazuj tego linku dalej. Kierowca może w każdej chwili cofnąć dostęp.' },
  ar: { subject: 'منحك {name} حق الوصول إلى أرقامه في IL-Y', body: 'منحك {name}، سائق في IL-Y، صلاحية عرض فقط لأرباحه ورحلاته وكشوفه الشهرية.', button: 'فتح الأرقام', note: 'لا تشارك هذا الرابط. يمكن للسائق إلغاء الوصول في أي وقت.' },
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export async function grantAccess(driverId: string, rawEmail: string, lang: Locale, base = config.appBaseUrl) {
  const email = rawEmail.trim().toLowerCase();
  if (!emailRe.test(email) || email.length > 160) return { error: 'EMAIL' as const };
  const d = await prisma.driver.findUnique({ where: { id: driverId }, select: { publicName: true } });
  if (!d) return { error: 'EMAIL' as const };
  const active = await prisma.driverAccountant.findMany({ where: { driverId, revokedAt: null } });
  // The same e-mail again = a fresh link (the old one stops working).
  const same = active.find((a) => a.email === email);
  if (!same && active.length >= MAX_ACCOUNTANTS) return { error: 'LIMIT' as const };
  const token = generateToken(24);
  const row = await prisma.$transaction(async (tx) => {
    if (same) await tx.driverAccountant.update({ where: { id: same.id }, data: { revokedAt: new Date() } });
    return tx.driverAccountant.create({ data: { driverId, email, tokenDigest: sessionDigest(token) } });
  });
  // The token travels in the link's #fragment: it never reaches server logs or a Referer.
  const link = `${base.replace(/\/$/, '')}/accountant#${token}`;
  let emailed = false;
  if (emailConfigured()) {
    const m = MAIL[lang] ?? MAIL.en;
    const fill = (s: string) => s.replace('{name}', d.publicName);
    const rtl = lang === 'he' || lang === 'ar';
    const r = await sendEmail({
      to: email,
      subject: fill(m.subject),
      text: `${fill(m.body)}\n\n${link}\n\n${m.note}`,
      html: `<div dir="${rtl ? 'rtl' : 'ltr'}" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5"><p>${esc(fill(m.body))}</p><p><a href="${esc(link)}" style="display:inline-block;background:#c6f432;color:#0b0f10;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:bold">${esc(m.button)}</a></p><p style="color:#666;font-size:13px">${esc(m.note)}</p></div>`,
      idempotencyKey: `driver-accountant-${row.id}`,
    });
    emailed = r.ok;
  }
  return { access: accessView(row), link, emailed };
}

export async function revokeAccess(driverId: string, id: string): Promise<boolean> {
  const r = await prisma.driverAccountant.updateMany({ where: { id, driverId, revokedAt: null }, data: { revokedAt: new Date() } });
  return r.count === 1;
}

/** The accountant's link → the driver he may read, or null (wrong / taken back). */
export async function driverForToken(token: string | null | undefined): Promise<{ driverId: string; email: string } | null> {
  if (!token || token.length < 20 || token.length > 200) return null;
  const a = await prisma.driverAccountant.findUnique({ where: { tokenDigest: sessionDigest(token) } });
  if (!a || a.revokedAt) return null;
  // «Последний раз открывал» for the driver — written at most once an hour.
  if (!a.lastSeenAt || Date.now() - a.lastSeenAt.getTime() > 3_600_000) {
    await prisma.driverAccountant.update({ where: { id: a.id }, data: { lastSeenAt: new Date() } }).catch(() => null);
  }
  return { driverId: a.driverId, email: a.email };
}
