// 可丟的東西、桌上文件、錢雨粒子。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { textTexture, canvasTexture, FONT } from '../scene/textures.js';
import { atlasTexture, onPaint, mapUV, DOCS, WHITE, SIZE } from '../characters/atlas.js';
import { COUNTER_TOP } from '../scene/branch.js';

const G = 9.8;
const std = (c, r = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });

// ---------- 小物件工廠 ----------
// 單據、卡片、存摺、鈔票的圖都畫在人物那張共用貼圖上（characters/atlas.js 的 DOCS），
// 每樣東西是一個網格、同一個材質：一樣一個 draw call，人手上拿的和桌上放的是同一張圖。
const F = (px, w = 900) => `${w} ${px}px ${FONT}`;
const MONO = (px) => `900 ${px}px monospace`;
const BLANK = [WHITE[0], WHITE[1], 1, 1];

function tile(g, [x, y, w, h], bg, draw) {
  g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  draw((text, tx, ty, font, color) => { g.font = font; g.fillStyle = color; g.fillText(text, tx, ty); }, w, h);
  g.restore();
}
const bars = (g, x0, x1, y, h) => { for (let x = x0; x < x1; x += 5) g.fillRect(x, y, x % 3 + 2, h); };
// 桂圓吉祥物：一顆有臉的桂圓（鈔票、存摺上用它，不用任何真的人像或徽章）
function longan(g, x, y, r) {
  g.fillStyle = '#c99a5b'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = '#3a2418';
  g.beginPath(); g.arc(x - r * 0.35, y - r * 0.1, r * 0.12, 0, 7); g.arc(x + r * 0.35, y - r * 0.1, r * 0.12, 0, 7); g.fill();
  g.strokeStyle = '#3a2418'; g.lineWidth = r * 0.1; g.beginPath(); g.arc(x, y + r * 0.1, r * 0.4, 0.3, 2.84); g.stroke();
}
// 斜斜一行「遊戲道具」：卡片和鈔票上都有，一看就知道不是真的
function sample(g, T, w, h, text = '遊戲道具 SAMPLE') {
  g.save(); g.translate(w / 2, h / 2); g.rotate(-0.32); g.textAlign = 'center';
  T(text, 0, 12, F(h * 0.16), 'rgba(200,30,40,0.26)'); g.restore();
}
function portrait(g, x, y, w, h, shirt) {
  g.fillStyle = '#fff'; g.fillRect(x, y, w, h); g.strokeStyle = '#8fa3b5'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = shirt; g.beginPath(); g.arc(x + w / 2, y + h * 1.02, w * 0.42, 0, 7); g.fill();
  g.fillStyle = '#d8b496'; g.beginPath(); g.arc(x + w / 2, y + h * 0.4, w * 0.24, 0, 7); g.fill();
  g.fillStyle = '#334155'; g.beginPath(); g.arc(x + w / 2, y + h * 0.34, w * 0.25, Math.PI, 0); g.fill();
  g.restore();
}
// TODO 待真櫃員校對：憑條上的欄位名稱和排版是示意，不是照哪一家銀行的單子畫的
function slip(g, rect, bg, ink, title, rows) {
  tile(g, rect, bg, (T, w, h) => {
    g.fillStyle = ink; g.fillRect(0, 0, w, 50);
    T(title, 16, 34, F(23), '#fff');
    g.strokeStyle = ink; g.lineWidth = 2;
    rows.forEach(([k, v], i) => {
      const y = 66 + i * 50;
      g.strokeRect(14, y, w - 28, 50); g.strokeRect(14, y, 80, 50);
      T(k, 24, y + 32, F(17, 800), ink); T(v, 106, y + 33, F(19, 700), '#26303a');
    });
    g.strokeStyle = '#d7141a'; g.lineWidth = 3; g.strokeRect(w - 122, h - 118, 104, 84);
    T('櫃員核章處', w - 114, h - 70, F(17), '#d7141a');
    g.fillStyle = '#222'; bars(g, 22, 180, h - 100, 46);
  });
}

