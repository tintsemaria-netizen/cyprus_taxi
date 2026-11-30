'use client';

// «Выплаты картой» for the fleet owner (2026-11-30). The screen is shared with the admin's fleet card.
import { StaffShell } from '@/components/staff/StaffShell';
import { FleetPayoutsView } from '@/components/fleet/FleetPayoutsView';

export const dynamic = 'force-dynamic';

export default function Page() {
  return <StaffShell roles={['FLEET_OWNER', 'DRIVER']}>{(me) => <FleetPayoutsView apiBase="/fleet/payouts" backHref="/fleet" pushUrl={me.role === 'DRIVER' ? '/driver/push' : '/staff/push'} />}</StaffShell>;
}
