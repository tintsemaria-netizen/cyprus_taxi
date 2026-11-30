'use client';

// Shared map editor for two admin blocks (2026-11-24, operator: «точки подачи — отдельный блок»):
//  • /admin/no-go «Запретная зона» (red): no pickup, stop or destination inside (server error NO_GO_ZONE);
//  • /admin/pickup-points «Точки подачи» (blue): a territory (rounded outline, the way passengers see it) with one or more named
//    pickup points (airport exits, port gates …) — every pickup inside goes to the nearest one.
// Server: src/server/no-go.ts.
import { smoothRing, untangle } from '@/lib/ring';
import { Switch } from '@/components/staff/Switch';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamicImport from 'next/dynamic';
import { FormClose, OverMap, PanelHead, useDirty, useZoneMap } from '@/components/staff/ZoneWorkspace';
import { api, ApiRequestError } from '@/lib/api-client';
import { useT } from '@/i18n/I18nProvider';
import type { Poly, RefZone } from '@/components/staff/ZoneEditorMap';
import { centroid } from '@/lib/zone-shapes';
import { onCyprusIsland } from '@/lib/cyprus-island';
import { pointInPolygon } from '@/lib/geo';


export type Kind = 'NOGO' | 'POINT' | 'STAND';
type Pt = { lat: number; lng: number };
interface Spot { lat: number; lng: number; name: string }
// € text ↔ cents for «минимальный заказ отсюда»; empty / 0 / bad = no minimum (null).
const centsText = (c?: number | null) => (c ? (c / 100).toFixed(c % 100 ? 2 : 0) : '');
const euroCents = (v: string): number | null => { const n = Number(v.replace(',', '.').trim()); return v.trim() && Number.isFinite(n) && n >= 1 ? Math.round(n * 100) : null; };
interface Zone { id: string; name: string; kind: Kind; polygon: Poly; points: Spot[]; dropPoints?: Spot[]; active: boolean; airport?: string | null; forZoneId?: string | null; minComfortCents?: number | null; minXlCents?: number | null; minActive?: boolean; pointsActive?: boolean }
interface Draft { id: string | null; name: string; kind: Kind; active: boolean; polygon: Poly; points: Spot[]; dropPoints: Spot[]; airport: string | null; forZoneId: string | null; minComfort: string; minXl: string; minOn: boolean; pointsOn: boolean }
// ✈ in the list (2026-11-25): this territory is chosen as an airport's point on «Фиксированные цены».
// What a tap on the map adds while editing a territory: corners, pickup points or drop-off points (2026-11-24).
// 'none' (operator 2026-11-26): the territory tools are toggles — a second press switches the tool off and hides it.
type Mode = 'corners' | 'pick' | 'drop' | 'none';
const DROP = '#FFC83D';
const MIN_PICK_DROP_M = 15;
const metres = (a: Pt, b: Pt) => Math.hypot((a.lat - b.lat) * 110540, (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180));

const RED = '#FF4D4D';
const BLUE = '#4C9AFF';
const STAND = '#A78BFA'; // «Стоянки с очередью» (2026-11-25)
const CYPRUS = { lat: 35.0, lng: 33.2 };

// The no-go list in groups (operator 2026-11-29): British, Cypriot and Turkish military areas each apart,
// airports and ports apart, everything else in «Other». By the name the zone carries.
export type NoGoGroup = 'uk' | 'cy' | 'tr' | 'air' | 'other';
export function noGoGroupOf(name: string): NoGoGroup {
  if (/^Британская база|British|SBA\b|Akrotiri|Акротири|Dhekelia|Декели/i.test(name)) return 'uk';
  if (/^Нац\. гвардия|National Guard|Εθνική Φρουρά/i.test(name)) return 'cy';
  if (/^Турецкая армия|Turkish army|Askeri|Kışla/i.test(name)) return 'tr';
  if (/аэропорт|airport|αεροδρόμιο|havaliman|порт|\bport\b|λιμάνι|marina|марина|liman/i.test(name)) return 'air';
  return 'other';
}
const GROUP_ORDER: NoGoGroup[] = ['uk', 'cy', 'tr', 'air', 'other'];
function noGoGroups<Z extends { name: string }>(zones: Z[]): [NoGoGroup, Z[]][] {
  return GROUP_ORDER.map((g) => [g, zones.filter((z) => noGoGroupOf(z.name) === g)] as [NoGoGroup, Z[]]).filter(([, l]) => l.length > 0);
}

export function AreaZonesPage({ kind }: { kind: Kind }) {
  return <AreaZones kind={kind} />; // menu + shared map: app/admin/(zones)/layout.tsx
}

