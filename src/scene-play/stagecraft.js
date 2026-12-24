// 對手戲的「道具和特效」：劇本每一句可以多兩個欄位，這裡照著演。只看欄位，不認得是哪一段戲。
//   "prop": "whistle"            從這句開始手上拿著，直到換別的或 "prop": ""。寫在 cast.npc.prop 就是一進場就拿著
//   "fx": "cash" 或 ["tears", "drop:pen,mouse"]     這句話一開始就演；前面加「npc.」「boss.」「crowd.」是別人演，沒寫就是講的人自己
// 有哪些 fx、各要寫什麼，見 docs/scenes/README.md。特效的時間跟著遊戲的 dt（暫停就停住），收場一律走 end()。
// 參考：逆轉裁判（姿勢先行、道具只做一個笑點、撐到下一句才變臉）、漫符（眼淚噴泉、頭頂冒煙）、模擬市民（動作和道具靠掛點分開，互相搭配）。
import * as THREE from 'three';
import '../characters/stage-moves.js';
import { FLING, RIP, REACH, BOW } from '../characters/stage-moves.js';
import { facePatch } from '../characters/head.js';
import { COUNTER_TOP } from '../scene/branch.js';
import { LOW } from '../game/quality.js';
import { GEAR, make, sheet, register, known, isPaper } from './gear.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a);
const v = V(), w = V(), q = new THREE.Quaternion(), e = new THREE.Euler();
const smooth = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const LITTER = LOW ? 22 : 44; // 地上最多留幾樣，超過就收掉最舊的
const DECK = COUNTER_TOP + 0.062, BOSS = V(-1.22, 0, 1.3), SKID = 1.15, ASIDE = V(0.4, 0, 1.0); // ASIDE：看襄理鞠躬時你往後站開，才看得到側面

// 水滴和煙：一池共用的小球，不管幾個人在哭都是兩個 draw call
class Bits {
  constructor(scene, n, mat) {
    this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), mat, n); this.m.frustumCulled = false; this.m.visible = false; this.m.userData.noCollide = true; this.m.raycast = () => {};
    this.L = []; this.n = n; this.scene = scene; this.o = new THREE.Object3D(); scene.add(this.m);
  }
  add(at, vel, r, ttl, o = {}) { if (this.L.length >= this.n) this.L.shift(); this.L.push({ p: at.clone(), v: vel.clone(), r, ttl, t: 0, g: 9.8, grow: 0, ...o }); }
  tick(dt) {
    let i = 0; const { o, m } = this;
    this.L = this.L.filter((b) => (b.t += dt) < b.ttl);
    for (const b of this.L) {
      b.v.y -= b.g * dt; if (b.drag) b.v.multiplyScalar(Math.exp(-b.drag * dt)); b.p.addScaledVector(b.v, dt);
      const k = b.t / b.ttl, r = b.r * (1 + b.grow * k) * Math.min(1, b.t * 14) * (k > 0.7 ? (1 - k) / 0.3 : 1);
      o.position.copy(b.p); o.scale.setScalar(r); o.quaternion.identity();
      if (b.g > 1) { o.scale.y = r * (1 + Math.min(1.6, b.v.length() * 0.7)); o.quaternion.setFromUnitVectors(UP, w.copy(b.v).normalize()); }
      o.updateMatrix(); m.setMatrixAt(i++, o.matrix);
    }
    m.count = i; m.visible = i > 0; m.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.m); this.m.geometry.dispose(); this.m.material.dispose(); this.m.dispose(); }
}
const UP = V(0, 1, 0);

export class Craft {
  constructor(play) {
    this.play = play; this.s = play.s; this.p = play.p; this.timers = []; this.live = []; this.held = new Map(); this.table = new Map(); this.on = true;
    register(this.m);
    const start = play.def.cast.npc?.prop; if (start) this.hold(this.p, start);
  }
  get m() { return this.s.react?.mayhem; }
  get P() { return this.s.projectiles; }
  later(t, fn) { this.timers.push({ t, fn }); }
  sound(name, at, o) { this.m?.sound?.one?.('戲:' + name, name, at ?? this.p.group.position, { prio: 2, force: true, volume: 0.9, ...o }); }
  // 每格做的事：回 true 就是做完了
  run(fn, off = null) { const a = { fn, off }; this.live.push(a); return a; }
  stop(a) { const i = this.live.indexOf(a); if (i >= 0) { this.live.splice(i, 1); a.off?.(); } }

