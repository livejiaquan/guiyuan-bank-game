// 第一人稱玩家：鍵鼠／觸控輸入、走動與碰撞、自動走到目標、手部 view model。
import * as THREE from 'three';
import { TELLER, LOBBY, STAFF_PASS } from '../scene/branch.js';

const EYE = 1.62;
const RADIUS = 0.28;

export class Player {
  constructor(camera, dom, colliders) {
    this.camera = camera;
    this.dom = dom;
    this.colliders = colliders;
    this.pos = new THREE.Vector3(0, 0, 1.05);
    this.yaw = 0; this.pitch = -0.12;
    this.keys = {};
    this.stick = { x: 0, y: 0 };
    this.autoTarget = null; // {pos:Vector3, look:Vector3}
    this.autoHeld = false;
    this.guideT = 0; // >0：暫時自動轉頭／走到目標（手機換步驟時用）
    this.onTap = null; // (ndcX, ndcY, clientX, clientY) => 是否點到東西
    this.enabled = false;
    this.bob = 0;
    this.moving = false;
    this.onAction = null; // (type: 'use'|'useHold'|'useRelease'|'throw'|'pause')
    this.#buildHands();
    this.#bindInput();
  }

  #buildHands() {
    const skin = new THREE.MeshStandardMaterial({ color: 0xf1c7a5, roughness: 0.6 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0xf8f8f6, roughness: 0.7 });
    const cuff = new THREE.MeshStandardMaterial({ color: 0xd7141a, roughness: 0.5 });
    const mk = (side) => {
      const g = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 12), sleeve);
      arm.rotation.x = Math.PI / 2; arm.position.z = 0.2; g.add(arm);
      const c = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.012, 6, 14), cuff); c.position.z = -0.01; g.add(c);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), skin); palm.scale.set(1, 0.65, 1.25); palm.position.z = -0.06; g.add(palm);
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.04, 4, 8), skin); thumb.position.set(-side * 0.05, 0.01, -0.05); thumb.rotation.z = side * 0.9; g.add(thumb);
      g.userData.base = new THREE.Vector3(side * 0.24, -0.27, -0.42);
      g.position.copy(g.userData.base);
      g.rotation.set(-0.15, side * -0.12, 0);
      g.traverse((o) => { if (o.isMesh) { o.renderOrder = 10; o.material.depthTest = true; } });
      return g;
    };
    this.hands = new THREE.Group();
    this.handL = mk(-1); this.handR = mk(1);
    this.hands.add(this.handL, this.handR);
    this.holdSlot = new THREE.Group(); this.holdSlot.position.set(0, 0.04, -0.1); this.handR.add(this.holdSlot);
    this.camera.add(this.hands);
    this.anim = { name: null, t: 0, dur: 0 };
  }

  playHands(name, dur = 0.35) { this.anim = { name, t: 0, dur }; }

  setHeld(mesh) {
    this.holdSlot.clear();
    if (mesh) this.holdSlot.add(mesh);
  }

  #bindInput() {
    const dom = this.dom;
    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    if (this.isTouch) document.body.classList.add('touch');
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (!this.enabled) return;
      if (k === 'e') this.onAction?.('use');
      if (k === 'f') this.onAction?.('throw');
      if (k === 'escape') this.onAction?.('pause');
    });
    addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = false;
      if (k === 'e' && this.enabled) this.onAction?.('useRelease');
    });
    addEventListener('blur', () => { this.keys = {}; });
    // 滑鼠：點畫面鎖定指標
    dom.addEventListener('mousedown', (e) => {
      if (!this.enabled || this.isTouch) return;
      if (document.pointerLockElement !== dom) { dom.requestPointerLock?.(); return; }
      if (e.button === 0) this.onAction?.('use');
      if (e.button === 2) this.onAction?.('throw');
    });
    addEventListener('mouseup', (e) => { if (e.button === 0 && this.enabled) this.onAction?.('useRelease'); });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.enabled || document.pointerLockElement !== dom) return;
      this.look(e.movementX * 0.0022, e.movementY * 0.0022);
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== dom && this.enabled && !this.isTouch) this.onAction?.('unlocked');
    });
    // 觸控：左邊搖桿、右半邊滑動轉頭
    const stick = document.getElementById('stick');
    const knob = stick.querySelector('i');
    let stickId = null, lookId = null, lx = 0, ly = 0;
    const setStick = (x, y) => {
      const r = stick.getBoundingClientRect();
      let dx = (x - (r.left + r.width / 2)) / (r.width / 2), dy = (y - (r.top + r.height / 2)) / (r.height / 2);
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      this.stick.x = dx; this.stick.y = dy;
      knob.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
    };
    stick.addEventListener('pointerdown', (e) => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); setStick(e.clientX, e.clientY); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) setStick(e.clientX, e.clientY); });
    const endStick = (e) => { if (e.pointerId === stickId) { stickId = null; this.stick.x = this.stick.y = 0; knob.style.transform = ''; } };
    stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);
    let pressId = null;
    dom.addEventListener('pointerdown', (e) => {
      if (!this.isTouch || !this.enabled) return;
      // 先看手指底下有沒有可以點的東西；有就操作，沒有就當成拖曳轉頭
      const r = dom.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = -((e.clientY - r.top) / r.height) * 2 + 1;
      if (this.onTap?.(nx, ny, e.clientX, e.clientY)) { pressId = e.pointerId; return; }
      lookId = e.pointerId; lx = e.clientX; ly = e.clientY; this.guideT = 0;
    });
    addEventListener('pointerup', (e) => { if (e.pointerId === pressId) { pressId = null; this.onAction?.('useRelease'); } });
    addEventListener('pointercancel', (e) => { if (e.pointerId === pressId) { pressId = null; this.onAction?.('useRelease'); } });
    addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookId) return;
      this.look((e.clientX - lx) * 0.005, (e.clientY - ly) * 0.005);
      lx = e.clientX; ly = e.clientY;
    });
    addEventListener('pointerup', (e) => { if (e.pointerId === lookId) lookId = null; });
    const hold = (id, down, up) => {
      const b = document.getElementById(id);
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); down(); });
      b.addEventListener('pointerup', () => up?.());
      b.addEventListener('pointerleave', () => up?.());
      b.addEventListener('pointercancel', () => up?.()); // iOS 被系統手勢打斷時也要放開
    };
    hold('tThrow', () => this.onAction?.('throw'));
  }

  guide(sec) { this.guideT = sec; }

  // 鏡頭小晃（被東西丟到之類）
  shake(sec = 0.35, amp = 0.05) { this.shakeT = sec; this.shakeAmp = amp; }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.1, 0.9);
  }

  forward(target = new THREE.Vector3()) {
    return target.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  // 可以走的區域：櫃員區、右邊員工通道、大廳
  #inside(x, z) {
    for (const r of [TELLER, STAFF_PASS, LOBBY]) if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return true;
    return false;
  }

  #collide(nx, nz) {
    if (!this.#inside(nx, nz)) {
      if (this.#inside(nx, this.pos.z)) nz = this.pos.z;
      else if (this.#inside(this.pos.x, nz)) nx = this.pos.x;
      else { nx = this.pos.x; nz = this.pos.z; }
    }
    for (const c of this.colliders) {
      const cx = THREE.MathUtils.clamp(nx, c.minX, c.maxX), cz = THREE.MathUtils.clamp(nz, c.minZ, c.maxZ);
      const dx = nx - cx, dz = nz - cz, d = Math.hypot(dx, dz);
      if (d < RADIUS) {
        if (d < 1e-4) { nz = c.maxZ + RADIUS; continue; }
        nx = cx + (dx / d) * RADIUS; nz = cz + (dz / d) * RADIUS;
      }
    }
    return [nx, nz];
  }

  update(dt, t) {
    let mx = 0, mz = 0;
    if (this.enabled) {
      const k = this.keys;
      if (k.w || k.arrowup) mz -= 1;
      if (k.s || k.arrowdown) mz += 1;
      if (k.a || k.arrowleft) mx -= 1;
      if (k.d || k.arrowright) mx += 1;
      mx += this.stick.x; mz += this.stick.y;
    }
    if (this.guideT > 0) this.guideT -= dt;
    if (Math.hypot(this.stick.x, this.stick.y) > 0.2) this.guideT = 0;
    const auto = this.enabled && (this.keys.q || this.autoHeld || this.guideT > 0) && this.autoTarget;
    const speed = 2.6;
    let vx = 0, vz = 0;
    if (auto) {
      const tp = this.autoTarget.pos;
      const dx = tp.x - this.pos.x, dz = tp.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.08) { vx = (dx / d) * speed * Math.min(1, d * 2); vz = (dz / d) * speed * Math.min(1, d * 2); }
      if (this.autoTarget.look) {
        const l = this.autoTarget.look;
        const wantYaw = Math.atan2(-(l.x - this.pos.x), -(l.z - this.pos.z));
        let dy = wantYaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        this.yaw += dy * Math.min(1, dt * 6);
        const horiz = Math.hypot(l.x - this.pos.x, l.z - this.pos.z);
        const wantPitch = Math.atan2(l.y - EYE, Math.max(0.3, horiz));
        this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 5);
        // 手機的短暫自動轉頭：轉到位、也不用走了就停，不要一直鎖住視角
        if (this.guideT > 0 && d < 0.1 && Math.abs(dy) < 0.03 && Math.abs(wantPitch - this.pitch) < 0.03) this.guideT = 0;
      }
    } else {
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        mx /= Math.max(1, len); mz /= Math.max(1, len);
        const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
        vx = (mx * c + mz * s) * speed; vz = (mz * c - mx * s) * speed;
      }
    }
    this.moving = Math.hypot(vx, vz) > 0.1;
    [this.pos.x, this.pos.z] = this.#collide(this.pos.x + vx * dt, this.pos.z + vz * dt);
    this.bob += this.moving ? dt * 9 : 0;

    this.camera.position.set(this.pos.x, EYE + Math.sin(this.bob) * 0.025, this.pos.z);
    if (this.shakeT > 0) { this.shakeT -= dt; const a = this.shakeAmp * Math.min(1, this.shakeT * 4); this.camera.position.x += (Math.random() - 0.5) * a; this.camera.position.y += (Math.random() - 0.5) * a; }
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.#animateHands(dt, t);
  }

  #animateHands(dt, t) {
    const sway = this.moving ? Math.sin(this.bob) * 0.012 : Math.sin(t * 1.6) * 0.004;
    for (const h of [this.handL, this.handR]) h.position.copy(h.userData.base);
    this.handL.position.y += sway; this.handR.position.y -= sway;
    this.handR.rotation.set(-0.15, -0.12, 0);
    const a = this.anim;
    if (!a.name) return;
    a.t += dt;
    const p = Math.min(1, a.t / a.dur), k = Math.sin(p * Math.PI);
    switch (a.name) {
      case 'press': this.handR.position.z -= k * 0.16; this.handR.position.y -= k * 0.05; break;
      case 'stamp': this.handR.position.y += (p < 0.5 ? p * 2 * 0.12 : (1 - p) * 2 * 0.12) - (p > 0.45 && p < 0.65 ? 0.15 : 0); this.handR.position.z -= k * 0.15; break;
      case 'throw': this.handR.position.z += p < 0.3 ? p * 0.5 : -(p - 0.3) * 0.9; this.handR.position.y += k * 0.12; this.handR.rotation.x = -0.15 - k * 1.2; break;
      case 'count': this.handL.position.z -= k * 0.14; this.handR.position.z -= k * 0.14; this.handL.position.x += k * 0.08; this.handR.position.x -= k * 0.08; break;
      case 'grab': this.handR.position.z -= k * 0.2; this.handR.position.y -= k * 0.12; break;
    }
    if (p >= 1) a.name = null;
  }
}