onPaint((g) => {
  const D = DOCS, GREEN = '#164536';
  slip(g, D.withdraw, '#fcfbf7', GREEN, '桂圓銀行 取款／匯款憑條', [['帳號', '021-50-884920-7'], ['戶名', '林大明'], ['新臺幣', '伍萬圓整'], ['用途', '日常家用支出']]);
  slip(g, D.deposit, '#f7fafc', '#1f4f7a', '桂圓銀行 存款憑條', [['帳號', '021-50-884920-7'], ['戶名', '林大明'], ['新臺幣', '參萬圓整'], ['存入', '現金']]);
  tile(g, D.scribble, '#fff7ee', (T, w, h) => {
    g.fillStyle = '#8f161c'; g.fillRect(0, 0, w, 50);
    T('桂圓銀行 取款憑條（塗改）', 14, 34, F(23), '#fff');
    g.strokeStyle = '#4f7a6b'; g.lineWidth = 2; g.strokeRect(14, 66, w - 28, 280);
    T('金額：參萬零仟', 26, 140, F(25), '#222');
    g.strokeStyle = '#111'; g.lineWidth = 9;
    for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(92, 118 + k * 7); g.lineTo(300, 144 - k * 5); g.stroke(); }
    T('改：三百萬啦！', 34, 204, F(31), '#d7141a');
    g.lineWidth = 3; g.strokeStyle = '#d7141a'; g.strokeRect(w - 122, h - 118, 104, 84);
    T('沒帶章隨便簽', w - 122, h - 70, F(17), '#d7141a');
    g.fillStyle = '#222'; bars(g, 22, 180, h - 100, 46);
  });
  // 身分證、健保卡：資料全是編的（號碼格式也不對），上面壓著「遊戲道具」
  tile(g, D.id, '#e6eef2', (T, w, h) => {
    g.strokeStyle = 'rgba(90,140,175,0.2)'; g.lineWidth = 1;
    for (let y = 46; y < h; y += 8) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y - 6, w * 0.7, y + 6, w, y); g.stroke(); }
    g.fillStyle = '#2d5d88'; g.fillRect(0, 0, w, 40);
    T('國民身分證', 14, 28, F(21), '#fff'); T('遊戲道具', w - 84, 27, F(16), '#ffd9a0');
    portrait(g, 224, 52, 96, 124, '#2b547e');
    T('姓名　林大明', 16, 78, F(20), '#1a2530');
    T('出生　民國 75 年 8 月 15 日', 16, 110, F(15, 700), '#334');
    T('發證　桂圓市 108.05.20', 16, 138, F(15, 700), '#334');
    T('GY00000000', 16, 178, MONO(19), '#b51419');
    sample(g, T, w, h);
  });
  tile(g, D.fakeId, '#fff0a6', (T, w, h) => {
    g.fillStyle = '#1464b8'; g.fillRect(0, 0, w, 48);
    T('好鄰居超市 買菜會員卡', 14, 33, F(25), '#ffd21f');
    g.fillStyle = '#3da342'; g.beginPath(); g.arc(266, 120, 42, 0, 7); g.fill();
    T('高麗菜', 232, 128, F(23), '#fff');
    ['買菜紅利：87 點', '特價排骨折 5 元', '※ 非法定身分證件'].forEach((line, i) => T(line, 14, 90 + i * 36, F(21), '#b51419'));
    g.strokeStyle = '#d7141a'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  });
  tile(g, D.nhi, '#e4f1ec', (T, w, h) => {
    g.fillStyle = '#1f8a7a'; g.fillRect(0, 0, w, 40);
    T('健康保險卡', 14, 28, F(21), '#fff'); T('遊戲道具', w - 84, 27, F(16), '#ffe9a8');
    g.fillStyle = '#d9b24c'; g.beginPath(); g.roundRect(24, 62, 62, 48, 8); g.fill();
    g.strokeStyle = '#9a7a26'; g.lineWidth = 2; g.strokeRect(40, 62, 30, 48); g.strokeRect(24, 78, 62, 16);
    portrait(g, 232, 56, 88, 112, '#1f8a7a');
    T('林大明', 24, 146, F(22), '#1a2530');
    T('0000 0000 0000', 24, 180, MONO(18), '#1f5d52');
    sample(g, T, w, h);
  });
  // 存摺：封面、背面磁條、內頁明細
  tile(g, D.cover, '#1d6b4f', (T, w, h) => {
    g.strokeStyle = '#e8d48a'; g.lineWidth = 3; g.strokeRect(12, 12, w - 24, h - 24);
    g.textAlign = 'center';
    longan(g, w / 2, 76, 30);
    T('桂圓銀行', w / 2, 150, F(34), '#f3e6b0');
    T('活期儲蓄存款', w / 2, 184, F(18, 700), '#f3e6b0');
    T('存　摺', w / 2, 240, F(40), '#f3e6b0');
    g.fillStyle = '#f7f4e6'; g.fillRect(30, 268, w - 60, 36);
    T('021-50-884920-7', w / 2, 293, MONO(18), '#1d3b30');
  });
  tile(g, D.back, '#1d6b4f', (T, w, h) => {
    g.fillStyle = '#241a16'; g.fillRect(0, 34, w, 54); // 磁條
    g.textAlign = 'center';
    T('磁條請勿折損、靠近磁鐵', w / 2, 122, F(15, 700), '#cfe3d6');
    longan(g, w / 2, 230, 22);
    T('桂圓銀行 雲朵路分行', w / 2, 290, F(16, 700), '#f3e6b0');
  });
  tile(g, D.pages, '#fbfaf2', (T, w, h) => {
    g.fillStyle = '#dfe9e2'; g.fillRect(0, 0, w, 26); g.fillRect(0, h / 2 + 4, w, 26);
    g.fillStyle = '#b9c2bb'; g.fillRect(0, h / 2 - 1, w, 2); // 中間摺線
    const rows = [['1201', '薪資', '', '38,000', '61,420'], ['1203', '提款', '5,000', '', '56,420'], ['1205', '水電', '1,870', '', '54,550'],
      ['1210', '轉帳', '8,600', '', '45,950'], ['1215', '提款', '3,000', '', '42,950']];
    for (const top of [0, h / 2 + 4]) {
      ['日期', '摘要', '支出', '存入', '結餘'].forEach((k, i) => T(k, 10 + i * 64, top + 19, F(14, 800), '#1d4a3c'));
      rows.forEach((row, r) => row.forEach((v, i) => T(v, 10 + i * 64, top + 48 + r * 24, MONO(13), '#30363c')));
    }
  });
  // 鈔票：玩具鈔，上面是桂圓吉祥物和「非真鈔」，沒有任何真鈔的圖樣
  tile(g, D.bill, '#cfe3f1', (T, w, h) => {
    g.strokeStyle = '#366899'; g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10);
    T('桂圓銀行 玩具鈔', 14, 28, F(15), '#25527e');
    T('1000', 12, 76, MONO(34), '#25527e');
    longan(g, 150, 54, 26);
    T('遊戲道具・非真鈔', 100, 90, F(11), '#b51419');
  });
  tile(g, D.ticket, '#fff', (T, w, h) => {
    g.fillStyle = '#d7141a'; g.fillRect(0, 0, w, 30);
    g.textAlign = 'center';
    T('桂圓銀行', 64, 22, F(20), '#fff');
    T('A' + (100 + Math.floor(Math.random() * 60)), 64, 96, MONO(52), '#111');
    T('前面還有 99 人', 64, 132, F(16, 700), '#111');
    g.fillStyle = '#111'; bars(g, 14, 114, 150, 30);
  });
  tile(g, D.kraft, '#c9a66f', (T, w, h) => {
    g.strokeStyle = '#b3232a'; g.lineWidth = 3; g.strokeRect(8, 6, w - 16, h - 12);
    g.textAlign = 'center';
    [...'公文袋'].forEach((ch, i) => T(ch, w / 2, 36 + i * 26, F(22), '#b3232a'));
  });
});

