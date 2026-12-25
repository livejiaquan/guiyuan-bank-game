// 桌上那幾張文件怎麼畫：身分證、駕照、居留證、健保卡、拿錯的卡、存摺。資料全部來自 identity.js 的同一份。
// 每一種只有一張畫布，換客人就重畫，不會越玩越多。都壓「遊戲道具」「SAMPLE」，號碼格式故意不對。
// 哪裡不對只改一個地方（faults.js 的 CARD）：照片、期限、出生年，每一種都在固定的位置，手機不放大也看得到。
import * as THREE from 'three';
import { FONT } from '../scene/textures.js';
import { stranger, farYear, longAgo, NOW } from './identity.js';
import { CARD } from './faults.js';
import { film, sketch, tidy, shoot, PW, PH } from './portrait.js';

export const W = 504, H = 318; // 卡片的畫布
const box = { name: [12, 62, 306, 62], birth: [12, 126, 306, 58], until: [12, 186, 306, 56], photo: [324, 60, 170, 200], all: [8, 8, W - 16, H - 16] };

// 一張畫布＋貼圖＋材質＋一片貼在紙上的平面，共用
export function art(w, h, pw, ph, rough = 0.6) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(pw, ph).rotateX(-Math.PI / 2); geo.userData.keep = true;
  return { g: c.getContext('2d'), map, mat: new THREE.MeshStandardMaterial({ map, roughness: rough }), geo };
}
export function lay(a, onto, y) { const top = new THREE.Mesh(a.geo, a.mat); top.position.y = y; top.receiveShadow = true; onto.add(top); return top; }
const write = (g, w) => (t, x, y, px, c = '#1a2530', weight = 800, room = w - x - 10) => { g.font = `${weight} ${px}px ${FONT}`; g.fillStyle = c; g.fillText(t, x, y, room); };
// 紅筆圈起來：繞兩圈，像真的用手畫的
export function circle(g, [x, y, w, h]) {
  g.save(); g.strokeStyle = '#e0141b'; g.lineCap = 'round'; g.lineWidth = 7;
  for (const [k, a] of [[0, -0.02], [7, 0.025]]) { g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w / 2 + k, h / 2 + k * 0.7, a, 0.3, 6.5); g.stroke(); }
  g.restore();
}

// ---------- 這位拿出來的是哪一張、上面寫什麼 ----------
// 回傳的東西就是畫出來的東西：測試拿它跟本人、單子、螢幕比。bad：哪一格不對（圈的地方）
const NAMED = { id: '國民身分證', drive: '汽車駕駛執照', arc: '外僑居留證', nhi: '健康保險卡' };
export function cardOf(p, person, born, fault = null) {
  const me = { kind: p.card, title: NAMED[p.card], name: p.name, sex: p.sex, birth: p.birth, year: p.year, until: p.card === 'id' ? '' : p.until, addr: p.addr, no: p.no, issued: p.issued, foreign: p.foreign, photo: tidy(person, born), bad: null };
  if (fault?.kind !== 'card') return me;
  const id = fault.id, wrong = CARD.find((f) => f.id === id).wrong, other = id === 'other' || id === 'photo' ? stranger(p) : null; let x = '';
  if (id === 'other') { Object.assign(me, { kind: 'id', title: NAMED.id, name: x = other.name, sex: other.sex, birth: other.birth, year: other.year, until: '', addr: other.addr, no: other.no, issued: other.issued, photo: other.born, bad: 'photo' }); }
  else if (id === 'photo') Object.assign(me, { photo: other.born, bad: 'photo' });
  else if (id === 'expired') { x = longAgo(p); Object.assign(me, { kind: p.foreign ? 'arc' : 'drive', title: NAMED[p.foreign ? 'arc' : 'drive'], until: x, bad: 'until' }); } // 身分證沒有期限，會過期的是駕照
  else if (id === 'year') { me.year = farYear(p); x = String(me.year); me.birth = me.birth.replace(/^\d+/, p.foreign ? me.year + 1911 : me.year); me.bad = 'birth'; }
  else Object.assign(me, { past: p.year + 9, kind: id, title: FAKE[id][2], birth: '', year: null, until: '', photo: null, bad: 'all', name: id === 'pet' ? '旺財' : p.name });
  me.wrong = wrong.replace('{x}', x); return me;
}

