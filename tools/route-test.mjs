// 自動前往：行內任何一點 → 任何目標都走得到。直接用真的分行（碰撞框）和真的 Player（移動和碰撞）在 Node 裡走，不用開瀏覽器。
// 起點：玩家站得到的每一格（從 3 號座位出發、真的走得到的地方）。目標：座位、補登機、茶水間、外場任務、硬幣掉的地方、珮珮姐繞的路、大廳和櫃檯後面到處（倒在那裡的人、會跑的 1 元）。
// 紅龍全站著、推倒幾根、全倒各跑一次。真的按 Q、點「自動前往」的部分在 tools/goto-test.mjs。
// node tools/route-test.mjs [--step=1.2] [--part=0|1|2]（0 紅龍全站著、1 推倒三根、2 全倒；三個可以同時跑）
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'width' ? 10 : k === 'data' ? new Uint8ClampedArray(4 * 2048 * 2048) : any()), apply: () => any(), set: () => true });
const el = () => ({ width: 1, height: 1, getContext: () => any(), style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, append() {}, appendChild() {}, querySelector: () => el(), querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, width: 1, height: 1 }), dataset: {} });
globalThis.document = { createElement: el, getElementById: el, querySelector: el, querySelectorAll: () => [], addEventListener() {}, documentElement: el(), body: el() };
globalThis.window = globalThis; globalThis.addEventListener = () => {}; globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.innerWidth = 800; globalThis.innerHeight = 600; globalThis.devicePixelRatio = 1; globalThis.localStorage = { getItem: () => null, setItem() {} };
const THREE = await import('three'), { buildBranch, STAFF_PASS } = await import('../src/scene/branch.js'), { Player } = await import('../src/game/player.js'), { routeTo } = await import('../src/scene/nav.js'), { ERRANDS } = await import('../src/game/errands.js');
const { readFileSync } = await import('node:fs');
const STEP = +(process.argv.find((a) => a.startsWith('--step='))?.slice(7) ?? 1.2), PART = process.argv.find((a) => a.startsWith('--part='))?.slice(7), t0 = Date.now(), V = (x, z) => new THREE.Vector3(x, 0, z), xz = (p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 1.6, 0.05, 60), B = buildBranch(scene), cols = B.colliders, desk = B.anchors.playerSpot.clone().setY(0);
const P = new Player(cam, el(), cols); P.enabled = true; P.colliders = cols;
const dt = 1 / 30, put = (p) => { P.pos.copy(p); P.guideT = 9; P.stunT = 0; };
// 玩家站得到的格子：從座位一格一格真的走過去
function reach() {
  const g = 0.2, seen = new Map([['0,0', desk.clone()]]), todo = [[0, 0]];
  while (todo.length) {
    const [i, j] = todo.pop(), from = seen.get(`${i},${j}`);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${i + a},${j + b}`; if (seen.has(k)) continue;
      const want = V(desk.x + (i + a) * g, desk.z + (j + b) * g); put(from); P.autoTarget = { pos: want };
      for (let n = 0; n < 12 && flat(P.pos, want) > 0.09; n++) P.update(dt, 0);
      if (flat(P.pos, want) < 0.1) { seen.set(k, P.pos.clone().setY(0)); todo.push([i + a, j + b]); }
    }
  }
  return [...seen.values()];
}
const src = readFileSync(new URL('../src/game/shift.js', import.meta.url), 'utf8'), coins = [...src.matchAll(/\{ pos: \[([-\d.]+), [-\d.]+, ([-\d.]+)\], where: '([^']+)'/g)].map((m) => [`1 元在${m[3]}`, V(+m[1], +m[2])]);
// 員工通道口每 1 公分都試：曾經有 5 公分的死角，走到那裡就以為到了
const MOUTH = []; for (let z = 0; z < 1.5; z += 0.01) MOUTH.push(V(8.45, z));
const goals = [['3 號座位', desk], ['補登機', V(2.6, 3.45)], ['茶水間', B.anchors.pantry.spot.clone().setY(0)], ...coins,
  ...[[5.6, 2.5], [1.8, 3.35], [-2.6, 2.4]].map(([x, z]) => [`珮珮姐走到 ${x},${z}`, V(x, z)]),
  ...ERRANDS.map((e) => { const s = V(...e.at); return [e.goal, s.clone().addScaledVector(V(-1, -7).sub(s).normalize(), 1.6)]; })];
for (const [x, z] of [[-7.5, 1.4], [-4, 1], [7.6, 1], [8.4, 4.1], [5.6, 4.2], [0.95, 3.85]]) goals.push([`櫃檯後面 ${x},${z}`, V(x, z)]);
for (let x = -8; x <= 8.1; x += 3.2) for (let z = -13.2; z <= -1; z += 2.4) goals.push([`大廳 ${x.toFixed(1)},${z.toFixed(1)}`, V(x, z)]);
let bad = 0, total = 0;
const run = (label, every) => {
  const all = reach(), starts = [...all.filter((_, i) => i % every === 0), ...MOUTH.filter((_, i) => i % (every > 36 ? 3 : 1) === 0)], fails = []; let slow = [0, ''], n = 0, off = [0, ''];
  // 走得到的目標要走到；目標在家具裡面就走到旁邊（最近站得到的地方再多 0.5 公尺以內）
  for (const [g, [name, to]] of goals.entries()) {
    const best = Math.min(...all.map((q) => flat(q, to))); if (best > off[0]) off = [best, name];
    for (const from of starts) {
      if (g > 9 && MOUTH.includes(from)) continue;
      put(from); let t = 0, calm = 0; const old = new THREE.Vector3();
      while (t < 40 && calm < 6) { old.copy(P.pos); const pos = routeTo(cols, STAFF_PASS, P.pos, to); P.autoTarget = { pos }; P.guideT = 9; P.update(dt, t); t += dt; calm = flat(P.pos, old) < 0.004 ? calm + 1 : 0; }
      n++; const d = flat(P.pos, to), ok = d < best + (best < 0.15 ? 0.15 : 0.5);
      const allow = (flat(from, to) + ((from.z > 0.7) !== (to.z > 0.7) ? 2 * Math.max(0, 8.4 - Math.max(from.x, to.x)) + 4 : 0)) / 2.6 * 1.7 + 4;
      if (!ok) fails.push(`${xz(from)} → ${name}（${xz(to)}）停在 ${xz(P.pos)}，差 ${d.toFixed(2)}`); else if (t > allow) fails.push(`${xz(from)} → ${name} 走了 ${t.toFixed(1)} 秒（上限 ${allow.toFixed(1)}）`);
      if (ok && t > slow[0]) slow = [t, `${xz(from)} → ${name}`];
    }
  }
  bad += fails.length; total += n;
  console.log(`${fails.length ? '✗' : '✓'} ${label}：站得到 ${all.length} 格，抽 ${starts.length} 個起點 × ${goals.length} 個目標＝${n} 趟，${fails.length} 趟沒走到；最久 ${slow[0].toFixed(1)} 秒（${slow[1]}）；離家具最遠的目標 ${off[1]} 差 ${off[0].toFixed(2)}`);
  for (const f of fails.slice(0, 12)) console.log('   ' + f);
};
const every = Math.max(1, Math.round((STEP / 0.2) ** 2)), posts = B.stanchions?.posts ?? [], down = (ids) => { for (const p of posts) B.stanchions.setStanding(p, !ids.includes(p.id)); };
const parts = [['紅龍全站著', () => {}, 1], ['推倒三根', () => down(['b1', 'a0', 'c2']), 2], ['全部推倒', () => down(posts.map((p) => p.id)), 2]];
parts.forEach(([label, set, k], i) => { if (PART !== undefined && +PART !== i) return; set(); run(label, every * k); });
console.log(`${total - bad}/${total} 趟走到，${Math.round((Date.now() - t0) / 1000)} 秒`); process.exit(bad ? 1 : 0);
