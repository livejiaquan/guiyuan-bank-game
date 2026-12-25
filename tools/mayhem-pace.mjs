// 量「亂玩多久會被打斷」：從開班開始照固定節奏亂丟，記下警衛／襄理／警察每一階出現在第幾秒、最後是哪個結局。
// 只量、不改任何門檻。node tools/mayhem-pace.mjs [baseUrl=http://localhost:5304/]   RUNS=3  ONLY=light,heavy…  CAP=420  CHILL=1（襄理今天請假）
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
  work: { kind: 'stamp', who: 'work', every: 15, note: '一邊照提示辦客人，每 15 秒用印章砸一位等候的客人（沒人在等就砸窗口前那位，再沒有就砸大門玻璃）' },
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
    if (process.env.CHILL) { // 跟在開始畫面勾「襄理今天請假」再按開始一樣
      await page.evaluate(() => { document.getElementById('chill').checked = true; window.__game.startShift(); });
      await page.waitForFunction(() => window.__game.shift.s.chill && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000 });
    }
    await page.evaluate(() => { // 直接丟中、彈開波及各幾次（改節奏之前的版本沒有 direct 這個欄位，全部會算成直接）
      const P = window.__game.shift.projectiles, on = P.onHit; window.__hitStat = { direct: 0, bounce: 0 };
      P.onHit = (p, t, d) => { if (p.kind !== 'back') window.__hitStat[p.direct === false ? 'bounce' : 'direct']++; return on?.(p, t, d); };
    });
    let t = 0; const first = {}; let ending = null, throws = 0, kinds = {}, hits = 0, served = 0, struck, hs = {}; const bossAt = [], polAt = [];
    const beats = pol.every >= 15 ? 1 : 5; // 一次跑幾拍再回來看紀錄（丟得慢的每拍都看，秒數才準）
    while (t < CAP && !ending) {
      const r = await page.evaluate(([pol2, beats]) => {
        const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, Obj = Object.getPrototypeOf(g.scene.constructor);
        let n = 0;
        const aimAt = (q) => { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); };
        for (let b = 0; b < beats; b++) {
          if (g.state() !== 'play' || s.phase === 'ended') break;
          let target = null;
          if (pol2.who === 'customers' || pol2.who === 'work') {
            const L = s.crowd.list.filter((c) => c.state === 'waiting' && !s.react.isFragileCust(c));
            const c = L[Math.floor(Math.random() * L.length)];
            if (c) { target = c.person.getHeadPosition(new V()); P.pos.set(Math.max(-6, Math.min(6, c.pos.x + 1.5)), 0, Math.min(-1.4, c.pos.z + 2.5)); }
            else if (pol2.who === 'work') { // 沒人在等（辦得快的時候常常這樣）：改砸窗口前這一位；連他都沒有就往大廳的大門玻璃砸
              const w = s.svc?.arrived && !s.react.isFragileCust(s.svc.customer) ? s.svc.customer : null;
              P.pos.set(0, 0, 1.05); target = w ? w.person.getHeadPosition(new V()) : new V(0, 2, -13.9);
            }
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
            const keep = pol2.who === 'work' ? s.held : null; // 辦到一半手上可能拿著東西，丟完還回去
            if (pol2.kind !== 'ticket') s.held = { kind: pol2.kind, mesh: new Obj() };
            P.onAction('throw'); n++;
            if (keep) s.held = keep;
          }
          if (pol2.who !== 'work') { g.advance(pol2.every - 0.05, 1 / 20); continue; }
          // 剩下的時間照畫面提示辦客人（做法同 tools/shift-sim.mjs，每個動作停 1.2 秒）
          for (let left = pol2.every - 0.05; left > 0;) {
            if (g.state() !== 'play' || s.phase === 'ended') break;
            const svc = s.svc, t = P.autoTarget;
            if (s.phase !== 'shift' || !t || (svc && !svc.arrived) || (!svc && !s.crowd.waiting.length && !s.errand)) { g.advance(0.5, 1 / 20); left -= 0.5; continue; }
            P.pos.x = t.pos.x; P.pos.z = t.pos.z; if (t.pick) t.look = t.pick[+(!!(s.svc?.flaw || s.svc?.verdict) === Math.random() < 0.8)]; /* 要自己決定的那一步：八成選對 */ if (t.look) aimAt(t.look);
            g.advance(0.05); const id = s.hover?.id; P.onAction('use'); if (id === 'counter_machine' || id === 'cash') P.onAction('useRelease');
            g.advance(1.2, 1 / 20); left -= 1.25;
          }
        }
        const tl = s.ledger.timeline.map((e) => e.kind);
        return { n, tl, state: g.state(), phase: s.phase, ending: typeof g.ending === 'string' ? g.ending : null, hits: s.react.mayhem.stats?.hits ?? 0, served: s.s.served, boss: s.bossLevel, pol: s.police.level, struck: s.police.struck, hs: window.__hitStat };
      }, [pol, beats]);
      t += pol.every * beats; throws += r.n;
      const seen = {}; for (const k of r.tl) seen[k] = (seen[k] ?? 0) + 1;
      for (const k of Object.keys(seen)) if (first[k] === undefined) first[k] = t;
      kinds = seen;
      if (r.state !== 'play' || r.phase === 'ended') ending = r.ending ?? r.phase;
      hits = r.hits; served = r.served; struck = r.struck; hs = r.hs;
      while (bossAt.length < r.boss) bossAt.push(t); // 襄理、警察各升到第幾級的秒數
      while (polAt.length < r.pol) polAt.push(t);
    }
    // 班結束之後還要幾秒才會進結局畫面，等一下再讀是哪一個結局
    if (ending) {
      await page.waitForFunction(() => window.__game.state() === 'ending', null, { timeout: 25000 }).catch(() => {});
      ending = await page.evaluate(() => { const g = window.__game; return typeof g.ending === 'string' ? g.ending : `（沒進結局畫面：${g.shift.phase}）`; });
    }
    results.push({ name, run, ending: ending ?? `（${CAP} 秒內沒被打斷）`, t, throws, hits, served, first, kinds, errors, bossAt, polAt, struck, hs });
    console.log(`${name} #${run + 1}: ${t}s 結束＝${ending ?? '沒被打斷'}　丟 ${throws} 次、打中人 ${hits} 次、辦了 ${served} 位`);
    console.log('   第一次出現（秒）：' + Object.entries(first).filter(([k]) => /police|boss|guard|complain|fired|arrest|inform|hurt/.test(k)).sort((a, b) => a[1] - b[1]).map(([k, v]) => `${k}@${v}`).join('　'));
    console.log(`   襄理第 1～4 級（秒）：${bossAt.join('／') || '-'}　警察第 1～3 級（秒）：${polAt.join('／') || '-'}　直接丟中 ${hs.direct} 次、彈開波及 ${hs.bounce} 次　算對人動手：${struck === undefined ? '（這一版沒有這個判斷）' : struck ? '有' : '沒有'}`);
    if (errors.length) console.log('   頁面錯誤：', errors.join(' | '));
    await page.context().close();
  }
}
await browser.close();
console.log('\n| 玩法 | 次 | 被打斷的秒數 | 結局 | 丟／打中 | 辦了幾位 | 警察第 1／2／3 級 | 襄理第 1／2／3／4 級 | 直接丟中／彈到 | 算對人動手 |\n|---|---|---|---|---|---|---|---|---|---|');
for (const r of results) console.log(`| ${POLICIES[r.name].note} | ${r.run + 1} | ${r.t} | ${r.ending} | ${r.throws}／${r.hits} | ${r.served} | ${r.polAt.join('／') || '-'} | ${r.bossAt.join('／') || '-'} | ${r.hs.direct}／${r.hs.bounce} | ${r.struck === undefined ? '?' : r.struck ? '有' : '沒有'} |`);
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
