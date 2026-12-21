// 可丟的東西、桌上文件、錢雨粒子。
import * as THREE from 'three';
import { textTexture, canvasTexture, FONT } from '../scene/textures.js';
import { COUNTER_TOP } from '../scene/branch.js';

const G = 9.8;
const std = (c, r = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });

// ---------- 小物件工廠 ----------
let ticketTex = null;
export function makeTicket() {
  ticketTex ??= canvasTexture(128, 192, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 192);
    g.fillStyle = '#d7141a'; g.fillRect(0, 0, 128, 30);
    g.fillStyle = '#fff'; g.font = `900 20px ${FONT}`; g.textAlign = 'center'; g.fillText('桂圓銀行', 64, 22);
    g.fillStyle = '#111'; g.font = '900 52px monospace'; g.fillText('A' + (100 + Math.floor(Math.random() * 60)), 64, 96);
    g.font = `700 16px ${FONT}`; g.fillText('前面還有 99 人', 64, 132);
    for (let x = 14; x < 114; x += 4) { g.fillRect(x, 150, (x * 7) % 3 + 1, 30); }
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.003, 0.15), new THREE.MeshStandardMaterial({ map: ticketTex, roughness: 0.7 }));
  m.castShadow = true;
  return m;
}

export function makeStampProp({ reject = false } = {}) {
  const g = new THREE.Group();
  const wood = reject ? 0xb5121b : 0x7a3b17;
  const body = reject ? 0x22252a : 0xd9c9a3;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.09, 12), std(wood, 0.45)); handle.position.y = 0.09;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), std(wood, 0.45)); knob.position.y = 0.14;
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.046, 0.048), std(body, 0.55)); base.position.y = 0.025;
  const ink = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.006, 0.044), std(0xd7141a, 0.5)); ink.position.y = 0.002;
  [handle, knob, base, ink].forEach((m) => { m.castShadow = true; g.add(m); });
  if (reject) {
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.06, 0.032),
      new THREE.MeshBasicMaterial({ map: textTexture('退件', { w: 128, h: 64, bg: '#ffd21f', fg: '#b5121b', size: 44 }) }),
    );
    tag.position.set(0, 0.028, 0.025);
    g.add(tag);
  }
  return g;
}

let passTex = null;
export function makePassbook() {
  passTex ??= textTexture('桂圓銀行\n存摺', { w: 128, h: 180, bg: '#1d6b4f', fg: '#f3e6b0', size: 26 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.14), [
    std(0x1d6b4f), std(0x1d6b4f), new THREE.MeshStandardMaterial({ map: passTex, roughness: 0.6 }), std(0x1d6b4f), std(0x1d6b4f), std(0x1d6b4f),
  ]);
  m.castShadow = true;
  return m;
}

let idTex = null, fakeIdTex = null;
export function makeIdCard({ flaw = false } = {}) {
  idTex ??= canvasTexture(256, 160, (g) => {
    g.fillStyle = '#e9f1f7'; g.fillRect(0, 0, 256, 160);
    g.fillStyle = '#7aa5c9'; g.fillRect(0, 0, 256, 28);
    g.fillStyle = '#fff'; g.font = `900 18px ${FONT}`; g.fillText('中華民國國民身分證（樣本）', 10, 20);
    g.fillStyle = '#c9b9a5'; g.fillRect(170, 40, 70, 90);
    g.fillStyle = '#333'; g.font = `700 16px ${FONT}`;
    ['姓名 王小明', '出生 民國○○年', '統一編號 A1234…'].forEach((s, i) => g.fillText(s, 12, 58 + i * 28));
  });
  fakeIdTex ??= canvasTexture(256, 160, (g) => {
    g.fillStyle = '#fff3b0'; g.fillRect(0, 0, 256, 160);
    g.fillStyle = '#1f7fd6'; g.fillRect(0, 0, 256, 38);
    g.fillStyle = '#ffd21f'; g.font = `900 22px ${FONT}`; g.fillText('好鄰居超市 買菜會員卡', 10, 27);
    g.fillStyle = '#48b84a'; g.beginPath(); g.arc(204, 92, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = `900 20px ${FONT}`; g.fillText('高麗菜', 174, 99);
    g.fillStyle = '#c4141b'; g.font = `900 18px ${FONT}`;
    ['買菜紅利：87 點', '特價排骨折 5 元', '※ 非法定身分證件'].forEach((s, i) => g.fillText(s, 10, 66 + i * 28));
  });
  const tex = flaw ? fakeIdTex : idTex;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.003, 0.054), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: flaw ? 0x553300 : 0x223344, emissiveIntensity: flaw ? 0.25 : 0.15 }));
  m.scale.set(1.9, 1, 1.9); // 實際尺寸在手機上太小，放大到看得到
  m.castShadow = true;
  return m;
}

