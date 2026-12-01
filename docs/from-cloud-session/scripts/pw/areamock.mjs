import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 760, height: 620 }, deviceScaleFactor: 2 });
const poly = 'M120,40 C80,120 90,260 130,330 C160,390 200,440 230,520 L290,520 C300,440 300,360 280,260 C270,180 240,120 300,60 C320,40 330,30 330,20 Z';
const panel = (title, w, op, fill) => `<div style="display:inline-block;margin:0 10px;vertical-align:top">
 <div style="color:#ddd;font:600 15px system-ui;margin:6px 0">${title}</div>
 <svg width="350" height="540" style="background:#1d2c4d;border-radius:12px">
  <path d="M0,300 L350,250" stroke="#304a7d" stroke-width="10"/><path d="M60,0 L110,540" stroke="#2c3e66" stroke-width="6"/>
  <rect x="0" y="0" width="70" height="540" fill="#283d6a"/>
  <path d="${poly}" fill="#4C9AFF" fill-opacity="${fill}" stroke="#4C9AFF" stroke-opacity="${op}" stroke-width="${w}" stroke-linejoin="round"/>
  <g transform="translate(200,260)"><circle r="14" fill="#C8FF46"/></g>
  <rect x="140" y="285" width="130" height="24" rx="12" fill="#4C9AFF"/><text x="205" y="302" fill="#0b0f10" font="600 12px system-ui" text-anchor="middle" style="font:600 12px system-ui">New port Limassol</text>
 </svg></div>`;
await p.setContent(`<body style="margin:0;background:#111;padding:10px">${panel('Было: линия 4,5 px, заливка 16 %', 4.5, 0.95, 0.16)}${panel('Стало: линия 2,5 px, заливка 7 %', 2.5, 0.8, 0.07)}</body>`);
await p.screenshot({ path: '/tmp/shots/area-compare.png' });
await b.close();
