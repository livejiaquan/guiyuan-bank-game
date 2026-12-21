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
  idTex ??= canvasTexture(320, 200, (g, w, h) => {
    // 身分證防偽粉藍綠漸層底紋
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#dceaf5'); grad.addColorStop(0.5, '#f2efe4'); grad.addColorStop(1, '#d9ece5');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,140,175,0.18)'; g.lineWidth = 1;
    for (let y = 38; y < h; y += 8) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y - 6, w * 0.7, y + 6, w, y); g.stroke(); }
    g.fillStyle = '#2d5d88'; g.fillRect(0, 0, w, 36);
    g.fillStyle = '#fff'; g.font = `900 20px ${FONT}`; g.fillText('中華民國國民身分證', 14, 25);
    // 相片框與人像剪影
    g.fillStyle = '#fff'; g.fillRect(212, 46, 90, 118);
    g.strokeStyle = '#7c9ab5'; g.lineWidth = 2; g.strokeRect(212, 46, 90, 118);
    g.fillStyle = '#d8b496'; g.beginPath(); g.arc(257, 86, 20, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#334155'; g.beginPath(); g.arc(257, 79, 21, Math.PI, 0); g.fill();
    g.fillStyle = '#2b547e'; g.beginPath(); g.arc(257, 146, 32, Math.PI, 0); g.fill();
    g.fillStyle = '#1a2530'; g.font = `900 19px ${FONT}`;
    g.fillText('姓名  林大明', 16, 70);
    g.font = `700 15px ${FONT}`; g.fillStyle = '#334';
    g.fillText('出生  民國 75 年 08 月 15 日', 16, 102);
    g.fillText('發證  108.05.20 (北市換發)', 16, 130);
    g.fillStyle = '#b51419'; g.font = '900 18px monospace';
    g.fillText('A123456789', 16, 166);
    g.strokeStyle = '#5c7c99'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  });
  fakeIdTex ??= canvasTexture(320, 200, (g, w, h) => {
    g.fillStyle = '#fff0a6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1464b8'; g.fillRect(0, 0, w, 46);
    g.fillStyle = '#ffd21f'; g.font = `900 24px ${FONT}`; g.fillText('好鄰居超市 買菜會員卡', 14, 32);
    g.fillStyle = '#3da342'; g.beginPath(); g.arc(252, 112, 40, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = `900 22px ${FONT}`; g.fillText('高麗菜', 219, 120);
    g.fillStyle = '#b51419'; g.font = `900 20px ${FONT}`;
    ['買菜紅利：87 點', '特價排骨折 5 元', '※ 非法定身分證件'].forEach((s, i) => g.fillText(s, 14, 84 + i * 34));
    g.strokeStyle = '#d7141a'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  });
  const tex = flaw ? fakeIdTex : idTex;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.004, 0.054), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 }));
  m.scale.set(1.9, 1, 1.9);
  m.castShadow = true;
  return m;
}

let formTex = null, badFormTex = null;
export function makeForm({ flaw = false } = {}) {
  formTex ??= canvasTexture(320, 440, (g, w, h) => {
    g.fillStyle = '#fcfbf7'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#164536'; g.fillRect(0, 0, w, 48);
    g.fillStyle = '#fff'; g.font = `900 24px ${FONT}`; g.fillText('桂圓銀行 取款／匯款憑條', 22, 32);
    // 銀行帳號分格框
    g.strokeStyle = '#4f7a6b'; g.lineWidth = 2;
    g.strokeRect(16, 62, w - 32, 270);
    for (let y = 108; y <= 292; y += 46) { g.beginPath(); g.moveTo(16, y); g.lineTo(w - 16, y); g.stroke(); }
    g.fillStyle = '#1d4a3c'; g.font = `800 16px ${FONT}`;
    g.fillText('帳號  021 - 50 - 884920 - 7', 26, 91);
    g.fillText('戶名  林大明', 26, 137);
    g.fillText('新臺幣  伍萬圓整', 26, 183);
    g.fillText('用途  日常家用支出', 26, 229);
    // 紅色原留印鑑核章欄
    g.strokeStyle = '#d7141a'; g.lineWidth = 3; g.strokeRect(204, 344, 96, 78);
    g.fillStyle = '#d7141a'; g.font = `900 16px ${FONT}`; g.fillText('櫃員核章處', 212, 388);
    // 左下條碼
    g.fillStyle = '#222';
    for (let x = 22; x < 176; x += 5) g.fillRect(x, 362, (x % 3) + 2, 42);
  });
  badFormTex ??= canvasTexture(320, 440, (g, w, h) => {
    g.fillStyle = '#fff7ee'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8f161c'; g.fillRect(0, 0, w, 48);
    g.fillStyle = '#fff'; g.font = `900 24px ${FONT}`; g.fillText('桂圓銀行 取款憑條（塗改）', 18, 32);
    g.strokeStyle = '#4f7a6b'; g.lineWidth = 2; g.strokeRect(16, 62, w - 32, 270);
    g.fillStyle = '#222'; g.font = `900 24px ${FONT}`; g.fillText('金額：參萬零仟', 26, 135);
    g.strokeStyle = '#111'; g.lineWidth = 9;
    for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(88, 114 + k * 7); g.lineTo(286, 138 - k * 5); g.stroke(); }
    g.fillStyle = '#d7141a'; g.font = `900 30px ${FONT}`; g.fillText('改：三百萬啦！', 34, 195);
    g.lineWidth = 3; g.strokeStyle = '#d7141a'; g.strokeRect(204, 344, 96, 78);
    g.font = `900 17px ${FONT}`; g.fillText('沒帶章隨便簽', 202, 388);
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.003, 0.22), new THREE.MeshStandardMaterial({ map: flaw ? badFormTex : formTex, roughness: 0.78 }));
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

let billTex = null;
export function makeCash() {
  billTex ??= canvasTexture(256, 120, (g, w, h) => {
    // 台灣藍色千元小朋友鈔票質感
    g.fillStyle = '#c8dff0'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#366899'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.strokeStyle = 'rgba(54,104,153,0.35)'; g.lineWidth = 2; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#25527e'; g.font = `900 18px ${FONT}`; g.fillText('中華民國', 22, 34);
    g.font = '900 32px monospace'; g.fillText('1000', 20, 94);
    g.fillText('1000', 166, 42);
    g.fillStyle = 'rgba(45,95,145,0.28)'; g.beginPath(); g.arc(134, 64, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9aa8b8'; g.fillRect(114, 8, 8, h - 16); // 防偽金屬線
  });
  const g = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({ map: billTex, roughness: 0.65 });
  const sideMat = std(0x88adc8, 0.75);
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.0055, 0.074), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    b.position.set((Math.random() - 0.5) * 0.006, i * 0.0056, (Math.random() - 0.5) * 0.006);
    b.castShadow = true; g.add(b);
  }
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.038, 0.077), std(0xfaf6eb, 0.55)); band.position.y = 0.017; g.add(band);
  const seal = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.002, 0.018), std(0xd7141a, 0.5)); seal.position.y = 0.0365; g.add(seal);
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
