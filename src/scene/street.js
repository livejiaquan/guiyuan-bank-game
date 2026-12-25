// 門外的街景：銀行這一側的騎樓、馬路、路邊停的機車、對街一排透天店面（騎樓、橫招直招、鐵捲門、鐵窗、水塔）。
// 店名全部是虛構的。眼前這一段貼一張圖，往兩邊延伸到路口的那幾棟貼另一張小一半的圖，整條街只多兩個 draw call。
import * as THREE from 'three';
import { canvasTexture, FONT } from './textures.js';
import { std, atlasPlane } from './builder.js';
import { rng } from './surfaces.js';

const W = 2048, H = 1024, PX = 60;      // 圖集大小；立面每公尺 60 px
const BW = 6.4, GF = 3.3, FH = 2.9;     // 每棟寬、一樓（騎樓）高、樓上每層高
const CW = 376, PITCH = 384, SHOP_Y = 704, SHOP_H = 198;

const SHOPS = [
  { name: '阿姐早餐', sub: '漢堡・蛋餅・奶茶', sign: '#f08a1c', ink: '#fff', wall: '#e4d9c6', up: 3, front: 'shutter', top: 'tank' },
  { name: '巷口便利商店', sub: '24H 全年無休', sign: '#27408b', ink: '#ffe14a', wall: '#d3d8db', up: 4, front: 'store', top: 'add' },
  { name: '雲朵巷手搖飲', sub: '珍珠奶茶・現泡茶', sign: '#6a47a8', ink: '#fff', wall: '#e2cbbb', up: 2, front: 'tea', top: 'tank' },
  { name: '阿榮機車行', sub: '修理・換機油・補胎', sign: '#1f58b0', ink: '#fff', wall: '#ccd1c4', up: 3, front: 'garage', top: 'tank', balcony: true },
  { name: '旺來彩券行', sub: '頭獎就在這', sign: '#d1261f', ink: '#ffe14a', wall: '#dedbd1', up: 4, front: 'lotto', top: 'add' },
];
// 直招：[字, 底色, 字色, 掛在第幾棟, 左右哪一側(-1/1), 離地高度]
const BLADES = [
  ['阿榮機車行', '#1f58b0', '#ffffff', 3, -1, 5.3], ['旺來彩券', '#d1261f', '#ffe14a', 4, -1, 5.0], ['微笑牙醫', '#f4f4ee', '#1a8f6b', 1, 1, 7.6],
  ['考滿分補習班', '#ffe14a', '#c0201a', 4, 1, 8.2], ['刻印配鑰匙', '#f4f4ee', '#c0201a', 0, 1, 5.2], ['吉屋出租', '#c0201a', '#ffffff', 2, 1, 5.6],
  ['雲朵巷茶飲', '#6a47a8', '#ffffff', 2, -1, 4.9], ['巷口便利店', '#27408b', '#ffe14a', 1, -1, 5.1],
];
// 兩邊延伸出去的店，走到騎樓往左右看才看得到。front 是 { bg 店面底色, rows 貨架幾層, t 大字, s 小字 }
const MORE = [
  { name: '慢慢麵店', sub: '乾麵・湯麵・滷菜', sign: '#b8321f', ink: '#fff', wall: '#d9cdb8', up: 3, front: { bg: '#4a3a2c', rows: 0, t: '乾麵 45', s: '小菜自己夾' }, top: 'tank' },
  { name: '滿滿五金百貨', sub: '水電・鍋具・雜貨', sign: '#e6b422', ink: '#8c1c13', wall: '#cfd4d2', up: 4, front: { bg: '#e9e4d2', rows: 4, t: '全館九折', s: '真的有滿' }, top: 'add' },
  { name: '看有清楚眼鏡', sub: '驗光・配鏡', sign: '#1a8f6b', ink: '#fff', wall: '#e0d3c6', up: 3, front: { bg: '#dfe9ea', rows: 2, t: '免費洗眼鏡', s: '進來坐' }, top: 'tank' },
  { name: '好剪髮廊', sub: '洗・剪・燙・染', sign: '#d9688f', ink: '#fff', wall: '#d2d6cb', up: 2, front: { bg: '#3d2f38', rows: 0, t: '洗剪 350', s: '阿姨手藝' }, top: 'add' },
  { name: '鉛筆盒文具', sub: '影印・護貝・參考書', sign: '#2f6fb3', ink: '#fff', wall: '#ddd6c8', up: 4, front: { bg: '#f0ead8', rows: 4, t: '影印 1 元', s: '黑白的' }, top: 'tank' },
];
const MORE_BLADES = [
  ['慢慢麵店', '#b8321f', '#ffffff'], ['五金百貨', '#ffe14a', '#8c1c13'], ['驗光配鏡', '#f4f4ee', '#1a8f6b'], ['好剪髮廊', '#d9688f', '#ffffff'],
  ['文具影印', '#2f6fb3', '#ffffff'], ['小兒科診所', '#f4f4ee', '#1f58b0'], ['珠算心算', '#ffe14a', '#c0201a'], ['套房出租', '#c0201a', '#ffffff'],
];
const SWATCH = {
  asphalt: '#54575c', pave: '#b3ab9e', white: '#ecebe4', yellow: '#e2ac18', red: '#c4271d', column: '#d6cfc0', beam: '#e9e6de', under: '#9a968e',
  dark: '#2b2e32', rubber: '#1c1e21', steel: '#b4b9be', tin: '#86a9b6', truck: '#2c5fa8', wood: '#7b5a3c', pole: '#8b8d8a', skin: '#3a3d42',
  s0: '#c4271d', s1: '#ecebe4', s2: '#2a68c0', s3: '#26282c', s4: '#e0b21c', s5: '#2f9a68', s6: '#8f9498', s7: '#e58aa2', helmet: '#f3f1ea',
};

