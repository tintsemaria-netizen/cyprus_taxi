import { ticketRoutes } from '@/server/support-routes';
export const dynamic = 'force-dynamic';
const r = ticketRoutes('PASSENGER');
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) { return r.escalate((await params).id); }
