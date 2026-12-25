// 會跑的 1 元：只在走得到的地方跑、跑一陣子會累、用走的追得到、丟東西打得中。node tools/coin-test.mjs [網址]
import { chromium } from 'playwright-core';
import { fromSrc } from './from-src.mjs';
const base = process.argv[2] ?? 'http://localhost:5330/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${info}`); };
const run = async (mode, seed) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.addInitScript((n) => { let a = n; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, seed);
  await fromSrc(page, base); await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.runCoin, null, { timeout: 90000 });
  const r = await page.evaluate(async (mode) => {
    const nav = await import('/src/scene/nav.js'), pass = { minX: 8.24, maxX: 8.52 };
    const g = window.__game, s = g.shift, P = g.player; g.advance(1); P.guide = () => {};
    s.coinRuns = true; s.debugAudit(); const coin = s.coin, R = coin.run, c = coin.mesh.position, cols = g.branch.colliders;
    P.pos.set(0, 0, 1.05);
    const out = { spots: R.spots.length, inside: 0, out: 0, still: 0, far: 0, throws: 0 }; let still = 0, last = R.pos.clone(), sp = [];
    const aim = () => { const dx = c.x - P.pos.x, dz = c.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(c.y - 1.62, Math.hypot(dx, dz)); };
    for (let i = 0; i < 74 * 30 && s.coin; i++) {
      if (mode !== 'watch') { // 真的用走的（照玩家自動走路的路線和速度），走到搆得到就按
        const to = nav.routeTo(cols, pass, P.pos, R.pos.clone());
        aim(); P.autoTarget = null;
        const dx = to.x - P.pos.x, dz = to.z - P.pos.z, d = Math.hypot(dx, dz) || 1, yaw = P.yaw;
        P.stick = { x: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d, y: (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d };
        const D = Math.hypot(c.x - P.pos.x, c.z - P.pos.z);
        if (mode === 'chase' && D < 2.4) { g.advance(1 / 60, 1 / 60); if (s.hover?.id === 'coin') { P.onAction('use'); P.onAction('useRelease'); } }
        if (mode === 'throw' && D < 3.5 && i % 20 === 0) { out.throws++; P.onAction('throw'); }
      }
      g.advance(1 / 30); if (!s.coin) break;
      const p = R.pos, v = p.distanceTo(last) * 30; last.copy(p); sp.push(v);
      if (cols.some((b) => p.x > b.minX - 0.28 && p.x < b.maxX + 0.28 && p.z > b.minZ - 0.28 && p.z < b.maxZ + 0.28)) out.inside++;
      if (p.x < -8.3 || p.x > 8.3 || p.z < -13.3 || p.z > -1.2) out.out++;
      still = v < 0.05 ? still + 1 / 30 : 0; out.still = Math.max(out.still, still);
    }
    P.stick = { x: 0, y: 0 };
    out.t = +R.t.toFixed(1); out.caught = !s.coin; out.early = Math.max(...sp.slice(0, 600)).toFixed(1); out.late = sp.length > 1000 ? Math.max(...sp.slice(960)).toFixed(1) : null;
    out.log = s.ledger.timeline.filter((e) => /^cash_/.test(e.kind)).slice(-1)[0]?.text; out.left = s.auditT;
    return out;
  }, mode);
  if (mode === 'chase') { await page.waitForFunction(() => window.__game.state() === 'ending', null, { timeout: 9000 }).catch(() => {}); r.view = await page.evaluate(() => window.__game.state()); }
  await page.close();
  return r;
};
const jobs = [['watch', 1], ['watch', 2], ['chase', 1], ['chase', 2], ['throw', 1]];
const res = await Promise.all(jobs.map(([m, n]) => run(m, n)));
jobs.forEach(([m, n], i) => {
  const r = res[i], j = JSON.stringify(r);
  if (m === 'watch') {
    check(`種子 ${n}：沒跑進家具、沒跑出大廳、沒卡住`, r.spots > 8 && !r.inside && !r.out && r.still < 3, j);
    check(`種子 ${n}：累了之後慢到用走的一定追得上`, r.late !== null && +r.late < 1.2 && +r.early > 1.5, `前 20 秒最快 ${r.early}、32 秒後最快 ${r.late} m/s（玩家 2.6）`);
  } else check(`種子 ${n}：從櫃檯用走的${m === 'chase' ? '追到，出現結局' : '過去丟東西打中'}`, r.caught && /長腳/.test(r.log) && (m === 'throw' ? /打/.test(r.log) : r.view === 'ending'), j);
});
check('沒有 JS 錯誤', !errors.length, errors.join('；'));
await browser.close();
console.log(bad ? `${bad} 項沒過` : '全過'); process.exit(bad ? 1 : 0);
