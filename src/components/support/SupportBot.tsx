'use client';

import { useState } from 'react';
import { api } from '@/lib/api-client';
import { useT, type MsgKey } from '@/i18n/I18nProvider';
import { INTL_TAG } from '@/i18n/config';

// The support bot (2026-11-30, operator mockup t04): buttons with the common questions and ready answers (no AI, free,
// instant). «Talk to a person» opens a request to IL-Y; «I left something» walks to the trip of the last 48 hours.
type Topic = 'price' | 'where' | 'cancel' | 'lost' | 'receipt' | 'something';
const TOPICS: Topic[] = ['price', 'where', 'cancel', 'lost', 'receipt', 'something'];
const ANSWER: Record<Topic, MsgKey> = { price: 'support.bot.aPrice', where: 'support.bot.aWhere', cancel: 'support.bot.aCancel', lost: 'support.bot.aLost', receipt: 'support.bot.aReceipt', something: 'support.bot.aOther' };
interface Ride { id: string; status: string; at: string; pickup: string; dropoff: string }

export function SupportBot({ signedIn }: { signedIn: boolean }) {
  const { t, locale } = useT();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [rides, setRides] = useState<Ride[] | null>(null);
  const [thanks, setThanks] = useState(false);
  const human = (tp: Topic) => signedIn
    ? `/support/new?kind=${tp === 'price' ? 'PRICE' : 'OTHER'}&topic=${tp}`
    : `/login?next=${encodeURIComponent(`/support/new?kind=OTHER&topic=${tp}`)}`;
  function pick(tp: Topic) {
    setTopic(tp); setThanks(false);
    if (tp === 'lost' && signedIn) api<{ rides: Ride[] }>('/passenger/rides').then((r) => {
      setRides(r.rides.filter((x) => x.status === 'COMPLETED' && Date.now() - new Date(x.at).getTime() < 48 * 3600_000).slice(0, 5));
    }).catch(() => setRides([]));
  }
  const bubble = (who: 'bot' | 'me', text: React.ReactNode, key?: string) => (
    <div key={key} className={`max-w-[88%] rounded-[14px] px-3 py-2 text-sm ${who === 'me' ? 'self-end bg-accent/15' : 'bg-elevated'}`}>{who === 'bot' && <span aria-hidden>🤖 </span>}{text}</div>
  );
  return (
    <section className="card mt-5 flex flex-col gap-2 p-3" data-testid="support-bot">
      {bubble('bot', t('support.bot.hello'))}
      <div className="flex flex-wrap gap-1.5">
        {TOPICS.map((tp) => (
          <button key={tp} type="button" onClick={() => pick(tp)} data-testid={`bot-${tp}`}
            className={`rounded-full border px-3 py-1.5 text-sm ${topic === tp ? 'border-accent bg-accent/10 text-accent' : 'border-edge hover:border-muted'}`}>{t(`support.bot.${tp}` as MsgKey)}</button>
        ))}
      </div>
      {topic && (
        <>
          {bubble('me', t(`support.bot.${topic}` as MsgKey))}
          {bubble('bot', t(ANSWER[topic]))}
          {topic === 'lost' && signedIn && (
            rides === null ? <p className="text-sm text-muted">…</p>
            : rides.length === 0 ? bubble('bot', t('support.bot.noLostTrips'))
            : <div className="flex flex-col gap-1.5" data-testid="bot-rides">{rides.map((r) => (
                <a key={r.id} href={`/support/new?kind=LOST_ITEM&booking=${r.id}`} className="rounded-[12px] border border-edge px-3 py-2 text-sm hover:border-accent">
                  {new Date(r.at).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {r.pickup} → {r.dropoff} ›
                </a>))}</div>
          )}
          {thanks ? bubble('bot', t('support.bot.thanks')) : (
            <div className="mt-1 flex flex-wrap gap-2">
              {topic === 'where' && <a href="/track" className="rounded-full border border-accent/60 px-3 py-1.5 text-sm text-accent">{t('support.bot.openTrip')}</a>}
              {(topic === 'price' || topic === 'receipt') && <a href="/rides" className="rounded-full border border-accent/60 px-3 py-1.5 text-sm text-accent">{t('support.bot.openTrips')}</a>}
              {topic !== 'something' && <button type="button" onClick={() => setThanks(true)} className="rounded-full border border-edge px-3 py-1.5 text-sm" data-testid="bot-helped">✓ {t('support.bot.helped')}</button>}
              <a href={human(topic)} className="rounded-full bg-accent px-3 py-1.5 text-sm font-semibold text-[#0d1608]" data-testid="bot-human">👤 {t('support.bot.human')}</a>
            </div>
          )}
        </>
      )}
    </section>
  );
}
