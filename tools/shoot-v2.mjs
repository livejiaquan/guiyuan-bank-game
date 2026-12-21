// v0.2 截圖：衝刺哥、鐵捲門、抓帳、結局。node tools/shoot-v2.mjs <outDir>
import { chromium } from 'playwright-core';
const out = process.argv[2] ?? 'shots';
const base = process.argv[3] ?? 'http://localhost:5173/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const views = {
  desktop: { viewport: { width: 1100, height: 660 }, deviceScaleFactor: 1.75 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [name, opt] of Object.entries(views)) {
  const ctx = await browser.newContext(opt);
  const page = await ctx.newPage();
  const logs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) logs.push('pageerror: ' + e.message); });
  const snap = (id) => page.screenshot({ path: `${out}/${name}-${id}.png` });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const adv = (sec) => ev((s2) => window.__game.advance(s2), sec);
  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await wait(3000); await adv(1);
  // 衝刺哥：直接跳到 15:27
  await ev(() => { const g = window.__game, s = g.shift; s.minutes = 15 * 60 + 27.3; });
  await adv(2);
  // 站到鐵捲門開關旁，看向大門
  const lookGate = () => ev(() => { const g = window.__game, P = g.player; P.pos.set(4.6, 0, 0.85); const t = { x: 0, y: 1.0, z: -14 }; const dx = t.x - P.pos.x, dz = t.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(t.y - 1.62, Math.hypot(dx, dz)); });
  for (let i = 0; i < 80; i++) { const z = await ev(() => window.__game.shift.rusher?.pos.z ?? -99); if (z > -18.6) break; await adv(0.2); }
  const zoom = (f) => ev((f2) => { const c = window.__game.camera; c.userData.fovOverride = f2 ?? undefined; if (f2) { c.fov = f2; c.updateProjectionMatrix(); } }, f);
  await lookGate(); await zoom(28); await adv(0.1); await wait(400);
  await snap('rusher');
  await zoom(null);
  // 拉鐵門：等他跑到門口前 3 公尺左右
  for (let i = 0; i < 60; i++) { const z = await ev(() => window.__game.shift.rusher?.pos.z ?? -99); if (z > -17.3) break; await adv(0.05); }
  await ev(() => { const g = window.__game, P = g.player, sw = g.branch.interact.find((m) => m.userData.interact.id === 'gate_switch'); const t = sw.getWorldPosition(sw.position.clone()); P.pos.set(7.2, 0, 1.5); const dx = t.x - P.pos.x, dz = t.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(t.y - 1.62, Math.hypot(dx, dz)); });
  await adv(0.1);
  console.log('hover before gate:', await ev(() => window.__game.shift.hover?.id));
  await ev(() => window.__game.player.onAction('use'));
  await lookGate();
  for (let i = 0; i < 80; i++) { const f = await ev(() => window.__game.shift.rusher?.flattened); if (f) { console.log('flattened at', i); break; } await adv(0.05); }
  await zoom(28); await adv(0.6); await wait(900);
  await snap('flatten');
  await zoom(null);
  // 抓帳
  await adv(3); await wait(1500);
  await ev(() => { const g = window.__game, s = g.shift; if (s.phase !== 'audit') s.debugAudit(); });
  await adv(1); await wait(3200); await adv(7); await wait(300);
  await ev(() => { const g = window.__game, s = g.shift, P = g.player; s.coin.mesh.position.set(-3.25, 0.012, 1.55); s.coin.spot = { pos: [-3.25, 0.012, 1.55], where: '珮珮姐椅子底下' }; const c = s.coin.mesh.position; P.pos.set(-2.2, 0, 2.6); const dx = c.x - P.pos.x, dz = c.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(c.y - 1.62, Math.hypot(dx, dz)) + 0.28; });
  await adv(0.3); await wait(500);
  await snap('audit');
  // 撿到硬幣 → 結局
  await ev(() => { const g = window.__game, s = g.shift, P = g.player; const c = s.coin.mesh.position; P.pitch -= 0.25; g.advance(0.05); });
  await ev(() => window.__game.player.onAction('use'));
  await adv(0.5); await wait(4500); await adv(0.5); await wait(800);
  await snap('ending');
  console.log(name, logs.length ? logs.join('\n') : 'no errors');
  await ctx.close();
}
await browser.close();
