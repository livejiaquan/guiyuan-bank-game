// 桌上那張單子：照這位客人的案件填（業務、戶名、金額、日期），跟螢幕、證件、他講的話是同一份資料。
// 有的人會寫錯一個字：戶名跟證件不一樣，或金額跟螢幕不一樣，要自己看出來。
// TODO(待真櫃員校對)：憑條上的欄位名稱和排版是示意，不是照哪一家銀行的單子畫的。
import * as THREE from 'three';
import { FONT } from '../scene/textures.js';
import { TODAY } from './today.js';
import { words } from './casebook.js';

const W = 336, H = 464; let art = null; // 桌上一次只有一張，畫布、貼圖、材質都重複用
export function fillForm(form, p) {
  if (!art) { const c = document.createElement('canvas'); c.width = W; c.height = H; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; art = { g: c.getContext('2d'), map, mat: new THREE.MeshStandardMaterial({ map, roughness: 0.75 }), geo: new THREE.PlaneGeometry(0.16, 0.22).rotateX(-Math.PI / 2) }; }
  const { g } = art, INK = /存|開戶/.test(p.biz) ? '#1f4f7a' : '#164536', T = (t, x, y, px, color = INK, w = 800) => { g.font = `${w} ${px}px ${FONT}`; g.fillStyle = color; g.fillText(t, x, y, W - x - 16); };
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fcfbf7'; g.fillRect(0, 0, W, H); g.fillStyle = INK; g.fillRect(0, 0, W, 50);
  T(`桂圓銀行 ${p.biz}${/^(存|提|匯|換|繳|跨|硬)/.test(p.biz) ? '憑條' : '申請書'}`, 16, 34, 23, '#fff', 900);
  g.strokeStyle = INK; g.lineWidth = 2;
  [['日期', TODAY.roc], ['戶名', p.name], ...(p.sum ? [['新臺幣', words(p.sum)], ['', `NT$ ${p.sum.toLocaleString('en-US')}`]] : [['事項', p.biz]])].forEach(([k, v], i) => {
    const y = 66 + i * 54; g.strokeRect(14, y, W - 28, 54); g.strokeRect(14, y, 80, 54); T(k, 22, y + 35, 18); T(v, 104, y + 37, k === '戶名' ? 28 : 22, '#26303a', 700);
  });
  if (p.was) { // 金額塗掉重寫的
    g.strokeStyle = '#111'; g.lineWidth = 9; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(102, 188 + k * 7); g.lineTo(306, 210 - k * 5); g.stroke(); }
    T('改：三百萬啦！', 34, 330, 32, '#d7141a', 900);
  }
  g.strokeStyle = '#d7141a'; g.lineWidth = 3; g.strokeRect(W - 122, H - 118, 104, 84); T('櫃員核章處', W - 114, H - 70, 17, '#d7141a');
  g.fillStyle = '#222'; for (let x = 22; x < 180; x += 5) g.fillRect(x, H - 100, x % 3 + 2, 46);
  art.map.needsUpdate = true;
  const top = new THREE.Mesh(art.geo, art.mat); top.position.y = 0.0034; top.receiveShadow = true; form.add(top);
}
