// 追捕的壓迫感和旁人反應：腳步和喘氣越來越近、手從畫面邊緣伸進來拉你、襄理抱頭蹲在旁邊、沿路客人站起來錄影、被你打過的人衝過來嗆。
// 畫面上不出現數字和量表，有多近只靠聲音、手、晃動知道。
import * as THREE from 'three';
import { addMotions } from '../characters/motion.js';
import { act } from './stage.js';
import { CHASE_LINES as L } from './chase-lines.js';

const clamp = THREE.MathUtils.clamp;
// 雙手平舉，槍口對著你；腳步由走路系統另外疊上去，所以邊走邊舉也可以
function aim(pose, time) {
  const tremble = 0.004 * Math.sin(time * 23);
  pose.rx = 0.012; pose.ry = 0.475 + tremble; pose.rz = 0.47;
  pose.lx = -0.012; pose.ly = 0.455 + tremble; pose.lz = 0.455;
  pose.rightPalmX = -1.25; pose.lean = 0.1; pose.nod = 0.03; pose.spread = 0.09; pose.shoulder = 0.02;
}
addMotions({
  climb(pose, time) { const k = Math.sin(time * 6); pose.lean = 0.55; pose.lx = -0.2; pose.ly = 0.1; pose.lz = 0.36; pose.rx = 0.2; pose.ry = 0.12 + 0.05 * k; pose.rz = 0.36; pose.leftLeg = -1.35; pose.leftKnee = 1.7; pose.rightLeg = -0.5 + 0.25 * k; pose.rightKnee = 1.2; }, // 翻櫃檯：手撐檯面，一腳先上
  aim_gun: aim,
  aim_warn(pose, time) { aim(pose, time); pose.rx = 0.16; pose.ry = 0.95; pose.rz = 0.1; pose.lx = -0.16; pose.ly = 0.42; pose.lz = 0.36; }, // 對空鳴槍：一手舉高，一手往前擋
  aim_hide(pose, time) { aim(pose, time); pose.ry = 0.6; pose.ly = 0.57; pose.rz = pose.lz = 0.2; pose.lean = 0.3; pose.nod = 0.1; }, // 縮在掩護後面，槍收在胸前
});

export class ChaseFx {
  constructor(chase) { this.c = chase; this.s = chase.s; this.k = 0; this.breath = 0; this.grabbed = 0; }

