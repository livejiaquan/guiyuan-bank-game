// 玩家自動走路（按住 Q／點提示條「自動前往」）的路線測試。
// 路線：大廳各處的格點 → 3 號座位、3 號座位 ↔ 每個外場任務地點、外場任務地點之間。
// 1. 直接拿 scene/nav.js 的 routeTo 連續走（照 player.update 一格一格走，和 shift-sim 那種「瞬移到下一個點」），
//    紅龍全站著、推倒一部分、全部推倒各跑一次。
// 2. 在真的遊戲迴圈裡按住 Q、點提示條各走一輪（會經過 shift.js「走到了就停」的判斷）。
// 四種紅龍狀態、遊戲迴圈（格點切三份、外場任務一份）互不相干，分到不同頁同時算，一次開三頁；路線一條都沒少。
// node tools/walk-test.mjs [url]　ONLY=紅龍0,紅龍1,紅龍2,紅龍3,格點0,格點1,格點2,任務 只跑哪幾份
import { chromium } from 'playwright-core';
import { fromSrc } from './from-src.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [], ALL = ['紅龍0', '紅龍1', '紅龍2', '紅龍3', '格點0', '格點1', '格點2', '任務'], todo = process.env.ONLY ? process.env.ONLY.split(',') : [...ALL], done = {}, t0 = Date.now();
if (todo.some((k) => !ALL.includes(k))) { console.error(`沒有這一份：${todo.join('、')}`); process.exit(2); }
const part = async (which) => {
const page = await (await browser.newContext({ viewport: { width: 200, height: 120 } })).newPage();
page.on('pageerror', (e) => errors.push(e.message));
await fromSrc(page, base); await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift?.phase === 'shift', null, { timeout: 120000 });
const res = await page.evaluate(async (which) => {
  const g = window.__game, P = g.player, s = g.shift, a = g.branch.anchors, V = P.pos.constructor;
  const { routeTo } = await import('/src/scene/nav.js');
  const { ERRANDS } = await import('/src/game/errands.js');
  const { STAFF_PASS } = await import('/src/scene/branch.js');
  const cols = g.branch.colliders, desk = a.playerSpot.clone().setY(0), keep = P.pos.clone();
  const xz = (v) => `${v.x.toFixed(1)},${v.z.toFixed(1)}`;
  const free = (q) => !cols.some((k) => q.x > k.minX - 0.3 && q.x < k.maxX + 0.3 && q.z > k.minZ - 0.3 && q.z < k.maxZ + 0.3);
  // 真的走：每格重算下一個點，交給 player.update 移動和碰撞
  const walk = (from, to) => {
    P.pos.copy(from); let t = 0; const dt = 1 / 30, limit = 60;
    while (t < limit && Math.hypot(P.pos.x - to.x, P.pos.z - to.z) > 0.2) {
      P.autoTarget = { pos: routeTo(cols, STAFF_PASS, P.pos, to) }; P.guideT = 5; P.update(dt, t); t += dt;
    }
    return { t, ok: t < limit, at: xz(P.pos) };
  };
  // 瞬移：一次跳到下一個點，數跳了幾次（來回跳就永遠到不了）
  const hop = (from, to) => {
    const p = from.clone(); let n = 0;
    while (n < 24 && Math.hypot(p.x - to.x, p.z - to.z) > 0.2) { const q = routeTo(cols, STAFF_PASS, p, to); p.x = q.x; p.z = q.z; n++; }
    return { n, ok: n < 24, at: xz(p) };
  };
  const errands = ERRANDS.map((e) => { const spot = new V(e.at[0], 0, e.at[1]); return [e.id, spot.clone().addScaledVector(new V(-1, 0, -7).sub(spot).setY(0).normalize(), 1.6)]; });
  const run = (label) => {
    const pairs = [];
    for (let x = -8.2; x <= 8.21; x += 0.82) for (let z = -13.2; z <= -1.2; z += 0.8) { const q = new V(x, 0, z); if (free(q)) pairs.push([`${xz(q)}→3 號座位`, q, desk]); }
    for (const [id, stop] of errands) { pairs.push([`3 號座位→${id}`, desk, stop]); pairs.push([`${id}→3 號座位`, stop, desk]); }
    for (const [ia, sa] of errands) for (const [ib, sb] of errands) if (ia !== ib) pairs.push([`${ia}→${ib}`, sa, sb]);
    const rows = [], bad = [];
    for (const [name, from, to] of pairs) {
      const w = walk(from, to), h = hop(from, to);
      // 合理時間：沒有障礙時的路程（櫃員區和大廳之間一定要繞右邊的員工通道）用走路速度 2.6 走，給 1.6 倍再加 3 秒
      const gx = (STAFF_PASS.minX + STAFF_PASS.maxX) / 2, d = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
      const via = [from, ...((from.z > 0.7) !== (to.z > 0.7) ? (from.z > 0.7 ? [{ x: gx, z: 1.05 }, { x: gx, z: -1.35 }] : [{ x: gx, z: -1.35 }, { x: gx, z: 1.05 }]) : []), to];
      const allow = (via.slice(1).reduce((sum, q, i) => sum + d(via[i], q), 0) / 2.6) * 1.6 + 3;
      rows.push({ name, sec: +w.t.toFixed(1), hops: h.n });
      if (!w.ok || w.t > allow) bad.push(`${name} 走路 ${w.ok ? w.t.toFixed(1) + ' 秒（上限 ' + allow.toFixed(1) + '）' : '卡在 ' + w.at}`);
      if (!h.ok) bad.push(`${name} 瞬移走法在 ${h.at} 附近來回`);
    }
    rows.sort((p, q) => q.sec - p.sec);
    // 客人走到 2、3 號窗口和 2 號後面排隊的位置（peipei.js 的 take）：路上每個點都要踩得到，不能壓在紅龍或家具上（壓到的話他會站在旁邊一直走不過去）
    const C = s.crowd, W3 = g.branch.anchors.custSpot, x2 = W3.x - 3, near = (q) => C.colliders.some((c) => c.minZ > -1e5 && Math.hypot(q.x - Math.max(c.minX, Math.min(c.maxX, q.x)), q.z - Math.max(c.minZ, Math.min(c.maxZ, q.z))) < 0.29);
    let cn = 0; for (const [name, x, z] of [['3 號窗口', W3.x, W3.z], ['2 號窗口', x2, W3.z], ...[0, 1, 2, 3].map((i) => [`2 號後面排第 ${i + 1} 位`, x2 + 0.62 + 0.15 * i, -1.75 - 0.75 * i])]) {
      let k = 0, ex = ''; for (let a = -7.5; a <= 7.5; a += 0.5) for (let b = -12.5; b <= -1.5; b += 0.5) { const from = new V(a, 0, b); if (near(from)) continue; cn++; const path = C.pathToWindow(from, new V(x, 0, z)), q = path.slice(0, -1).find(near); if (q) { k++; ex ||= `從 ${xz(from)} 出發，中途點 ${xz(q)}`; } }
      if (k) bad.push(`客人走到${name}：${k} 條路壓在紅龍或家具上（${ex}）`);
    }
    return { label: `${label}（另外算客人走到窗口 ${cn} 條）`, n: pairs.length, bad, slow: rows.slice(0, 6), maxHops: Math.max(...rows.map((r) => r.hops)) };
  };
  const posts = g.branch.stanchions.posts;
  const down = (ids) => { for (const p of posts) g.branch.stanchions.setStanding(p, !ids.includes(p.id)); };
  const SETS = [['紅龍全站著', []], ['推倒 b1（中間那根）', ['b1']], ['推倒 a0、b0、c2', ['a0', 'b0', 'c2']], ['全部推倒', posts.map((p) => p.id)]];
  if (which.startsWith('紅龍')) { const [label, ids] = SETS[+which.slice(2)]; down(ids); return run(label); }
  // ---- 在真的遊戲迴圈裡走：shift.update 每格重設目標，包含「走到了就停」的判斷 ----
  const hold = () => { s.minutes = 14 * 60 + 5; s.errandCd = 9999; }; // 時間停在 14:05，不讓這一班結束、不自己冒出外場任務
  s.endNow = () => {}; // 這裡一直沒在辦客人，襄理會來把人請回家；測試只看走路，不讓這一班提早結束
  const far = (to) => Math.hypot(P.pos.x - to.x, P.pos.z - to.z);
  // mode 'q' 按住 Q；'tap' 點提示條（等於 guide 30 秒；半路自己停下來就算失敗）
  const live = (mode, arrived, start, limit = 45) => {
    hold(); g.advance(0.1); start?.();
    let t = 0;
    if (mode === 'q') P.keys.q = true; else P.guide(30);
    while (t < limit && !arrived()) { hold(); g.advance(0.1); t += 0.1; if (mode === 'tap' && P.guideT <= 0) break; }
    P.keys.q = false; P.guideT = 0;
    return { t: +t.toFixed(1), ok: arrived(), at: xz(P.pos) };
  };
  const rows = [], bad = [];
  const note = (name, r) => { rows.push({ name, sec: r.t }); if (!r.ok) bad.push(`${name} 停在 ${r.at}（${r.t} 秒）`); };
  let k = 0;
  if (which.startsWith('格點')) for (let x = -8.2; x <= 8.21; x += 0.82) for (let z = -13.2; z <= -1.2; z += 0.8) {
    const q = new V(x, 0, z); if (!free(q)) continue;
    const mode = k++ % 2 ? 'tap' : 'q'; if ((k - 1 >> 1) % 3 !== +which.slice(2)) continue; // 兩個兩個分，每一份都有按住 Q 和點提示條
    P.pos.copy(q); note(`${mode === 'q' ? '按住 Q' : '點提示條'} ${xz(q)}→3 號座位`, live(mode, () => far(desk) < 0.3));
  }
  if (which === '任務') for (const mode of ['q', 'tap']) for (const [id, stop] of errands) {
    const label = mode === 'q' ? '按住 Q' : '點提示條';
    P.pos.copy(desk); s.debugErrand(id);
    const n0 = s.s.errands;
    if (mode === 'q') note(`${label} 3 號座位→${id}`, live('q', () => far(stop) < 0.35));
    // 點提示條：自動走過去，到了自動處理（跟 shift.js 提示條的 onTap 做一樣的事）
    const r = live('tap', () => s.s.errands > n0, () => { if (s.errand) s.errand.walkUse = true; });
    if (mode === 'tap') note(`${label} 3 號座位→${id}（到了自動處理）`, r); else if (!r.ok) bad.push(`${id} 走到了卻沒處理`);
    for (let i = 0; i < 40 && s.errand; i++) { hold(); g.advance(0.1); }
    note(`${label} ${id}→3 號座位`, live(mode, () => far(desk) < 0.3));
  }
  rows.sort((p, q) => q.sec - p.sec);
  P.pos.copy(keep); P.autoTarget = null; P.guideT = 0;
  return { label: which === '任務' ? '遊戲迴圈裡實際走：3 號座位↔每個外場任務' : `遊戲迴圈裡實際走：格點→3 號座位（第 ${+which.slice(2) + 1} 份）`, n: rows.length, bad, slow: rows.slice(0, 6), maxHops: 0 };
}, which);
await page.context().close(); done[which] = res; console.log(`  （${which} 算完，第 ${((Date.now() - t0) / 1000).toFixed(0)} 秒）`);
};
const list = [...todo]; await Promise.all([0, 1, 2].map(async () => { while (list.length) await part(list.shift()); }));
await browser.close(); const res = todo.map((k) => done[k]);
let fail = errors.length;
for (const r of res) {
  console.log(`${r.label}：${r.n} 條路線，${r.bad.length} 條有問題${r.maxHops ? `，瞬移最多 ${r.maxHops} 跳` : ''}`);
  console.log('  最久：' + r.slow.map((s) => `${s.name} ${s.sec}s`).join('；'));
  if (r.bad.length) { fail += r.bad.length; console.log('  有問題：' + r.bad.slice(0, 10).join('；')); }
}
console.log(fail ? `FAIL ${fail}；錯誤：${errors.slice(0, 3).join(' / ') || '無'}` : 'PASS 每條都走得到');
process.exit(fail ? 1 : 0);
