// 打完招呼馬上拿起單子、證件：自己講的那句不能蓋到它們，也不能蓋到客人的臉（要跟照片比）。四種螢幕，約 20 秒。
// CHROME=… node tools/cover-test.mjs [網址] [--shots=資料夾]
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2), base = argv.find((a) => !a.startsWith('--')) ?? 'http://localhost:5173/', D = argv.find((a) => a.startsWith('--shots='))?.slice(8); let bad = 0;
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', ...(process.env.CHROME ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])] });
await Promise.all([['pc', 1280, 720, false], ['ph', 390, 844, true], ['sm', 360, 640, true], ['ls', 844, 390, true]].map(async ([n, width, height, touch]) => {
  const p = await (await b.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch })).newPage(); p.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) { bad++; console.log(`✗ ${n} 頁面錯誤　${e.message}`); } });
  await p.goto(`${base}?shot=play&quality=low&absurd=none&rage=off`, { waitUntil: 'load' }); await p.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.greet, null, { timeout: 60000 });
  await p.evaluate(() => { const s = window.__game.shift; s.s.served = 3; window.__game.player.pos.set(0, 0, 1.05); s.debugArch('office'); }); await p.waitForFunction(() => window.__game.shift.react.greet.ui?.open, null, { timeout: 20000 }); await p.waitForTimeout(300);
  await p.evaluate(() => { const s = window.__game.shift; s.react.greet.pick(1); });
  await p.waitForFunction(() => window.__game.shift.director.cur?.own, null, { timeout: 8000 }); await p.evaluate(() => { const s = window.__game.shift; s.deck.paper.hold(s, s.svc); }); await p.waitForTimeout(700);
  const r = await p.evaluate(() => { const g = window.__game, s = g.shift, q = document.querySelector('#sceneSay .talk')?.getBoundingClientRect(); if (!s.look || !q) return { 沒有: s.look ? '泡泡' : '單子' };
    const h = s.svc.customer.person.getHeadPosition(new g.player.pos.constructor()), up = h.clone().setY(h.y + 0.15).project(g.camera), dn = h.clone().setY(h.y - 0.12).project(g.camera), Y = (v) => (0.5 - v.y / 2) * innerHeight, X = (0.5 + up.x / 2) * innerWidth, k = (Y(dn) - Y(up)) / 2, face = { x: X - k * 0.8, y: Y(up), w: k * 1.6, h: k * 2 };
    const on = (r, m) => Math.min(r.x + r.w, q.right) - Math.max(r.x, q.left) > m && Math.min(r.y + r.h, q.bottom) - Math.max(r.y, q.top) > m; return { 話: [q.x, q.y, q.width, q.height].map(Math.round), 蓋到單子: s.look.rects.filter((r) => on(r, 2)).length, 蓋到臉: on(face, 4), 在畫面裡: q.x >= 0 && q.right <= innerWidth && q.y >= 0 && q.bottom <= innerHeight }; });
  const ok = !r.沒有 && !r.蓋到單子 && !r.蓋到臉 && r.在畫面裡; if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${width}×${height}　${JSON.stringify(r)}`); if (D) await p.screenshot({ path: `${D}/cover-${n}.png` });
}));
await b.close(); console.log(bad ? `${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
