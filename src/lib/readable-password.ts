import { randomInt } from 'node:crypto';

// Temporary passwords are read off a screen and typed by hand, so they use an alphabet without
// look-alike characters (no 0/O, 1/l/I) and are grouped for readability: e.g. "K7mP-x3Qa-9vHt".
// 12 random symbols from 54 ≈ 69 bits of entropy.
const READABLE = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export function readablePassword(): string {
  const groups: string[] = [];
  for (let g = 0; g < 3; g++) {
    let s = '';
    for (let i = 0; i < 4; i++) s += READABLE[randomInt(READABLE.length)];
    groups.push(s);
  }
  return groups.join('-');
}
