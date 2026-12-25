// 對手戲用的道具：手上拿的、送的、掉出來的、貼的。每樣都是幾塊簡單的形狀，材質共用，跟著對手戲延後載入。
// make(name) 回一個 Group：原點在手握的地方，+y 朝上，+z 朝拿的人的前方。GEAR[name].name 是撿起來時顯示的名字。
import * as THREE from 'three';
import * as Props from '../game/props.js';
import { OBJ, OBJ_NAME } from '../game/reaction-tables.js';
import { KINDS } from '../game/mayhem/kinds.js';

const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const mats = new Map(), geos = new Map();
const std = (color, rough = 0.6, metal = 0) => { const k = `${color}/${rough}/${metal}`; if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })); return mats.get(k); };
const once = (k, f) => { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); };
const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
const box = (w, h, d) => once(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (a, b, h, n = 14) => once(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
const ball = (r) => once(`s${r}`, () => new THREE.SphereGeometry(r, 14, 10));
const grp = (f) => () => { const g = new THREE.Group(); f(g); return g; };
// 寫字的面
const inks = new Map();
export function ink(key, w, h, paint) {
  if (!inks.has(key)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle'; paint(g, w, h, (s, x, y, size, color) => { g.font = `900 ${size}px ${FONT}`; g.fillStyle = color; g.fillText(s, x, y); });
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    inks.set(key, new THREE.MeshStandardMaterial({ map, roughness: 0.8, side: THREE.DoubleSide }));
  }
  return inks.get(key);
}
const plane = (w, h) => once(`p${w},${h}`, () => new THREE.PlaneGeometry(w, h));
const label = (g, key, w, h, paint, x, y, z, rx = 0) => add(g, plane(w, h), ink(key, Math.round(w * 1600), Math.round(h * 1600), paint), x, y, z, rx);

// 單張玩具鈔（只有桂圓和「玩具鈔」，沒有真鈔圖樣），稍微捲一點才像紙
const billGeo = () => once('bill', () => { const g = new THREE.PlaneGeometry(0.155, 0.072, 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.011 * Math.cos(p.getX(i) * 24)); g.rotateX(-Math.PI / 2); g.computeVertexNormals(); return g; });
const billInk = (n = 1000) => ink('bill' + n, 256, 120, (g, w, h, T) => {
  const [a, b] = n === 100 ? ['#f0c9c4', '#a8322f'] : ['#cfe3f1', '#25527e'];
  g.fillStyle = a; g.fillRect(0, 0, w, h); g.strokeStyle = b; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
  T(String(n), 72, 58, 44, b); T('桂圓銀行 玩具鈔', 128, 100, 17, b);
  g.fillStyle = '#a9713c'; g.beginPath(); g.arc(190, 52, 28, 0, 7); g.fill(); g.fillStyle = '#fff8e6'; g.beginPath(); g.arc(184, 46, 9, 0, 7); g.fill();
});
const paper = (text, sub = '', bg = '#fffdf3', fg = '#c0261f') => (g, w, h, T) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(9, 9, w - 18, h - 18); T(text, w / 2, h * 0.36, Math.min(76, w * 0.9 / text.length), fg); g.fillStyle = '#8a8a86'; for (let i = 0; i < 3; i++) g.fillRect(w * 0.16, h * (0.6 + i * 0.09), w * (0.68 - i * 0.12), 5); if (sub) T(sub, w / 2, h * 0.9, 22, '#555'); };
const PAPERS = {
  fine: ['罰單', '台灣價值糾察隊'], form: ['入會申請書', '名字已代填'], ticket135: ['A135', '', '#fff', '#111'], receipt: ['收據', '精神損失', '#fff', '#2c3e50'], letter: ['履歷', '', '#ffd3e2', '#b03a6b'],
  slip: ['刷卡單', '', '#fff', '#1d4f8a'], script: ['小抄', '', '#fffbe0', '#333'], paper: ['申請書', '', '#fff', '#444'], photo: ['法拉利', '老師的', '#dff0ff', '#c0261f'], menu: ['價目表', '', '#fff6d8', '#a33'],
  quiz: ['風險問卷', '第一題', '#fff', '#1f5d46'], dmred: ['訂正', '錯 7 個字', '#fff', '#d0211c'], grade: ['甲上', '', '#fffbe8', '#d0211c'], claim: ['客訴單', '額頭', '#ffe9e6', '#a3231c'], iou: ['借據', '借 200 爸爸', '#fff7c9', '#444'],
  list: ['準備這些', '一趟就好', '#fff', '#1f5d46'], notice: ['定存到期通知', '（字很小）', '#fff', '#2c5a48'], bigword: ['錢還在', '沒事', '#fffbe8', '#1f5d46'],
};
const charm = (g, w, h, T) => { g.fillStyle = '#ffd84a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c0261f'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); [...'退奧客'].forEach((c, i) => T(c, w / 2, h * (0.22 + i * 0.27), w * 0.52, '#c0261f')); };