function drawWindow(g, x, y, w, h, R) {
  g.fillStyle = '#48515a'; g.fillRect(x - 3, y - 3, w + 6, h + 6);
  const gl = g.createLinearGradient(0, y, 0, y + h); gl.addColorStop(0, '#9dbccb'); gl.addColorStop(1, '#58798f');
  g.fillStyle = gl; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.moveTo(x, y + h * 0.7); g.lineTo(x + w * 0.55, y); g.lineTo(x + w * 0.8, y); g.lineTo(x, y + h); g.fill();
  if (R() < 0.45) { g.fillStyle = ['#d8cdb4', '#c9d6c0', '#e3d3d0'][Math.floor(R() * 3)]; g.fillRect(x, y, w * (0.4 + R() * 0.6), h); }
  g.fillStyle = '#48515a'; g.fillRect(x + w / 2 - 1.5, y, 3, h);
  if (R() < 0.55) { // 鐵窗
    g.strokeStyle = 'rgba(52,56,60,0.85)'; g.lineWidth = 1.5;
    for (let xx = x - 6; xx <= x + w + 6; xx += 7) { g.beginPath(); g.moveTo(xx, y - 6); g.lineTo(xx, y + h + 10); g.stroke(); }
    for (const yy of [y - 6, y + h * 0.5, y + h + 10]) { g.beginPath(); g.moveTo(x - 6, yy); g.lineTo(x + w + 6, yy); g.stroke(); }
    g.fillStyle = 'rgba(40,42,46,0.35)'; g.fillRect(x - 6, y + h + 10, w + 12, 4);
  }
  const st = g.createLinearGradient(0, y + h + 4, 0, y + h + 70); st.addColorStop(0, 'rgba(70,58,44,0.2)'); st.addColorStop(1, 'rgba(70,58,44,0)');
  g.fillStyle = st; g.fillRect(x + 4, y + h + 4, w * 0.5, 66); // 窗台下面的水漬
  if (R() < 0.4) { // 冷氣室外機
    const ax = x + w - 34, ay = y + h + 16;
    g.fillStyle = '#e9e8e2'; g.fillRect(ax, ay, 44, 28); g.strokeStyle = '#8b8f92'; g.lineWidth = 1; g.strokeRect(ax, ay, 44, 28);
    g.fillStyle = '#5a6066'; g.beginPath(); g.arc(ax + 15, ay + 14, 10, 0, 7); g.fill(); g.fillStyle = '#9aa0a5'; g.beginPath(); g.arc(ax + 15, ay + 14, 3, 0, 7); g.fill();
  }
}

