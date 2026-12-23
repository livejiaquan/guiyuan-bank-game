import { prepPerson } from './quality.js';
// 大廳人群：進門、抽號、找位子等、被叫號走到 3 號櫃檯、離開。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';
import { LOBBY, WINDOWS_X } from '../scene/branch.js';

let seedCounter = 1000;

// 資料裡戴安全帽的客人全是需要保護的移工。另外讓少數一般業務由「外送員」來辦（趕時間、戴安全帽、不是弱勢），
// 這樣大廳裡才有一個會把東西接住丟回來的人。
const DELIVERY_CATS = ['硬幣換鈔與現金', '存提匯款與票據', '奧客台詞與排隊', '證件印章與密碼'];
export function recastDelivery(event, force = false) {
  if (!event || event.protected || event.visitor) return event;
  if (!force && (!['student', 'uncle', 'office'].includes(event.arch) || !DELIVERY_CATS.includes(event.cat) || /眼眶|快哭/.test(event.emo ?? '') || Math.random() > 0.14)) return event;
  return { ...event, arch: 'delivery', who: '外送員' };
}

export class Customer {
  constructor(event, number, colliders) {
    this.event = event;
    this.number = number;
    this.colliders = colliders;
    const female = /阿嬤|阿姨|老闆娘|媽媽|會計姐|護理師/.test(event?.who ?? '') || (!/大叔|阿伯|大哥|老闆|業務/.test(event?.who ?? '') && Math.random() < 0.45);
    this.voice = event?.arch === 'grandma' ? 'grandma' : female ? 'f' : 'm';
    this.person = prepPerson(createPerson({ seed: seedCounter++, role: 'customer', archetype: event?.arch ?? 'uncle', look: female ? { hair: Math.random() < 0.5 ? 'long' : 'bun' } : undefined }));
    this.person.voiceId = this.voice; // 直接給文字的台詞用這個人的聲音（audio/voice-id.js）
    this.state = 'outside';
    this.path = [];
    this.speed = 1.25 + Math.random() * 0.35;
    this.seat = null;
    this.patience = 1;
    this.mood = 'neutral';
    this.onArrive = null;
    this.idleAction = Math.random() < 0.5 ? 'phone' : 'idle';
  }

  get pos() { return this.person.group.position; }

  goTo(points, onArrive, { run = false } = {}) {
    this.path = points.map((p) => p.clone());
    this.onArrive = onArrive;
    this.running = run;
    this.person.setAction(run ? 'run' : 'walk');
  }

  face(angle) { this.targetYaw = angle; }

  update(dt, t) {
    const g = this.person.group;
    if (this.path.length) {
      const tgt = this.path[0];
      const dx = tgt.x - g.position.x, dz = tgt.z - g.position.z, d = Math.hypot(dx, dz);
      const sp = this.speed * (this.running ? 2.2 : 1);
      if (d < 0.08) {
        this.path.shift();
        if (!this.path.length) {
          this.person.setAction(this.idleAfter ?? 'idle');
          const cb = this.onArrive; this.onArrive = null; cb?.(this);
        }
      } else {
        const step = Math.min(d, sp * dt);
        let nx = g.position.x + (dx / d) * step, nz = g.position.z + (dz / d) * step;
        [nx, nz] = this.#avoid(nx, nz);
        g.position.x = nx; g.position.z = nz;
        this.targetYaw = Math.atan2(dx, dz);
      }
    }
    if (this.targetYaw !== undefined) {
      let dy = this.targetYaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      g.rotation.y += dy * Math.min(1, dt * 8);
    }
    this.person.update(dt, t);
  }

  #avoid(nx, nz) {
    if (this.state === 'outside' || this.state === 'leaving_out') return [nx, nz];
    const r = 0.3;
    for (const c of this.colliders) {
      const cx = THREE.MathUtils.clamp(nx, c.minX, c.maxX), cz = THREE.MathUtils.clamp(nz, c.minZ, c.maxZ);
      const dx = nx - cx, dz = nz - cz, d = Math.hypot(dx, dz);
      if (d < r && d > 1e-4) { nx = cx + (dx / d) * r; nz = cz + (dz / d) * r; }
    }
    return [nx, nz];
  }
}

