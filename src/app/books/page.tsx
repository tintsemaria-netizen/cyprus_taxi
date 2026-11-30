'use client';

// Our accountant (2026-11-30, operator: «наш бухгалтер — весь оборот приложения»): the owner's «Бухгалтерия», read-only,
// with his own periods. Created by the superadmin in «Сотрудники» with the role «Бухгалтер».
import { StaffShell } from '@/components/staff/StaffShell';
import { AccountingScreen } from '@/components/accounting/AccountingScreen';

export const dynamic = 'force-dynamic';

export default function Page() {
  return <StaffShell roles={['ACCOUNTANT']}>{(me) => <AccountingScreen me={me} readOnly />}</StaffShell>;
}
