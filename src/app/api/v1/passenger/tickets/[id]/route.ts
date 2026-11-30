import { ticketRoutes } from '@/server/support-routes';
export const dynamic = 'force-dynamic';
const r = ticketRoutes('PASSENGER');
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) { return r.thread(req, (await params).id); }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) { return r.post(req, (await params).id); }
