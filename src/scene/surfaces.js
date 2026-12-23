// 表面材質用的程式貼圖（拋光石英磚、輕鋼架天花板、木皮、布面），
// 以及「烘焙」出來的明暗圖：燈下亮、牆邊暗、家具貼地的陰影、筒燈打在牆上的光。
// 明暗圖解析度很低（每公尺 20～28 px），開場畫一次，之後不花效能。
import * as THREE from 'three';
import { canvasTexture } from './textures.js';

// 固定亂數：每次開遊戲磚的花紋都一樣，改前改後截圖才比得起來
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const tiling = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
// 在貼圖邊界也接得起來的畫法：同一個形狀往八個方向各再畫一次
const wrapped = (size, x, y, r, fn) => {
  for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
    if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
    fn(x + ox, y + oy);
  }
};

// 拋光石英磚：60 公分一片、米白帶一點雲霧紋，細細的深色填縫。一張圖畫 2×2 片，每片深淺略有不同。
export function quartzTiles(size = 512) {
  const n = 2, s = size / n;
  let R = rng(7);
  const map = tiling(canvasTexture(size, size, (g) => {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 212 + Math.floor(R() * 7);
      g.fillStyle = `rgb(${v},${v - 4},${v - 13})`; g.fillRect(i * s, j * s, s, s);
    }
    for (let k = 0; k < 120; k++) {
      const x = R() * size, y = R() * size, r = size * (0.04 + R() * 0.13), dark = R() < 0.55;
      wrapped(size, x, y, r, (px, py) => {
        const gr = g.createRadialGradient(px, py, 0, px, py, r);
        gr.addColorStop(0, dark ? 'rgba(150,136,112,0.035)' : 'rgba(255,253,246,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
      });
    }
    for (let k = 0; k < size * 14; k++) {
      const v = 140 + R() * 100;
      g.fillStyle = `rgba(${v},${v - 6},${v - 20},${0.03 + R() * 0.07})`;
      g.fillRect(R() * size, R() * size, 1 + R() * 1.5, 1 + R() * 1.5);
    }
    for (let i = 0; i <= n; i++) {
      g.fillStyle = '#7f7a6e'; g.fillRect(i * s - 1, 0, 2, size); g.fillRect(0, i * s - 1, size, 2);
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(i * s + 1, 0, 1, size); g.fillRect(0, i * s + 1, size, 1);
    }
  }));
  R = rng(11);
  const rs = size / 2, rsN = rs / n;
  const rough = tiling(canvasTexture(rs, rs, (g) => {
    g.fillStyle = 'rgb(46,46,46)'; g.fillRect(0, 0, rs, rs);
    for (let k = 0; k < 70; k++) {
      const x = R() * rs, y = R() * rs, r = rs * (0.05 + R() * 0.14), up = R() < 0.5;
      wrapped(rs, x, y, r, (px, py) => {
        const gr = g.createRadialGradient(px, py, 0, px, py, r);
        gr.addColorStop(0, up ? 'rgba(110,110,110,0.2)' : 'rgba(10,10,10,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
      });
    }
    g.fillStyle = 'rgb(235,235,235)';
    for (let i = 0; i <= n; i++) { g.fillRect(i * rsN - 1, 0, 2, rs); g.fillRect(0, i * rsN - 1, rs, 2); }
  }, { srgb: false }));
  return { map, rough };
}

// 輕鋼架天花板：60 公分礦纖板，白色 T 字骨架，板面有細小的蟲蛀紋
export function ceilingBoard(size = 128) {
  const R = rng(3);
  return tiling(canvasTexture(size, size, (g) => {
    g.fillStyle = '#e4e2da'; g.fillRect(0, 0, size, size);
    g.strokeStyle = 'rgba(70,66,58,0.2)'; g.lineWidth = 1;
    for (let k = 0; k < size * 2.2; k++) {
      const x = R() * size, y = R() * size, a = R() * Math.PI, l = 1 + R() * 4;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    const b = Math.max(2, size / 40);
    g.fillStyle = 'rgba(40,38,34,0.2)'; g.fillRect(0, 0, size, b + 1.5); g.fillRect(0, 0, b + 1.5, size); g.fillRect(0, size - b - 1.5, size, b + 1.5); g.fillRect(size - b - 1.5, 0, b + 1.5, size);
    g.fillStyle = '#f4f3ee'; g.fillRect(0, 0, size, b); g.fillRect(0, 0, b, size); g.fillRect(0, size - b, size, b); g.fillRect(size - b, 0, b, size);
  }));
}

// 平板燈的面板：中間亮、靠框略暗，外面一圈鋁框
export function lightPanel() {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = '#c9c9c4'; g.fillRect(0, 0, 64, 64);
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 44);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.7, '#fffdf6'); gr.addColorStop(1, '#f0eadb');
    g.fillStyle = gr; g.fillRect(3, 3, 58, 58);
  });
}