let formTex = null, badFormTex = null;
export function makeForm({ flaw = false } = {}) {
  formTex ??= canvasTexture(256, 360, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 360);
    g.fillStyle = '#1d4a3c'; g.font = `900 22px ${FONT}`; g.fillText('取款／存款憑條', 40, 34);
    g.strokeStyle = '#9ab'; for (let y = 60; y < 330; y += 30) { g.beginPath(); g.moveTo(16, y); g.lineTo(240, y); g.stroke(); }
    g.strokeStyle = '#d7141a'; g.strokeRect(170, 270, 60, 60);
    g.fillStyle = '#d7141a'; g.font = `700 12px ${FONT}`; g.fillText('蓋章處', 182, 304);
  });
  badFormTex ??= canvasTexture(256, 360, (g) => {
    g.fillStyle = '#fff9f2'; g.fillRect(0, 0, 256, 360);
    g.fillStyle = '#1d4a3c'; g.font = `900 22px ${FONT}`; g.fillText('取款／存款憑條', 40, 34);
    g.strokeStyle = '#9ab'; for (let y = 60; y < 330; y += 30) { g.beginPath(); g.moveTo(16, y); g.lineTo(240, y); g.stroke(); }
    // 大寫金額亂塗改黑一坨
    g.fillStyle = '#222'; g.font = `900 22px ${FONT}`; g.fillText('金額：參萬零仟', 20, 114);
    g.strokeStyle = '#111'; g.lineWidth = 7;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(76, 98 + k * 6); g.lineTo(222, 118 - k * 5); g.stroke(); }
    g.fillStyle = '#d7141a'; g.font = `900 24px ${FONT}`; g.fillText('改：三百萬啦！', 36, 154);
    g.lineWidth = 3; g.strokeStyle = '#d7141a'; g.strokeRect(170, 270, 60, 60);
    g.font = `900 15px ${FONT}`; g.fillText('沒帶章簽名', 162, 305);
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.002, 0.21), new THREE.MeshStandardMaterial({ map: flaw ? badFormTex : formTex, roughness: 0.8 }));
  m.receiveShadow = true;
  return m;
}

let dmTex = null;
export function makeDmFlyer() {
  dmTex ??= canvasTexture(160, 240, (g) => {
    g.fillStyle = '#ffd21f'; g.fillRect(0, 0, 160, 240);
    g.fillStyle = '#d7141a'; g.fillRect(0, 0, 160, 56);
    g.fillStyle = '#fff'; g.font = `900 24px ${FONT}`; g.textAlign = 'center'; g.fillText('桂圓尊榮卡', 80, 36);
    g.fillStyle = '#1d4a3c'; g.font = `900 22px ${FONT}`;
    g.fillText('穩賺不賠基金', 80, 96);
    g.font = `800 16px ${FONT}`; g.fillStyle = '#222';
    g.fillText('年費 $8,800', 80, 134);
    g.fillText('手續費收滿滿', 80, 162);
    g.fillStyle = '#d7141a'; g.font = `900 18px ${FONT}`; g.fillText('拜託幫我做業績', 80, 208);
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.003, 0.16), new THREE.MeshStandardMaterial({ map: dmTex, roughness: 0.5 }));
  m.castShadow = true;
  return m;
}

