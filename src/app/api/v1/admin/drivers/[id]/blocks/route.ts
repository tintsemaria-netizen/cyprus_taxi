import { blockRoutes } from '@/server/access-block-routes';
export const dynamic = 'force-dynamic';
const r = blockRoutes('driver');
export const GET = r.GET;
export const POST = r.POST;
