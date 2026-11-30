import { Errors } from '@/lib/http';
import { requireBooks, accountingCsv, periodFromUrl } from '@/server/accounting';

export const dynamic = 'force-dynamic';

// CSV of the period's entries for the accountant (opens in Excel). The owner and our accountant (2026-11-30).
export async function GET(req: Request) {
  const ctx = await requireBooks();
  if ('error' in ctx) return ctx.error === 401 ? Errors.unauthorized() : Errors.forbidden();
  return accountingCsv(periodFromUrl(new URL(req.url)));
}
