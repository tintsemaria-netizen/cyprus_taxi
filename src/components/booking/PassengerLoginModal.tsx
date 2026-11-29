'use client';

import { PASSENGER_SMS } from '@/lib/features';
import { useEffect, useRef, useState } from 'react';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import { PasswordInput } from '@/components/PasswordInput';
import { ContinueWith } from '@/components/auth/ContinueWith';

// Task 014: mandatory passenger sign-in before requesting a ride. Email + password is the default
// (it works without SMS); the phone-code tab is used when SMS verification is available.
export function PassengerLoginModal({ onDone, onClose, onBeforeLeave }: { onDone: (p: { phone: string | null; name?: string }) => void; onClose: () => void; onBeforeLeave?: () => void }) {
  const [mode, setMode] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [stage, setStage] = useState<'phone' | 'code'>('phone');
  const [dev, setDev] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { t, tError } = useT();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    dialogRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, mode]);

  async function finish() {
    const me = await api<{ phone: string | null; name?: string }>('/passenger/me');
    window.dispatchEvent(new Event('il-y:signed-in')); // a temporary password asks for a new one (PasswordChangeGate)
    onDone({ phone: me.phone, name: me.name });
  }

  async function emailLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await api('/passenger/login', { method: 'POST', body: { email, password } }); await finish(); }
    catch (e2) { setErr(e2 instanceof ApiRequestError ? tError(e2) : t('auth.couldNotSignIn')); }
    finally { setBusy(false); }
  }
  async function req() {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ sent: boolean; provider?: string; devCode?: string; unavailable?: boolean }>('/passenger/otp/request', { method: 'POST', body: { phone } });
      if (!r.sent) { setErr(t('auth.modal.smsUnavailable')); return; }
      setDev(r.devCode ?? null); setStage('code');
    } catch (e) { if (e instanceof ApiRequestError) setErr(tError(e)); } finally { setBusy(false); }
  }
  async function ver() {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ phone: string; name?: string }>('/passenger/otp/verify', { method: 'POST', body: { phone, code, name: name.trim() || undefined } });
      window.dispatchEvent(new Event('il-y:signed-in'));
      onDone({ phone: r.phone, name: r.name || name.trim() || undefined });
    } catch (e) { if (e instanceof ApiRequestError) setErr(tError(e)); } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 [&>*]:max-h-[calc(100dvh-1.5rem)] [&>*]:overflow-y-auto z-50 flex items-end justify-center bg-black/60 px-4 pb-4 sm:items-center sm:pb-0" onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="plm-title" className="card max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
        <h2 id="plm-title" className="text-lg font-bold">{t('auth.modal.title')}</h2>
        <p className="mt-1 text-sm text-muted">{t('auth.modal.subtitle')}</p>
        {/* «Продолжить с Google» here too (2026-11-22): the route is kept and comes back after Google. */}
        <ContinueWith next="/" onBeforeLeave={onBeforeLeave} />

        {PASSENGER_SMS && <div className="mt-4 flex gap-1 rounded-[12px] border border-edge bg-elevated p-1" role="tablist" aria-label={t('auth.modal.methodLabel')}>
          {(['email', 'phone'] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setErr(null); }}
              className={`flex-1 rounded-[9px] px-3 py-2 text-sm font-medium transition ${mode === m ? 'bg-accent text-[#0d1608]' : 'text-muted hover:text-ink'}`}>
              {m === 'email' ? t('auth.modal.tabEmail') : t('auth.modal.tabPhone')}
            </button>
          ))}
        </div>}

        {dev && mode === 'phone' && <p className="mt-3 rounded-[12px] border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">{t('auth.testCodePrefix')} <b>{dev}</b></p>}
        {err && <p role="alert" className="mt-3 rounded-[12px] border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}

        {mode === 'email' ? (
          <form className="mt-4 space-y-3" onSubmit={emailLogin}>
            <div><label className="label" htmlFor="plm-email">{t('auth.email')}</label><input id="plm-email" type="email" className="field mt-1" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div><label className="label" htmlFor="plm-pw">{t('auth.password')}</label><PasswordInput id="plm-pw" className="field mt-1" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <button className="btn-primary w-full" disabled={busy || !email || !password}>{busy ? t('auth.signingIn') : t('auth.signIn')}</button>
            <a href="/register" className="block text-center text-sm text-accent hover:underline">{t('auth.createAccount')}</a>
          </form>
        ) : stage === 'phone' ? (
          <div className="mt-4 space-y-3">
            <div><label className="label" htmlFor="plm-name">{t('auth.modal.nameOptional')}</label><input id="plm-name" className="field mt-1" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><label className="label" htmlFor="plm-phone">{t('auth.modal.phoneIntl')}</label><input id="plm-phone" className="field mt-1" placeholder="+35799123456" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" /></div>
            <button className="btn-primary w-full" disabled={busy || !phone} onClick={req}>{busy ? t('auth.sending') : t('auth.modal.sendCode')}</button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="label" htmlFor="plm-code">{t('auth.modal.codeLabel')}</label>
            <input id="plm-code" className="field text-center font-mono text-lg tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            <button className="btn-primary w-full" disabled={busy || code.length < 4} onClick={ver}>{busy ? t('auth.verifying') : t('auth.modal.verifyContinue')}</button>
            <button type="button" className="w-full text-sm text-muted hover:text-ink" onClick={() => setStage('phone')}>{t('auth.modal.changeNumber')}</button>
          </div>
        )}
        <button type="button" className="mt-3 block w-full text-center text-sm text-muted hover:text-ink" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </div>
  );
}
