// 來回對打、會跑的 1 元：手機直向截圖。用法：node tools/shoot-rally.mjs <輸出資料夾> [網址] [rally|coin]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [out, base = 'http://localhost:5330/', what = 'rally'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
const errors = [];
page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.catches, null, { timeout: 90000 });
// 一格一格往前到條件成立，再停住拍
const until = (cond, sec, each = '') => page.evaluate(([src, max, e]) => {
  const g = window.__game, s = g.shift, C = s.react.mayhem.catches, f = new Function('g', 's', 'C', 'q', `return (${src});`), each = new Function('g', 's', 'C', 'q', e);
  const hold = (v) => { s.timeScale = v ? 0 : 1; s.react.mayhem.fx.frozen = v; };
  hold(false); let ok = false;
  for (let t = 0; t < max && !ok; t += 1 / 60) { each(g, s, C, window.__q); g.advance(1 / 60, 1 / 60); ok = !!f(g, s, C, window.__q); }
  hold(true); return ok;
}, [cond, sec, each]);
const shot = async (id, cond, sec, each) => { if (!(await until(cond, sec, each))) errors.push('等不到 ' + id); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${id}.png` }); };
await page.evaluate((what) => {
  const g = window.__game, s = g.shift, P = g.player; g.advance(1); P.guide = () => {};
  if (what === 'coin') { s.coinRuns = true; s.debugAudit(); return; }
  s.debugArch('uncle', {}); for (let i = 0; i < 60 && !s.svc?.arrived; i++) g.advance(0.5);
  P.pos.set(0, 0, 1.05); g.advance(0.3);
  const C = s.react.mayhem.catches; C.force = true; s.debugThrow('stamp');
  for (let i = 0; i < 60 && !C.seq; i++) g.advance(1 / 60, 1 / 60);
  window.__q = C.seq;
}, what);
if (what === 'rally') {
  const press = "if (document.querySelector('#tThrow span').textContent === '接！') g.player.onAction('throw');";
  await shot('rally-1-cue', "document.querySelector('#tThrow span').textContent === '接！' && q.stage === 'thrown'", 5);
  await shot('rally-2-return', "q.rally === 1 && q.back && q.back.mesh.position.distanceTo(g.camera.position) > 0.8", 2, press);
  await shot('rally-3-again', "q.rally >= 2 && q.stage === 'windup' && q.t > 0.15", 6, press);
  await shot('rally-4-down', "g.ledger.timeline.some((e) => /不敵倒地/.test(e.text)) && (window.__n = (window.__n ?? 0) + 1) > 15", 9, press + ' if (q.rally >= 3) C.force = false;');
} else {
  // 站到離它幾步的地方看著它
  const look = 'const c = s.coin?.mesh.position; if (c) { const P = g.player, dx = c.x - P.pos.x, dz = c.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(c.y - 1.62, Math.hypot(dx, dz)); }';
  await page.evaluate(() => { const g = window.__game, c = g.shift.coin.mesh.position; g.player.pos.set(c.x, 0, c.z + 2); });
  await shot('coin-1-run', 's.coin.run.t > 0.7 && s.coin.run.rest <= 0', 4, look);
  await until('s.coin.run.t > 32', 40);
  await page.evaluate(() => { const g = window.__game, c = g.shift.coin.mesh.position; const f = [[0, 1.4], [1.4, 0], [-1.4, 0], [0, -1.4]].find(([x, z]) => c.z + z < -1 && !g.branch.colliders.some((b) => c.x + x > b.minX - 0.4 && c.x + x < b.maxX + 0.4 && c.z + z > b.minZ - 0.4 && c.z + z < b.maxZ + 0.4)) ?? [0, 1.4]; g.player.pos.set(c.x + f[0], 0, c.z + f[1]); });
  await shot('coin-2-tired', 's.coin.run.t > 32.5 && s.coin.run.rest > 0 && s.coin.run.rest < 0.4', 7, look);
}
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('OK → ' + out);
