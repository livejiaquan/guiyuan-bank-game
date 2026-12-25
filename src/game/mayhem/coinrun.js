// 會跑的 1 元：軋帳差的那一塊錢長了腳，在大廳亂跑。追上去按、點它，或丟東西打中它都算抓到。
// 只在玩家走得到的地方跑（同一套繞路，碰撞框外擴比玩家的半徑大）；跑 TIRED 秒會累，慢到用走的就追得上。
import * as THREE from 'three';
import { wayAround, routeLength } from '../../scene/nav.js';
import { STAFF_PASS } from '../../scene/branch.js';

const TIRED = 16, EASE = 4;                 // 幾秒後開始累、再幾秒慢到底（你從座位走到大廳就要 7 秒）
const JOG = 1.9, FLEE = 2.9, SLOW = 0.6;    // 平常晃、你靠近時跑、累了（玩家走路 2.6）
const NEAR = 2.4, CLEAR = 0.3, HIT = 0.55;  // 你多近它會逃；離家具多遠；東西飛到多近算打中
const Y = 0.3;                              // 幣面中心離地
const REST = { every: 4.5, sec: 0.9 };      // 跑一陣會停下來回頭看你
const v = new THREE.Vector3(), w = new THREE.Vector3(), seg = new THREE.Line3();

function face() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#d9b44a'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#8d6a17'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke();
  g.fillStyle = '#6f500c'; g.font = '900 58px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', 64, 88);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function model() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9b44a, roughness: 0.35, metalness: 0.5 });
  const front = new THREE.MeshStandardMaterial({ map: face(), roughness: 0.45, metalness: 0.2 });
  const back = front.clone(); back.map = front.map.clone(); back.map.center.set(0.5, 0.5); back.map.rotation = Math.PI; // 背面的字才不會上下顛倒
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.035, 28), [gold, front, back]);
  disc.rotation.set(Math.PI / 2, Math.PI / 2, 0); disc.castShadow = true;
  body.add(disc);
  for (const x of [-0.05, 0.05]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), mat(0xffffff)); eye.position.set(x, 0.045, 0.022);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), mat(0x1b1b1b)); pupil.position.z = 0.026; eye.add(pupil);
    body.add(eye);
  }
  const limb = (x, y, L, r, color, tip) => { // 掛在上端轉的手腳
    const g = new THREE.Group(); g.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 6), mat(color)); m.position.y = -L / 2;
    const f = g.userData.foot = new THREE.Mesh(new THREE.SphereGeometry(tip, 8, 6), mat(tip > 0.03 ? 0xc92a1c : 0xffffff)); f.position.set(0, -L, tip > 0.03 ? 0.02 : 0); if (tip > 0.03) f.scale.set(0.8, 0.6, 1.4);
    g.add(m, f); body.add(g); return g;
  };
  const legs = [-0.055, 0.055].map((x) => limb(x, -0.13, 0.15, 0.012, 0x3a2c10, 0.036));
  const arms = [-0.15, 0.15].map((x) => limb(x, 0, 0.11, 0.01, 0x3a2c10, 0.022));
  return { root, body, legs, arms };
}