let bentoLidTex = null;
export function makeBentoBox({ empty = false } = {}) {
  bentoLidTex ??= canvasTexture(160, 128, (g) => {
    g.fillStyle = '#f5e4c3'; g.fillRect(0, 0, 160, 128);
    g.strokeStyle = '#c4141b'; g.lineWidth = 6; g.strokeRect(8, 8, 144, 112);
    g.fillStyle = '#c4141b'; g.font = `900 26px ${FONT}`; g.textAlign = 'center';
    g.fillText('阿宏排骨飯', 80, 54);
    g.font = `800 16px ${FONT}`; g.fillStyle = '#5a3a1a'; g.fillText('附贈萬惡三色豆', 80, 92);
  });
  const g = new THREE.Group();
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.14), std(0xefe0c2, 0.75));
  tray.position.y = 0.018; tray.castShadow = true; g.add(tray);
  // 白飯底
  const rice = new THREE.Mesh(new THREE.BoxGeometry(0.164, 0.012, 0.124), std(empty ? 0xd8cbb2 : 0xfafaf5, 0.85));
  rice.position.y = 0.033; g.add(rice);
  if (!empty) {
    // 炸排骨＋滷蛋
    const chop = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.018, 0.068), std(0x9c531e, 0.65));
    chop.position.set(-0.02, 0.044, 0.015); chop.rotation.y = 0.15; chop.castShadow = true; g.add(chop);
    const egg = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), std(0x6e3b16, 0.55));
    egg.scale.set(1.15, 0.8, 1); egg.position.set(0.052, 0.044, 0.026); g.add(egg);
  }
  // 永遠吃不完的三色豆（紅蘿蔔、玉米、青豆）
  const beanColors = [0xe85d2a, 0xf2c922, 0x4ea832];
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.01, 0.013), std(beanColors[i % 3], 0.6));
    b.position.set(-0.055 + (i % 3) * 0.022, 0.041, -0.042 + Math.floor(i / 3) * 0.014);
    g.add(b);
  }
  // 微掀開的便當蓋
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.182, 0.004, 0.142), new THREE.MeshStandardMaterial({ map: bentoLidTex, roughness: 0.7 }));
  lid.position.set(0, 0.062, -0.055); lid.rotation.x = -0.62; lid.castShadow = true; g.add(lid);
  return g;
}

export function makeCash() {
  const g = new THREE.Group();
  const mat = std(0xd8545a, 0.7);
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.006, 0.07), mat);
    b.position.set((Math.random() - 0.5) * 0.01, i * 0.006, (Math.random() - 0.5) * 0.01);
    b.castShadow = true; g.add(b);
  }
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.034, 0.072), std(0xffffff, 0.6)); band.position.y = 0.014; g.add(band);
  return g;
}

export function makeCoin() {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.0018, 18), std(0xd9b44a, 0.25, { metalness: 0.9 }));
  m.castShadow = true;
  return m;
}

