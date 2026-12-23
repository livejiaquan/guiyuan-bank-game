import { prepPerson, LOW } from './quality.js';
import { setAtlasScale } from '../characters/atlas.js';
// 大廳人群：進門、抽號、找位子等、被叫號走到 3 號櫃檯、離開。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';
import { LOBBY } from '../scene/branch.js';

let seedCounter = 1000;
if (LOW) setAtlasScale(0.75); // 省電模式：人物貼圖 2048 → 1536，顯示記憶體少一半

// 資料裡戴安全帽的客人全是需要保護的移工。另外讓少數一般業務由「外送員」來辦（趕時間、戴安全帽、不是弱勢），
// 這樣大廳裡才有一個會把東西接住丟回來的人。
const DELIVERY_CATS = ['硬幣換鈔與現金', '存提匯款與票據', '奧客台詞與排隊', '證件印章與密碼'];
export function recastDelivery(event, force = false) {
  if (!event || event.protected || event.visitor) return event;
  if (!force && (!['student', 'uncle', 'office'].includes(event.arch) || !DELIVERY_CATS.includes(event.cat) || /眼眶|快哭/.test(event.emo ?? '') || Math.random() > 0.14)) return event;
  return { ...event, arch: 'delivery', who: '外送員' };
}

// 每種走路風格的快慢（乘在基本速度上）
const PACE = { elder: 0.8, stroll: 0.88, slouch: 0.92, phone: 0.86, heavy: 0.93, boss: 0.9, swagger: 0.96, hurry: 1.12 };
// 等候時自己會換的小動作。別人（事件、反應）設了別的動作就不去動它
const FIDGETS = new Set(['idle', 'phone', 'scroll', 'ticket', 'peek', 'rummage', 'check_watch', 'sigh', 'sit',
  'sit_scroll', 'sit_ticket', 'sit_peek', 'sit_rummage', 'sit_check_watch', 'sit_sigh', 'sit_phone', 'sit_arms_crossed']);
const BAG_PEOPLE = new Set(['grandma', 'auntie', 'accountant', 'rich', 'scam_victim']);
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const ease = (v) => v * v * (3 - 2 * v);

export class Customer {
  constructor(event, number, colliders) {
    this.event = event;
    this.number = number;
    this.colliders = colliders;
    const female = /阿嬤|阿姨|老闆娘|媽媽|會計姐|護理師/.test(event?.who ?? '') || (!/大叔|阿伯|大哥|老闆|業務/.test(event?.who ?? '') && Math.random() < 0.45);
    this.voice = event?.arch === 'grandma' ? 'grandma' : female ? 'f' : 'm';
    this.person = prepPerson(createPerson({ seed: seedCounter++, role: 'customer', archetype: event?.arch ?? 'uncle', who: event?.who, look: { female } }));
    this.person.voiceId = this.voice; // 直接給文字的台詞用這個人的聲音（audio/voice-id.js）
    this.state = 'outside';
    this.path = [];
    this.speed = (1.25 + Math.random() * 0.35) * (PACE[this.person.gait] ?? 1);
    this.seat = null;
    this.patience = 1;
    this.mood = 'neutral';
    this.onArrive = null;
    this.idleAction = Math.random() < 0.5 ? 'phone' : 'idle';
    this.v = 0;          // 現在的速度
    this.heading = 0;    // 現在往哪個方向走
    this.sit = 0;        // 0 站在座位前、1 坐好
    this.fidgetT = 1 + Math.random() * 6;
    this.fresh = true;
    this.#pack();
  }