  tick(dt) {
    for (let i = this.timers.length - 1; i >= 0; i--) if ((this.timers[i].t -= dt) <= 0) this.timers.splice(i, 1)[0].fn();
    for (const a of [...this.live]) if (a.fn(dt)) this.stop(a);
    this.wet?.tick(dt); this.smoke?.tick(dt);
  }

  // ---------- 一句話 ----------
  parse(l) { return [l.fx ?? []].flat().map((t) => { const [, who, name, arg] = /^(?:(\w+)\.)?(\w+)(?::(.*))?$/.exec(t); return { who, name, arg: arg?.split(',') ?? [] }; }); }
  who(name) { const pl = this.play; return name === 'npc' ? this.p : name === 'boss' ? (this.s.bossAway ? null : this.s.boss) : name === 'peipei' ? this.s.coworker : name === 'guard' ? this.s.guard : name === 'crowd' ? pl.guest?.c.person ?? pl.fan?.person : null; }
  line(l, o) {
    if (o.person && this.crying?.p === o.person) this.dry();
    const b = this.last; if (b && b !== o.person && b !== this.p && !this.offer && /^stage_/.test(b.action ?? '')) b.setAction('idle');
    if (o.person) this.last = o.person;
    if (l.prop !== undefined && o.person) this.hold(o.person, l.prop);
    if (this.offer && o.person === this.p && l.who === 'npc') this.accept(this.p); // 襄理捧著的，下一句他就拿走
    for (const f of this.parse(l)) { const p = f.who ? this.who(f.who) : o.person; if (p && f.who && p !== o.person) this.show(p, null, 0.16, 0); this['$' + f.name]?.(p, f.arg, l); }
  }
  // 這句的動作歸我演：原本的 act 就不用再做一次
  owns(l) { return this.parse(l).some((f) => (!f.who || f.who === l.who) && /^(cash|coins|scatter|dump|drop|tear|stick|give|take|gift)$/.test(f.name)); }

  // ---------- 襄理從辦公室跑出來 ----------
  cue(node) { if (!this.boss && (node.lines ?? []).some((l) => this.parse(l).some((f) => /^(gift|enter|bows)$/.test(f.name) && (f.who ?? l.who) === 'boss'))) this.fetch(); }
  fetch() {
    const s = this.s, b = this.boss = { here: false, wait: 0 };
    if (s.bossAway || !s.boss) { b.here = true; return; }
    if (s.bossState !== 'office') { b.here = true; b.near = true; return; } // 他本來就在外面
    s.bossState = 'scene'; b.out = true;
    const W = s.bossWalker, last = V(-2.6, 0, 1.95), dir = BOSS.clone().sub(last).normalize(), from = BOSS.clone().addScaledVector(dir, -SKID); b.speed = W.speed; W.speed = 3.7;
    const at = s.boss.group.position, door = s.branch.anchors.bossDoor;
    W.go([...(at.distanceTo(door) < 1 ? [] : [door]), last, from], () => {
      // 鞋子煞不住，最後一段是滑過來的
      const g = s.boss.group, z = g.position.clone(); let t = 0; W.path = []; W.yaw = Math.atan2(dir.x, dir.z); s.boss.setAction('stage_slide'); s.boss.setExpression('shocked');
      this.sound('slide_whistle_down', z, { volume: 0.55, rate: 1.35 }); this.m?.puff?.(z.clone().setY(0.04), 6);
      this.run((dt) => { t += dt; const k = Math.min(1, t / 0.62); g.position.lerpVectors(z, BOSS, 1 - (1 - k) ** 2); if (k < 1) return false; W.yaw = Math.atan2(this.p.group.position.x - BOSS.x, this.p.group.position.z - BOSS.z); b.here = true; if (s.boss.action === 'stage_slide') s.boss.setAction('idle'); return true; });
    }, 'run');
    s.boss.setAction('run');
  }
  // 輪到襄理講、人還沒到：等他，最多 5 秒
  late(l, dt) { const b = this.boss; if (l.who !== 'boss' || !b || b.here || (b.wait += dt) > 5) return false; this.show(this.s.boss, null, 0.12, ASIDE); return true; }

