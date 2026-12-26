// 辦公椅火箭：後場一張有輪子的辦公椅、一支滅火器。坐上去按住噴，整個人在大廳滑行，撞飛紅龍和客人。
// 這是玩具，不用等事件，每一班都在。珮珮姐幫你計時（後場衝到大門幾秒），最快紀錄貼在椅背上。
// 不坐椅子、站著噴也可以：吹得動地上的東西（零錢那個事件會用到），人會被噴得退一步。
// 弱勢客人（阿嬤、長輩、被騙的人）：椅子會自己煞住，不會撞到；泡沫也不噴他們。
import * as THREE from 'three';
import { TELLER, LOBBY, STAFF_PASS } from '../../scene/branch.js';
import { LOW } from '../quality.js';
import { mat, mesh, canvasTex, clamp, rnd, FONT } from './util.js';

const R = 0.3; // 椅子的碰撞半徑
const SEAT_EYE = 1.2;
const HOME = { x: 5.3, z: 2.6, yaw: 2.5 };
const EXT_HOME = new THREE.Vector3(5.95, 0, 3.1);
const ZONES = [TELLER, STAFF_PASS, LOBBY];
const PASS_X = (STAFF_PASS.minX + STAFF_PASS.maxX) / 2;
const KEY = 'guiyuan.absurd.rocket';
const inside = (x, z) => ZONES.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
const v3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3();

function buildChair(paper) {
  const g = new THREE.Group();
  const fabric = mat(0x1f5c46, 0.9), plastic = mat(0x1d1f23, 0.6), steel = mat(0xb9bec6, 0.3, 0.8);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, leg = mesh(new THREE.BoxGeometry(0.05, 0.035, 0.3), plastic, Math.sin(a) * 0.15, 0.085, Math.cos(a) * 0.15);
    leg.rotation.y = a; g.add(leg);
    g.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), plastic, Math.sin(a) * 0.29, 0.035, Math.cos(a) * 0.29));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.32, 10), steel, 0, 0.26, 0));
  const seat = mesh(new THREE.BoxGeometry(0.5, 0.09, 0.48), fabric, 0, 0.47, 0); g.add(seat);
  g.add(mesh(new THREE.BoxGeometry(0.46, 0.03, 0.44), plastic, 0, 0.415, 0));
  const back = mesh(new THREE.BoxGeometry(0.46, 0.52, 0.07), fabric, 0, 0.86, 0.25); back.rotation.x = 0.1; g.add(back);
  g.add(mesh(new THREE.BoxGeometry(0.06, 0.3, 0.03), plastic, 0, 0.58, 0.27));
  for (const x of [-0.28, 0.28]) {
    g.add(mesh(new THREE.BoxGeometry(0.05, 0.03, 0.3), plastic, x, 0.69, 0.02));
    g.add(mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), plastic, x, 0.59, 0.1));
  }
  // 椅背後面貼的紀錄紙
  paper.position.set(0, 0.88, 0.292); paper.rotation.x = 0.1; g.add(paper);
  // 坐在上面的時候才看得到：往前伸直的腿、皮鞋、加長的扶手。
  // 第一人稱平視只看得到 30 度以下的一點點，照真的比例做整張椅子都在畫面外，所以腳抬高往前伸（像坐雪橇）、扶手拉長
  const legs = new THREE.Group(), pants = mat(0x343b47, 0.8), sock = mat(0xf4f1e6, 0.8), shoe = mat(0x15171a, 0.28), sole = mat(0x8a5a34, 0.8);
  for (const x of [-1, 1]) {
    const leg = mesh(new THREE.CylinderGeometry(0.058, 0.09, 0.85, 14), pants, x * 0.115, 0.545, -0.5); leg.rotation.x = -Math.PI / 2; legs.add(leg);
    const ankle = mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.1, 12), sock, x * 0.115, 0.545, -0.96); ankle.rotation.x = -Math.PI / 2; legs.add(ankle);
    // 皮鞋：腳跟朝下、鞋尖朝上往外開
    const foot = new THREE.Group(); foot.position.set(x * 0.118, 0.53, -1.03); foot.rotation.set(0.95, x * -0.1, x * -0.3, 'ZYX');
    const heel = mesh(new THREE.SphereGeometry(0.058, 14, 10), shoe, 0, 0.01, 0.01), toe = mesh(new THREE.SphereGeometry(0.062, 14, 10), shoe, 0, 0, -0.15);
    toe.scale.set(1, 0.75, 1.55); foot.add(heel, toe, mesh(new THREE.BoxGeometry(0.1, 0.02, 0.27), sole, 0, -0.05, -0.1));
    for (const z of [-0.07, -0.1, -0.13]) foot.add(mesh(new THREE.BoxGeometry(0.05, 0.008, 0.01), sock, 0, 0.052, z)); // 鞋帶
    legs.add(foot);
    legs.add(mesh(new THREE.BoxGeometry(0.085, 0.045, 0.62), plastic, x * 0.285, 0.75, -0.5), mesh(new THREE.BoxGeometry(0.035, 0.2, 0.035), steel, x * 0.285, 0.64, -0.35));
  }
  legs.visible = false; g.add(legs); g.userData.legs = legs;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