let paint = null;
const paintMat = () => paint ??= new THREE.MeshStandardMaterial({ map: atlasTexture(), vertexColors: true, roughness: 0.7 });
const tint = new THREE.Color();
// 一塊零件：轉好、放好位置、上色（或整塊貼 DOCS 的一格）
function part(geo, color, x = 0, y = 0, z = 0, rx = 0, rz = 0, rect = BLANK) {
  geo.rotateX(rx).rotateZ(rz).translate(x, y, z);
  const n = geo.attributes.position.count, a = new Float32Array(n * 3);
  tint.set(color);
  for (let i = 0; i < n; i++) tint.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return rect ? mapUV(geo, ...rect) : geo;
}
// 一張紙或一疊紙：上面貼 top 那一格、下面貼 bottom（沒給就素色），側邊是 edge 的顏色
function sheet(w, h, d, top, bottom, edge = '#f1ede2', y = h / 2) {
  const geo = part(new THREE.BoxGeometry(w, h, d), edge, 0, y, 0, 0, 0, null);
  const uv = geo.attributes.uv, color = geo.attributes.color;
  for (let i = 0; i < 24; i++) {
    const face = i >> 2, [x, ty, tw, th] = face === 2 ? top : face === 3 && bottom ? bottom : BLANK;
    uv.setXY(i, (x + uv.getX(i) * tw) / SIZE, 1 - (ty + (1 - uv.getY(i)) * th) / SIZE);
    if (face === 2 || (face === 3 && bottom)) color.setXYZ(i, 1, 1, 1);
  }
  return geo;
}
function lump(...parts) {
  const m = new THREE.Mesh(parts.length > 1 ? mergeGeometries(parts) : parts[0], paintMat());
  m.castShadow = true;
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (top, bottom, h, n = 10) => new THREE.CylinderGeometry(top, bottom, h, n);

export function makeTicket() {
  return lump(sheet(0.1, 0.003, 0.15, DOCS.ticket, null, '#fff', 0));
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

// 存摺。open：攤開在明細那一頁；合起來的時候封面朝上、背面有磁條
export function makePassbook({ open = false } = {}) {
  return open
    ? lump(sheet(0.2, 0.008, 0.14, DOCS.pages, null, '#1d6b4f', 0.004))
    : lump(sheet(0.1, 0.012, 0.14, DOCS.cover, DOCS.back, '#efe9d6', 0));
}

export function makeIdCard({ flaw = false, nhi = false } = {}) {
  const m = lump(sheet(0.086, 0.004, 0.054, flaw ? DOCS.fakeId : nhi ? DOCS.nhi : DOCS.id, null, '#e9edf0', 0));
  m.scale.set(1.9, 1, 1.9);
  return m;
}
export const makeNhiCard = () => makeIdCard({ nhi: true });

// 憑條。kind：'withdraw' 取款／匯款、'deposit' 存款
export function makeForm({ flaw = false, kind = 'withdraw' } = {}) {
  const m = lump(sheet(0.16, 0.003, 0.22, flaw ? DOCS.scribble : DOCS[kind] ?? DOCS.withdraw, null, '#fcfbf7', 0));
  m.castShadow = false; m.receiveShadow = true;
  return m;
}

// 印章（客人自己帶的那種小小一顆）和印泥
export function makeSeal() {
  return lump(part(tube(0.008, 0.008, 0.058), '#2e221d', 0, 0.031), part(tube(0.0082, 0.0082, 0.003), '#c4141b', 0, 0.0015),
    part(tube(0.0086, 0.0086, 0.004), '#d8b25a', 0, 0.05));
}
export function makeInkPad() {
  return lump(part(tube(0.036, 0.034, 0.014, 20), '#c9ccd0', 0, 0.007), part(tube(0.031, 0.031, 0.004, 20), '#c4141b', 0, 0.0145),
    part(tube(0.037, 0.037, 0.008, 20), '#b01e24', 0.062, 0.022, 0.01, 0, 0.9));
}

// 公文袋（牛皮紙袋，裡面裝文件或現金）
export function makeEnvelope() {
  return lump(part(box(0.24, 0.008, 0.33), '#c9a66f', 0, 0.004), part(box(0.24, 0.002, 0.07), '#b8935c', 0, 0.009, -0.13),
    sheet(0.05, 0.001, 0.07, DOCS.kraft, null, '#c9a66f', 0.0095).translate(0.07, 0, 0.04), part(tube(0.008, 0.008, 0.003), '#8a2a22', 0, 0.011, -0.1));
}

// 長柄雨傘（收起來的）
export function makeUmbrella(color = '#2f5d8a') {
  return lump(part(tube(0.012, 0.028, 0.6, 8), color, 0, 0.42), part(tube(0.006, 0.006, 0.2, 6), '#2a2a2e', 0, 0.8),
    part(new THREE.TorusGeometry(0.03, 0.008, 6, 10, Math.PI), '#6b4a2f', 0.03, 0.9), part(tube(0.004, 0.008, 0.08, 6), '#2a2a2e', 0, 0.08));
}

// 環保袋
export function makeEcoBag(color = '#3f8f5f') {
  return lump(part(box(0.3, 0.3, 0.1), color, 0, 0.15), part(box(0.14, 0.1, 0.004), '#f1ede2', 0, 0.17, 0.052),
    part(new THREE.TorusGeometry(0.07, 0.008, 5, 10, Math.PI), '#e9e2cf', 0, 0.3, 0.03), part(new THREE.TorusGeometry(0.07, 0.008, 5, 10, Math.PI), '#e9e2cf', 0, 0.3, -0.03));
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

// 一疊鈔票。rubber：用橡皮筋捆（客人自己帶來的），不然是銀行的紙帶。鈔票是玩具鈔，見上面的圖
export function makeCash({ rubber = false } = {}) {
  const band = rubber
    ? [part(box(0.004, 0.036, 0.078), '#b5651d', -0.03, 0.0172), part(box(0.004, 0.036, 0.078), '#b5651d', 0.034, 0.0172)]
    : [part(box(0.032, 0.036, 0.077), '#faf6eb', 0, 0.0172), part(box(0.018, 0.002, 0.018), '#d7141a', 0, 0.036)];
  return lump(sheet(0.155, 0.033, 0.074, DOCS.bill, DOCS.bill, '#9dbdd4'), ...band);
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

// ---------- 分行日常道具 ----------
// 尺寸用公尺，桌面道具放在 y=0，標籤與面板朝 +Z。
const propTextureCache = new Map();

function propTexture(key, create) {
  if (!propTextureCache.has(key)) propTextureCache.set(key, create());
  return propTextureCache.get(key);
}

function propMesh(group, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

function propBox(group, material, width, height, depth, x, y, z) {
  return propMesh(group, new THREE.BoxGeometry(width, height, depth), material, x, y, z);
}

function propCylinder(group, material, top, bottom, height, x, y, z, segments = 12) {
  return propMesh(group, new THREE.CylinderGeometry(top, bottom, height, segments), material, x, y, z);
}

function propLabel(group, texture, width, height, x, y, z) {
  const label = propMesh(group, new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }), x, y, z);
  label.castShadow = false;
  return label;
}

function bagHandle(halfWidth, rise) {
  const outline = new THREE.Shape();
  outline.moveTo(-halfWidth, 0);
  outline.lineTo(-halfWidth * 0.91, rise * 0.66);
  outline.quadraticCurveTo(-halfWidth * 0.78, rise, 0, rise);
  outline.quadraticCurveTo(halfWidth * 0.78, rise, halfWidth * 0.91, rise * 0.66);
  outline.lineTo(halfWidth, 0);
  outline.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-halfWidth * 0.65, rise * 0.14);
  hole.lineTo(halfWidth * 0.65, rise * 0.14);
  hole.quadraticCurveTo(halfWidth * 0.68, rise * 0.76, 0, rise * 0.76);
  hole.quadraticCurveTo(-halfWidth * 0.68, rise * 0.76, -halfWidth * 0.65, rise * 0.14);
  outline.holes.push(hole);
  const geometry = new THREE.ShapeGeometry(outline, 5);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / (2 * halfWidth) + 0.5, uv.getY(i) / rise);
  }
  return geometry;
}