  // ---------- 鏡頭：看人和道具的中間，身體往後仰一點 ----------
  show(p, prop, size = 0.12, back = 0.5) {
    const R = this.play.rig; if (!R?.stage) return;
    R.stage(p, size, back, prop ? (h) => { prop.getWorldPosition(v); h.copy(p.group.position).setY(0.92).lerp(v, 0.55); } : null);
  }

  // ---------- 手上拿的 ----------
  hold(p, name) {
    const old = this.held.get(p); if (old) { old.mesh.removeFromParent(); this.held.delete(p); if (p.gear?.mesh === old.mesh) p.gear = null; }
    if (!name || !p?._model) return null;
    if (name === 'belly') { const g = bump(p); p._model.torso.add(g); const it = { mesh: g, name }; this.held.set(p, it); return it; }
    const G = GEAR[name] ?? {}, mesh = make(name), i = G.left ? 0 : 1, hand = p._model.arms[i].hand;
    const root = new THREE.Group(); root.add(mesh); hand.add(root); root.position.set(i ? -0.012 : 0.012, -0.085, 0.03); mesh.traverse((o) => { o.castShadow = false; });
    const it = { mesh: root, name, side: i ? 1 : -1 }; this.held.set(p, it); p.gear = { mesh: root, name: G.name ?? name, id: name, hit: G.hit, side: it.side, live: G.live }; // 打起來（game/rage.js）也用這一個
    // 道具永遠朝著人的前方站直，不跟著手腕亂轉；揮的時候才跟著手
    it.a = this.run(() => upright(p, it), null); upright(p, it);
    return it;
  }
  // 手上的掉到地上（被打、被搶）
  fumble(p) {
    const it = this.held.get(p); if (!it) return; const at = it.mesh.getWorldPosition(V()); this.hold(p, ''); if (GEAR[it.name]?.live) return;
    this.litter(make(it.name), GEAR[it.name]?.kind ?? it.name, at, V(rnd(-0.5, 0.5), 1, rnd(0.2, 0.6)));
  }

