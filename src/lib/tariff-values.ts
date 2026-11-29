// Our own tariff settings (admin «Тарифы», 2026-11-29, operator). Client-safe: no database, no env.
// The published Cyprus meter is not here (src/lib/tariff.ts TARIFF_BASE, regulated, read-only).

export interface TariffValues {
  markupPct: number;              // our +% on flag-fall, per km and stop waiting
  xlPct: number;                  // XL vehicle surcharge, %
  lateCancelFeeCents: number;     // no-show / late cancel at the pickup (card only)
  lateCancelAfterPaidMin: number; // …after the free wait plus this many paid minutes
  prebookCancelFeeCents: number;  // pre-booking cancelled late (card only)
  prebookCancelMin: number;       // …less than this many minutes before pickup
  shareDiscountPct: number;       // «Попутчик»: each passenger's discount
  shareNoShowFeeCents: number;    // pre-booked co-rider pair: no-show fee
  commissionPct: number;          // IL-Y commission — not used yet (operator: «пока не знаем»)
}

export const TARIFF_KEYS: (keyof TariffValues)[] = [
  'markupPct', 'xlPct', 'lateCancelFeeCents', 'lateCancelAfterPaidMin', 'prebookCancelFeeCents', 'prebookCancelMin',
  'shareDiscountPct', 'shareNoShowFeeCents', 'commissionPct',
];

/** Allowed range of each value (a typo like 300 % is refused). */
export const TARIFF_LIMITS: Record<keyof TariffValues, [number, number]> = {
  markupPct: [0, 20], xlPct: [0, 100],
  lateCancelFeeCents: [0, 5000], lateCancelAfterPaidMin: [0, 30],
  prebookCancelFeeCents: [0, 5000], prebookCancelMin: [0, 240],
  shareDiscountPct: [0, 60], shareNoShowFeeCents: [0, 5000], commissionPct: [0, 50],
};

/** Check and clean values sent by an admin: whole numbers inside the limits. */
export function parseTariffValues(raw: unknown): { ok: true; values: TariffValues } | { ok: false; field: string } {
  const o = (raw ?? {}) as Record<string, unknown>;
  const out = {} as TariffValues;
  for (const k of TARIFF_KEYS) {
    const v = Number(o[k]);
    const [lo, hi] = TARIFF_LIMITS[k];
    if (!Number.isFinite(v) || !Number.isInteger(v) || v < lo || v > hi) return { ok: false, field: k };
    out[k] = v;
  }
  return { ok: true, values: out };
}

export function tariffDiff(a: TariffValues, b: TariffValues): { key: keyof TariffValues; from: number; to: number }[] {
  return TARIFF_KEYS.filter((k) => a[k] !== b[k]).map((k) => ({ key: k, from: a[k], to: b[k] }));
}
