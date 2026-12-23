// 人物與手上道具共用的一張貼圖：臉、布料花樣、印花、單據。全部用 canvas 畫，沒有外部圖檔。
// 身體整個人只有一個 draw call，花樣靠這張圖加頂點色做出來。
import * as THREE from 'three';

export const SIZE = 2048;
export const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const painters = [];
let ctx = null, texture = null, scale = 1;
// 省電模式把整張圖縮小（要在第一個人出現之前呼叫）
export function setAtlasScale(k) { if (!texture) scale = k; }

// 版面（單位都是 2048 邏輯像素）：
//   (0,0)-(1024,640)       臉：160 一格，6 欄 4 列
//   (0,640)-(1024,1024)    小印花：制服標誌、背後印字
//   (1024,0)-(2048,1024)   單據與卡片（放在桌上會近看，解析度留高一點）
//   (0,1024)-(2048,2048)   布料：每種一條橫帶，左右可以無縫接起來
export const WHITE = [1000, 24];
export const BANDS = {
  cloth: [1032, 112], floralA: [1160, 176], floralB: [1352, 176], plaid: [1544, 112],
  stripe: [1672, 112], knit: [1800, 80], slacks: [1896, 64], denim: [1976, 64],
};

// 小印花：[x, y, 寬, 高]
export const PRINTS = {
  delivery: [8, 648, 384, 192], school: [400, 648, 192, 96], watch: [400, 752, 192, 96],
};

// 單據與卡片：[x, y, 寬, 高]。圖是 game/props.js 畫上去的
export const DOCS = {
  withdraw: [1026, 2, 336, 464], deposit: [1366, 2, 336, 464], scribble: [1706, 2, 336, 464],
  id: [1026, 470, 336, 210], fakeId: [1366, 470, 336, 210], nhi: [1706, 470, 336, 210],
  cover: [1026, 684, 236, 336], back: [1266, 684, 236, 336], pages: [1506, 684, 330, 336],
  bill: [1840, 684, 204, 96], ticket: [1840, 784, 128, 192], kraft: [1972, 784, 72, 100],
};

export function onPaint(fn) {
  painters.push(fn);
  if (ctx) { fn(ctx); texture.needsUpdate = true; }
}

export function atlasTexture() {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * scale;
  ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff';
  ctx.fillRect(968, 0, 56, 56);
  for (const fn of painters) fn(ctx);
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// 把 0～1 的 uv 換到貼圖上的一塊矩形
export function mapUV(geometry, x, y, w, h) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / SIZE, 1 - (y + (1 - uv.getY(i)) * h) / SIZE);
  return geometry;
}

export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let v = Math.imul(s ^ (s >>> 15), s | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

// 在一條橫帶裡畫東西：超出左右邊界的部分會從另一邊接回來
function band(g, name, base, draw) {
  const [y, h] = BANDS[name];
  g.save();
  g.beginPath(); g.rect(0, y - 6, SIZE, h + 12); g.clip();
  g.fillStyle = base; g.fillRect(0, y - 6, SIZE, h + 12);
  for (const dx of [-SIZE, 0, SIZE]) { g.save(); g.translate(dx, y); draw(g, h); g.restore(); }
  g.restore();
}

// 身體一圈大約對到 1024 像素、身高方向約 3 倍粗，畫圓形的東西要先壓扁
const SQUASH = 3.1;

function flower(g, x, y, r, petal, heart, n = 5) {
  g.save(); g.translate(x, y); g.scale(SQUASH, 1);
  g.fillStyle = petal;
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI * 2 / n;
    g.beginPath(); g.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.5, r * 0.36, a, 0, 7); g.fill();
  }
  g.fillStyle = heart; g.beginPath(); g.arc(0, 0, r * 0.26, 0, 7); g.fill();
  g.restore();
}

function leaf(g, x, y, r, a, color) {
  g.save(); g.translate(x, y); g.scale(SQUASH, 1); g.rotate(a);
  g.fillStyle = color; g.beginPath(); g.ellipse(r, 0, r, r * 0.4, 0, 0, 7); g.fill();
  g.restore();
}

function label(g, [x, y, w, h], bg, draw) {
  g.save(); g.translate(x, y);
  g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, h * 0.16); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  draw(g, w, h); g.restore();
}

onPaint((g) => {
  // 虛構的外送平台：保溫箱和外套背後的字
  label(g, PRINTS.delivery, '#fff6ea', (c, w, h) => {
    c.fillStyle = '#e2672c'; c.font = `900 ${h * 0.46}px ${FONT}`; c.fillText('快腿外送', w / 2, h * 0.42);
    c.font = `800 ${h * 0.17}px ${FONT}`; c.fillText('KUAI TUI ・ 使命必達', w / 2, h * 0.78);
  });
  label(g, PRINTS.school, '#f4f1e6', (c, w, h) => {
    c.fillStyle = '#28407a'; c.font = `900 ${h * 0.42}px ${FONT}`; c.fillText('桂圓高中', w / 2, h * 0.52);
  });
  label(g, PRINTS.watch, '#e8d44a', (c, w, h) => {
    c.fillStyle = '#2b2b22'; c.font = `900 ${h * 0.36}px ${FONT}`; c.fillText('守望相助', w / 2, h * 0.52);
  });
});