// ---------- 拿錯的卡 ----------
const FAKE = { // 底色、標題列、標題、姓名下面兩行、照片
  market: ['#fff0a6', '#1464b8', '好鄰居超市 會員卡', ['紅利　87 點', '特價排骨折 5 元'], 'cabbage'],
  pet: ['#fbe9d2', '#a8602c', '寵物登記證', ['品種　米克斯', '專長　握手、裝死'], 'dog'],
  drawn: ['#fffdf6', '#fffdf6', '國民身分正', ['出生　我生日那天', '發證　我自己'], 'stick'],
  gym: ['#23272f', '#e0483a', '鐵牛健身房 會員證', ['加入　3 年', '來過　1 次'], 'arm'],
  school: ['#e9f3e2', '#3f7d3a', '桂圓國小 學生證', ['班級　三年二班'], 'kid'],
};
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const FACE = {
  cabbage(g) { disc(g, 272, 116, 40, '#4c9a3f'); disc(g, 272, 118, 29, '#86c46a'); disc(g, 272, 122, 17, '#c4e3a4'); g.strokeStyle = '#e8f5d6'; g.lineWidth = 3; for (const a of [-1, -0.5, 0, 0.5, 1]) { g.beginPath(); g.moveTo(272, 150); g.quadraticCurveTo(272 + a * 20, 122, 272 + a * 34, 92); g.stroke(); } },
  dog(g) { disc(g, 272, 176, 40, '#b9824a'); disc(g, 272, 112, 28, '#c99257'); g.fillStyle = '#7a4d24'; for (const x of [242, 290]) { g.beginPath(); g.ellipse(x + 6, 106, 9, 22, 0, 0, 7); g.fill(); } disc(g, 262, 106, 4, '#1d1a17'); disc(g, 282, 106, 4, '#1d1a17'); disc(g, 272, 122, 12, '#f1ddc2'); disc(g, 272, 117, 5, '#1d1a17'); g.fillStyle = '#e8748a'; g.fillRect(268, 129, 8, 11); },
  stick(g) { g.strokeStyle = '#2a3f8f'; g.lineWidth = 3; g.beginPath(); g.arc(272, 98, 20, 0, 7); g.moveTo(272, 118); g.lineTo(272, 156); g.moveTo(246, 134); g.lineTo(298, 130); g.moveTo(262, 104); g.quadraticCurveTo(272, 114, 284, 103); g.stroke(); disc(g, 265, 94, 2.5, '#2a3f8f'); disc(g, 280, 94, 2.5, '#2a3f8f'); },
  arm(g) { disc(g, 272, 176, 40, '#e0483a'); disc(g, 272, 104, 22, '#d8b496'); g.fillStyle = '#e0483a'; g.fillRect(250, 90, 44, 7); g.fillStyle = '#9aa3ad'; g.fillRect(238, 148, 68, 6); for (const x of [234, 302]) g.fillRect(x, 138, 9, 26); },
  kid(g) { disc(g, 272, 176, 38, '#f0c93c'); disc(g, 272, 112, 27, '#e2bd9d'); g.fillStyle = '#2b2622'; g.beginPath(); g.arc(272, 106, 28, Math.PI, 0); g.fill(); g.fillRect(245, 102, 54, 7); disc(g, 262, 116, 3, '#1d1a17'); disc(g, 282, 116, 3, '#1d1a17'); },
};
function drawFake(g, c) {
  const [bg, bar, title, rows, face] = FAKE[c.kind], pen = c.kind === 'drawn', ink = pen ? '#2a3f8f' : c.kind === 'gym' ? '#f3f4f6' : '#1a2530', T = write(g, W);
  g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = bar; g.fillRect(0, 0, W, 58);
  T(title, 20, 41, 31, pen ? ink : '#fff', 900); T('遊戲道具', W - 112, 39, 21, pen ? '#8a8f9c' : '#ffd9a0');
  if (pen) { g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(7, 7, W - 14, H - 14); }
  g.save(); g.scale(1.5, 1.5); g.beginPath(); g.rect(218, 44, 112, 132); g.clip(); g.fillStyle = pen ? bg : '#fff'; g.fillRect(218, 44, 112, 132); FACE[face](g); g.restore();
  g.strokeStyle = pen ? ink : '#8fa3b5'; g.lineWidth = 3; g.strokeRect(327, 66, 168, 198);
  T('姓名', 20, 106, 22, ink, 700); T(c.name, 78, 112, 38, ink, 900, 240); [...rows, ...(c.kind === 'school' ? [`有效　民國 ${c.past} 年 6 月`] : [])].forEach((t, i) => T(t, 20, 170 + i * 44, 25, ink, 700, 300));
}

