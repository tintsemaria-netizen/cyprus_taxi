import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
for (const f of ['a1', 'a2', 'b', 'c']) { await p.goto('file:///tmp/mock/' + f + '.html'); await p.screenshot({ path: `/tmp/shots/390-login-${f}.png` }); }
await b.close();
