'use client';

// «Бухгалтерия» (2026-11-23): the owner. The screen is shared with our accountant's /books (2026-11-30).
import { StaffShell } from '@/components/staff/StaffShell';
import { AccountingScreen } from '@/components/accounting/AccountingScreen';

export const dynamic = 'force-dynamic';

export default function Page() {
  return <StaffShell roles={['ADMIN']}>{(me) => <AccountingScreen me={me} />}</StaffShell>;
}
