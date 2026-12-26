// 桌上那張單子：照這位客人的案件填（業務、戶名、金額、日期），跟螢幕、證件、他講的話是同一份資料。
// 有的人會寫錯（faults.js 的 FORM），要自己拿起來看、跟證件和螢幕對一對。
// TODO(待真櫃員校對)：憑條上的欄位名稱和排版是示意，不是照哪一家銀行的單子畫的。
import { FONT } from '../scene/textures.js';
import { art, lay, circle } from './documents.js';
export * from './faults.js';
export * from './inspect.js';
export * from './documents.js';
export * from './choose.js';
export { identify, bornText } from './identity.js';

const W = 336, H = 464, K = 1.4; let sheet = null; // 桌上一次只有一張，畫布、貼圖、材質都重複用
const RING = { name: [16, 118, 304, 58], someone: [16, 118, 304, 58], date: [16, 64, 304, 58], digits: [16, 172, 304, 112], sum: [16, 172, 304, 112], over: [16, 172, 304, 158], white: [16, 228, 304, 54] };
export function paintForm(p, ring = false) {
  sheet ??= art(W * K, H * K, 0.16, 0.22, 0.75);
  const { g } = sheet, INK = /存|開戶/.test(p.biz) ? '#1f4f7a' : '#164536', T = (t, x, y, px, color = INK, w = 800) => { g.font = `${w} ${px}px ${FONT}`; g.fillStyle = color; g.fillText(t, x, y, W - x - 16); };
  g.setTransform(K, 0, 0, K, 0, 0); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fcfbf7'; g.fillRect(0, 0, W, H); g.fillStyle = INK; g.fillRect(0, 0, W, 50);
  T(`桂圓銀行 ${p.biz}${/存款|^(提|匯|換|繳|跨|硬)/.test(p.biz) ? '憑條' : '申請書'}`, 16, 34, 23, '#fff', 900);
  g.strokeStyle = INK; g.lineWidth = 2;
  [['日期', p.date], ['戶名', p.name], ...(p.sum ? [['新臺幣', p.words], ['', `NT$ ${p.num}`]] : [['事項', p.biz]]), ...(p.extra ? [p.extra] : [])].forEach(([k, v], i) => {
    const y = 66 + i * 54; g.strokeRect(14, y, W - 28, 54); g.strokeRect(14, y, 80, 54); T(k, 22, y + 35, 18); T(v, 104, y + 37, k === '戶名' ? 30 : k === '日期' ? 26 : 23, '#26303a', 700);
  });
  if (p.over) { // 金額劃掉，旁邊自己改
    g.strokeStyle = '#111'; g.lineWidth = 3; for (const y of [196, 204]) { g.beginPath(); g.moveTo(100, y); g.lineTo(104 + Math.min(200, p.words.length * 22), y - 4); g.stroke(); }
    T(p.over, 34, 318, 24, '#1b3a8c', 700);
  }
  if (p.white) { g.fillStyle = '#fff'; g.fillRect(98, 234, 212, 36); g.strokeStyle = '#d5d2c6'; g.lineWidth = 1; g.strokeRect(98, 234, 212, 36); T(`NT$ ${p.num}`, 106, 261, 23, '#1b3a8c', 700); }
  g.strokeStyle = '#d7141a'; g.lineWidth = 3; g.strokeRect(W - 122, H - 118, 104, 84); T('櫃員核章處', W - 114, H - 70, 17, '#d7141a');
  g.fillStyle = '#222'; for (let x = 22; x < 180; x += 5) g.fillRect(x, H - 100, x % 3 + 2, 46);
  if (ring && RING[p.flaw]) circle(g, RING[p.flaw]);
  sheet.map.needsUpdate = true;
}
export function fillForm(form, p) { paintForm(p); lay(sheet, form, 0.0034); }
