import { prepPerson } from './quality.js';
// 大廳人群：進門、抽號、找位子等、被叫號走到 3 號櫃檯、離開。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';
import { LOBBY } from '../scene/branch.js';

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
    const a = this.branch.anchors;
    const spot = a.custSpot;
    const p = c.pos;
    const mid = new THREE.Vector3(p.x * 0.6 + spot.x * 0.4, 0, Math.max(p.z, -4.2));
    c.goTo([mid, new THREE.Vector3(spot.x, 0, -2.2), spot], () => {
      c.state = 'at_window';
      c.face(0);
      c.onAtWindow?.(c);
    }, { run: c.event?.arch === 'rusher' });
    return c;
  }

  leave(c, { angry = false, dazed = false } = {}) {
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.state = 'leaving';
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
