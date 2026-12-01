import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', `--proxy-server=${process.env.HTTPS_PROXY || ''}`, '--ignore-certificate-errors'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, geolocation: { latitude: 34.6713, longitude: 33.0423 }, permissions: ['geolocation'], ignoreHTTPSErrors: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); localStorage.setItem('ily-install-dismissed-passenger', '1'); } catch {} });
const p = await c.newPage();
await p.goto('https://cyprustaxi.ackedberryes.store/', { timeout: 60000 }); await p.waitForTimeout(7000);
await p.locator('[data-testid="schedule-chip"]').click(); await p.waitForTimeout(1500);
await p.getByPlaceholder('Пункт назначения').first().click(); await p.waitForTimeout(1500);
await p.getByRole('option').nth(1).click(); await p.waitForTimeout(6000);
await p.getByRole('button', { name: /Свернуть/ }).first().click(); await p.waitForTimeout(2500);
console.log('route box visible:', await p.locator('[data-route-box]').first().isVisible(), 'heading visible:', await p.getByRole('heading', { name: /Запланировать/ }).isVisible().catch(() => false));
await p.screenshot({ path: '/tmp/shots/live-col.png' });
await b.close();