export function makeLunchBento({ open = false, bites = 0 } = {}) {
  const group = new THREE.Group();
  const paper = std(0xf0d9af, 0.87);
  propBox(group, paper, 0.19, 0.008, 0.145, 0, 0.004, 0);
  if (!open) {
    propBox(group, paper, 0.19, 0.039, 0.145, 0, 0.0275, 0);
    propBox(group, std(0xd32032), 0.007, 0.042, 0.148, 0, 0.028, 0);
    const stripes = propTexture('便當提袋', () => canvasTexture(64, 32, (g, w, h) => {
      g.fillStyle = '#ffd1d7'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ec4560';
      for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 6, h);
    }));
    const plastic = std(0xffffff, 0.35, { map: stripes, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    const bag = propMesh(group, new THREE.CylinderGeometry(1, 1, 0.056, 4, 1, true, Math.PI / 4),
      plastic, 0, 0.028, 0);
    bag.scale.set(0.15, 1, 0.12);
    bag.castShadow = false;
    const handle = bagHandle(0.079, 0.055);
    for (const z of [-0.082, 0.082]) propMesh(group, handle, plastic, 0, 0.051, z).castShadow = false;
    return group;
  }

  for (const x of [-0.091, 0.091]) propBox(group, paper, 0.008, 0.033, 0.145, x, 0.024, 0);
  for (const z of [-0.069, 0.069]) propBox(group, paper, 0.174, 0.033, 0.007, 0, 0.024, z);
  propBox(group, std(0xfffcf1, 0.82), 0.122, 0.026, 0.117, -0.023, 0.021, 0);
  if (bites < 2) {
    const pork = propMesh(group, new THREE.DodecahedronGeometry(1), std(0xa45925, 0.84), -0.026, 0.043, 0.019);
    pork.name = 'porkChop';
    pork.scale.set(0.06, 0.016, 0.037);
    pork.rotation.y = -0.2;
  }
  if (bites < 1) {
    const egg = propMesh(group, new THREE.SphereGeometry(0.022, 9, 6), std(0x79441e, 0.52), 0.054, 0.023, 0.031);
    egg.name = 'braisedEgg';
    egg.scale.set(0.88, 0.82, 1.05);
    egg.rotation.y = 0.4;
  }
  const vegetables = [[0xd75d32, 0.039, -0.031], [0xffcd3a, 0.064, -0.029], [0x64a344, 0.054, -0.052]];
  for (const [color, x, z] of vegetables) {
    const pieces = propMesh(group, new THREE.DodecahedronGeometry(0.015), std(color), x, 0.02, z);
    pieces.scale.set(1, 0.85, 0.86);
  }
  propBox(group, std(0xb59659), 0.027, 0.011, 0.018, 0.064, 0.014, -0.005).rotation.y = -0.25;
  return group;
}

export function makeCrackers() {
  const group = new THREE.Group();
  const wrapper = std(0xe5b947, 0.44);
  propBox(group, wrapper, 0.145, 0.03, 0.046, 0, 0.015, 0);
  for (const x of [-0.077, 0.077]) propBox(group, std(0xc8a04a), 0.014, 0.005, 0.046, x, 0.007, 0);
  const print = propTexture('蘇打餅乾', () => canvasTexture(256, 80, (g, w, h) => {
    g.fillStyle = '#f9e8a4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#216643'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8);
    g.font = `900 36px ${FONT}`; g.fillText('蘇打餅乾', 17, 52);
    g.fillStyle = '#c59436'; g.fillRect(192, 19, 44, 42);
    g.fillStyle = '#734a26';
    for (let y = 27; y <= 52; y += 9) {
      for (let x = 200; x <= 227; x += 9) g.fillRect(x, y, 2, 2);
    }
  }));
  propLabel(group, print, 0.143, 0.044, 0, 0.0301, 0).rotation.x = -Math.PI / 2;
  return group;
}

