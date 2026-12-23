// 地上會滑的範圍（珍奶、零錢）：走過去的人會滑倒，玩家會滑出去一段。弱勢客人不會滑倒。
import * as THREE from 'three';
import { TELLER, LOBBY, STAFF_PASS } from '../../scene/branch.js';

const ZONES = [TELLER, STAFF_PASS, LOBBY];
const DIR = new THREE.Vector3();

export class Slick {
  constructor(a) { this.a = a; this.s = a.s; this.patches = []; this.cd = new Map(); this.last = new Map(); this.slide = new THREE.Vector3(); this.pLast = null; this.slipT = 0; }

  // what：事件簿和「被什麼弄倒」用的名字（OBJ_NAME 的鍵）。inside(x, z) 有給就用它判斷，沒給就是圓
  add({ x, z, r, what, inside = null, onFall = null }) { const p = { x, z, r, what, inside, onFall, falls: 0 }; this.patches.push(p); return p; }
  remove(p) { const i = this.patches.indexOf(p); if (i >= 0) this.patches.splice(i, 1); }
  at(x, z) { return this.patches.find((p) => Math.hypot(x - p.x, z - p.z) < p.r && (!p.inside || p.inside(x, z))) ?? null; }

  tick(dt) {
    const s = this.s, m = s.react.mayhem;
    for (const [k, t] of this.cd) { if (t <= dt) this.cd.delete(k); else this.cd.set(k, t - dt); }
    if (!this.patches.length) { this.pLast = null; this.slide.set(0, 0, 0); this.last.clear(); return; }
    const people = [
      ...s.crowd.list.filter((c) => !c.abSure && !c.event?.protected && !s.react.isFragileCust(c)).map((c) => c.person),
      s.guard, s.bossAway ? null : s.boss, ...this.a.actors,
    ];
    for (const p of people) {
      if (!p) continue;
      const g = p.group.position, was = this.last.get(p);
      if (!was) { this.last.set(p, g.clone()); continue; }
      const vx = (g.x - was.x) / dt, vz = (g.z - was.z) / dt, v = Math.hypot(vx, vz);
      was.copy(g);
      if (v < 0.5 || v > 9 || this.cd.has(p) || p.sure || m.bodies?.busy(p)) continue;
      const patch = this.at(g.x, g.z); if (!patch) continue;
      this.cd.set(p, 9); // 剛滑過的人會小心走一陣子
      DIR.set(vx, 0, vz).normalize();
      m.bodies?.react(p, { zone: 'legs', power: 1.2, dir: DIR.clone().negate(), type: Math.random() < 0.65 ? 'pratfall' : 'trip', by: { obj: patch.what } });
      const e = s.ledger.timeline.at(-1); // 「被珍奶打倒」讀起來怪：改寫成踩到滑倒
      if (e?.kind === 'knockdown' && e.obj === patch.what) e.text = e.text.replace(/被(.+)打倒/, '踩到$1滑倒').replace(/ 踩/, '踩');
      s.audio.play('thud_body', { at: g, volume: 0.9 });
      patch.falls++; patch.onFall?.(p);
    }
    this.#player(dt);
  }

  // 玩家踩上去：放開按鍵還會繼續滑，偶爾腳下一溜
  #player(dt) {
    const P = this.s.player;
    if (this.a.rocket?.riding || !P.enabled) { this.pLast = null; return; }
    this.pLast ??= P.pos.clone();
    const vx = (P.pos.x - this.pLast.x) / dt, vz = (P.pos.z - this.pLast.z) / dt;
    const patch = this.at(P.pos.x, P.pos.z);
    if (patch && Math.hypot(vx, vz) < 6) {
      this.slide.x += (vx - this.slide.x) * Math.min(1, dt * 2.2); this.slide.z += (vz - this.slide.z) * Math.min(1, dt * 2.2);
      this.slipT -= dt;
      if (P.moving && this.slipT <= 0) { this.slipT = 1.5 + Math.random() * 1.5; P.shake(0.45, 0.09); this.s.audio.play('chair_creak', { volume: 0.5, rate: 1.8 }); this.slide.multiplyScalar(1.7); }
    } else this.slide.multiplyScalar(Math.exp(-5 * dt));
    if (this.slide.length() > 0.15) {
      const x = P.pos.x + this.slide.x * dt * 0.8, z = P.pos.z + this.slide.z * dt * 0.8;
      if (this.#free(x, z)) { P.pos.x = x; P.pos.z = z; } else this.slide.set(0, 0, 0);
    }
    this.pLast.copy(P.pos);
  }
  #free(x, z) {
    if (!ZONES.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ)) return false;
    return !this.s.branch.colliders.some((c) => Math.hypot(x - THREE.MathUtils.clamp(x, c.minX, c.maxX), z - THREE.MathUtils.clamp(z, c.minZ, c.maxZ)) < 0.28);
  }
}