function AreaZones({ kind }: { kind: Kind }) {
  const { t } = useT();
  const [allZones, setZones] = useState<Zone[]>([]);
  const zones = allZones.filter((z) => z.kind === kind);
  const otherZones = allZones.filter((z) => z.kind !== kind);
  // «Стоянка с очередью»: the pickup territory whose orders it takes — chosen, or (older stands) the one marked as its airport.
  const territories = allZones.filter((z) => z.kind === 'POINT');
  const standSource = (d: { forZoneId?: string | null; airport?: string | null }) =>
    territories.find((z) => z.id === d.forZoneId) ?? (d.airport ? territories.find((z) => z.airport === d.airport) : undefined);
  // While a pickup territory is drawn: «Углы» puts corners, «Точка подачи» puts the one pickup point.
  const [mode, setMode] = useState<Mode>('corners');
  const pointMode = mode === 'pick' || mode === 'drop';
  const cornersOn = mode === 'corners';
  const KCOL = kind === 'NOGO' ? RED : kind === 'STAND' ? STAND : BLUE;
  const [draft, setDraft] = useState<Draft | null>(null);
  const { dirty, reset: resetDirty } = useDirty(draft); // ✕ and «Отмена» do not drop unsaved changes silently
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // No-go list groups opened / closed by hand (operator 2026-11-29); untouched ones open when they hold a switched-on zone.
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  // «↶ Шаг назад»: every corner change can be undone; a continuous drag counts as one step.
  const hist = useRef<Poly[]>([]);
  const lastChange = useRef(0);
  const [histLen, setHistLen] = useState(0);
  const polyNow = useRef<Poly>([]);
  useEffect(() => { polyNow.current = draft?.polygon ?? []; }, [draft]);
  const setPoly = useCallback((next: Poly) => {
    const now = Date.now();
    if (now - lastChange.current > 600) { hist.current.push(polyNow.current); if (hist.current.length > 100) hist.current.shift(); }
    lastChange.current = now;
    polyNow.current = next;
    setHistLen(hist.current.length);
    setDraft((d) => (d ? { ...d, polygon: next } : d));
  }, []);
  const stepBack = () => {
    const prev = hist.current.pop();
    setHistLen(hist.current.length);
    lastChange.current = 0;
    if (prev) setDraft((d) => (d ? { ...d, polygon: prev } : d));
  };
  const resetHist = () => { hist.current = []; lastChange.current = 0; setHistLen(0); };

  const load = useCallback(async () => {
    const r = await api<{ zones: Zone[] }>('/admin/no-go');
    setZones(r.zones);
  }, []);
  // The stands' queues right now (refreshed every 10 s on «Стоянки с очередью»).
  const [queues, setQueues] = useState<Record<string, { driverId: string; name: string; plate: string | null; since: string }[]>>({});
  useEffect(() => {
    if (kind !== 'STAND') return;
    let gone = false;
    const tick = () => api<{ queues: typeof queues }>('/admin/stands').then((r) => { if (!gone) setQueues(r.queues); }).catch(() => null);
    void tick(); const id = window.setInterval(tick, 10_000);
    return () => { gone = true; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);
  useEffect(() => { void load().catch((e) => setMsg(e instanceof ApiRequestError ? e.body.message : String(e))); }, [load]);

  // Every zone is red; a switched-off one is grey.
  const colorOf = (z: Zone) => (!z.active ? '#8A9499' : z.kind === 'NOGO' ? RED : z.kind === 'STAND' ? STAND : BLUE);

  // Pickup territories are shown rounded — exactly as passengers will see them.
  const shape = (z: { kind: Kind; polygon: Poly }) => (z.kind === 'POINT' ? smoothRing(z.polygon) : z.polygon);
  const pointLabel = (name: string, p: Pt, i: number): RefZone => ({ id: `pt-${i}-${p.lat}-${p.lng}`, name, polygon: [], color: BLUE, label: name || `${t('staff.noGo.point')} ${i + 1}`, labelAt: [p.lat, p.lng], strong: true, pin: 'pick' }); // the logo passengers see there
  const dropLabel = (name: string, p: Pt, i: number): RefZone => ({ id: `dp-${i}-${p.lat}-${p.lng}`, name, polygon: [], color: DROP, label: name || `${t('staff.noGo.dropPoint')} ${i + 1}`, labelAt: [p.lat, p.lng], strong: true, pin: 'drop' }); // the logo with black-and-white squares
  const refZones: RefZone[] = [
    // the other block's zones, faint, for orientation
    ...otherZones.filter((z) => z.polygon.length >= 3).map((z) => ({ id: z.id, name: z.name, polygon: shape(z), color: colorOf(z) })),
    ...zones.filter((z) => z.id !== draft?.id && z.polygon.length >= 3).map((z) => ({
      id: z.id, name: z.name, polygon: shape(z), color: colorOf(z),
      // Many switched-off zones (the island's military areas, 2026-11-29) would bury the map in grey names:
      // past 20 zones a switched-off one is drawn without its name — the list shows it, a tap opens it.
      label: z.kind === 'POINT' || (!z.active && zones.length > 20) ? undefined : z.active ? z.name : `${z.name} · ${t('staff.fixed.off')}`, labelAt: centroid(z.polygon), strong: z.active,
    })),
    ...zones.filter((z) => z.id !== draft?.id).flatMap((z) => [...z.points.map((p, i) => pointLabel(p.name, p, i)), ...(z.dropPoints ?? []).map((p, i) => dropLabel(p.name, p, i))]),
    // the territory being drawn: its rounded outline (faint behind the corners; solid while points are placed)
    // a no-go zone being edited: its red outline stays while its points are placed (2026-11-26)
    ...(draft?.kind === 'NOGO' && !cornersOn && draft.polygon.length >= 3 ? [{ id: 'draft-nogo', name: draft.name, polygon: draft.polygon, color: colorOf({ kind: 'NOGO', active: true } as Zone), strong: true }] : []),
    ...(draft?.kind === 'POINT' && draft.polygon.length >= 3 ? [{ id: 'draft-round', name: draft.name, polygon: smoothRing(draft.polygon), color: BLUE, strong: !cornersOn }] : []),
    // The territory being edited: its points can be dragged to a new place (2026-11-25, operator).
    // Only the kind chosen in the switch moves (operator 2026-11-25): «📍 Точки подачи» → pickup points,
    // «🏁 Точки высадки» → drop-off points, «Углы» → none.
    ...(draft ? draft.points.map((p, i) => ({ ...pointLabel(p.name, p, i), id: `draft-pick-${i}`, draggable: mode === 'pick' })) : []),
    ...(draft ? draft.dropPoints.map((p, i) => ({ ...dropLabel(p.name, p, i), id: `draft-drop-${i}`, draggable: mode === 'drop' })) : []),
  ];

  const fitKey = `${draft ? (draft.id ?? 'new') : ''}|${zones.length}`;
  const fit = useMemo<[number, number, number, number]>(() => {
    const pts = (draft && draft.polygon.length ? draft.polygon : zones.flatMap((z) => z.polygon)) as Poly;
    if (!pts.length) return [34.6, 32.3, 35.7, 34.6];
    return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  function startNew() { if (dirty) { setMsg(t('staff.zoneMap.saveFirst')); return; } resetDirty(); setMsg(null); resetHist(); setDraft({ id: null, name: '', kind, active: true, polygon: [], points: [], dropPoints: [], airport: null, forZoneId: null, minComfort: '', minXl: '', minOn: true, pointsOn: true }); setMode('corners'); }
  // Where a point may stand: a territory's inside it (rounded); a no-go zone's NEXT TO it — outside, within 3 km (2026-11-26).
  const spotOk = (d: Draft, pt: { lat: number; lng: number }) => {
    if (!onCyprusIsland(pt)) return false;
    if (d.kind === 'NOGO') {
      const k = Math.cos((pt.lat * Math.PI) / 180);
      return !pointInPolygon(pt, d.polygon.map(([a, b]) => ({ lat: a, lng: b }))) && d.polygon.some(([a, b]) => Math.hypot((a - pt.lat) * 110540, (b - pt.lng) * 111320 * k) <= 3000);
    }
    return pointInPolygon(pt, smoothRing(d.polygon).map(([a, b]) => ({ lat: a, lng: b })));
  };
  const hasPoints = (k: Kind) => k === 'POINT' || k === 'NOGO';

  function startEdit(z: Zone) { if (dirty) { setMsg(t('staff.zoneMap.saveFirst')); return; } resetDirty(); setMsg(null); resetHist(); setDraft({ id: z.id, name: z.name, kind: z.kind, active: z.active, polygon: untangle(z.polygon), points: z.points, dropPoints: z.dropPoints ?? [], airport: z.airport ?? null, forZoneId: z.forZoneId ?? null, minComfort: centsText(z.minComfortCents), minXl: centsText(z.minXlCents), minOn: z.minActive ?? true, pointsOn: z.pointsActive ?? true }); setMode(z.kind === 'STAND' ? 'corners' : 'none'); }

  // A point dragged on the map: same rules as placing one (inside the rounded territory, on land, 15 m from the
  // other kind); a bad place puts it back.
  function movePoint(id: string, lat: number, lng: number) {
    if (!draft) return;
    const m = /^draft-(pick|drop)-(\d+)$/.exec(id); if (!m) return;
    const which = m[1] as 'pick' | 'drop', i = Number(m[2]);
    if (which !== mode) { setDraft({ ...draft }); return; }
    const pt = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
    const ok = spotOk(draft, pt);
    const near = (which === 'pick' ? draft.dropPoints : draft.points).some((q) => metres(q, pt) < MIN_PICK_DROP_M);
    if (!ok || near) { setMsg(t(ok ? 'staff.noGo.tooClose' : draft.kind === 'NOGO' ? 'staff.noGo.spotNotNext' : 'staff.noGo.pointOutside', { m: MIN_PICK_DROP_M })); setDraft({ ...draft }); return; }
    setMsg(null);
    if (which === 'pick') setDraft({ ...draft, points: draft.points.map((q, j) => (j === i ? { ...q, ...pt } : q)) });
    else setDraft({ ...draft, dropPoints: draft.dropPoints.map((q, j) => (j === i ? { ...q, ...pt } : q)) });
  }

  async function save() {
    if (!draft) return;
    if (draft.polygon.length < 3) { setMsg(t('staff.noGo.needPoints')); return; }
    if (draft.kind === 'STAND' && !standSource(draft)) { setMsg(t('staff.noGo.needAirport')); return; }
    setBusy(true); setMsg(null);
    try {
      const body = { name: draft.name.trim() || `${t(draft.kind === 'POINT' ? 'staff.noGo.pointTitle' : draft.kind === 'STAND' ? 'staff.noGo.standTitle' : 'staff.noGo.title')} ${zones.length + 1}`, kind: draft.kind, polygon: draft.polygon, points: draft.points, dropPoints: draft.dropPoints, active: draft.active, ...(draft.kind === 'STAND' ? { forZoneId: standSource(draft)?.id ?? null, airport: standSource(draft)?.airport ?? null } : {}),
        ...(draft.kind === 'POINT' ? { minComfortCents: euroCents(draft.minComfort), minXlCents: euroCents(draft.minXl), minActive: draft.minOn, pointsActive: draft.pointsOn } : {}),
        ...(draft.kind === 'NOGO' ? { minComfortCents: euroCents(draft.minComfort), minXlCents: euroCents(draft.minXl), minActive: draft.minOn, pointsActive: draft.pointsOn } : {}) };
      if (draft.id) await api(`/admin/no-go/${draft.id}`, { method: 'PUT', body });
      else await api('/admin/no-go', { method: 'POST', body });
      setDraft(null); setMsg(t('staff.noGo.saved'));
      await load();
    } catch (e) { setMsg(e instanceof ApiRequestError ? e.body.message : String(e)); }
    finally { setBusy(false); }
  }

  async function remove(z: Zone) {
    if (!window.confirm(t('staff.noGo.deleteConfirm', { name: z.name }))) return;
    await api(`/admin/no-go/${z.id}`, { method: 'DELETE' }).catch(() => null);
    if (draft?.id === z.id) setDraft(null);
    await load();
  }

  // «Минимальный заказ отсюда» on / off from the list, after a confirmation (operator 2026-11-25).
  async function toggleMin(z: Zone) {
    const on = z.minActive === false;
    if (!window.confirm(t(on ? 'staff.noGo.minOnConfirm' : 'staff.noGo.minOffConfirm', { name: z.name }))) return;
    setMsg(null);
    try {
      await api(`/admin/no-go/${z.id}`, { method: 'PUT', body: { name: z.name, kind: z.kind, polygon: z.polygon, points: z.points, dropPoints: z.dropPoints ?? [], active: z.active, minActive: on } });
      await load();
    } catch (err) { setMsg(err instanceof ApiRequestError ? err.body.message : String(err)); }
  }

  // A whole no-go group on / off (operator 2026-11-30), after a confirm that names the group and the count.
  async function toggleGroup(g: NoGoGroup, list: Zone[], active: boolean) {
    const ids = list.filter((z) => z.active !== active).map((z) => z.id);
    if (!ids.length || !window.confirm(t(active ? 'staff.noGo.groupOnAsk' : 'staff.noGo.groupOffAsk', { group: t(`staff.noGo.group_${g}` as 'staff.noGo.group_other'), n: ids.length }))) return;
    setMsg(null); setBusy(true);
    await api('/admin/no-go', { method: 'PATCH', body: { ids, active } }).catch(() => null);
    setBusy(false);
    await load();
  }

  async function toggle(z: Zone) {
    setMsg(null);
    await api(`/admin/no-go/${z.id}`, { method: 'PUT', body: { name: z.name, kind: z.kind, polygon: z.polygon, points: z.points, dropPoints: z.dropPoints ?? [], active: !z.active, ...(z.kind === 'STAND' ? { airport: z.airport ?? null, forZoneId: z.forZoneId ?? null } : {}) } }).catch(() => null);
    await load();
  }

  // The tab draws on the shared map of the zone tabs (2026-11-25).
  useZoneMap({ center: CYPRUS, zones: refZones, onPinMove: movePoint, editing: draft && cornersOn ? draft.polygon : null, onChange: setPoly, onPick: (lat, lng) => {
            if (!draft || !pointMode) return;
            // Each click adds a point; it must be inside the rounded territory and on land.
            if (!spotOk(draft, { lat, lng })) { setMsg(t(draft.kind === 'NOGO' ? 'staff.noGo.spotNotNext' : 'staff.noGo.pointOutside')); return; }
            const pt = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, name: '' };
            // Pickup and drop-off points do not mix: at least 15 m apart (operator: «чтобы не переплетались»).
            if ((mode === 'pick' ? draft.dropPoints : draft.points).some((q) => metres(q, pt) < MIN_PICK_DROP_M)) { setMsg(t('staff.noGo.tooClose', { m: MIN_PICK_DROP_M })); return; }
            if (mode === 'drop') { if (draft.dropPoints.length < 20) { setMsg(null); setDraft({ ...draft, dropPoints: [...draft.dropPoints, pt] }); } return; }
            if (draft.points.length >= 20) return;
            setMsg(null); setDraft({ ...draft, points: [...draft.points, pt] });
          }, fit: fit, editColor: KCOL });

  // One zone in the list (shared by the grouped no-go list and the plain lists).
  const zoneRow = (z: Zone) => (
            <div key={z.id} className={`card p-3 ${draft?.id === z.id ? 'border-accent' : ''}`} data-testid="nogo-row">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: colorOf(z) }} />
                <span className="min-w-0 flex-1 truncate font-semibold">{z.name}{z.minComfortCents || z.minXlCents ? (
                  <button type="button" data-testid="nogo-min-switch" onClick={(e) => { e.stopPropagation(); void toggleMin(z); }}
                    className={`ms-1.5 rounded-full border px-2 py-0.5 text-xs font-normal ${z.minActive !== false ? 'border-accent/60 text-accent' : 'border-edge text-muted line-through'}`}>
                    {t('staff.noGo.minShort', { amount: centsText(z.minComfortCents ?? z.minXlCents) })} · {t(z.minActive !== false ? 'staff.noGo.minOn' : 'staff.noGo.minOff')}
                  </button>
                ) : null}{z.kind === 'STAND' ? (standSource(z) ? <span className="ms-1.5 text-xs font-normal text-accent">→ {standSource(z)!.airport ? '✈ ' : ''}{standSource(z)!.name}</span> : null)
                  : z.airport ? <span className="ms-1.5 text-xs font-normal text-accent">✈ {t(`staff.noGo.airport${z.airport}` as 'staff.noGo.airportLCA')}</span> : null}</span>
                {!z.active && <span className="text-xs text-muted">{t(z.kind === 'STAND' ? 'staff.noGo.standOff' : 'staff.fixed.off')}</span>}
              </div>
              {z.kind === 'STAND' && z.active && (
                <div className="mt-2 rounded-[10px] border border-edge px-2.5 py-2 text-xs" data-testid="stand-queue">
                  <div className="mb-1 font-semibold text-muted">{t('staff.noGo.queueTitle')}</div>
                  {(queues[z.id] ?? []).length === 0 ? <div className="text-muted">{t('staff.noGo.queueEmpty')}</div> : (queues[z.id] ?? []).map((q, i) => (
                    <div key={q.driverId} className="flex items-baseline gap-2">
                      <span className="w-5 shrink-0 font-bold tabular-nums">{i + 1}.</span>
                      <span className="min-w-0 flex-1 truncate">{q.name}{q.plate ? ` · ${q.plate}` : ''}</span>
                      <span className="shrink-0 text-muted tabular-nums">{t('staff.noGo.queueSince', { t: new Date(q.since).toLocaleTimeString('en-GB', { timeZone: 'Asia/Nicosia', hour: '2-digit', minute: '2-digit' }) })}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-2 flex gap-2 text-sm">
                <button type="button" className="text-accent" onClick={() => startEdit(z)}>{t('staff.fixed.edit')}</button>
                <button type="button" className="text-muted" onClick={() => { if (window.confirm(t(z.kind === 'STAND' ? (z.active ? 'staff.confirm.off' : 'staff.confirm.on') : z.active ? 'staff.confirm.deactivate' : 'staff.confirm.activate', { name: z.name }))) void toggle(z); }}>{z.kind === 'STAND' ? t(z.active ? 'staff.noGo.queueOffBtn' : 'staff.noGo.queueOnBtn') : z.active ? t('staff.deactivate') : t('staff.activate')}</button>
                <button type="button" className="ms-auto text-danger" onClick={() => remove(z)}>{t('staff.fixed.delete')}</button>
              </div>
            </div>
  );

  return (
    <div>
      <PanelHead title={t(kind === 'NOGO' ? 'staff.noGo.title' : kind === 'STAND' ? 'staff.noGo.kindStand' : 'staff.noGo.kindPoint')}
        info={t(kind === 'NOGO' ? 'staff.noGo.sub' : kind === 'STAND' ? 'staff.noGo.subStand' : 'staff.noGo.subPoint')} />

      {!draft && (
        <div className="mt-4 flex">
          <button type="button" onClick={startNew} className={`ms-auto rounded-[12px] px-4 !min-h-[40px] !py-2 text-sm font-semibold ${kind === 'NOGO' ? 'bg-danger text-white' : kind === 'STAND' ? 'bg-[#A78BFA] text-[#0b0f10]' : 'bg-[#4C9AFF] text-[#0b0f10]'}`} data-testid="nogo-new">{t(kind === 'NOGO' ? 'staff.noGo.newZone' : kind === 'STAND' ? 'staff.noGo.newStand' : 'staff.noGo.newPoint')}</button>
        </div>
      )}

      <div className="mt-3">
        <OverMap>
          
          {draft && (
            <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start gap-2">
              <button type="button" onClick={stepBack} disabled={histLen === 0} aria-label={t('staff.fixed.stepBack')}
                className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-[10px] bg-accent px-3 py-2 text-sm font-semibold text-[#0b0f10] shadow-lg disabled:bg-page/90 disabled:text-muted">
                <span className="text-lg leading-none">↶</span>{t('staff.fixed.stepBack')}
              </button>
              <div className="min-w-0 flex-1 rounded-[10px] bg-page/90 px-3 py-2 text-xs text-ink">{draft.kind === 'NOGO' && (mode === 'pick' || mode === 'drop') ? t('staff.noGo.nogoPointHint') : mode === 'drop' ? t('staff.noGo.dropHint') : mode === 'pick' ? t('staff.noGo.pointHint') : mode === 'none' ? t(draft.kind === 'NOGO' ? 'staff.noGo.pickToolZone' : 'staff.noGo.pickTool') : t('staff.fixed.hint')}</div>
            </div>
          )}
        
        </OverMap>

        <div className="space-y-3">
          {draft && (
            <div className="card relative space-y-3 p-4" data-testid="nogo-form">
              <FormClose dirty={dirty} onClose={() => setDraft(null)} />
              <label className="block text-sm">{t('staff.noGo.name')}
                <input className="field mt-1" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={t('staff.noGo.placeholder')} data-testid="nogo-name" />
              </label>
              {hasPoints(draft.kind) && (
                // «Минимальный заказ отсюда» (operator 2026-11-25; a no-go zone too 2026-11-26 — from its pickup points): empty = no minimum.
                <div className="text-sm" data-testid="nogo-min">
                  {/* The switch asks first (operator 2026-11-25): it changes what passengers pay. */}
                  <Switch checked={draft.minOn} onChange={(on) => setDraft({ ...draft, minOn: on })} label={t('staff.noGo.minFrom')} testid="nogo-min-on"
                    confirmOn={t('staff.noGo.minOnConfirm', { name: draft.name || '—' })} confirmOff={t('staff.noGo.minOffConfirm', { name: draft.name || '—' })} />
                  {/* Switched off — no price fields (operator 2026-11-26); the amounts are kept and come back with the switch. */}
                  {draft.minOn && <div className="mt-1 grid grid-cols-2 gap-2">
                    <label className="text-xs text-muted">Comfort, €<input className="field mt-0.5" inputMode="decimal" value={draft.minComfort} onChange={(e) => setDraft({ ...draft, minComfort: e.target.value })} placeholder="—" data-testid="nogo-min-comfort" /></label>
                    <label className="text-xs text-muted">XL, €<input className="field mt-0.5" inputMode="decimal" value={draft.minXl} onChange={(e) => setDraft({ ...draft, minXl: e.target.value })} placeholder="—" data-testid="nogo-min-xl" /></label>
                  </div>}
                </div>
              )}
              {hasPoints(draft.kind) && (
                // Pickup + drop-off points on / off (operator 2026-11-25): off keeps them, the passenger is moved nowhere.
                <div className="text-sm" data-testid="nogo-points">
                  <Switch checked={draft.pointsOn} onChange={(on) => setDraft({ ...draft, pointsOn: on })} label={t('staff.noGo.pointsSwitch')} testid="nogo-points-on"
                    confirmOn={t('staff.noGo.pointsOnConfirm', { name: draft.name || '—' })} confirmOff={t('staff.noGo.pointsOffConfirm', { name: draft.name || '—' })} />
                </div>
              )}
              {hasPoints(draft.kind) && (
                <div className={`grid grid-cols-3 gap-1 rounded-[10px] border border-edge p-1 ${draft.pointsOn ? '' : 'opacity-60'}`} data-testid="nogo-mode">
                  <button type="button" onClick={() => setMode(mode === 'corners' ? 'none' : 'corners')} aria-pressed={mode === 'corners'} data-testid="mode-corners" className={`rounded-[8px] px-1 py-1.5 text-xs font-semibold ${mode === 'corners' ? 'bg-[#4C9AFF] text-[#0b0f10]' : 'text-muted'}`}>{t(draft.kind === 'NOGO' ? 'staff.noGo.modeCornersZone' : 'staff.noGo.modeCorners')}</button>
                  <button type="button" onClick={() => setMode(mode === 'pick' ? 'none' : 'pick')} aria-pressed={mode === 'pick'} disabled={draft.polygon.length < 3} className={`rounded-[8px] px-1 py-1.5 text-xs font-semibold ${mode === 'pick' ? 'bg-[#4C9AFF] text-[#0b0f10]' : 'text-muted'} disabled:opacity-40`} data-testid="nogo-mode-point">📍 {t('staff.noGo.modePoint')}</button>
                  <button type="button" onClick={() => setMode(mode === 'drop' ? 'none' : 'drop')} aria-pressed={mode === 'drop'} disabled={draft.polygon.length < 3} className={`rounded-[8px] px-1 py-1.5 text-xs font-semibold ${mode === 'drop' ? 'bg-[#FFC83D] text-[#0b0f10]' : 'text-muted'} disabled:opacity-40`} data-testid="nogo-mode-drop">🏁 {t('staff.noGo.modeDrop')}</button>
                </div>
              )}
              {/* The tools of the tool that is on, right under its button (2026-11-26). */}
              {cornersOn && <div className="text-xs text-muted">{t('staff.fixed.points', { n: draft.polygon.length })}</div>}
              {cornersOn && <div className="flex gap-2">
                <button type="button" className="btn-ghost !min-h-[40px] flex-1 !py-2 text-sm" disabled={!draft.polygon.length} onClick={() => { lastChange.current = 0; setPoly(draft.polygon.slice(0, -1)); }}>{t('staff.fixed.undo')}</button>
                <button type="button" className="btn-ghost !min-h-[40px] !py-2 text-sm" disabled={!draft.polygon.length} onClick={() => { lastChange.current = 0; setPoly([]); }}>{t('staff.fixed.clear')}</button>
              </div>}
              {hasPoints(draft.kind) && (['pick', 'drop'] as const).filter((which) => which === mode).map((which) => {
                const list = which === 'pick' ? draft.points : draft.dropPoints;
                const key = which === 'pick' ? 'points' : 'dropPoints';
                const col = which === 'pick' ? 'text-[#4C9AFF]' : 'text-[#FFC83D]';
                return (
                  <div key={which} className="space-y-1.5" data-testid={which === 'pick' ? 'nogo-points' : 'nogo-drop-points'}>
                    <div className={`text-xs font-semibold ${col}`}>{which === 'pick' ? `📍 ${t('staff.noGo.modePoint')}` : `🏁 ${t('staff.noGo.modeDrop')}`}</div>
                    {list.length === 0 && which === 'pick' && <div className="text-xs text-muted">{t('staff.noGo.noPickup')}</div>}
                    {list.map((p, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <span className={`w-5 shrink-0 text-center text-xs font-semibold ${col}`}>{i + 1}</span>
                        <input className="field !min-h-[36px] flex-1 !py-1 text-sm" value={p.name} placeholder={t(which === 'pick' ? 'staff.noGo.pointName' : 'staff.noGo.dropName')} data-testid={which === 'pick' ? 'nogo-point-name' : 'nogo-drop-name'}
                          onChange={(e) => setDraft({ ...draft, [key]: list.map((q, j) => (j === i ? { ...q, name: e.target.value } : q)) })} />
                        {/* Deleting a point asks first (operator 2026-11-24). */}
                        <button type="button" aria-label={t('staff.fixed.delete')} className="px-2 text-danger"
                          onClick={() => { if (window.confirm(t('staff.noGo.deletePoint', { name: p.name || `${i + 1}` }))) setDraft({ ...draft, [key]: list.filter((_, j) => j !== i) }); }}>✕</button>
                      </div>
                    ))}
                  </div>
                );
              })}
              {draft.kind === 'STAND' && (
                <div className="space-y-1.5" data-testid="stand-airport">
                  <div className="text-sm">{t('staff.noGo.standAirport')}</div>
                  {/* Any pickup territory («Точки подачи»: an airport, a port, a hotel …), 2026-11-25. */}
                  {territories.length === 0 ? <p className="text-xs text-warn">{t('staff.noGo.noTerritories')}</p> : (
                    <select className="field !min-h-[40px] !py-1.5 text-sm" value={standSource(draft)?.id ?? ''} data-testid="stand-territory"
                      onChange={(e) => { const z = territories.find((x) => x.id === e.target.value); setDraft({ ...draft, forZoneId: z?.id ?? null, airport: z?.airport ?? null }); }}>
                      <option value="">—</option>
                      {territories.map((z) => <option key={z.id} value={z.id}>{z.airport ? '✈ ' : ''}{z.name}</option>)}
                    </select>
                  )}
                  <p className="text-xs text-muted">{t('staff.noGo.standTerritoryHint')}</p>
                </div>
              )}
              <Switch checked={draft.active} onChange={(on) => setDraft({ ...draft, active: on })} label={draft.kind === 'POINT' ? t('staff.noGo.territoryOn', { name: draft.name || '—' }) : t(draft.kind === 'STAND' ? 'staff.noGo.standOn' : 'staff.fixed.active')} testid="nogo-active"
                confirmOn={t('staff.confirm.on', { name: draft.name || '—' })} confirmOff={t('staff.confirm.off', { name: draft.name || '—' })} />
              <div className="flex gap-2">
                <button type="button" className="btn-ghost !min-h-[44px] !py-2 text-sm" onClick={() => { if (dirty && !window.confirm(t('staff.zoneMap.discard'))) return; setDraft(null); }}>{t('staff.fixed.cancel')}</button>
                <button type="button" className="btn-primary !min-h-[44px] flex-1 !py-2 text-sm" disabled={busy} onClick={save} data-testid="nogo-save">{t('staff.fixed.save')}</button>
              </div>
            </div>
          )}
          {msg && <p className="text-sm text-muted" data-testid="nogo-msg">{msg}</p>}

          {zones.length === 0 && !draft && <p className="text-sm text-muted">{t(kind === 'POINT' ? 'staff.noGo.emptyPoint' : kind === 'STAND' ? 'staff.noGo.emptyStand' : 'staff.noGo.empty')}</p>}
          {kind === 'NOGO' ? noGoGroups(zones).map(([g, list]) => {
            const open = openGroups[g] ?? list.some((z) => z.active || z.id === draft?.id);
            const on = list.filter((z) => z.active).length;
            return (
              <div key={g} data-testid={`nogo-group-${g}`}>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setOpenGroups({ ...openGroups, [g]: !open })} aria-expanded={open}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-[10px] px-1 py-2 text-start font-bold">
                    <span className={`inline-block w-4 shrink-0 text-muted transition-transform ${open ? 'rotate-90' : ''}`}>›</span>
                    <span className="min-w-0 flex-1 truncate">{t(`staff.noGo.group_${g}` as 'staff.noGo.group_other')}</span>
                    <span className="shrink-0 text-xs font-normal text-muted">{t('staff.noGo.groupCount', { n: list.length, on })}</span>
                  </button>
                  {/* Whole group on / off (2026-11-30). */}
                  {on < list.length && <button type="button" disabled={busy} onClick={() => void toggleGroup(g, list, true)} className="shrink-0 text-xs font-semibold text-accent" data-testid={`nogo-group-on-${g}`}>{t('staff.noGo.groupOn')}</button>}
                  {on > 0 && <button type="button" disabled={busy} onClick={() => void toggleGroup(g, list, false)} className="shrink-0 text-xs text-muted" data-testid={`nogo-group-off-${g}`}>{t('staff.noGo.groupOff')}</button>}
                </div>
                {open && <div className="space-y-3">{list.map(zoneRow)}</div>}
              </div>
            );
          }) : zones.map(zoneRow)}
        </div>
      </div>
    </div>
  );
}