// 胡桃木皮：直紋為主，幾道山形紋和細毛孔
export function walnut(w = 256, h = 512) {
  const R = rng(21);
  return tiling(canvasTexture(w, h, (g) => {
    const base = g.createLinearGradient(0, 0, w, 0);
    base.addColorStop(0, '#96673f'); base.addColorStop(0.45, '#a87646'); base.addColorStop(1, '#8f5f3a');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 150; k++) {
      const x = R() * w, wob = 2 + R() * 9, dark = R() < 0.7;
      g.strokeStyle = dark ? `rgba(70,40,18,${0.05 + R() * 0.2})` : `rgba(214,170,118,${0.05 + R() * 0.14})`;
      g.lineWidth = 0.6 + R() * 2.2;
      const p = R() * 6.28;
      for (const ox of [-w, 0, w]) {
        g.beginPath();
        for (let y = 0; y <= h; y += h / 16) {
          const xx = x + ox + Math.sin((y / h) * Math.PI * 2 + p) * wob;
          if (y === 0) g.moveTo(xx, y); else g.lineTo(xx, y);
        }
        g.stroke();
      }
    }
    for (let k = 0; k < 3; k++) { // 山形紋
      const cx = R() * w, cy = R() * h;
      for (let i = 1; i < 7; i++) {
        g.strokeStyle = `rgba(66,38,18,${0.16 - i * 0.015})`; g.lineWidth = 1.4;
        for (const oy of [-h, 0, h]) { g.beginPath(); g.ellipse(cx, cy + oy, i * 5, i * 34, 0, 0, Math.PI * 2); g.stroke(); }
      }
    }
    for (let k = 0; k < w * 5; k++) { g.fillStyle = `rgba(50,28,12,${0.08 + R() * 0.14})`; g.fillRect(R() * w, R() * h, 1, 2 + R() * 5); }
  }));
}

// 沙發布：細細的經緯線，加一點深淺不均
export function weave(color = '#b0171e', size = 128) {
  const R = rng(5);
  return tiling(canvasTexture(size, size, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) { g.fillStyle = `rgba(0,0,0,${0.05 + R() * 0.09})`; g.fillRect(0, y, size, 1); }
    for (let x = 0; x < size; x += 2) { g.fillStyle = `rgba(255,255,255,${0.02 + R() * 0.07})`; g.fillRect(x, 0, 1, size); }
    for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,220,210'},${R() * 0.1})`; g.fillRect(R() * size, R() * size, 2, 2); }
  }));
}

// 深綠烤漆玻璃牆：大片、很亮，片與片之間一道細縫
export function lacquerGlass() {
  return tiling(canvasTexture(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#1c4f3f'); gr.addColorStop(1, '#184536');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0c2219'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
    g.fillStyle = 'rgba(190,230,214,0.22)'; g.fillRect(0, 2, w, 1); g.fillRect(2, 0, 1, h);
  }));
}

// ---------- 烘焙的明暗 ----------
// 用 canvas 的 shadowBlur 畫柔邊（ctx.filter 在 Safari 不可靠）：形狀畫在畫布外，只留它的影子
function soft(g, blur, alpha, draw) {
  g.save();
  g.shadowColor = `rgba(0,0,0,${alpha})`; g.shadowBlur = blur; g.shadowOffsetX = 5000; g.fillStyle = '#000';
  g.translate(-5000, 0); draw(); g.restore();
}