// 線段 a→b 會不會穿過家具（四周多留 pad）。起點本來就貼著家具（坐在椅子上、正從旁邊擦過）時，改用小一點的 pad 看。
function crosses(a, b, c, pad = 0.31) {
  if (pad > 0.1 && boxDist(a, c) < pad + 0.02) pad = 0.1;
  const x0 = c.minX - pad, x1 = c.maxX + pad, z0 = c.minZ - pad, z1 = c.maxZ + pad;
  if (a.x > x0 && a.x < x1 && a.z > z0 && a.z < z1) return false;
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, x0, x1], [a.z, b.z - a.z, z0, z1]]) {
    if (Math.abs(d) < 1e-6) { if (p <= lo || p >= hi) return false; continue; }
    const u = (lo - p) / d, v = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 < t1;
}
const boxDist = (p, c) => Math.hypot(p.x - THREE.MathUtils.clamp(p.x, c.minX, c.maxX), p.z - THREE.MathUtils.clamp(p.z, c.minZ, c.maxZ));

export class Crowd {
  constructor(scene, branch, events) {
    this.scene = scene;
    this.branch = branch;
    this.events = events;
    this.list = [];
    this.nextNumber = 101;
    this.calledNumber = 100;
    this.colliders = branch.colliders.filter((c) => c.maxZ < -0.6); // 大廳裡的障礙物
  }

  get waiting() { return this.list.filter((c) => c.state === 'waiting' || c.state === 'entering'); }

  // 開局就坐滿一部分
  prefill(n) {
    for (let i = 0; i < n; i++) {
      const c = this.#spawn();
      const seat = this.#freeSeat(c);
      c.pos.copy(seat.pos); c.person.group.rotation.y = seat.face; c.targetYaw = seat.face;
      c.state = 'waiting';
      c.person.setAction(c.idleAction);
    }
  }