export function makeStomachMeds() {
  const group = new THREE.Group();
  propCylinder(group, std(0xe9e3cf), 0.025, 0.027, 0.057, 0, 0.0285, 0);
  propCylinder(group, std(0x27736c), 0.026, 0.026, 0.014, 0, 0.064, 0, 16);
  const label = propTexture('胃藥', () => textTexture('胃藥', { w: 128, h: 80, size: 36, bg: '#fffefa', fg: '#27736c' }));
  propLabel(group, label, 0.042, 0.025, 0, 0.031, 0.027);
  return group;
}

export function makePauseSign() {
  const group = new THREE.Group();
  const plastic = std(0x245c45);
  propBox(group, plastic, 0.246, 0.014, 0.063, 0, 0.007, 0);
  propBox(group, plastic, 0.24, 0.12, 0.012, 0, 0.071, 0.004);
  const print = propTexture('暫停受理', () => canvasTexture(512, 252, (g, w, h) => {
    g.fillStyle = '#275a44'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e7dbc0'; g.lineWidth = 5; g.strokeRect(12, 12, w - 24, h - 24);
    g.textAlign = 'center'; g.fillStyle = '#fff9e9';
    g.font = `900 96px ${FONT}`; g.fillText('暫停受理', w / 2, 123);
    g.font = `700 42px ${FONT}`; g.fillText('請洽其他櫃檯', w / 2, 199);
  }));
  propLabel(group, print, 0.231, 0.111, 0, 0.071, 0.0101);
  return group;
}

export function makePatrolBox() {
  const group = new THREE.Group();
  const enamel = std(0x4f6866, 0.48, { metalness: 0.33 });
  const steel = std(0xbdc6c4, 0.4, { metalness: 0.56 });
  propBox(group, enamel, 0.24, 0.161, 0.076, 0, 0.315, 0);
  propBox(group, enamel, 0.227, 0.146, 0.009, 0, 0.315, 0.04);
  const boxLabel = propTexture('巡邏箱', () => textTexture('巡邏箱', { w: 256, h: 112, size: 64, bg: '#e6ece5', fg: '#28453d' }));
  propLabel(group, boxLabel, 0.164, 0.069, 0, 0.332, 0.045);
  propCylinder(group, steel, 0.011, 0.011, 0.007, 0, 0.272, 0.047).rotation.x = Math.PI / 2;
  propBox(group, steel, 0.037, 0.046, 0.016, 0, 0.225, 0.017);
  propBox(group, std(0x765539), 0.164, 0.208, 0.012, 0, 0.104, 0.017);
  const log = propTexture('巡邏簽到表', () => canvasTexture(256, 320, (g, w, h) => {
    g.fillStyle = '#f3f0e4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#283d36'; g.textAlign = 'center';
    g.font = `900 38px ${FONT}`; g.fillText('巡邏簽到表', w / 2, 63);
    g.font = `700 22px ${FONT}`; g.fillText('日期　時間　簽名', w / 2, 98);
    g.fillStyle = '#738781';
    for (let y = 110; y < h - 10; y += 33) g.fillRect(12, y, w - 24, 2);
    for (const x of [12, 86, 162, w - 14]) g.fillRect(x, 110, 2, 201);
  }));
  propLabel(group, log, 0.149, 0.191, 0, 0.102, 0.0232);
  propBox(group, steel, 0.055, 0.022, 0.012, 0, 0.198, 0.026);
  const cordPath = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0.077, 0.219, 0.028),
    new THREE.Vector3(0.117, 0.121, 0.048),
    new THREE.Vector3(0.099, 0.109, 0.04),
  );
  propMesh(group, new THREE.TubeGeometry(cordPath, 8, 0.0019, 4), std(0x303337), 0, 0, 0);
  propCylinder(group, std(0x244678), 0.006, 0.004, 0.095, 0.098, 0.062, 0.04).rotation.z = -0.07;
  return group;
}

