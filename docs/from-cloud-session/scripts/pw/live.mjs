import { chromium } from 'playwright-core';
import fs from 'fs';
const host = JSON.parse(fs.readFileSync('/tmp/host.json', 'utf8'));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', isMobile: true, hasTouch: true };
const init = () => { try { localStorage.setItem('ily-notify-asked', '1'); } catch {} };

// 1) Elena orders LCA → Limassol Marina with «Попутчик» on.
const ce = await b.newContext({ ...mobile, storageState: '/tmp/pw/passenger.json' });
await ce.addInitScript(init);
await ce.addInitScript(() => { if (!sessionStorage.getItem('done-once')) { sessionStorage.setItem('done-once', '1'); sessionStorage.setItem('il-y-repeat', JSON.stringify({ p: { lat: 34.8751, lng: 33.6249, label: 'Аэропорт Ларнаки (LCA)' }, d: { lat: 34.6706, lng: 33.0413, label: 'Limassol Marina' }, c: 'COMFORT' })); } });
const pe = await ce.newPage();
await pe.goto('http://localhost:3000/');
await pe.waitForTimeout(3500);
if (await pe.locator('#bk-phone').count()) await pe.locator('#bk-phone').fill('+35799111222');
await pe.getByRole('button', { name: 'Заказать поездку' }).click();
await pe.waitForTimeout(2500);
await pe.getByTestId('share-options').locator('label').first().click();
await pe.waitForTimeout(2500);
await pe.getByRole('button', { name: /Заказать Comfort/ }).click();
await pe.waitForTimeout(4000);
await pe.screenshot({ path: '/tmp/shots/10-guest-searching.png' });
console.log('guest url', pe.url());

// 2) Driver Andreas, logged in, on the trip.
const cd = await b.newContext({ ...mobile, geolocation: { latitude: 34.8745, longitude: 33.6262, accuracy: 6 }, permissions: ['geolocation'] });
await cd.addInitScript(init);
const pd = await cd.newPage();
await pd.goto('http://localhost:3000/driver/login');
console.log('login', await pd.evaluate(async () => (await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'andreas', password: process.env.LOCAL_TEST_PASSWORD }) })).status));

// 3) Host passenger Nikos.
const ch = await b.newContext(mobile);
await ch.addInitScript(init);
const ph = await ch.newPage();
await ph.goto(host.hostUrl);
await pd.goto('http://localhost:3000/driver');

await ph.waitForSelector('[data-testid="share-proposal"]', { timeout: 20000 }).catch(() => console.log('no passenger proposal'));
await ph.waitForTimeout(1500);
await ph.screenshot({ path: '/tmp/shots/11-host-proposal.png' });
await pd.waitForSelector('[data-testid="driver-share-proposal"]', { timeout: 20000 }).catch(() => console.log('no driver proposal'));
await pd.waitForTimeout(1000);
await pd.screenshot({ path: '/tmp/shots/12-driver-proposal.png' });

// 4) Both say yes.
await ph.getByRole('button', { name: 'Согласен' }).click();
await pd.getByRole('button', { name: 'Взять попутчика' }).click();
await pe.waitForTimeout(7000);
await ph.waitForTimeout(500);
await pe.screenshot({ path: '/tmp/shots/13-guest-shared.png' });
await ph.screenshot({ path: '/tmp/shots/14-host-shared.png' });
await pd.waitForSelector('[data-testid="co-rider-pill"]', { timeout: 15000 }).catch(() => console.log('no pill'));
await pd.screenshot({ path: '/tmp/shots/15-driver-nav-pill.png' });
await pd.getByTestId('co-rider-pill').click().catch(() => {});
await pd.waitForTimeout(800);
await pd.screenshot({ path: '/tmp/shots/16-driver-co-rider-sheet.png' });
await b.close();