export class CoinRun {
  constructor(m, found) {
    this.m = m; this.found = found;
    this.t = 0; this.step = 0; this.rest = 0; this.sinceRest = 0; this.heading = 0; this.sound = 0;
    const M = this.M = model(), inter = { id: 'coin', label: '抓住 1 元！' };
    this.mesh = M.root;
    // 看不見的大球當點擊範圍，手機才好點
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    this.glint = new THREE.Object3D(); // shift 會讓它一閃一閃，這裡不用
    this.mesh.add(hit, this.glint); this.mesh.userData.interact = inter;
    // 玩家從員工通道出來走得到的點才列入
    this.cols = m.s.branch.colliders; this.spots = [];
    const door = new THREE.Vector3((STAFF_PASS.minX + STAFF_PASS.maxX) / 2, 0, -1.35);
    for (let x = -6.5; x <= 6.6; x += 1.3) for (let z = -11.5; z <= -1.6; z += 1.1) {
      const p = new THREE.Vector3(x, 0, z);
      if (this.#clear(p, 0.4) && routeLength(this.cols, door, p) < 40) this.spots.push(p);
    }
    const start = new THREE.Vector3(0, 0, -4);
    this.pos = (this.spots.reduce((a, b) => (!a || b.distanceTo(start) < a.distanceTo(start) ? b : a), null) ?? start).clone();
    this.to = this.#pick();
    this.mesh.position.copy(this.pos).setY(Y);
    this.mark = this.mesh.position.clone(); // 標示圈浮在頭上，不蓋住臉
    this.hop = 0; this.vy = 0; this.boost = 0; this.shots = 0; this.shoes = []; // 被槍打到（struck）：跳多高、多跑幾秒、中幾槍、掉在地上的鞋
    const W = m.weapons;
    this.coin = {
      mesh: this.mesh, glint: this.glint, ping: 1, run: this, spot: { where: '大廳' },
      goal: '那 1 元長腳跑了！追上去抓，或丟東西打它', get hint() { return W?.unlocked && !m.player.isTouch ? '它跑一陣子就會累。按 H 可以拔槍' : '它跑一陣子就會累'; },
      note: '那 1 元長腳在大廳亂跑，被你抓回來', log: '差的 1 元長腳在大廳亂跑，被你抓了回來',
    };
  }

  #clear(p, r) { return !this.cols.some((c) => p.x > c.minX - r && p.x < c.maxX + r && p.z > c.minZ - r && p.z < c.maxZ + r); }
  // 槍打它：打不死。跳起來、嚇得跑更快，前兩槍各掉一隻鞋；兩隻都掉了，光腳踩磁磚反而跑不快
  thing() { return { at: this.mesh.position, r: 0.2, obj: this.mesh, aim: true }; }
  struck({ dir }) {
    const m = this.m, at = this.mesh.position; this.shots++;
    this.vy = 3.4; this.boost = 2.6; this.rest = 0; this.sinceRest = 0; this.t = Math.max(0, this.t - 2); this.to = this.#pick();
    m.sparks(at, dir, 8, [0xffe788, 0xffc94b, 0xffffff], 2.8); m.flash(at, 0.4); m.sound.hit('metal', 'metal', 6, at, { why: '打中 1 元' }); m.s.audio.play('coin_single', { at, volume: 1 });
    const foot = this.M.legs[this.shoes.length]?.userData.foot; if (!foot) return;
    const shoe = foot.clone(); foot.getWorldPosition(shoe.position); shoe.scale.copy(foot.scale); shoe.userData.noCollide = true; shoe.raycast = () => {}; foot.visible = false; m.s.scene.add(shoe);
    this.shoes.push({ o: shoe, v: new THREE.Vector3(dir.x * 1.2 + Math.random() - 0.5, 2.6, dir.z * 1.2 + Math.random() - 0.5) });
    if (this.shoes.length === 1) m.s.ledger.log('coin_shot', '你對著 1 元開槍，它跳起來，掉了一隻鞋，跑得更快');
    if (this.shoes.length === 2) m.s.ledger.log('coin_shot', '1 元的另一隻鞋也掉了，光腳在磁磚上跑');
  }
  clean() { for (const q of this.shoes) q.o.removeFromParent(); this.shoes = []; }
  get tired() { return Math.min(1, Math.max(0, (this.t - TIRED) / EASE)); }

  // 下一個要跑去的點：你在附近就挑離你遠、又不會從你身邊經過的
  #pick() {
    const me = this.m.player.pos, near = me.distanceTo(this.pos) < NEAR * 1.6;
    let best = null, score = -Infinity;
    for (let i = 0; i < 8 && this.spots.length; i++) {
      const p = this.spots[Math.floor(Math.random() * this.spots.length)], d = p.distanceTo(this.pos);
      if (d < 1.5) continue;
      v.copy(p).sub(this.pos).normalize(); w.copy(me).sub(this.pos).setY(0).normalize();
      const s = near ? p.distanceTo(me) - v.dot(w) * 4 : Math.random();
      if (s > score) { score = s; best = p; }
    }
    return best ?? this.pos.clone();
  }

