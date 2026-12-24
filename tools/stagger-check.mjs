// 重擊踉蹌的檢查：真的遊戲場景裡，對大廳的客人從 8 個方向打，逐格量身體有沒有退進家具、退多遠、跨幾步、扶東西的手離目標多遠。
// CHROME=<瀏覽器> node tools/stagger-check.mjs [baseUrl]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://127.0.0.1:5391/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 240, height: 320 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(base + '?shot=play&absurd=none', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready, null, { timeout: 60000, polling: 200 });
await page.waitForTimeout(1500);
const rows = await page.evaluate(async () => {
  const g = window.__game, s = g.shift, B = s.react.mayhem.bodies, P = await import('/src/characters/person.js'), T = await import('/node_modules/.vite/deps/three.js').catch(() => null);
  await P.loadActing(); const V = s.camera.position.constructor, cols = s.branch.colliders, out = [];
  const inside = (x, z) => Math.max(...cols.filter((c) => c.minZ > -1e4).map((c) => Math.min(x - c.minX, c.maxX - x, z - c.minZ, c.maxZ - z)));
  const c = s.crowd.list[0], p = P.createPerson({ archetype: 'uncle', seed: 81 }); c.person.group.parent.add(p.group); p.barrier = s.crowd.counter;
  // 每件家具旁邊、走道中間各站一次
  const spots = []; for (let x = -5; x <= 5; x += 1.25) for (let z = -10; z <= -1.2; z += 1.1) if (inside(x, z) < -0.27) spots.push([x, z]);
  const step = Math.max(1, Math.floor(spots.length / 24));
  for (let n = 0; n < spots.length; n += step) for (let k = 0; k < 8; k += 2) {
    const a = (k + (n % 2)) * Math.PI / 4, [x, z] = spots[n], dir = new V(Math.sin(a), 0, Math.cos(a));
    p.group.position.set(x, 0, z); p.group.rotation.y = a + Math.PI; p.setAction('idle'); p._reel = null; p.shift.x = p.shift.z = 0; for (let i = 0; i < 20; i++) p.update(1 / 30, i / 30);
    B.react(p, { zone: 'body', power: 0.88, dir, type: 'stagger', info: {} });
    let far = 0, deep = -9, steps = 0, was = [-1, -1], hand = null, slip = 0; const R = p._reel, run = R?.run;
    for (let i = 0; i < 120 && p._reel; i++) {
      B.update(1 / 30); p.update(1 / 30, i / 30); p.group.updateMatrixWorld(true);
      const h = p._model.hips.getWorldPosition(new V()), m = Math.hypot(h.x - x, h.z - z); far = Math.max(far, m); deep = Math.max(deep, inside(h.x, h.z));
      p._feet.forEach((f, j) => { if (f.u >= 0 && was[j] < 0 && i / 30 < run + 0.1) steps++; was[j] = f.u; });
      if (p._grab?.k > 0.98) { const q = p.getHandPosition(new V(), p._grab.i ? 1 : -1).distanceTo(p._grab.at); hand = Math.min(hand ?? 9, q); }
    }
    out.push({ at: [x.toFixed(1), z.toFixed(1), k].join(), plan: +R.far.toFixed(2), far: +far.toFixed(2), deep: +deep.toFixed(2), steps, hand: hand === null ? '' : +hand.toFixed(2), bump: R.bump });
  }
  p.dispose(); return out;
});
await browser.close();
const free = rows.filter((r) => !r.bump), held = rows.filter((r) => r.hand !== ''), bad = rows.filter((r) => r.deep > -0.05);
const mean = (a, f) => (a.reduce((s, r) => s + f(r), 0) / Math.max(1, a.length)).toFixed(2);
console.log(`打 ${rows.length} 次：沒東西擋的 ${free.length} 次平均退 ${mean(free, (r) => r.far)} 公尺、跨 ${mean(free, (r) => r.steps)} 步；被擋住 ${rows.length - free.length} 次平均退 ${mean(rows.filter((r) => r.bump), (r) => r.far)} 公尺；有東西扶 ${held.length} 次，手離目標平均 ${mean(held, (r) => r.hand)} 公尺`);
if (process.env.DETAIL) console.table(rows);
console.log(bad.length ? `✗ 退進家具 ${bad.length} 次` : '✓ 沒有退進家具（髖部離家具至少 5 公分）'); if (bad.length) console.table(bad.slice(0, 12));
console.log(errors.length ? '✗ JS 錯誤 ' + errors[0] : '✓ 沒有 JS 錯誤'); process.exit(bad.length || errors.length ? 1 : 0);
