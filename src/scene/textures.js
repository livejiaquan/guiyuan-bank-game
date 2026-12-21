// 程式畫的貼圖：地磚、牆磚、木紋、招牌文字、LED 字幕、桂圓銀行 logo。
import * as THREE from 'three';

export const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif';
export const BRAND = {
  red: '#d7141a',
  green: '#1d4a3c',
  greenDeep: '#143a2f',
  white: '#f7f7f4',
  wood: '#b98a5a',
};

export function canvasTexture(w, h, draw, { repeat = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.userData.canvas = c;
  return t;
}

// 亮面白地磚（60cm），有細縫與微微不均的白
export function floorTiles(repeatX, repeatY) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#f1f0ec'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${200 + Math.random() * 40},${200 + Math.random() * 40},${195 + Math.random() * 40},0.08)`;
      g.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 20, 2 + Math.random() * 8);
    }
    g.strokeStyle = 'rgba(150,150,145,0.55)'; g.lineWidth = 2;
    g.strokeRect(1, 1, w - 2, h - 2);
  }, { repeat: [repeatX, repeatY] });
}

// 櫃員背後的深綠色亮面磁磚牆
export function greenTiles(repeatX, repeatY) {
  return canvasTexture(256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#1f5242'); grad.addColorStop(1, '#173f33');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(210,230,220,0.35)'; g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, w - 3, h - 3);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(8, 8, w * 0.5, h * 0.12);
  }, { repeat: [repeatX, repeatY] });
}

export function woodGrain(repeatX = 1, repeatY = 1) {
  return canvasTexture(128, 512, (g, w, h) => {
    g.fillStyle = BRAND.wood; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {
      const a = 0.05 + 0.1 * Math.abs(Math.sin(x * 0.37) * Math.sin(x * 0.11));
      g.fillStyle = `rgba(90,55,25,${a})`; g.fillRect(x, 0, 1 + (x % 5 === 0), h);
    }
  }, { repeat: [repeatX, repeatY] });
}

export function ceilingTiles(rx, ry) {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#fbfbf9'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(0,0,0,0.035)'; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    g.strokeStyle = 'rgba(0,0,0,0.10)'; g.strokeRect(0.5, 0.5, w - 1, h - 1);
  }, { repeat: [rx, ry] });
}

// 多行置中文字招牌
export function textTexture(text, { w = 512, h = 128, bg = '#fff', fg = '#111', size = 64, weight = 900, font = FONT, align = 'center', pad = 24, lineGap = 1.2, border = null } = {}) {
  return canvasTexture(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (border) { g.strokeStyle = border; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); }
    g.fillStyle = fg; g.textBaseline = 'middle'; g.textAlign = align;
    const lines = String(text).split('\n');
    lines.forEach((line, i) => {
      let fs = size * (Array.isArray(lineGap) ? 1 : 1);
      g.font = `${weight} ${fs}px ${font}`;
      while (g.measureText(line).width > w - pad * 2 && fs > 10) { fs -= 2; g.font = `${weight} ${fs}px ${font}`; }
      const y = h / 2 + (i - (lines.length - 1) / 2) * size * lineGap;
      g.fillText(line, align === 'center' ? w / 2 : pad, y);
    });
  });
}

// 可更新的紅色 LED 字幕板
export function ledBoard(w = 512, h = 160, { color = '#ff2a2a', bg = '#120606', size = 96 } = {}) {
  const tex = canvasTexture(w, h, () => {});
  const c = tex.userData.canvas;
  const g = c.getContext('2d');
  const draw = (text, sub = '') => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // 點陣底紋
    g.fillStyle = 'rgba(255,60,60,0.06)';
    for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) g.fillRect(x, y, 3, 3);
    g.shadowColor = color; g.shadowBlur = 18; g.fillStyle = color;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = sub ? size * 0.82 : size;
    g.font = `700 ${fs}px "DSEG7 Classic","Courier New",monospace`;
    while (g.measureText(text).width > w * 0.92 && fs > 12) { fs -= 4; g.font = `700 ${fs}px "DSEG7 Classic","Courier New",monospace`; }
    g.fillText(text, w / 2, sub ? h * 0.38 : h / 2);
    if (sub) { g.font = `900 ${size * 0.36}px ${FONT}`; g.fillText(sub, w / 2, h * 0.8); }
    g.shadowBlur = 0;
    tex.needsUpdate = true;
  };
  draw('');
  return { tex, draw };
}

// 桂圓銀行 logo：紅色圓章＋「We are 桂圓」手寫體＋一顆龍眼。致敬大牌銀行的圓章，但字與圖都換掉。
export function drawLogoBadge(g, cx, cy, r) {
  g.save();
  g.fillStyle = BRAND.red; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = r * 0.05; g.beginPath(); g.arc(cx, cy, r * 0.9, 0, Math.PI * 2); g.stroke();
  // 龍眼（桂圓）
  const lx = cx + r * 0.42, ly = cy - r * 0.45;
  g.fillStyle = '#c8945a'; g.beginPath(); g.arc(lx, ly, r * 0.2, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(lx - r * 0.06, ly - r * 0.06, r * 0.06, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3f9c4a'; g.beginPath(); g.ellipse(lx + r * 0.16, ly - r * 0.2, r * 0.16, r * 0.07, -0.6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `italic 700 ${r * 0.36}px "Brush Script MT","Segoe Script","Snell Roundhand",cursive`;
  g.fillText('We are', cx - r * 0.08, cy - r * 0.12);
  g.font = `900 ${r * 0.42}px ${FONT}`;
  g.fillText('桂圓', cx, cy + r * 0.32);
  g.restore();
}

export function logoTexture(size = 512) {
  return canvasTexture(size, size, (g, w, h) => drawLogoBadge(g, w / 2, h / 2, w * 0.48));
}

// 橫式品牌字：logo 圓章＋「桂圓銀行 GUIYUAN BANK」
export function brandBanner({ w = 1024, h = 256, bg = null, fg = '#fff' } = {}) {
  return canvasTexture(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    drawLogoBadge(g, h * 0.55, h / 2, h * 0.42);
    g.fillStyle = fg; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.font = `900 ${h * 0.4}px ${FONT}`; g.fillText('桂圓銀行', h * 1.15, h * 0.4);
    g.font = `700 ${h * 0.16}px ${FONT}`; g.fillText('G U I Y U A N   B A N K', h * 1.18, h * 0.76);
  });
}