export function makeStampMark(text = '已核章') {
  const tex = canvasTexture(128, 128, (g) => {
    g.strokeStyle = '#d7141a'; g.lineWidth = 8; g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#d7141a'; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 66);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

// ---------- 丟東西 ----------
export class Projectiles {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.onHit = null; // (proj, person) => void
    this.onLand = null;
    this.targets = []; // people: {person, kind}
  }

  throw(mesh, from, dir, { speed = 11, kind = 'ticket', spin = 14 } = {}) {
    mesh.position.copy(from);
    this.scene.add(mesh);
    const v = dir.clone().normalize().multiplyScalar(speed);
    v.y += 1.2;
    const p = { mesh, v, kind, life: 0, spin: new THREE.Vector3((Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin), resting: false, hit: false };
    this.list.push(p);
    return p;
  }

  update(dt) {
    const tmp = new THREE.Vector3();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life += dt;
      if (!p.resting) {
        p.v.y -= G * dt;
        p.mesh.position.addScaledVector(p.v, dt);
        p.mesh.rotation.x += p.spin.x * dt; p.mesh.rotation.y += p.spin.y * dt; p.mesh.rotation.z += p.spin.z * dt;
        const pos = p.mesh.position;
        // 打到人
        if (!p.hit) {
          for (const t of this.targets) {
            if (!t.person.group.visible) continue;
            const g = t.person.group.position;
            const h = t.person.height ?? 1.65;
            const r = (t.person.radius ?? 0.3) + 0.06;
            if (pos.y > g.y - 0.05 && pos.y < g.y + h + 0.1 && Math.hypot(pos.x - g.x, pos.z - g.z) < r) {
              p.hit = true;
              tmp.copy(p.v).setY(0).normalize();
              this.onHit?.(p, t, tmp.clone());
              p.v.multiplyScalar(-0.25); p.v.y = 2;
              break;
            }
          }
        }
        // 櫃檯檯面
        if (pos.y < COUNTER_TOP + 0.01 && pos.y > COUNTER_TOP - 0.15 && Math.abs(pos.x) < 8.3 && pos.z > -0.5 && pos.z < 0.6 && p.v.y < 0) {
          pos.y = COUNTER_TOP + 0.01; p.v.y *= -0.3; p.v.x *= 0.6; p.v.z *= 0.6;
          if (Math.abs(p.v.y) < 0.4) this.#rest(p);
        }
        if (pos.y < 0.01) {
          pos.y = 0.01; p.v.y *= -0.3; p.v.x *= 0.5; p.v.z *= 0.5;
          if (Math.abs(p.v.y) < 0.4) this.#rest(p);
        }
      }
      if (p.life > 9) {
        this.scene.remove(p.mesh);
        this.list.splice(i, 1);
      }
    }
  }

  #rest(p) {
    p.resting = true;
    p.mesh.rotation.set(0, p.mesh.rotation.y, 0);
    this.onLand?.(p);
  }
}

// ---------- 錢雨（點鈔機超頻） ----------
export class MoneyRain {
  constructor(scene, count = 260) {
    const geo = new THREE.PlaneGeometry(0.15, 0.07);
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, vertexColors: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const colors = [0xd8545a, 0xb8865a, 0x5a8fd8]; // 百元紅、五百咖啡、千元藍
    this.parts = [];
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      this.mesh.setColorAt(i, c.setHex(colors[i % 3]));
      this.parts.push({ p: new THREE.Vector3(0, -10, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), alive: false, t: 0 });
    }
    this.mesh.count = count;
    scene.add(this.mesh);
    this.dummy = new THREE.Object3D();
    this.active = 0;
    this.emitting = 0;
    this.origin = new THREE.Vector3();
    this.next = 0;
  }

  burst(origin, seconds = 2.2) {
    this.origin.copy(origin);
    this.emitting = seconds;
  }

  update(dt) {
    if (this.emitting > 0) {
      this.emitting -= dt;
      const n = Math.ceil(dt * 140);
      for (let k = 0; k < n; k++) {
        const q = this.parts[this.next]; this.next = (this.next + 1) % this.parts.length;
        q.alive = true; q.t = 0;
        q.p.copy(this.origin);
        const a = Math.random() * Math.PI * 2;
        q.v.set(Math.cos(a) * (0.5 + Math.random() * 1.6) + 0.6, 2.2 + Math.random() * 2.4, Math.sin(a) * (0.5 + Math.random() * 1.2) - 1.6);
        q.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        q.w.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
      }
    }
    let any = false;
    this.parts.forEach((q, i) => {
      if (!q.alive) { this.dummy.position.set(0, -50, 0); this.dummy.updateMatrix(); this.mesh.setMatrixAt(i, this.dummy.matrix); return; }
      any = true;
      q.t += dt;
      if (q.p.y > 0.02) {
        q.v.y -= 3.2 * dt; // 紙鈔飄：重力小、阻力大
        q.v.multiplyScalar(1 - dt * 1.4);
        q.v.x += Math.sin(q.t * 5 + i) * dt * 1.5;
        q.p.addScaledVector(q.v, dt);
        if (q.p.y > 3.35) { q.p.y = 3.35; q.v.y = -Math.abs(q.v.y) * 0.3; }
        q.r.x += q.w.x * dt; q.r.y += q.w.y * dt; q.r.z += q.w.z * dt;
      } else { q.p.y = 0.01; q.r.x = -Math.PI / 2; q.r.y = 0; }
      if (q.t > 14) q.alive = false;
      this.dummy.position.copy(q.p); this.dummy.rotation.copy(q.r); this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    if (any || this.emitting > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