// ---------- 真的證件 ----------
const PAPER = { id: ['#e6eef2', '#2d5d88'], drive: ['#f6ead9', '#9a5a20'], arc: ['#ece7f3', '#5b4b8a'], nhi: ['#e4f1ec', '#1f8a7a'] };
function drawCard(g, c, kind = c.kind) {
  const [bg, bar] = PAPER[kind], T = write(g, W), [yy, mm, dd] = c.birth.split('/'), nhi = kind === 'nhi', era = c.foreign ? '西元' : '民國';
  g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = `${bar}2e`; g.lineWidth = 1.5;
  for (let y = 66; y < H; y += 12) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y - 8, W * 0.7, y + 8, W, y); g.stroke(); }
  g.fillStyle = bar; g.fillRect(0, 0, W, 58); T(NAMED[kind], 20, 41, 31, '#fff', 900); T('遊戲道具', W - 112, 39, 21, '#ffe0a8');
  T('姓名', 20, 104, 21, '#5a6672', 700); T(c.name, 74, 111, c.foreign ? 29 : 42, '#1a2530', 900, 246);
  T('出生', 20, 164, 21, '#5a6672', 700); T(`${era} ${+yy} 年`, 74, 167, 31, '#1a2530', 900, 168); T(`${+mm}/${+dd}`, 248, 166, 25, '#1a2530', 700, 70);
  if (nhi) { g.fillStyle = '#d9b24c'; g.beginPath(); g.roundRect(24, 190, 62, 46, 8); g.fill(); g.strokeStyle = '#9a7a26'; g.lineWidth = 2; g.strokeRect(40, 190, 30, 46); T(c.no.replace(/\D/g, '').padStart(12, '0').replace(/(\d{4})(?=\d)/g, '$1 '), 20, 284, 27, '#1f5d52', 800); }
  else {
    if (c.until) { T('有效', 20, 222, 21, '#5a6672', 700); T(`到 ${c.until}`, 74, 225, 31, '#1a2530', 900, 246); } else { T('住址', 20, 222, 21, '#5a6672', 700); T(c.addr, 74, 223, 23, '#1a2530', 700, 246); }
    T(c.no, 20, 284, 28, '#b51419', 900, 190); T(`發證 ${c.issued}`, 214, 282, 18, '#5a6672', 700, 106);
  }
  g.drawImage(film(), 330, 66, 158, 191); g.strokeStyle = '#8fa3b5'; g.lineWidth = 3; g.strokeRect(330, 66, 158, 191);
  g.save(); g.translate(W * 0.4, H * 0.66); g.rotate(-0.3); g.textAlign = 'center'; T('遊戲道具 SAMPLE', 0, 0, 42, 'rgba(200,30,40,0.15)', 900, 460); g.restore();
}

let front = null, second = null, book = null;
const clear = (g) => { g.textAlign = 'left'; g.textBaseline = 'alphabetic'; };
export function paintCard(c, ring = false) {
  front ??= art(W, H, 0.0855, 0.0535); const { g, map } = front; clear(g);
  FAKE[c.kind] ? drawFake(g, c) : drawCard(g, c); if (ring && c.bad) circle(g, box[c.bad]); map.needsUpdate = true;
}
export function fillCard(card, c) { paintCard(c); lay(front, card, 0.0045); }
export function fillNhi(card, c) { second ??= art(W, H, 0.0855, 0.0535); clear(second.g); drawCard(second.g, c, 'nhi'); second.map.needsUpdate = true; lay(second, card, 0.0045); }