  // 出門帶了什麼。goods 是到櫃檯要放上去的（存摺夾憑條、公文袋、零錢袋），其他的一直拿著
  #pack() {
    const e = this.event, p = this.person, arch = e?.arch;
    this.goods = [];
    if (!e || e.visitor) return;
    if (e.cat === '硬幣換鈔與現金') this.goods.push('sack');
    const busy = p.has('files') || p.has('tote'); // 左手已經抱著東西
    if (!busy) this.goods.push(arch === 'accountant' || arch === 'rich' || e.cat === '繼承與家庭' ? 'envelope' : 'docs');
    if (LOW || busy) return;
    const r = Math.random();
    if (r < 0.14) p.carry('umbrella');
    else if (r < 0.28 && arch !== 'office' && arch !== 'rusher') p.carry('bag');
    else if (r < 0.42 && !this.goods.includes('sack') && ['student', 'office', 'delivery', 'auntie'].includes(arch)) p.carry('drink');
  }

  get pos() { return this.person.group.position; }

  goTo(points, onArrive, { run = false } = {}) {
    this.path = points.map((p) => p.clone());
    // 坐著被叫起來：先站到座位前面，再照路線走（路線是從坐著的位置算的，第一段可能穿過椅子，這裡補繞路）
    if (this.sit > 0.05 && this.sitAt && this.path.length && this.pos.distanceTo(this.sitAt) < 0.9) {
      const front = this.sitAt.clone();
      this.path.unshift(front, ...detour(front, this.path[0], this.colliders).slice(0, -1));
    }
    this.sit = 0; this.sitAt = null;
    this.onArrive = onArrive;
    this.running = run;
    this.heading = this.person.group.rotation.y;
    this.best = Infinity; this.stuckT = 0; this.ghostT = 0; this.detoured = false;
    this.person.setAction(run ? 'run' : 'walk');
  }

  face(angle) { this.targetYaw = angle; }

  update(dt, t) {
    const g = this.person.group;
    // 東西拿在手上走過來，到櫃檯放下（桌上的單據這時候出現），辦完再拿走。省電模式只有被叫到號的人手上有東西
    const hold = this.state !== 'at_window' && (!LOW || this.state === 'called' || this.state === 'leaving' || this.state === 'leaving_out');
    if (hold !== this.holding) {
      this.holding = hold;
      for (const name of this.goods) this.person.carry(name, hold);
      if (!hold && this.goods.length) this.person.nudge('armL', -5, 0, 0);
    }
    if (this.path.length) this.#walk(dt, g);
    else {
      this.v = 0;
      this.#wait(dt, g);
    }
    this.fresh = false;
    if (this.targetYaw !== undefined) {
      g.rotation.y += turn(g.rotation.y, this.targetYaw) * Math.min(1, dt * 9);
    }
    this.person.update(dt, t);
  }

  // 沿著路線走：起步加速、快到放慢、轉彎走弧線、前面有人就跟著或繞過、太擠就側身
  #walk(dt, g) {
    const tgt = this.path[0], last = this.path.length === 1;
    const dx = tgt.x - g.position.x, dz = tgt.z - g.position.z, d = Math.hypot(dx, dz);
    if (d < (last ? 0.08 : 0.26)) {
      this.path.shift();
      this.best = Infinity; this.stuckT = 0;
      if (!this.path.length) {
        this.v = 0;
        this.person.setAction(this.idleAfter ?? 'idle');
        const cb = this.onArrive; this.onArrive = null; cb?.(this);
      }
      return;
    }
    const top = this.speed * (this.running ? 2.2 : 1);
    const rate = this.running ? 8 : 5.5; // 一秒最多轉幾弧度
    const inside = this.state !== 'outside' && this.state !== 'leaving_out';
    let want = top;
    let aim = Math.atan2(dx, dz);
    let squeeze = 0;
    // 別的客人：同方向的跟在後面，擋路的從旁邊繞，貼太近就推開
    let px = 0, pz = 0;
    const people = this.crowd?.list;
    if (people && !(last && d < 0.6) && !(this.ghostT > 0)) {
      const hx = Math.sin(this.heading), hz = Math.cos(this.heading);
      for (const o of this.crowd.extras ? people.concat(this.crowd.extras) : people) {
        if (o === this || o.sit > 0.5 || o.person?.group.visible === false) continue;
        const ox = o.pos.x - g.position.x, oz = o.pos.z - g.position.z, od = Math.hypot(ox, oz);
        if (od > 1.5 || od < 1e-4) continue;
        const ahead = ox * hx + oz * hz, side = ox * hz - oz * hx; // side > 0：他在我左手邊
        if (ahead > 0.05 && ahead < 1.25 && Math.abs(side) < 0.52) {
          const same = o.path?.length && o.v > 0.25 && Math.cos(o.heading - this.heading) > 0.4;
          if (same) want = Math.min(want, Math.max(0.15, o.v * THREE.MathUtils.clamp((ahead - 0.55) / 0.35, 0, 1.2)));
          else {
            const near = 1 - ahead / 1.25, gap = 1 - Math.abs(side) / 0.52;
            aim += (side > 0 ? -1 : 1) * near * gap * 1.5;
            want = Math.min(want, top * (1 - 0.5 * near * gap));
          }
        }
        if (od < 0.75 && Math.abs(ahead) < 0.45 && (0.75 - od) / 0.3 > Math.abs(squeeze)) squeeze = (0.75 - od) / 0.3 * (side > 0 ? 1 : -1);
        if (od < 0.5) { px -= ox / od * (0.5 - od); pz -= oz / od * (0.5 - od); }
      }
    }
    if (this.ghostT > 0) this.ghostT -= dt;
    const diff = turn(this.heading, aim);
    // 快到終點、要轉大彎的時候放慢
    if (last) want = Math.min(want, Math.sqrt(2 * 2.4 * d) + 0.3);
    want *= THREE.MathUtils.clamp(1.25 - Math.abs(diff) / 1.4, 0.22, 1);
    if (Math.abs(diff) > 0.35) want = Math.min(want, Math.max(0.3, d * rate * 0.55));
    this.v += THREE.MathUtils.clamp(want - this.v, -4 * dt, (this.running ? 5 : 2.6) * dt);
    this.heading += THREE.MathUtils.clamp(diff, -rate * dt, rate * dt);
    // 最後一小段直接對準，不然會在終點旁邊繞圈
    const go = last && d < 0.4 ? Math.atan2(dx, dz) : this.heading;
    const step = Math.min(d, this.v * dt);
    let nx = g.position.x + Math.sin(go) * step + px * Math.min(1, dt * 6);
    let nz = g.position.z + Math.cos(go) * step + pz * Math.min(1, dt * 6);
    if (inside) {
      const fx = nx, fz = nz;
      [nx, nz] = this.#avoid(nx, nz);
      // 貼著家具或紅龍走過去：身體轉一點，側著過
      const rub = Math.hypot(nx - fx, nz - fz);
      if (rub > 1e-4 && !squeeze) squeeze = Math.min(1, rub / Math.max(1e-4, step) * 1.6) * (((nx - fx) * Math.cos(go) - (nz - fz) * Math.sin(go)) > 0 ? -1 : 1);
    }
    g.position.x = nx; g.position.z = nz;
    this.squeeze = THREE.MathUtils.damp(this.squeeze ?? 0, THREE.MathUtils.clamp(squeeze, -1, 1), 7, dt);
    this.targetYaw = this.heading + this.squeeze * 0.85;
    // 卡住了（被人擋死）：先不管別人直接穿過去，總比永遠走不到好
    const left = Math.hypot(tgt.x - nx, tgt.z - nz);
    if (left < this.best - 0.02) { this.best = left; this.stuckT = 0; }
    else if ((this.stuckT += dt) > 1.2) {
      // 先看是不是被家具、紅龍擋住：是的話從它的角落繞過去
      const around = inside ? detour(g.position, tgt, this.colliders).slice(0, -1) : [];
      if (around.length && !this.detoured) { this.path.unshift(...around); this.detoured = true; } else this.ghostT = 1.6;
      this.stuckT = 0; this.best = Infinity;
    }
  }

  // 等叫號：有椅子就坐下，每隔一陣子換個小動作
  #wait(dt, g) {
    const p = this.person;
    const mine = FIDGETS.has(p.action);
    const seat = this.state === 'waiting' ? this.seat : null;
    const spot = seat && this.crowd?.sitSpot(seat);
    if (spot && (this.sit > 0 || Math.hypot(g.position.x - seat.pos.x, g.position.z - seat.pos.z) < 0.2)) {
      const facing = Math.abs(turn(g.rotation.y, seat.face)) < 0.35;
      if (mine && !p.action.startsWith('sit') && (facing || this.fresh)) { p.setAction(this.#fidget(true)); this.fidgetT = 4 + Math.random() * 8; }
      const sitting = p.action.startsWith('sit');
      this.sit = this.fresh && sitting ? 1 : THREE.MathUtils.clamp(this.sit + (sitting ? dt : -dt) * 2.4, 0, 1);
      const k = ease(this.sit);
      g.position.x = seat.pos.x + (spot.x - seat.pos.x) * k;
      g.position.z = seat.pos.z + (spot.z - seat.pos.z) * k;
      p.sitHeight = spot.height;
      this.sitAt = seat.pos;
      if (mine) this.targetYaw = seat.face;
      if (this.fresh) g.rotation.y = seat.face;
    }
    if (this.state !== 'waiting' || !mine) return;
    if ((this.fidgetT -= dt) > 0) return;
    this.fidgetT = 5 + Math.random() * 9;
    p.setAction(this.#fidget(this.sit > 0.5));
  }

  #fidget(seated) {
    const arch = this.event?.arch, r = Math.random();
    const phone = this.idleAction === 'phone' && arch !== 'grandma';
    const pick = r < (phone ? 0.5 : 0.08) ? 'scroll'
      : r < 0.62 ? 'ticket'
      : r < 0.74 ? 'peek'
      : r < 0.84 ? (BAG_PEOPLE.has(arch) ? 'rummage' : 'check_watch')
      : r < 0.90 ? 'sigh'
      : '';
    if (seated) return pick ? 'sit_' + pick : 'sit';
    return pick || (phone ? 'phone' : 'idle');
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

// 兩點之間有家具擋著就從角落繞過去（跟 Crowd 裡找路的規則一樣，給「從座位站起來」那一段用）
function detour(from, to, colliders, depth = 3) {
  const hit = depth > 0 && colliders.filter((c) => crosses(from, to, c)).sort((a, b) => boxDist(from, a) - boxDist(from, b))[0];
  if (!hit) return [to.clone()];
  const m = 0.42;
  const corner = [[hit.minX - m, hit.minZ - m], [hit.maxX + m, hit.minZ - m], [hit.minX - m, hit.maxZ + m], [hit.maxX + m, hit.maxZ + m]]
    .map(([x, z]) => new THREE.Vector3(x, 0, z))
    .filter((v) => v.distanceTo(from) > 0.1 && !crosses(from, v, hit))
    .sort((a, b) => a.distanceTo(from) + a.distanceTo(to) - b.distanceTo(from) - b.distanceTo(to))[0];
  if (!corner) return [to.clone()];
  return [corner, ...detour(corner, to, colliders, depth - 1)];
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
    c.crowd = this;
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

  // 這個座位坐下去的位置和椅面高度。從座位點往後找椅子的前緣、再往下找椅面，所以椅子搬了、換了也不用改這裡。
  // 找不到椅子（臨時站位）回傳 null，人就站著等。seat.sit 有值的話直接用（場景那邊可以自己給）。
  sitSpot(seat) {
    if (seat.sit !== undefined) return seat.sit;
    seat.sit = null;
    const root = this.branch.root;
    if (!root || !seat.pos) return null;
    const back = new THREE.Vector3(-Math.sin(seat.face), 0, -Math.cos(seat.face));
    const ray = new THREE.Raycaster(new THREE.Vector3(seat.pos.x, 0.3, seat.pos.z), back, 0, 1.1);
    const front = ray.intersectObject(root, true)[0];
    if (!front) return null;
    const x = seat.pos.x + back.x * (front.distance + 0.2), z = seat.pos.z + back.z * (front.distance + 0.2);
    ray.set(new THREE.Vector3(x, 1.0, z), new THREE.Vector3(0, -1, 0)); ray.far = 1;
    const top = ray.intersectObject(root, true)[0];
    const height = top ? 1.0 - top.distance : 0;
    if (height > 0.3 && height < 0.62) seat.sit = { x, z, height };
    return seat.sit;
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

  // 走到某個窗口前（3 號、2 號共用）：還在門外的先進門，繞過長椅和圓沙發，最後從 z -2.2 正面走上去
  pathToWindow(from, spot) {
    const a = this.branch.anchors;
    const pre = from.z < a.entrance.z - 0.7 ? [a.entrance.clone()] : []; // 還在門牆外面
    const p = pre[0] ?? from;
    const mid = new THREE.Vector3(p.x * 0.6 + spot.x * 0.4, 0, Math.max(p.z, -4.2));
    const front = new THREE.Vector3(spot.x, 0, -2.2);
    return [...pre, ...this.#around(p, mid), ...this.#around(mid, front), spot.clone()];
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
      c.goTo([...this.#wayOut(c.pos), a.entrance, a.outside, new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * 14, 0, -19)], () => this.remove(c));
      c.state = 'leaving_out';
    }, dazed ? 1300 : 500);
  }

  // 離開時在大廳裡走的那一段，走到門口裡面為止。
  // 人在窗口前、那個窗口有紅龍車道（anchors.queueLanes[窗口] = [入口, …, 出口]，bank 線提供）：沿車道倒著走回入口，靠右走讓出進來的人；
  // 沒有車道的窗口照舊先退到 z -2.4。之後每一段有家具或紅龍的碰撞框擋著就從角落繞（離開的人走路時不做避障，靠這裡先排好）。
  #wayOut(from) {
    const door = new THREE.Vector3((Math.random() - 0.5) * 2, 0, -12.5);
    const lane = from.z > -2.75 && Object.values(this.branch.anchors.queueLanes ?? {})
      .filter((l) => l.at(-1).distanceTo(from) < 2.4)
      .sort((p, q) => p.at(-1).distanceTo(from) - q.at(-1).distanceTo(from))[0];
    const via = lane ? lane.map((q) => new THREE.Vector3(q.x + 0.45, 0, q.z)).reverse()
      : from.z > -2.4 ? [new THREE.Vector3(from.x + (Math.random() - 0.5), 0, -2.4)] : [];
    const path = [];
    let at = from;
    for (const q of [...via, door]) { path.push(...this.#around(at, q)); at = q; }
    return path;
  }

  // 給不是客人的角色（警察、訪客那種照固定幾個點走的）用：點照舊，但兩點之間有紅龍就從柱子外面繞，點剛好落在紅龍上就挪到旁邊。
  // 只看紅龍（branch.stanchions.colliders，bank 線提供；沒有就原樣回傳），其他家具他們原本的點就排好了。
  aroundBelts(from, points) {
    const belts = this.branch.stanchions?.colliders?.filter((c) => c.minZ > -1e5);
    if (!belts?.length) return points.map((p) => p.clone());
    const pad = 0.4;
    const clear = (p) => {
      const q = p.clone();
      for (const c of belts) {
        if (!(q.x > c.minX - pad && q.x < c.maxX + pad && q.z > c.minZ - pad && q.z < c.maxZ + pad)) continue;
        const [d, x, z] = [[q.x - (c.minX - pad), c.minX - pad, q.z], [c.maxX + pad - q.x, c.maxX + pad, q.z], [q.z - (c.minZ - pad), q.x, c.minZ - pad], [c.maxZ + pad - q.z, q.x, c.maxZ + pad]].sort((m, n) => m[0] - n[0])[0];
        if (d >= 0) q.set(x, 0, z);
      }
      return q;
    };
    const out = [];
    let at = from;
    for (const p of points.map(clear)) { out.push(...detour(at, p, belts)); at = p; }
    return out;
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
