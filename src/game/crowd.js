import { prepPerson, LOW } from './quality.js';
import { setAtlasScale } from '../characters/atlas.js';
// 大廳人群：進門、抽號、找位子等、被叫號走到 3 號櫃檯、離開。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';
import { LOBBY, WINDOWS_X, STAFF_PASS } from '../scene/branch.js';
import { walkStep, startWalk, turn } from './walk.js';
import { COUNTER_TOP } from '../scene/branch.js';
import { wayAround } from '../scene/nav.js';
import { heartOf, tune } from './mood.js';
import { openingLineFor } from './events.js';

let seedCounter = 1000;
if (LOW) setAtlasScale(0.75); // 省電模式：人物貼圖 2048 → 1536，顯示記憶體少一半

// 資料裡戴安全帽的客人全是需要保護的移工。另外讓少數一般業務由「外送員」來辦（趕時間、戴安全帽、不是弱勢），
// 這樣大廳裡才有一個會把東西接住丟回來的人。
const DELIVERY_CATS = ['硬幣換鈔與現金', '存提匯款與票據', '奧客台詞與排隊', '證件印章與密碼'];
export function recastDelivery(event, force = false) {
  if (!event || event.protected || event.visitor || event.kind || event.back || event.cas === 'slipper') return event; // back：回來的是同一個人；slipper：他說自己剛買菜穿拖鞋
  if (!force && (!['student', 'uncle', 'office'].includes(event.arch) || !DELIVERY_CATS.includes(event.cat) || /眼眶|快哭/.test(event.emo ?? '') || Math.random() > 0.14)) return event;
  return { ...event, arch: 'delivery', who: '外送員' };
}

// 每種走路風格的快慢（乘在基本速度上）
const PACE = { elder: 0.8, stroll: 0.88, slouch: 0.92, phone: 0.86, heavy: 0.93, boss: 0.9, swagger: 0.96, hurry: 1.12, light: 1.08, timid: 0.9 };
// 等候時自己會換的小動作。別人（事件、反應）設了別的動作就不去動它
const FIDGETS = new Set(['idle', 'phone', 'scroll', 'ticket', 'peek', 'rummage', 'check_watch', 'sigh', 'sit',
  'sit_scroll', 'sit_ticket', 'sit_peek', 'sit_rummage', 'sit_check_watch', 'sit_sigh', 'sit_phone', 'sit_arms_crossed',
  'nice_hum', 'nice_fuss', 'sit_nice_hum', 'sit_nice_fuss']);
const MOODY = { 開心: ['nice_hum', 0.4], 有點緊張: ['nice_fuss', 0.5] }; // 心情看得出來的小動作（characters/nice-moves.js）
const BAG_PEOPLE = new Set(['grandma', 'auntie', 'accountant', 'rich', 'scam_victim']);
const ease = (v) => v * v * (3 - 2 * v);

