// 對手戲的鏡頭：身體往前傾一點、視野縮小，對準正在講話的人的臉。你還是可以小幅轉頭，放手之後慢慢轉回來。
// 臉要多大是用「佔畫面高度幾成」定的，再換算成視野，所以直式手機、寬螢幕、遠近不同都一樣大。
// 每格在 player.update() 之後跑，只加在鏡頭上，不動玩家站的位置。
import * as THREE from 'three';
import { PREF } from '../talk/director.js';

const HEAD = 0.30; // 頭有多高（公尺）
// 臉佔畫面高度、身體往前傾幾公尺
const SHOT = { wide: [0.12, 0], hold: [0.20, 0.25], push: [0.235, 0.38], close: [0.30, 0.55], two: [0.17, 0] };
const BY_VOL = { whisper: 'close', low: 'push', normal: 'hold', loud: 'push', shout: 'push' };
const TURN = 0.6, NOD = 0.32; // 可以自己轉多少
const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (a, b, r, dt) => b + (a - b) * Math.exp(-r * dt);
const eye = new THREE.Vector3(), h = new THREE.Vector3(), d = new THREE.Vector3();

export const baseFov = () => (innerWidth < innerHeight ? 78 : 70); // 跟 main.js 一樣

export class Rig {
  constructor(s, person) {
    this.s = s; this.cam = s.camera; this.P = s.player; this.p = person; this.who = person;
    this.calm = PREF.calm === 'on' || (PREF.calm == null && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.k = 0; this.yaw = this.P.yaw; this.pitch = this.P.pitch; this.offY = 0; this.offP = 0; this.lastY = this.P.yaw; this.lastP = this.P.pitch; this.rest = 0;
    this.fov = this.cam.fov; this.lean = 0; this.face = person.getHeadPosition(new THREE.Vector3()); this.off = new THREE.Vector3();
    this.kick = 0; this.shake = 0; this.shot('hold');
    this.dim = document.createElement('div'); this.dim.id = 'sceneDim'; document.getElementById('hud').prepend(this.dim);
    void this.dim.offsetWidth; this.dim.classList.add('on');
  }

  // 換鏡位。other：插話的人，轉過去看他
  shot(cam, vol = 'normal', other = null) {
    this.set = null; this.cut = 0; this.line = [cam, vol, other];
    if (cam === 'hold' && this.name && (!other || other === this.who)) return; // 不動
    if (cam === 'wide') other = null; // 拉開看全身，不轉去看講話的人
    const name = other ? (cam === 'close' ? 'close' : 'two') : cam === 'two' ? 'hold' : cam ?? BY_VOL[vol] ?? 'hold';
    this.name = name; [this.size, this.want] = SHOT[name] ?? SHOT.hold;
    this.who = other ?? this.p;
    if (vol === 'shout' && !this.calm) { this.kick = 1; this.shake = 0.5; }
  }

  // 要看道具、看整個人的時候（stagecraft.js）：對準 p，臉佔 size，身體往後仰 back 公尺（給向量就是往那邊挪），aim 可以把對準的點拉到道具那邊
  stage(p, size, back = 0, aim = null) { this.who = p; this.size = size; this.want = 0; this.set = { back: back.x === undefined ? back : 0, to: back.x === undefined ? null : back, aim }; this.name = 'stage'; }

  // 插一個鏡頭：先讓人看清楚動作，sec 秒之後自己推回這句話原本的鏡位
  insert(p, size, back, aim, sec = 1) { const L = this.line; this.stage(p, size, back, aim); this.cut = this.calm ? sec * 1.3 : sec; this.line = L; }

  // 奧客的大動作（game/rage-acts.js）：震一下、被揪著往前扯、探出櫃檯往下看
  jolt(sec, amp) { if (!this.calm) this.shake = Math.max(this.shake, Math.min(0.9, sec * 1.5 + amp * 4)); }
  yank(sec) { this.pull = this.calm ? 0 : sec; }
  peek(on) { this.over = on; }

  tick(dt, quiet) {
    const { P, cam } = this;
    this.pull = Math.max(0, (this.pull ?? 0) - dt); this.rise = damp(this.rise ?? 0, this.over ? 1 : 0, 3, dt);
    this.k = Math.min(1, this.k + dt / 0.85);
    if (this.cut > 0 && (this.cut -= dt) <= 0) { const [c, vol, who] = this.line ?? []; this.name = null; const k = this.kick, sh = this.shake; this.shot(c === 'wide' ? 'push' : c, vol, who); this.kick = k; this.shake = sh; }
    const ease = smooth(this.k), slow = this.calm ? 2.2 : 4.2;
    // 你自己轉頭轉了多少
    const dy = wrap(P.yaw - this.lastY), dp = P.pitch - this.lastP;
    this.offY = Math.max(-TURN, Math.min(TURN, this.offY + dy)); this.offP = Math.max(-NOD, Math.min(NOD, this.offP + dp));
    this.rest = Math.abs(dy) + Math.abs(dp) > 1e-4 ? 1.2 : this.rest - dt;
    if (this.rest <= 0) { this.offY = damp(this.offY, 0, 1.8, dt); this.offP = damp(this.offP, 0, 1.8, dt); }
    this.kick = damp(this.kick, 0, 2.2, dt); this.shake = Math.max(0, this.shake - dt);
    // 臉的位置：跟著，但不要跟著每個點頭晃
    this.who.getHeadPosition(h); this.set?.aim?.(h);
    if (h.distanceTo(this.face) > 1) this.turning = 1; // 轉去看別人：從現在的角度轉過去，不是直線滑過去
    this.face.lerp(h, 1 - Math.exp(-(this.turning ? 60 : 7) * dt)); this.turning = 0;
    const want = Math.max(0, (this.want + 0.10 * quiet) * (this.calm ? 0.6 : 1) - 0.12 * this.kick) * ease;
    d.copy(this.face).sub(cam.position); const far = Math.hypot(d.x, d.z) || 1;
    const lean = this.pull > 0 ? 0.5 : this.over ? 0.62 : this.set?.back ? -this.set.back : this.#room(want, d.x / far, d.z / far);
    this.lean = damp(this.lean, lean, lean < this.lean || this.pull > 0 ? 11 : slow, dt); // 他湊過來就退快一點
    const L = this.lean;
    this.off.set(d.x / far * L, (this.face.y - cam.position.y) * Math.min(1, Math.max(0, L)) * 0.35, d.z / far * L);
    this.off.y += this.rise * 0.34; this.off.add((this.side ??= new THREE.Vector3()).lerp(this.set?.to ?? ZERO, 1 - Math.exp(-5 * dt)));
    eye.copy(cam.position).add(this.off);
    // 視野：臉佔畫面的比例 → 幾度
    const dist = Math.max(0.4, eye.distanceTo(this.face)), size = this.size * (1 + (this.calm ? 0 : 0.14 * quiet) - 0.12 * this.kick);
    const base = baseFov(), tall = innerWidth < innerHeight;
    const fov = Math.min(base, Math.max(22, 2 * Math.atan(HEAD / (2 * dist * size * (tall ? 0.82 : 1))) * 57.3));
    this.fov = damp(this.fov, base + (fov - base) * ease, this.set ? 9 : slow + 2, dt);
    // 臉放在畫面中間偏上：上面留給他的對話框，下面留給你的選項
    const down = this.fov / 57.3 * (tall ? 0.06 : 0.0);
    const yaw = Math.atan2(-(this.face.x - eye.x), -(this.face.z - eye.z)), pitch = Math.atan2(this.face.y - eye.y, Math.hypot(this.face.x - eye.x, this.face.z - eye.z)) - down;
    const turn = 1 - Math.exp(-(this.k < 1 ? 5 : this.set ? 10 : 7) * dt);
    this.yaw += wrap(yaw - this.yaw) * turn; this.pitch += (pitch - this.pitch) * turn;
    P.yaw = this.lastY = this.yaw + this.offY; P.pitch = this.lastP = this.pitch + this.offP;
    if (this.shake > 0) { const a = 0.018 * this.shake; eye.x += Math.sin(this.shake * 91) * a; eye.y += Math.sin(this.shake * 73) * a; }
    this.#put(eye);
    // 旁邊壓暗：一塊中間透明的大圖，移到臉的位置（只動 transform，不重畫）
    v3.copy(this.face).project(cam);
    // 轉去看旁邊或背後的人時，臉的位置會落在畫面外很遠：中心最多離畫面這麼遠，圖才蓋得滿，不會露出一條硬邊
    const M = Math.max(innerWidth, innerHeight) * 1.28, s = v3.z > 1 ? -1 : 1, at = (k, full) => Math.min(M, Math.max(full - M, (k * s * 0.5 + 0.5) * full)).toFixed(0);
    this.dim.style.transform = `translate3d(${at(v3.x, innerWidth)}px,${at(-v3.y, innerHeight)}px,0) translate(-50%,-50%)`;
  }

  // 能往前傾多少：頭和兩隻手都要離鏡頭一段距離，指過來、撐著櫃檯俯身的時候才不會穿過去
  #room(want, dx, dz) {
    const pts = this.pts ??= [[this.p, 0, 0.78], [this.p, -1, 0.42], [this.p, 1, 0.42]];
    for (let L = want; L > 0; L -= 0.04) {
      let ok = true;
      for (const [p, i, min] of pts) {
        if (i) p.getHandPosition(h, i); else p.getHeadPosition(h);
        const x = h.x - this.cam.position.x - dx * L, y = h.y - this.cam.position.y, z = h.z - this.cam.position.z - dz * L;
        if (Math.hypot(x, y, z) < min || x * dx + z * dz < min * 0.6 && Math.hypot(x, y) < min) { ok = false; break; }
      }
      if (ok) return L;
    }
    // 他自己湊到你臉上（站在櫃檯裡你旁邊的同事會）：往後讓到看得清楚為止
    this.p.getHeadPosition(h); let L = 0; const x = h.x - this.cam.position.x, y = h.y - this.cam.position.y, z = h.z - this.cam.position.z;
    while (L > -0.5 && Math.hypot(x - dx * L, y, z - dz * L) < 0.68) L -= 0.04;
    return L;
  }

  #put(pos) {
    const cam = this.cam;
    cam.position.copy(pos); cam.rotation.set(this.P.pitch, this.P.yaw, 0);
    cam.fov = cam.userData.fovOverride = this.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }

  // 還給玩家：轉頭、走路立刻歸他；只有往前傾的那一點和視野花 0.35 秒退回去
  release() { this.out = 0; this.from = this.cam.fov; this.dim.classList.remove('on'); const el = this.dim; setTimeout(() => el.remove(), 400); }
  back(dt) {
    if (this.out == null) return true;
    this.out += dt / 0.35;
    const k = 1 - smooth(this.out), base = baseFov();
    if (this.out >= 1) { this.drop(); return true; }
    this.cam.position.addScaledVector(this.off, k);
    this.cam.fov = this.cam.userData.fovOverride = base + (this.from - base) * k; this.cam.updateProjectionMatrix();
    return false;
  }
  drop() { delete this.cam.userData.fovOverride; this.cam.fov = baseFov(); this.cam.updateProjectionMatrix(); this.out = null; this.dim.remove(); }
}
const v3 = new THREE.Vector3(), ZERO = new THREE.Vector3();
