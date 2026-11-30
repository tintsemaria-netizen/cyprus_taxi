import { describe, it, expect } from 'vitest';
import { gapKindNow, GPS_GAP_AFTER_MS } from '@/server/trip-gps';
import { gpsRideCounts } from '@/server/admin/reliability';

// Driver GPS on a ride (operator 2026-11-30): what counts as a gap, and what is counted for the driver.
describe('trip GPS gaps', () => {
  const now = 1_000_000;
  it('a fresh fix is fine; location off with the app alive is OFF; nothing at all is SILENT; a tunnel (alive, no fix) is no alarm', () => {
    expect(gapKindNow(now, now - 3000, null)).toBeNull();
    expect(gapKindNow(now, now - GPS_GAP_AFTER_MS - 1, { at: now - 2000, gpsState: 'off' })).toBe('OFF');
    expect(gapKindNow(now, now - 60_000, { at: now - 60_000, gpsState: 'ok' })).toBe('SILENT');
    expect(gapKindNow(now, null, null)).toBe('SILENT');
    expect(gapKindNow(now, now - 30_000, { at: now - 1000, gpsState: 'nofix' })).toBeNull();
  });
  it('counts rides: location off every time, no contact only from three minutes in total', () => {
    const g = (bookingId: string, kind: string, sec: number) => ({ bookingId, driverId: 'd', kind, startedAt: new Date(now - sec * 1000), endedAt: new Date(now) });
    expect(gpsRideCounts([g('a', 'OFF', 12), g('a', 'OFF', 20), g('b', 'SILENT', 100), g('b', 'SILENT', 90), g('c', 'SILENT', 170)], now)).toEqual({ off: 1, silent: 1 });
  });
});
