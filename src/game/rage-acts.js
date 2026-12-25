// 奧客的大動作，一次一個：拍桌、掃桌面、蹲上櫃檯、翻過來、繞進櫃檯衝到你面前、揪領帶、丟你、噴口水、躺地上、叫人來圍。
// 對手戲（src/scene-play/play.js 的 act）和平常發作（rage.js）用同一份。
// 用法：const a = new Acts(shift)；a.start(c, person, 'slam')；每格 a.tick(dt)；a.ready() 是「走到位了、可以接下一句」；a.stop() 把人放回原來的地方。
// 參考：GTA V 路人被惹到會推人、追人；RDR2 的對峙逐步升級；Shaun of the Dead 式的翻櫃檯。
import * as THREE from 'three';
import * as Props from './props.js';
import { COUNTER_TOP, STAFF_PASS } from '../scene/branch.js';
import '../characters/rage-moves.js';

export const ACTS = ['slam', 'sweep', 'climb', 'charge', 'grab_tie', 'throw_at_you', 'spit_word', 'lie_down', 'call_crowd'];
const V = (x, z) => new THREE.Vector3(x, 0, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (L) => L[Math.floor(Math.random() * L.length)];
const ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
export const INSIDE = 0.68;              // z 大於這個就是櫃檯裡面
const GX = (STAFF_PASS.minX + STAFF_PASS.maxX) / 2;
export const GATE = [V(GX, -1.4), V(GX, 1.05)]; // 側門：外、內
const AISLE = 1.98;                      // 櫃檯裡面的走道（椅子後面）
const DECK = COUNTER_TOP + 0.05;

// 從 from 走到 to 的整條路。大廳繞家具，櫃檯裡外只能走側門，裡面走椅子後面那條走道
export function way(s, from, to) {
  const inn = from.z > INSIDE, dest = to.z > INSIDE, out = [];
  const lobby = (a, b) => (s.crowd.aroundBelts ? s.crowd.aroundBelts(a, s.crowd.route(a, b)) : [b]);
  const aisle = (a, b) => (Math.abs(a.x - b.x) < 1.4 ? [b.clone()] : [V(a.x + Math.sign(b.x - a.x) * 0.6, AISLE), V(b.x - Math.sign(b.x - a.x) * 0.6, AISLE), b.clone()]);
  const door = Math.abs(from.x - GX) < 0.8 && from.z > -1.6 && from.z < 1.4; // 已經在側門中間：不要又走回門口（邊追邊重排路線時會原地打轉）
  if (inn && dest) return aisle(from, to);
  if (!inn && !dest) return door || (from.x > 8.1 && from.z > -1.3) ? [GATE[0].clone(), ...lobby(GATE[0], to)] : lobby(from, to);
  if (inn) out.push(...(door ? [] : aisle(from, GATE[1])), GATE[0].clone(), ...lobby(GATE[0], to));
  else out.push(...(door ? [] : lobby(from, GATE[0])), GATE[1].clone(), ...aisle(GATE[1], to));
  return out;
}
// 站到你面前多遠的地方（從他過來的那一邊）
export function beside(s, from, gap = 0.72) {
  const P = s.player.pos, inn = P.z > INSIDE;
  let dx = from.x - P.x, dz = (from.z - P.z) || 0.3;
  if (inn && from.z < INSIDE) { dx = GX - P.x; dz = 0.3; }
  const d = Math.hypot(dx, dz) || 1, to = V(P.x + dx / d * gap, P.z + dz / d * gap);
  if (inn) { to.z = Math.min(4.1, Math.max(0.95, to.z)); to.x = Math.min(8.2, Math.max(-8.2, to.x));
    const e = to.z - P.z; if (Math.hypot(to.x - P.x, e) < gap - 0.05) to.x = P.x + (dx < 0 ? -1 : 1) * Math.sqrt(Math.max(0.1, gap * gap - e * e)); } // 後面是櫃檯退不了：改站到側面
  return to;
}
const TIE = { g: new THREE.BoxGeometry(0.034, 0.006, 1), m: new THREE.MeshStandardMaterial({ color: 0x0f6b4c, roughness: 0.7 }) };
const things = {
  passbook: () => Props.makePassbook(), coinbag: () => Props.makeCoinBag(), ticket: () => { const t = Props.makeTicket(); t.scale.setScalar(1.6); return t; },
  umbrella: () => Props.makeUmbrella(), drink: () => Props.makeDrinkCup(),
};

export class Acts {
  constructor(s) { this.s = s; this.cur = null; this.pals = []; this.timers = []; this.hops = []; }
  get m() { return this.s.react?.mayhem; }
  #later(t, fn) { this.timers.push({ t, fn }); }
  #sound(why, name, at, o) { this.m?.sound?.one?.(why, name, at, { prio: 2, ...o }); }
  #shake(sec, amp) { this.s.player.shake?.(sec, amp * (this.s.player.isTouch ? 0.6 : 1)); this.rig?.jolt?.(sec, amp); }
  // 櫃檯面上、他前面的那個點
  #desk(p) { const g = p.group.position; return new THREE.Vector3(g.x, DECK, Math.min(-0.2, g.z + 0.6)); }
  get busy() { return !!this.cur && !this.cur.over; }
  // 這一下演到可以接下一句了嗎（衝進來的要先跑到）
  ready() { const a = this.cur; return !a || a.over || a.set; }

  start(c, p, name, o = {}) {
    if (this.cur && !this.cur.over && this.cur.name !== name && this.cur.hold) this.#letGo(this.cur);
    const a = this.cur = { c, p, name, t: 0, over: false, set: false, home: this.cur?.home ?? p.group.position.clone(), ...o };
    this['_' + name]?.(a);
    return a;
  }

  tick(dt) {
    if (this.hops.length) this.#hopping(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) if ((this.timers[i].t -= dt) <= 0) this.timers.splice(i, 1)[0].fn();
    const d = this.drop;
    if (d) { d.t += dt; const k = Math.min(1, d.t / 0.3), g = d.p.group.position; g.z = d.z + (d.to - d.z) * k; g.y = d.y * (1 - k * k); if (k >= 1) this.land(); }
    const a = this.cur; if (!a || a.over) return;
    a.t += dt; a.step?.(dt);
  }

  // ---------- 各個動作 ----------
  // 拍桌：桌上的小東西跳起來，螢幕邊晃一下
  _slam(a) {
    const { p } = a, hit = () => {
      const at = this.#desk(p);
      this.#sound('拍桌', 'slap', at, { volume: 1, rate: 0.85, force: true }); this.#sound('拍桌:桌子', 's_wood', at, { volume: 0.9, rate: 0.7 });
      this.#shake(0.22, 0.03); this.m?.breakables?.sweep?.({ x0: at.x - 1, x1: at.x + 1, z0: -0.6, z1: 0.6 }, new THREE.Vector3(rnd(-0.5, 0.5), 0, 0.6), 1.3, 1); this.#hop(at.x, 1);
    };
    if (!a.talking) p.setAction('slam_counter');
    this.#later(0.42, hit); if (!a.once) this.#later(1.15, hit);
    a.set = true; a.step = () => { if (a.t > 1.6) this.#rest(a); };
  }
  // 你桌上的東西（印章、退件章、廣播、鈴、立牌、計算機、筆筒……）真的跳起來，落回原位
  #hop(x, power) {
    const A = this.s.branch.anchors, L = [A.stamp, A.rejectStamp, A.mic, A.bell, A.pauseSign, A.dmRack, ...(this.m?.breakables?.items ?? []).filter((it) => it.state === 'home' && !it.floor && it.pos.y > 0.9 && Math.abs(it.pos.x - x) < 1.6 && it.pos.z > -0.7 && it.pos.z < 0.8).map((it) => it.obj)];
    for (const o of new Set(L)) if (o?.position && o.visible && !this.hops.some((h) => h.o === o)) this.hops.push({ o, y: o.position.y, rz: o.rotation.z, last: o.position.y, t: -rnd(0, 0.05), v: rnd(0.75, 1.25) * power, w: rnd(-0.35, 0.35) });
  }
  #hopping(dt) {
    this.hops = this.hops.filter((h) => {
      const { o } = h; if (o.position.y !== h.last) return false; // 被拿走、被掃掉了
      h.t += dt; const y = Math.max(0, h.v * h.t - 4.9 * h.t * h.t), end = h.t > 0 && !y;
      if (end && h.v > 0.7) { h.v *= 0.42; h.t = 0; h.w *= -0.4; }
      const k = Math.sin(Math.min(1, Math.max(0, h.t) * 9.8 / (2 * h.v)) * Math.PI), done = end && h.v < 0.3;
      o.position.y = h.last = done ? h.y : h.y + y; o.rotation.z = done ? h.rz : h.rz + h.w * k; if (end && !done) h.v = h.v < 0.7 && h.b ? 0.2 : h.v, h.b = 1;
      return !done;
    });
  }
  // 把櫃檯上的立牌、存摺、筆筒整排掃過來
  _sweep(a) {
    const { p } = a; p.setAction('rage_sweep'); a.set = true;
    this.#later(0.42, () => {
      const at = this.#desk(p), n = this.m?.breakables?.sweep?.({ x0: at.x - 1.15, x1: at.x + 1.15, z0: -0.62, z1: 0.62 }, new THREE.Vector3(-0.7, 0, 0.75), 4.2, 8) ?? 0; this.#hop(at.x, 0.7);
      this.#sound('掃桌面', 'clatter_small', at, { volume: 1, force: true }); this.#sound('掃桌面:甩手', 'whoosh_heavy', at, { volume: 0.7 });
      for (const k of n < 3 ? ['passbook', 'ticket', 'ticket', 'coinbag'] : ['ticket', 'ticket']) this.toss(p, k, { at, dir: new THREE.Vector3(rnd(-0.9, -0.2), 0.35, rnd(0.5, 1)), speed: rnd(2.5, 4) });
      this.#shake(0.25, 0.03);
    });
    a.step = () => { if (a.t > 1.5) this.#rest(a); };
  }
  // 蹲上櫃檯，由上往下瞪你。一直蹲著，直到下一個動作或收場
  _climb(a) {
    const { p, c } = a, g = p.group.position, z0 = g.z, x0 = g.x; a.hold = true; a.up = true; // a.x：站在旁邊的往中間爬
    this.#free(p); p.setAction('rage_vault'); this.#sound('爬櫃檯', 'cloth_rustle', g, { volume: 0.8 });
    if (c.face) c.face(0);
    a.step = () => {
      const k = Math.min(1, a.t / 0.55);
      g.z = z0 + (-0.14 - z0) * ease(k); if (a.x !== undefined) g.x = x0 + (a.x - x0) * ease(k); g.y = DECK * ease(k * 1.25);
      if (k >= 1 && !a.set) { a.set = true; p.setAction('rage_perch'); this.#sound('踩上櫃檯', 's_wood', g, { volume: 1, rate: 0.6, force: true }); this.#shake(0.3, 0.04); }
    };
  }
  // 從側門繞進來，衝到你面前貼著臉
  _charge(a) {
    const { c, p } = a; a.hold = true; a.inside = true;
    this.#free(p);
    if (!c.goTo) { a.set = true; return; }
    const run = () => { a.goal = beside(this.s, c.pos); c.goTo(way(this.s, c.pos, a.goal), () => { a.there = true; }, { run: true }); };
    const sp = c.speed; c.speed = Math.max(2.1, sp); a.speed = sp; run();
    a.step = () => {
      this.barge(c);
      if (a.there && !a.set) {
        const P = this.s.player.pos;
        if (Math.hypot(c.pos.x - P.x, c.pos.z - P.z) > 1.5 && a.t < 9) { a.there = false; run(); return; } // 你換位置了
        a.set = true; c.speed = sp; this.#faceYou(c, p); p.setAction('idle'); p.setExpression('furious');
        this.#shake(0.2, 0.03); this.#sound('衝到面前', 'cloth_rustle', c.pos, { volume: 0.8 });
      }
      if (a.t > 12) a.set = true; // 保險：路上卡住也不要讓戲停在這裡
    };
  }
  // 揪住領帶往前扯
  _grab_tie(a) {
    const { p, c } = a, g = p.group.position, z0 = g.z, out = g.z < 0; a.set = true;
    this.#faceYou(c, p); p.setAction('rage_grab');
    this.#later(0.2, () => { this.#sound('揪領帶', 'cloth_rustle', this.s.camera.position, { volume: 1, force: true }); this.#shake(0.9, 0.022); this.rig?.yank?.(1.1); });
    // 你的領帶：從他拳頭拉到你下巴底下
    const tie = this.tie = new THREE.Mesh(TIE.g, TIE.m), cam = this.s.camera, h = new THREE.Vector3(), n = new THREE.Vector3(); tie.visible = false; this.s.scene.add(tie);
    const pull = () => {
      p.getHandPosition(h, 1); n.set(0, -0.24, -0.2).applyQuaternion(cam.quaternion).add(cam.position);
      tie.visible = a.t > 0.18 && a.t < 1.25; tie.position.copy(h).add(n).multiplyScalar(0.5); tie.up.set(0, 1, 0); tie.lookAt(n); tie.scale.z = h.distanceTo(n) + 0.12; if (a.t > 1.25) this.#untie();
    };
    a.step = () => { pull(); if (out) g.z = z0 + 0.22 * ease(a.t / 0.25) * (1 - ease((a.t - 1.1) / 0.4)); if (a.t > 1.5) { if (out) g.z = z0; this.#rest(a); } };
  }
  #untie() { this.tie?.removeFromParent(); this.tie = null; }
  // 抓起手邊的東西丟你
  _throw_at_you(a) {
    const { p, c } = a, kind = a.kind ?? pick(['passbook', 'coinbag', 'passbook']); a.set = true;
    this.#faceYou(c, p); p.setAction('windup');
    this.#later(0.45, () => { if (!a.over && p.group.parent) { p.setAction('throw_fwd'); this.toss(p, kind); } });
    a.step = () => { if (a.t > 1.25) this.#rest(a); };
  }
  // 罵到口水噴出來
  _spit_word(a) {
    const { p } = a; a.set = true;
    const puff = () => {
      if (!p.group.parent) return;
      const at = p.getHeadPosition(new THREE.Vector3()), dir = this.s.camera.position.clone().sub(at).normalize();
      at.addScaledVector(dir, 0.16); at.y -= 0.05; this.m?.sparks?.(at, dir.multiplyScalar(1.6), 7, [0xf2fbff, 0xdceff5], 1.5); this.#shake(0.12, 0.01);
    };
    for (const t of [0.35, 0.8, 1.3]) this.#later(t, puff);
    a.step = () => { if (a.t > 1.6) a.over = true; };
  }
  // 退兩步，往地上一躺，手腳亂踢。鏡頭會探出櫃檯往下看（rig.peek）
  _lie_down(a) {
    const { p, c } = a, g = p.group.position; a.hold = true; a.lie = true;
    const flop = () => {
      a.down = a.t; a.set = true; c.face?.(Math.PI / 2); g.y = 0; this.#free(p); p.setAction('rage_lie');
      this.#later(0.5, () => { this.#sound('躺下去', 'thud_body', g, { volume: 0.9, force: true }); this.m?.puff?.(g.clone().setY(0.05), 8); this.#shake(0.15, 0.015); });
      this.rig?.peek?.(true);
    };
    if (c.goTo && a.to) c.goTo(way(this.s, c.pos, a.to), flop); else if (c.goTo && g.z > -1.9 && g.z < INSIDE) c.goTo([V(g.x + 0.75, -2.55)], flop); else flop(); // a.to：窗口在辦別人的時候不要躺在路中間
    a.step = () => { if (a.t > 4 && !a.set) flop(); };
  }
  // 回頭吆喝：旁邊的人圍過來一起指指點點
  _call_crowd(a) {
    const { p } = a, s = this.s; a.set = true;
    const from = p.group.position, L = s.crowd.list.filter((o) => o !== a.c && !o.dead && o.state === 'waiting' && !o.path.length && !o.informing && !o.rage && !this.pals.includes(o) && !s.react?.isFragileCust?.(o))
      .sort((x, y) => x.pos.distanceTo(from) - y.pos.distanceTo(from)).slice(0, a.n ?? 4);
    L.forEach((o, i) => this.#later(0.5 + i * 0.35, () => {
      if (o.state !== 'waiting' || o.dead) return;
      let to = V(from.x + [-1.0, 1.0, -0.45, 0.5, 0][i % 5], Math.min(from.z, -1.05) - [0.35, 0.4, 1.05, 1.0, 1.6][i % 5]); const F = s.react?.rage?.front; if (F && from.z < INSIDE) to = F.near(o, to.x, to.z); // 不擠到正在辦的那一位
      this.pals.push(o);
      o.goTo(s.crowd.aroundBelts(o.pos, s.crowd.route(o.pos, to)), () => { this.#faceYou(o, o.person); o.person.setAction(['angry_point', 'film', 'scold', 'arms_crossed'][i % 4]); o.person.setExpression('angry'); });
    }));
    if (L.length) { this.#later(1.6, () => this.#sound('圍過來', 'crowd_boo', from, { volume: 0.6 })); this.#later(0.7, () => this.#sound('圍過來', 'crowd_murmur', from, { volume: 0.7 })); }
    a.step = () => { if (a.t > 1.8) a.over = true; };
  }

  // ---------- 共用 ----------
  // 真的丟一樣東西出去；沒給方向就是朝你的臉
  toss(p, kind, { at = null, dir = null, speed = 8.5 } = {}) {
    const P = this.s.projectiles; if (!P?.throw) return null;
    const from = at?.clone() ?? p.getHandPosition(new THREE.Vector3(), 1), eye = this.s.camera.position;
    const mesh = things[kind]?.() ?? things.ticket();
    if (!at) this.#sound('丟你', 'throw_whoosh', from, { volume: 0.9 });
    return P.throw(mesh, from, dir ?? eye.clone().sub(from), { kind: kind in things && kind !== 'umbrella' ? kind : 'sign', speed, back: true, skip: p, aim: dir ? null : eye.clone() });
  }
  // 跑過去撞開紅龍（強度看速度），擦到的小東西也飛
  barge(c) {
    if ((c.v ?? 0) < 1.8 || c.pos.z > INSIDE) return;
    this.m?.breakables?.pushAt?.(c.pos, new THREE.Vector3(Math.sin(c.heading), 0, Math.cos(c.heading)), 0.34, 1.3);
  }
  // 櫃檯擋身體的那道牆先拿掉，翻過去、繞進來的時候才不會被彈開
  #free(p) { if (p.barrier) { p._wall = p.barrier; p.barrier = null; } }
  wall(p) { if (p._wall) { p.barrier = p._wall; p._wall = null; } }
  #faceYou(c, p) { const P = this.s.player.pos, g = p.group.position, y = Math.atan2(P.x - g.x, P.z - g.z); if (c.face) c.face(y); }
  #rest(a) { a.over = true; if (/^(rage_|slam_|throw_fwd|windup)/.test(a.p.action ?? '')) a.p.setAction('idle'); }

  // 一直維持的姿勢（蹲在櫃檯上、躺著）要換下一個動作：先下來
  #letGo(a) {
    const g = a.p.group.position; a.over = true;
    if (a.up) { this.drop = { p: a.p, y: g.y, z: g.z, to: a.home.z, t: 0 }; a.p.setAction('idle'); } // 跳下來
    if (a.lie) { this.rig?.peek?.(false); a.p.setAction('idle'); a.c.face?.(0); this.wall(a.p); }
  }
  land() { const d = this.drop; if (!d) return; this.drop = null; d.p.group.position.y = 0; d.p.group.position.z = d.to; this.wall(d.p); }
  // 戲演完或被打斷：姿勢還原。人在櫃檯裡的話留在原地，由叫的人安排（crowd.leave、requeue 會自己從側門出去）
  stop() {
    this.timers.length = 0; this.#untie(); for (const h of this.hops) if (h.o.position.y === h.last) { h.o.position.y = h.y; h.o.rotation.z = h.rz; } this.hops.length = 0;
    const a = this.cur; if (a) { if (!a.over || a.hold) this.#letGo(a); if (a.speed) a.c.speed = a.speed; if (a.p.group.position.z < INSIDE && !this.drop) this.wall(a.p); }
    for (const o of this.pals) if (!o.dead && o.state === 'waiting') this.s.crowd.sendHome?.(o);
    this.pals.length = 0; this.rig?.peek?.(false); this.cur = null; this.rig = null;
  }
}