  #spawn(event = this.events.draw(), number = this.nextNumber++) {
    const c = new Customer(event, number, this.colliders);
    this.scene.add(c.person.group);
    this.list.push(c);
    return c;
  }

  #freeSeat(c) {
    const free = this.branch.anchors.seats.filter((s) => !s.taken);
    const seat = free.length ? free[Math.floor(Math.random() * free.length)] : { pos: new THREE.Vector3((Math.random() - 0.5) * 10, 0, -3.6 - Math.random() * 1.5), face: 0, taken: null };
    seat.taken = c; c.seat = seat;
    return seat;
  }

  // 有人從街上走進來：門口 → 取號機 → 座位
  arrive(event, { run = false } = {}) {
    const c = this.#spawn(recastDelivery(event));
    const a = this.branch.anchors;
    c.pos.set((Math.random() - 0.5) * 6, 0, -19.5);
    c.state = 'entering';
    const seat = this.#freeSeat(c);
    c.goTo([new THREE.Vector3(c.pos.x * 0.3, 0, -16), a.entrance, a.ticketMachine, ...this.route(a.ticketMachine, seat.pos)], () => {
      c.state = 'waiting';
      c.face(seat.face);
      c.person.setAction(c.idleAction);
      this.onSeated?.(c);
    }, { run });
    return c;
  }

  // 不抽號碼的人：回來理論的客人、陪同的家屬、拿橘子來的阿嬤。從街上走進來，state 是 'visitor'，不會被叫號。
  visitor(arch, { who = '', x = 0 } = {}) {
    const c = this.#spawn({ arch, who, emo: '裝沒事', cat: '', visitor: true }, 0);
    c.pos.set(x + (Math.random() - 0.5) * 2, 0, -19.5);
    c.state = 'visitor';
    c.label = who;
    return c;
  }

  // 大廳中間橫著一排長椅（x -2.4～2.5、z -10.3～-9.3）。從櫃檯這側走到門口那側要從兩邊繞，直走會卡在椅子前面。
  route(from, to) {
    const crosses = (from.z > -9.6 && to.z < -10.0) || (from.z < -10.0 && to.z > -9.6);
    if (!crosses) return [to.clone()];
    const x = from.x > 1.0 || (from.x > -0.5 && to.x > 2.0) ? 2.93 : -2.85;
    const north = new THREE.Vector3(x, 0, -8.95), south = new THREE.Vector3(x, 0, -10.7);
    return from.z > to.z ? [north, south, to.clone()] : [south, north, to.clone()];
  }

  // 走到某個窗口前（3 號、2 號共用）：還在門外的先進門，繞過長椅和圓沙發，最後從 z -2.2 正面走上去。
  // 窗口前面有紅龍車道的（anchors.queueLanes[窗口編號] = [入口, …轉折, 出口]）就從車道口進去、沿著車道走到出口；
  // 人已經站在比某個點更靠櫃檯的位置，那個點就跳過，不會往回走。沒有車道的窗口照舊。
  pathToWindow(from, spot) {
    const a = this.branch.anchors;
    const pre = from.z < a.entrance.z - 0.7 ? [a.entrance.clone()] : []; // 還在門牆外面
    const p = pre[0] ?? from;
    const lane = a.queueLanes?.[WINDOWS_X.findIndex((x) => Math.abs(x - spot.x) < 0.6) + 1];
    const via = lane
      ? lane.filter((q, i) => i === lane.length - 1 || q.z > p.z + 0.3)
      : [new THREE.Vector3(p.x * 0.6 + spot.x * 0.4, 0, Math.max(p.z, -4.2)), new THREE.Vector3(spot.x, 0, -2.2)];
    const path = [...pre];
    let at = p;
    for (const q of via) { path.push(...this.#around(at, q)); at = q; }
    return [...path, spot.clone()];
  }

  // 兩點之間有家具擋著就從它的角落繞：挑總路程最短、而且走得到的那個角
  #around(from, to, depth = 4) {
    const hit = depth > 0 && this.colliders.filter((c) => crosses(from, to, c)).sort((a, b) => boxDist(from, a) - boxDist(from, b))[0];
    if (!hit) return [to.clone()];
    const m = 0.42;
    const corner = [[hit.minX - m, hit.minZ - m], [hit.maxX + m, hit.minZ - m], [hit.minX - m, hit.maxZ + m], [hit.maxX + m, hit.maxZ + m]]
      .map(([x, z]) => new THREE.Vector3(x, 0, z))
      .filter((v) => v.distanceTo(from) > 0.1 && !crosses(from, v, hit))
      .sort((a, b) => a.distanceTo(from) + a.distanceTo(to) - b.distanceTo(from) - b.distanceTo(to))[0];
    if (!corner) return [to.clone()];
    return [corner, ...this.#around(corner, to, depth - 1)];
  }

  // 讓離開座位的人走回原位（去找警衛、去撿東西之後）
  sendHome(c, cb) {
    if (c.state !== 'waiting') return;
    const seat = c.seat;
    const to = seat ? seat.pos : c.home ?? c.pos;
    c.goTo(this.route(c.pos, to), () => {
      if (c.state !== 'waiting') return;
      if (seat) c.face(seat.face);
      c.person.setAction(c.idleAction ?? 'idle');
      cb?.(c);
    });
  }

  // 叫號：回傳下一位（依號碼）
  callNext() {
    const q = this.list.filter((c) => c.state === 'waiting' || c.state === 'entering').sort((x, y) => x.number - y.number);
    const c = q[0];
    if (!c) return null;
    this.calledNumber = c.number;
    c.state = 'called';
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.goTo(this.pathToWindow(c.pos, this.branch.anchors.custSpot), () => {
      c.state = 'at_window';
      c.face(0);
      c.onAtWindow?.(c);
    }, { run: c.event?.arch === 'rusher' });
    return c;
  }

  leave(c, { angry = false, dazed = false } = {}) {
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.state = 'leaving';
    c.path = []; c.onArrive = null; // 還在走去座位的人也停下來，不然走到了會變回「等候中」又被叫號
    const a = this.branch.anchors;
    c.idleAfter = 'idle';
    setTimeout(() => {
      c.speed = dazed ? 0.8 : angry ? 1.9 : 1.3;
      c.goTo([new THREE.Vector3(c.pos.x + (Math.random() - 0.5), 0, -2.4), new THREE.Vector3((Math.random() - 0.5) * 2, 0, -12.5), a.entrance, a.outside, new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * 14, 0, -19)], () => this.remove(c));
      c.state = 'leaving_out';
    }, dazed ? 1300 : 500);
  }

  remove(c) {
    this.scene.remove(c.person.group);
    c.person.dispose?.();
    this.list = this.list.filter((x) => x !== c);
  }

  update(dt, t) {
    for (const c of this.list) c.update(dt, t);
    // 大門感應：有人靠近就開
    const near = this.list.some((c) => Math.abs(c.pos.z + 14) < 2.2 && Math.abs(c.pos.x) < 2.6) || !!this.doorWatch?.(); // doorWatch：不在人群名單裡的人（警察、外場的人）也會讓門打開
    const d = this.branch.doors;
    const want = near && this.branch.anchors.gate.state.open > 0.6 ? 1 : 0;
    d.set(THREE.MathUtils.damp(d.open, want, 6, dt));
    return near;
  }
}
