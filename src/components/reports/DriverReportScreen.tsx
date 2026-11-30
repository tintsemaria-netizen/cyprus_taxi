'use client';

import { useEffect, useState } from 'react';
import { ReliabilityCard } from '@/components/driver/DriverProfileParts';
import { AccessBlockPanel } from '@/components/staff/AccessBlockPanel';
import { formatIban } from '@/lib/iban';
import { BackArrow } from '@/components/BackArrow';
import { api } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { EarningsReport } from './EarningsReport';
import { useSlotName } from '@/components/driver/DriverDocs';
import { TripsSection } from '@/components/trips/DriverTrips';

// One driver's full report screen (2026-11-20) for the admin and the fleet owner: header with back «‹»,
// then the driver's own earnings / done & not done / hours & km screens. `base` = '/admin/drivers' or '/fleet/drivers'.
interface Head { publicName: string; login: string; phone: string; onDuty: boolean; vehicle: { plate: string; label: string } | null; documents: ReportDoc[] | null;
  /** Admin only (2026-11-27): the driver's emergency contact and payout details. */
  private?: { email: string | null; emergencyName: string | null; emergencyPhone: string | null; iban: string | null; ibanHolder: string | null } | null }
interface ReportDoc { slot: string; status: string; expiresAt: string | null; renewal: { status: string; uploadedAt: string } | null }

export function DriverReportScreen({ id, base, backHref, canViewAs = false }: { id: string; base: string; backHref: string; canViewAs?: boolean }) {
  const { t } = useT();
  const [d, setD] = useState<Head | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => { api<{ driver: Head }>(`${base}/${id}`).then((r) => setD(r.driver)).catch(() => setMissing(true)); }, [id, base]);
  return (
    <div className="mx-auto max-w-lg p-4 sm:p-6" data-testid="driver-report-screen">
      <div className="flex items-center gap-1">
        <BackArrow fallback={backHref} className="-ms-2" />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold">{d ? d.publicName : missing ? t('staff.drivers.notFound') : '…'}</h1>
          {d && <div className="truncate text-xs text-muted">@{d.login} · {d.phone} · {d.onDuty ? t('staff.drivers.onDuty') : t('staff.drivers.off')} · {d.vehicle ? `${d.vehicle.label} (${d.vehicle.plate})` : t('staff.drivers.noVehicle')}</div>}
        </div>
      </div>
      {d?.private && (
        <div className="mt-3 space-y-1 rounded-[12px] border border-edge p-3 text-sm" data-testid="driver-private">
          <div><span className="text-muted">E-mail: </span>{d.private.email ?? '—'}</div>
          <div><span className="text-muted">{t('staff.drivers.emergency')}: </span>{d.private.emergencyPhone ? `${d.private.emergencyName ?? ''} ${d.private.emergencyPhone}`.trim() : '—'}</div>
          <div><span className="text-muted">IBAN: </span>{d.private.iban ? `${formatIban(d.private.iban)}${d.private.ibanHolder ? ` · ${d.private.ibanHolder}` : ''}` : '—'}</div>
        </div>
      )}
      {/* «Закрыть доступ» (2026-11-30): the admin only, not the fleet owner. */}
      {/* «Глазами водителя» (2026-11-30): the superadmin only; read-only, logged, the driver is not told. */}
      {!missing && d && base === '/admin/drivers' && canViewAs && (
        <button type="button" className="mt-3 w-full rounded-[12px] bg-warn px-4 py-2.5 text-sm font-semibold text-[#1a1300]" data-testid="view-as-start"
          onClick={() => void api<{ url: string }>(`/admin/drivers/${id}/view-as`, { method: 'POST' }).then((r) => { window.location.href = r.url; })}>
          👁 {t('staff.viewAs.start')}
        </button>
      )}
      {!missing && d && base === '/admin/drivers' && canViewAs && <p className="mt-1 text-xs text-muted">{t('staff.viewAs.hint')}</p>}
      {/* «Написать водителю» (2026-11-30): an announcement to just this driver. */}
      {!missing && d && base === '/admin/drivers' && <a href={`/admin/news?driver=${id}&name=${encodeURIComponent(d.publicName)}`} className="mt-3 flex items-center justify-between rounded-[12px] border border-edge px-3 py-2.5 text-sm" data-testid="driver-write"><span>📢 {t('staff.news.write')}</span><span className="text-muted">›</span></a>}
      {!missing && d && base === '/admin/drivers' && <AccessBlockPanel base={`/admin/drivers/${id}`} />}
      {d?.documents && d.documents.length > 0 && <ReportDocs docs={d.documents} />}
      {/* «Рейтинг и надёжность» (2026-11-27, operator): the same card the driver sees about himself. */}
      {!missing && d && <div className="mt-3 rounded-[12px] border border-edge p-3" data-testid="report-reliability"><div className="mb-1 text-sm font-semibold">{t('driver.nav.rating')}</div><ReliabilityCard path={`${base}/${id}/reliability`} staff /></div>}
      {!missing && <div className="mt-4"><EarningsReport apiBase={`${base}/${id}/report`} initialRange="today" /></div>}
      {/* His trips by day, a tap opens one with the order number and the route on a map (2026-11-28, operator). */}
      {!missing && <ReportTrips apiBase={`${base}/${id}/report`} />}
    </div>
  );
}