// 地板：俯視圖。lights = [x, z, 半徑, 強度]；shadows = 碰撞盒 {minX,maxX,minZ,maxZ} 或圓 {x,z,r}
export function bakeFloor({ x0, x1, z0, z1, lights, shadows, s = 20 }) {
  const w = Math.round((x1 - x0) * s), h = Math.round((z1 - z0) * s);
  return canvasTexture(w, h, (g) => {
    const X = (x) => (x - x0) * s, Z = (z) => (z - z0) * s;
    g.fillStyle = '#9c9c9c'; g.fillRect(0, 0, w, h);
    for (const [x, z, r = 2.4, a = 0.5] of lights) {
      const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * s);
      gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.5, `rgba(255,255,255,${a * 0.45})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(X(x) - r * s, Z(z) - r * s, 2 * r * s, 2 * r * s);
    }
    for (const [x, y, ww, hh, dx, dy] of [[0, 0, w, 16, 0, 1], [0, h - 16, w, 16, 0, -1], [0, 0, 16, h, 1, 0], [w - 16, 0, 16, h, -1, 0]]) {
      const gr = g.createLinearGradient(dx < 0 ? w : 0, dy < 0 ? h : 0, dx ? (dx < 0 ? w - 16 : 16) : 0, dy ? (dy < 0 ? h - 16 : 16) : 0);
      gr.addColorStop(0, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x, y, ww, hh);
    }
    const shape = (b, grow) => {
      if (b.r) { g.beginPath(); g.arc(X(b.x), Z(b.z), Math.max(1, (b.r + grow) * s), 0, 7); g.fill(); } else g.fillRect(X(b.minX - grow), Z(b.minZ - grow), (b.maxX - b.minX + 2 * grow) * s, (b.maxZ - b.minZ + 2 * grow) * s);
    };
    for (const b of shadows) { // 外圈淡淡一大片，貼地一圈深的
      soft(g, 0.9 * s, 0.42 * (b.k ?? 1), () => shape(b, 0.1));
      soft(g, 0.14 * s, 0.45 * (b.k ?? 1), () => shape(b, 0));
    }
  }, { srgb: false });
}

// 牆面立面圖：lamps = [沿牆位置, 離牆距離]。貼天花板、貼地、牆角變暗；筒燈在牆上打出一朵一朵的光
export function bakeWall(len, h, lamps, { s = 26, base = 0.5, gain = 0.5 } = {}) {
  const w = Math.round(len * s), hh = Math.round(h * s);
  return canvasTexture(w, hh, (g) => {
    const img = g.createImageData(w, hh), d = img.data;
    for (let j = 0; j < hh; j++) {
      const y = h - (j + 0.5) / s, drop = h - y;
      const vert = (1 - 0.2 * Math.exp(-drop / 0.1)) * (1 - 0.34 * Math.exp(-y / 0.16));
      for (let i = 0; i < w; i++) {
        const u = (i + 0.5) / s;
        let e = 0;
        for (const [lu, dist] of lamps) {
          const r = u - lu;
          if (r > 2.4 || r < -2.4) continue;
          const l2 = r * r + drop * drop + dist * dist, l = Math.sqrt(l2), c = drop / l;
          if (c <= 0.5) continue;
          const beam = Math.min(1, (c - 0.5) / 0.28);
          e += beam * beam * (3 - 2 * beam) * dist / (l2 * l);
        }
        const edge = Math.min(u, len - u);
        const v = (base + gain * e) * vert * (1 - 0.22 * Math.exp(-edge / 0.28));
        const k = (j * w + i) * 4;
        d[k] = d[k + 1] = d[k + 2] = v >= 1 ? 255 : (v * 255) | 0; d[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }, { srgb: false });
}

// 天花板：整體均勻，牆邊暗一點，glow = [x, z, 半徑, 強度] 是被間接照亮的地方
export function bakeCeiling({ x0, x1, z0, z1, glow, s = 10 }) {
  const w = Math.round((x1 - x0) * s), h = Math.round((z1 - z0) * s);
  return canvasTexture(w, h, (g) => {
    g.fillStyle = '#c2c2c2'; g.fillRect(0, 0, w, h);
    for (const [x, z, r, a] of glow) {
      const cx = (x - x0) * s, cy = (z - z0) * s;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r * s);
      gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(cx - r * s, cy - r * s, 2 * r * s, 2 * r * s);
    }
    g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.1)'; g.lineWidth = 22; g.strokeRect(0, 0, w, h);
  }, { srgb: false });
}

// 讓烘焙的明暗也蓋到直接光（three.js 的 aoMap 原本只影響環境光）
export function bakedLit(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>',
      '#include <aomap_fragment>\n#ifdef USE_AOMAP\nreflectedLight.directDiffuse *= ambientOcclusion; reflectedLight.directSpecular *= ambientOcclusion;\n#endif');
  };
  mat.customProgramCacheKey = () => 'baked';
  return mat;
}