const drinkColors = [0xb6844f, 0x9e502e, 0xb97e42, 0x7a533a];
const strawColors = [0x277b66, 0xeea140, 0xbf394f, 0x615797];

function drinkParts() {
  return [
    { geometry: new THREE.CylinderGeometry(0.041, 0.029, 0.132, 12), material: std(0xffffff, 0.48), x: 0, y: 0.066, color: drinkColors },
    { geometry: new THREE.CylinderGeometry(0.043, 0.043, 0.005, 12), material: std(0xf2ecdb, 0.42), x: 0, y: 0.1345 },
    { geometry: new THREE.CylinderGeometry(0.003, 0.003, 0.174, 6), material: std(0xffffff, 0.46), x: 0.027, y: 0.106, angle: -0.15, color: strawColors },
  ];
}

export function makeDrinkCup() {
  const group = new THREE.Group();
  for (const part of drinkParts()) {
    if (part.color) part.material.color.setHex(part.color[0]);
    propMesh(group, part.geometry, part.material, part.x, part.y, 0).rotation.z = part.angle ?? 0;
  }
  return group;
}

export function makeDrinkBag(n = 4) {
  const group = new THREE.Group();
  const count = Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
  const cols = Math.ceil(Math.sqrt(Math.max(1, count)));
  const rows = Math.ceil(Math.max(1, count) / cols);
  const width = cols * 0.093 + 0.018;
  const depth = rows * 0.093 + 0.018;
  const plastic = std(0xe2f0ec, 0.3, { side: THREE.DoubleSide, transparent: true, opacity: 0.25, depthWrite: false });
  propBox(group, plastic, width, 0.005, depth, 0, 0.0025, 0).castShadow = false;
  const sides = propMesh(group, new THREE.CylinderGeometry(1, 0.97, 0.169, 4, 1, true, Math.PI / 4),
    plastic, 0, 0.087, 0);
  sides.scale.set(width / Math.SQRT2, 1, depth / Math.SQRT2);
  sides.castShadow = false;
  const handle = bagHandle(width * 0.39, 0.067);
  for (const z of [-depth / 2, depth / 2]) propMesh(group, handle, plastic, 0, 0.168, z).castShadow = false;
  if (!count) return group;

  const cupPart = new THREE.Object3D();
  const color = new THREE.Color();
  for (const part of drinkParts()) {
    const instances = new THREE.InstancedMesh(part.geometry, part.material, count);
    instances.castShadow = true;
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / cols);
      const cupsInRow = Math.min(cols, count - row * cols);
      const x = ((i % cols) - (cupsInRow - 1) / 2) * 0.093;
      const z = (row - (rows - 1) / 2) * 0.093;
      cupPart.position.set(x + part.x, part.y + 0.005, z);
      cupPart.rotation.z = part.angle ?? 0;
      cupPart.updateMatrix();
      instances.setMatrixAt(i, cupPart.matrix);
      if (part.color) instances.setColorAt(i, color.setHex(part.color[i % part.color.length]));
    }
    group.add(instances);
  }
  return group;
}

export function makeMicrowave() {
  const group = new THREE.Group();
  const white = std(0xf3f1e9, 0.43);
  propBox(group, white, 0.48, 0.267, 0.33, 0, 0.1465, 0);
  propBox(group, std(0x323637), 0.345, 0.208, 0.015, -0.052, 0.148, 0.169);
  const windowTexture = propTexture('微波爐窗', () => canvasTexture(256, 160, (g, w, h) => {
    const glass = g.createLinearGradient(0, 0, w, h);
    glass.addColorStop(0, '#555b5c'); glass.addColorStop(1, '#262b30');
    g.fillStyle = glass; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a1f22';
    for (let y = 5; y < h; y += 6) {
      for (let x = 5; x < w; x += 6) g.fillRect(x, y, 2, 2);
    }
  }));
  const window = propBox(group, std(0xffffff, 0.36, { map: windowTexture, emissive: 0x000000 }),
    0.316, 0.171, 0.005, -0.057, 0.148, 0.179);
  group.userData.window = window;
  propBox(group, white, 0.015, 0.133, 0.017, 0.112, 0.15, 0.185);
  const display = propTexture('微波爐時間', () => textTexture('0:00', { w: 128, h: 72, size: 38, bg: '#172424', fg: '#a7d7b2' }));
  propLabel(group, display, 0.07, 0.037, 0.18, 0.219, 0.1651);
  const knobs = std(0xd3d4ce, 0.42);
  for (const y of [0.151, 0.084]) propCylinder(group, knobs, 0.023, 0.025, 0.015, 0.18, y, 0.173).rotation.x = Math.PI / 2;
  for (const x of [-0.192, 0.192]) propBox(group, std(0x383c3c), 0.07, 0.013, 0.258, x, 0.0065, 0);
  return group;
}

