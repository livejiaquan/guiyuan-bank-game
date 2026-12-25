// 子彈：準星指到哪，就要打到哪；火光和彈道要從槍口出來。
// 「準星指到哪」用畫面上看得到的模型算（鏡頭正中央打一條線），不用遊戲自己的碰撞，兩邊才是各算各的。
// 開槍是真的按 F（手機按紅鍵），每一槍記：準星的點和落點差幾公分、差幾度，彈道起點離槍口幾公分，槍口離槍的模型最前端幾公分。
//
//   node tools/bullet-test.mjs [網址]
//   --device=pc,phone  --shifts=3（第一班全部打，之後每班打一輪短的）  --seed=1  --n=36 每個位置隨機打幾槍  --people 只打人  --shot=資料夾  --json=檔案  --all 每一槍都印
//
// 讀落點：weapons.lastShot = { from, to: [中間那一發, …散彈] } 有的話用它；沒有就讀彈道線 weapons.tracers。槍口讀 models[cur].userData.muzzle。
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { args, launch, openGame } from './play-kit.mjs';

const { opt, base } = args();
const DEVICES = (opt.device ?? 'pc,phone').split(','), SHIFTS = +(opt.shifts ?? 3), N = +(opt.n ?? 36), SEED = +(opt.seed ?? 1);
const OUT = typeof opt.shot === 'string' ? opt.shot : mkdtempSync(join(tmpdir(), 'bullet-test-')); mkdirSync(OUT, { recursive: true });
// 差多少算過：場景 5 公分或 0.5 度（遠的地方半度大約是 10 公尺差 9 公分）；彈道起點離槍口 3 公分；槍口離槍的最前端 4 公分
const LIMIT = { cm: 5, deg: 0.5, muzzle: 3, tip: 4 };