let gaugeTex = null, labelTex = null;
function buildExtinguisher() {
  const g = new THREE.Group();
  const red = mat(0xd01414, 0.3, 0.15), black = mat(0x1c1c1e, 0.5), steel = mat(0xc9ccd2, 0.3, 0.8);
  const cyl = (r1, r2, h, m, x, y, z, rx = 0, rz = 0) => { const o = mesh(new THREE.CylinderGeometry(r1, r2, h, 18), m, x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  cyl(0.08, 0.08, 0.36, red, 0, 0.19, 0);
  const dome = mesh(new THREE.SphereGeometry(0.08, 18, 10), red, 0, 0.37, 0); dome.scale.y = 0.75; g.add(dome);
  cyl(0.082, 0.082, 0.025, black, 0, 0.012, 0);
  // 瓶身標籤
  labelTex ??= canvasTex(256, 128, (c) => { c.fillStyle = '#fffdf2'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#d01414'; c.fillRect(0, 0, 256, 14); c.fillRect(0, 114, 256, 14); c.textAlign = 'center'; c.font = `900 58px ${FONT}`; c.fillText('滅火器', 128, 84); });
  const label = mesh(new THREE.CylinderGeometry(0.081, 0.081, 0.13, 18, 1, true, -0.95, 1.9), new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.6 }), 0, 0.2, 0); g.add(label);
  // 閥頭、上下兩片握把、插銷
  cyl(0.026, 0.03, 0.06, steel, 0, 0.455, 0);
  const lever = mesh(new THREE.BoxGeometry(0.032, 0.014, 0.17), black, 0, 0.535, 0.05); lever.rotation.x = -0.28; g.add(lever);
  g.add(mesh(new THREE.BoxGeometry(0.032, 0.016, 0.15), black, 0, 0.488, 0.05));
  // 壓力表：白底、綠色區、指針，朝著拿的人
  gaugeTex ??= canvasTex(128, 128, (c) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 128); c.lineWidth = 20;
    for (const [col, a, b] of [['#d01414', 0.8, 1.25], ['#1c9c4a', 1.25, 1.75], ['#e0a000', 1.75, 2.2]]) { c.strokeStyle = col; c.beginPath(); c.arc(64, 64, 42, Math.PI * a, Math.PI * b); c.stroke(); }
    c.strokeStyle = '#111'; c.lineWidth = 8; c.beginPath(); c.moveTo(64, 74); c.lineTo(70, 26); c.stroke();
  });
  cyl(0.037, 0.037, 0.022, black, 0, 0.43, 0.075, Math.PI / 2);
  const face = mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.004, 20), new THREE.MeshBasicMaterial({ map: gaugeTex, toneMapped: false }), 0, 0.43, 0.087); face.rotation.set(Math.PI / 2, Math.PI / 2, 0); g.add(face);
  // 皮管從閥頭彎出來，接黑色喇叭噴嘴，朝前
  const hose = [[-0.02, 0.46, -0.01], [-0.09, 0.47, -0.02], [-0.135, 0.42, -0.04], [-0.14, 0.36, -0.08]].map((q) => new THREE.Vector3(...q));
  for (let i = 0; i < 3; i++) { const d = hose[i + 1].clone().sub(hose[i]), o = cyl(0.013, 0.013, d.length() + 0.012, black, 0, 0, 0); o.position.copy(hose[i]).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
  cyl(0.042, 0.015, 0.16, black, -0.14, 0.35, -0.16, -Math.PI / 2 + 0.15);
  return g;
}

