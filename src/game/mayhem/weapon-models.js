// 防身用品的模型和握著它的手。全部是程式捏的虛構款：桂圓銀行自己的「財產」，貼著財產標籤，不照任何真實廠牌。
// 座標：握把在原點、槍口朝 -Z、上面是 +Y、右邊是 +X。userData.muzzle 是槍口最前端；userData.parts 是會動的零件（滑套、護木、彈匣…）。
// 每個零件照材質合成一塊，一把槍 8～10 次繪製。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const mat = (color, rough = 0.5, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
export const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };

// 會動的零件記在 userData，但不能被 clone() 抄走：three 複製 userData 是整包轉成 JSON，記模型進去會把整把槍的頂點都轉一遍
const keep = (o, name, value) => Object.defineProperty(o.userData, name, { value, enumerable: false });

let mats = null;
const M = () => mats ??= {
  steel: mat(0x4a5058, 0.32, 0.55), dark: mat(0x1d2024, 0.6, 0.1), green: mat(0x1f7a55, 0.5), white: mat(0xf2f0e8, 0.55), brass: mat(0xd9ac3a, 0.28, 0.75),
  wood: mat(0x8f5a30, 0.5), red: mat(0xb3261c, 0.45), longan: mat(0x7a4a26, 0.7), paper: mat(0xe9dcc0, 0.85), blade: mat(0xe3c36a, 0.22, 0.7), glow: new THREE.MeshBasicMaterial({ color: 0xffd21f }),
};

// 一個會動的零件：先把形狀倒進來，done() 照材質合成
class Part {
  constructor() { this.by = new Map(); }
  add(g, m) { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); if (!this.by.has(m)) this.by.set(m, []); this.by.get(m).push(q); return this; }
  box(m, w, h, d, x = 0, y = 0, z = 0, rx = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); return this.add(g.translate(x, y, z), m); }
  // 沿槍管方向的圓柱
  tube(m, r, len, y, z, { r2 = r, x = 0, seg = 16, open = false } = {}) { return this.add(new THREE.CylinderGeometry(r, r2, len, seg, 1, open).rotateX(Math.PI / 2).translate(x, y, z), m); }
  // 左右方向的圓柱（銷釘、徽章）
  pin(m, r, w, y, z, x = 0, seg = 16) { return this.add(new THREE.CylinderGeometry(r, r, w, seg).rotateZ(Math.PI / 2).translate(x, y, z), m); }
  ball(m, r, x, y, z, seg = 12) { return this.add(new THREE.SphereGeometry(r, seg, seg * 0.7 | 0).translate(x, y, z), m); }
  // 側面輪廓 [z, y] 擠出寬度 w，邊緣倒角
  slab(m, pts, w, { bevel = 0.003, x = 0 } = {}) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: w - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 4 });
    return this.add(g.translate(0, 0, -(w / 2 - bevel)).rotateY(-Math.PI / 2).translate(x, 0, 0), m);
  }
  // 兩點之間的圓棒（手指、護弓、手臂）
  rod(m, a, b, r, seg = 8) {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), len = d.length();
    const g = new THREE.CapsuleGeometry(r, len, 3, seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
    return this.add(g, m);
  }
  line(m, pts, r, seg) { for (let i = 1; i < pts.length; i++) this.rod(m, pts[i - 1], pts[i], r, seg); return this; }
  done(name) { const g = new THREE.Group(); g.name = name ?? ''; for (const [m, list] of this.by) g.add(new THREE.Mesh(mergeGeometries(list, false), m)); return g; }
}

