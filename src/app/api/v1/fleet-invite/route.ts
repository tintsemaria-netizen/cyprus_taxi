import { apiOk, Errors, clientIp } from '@/lib/http';
import { config } from '@/lib/config';
import { rateLimit } from '@/lib/rate-limit';
import { invitePreview } from '@/server/fleet-join';

export const dynamic = 'force-dynamic';

// The invitation page (2026-11-30): POST {token} → the fleet's name and the invited number (masked). The token comes
// from the link's #fragment in the body, never the URL.
export async function POST(req: Request) {
  const rl = await rateLimit('fleet-invite', clientIp(req, config.trustedProxyHops), 30, 60);
  if (!rl.ok) return Errors.throttled(rl.retryAfter);
  let raw: { token?: unknown };
  try { raw = await req.json(); } catch { return Errors.validation({ _: 'Invalid JSON body.' }); }
  const p = await invitePreview(typeof raw.token === 'string' ? raw.token : null);
  return p ? apiOk(p) : Errors.notFound('This invitation does not work any more.');
}
