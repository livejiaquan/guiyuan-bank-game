// 截圖腳本：node tools/shoot.mjs <outDir> [url]
// 用系統 Chromium + SwiftShader（無 GPU 也能跑 WebGL）。
import { chromium } from 'playwright-core';
const out = process.argv[2] ?? 'shots';
const base = process.argv[3] ?? 'http://localhost:5173/';
const exe = process.env.CHROME ?? '/usr/bin/chromium-browser';
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const views = {
  desktop: { viewport: { width: 1100, height: 660 }, deviceScaleFactor: 1.75 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const only = (process.env.SHOTS ?? '').split(',').filter(Boolean);
for (const [name, opt] of Object.entries(views)) {
  const ctx = await browser.newContext(opt);
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  const snap = async (id) => { if (!only.length || only.includes(id)) await page.screenshot({ path: `${out}/${name}-${id}.png` }); };
  const ev = (fn) => page.evaluate(fn);
  const adv = (sec) => page.evaluate((s2) => window.__game.advance(s2), sec);
  await page.goto(base, { waitUntil: 'networkidle' });
  await wait(2500);
  await snap('menu');
  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await wait(3000); await adv(1);
  await ev(() => { const g = window.__game; g.player.yaw = 0; g.player.pitch = -0.1; });
  await adv(0.8); await wait(400);
  await snap('counter');
  await ev(() => window.__game.shift.debugCall());
  await adv(4.5); await wait(400);
  await ev(() => { window.__game.player.pitch = -0.06; });
  await adv(0.6); await wait(400);
  await snap('customer');
  await ev(() => window.__game.shift.debugFantasy());
  await adv(0.7); await wait(400);
  await snap('fantasy');
  await adv(3.0); await wait(400);
  await ev(() => { const g = window.__game; g.player.pos.set(-1.3, 0, 1.0); g.player.yaw = 1.25; g.player.pitch = -0.12; });
  await adv(0.9); await wait(400);
  await snap('coworker');
  await ev(() => { const g = window.__game; g.player.pos.set(0, 0, 1.05); g.player.yaw = 0; g.player.pitch = -0.1; g.shift.debugCall(); });
  await adv(1.5); await wait(400);
  await ev(() => window.__game.shift.debugOverdrive());
  await adv(2.2); await wait(400);
  await ev(() => { window.__game.player.pitch = 0.12; });
  await adv(0.3); await wait(400);
  await snap('money');
  await ev(() => { const g = window.__game; g.player.pos.set(-0.8, 0, 0.9); g.player.yaw = Math.PI - 0.35; g.player.pitch = 0.02; });
  await adv(0.9); await wait(400);
  await snap('back');
  console.log(name, logs.length ? logs.slice(0, 12).join('\n') : 'no console errors');
  await ctx.close();
}
await browser.close();