function drawFacade(g, x0, s, R) {
  const h = Math.round(s.up * FH * PX);
  g.fillStyle = s.wall; g.fillRect(x0, 0, CW, h);
  g.fillStyle = 'rgba(0,0,0,0.035)'; for (let y = 0; y < h; y += 5) g.fillRect(x0, y, CW, 1); // 小口磚的橫縫
  g.fillStyle = 'rgba(0,0,0,0.03)'; for (let x = 0; x < CW; x += 11) g.fillRect(x0 + x, 0, 1, h);
  for (let f = 0; f < s.up; f++) {
    const base = h - f * FH * PX;
    g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(x0, base - 3, CW, 3); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x0, base, CW, 2);
    if (s.balcony && f > 0) { // 陽台：凹進去的暗處、欄杆、曬的衣服
      g.fillStyle = '#3c4348'; g.fillRect(x0 + 14, base - 152, CW - 28, 96);
      g.strokeStyle = '#c9ccd0'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + 20, base - 140); g.lineTo(x0 + CW - 20, base - 140); g.stroke();
      for (let i = 0; i < 6; i++) { g.fillStyle = ['#e9e4d6', '#6f8fb8', '#d98a8a', '#f0f0f0', '#5d6b78', '#e2c36a'][Math.floor(R() * 6)]; g.fillRect(x0 + 34 + i * 52 + R() * 10, base - 138, 22 + R() * 14, 36 + R() * 26); }
      g.fillStyle = s.wall; g.fillRect(x0 + 8, base - 62, CW - 16, 46);
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x0 + 8, base - 62, CW - 16, 4);
      continue;
    }
    for (let b = 0; b < 3; b++) drawWindow(g, x0 + 22 + b * 122, base - 152, 86, 78, R);
  }
  g.fillStyle = '#8d9499'; g.fillRect(x0 + 5, 0, 4, h); // 排水管
  g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(x0, 0, CW, 9); // 女兒牆
  // 橫招
  g.fillStyle = '#2a2d31'; g.fillRect(x0 + 4, h - 66, CW - 8, 66);
  g.fillStyle = s.sign; g.fillRect(x0 + 8, h - 62, CW - 16, 58);
  g.fillStyle = s.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 34px ${FONT}`; g.fillText(s.name, x0 + CW / 2, h - 40, CW - 30);
  g.font = `700 13px ${FONT}`; g.fillText(s.sub, x0 + CW / 2, h - 15, CW - 30);
  return h;
}

function drawShop(g, x0, kind) {
  const y0 = SHOP_Y, w = CW, h = SHOP_H, T = (t, x, y, size, color, mw) => { g.font = `900 ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, mw); };
  g.fillStyle = '#c9c5bb'; g.fillRect(x0, y0, w, h);
  if (kind === 'shutter') { // 早餐店下午就收了：鐵捲門拉下來
    g.fillStyle = '#a2a9ae'; g.fillRect(x0 + 14, y0 + 10, w - 28, h - 10);
    g.fillStyle = 'rgba(40,44,48,0.3)'; for (let y = y0 + 12; y < y0 + h; y += 7) g.fillRect(x0 + 14, y, w - 28, 1.5);
    g.fillStyle = '#6c7378'; g.fillRect(x0 + 10, y0 + 6, 6, h); g.fillRect(x0 + w - 16, y0 + 6, 6, h);
    g.fillStyle = '#fbfaf2'; g.fillRect(x0 + w / 2 - 44, y0 + 70, 88, 56); T('今日售完', x0 + w / 2, y0 + 90, 17, '#c0201a'); T('明天請早', x0 + w / 2, y0 + 111, 13, '#333');
  } else if (kind === 'store') {
    g.fillStyle = '#f3f0df'; g.fillRect(x0 + 10, y0 + 8, w - 20, h - 8);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 22; c++) { g.fillStyle = ['#d9534a', '#e8b93c', '#4f8fd0', '#59a86a', '#f2f2f2', '#b77bd0'][(r * 7 + c * 3) % 6]; g.fillRect(x0 + 18 + c * 15.6, y0 + 40 + r * 30, 11, 20); }
    g.fillStyle = 'rgba(120,110,90,0.5)'; for (let r = 0; r < 4; r++) g.fillRect(x0 + 14, y0 + 61 + r * 30, w - 28, 3);
    g.fillStyle = '#39424a'; for (const x of [10, 128, 186, 244, w - 16]) g.fillRect(x0 + x, y0 + 8, 6, h - 8);
    g.fillRect(x0 + 10, y0 + 8, w - 20, 5);
    g.fillStyle = '#fff7c8'; g.fillRect(x0 + 30, y0 + 24, 78, 50); T('咖啡', x0 + 69, y0 + 41, 17, '#7a3b12'); T('第二杯半價', x0 + 69, y0 + 61, 12, '#c0201a');
    g.fillStyle = '#c0201a'; g.fillRect(x0 + 272, y0 + 22, 78, 34); T('歡迎光臨', x0 + 311, y0 + 39, 15, '#fff');
  } else if (kind === 'tea') {
    g.fillStyle = '#33283f'; g.fillRect(x0 + 10, y0 + 8, w - 20, h - 8);
    g.fillStyle = '#f4f1ea'; for (let i = 0; i < 4; i++) { g.fillRect(x0 + 24 + i * 84, y0 + 16, 74, 46); g.fillStyle = '#6a47a8'; for (let l = 0; l < 4; l++) g.fillRect(x0 + 30 + i * 84, y0 + 23 + l * 9, 40 + ((i + l) % 3) * 9, 3); g.fillStyle = '#f4f1ea'; }
    g.fillStyle = '#6a47a8'; g.fillRect(x0 + 10, y0 + 118, w - 20, h - 118); g.fillStyle = '#efeae0'; g.fillRect(x0 + 10, y0 + 108, w - 20, 12);
    for (let i = 0; i < 5; i++) { g.fillStyle = '#fdfcf6'; g.fillRect(x0 + 60 + i * 30, y0 + 88, 14, 20); g.fillStyle = '#c9a36a'; g.fillRect(x0 + 60 + i * 30, y0 + 96, 14, 12); }
    T('珍珠奶茶', x0 + w / 2, y0 + 150, 26, '#fff'); T('買五送一', x0 + w / 2, y0 + 178, 14, '#ffe14a');
  } else if (kind === 'garage') {
    g.fillStyle = '#26292d'; g.fillRect(x0 + 10, y0 + 8, w - 20, h - 8);
    g.fillStyle = '#9aa1a6'; g.fillRect(x0 + 10, y0 + 8, w - 20, 58); g.fillStyle = 'rgba(40,44,48,0.3)'; for (let y = y0 + 10; y < y0 + 66; y += 7) g.fillRect(x0 + 10, y, w - 20, 1.5);
    for (let i = 0; i < 4; i++) { g.fillStyle = '#121416'; g.beginPath(); g.ellipse(x0 + 58, y0 + h - 14 - i * 20, 34, 12, 0, 0, 7); g.fill(); g.fillStyle = '#3d4247'; g.beginPath(); g.ellipse(x0 + 58, y0 + h - 16 - i * 20, 16, 5, 0, 0, 7); g.fill(); }
    g.fillStyle = '#b3261e'; g.fillRect(x0 + 286, y0 + 112, 56, 86); g.fillStyle = '#7d1812'; for (let i = 1; i < 4; i++) g.fillRect(x0 + 286, y0 + 112 + i * 21, 56, 2);
    g.fillStyle = '#4d5359'; g.fillRect(x0 + 150, y0 + 128, 96, 34); g.fillStyle = '#15171a'; g.beginPath(); g.arc(x0 + 160, y0 + 172, 20, 0, 7); g.arc(x0 + 238, y0 + 172, 20, 0, 7); g.fill();
    g.fillStyle = '#ffe14a'; g.fillRect(x0 + 120, y0 + 76, 150, 26); T('機油特價 補胎', x0 + 195, y0 + 89, 15, '#1b1b1b');
  } else if (kind.t) {
    g.fillStyle = kind.bg; g.fillRect(x0 + 10, y0 + 8, w - 20, h - 8);
    for (let r = 0; r < kind.rows; r++) { for (let c = 0; c < 14; c++) { g.fillStyle = ['#d9534a', '#e8b93c', '#4f8fd0', '#59a86a', '#f2f2f2', '#8a6fb0'][(r * 5 + c * 3) % 6]; g.fillRect(x0 + 20 + c * 15.6, y0 + 36 + r * 32, 11, 21); } g.fillStyle = 'rgba(90,80,60,0.55)'; g.fillRect(x0 + 14, y0 + 58 + r * 32, 226, 3); }
    if (!kind.rows) { g.fillStyle = '#efe6cf'; for (let i = 0; i < 3; i++) g.fillRect(x0 + 24 + i * 72, y0 + 26, 62, 44); g.fillStyle = '#a3aab0'; g.fillRect(x0 + 18, y0 + 126, 216, h - 126); g.fillStyle = '#d5d9dc'; g.fillRect(x0 + 18, y0 + 118, 216, 10); }
    g.fillStyle = '#fbfaf2'; g.fillRect(x0 + 250, y0 + 34, 108, 74); T(kind.t, x0 + 304, y0 + 62, 24, '#c0201a', 100); T(kind.s, x0 + 304, y0 + 91, 14, '#333', 100);
    g.fillStyle = '#39424a'; for (const x of [10, 242, w - 16]) g.fillRect(x0 + x, y0 + 8, 6, h - 8);
  } else {
    g.fillStyle = '#c0201a'; g.fillRect(x0 + 10, y0 + 8, w - 20, h - 8);
    g.fillStyle = '#ffe14a'; g.fillRect(x0 + 22, y0 + 18, w - 44, 64); T('財神到 頭獎就在這', x0 + w / 2, y0 + 50, 28, '#c0201a', w - 60);
    g.fillStyle = '#2b2422'; g.fillRect(x0 + 40, y0 + 96, 170, 62); g.fillStyle = '#f6f1e2'; g.fillRect(x0 + 40, y0 + 156, 170, 8);
    for (let i = 0; i < 3; i++) { g.fillStyle = '#fff'; g.fillRect(x0 + 232 + i * 40, y0 + 98, 34, 46); T(['刮', '刮', '樂'][i], x0 + 249 + i * 40, y0 + 121, 22, '#c0201a'); }
    T('歡迎試手氣', x0 + 290, y0 + 172, 18, '#ffe14a');
  }
  const sh = g.createLinearGradient(0, y0, 0, y0 + 70); sh.addColorStop(0, 'rgba(0,0,0,0.42)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.fillRect(x0, y0, w, 70); // 騎樓裡面比較暗
}

