// 子彈的樣子：彈道、打在不同東西上的火花、碎屑、煙和彈孔。打到哪裡由 weapons.js 決定，這裡只負責讓人看得出來。
import * as THREE from 'three';
import { LOW } from '../quality.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion();
const MAX_HOLES = LOW ? 14 : 40, STREAKS = LOW ? 16 : 40;

// 每一種面：chips 碎屑顏色、n 幾片、big 多大、up 噴多快；puff 煙的顏色和大小；streak 火星幾條；hole 哪一種彈孔、多大（公尺）
const SURF = {
  hard: { chips: [0xe9e6de, 0xcfcac0, 0xb9b3a6], n: 7, big: 0.016, up: 2, puff: [0xe4dfd4, 0.55], hole: 'plaster', size: 0.13 },
  tile: { chips: [0xf3f1ec, 0xdad6cd], n: 7, big: 0.016, up: 2.4, puff: [0xd8d2c4, 0.5], hole: 'tile', size: 0.3 },
  wood: { chips: [0xd9ab70, 0xb07f48, 0x8a5a33], n: 9, big: 0.02, up: 2.6, long: 3.2, puff: [0xc9a878, 0.35], hole: 'wood', size: 0.12 },
  metal: { chips: [0xd9d9d4], n: 2, big: 0.01, up: 2, puff: [0xb9bcc0, 0.2], streak: 9, hole: 'metal', size: 0.085 },
  glass: { chips: [0xe9fbff, 0xffffff, 0xbfe6ee], n: 10, big: 0.017, up: 1.7, flat: true, puff: [0xf2fbff, 0.3], hole: 'glass', size: 0.42 },
  screen: { chips: [0x2c3138, 0xdff3f7], n: 7, big: 0.015, up: 1.7, flat: true, puff: [0x9fb4c0, 0.35], streak: 6, blue: true, hole: 'glass', size: 0.3 },
  soft: { chips: [0xf5f1e8, 0xe6dfd0], n: 6, big: 0.022, up: 1.1, puff: [0xf0ebe0, 0.5], hole: 'cloth', size: 0.075 },
};

function canvasTexture(size, fn) { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.translate(size / 2, size / 2); fn(g, size / 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const blob = (g, r, n, wob, fill) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.283, R = r * (1 + rnd(-wob, wob)); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.closePath(); g.fill(); };
const HOLES = {
  plaster: (g, r) => { blob(g, r * 0.8, 13, 0.25, 'rgba(238,234,224,.95)'); blob(g, r * 0.62, 11, 0.2, 'rgba(176,168,152,.9)'); blob(g, r * 0.3, 14, 0.12, '#17150f'); g.strokeStyle = 'rgba(70,64,54,.8)'; g.lineWidth = 1.6; for (let i = 0; i < 5; i++) { const a = rnd(0, 6.28); g.beginPath(); g.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); g.lineTo(Math.cos(a + 0.2) * r * 0.98, Math.sin(a + 0.2) * r * 0.98); g.stroke(); } },
  // 磁磚：碎一圈、裂紋往外爬。要比準星的圈圈大，顏色要比地板深，不然低頭打地板會以為沒打到
  tile: (g, r) => { g.lineCap = 'round'; g.strokeStyle = 'rgba(58,54,48,.85)'; for (let i = 0; i < 9; i++) { let a = i / 9 * 6.283 + rnd(-0.2, 0.2), x = 0, y = 0; g.lineWidth = rnd(1.2, 2.6); g.beginPath(); g.moveTo(0, 0); for (let k = 0; k < 3; k++) { a += rnd(-0.4, 0.4); x += Math.cos(a) * r * rnd(0.2, 0.32); y += Math.sin(a) * r * rnd(0.2, 0.32); g.lineTo(x, y); } g.stroke(); } blob(g, r * 0.4, 11, 0.28, 'rgba(120,112,98,.95)'); blob(g, r * 0.3, 10, 0.25, 'rgba(74,68,58,.95)'); blob(g, r * 0.15, 12, 0.15, '#12100c'); },
  wood: (g, r) => { g.fillStyle = '#e2b67c'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, R = r * rnd(0.45, 0.62) * (Math.abs(Math.cos(a)) > 0.6 ? 1.6 : 1); g.beginPath(); g.moveTo(Math.cos(a - 0.25) * r * 0.3, Math.sin(a - 0.25) * r * 0.3); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.lineTo(Math.cos(a + 0.25) * r * 0.3, Math.sin(a + 0.25) * r * 0.3); g.fill(); } blob(g, r * 0.36, 12, 0.15, '#2a180b'); },
  metal: (g, r) => { blob(g, r * 0.9, 24, 0.04, 'rgba(60,62,66,.55)'); g.strokeStyle = '#f4f6f8'; g.lineWidth = r * 0.16; g.beginPath(); g.arc(0, 0, r * 0.56, 0, 6.3); g.stroke(); g.strokeStyle = 'rgba(30,32,36,.9)'; g.lineWidth = r * 0.08; g.beginPath(); g.arc(0, 0, r * 0.68, 0.4, 3.4); g.stroke(); blob(g, r * 0.44, 18, 0.05, '#0c0d0f'); },
  cloth: (g, r) => { blob(g, r * 0.7, 18, 0.35, 'rgba(250,246,236,.9)'); blob(g, r * 0.4, 12, 0.3, '#1c1712'); },
  glass: (g, r) => {
    const rays = Array.from({ length: 13 }, (_, i) => i / 13 * 6.283 + rnd(-0.15, 0.15)); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineCap = 'round';
    for (const a of rays) { let x = 0, y = 0, b = a; g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 0); const n = rnd(3, 5.4) | 0; for (let k = 1; k <= n; k++) { b += rnd(-0.16, 0.16); x += Math.cos(b) * r / 5.4; y += Math.sin(b) * r / 5.4; g.lineTo(x, y); } g.stroke(); }
    for (const R of [0.22, 0.42, 0.63]) { g.lineWidth = 1.5; for (let i = 0; i < 13; i++) { if (Math.random() < 0.25) continue; const a = rays[i], b = rays[(i + 1) % 13]; g.beginPath(); g.moveTo(Math.cos(a) * r * R, Math.sin(a) * r * R); g.lineTo(Math.cos(b) * r * R * rnd(0.9, 1.1), Math.sin(b) * r * R * rnd(0.9, 1.1)); g.stroke(); } }
    blob(g, r * 0.15, 10, 0.2, 'rgba(255,255,255,.9)'); blob(g, r * 0.075, 10, 0.2, '#10161a');
  },
};