// 財產標籤：真的印字，貼在左側（玩家看得到的那一面）
function tag(text, w, h, x, y, z) {
  const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256 * h / w); const g = c.getContext('2d');
  g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#1f6f54'; g.fillRect(0, 0, c.width, c.height * 0.26);
  g.fillStyle = '#23262a'; g.font = `900 ${c.height * 0.52}px "PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, c.height * 0.65, 244);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })); o.position.set(x, y, z); o.rotation.y = -Math.PI / 2; return o;
}

const GRIP = [[0.05, 0.034], [-0.012, 0.034], [-0.016, 0.004], [0.006, -0.078], [0.052, -0.086], [0.041, -0.02], [0.054, 0.012]]; // 兩把槍握把一樣，手才握得住
function guard(P, m, z0) { return P.line(m, [[0, 0.016, z0], [0, -0.014, z0 + 0.004], [0, -0.021, z0 + 0.018], [0, -0.02, z0 + 0.042], [0, -0.008, z0 + 0.056]], 0.0036, 6); }

// ---------- 手槍：方頭滑套、綠色槍身，彈匣是一捲用紙包起來的 50 元硬幣 ----------
export function buildPistol() {
  const { steel, dark, green, brass, longan, paper, glow } = M(), gun = new THREE.Group(), parts = {};
  const body = new Part();
  body.slab(green, GRIP, 0.03).slab(green, [[0.05, 0.036], [-0.15, 0.036], [-0.156, 0.024], [-0.148, 0.016], [-0.02, 0.014], [0.05, 0.01]], 0.03);
  for (let i = 0; i < 4; i++) body.box(dark, 0.0312, 0.0035, 0.032, 0, -0.022 - i * 0.012, 0.026 + i * 0.003, 0.14); // 握把止滑紋
  guard(body, green, -0.07); body.tube(dark, 0.0115, 0.1, 0.057, -0.13); // 槍管（滑套退開時看得到）
  for (const x of [-0.0157, 0.0157]) body.pin(brass, 0.0105, 0.0016, -0.006, 0.026, x).pin(longan, 0.0075, 0.0022, -0.006, 0.026, x); // 桂圓徽章
  gun.add(body.done('body'));
  const slide = new Part();
  slide.slab(steel, [[0.048, 0.038], [0.048, 0.07], [0.034, 0.078], [-0.166, 0.078], [-0.18, 0.068], [-0.18, 0.038]], 0.035, { bevel: 0.004 });
  for (let i = 0; i < 5; i++) slide.box(dark, 0.0362, 0.026, 0.0028, 0, 0.057, 0.038 - i * 0.0075); // 後面拉滑套的紋
  slide.box(dark, 0.02, 0.003, 0.044, 0.009, 0.0775, -0.045).box(dark, 0.003, 0.014, 0.044, 0.0172, 0.068, -0.045); // 退殼口
  slide.tube(steel, 0.0125, 0.012, 0.057, -0.184).tube(dark, 0.0082, 0.0012, 0.057, -0.1902); // 槍口
  slide.box(dark, 0.006, 0.009, 0.008, -0.009, 0.082, 0.034).box(dark, 0.006, 0.009, 0.008, 0.009, 0.082, 0.034).box(dark, 0.005, 0.01, 0.012, 0, 0.082, -0.164).box(glow, 0.0036, 0.0036, 0.001, 0, 0.0845, -0.1575); // 照門、準星（黃點）
  parts.slide = slide.done('slide'); parts.slide.add(tag('財產 3-021', 0.075, 0.019, -0.0179, 0.057, -0.075)); gun.add(parts.slide);
  const trig = new Part(); trig.line(brass, [[0, 0.014, 0], [0, 0.002, -0.005], [0, -0.01, -0.001]], 0.0042, 6); parts.trigger = trig.done('trigger'); parts.trigger.position.set(0, 0, -0.034); gun.add(parts.trigger);
  const mag = new Part(); mag.add(new THREE.CylinderGeometry(0.0125, 0.0125, 0.088, 14).rotateX(-0.27).translate(0, -0.036, 0.026), paper).add(new THREE.CylinderGeometry(0.0131, 0.0131, 0.008, 14).rotateX(-0.27).translate(0, -0.079, 0.0385), brass).add(new THREE.CylinderGeometry(0.0131, 0.0131, 0.008, 14).rotateX(-0.27).translate(0, 0.007, 0.0135), brass).add(new THREE.CylinderGeometry(0.0128, 0.0128, 0.02, 14).rotateX(-0.27).translate(0, -0.036, 0.026), green);
  parts.mag = mag.done('mag'); gun.add(parts.mag);
  gun.userData.muzzle = new THREE.Vector3(0, 0.057, -0.191); gun.userData.port = new THREE.Vector3(0.018, 0.075, -0.045); keep(gun, 'parts', parts);
  return gun;
}

// ---------- 霰彈槍：短管、木頭護木，一次塞一顆桂圓乾，打完要拉一下護木 ----------
export function buildShotgun() {
  const { steel, dark, green, wood, brass, longan, glow } = M(), gun = new THREE.Group(), parts = {};
  const body = new Part();
  body.slab(steel, [[0.055, 0.03], [0.055, 0.062], [0.038, 0.08], [-0.13, 0.08], [-0.15, 0.07], [-0.15, 0.012], [-0.02, 0.01], [0.05, 0.016]], 0.046, { bevel: 0.005 });
  body.slab(wood, [[0.05, 0.05], [0.05, 0.016], [-0.012, 0.014], [0.006, -0.078], [0.052, -0.086], [0.056, -0.026], [0.2, -0.062], [0.214, 0.03], [0.08, 0.05]], 0.034, { bevel: 0.006 });
  body.slab(dark, [[0.2, -0.063], [0.214, 0.031], [0.226, 0.029], [0.212, -0.065]], 0.036); // 托底軟墊
  body.tube(steel, 0.0185, 0.42, 0.06, -0.35).tube(steel, 0.0225, 0.02, 0.06, -0.552).tube(dark, 0.0155, 0.0014, 0.06, -0.5622); // 槍管、喇叭口
  body.tube(steel, 0.0135, 0.32, 0.024, -0.31).tube(brass, 0.0155, 0.02, 0.024, -0.472).box(steel, 0.02, 0.04, 0.012, 0, 0.042, -0.44); // 彈倉管
  body.box(dark, 0.006, 0.006, 0.4, 0, 0.081, -0.34).ball(glow, 0.0055, 0, 0.0865, -0.545, 8); // 瞄準肋、黃銅珠
  body.box(dark, 0.0035, 0.024, 0.062, 0.0222, 0.058, -0.06).box(dark, 0.024, 0.004, 0.07, 0, 0.0105, -0.09); // 退殼口、裝填口
  guard(body, steel, -0.07); body.line(brass, [[0, 0.012, -0.034], [0, 0, -0.039], [0, -0.012, -0.035]], 0.0044, 6);
  body.box(green, 0.0476, 0.016, 0.05, 0, 0.028, 0.004); for (let i = 0; i < 3; i++) body.ball(longan, 0.0105, -0.029, 0.044, -0.012 - i * 0.026, 10); // 側邊綁三顆備用的桂圓乾
  body.box(dark, 0.004, 0.006, 0.08, -0.0265, 0.034, -0.038); gun.add(body.done('body')); gun.add(tag('財產 3-022', 0.07, 0.018, -0.0238, 0.066, -0.095));
  const pump = new Part(); pump.tube(wood, 0.0265, 0.13, 0.026, -0.27, { r2: 0.0275, seg: 18 }); for (let i = 0; i < 6; i++) pump.tube(dark, 0.0279, 0.004, 0.026, -0.222 - i * 0.019, { seg: 18 });
  parts.pump = pump.done('pump'); gun.add(parts.pump);
  gun.userData.muzzle = new THREE.Vector3(0, 0.06, -0.563); gun.userData.port = new THREE.Vector3(0.028, 0.058, -0.06); keep(gun, 'parts', parts);
  return gun;
}

// 塞進去的東西：桂圓乾一顆（左手拿著）
export function buildShell() { const { longan, brass } = M(), P = new Part(); P.ball(longan, 0.0145, 0, 0, 0, 12).rod(brass, [0, 0.012, 0], [0, 0.019, 0], 0.002, 5); return P.done('shell'); }
export function buildRoll() { const g = buildPistol().userData.parts.mag; g.removeFromParent(); return g; }

// ---------- 拆信刀：黃銅刀身、綠色琺瑯柄，尾巴嵌一枚 50 元 ----------
export function buildKnife() {
  const { blade, brass, green, dark, white } = M(), knife = new THREE.Group(), P = new Part();
  P.slab(blade, [[-0.085, -0.013], [-0.26, -0.012], [-0.33, -0.002], [-0.352, 0.008], [-0.3, 0.013], [-0.085, 0.015]], 0.0056, { bevel: 0.0024 });
  P.slab(dark, [[-0.095, -0.002], [-0.24, -0.002], [-0.25, 0.001], [-0.095, 0.004]], 0.0064, { bevel: 0.0008 }); // 血槽的位置刻的是行名線
  P.slab(brass, [[-0.088, -0.034], [-0.07, -0.03], [-0.07, 0.032], [-0.088, 0.036]], 0.016, { bevel: 0.004 });
  P.tube(green, 0.0135, 0.125, 0, -0.008, { r2: 0.0155 }); for (const z of [-0.055, -0.008, 0.04]) P.tube(brass, 0.0162, 0.005, 0, z);
  P.tube(brass, 0.0195, 0.01, 0, 0.061).tube(white, 0.014, 0.0012, 0, 0.0664); knife.add(P.done('body'));
  knife.userData.muzzle = new THREE.Vector3(0, 0.008, -0.352);
  return knife;
}

// ---------- 小皮鞭：纏皮握把，鞭子一節一節會甩 ----------
export function buildWhip() {
  const { red, brass, dark } = M(), whip = new THREE.Group(), P = new Part();
  P.tube(red, 0.0145, 0.17, 0, -0.01, { r2: 0.017 }); for (let i = 0; i < 7; i++) P.tube(dark, 0.0176, 0.0035, 0, 0.06 - i * 0.022);
  P.tube(brass, 0.0205, 0.014, 0, -0.1).ball(brass, 0.021, 0, 0, 0.08, 12); whip.add(P.done('body'));
  const lash = []; let parent = whip, z = -0.107;
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Group(), r = 0.0105 - i * 0.00115, len = 0.15; seg.position.set(0, 0, z); parent.add(seg);
    seg.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r - 0.0008, len, 7).rotateX(-Math.PI / 2).translate(0, 0, -len / 2), dark)); if (i < 6) seg.add(new THREE.Mesh(new THREE.SphereGeometry(r + 0.001, 7, 5).translate(0, 0, -len), i % 2 ? dark : red));
    lash.push(seg); parent = seg; z = -len;
  }
  keep(whip, 'lash', lash); whip.userData.muzzle = new THREE.Vector3(0, 0, -0.95);
  return whip;
}

// ---------- 手：握著的樣子，跟玩家的手同一套材質（袖子、襯衫、皮膚） ----------
function sleeve(P, k, from, dir) { // 手腕往後的襯衫袖口、西裝袖子（一路伸到鏡頭後面，看不到斷面）
  const d = new THREE.Vector3(...dir).normalize(), at = (t) => [from[0] + d.x * t, from[1] + d.y * t, from[2] + d.z * t], q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  const cyl = (m, r1, r2, a, b) => { const c = at((a + b) / 2); P.add(new THREE.CylinderGeometry(r2, r1, b - a, 16).applyQuaternion(q).translate(...c), m); };
  P.rod(k.skin, at(-0.01), at(0.06), 0.0235, 10); cyl(k.cuff, 0.036, 0.039, 0.045, 0.1); cyl(k.vest, 0.045, 0.056, 0.082, 0.75); const b = at(0.07); P.ball(k.gold, 0.005, b[0] - 0.034, b[1] + 0.012, b[2], 8);
}
// 右手握槍：虎口頂住握把後面，三指繞過前面扣住，食指伸進護弓。食指分開做，開火時會扣
export function gunHand(k) {
  const g = new THREE.Group(), P = new Part(), s = k.skin;
  P.rod(s, [0.013, 0.012, 0.052], [0.02, -0.052, 0.066], 0.021, 10).rod(s, [0.024, 0.01, 0.026], [0.026, -0.05, 0.04], 0.0165, 10).rod(s, [0.004, 0.022, 0.056], [-0.012, 0.012, 0.052], 0.014, 8); // 掌
  for (let i = 0; i < 3; i++) { const y = -0.012 - i * 0.0205, z = i * 0.0055, r = 0.0098 - i * 0.0006; P.line(s, [[0.03, y, 0.022 + z], [0.0245, y - 0.002, -0.017 + z], [-0.006, y - 0.004, -0.0245 + z], [-0.0225, y - 0.005, -0.005 + z], [-0.0225, y - 0.006, 0.01 + z]], r, 8); }
  P.line(s, [[-0.006, 0.026, 0.05], [-0.0225, 0.0275, 0.022], [-0.0225, 0.024, -0.012]], 0.0105, 8); // 拇指貼著左邊
  sleeve(P, k, [0.018, -0.012, 0.078], [0.2, -0.34, 1]); g.add(P.done('hand'));
  const F = new Part(); F.line(s, [[0, 0, 0], [-0.004, 0, -0.036], [-0.025, -0.003, -0.05]], 0.0092, 8); const index = F.done('index'); index.position.set(0.029, 0.008, 0.016); g.add(index); keep(g, 'index', index);
  return g;
}
// 右手握刀、握鞭：整個拳頭包住橫著的柄
export function fistHand(k) {
  const g = new THREE.Group(), P = new Part(), s = k.skin;
  P.rod(s, [0.02, 0.012, -0.03], [0.024, 0.01, 0.038], 0.0195, 10).rod(s, [0.004, 0.024, -0.02], [0.008, 0.024, 0.036], 0.0125, 8);
  for (let i = 0; i < 4; i++) { const z = -0.043 + i * 0.0215, r = 0.0102 - (i === 3 ? 0.0012 : 0); P.line(s, [[0.03, 0.008, z], [0.026, -0.018, z], [0.002, -0.0275, z], [-0.0215, -0.016, z], [-0.021, 0.004, z]], r, 8); }
  P.line(s, [[0.006, 0.027, 0.02], [-0.014, 0.0265, -0.006], [-0.018, 0.017, -0.034]], 0.0108, 8);
  sleeve(P, k, [0.026, 0.004, 0.056], [0.22, -0.3, 1]); g.add(P.done('hand'));
  return g;
}
// 左手：掌心朝上托著（護木、硬幣捲、桂圓乾都是這個手勢）。原點在掌心托住的東西的中心
export function cupHand(k) {
  const g = new THREE.Group(), P = new Part(), s = k.skin;
  P.rod(s, [-0.012, -0.034, -0.026], [-0.012, -0.034, 0.03], 0.0185, 10).rod(s, [0.01, -0.037, -0.026], [0.01, -0.037, 0.026], 0.0135, 8);
  for (let i = 0; i < 4; i++) { const z = -0.038 + i * 0.0215; P.line(s, [[0.006, -0.038, z], [0.028, -0.026, z], [0.0355, -0.002, z - 0.002], [0.026, 0.018, z - 0.003]], 0.0098 - (i === 0 ? 0.001 : 0), 8); }
  P.line(s, [[-0.02, -0.028, 0.026], [-0.0365, -0.008, 0.008], [-0.032, 0.014, -0.012]], 0.0105, 8);
  sleeve(P, k, [-0.014, -0.036, 0.05], [-0.42, -0.5, 1]); g.add(P.done('hand'));
  return g;
}
