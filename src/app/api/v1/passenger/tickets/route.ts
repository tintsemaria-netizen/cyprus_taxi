import { ticketRoutes } from '@/server/support-routes';
export const dynamic = 'force-dynamic';
// Support tickets of the passenger (2026-11-30).
const r = ticketRoutes('PASSENGER');
export const GET = () => r.list();
export const POST = (req: Request) => r.create(req);