  update(dt) {
    if (this.m.s.coin !== this.coin) return false; // 抓到了、下班了
    if (dt <= 0) return true;
    this.t += dt * (this.wasNear ? 1.6 : 1); // 被你追著跑累得比較快
    const me = this.m.player.pos, k = this.tired, near = Math.hypot(me.x - this.pos.x, me.z - this.pos.z) < NEAR;
    if (near && !this.wasNear) { this.to = this.#pick(); this.rest = 0; }
    this.wasNear = near;
    this.sinceRest += dt;
    if ((!near || k >= 1) && this.sinceRest > REST.every) { this.sinceRest = 0; this.rest = REST.sec; }
    this.rest -= dt;
    this.boost -= dt; this.hop += this.vy * dt; this.vy -= 12 * dt; if (this.hop <= 0) { this.hop = 0; this.vy = 0; }
    for (const q of this.shoes) if (q.o.position.y > 0.02) { q.v.y -= 9.8 * dt; q.o.position.addScaledVector(q.v, dt); q.o.rotation.x += 9 * dt; if (q.o.position.y <= 0.02) { q.o.position.y = 0.02; q.o.rotation.set(0, q.o.rotation.y, 1.4); } }
    let speed = this.rest > 0 ? 0 : this.boost > 0 ? FLEE * 1.35 : ((near ? FLEE : JOG) * (1 - k) + SLOW * k) * (this.shoes.length > 1 ? 0.8 : 1);
    if (this.pos.distanceTo(this.to) < 0.2) this.to = this.#pick();
    v.copy(wayAround(this.cols, this.pos, this.to)).sub(this.pos).setY(0);
    const d = v.length();
    if (d > 0.01 && speed > 0) {
      const at = w.copy(this.pos).addScaledVector(v, Math.min(1, speed * dt / d));
      if (this.#clear(at, CLEAR) || !this.#clear(this.pos, CLEAR)) this.pos.copy(at); // 不往家具裡鑽
      else { this.to = this.#pick(); speed = 0; }
      this.heading = Math.atan2(v.x, v.z);
    } else this.heading = Math.atan2(me.x - this.pos.x, me.z - this.pos.z); // 停下來就回頭看你
    // 樣子：跑起來一跳一跳、手腳甩；累了彎腰喘
    const { root, body, legs, arms } = this.M;
    this.step += speed * dt * 7;
    const s = Math.sin(this.step), run = Math.min(1, speed / 1.5);
    root.position.copy(this.pos).setY(Y + Math.abs(s) * 0.09 * run + this.hop);
    this.mark.copy(root.position).y += 0.42;
    let dy = this.heading - root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    root.rotation.y += dy * Math.min(1, dt * 12);
    body.rotation.set(0.18 * run + k * (0.25 + Math.sin(this.t * 9) * 0.08), 0, s * 0.12 * run);
    legs.forEach((l, i) => { l.rotation.x = (i ? -s : s) * 0.9 * Math.min(1, speed); });
    arms.forEach((a, i) => { a.rotation.set((i ? s : -s) * run, 0, (i ? 1 : -1) * (0.9 - k * 0.6)); });
    this.sound -= dt * speed;
    if (this.sound <= 0) { this.sound = 1.5; this.m.s.audio.play('coin_single', { at: root.position, volume: 0.35 }); }
    // 丟東西打中它
    for (const p of this.m.projectiles.list) {
      if (p.back || p.dead || p.resting || p.debris || !p.v) continue;
      seg.start.copy(p.mesh.position).addScaledVector(p.v, -dt); seg.end.copy(p.mesh.position);
      if (seg.closestPointToPoint(root.position, true, v).distanceTo(root.position) > HIT) continue;
      this.coin.log = '差的 1 元長腳在大廳亂跑，被你丟東西打了下來';
      this.m.hitStop(0.08); this.m.flash(root.position, 0.5);
      this.m.sparks(root.position, w.set(0, 1, 0), 10, [0xffe788, 0xffc94b], 2.6);
      this.m.sound.hit('metal', 'metal', 6, root.position, { why: '打中 1 元' });
      this.found();
      return false;
    }
    return true;
  }
}
