import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true, colorScheme: 'dark' });
await c.addInitScript(() => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} });
const p = await c.newPage();
await p.goto('http://localhost:3000/driver/login');
await p.evaluate(async () => fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) }));
await p.goto('http://localhost:3000/driver');
await p.waitForTimeout(3000);
await p.screenshot({ path: '/tmp/shots/79-driver.png' }); await p.locator('[data-testid="prebook-fab"]').first().click({ timeout: 10000 }).catch(async()=>{ await p.getByRole('button',{name:/меню|menu/i}).first().click().catch(()=>{}); await p.locator('[data-testid="drawer-prebook"]').click(); });
await p.waitForTimeout(3000);
for (const tab of ['Свободные', 'Принятые']) {
  await p.getByRole('tab', { name: new RegExp(tab) }).click().catch(()=>{});
  await p.waitForTimeout(1500);
  console.log(tab, 'pair cards:', await p.locator('[data-testid="pair-card"]').count(), 'view buttons:', await p.getByRole('button', { name: 'Посмотреть' }).count());
  await p.screenshot({ path: `/tmp/shots/80-${tab}.png` });
}
const card = p.locator('[data-testid="pair-card"]').first();
if (await card.count()) { await card.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/shots/81-pair-card.png' }); await card.click(); await p.waitForTimeout(2500); console.log('opened detail:', await p.locator('[data-testid="pair-stops"]').count()); }
await b.close();
