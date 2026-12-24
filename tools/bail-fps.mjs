// 保釋過場每一段的每秒畫格數，跟平常站在櫃檯對照（手機直式、兩倍像素，用真的時間播一次）。
// CHROME=<用內顯的瀏覽器> node tools/bail-fps.mjs [baseUrl]    數字只能拿來跟同一台、同一次的「平常」比。
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://127.0.0.1:5382/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
await page.goto(base + '?shot=play&absurd=none&greet=off', { waitUntil: 'load' });
await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.police.chase, null, { timeout: 60000 });
await page.waitForTimeout(3000);
console.log(JSON.stringify(await page.evaluate(async () => {
  const g = window.__game, s = g.shift, C = s.police.chase, sum = (f) => { f.sort((a, b) => a - b); return { fps: +(1000 / (f.reduce((a, b) => a + b, 0) / f.length)).toFixed(1), 最慢一格ms: Math.round(f.at(-1)), p95ms: Math.round(f[Math.floor(f.length * 0.95)]), draw: g.renderer.info.render.calls, 三角形: g.renderer.info.render.triangles }; };
  const by = {}; let last = 0, stop = false; const info = {};
  const tick = (t) => { const k = s.bail?.shot ?? (C.act ? '押走' : '平常'); if (last) (by[k] ??= []).push(t - last); last = t; info[k] = [g.renderer.info.render.calls, g.renderer.info.render.triangles]; if (!stop) requestAnimationFrame(tick); };
  requestAnimationFrame(tick); await new Promise((r) => setTimeout(r, 5000)); s.police.pursue(2, '量畫格');
  let seen = false; for (let i = 0; i < 900 && !(seen && !s.bail); i++) { seen ||= !!s.bail; await new Promise((r) => setTimeout(r, 100)); } stop = true;
  return Object.fromEntries(Object.entries(by).map(([k, f]) => [k, { ...sum(f), draw: info[k][0], 三角形: info[k][1] }]));
}), null, 1)); await browser.close();
