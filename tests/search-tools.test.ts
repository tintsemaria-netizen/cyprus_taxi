import { describe, it, expect } from 'vitest';
import { toolsFor, SEARCH_TOOLS } from '@/components/staff/searchTools';
import ru from '@/i18n/messages/ru/staff';
import en from '@/i18n/messages/en/staff';

// Tools in the staff search (2026-11-29): no tools for the fleet owner; owner-only tools for the superadmin.
const get = (o: unknown, k: string) => k.split('.').slice(1).reduce<unknown>((a, p) => (a as Record<string, unknown> | undefined)?.[p], o);
describe('search tools', () => {
  it('fleet owner gets none, dispatcher only his, superadmin gets the owner tools', () => {
    expect(toolsFor('FLEET_OWNER', false)).toEqual([]);
    expect(toolsFor('DRIVER', false)).toEqual([]);
    expect(toolsFor('DISPATCHER', false).every((x) => x.roles.includes('DISPATCHER') && !x.owner)).toBe(true);
    expect(toolsFor('ADMIN', false).some((x) => x.owner)).toBe(false);
    expect(toolsFor('ADMIN', true).some((x) => x.owner)).toBe(true);
  });
  it('every tool text exists in ru and en', () => {
    for (const x of SEARCH_TOOLS) for (const k of [x.label, x.find, x.note].filter(Boolean) as string[]) {
      expect(typeof get(ru, k), `ru ${k}`).toBe('string');
      expect(typeof get(en, k), `en ${k}`).toBe('string');
    }
  });
});