const AIM = () => {
  const { g, V } = K, D = 180 / Math.PI;
  const under = (o, a) => { for (let n = o; n; n = n.parent) if (n === a) return true; return false; };
  const label = (o) => { const names = []; for (let n = o; n && n !== g.scene; n = n.parent) { if (n.name) names.push(n.name); if (n.userData.interact?.id) names.push(String(n.userData.interact.id)); } const an = K.s.branch.anchors, dr = K.s.branch.doors ?? {}; if (under(o, an.gate?.group)) return '鐵門'; if (under(o, dr.left) || under(o, dr.right)) return '自動門的玻璃'; const m = Array.isArray(o.material) ? o.material[0] : o.material, M = K.s.branch.materials ?? {}, mat = Object.keys(M).find((k) => M[k] === m) ?? m?.name ?? ''; const p = new V().setFromMatrixPosition(o.matrixWorld); return names.filter((n) => !/分行$/.test(n)).slice(0, 2).join('／') || `${o.geometry?.type.replace('Geometry', '') ?? '?'}${mat ? `・${mat}` : ''}（${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}）`; };
  let RC = null; // 分行裡有現成的 Raycaster：shift.ray
  const B = window.B = {
    shots: [], last: null,
    solid(o) { if (!K.shown(o) || !o.isMesh || under(o, g.camera) || K.W.tracers?.some((t) => under(o, t)) || K.W.holes?.includes(o)) return false; const m = Array.isArray(o.material) ? o.material[0] : o.material; return !!m && m.visible !== false && !(m.transparent && (m.opacity ?? 1) < 0.05) && m.blending !== 2 && m.colorWrite !== false; },
    everyone() { return [...K.s.crowd.list.map((c) => c.person), K.s.guard, K.s.boss, K.s.coworker, ...(K.s.police?.officers ?? [])].filter((p) => p?.group && p.group.visible); },
    person(o) { return this.everyone().find((p) => under(o, p.group)) ?? null; },
    // 準星指到畫面上的哪一點
    cross() {
      RC ??= new K.s.ray.constructor(); g.scene.updateMatrixWorld(); const cam = g.camera, o = new V().setFromMatrixPosition(cam.matrixWorld), d = new V(0, 0, -1).transformDirection(cam.matrixWorld);
      RC.set(o, d); RC.far = 60; RC.camera = cam; if (K.k - (this.listK ?? -99) > 8) { this.listK = K.k; this.list = []; g.scene.traverseVisible((x) => { if (x.isMesh && this.solid(x)) { if (x.isSkinnedMesh) x.computeBoundingSphere?.(); this.list.push(x); } }); } const list = this.list;
      const hits = RC.intersectObjects(list, false), h = hits[0], pane = (q) => !!q && !!q.object.material.transparent && (q.object.material.opacity ?? 1) < 0.6, behind = []; if (pane(h)) for (const q of hits.slice(1)) { behind.push(q.distance); if (!pane(q)) break; } return { o, d, behind, pane: pane(h) ? K.W.panes.at(h.point) : null, at: h ? h.point.clone() : null, dist: h?.distance ?? null, what: h ? label(h.object) : '沒有東西', glass: !!h && (h.object.material.transparent ?? false), person: h ? this.person(h.object) : null, no: !!h?.object.userData.noCollide };
    },
    near(p) { return this.everyone().some((q) => { const g = q.group.position; return Math.hypot(p.x - g.x, p.z - g.z) < 0.5 && p.y < g.y + 2; }); },
    tracer() { const W = K.W; if (W.lastShot) return { from: W.lastShot.from.clone(), to: W.lastShot.to.map((p) => p.clone()) }; const l = this.lines; if (!l?.length) return null; return { from: l[0].p.clone().sub(l[0].h), to: l.map((q) => q.p.clone().add(q.h)) }; },
    watch() { for (const t of K.W.tracers ?? []) { if (t.scale.logged) continue; const set = t.scale.set.bind(t.scale); t.scale.logged = true; t.scale.set = (x, y, z) => { const r = set(x, y, z); this.lines?.push({ p: t.position.clone(), h: new V(0, 0, 1).applyQuaternion(t.quaternion).multiplyScalar(z / 2) }); return r; }; } },
    // 槍口離模型最前端（沿著準星方向）多遠
    tip(model, muzzle, d) { let far = -1e9, p = null; const v = new V(); model.traverse((o) => { if (!o.isMesh || !K.shown(o) || !o.geometry?.attributes.position) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); const s = v.dot(d); if (s > far) { far = s; p = v.clone(); } } }); return p ? Math.abs(far - muzzle.dot(d)) : 9; },
    // 這支只看子彈落在哪裡：開槍後警察一定會來，被抓保釋回來槍會被保管 40 秒，後面就沒槍可打。警察另外有測試
    alone() { const po = K.s.police; po.inspect = po.pursue = () => false; po.call = () => false; po.calls = []; },
    ready() { const W = K.W; for (const k of Object.keys(W.ammo)) W.ammo[k] = Math.max(W.ammo[k], 2); W.reloading = 0; W.cd = 0; W.jamT = 0; W.raise = 1; W.kick = 0; K.P.shakeT = 0; },
    async face(x, z, yaw, pitch) { const P = K.P; P.pos.set(x, 0, z); P.guideT = 0; P.yaw = yaw; P.pitch = pitch; P.vel?.set?.(0, 0, 0); await K.run(0.1); P.yaw = yaw; P.pitch = pitch; await K.run(K.DT); },
  };
  const W = K.W, fire = W.fire.bind(W);
  W.fire = (...a) => {
    const n = W.shots, c = B.cross(), key = W.cur; B.hitWho = null; B.watch(); B.lines = [];
    let top = W.view; while (top?.parent) top = top.parent; const off = !!W.view && top !== g.scene; // 換班後槍沒掛回鏡頭：只記一次，掛回去再繼續量
    if (off) { B.offView = true; g.camera.add(W.view); return; } const out = fire(...a); if (W.shots === n || !W.models[key]?.userData.muzzle) return out;
    const pellets = key === 'shotgun' && !W.lastShot && B.lines.length < 8, t = pellets ? null : B.tracer(), model = W.models[key], muzzle = model.localToWorld(model.userData.muzzle.clone()); if (!t) { B.hitWho = null; B.shots.push({ key, near: true, what: c.what, dist: c.dist }); return out; }
    const ang = (p) => Math.acos(Math.min(1, p.clone().sub(c.o).normalize().dot(c.d))) * D, to = t.to[0]; // 第一條是中間那一發
    const at = c.at ?? c.o.clone().addScaledVector(c.d, 40), hit = B.hitWho; B.hitWho = null;
    // 玻璃第一槍一定要擋住；同一片打裂了，第二槍打哪裡都穿得過去（panes.js）。哪裡打過由測試自己記，只問遊戲這一點是哪一片
    if (B.holesOf !== K.s) { B.holesOf = K.s; B.holes = []; B.panes = new Set(); } const slab = c.glass ? c.pane : null, again = !!c.glass && ((slab && B.panes.has(slab)) || (!!c.behind.length && B.holes.some((p) => p.distanceTo(at) < 0.4))), got = to.distanceTo(c.o), passed = again && (c.behind.some((d) => Math.abs(d - got) < 0.12) || (!c.behind.length && got > 39)); /* 後面什麼都沒有：飛到街上去了 */ const stop = K.W.panes.at(to); if (stop) B.panes.add(stop); /* 穿過前面那片、停在這片：這片也裂了 */ if (c.glass) B.holes.push(at.clone()); if (slab) B.panes.add(slab); B.holes.push(to.clone());
    B.shots.push({ key, what: c.what, no: c.no, glass: c.glass, again, passed, dist: +(c.dist ?? 40).toFixed(2), got: +to.distanceTo(c.o).toFixed(2), cm: +(to.distanceTo(at) * 100).toFixed(1), deg: +ang(to).toFixed(2), sky: !c.at, muzzle: +(t.from.distanceTo(muzzle) * 100).toFixed(1), tip: +(B.tip(model, muzzle, c.d) * 100).toFixed(1), person: !!c.person, same: hit ? hit === c.person : null, hitWho: !!hit || (!c.person && B.near(to)) });
    return out;
  };
  const af = K.W.after, h0 = af.hit.bind(af); af.hit = (t, ...a) => { B.hitWho ??= t.person; return h0(t, ...a); };
};

