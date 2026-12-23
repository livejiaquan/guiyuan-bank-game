// 整班流量測試：照畫面提示辦業務，每個動作之間停「真人的反應時間」，跑完 14:00～結局。
// 檢查：叫到的人都走得到窗口（沒有人過號，含從大廳各處走過來）、2 號叫的人也走得到、沒有 JS 錯誤。順便印出調平衡要看的數字。
// node tools/shift-sim.mjs [url] [每個動作停幾秒，逗號分隔，一個數字跑一局]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/';
const paces = (process.argv[3] ?? '1.2,2.5,4').split(',').map(Number);
const errors = [];
let walk = null;

async function run(pace, checkWalk) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 200, height: 120 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.phase === 'shift', null, { timeout: 60000 });
  await page.evaluate(() => {
    const s = window.__game.shift, toast = s.hud.toast.bind(s.hud);
    window.__sim = { missed: [], waits: [], stuck2: 0, last2: null };
    s.hud.toast = (t, ...a) => { if (/過號/.test(t)) window.__sim.missed.push(`${Math.floor(s.minutes / 60)}:${String(Math.floor(s.minutes % 60)).padStart(2, '0')} ${t}（${window.__sim.track}）`); return toast(t, ...a); };
  });
  if (checkWalk) {
    walk = await page.evaluate(() => {
      const g = window.__game, s = g.shift, a = g.branch.anchors, c = s.crowd.list[0], V = c.pos.constructor;
      const keep = { pos: c.pos.clone(), speed: c.speed, state: c.state }, bad = []; let n = 0;
      const pts = [...a.seats.map((q) => q.pos), a.ticketMachine, a.entrance];
      for (let x = -7.2; x <= 7.2; x += 1.2) for (let z = -13; z <= -3; z += 1) pts.push(new V(x, 0, z));
      for (const x of [-3, 0, 3]) pts.push(new V(x, 0, -19.5));
      for (const k of s.crowd.colliders) for (let u = 0; u <= 1; u += 0.2) for (const q of [[k.minX + (k.maxX - k.minX) * u, k.minZ - 0.3], [k.minX + (k.maxX - k.minX) * u, k.maxZ + 0.3], [k.minX - 0.3, k.minZ + (k.maxZ - k.minZ) * u], [k.maxX + 0.3, k.minZ + (k.maxZ - k.minZ) * u]]) if (Math.abs(q[0]) < 7.6 && q[1] > -13.5 && q[1] < -2.4) pts.push(new V(q[0], 0, q[1])); // 貼著家具
      const inside = (q) => s.crowd.colliders.some((k) => q.x > k.minX - 0.15 && q.x < k.maxX + 0.15 && q.z > k.minZ - 0.15 && q.z < k.maxZ + 0.15);
      for (const from of pts) {
        if (inside(from)) continue;
        for (const [name, spot] of [['3 號', a.custSpot], ['2 號', new V(-3, 0, -1.05)]]) {
          c.state = 'called'; c.pos.copy(from); c.speed = 1.25; let ok = false, t = 0; n++;
          c.goTo(s.crowd.pathToWindow(c.pos, spot), () => { ok = true; });
          while (!ok && t < 32) { c.update(1 / 20, t); t += 1 / 20; }
          if (!ok || t > 20 + Math.max(0, -10 - from.z)) bad.push(`${from.x.toFixed(1)},${from.z.toFixed(1)}→${name} ${ok ? t.toFixed(1) + ' 秒' : '卡在 ' + c.pos.x.toFixed(1) + ',' + c.pos.z.toFixed(1)}`);
        }
      }
      c.path = []; c.onArrive = null; c.pos.copy(keep.pos); c.speed = keep.speed; c.state = keep.state;
      return { n, bad };
    });
  }
  const t0 = Date.now();
  let r;
  do {
    r = await page.evaluate((pace) => {
      const g = window.__game, s = g.shift, P = g.player, sim = window.__sim;
      for (let k = 0; k < 3; k++) {
        if (g.state() === 'ending' || s.phase === 'ended') return { done: true };
        if (s.phase === 'audit') {
          const c = s.coin?.mesh.position; if (!c) { g.advance(0.5); continue; }
          const o = [[0, 0.7], [0.6, 0.5], [-0.6, 0.5], [0, 1.1], [0.8, 0], [-0.8, 0]][(sim.a = (sim.a ?? -1) + 1) % 6];
          P.pos.set(c.x + o[0], 0, c.z + o[1]); aim(c); g.advance(0.05); P.onAction('use'); g.advance(0.3); continue;
        }
        sim.waits.push(s.crowd.waiting.length);
        const p2 = s.peipei; // 2 號叫了人，等到逾時都沒走到
        if (p2.state === 'calling') sim.last2 = p2.cust; else { if (sim.last2 && p2.state !== 'serve' && !sim.last2.w2at) sim.stuck2++; sim.last2 = null; }
        const svc = s.svc, t = P.autoTarget;
        if (svc && !svc.arrived) { const c = svc.customer, xz = (v) => `${v.x.toFixed(1)},${v.z.toFixed(1)}`; if (sim.who !== c) { sim.who = c; sim.from = xz(c.pos); sim.trail = []; } sim.trail.push(`${(svc.walkT ?? 0).toFixed(0)}s:${xz(c.pos)}`); sim.track = `從 ${sim.from} 走到 ${xz(c.pos)}，下一點 ${c.path[0] ? xz(c.path[0]) : '無'}，${c.state}；軌跡 ${sim.trail.join(' ')}`; }
        if (!t || (svc && !svc.arrived) || (!svc && !s.crowd.waiting.length && !s.errand)) { g.advance(0.5); continue; }
        P.pos.x = t.pos.x; P.pos.z = t.pos.z; if (t.look) aim(t.look);
        g.advance(0.05); const id = s.hover?.id; P.onAction('use'); if (id === 'counter_machine' || id === 'cash') P.onAction('useRelease');
        g.advance(pace);
      }
      return {};
      function aim(q) { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); }
    }, pace);
  } while (!r.done && Date.now() - t0 < 170000);
  await page.waitForTimeout(1600);
  const out = await page.evaluate(() => {
    const g = window.__game, s = g.shift, L = s.ledger, m = window.__sim, w = m.waits;
    return { ended: s.phase === 'ended', ending: g.ending, served: s.s.served, missed: m.missed, stuck2: m.stuck2, own2: L.count('w2_served'), complaints: L.complaints.length, scams: Math.max(s.s.scamsStopped, L.count('scam_stopped')), perf: s.s.perf, acc: s.s.accuracy, boss: s.s.boss, bossTalks: L.count('boss_talk'), queueAvg: +(w.reduce((a, b) => a + b, 0) / w.length).toFixed(1), queueMax: Math.max(...w), queueEmpty: +(w.filter((x) => !x).length / w.length).toFixed(2) };
  });
  await browser.close();
  return { pace, sec: Math.round((Date.now() - t0) / 1000), ...out };
}

const res = await Promise.all(paces.map((p, i) => run(p, i === 0)));
for (const r of res) console.log(JSON.stringify(r));
console.log(`走位：${walk.n} 條路線，${walk.bad.length} 條走不到或太慢`, walk.bad.slice(0, 12).join('；'));
const bad = res.filter((r) => !r.ended || r.missed.length || r.stuck2);
console.log(bad.length || walk.bad.length || errors.length ? `FAIL ${bad.length} 局有問題；錯誤：${errors.slice(0, 5).join(' / ') || '無'}` : `PASS ${res.length} 局都走到結局，沒有人過號`);
process.exit(bad.length || walk.bad.length || errors.length ? 1 : 0);
