// 叫號顯示器（櫃檯上方）和每個窗口的號碼燈。兩者畫在同一張圖、合成一個 mesh，叫號時一起更新。
// 回傳的 draw(text, sub) 跟原本 leds.lobby 的用法一樣：shift.js 每次叫號呼叫 draw('A101', '請至 3 號櫃檯')，
// 2 號叫號是 draw('A105', '請至 2 號櫃檯')。這裡從 sub 讀出窗口編號，不用另外接線。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, FONT } from './textures.js';
import { atlasPlane } from './builder.js';

const W = 640, H = 256, BOARD_H = 192, CELL = 128; // 上面 640×192 是顯示器，下面一排五格是號碼燈
const LED = '"DSEG7 Classic","Courier New",monospace';
const RED = '#ff4136', AMBER = '#ffb020', GREEN = '#49e06a';

export function buildCallBoard(root, B, M, windowsX, top) {
  const tex = canvasTexture(W, H, () => {});
  const g = tex.userData.canvas.getContext('2d');
  // 只有 2、3 號有行員，顯示正在辦的號碼；1、4、5 號沒人，跟桌上的「暫停服務」牌子一致
  const PAUSED = '暫停服務';
  const state = { 1: PAUSED, 2: '', 3: '', 4: PAUSED, 5: PAUSED };
  let now = { num: '----', win: 3 }, key = '';

  const t = (s, x, y, size, color, font = FONT, align = 'center') => {
    g.font = `800 ${size}px ${font}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = size * 0.16; g.fillText(s, x, y); g.shadowBlur = 0;
  };
  const paint = () => {
    g.fillStyle = '#0c0505'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,70,60,0.05)';
    for (let y = 3; y < H; y += 6) for (let x = 3; x < W; x += 6) g.fillRect(x, y, 2, 2); // 點陣底紋
    // 顯示器：左邊目前號碼，右邊去哪個窗口，底下一行是其他窗口
    t('號碼', 58, 34, 24, AMBER); t('櫃檯', 470, 34, 24, AMBER);
    t(now.num, 196, 92, 96, RED, LED);
    t(now.num === '----' ? '-' : String(now.win), 438, 92, 96, RED, LED); t('號', 540, 98, 54, AMBER);
    g.fillStyle = 'rgba(255,176,32,0.35)'; g.fillRect(16, 150, W - 32, 2);
    const others = [1, 2, 3, 4, 5].filter((n) => n !== now.win || now.num === '----');
    others.slice(0, 4).forEach((n, i) => {
      const x = 90 + i * 153, s = state[n] || '請稍候';
      t(`${n} 號`, x - 34, 172, 20, AMBER); t(s, x + 34, 172, s === PAUSED ? 18 : 20, s === PAUSED ? AMBER : /^A/.test(s) ? RED : GREEN);
    });
    // 號碼燈：窗口編號＋號碼或狀態
    for (let n = 1; n <= 5; n++) {
      const x0 = (n - 1) * CELL, s = state[n] || '請稍候';
      g.fillStyle = '#0c0505'; g.fillRect(x0, BOARD_H, CELL, H - BOARD_H);
      g.fillStyle = '#2a0d0d'; g.fillRect(x0 + 41, BOARD_H + 8, 2, H - BOARD_H - 16);
      t(String(n), x0 + 21, BOARD_H + 34, 42, AMBER, LED);
      if (/^A/.test(s)) t(s, x0 + 84, BOARD_H + 34, 26, RED, LED); else t(s, x0 + 84, BOARD_H + 34, s === PAUSED ? 19 : 21, s === PAUSED ? AMBER : GREEN);
    }
    tex.needsUpdate = true;
  };
  const draw = (text, sub = '') => {
    if (text + sub === key) return;
    key = text + sub;
    const win = +(sub.match(/(\d)\s*號/)?.[1] ?? 3);
    if (text && text !== '----') { now = { num: text, win }; state[win] = text; } else { now = { num: '----', win }; state[2] = state[3] = ''; }
    paint();
  };
  paint();

  const cell = (x, y, w, h) => [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H];
  const quads = [atlasPlane(1.8, 0.54, cell(0, 0, W, BOARD_H)).rotateY(Math.PI).translate(0, 3.13, -0.334)];
  windowsX.forEach((wx, i) => {
    const uv = cell(i * CELL + 1, BOARD_H + 1, CELL - 2, H - BOARD_H - 2), x = wx - 1.2, y = top + 0.915;
    quads.push(atlasPlane(0.184, 0.092, uv).rotateY(Math.PI).translate(x, y, -0.2755), atlasPlane(0.184, 0.092, uv).translate(x, y, -0.2445));
    B.box(0.012, 0.1, 0.012, x, top + 0.81, -0.26, M.steel, { shadow: false });
    B.box(0.2, 0.108, 0.03, x, y, -0.26, M.black, { shadow: false });
  });
  // 顯示器外框
  B.box(1.92, 0.62, 0.1, 0, 3.13, -0.28, M.black, { shadow: false });
  const mesh = new THREE.Mesh(mergeGeometries(quads, false), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  mesh.matrixAutoUpdate = false; mesh.name = '叫號顯示'; root.add(mesh);
  quads.forEach((q) => q.dispose());
  return { tex, draw };
}