const rows = [], fails = [], t0 = Date.now(), browser = await launch();
const bad = (G, key, text) => { const o = fails.find((f) => f.key === key); if (o) { o.n++; return false; } fails.push({ key, text, n: 1 }); return true; };
// 每一槍：擺好 → 等一格 → 真的按下去
async function shoot(G, where, x, z, yaw, pitch, more = {}) {
  const { page, I } = G; await page.evaluate(async ([a, b, c, d]) => { B.ready(); await B.face(a, b, c, d); B.ready(); B.n = B.shots.length; }, [x, z, yaw, pitch]);
  await I.fire(); const r = await page.evaluate(async () => { await K.run(0.07); return B.offView ? 'off' : B.shots[B.n] ?? null; });
  if (r === 'off') { await page.evaluate(() => { B.offView = false; }); bad(G, '換班後槍沒有掛在鏡頭上，彈道從場景外面出來', `第 ${G.n} 班（按「再上一班」之後）開槍，槍的模型不在場景裡`); return shoot(G, where, x, z, yaw, pitch, more); }
  if (!r) { rows.push({ device: G.device, shift: G.n, where, none: true }); return null; }
  r.device = G.device; r.shift = G.n; r.where = where; Object.assign(r, more); rows.push(r);
  if (opt.all) console.log(`  ${G.device} 第 ${G.n} 班 ${where.padEnd(8)} 準星在 ${r.what} ${r.dist} m，打到 ${r.got} m，差 ${r.cm} 公分／${r.deg} 度，彈道起點離槍口 ${r.muzzle} 公分`);
  return r;
}
const judge = async (G, r, where) => {
  if (!r) { const st = await G.page.evaluate(() => `手上 ${K.W.cur ?? '沒有武器'}，沒收倒數 ${(K.W.lockT ?? 0).toFixed(1)} 秒，紅鍵寫「${document.querySelector('#tThrow span').textContent}」`); bad(G, `${where}：按下去沒有開槍`, `${G.device}　${st}`); return; }
  if (r.near || r.passed) return; // passed：打在已經裂開的玻璃上，穿過去打到後面的東西
  const off = !r.sky && !r.person && !r.hitWho && r.cm > LIMIT.cm && r.deg > LIMIT.deg, deep = !r.sky && !r.person && !r.hitWho && r.cm > LIMIT.cm && !off; // deep：方向對，但穿過去或提早停
  let first = false;
  if (deep) first = bad(G, `${where}：${r.got > r.dist ? '穿過' : '打在空氣上，還沒到'}「${r.what}」`, `準星指著「${r.what}」（${r.dist} m），子彈打到 ${r.got} m 的地方，差 ${r.cm} 公分${r.glass ? r.again ? '（這裡之前打裂過，但子彈停的地方後面沒有東西）' : '（這片玻璃這裡還沒打過，第一槍一定要擋住）' : ''}`);
  if (off) first = bad(G, `${where}：打歪`, `準星指著「${r.what}」（${r.dist} m），子彈歪了 ${r.deg} 度、${r.cm} 公分`) || first;
  if (r.person && r.same !== true) first = bad(G, `${where}：準星在人身上卻沒打到他`, `準星在人身上（${r.dist} m），子彈${r.hitWho ? '打到別人' : `打到 ${r.got} m 的地方`}`) || first;
  if (!r.person && r.hitWho && r.deg > (G.touch ? 9 : 2.5)) first = bad(G, `${where}：自動瞄準帶太遠`, `準星沒有對到人，子彈被帶到 ${r.deg} 度外的人身上`) || first;
  if (r.muzzle > LIMIT.muzzle) first = bad(G, `彈道不是從槍口出來（${r.key}）`, `起點離槍口 ${r.muzzle} 公分`) || first;
  if (r.tip > LIMIT.tip) first = bad(G, `槍口的位置不在槍的最前端（${r.key}）`, `差 ${r.tip} 公分`) || first;
  if (first) { const file = join(OUT, `${G.device}-${where}-${fails.length}.png`.replace(/[\s/]+/g, '_')); await G.shot(file); fails.at(-1).shot = file; }
};
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SPOTS = [['3 號櫃檯', 0, 1.05], ['櫃檯裡走道', -3, 2.2], ['大廳中間', 0, -7], ['門口', 1.5, -11.5], ['騎樓', 1.5, -16.2]];

