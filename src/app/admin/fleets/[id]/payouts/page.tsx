'use client';

// A fleet's card payouts for the admin (2026-11-30, operator): the same screen the fleet owner sees; the superadmin
// marks payouts as paid.
import { use } from 'react';
import { StaffShell } from '@/components/staff/StaffShell';
import { FleetPayoutsView } from '@/components/fleet/FleetPayoutsView';

export const dynamic = 'force-dynamic';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <StaffShell roles={['ADMIN']}>{() => <FleetPayoutsView apiBase={`/admin/fleets/${id}/payouts`} backHref="/admin/fleets" admin />}</StaffShell>;
}
