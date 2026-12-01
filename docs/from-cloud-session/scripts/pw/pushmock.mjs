import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 390, height: 300 }, deviceScaleFactor: 2 });
await p.setContent(`<body style="margin:0;background:#1b1b1f;font-family:Roboto,Arial,sans-serif;padding:16px">
<div style="color:#bbb;font-size:12px;margin-bottom:10px">Так пуш выглядит на Android (макет; текст — из приложения)</div>
<div style="background:#2b2d31;border-radius:22px;padding:14px 16px;color:#eee">
 <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#aaa"><span style="width:18px;height:18px;border-radius:50%;background:#C8FF46;display:inline-block"></span>IL-Y · сейчас</div>
 <div style="margin-top:8px;font-size:15px;font-weight:600">Клиент изменил адрес высадки</div>
 <div style="margin-top:3px;font-size:14px;color:#ccc">Новая цена: 69,64 €–88,64 €.</div>
</div></body>`);
await p.screenshot({ path: '/tmp/shots/D7-push.png' });
await b.close();