export class Rocket {
  constructor(a) {
    this.a = a; this.s = a.s;
    this.pos = new THREE.Vector3(HOME.x, 0, HOME.z); this.vel = new THREE.Vector3(); this.yaw = HOME.yaw;
    this.riding = false; this.thrust = false; this.ext = 'home'; this.extP = null;
    this.run = null; this.course = null; this.logs = 0; this.hitCd = new Map(); this.puffT = 0; this.pushT = 0;
    try { this.best = +localStorage.getItem(KEY) || 0; } catch { this.best = 0; }
    this.paperTex = canvasTex(256, 256, () => {});
    this.#drawPaper();
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: this.paperTex, toneMapped: false }));
    this.chair = a.add(buildChair(paper));
    this.chair.position.copy(this.pos); this.chair.rotation.y = this.yaw;
    a.hit(this.chair, 'chair', '辦公椅（坐上去）');
    this.extMesh = a.add(buildExtinguisher());
    this.extMesh.position.copy(EXT_HOME);
    a.hit(this.extMesh, 'ext', '滅火器（拿起來）');
    // 泡沫：一池小白球，噴出來變大再消掉
    this.N = LOW ? 36 : 90; this.parts = []; this.next = 0;
    this.foam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, depthWrite: false }), this.N);
    this.foam.frustumCulled = false; this.foam.count = this.N;
    m4.makeScale(0, 0, 0); for (let i = 0; i < this.N; i++) { this.foam.setMatrixAt(i, m4); this.parts.push({ life: 0, ttl: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0 }); }
    a.add(this.foam);
    this.#buildUi();
  }

  #drawPaper() {
    // 遠遠就看得懂：黃底、一張椅子後面噴著白煙往前衝（珮珮姐畫的），底下是最快幾秒
    const c = this.paperTex.image, g = c.getContext('2d');
    g.fillStyle = '#ffd91f'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#d7141a'; g.lineWidth = 12; g.strokeRect(6, 6, 244, 244);
    g.fillStyle = '#fff'; for (const [x, y, r] of [[52, 92, 17], [74, 78, 20], [36, 70, 13], [80, 104, 15], [28, 104, 10]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.strokeStyle = g.fillStyle = '#17202a'; g.lineWidth = 11; g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.moveTo(128, 34); g.lineTo(134, 78); g.lineTo(182, 78); g.moveTo(158, 80); g.lineTo(158, 104); g.moveTo(132, 106); g.lineTo(184, 106); g.stroke(); // 椅背、椅面、腳
    for (const x of [134, 182]) { g.beginPath(); g.arc(x, 116, 8, 0, 7); g.fill(); }
    g.fillStyle = '#d7141a'; g.fillRect(100, 58, 20, 44); g.fillRect(105, 48, 10, 12); // 滅火器
    g.lineWidth = 7; g.strokeStyle = '#d7141a'; for (const y of [50, 74, 98]) { g.beginPath(); g.moveTo(202, y); g.lineTo(234, y); g.stroke(); }
    g.fillStyle = '#17202a'; g.textAlign = 'center'; g.font = `900 92px ${FONT}`; g.fillText(this.best ? this.best.toFixed(1) : '?', this.best ? 108 : 100, 220);
    g.font = `900 46px ${FONT}`; g.fillText('秒', this.best ? 212 : 172, 216);
    this.paperTex.needsUpdate = true;
  }

  // 騎在椅子上時的按鈕（手機）和提示（電腦）。自己做一小塊，不動 index.html
  #buildUi() {
    const el = this.ui = document.createElement('div');
    el.style.cssText = `position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + ${this.s.player.isTouch ? 256 : 190}px);display:none;justify-content:center;gap:14px;z-index:30;pointer-events:none;font:800 16px system-ui,sans-serif`;
    const btn = (text, bg) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.style.cssText = `pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;border:3px solid rgba(255,255,255,.3);border-radius:18px;padding:16px 26px;color:#fff;background:${bg};font:900 20px system-ui,sans-serif;box-shadow:0 5px 0 rgba(0,0,0,.45)`; el.appendChild(b); return b; };
    const touch = this.s.player.isTouch;
    if (touch) {
      this.bGo = btn('按住 噴', '#c81a1a'); this.bOff = btn('下車', '#2b3440');
      const on = (e) => { e.preventDefault(); if (this.#holding()) this.thrust = true; }, off = (e) => { e.preventDefault(); this.thrust = false; };
      this.bGo.addEventListener('pointerdown', on); this.bGo.addEventListener('pointerup', off); this.bGo.addEventListener('pointercancel', off); this.bGo.addEventListener('pointerleave', off);
      this.bOff.addEventListener('pointerdown', (e) => { e.preventDefault(); this.#dismount(); });
    } else {
      this.tip = document.createElement('div');
      this.tip.style.cssText = 'background:rgba(16,22,28,.82);color:#fff;border-radius:10px;padding:8px 14px;border:1px solid rgba(255,255,255,.18)';
      el.appendChild(this.tip);
    }
    document.body.appendChild(el);
  }

  #holding() { return this.s.held?.kind === 'extinguisher'; }

  // ---------- 按「用」 ----------
  use(id) {
    const s = this.s;
    if (id === 'ab:ext') {
      if (this.ext === 'floor' && this.extP) { s.projectiles.remove(this.extP); this.a.unhit(this.extP.mesh); this.extP = null; }
      this.extMesh.visible = false; this.a.unhit(this.extMesh);
      this.a.k.pick('extinguisher', buildHeld(), '滅火器');
      this.ext = 'held';
      if (!this.riding) s.hud.toast(s.player.isTouch ? '拿到滅火器：去點那張辦公椅' : '拿到滅火器：按住 E 噴，或坐上辦公椅再噴');
      return true;
    }
    if (id === 'ab:chair' && !this.riding) { this.#mount(); return true; }
    if (this.riding) {
      if (this.#holding()) this.thrust = true; else this.#dismount();
      return true;
    }
    // 站著拿滅火器：按住就噴（對著別的可以用的東西照樣可以用）
    if (this.#holding() && (!id || id === 'customer' || id === 'coworker' || id === 'boss')) { this.thrust = true; return true; }
    return false;
  }
  release() { if (!this.thrust) return false; this.thrust = false; return true; }

  #mount() {
    const s = this.s, P = s.player;
    this.riding = true; this.vel.set(0, 0, 0);
    this.a.unhit(this.chair);
    P.guideT = 0;
    s.audio.play('chair_creak', { volume: 0.8 });
    this.ui.style.display = 'flex';
    this.spaceWas = true;
    this.chair.userData.legs.visible = true;
  }

  #dismount() {
    if (!this.riding) return;
    const s = this.s, P = s.player;
    this.riding = false; this.thrust = false;
    this.#endRun(false);
    delete s.camera.userData.fovOverride;
    this.ui.style.display = 'none';
    this.chair.userData.legs.visible = false;
    // 人站到椅子旁邊（找一個站得下去的位置）
    const side = [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].map(([dx, dz]) => [this.pos.x + dx, this.pos.z + dz]).find(([x, z]) => this.#free(x, z));
    if (side) P.pos.set(side[0], 0, side[1]); else { P.pos.copy(this.pos); P.rescue(); }
    this.chair.position.copy(this.pos);
    this.a.hit(this.chair, 'chair', '辦公椅（坐上去）');
    s.audio.play('chair_creak', { volume: 0.6, rate: 1.2 });
  }

  #free(x, z) {
    if (!inside(x, z)) return false;
    return !this.s.branch.colliders.some((c) => Math.hypot(x - clamp(x, c.minX, c.maxX), z - clamp(z, c.minZ, c.maxZ)) < 0.3);
  }

  // ---------- 每幀 ----------
  tick(dt, t) {
    const s = this.s, P = s.player;
    this.#tickExt();
    if (this.ext === 'held' && this.#holding()) s.held.mesh.position.x = s.camera.aspect < 1 ? -0.11 : 0; // 直式手機視野窄：往中間靠才看得到整支
    if (this.riding && (s.phase === 'ended' || !P.enabled)) this.#dismount();
    if (this.thrust && !this.#holding()) this.thrust = false;
    const fwd = v3.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)).clone();
    if (this.riding) this.#ride(dt, fwd);
    else if (this.thrust) this.#standSpray(dt, fwd);
    if (this.hiss && !this.thrust) { this.hiss.stop?.(0.12); this.hiss = null; }
    if (this.thrust && !this.hiss) this.hiss = s.audio.loop?.('spray_hiss', { volume: 0.7 });
    this.#tickFoam(dt);
    for (const [p, cd] of this.hitCd) { if (cd <= dt) this.hitCd.delete(p); else this.hitCd.set(p, cd - dt); }
  }

  #ride(dt, fwd) {
    const s = this.s, P = s.player, v = this.vel, p = this.pos;
    const k = P.keys;
    P.guideT = 0; P.autoHeld = false; // 坐在椅子上的時候不要自動轉頭帶路（手機）
    if (k[' '] && !this.spaceWas) { this.#dismount(); return; }
    this.spaceWas = !!k[' '];
    // 推進：往看的方向；沒噴的時候可以用腳滑（WASD／搖桿）
    if (this.thrust) { v.addScaledVector(fwd, 11 * dt); this.#startRun(); }
    else {
      let mx = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0) + P.stick.x, mz = (k.s || k.arrowdown ? 1 : 0) - (k.w || k.arrowup ? 1 : 0) + P.stick.y;
      const len = Math.hypot(mx, mz);
      if (len > 0.1 && v.length() < 1.7) {
        mx /= Math.max(1, len); mz /= Math.max(1, len);
        const sn = Math.sin(P.yaw), cs = Math.cos(P.yaw);
        v.x += (mx * cs + mz * sn) * 5 * dt; v.z += (mz * cs - mx * sn) * 5 * dt;
      }
    }
    // 輪子：順著滑得遠，橫著滑很快就停（甩尾一下會回正）
    const along = v.dot(fwd), lat = v.clone().addScaledVector(fwd, -along);
    v.addScaledVector(lat, -Math.min(1, 2.2 * dt));
    v.multiplyScalar(Math.exp(-(this.thrust ? 0.55 : 0.9) * dt));
    let sp = v.length();
    if (sp > 10.5) { v.multiplyScalar(10.5 / sp); sp = 10.5; }
    if (!this.thrust && sp < 0.12) { v.set(0, 0, 0); sp = 0; }
    // 員工通道很窄：往那邊衝的時候幫忙對準
    const toLobby = p.z > STAFF_PASS.maxZ - 0.2 && p.z < 1.9 && p.x > 6.6 && v.z < -0.5, toBack = p.z < STAFF_PASS.minZ + 0.2 && p.z > -2.4 && p.x > 7.0 && v.z > 0.5;
    if (toLobby || toBack) v.x += (PASS_X - p.x) * 7 * dt;
    if (p.z < STAFF_PASS.maxZ && p.z > STAFF_PASS.minZ && p.x > 8.1) { v.x = (PASS_X - p.x) * 5; }
    this.#brakeForFragile(dt);
    const hit = this.#move(dt);
    if (hit > 1.2) this.#crash(hit);
    if (sp > 1.2) this.#hitPeople(sp);
    if (this.run) this.#tickRun(dt, sp);
    // 人和鏡頭跟著椅子
    P.pos.set(p.x, 0, p.z);
    this.yaw = P.yaw;
    this.chair.position.copy(p); this.chair.rotation.y = this.yaw;
    const cam = s.camera;
    cam.position.set(p.x, SEAT_EYE + (sp > 0.5 ? Math.sin(performance.now() * 0.045) * 0.004 * Math.min(3, sp) : 0), p.z);
    if (P.shakeT > 0) { const a = P.shakeAmp * Math.min(1, P.shakeT * 4); cam.position.x += (Math.random() - 0.5) * a; cam.position.y += (Math.random() - 0.5) * a; }
    this.lean = (this.lean ?? 0) + (clamp(-lat.dot(v3.set(fwd.z, 0, -fwd.x)) * 0.02, -0.12, 0.12) - (this.lean ?? 0)) * Math.min(1, dt * 6); cam.rotation.z = this.lean; // 甩尾的時候人會歪
    cam.userData.fovOverride = (innerWidth < innerHeight ? 78 : 70) + Math.min(20, sp * 2.1);
    // 輪子聲
    this.rollT = (this.rollT ?? 0) - dt;
    if (sp > 0.8 && this.rollT <= 0) { s.audio.play('chair_roll', { volume: clamp(sp / 8, 0.25, 0.9), rate: clamp(0.8 + sp / 9, 0.8, 1.7) }); this.rollT = 0.55; }
    if (this.thrust) {
      // 泡沫往後噴
      this.puffT += dt;
      while (this.puffT > 0.016) {
        this.puffT -= 0.016;
        this.#emit(v3.set(p.x - fwd.x * 0.35 + fwd.z * 0.22, 0.85, p.z - fwd.z * 0.35 - fwd.x * 0.22), fwd, -rnd(3.5, 6.5), 0.55);
      }
    }
    if (this.tip) this.tip.textContent = this.#holding() ? '按住 E／左鍵 噴　·　空白鍵 下車' : 'WASD 用腳滑　·　E／空白鍵 下車　（拿滅火器坐上來可以噴）';
    if (this.bGo) this.bGo.style.display = this.#holding() ? '' : 'none';
  }

  // 走位：出界、撞家具都滑開。回傳撞上去的速度（沒撞到是 0）。噴得很快時一格切成好幾小步，不會一步跨進櫃子裡
  #move(dt) {
    const n = Math.max(1, Math.ceil(this.vel.length() * dt / 0.1)); let hit = 0;
    for (let i = 0; i < n; i++) hit = Math.max(hit, this.#slide(dt / n));
    return hit;
  }
  #slide(dt) {
    const p = this.pos, v = this.vel, x0 = p.x, z0 = p.z, l = v.length() || 1;
    let nx = p.x + v.x * dt, nz = p.z + v.z * dt, n = null;
    if (!inside(nx, nz)) {
      if (inside(nx, p.z)) { nz = p.z; n = [0, -Math.sign(v.z)]; } else if (inside(p.x, nz)) { nx = p.x; n = [-Math.sign(v.x), 0]; } else { nx = p.x; nz = p.z; n = [-v.x / l, -v.z / l]; }
    }
    for (const c of this.s.branch.colliders) {
      const cx = clamp(nx, c.minX, c.maxX), cz = clamp(nz, c.minZ, c.maxZ), dx = nx - cx, dz = nz - cz, d = Math.hypot(dx, dz);
      if (d >= R) continue;
      if (d < 1e-4) { nx = x0; nz = z0; n = [-v.x / l, -v.z / l]; continue; }
      nx = cx + (dx / d) * R; nz = cz + (dz / d) * R; n = [dx / d, dz / d];
    }
    if (!inside(nx, nz) && inside(x0, z0)) { nx = x0; nz = z0; n = [-v.x / l, -v.z / l]; } // 被家具推到牆外：留在原地彈開
    p.x = nx; p.z = nz;
    if (!n) return 0;
    const vn = v.x * n[0] + v.z * n[1];
    if (vn >= 0) return 0;
    v.x -= 1.3 * vn * n[0]; v.z -= 1.3 * vn * n[1];
    this.lastN = n;
    return -vn;
  }

  #crash(speed) {
    const s = this.s, m = s.react.mayhem, p = this.pos, n = this.lastN;
    const at = new THREE.Vector3(p.x - n[0] * R, 0.5, p.z - n[1] * R), dir = new THREE.Vector3(-n[0], 0, -n[1]);
    s.player.shake(0.3, clamp(speed * 0.012, 0.02, 0.09));
    s.audio.play(speed > 4 ? 'hit_hard' : 'hit_soft', { at, volume: clamp(speed / 6, 0.4, 1) });
    if (speed > 2) { m.breakables?.pushAt(at, dir, 0.75, clamp(speed / 3, 0.8, 2.6)); m.puff?.(at.setY(0.1), 5); }
    if (this.run) this.run.crashes++;
  }

  #people() {
    const s = this.s, r = s.react, out = [];
    for (const c of s.crowd.list) {
      if (c.state === 'outside' || c.pos.z < -14.2) continue;
      out.push({ person: c.person, pos: c.pos, fragile: r.mayhem.weapons?.after.protects({ kind: 'customer', customer: c, person: c.person }) ?? (!!c.event?.protected || r.isFragileCust(c)), c }); // 跟武器用同一個「碰不得」
    }
    for (const p of [s.guard, s.coworker, s.bossAway ? null : s.boss, ...s.police.officers, ...this.a.actors]) if (p) out.push({ person: p, pos: p.group.position, fragile: false });
    if (s.errand?.npc) out.push({ person: s.errand.npc.person, pos: s.errand.npc.person.group.position, fragile: true });
    return out;
  }

  // 前面是阿嬤、長輩、被騙的人：椅子自己煞住
  #brakeForFragile(dt) {
    const v = this.vel, sp = v.length(); if (sp < 0.6) return;
    for (const o of this.#people()) {
      if (!o.fragile) continue;
      const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 2.4 || (dx * v.x + dz * v.z) / (d * sp) < 0.6) continue;
      v.multiplyScalar(Math.exp(-9 * dt));
      if (d < 0.95) { v.set(0, 0, 0); if (!this.braked) { this.braked = true; this.s.audio.play('chair_creak', { volume: 0.9, rate: 1.5 }); } }
      return;
    }
    this.braked = false;
  }

  #hitPeople(sp) {
    const s = this.s, m = s.react.mayhem, v = this.vel;
    for (const o of this.#people()) {
      if (o.fragile || this.hitCd.has(o.person)) continue;
      const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > (o.c?.sit > 0.5 ? 0.98 : 0.68) || dx * v.x + dz * v.z < 0) continue; // 坐著的人在椅子裡面一點：撞到排椅就算撞到他
      this.hitCd.set(o.person, 1.6);
      const power = clamp(sp / 4.2, 0.45, 2.2), dir = new THREE.Vector3(v.x, 0, v.z).normalize();
      m.bodies?.react(o.person, { zone: Math.random() < 0.4 ? 'legs' : 'body', power, dir, by: { obj: 'chair' } });
      s.audio.play('thud_body', { at: o.pos, volume: clamp(sp / 6, 0.5, 1) });
      s.player.shake(0.25, 0.05);
      v.multiplyScalar(0.72);
      if (this.run) this.run.people++;
    }
  }

  // ---------- 一趟：滑多遠、撞倒什麼；從後場出發的另外計時 ----------
  #downPosts() { return this.s.react.mayhem.breakables?.posts?.filter((x) => x.state !== 'up').length ?? 0; }
  #startRun() {
    if (this.run) return;
    this.run = { dist: 0, people: 0, crashes: 0, posts0: this.#downPosts(), idle: 0, t: 0, timed: this.pos.z > STAFF_PASS.minZ, done: false, last: this.pos.clone() };
    if (this.run.timed && !this.saidStart) { this.saidStart = true; this.a.say('peipei', 'rocket.start', { urgent: false }); this.s.coworker.lookAt?.(this.s.camera.position); }
  }
  #tickRun(dt, sp) {
    const r = this.run;
    r.t += dt; r.dist += this.pos.distanceTo(r.last); r.last.copy(this.pos);
    if (r.timed && !r.done && this.pos.z < -12.3) { r.done = true; this.#finish(r.t); }
    r.idle = sp < 0.4 && !this.thrust ? r.idle + dt : 0;
    if (r.idle > 1.3) this.#endRun(true);
  }
  #finish(sec) {
    const s = this.s, a = this.a;
    const record = !this.best || sec < this.best;
    if (record) { this.best = sec; try { localStorage.setItem(KEY, sec.toFixed(1)); } catch { /* 無痕模式 */ } this.#drawPaper(); }
    s.hud.toast(`後場到大門 ${sec.toFixed(1)} 秒${record ? '（新紀錄）' : `　最快 ${this.best.toFixed(1)} 秒`}`);
    s.audio.play(record ? 'sting_tada' : 'rimshot', { volume: 0.8 });
    a.say('peipei', record ? 'rocket.fast' : sec < 14 ? 'rocket.ok' : 'rocket.slow');
    if (!s.react.guardBusy) a.say('guard', 'rocket.guard', { delay: 2.4, urgent: false });
    this.finished = sec;
  }
  #endRun(stopped) {
    const r = this.run; if (!r) return;
    this.run = null; this.saidStart = false;
    const s = this.s, a = this.a;
    const posts = Math.max(0, this.#downPosts() - r.posts0);
    if (r.timed && !r.done && r.dist > 6 && stopped) a.say('peipei', 'rocket.fail', { urgent: false });
    if (r.dist < 5 || this.logs >= 4) return;
    this.logs++;
    const bits = [posts && `撞倒紅龍柱 ${posts} 支`, r.people && `撞及來賓及同仁 ${r.people} 人`].filter(Boolean);
    a.log('rocket', `行員乘辦公椅以滅火器推進，於營業廳滑行約 ${Math.round(r.dist)} 公尺${r.done ? `，自後場抵達大門歷時 ${this.finished.toFixed(1)} 秒` : ''}${bits.length ? '，' + bits.join('、') : ''}`, { boss: r.people || posts ? 2 : 1 });
    if (r.people && !s.bossAway) a.say('boss', 'rocket.boss', { delay: 1.5, urgent: false });
  }

  // ---------- 站著噴 ----------
  #standSpray(dt, fwd) {
    const s = this.s, P = s.player, cam = s.camera, m = s.react.mayhem;
    const dir = P.forward(new THREE.Vector3());
    const from = cam.position.clone().addScaledVector(dir, 0.45).add(v3.set(fwd.z * -0.2, -0.28, fwd.x * 0.2));
    this.puffT += dt;
    while (this.puffT > 0.02) { this.puffT -= 0.02; this.#emit(from, dir, rnd(5, 8), 0.5); }
    this.spray = { from, dir, fwd };
    this.pushT -= dt;
    if (this.pushT > 0) return;
    this.pushT = 0.18;
    // 吹得到的範圍：前面 3.2 公尺
    for (const d of [1.1, 2.2]) m.breakables?.pushAt(v3.set(cam.position.x + fwd.x * d, 0, cam.position.z + fwd.z * d).clone(), fwd, 0.7, 0.7);
    for (const o of this.#people()) {
      if (o.fragile || this.hitCd.has(o.person)) continue;
      const dx = o.pos.x - cam.position.x, dz = o.pos.z - cam.position.z, d = Math.hypot(dx, dz);
      if (d > 3.2 || d < 0.2 || (dx * fwd.x + dz * fwd.z) / d < 0.86) continue;
      this.hitCd.set(o.person, 1.4);
      m.bodies?.react(o.person, { zone: 'head', power: 0.5, dir: fwd, by: { obj: 'extinguisher' } });
      s.react.daily?.sprayed(o.c); // 被噴的人會不會翻臉，daily.js 決定
    }
  }
  // 別的事件問：現在有沒有在噴、噴哪裡（零錢）
  spraying() { return this.thrust ? (this.riding ? { from: this.pos, fwd: this.vel.clone().setY(0).normalize().negate(), riding: true } : this.spray) : null; }

  #emit(from, dir, speed, spread) {
    const q = this.parts[this.next]; this.next = (this.next + 1) % this.N;
    q.p.copy(from); q.v.set(dir.x * speed + rnd(-spread, spread), dir.y * Math.abs(speed) + rnd(-0.2, spread), dir.z * speed + rnd(-spread, spread)).addScaledVector(this.vel, 0.25);
    q.life = 0; q.ttl = rnd(0.7, 1.15); q.size = rnd(0.11, 0.2);
  }
  #tickFoam(dt) {
    let any = false;
    for (let i = 0; i < this.N; i++) {
      const q = this.parts[i];
      if (q.ttl <= 0) continue;
      any = true;
      q.life += dt;
      if (q.life >= q.ttl) { q.ttl = 0; m4.makeScale(0, 0, 0); this.foam.setMatrixAt(i, m4); continue; }
      q.v.multiplyScalar(Math.exp(-2.6 * dt)); q.v.y -= 0.9 * dt;
      q.p.addScaledVector(q.v, dt); if (q.p.y < 0.06) { q.p.y = 0.06; q.v.y = 0; }
      const k = q.life / q.ttl, sc = q.size * (0.35 + 1.5 * Math.min(1, k * 2.5)) * (k > 0.7 ? (1 - k) / 0.3 : 1);
      m4.compose(q.p, q4, s3.setScalar(sc)); this.foam.setMatrixAt(i, m4);
    }
    if (any || this.foamDirty) this.foam.instanceMatrix.needsUpdate = true;
    this.foamDirty = any;
  }

  // ---------- 滅火器在哪：手上、丟出去在飛、躺在地上、原位 ----------
  #tickExt() {
    const s = this.s;
    if (this.ext === 'held' && !this.#holding()) {
      const p = s.projectiles.list.filter((x) => x.kind === 'extinguisher' && !x.debris && x.life < 0.5).pop();
      if (p) { this.ext = 'thrown'; this.extP = p; } else this.#extHome();
    } else if (this.ext === 'thrown') {
      if (this.extP.dead) this.#extHome();
      else if (this.extP.resting) { this.ext = 'floor'; this.a.hit(this.extP.mesh, 'ext', '滅火器（撿起來）'); }
    } else if (this.ext === 'floor' && this.extP.dead) { this.a.unhit(this.extP.mesh); this.#extHome(); }
  }
  #extHome() { this.ext = 'home'; this.extP = null; this.extMesh.visible = true; this.a.hit(this.extMesh, 'ext', '滅火器（拿起來）'); }

  // 測試、截圖用：直接坐上去、手上有滅火器
  debugRide(x, z, yaw) {
    if (!this.#holding()) this.use('ab:ext');
    if (x !== undefined) { this.pos.set(x, 0, z); this.s.player.yaw = yaw ?? this.s.player.yaw; }
    if (!this.riding) this.#mount();
  }

  dispose() {
    if (this.riding) this.#dismount();
    this.hiss?.stop?.(0);
    this.ui.remove();
    for (const o of [this.chair, this.extMesh, this.foam]) o.traverse((x) => { x.geometry?.dispose(); x.material?.map?.dispose(); }); // 每班重做一份，舊的要丟掉
    delete this.s.camera.userData.fovOverride;
  }
}

// 拿在手上的滅火器：瓶身在手的前面、整支露出來（垂在手下面會被袖子擋住）
function buildHeld() {
  const g = buildExtinguisher();
  g.scale.setScalar(0.62);
  const w = new THREE.Group(); g.position.set(-0.03, -0.12, -0.07); g.rotation.set(0.08, 0.2, 0.06); w.add(g);
  return w;
}
