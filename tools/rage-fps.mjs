// 三個人衝進櫃檯圍著你時的每秒畫格數，跟同一個視角平常的樣子對照（各量 6 秒，手機直式）。
// CHROME=<用內顯的瀏覽器> node tools/rage-fps.mjs [baseUrl]    數字只能拿來跟同一台、同一次的「平常」比。
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://127.0.0.1:5391/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
await page.goto(base + '?shot=play&absurd=none&greet=off', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.rage, null, { timeout: 60000 });
await page.waitForTimeout(3000);
console.log(JSON.stringify(await page.evaluate(async () => {
  const g = window.__game, s = g.shift, R = s.react.rage, P = g.player; P.enabled = true;
  const measure = (sec) => new Promise((res) => { const f = []; let t0, last; const tick = (t) => { t0 ??= t; if (last) f.push(t - last); last = t; if (t - t0 < sec * 1000) requestAnimationFrame(tick); else { f.sort((a, b) => a - b); res({ fps: +(1000 / (f.reduce((a, b) => a + b, 0) / f.length)).toFixed(0), 最慢5趴: +(1000 / f[Math.floor(f.length * 0.95)]).toFixed(0) }); } }; requestAnimationFrame(tick); });
  const at = (x) => { P.pos.set(0, 0, 1.6); P.yaw = x; P.pitch = -0.1; };
  at(Math.PI); await new Promise((r) => setTimeout(r, 500)); const calm = await measure(6);
  R.only = 'bomb'; for (const c of s.crowd.list.filter((o) => R.can(o)).slice(0, 3)) { R.add(c, 2); c.rage.lvl = 3; c.rage.next = 0.2; c.rage.vault = false; }
  for (let i = 0; i < 40 && R.list.filter((r) => r.close).length < 3; i++) await new Promise((r) => setTimeout(r, 500));
  const near = R.list.filter((r) => r.close).length, mob = await measure(6); return { 平常: calm, 圍攻: mob, 圍著的人: near };
}))); await browser.close();
