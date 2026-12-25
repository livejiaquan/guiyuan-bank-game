// 丟出去的東西。會撞牆、玻璃、家具、螢幕（world.js 的三角形格子），會彈、會滾、會疊；
// 紙類飄、硬幣立著滾、印章重。散出來的硬幣、傳票、飯粒用 InstancedMesh，不管多少都只多幾個 draw call。
import * as THREE from 'three';
import { COUNTER_TOP } from '../../scene/branch.js';
import { LOW } from '../quality.js';
import { kindOf, powerOf } from './kinds.js';

const G = 9.8;
const MAX_LIVE = LOW ? 40 : 90;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);

// 一池同樣的小東西
class Pool {
  constructor(scene, geometry, material, count) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = !LOW; this.mesh.visible = false;
    this.mesh.userData.noCollide = true;
    this.owner = new Array(count).fill(null);
    this.next = 0; this.live = 0; this.dirty = false;
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < count; i++) { this.mesh.setMatrixAt(i, hide); this.mesh.setColorAt(i, new THREE.Color(0xffffff)); }
    this.hide = hide;
    scene.add(this.mesh);
  }
  take(p, color) {
    const i = this.next; this.next = (this.next + 1) % this.owner.length;
    if (this.owner[i]) this.owner[i].dead = true; else this.live++;
    this.owner[i] = p;
    if (color !== undefined) { this.mesh.setColorAt(i, tmpColor.set(color)); this.mesh.instanceColor.needsUpdate = true; }
    this.mesh.visible = true;
    return i;
  }
  put(i, obj) { obj.updateMatrix(); this.mesh.setMatrixAt(i, obj.matrix); this.dirty = true; }
  free(i, p) {
    if (this.owner[i] !== p) return;
    this.owner[i] = null; this.live--;
    this.mesh.setMatrixAt(i, this.hide); this.dirty = true;
    if (this.live <= 0) { this.live = 0; this.flush(); this.mesh.visible = false; }
  }
  flush() { if (this.dirty) { this.mesh.instanceMatrix.needsUpdate = true; this.dirty = false; } }
}
const tmpColor = new THREE.Color();

