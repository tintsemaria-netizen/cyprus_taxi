import { prisma } from '@/lib/db';
import { buildReceipt } from '@/server/receipt';
import { receiptEmail } from '@/server/email/receipt-template';
import { getSettings, reviewLink } from '@/lib/settings';
import fs from 'fs';
async function main() {
const b = await prisma.booking.findFirst({ where: { status: 'COMPLETED', fare: { isNot: null } }, orderBy: { createdAt: 'desc' } });
// a real ride has its finish time; give the test one too
await prisma.bookingEvent.create({ data: { bookingId: b!.id, type: 'COMPLETED', actorType: 'DRIVER', beforeStatus: 'IN_PROGRESS', afterStatus: 'COMPLETED' } }).catch(() => {});
const built = await buildReceipt(b!.id);
if (!built.ok) throw new Error(built.code);
let reviewUrl: string | null = null;
try { reviewUrl = reviewLink((await getSettings()).googleReviewUrl); } catch {}
for (const l of ['ru', 'en'] as const) {
  const m = receiptEmail(built.receipt, l, `https://cyprustaxi.ackedberryes.store/rides/${b!.id}`, reviewUrl);
  fs.writeFileSync(`/tmp/mail/${l}.html`, m.html);
  fs.writeFileSync(`/tmp/mail/${l}.subject.txt`, m.subject);
  console.log(l, '|', m.subject, '| completedAt', built.receipt.completedAt);
}
await prisma.$disconnect();

}
main();