async function volley(G, gun, n) {
  const { page } = G, r = rng(SEED * 97 + G.n * 13 + (G.touch ? 5 : 0)); await page.evaluate(() => B.alone());
  await page.evaluate((k) => { K.W.debug('equip', null); K.W.debug('equip', k); K.W.debug('ready'); }, gun);
  await G.run(0.6);
  // 四個位置往四面八方：遠近、牆、玻璃、家具都會碰到
  for (const [where, x, z] of SPOTS) for (let i = 0; i < n; i++) { const s = await shoot(G, where, x, z, where === '騎樓' ? (r() - 0.5) * 1.8 : r() * Math.PI * 2 - Math.PI, (r() - 0.55) * (where === '騎樓' ? 0.4 : 0.9)); /* 騎樓：朝馬路打，裂痕不能浮在半空 */ await judge(G, s, s && !s.sky ? (s.dist < 3 ? '近（3 公尺內）' : s.dist < 8 ? '中（3～8 公尺）' : '遠（8 公尺外）') : where); }
  // 櫃檯邊：從下往上找準星剛好離開櫃檯的那個角度，往上、往下各偏一點打
  for (const yaw of [0, 0.35, -0.35]) {
    const edge = await page.evaluate(async (y) => { let was = null; await B.face(0, 1.05, y, -0.4); const at = (p) => { K.P.pitch = p; K.g.camera.rotation.x = p; K.g.camera.updateMatrixWorld(true); return B.cross().dist ?? 40; }; for (let p = -0.75; p < 0.15; p += 0.02) { const d = at(p); if (was !== null && d - was > 1.5) return p; was = d; } return null; }, yaw);
    if (edge === null) continue; for (const d of [-0.035, -0.02, 0.005, 0.015]) await judge(G, await shoot(G, '櫃檯邊', 0, 1.05, yaw, edge + d), '櫃檯邊');
  }
  // 玻璃：找得到的每一片透明的大片玻璃，同一個地方打兩槍（第一槍要擋住）
  const glass = await page.evaluate(() => { const V = K.V, out = []; K.g.scene.traverseVisible((o) => { if (!o.isMesh || !B.solid(o) || !(o.material.transparent && (o.material.opacity ?? 1) < 0.6) || !o.geometry?.attributes.position || o.isInstancedMesh) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld), s = b.getSize(new V()); if (Math.max(s.x, s.z) < 0.5 || s.y < 0.4 || b.max.z < -20) return; const c = b.getCenter(new V()); out.push([c.x + 0.07, c.y, c.z, s.z < s.x]); }); return out.slice(0, 14); });
  for (const [x, y, z, flat] of glass) for (const again of [0, 1]) { const px = flat ? x : x - 1.8 * Math.sign(x || 1), pz = flat ? z + 1.8 : z; await judge(G, await shoot(G, '玻璃', px, pz, Math.atan2(-(x - px), -(z - pz)), Math.atan2(y - 1.62, 1.8)), '玻璃'); }
  // 鐵門：關到底、關一半
  for (const open of [0, 0.5]) { await page.evaluate(async (o) => { const s = K.s; s.gateAnim = null; s.branch.anchors.gate.set(o); s.onStaticChange?.(); s.refreshTargets?.(); await K.run(0.1); }, open); const z = await page.evaluate(() => { const v = new K.V(); K.s.branch.anchors.gate.group.getWorldPosition(v); return v.z; }); for (const [x, up] of [[0, open ? 0.35 : -0.1], [-0.8, open ? 0.3 : 0.1], [0.9, open ? 0.32 : -0.25]]) await judge(G, await shoot(G, open ? '鐵門關一半' : '鐵門關上', x, z + 3, 0, up), open ? '鐵門關一半' : '鐵門關上'); }
  await page.evaluate(() => { K.s.branch.anchors.gate.set(1); K.s.onStaticChange?.(); });
}
async function people(G) { // 人：正中間、頭、旁邊一點點
  const { page } = G;
  await page.evaluate(async () => { K.W.debug('equip', null); await K.guest('uncle', { who: '開計程車的大哥' }); K.W.debug('equip', 'pistol'); K.W.debug('ready'); await K.run(0.6); });
  for (const [where, dx, dy] of [['人的頭', 0, 0], ['人的胸口', 0, -0.35], ['人的旁邊', 0.75, 0]]) {
    const q = await page.evaluate(async ([ex, ey]) => { if (!K.s.svc) await K.guest('uncle', { who: '開計程車的大哥' }); if (!K.s.svc) return null; K.P.pos.set(0, 0, 1.05); const h = K.head(K.s.svc.customer.person); h.x += ex; h.y += ey; K.look(h); return [K.P.yaw, K.P.pitch]; }, [dx, dy]);
    if (q) await judge(G, await shoot(G, where, 0, 1.05, q[0], q[1]), where);
    await page.evaluate(async () => { K.s.police.calls = []; await K.run(1); });
  }
}
// 長輩打不下去：準星停在胸口一秒再開槍，子彈不能少、人不能倒
async function elders(G) {
  for (const [arch, who] of [['uncle', '退休阿伯'], ['grandma', null]]) {
    const at = await G.page.evaluate(async ([arch, who]) => { await K.fresh(); K.W.debug('equip', null); await K.guest(arch, who ? { who, fragile: true } : {}); const c = window.__elder = K.s.svc?.customer; if (!c) return null; K.W.debug('equip', 'pistol'); K.W.debug('ready'); for (let i = 0; i < 20; i++) { const h = K.head(c.person); h.y -= 0.3; K.look(h); await K.run(0.05); } return { who: c.event?.who, ammo: K.W.ammo.pistol, shots: K.W.shots, guarded: K.W.after.protects({ kind: 'customer', customer: c, person: c.person }) }; }, [arch, who]);
    if (!at) { bad(G, '長輩：叫不到人，沒測到', who ?? arch); continue; }
    if (G.touch) await G.I.fire(); else await G.I.fire('f'); await G.run(0.4);
    const r = await G.page.evaluate(() => ({ ammo: K.W.ammo.pistol, shots: K.W.shots, dead: !!__elder.dead, last: K.W.last })); G.elders = (G.elders ?? 0) + 1;
    if (!at.guarded || r.dead || r.ammo < at.ammo || r.shots > at.shots) bad(G, '長輩：槍打得下去', `${at.who}：受保護 ${at.guarded}、倒下 ${r.dead}、子彈 ${at.ammo}→${r.ammo}`);
  }
}
await Promise.all(DEVICES.map(async (device) => {
  const G = await openGame(browser, { base, seed: SEED, touch: device === 'phone' }); G.device = device; G.touch = device === 'phone'; G.n = 1;
  await G.page.evaluate(AIM); await G.page.evaluate(async () => { K.empty(); await K.run(0.3); });
  if (!opt.people) { await volley(G, 'pistol', G.touch ? Math.ceil(N / 3) : N); await volley(G, 'shotgun', Math.ceil(N / 6)); }
  await G.page.evaluate(() => K.fresh()); await people(G); await elders(G);
  for (G.n = 2; G.n <= SHIFTS && !opt.people; G.n++) { await G.nextShift(); await G.page.evaluate(async () => { K.empty(); await K.run(0.3); }); await volley(G, 'pistol', 3); }
  for (const e of G.page.jsErrors) bad(G, `JS 錯誤：${e.slice(0, 80)}`, e);
  await G.ctx.close();
}));
await browser.close();