export function makeOrangeBag() {
  const group = new THREE.Group();
  const oranges = [[-0.06, 0.036, 0.04], [0, 0.036, 0.045], [0.058, 0.036, 0.034],
    [-0.044, 0.036, -0.019], [0.026, 0.036, -0.033], [-0.027, 0.086, 0.012], [0.035, 0.083, -0.014]];
  const fruitGeometry = new THREE.SphereGeometry(0.035, 9, 6);
  for (const [i, [x, y, z]] of oranges.entries()) {
    const fruit = propMesh(group, fruitGeometry, std(i % 2 ? 0xf49822 : 0xe98213, 0.69), x, y, z);
    fruit.scale.y = 0.94;
  }
  const net = propTexture('橘子網袋', () => canvasTexture(256, 128, (g, w, h) => {
    g.strokeStyle = '#d42b32'; g.lineWidth = 2;
    for (let x = -h; x < w + h; x += 16) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke();
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x - h, h); g.stroke();
    }
  }));
  const sack = propMesh(group, new THREE.SphereGeometry(1, 14, 8),
    std(0xffffff, 0.78, { map: net, alphaTest: 0.5, side: THREE.DoubleSide }), 0, 0.071, 0.003);
  sack.scale.set(0.108, 0.071, 0.091);
  sack.castShadow = false;
  propCylinder(group, std(0xc91824), 0.01, 0.014, 0.022, 0, 0.146, 0.003, 8);
  return group;
}

export function makeCalendarRoll() {
  const group = new THREE.Group();
  const paper = std(0xf7eed7, 0.83);
  propCylinder(group, paper, 0.035, 0.035, 0.346, 0, 0.035, 0, 16).rotation.z = Math.PI / 2;
  const end = propTexture('日曆卷面', () => canvasTexture(128, 128, (g) => {
    g.fillStyle = '#e3cfaa'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#af976e'; g.lineWidth = 2;
    for (const r of [13, 22, 34, 46, 56]) {
      g.beginPath(); g.arc(64, 64, r, 0, Math.PI * 2); g.stroke();
    }
  }));
  const endMaterial = new THREE.MeshStandardMaterial({ map: end, roughness: 0.78 });
  for (const x of [-0.174, 0.174]) {
    const cap = propMesh(group, new THREE.CircleGeometry(0.034, 16), endMaterial, x, 0.035, 0);
    cap.rotation.y = Math.sign(x) * Math.PI / 2;
  }
  propCylinder(group, std(0x265a45), 0.0358, 0.0358, 0.094, 0, 0.036, 0, 16).rotation.z = Math.PI / 2;
  const band = propTexture('桂圓銀行日曆束帶', () => textTexture('桂圓銀行', { w: 256, h: 80, size: 50, bg: '#265a45', fg: '#ffedb1' }));
  propLabel(group, band, 0.092, 0.029, 0, 0.055, 0.0314).rotation.x = -Math.PI / 6;
  return group;
}

export function makeRedEnvelopes() {
  const group = new THREE.Group();
  const paper = std(0xb91a28, 0.76);
  for (let i = 0; i < 5; i++) {
    const envelope = propBox(group, paper, 0.088, 0.003, 0.153, (i - 2) * 0.011, 0.0015 + i * 0.0034, 0);
    envelope.rotation.y = (i - 2) * 0.18;
  }
  const print = propTexture('紅包袋', () => canvasTexture(160, 256, (g, w, h) => {
    g.fillStyle = '#d12232'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#edb743'; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#ffe286'; g.textAlign = 'center';
    g.font = `900 78px ${FONT}`; g.fillText('福', w / 2, 144);
    g.font = `700 25px ${FONT}`; g.fillText('桂圓銀行', w / 2, 207);
  }));
  const face = propLabel(group, print, 0.084, 0.148, 0.022, 0.0168, 0);
  face.rotation.set(-Math.PI / 2, 0, 0.36);
  return group;
}

export function makeCoinBag() {
  const group = new THREE.Group();
  const sack = propMesh(group, new THREE.SphereGeometry(1, 11, 7), std(0xbc9d70, 0.94), 0, 0.054, 0);
  sack.scale.set(0.092, 0.054, 0.074);
  const seam = propMesh(group, new THREE.TorusGeometry(0.072, 0.002, 4, 11), std(0x9a7952, 0.92), 0, 0.019, 0);
  seam.rotation.x = Math.PI / 2;
  seam.scale.x = 1.22;
  propCylinder(group, std(0xbc9d70, 0.94), 0.028, 0.02, 0.049, 0.002, 0.102, 0, 8);
  propCylinder(group, std(0x664c35, 0.88), 0.027, 0.027, 0.008, 0.002, 0.098, 0, 10);
  propCylinder(group, std(0x644d37, 0.9), 0.021, 0.019, 0.001, 0.002, 0.127, 0, 9);
  const metals = [std(0xbebeb7, 0.38, { metalness: 0.73 }), std(0xc9914f, 0.37, { metalness: 0.69 }), std(0xe2c06e, 0.37, { metalness: 0.68 })];
  const coins = [[0.001, 0.128, 0.005, 0.01], [0.016, 0.129, -0.005, 0.009], [-0.008, 0.129, -0.009, 0.011],
    [0.085, 0.003, 0.049, 0.012], [0.109, 0.002, 0.063, 0.01], [0.074, 0.002, 0.074, 0.009], [0.099, 0.002, 0.081, 0.011]];
  for (const [i, [x, y, z, radius]] of coins.entries()) {
    propCylinder(group, metals[i % metals.length], radius, radius, 0.003, x, y, z);
  }
  return group;
}

