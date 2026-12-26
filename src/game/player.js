// 第一人稱玩家：鍵鼠／觸控輸入、走動與碰撞、自動走到目標、手部 view model。
import * as THREE from 'three';
import { TELLER, LOBBY, STAFF_PASS } from '../scene/branch.js';
import { Touch } from './touch.js';
import { wayAround, routeLength } from '../scene/nav.js';

const EYE = 1.62;
const RADIUS = 0.28;
const MINE = 2.5; // 你自己轉過頭之後幾秒，鏡頭不會自己轉走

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
    this.turnT = 99; // 你上次自己轉頭是幾秒前
    this.guideT = 0; // >0：暫時自動轉頭／走到目標（手機換步驟時用）
    this.holdable = null; // (ndcX, ndcY) => 手指底下是不是要按著不放的東西
    this.onTap = null; // (ndcX, ndcY, clientX, clientY) => 是否點到東西
    this.enabled = false;
    this.bob = 0;
    this.moving = false; this.wx = this.wz = 0; // 這一格想往哪走（公尺／秒，還沒算碰撞）：翻櫃檯、員警飛撲要看（chase-run.js）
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
    this.grip = !this.offhand && !!mesh?.userData?.grip; this.fitAt = null;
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
    q.invert(); this.holdSlot.position.lerp(to.sub(hand).applyQuaternion(q), k); this.holdSlot.quaternion.slerp(q.multiply(upright), k);
  }
  // 平常拿著章：跟蓋下去同一個握法，手握在木柄上、前臂從右下角伸過來，不是頂在手背上
  #gripPose() {
    const R = this.handR, q = rq2.setFromRotationMatrix(rm.lookAt(ELBOW, R.position, UP)); R.quaternion.copy(q);
    q.invert(); this.holdSlot.position.copy(GRIP).negate().applyQuaternion(q); this.holdSlot.quaternion.copy(q);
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
      if (k === '1') this.onAction?.('quick:call', true);
      if (k === '2') this.onAction?.('quick:mic', true);
      if (k === '3') this.onAction?.('quick:pause', true);
      if (k === '4') this.onAction?.('quick:drawer', true);
      if (k === '5') this.onAction?.('quick:shove', true);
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
      if (e.button === 2 && !this.sights?.(true)) this.onAction?.('throw'); // 手上是槍：右鍵是瞄準（weapons.js），不是丟
    });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.sights?.(false); if (e.button === 0 && this.enabled) this.onAction?.('useRelease'); });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.enabled || document.pointerLockElement !== dom) return;
      if (Math.hypot(e.movementX, e.movementY) > 2) this.mine();
      const slow = 0.0022 * (1 - 0.45 * (this.sight ?? 0)); // 瞄準時轉得慢一點，才對得準
      this.look(e.movementX * slow, e.movementY * slow);
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== dom && this.enabled && !this.isTouch) this.onAction?.('unlocked');
    });
    this.touch = new Touch(this, dom); // 手指：搖桿、滑動轉頭、點東西（touch.js）
  }

  // 自動轉頭帶路。剛打中人的那幾秒先不帶（gaze），讓玩家看完他怎麼倒，時間到再帶
  guide(sec) { if (sec < 5 && Math.max(this.guideT, this.guideLater ?? 0) > 5) return; /* 正在走去哪裡：換步驟的「看一下」不能把路走到一半取消 */ if (sec >= 5) this.gazeT = 0; /* 你點了「自動前往」：馬上走 */ if (this.gazeT > 0) this.guideLater = sec; else this.guideT = sec; }
  gaze(sec) { this.gazeT = Math.max(this.gazeT ?? 0, sec); if (this.guideT > 0) { this.guideLater = this.guideT; this.guideT = 0; } }
  // 玩家自己在轉視角：MINE 秒內不搶。正在帶他看東西的（短的）直接取消；正在走去哪裡的照走，只是不轉他的頭
  mine() { if (this.guideT < 5) this.guideT = 0; this.gazeT = Math.max(this.gazeT ?? 0, MINE); this.turnT = 0; }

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

  // 一直往前按、卻被一排椅子或桌子擋住：自己從旁邊繞過去（鏡頭不動）。正對著走不出去的大門，就交給 edge 說一聲
  #skirt(vx, vz, dt) {
    const v = Math.hypot(vx, vz), k = this.skirt, dx = vx / v, dz = vz / v;
    if (k) {
      const near = Math.hypot(k.to.x - this.pos.x, k.to.z - this.pos.z);
      if ((k.t -= dt) <= 0 || near < 0.2 || dx * k.dx + dz * k.dz < 0.5) this.skirt = null; // 到了、或換了方向：還給你走
      else { const p = wayAround(this.colliders, this.pos, k.to), l = Math.hypot(p.x - this.pos.x, p.z - this.pos.z) || 1; return [(p.x - this.pos.x) / l * v, (p.z - this.pos.z) / l * v]; }
    }
    if (!(this.stuckT > 0.3)) return [vx, vz];
    this.stuckT = 0;
    if (!this.#inside(this.pos.x, this.pos.z) && this.rescue()) return [0, 0]; // 卡在牆外：按著走就會回來
    if (!this.#inside(this.pos.x + dx * 0.4, this.pos.z + dz * 0.4)) { this.edge?.(dx, dz); return [vx, vz]; }
    for (let d = 0.9; d < 4; d += 0.35) {
      const to = new THREE.Vector3(this.pos.x + dx * d, 0, this.pos.z + dz * d); if (!this.#inside(to.x, to.z)) break;
      if (this.colliders.some((c) => to.x > c.minX - 0.34 && to.x < c.maxX + 0.34 && to.z > c.minZ - 0.34 && to.z < c.maxZ + 0.34)) continue;
      const len = routeLength(this.colliders, this.pos, to); if (len < d + 5.4) this.skirt = { to, dx, dz, t: len / 2 + 1 };
      break;
    }
    return [vx, vz];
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
    return this.#inside(nx, nz) || !this.#inside(this.pos.x, this.pos.z) ? [nx, nz] : [this.pos.x, this.pos.z]; // 不能被家具推到牆外
  }

  // 人在不能站的地方（牆外、櫃子裡）：放回最近站得下的位置。回 true＝真的有搬
  rescue() {
    const ok = (x, z) => this.#inside(x, z) && !this.colliders.some((c) => Math.hypot(x - THREE.MathUtils.clamp(x, c.minX, c.maxX), z - THREE.MathUtils.clamp(z, c.minZ, c.maxZ)) < RADIUS - 0.02);
    const { x, z } = this.pos; if (ok(x, z)) return false;
    for (let r = 0.15; r < 14; r += 0.15) for (let i = 0, n = Math.ceil(r * 24); i < n; i++) { const a = i / n * Math.PI * 2, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (ok(X, Z)) { this.pos.x = X; this.pos.z = Z; return true; } }
    return false;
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
    this.turnT += dt; if (this.touch.sliding) this.mine();
    const still = this.touch.still(dt);
    if (this.gazeT > 0 && (this.gazeT -= dt) <= 0 && this.guideLater) { this.guideT = this.guideLater; this.guideLater = 0; }
    if (this.guideT > 0) this.guideT -= dt;
    if (Math.hypot(this.stick.x, this.stick.y) > 0.2) this.guideT = 0;
    const auto = this.enabled && (this.keys.q || this.autoHeld || this.guideT > 0) && this.autoTarget;
    const speed = 2.6 * (this.pace ?? 1); // pace：被追的時候跑快一點、被押著走不動（chase.js）
    let vx = 0, vz = 0;
    if (auto) {
      const tp = this.autoTarget.pos;
      const dx = tp.x - this.pos.x, dz = tp.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > (tp.via ? 0.01 : 0.08)) { const v = Math.min(speed * (tp.via ? 1 : Math.min(1, d * 2)), d / Math.max(dt, 1e-3)); vx = (dx / d) * v; vz = (dz / d) * v; } // 轉角不用減速，也不要走過頭
      if (still && this.guideT < 5) vx = vz = 0; // 正在點東西：等他放開
      if (this.autoTarget.look && !still && (this.keys.q || !(this.gazeT > 0))) {
        const l = this.autoTarget.look;
        const wantYaw = Math.atan2(-(l.x - this.pos.x), -(l.z - this.pos.z));
        let dy = wantYaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        const horiz = Math.hypot(l.x - this.pos.x, l.z - this.pos.z);
        let wantPitch = Math.atan2(l.y - EYE, Math.max(0.3, horiz));
        if (this.autoTarget.frame && d < 0.3) { // 手機：臉和東西一起看得到的角度（eyes.js 的 frame）
          const F = this.autoTarget.frame; dy = Math.atan2(Math.sin(F.yaw - this.yaw), Math.cos(F.yaw - this.yaw)); wantPitch = F.pitch;
        } else if (this.autoTarget.face && d < 0.3) { // 手機：不用轉到正中間，看得到、點得到就好，把他的臉留在畫面裡
          const f = this.autoTarget.face, fy = Math.atan2(-(f.x - this.pos.x), -(f.z - this.pos.z)), fp = Math.atan2(f.y - EYE, Math.hypot(f.x - this.pos.x, f.z - this.pos.z)), C = THREE.MathUtils.clamp;
          dy += C(Math.atan2(Math.sin(fy - wantYaw), Math.cos(fy - wantYaw)), -0.2, 0.2); wantPitch += C(fp - wantPitch, 0, 0.2);
        }
        this.yaw += dy * Math.min(1, dt * 6);
        this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 5);
        // 手機的短暫自動轉頭：轉到位、也不用走了就停，不要一直鎖住視角
        const near = this.autoTarget.frame ? 0.01 : 0.03; // 臉和東西都貼著畫面邊：差一點點就會有一個在外面，要轉到底
        if (this.guideT > 0 && !tp.via && d < 0.1 && Math.abs(dy) < near && Math.abs(wantPitch - this.pitch) < near) this.guideT = 0;
      }
    } else {
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        mx /= Math.max(1, len); mz /= Math.max(1, len);
        const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
        vx = (mx * c + mz * s) * speed; vz = (mz * c - mx * s) * speed;
        [vx, vz] = this.#skirt(vx, vz, dt);
      } else if (this.watch && this.enabled && !still && !(this.gazeT > 0)) [vx, vz] = this.#watch(dt, speed);
      else this.watchK = 0;
    }
    this.moving = Math.hypot(vx, vz) > 0.1; this.wx = vx; this.wz = vz;
    if (this.stunT > 0) { this.stunT -= dt; vx = vx * 0.35 + this.kx; vz = vz * 0.35 + this.kz; const f = Math.exp(-6 * dt); this.kx *= f; this.kz *= f; }
    const x0 = this.pos.x, z0 = this.pos.z; [this.pos.x, this.pos.z] = this.#collide(x0 + vx * dt, z0 + vz * dt);
    this.stuckT = dt > 0 && this.moving && Math.hypot(this.pos.x - x0, this.pos.z - z0) < Math.hypot(vx, vz) * dt * 0.3 ? (this.stuckT ?? 0) + dt : 0;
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

  // 鏡頭輕輕帶到他臉上（eyes.js）：慢慢起步、最快每秒 130 度；已經在畫面中間附近就不動
  #watch(dt, speed) {
    const w = this.watch, D = w.desk, tall = this.camera.aspect < 1, x = w.at.x - this.pos.x, z = w.at.z - this.pos.z;
    let dy = Math.atan2(-x, -z) - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const dp = Math.atan2(w.at.y - EYE, Math.max(0.3, Math.hypot(x, z))) - (w.drop ?? (tall ? 0.14 : 0.04)) - this.pitch; // 臉放中間偏上：下面留給選項
    this.watchK = Math.min(1, (this.watchK ?? 0) + dt / (w.quick ? 0.15 : 0.45));
    if (tall || Math.abs(dy) > 0.16 || Math.abs(dp) > 0.16 || this.watchOn) {
      this.watchOn = Math.abs(dy) > 0.04 || Math.abs(dp) > 0.04; // 電腦：開始帶就帶到位，免得停在邊邊
      const q = w.quick ?? 1, k = 1 - Math.exp(-dt * 5 * q * this.watchK), C = THREE.MathUtils.clamp, m = 2.3 * q * dt; // quick：被推的時候轉快一點
      this.yaw += C(dy * k, -m, m); this.pitch += C(dp * k, -1.6 * dt, 1.6 * dt);
    }
    const gx = D ? D.x - this.pos.x : 0, gz = D ? D.z - this.pos.z : 0, far = Math.hypot(gx, gz);
    return far > 0.12 ? [gx / far * speed * Math.min(0.7, far * 2), gz / far * speed * Math.min(0.7, far * 2)] : [0, 0];
  }

  #animateHands(dt, t) {
    const sway = this.moving ? Math.sin(this.bob) * 0.012 : Math.sin(t * 1.6) * 0.004;
    for (const h of [this.handL, this.handR]) h.position.copy(h.userData.base);
    this.handL.position.y += sway; this.handR.position.y -= sway;
    this.handR.rotation.set(-0.15, -0.12, 0); this.handL.rotation.set(-0.15, 0.12, 0); // 兩隻都要歸位：上過手銬、握過槍之後左手才不會歪在畫面邊邊
    this.holdSlot.position.copy(HOLD); this.holdSlot.quaternion.identity();
    if (this.holdSlot.visible && this.holdSlot.children.length) { if (this.grip) this.#gripPose(); const f = this.#fitHeld(); this.handR.position.x += f[0]; this.handR.position.y += f[1]; if (this.grip) this.#gripPose(); }
    if (this.reach) { this.#reachTo(this.reach); return; }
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
      case 'hurt': { const j = Math.exp(-p * 4) * Math.sin(Math.min(1, p * 6) * Math.PI / 2); this.handR.position.y += j * 0.16; this.handR.position.x += j * 0.1; this.handR.position.z += j * 0.06; if (this.grip) this.handR.rotateX(j * 0.5); else this.handR.rotation.set(-0.15 + j * 1.1, -0.12, -j * 0.8 + Math.sin(a.t * 34) * 0.05 * (1 - p)); break; } // 中槍：手被震開、抖
      case 'grab': this.handR.position.z -= k * 0.2; this.handR.position.y -= k * 0.12; break;
    }
    if (p >= 1) a.name = null;
  }
}
