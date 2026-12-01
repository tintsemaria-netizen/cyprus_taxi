import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 466, height: 800 }, deviceScaleFactor: 2 });
for (const f of ['d-b8']) { await p.goto(`file:///tmp/notif/${f}.html`); await p.screenshot({ path: `/tmp/shots/notif-${f}.png`, fullPage: true }); }
await b.close();
