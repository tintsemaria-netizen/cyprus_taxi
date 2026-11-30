import { apiOk, apiError, Errors } from '@/lib/http';
import { getApplicant } from '@/server/applicant';
import { acceptInvite } from '@/server/fleet-join';

export const dynamic = 'force-dynamic';

// The driver (signed in by his phone) accepts the fleet's invitation sent to that number (2026-11-30).
export async function POST(req: Request) {
  const a = await getApplicant();
  if (!a) return Errors.unauthorized();
  let raw: { token?: unknown };
  try { raw = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const r = await acceptInvite(a.id, typeof raw.token === 'string' ? raw.token : '');
  if ('error' in r) return apiError(409, r.error ?? 'INVALID', r.error === 'OTHER_PHONE' ? 'This invitation is for another phone number.' : 'This invitation does not work any more.');
  return apiOk(r);
}