// ---------- 存摺：封面有戶名帳號，內頁最後一筆的結餘就是螢幕上的餘額 ----------
const comma = (n) => Math.round(n).toLocaleString('en-US');
const TILE = { cover: [0, 0, 300, 420], pages: [300, 0, 600, 420] };
// 明細照他是什麼人：[摘要, 存入（正）或支出（負）大約幾元]
const LIFE = [
  [/移工/, [['薪資', 29500], ['跨國匯款', -15000], ['提款', -3000], ['手機費', -499]]],
  [/學生|大學生/, [['家裡匯入', 6000], ['提款', -1000], ['手搖飲', -65], ['打工薪資', 8400]]],
  [/阿嬤|阿伯|退休/, [['老人年金', 8110], ['提款', -3000], ['電費', -1268], ['女兒匯入', 5000]]],
  [/護理師/, [['薪資', 48600], ['大夜津貼', 3200], ['房租', -12000], ['提款', -2000]]],
  [/老闆|攤商|店|師傅|大戶/, [['貨款', 32000], ['進貨', -18400], ['水電費', -4260], ['存入', 26500]]],
  [/外送|計程車/, [['平台撥款', 11240], ['加油', -1050], ['提款', -3000], ['停車費', -240]]],
  [/./, [['薪資', 41200], ['信用卡款', -8650], ['提款', -3000], ['水電費', -1870]]],
];
export function pagesOf(p, balance, who = '') {
  const end = +String(balance).replace(/^NT\$ ?/, '').replace(/（.*$/, '').replace(/,/g, '') || 0, life = LIFE.find(([re]) => re.test(who || '人'))[1], k = p.year * 7 + p.no.length, days = [9, 8, 5, 3, 1];
  let bal = end; const rows = [];
  for (let i = 0; i < 5; i++) {
    let [what, n] = life[(k + i) % life.length]; n = Math.sign(n) * Math.max(1, Math.round(Math.abs(n) * (end > 5e6 ? 40 : 1) * (0.85 + ((k * (i + 3)) % 30) / 100))); // 大戶的進出也大
    if (n > 0 && n >= bal) { what = '利息'; n = Math.max(1, Math.floor(bal * 0.01)); if (n >= bal) { what = '提款'; n = -30; } } // 上一筆的結餘不會變成負的；已經見底的，上一筆就是領掉的
    if (n < 0 && end < 2000) n = -30 * (1 + i % 3);
    rows.unshift({ date: `${NOW[1]}/0${days[i]}`, what, out: n < 0 ? -n : 0, in: n > 0 ? n : 0, bal }); bal -= n;
  }
  return rows;
}
export function paintBook(p, balance, who) {
  if (!book) { book = art(900, 420, 0.098, 0.138); book.open = new THREE.PlaneGeometry(0.197, 0.137).rotateX(-Math.PI / 2); book.open.userData.keep = true; for (const [geo, [x, , w]] of [[book.geo, TILE.cover], [book.open, TILE.pages]]) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (x + uv.getX(i) * w) / 900); } }
  const { g, map } = book, T = write(g, 900); clear(g);
  g.fillStyle = '#1d6b4f'; g.fillRect(0, 0, 300, 420); g.strokeStyle = '#e8d48a'; g.lineWidth = 4; g.strokeRect(14, 14, 272, 392);
  g.textAlign = 'center'; T('桂圓銀行', 150, 92, 42, '#f3e6b0', 900, 250); T('活期儲蓄存款', 150, 130, 22, '#f3e6b0', 700, 250); T('存　摺', 150, 210, 50, '#f3e6b0', 900, 250); T('遊戲道具 SAMPLE', 150, 388, 18, '#cfe3d6', 700, 250);
  g.fillStyle = '#f7f4e6'; g.fillRect(28, 250, 244, 104); T(p.name, 150, 296, p.foreign ? 25 : 38, '#1d3b30', 900, 228); T(p.acct, 150, 336, 24, '#1d3b30', 800, 228);
  g.textAlign = 'left'; g.fillStyle = '#fbfaf2'; g.fillRect(300, 0, 600, 420); g.fillStyle = '#dfe9e2'; g.fillRect(300, 0, 600, 50); g.fillRect(300, 62, 600, 40);
  T(`${p.name}　${p.acct}`, 316, 35, 26, '#1d4a3c', 900, 560); ['日期', '摘要', '支出', '存入', '結餘'].forEach((t, i) => T(t, 316 + [0, 84, 226, 336, 446][i], 90, 22, '#1d4a3c', 800, 110));
  pagesOf(p, balance, who).forEach((r, i) => { const y = 142 + i * 54; if (i === 4) { g.fillStyle = '#fff3b8'; g.fillRect(300, y - 34, 600, 48); } [r.date, r.what, r.out ? comma(r.out) : '', r.in ? comma(r.in) : '', comma(r.bal)].forEach((t, k) => T(t, 316 + [0, 84, 226, 336, 446][k], y, k === 4 && i === 4 ? 27 : 23, '#30363c', k === 4 ? 900 : 700, [80, 136, 104, 104, 138][k])); });
  map.needsUpdate = true;
}
export function fillBook(m, open = false) { if (book) { const top = lay(book, m, open ? 0.0085 : 0.0066); if (open) top.geometry = book.open; } }

// ---------- 照片：走過來的路上先拍好（shift.beforeRender）；拍好再重畫證件 ----------
export function develop(s, renderer) {
  const d = s.svc?.docs; if (!d?.card.photo || d.shot) return;
  d.shot = true; try { d.seen = shoot(s, renderer, d.card.photo); } catch (e) { console.warn('[證件照]', e); sketch(d.card.photo.look ?? {}); }
  if (d.onDesk) { paintCard(d.card, d.ring); if (d.nhi) { clear(second.g); drawCard(second.g, d.nhi, 'nhi'); second.map.needsUpdate = true; } }
}
export { sketch };