const gift = (lid, band, text) => grp((g) => {
  add(g, box(0.32, 0.11, 0.22), std(lid, 0.5), 0, 0.055); add(g, box(0.326, 0.03, 0.226), std(lid, 0.4), 0, 0.105);
  add(g, box(0.045, 0.124, 0.23), std(band, 0.4), 0.09, 0.061); add(g, box(0.33, 0.124, 0.035), std(band, 0.4), 0, 0.06, 0.05);
  for (const s of [-1, 1]) add(g, ball(0.03), std(band, 0.4), 0.09 + s * 0.032, 0.135, 0.05).scale.set(1.2, 0.6, 0.7);
  label(g, 'gift' + text, 0.13, 0.09, (c, w, h, T) => { c.fillStyle = '#fff6de'; c.fillRect(0, 0, w, h); T(text, w / 2, h * 0.52, Math.min(70, w * 0.86 / text.length), '#8a2a1c'); }, -0.055, 0.1215, -0.025, -Math.PI / 2);
  label(g, 'gift' + text, 0.13, 0.075, null, -0.055, 0.05, 0.1115);
});

export const GEAR = {
  // ---- 拿在手上的 ----
  whistle: { name: '哨子', on: 'head', at: [0, -0.075, 0.125], ry: Math.PI, hit: 'click', make: grp((g) => { add(g, cyl(0.02, 0.02, 0.022), std(0xffb21a, 0.35), 0, 0, 0, 0, 0, Math.PI / 2); add(g, box(0.018, 0.014, 0.045), std(0xffb21a, 0.35), 0, 0.012, 0.026); add(g, box(0.02, 0.006, 0.01), std(0x333333), 0, 0.021, 0.004); add(g, once('loop', () => new THREE.TorusGeometry(0.05, 0.004, 5, 18)), std(0xc0261f), 0, -0.05, -0.02, 0, Math.PI / 2); g.scale.setScalar(1.5); }) },
  clipboard: { name: '板夾', kind: 'clipboard', hit: 'wood', left: true, make: grp((g) => { add(g, box(0.21, 0.29, 0.008), std(0x7a5230, 0.7), 0, 0.09); add(g, box(0.09, 0.03, 0.016), std(0xb9bec4, 0.3, 0.8), 0, 0.225, 0.006); label(g, 'pfine', 0.18, 0.24, paper(...PAPERS.fine), 0, 0.075, 0.0055); label(g, 'pfine', 0.18, 0.24, null, 0, 0.075, -0.0055).rotation.y = Math.PI; }) },
  selfie: { name: '自拍棒', on: 'torso', at: [-0.21, 0.04, 0.17], tilt: -1.3, hit: 'plastic', make: grp((g) => { add(g, cyl(0.013, 0.013, 0.13), std(0x222226), 0, 0, 0.02, Math.PI / 2); add(g, cyl(0.006, 0.006, 0.5), std(0xc9ced3, 0.3, 0.8), 0, 0, 0.32, Math.PI / 2); const h = new THREE.Group(); h.position.set(0, 0.01, 0.58); h.rotation.x = 1.3; add(h, box(0.085, 0.165, 0.01), std(0x17181c, 0.25), 0, 0.03); add(h, box(0.076, 0.15, 0.002), std(0x86c5e8, 0.2), 0, 0.03, -0.006); add(h, once('ring', () => new THREE.TorusGeometry(0.075, 0.009, 6, 24)), new THREE.MeshBasicMaterial({ color: 0xfff7e6 }), 0, 0.03, 0.004); g.add(h); }) },
  dog: { name: '香奈兒', on: 'torso', at: [-0.07, 0.34, 0.19], ry: 0.12, left: true, live: true, make: grp((g) => {
    const w = std(0xf6efe4, 0.95), k = std(0x1c1a1a, 0.3), pink = std(0xf2a7bd, 0.6);
    add(g, ball(0.09), w, 0, 0.03, 0.03).scale.set(0.95, 0.9, 1.25);
    const h = new THREE.Group(); h.name = 'head'; h.position.set(0, 0.14, 0.13); add(h, ball(0.072), w); add(h, ball(0.034), w, 0, -0.018, 0.06); add(h, ball(0.012), k, 0, -0.008, 0.094);
    for (const s of [-1, 1]) { add(h, ball(0.04), w, s * 0.062, 0.012, -0.005).scale.set(0.6, 1.15, 0.8); add(h, ball(0.0105), k, s * 0.028, 0.015, 0.064); add(g, cyl(0.022, 0.02, 0.09), w, s * 0.05, -0.03, 0.12, 0.6); add(h, ball(0.02), pink, s * 0.016, 0.076, 0.012).scale.set(1.2, 0.8, 0.6); }
    add(h, ball(0.012), pink, 0, -0.045, 0.07).scale.set(0.8, 1.2, 0.5); g.add(h); const t = add(g, ball(0.035), w, 0, 0.09, -0.09); t.name = 'tail'; add(g, once('collar', () => new THREE.TorusGeometry(0.05, 0.009, 6, 18)), std(0xd4a93a, 0.25, 0.8), 0, 0.09, 0.105, 1.1); }) },
  idol: { name: '三太子神像', on: 'torso', at: [-0.12, 0.2, 0.2], ry: 0.15, left: true, hit: 'wood', make: grp((g) => {
    const red = std(0xc8281e, 0.5), gold = std(0xe0b03a, 0.3, 0.7), skin = std(0xf7c9a4, 0.6), k = std(0x1b1614);
    add(g, cyl(0.07, 0.08, 0.035), gold, 0, -0.02); add(g, cyl(0.035, 0.065, 0.12), red, 0, 0.055); add(g, ball(0.05), skin, 0, 0.15); for (const s of [-1, 1]) { add(g, ball(0.022), k, s * 0.045, 0.19); add(g, ball(0.006), k, s * 0.018, 0.155, 0.047); add(g, box(0.008, 0.16, 0.002), gold, s * 0.055, 0.12, -0.03, 0, 0, s * -0.35); add(g, plane(0.07, 0.05), std(s < 0 ? 0x2b8a4b : 0xf0b429), s * 0.1, 0.19, -0.03).material.side = THREE.DoubleSide; }
    add(g, once('hoop', () => new THREE.TorusGeometry(0.055, 0.007, 6, 22)), gold, 0, 0.075, 0.05); add(g, cyl(0.006, 0.012, 0.03), gold, 0, 0.21); }) },
  calc: { name: '計算機', kind: 'calculator', left: true, hit: 'plastic', make: grp((g) => { add(g, box(0.12, 0.17, 0.02), std(0x3b4046), 0, 0.05); add(g, box(0.1, 0.035, 0.004), std(0xb9d3b0, 0.3), 0, 0.108, 0.011); for (let i = 0; i < 12; i++) add(g, box(0.02, 0.016, 0.006), std(i === 3 ? 0xe0632f : 0xe9e6de), -0.036 + (i % 4) * 0.024, 0.07 - Math.floor(i / 4) * 0.03, 0.011); }) },
  leek: { name: '蔥', hit: 'soft', make: grp((g) => { for (const [x, r] of [[-0.012, -0.1], [0.004, 0.02], [0.016, 0.13]]) { add(g, cyl(0.011, 0.013, 0.17, 8), std(0xf6f7ea), x, 0.05, 0, 0, 0, -r); add(g, cyl(0.005, 0.011, 0.36, 8), std(0x3f9a3c), x + r * 0.27, 0.31, 0, 0, 0, -r); } add(g, cyl(0.028, 0.028, 0.014), std(0xd7362c), 0, 0.09); }) },
  guava: { name: '一袋芭樂', make: grp((g) => { const w = [std(0xa9c95f, 0.75), std(0x93b84d, 0.75), std(0xb9d272, 0.75)], b = new THREE.MeshStandardMaterial({ color: 0xf2f4f0, transparent: true, opacity: 0.32, roughness: 0.3, side: THREE.DoubleSide, depthWrite: false }); for (const [i, [x, y, z]] of [[-0.05, 0.05, 0], [0.052, 0.052, 0.012], [0.002, 0.125, 0.004]].entries()) { const f = add(g, ball(0.05), w[i], x, y, z); f.scale.y = 1.12; f.rotation.z = i - 1; add(g, cyl(0.004, 0.006, 0.02, 6), std(0x6b5434, 0.8), x, y + 0.062, z); } add(g, ball(0.115), b, 0, 0.09, 0).scale.set(1, 0.95, 0.72); for (const x of [-0.045, 0.045]) add(g, cyl(0.012, 0.022, 0.09, 8), b, x, 0.225, 0); }) },
  radish: { name: '白蘿蔔', hit: 'wood', make: grp((g) => { const w = std(0xf5f3ea, 0.6), l = std(0x4a9a45, 0.8); add(g, cyl(0.046, 0.05, 0.2, 16), w, 0, 0.13); add(g, cyl(0.05, 0.012, 0.13, 16), w, 0, -0.035); add(g, ball(0.046), w, 0, 0.23).scale.y = 0.5; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; add(g, ball(0.03), l, Math.sin(a) * 0.03, 0.3, Math.cos(a) * 0.03, Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35).scale.set(0.45, 2.3, 0.45); } }) },
  sprayer: { name: '酒精噴瓶', kind: 'sanitizer', hit: 'plastic', make: grp((g) => { add(g, cyl(0.03, 0.034, 0.12), std(0xd9f1fb, 0.15), 0, 0.0); add(g, cyl(0.013, 0.018, 0.035), std(0x2f7fc4), 0, 0.077); add(g, box(0.022, 0.024, 0.07), std(0x2f7fc4), 0, 0.1, 0.015); add(g, box(0.01, 0.045, 0.01), std(0x2f7fc4), 0, 0.066, 0.035, 0.4); label(g, 'alc', 0.045, 0.05, (c, w, h, T) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); T('75', w / 2, h / 2, 42, '#2f7fc4'); }, 0, 0, 0.0335); }) },
  tablet: { name: '平板', left: true, hit: 'plastic', make: grp((g) => { add(g, box(0.27, 0.19, 0.01), std(0x1b1d22, 0.3), 0, 0.07); label(g, 'tab', 0.25, 0.17, (c, w, h, T) => { c.fillStyle = '#f4f7fb'; c.fillRect(0, 0, w, h); T('99+', w / 2, h * 0.42, 110, '#e0342c'); T('則通知', w / 2, h * 0.76, 44, '#333'); }, 0, 0.07, 0.0056); }) },
  drinkcup: { name: '紙杯', kind: 'drink', hit: 'soft', make: () => Props.makeDrinkCup() },
  tea: { name: '一杯茶', hit: 'click', make: grp((g) => { add(g, cyl(0.075, 0.05, 0.012), std(0xfaf7ef, 0.3), 0, 0); add(g, cyl(0.042, 0.03, 0.06), std(0xfaf7ef, 0.3), 0, 0.036); add(g, cyl(0.037, 0.037, 0.004), std(0xa86a2a, 0.2), 0, 0.064); }) },
  candybar: { name: '棒棒糖', hit: 'click', make: grp((g) => { add(g, cyl(0.004, 0.004, 0.11, 6), std(0xffffff), 0, 0.03); add(g, ball(0.03), std(0xff5d86, 0.2), 0, 0.1); }) },
  passport: { name: '存摺', kind: 'passbook', left: true, make: () => Props.makePassbook() },
  cash: { name: '一疊鈔票', make: () => { const m = Props.makeCash({ rubber: true }), g = new THREE.Group(); m.position.y = 0.02; g.add(m); return g; } },
  cash2: { name: '兩張百元鈔', make: grp((g) => { for (const i of [-0.5, 0.5]) add(g, billGeo(), billInk(100), i * 0.05, 0.05, i * 0.004, Math.PI / 2, 0, 0).rotation.set(Math.PI / 2, i * 0.32, 0); }) },
  cash3: { name: '三張百元鈔', make: grp((g) => { for (let i = -1; i < 2; i++) add(g, billGeo(), billInk(100), i * 0.045, 0.05 - Math.abs(i) * 0.008, i * 0.004, Math.PI / 2, 0, 0).rotation.set(Math.PI / 2, i * 0.32, 0); }) },
  piggy: { name: '豬公撲滿', hit: 'plastic', make: grp((g) => {
    const p = std(0xe8475a, 0.28), d = std(0xc22f42, 0.35), k = std(0x1c1416, 0.3), y = std(0xf4c542, 0.35, 0.4);
    add(g, ball(0.1), p, 0, 0.115, 0).scale.set(1, 0.92, 1.16); add(g, ball(0.066), p, 0, 0.135, 0.095); add(g, cyl(0.03, 0.033, 0.03), d, 0, 0.125, 0.162, Math.PI / 2);
    for (const s of [-1, 1]) { add(g, ball(0.0065), k, s * 0.011, 0.127, 0.177); add(g, ball(0.0105), k, s * 0.034, 0.158, 0.147); add(g, once('ear', () => new THREE.ConeGeometry(0.026, 0.046, 10)), d, s * 0.046, 0.2, 0.082, 0.35, 0, s * -0.45); for (const z of [-0.055, 0.06]) add(g, cyl(0.022, 0.026, 0.05), d, s * 0.05, 0.024, z); }
    add(g, box(0.05, 0.004, 0.009), k, 0, 0.2075, -0.012); add(g, once('curl', () => new THREE.TorusGeometry(0.015, 0.005, 6, 14, 5)), d, 0, 0.13, -0.125, 0, Math.PI / 2);
    add(g, once('belt', () => new THREE.TorusGeometry(0.0935, 0.006, 6, 30)), y, 0, 0.112, 0.012);
    for (const s of [-1, 1]) label(g, 'fu', 0.062, 0.062, (c, w, h, T) => { c.fillStyle = '#f4c542'; c.fillRect(0, 0, w, h); T('福', w / 2, h * 0.53, w * 0.76, '#b3261e'); }, s * 0.1005, 0.118, 0.0).rotation.y = s * Math.PI / 2; }) },
  notebook: { name: '老師的筆記', left: true, hit: 'book', make: grp((g) => {
    add(g, box(0.2, 0.27, 0.05), std(0x23563f, 0.75), 0, 0.09); add(g, box(0.188, 0.258, 0.04), std(0xf4efdf, 0.9), 0.008, 0.09); [0xe5484d, 0xf4c542, 0x4aa8ff, 0x55c46a, 0xff8a3d].forEach((c, i) => add(g, box(0.02, 0.022, 0.004), std(c, 0.6), 0.108, 0.19 - i * 0.042, 0.012 - i * 0.006));
    label(g, 'note', 0.14, 0.12, (c, w, h, T) => { c.fillStyle = '#fbf7ea'; c.fillRect(0, 0, w, h); T('理財', w / 2, h * 0.34, 82, '#1b1b1b'); T('第一冊', w / 2, h * 0.76, 44, '#d0211c'); }, 0, 0.11, 0.0256); }) },
  flower: { name: '一枝花', hit: 'soft', make: grp((g) => { const s = std(0x3f8a45); add(g, cyl(0.004, 0.005, 0.26, 6), s, 0, 0.06); for (const k of [-1, 1]) add(g, ball(0.024), s, k * 0.022, 0.06 + k * 0.02, 0, 0, 0, k * 0.7).scale.set(1.2, 0.3, 0.7); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(g, ball(0.017), std(0xffc93d, 0.6), Math.sin(a) * 0.032, 0.2 + Math.cos(a) * 0.032, 0.008).scale.set(0.8, 1.1, 0.45); } add(g, ball(0.021), std(0x6b4a2f, 0.8), 0, 0.2, 0.014).scale.z = 0.6; }) },
  cactus: { name: '仙人掌', hit: 'click', make: grp((g) => { const s = std(0x4d9a57, 0.7); add(g, cyl(0.045, 0.034, 0.06), std(0xc4703f, 0.8), 0, 0.03); add(g, cyl(0.026, 0.028, 0.1, 10), s, 0, 0.105); add(g, ball(0.026), s, 0, 0.155); add(g, ball(0.017), s, 0.034, 0.12); add(g, ball(0.015), s, -0.034, 0.1); add(g, ball(0.012), std(0xff6f91), 0.006, 0.182); }) },
  // ---- 襄理奉上的（雙手捧，原點在底部中間） ----
  eggroll: { name: '蛋捲禮盒', both: true, make: gift(0xb3262d, 0xe8c25a, '蛋捲') },
  eggroll2: { name: '兩盒蛋捲', both: true, make: () => { const g = new THREE.Group(), a = GEAR.eggroll.make(), b = GEAR.eggroll.make(); b.position.y = 0.122; b.rotation.y = 0.12; g.add(a, b); return g; } },
  choco: { name: '黑巧克力', both: true, make: gift(0x3a241b, 0xd8b36a, '85%') },
  bill500: { name: '五百塊', both: true, make: grp((g) => { add(g, billGeo(), ink('bill500', 256, 120, (c, w, h, T) => { c.fillStyle = '#e2cba9'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7a4f22'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); T('500', 80, 58, 50, '#7a4f22'); T('桂圓銀行 玩具鈔', 128, 100, 17, '#7a4f22'); }), 0, 0.012).scale.setScalar(1.7); }) },
  candybox: { name: '整箱糖果', both: true, make: grp((g) => { add(g, box(0.34, 0.17, 0.24), std(0xc79a63, 0.9), 0, 0.085); label(g, 'candy', 0.2, 0.1, (c, w, h, T) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); T('糖果', w / 2, h / 2, 90, '#d6336c'); }, 0, 0.085, 0.1205); [0xff5d86, 0x4aa8ff, 0xffc93d, 0x55c46a, 0xff8a3d, 0xb77bff].forEach((c, i) => { for (let k = 0; k < 2; k++) add(g, ball(0.034), std(c, 0.3), -0.13 + i * 0.052, 0.178, k ? 0.055 : -0.055).scale.y = 0.7; }); }) },
  umbrella: { name: '雨傘', both: true, make: grp((g) => { add(g, cyl(0.012, 0.034, 0.6), std(0x2f5d8a), 0, 0.03, 0, 0, 0, Math.PI / 2); add(g, once('hook', () => new THREE.TorusGeometry(0.035, 0.008, 6, 14, Math.PI)), std(0x6b4a2f), 0.36, 0.065, 0, 0, 0, -Math.PI / 2); add(g, cyl(0.007, 0.007, 0.14), std(0x2a2a2e), 0.36, 0.03, 0, 0, 0, Math.PI / 2); }) },
  sticker: { name: '笑臉貼紙', both: true, make: grp((g) => { label(g, 'smile', 0.17, 0.17, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd21f'; c.beginPath(); c.arc(w / 2, h / 2, w * 0.42, 0, 7); c.fill(); c.fillStyle = '#222'; for (const s of [-1, 1]) { c.beginPath(); c.arc(w / 2 + s * w * 0.14, h * 0.4, w * 0.045, 0, 7); c.fill(); } c.strokeStyle = '#222'; c.lineWidth = w * 0.05; c.beginPath(); c.arc(w / 2, h * 0.52, w * 0.22, 0.3, 2.84); c.stroke(); }, 0, 0.09, 0); }) },
  terminal: { name: '刷卡機', both: true, make: grp((g) => { add(g, box(0.09, 0.05, 0.19), std(0x34383f), 0, 0.03); add(g, box(0.075, 0.004, 0.05), std(0xa8d5ba, 0.3), 0, 0.057, -0.05); for (let i = 0; i < 9; i++) add(g, box(0.017, 0.008, 0.014), std(0xe8e6df), -0.024 + (i % 3) * 0.024, 0.057, 0.0 + Math.floor(i / 3) * 0.022); add(g, box(0.055, 0.11, 0.002), std(0xffffff), 0, 0.1, -0.1, -0.3); }) },
  invoice: { name: '麥克風的發票', both: true, make: () => sheet('receipt') },
  // ---- 掉得出來的 ----
  bill: { name: '鈔票', kind: 'bill', flat: true, make: grp((g) => add(g, billGeo(), billInk(), 0, 0.012)) },
  penholder: { name: '筆筒', kind: 'penholder', make: grp((g) => { add(g, once('cup', () => new THREE.CylinderGeometry(0.043, 0.038, 0.1, 16, 1, true)), Object.assign(std(0x2a8c67, 0.5), { side: THREE.DoubleSide }), 0, 0.05); add(g, cyl(0.038, 0.038, 0.004), std(0x2a8c67, 0.5), 0, 0.002); [[0x1d3f8a, -0.016, 0.1], [0xc0261f, 0.012, -0.14], [0x222222, 0, 0.02]].forEach(([c, x, r]) => add(g, cyl(0.005, 0.005, 0.15, 6), std(c), x, 0.088, x, r, 0, -r)); }) },
  mouse: { name: '你的滑鼠', kind: 'mouse', make: grp((g) => { add(g, ball(0.05), std(0x2b2e33, 0.4), 0, 0.016).scale.set(0.62, 0.42, 1); add(g, cyl(0.007, 0.007, 0.008, 8), std(0x8d949b), 0, 0.036, 0.025, 0, 0, Math.PI / 2); add(g, once('cord', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.012, 0.05], [0.03, 0.006, 0.1], [-0.03, 0.004, 0.16], [0.05, 0.004, 0.22]].map((a) => new THREE.Vector3(...a))), 18, 0.003, 5)), std(0x1a1a1a)); }) },
  candy: { name: '糖果', kind: 'candy', make: () => { const g = new THREE.Group(), c = std([0xff5d86, 0x4aa8ff, 0xffc93d, 0x55c46a][Math.floor(Math.random() * 4)], 0.3); add(g, ball(0.017), c, 0, 0.014); for (const s of [-1, 1]) add(g, cyl(0.002, 0.012, 0.018, 6), c, s * 0.022, 0.014, 0, 0, 0, s * Math.PI / 2); return g; } },
  pen: { name: '原子筆', kind: 'pen', make: grp((g) => { add(g, cyl(0.006, 0.006, 0.14, 7), std(0x1d3f8a), 0, 0, 0, 0, 0, 0); add(g, cyl(0.007, 0.007, 0.03, 7), std(0xe8e8ea), 0, 0.055); }) },
  shoe: { name: '一隻皮鞋', kind: 'shoe', make: grp((g) => { add(g, ball(0.055), std(0x2a1a12, 0.25), 0, 0.034, 0.055).scale.set(0.8, 0.6, 1.35); add(g, box(0.075, 0.07, 0.11), std(0x2a1a12, 0.25), 0, 0.045, -0.045); add(g, box(0.088, 0.014, 0.26), std(0x120c09), 0, 0.007, 0.005); }) },
  tape: { name: '捲尺', kind: 'tape', make: grp((g) => { add(g, cyl(0.04, 0.04, 0.032, 18), std(0xf2c21c, 0.4), 0, 0.02); add(g, cyl(0.02, 0.02, 0.035), std(0x222222), 0, 0.02); add(g, box(0.17, 0.002, 0.02), std(0xffe98a), 0.11, 0.012, 0.03); }) },
  sample: { name: '試用包', kind: 'sample', flat: true, make: grp((g) => { label(g, 'smp', 0.06, 0.09, (c, w, h, T) => { c.fillStyle = '#7ad04b'; c.fillRect(0, 0, w, h); T('試用', w / 2, h * 0.4, 38, '#fff'); T('3800', w / 2, h * 0.7, 28, '#fff'); }, 0, 0.004, 0, -Math.PI / 2); }) },
  wallet: { name: '錢包', kind: 'wallet', make: grp((g) => { add(g, box(0.12, 0.022, 0.09), std(0x6b3f22, 0.7), 0, 0.011); }) },
  cookie: { name: '鳳梨酥', kind: 'candy', make: grp((g) => { add(g, box(0.055, 0.028, 0.04), std(0xe4b04e, 0.8), 0, 0.014); }) },
  card: { name: '集點卡', kind: 'card', flat: true, make: grp((g) => { label(g, 'stampcard', 0.11, 0.07, (c, w, h, T) => { c.fillStyle = '#fff4d6'; c.fillRect(0, 0, w, h); T('集點卡', w / 2, h * 0.27, 26, '#b3261e'); for (let i = 0; i < 10; i++) { c.beginPath(); c.arc(w * (0.14 + (i % 5) * 0.18), h * (0.58 + (i > 4) * 0.26), 10, 0, 7); c.fillStyle = i < 9 ? '#d8372b' : '#fff'; c.fill(); c.strokeStyle = '#b3261e'; c.lineWidth = 2; c.stroke(); } }, 0, 0.004, 0, -Math.PI / 2); }) },
  raincoat: { name: '機車雨衣', kind: 'raincoat', make: grp((g) => { const y = std(0xffd21f, 0.35); add(g, box(0.2, 0.05, 0.15), y, 0, 0.025); add(g, box(0.17, 0.04, 0.13), y, 0.01, 0.065, 0, 0, 0.15); add(g, box(0.205, 0.012, 0.03), std(0xdfe6ea, 0.2), 0, 0.052, 0.03); }) },
  hat: { name: '進香的帽子', kind: 'hat', make: grp((g) => { const r = std(0xd8261c, 0.7); add(g, ball(0.075), r, 0, 0.012).scale.y = 0.95; add(g, cyl(0.075, 0.08, 0.02), r, 0, 0.012); add(g, box(0.11, 0.008, 0.08), r, 0, 0.01, 0.095); label(g, 'xiang', 0.075, 0.045, (c, w, h, T) => { c.fillStyle = '#ffd84a'; c.fillRect(0, 0, w, h); T('進香', w / 2, h * 0.52, 44, '#a3170f'); }, 0, 0.045, 0.077); }) },
  oil: { name: '綠油精', kind: 'oil', make: grp((g) => { add(g, cyl(0.018, 0.018, 0.06), new THREE.MeshStandardMaterial({ color: 0x18a558, roughness: 0.1 }), 0, 0.03); add(g, cyl(0.011, 0.011, 0.02), std(0xf4f4f0), 0, 0.07); add(g, cyl(0.0185, 0.0185, 0.026), std(0xfff8d8), 0, 0.03); }) },
  bag: { name: '包包', make: grp((g) => { const b = std(0x2d6cb5, 0.8), d = std(0x1f4a80, 0.8); add(g, box(0.3, 0.32, 0.17), b, 0, 0.16); add(g, box(0.31, 0.03, 0.18), d, 0, 0.01); add(g, box(0.2, 0.14, 0.04), d, 0, 0.2, 0.095); for (const s of [-1, 1]) add(g, box(0.035, 0.27, 0.02), d, s * 0.09, 0.17, -0.1); add(g, ball(0.03), std(0xffd84a), 0.1, 0.3, 0.1); }) }, // 開口朝下
  beans: { name: '枸杞', kind: 'candy', make: grp((g) => { add(g, ball(0.012), std(0xd3331f, 0.4), 0, 0.01).scale.x = 1.5; }) },
  button: { name: '扣子', kind: 'button', make: grp((g) => { add(g, cyl(0.014, 0.014, 0.005), std(0xf2ead8), 0, 0.003); }) },
};
// 紙：撕的、貼的、遞的
export function sheet(name = 'paper', w = 0.17, h = 0.23) {
  const g = new THREE.Group();
  if (name === 'charm') label(g, 'charm', 0.085, 0.2, charm, 0, 0, 0); else label(g, 'p' + (PAPERS[name] ? name : 'paper'), w, h, paper(...PAPERS[name] ?? PAPERS.paper), 0, 0, 0);
  return g;
}
export const isPaper = (n) => n === 'charm' || n in PAPERS;
export function make(name) { if (isPaper(name)) return sheet(name); const g = GEAR[name]?.make(); if (!g) throw new Error(`沒有這個道具：${name}`); g.name = name; return g; }
export const known = (n) => n in GEAR || isPaper(n);
// 拿著的東西脫手會變成什麼：給一個能掉在地上的模型和種類。活的（狗）不會掉；塞在衣服裡的肚子掉出來是筆筒；不認得的就當作沒東西，不能讓遊戲停掉
export function loose(name) { if (name === 'belly') name = 'penholder'; const G = GEAR[name]; return !known(name) || G?.live ? null : { mesh: make(name), kind: G?.kind ?? name }; }

// 掉在地上可以撿、可以丟：向丟東西那一套登記（種類、名字、分量）
const K = (o) => ({ m: 0.05, r: 0.05, e: 0.25, f: 0.6, drag: 0.15, flutter: 0, roll: 0, speed: 11, up: 1.2, spin: 12, snd: 'plastic', lie: [0, 0, 0.004], ttl: 150, ...o });
const NEW = {
  bill: K({ m: 0.002, r: 0.03, e: 0.03, f: 0.95, drag: 1.7, flutter: 1.25, speed: 10, spin: 8, snd: 'paper' }),
  penholder: K({ m: 0.25, r: 0.045, e: 0.3, f: 0.4, roll: 0.6, lie: [0, Math.PI / 2, 0.04] }), mouse: K({ m: 0.1, r: 0.03, e: 0.3 }), candy: K({ m: 0.01, r: 0.017, e: 0.45, f: 0.35, roll: 0.5, snd: 'click' }),
  shoe: K({ m: 0.4, r: 0.05, snd: 'wood' }), tape: K({ m: 0.2, r: 0.03, e: 0.3 }), sample: K({ m: 0.01, r: 0.03, drag: 1, flutter: 0.5, snd: 'paper' }), wallet: K({ m: 0.15, r: 0.04, snd: 'book' }), button: K({ m: 0.003, r: 0.013, e: 0.55, f: 0.2, roll: 1, snd: 'click' }),
  whistle: K({ m: 0.03, r: 0.025, e: 0.4, snd: 'click' }), leek: K({ m: 0.12, r: 0.03, e: 0.1, snd: 'soft' }), selfie: K({ m: 0.2, r: 0.03, e: 0.3 }), idol: K({ m: 0.6, r: 0.06, e: 0.15, snd: 'wood' }),
  card: K({ m: 0.005, r: 0.02, drag: 1, flutter: 0.4, snd: 'paper' }), raincoat: K({ m: 0.2, r: 0.045, e: 0.1, snd: 'soft' }), hat: K({ m: 0.08, r: 0.045, e: 0.15, snd: 'soft' }), oil: K({ m: 0.06, r: 0.022, e: 0.35, snd: 'click' }),
};
const NAMES = { bill: '鈔票', penholder: '筆筒', mouse: '你的滑鼠', candy: '糖果', shoe: '一隻皮鞋', tape: '捲尺', sample: '試用包', wallet: '錢包', button: '扣子', whistle: '哨子', leek: '蔥', selfie: '自拍棒', idol: '三太子神像', card: '集點卡', raincoat: '機車雨衣', hat: '進香的帽子', oil: '綠油精' };
export function register(mayhem) {
  for (const k in NEW) { KINDS[k] ??= NEW[k]; OBJ_NAME[k] ??= NAMES[k]; OBJ[k] ??= NEW[k].m > 0.09 ? 'heavy' : 'light'; }
  if (mayhem) mayhem.extra = (kind) => (kind in NEW ? make(kind) : null);
}
