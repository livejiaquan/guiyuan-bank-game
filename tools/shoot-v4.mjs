// v0.4 截圖：開場提示、辦業務、偽鈔、走出櫃檯外場任務、大廳細節、結局。node tools/shoot-v4.mjs <outDir> [baseUrl]
import { chromium } from 'playwright-core';
const out = process.argv[2] ?? 'shots';
const base = process.argv[3] ?? 'http://localhost:5173/';
const only = process.env.VIEWS?.split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const views = {
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1100, height: 660 }, deviceScaleFactor: 1.75 },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [name, opt] of Object.entries(views)) {
  if (only && !only.includes(name)) continue;
  const ctx = await browser.newContext(opt);
  const page = await ctx.newPage();
  const logs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) logs.push('pageerror: ' + e.message); });
  const snap = (id) => page.screenshot({ path: `${out}/${name}-${id}.png` });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const adv = (sec) => ev((s2) => window.__game.advance(s2), sec);
  const look = (x, y, z) => ev(([x2, y2, z2]) => { const P = window.__game.player; const dx = x2 - P.pos.x, dz = z2 - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(y2 - 1.62, Math.hypot(dx, dz)); }, [x, y, z]);
  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await wait(2500); await adv(1.2); await wait(400);
  await snap('1-start');
  // 第一位客人：叫號、等他走過來
  await ev(() => window.__game.shift.debugCall());
  await adv(1.5); await wait(300);
  await ev(() => window.__game.player.guide(2)); await adv(1.2); await wait(500);
  await snap('2-serve');
  // 偽鈔
  await ev(() => window.__game.shift.debugFake()); await adv(0.3);
  await ev(() => window.__game.player.guide(2)); await adv(1.2); await wait(500);
  await snap('3-fake');
  // 收掉這位，開外場任務：ATM 詐騙
  await ev(() => { const s = window.__game.shift; s.svc && (s.svc.patience = 0.9); });
  await ev(() => { const g = window.__game; g.shift.debugAudit && null; });
  await ev(() => { const s = window.__game.shift; if (s.svc) { s.svc.stepIndex = s.svc.steps.length - 1; } });
  await ev(() => { const s = window.__game.shift; if (s.fakeBill) { s.svc.fake = 'caught'; } });
  // 直接讓這位結束（用 debug：點客人交還）
  await ev(() => { const s = window.__game.shift; s.svc = null; s.hud.task(null); });
  await ev(() => window.__game.shift.debugErrand('atm_scam'));
  await adv(0.5); await wait(300);
  await snap('4-errand-call');
  // 自動走出去（手機點遠處目標的效果）
  await ev(() => { const s = window.__game.shift; s.errand.walkUse = false; window.__game.player.guide(30); });
  let reached = false;
  for (let i = 0; i < 40; i++) {
    await adv(0.5);
    const d = await ev(() => { const g = window.__game, e = g.shift.errandInfo; return e ? Math.hypot(g.player.pos.x - e.x, g.player.pos.z - e.z) : -1; });
    if (d >= 0 && d < 1.8) { reached = true; break; }
  }
  const pos = await ev(() => { const p = window.__game.player.pos; return [p.x.toFixed(2), p.z.toFixed(2)]; });
  console.log(name, 'walked out to ATM:', reached, pos.join(','));
  await adv(0.6); await wait(500);
  await snap('5-errand-lobby');
  // 大廳全景：站在大廳中間看自動化服務區
  await ev(() => { const s = window.__game.shift; window.__game.player.guideT = 0; s.errand && (s.errand.t = 999); });
  await ev(() => { const P = window.__game.player; P.pos.set(-1.5, 0, -6.5); });
  await look(-8.4, 1.3, -9.2); await adv(0.1); await wait(500);
  await snap('6-lobby-atm');
  await ev(() => { const P = window.__game.player; P.pos.set(2.5, 0, -8.5); });
  await look(5.8, 1.1, -3.2); await adv(0.1); await wait(500);
  await snap('7-lobby-desk');
  // 結局
  await ev(() => { const s = window.__game.shift; s.s.score = 3400; s.s.bestCombo = 4; s.s.fakesCaught = 1; s.s.errands = 2; s.debugAudit(); });
  await adv(1); await wait(3200); await adv(7); await wait(300);
  await ev(() => { const g = window.__game, s = g.shift, P = g.player; const c = s.coin.mesh.position; P.pos.set(c.x + 0.6, 0, c.z + 0.9); const dx = c.x - P.pos.x, dz = c.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(c.y - 1.62, Math.hypot(dx, dz)); });
  await adv(0.1);
  await ev(() => window.__game.player.onAction('use'));
  await adv(0.5); await wait(4500); await adv(0.5); await wait(800);
  await snap('8-ending');
  console.log(name, logs.length ? logs.join('\n') : 'no errors');
  await ctx.close();
}
await browser.close();