// ---------- 結果 ----------
const q = (l, p) => (l.length ? l.slice().sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))] : null), good = rows.filter((r) => !r.none && !r.near && !r.passed), through = rows.filter((r) => r.passed).length;
console.log(`打了 ${rows.length} 槍（其中 ${through} 槍從裂開的玻璃穿過去，不算差距），${((Date.now() - t0) / 1000).toFixed(0)} 秒\n`);
console.log('| 位置 | 槍數 | 差幾公分（中位） | 最大 | 差幾度（最大） | 超過標準 |\n|---|---|---|---|---|---|');
const group = (r) => (['櫃檯邊', '玻璃', '鐵門關上', '鐵門關一半', '人的頭', '人的胸口', '人的旁邊'].includes(r.where) ? r.where : r.sky ? '沒有東西' : r.dist < 3 ? '近（3 公尺內）' : r.dist < 8 ? '中（3～8 公尺）' : '遠（8 公尺外）');
for (const w of ['近（3 公尺內）', '中（3～8 公尺）', '遠（8 公尺外）', '櫃檯邊', '玻璃', '鐵門關上', '鐵門關一半', '人的頭', '人的胸口', '人的旁邊']) { const l = good.filter((r) => group(r) === w); if (l.length) console.log(`| ${w} | ${l.length} | ${q(l.map((r) => r.cm), 0.5)} | ${Math.max(...l.map((r) => r.cm))} | ${Math.max(...l.map((r) => r.deg))} | ${/^人/.test(w) ? l.filter((r) => r.person && r.same !== true).length : l.filter((r) => r.cm > LIMIT.cm && !r.hitWho).length} |`); }
for (const k of new Set(good.map((r) => r.key))) for (const d of DEVICES) { const l = good.filter((r) => r.key === k && r.device === d); if (l.length) console.log(`${k}（${d}）：彈道起點離槍口 中位 ${q(l.map((r) => r.muzzle), 0.5)}、最大 ${Math.max(...l.map((r) => r.muzzle))} 公分；槍口離槍的最前端 ${q(l.map((r) => r.tip), 0.5)} 公分`); }
console.log(fails.length ? `\n${fails.length} 種問題` : '\n全過'); for (const f of fails.sort((a, b) => b.n - a.n)) console.log(`✗ ${f.key}　${f.n} 次\n     例：${f.text}\n     截圖：${f.shot ?? '—'}`);
if (opt.json) writeFileSync(opt.json, JSON.stringify({ rows, fails }, null, 1));
process.exit(fails.length ? 1 : 0);