/** His documents and their dates (2026-11-24) — the admin and the fleet owner see the same block. */
function ReportDocs({ docs }: { docs: ReportDoc[] }) {
  const { t, fmt } = useT();
  const name = useSlotName();
  const order = (x: ReportDoc) => (x.status === 'EXPIRED' ? 0 : x.status === 'EXPIRING' ? 1 : x.renewal ? 2 : x.expiresAt ? 3 : 4);
  const list = [...docs].sort((a, b) => order(a) - order(b) || (a.expiresAt ?? '9').localeCompare(b.expiresAt ?? '9'));
  return (
    <div className="card mt-4 p-4" data-testid="report-docs">
      <div className="mb-1 font-medium">{t('staff.docs.title')}</div>
      <ul className="divide-y divide-edge text-sm">
        {list.map((x) => {
          const bad = (x.status === 'EXPIRED' || x.status === 'EXPIRING') && x.renewal?.status !== 'UNDER_REVIEW';
          return (
            <li key={x.slot} className="py-2">
              <div className="flex items-start justify-between gap-3">
                <span className="flex items-center gap-1.5">{bad && <span className="h-2 w-2 shrink-0 rounded-full bg-danger" aria-hidden />}{name(x.slot)}</span>
                <span className={`text-end ${x.status === 'EXPIRED' ? 'text-danger' : x.status === 'EXPIRING' ? 'text-warn' : 'text-muted'}`}>
                  {x.expiresAt ? (x.status === 'EXPIRED' ? t('staff.docs.expiredShort', { date: fmt.date(x.expiresAt) }) : t('staff.docs.untilShort', { date: fmt.date(x.expiresAt) })) : t('staff.docs.noDate')}
                </span>
              </div>
              {x.renewal && <div className="mt-0.5 text-xs text-accent">{x.renewal.status === 'UNDER_REVIEW' ? t('staff.docs.renewalWaiting', { date: fmt.date(x.renewal.uploadedAt) }) : t('staff.docs.renewalReturned')}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ReportTrips({ apiBase }: { apiBase: string }) {
  const { t } = useT();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="card mt-4 p-4" data-testid="report-trips">
      <div className="mb-2 font-medium">{t('driver.trips.title')}</div>
      <TripsSection apiBase={apiBase} title={false} onOpen={setOpen} activeDetail={open} onCloseDetail={() => setOpen(null)} onSettled={() => {}} />
    </div>
  );
}