export class Customer {
  constructor(event, number, colliders) {
    this.event = event = tune(event, openingLineFor(event)); // 臉色跟他要講的第一句是同一種心情
    this.number = number;
    this.colliders = colliders;
    const female = event?.look?.female ?? (/阿嬤|阿姨|老闆娘|媽媽|會計姐|護理師/.test(event?.who ?? '') || (!/大叔|阿伯|大哥|大戶|老闆|業務/.test(event?.who ?? '') && Math.random() < 0.45));
    this.voice = event?.arch === 'grandma' ? 'grandma' : female ? 'f' : 'm';
    this.person = prepPerson(createPerson(this.born = { seed: event?.seed ?? seedCounter++, role: 'customer', archetype: event?.arch ?? 'uncle', who: event?.who, look: { ...event?.look, female, ...(event?.protected && { wig: false }) } }));
    this.person.voiceId = this.voice; // 直接給文字的台詞用這個人的聲音（audio/voice-id.js）
    this.person.heart = heartOf(this); // 他現在的心情（mood.js）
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
    startWalk(this, this.person.group);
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
    if (this.path.length && this.#behind(dt, g)) { this.v = 0; if (this.person.action === 'walk') this.person.setAction('idle'); }
    else if (this.path.length) { if (this.heldT > 0 && this.person.action === 'idle') this.person.setAction('walk'); this.#walk(dt, g); }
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

  // 被叫到了、前一位還沒離開窗口：停在他後面一步等，不要疊上去。最多等 5 秒（他可能倒在那裡了）
  #behind(dt, g) {
    if (this.state !== 'called' || !this.crowd || (this.heldT ?? 0) > 5) return false;
    const w = this.crowd.branch.anchors.custSpot, d = Math.hypot(g.position.x - w.x, g.position.z - w.z);
    const at = (o) => Math.hypot(o.pos.x - w.x, o.pos.z - w.z), L = this.crowd.list, man = d < 1.02 && d > 0.6 && L.find((o) => o !== this && !o.dead && o.rage && o.state === 'visitor' && at(o) < 0.62); // 鬧事的擋在正中間：走到他背後，把他擠開（front.js）
    if (!man && (d > 2.1 || d < 0.9 || !L.some((o) => o !== this && !o.dead && /^(leaving|leaving_out|at_window)$/.test(o.state) && at(o) < 0.8))) return false;
    this.heldT = (this.heldT ?? 0) + dt; return true;
  }

  // 沿著路線走（走法在 walk.js，跟行員共用）：客人另外會閃人、閃家具，太擠就側身
  #walk(dt, g) {
    const inside = this.state !== 'outside' && this.state !== 'leaving_out';
    const o = this.walkOpts ??= { push: (x, z) => this.#avoid(x, z), around: (from, to) => detour(from, to, this.colliders).slice(0, -1) };
    const people = this.crowd?.list;
    const r = walkStep(this, g, dt, {
      top: this.speed * (this.running ? 2.2 : 1), fast: this.running,
      others: people && (this.crowd.extras ? people.concat(this.crowd.extras) : people),
      push: inside ? o.push : null, around: inside ? o.around : null,
    });
    if (r === 2) {
      this.person.setAction(this.idleAfter ?? 'idle');
      const cb = this.onArrive; this.onArrive = null; cb?.(this);
    } else if (r === 0) this.targetYaw = this.heading + this.squeeze * 0.85;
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
      : r < 0.90 && !this.event?.kind ? 'sigh' // 日常的好人等一下不會嘆氣
      : '';
    const mood = MOODY[this.event?.emo]; if (mood && Math.random() < mood[1]) return (seated ? 'sit_' : '') + mood[0];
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
    this.events = events; events?.newShift?.();
    this.list = [];
    this.timers = []; // { t, fn }
    this.nextNumber = 101;
    this.calledNumber = 100; this.wasType = null;
    this.colliders = branch.colliders.filter((c) => c.maxZ < -0.6); // 大廳裡的障礙物
    for (const q of branch.anchors.seats) q.taken = null; // 椅子整個網頁共用一份：上一班坐著的人不要繼續佔著，不然新客人都站著等
    // 櫃檯：客人的上半身進不去（彎腰、被打到往前倒的時候頭不會穿進檯面）。位置從分行的碰撞框裡找
    const counter = branch.colliders.find((c) => c.minZ > -0.8 && c.minZ < -0.4 && c.maxZ > 0.4 && c.maxX - c.minX > 8);
    this.counter = counter ? { x: 0, z: 1, d: counter.minZ, top: COUNTER_TOP + 0.06 } : null;
  }

  get waiting() { return this.list.filter((c) => c.state === 'waiting' || c.state === 'entering'); }

  // 開局就坐滿一部分
  prefill(n) {
    for (let i = 0; i < n; i++) {
      const c = this.#spawn((!i && this.events.first?.()) || undefined); // 第一個叫到的當教學
      const seat = this.#freeSeat(c);
      c.pos.copy(seat.pos); c.person.group.rotation.y = seat.face; c.targetYaw = seat.face;
      c.state = 'waiting';
      c.person.setAction(c.idleAction);
    }
  }

  #spawn(event = this.events.draw(), number = this.nextNumber++) {
    const c = new Customer(event, number, this.colliders);
    c.crowd = this;
    c.person.barrier = this.counter;
    this.scene.add(c.person.group);
    this.list.push(c);
    return c;
  }

  #freeSeat(c) {
    const free = this.branch.anchors.seats.filter((s) => !s.taken);
    const spot = () => new THREE.Vector3((Math.random() - 0.5) * 10, 0, -3.6 - Math.random() * 1.5);
    const seat = free.length ? free[Math.floor(Math.random() * free.length)] : { pos: spot(), face: 0, taken: null };
    if (!free.length) for (let i = 0; i < 30 && this.colliders.some((k) => boxDist(seat.pos, k) < 0.4); i++) seat.pos = spot(); // 臨時站位不要落在紅龍、家具上，不然永遠走不到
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
  visitor(arch, { who = '', x = 0, look } = {}) {
    const c = this.#spawn({ arch, who, look, emo: '裝沒事', cat: '', visitor: true }, 0);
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
    const lane = a.queueLanes?.[WINDOWS_X.findIndex((x) => Math.abs(x - spot.x) < 1.3) + 1]; // 1.3：站在那個窗口後面排隊的（往旁邊、往後錯開一點）也走同一條車道，不然會斜斜切過去、中途點壓在紅龍上
    const via = lane
      ? lane.filter((q, i) => (i === lane.length - 1 || q.z > p.z + 0.3) && q.z < spot.z + 0.3) // 排在後面的不用先走到窗口前再退回來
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
    const q = this.list.filter((c) => c.state === 'waiting' || c.state === 'entering').sort((x, y) => (x.turn ?? x.number) - (y.turn ?? y.number)); // turn：插隊的人排的位置，號碼不變
    let c = q[0];
    if (!c) return null;
    // 剛剛那位也是來辦這一類的（前面的人不等走掉了、被 2 號叫走，就會變成連著來）：跟後面一位換號碼。你認得的人不換
    const same = (x) => !!x.event?.type && x.event.type === this.wasType, free = (x) => x.number > 0 /* 0 以下：指定要他來的（對手戲、荒唐事件） */ && x.turn === undefined && !x.event?.back /* 拿證件回來的：號碼是他自己那張舊的 */ && !x.label && !x.rage && !this.known?.(x);
    if (same(c) && free(c)) { const o = q.find((x) => x !== c && !same(x) && x.event !== undefined && free(x)); if (o) { [c.number, o.number] = [o.number, c.number]; c = o; } }
    this.wasType = c.event?.type ?? null;
    this.calledNumber = c.number;
    c.state = 'called'; c.heldT = 0;
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.wasSpeed = c.speed; const far = Math.hypot(c.pos.x, c.pos.z); if (c.event?.arch !== 'rusher') c.speed = THREE.MathUtils.clamp(far / 3, c.speed, c.person.gait === 'elder' ? 1.35 : 2.05); // 近的也走快一點，三、四秒就到，不讓你乾等；最快就是快步走（2.05），長輩照自己的速度
    c.goTo(this.pathToWindow(c.pos, this.branch.anchors.custSpot), () => {
      c.state = 'at_window'; c.speed = c.wasSpeed ?? c.speed;
      c.face(0);
      c.onAtWindow?.(c);
    }, { run: c.event?.arch === 'rusher' });
    return c;
  }

  leave(c, { angry = false, dazed = false } = {}) {
    if (c.dead) return; // 已經躺下了
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.state = 'leaving';
    c.path = []; c.onArrive = null; // 還在走去座位的人也停下來，不然走到了會變回「等候中」又被叫號
    const a = this.branch.anchors;
    c.idleAfter = 'idle';
    this.timers.push({ t: dazed ? 1.3 : 0.5, fn: () => { // 跟著遊戲時間走，暫停就停
      if (c.dead) return; // 正要走的時候倒下了
      c.speed = dazed ? 0.8 : angry ? 1.9 : 1.3;
      c.goTo([...this.#wayOut(c.pos), a.entrance, a.outside, new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * 14, 0, -19)], () => this.remove(c));
      c.state = 'leaving_out';
    } });
  }

  // 從窗口回去坐著，重新等號（對手戲收場用）
  requeue(c) {
    const seat = this.#freeSeat(c), inn = c.pos.z > 0.68 ? this.#wayOut(c.pos).slice(0, -1) : [], back = (inn.at(-1) ?? c.pos).clone().setZ(-2.4);
    c.number = this.nextNumber++; c.event.look = null; c.state = 'entering';
    c.goTo(this.aroundBelts(c.pos, [...inn, back, ...this.route(back, seat.pos)]), () => { c.state = 'waiting'; c.face(seat.face); c.person.setAction(c.idleAction); });
  }

  // 離開時在大廳裡走的那一段，走到門口裡面為止。
  // 人在窗口前、那個窗口有紅龍車道（anchors.queueLanes[窗口] = [入口, …, 出口]，bank 線提供）：沿車道倒著走回入口，靠右走讓出進來的人；
  // 沒有車道的窗口照舊先退到 z -2.4。之後每一段有家具或紅龍的碰撞框擋著就從角落繞（離開的人走路時不做避障，靠這裡先排好）。
  #wayOut(from) {
    const door = new THREE.Vector3((Math.random() - 0.5) * 2, 0, -12.5);
    const lane = from.z > -2.75 && Object.values(this.branch.anchors.queueLanes ?? {})
      .filter((l) => l.at(-1).distanceTo(from) < 2.4)
      .sort((p, q) => p.at(-1).distanceTo(from) - q.at(-1).distanceTo(from))[0];
    if (from.z > 0.68) { // 人在櫃檯裡：先從側門出去
      const x = (STAFF_PASS.minX + STAFF_PASS.maxX) / 2, out = new THREE.Vector3(x, 0, -1.4);
      return [new THREE.Vector3(from.x + 0.6, 0, 1.98), new THREE.Vector3(x - 0.6, 0, 1.98), new THREE.Vector3(x, 0, 1.05), out, ...this.#wayOut(out)].filter((q, i) => i > 1 || from.x < 6.5);
    }
    const via = lane ? lane.map((q) => new THREE.Vector3(q.x + 0.45, 0, q.z)).reverse()
      : from.z > -2.4 ? [new THREE.Vector3(from.x + (Math.random() - 0.5), 0, -2.4)] : [];
    const path = [];
    let at = from;
    for (const q of [...via, door]) { path.push(...this.#around(at, q)); at = q; }
    return path;
  }

  // 給不是客人的角色（警察、訪客那種照固定幾個點走的）用：點照舊，但兩點之間有紅龍就從柱子外面繞，點剛好落在紅龍上就挪到旁邊。
  // 只看紅龍（branch.stanchions.colliders，bank 線提供；沒有就原樣回傳），其他家具他們原本的點就排好了。
  aroundBelts(from, points) { return this.#aroundBodies(from, this.#aroundBelts(from, points)); }
  // 路上躺著人：那一段改走繞過家具、紅龍和地上的人的路；要站的地方剛好躺著人就站旁邊。bodies 由 mayhem/cleanup.js 的 boxes() 提供
  #aroundBodies(from, points) {
    const bodies = this.bodies?.() ?? []; if (!bodies.length) return points;
    const all = [...this.colliders, ...bodies], pad = 0.3;
    const inside = (p, L) => L.some((c) => p.x > c.minX - pad && p.x < c.maxX + pad && p.z > c.minZ - pad && p.z < c.maxZ + pad);
    const out = []; let at = from;
    for (const p of points) {
      let to = p;
      if (inside(p, bodies)) search: for (let r = 0.4; r < 2.6; r += 0.3) for (let i = 0; i < 12; i++) { const q = new THREE.Vector3(p.x + Math.sin(i / 6 * Math.PI) * r, 0, p.z + Math.cos(i / 6 * Math.PI) * r); if (q.z < -1.1 && q.z > -13.2 && Math.abs(q.x) < 8.2 && !inside(q, all)) { to = q; break search; } }
      if (bodies.some((c) => crosses(at, to, c))) for (let i = 0, a = at; i < 10; i++) { const q = wayAround(all, a, to, 0.3); if (q === to) break; out.push(q.clone()); a = q; }
      out.push(to.clone()); at = to;
    }
    return out;
  }
  #aroundBelts(from, points) {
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

  // 走不動 4 秒：跳過這個點；已經是最後一個點就當作到了
  #unstick(c, dt) {
    if (!c.path.length || c.abOwner || !['entering', 'visitor', 'waiting'].includes(c.state)) { c.stillT = 0; return; }
    c.stillAt ??= c.pos.clone();
    if (c.pos.distanceTo(c.stillAt) > 0.12 || c.person._fall) { c.stillAt.copy(c.pos); c.stillT = 0; return; }
    if ((c.stillT = (c.stillT ?? 0) + dt) < 4) return;
    c.stillT = 0; c.path.shift();
    if (c.path.length) return;
    c.person.setAction(c.idleAfter ?? 'idle');
    const cb = c.onArrive; c.onArrive = null; cb?.(c);
  }

  update(dt, t) {
    for (const q of [...this.timers]) if ((q.t -= dt) <= 0) { this.timers.splice(this.timers.indexOf(q), 1); q.fn(); }
    for (const c of this.list) { c.update(dt, t); this.#unstick(c, dt); }
    // 大門感應：有人靠近就開
    const near = this.list.some((c) => Math.abs(c.pos.z + 14) < 2.2 && Math.abs(c.pos.x) < 2.6) || !!this.doorWatch?.(); // doorWatch：不在人群名單裡的人（警察、外場的人）也會讓門打開
    const d = this.branch.doors;
    const want = near && this.branch.anchors.gate.state.open > 0.6 ? 1 : 0;
    d.set(THREE.MathUtils.damp(d.open, want, 6, dt));
    return near;
  }
}
