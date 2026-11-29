'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { PasswordInput } from '@/components/PasswordInput';

// A system-made password (2026-11-29, operator): after an admin creates an account or resets a password, the person
// signs in with the temporary password and must choose their own before anything else opens. The server enforces it
// too (requireStaff / requireDriver / getPassenger refuse everything but «me», «password» and logout).
// Staff and drivers use /auth/*, clients /passenger/*.

const STAFF = /^\/(admin|dispatch|fleet|driver|staff)(\/|$)/;
const SKIP = /^\/(staff\/login|driver\/register|welcome|share|s\/)/;

export function PasswordChangeGate() {
  const { t, tError } = useT();
  const path = usePathname() ?? '/';
  const [need, setNeed] = useState<null | 'staff' | 'passenger'>(null);
  const [tick, setTick] = useState(0);
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const on = () => setTick((x) => x + 1);
    window.addEventListener('il-y:signed-in', on);
    return () => window.removeEventListener('il-y:signed-in', on);
  }, []);
  useEffect(() => {
    if (SKIP.test(path)) { setNeed(null); return; }
    const staff = STAFF.test(path);
    let live = true;
    api<{ mustChangePassword?: boolean }>(staff ? '/auth/me' : '/passenger/me')
      .then((m) => { if (live) setNeed(m.mustChangePassword ? (staff ? 'staff' : 'passenger') : null); })
      .catch(() => { if (live) setNeed(null); });
    return () => { live = false; };
  }, [path, tick]);

  if (!need) return null;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (next.length < 8) { setMsg(t('auth.pw.mustBody')); return; }
    setBusy(true); setMsg(null);
    try {
      await api(need === 'staff' ? '/auth/password' : '/passenger/password', { method: 'POST', body: { current: '', next } });
      window.location.reload(); // every screen loads again with the account open
    } catch (err) {
      setMsg(err instanceof ApiRequestError && err.status === 422 ? t('auth.pw.mustDiffer') : err instanceof ApiRequestError ? tError(err) : t('auth.account.couldNotSave'));
    } finally { setBusy(false); }
  }
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" data-testid="pw-gate">
      <form onSubmit={save} className="card w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto p-5">
        <div className="text-3xl" aria-hidden>🔑</div>
        <h2 className="mt-2 text-lg font-bold">{t('auth.pw.mustTitle')}</h2>
        <p className="mt-1 text-sm text-muted">{t('auth.pw.mustBody')}</p>
        <label className="mt-4 block">
          <span className="label">{t('auth.pw.next')}</span>
          <PasswordInput className="mt-1" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={8} required autoFocus data-testid="pw-gate-input" />
        </label>
        {msg && <p className="mt-3 text-sm text-danger" data-testid="pw-gate-msg">{msg}</p>}
        <button type="submit" className="btn-primary mt-4 w-full" disabled={busy} data-testid="pw-gate-save">{t('auth.pw.mustSave')}</button>
        <button type="button" className="mt-3 w-full py-2 text-sm text-muted" data-testid="pw-gate-logout"
          onClick={() => void api(need === 'staff' ? '/auth/logout' : '/passenger/logout', { method: 'POST' }).catch(() => {}).finally(() => { window.location.href = need === 'staff' ? '/staff/login' : '/'; })}>
          {t('common.signOut')}
        </button>
      </form>
    </div>
  );
}
