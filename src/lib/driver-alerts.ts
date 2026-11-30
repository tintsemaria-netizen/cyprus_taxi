'use client';

// Driver-side attention helpers (2026-10-01 audit): an offer lives only 10 s, so a silent card on
// a car-mounted phone is easy to miss, and a sleeping screen suspends the page — which stops both
// offer polling and the foreground GPS dispatch depends on.

let ctx: AudioContext | null = null;

// Must be called from a user gesture (e.g. "Go online") so browsers allow audio later.
export function unlockOfferSound(): void {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    void melody(readOfferSound().tone); // fetched and decoded now, so the first offer rings at once
  } catch { /* audio unavailable — vibration still works */ }
}

// Sound of a new order (2026-11-27, operator: tone, volume, vibration and «Прослушать» in the driver's settings).
// Kept on this phone (localStorage), like the navigator choice.
// 2026-11-30 (operator): three melodies instead of the synthesised beeps — «Ксилофон» (default), «Колокольчики»,
// «Ксилофон-трель». Each is one short phrase (public/sounds/offer-*.mp3, made by scripts/ringtones/offer_melodies.py)
// that loops until the offer is answered or expires. An older saved choice (chime / bell / pulse) becomes «Ксилофон».
export type OfferTone = 'xylophone' | 'bells' | 'trill';
export const OFFER_TONES: OfferTone[] = ['xylophone', 'bells', 'trill'];
export interface OfferSoundPrefs { tone: OfferTone; volume: number; vibrate: boolean }
const PREFS_KEY = 'ily-offer-sound';
export const DEFAULT_OFFER_SOUND: OfferSoundPrefs = { tone: 'xylophone', volume: 0.7, vibrate: true };

export function readOfferSound(): OfferSoundPrefs {
  try {
    const j = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null') as Partial<OfferSoundPrefs> | null;
    if (!j) return DEFAULT_OFFER_SOUND;
    const tone: OfferTone = OFFER_TONES.includes(j.tone as OfferTone) ? (j.tone as OfferTone) : DEFAULT_OFFER_SOUND.tone;
    const volume = typeof j.volume === 'number' ? Math.max(0, Math.min(1, j.volume)) : DEFAULT_OFFER_SOUND.volume;
    return { tone, volume, vibrate: j.vibrate !== false };
  } catch { return DEFAULT_OFFER_SOUND; }
}
export function writeOfferSound(p: OfferSoundPrefs): void {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* private mode */ }
}

// Phrase length in seconds: the loop restarts exactly here (the mp3 may carry a few ms of encoder padding).
const PHRASE_SEC: Record<OfferTone, number> = { xylophone: 2.4, bells: 2.25, trill: 2.25 };
const buffers = new Map<OfferTone, Promise<AudioBuffer | null>>();
function melody(tone: OfferTone): Promise<AudioBuffer | null> {
  let b = buffers.get(tone);
  if (!b) {
    b = fetch(`/sounds/offer-${tone}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => (ctx ? ctx.decodeAudioData(data) : null))
      .catch(() => { buffers.delete(tone); return null; });
    buffers.set(tone, b);
  }
  return b;
}

let ringing: { stop: () => void } | null = null;
/** Plays the melody once, or (loop) over and over until stopOfferRing(). */
async function play(tone: OfferTone, volume: number, loop: boolean): Promise<void> {
  try {
    if (!ctx || ctx.state !== 'running' || volume <= 0) return;
    const buf = await melody(tone);
    if (!buf || !ctx) return;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buf;
    if (loop) { src.loop = true; src.loopStart = 0; src.loopEnd = Math.min(PHRASE_SEC[tone], buf.duration); }
    gain.gain.value = volume;
    src.connect(gain).connect(ctx.destination);
    src.start();
    if (loop) {
      ringing?.stop();
      const me = { stop: () => { try { src.stop(); } catch { /* already stopped */ } if (ringing === me) ringing = null; } };
      ringing = me;
    }
  } catch { /* ignore */ }
}

/** One phrase with the driver's choice (drop-off changed, auto-accepted order…). */
export function playOfferChime(): void {
  const p = readOfferSound();
  void play(p.tone, p.volume, false);
}

/** A new offer: the melody repeats until the offer is answered or gone (stopOfferRing). */
export function startOfferRing(): void {
  const p = readOfferSound();
  void play(p.tone, p.volume, true);
}
export function stopOfferRing(): void { ringing?.stop(); }

/** «Прослушать» in the settings: a tap is a user gesture, so audio can start here. */
export function previewOfferSound(p: OfferSoundPrefs): void {
  unlockOfferSound();
  window.setTimeout(() => { void play(p.tone, p.volume, false); }, 60);
  if (p.vibrate) { try { navigator.vibrate?.([300, 150, 300]); } catch { /* unsupported */ } }
}

export function vibrateOffer(): void {
  if (!readOfferSound().vibrate) return;
  try { navigator.vibrate?.([300, 150, 300]); } catch { /* unsupported */ }
}

// Screen Wake Lock while on duty. The lock is dropped by the browser when the page is hidden, so
// callers re-request it on visibilitychange. Returns a release function.
export function keepScreenOn(): () => void {
  let lock: { release: () => Promise<void> } | null = null;
  let stopped = false;
  const request = async () => {
    try {
      const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      if (!wl || stopped || document.visibilityState !== 'visible') return;
      lock = await wl.request('screen');
    } catch { /* denied / unsupported (e.g. low battery mode) */ }
  };
  const onVis = () => { if (document.visibilityState === 'visible') void request(); };
  void request();
  document.addEventListener('visibilitychange', onVis);
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', onVis);
    void lock?.release().catch(() => {});
    lock = null;
  };
}
