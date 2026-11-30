'use client';

import { ThemePicker } from '@/components/ThemePicker';
import { PassengerTopBar } from '@/components/PassengerTopBar';
import { BackArrow } from '@/components/BackArrow';
import { useEffect, useRef, useState } from 'react';
import { PlacesInput, Selected } from '@/components/booking/PlacesInput';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';
import { PasswordInput } from '@/components/PasswordInput';
import { ConfirmSheet } from '@/components/ConfirmSheet';

export const dynamic = 'force-dynamic';

interface Me {
  hasPassword?: boolean; phone: string | null; name?: string | null; email?: string | null }

// Passenger profile settings (Task 019). Read-mostly: shows the verified phone + email; the display
// name is editable (phone/email changes need re-verification and are not offered here yet).
export default function Account() {
  const [me, setMe] = useState<Me | null>(null);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [askOut, setAskOut] = useState(false);
  const { t, tError } = useT();
  // Each settings category opens as its own full screen (2026-11-26, operator) with «‹» back to the list.
  // /account#places (from the menu) opens that screen directly; then «‹» goes back to where the menu was.
  const [openCat, setOpenCat] = useState<string | null>(null);
  const pushed = useRef(false);
  useEffect(() => {
    const fromHash = () => { const raw = window.location.hash.replace('#', ''); const h = raw === 'data' ? 'personal' : raw; setOpenCat(h || null); if (!h) pushed.current = false; };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    window.addEventListener('popstate', fromHash);
    return () => { window.removeEventListener('hashchange', fromHash); window.removeEventListener('popstate', fromHash); };
  }, []);
  const toggleCat = (id: string) => { pushed.current = true; history.pushState(null, '', `#${id}`); setOpenCat(id); window.scrollTo(0, 0); };
  const closeCat = () => { if (pushed.current) history.back(); else { history.replaceState(null, '', window.location.pathname); setOpenCat(null); } };

  useEffect(() => {
    api<Me>('/passenger/me')
      .then((m) => { setMe(m); setName(m.name ?? ''); setAuthed(true); })
      .catch((e) => { if (e instanceof ApiRequestError && e.status === 401) setAuthed(false); else setAuthed(false); });
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { const m = await api<Me>('/passenger/me', { method: 'PATCH', body: { name } }); setMe(m); setMsg(t('auth.account.saved')); }
    catch (err) { setMsg(err instanceof ApiRequestError ? tError(err) : t('auth.account.couldNotSave')); }
    finally { setBusy(false); }
  }
  async function logout() { setBusy(true); await api('/passenger/logout', { method: 'POST' }).catch(() => {}); window.location.href = '/'; }

  if (authed === false) {
    return (
      <div>
      <PassengerTopBar />
      <div className="mx-auto max-w-md p-6 text-center">
        <p className="mt-6 text-muted">{t('auth.account.signInPrompt')}</p>
        <a href="/login" className="btn-primary mt-4 inline-block">{t('auth.signIn')}</a>
      </div>
      </div>
    );
  }
  if (!me) return <div><PassengerTopBar /><div className="p-8 text-muted">{t('common.loading')}</div></div>;

  return (
    <div>
    <PassengerTopBar back={false} />
    <div className="mx-auto max-w-md space-y-4 p-4 sm:p-6">
      {/* «‹» sits beside each page title (2026-11-26, operator), not in the top bar. */}
      {!openCat && <div className="flex items-center gap-1"><BackArrow className="-ms-2" /><h1 className="text-2xl font-semibold">{t('auth.account.title')}</h1></div>}

      {/* Settings categories: a list of rows; each opens its own screen. */}
      <div className={openCat ? '' : 'card divide-y divide-edge overflow-hidden !p-0'}>
      <Category back={pushed.current ? closeCat : undefined} id="personal" icon="👤" title={t('auth.cat.personal')} sub={me.name || me.email || me.phone || ''} open={openCat} onToggle={toggleCat}>
      <form onSubmit={save} className="space-y-3">
        <div>
          <label className="label" htmlFor="account-f1">{t('auth.name')}</label>
          <input id="account-f1" className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="account-f2">{t('auth.phone')}</label>
          <input id="account-f2" className="field mt-1 opacity-70" value={me.phone ?? '—'} readOnly />
          <p className="mt-1 text-xs text-muted">{me.phone ? t('auth.account.phoneVerified') : t('auth.account.noPhone')}</p>
        </div>
        <div>
          <label className="label" htmlFor="account-f3">{t('auth.email')}</label>
          <input id="account-f3" className="field mt-1 opacity-70" value={me.email ?? '—'} readOnly />
          {!me.email && <p className="mt-1 text-xs text-muted">{t('auth.account.noEmail')}</p>}
        </div>
        {msg && <p className="text-sm text-muted">{msg}</p>}
        <button className="btn-primary min-h-[44px] w-full" disabled={busy || !name.trim()}>{busy ? t('auth.saving') : t('auth.account.save')}</button>
      </form>
      {/* «Ваши данные» (download / delete) lives here since 2026-11-26 (operator): one section, not two similar names. */}
      <div className="mt-5 border-t border-edge pt-4" id="data"><DataRights /></div>
      </Category>

      <Category back={pushed.current ? closeCat : undefined} id="security" icon="🔒" title={t('auth.cat.security')} sub={me.hasPassword ? t('auth.pw.title') : t('auth.pw.setTitle')} open={openCat} onToggle={toggleCat}>
        <ChangePassword hasPassword={!!me.hasPassword} />
      </Category>

      {/* Saved places: only from the account menu (it has its own item there), not listed here. */}
      <Category back={pushed.current ? closeCat : undefined} id="places" listed={false} icon="📍" title={t('auth.places.title')} sub={t('auth.cat.placesSub')} open={openCat} onToggle={toggleCat}>
        <SavedPlaces />
      </Category>

      <Category back={pushed.current ? closeCat : undefined} id="receipts" icon="🧾" title={t('auth.receipts.title')} sub={t('auth.receipts.sub')} open={openCat} onToggle={toggleCat}>
        <Receipts />
      </Category>

      <Category back={pushed.current ? closeCat : undefined} id="route" icon="🛰️" title={t('track.routeGps.account')} open={openCat} onToggle={toggleCat}>
        <RouteConsentSetting />
      </Category>

      <Category back={pushed.current ? closeCat : undefined} id="theme" icon="🎨" title={t('common.theme.title')} open={openCat} onToggle={toggleCat}>
        <ThemePicker role="passenger" />
      </Category>

      <Category back={pushed.current ? closeCat : undefined} id="notifications" icon="🔔" title={t('auth.cat.notifications')} open={openCat} onToggle={toggleCat}>
        <p className="text-sm text-muted">{t('auth.account.notifications')}</p>
      </Category>

      </div>
      {/* «Выйти»: small, on the left, with a confirmation (2026-11-26, operator). */}
      {!openCat && <button type="button" onClick={() => setAskOut(true)} className="px-1 py-2 text-sm text-danger hover:underline" data-testid="logout">{t('auth.logOut')}</button>}
      {askOut && <ConfirmSheet title={t('auth.logOutAsk')} confirmLabel={t('auth.logOut')} danger busy={busy} onConfirm={logout} onCancel={() => setAskOut(false)} />}
    </div>
    </div>
  );
}

type ReceiptMode = 'EACH' | 'WEEKLY' | 'MONTHLY' | 'OFF';
interface ReceiptRow { id: string; reference: string; at: string; pickup: string; dropoff: string; totalCents: number | null; currency: string; emailed: boolean }

// Receipts (2026-11-26, operator): how receipts are e-mailed (after every trip — the default — a weekly
// or monthly summary, or not at all) and the list of every completed trip with its receipt.
function Receipts() {
  const { t, tError, locale } = useT();
  const [mode, setMode] = useState<ReceiptMode | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [emailOn, setEmailOn] = useState(true);
  const [rows, setRows] = useState<ReceiptRow[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const load = (before?: string) => api<{ mode: ReceiptMode; email: string | null; emailOn?: boolean; receipts: ReceiptRow[]; nextBefore: string | null }>(`/passenger/receipts${before ? `?before=${encodeURIComponent(before)}` : ''}`)
    .then((r) => { setMode(r.mode); setEmail(r.email); setEmailOn(r.emailOn !== false); setRows((x) => (before ? [...x, ...r.receipts] : r.receipts)); setNext(r.nextBefore); })
    .catch((e) => setMsg(tError(e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, []);
  async function choose(m: ReceiptMode) {
    if (m === mode) return;
    const prev = mode; setMode(m); setBusy(true); setMsg(null);
    try { await api('/passenger/receipts', { method: 'PATCH', body: { mode: m } }); setMsg(t('auth.receipts.saved')); }
    catch (e) { setMode(prev); setMsg(tError(e)); }
    finally { setBusy(false); }
  }
  if (!mode) return <p className="text-sm text-muted">{msg ?? t('common.loading')}</p>;
  const money = (c: number, cur: string) => new Intl.NumberFormat(INTL_TAG[locale], { style: 'currency', currency: cur }).format(c / 100);
  const when = (iso: string) => new Intl.DateTimeFormat(INTL_TAG[locale], { timeZone: 'Europe/Nicosia', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const OPTIONS: [ReceiptMode, string][] = [['EACH', t('auth.receipts.each')], ['WEEKLY', t('auth.receipts.weekly')], ['MONTHLY', t('auth.receipts.monthly')], ['OFF', t('auth.receipts.off')]];
  const hint = ({ EACH: 'auth.receipts.hintEach', WEEKLY: 'auth.receipts.hintWeekly', MONTHLY: 'auth.receipts.hintMonthly', OFF: 'auth.receipts.hintOff' } as const)[mode];
  return (
    <section className="space-y-4" data-testid="receipts">
      <div>
        <div className="label">{t('auth.receipts.mailTitle')}</div>
        {!emailOn ? <p className="mt-1 text-xs text-muted" data-testid="receipts-email-off">{t('rides.receipt.emailOff')}</p> : email ? (
          <>
            <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('auth.receipts.mailTitle')}>
              {OPTIONS.map(([m, label]) => (
                <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={busy} onClick={() => choose(m)} data-testid={`receipt-mode-${m}`}
                  className={`min-h-[44px] rounded-[12px] border px-3 py-2 text-sm ${mode === m ? 'border-accent bg-accent/10 font-medium text-ink' : 'border-edge text-muted hover:bg-page'}`}>{label}</button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">{t(hint, { email })}</p>
          </>
        ) : <p className="mt-1 text-xs text-muted">{t('auth.receipts.noEmail')}</p>}
        {msg && <p className="mt-1 text-xs text-muted" role="status">{msg}</p>}
      </div>
      <div>
        <div className="label">{t('auth.receipts.list')}</div>
        {rows.length === 0 ? <p className="mt-1 text-sm text-muted">{t('auth.receipts.empty')}</p> : (
          <ul className="mt-2 divide-y divide-edge rounded-[12px] border border-edge">
            {rows.map((r) => (
              <li key={r.id}>
                <a href={`/rides/${r.id}/receipt`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-page" data-testid="receipt-row">
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted">{when(r.at)}{r.emailed ? ` · ✉ ${t('auth.receipts.emailed')}` : ''}</span>
                    <span className="block truncate text-sm">{r.pickup} → {r.dropoff}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold">{r.totalCents != null ? money(r.totalCents, r.currency) : '—'}</span>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted rtl:-scale-x-100"><path d="M9 5l7 7-7 7" /></svg>
                </a>
              </li>
            ))}
          </ul>
        )}
        {next && <button type="button" onClick={() => load(next)} className="btn-ghost mt-2 w-full">{t('auth.receipts.more')}</button>}
      </div>
    </section>
  );
}

// «Подтверждать маршрут поездки» (2026-11-30): on by default (no question), can be switched off here.
function RouteConsentSetting() {
  const { t } = useT();
  const [on, setOn] = useState<boolean | null | undefined>(undefined);
  useEffect(() => { api<{ on: boolean | null }>('/passenger/route-consent').then((r) => setOn(r.on)).catch(() => setOn(null)); }, []);
  if (on === undefined) return <p className="text-sm text-muted">{t('common.loading')}</p>;
  const isOn = on !== false;
  const set = async (v: boolean) => { const prev = on; setOn(v); try { await api('/passenger/route-consent', { method: 'PATCH', body: { on: v } }); } catch { setOn(prev); } };
  return (
    <div className="space-y-2" data-testid="route-consent">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm">{t('track.routeGps.account')}</span>
        <button type="button" role="switch" aria-checked={isOn} onClick={() => void set(!isOn)} data-testid="route-consent-switch"
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${isOn ? 'bg-accent' : 'bg-edge-strong'}`}>
          <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${isOn ? 'start-[22px]' : 'start-0.5'}`} />
        </button>
      </div>
      <p className="text-xs text-muted">{t('track.routeGps.accountHint')}</p>
    </div>
  );
}

interface Place { label: string; lat: number; lng: number }

// Saved places section (Task 019): set/clear Home and Work using the same address search as
// booking. Quick-pick chips for these appear under the destination field on the booking screen.
function SavedPlaces() {
  const [home, setHome] = useState<Place | null>(null);
  const [work, setWork] = useState<Place | null>(null);
  const [school, setSchool] = useState<Place | null>(null);
  const [loaded, setLoaded] = useState(false);
  const { t } = useT();

  useEffect(() => {
    api<{ home: Place | null; work: Place | null; school?: Place | null }>('/passenger/places')
      .then((r) => { setHome(r.home); setWork(r.work); setSchool(r.school ?? null); })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  return (
    <section className="space-y-3">
      <p className="text-xs text-muted">{t('auth.places.subtitle')}</p>
      {!loaded ? <p className="text-sm text-muted">{t('common.loading')}</p> : (
        <>
          <PlaceEditor kind="HOME" icon="🏠" title={t('auth.places.home')} current={home} onChange={setHome} />
          <PlaceEditor kind="WORK" icon="💼" title={t('auth.places.work')} current={work} onChange={setWork} />
          <PlaceEditor kind="SCHOOL" icon="🎓" title={t('auth.places.school')} current={school} onChange={setSchool} />
        </>
      )}
    </section>
  );
}

function PlaceEditor({ kind, icon, title, current, onChange }: { kind: 'HOME' | 'WORK' | 'SCHOOL'; icon: string; title: string; current: Place | null; onChange: (p: Place | null) => void }) {
  const [editing, setEditing] = useState(false);
  const [sel, setSel] = useState<Selected | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const { t } = useT();

  async function save() {
    if (!sel) return;
    setBusy(true);
    try {
      const r = await api<{ place: Place }>('/passenger/places', { method: 'PUT', body: { kind, place: { label: sel.label, lat: sel.lat, lng: sel.lng } } });
      onChange(r.place); setEditing(false); setSel(null); setText('');
    } catch { /* keep editing */ } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true);
    try { await api('/passenger/places', { method: 'PUT', body: { kind, place: null } }); onChange(null); setEditing(false); } catch { /* ignore */ } finally { setBusy(false); }
  }

  return (
    <div className="rounded-[12px] border border-edge p-3">
      <div className="flex items-center justify-between">
        <div className="min-w-0"><span className="text-sm font-medium">{icon} {title}</span>{current && !editing && <div className="truncate text-xs text-muted">{current.label}</div>}</div>
        {!editing ? (
          <div className="flex gap-2">
            <button onClick={() => setEditing(true)} className="text-xs text-accent">{current ? t('auth.places.change') : t('auth.places.add')}</button>
            {current && <button onClick={remove} disabled={busy} className="text-xs text-danger">{t('auth.places.remove')}</button>}
          </div>
        ) : (
          <button onClick={() => { setEditing(false); setSel(null); setText(''); }} className="text-xs text-muted">{t('common.cancel')}</button>
        )}
      </div>
      {editing && (
        <div className="mt-2 space-y-2">
          <PlacesInput kind="To" value={sel} text={text} onText={setText} onSelect={setSel} />
          <button onClick={save} disabled={busy || !sel} className="btn-primary min-h-[44px] w-full">{busy ? t('auth.saving') : t(kind === 'HOME' ? 'auth.places.saveHome' : kind === 'WORK' ? 'auth.places.saveWork' : 'auth.places.saveSchool')}</button>
        </div>
      )}
    </div>
  );
}

// GDPR access/portability + erasure (2026-10-01 audit).
function DataRights() {
  const { t, tError } = useT();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function del() {
    setBusy(true); setErr(null);
    try {
      await api('/passenger/me/delete', { method: 'POST', body: { confirm: 'DELETE' } });
      alertAndLeave(t('auth.data.deleted'));
    } catch (e) { setErr(tError(e)); setAsk(false); } finally { setBusy(false); }
  }
  function alertAndLeave(msg: string) {
    try { sessionStorage.setItem('il-y-flash', msg); } catch { /* ignore */ }
    window.location.href = '/';
  }
  return (
    <section>
      <p className="text-sm text-muted">{t('auth.data.body')}</p>
      {err && <p role="alert" className="mt-3 rounded-[12px] border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <a href="/api/v1/passenger/me/export" download className="btn-ghost w-full text-center">{t('auth.data.download')}</a>
        <button className="w-full rounded-[12px] border border-danger/40 px-4 py-2.5 text-sm text-danger hover:bg-danger/10" onClick={() => setAsk(true)}>{t('auth.data.delete')}</button>
      </div>
      {ask && <ConfirmSheet title={t('auth.data.confirmTitle')} body={t('auth.data.confirmBody')} confirmLabel={t('auth.data.confirm')} danger busy={busy} onConfirm={del} onCancel={() => setAsk(false)} />}
    </section>
  );
}

// Change (or set) the account password (2026-11-14). An admin-issued temporary password is
// replaced here.
function ChangePassword({ hasPassword }: { hasPassword: boolean }) {
  const { t, tError } = useT();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [has, setHas] = useState(hasPassword);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      await api('/passenger/password', { method: 'POST', body: { current, next } });
      setMsg(t('auth.pw.changed')); setCurrent(''); setNext(''); setHas(true);
    } catch (err) { setMsg(err instanceof ApiRequestError ? tError(err) : t('auth.account.couldNotSave')); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      {has && (
        <div>
          <label className="label" htmlFor="pw-current">{t('auth.pw.current')}</label>
          <PasswordInput id="pw-current" className="field mt-1" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        </div>
      )}
      <div>
        <label className="label" htmlFor="pw-next">{t('auth.pw.next')}</label>
        <PasswordInput id="pw-next" className="field mt-1" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        <p className="mt-1 text-xs text-muted">{t('auth.register.passwordHint')}</p>
      </div>
      {msg && <p className="text-sm text-muted">{msg}</p>}
      <button className="btn-primary min-h-[44px] w-full" disabled={busy || next.length < 8 || (has && !current)}>{busy ? t('auth.saving') : t('auth.pw.save')}</button>
    </form>
  );
}

// One settings category (2026-11-26): a row in the list; tapped, it becomes its own full screen.
function Category({ id, icon, title, sub, open, onToggle, listed = true, back, children }: { back?: () => void; id: string; icon: string; title: string; sub?: string; open: string | null; onToggle: (id: string) => void; listed?: boolean; children: React.ReactNode }) {
  if (open === id) {
    return (
      <section id={id} className="space-y-4">
        <div className="flex items-center gap-1"><BackArrow className="-ms-2" onBack={back} fallback="/account" /><h1 className="flex items-center gap-2 text-2xl font-semibold"><span aria-hidden="true">{icon}</span>{title}</h1></div>
        <div className="card p-4">{children}</div>
      </section>
    );
  }
  if (open || !listed) return null;
  return (
    <section id={id}>
      <button type="button" onClick={() => onToggle(id)} className="flex w-full items-center gap-3 px-4 py-3.5 text-start hover:bg-elevated" data-testid={`cat-${id}`}>
        <span className="text-xl" aria-hidden="true">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title}</span>
          {sub && <span className="block truncate text-xs text-muted">{sub}</span>}
        </span>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted rtl:-scale-x-100"><path d="M9 5l7 7-7 7" /></svg>
      </button>
    </section>
  );
}
