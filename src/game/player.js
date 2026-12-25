// 第一人稱玩家：鍵鼠／觸控輸入、走動與碰撞、自動走到目標、手部 view model。
import * as THREE from 'three';
import { TELLER, LOBBY, STAFF_PASS } from '../scene/branch.js';

const EYE = 1.62;
const RADIUS = 0.28;

// 東西在手上的位置；蓋章的時候：手在章底上面多高、手肘在鏡頭的哪裡、沿著視線拉近幾成
const HOLD = new THREE.Vector3(0, 0.04, -0.1), GRIP = new THREE.Vector3(0.05, 0.105, 0.07), ELBOW = new THREE.Vector3(0.55, -0.48, 0.0), NEAR = 0.78, UP = new THREE.Vector3(0, 1, 0);
const rq = new THREE.Quaternion(), rq2 = new THREE.Quaternion(), rv = new THREE.Vector3(), rv2 = new THREE.Vector3(), rm = new THREE.Matrix4();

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
    this.holdable = null; // (ndcX, ndcY) => 手指底下是不是要按著不放的東西
    this.onTap = null; // (ndcX, ndcY, clientX, clientY) => 是否點到東西
    this.enabled = false;
    this.bob = 0;
    this.moving = false;
    this.onAction = null; // (type: 'primary'|'use'|'useRelease'|'throw'|'pause'|'quick:*')；primary＝滑鼠左鍵，拿著武器是開火、其他時候是拿
    this.#buildHands();
    this.#bindInput();
  }

  #buildHands() {
    const skin = new THREE.MeshStandardMaterial({ color: 0xebb996, roughness: 0.55 });
    const vest = new THREE.MeshStandardMaterial({ color: 0x153e30, roughness: 0.65 }); // 深墨綠行員西裝袖
    const cuff = new THREE.MeshStandardMaterial({ color: 0xf3f4f0, roughness: 0.5 });  // 挺括白襯衫袖口
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.85 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xc8cdd4, roughness: 0.22, metalness: 0.9 });
    this.look0 = { skin, vest, cuff, gold }; // 握武器的手（mayhem/weapon-models.js）用同一套
    const mk = (side) => {
      const g = new THREE.Group();
      // 深綠制服外袖＋白色襯衫內袖口＋金色袖釦
      // 袖子做得夠長（一路伸到鏡頭後面）：手往前伸的時候才不會露出袖子尾端的斷面
      const outerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.8, 14), vest);
      outerArm.rotation.x = Math.PI / 2; outerArm.position.z = 0.45; g.add(outerArm);
      const shirtCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.046, 0.065, 14), cuff);
      shirtCuff.rotation.x = Math.PI / 2; shirtCuff.position.z = 0.025; g.add(shirtCuff);
      const button = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 10), gold);
      button.position.set(side * 0.044, -0.005, 0.025); button.rotation.z = Math.PI / 2; g.add(button);
      // 左手腕戴銀框手錶
      if (side < 0) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.007, 6, 16), steel);
        strap.position.z = -0.01; g.add(strap);
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 16), new THREE.MeshStandardMaterial({ color: 0x162638, roughness: 0.2, metalness: 0.5 }));
        dial.position.set(0.005, 0.042, -0.01); g.add(dial);
      }
      // 手掌與四指分明＋大拇指
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.032, 0.082), skin);
      palm.position.set(0, -0.004, -0.052); g.add(palm);
      for (let f = 0; f < 4; f++) {
        const fx = (f - 1.5) * 0.0185;
        const flen = [0.046, 0.054, 0.05, 0.038][f];
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0082, flen, 4, 8), skin);
        finger.rotation.x = Math.PI / 2 + 0.16;
        finger.position.set(fx, -0.008, -0.095 - flen * 0.35);
        g.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.038, 4, 8), skin);
      thumb.position.set(-side * 0.044, -0.004, -0.052);
      thumb.rotation.set(0.45, -side * 0.5, side * 0.75);
      g.add(thumb);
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
    this.holdLeft = new THREE.Group(); this.holdLeft.position.copy(this.holdSlot.position); this.handL.add(this.holdLeft);
    this.offhand = false; // 右手拿著武器：按、拿、吃零食換左手（hand.js 寫）
    this.camera.add(this.hands);
    this.anim = { name: null, t: 0, dur: 0 };
  }

  playHands(name, dur = 0.35) { this.anim = { name, t: 0, dur }; }

  setHeld(mesh) {
    this.holdSlot.clear(); this.holdLeft.clear();
    if (mesh?.isObject3D) (this.offhand ? this.holdLeft : this.holdSlot).add(mesh);
    this.fitAt = null;
  }
  // 手上的東西要整個在畫面裡：照它的外框和視窗比例，算手要往內、往上挪多少。東西或畫面變了才重算
  // 右手伸到世界裡的某一點（蓋章）：k 0＝平常拿著、1＝到那一點；up 離那一點多高。
  // 手在上面握著、東西直直朝下；前臂從右下角斜斜伸過去，不然順著視線伸直會把紙整個蓋住。
  // 真的伸到一公尺外的話手會太小，沿著視線拉近一點（NEAR），畫面上落的還是同一個位置
  #reachTo({ at, k, up }) {
    const C = this.camera, to = C.worldToLocal(rv.copy(at).setY(at.y + up)).multiplyScalar(NEAR);
    const upright = rq.copy(C.quaternion).invert().multiply(rq2.setFromAxisAngle(UP, this.yaw));
    const hand = rv2.copy(GRIP).applyQuaternion(upright).add(to), q = rq2.setFromRotationMatrix(rm.lookAt(ELBOW, hand, UP));
    this.handR.position.lerp(hand, k); this.handR.quaternion.slerp(q, k);
    q.invert(); this.holdSlot.position.lerpVectors(HOLD, to.sub(hand).applyQuaternion(q), k); this.holdSlot.quaternion.identity().slerp(q.multiply(upright), k);
  }

  #fitHeld() {
    const C = this.camera, R = this.handR, key = `${C.aspect.toFixed(2)} ${C.fov.toFixed(0)}`; if (this.fitAt === key) return this.fit;
    this.fitAt = key; const H = Math.tan(C.fov * Math.PI / 360), W = H * C.aspect, tall = C.aspect < 1, v = new THREE.Vector3(), M = new THREE.Matrix4(); let dx = 0, dy = 0, top = 1;
    R.updateWorldMatrix(true, true); M.copy(C.matrixWorld).invert();
    this.holdSlot.traverse((o) => {
      if (!o.isMesh) return; const b = o.geometry.boundingBox ?? (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld).applyMatrix4(M); const d = Math.max(0.15, -v.z);
        dx = Math.min(dx, 0.92 * W * d - v.x); dy = Math.max(dy, (tall ? -0.5 : -0.72) * H * d - v.y); top = Math.min(top, -0.04 * H * d - v.y); // 底下留給按鍵，上面不要蓋到準星
      }
    });
    return this.fit = [Math.max(-0.3, dx), Math.min(0.3, Math.max(0, Math.min(dy, Math.max(top, 0.05))))];
  }
  // 左手正在忙（按東西、拿著零食）：雙手武器先讓它離開護木
  get leftBusy() { return this.offhand && (!!this.anim.name || this.holdLeft.children.length > 0); }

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
      if (k === '1') this.onAction?.('quick:call');
      if (k === '2') this.onAction?.('quick:mic');
      if (k === '3') this.onAction?.('quick:pause');
      if (k === '4') this.onAction?.('quick:drawer');
      if (k === '5') this.onAction?.('quick:shove');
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
      if (e.button === 0) this.onAction?.('primary');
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
    let pressId = null, tap = null;
    dom.addEventListener('pointerdown', (e) => {
      if (!this.isTouch || !this.enabled) return;
      // 手指放開、而且沒有滑動，才算點東西；滑過去是轉頭，不會順手打開路過的抽屜。
      // 要按著不放的（數鈔票、拖人）壓住不動一下下就開始。拿著武器時滑一點點就算在瞄準
      const r = dom.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = -((e.clientY - r.top) / r.height) * 2 + 1;
      const q = tap = { id: e.pointerId, nx, ny, x: e.clientX, y: e.clientY, at: performance.now(), slack: this.offhand ? 6 : 12 };
      if (this.holdable?.(nx, ny)) setTimeout(() => { if (tap !== q) return; tap = null; if (this.enabled && this.onTap?.(nx, ny, q.x, q.y)) { pressId = q.id; lookId = null; } }, this.offhand ? 260 : 90);
      lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
    });
    addEventListener('pointerup', (e) => { if (e.pointerId === pressId) { pressId = null; this.onAction?.('useRelease'); } });
    addEventListener('pointercancel', (e) => { if (e.pointerId === pressId) { pressId = null; this.onAction?.('useRelease'); } });
    addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookId) return;
      if (tap?.id === e.pointerId) { if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < tap.slack) return; tap = null; } // 還分不出是點還是滑：先不要轉
      this.guideT = 0;
      this.look((e.clientX - lx) * 0.005, (e.clientY - ly) * 0.005);
      lx = e.clientX; ly = e.clientY;
    });
    addEventListener('pointerup', (e) => {
      if (e.pointerId === lookId) lookId = null;
      if (e.pointerId !== tap?.id) return;
      const q = tap; tap = null;
      if (this.enabled && performance.now() - q.at < (this.offhand ? 400 : 1200) && this.onTap?.(q.nx, q.ny, q.x, q.y)) this.onAction?.('useRelease');
    });
    const hold = (id, down, up) => {
      const b = document.getElementById(id);
      if (!b) return;
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); down(); });
      b.addEventListener('pointerup', () => up?.());
      b.addEventListener('pointerleave', () => up?.());
      b.addEventListener('pointercancel', () => up?.()); // iOS 被系統手勢打斷時也要放開
    };
    hold('tThrow', () => this.onAction?.('throw'));
    hold('kCall', () => this.onAction?.('quick:call'));
    hold('kMic', () => this.onAction?.('quick:mic'));
    hold('kPause', () => this.onAction?.('quick:pause'));
    hold('kDrawer', () => this.onAction?.('quick:drawer'));
    hold('kShove', () => this.onAction?.('quick:shove'));
  }

  // 自動轉頭帶路。剛打中人的那幾秒先不帶（gaze），讓玩家看完他怎麼倒，時間到再帶
  guide(sec) { if (this.gazeT > 0) this.guideLater = sec; else this.guideT = sec; }
  gaze(sec) { this.gazeT = Math.max(this.gazeT ?? 0, sec); if (this.guideT > 0) { this.guideLater = this.guideT; this.guideT = 0; } }

  // 鏡頭小晃（被東西丟到之類）
  shake(sec = 0.35, amp = 0.05) { this.shakeT = sec; this.shakeAmp = amp * (this.calm?.() ? 0.2 : 1); }

  // 被人推、揪、打：往 dir 退、sec 秒內站不穩（走得慢、畫面晃），最多 1.2 秒
  knock(dir, speed = 3, sec = 0.5) { this.kx = dir.x * speed; this.kz = dir.z * speed; this.stunT = this.stunMax = Math.min(1.2, sec); this.guideT = 0; }

  // 視線被扯開一下（角度、位移），撐 hold 秒再慢慢回來。free() 馬上放開
  yank(o) { const k = this.calm?.() ? 0.2 : 1; this.yk = { t: 0, hold: o.hold ?? 0.1, ...Object.fromEntries(['yaw', 'pitch', 'roll', 'x', 'y', 'z'].map((n) => [n, (o[n] ?? 0) * k])) }; }
  free() { if (this.yk) this.yk.hold = 0; }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.1, 0.9);
  }

  forward(target = new THREE.Vector3()) {
    return target.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  // 準星現在指的方向：就是畫面正中央（被推、被拉、站不穩時鏡頭會歪，也算進去）。剛轉了頭、鏡頭還沒跟上的那一下用最新的方向
  aim(target = new THREE.Vector3()) {
    return this.yaw === this.shownYaw && this.pitch === this.shownPitch ? this.camera.getWorldDirection(target) : this.forward(target);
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
    if (this.gazeT > 0 && (this.gazeT -= dt) <= 0 && this.guideLater) { this.guideT = this.guideLater; this.guideLater = 0; }
    if (this.guideT > 0) this.guideT -= dt;
    if (Math.hypot(this.stick.x, this.stick.y) > 0.2) this.guideT = 0;
    const auto = this.enabled && (this.keys.q || this.autoHeld || this.guideT > 0) && this.autoTarget;
    const speed = 2.6 * (this.pace ?? 1); // pace：被追的時候跑快一點、被押著走不動（chase.js）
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
    if (this.stunT > 0) { this.stunT -= dt; vx = vx * 0.35 + this.kx; vz = vz * 0.35 + this.kz; const f = Math.exp(-6 * dt); this.kx *= f; this.kz *= f; }
    [this.pos.x, this.pos.z] = this.#collide(this.pos.x + vx * dt, this.pos.z + vz * dt);
    this.bob += this.moving ? dt * 9 : 0;

    // 後座力自己壓回來。要在擺鏡頭之前做：不然這一格的準星跟下一槍的方向會差一格
    if (this.recoil > 0) { const k = this.recoil < 0.0005 ? this.recoil : this.recoil * (1 - Math.exp(-dt * 9)); this.recoil -= k; this.pitch -= k; }
    this.camera.position.set(this.pos.x, EYE + Math.sin(this.bob) * 0.025, this.pos.z);
    if (this.shakeT > 0) { this.shakeT -= dt; const a = this.shakeAmp * Math.min(1, this.shakeT * 4); this.camera.position.x += (Math.random() - 0.5) * a; this.camera.position.y += (Math.random() - 0.5) * a; }
    this.camera.rotation.order = 'YXZ';
    const reel = this.stunT > 0 ? this.stunT / this.stunMax * (this.calm?.() ? 0.02 : 0.11) : 0;
    this.camera.rotation.set(this.pitch + reel * 0.6, this.yaw, reel ? Math.sin(this.stunT * 13) * reel : 0);
    if (this.yk) {
      const y = this.yk; y.t += dt; const k = Math.min(1, y.t / 0.07) * (y.t < y.hold ? 1 : Math.exp(-(y.t - y.hold) * 7)), C = this.camera;
      C.rotation.x += y.pitch * k; C.rotation.y += y.yaw * k; C.rotation.z += y.roll * k; C.position.x += y.x * k; C.position.y += y.y * k; C.position.z += y.z * k;
      if (k < 0.01 && y.t > y.hold) this.yk = null;
    }
    this.shownYaw = this.yaw; this.shownPitch = this.pitch;
    this.#animateHands(dt, t);
  }

  #animateHands(dt, t) {
    const sway = this.moving ? Math.sin(this.bob) * 0.012 : Math.sin(t * 1.6) * 0.004;
    for (const h of [this.handL, this.handR]) h.position.copy(h.userData.base);
    this.handL.position.y += sway; this.handR.position.y -= sway;
    this.handR.rotation.set(-0.15, -0.12, 0); this.handL.rotation.set(-0.15, 0.12, 0); // 兩隻都要歸位：上過手銬、握過槍之後左手才不會歪在畫面邊邊
    if (this.holdSlot.visible && this.holdSlot.children.length) { const f = this.#fitHeld(); this.handR.position.x += f[0]; this.handR.position.y += f[1]; }
    if (this.reach) { this.#reachTo(this.reach); return; }
    this.holdSlot.position.copy(HOLD); this.holdSlot.quaternion.identity();
    const a = this.anim;
    if (!a.name) return;
    a.t += dt;
    const p = Math.min(1, a.t / a.dur), k = Math.sin(p * Math.PI);
    if (this.offhand && a.name !== 'count') { // 右手拿著武器：左手伸過去按、拿
      this.handL.position.z -= k * 0.2; this.handL.position.y -= k * 0.02 - 0.03 * k; this.handL.position.x += k * 0.1;
      if (p >= 1) a.name = null;
      return;
    }
    switch (a.name) {
      case 'press': this.handR.position.z -= k * 0.16; this.handR.position.y -= k * 0.05; break;
      case 'stamp': this.handR.position.y += (p < 0.5 ? p * 2 * 0.12 : (1 - p) * 2 * 0.12) - (p > 0.45 && p < 0.65 ? 0.15 : 0); this.handR.position.z -= k * 0.15; break;
      case 'throw': {
        // 從右下角往前甩出去再收回。東西在按下的那一格就離手了，所以不做往後拉的預備動作，直接甩。
        // 手一直待在畫面右下：袖子朝鏡頭下方延伸（指尖微微上揚），不會立起來擋住中間，也看不到袖子尾端。
        const OUT = 0.3; // 前 30% 的時間甩到最遠，剩下的慢慢收回
        const f = p < OUT ? 1 - (1 - p / OUT) ** 3 : 1 - ((p - OUT) / (1 - OUT)) ** 2 * (3 - 2 * (p - OUT) / (1 - OUT));
        const narrow = this.camera.aspect < 1; // 手機直式視野窄，平常看不到手；甩出去時往內帶一點才看得到
        this.handR.position.z -= f * 0.24;
        this.handR.position.y += f * 0.05;
        this.handR.position.x -= f * (narrow ? 0.07 : 0.02);
        this.handR.rotation.set(-0.15 + f * 0.4, -0.12 + f * 0.1, -f * 0.5); // 指尖上揚、手掌往內翻（甩腕）
        break;
      }
      case 'count': this.handL.position.z -= k * 0.14; this.handR.position.z -= k * 0.14; this.handL.position.x += k * 0.08; this.handR.position.x -= k * 0.08; break;
      case 'hurt': { const j = Math.exp(-p * 4) * Math.sin(Math.min(1, p * 6) * Math.PI / 2); this.handR.position.y += j * 0.16; this.handR.position.x += j * 0.1; this.handR.position.z += j * 0.06; this.handR.rotation.set(-0.15 + j * 1.1, -0.12, -j * 0.8 + Math.sin(a.t * 34) * 0.05 * (1 - p)); break; } // 中槍：手被震開、抖
      case 'grab': this.handR.position.z -= k * 0.2; this.handR.position.y -= k * 0.12; break;
    }
    if (p >= 1) a.name = null;
  }
}