export class BulletFx {
  constructor(m) {
    this.m = m; const scene = m.s.scene;
    this.holes = []; this.mats = Object.fromEntries(Object.entries(HOLES).map(([k, fn]) => [k, new THREE.MeshBasicMaterial({ map: canvasTexture(k === 'glass' ? 256 : 96, fn), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })]));
    this.plane = new THREE.PlaneGeometry(1, 1);
    // 彈道：從槍口拉到打中的地方。越遠畫得越粗，畫面上看起來才一樣清楚
    const tm = () => new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }), tg = new THREE.CylinderGeometry(1, 0.35, 1, 6, 1, true).rotateX(Math.PI / 2);
    this.tracers = Array.from({ length: LOW ? 10 : 14 }, () => { const t = new THREE.Mesh(tg, tm()); t.visible = false; t.userData.t = 0; t.userData.noCollide = true; t.raycast = () => {}; t.renderOrder = 3; scene.add(t); return t; });
    // 煙
    const soft = canvasTexture(64, (g, r) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(0.5, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); });
    this.puffs = Array.from({ length: LOW ? 5 : 9 }, () => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false })); o.visible = false; o.userData.t = 1; o.renderOrder = 4; scene.add(o); return o; });
    // 金屬火星：亮的細條，一次畫完
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0055, 0.0055, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), STREAKS); this.streaks.frustumCulled = false; this.streaks.raycast = () => {}; this.streaks.userData.noCollide = true; this.live = Array.from({ length: STREAKS }, () => ({ t: 0, p: new THREE.Vector3(), v: new THREE.Vector3() })); this.next = 0; this.on = false; this.streaks.visible = false; scene.add(this.streaks);
    const c = new THREE.Color(0xffd860); for (let i = 0; i < STREAKS; i++) this.streaks.setColorAt(i, c);
  }

  // h：{ name, nx, ny, nz, at, dist, obj, again }；obj 有給＝打在會動的東西上（門、鐵門），彈孔跟著它走
  wall(h, loud) {
    const S = SURF[h.name] ?? SURF.hard, m = this.m, n = v1.set(h.nx, h.ny, h.nz).clone(), far = Math.max(1, h.dist / 5); // 遠的打大一點，不然看不出打到哪
    const k = (loud ? 1 : 0.45) * (LOW ? 0.6 : 1);
    for (let i = 0; i < Math.ceil(S.n * k); i++) {
      v2.set(n.x * rnd(0.5, 1.6) + rnd(-0.9, 0.9), n.y * rnd(0.5, 1.6) + rnd(S.flat ? -0.3 : 0.1, 1.1), n.z * rnd(0.5, 1.6) + rnd(-0.9, 0.9)).multiplyScalar(S.up);
      m.projectiles.spawn('bit', h.at, v2, { pool: 'bit', simple: true, color: S.chips[i % S.chips.length], scale: S.big * rnd(0.7, 1.5) * Math.min(1.8, far), ttl: rnd(0.45, 1) });
    }
    if (loud) { this.puff(h.at, n, S.puff[0], S.puff[1] * Math.min(2, far)); if (S.streak) this.spark(h.at, n, S.streak, S.blue ? 0x9fe0ff : 0xffd860); m.flash(h.at, Math.min(0.55, 0.12 * far + (S.streak ? 0.1 : 0))); }
    if (!h.again) this.hole(h, S, n, loud); // again：已經裂開的玻璃、飛走的小東西，不再貼一個
  }
  hole(h, S, n, loud) {
    const o = new THREE.Mesh(this.plane, this.mats[S.hole]); o.userData.noCollide = true; o.raycast = () => {}; o.userData.glass = S.hole === 'glass';
    o.position.copy(h.at).addScaledVector(n, 0.004); o.quaternion.setFromUnitVectors(Z, n); if (S.hole !== 'wood') o.rotateZ(rnd(0, 6.28)); o.scale.setScalar(S.size * (loud ? 1 : 0.6) * rnd(0.88, 1.18) * (S.hole === 'glass' ? 1 : Math.min(1.7, Math.max(1, h.dist / 3.5)))); // 霰彈一顆一顆的小一點；遠的大一點才看得到
    o.renderOrder = 2;
    this.m.s.scene.add(o); if (h.obj && !h.obj.isInstancedMesh) h.obj.attach(o);
    this.holes.push(o); if (this.holes.length > MAX_HOLES) this.holes.shift().removeFromParent(); return o;
  }
  // 這片玻璃這附近已經被打裂了嗎
  cracked(at) { for (const o of this.holes) if (o.userData.glass && o.parent && o.getWorldPosition(v1).distanceToSquared(at) < 0.2 * 0.2) return o; return null; }

  puff(at, n, color, size) { const o = this.puffs.reduce((a, b) => (b.userData.t > a.userData.t ? b : a)); o.userData.t = 0; o.userData.size = size; o.userData.v = n.clone().multiplyScalar(0.7); o.position.copy(at).addScaledVector(n, 0.05); o.material.color.set(color); o.material.rotation = rnd(0, 6.28); o.visible = true; this.#puff(o, 0); }
  #puff(o, raw) { const u = o.userData; u.t += raw / 0.5; if (u.t >= 1) { o.visible = false; return; } const k = 1 - (1 - u.t) ** 3; o.scale.setScalar(u.size * (0.35 + 0.75 * k)); o.material.opacity = 0.85 * (1 - u.t) ** 1.4; o.position.addScaledVector(u.v, raw * (1 - u.t)); o.position.y += raw * 0.12; }

  spark(at, n, count, color) {
    const c = new THREE.Color(color); this.on = this.streaks.visible = true;
    for (let i = 0; i < count; i++) { const j = this.next = (this.next + 1) % STREAKS, q = this.live[j]; q.t = rnd(0.12, 0.3); q.p.copy(at); q.v.set(n.x * rnd(0.6, 1.5) + rnd(-1, 1), n.y * rnd(0.6, 1.5) + rnd(-0.5, 1.2), n.z * rnd(0.6, 1.5) + rnd(-1, 1)).multiplyScalar(rnd(2.5, 5.5)); this.streaks.setColorAt(j, c); }
    this.streaks.instanceColor.needsUpdate = true;
  }

  tracer(from, to, w = 1) {
    const t = this.tracers.reduce((a, b) => (b.userData.t < a.userData.t ? b : a)), len = from.distanceTo(to); if (len < 0.25) return;
    t.position.copy(from).lerp(to, 0.5); t.lookAt(to); const r = (0.0035 + Math.min(20, len) * 0.0007) * w; t.scale.set(r, r, len); t.material.opacity = 0.9; t.visible = true; t.userData.t = 0.1;
  }

  update(raw) {
    for (const t of this.tracers) if (t.visible) { t.userData.t -= raw; if (t.userData.t <= 0) t.visible = false; else t.material.opacity = 0.9 * Math.min(1, t.userData.t / 0.07); }
    for (const o of this.puffs) if (o.visible) this.#puff(o, raw);
    if (!this.on) return;
    const M4 = this.M4 ??= new THREE.Matrix4(), S = this.S3 ??= new THREE.Vector3(); let any = false;
    this.live.forEach((q, i) => {
      if (q.t > 0) { q.t -= raw; q.v.y -= 9 * raw; q.p.addScaledVector(q.v, raw); any = true; }
      const sp = q.v.length(); S.set(q.t > 0 ? 1 : 0, q.t > 0 ? 1 : 0, q.t > 0 ? Math.min(0.16, sp * 0.028) : 0); M4.compose(q.p, q1.setFromUnitVectors(Z, sp > 1e-4 ? v2.copy(q.v).divideScalar(sp) : UP), S); this.streaks.setMatrixAt(i, M4);
    });
    this.streaks.instanceMatrix.needsUpdate = true; if (!any) this.on = this.streaks.visible = false;
  }
  clear(keep = false) { if (!keep) { for (const h of this.holes) h.removeFromParent(); this.holes.length = 0; } for (const t of this.tracers) t.visible = false; for (const o of this.puffs) { o.visible = false; o.userData.t = 1; } }
}
