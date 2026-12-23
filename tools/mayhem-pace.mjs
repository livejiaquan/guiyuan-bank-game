// 量「亂玩多久會被打斷」：從開班開始照固定節奏亂丟，記下警衛／襄理／警察每一階出現在第幾秒、最後是哪個結局。
// 只量、不改任何門檻。node tools/mayhem-pace.mjs [baseUrl=http://localhost:5304/]   RUNS=3  ONLY=light,heavy…  CAP=420
// 一班正常是 594 秒（90 遊戲分鐘 × 6.6）。
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5304/';
const RUNS = +(process.env.RUNS ?? 3), CAP = +(process.env.CAP ?? 420);
// 每一種玩法：丟什麼、丟誰、幾秒丟一次
const POLICIES = {
  light: { kind: 'ticket', who: 'customers', every: 3, note: '號碼牌丟等候的客人（不丟弱勢），每 3 秒' },
  heavy: { kind: 'stamp', who: 'customers', every: 3, note: '印章砸等候的客人（不丟弱勢），每 3 秒' },
  heavySlow: { kind: 'stamp', who: 'customers', every: 10, note: '印章砸等候的客人，每 10 秒' },
  staff: { kind: 'stamp', who: 'staff', every: 4, note: '印章輪流砸警衛和襄理，每 4 秒' },
  things: { kind: 'stamp', who: 'things', every: 2, note: '在大廳砸牆、玻璃、紅龍（彈開會波及旁邊的人），每 2 秒' },
  wall: { kind: 'stamp', who: 'wall', every: 2, note: '站在自己櫃檯往後面的牆砸，不瞄人（走過來念你的襄理會被波及），每 2 秒' },
};
const only = process.env.ONLY?.split(',');
const MARKS = ['guard_warn', 'guard_confiscate', 'boss_out', 'police_visit', 'police_warn', 'police_id', 'police_arrest'];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
for (const [name, pol] of Object.entries(POLICIES)) {
  if (only && !only.includes(name)) continue;
  for (let run = 0; run < RUNS; run++) {
    const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
    await page.goto(base + '?shot=play&quality=low', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__game?.shift, null, { timeout: 90000 });
    await new Promise((r) => setTimeout(r, 1200));
    // 亂丟亂砸那一包是開始上班才載的，等它和碰撞資料都好了再開始丟
    await page.waitForFunction(() => window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000 });
    let t = 0; const first = {}; let ending = null, throws = 0, kinds = {}, hits = 0;
    while (t < CAP && !ending) {
      const r = await page.evaluate(([pol2, beats]) => {
        const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, Obj = Object.getPrototypeOf(g.scene.constructor);
        let n = 0;
        for (let b = 0; b < beats; b++) {
          if (g.state() !== 'play' || s.phase === 'ended') break;
          let target = null;
          if (pol2.who === 'customers') {
            const L = s.crowd.list.filter((c) => c.state === 'waiting' && !s.react.isFragileCust(c));
            const c = L[Math.floor(Math.random() * L.length)];
            if (c) { target = c.person.getHeadPosition(new V()); P.pos.set(Math.max(-6, Math.min(6, c.pos.x + 1.5)), 0, Math.min(-1.4, c.pos.z + 2.5)); }
          } else if (pol2.who === 'staff') {
            const p = (s._pace = !s._pace) ? s.guard : s.boss;
            target = p.getHeadPosition(new V()); P.pos.set(p.group.position.x + 0.3, 0, p.group.position.z + 2.4);
          } else if (pol2.who === 'wall') {
            const pts = [[0.4, 2.3, 4], [-0.6, 2.4, 4], [1.2, 2.2, 4]]; // 櫃檯後面的牆，高處
            const q = pts[Math.floor(Math.random() * pts.length)]; target = new V(...q); P.pos.set(0, 0, 1.05);
          } else {
            const pts = [[1.5, 1.55, -0.15], [-2.2, 0.6, -2.6], [0, 2, -13.9], [8.8, 1.8, -6], [-0.8, 0.6, -2.6]];
            const q = pts[Math.floor(Math.random() * pts.length)]; target = new V(...q); P.pos.set(0, 0, -5);
          }
          if (target) {
            const dx = target.x - P.pos.x, dz = target.z - P.pos.z;
            P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(target.y - 1.62, Math.max(0.05, Math.hypot(dx, dz)));
            g.advance(0.05);
            if (pol2.kind !== 'ticket') s.held = { kind: pol2.kind, mesh: new Obj() };
            P.onAction('throw'); n++;
          }
          g.advance(pol2.every - 0.05, 1 / 20);
        }
        const tl = s.ledger.timeline.map((e) => e.kind);
        return { n, tl, state: g.state(), phase: s.phase, ending: typeof g.ending === 'string' ? g.ending : null, hits: s.react.mayhem.stats?.hits ?? 0 };
      }, [pol, 5]);
      t += pol.every * 5; throws += r.n;
      const seen = {}; for (const k of r.tl) seen[k] = (seen[k] ?? 0) + 1;
      for (const k of Object.keys(seen)) if (first[k] === undefined) first[k] = t;
      kinds = seen;
      if (r.state !== 'play' || r.phase === 'ended') ending = r.ending ?? r.phase;
      hits = r.hits;
    }
    // 班結束之後還要幾秒才會進結局畫面，等一下再讀是哪一個結局
    if (ending) {
      await page.waitForFunction(() => window.__game.state() === 'ending', null, { timeout: 25000 }).catch(() => {});
      ending = await page.evaluate(() => { const g = window.__game; return typeof g.ending === 'string' ? g.ending : `（沒進結局畫面：${g.shift.phase}）`; });
    }
    results.push({ name, run, ending: ending ?? `（${CAP} 秒內沒被打斷）`, t, throws, hits, first, kinds, errors });
    console.log(`${name} #${run + 1}: ${t}s 結束＝${ending ?? '沒被打斷'}　丟 ${throws} 次、打中人 ${hits} 次`);
    console.log('   第一次出現（秒）：' + Object.entries(first).filter(([k]) => /police|boss|guard|complain|fired|arrest|inform|hurt/.test(k)).sort((a, b) => a[1] - b[1]).map(([k, v]) => `${k}@${v}`).join('　'));
    if (errors.length) console.log('   頁面錯誤：', errors.join(' | '));
    await page.context().close();
  }
}
await browser.close();
console.log('\n| 玩法 | 次 | 被打斷的秒數 | 結局 | 丟／打中 | 警察第一次到 | 抄資料 | 帶走 |\n|---|---|---|---|---|---|---|---|');
for (const r of results) console.log(`| ${POLICIES[r.name].note} | ${r.run + 1} | ${r.t} | ${r.ending} | ${r.throws}／${r.hits} | ${r.first.police_visit ?? '-'} | ${r.first.police_id ?? '-'} | ${r.first.police_arrest ?? '-'} |`);
// 每種玩法平均、整體平均、各結局幾次
const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : '-');
console.log('\n| 玩法 | 平均被打斷秒數 | 最短～最長 | 結局 |\n|---|---|---|---|');
for (const name of Object.keys(POLICIES)) {
  const R = results.filter((r) => r.name === name); if (!R.length) continue;
  const ends = {}; for (const r of R) ends[r.ending] = (ends[r.ending] ?? 0) + 1;
  console.log(`| ${POLICIES[name].note} | ${avg(R.map((r) => r.t))} | ${Math.min(...R.map((r) => r.t))}～${Math.max(...R.map((r) => r.t))} | ${Object.entries(ends).map(([k, v]) => `${k}×${v}`).join('、')} |`);
}
const all = {}; for (const r of results) all[r.ending] = (all[r.ending] ?? 0) + 1;
console.log(`\n全部 ${results.length} 局平均 ${avg(results.map((r) => r.t))} 秒（一班 594 秒）；結局：${Object.entries(all).map(([k, v]) => `${k}×${v}`).join('、')}`);