export class Projectiles {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.onHit = null; // (proj, target, dir) => void　遊戲邏輯（shift.js）
    this.onLand = null;
    this.targets = []; // {person, kind, customer?}
    this.world = null; // World：場景碰撞
    this.fx = null; // Mayhem：聲音、打擊感、人物倒地、可以撞倒的東西
    const std = (o) => new THREE.MeshStandardMaterial(o);
    this.pools = {
      coin: new Pool(scene, new THREE.CylinderGeometry(0.011, 0.011, 0.002, 10), std({ color: 0xffffff, roughness: 0.3, metalness: 0.85 }), LOW ? 24 : 56),
      sheet: new Pool(scene, new THREE.BoxGeometry(0.19, 0.0012, 0.105), std({ color: 0xffffff, roughness: 0.85 }), LOW ? 20 : 48),
      bit: new Pool(scene, new THREE.BoxGeometry(1, 1, 1), std({ color: 0xffffff, roughness: 0.8 }), LOW ? 48 : 128),
      ball: new Pool(scene, new THREE.SphereGeometry(1, 9, 6), std({ color: 0xffffff, roughness: 0.7 }), 12),
    };
  }

  clear() {
    for (let i = this.list.length - 1; i >= 0; i--) this.#kill(i);
  }

  // aim：瞄準的點（自動瞄準時是對方的頭），有給就算好拋物線
  // back：客人丟回來的（會打到你、不算你丟的）；skip：剛出手時不要撞到丟的人自己
  // mark：你瞄的那個人。路上只有真的擋到別人的身體才算別人，擦過去不算
  throw(mesh, from, dir, { speed, kind = 'ticket', spin, aim = null, back = false, skip = null, mark = null } = {}) {
    const K = kindOf(kind);
    mesh.position.copy(from);
    this.scene.add(mesh);
    const sp = speed ?? K.speed;
    const v = dir.clone().normalize().multiplyScalar(sp);
    if (aim) {
      const t = Math.max(0.05, from.distanceTo(aim) / sp) * (1 + K.drag * 0.35);
      v.copy(aim).sub(from).divideScalar(t); v.y += 0.5 * G * t;
    } else v.y += K.up;
    const s = spin ?? K.spin;
    const p = this.#make(mesh, v, kind, new THREE.Vector3(rnd(-s, s), rnd(-s, s), rnd(-s, s)));
    p.mine = !back; p.back = back; p.skip = skip; p.mark = mark;
    this.fx?.thrown(p);
    return p;
  }

  // 散出來的小東西（硬幣、傳票、飯粒、碎屑）。simple：只是打擊的火花，不撞場景
  spawn(kind, pos, vel, { pool = null, color, scale = 1, simple = false, ttl, mesh = null, spin } = {}) {
    const K = kindOf(kind);
    const obj = mesh ?? new THREE.Object3D();
    obj.position.copy(pos);
    if (mesh) this.scene.add(mesh); else obj.scale.setScalar(scale);
    const s = spin ?? K.spin;
    const p = this.#make(obj, vel.clone(), kind, new THREE.Vector3(rnd(-s, s), rnd(-s, s), rnd(-s, s)));
    p.debris = true; p.simple = simple; p.hit = true;
    if (ttl) p.ttl = ttl;
    if (!mesh && pool) { p.pool = this.pools[pool]; p.slot = p.pool.take(p, color); if (pool === 'ball') p.r = scale; else if (pool === 'bit') p.r = scale * 0.6; }
    if (simple) p.floor = this.world?.ready ? Math.max(0, this.world.groundY(pos.x, pos.y, pos.z, 2.5)) : 0;
    return p;
  }

  #make(mesh, v, kind, spin) {
    const K = kindOf(kind);
    const p = { mesh, v, kind, K, r: K.r, life: 0, ttl: K.ttl, spin, resting: false, grounded: false, hit: false, hits: [], bounces: 0, debris: false, simple: false, dead: false, phase: Math.random() * 6.28, zone: 'body', power: 0, pool: null, slot: -1, burst: false, quiet: 0 };
    this.list.push(p);
    if (this.list.length > MAX_LIVE) { // 太多了：收掉最舊、已經停下來的
      const i = this.list.findIndex((q) => q.resting || q.simple);
      this.#kill(i >= 0 ? i : 0);
    }
    return p;
  }

  #kill(i) {
    const p = this.list[i]; if (!p) return;
    this.list.splice(i, 1);
    if (p.pool) p.pool.free(p.slot, p); else this.scene.remove(p.mesh);
    p.dead = true;
  }

  remove(p) { const i = this.list.indexOf(p); if (i >= 0) this.#kill(i); }
  // 不再飛了，但模型留在場景裡（被人接住、被撿起來）。回傳那個模型
  detach(p) { const i = this.list.indexOf(p); if (i >= 0) this.list.splice(i, 1); p.dead = true; return p.mesh; }

  update(dt) {
    if (dt <= 0) return;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (!p) continue;
      if (p.dead) { this.#kill(i); continue; }
      p.life += dt;
      if (p.quiet > 0) p.quiet -= dt;
      if (p.stuck) this.#stuck(p, dt);
      else if (!p.resting) {
        const n = Math.min(4, Math.max(1, Math.ceil(p.v.length() * dt / 0.22)));
        for (let k = 0; k < n && !p.resting && !p.dead && !p.stuck; k++) {
          if (p.simple) this.#spark(p, dt / n); else if (p.grounded) this.#slide(p, dt / n); else this.#fly(p, dt / n);
          if (this.list[i] !== p) break; // 被接住、被沒收了
        }
      }
      if (this.list[i] !== p) continue; // 被接住、被沒收了
      const left = p.ttl - p.life;
      if (left <= 0 || p.dead) { this.#kill(i); continue; }
      if (left < 0.4) { p.base ??= p.mesh.scale.clone(); p.mesh.scale.copy(p.base).multiplyScalar(left / 0.4); }
      if (p.pool) p.pool.put(p.slot, p.mesh);
    }
    for (const k in this.pools) this.pools[k].flush();
  }

  // 只是火花：重力、彈一下地板就沒了
  #spark(p, h) {
    p.v.y -= G * h;
    p.v.multiplyScalar(Math.exp(-p.K.drag * h));
    p.mesh.position.addScaledVector(p.v, h);
    p.mesh.rotation.x += p.spin.x * h; p.mesh.rotation.z += p.spin.z * h;
    if (p.mesh.position.y < p.floor + p.r && p.v.y < 0) { p.mesh.position.y = p.floor + p.r; p.v.y *= -0.3; p.v.x *= 0.5; p.v.z *= 0.5; }
  }

  // 黏在人臉上一下（號碼牌貼在額頭）
  #stuck(p, h) {
    const s = p.stuck; s.t -= h;
    const head = s.person.getHeadPosition?.(tmp);
    if (!head || s.t <= 0 || !s.person.group.parent) {
      p.stuck = null; p.v.set(rnd(-0.4, 0.4), 0.3, rnd(-0.4, 0.4));
      return;
    }
    p.mesh.position.copy(head).add(s.off);
    p.mesh.rotation.copy(s.rot);
  }

  #fly(p, h) {
    const K = p.K, v = p.v, pos = p.mesh.position;
    const hs = Math.hypot(v.x, v.z);
    const floaty = K.flutter && hs < 5;
    v.y -= G * h;
    const f = Math.exp(-K.drag * h); v.x *= f; v.z *= f;
    if (K.flutter) {
      // 紙：往下掉得慢，左右晃
      if (v.y < 0) v.y *= Math.exp(-(floaty ? 6.5 : 2) * K.flutter * h);
      if (floaty) {
        const a = Math.sin(p.life * 8 + p.phase) * K.flutter * 3.2;
        v.x += Math.cos(p.phase * 3) * a * h; v.z += Math.sin(p.phase * 3) * a * h;
      }
    }
    const sp = v.length();
    if (sp < 1e-4) { pos.y -= 1e-4; return; }
    const ax = pos.x, ay = pos.y, az = pos.z;
    let bx = ax + v.x * h, by = ay + v.y * h, bz = az + v.z * h;

    // 有人要接（mayhem/catch.js）：快到之前問一次；要接的話往他手上飛，到了就停在他手上
    const C = this.fx?.catches;
    if (C && p.mine && !p.asked && !p.hit && !p.bounces && this.#incoming(p, C)) return;
    if (p.catcher) {
      if (p.bounces) { p.catcher = null; C.missed(p); } else if (this.#toHand(p, h, C)) return;
    }
    // 客人丟回來的：打到你
    if (C && p.back && !p.hit && this.#player(p, bx, by, bz, sp, C)) return;
    // 人
    if (!p.debris && !p.catcher && p.kind !== 'back' && !(p.hit && !p.hits.length) && this.#people(p, bx, by, bz, sp)) return; // hit 被外面先設成 true 的（測試用）不再判定
    // 會被撞倒的東西（紅龍、立牌、桌上的小物）
    if (!p.debris && sp > 1.5 && this.fx?.breakables.hitBy(p, bx, by, bz, sp)) {
      v.multiplyScalar(-0.3); v.y = Math.abs(v.y) * 0.4 + 1; p.bounces++;
      return;
    }
    // 疊在已經停下來的東西上面
    if (v.y < 0 && !p.pool && this.#stack(p, bx, by, bz)) return;

    const w = this.world;
    if (!w?.ready) { this.#oldFloor(p, bx, by, bz); return; }
    const k = p.r / sp;
    const hit = w.segment(ax, ay, az, bx + v.x * k, by + v.y * k, bz + v.z * k);
    if (!hit) { pos.set(bx, by, bz); this.#turn(p, h, floaty); this.#bounds(p); return; }
    // 撞到了：退回到接觸點，反彈
    pos.set(hit.x + hit.nx * p.r, hit.y + hit.ny * p.r, hit.z + hit.nz * p.r);
    const vn = v.x * hit.nx + v.y * hit.ny + v.z * hit.nz; // 負的
    const soft = hit.name === 'soft';
    const e = K.e * (soft ? 0.3 : hit.name === 'glass' ? 1.15 : 1);
    v.x -= (1 + e) * vn * hit.nx; v.y -= (1 + e) * vn * hit.ny; v.z -= (1 + e) * vn * hit.nz;
    // 切線方向的摩擦
    const vn2 = v.x * hit.nx + v.y * hit.ny + v.z * hit.nz;
    const keep = 1 - Math.min(0.9, K.f * (soft ? 0.9 : 0.55));
    v.x = (v.x - vn2 * hit.nx) * keep + vn2 * hit.nx; v.y = (v.y - vn2 * hit.ny) * keep + vn2 * hit.ny; v.z = (v.z - vn2 * hit.nz) * keep + vn2 * hit.nz;
    p.spin.multiplyScalar(0.55).add(tmp.set(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)));
    p.bounces++;
    const speedN = -vn;
    this.#impact(p, hit, speedN);
    if (p.dead) return;
    if (hit.ny > 0.6 && Math.abs(v.x * hit.nx + v.y * hit.ny + v.z * hit.nz) < (K.flutter ? 2.5 : 0.9)) {
      p.grounded = true; v.y = 0;
      if (K.flutter) { v.x *= 0.3; v.z *= 0.3; }
    }
  }

  #turn(p, h, floaty) {
    const r = p.mesh.rotation;
    if (floaty) { // 紙飄的時候大致攤平、搖來搖去
      r.x += (Math.sin(p.life * 7 + p.phase) * 0.7 - r.x) * Math.min(1, h * 6);
      r.z += (Math.cos(p.life * 6 + p.phase) * 0.5 - r.z) * Math.min(1, h * 6);
      r.y += p.spin.y * 0.2 * h;
    } else { r.x += p.spin.x * h; r.y += p.spin.y * h; r.z += p.spin.z * h; }
  }

  #bounds(p) {
    const q = p.mesh.position;
    if (q.y < -3 || Math.abs(q.x) > 40 || q.z < -45 || q.z > 20) p.dead = true;
  }

  // 還沒建好碰撞之前（或建失敗）：只有地板和櫃檯檯面，跟以前一樣
  #oldFloor(p, bx, by, bz) {
    const pos = p.mesh.position, v = p.v;
    pos.set(bx, by, bz);
    const top = Math.abs(bx) < 8.3 && bz > -0.5 && bz < 0.6 && by < COUNTER_TOP + 0.01 + p.r && by > COUNTER_TOP - 0.15 ? COUNTER_TOP : 0;
    if (pos.y < top + p.r && v.y < 0) {
      pos.y = top + p.r; const sN = -v.y; v.y *= -p.K.e; v.x *= 0.5; v.z *= 0.5;
      this.#impact(p, { x: bx, y: top, z: bz, nx: 0, ny: 1, nz: 0, name: 'tile', surface: 5 }, sN);
      if (Math.abs(v.y) < 0.6) { p.grounded = true; v.y = 0; }
    }
  }

  // 這一路飛過去 C.lookahead 秒內會先到誰身上：問他接不接（一樣東西只問一次）
  #incoming(p, C) {
    const pos = p.mesh.position, v = p.v, hs2 = v.x * v.x + v.z * v.z;
    if (hs2 < 4) return false;
    let best = null, bestT = C.lookahead;
    for (const t of this.targets) {
      const person = t.person;
      if (!person.group.visible) continue;
      const g = person.group.position, rx = g.x - pos.x, rz = g.z - pos.z;
      const tt = (rx * v.x + rz * v.z) / hs2;
      if (tt <= 0 || tt > bestT) continue;
      const mx = rx - v.x * tt, mz = rz - v.z * tt, rr = p.mark && p.mark !== person ? (person.radius ?? 0.3) * 0.8 : (person.radius ?? 0.3) + 0.12;
      if (mx * mx + mz * mz > rr * rr) continue;
      const y = pos.y + v.y * tt - 0.5 * G * tt * tt;
      if (y < g.y + 0.45 || y > g.y + (person.height ?? 1.65) + 0.2) continue;
      best = t; bestT = tt;
    }
    if (!best) return false;
    p.asked = true;
    if (C.decide(p, best, bestT)) {
      p.catcher = best;
      // 人就在窗口、飛不到 C.reach 秒就到了：最後這一小段慢一點，手才來得及舉起來（沒有要接的完全不變）
      const toHand = bestT - 0.36 / Math.sqrt(hs2); // 手伸在身體前面，東西會早一點到
      if (toHand < C.reach) v.multiplyScalar(Math.max(0.4, toHand / C.reach));
    }
    return false;
  }

  // 往他舉起來的手飛；夠近（或已經到他身上）就算接住
  #toHand(p, h, C) {
    const hand = C.handOf(p.catcher, tmp2);
    if (!hand) { p.catcher = null; return false; }
    const pos = p.mesh.position, v = p.v, sp = v.length();
    const d = tmp.copy(hand).sub(pos), dist = d.length();
    const g = p.catcher.person.group.position;
    // 夠近、已經飛到手的位置、或已經到他身上：都算接住
    if (dist < Math.max(0.16, sp * h * 1.3) || d.dot(v) <= 0 || Math.hypot(pos.x - g.x, pos.z - g.z) < 0.34) { C.caught(p); return true; }
    v.lerp(d.multiplyScalar(sp / dist), Math.min(1, h * 22));
    return false;
  }

  // 客人丟回來的東西打到你（你的頭和上半身）。走開就打不到
  #player(p, bx, by, bz, sp, C) {
    const P = this.fx.player?.pos;
    if (!P) return false;
    if (C.deflect(p, bx, bz)) return true; // 你按了「接」
    const dx = bx - P.x, dz = bz - P.z, rr = 0.3 + p.r * 0.5;
    if (dx * dx + dz * dz > rr * rr || by < 1.0 || by > 1.88) return false;
    const dir = tmp.set(p.v.x, 0, p.v.z).normalize().clone();
    p.mesh.position.set(bx, by, bz);
    p.hit = true; p.bounces++;
    // 從你臉上彈開，掉在桌上或地上
    p.v.set(-dir.x * rnd(0.8, 1.6) + rnd(-0.5, 0.5), rnd(1.0, 1.9), -dir.z * rnd(0.8, 1.6) + rnd(-0.5, 0.5));
    p.spin.set(rnd(-10, 10), rnd(-10, 10), rnd(-10, 10));
    C.hitPlayer(p, sp);
    if (p.K.burst && !p.burst && sp > 2.5) this.#burst(p, dir.negate());
    return true;
  }

  #people(p, bx, by, bz, sp) {
    // 一次可能碰到好幾個人（站在一起）：先算你瞄的那個，再來是離東西最近的，不是名單上排前面的
    const L = this.near ??= []; L.length = 0;
    for (const t of this.targets) { const g = t.person.group; if (!g.visible) continue; const d = Math.hypot(bx - g.position.x, bz - g.position.z); if (d < 2.4) L.push([t.person === p.mark ? d - 0.4 : d, t]); }
    if (L.length > 1) L.sort((a, b) => a[0] - b[0]);
    for (const [, t] of L) {
      const person = t.person;
      if (!person.group.visible || (person === p.skip && p.life < 0.7)) continue;
      let g = this.fx?.bodies.at(person, tmp2) ?? person.group.position;
      const height = person.height ?? 1.65;
      let rr = p.mark && p.mark !== person && !p.bounces ? (person.radius ?? 0.3) * 0.8 + p.r * 0.5 : (person.radius ?? 0.3) + 0.05 + p.r * 0.6;
      let dx = bx - g.x, dz = bz - g.z, d = Math.hypot(dx, dz);
      // 坐著、彎腰的人比較矮：頭在哪裡照他現在真正的位置算（倒在地上的照站著算，才打得到）
      let top = g.y + height + 0.12, headY = g.y + height * 0.84;
      if (!this.fx?.bodies.busy(person)) {
        const hp = person.getHeadPosition?.(tmp);
        if (hp && hp.y < g.y + height * 0.8) { headY = hp.y - 0.13; top = hp.y + 0.25; }
      }
      // 往前傾、歪著身體的人，頭不在腳的正上方：頭另外看一次，不然瞄著頭丟會從臉上穿過去
      const miss = d >= rr || by < g.y - 0.05 || by > top, hd = miss ? person.getHeadPosition?.(tmp) : null, face = hd && Math.hypot(bx - hd.x, by - hd.y, bz - hd.z) < 0.17 + p.r;
      if (miss && !face) continue;
      if (face) { g = tmp2.copy(hd); rr = 0.17 + p.r; dx = bx - g.x; dz = bz - g.z; d = Math.hypot(dx, dz); }
      const zone = face || by > headY ? 'head' : by > g.y + (headY - g.y) * 0.5 ? 'body' : 'legs';
      const first = !p.hits.includes(person);
      const dir = tmp.set(p.v.x, 0, p.v.z).normalize().clone();
      // 彈開
      const nx = d > 1e-4 ? dx / d : -dir.x, nz = d > 1e-4 ? dz / d : -dir.z;
      p.mesh.position.set(g.x + nx * rr, by, g.z + nz * rr);
      const vn = p.v.x * nx + p.v.z * nz;
      if (vn < 0) { p.v.x -= 1.4 * vn * nx; p.v.z -= 1.4 * vn * nz; }
      p.v.x *= 0.4; p.v.z *= 0.4; p.v.y = Math.max(p.v.y * 0.3, 0) + rnd(1.2, 2.4);
      p.spin.set(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12));
      p.direct = p.bounces === 0; // 出手後沒先撞到別的東西就打到人＝直接丟中；彈過來波及的不算（警察看這個決定會不會帶走）
      p.bounces++;
      if (first && p.hits.length < 2 && (p.hits.length === 0 || sp > 4)) {
        p.hits.push(person); p.hit = true; p.zone = zone; p.power = Math.max(p.minPower ?? 0, powerOf(p.kind, sp));
        const allow = this.fx ? this.fx.hitPerson(p, t, dir, sp) : true;
        if (p.K.burst && !p.burst && sp > 2.5) this.#burst(p, dir);
        if (allow !== false && p.K.stick && zone === 'head' && Math.random() < p.K.stick && !p.dead) {
          const head = person.getHeadPosition(new THREE.Vector3());
          p.stuck = { person, t: rnd(0.7, 1.3), off: p.mesh.position.clone().setY(head.y + 0.04).sub(head).setLength(0.13), rot: new THREE.Euler(Math.PI / 2 + rnd(-0.3, 0.3), Math.atan2(-dir.x, -dir.z), rnd(-0.5, 0.5)) };
        }
        this.onHit?.(p, t, dir);
      } else if (p.quiet <= 0) { p.quiet = 0.2; this.fx?.bump(p, sp); }
      return true;
    }
    return false;
  }

  #stack(p, bx, by, bz) {
    for (const q of this.list) {
      if (q === p || !q.resting || q.pool || q.debris) continue;
      const top = q.mesh.position.y + (q.K.r * 0.7);
      const reach = (p.r + q.K.r) * 0.8;
      if (Math.abs(bx - q.mesh.position.x) > reach || Math.abs(bz - q.mesh.position.z) > reach) continue;
      if (by - p.r > top || p.mesh.position.y - p.r < top - 0.04) continue;
      const sN = -p.v.y;
      p.mesh.position.set(bx + rnd(-0.01, 0.01), top + p.r, bz + rnd(-0.01, 0.01));
      this.#impact(p, { x: bx, y: top, z: bz, nx: 0, ny: 1, nz: 0, name: q.K.snd === 'paper' || q.K.snd === 'book' ? 'soft' : 'hard', surface: 0, onItem: true }, sN);
      if (sN < 3.5) { p.v.set(0, 0, 0); this.#rest(p, top); } else { p.v.y *= -p.K.e; p.v.x *= 0.5; p.v.z *= 0.5; }
      return true;
    }
    return false;
  }

  // 落地之後：滑、滾，滾到邊邊會掉下去
  #slide(p, h) {
    const K = p.K, v = p.v, pos = p.mesh.position, w = this.world;
    let sp = Math.hypot(v.x, v.z);
    const decel = K.roll ? 0.35 + (1 - K.roll) * 1.6 : 2.5 + K.f * 7;
    const next = Math.max(0, sp - decel * h);
    if (next < (K.roll ? 0.12 : 0.05)) { this.#rest(p, pos.y - p.r); return; }
    v.x *= next / sp; v.z *= next / sp; sp = next;
    if (K.roll && sp > 0.4) { // 滾的東西會慢慢拐彎
      const turn = Math.sin(p.phase) * 0.9 * h; const c = Math.cos(turn), s = Math.sin(turn);
      const x = v.x * c - v.z * s; v.z = v.x * s + v.z * c; v.x = x;
    }
    if (w?.ready) {
      const k = p.r / sp;
      const hit = w.segment(pos.x, pos.y, pos.z, pos.x + v.x * (h + k), pos.y, pos.z + v.z * (h + k));
      if (hit && Math.abs(hit.ny) < 0.6) {
        const vn = v.x * hit.nx + v.z * hit.nz;
        v.x -= (1 + K.e) * vn * hit.nx; v.z -= (1 + K.e) * vn * hit.nz;
        pos.x = hit.x + hit.nx * p.r; pos.z = hit.z + hit.nz * p.r;
        if (-vn > 0.7) this.#impact(p, hit, -vn);
      } else { pos.x += v.x * h; pos.z += v.z * h; }
      const gy = w.groundY(pos.x, pos.y + 0.03, pos.z, p.r + 0.12);
      if (gy === -Infinity) { p.grounded = false; return; } // 滾出桌緣
      pos.y = gy + p.r;
    } else { pos.x += v.x * h; pos.z += v.z * h; }
    const r = p.mesh.rotation;
    if (p.kind === 'coin') { // 硬幣立著滾，快停的時候開始晃
      const wob = sp < 0.9 ? (0.9 - sp) / 0.9 : 0;
      r.set(0, Math.atan2(v.x, v.z), Math.PI / 2 - wob * 1.2 * (0.6 + 0.4 * Math.sin(p.life * 22)), 'YXZ');
      p.roll = (p.roll ?? 0) + sp / 0.011 * h;
    } else if (K.roll) { r.x += sp / Math.max(0.02, p.r) * h * 0.6; r.z += p.spin.z * 0.1 * h; }
    else { r.x += (K.lie[0] - r.x) * Math.min(1, h * 14); r.z += (K.lie[1] - r.z) * Math.min(1, h * 14); r.y += p.spin.y * 0.25 * h * Math.min(1, sp); }
    this.#bounds(p);
  }

  #rest(p, surfaceY) {
    p.resting = true; p.grounded = false; p.v.set(0, 0, 0);
    const K = p.K;
    p.mesh.rotation.set(K.lie[0], p.mesh.rotation.y, K.lie[1]);
    p.mesh.position.y = surfaceY + K.lie[2] + (p.pool === this.pools.ball ? p.r : 0);
    if (p.kind === 'coin') this.fx?.settle(p);
    this.onLand?.(p);
  }

  #impact(p, hit, speedN) {
    if (p.simple) return;
    this.fx?.hitWorld(p, hit, speedN);
    if (p.K.burst && !p.burst && speedN > 2.5) this.#burst(p, tmp.set(hit.nx, hit.ny, hit.nz).clone());
  }

  // 散開：傳票滿天飛、硬幣滾滿地、飯菜噴出來、橘子滾走
  #burst(p, n) {
    p.burst = true;
    const at = p.mesh.position, v = p.v, fx = this.fx;
    const fan = (speed, up) => tmp.set(v.x * 0.35 + n.x * 0.6 + rnd(-1, 1) * speed, Math.abs(v.y) * 0.2 + rnd(0.4, 1) * up, v.z * 0.35 + n.z * 0.6 + rnd(-1, 1) * speed).clone();
    switch (p.K.burst) {
      case 'sheets': {
        const count = LOW ? 8 : 16, tints = [0xfdf6f4, 0xfbe9ea, 0xfff7d6, 0xf4f4ee];
        for (let i = 0; i < count; i++) this.spawn('sheet', at, fan(2.2, 3.6), { pool: 'sheet', color: tints[i % tints.length] }).mesh.rotation.set(rnd(-1, 1), rnd(0, 6), rnd(-1, 1));
        if (p.kind === 'vouchers' || p.K.scatter) p.dead = true; // 橡皮筋斷了，整疊散光
        fx?.burst(p, 'sheets');
        break;
      }
      case 'coins': {
        const count = LOW ? 9 : 18, metals = [0xd9b44a, 0xc9c9c2, 0xc9914f];
        for (let i = 0; i < count; i++) this.spawn('coin', at, fan(2.6, 3.2), { pool: 'coin', color: metals[i % 3] });
        if (p.K.scatter) p.dead = true; else p.mesh.scale.multiplyScalar(0.82); // 硬幣捲整條散掉；零錢袋只是扁一點
        fx?.burst(p, 'coins');
        break;
      }
      case 'food': {
        const count = LOW ? 10 : 24, food = [0xfafaf5, 0xfafaf5, 0xe85d2a, 0xf2c922, 0x4ea832, 0x9c531e];
        for (let i = 0; i < count; i++) this.spawn('bit', at, fan(2.4, 3), { pool: 'bit', color: food[i % food.length], scale: rnd(0.008, 0.016), ttl: rnd(7, 11) });
        fx?.burst(p, 'food');
        break;
      }
      case 'splash': {
        const count = LOW ? 8 : 18, tea = [0xb6844f, 0x9e502e, 0xe9f3f5, 0x2a2420];
        for (let i = 0; i < count; i++) this.spawn('bit', at, fan(2.2, 2.6), { pool: 'bit', color: tea[i % tea.length], scale: rnd(0.008, 0.014), ttl: rnd(4, 7) });
        fx?.burst(p, 'food');
        break;
      }
      case 'shatter': { // 杯子、盆栽、眼鏡：碎一地（只有碎片，沒有別的）
        const count = LOW ? 7 : 14, tints = p.K.bits ?? [0xf1ede2];
        for (let i = 0; i < count; i++) this.spawn('bit', at, fan(2.4, 2.8), { pool: 'bit', color: tints[i % tints.length], scale: rnd(0.008, 0.02), ttl: rnd(8, 12) });
        p.dead = true;
        fx?.burst(p, 'shatter');
        break;
      }
      case 'oranges': {
        for (let i = 0; i < 5; i++) this.spawn('orange1', at, fan(1.8, 2.4), { pool: 'ball', color: i % 2 ? 0xf49822 : 0xe98213, scale: 0.035 });
        p.dead = true;
        fx?.burst(p, 'oranges');
        break;
      }
    }
  }
}
