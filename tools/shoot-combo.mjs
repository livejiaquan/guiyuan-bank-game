// 三條線接在一起的手機直向截圖：搶匪看到你拿槍、羊被打到暴衝、對打中的「接！」、日報同時有收屍和荒唐事件。
// 用法：node tools/shoot-combo.mjs <輸出資料夾> [網址]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [out, base = 'http://localhost:5173/'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
async function open(ev) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.goto(base + `?shot=play&absurd=${ev}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.absurd && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 90000 });
  await page.evaluate(() => {
    const g = window.__game, s = g.shift, P = g.player; P.guide = () => {}; s.introT = 0; s.errandCd = 1e9; s.police.patrols = []; g.advance(0.5);
    const V = P.pos.constructor;
    window.T = { g, s, P, V, W: s.react.mayhem.weapons, C: s.react.mayhem.catches, E: (n) => s.absurd.find(n),
      look(q) { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.hypot(dx, dz)); },
      until(f, sec, step = 1 / 20) { for (let t = 0; t < sec; t += step) { if (f()) return true; g.advance(step, step); } return !!f(); },
      hold() { s.timeScale = 0; s.react.mayhem.fx.frozen = true; } };
  });
  return page;
}
const snap = async (page, id, ok) => { if (!ok) errors.push('等不到 ' + id); await page.waitForTimeout(350); await page.screenshot({ path: `${out}/${id}.png` }); await page.context().close(); };
await Promise.all([
  (async () => {
    const page = await open('robber');
    const ok = await page.evaluate(() => { const { P, W, E, V, s } = T; T.until(() => E('robber')?.shouted, 30); const c = E('robber').c; P.pos.set(c.pos.x * 0.6, 0, c.pos.z + 2.4); W.debug('equip', 'pistol'); let said = false; const say = s.voice.say.bind(s.voice); s.voice.say = (o) => { if (/也是來搶/.test(o.text ?? '')) said = true; else if (said) return null; return say(o); };
      const ok = T.until(() => { T.look(c.person.getHeadPosition(new V()).setY(1.45)); return said; }, 8); for (let i = 0; i < 8; i++) { T.g.advance(0.05, 0.05); T.look(c.person.getHeadPosition(new V()).setY(1.45)); } T.g.advance(0.01, 0.01); T.hold(); return ok; });
    await snap(page, 'mobile-60-robber-too', ok);
  })(),
  (async () => {
    const page = await open('goat');
    const ok = await page.evaluate(() => { const { P, W, E } = T; T.until(() => E('goat')?.c.state === 'waiting', 60); T.until(() => false, 2); const e = E('goat'); W.debug('equip', 'pistol'); P.pos.set(0.4, 0, -4.2);
      for (let i = 0; i < 6 && e.gs !== 'rampage'; i++) { const at = e.thing().at.clone(); P.pos.set(at.x + 0.8, 0, at.z + 1.6); T.look(at); T.g.advance(0.05, 0.05); T.look(e.thing().at); W.debug('ready'); P.onAction('throw'); T.g.advance(0.05, 0.05); }
      let n = 0, hit = null; // 頂到人、人飛在半空中的那一刻，從側面三公尺看
      const ok = T.until(() => { if (!hit && e.flying.length) hit = e.flying[0]; return hit && ++n > 14; }, 25, 1 / 60); if (ok) { const a = e.gp, b = hit.p.group.position, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, col = T.g.branch.colliders; let best = null; for (let i = 0; i < 16; i++) { const x = mx + Math.sin(i / 8 * Math.PI) * 3, z = mz + Math.cos(i / 8 * Math.PI) * 3; if (Math.abs(x) > 8 || z > -1.3 || z < -13 || col.some((q) => x > q.minX - 0.3 && x < q.maxX + 0.3 && z > q.minZ - 0.3 && z < q.maxZ + 0.3)) continue; const dx = b.x - a.x, dz = b.z - a.z, side = Math.abs((x - mx) * dz - (z - mz) * dx) / (Math.hypot(dx, dz) * 3 || 1); const near = Math.min(9, ...T.s.crowd.list.filter((c) => c.person !== hit.p).map((c) => Math.hypot(c.pos.x - x, c.pos.z - z))); const v = side + Math.min(near, 1.5); if (!best || v > best.v) best = { v, x, z }; } P.pos.set(best.x, 0, best.z); T.look({ x: mx, y: 0.8, z: mz }); } T.g.advance(0.01, 0.01); T.hold(); return ok; });
    await snap(page, 'mobile-61-goat-loose', ok);
  })(),
  (async () => {
    const page = await open('none');
    const ok = await page.evaluate(() => { const { P, W, C, s, g } = T; s.debugArch('uncle', { who: '開計程車的大哥' }); T.until(() => s.svc?.arrived, 20); P.pos.set(0, 0, 1.05); g.advance(0.3); C.force = true; s.debugThrow('stamp'); T.until(() => C.seq?.stage === 'hold', 3, 1 / 60); W.debug('equip', 'pistol'); W.debug('ready');
      const cue = () => document.querySelector('#tThrow span').textContent === '接！'; const ok = T.until(() => { if (cue() && C.seq.stage === 'thrown') { if (C.seq.rally >= 1) return true; P.onAction('throw'); } return false; }, 8, 1 / 60); T.hold(); return ok; });
    await snap(page, 'mobile-62-rally-catch', ok);
  })(),
  (async () => {
    const page = await open('goat');
    const ok = await page.evaluate(() => { const { P, W, E, s, g, V } = T, A = W.after; T.until(() => E('goat')?.c.state === 'waiting', 60); const c = E('goat').c; P.pos.set(c.pos.x + 0.8, 0, c.pos.z + 0.8);
      for (let i = 0; i < 6 && !c.dead; i++) { T.look(c.person.getHeadPosition(new V())); W.debug('equip', 'pistol'); g.advance(0.03, 0.03); T.look(c.person.getHeadPosition(new V())); W.debug('ready'); P.onAction('throw'); g.advance(0.05, 0.05); }
      W.debug('equip', null); P.pos.set(0, 0, 1.05); g.advance(3, 0.05); A.callGuard(true); const done = T.until(() => { A.cops.state = 'idle'; return !A.corpses.length && !A.job && !E('goat'); }, 150); const kept = A.count.kept; s.endNow('normal'); return c.dead && done && kept > 0; });
    await page.waitForFunction(() => window.__game.state() === 'ending', null, { timeout: 15000 }).catch(() => errors.push('沒到結局'));
    await page.waitForTimeout(2500);
    console.log((await page.evaluate(() => document.getElementById('app').innerText)).replace(/\n+/g, '｜').slice(0, 900));
    await snap(page, 'mobile-63-report', ok);
  })(),
]);
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('OK → ' + out);