  // ---------- 越來越近 ----------
  tick(dt) {
    const c = this.c, P = c.P, a = this.s.audio, live = c.on && !c.act && !c.hidden && !c.hands && !P.shotDown;
    let near = 99, who = null;
    for (const u of c.units) {
      const d = Math.hypot(u.g.x - P.pos.x, u.g.z - P.pos.z);
      if (u.v > 1.2 && !u.climb && c.on) { // 皮鞋跑在磁磚上，越近越大聲
        u.foot = (u.foot ?? 0) + u.v * dt;
        if (u.foot > (u.v > 2.7 ? 1.05 : 0.75)) { u.foot = 0; if (d < 13) a.play('footstep', { at: { x: u.g.x, y: 0.05, z: u.g.z }, volume: 0.5 + 1.3 * clamp(1 - d / 7, 0, 1), rate: u.i % 2 ? 0.92 : 1.05 }); }
      }
      if (live && ['chase', 'rush', 'close'].includes(u.st) && !(u.stun > 0) && d < near) { near = d; who = u; }
    }
    const want = who ? clamp(1 - (near - 0.9) / 3.2, 0, 1) : 0;
    this.k += (want - this.k) * (1 - Math.exp(-(want > this.k ? 7 : 4) * dt));
    this.breath += dt * (1.35 + this.k * 0.45); // 錄音一口 0.4～0.6 秒，太密會疊成一片
    if (who && near < 5 && this.breath > 1) { this.breath = 0; a.play('cop_pant', { at: { x: who.g.x, y: 1.5, z: who.g.z }, volume: 0.5 + 0.9 * this.k, rate: 0.94 + Math.random() * 0.12 }); }
    if (this.k > 0.25 && P.moving && P.shakeT <= 0) P.shake(0.12, 0.014 * this.k);
    this.#edge(this.k * (0.62 + 0.3 * Math.max(0, 1 - this.breath * 2)));
    this.#arm(dt, who, near);
  }
  #edge(k) {
    if (!this.el) { const e = this.el = document.createElement('div'); e.className = 'chaseEdge'; e.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse 75% 62% at 50% 46%,transparent 55%,rgba(6,10,20,.85) 118%)'; (document.getElementById('hud') ?? document.body).prepend(e); }
    k = k < 0.03 ? 0 : +k.toFixed(2); if (k !== this.was) this.el.style.opacity = this.was = k;
  }
  // 他的手：深藍袖子，從他在的那一側伸進來抓
  #arm(dt, u, near) {
    const P = this.c.P;
    if (!this.arm) {
      const navy = new THREE.MeshStandardMaterial({ color: 0x1d2a44, roughness: 0.85 });
      this.arm = [P.handL, P.handR].map((h) => { const g = h.clone(true); g.traverse((o) => { if (o.isMesh && (o.geometry.type === 'CylinderGeometry' || o.geometry.type === 'TorusGeometry')) o.material = navy; }); for (const o of [...g.children]) if (o.isGroup) g.remove(o); g.visible = false; P.hands.add(g); return g; });
    }
    const pull = this.grabbed > 0; if (pull) this.grabbed -= dt;
    if (u && near < 2.2 && P.moving) { const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw); this.side = (u.g.x - P.pos.x) * rx + (u.g.z - P.pos.z) * rz >= 0 ? 1 : 0; }
    const want = pull ? 1 : u && P.moving ? clamp((2.2 - near) / 1.1, 0, 0.9) : 0;
    this.out = (this.out ?? 0) + (want - (this.out ?? 0)) * (1 - Math.exp(-(pull ? 16 : 9) * dt));
    this.arm.forEach((g, i) => {
      const on = i === this.side && this.out > 0.04; g.visible = on; if (!on) return;
      const sd = i ? 1 : -1, w = Math.min(1, this.s.camera.aspect * 1.25), t = this.c.clock, grab = pull ? 0 : Math.sin(t * 11) * 0.03;
      g.position.set(sd * THREE.MathUtils.lerp(0.62, pull ? 0.17 : 0.3, this.out) * w, -0.13 + 0.06 * this.out + grab * 0.6, -0.36 - 0.12 * this.out + grab);
      g.rotation.set(0.12 + grab * 3, sd * 0.42, sd * 0.7);
    });
  }
  pull() { this.grabbed = 0.55; }
  off() { this.k = this.out = 0; this.grabbed = 0; this.#edge(0); this.arm?.forEach((g) => { g.visible = false; }); }

  // ---------- 襄理 ----------
  // 在外面的話抱頭蹲到旁邊，不擋在你和員警中間；結束再走回襄理室
  boss() {
    const s = this.s, P = this.c.P, w = s.bossWalker; if (s.bossAway || !w || s.bossState === 'office' || this.duck) return;
    this.duck = true; s.boss.lookAt(null); s.boss.setExpression('shocked');
    const to = new THREE.Vector3(clamp(P.pos.x + (P.pos.x > 0 ? -2.7 : 2.7), -4.6, 6.8), 0, 2.85);
    w.speed = 2.6; w.go([to], () => {
      if (!this.duck) return;
      act(s.boss, 'cower', 'stunned'); s.boss.lookAt(null);
    }, 'cower');
    this.#boss(this.bossN = (this.bossN ?? -1) + 1);
  }
  #boss(i) { const [text] = L.boss[i % L.boss.length]; if (this.duck && this.c.on && !this.c.act) this.s.voice.say({ name: '林襄理', key: null, text, person: this.s.boss, interrupt: false, chase: true }); }
  bossUp() {
    if (!this.duck) return; const s = this.s; this.duck = false;
    s.bossBusy = false; s.bossWatch = 0; s.bossState = 'returning'; this.c.pol.k.bossReturn(600);
  }

  // ---------- 沿路的人 ----------
  // 坐著的先站起來、往你這邊跨一步，再錄影或拍手
  watch(c, n, x, z) {
    const show = () => { if (c.dead || c.state !== 'waiting' && c.state !== 'visitor') return; c.person.lookAt(this.s.camera.position); act(c.person, n % 3 === 2 ? 'clap' : 'film', 'arms_crossed'); c.person.setExpression(n % 2 ? 'smug' : 'angry'); };
    if (!(c.sit > 0.05)) { if (!c.path?.length) { c.face?.(Math.atan2(x - c.pos.x, z - c.pos.z)); show(); } return; }
    const d = Math.hypot(x - c.pos.x, z - c.pos.z) || 1, k = Math.min(0.75, Math.max(0, d - 1.3)) / d;
    c.goTo([new THREE.Vector3(c.pos.x + (x - c.pos.x) * k, 0, c.pos.z + (z - c.pos.z) * k)], () => { c.face?.(Math.atan2(this.c.P.pos.x - c.pos.x, this.c.P.pos.z - c.pos.z)); show(); });
  }
  // 你今天打過、還在場的人（沒有就挑一位火氣大的）：跑到你旁邊嗆一句
  rival(a) {
    const s = this.s, ok = s.crowd.list.filter((c) => !c.dead && !c.abOwner && ['waiting', 'visitor'].includes(c.state) && !s.react.isFragileCust(c));
    let i = 1, left = a.len * 0.42; while (i < a.path.length - 1 && left > a.path[i].distanceTo(a.path[i - 1])) { left -= a.path[i].distanceTo(a.path[i - 1]); i++; }
    const p = a.path[i - 1], q = a.path[i], d = p.distanceTo(q) || 1, mid = p.clone().lerp(q, clamp(left / d, 0, 1)), dist = (c) => Math.hypot(c.pos.x - mid.x, c.pos.z - mid.z);
    const c = ok.sort((m, n) => (n.hits ? 1 : 0) - (m.hits ? 1 : 0) || dist(m) - dist(n))[0]; if (!c) return;
    const hit = !!c.hits; c.sawArrest = c.jeered = true; a.rival = c;
    // 去的地方：路線中段旁邊一步
    const sd = (c.pos.x - mid.x) * -(q.z - p.z) + (c.pos.z - mid.z) * (q.x - p.x) > 0 ? 1 : -1;
    const to = new THREE.Vector3(mid.x - (q.z - p.z) / d * 1.05 * sd, 0, mid.z + (q.x - p.x) / d * 1.05 * sd);
    c.speed = Math.max(c.speed ?? 1.3, 3);
    c.goTo(s.crowd.route?.(c.pos, to) ?? [to], () => { a.rivalAt = a.t; }, { run: true });
    a.rivalLine = L.crowd[hit ? 'victim' : 'nosy'];
  }
  rivalTick(a, k) {
    const c = a.rival; if (!c || c.dead) return;
    const P = this.c.P, d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z);
    if (a.rivalAt) { c.face?.(Math.atan2(P.pos.x - c.pos.x, P.pos.z - c.pos.z)); c.person.lookAt(this.s.camera.position); }
    if (a.rivalSaid || !(d < 2.9) || k > 0.85) return;
    a.rivalSaid = true; a.spoke = a.t; c.path = []; a.rivalAt = a.t; c.person.setExpression('furious'); act(c.person, 'angry_point', 'scold');
    const [text] = a.rivalLine[Math.floor(Math.random() * a.rivalLine.length)];
    this.s.voice.say({ name: this.s.react.nameOf(c), text, person: c.person, speaker: c.voice, interrupt: true, tier: 'A' });
  }
}