function atlas(k, shops, blades, seed) {
  const R = rng(seed), heights = [];
  const tex = canvasTexture(W * k, H * k, (g) => {
    g.scale(k, k);
    g.fillStyle = '#8a8a86'; g.fillRect(0, 0, W, H);
    shops.forEach((s, i) => { heights.push(drawFacade(g, i * PITCH + 4, s, R)); drawShop(g, i * PITCH + 4, s.front); });
    blades.forEach(([text, bg, ink], i) => { // 直招
      const x = 1928 + (i % 2) * 60, y = Math.floor(i / 2) * 256 + 4, n = text.length;
      g.fillStyle = '#2a2d31'; g.fillRect(x, y, 56, 248); g.fillStyle = bg; g.fillRect(x + 3, y + 3, 50, 242);
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      const step = 236 / n, size = Math.min(40, step * 0.9); g.font = `900 ${size}px ${FONT}`;
      for (let c = 0; c < n; c++) g.fillText(text[c], x + 28, y + 6 + step * (c + 0.5));
    });
    // 騎樓地磚（紅磚色的止滑磚）和柏油
    for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { const v = 150 + Math.floor(R() * 26); g.fillStyle = `rgb(${v + 28},${v - 22},${v - 44})`; g.fillRect(4 + i * 20, 914 + j * 20, 20, 20); }
    g.fillStyle = 'rgba(60,40,30,0.4)'; for (let i = 0; i <= 12; i++) g.fillRect(4 + i * 20 - 0.5, 914, 1, 40); for (let j = 0; j <= 2; j++) g.fillRect(4, 914 + j * 20 - 0.5, 240, 1);
    g.fillStyle = SWATCH.asphalt; g.fillRect(260, 914, 240, 40);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + R() * 0.06})`; g.fillRect(260 + R() * 238, 914 + R() * 38, 2, 2); }
    Object.values(SWATCH).forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 64, 962, 62, 62); });
  });
  return { tex, heights };
}

export function buildStreet(root, B, { low = false } = {}) {
  const { tex, heights } = atlas(low ? 0.5 : 1, SHOPS, BLADES, 20261223), far = atlas(low ? 0.375 : 0.5, MORE, MORE_BLADES, 77123);
  const near = std(0xd2d2d2, 0.92, 0, { map: tex, envMapIntensity: 0.3 }), mat2 = std(0xd2d2d2, 0.92, 0, { map: far.tex, envMapIntensity: 0.3 });
  let mat = near;
  const cell = (x, y, w, h, i = 1.5) => [(x + i) / W, 1 - (y + h - i) / H, (x + w - i) / W, 1 - (y + i) / H];
  const keys = Object.keys(SWATCH);
  const flat = (geo, key) => { const uv = geo.attributes.uv, u = (keys.indexOf(key) * 64 + 31) / W, v = 1 - 993 / H; for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v); return geo; };
  const add = (geo, x, y, z, o = {}) => B.add(geo, mat, x, y, z, { shadow: false, ...o });
  const box = (key, w, h, d, x, y, z, o) => add(flat(new THREE.BoxGeometry(w, h, d), key), x, y, z, o);
  const cyl = (key, rt, rb, h, x, y, z, o, seg = 10) => add(flat(new THREE.CylinderGeometry(rt, rb, h, seg), key), x, y, z, o);
  const quad = (c, w, h, x, y, z, o) => add(atlasPlane(w, h, c), x, y, z, o);
  const up = { rx: -Math.PI / 2 };
  const TILE = cell(4, 914, 240, 40), ROAD = cell(260, 914, 240, 40);

  // ---- 銀行這一側：騎樓 ----
  box('pave', 32, 0.12, 4.1, 0, -0.065, -16.2);
  for (let x = -14; x <= 14; x += 4) for (let z = -14.7; z > -18.2; z -= 1) quad(TILE, 4, 1, x, 0.002, z - 0.03, up);
  for (const x of [-9.4, -3.3, 3.3, 9.4]) { box('column', 0.55, 3.5, 0.55, x, 1.75, -17.9); box('under', 0.6, 0.35, 0.6, x, 0.175, -17.9); }
  box('beam', 32, 0.75, 0.6, 0, 3.87, -17.9); box('under', 32, 0.1, 4.05, 0, 3.55, -16.15);
  box('red', 7, 0.012, 0.14, 0, -0.045, -18.32); // 門口的紅線
  box('under', 18.6, 0.1, 0.34, 0, 3.55, -14.02); box('steel', 18.6, 0.1, 0.3, 0, -0.045, -14.04); // 玻璃上下和騎樓之間的縫
  // ---- 馬路 ----
  box('asphalt', 46, 0.1, 9.3, 0, -0.105, -22.8);
  for (let x = -20; x < 20; x += 8) for (let z = -19.35; z > -27; z -= 2.3) quad(ROAD, 8, 2.3, x + 4, -0.052, z, up);
  for (let x = -19; x < 19; x += 4) box('yellow', 2.2, 0.012, 0.13, x, -0.047, -23.3);
  box('white', 40, 0.012, 0.1, 0, -0.047, -20.25); box('white', 40, 0.012, 0.1, 0, -0.047, -26.2);
  for (let i = 0; i < 7; i++) box('white', 3, 0.012, 0.45, -1.2, -0.047, -20.75 - i * 0.85); // 門口的斑馬線
  // 路邊的機車格和機車（門口那一段是紅線，不停）
  const R = rng(77);
  const scooter = (x, z, col, ry, extra) => {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, -0.05, z);
    const part = (geo, key, lx, ly, lz, rx = 0) => { const q = flat(geo, key); if (rx) q.rotateX(rx); q.translate(lx, ly, lz).applyMatrix4(m); add(q, 0, 0, 0); };
    part(new THREE.BoxGeometry(0.36, 0.3, 0.78), col, 0, 0.56, 0.3); part(new THREE.BoxGeometry(0.3, 0.09, 0.66), 'rubber', 0, 0.76, 0.24);
    part(new THREE.BoxGeometry(0.34, 0.07, 0.44), 'dark', 0, 0.31, -0.22); part(new THREE.BoxGeometry(0.38, 0.6, 0.09), col, 0, 0.62, -0.47, 0.22);
    part(new THREE.BoxGeometry(0.62, 0.05, 0.05), 'dark', 0, 1.02, -0.56); part(new THREE.BoxGeometry(0.2, 0.14, 0.1), 'white', 0, 0.93, -0.6);
    for (const s of [-1, 1]) part(new THREE.BoxGeometry(0.1, 0.07, 0.02), 'dark', s * 0.27, 1.16, -0.55);
    for (const lz of [-0.6, 0.62]) part(new THREE.CylinderGeometry(0.23, 0.23, 0.11, 12).rotateZ(Math.PI / 2), 'rubber', 0, 0.23, lz);
    if (extra === 'helmet') part(new THREE.SphereGeometry(0.15, 8, 6), 'helmet', 0, 0.9, 0.2);
    if (extra === 'box') part(new THREE.BoxGeometry(0.42, 0.4, 0.42), 'dark', 0, 0.98, 0.5);
  };
  const xs = [-11.6, -10.7, -9.8, -8.0, -7.1, -6.2, -5.3, 4.4, 5.3, 6.2, 8.0, 8.9, 10.7];
  xs.forEach((x, i) => scooter(x, -19.3 + R() * 0.12, 's' + (i * 3 % 8), (R() - 0.5) * 0.22, i % 4 === 1 ? 'helmet' : i === 9 ? 'box' : null));
  for (const x of [-12.1, -4.85, 3.95, 11.2]) box('white', 0.08, 0.012, 1.9, x, -0.047, -19.3);
  // 對街路邊的小貨車
  const tz = -25.4;
  box('truck', 1.4, 1.3, 1.6, 7.7, 1.0, tz); box('dark', 1.42, 0.48, 1.42, 7.72, 1.32, tz); box('truck', 3, 0.12, 1.6, 5.5, 0.72, tz);
  for (const s of [-1, 1]) { box('truck', 3, 0.36, 0.05, 5.5, 0.96, tz + s * 0.78); for (const x of [4.7, 7.6]) cyl('rubber', 0.33, 0.33, 0.22, x, 0.28, tz + s * 0.7, { rx: Math.PI / 2 }); }
  box('truck', 0.05, 0.36, 1.6, 4.02, 0.96, tz);
  for (let i = 0; i < 3; i++) box('wood', 0.55, 0.42, 0.6, 4.6 + i * 0.66, 0.99, tz + (i % 2 ? 0.3 : -0.25));

  // ---- 對街：一排透天，一樓是騎樓和店面 ----
  const X0 = -(SHOPS.length * BW) / 2, zFace = -27.45;
  box('pave', 34, 0.12, 3.2, 0, -0.065, -28.95);
  for (let x = -14; x <= 14; x += 4) for (let z = -27.9; z > -30.5; z -= 1) quad(TILE, 4, 1, x, 0.002, z, up);
  box('under', SHOPS.length * BW, 0.1, 2.8, 0, GF - 0.05, zFace - 1.4);
  SHOPS.forEach((s, i) => {
    const cx = X0 + BW * (i + 0.5), hh = heights[i] / PX, x0 = i * PITCH + 4;
    quad(cell(x0, SHOP_Y, CW, SHOP_H), BW, GF, cx, GF / 2, zFace - 2.6);
    quad(cell(x0, 0, CW, heights[i]), BW, hh, cx, GF + hh / 2, zFace);
    box('column', BW - 0.02, hh, 4, cx, GF + hh / 2, zFace - 2.01);
    box('column', 0.5, GF, 0.5, X0 + BW * i, GF / 2, zFace - 0.25);
    if (s.top === 'tank') { // 屋頂的不鏽鋼水塔
      const tx = cx + (i % 2 ? 1.4 : -1.2);
      cyl('steel', 0.55, 0.55, 1.2, tx, GF + hh + 1.3, zFace - 1.6, {}, 12); cyl('steel', 0.1, 0.55, 0.22, tx, GF + hh + 2.0, zFace - 1.6, {}, 12);
      for (const [ax, az] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) box('pole', 0.06, 0.7, 0.06, tx + ax, GF + hh + 0.35, zFace - 1.6 + az);
    } else { // 頂樓加蓋的鐵皮屋
      box('tin', BW - 0.8, 2.2, 3, cx, GF + hh + 1.1, zFace - 2.2); box('red', BW - 0.5, 0.12, 3.4, cx, GF + hh + 2.26, zFace - 2.2);
    }
  });
  box('column', 0.5, GF, 0.5, X0 + BW * SHOPS.length, GF / 2, zFace - 0.25);
  BLADES.forEach(([, , , b, side, y], i) => {
    const x = X0 + BW * (b + 0.5) + side * (BW / 2 - 0.5), c = cell(1928 + (i % 2) * 60, Math.floor(i / 2) * 256 + 4, 56, 248), z = zFace + 0.5;
    box('dark', 0.1, 2.2, 0.56, x, y + 1.1, z);
    quad(c, 0.5, 2.2, x + 0.052, y + 1.1, z, { ry: Math.PI / 2 }); quad(c, 0.5, 2.2, x - 0.052, y + 1.1, z, { ry: -Math.PI / 2 });
    box('pole', 0.05, 0.05, 0.3, x, y + 1.9, zFace + 0.12); box('pole', 0.05, 0.05, 0.3, x, y + 0.3, zFace + 0.12);
  });
  extend();
  // 電線桿、變壓器和電線
  cyl('pole', 0.13, 0.16, 9.5, -9.9, 4.7, -26.7); box('pole', 0.1, 0.1, 1.5, -9.9, 8.6, -26.7); cyl('steel', 0.3, 0.3, 0.8, -9.9, 7.3, -26.3, {}, 10);
  for (const dz of [-0.65, 0, 0.65]) box('dark', 92, 0.03, 0.03, 0, 8.7, -26.7 + dz);
  for (const x of [-36, 24]) cyl('pole', 0.13, 0.16, 9.5, x, 4.7, -26.7, {}, 6);
  return near;

  // ---- 往兩邊延伸：騎樓、馬路和對街的店一路到路口，路口對面再一排樓擋住 ----
  function extend() {
    mat = mat2;
    const END = 46, unit = (n) => ((n % MORE.length) + MORE.length) % MORE.length;
    const shop = (n, x, z, ry) => { // 一棟：一樓店面往內縮，二樓以上貼齊
      const i = unit(n), hh = far.heights[i] / PX, x0 = i * PITCH + 4, back = (d) => [x - Math.sin(ry) * d, z - Math.cos(ry) * d], [bx, bz] = back(2.6), [cx, cz] = back(2.01);
      quad(cell(x0, SHOP_Y, CW, SHOP_H), BW, GF, bx, GF / 2, bz, { ry }); quad(cell(x0, 0, CW, far.heights[i]), BW, hh, x, GF + hh / 2, z, { ry });
      box('column', BW - 0.02, hh, 4, cx, GF + hh / 2, cz, { ry }); return hh;
    };
    for (const s of [-1, 1]) {
      // 銀行這一側：隔壁的騎樓和店面
      const mid = s * (16 + END) / 2, len = END - 16;
      box('pave', len, 0.12, 4.1, mid, -0.065, -16.2); box('beam', len, 0.75, 0.6, mid, 3.87, -17.9); box('under', len, 0.1, 4.05, mid, 3.55, -16.15);
      for (let x = 18; x < END; x += 4) for (let z = -14.7; z > -18.2; z -= 1) quad(TILE, 4, 1, s * x, 0.002, z - 0.03, up);
      box('column', 0.85, 3.5, 0.44, s * 9.22, 1.75, -14.2);
      for (let k = 0; k < 6; k++) {
        const x = s * (9.6 + BW * (k + 0.5)), x0 = unit(k + (s > 0 ? 1 : 3)) * PITCH + 4;
        quad(cell(x0, SHOP_Y, CW, SHOP_H), BW, 3.5, x, 1.75, -14.15, { ry: Math.PI }); box('column', 0.55, 3.5, 0.5, x + s * BW / 2, 1.75, -14.25);
        if (k) { box('column', 0.55, 3.5, 0.55, x - s * BW / 2, 1.75, -17.9); box('under', 0.6, 0.35, 0.6, x - s * BW / 2, 0.175, -17.9); }
      }
      // 馬路和路口
      box('asphalt', END + 8 - 23, 0.1, 9.3, s * (23 + END + 8) / 2, -0.105, -22.8); box('asphalt', 8, 0.1, 40, s * (END + 1), -0.107, -24);
      for (let x = 20; x < END; x += 8) for (let z = -19.35; z > -27; z -= 2.3) quad(ROAD, 8, 2.3, s * (x + 4), -0.05, z, up);
      for (let x = 21; x < 40; x += 4) box('yellow', 2.2, 0.012, 0.13, s * x, -0.045, -23.3);
      for (const z of [-20.25, -26.2]) box('white', 21, 0.012, 0.1, s * 30.5, -0.045, z);
      for (let i = 0; i < 8; i++) box('white', 2.4, 0.012, 0.45, s * 41.6, -0.043, -19.7 - i * 0.95); // 路口的斑馬線
      // 對街
      box('pave', 26, 0.12, 3.2, s * 29.8, -0.065, -28.95); box('under', 25.6, 0.1, 2.8, s * 28.8, GF - 0.05, zFace - 1.4);
      for (let x = 18; x < 42; x += 4) for (let z = -27.9; z > -30.5; z -= 1) quad(TILE, 4, 1, s * x, 0.002, z, up);
      for (let k = 0; k < 4; k++) {
        const n = k + (s > 0 ? 0 : 2), x = s * (16 + BW * (k + 0.5)), hh = shop(n, x, zFace, 0); box('column', 0.5, GF, 0.5, x + s * BW / 2, GF / 2, zFace - 0.25);
        const top = MORE[unit(n)].top; if (top === 'tank') cyl('steel', 0.55, 0.55, 1.2, x, GF + hh + 1.0, zFace - 1.6, {}, 10); else box('tin', BW - 0.8, 2.2, 3, x, GF + hh + 1.1, zFace - 2.2);
        const b = unit(n) + (k > 2 ? 3 : 0), c = cell(1928 + (b % 2) * 60, Math.floor(b / 2) * 256 + 4, 56, 248), bx = x - s * (BW / 2 - 0.5), by = 5 + (k % 2) * 1.6;
        box('dark', 0.1, 2.2, 0.56, bx, by + 1.1, zFace + 0.5); quad(c, 0.5, 2.2, bx + 0.052, by + 1.1, zFace + 0.5, { ry: Math.PI / 2 }); quad(c, 0.5, 2.2, bx - 0.052, by + 1.1, zFace + 0.5, { ry: -Math.PI / 2 });
      }
      // 路口對面那一排，面向這邊
      box('pave', 2.4, 0.12, 40, s * (END + 6.2), -0.06, -24);
      for (let k = 0; k < 6; k++) shop(k * 2 + (s > 0 ? 4 : 1), s * (END + 5.2), -8 - BW * (k + 0.5) + 1.6, -s * Math.PI / 2);
    }
    // 兩邊再停幾台車
    [[14.6, 's1'], [16.4, 's4'], [17.3, 's0'], [19.4, 's6'], [22, 's2'], [23, 's3'], [27.5, 's5'], [28.4, 's1']].forEach(([x, col], i) => { for (const s of [-1, 1]) if ((i + (s > 0)) % 3) scooter(s * (x + (s > 0 ? 0.5 : 0)), -19.3 + R() * 0.12, col, (R() - 0.5) * 0.22, i === 3 ? 'helmet' : null); });
    mat = near;
  }
}