onPaint((g) => {
  // 素色布：下襬和腋下暗一點，幾道淡淡的皺褶
  band(g, 'cloth', '#f1f1f1', (c, h) => {
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(0.72, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.16)');
    c.fillStyle = shade; c.fillRect(0, -6, SIZE, h + 12);
    const r = random(7);
    for (let i = 0; i < 26; i++) {
      const x = (i + r() * 0.6) * SIZE / 26, y = h * (0.5 + r() * 0.38), w = 30 + r() * 46, d = (r() - 0.5) * 16;
      c.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.07})`; c.lineWidth = 2 + r() * 2.5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - w, y - d); c.quadraticCurveTo(x, y + d * 0.6 + 5, x + w, y + d); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(x - w, y - d - 3.5); c.quadraticCurveTo(x, y + d * 0.6 + 1.5, x + w, y + d - 3.5); c.stroke();
    }
  });
  // 客家花布那種大紅底大牡丹（阿嬤的花襯衫）
  band(g, 'floralA', '#c2283b', (c, h) => {
    const r = random(11);
    for (let i = 0; i < 16; i++) {
      const x = i * 128 + (i % 2 ? 40 : 0), y = (i % 2 ? 0.28 : 0.72) * h + (r() - 0.5) * 20;
      for (let k = 0; k < 3; k++) leaf(c, x, y, 10 + r() * 5, k * 2.1 + r(), k % 2 ? '#2f7d4f' : '#5aa364');
      flower(c, x, y, 17, i % 3 ? '#f7a8bb' : '#fbe3e6', '#f4c64d', 6);
      flower(c, x, y, 9, i % 3 ? '#ee6f92' : '#f7a8bb', '#f4c64d', 5);
      flower(c, x + 64, y + (i % 2 ? 0.44 : -0.44) * h, 7, '#fbe3e6', '#f4c64d');
    }
  });
  // 深底小碎花
  band(g, 'floralB', '#3d355f', (c, h) => {
    const r = random(23);
    for (let i = 0; i < 64; i++) {
      const x = (i % 32) * 64 + r() * 30, y = (i < 32 ? 0.25 : 0.75) * h + (r() - 0.5) * h * 0.4;
      leaf(c, x, y, 6, r() * 6, '#6f9a7a');
      flower(c, x, y, 7 + r() * 3, ['#f2d9e4', '#e58fb0', '#f0c75e', '#b9d4f0'][i % 4], '#fff3c4');
    }
  });
  // 格子：襯衫用
  band(g, 'plaid', '#f4f4f4', (c, h) => {
    for (let x = 0; x < SIZE; x += 64) {
      c.fillStyle = 'rgba(0,0,0,0.20)'; c.fillRect(x, -6, 20, h + 12);
      c.fillStyle = 'rgba(0,0,0,0.34)'; c.fillRect(x + 36, -6, 4, h + 12);
    }
    for (let y = 2; y < h; y += 22) {
      c.fillStyle = 'rgba(0,0,0,0.20)'; c.fillRect(0, y, SIZE, 7);
      c.fillStyle = 'rgba(0,0,0,0.34)'; c.fillRect(0, y + 13, SIZE, 1.5);
    }
  });
  // 橫條：POLO 衫
  band(g, 'stripe', '#f6f6f6', (c, h) => {
    for (let y = 4; y < h; y += 18) {
      c.fillStyle = 'rgba(0,0,0,0.32)'; c.fillRect(0, y, SIZE, 7);
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(0, y + 8.5, SIZE, 1.5);
    }
  });
  // 針織：直紋，下襬有羅紋
  band(g, 'knit', '#f3f3f3', (c, h) => {
    for (let x = 0; x < SIZE; x += 16) { c.fillStyle = 'rgba(0,0,0,0.11)'; c.fillRect(x, -6, 5, h + 12); }
    c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(0, h * 0.86, SIZE, h * 0.2);
    for (let x = 0; x < SIZE; x += 8) { c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x, h * 0.86, 3, h * 0.2); }
  });
  // 西裝褲：前後各一條燙線
  band(g, 'slacks', '#f2f2f2', (c, h) => {
    for (let x = 0; x < SIZE; x += 256) {
      c.fillStyle = 'rgba(0,0,0,0.20)'; c.fillRect(x + 126, -6, 3, h + 12);
      c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(x + 129, -6, 2, h + 12);
    }
  });
  // 牛仔褲：兩側車線、褲腳反摺
  band(g, 'denim', '#eeeeee', (c, h) => {
    const r = random(5);
    for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(255,255,255,${r() * 0.5})`; c.fillRect(r() * SIZE, r() * h, 2, 6 + r() * 14); }
    for (let x = 0; x < SIZE; x += 256) {
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x + 62, -6, 2.5, h + 12);
      c.fillStyle = '#e0a04a'; c.fillRect(x + 66, -6, 1.5, h + 12);
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x + 190, -6, 2.5, h + 12);
    }
  });
});
