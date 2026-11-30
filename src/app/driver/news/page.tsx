'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/I18nProvider';
import { DriverSupportShell } from '@/components/support/DriverSupportShell';
import { NewsList } from '@/components/driver/NewsParts';

// The driver's announcements under the bell (2026-11-30); ?id= opens one (from the push).
export default function DriverNews() {
  const { t } = useT();
  const [id, setId] = useState<string | null | undefined>(undefined);
  useEffect(() => { setId(new URLSearchParams(window.location.search).get('id')); }, []);
  return (
    <DriverSupportShell title={t('support.news.title')} back="/driver">
      {id !== undefined && <NewsList openId={id} />}
    </DriverSupportShell>
  );
}