  // ---------- 掉在地上、桌上（可以撿、可以丟，太多會收掉最舊的） ----------
  litter(mesh, kind, at, vel, spin) {
    const P = this.P; if (!P?.spawn) return null;
    mesh.traverse((o) => { if (o.isMesh) o.castShadow = !LOW; });
    const p = P.spawn(kind, at, vel, { mesh, ttl: 150, spin }), all = this.m.litter = (this.m.litter ?? []).filter((x) => !x.dead);
    all.push(p); this.m.catches?.looseList.push(p);
    while (all.length > LITTER) P.remove(all.shift());
    return p;
  }
  // 朝鏡頭灑一把
  spray(kind, n, from, speed, wide = 0.9) {
    const to = this.s.camera.position.clone().setY(1.35).sub(from).setY(0).normalize();
    for (let i = 0; i < n; i++) {
      const u = V(to.x * rnd(0.35, 1.1) + rnd(-wide, wide), rnd(0.25, 1.25), to.z * rnd(0.35, 1.1) + rnd(-wide, wide) * 0.5).multiplyScalar(speed * rnd(0.6, 1));
      const m = make(kind); m.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); this.litter(m, GEAR[kind].kind ?? kind, from.clone().add(V(rnd(-0.06, 0.06), rnd(-0.04, 0.04), 0)), u);
    }
  }

  // ---------- fx ----------
  // 整疊鈔票甩過來。cash:20 是幾張
  $cash(p, [n]) {
    if (!p) return; p.setAction('stage_fling'); const it = this.hold(p, 'cash');
    this.later(FLING, () => {
      const at = p.getHandPosition(V(), 1); if (it && this.held.get(p) === it) this.hold(p, ''); at.y = Math.max(at.y, 1.35);
      this.spray('bill', Math.min(+(n ?? 18), LOW ? 16 : 26), at, 3.3); this.sound('throw_whoosh', at); this.sound('paper_flutter', at, { volume: 1 }); this.play.rig?.jolt?.(0.2, 0.02);
    });
  }
  // 一把零錢砸過來
  $coins(p, [n]) {
    if (!p) return; p.setAction('stage_fling');
    this.later(FLING, () => { const at = p.getHandPosition(V(), 1), to = this.s.camera.position.clone().sub(at).normalize();
      for (let i = 0; i < +(n ?? 15); i++) this.P.spawn('coin', at, V(to.x + rnd(-0.35, 0.35), to.y + rnd(0.1, 0.6), to.z * rnd(0.5, 1)).multiplyScalar(rnd(2.4, 4.4)), { pool: 'coin', color: i % 3 ? 0xd9b44a : 0xc9ccd2 });
      this.sound('throw_whoosh', at); this.sound('coin_spill', at, { volume: 1 }); });
  }
  // 衣服裡掉出來，蹦到櫃檯上。drop:penholder,mouse
  $drop(p, list) {
    if (!p) return; p.setAction('stage_shake'); p.setExpression('shocked'); if (this.held.get(p)?.name === 'belly') this.hold(p, '');
    list.forEach((k, i) => this.later(0.22 + i * 0.2, () => {
      const g = p.group.position, out = g.z < 0.6 ? 1 : -1, at = V(g.x + rnd(-0.08, 0.08), 1.16, g.z + 0.2 * out);
      this.litter(make(k), GEAR[k].kind ?? k, at, V(rnd(-0.55, 0.55), rnd(1.5, 2.1), rnd(0.75, 1.25) * out)); this.sound(i % 2 ? 'o_plastic_1' : 'clatter_small', at, { volume: 0.7, rate: rnd(0.9, 1.3) });
    }));
  }
  // 整包倒出來。dump:wallet,candy,…
  $dump(p, list) {
    if (!p) return; p.setAction('stage_dump');
    list.forEach((k, i) => this.later(0.4 + i * 0.09, () => { const at = p.getHandPosition(V(), i % 2 ? 1 : -1); at.z += 0.12; this.litter(make(k), GEAR[k].kind ?? k, at, V(rnd(-0.9, 0.9), rnd(0, 0.7), rnd(0.4, 1.1))); if (i % 2 === 0) this.sound('clatter_small', at, { volume: 0.6, rate: rnd(0.9, 1.4) }); }));
  }
  // 灑出來：scatter:sample,10
  $scatter(p, [k, n]) { if (!p) return; p.setAction('stage_fling'); this.later(FLING, () => { const at = p.getHandPosition(V(), 1); at.y = Math.max(at.y, 1.3); this.spray(k, Math.min(+(n ?? 8), LOW ? 8 : 14), at, 2.8); this.sound('throw_whoosh', at); this.sound('o_paper_1', at); }); }

  // 跑出來 → 滑一下 → 九十度鞠躬 → 雙手奉上。gift:eggroll
  $gift(p, [k]) {
    if (!p) return; const mesh = make(k), a = V(), b = V(); let t = 0; p.setAction('stage_offer'); p.setExpression('sad'); mesh.scale.setScalar(0.01); this.s.scene.add(mesh);
    this.offer = { p, k, mesh }; this.show(p, mesh, 0.1, ASIDE); this.sound('whoosh_heavy', p.group.position, { volume: 0.5 });
    this.later(BOW, () => { this.play.rig?.jolt?.(0.15, 0.015); this.sound('cloth_rustle', p.group.position); });
    this.offer.a = this.run((dt) => { t += dt; p.getHandPosition(a, 1); p.getHandPosition(b, -1); mesh.position.copy(a).add(b).multiplyScalar(0.5); mesh.position.y += 0.035; mesh.rotation.y = p.group.rotation.y + Math.PI; mesh.scale.setScalar(Math.max(0.01, smooth(t / 0.2))); return false; }, () => mesh.removeFromParent());
  }
  // 舉著東西衝出來，不鞠躬。enter 或 enter:cash3
  $enter(p, [k]) { if (!p) return; if (k) { this.hold(p, k); p.setAction('stage_raise'); } this.show(p, null, 0.14, ASIDE); }
  $bows(p) { if (!p) return; p.setAction('stage_bows'); this.show(p, null, 0.13, ASIDE); }
  // 對方把捧著的拿走，抱在手上
  accept(p) {
    const o = this.offer; this.offer = null; if (!o) return; const from = o.mesh.position.clone(), r = o.mesh.rotation.y; this.stop(o.a); this.s.scene.add(o.mesh); let t = 0; const to = V();
    this.sound('cloth_rustle', from); this.prize = o.k;
    this.run((dt) => { t += dt; const k = Math.min(1, t / 0.42); p.getHandPosition(to, -1); to.y += 0.02; o.mesh.position.lerpVectors(from, to, smooth(k)); o.mesh.position.y += Math.sin(k * Math.PI) * 0.22; o.mesh.rotation.y = r + (p.group.rotation.y - r) * k; if (k < 1) return false; this.carry(p, o.k); return true; }, () => o.mesh.removeFromParent());
    this.later(0.35, () => { if (this.s.boss === o.p && this.on) { o.p.setAction('stage_bows'); this.later(1.6, () => o.p.setAction('beg')); } });
  }
  // 夾在腋下
  carry(p, name) { const it = this.hold(p, name); if (!it) return; this.stop(it.a); it.arm = true; const m = it.mesh; p._model.torso.add(m); m.scale.setScalar(0.8); m.position.set(-0.285, 0.14, 0.05); m.rotation.set(0, Math.PI / 2, 0.06); }

  // 眼淚：兩道噴泉，下一句就收乾
  $tears(p) {
    if (!p) return; this.dry(); p.setAction('stage_sob'); p.setExpression('sad'); this.#wet(); let n = 0;
    const a = this.run((dt) => { for (n += dt * (LOW ? 34 : 52); n > 1; n--) { const s = Math.random() < 0.5 ? -1 : 1; this.#face(p, s * 0.034, 0.012, 0.1, v); this.#dir(p, s * rnd(0.35, 0.75), rnd(0.75, 1.15), rnd(0.3, 0.55), w); this.wet.add(v, w.multiplyScalar(1.5), rnd(0.008, 0.013), 0.6); } return false; });
    this.crying = { p, a }; this.sound('sniffle_keys', p.group.position, { volume: 0.6 });
  }
  dry() { const c = this.crying; if (!c) return; this.crying = null; this.stop(c.a); c.p.setAction('stage_wipe'); c.p.setExpression('smug'); this.sound('cloth_rustle', c.p.group.position, { volume: 0.4, rate: 1.4 }); }
  // 口水。spit 是講話噴的，spit:beans 噴枸杞，spit:mist 是酒精噴霧
  $spit(p, [k]) {
    if (!p) return; this.#wet(); const mist = k === 'mist';
    for (const t of mist ? [0.25, 0.6, 0.95] : [0.3, 0.75, 1.25]) this.later(t, () => {
      if (mist) p.getHandPosition(v, 1); else this.#face(p, 0, -0.05, 0.12, v); const to = this.s.camera.position.clone().sub(v).normalize();
      for (let i = 0; i < (mist ? 14 : 12); i++) this.wet.add(v, V(to.x + rnd(-0.32, 0.32), to.y + rnd(-0.08, 0.34), to.z + rnd(-0.2, 0.2)).multiplyScalar(rnd(1.3, 2.7)), mist ? rnd(0.004, 0.007) : rnd(0.005, 0.011), rnd(0.35, 0.6), mist ? { g: 2, drag: 2 } : {});
      if (k && !mist) for (let i = 0; i < 3; i++) this.litter(make(k), GEAR[k].kind ?? k, v.clone(), V(to.x + rnd(-0.4, 0.4), rnd(0.2, 0.8), to.z).multiplyScalar(rnd(1.2, 2)));
      if (mist) this.sound('spray_hiss', v, { volume: 0.6, rate: 1.3 });
    });
  }
  // 臉紅（blush）、臉紅加頭頂冒煙（steam）
  $blush(p) { this.#red(p, 0.5); }
  $steam(p) {
    if (!p) return; this.#red(p, 0.72); this.smoke ??= new Bits(this.s.scene, LOW ? 20 : 36, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62, depthWrite: false })); let n = 0, t = 0;
    this.run((dt) => { t += dt; for (n += dt * (LOW ? 10 : 17); n > 1; n--) { const s = Math.random() < 0.5 ? -1 : 1; this.#face(p, s * 0.1, 0.05, 0, v); this.#dir(p, s * rnd(0.6, 0.9), rnd(0.5, 1), 0, w); this.smoke.add(v, w.multiplyScalar(0.55), rnd(0.016, 0.026), 0.95, { g: -0.7, drag: 2.2, grow: 2.2 }); } return t > 2.6; });
    this.sound('spray_hiss', p.group.position, { volume: 0.5, rate: 0.8 });
  }
  $fume(p) { // 手上的東西冒煙
    if (!p) return; const it = this.held.get(p); this.smoke ??= new Bits(this.s.scene, LOW ? 20 : 36, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62, depthWrite: false })); let n = 0, t = 0;
    this.run((dt) => { t += dt; for (n += dt * 12; n > 1; n--) { if (it) it.mesh.getWorldPosition(v); else p.getHandPosition(v, 1); v.y += 0.12; v.x += rnd(-0.05, 0.05); this.smoke.add(v, V(rnd(-0.1, 0.1), 0.35, 0), rnd(0.014, 0.022), 1, { g: -0.4, drag: 1.5, grow: 2 }); } return t > 2.8; });
  }
  #red(p, max) {
    if (!p?._model) return; this.reds ??= new Map(); if (this.reds.has(p)) return;
    const mesh = new THREE.Mesh(facePatch(0, -0.012, 0.15, 0.17, 0, 0.0045), new THREE.MeshBasicMaterial({ map: glow(), color: 0xff2a1a, transparent: true, opacity: 0, depthWrite: false })); mesh.renderOrder = 3; p._model.head.add(mesh); let t = 0;
    this.reds.set(p, this.run((dt) => { t += dt; mesh.material.opacity = max * smooth(t / 0.5) * (1 - smooth((t - 5) / 1.5)); return t > 6.5; }, () => { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); this.reds.delete(p); }));
  }
  #wet() { this.wet ??= new Bits(this.s.scene, LOW ? 40 : 72, new THREE.MeshStandardMaterial({ color: 0x9fdcff, emissive: 0x3a8fc4, emissiveIntensity: 0.45, roughness: 0.08, transparent: true, opacity: 0.86 })); }
  #face(p, x, y, z, out) { const h = p._model?.head; if (h) return h.localToWorld(out.set(x, y, z)); return p.getHeadPosition(out); }
  #dir(p, x, y, z, out) { return out.set(x, y, z).applyAxisAngle(UP, p.group.rotation.y); }

  // 撕成兩半。tear:fine；tear:fine,charm 是撕完手上留下後面那張（貼的時候用）
  $tear(p, [k = 'paper']) {
    if (!p?._model) return; p.setAction('stage_rip'); this.hold(p, ''); const one = sheet(k), a = V(), b = V(); this.s.scene.add(one); let t = 0; one.visible = false;
    this.show(p, null, 0.17, 0);
    this.run((dt) => {
      t += dt; p.getHandPosition(a, 1); p.getHandPosition(b, -1); one.visible = t > 0.12; one.position.copy(a).add(b).multiplyScalar(0.5); one.position.y += 0.05; one.rotation.y = p.group.rotation.y; if (t < RIP) return false;
      this.sound('paper_flap', one.position, { volume: 1, rate: 1.5 }); this.sound('cloth_rustle', one.position, { rate: 1.9 });
      [a, b].forEach((h, i) => { const half = sheet(k), s = i ? -1 : 1; half.scale.x = 0.5; const at = h.clone(); let u = 0; this.s.scene.add(half); this.run((d) => { u += d; p.getHandPosition(at, s); half.position.copy(at); half.position.y += 0.05; half.rotation.set(0, p.group.rotation.y, -s * Math.min(0.5, u * 3)); if (u < 0.5) return false; this.litter(half, 'dm', at, V(s * rnd(0.3, 0.7), 0.7, rnd(0.4, 0.8))); return true; }); });
      return true;
    }, () => one.removeFromParent());
  }
  // 貼。stick:fine 貼在你窗口旁的玻璃上；stick:charm,boss 貼在襄理額頭
  $stick(p, [k = 'paper', on]) {
    if (!p) return; p.setAction('stage_stick'); this.hold(p, ''); const m = sheet(k), face = on && this.who(on); if (face) { const h = face._model?.head; this.later(0.42, () => { if (!h) return; h.add(m); m.position.set(0, 0.012, 0.106); m.scale.setScalar(0.8); let t = 0; this.sound('slap', p.group.position, { volume: 0.7, rate: 1.3 }); this.run((dt) => { t += dt; m.rotation.x = -0.12 - 0.22 * Math.max(0, Math.sin(t * 4.2)); return false; }, () => m.removeFromParent()); this.show(face, null, 0.2, 0.2); }); return; }
    const to = V(p.group.position.x - 0.93, 1.47, -0.247), from = V(); let t = 0, at = null; this.s.scene.add(m); // 櫃檯側邊那片玻璃，朝著你
    this.play.rig?.stage?.(p, 0.13, 0.1, (h) => h.lerp(to, 0.5));
    this.run((dt) => { t += dt; if (t < 0.3) { p.getHandPosition(m.position, 1); from.copy(m.position); return false; } const j = Math.min(1, (t - 0.3) / 0.12); m.position.lerpVectors(from, to, j); m.rotation.z = 0.12 * j; m.scale.setScalar(1 + 0.25 * j); if (j < 1) return false; at = true; this.sound('slap', to, { volume: 0.8, rate: 1.25 }); this.play.rig?.jolt?.(0.15, 0.015);
      const L = this.m.stuck = (this.m.stuck ?? []).filter((x) => x.parent); L.push(m); if (L.length > 5) L.shift().removeFromParent(); return true; }, () => { if (!at) m.removeFromParent(); });
  }

  // 遞過來放在你桌上；收走。give:letter、take:letter
  $give(p, [k]) {
    const you = !p; if (p) p.setAction('stage_give'); const m = isPaper(k) ? sheet(k, 0.15, 0.2) : make(k), from = V(), n = this.table.size, to = V((p?.group.position.x ?? 0) + 0.2 - n * 0.24, DECK, 0.02), flat = isPaper(k); let t = 0; this.s.scene.add(m); this.table.get(k)?.removeFromParent(); this.table.set(k, m);
    if (p) this.hold(p, ''); this.run((dt) => { t += dt; if (p && t < REACH) { p.getHandPosition(m.position, 1); from.copy(m.position); m.rotation.y = p.group.rotation.y; return !m.parent; } if (you && t <= dt) from.copy(this.s.camera.position).add(V(0.15, -0.45, -0.2)); const j = smooth((t - (you ? 0 : REACH)) / 0.35); m.position.lerpVectors(from, to, j); m.position.y += Math.sin(j * Math.PI) * 0.08; m.rotation.x = flat ? -Math.PI / 2 * j : 0; if (j < 1) return false; this.sound(flat ? 'paper_slide' : 'o_plastic_2', to, { volume: 0.8 }); return true; });
  }
  $take(p, [k]) {
    if (!p) return; p.setAction('stage_give'); let m = this.table.get(k); if (!m) { m = isPaper(k) ? sheet(k, 0.15, 0.2) : make(k); m.position.set(p.group.position.x + 0.2, DECK, 0.02); if (isPaper(k)) m.rotation.x = -Math.PI / 2; this.s.scene.add(m); } this.table.delete(k);
    const from = m.position.clone(), h = V(); let t = 0; this.run((dt) => { t += dt; if (t < REACH) return false; const j = smooth((t - REACH) / 0.3); p.getHandPosition(h, 1); m.position.lerpVectors(from, h, j); m.rotation.x *= 1 - j; m.scale.setScalar(1 - 0.35 * j); if (t < REACH + 0.6) return false; this.sound('cloth_rustle', h, { volume: 0.6 }); return true; }, () => m.removeFromParent());
  }

  // ---------- 他贏了：得意一下才走 ----------
  gloat(end) {
    const p = this.p, c = this.play.c; if (!p._model || c.staff || c.dead) return 0;
    if (this.offer) this.accept(p);
    const kind = end.gloat ?? (this.prize || this.held.get(p)?.arm ? 'sniff' : ['dance', 'kiss', 'eyes', 'steal'][[...this.play.def.id + end.outcome].reduce((a, x) => a + x.charCodeAt(0), 0) % 4]);
    const act = { dance: 'dance', sniff: 'stage_sniff', kiss: 'stage_kiss', eyes: 'stage_eyes', steal: 'stage_steal' }[kind]; if (!act) return 0;
    p.setAction(act); p.setExpression(kind === 'dance' ? 'happy' : 'smug'); this.play.rig?.stage?.(p, kind === 'dance' ? 0.13 : 0.17, 0);
    let it = this.held.get(p); if (kind === 'sniff' && it) { it = this.hold(p, it.name); it.two = true; }
    if (kind === 'steal') { const m = make('candy'); m.position.set(p.group.position.x + 0.2, DECK, -0.34); m.scale.setScalar(1.6); this.s.scene.add(m); let t = 0; this.run((dt) => { t += dt; if (t > 0.86) p.getHandPosition(m.position, 1); return t > 1.35; }, () => m.removeFromParent()); this.later(0.86, () => this.sound('plastic_bag', m.position, { volume: 0.5, rate: 1.4 })); }
    if (kind === 'dance') this.sound('sting_tada', p.group.position, { volume: 0.45 });
    return kind === 'dance' ? 2.4 : 2.1;
  }

  // ---------- 收場：不管怎麼結束都走這裡，可以重複呼叫 ----------
  end(out) {
    if (!this.on) return; this.on = false; const war = /^war/.test(out), win = /^win/.test(out), p = this.p;
    this.timers.length = 0; this.crying = null;
    if (out === 'hit' || out === 'leave' && this.play.struck) this.fumble(p);
    for (const [who, it] of [...this.held]) if (who !== p || !(war || win || /^(back|left|leave)/.test(out))) this.hold(who, ''); else { this.held.delete(who); } // 走的時候、打起來的時候還拿著
    for (const a of [...this.live]) this.stop(a);
    if (this.offer) this.offer = null;
    for (const m of this.table.values()) m.removeFromParent(); this.table.clear();
    this.wet?.dispose(); this.smoke?.dispose(); this.wet = this.smoke = null;
    const b = this.boss; if (b?.out) { this.s.bossWalker.speed = b.speed ?? 1.3; if (!b.here) { this.s.bossWalker.path = []; } this.play.k.bossReturn(1400); }
  }
}
// 道具在手上怎麼擺：站直、朝前；兩手捧的放在兩手中間
const inv = new THREE.Quaternion(), mid = V();
function upright(p, it) {
  const m = it.mesh, hand = m.parent; if (!hand) return true;
  if (/^(rage_strike|windup|throw_fwd|stage_fling)$/.test(p.action ?? '')) { m.quaternion.setFromEuler(e.set(-1.9, 0, 0)); return false; } // 掄起來：跟著手臂
  hand.getWorldQuaternion(inv).invert(); q.setFromAxisAngle(UP, p.group.rotation.y); m.quaternion.copy(inv).multiply(q);
  if (it.two) { p.getHandPosition(mid, 1); p.getHandPosition(v, -1); mid.add(v).multiplyScalar(0.5); m.position.copy(hand.worldToLocal(mid)); }
  return false;
}
// 塞在衣服裡的肚子
function bump(p) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), new THREE.MeshStandardMaterial({ color: p._look.topColor ?? '#d98aa6', roughness: 0.85 })); m.position.set(0, 0.17, 0.085); m.scale.set(0.95, 0.88, 0.95); return m; }
let blob = null;
function glow() { if (blob) return blob; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 8, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.7, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return blob = new THREE.CanvasTexture(c); }
export { known };
