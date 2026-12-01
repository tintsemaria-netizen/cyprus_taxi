import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const shoot = async (tag, sched, variant) => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark', geolocation: { latitude: 34.6713, longitude: 33.0423 }, permissions: ['geolocation'] });
  await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); localStorage.setItem('il-y-theme', 'dark'); } catch {} });
  await c.addInitScript((v) => { try { localStorage.setItem('il-y-peek', v); } catch {} }, variant);
  const p = await c.newPage();
  await p.goto('http://localhost:3000/');
  await p.evaluate(async (e) => { await fetch('/api/v1/passenger/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: e, password: process.env.LOCAL_TEST_PASSWORD, name: 'Ilias' }) }); }, `col${Date.now()}${tag}@example.com`);
  await p.reload(); await p.waitForTimeout(6000);
  if (sched) { await p.locator('[data-testid="schedule-chip"]').click(); await p.waitForTimeout(1500); }
  await p.getByPlaceholder('Пункт назначения').first().click(); await p.waitForTimeout(1200);
  await p.getByRole('option').first().click(); await p.waitForTimeout(5000);
  if (sched) { await p.locator('[data-testid="pickup-at"]').fill('09:30').catch(() => {}); await p.waitForTimeout(500); }
  await p.screenshot({ path: `/tmp/shots/col-${tag}-open.png` });
  await p.getByRole('button', { name: /Свернуть/ }).first().click(); await p.waitForTimeout(2000);
  await p.screenshot({ path: `/tmp/shots/col-${tag}-collapsed.png` });
  await c.close();
};
await shoot('v1', true, '1');


await b.close();