export function makeDeskPhone() {
  const group = new THREE.Group();
  const body = std(0x272c2d, 0.59);
  propBox(group, body, 0.198, 0.043, 0.162, 0, 0.0215, 0);
  const buttons = propTexture('桌上電話鍵盤', () => canvasTexture(160, 192, (g, w, h) => {
    g.fillStyle = '#343a3c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6e8a80'; g.fillRect(16, 10, 128, 35);
    g.textAlign = 'center'; g.font = '700 20px sans-serif';
    for (const [i, key] of [...'123456789＊0＃'].entries()) {
      const x = 12 + (i % 3) * 48;
      const y = 55 + Math.floor(i / 3) * 33;
      g.fillStyle = '#656b6b'; g.fillRect(x, y, 41, 28);
      g.fillStyle = '#f7f5e9'; g.fillText(key, x + 20, y + 22);
    }
  }));
  propLabel(group, buttons, 0.104, 0.126, 0.036, 0.0431, 0.004).rotation.x = -Math.PI / 2;
  const handset = std(0x141819, 0.45);
  propBox(group, handset, 0.033, 0.025, 0.13, -0.061, 0.067, 0);
  for (const z of [-0.059, 0.059]) propBox(group, handset, 0.049, 0.036, 0.038, -0.061, 0.061, z);
  const lamp = propBox(group, std(0x9a141a, 0.35, { emissive: 0xea1925, emissiveIntensity: 0.22 }),
    0.023, 0.007, 0.009, 0.073, 0.045, -0.069);
  group.userData.lamp = lamp;
  return group;
}

export function makeAlarmButton() {
  const group = new THREE.Group();
  const yellow = std(0xe8b92f, 0.56);
  propBox(group, yellow, 0.124, 0.045, 0.097, 0, 0.0225, 0);
  propCylinder(group, std(0x303135), 0.022, 0.022, 0.006, 0, 0.048, -0.013);
  const red = std(0xce2027, 0.42);
  propCylinder(group, red, 0.016, 0.015, 0.016, 0, 0.055, -0.013);
  propCylinder(group, red, 0.031, 0.026, 0.014, 0, 0.067, -0.013);
  const print = propTexture('警民連線', () => textTexture('警民連線', { w: 256, h: 80, size: 48, bg: '#f4cf4c', fg: '#372a1b' }));
  propLabel(group, print, 0.108, 0.029, 0, 0.023, 0.0486);
  return group;
}

export function makeBillStack(n = 40) {
  const group = new THREE.Group();
  const count = Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
  if (!count) return group;
  const height = Math.min(count, 600) * 0.00075;
  const side = propTexture('繳費單紙邊', () => canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#f1ecdd'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9c2b0';
    for (let y = 1; y < h; y += 4) g.fillRect(0, y, w, 1);
  }));
  const print = propTexture('繳費單', () => canvasTexture(192, 320, (g, w, h) => {
    g.fillStyle = '#fbf8ec'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#435f67'; g.fillRect(0, 0, w, 56);
    g.fillStyle = '#fcf8ec'; g.textAlign = 'center';
    g.font = `900 34px ${FONT}`; g.fillText('繳費單', w / 2, 41);
    g.fillStyle = '#435f67'; g.font = `700 19px ${FONT}`;
    g.fillText('本期費用明細', w / 2, 94);
    for (let y = 109; y <= 220; y += 27) g.fillRect(14, y, w - 28, 2);
    for (let x = 21; x < w - 20; x += 5) g.fillRect(x, 245, 1 + (x % 3), 42);
  }));
  const edge = std(0xffffff, 0.85, { map: count > 1 ? side : null });
  propBox(group, edge, 0.128, height, 0.208, 0, height / 2, 0);
  propLabel(group, print, 0.127, 0.207, 0, height + 0.0001, 0).rotation.x = -Math.PI / 2;
  return group;
}

export function makeNotebook() {
  const group = new THREE.Group();
  const cover = std(0x304e68, 0.75);
  propBox(group, cover, 0.091, 0.003, 0.139, 0, 0.0015, 0);
  propBox(group, std(0xf1e9d6, 0.85), 0.086, 0.01, 0.134, 0, 0.008, 0.001);
  propBox(group, cover, 0.091, 0.003, 0.139, 0, 0.0145, 0);
  propBox(group, cover, 0.09, 0.014, 0.005, 0, 0.008, -0.067);
  const print = propTexture('勤務筆記', () => textTexture('勤務筆記', { w: 192, h: 96, size: 33, bg: '#e5ddbb', fg: '#283f55', pad: 12 }));
  propLabel(group, print, 0.066, 0.032, 0, 0.0161, -0.013).rotation.x = -Math.PI / 2;
  const pen = propCylinder(group, std(0x1b2434, 0.45), 0.004, 0.003, 0.101, 0.035, 0.02, 0.006, 8);
  pen.rotation.x = Math.PI / 2;
  return group;
}

export function makePhoneProp() {
  const group = new THREE.Group();
  propBox(group, std(0x272b31, 0.42), 0.078, 0.15, 0.009, 0, 0.075, 0);
  const camera = propTexture('錄影手機', () => canvasTexture(128, 256, (g, w, h) => {
    g.fillStyle = '#11171b'; g.fillRect(0, 0, w, h);
    const preview = g.createLinearGradient(0, 0, w, h);
    preview.addColorStop(0, '#52696a'); preview.addColorStop(1, '#203936');
    g.fillStyle = preview; g.fillRect(0, 29, w, h - 70);
    g.strokeStyle = '#d8dbd9'; g.lineWidth = 2; g.strokeRect(46, 96, 36, 35);
    g.fillStyle = '#ec3c47'; g.beginPath(); g.arc(w / 2, h - 20, 12, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#eed8d6'; g.textAlign = 'center'; g.font = `700 16px ${FONT}`; g.fillText('錄影', w / 2, 21);
  }));
  propLabel(group, camera, 0.071, 0.144, 0, 0.075, 0.0046);
  propBox(group, std(0x6d737d, 0.53), 0.004, 0.02, 0.005, 0.039, 0.102, 0);
  propCylinder(group, std(0x18283f, 0.23), 0.009, 0.009, 0.002, 0.023, 0.132, -0.0055, 10).rotation.x = Math.PI / 2;
  return group;
}
