// 程式畫的貼圖：地磚、牆磚、木紋、招牌文字、LED 字幕、桂圓銀行 logo。
import * as THREE from 'three';

export const FONT = '"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",system-ui,sans-serif';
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
    g.fillStyle = '#e7e5df'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${180 + Math.random() * 45},${180 + Math.random() * 45},${175 + Math.random() * 45},0.10)`;
      g.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 20, 2 + Math.random() * 8);
    }
    g.strokeStyle = 'rgba(135,135,128,0.6)'; g.lineWidth = 2;
    g.strokeRect(1, 1, w - 2, h - 2);
  }, { repeat: [repeatX, repeatY] });
}

// 櫃檯人造石／米灰花崗岩檯面（不刺眼、有石材細微顆粒與紋路，讓白紙單據清楚跳出來）
export function counterStone(repeatX = 12, repeatY = 2) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#cfc9be'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) {
      const v = 165 + Math.floor(Math.random() * 65);
      const a = 0.08 + Math.random() * 0.14;
      g.fillStyle = `rgba(${v},${v - 3},${v - 8},${a})`;
      const s = 1 + Math.random() * 3.2;
      g.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
    g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 1.2;
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      const y0 = Math.random() * h;
      g.moveTo(0, y0); g.bezierCurveTo(w * 0.33, y0 + 18, w * 0.66, y0 - 18, w, y0 + 6);
      g.stroke();
    }
  }, { repeat: [repeatX, repeatY] });
}

// 3號櫃檯深墨綠防滑寫字工作軟墊（讓身分證、傳票、鈔票有極高對比度與真實銀行質感）
export function tellerDeskMat() {
  return canvasTexture(640, 400, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#133b2e'); grad.addColorStop(1, '#0e2c22');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    // 皮革細紋
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    // 切割墊淡格線
    g.strokeStyle = 'rgba(190, 230, 210, 0.09)'; g.lineWidth = 1;
    for (let x = 40; x < w - 30; x += 32) { g.beginPath(); g.moveTo(x, 28); g.lineTo(x, h - 28); g.stroke(); }
    for (let y = 32; y < h - 28; y += 32) { g.beginPath(); g.moveTo(32, y); g.lineTo(w - 32, y); g.stroke(); }
    // 燙金車縫外框
    g.strokeStyle = '#c9a85c'; g.lineWidth = 3;
    g.setLineDash([8, 5]); g.strokeRect(14, 14, w - 28, h - 28); g.setLineDash([]);
    g.strokeStyle = 'rgba(201,168,92,0.45)'; g.lineWidth = 1.5;
    g.strokeRect(24, 24, w - 48, h - 48);
    // 中央單據對齊虛線框
    g.strokeStyle = 'rgba(255,235,180,0.28)'; g.lineWidth = 2;
    g.strokeRect(160, 56, 320, 220);
    g.fillStyle = 'rgba(255,235,180,0.38)'; g.font = `800 16px ${FONT}`; g.textAlign = 'center';
    g.fillText('憑條／證件核對區 DOCUMENT CHECK ZONE', w / 2, 262);
    // 右下角燙金銀行壓紋
    g.textAlign = 'right'; g.fillStyle = '#d8ba73'; g.font = `900 20px ${FONT}`;
    g.fillText('桂圓銀行 GUIYUAN BANK', w - 36, h - 48);
    g.font = `700 14px ${FONT}`; g.fillStyle = 'rgba(216,186,115,0.75)';
    g.fillText('COUNTER NO.03 櫃員專用墊', w - 36, h - 30);
  });
}

// 真實銀行 104 鍵機械鍵盤貼圖（含金融快捷色鍵與右側數字區）
export function keyboardTexture() {
  return canvasTexture(512, 192, (g, w, h) => {
    g.fillStyle = '#1f2329'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#323842'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
    const drawKey = (x, y, kw, kh, bg = '#343a44', top = '#454d59', label = '') => {
      g.fillStyle = '#14171b'; g.fillRect(x, y, kw, kh);
      g.fillStyle = bg; g.fillRect(x + 1, y + 1, kw - 2, kh - 3);
      g.fillStyle = top; g.fillRect(x + 2, y + 2, kw - 4, kh - 6);
      if (label) {
        g.fillStyle = bg === '#d9a520' ? '#111' : '#e6ecf2';
        g.font = '800 9px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(label, x + kw / 2, y + kh / 2 - 1);
      }
    };
    // 功能鍵列 F1~F12（含銀行專用黃綠紅熱鍵）
    for (let i = 0; i < 13; i++) {
      const x = 14 + i * 28 + (i > 0 ? 6 : 0) + (i > 4 ? 6 : 0) + (i > 8 ? 6 : 0);
      const col = i === 0 ? ['#9e1c20', '#c42228'] : i <= 4 ? ['#1b6349', '#24805f'] : i <= 8 ? ['#b58514', '#d9a520'] : ['#343a44', '#454d59'];
      drawKey(x, 12, 25, 20, col[0], col[1], i === 0 ? 'ESC' : `F${i}`);
    }
    // 主鍵區 5 列
    const rows = [14, 14, 13, 12];
    rows.forEach((cnt, r) => {
      const y = 42 + r * 28;
      let x = 14;
      for (let k = 0; k < cnt; k++) {
        const kw = (r === 0 && k === cnt - 1) ? 42 : (r === 1 && k === 0) ? 36 : (r === 2 && k === cnt - 1) ? 46 : (r === 3 && (k === 0 || k === cnt - 1)) ? 50 : 25;
        drawKey(x, y, kw, 25);
        x += kw + 3;
      }
    });
    // 空白鍵列
    drawKey(14, 154, 34, 26, '#2b3038', '#3a414c', 'CTRL');
    drawKey(52, 154, 30, 26); drawKey(86, 154, 34, 26, '#2b3038', '#3a414c', 'ALT');
    drawKey(124, 154, 168, 26, '#343a44', '#48505e', '');
    drawKey(296, 154, 36, 26); drawKey(336, 154, 58, 26, '#1b6349', '#24805f', 'ENTER');
    // 右側銀行數字快打區 + 狀態燈
    [['#38ef7d', 416], ['#38ef7d', 436], ['#445', 456]].forEach(([c, lx]) => {
      g.fillStyle = c; g.beginPath(); g.arc(lx, 20, 3.5, 0, Math.PI * 2); g.fill();
    });
    const numLabels = ['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', 'OK', '0', '00', '.', '⏎'];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const lbl = numLabels[r * 4 + c];
      const hi = lbl === 'OK' || lbl === '⏎';
      drawKey(404 + c * 24, 42 + r * 34, 22, 31, hi ? '#b58514' : '#3a404a', hi ? '#e0ab26' : '#4e5663', lbl);
    }
  });
}

// 桌上型多鍵銀行叫號機面板貼圖
export function keypadCallerTexture() {
  return canvasTexture(256, 320, (g, w, h) => {
    g.fillStyle = '#e7e9ec'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b9bec6'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    // 頂部品牌與 LED 視窗
    g.fillStyle = '#1d4a3c'; g.fillRect(14, 14, w - 28, 26);
    g.fillStyle = '#fff'; g.font = `900 14px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('GUIYUAN 櫃員叫號終端機', w / 2, 27);
    g.fillStyle = '#140707'; g.fillRect(18, 46, w - 36, 56);
    g.strokeStyle = '#444'; g.lineWidth = 3; g.strokeRect(18, 46, w - 36, 56);
    g.fillStyle = '#ff3030'; g.font = '900 34px monospace'; g.textAlign = 'left';
    g.fillText('WIN-03', 28, 76);
    g.font = '700 16px monospace'; g.fillStyle = '#ff9c38'; g.textAlign = 'right';
    g.fillText('READY', w - 26, 76);
    // 數字小鍵 1~9
    const keys = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']];
    keys.forEach((row, r) => row.forEach((k, c) => {
      const x = 20 + c * 50, y = 114 + r * 40;
      g.fillStyle = '#cfd4dc'; g.fillRect(x, y, 44, 34);
      g.fillStyle = '#f8f9fb'; g.fillRect(x + 2, y + 2, 40, 28);
      g.fillStyle = '#222'; g.font = '900 18px monospace'; g.textAlign = 'center'; g.fillText(k, x + 22, y + 17);
    }));
    // 右側功能鍵：重呼、轉號
    [['重呼', '#2b6cb0', 114], ['暫停', '#b7791f', 154], ['查詢', '#4a5568', 194]].forEach(([t, col, y]) => {
      g.fillStyle = col; g.fillRect(172, y, 64, 34);
      g.fillStyle = '#fff'; g.font = `900 15px ${FONT}`; g.textAlign = 'center'; g.fillText(t, 204, y + 18);
    });
    // 底部超大「下一號 NEXT」主鍵底座區
    g.fillStyle = '#9b1116'; g.fillRect(18, 240, w - 36, 64);
    g.fillStyle = '#d7141a'; g.fillRect(22, 243, w - 44, 56);
    g.fillStyle = '#fff'; g.font = `900 26px ${FONT}`; g.textAlign = 'center';
    g.fillText('🔔 叫下一號 NEXT', w / 2, 272);
  });
}

// 銀行大按鍵 12 位數計算機貼圖
export function calculatorTexture() {
  return canvasTexture(192, 256, (g, w, h) => {
    g.fillStyle = '#2b3036'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4f2c1d'; g.fillRect(118, 14, 56, 18); // 太陽能板
    g.fillStyle = '#9ab399'; g.fillRect(16, 40, w - 32, 46);
    g.strokeStyle = '#181c20'; g.lineWidth = 3; g.strokeRect(16, 40, w - 32, 46);
    g.fillStyle = '#182419'; g.font = '900 28px monospace'; g.textAlign = 'right'; g.textBaseline = 'middle';
    g.fillText('0.', w - 24, 65);
    const btns = [
      ['MU', 'M-', 'M+', '÷'], ['7', '8', '9', '×'],
      ['4', '5', '6', '-'], ['1', '2', '3', '+'], ['AC', '0', '00', '='],
    ];
    btns.forEach((row, r) => row.forEach((b, c) => {
      const x = 16 + c * 41, y = 98 + r * 29;
      g.fillStyle = b === 'AC' ? '#c82829' : (b === '+' || b === '=') ? '#1d6b4f' : '#4a515c';
      g.fillRect(x, y, 36, 24);
      g.fillStyle = '#fff'; g.font = '800 13px monospace'; g.textAlign = 'center';
      g.fillText(b, x + 18, y + 13);
    }));
  });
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

// 分行的靜態標示共用一張圖集。預留邊距，避免縮小時取樣到相鄰標示。
export function branchSigns(staffNames) {
  const cells = Object.create(null);
  const gutter = 8;
  const ink = '#17362e';
  const paper = '#fffdf5';
  const tex = canvasTexture(2048, 2048, (g, width, height) => {
    let x = gutter, y = gutter, rowHeight = 0;
    const used = [];
    const tile = (id, w, h, bg, draw) => {
      if (x + w + gutter > width) { x = gutter; y += rowHeight + gutter * 2; rowHeight = 0; }
      if (y + h + gutter > height) throw new Error('分行標示超出圖集尺寸');
      g.save();
      g.translate(x, y);
      if (bg) {
        g.fillStyle = bg;
        g.fillRect(-gutter, -gutter, w + gutter * 2, h + gutter * 2);
      }
      draw(w, h);
      g.restore();
      // Canvas 的 y 向下，Three.js 的 v 向上。
      cells[id] = [(x + 0.5) / width, 1 - (y + h - 0.5) / height,
        (x + w - 0.5) / width, 1 - (y + 0.5) / height];
      used.push([x - gutter, y - gutter, x + w + gutter, y + h + gutter]);
      x += w + gutter * 2;
      rowHeight = Math.max(rowHeight, h);
    };
    // 排到最後圖集直的方向已經滿了，後加的格子指定位置塞進前面幾列留下的空檔；蓋到別人就丟錯。
    const place = (id, px, py, w, h, bg, draw) => {
      const r = [px - gutter, py - gutter, px + w + gutter, py + h + gutter];
      if (r[0] < 0 || r[1] < 0 || r[2] > width || r[3] > height || used.some((u) => r[0] < u[2] && u[0] < r[2] && r[1] < u[3] && u[1] < r[3])) throw new Error(`分行標示 ${id} 的位置跟別的格子重疊`);
      used.push(r);
      g.save(); g.translate(px, py);
      g.fillStyle = bg; g.fillRect(-gutter, -gutter, w + gutter * 2, h + gutter * 2);
      g.beginPath(); g.rect(0, 0, w, h); g.clip();
      g.scale(w / 400, h / 250); draw(400, 250);
      g.restore();
      cells[id] = [(px + 0.5) / width, 1 - (py + h - 0.5) / height, (px + w - 0.5) / width, 1 - (py + 0.5) / height];
    };
    const line = (value, x, y, size, color, maxWidth, font = FONT) => {
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `800 ${size}px ${font}`;
      g.fillStyle = color;
      g.fillText(value, x, y, maxWidth);
    };
    const label = (id, value, w, h, size, bg = BRAND.green, color = '#fff') => {
      tile(id, w, h, bg, () => line(value, w / 2, h / 2, size, color, w - 24));
    };

    tile('rates', 896, 460, '#101514', (w, h) => {
      g.fillStyle = '#1d2422';
      for (let y = 5; y < h; y += 8) for (let x = 5; x < w; x += 8) g.fillRect(x, y, 2, 2);
      line('外幣匯率', w / 2, 46, 57, '#ffcf68', 340);
      ['幣別', '即期買入', '即期賣出'].forEach((v, i) => line(v, [138, 414, 711][i], 115, 38, '#a9e8c8', 245));
      const rates = [
        ['USD', '31.820', '31.920'], ['JPY', '0.2098', '0.2148'],
        ['EUR', '34.670', '35.070'], ['CNY', '4.348', '4.408'],
      ];
      rates.forEach((row, i) => {
        const y = 176 + i * 72;
        g.fillStyle = '#39423d';
        g.fillRect(32, y - 34, w - 64, 2);
        row.forEach((v, j) => line(v, [138, 414, 711][j], y, 51, j === 0 ? '#ffd48a' : '#ff674c', 235, 'monospace'));
      });
    });
    tile('fraudPoster', 576, 680, '#aa1520', (w) => {
      g.strokeStyle = '#fff';
      g.lineWidth = 5;
      g.strokeRect(22, 22, 532, 636);
      ['一聽、', '二掛、', '三查證'].forEach((v, i) => line(v, w / 2, 115 + 112 * i, 99, '#fff', 466));
      g.fillStyle = '#fff';
      g.fillRect(60, 407, 456, 2);
      line('反詐騙專線', w / 2, 464, 54, '#fff', 440);
      line('165', w / 2, 571, 140, '#fff', 440);
    });
    tile('cashPoster', 496, 594, paper, (w) => {
      g.fillStyle = '#a11925';
      g.fillRect(0, 0, w, 18);
      line('臨櫃提領', w / 2, 103, 78, '#9f1d28', 434);
      line('大額現金，', w / 2, 193, 78, '#9f1d28', 434);
      g.fillRect(42, 270, w - 84, 3);
      ['行員會關心', '您的資金用途'].forEach((v, i) => line(v, w / 2, 367 + 96 * i, 63, '#312b29', 432));
    });

    tile('kiosk', 480, 420, '#e9f2ee', (w) => {
      g.fillStyle = BRAND.green;
      g.fillRect(0, 0, w, 77);
      line('請選擇服務', w / 2, 41, 49, '#fff', 412);
      ['存提款／匯款', '外匯', '理財／開戶', '企業戶'].forEach((v, i) => {
        g.fillStyle = '#fff';
        g.beginPath(); g.roundRect(20, 91 + i * 81, 440, 68, 14); g.fill();
        line(v, w / 2, 125 + i * 81, 52, ink, 406);
      });
    });
    tile('atmWelcome', 544, 300, '#e6f2ee', (w) => {
      g.fillStyle = BRAND.green;
      g.fillRect(0, 0, w, 82);
      drawLogoBadge(g, 58, 41, 29);
      line('桂圓銀行', 302, 43, 49, '#fff', 370);
      line('歡迎使用', w / 2, 154, 65, ink, 488);
      line('請插入金融卡', w / 2, 239, 53, ink, 488);
    });
    tile('atmWarning', 730, 150, '#fff3c8', (w) => {
      g.fillStyle = '#aa191f';
      g.fillRect(0, 0, w, 7);
      line('ATM 不能解除分期付款，', w / 2, 49, 48, '#971925', w - 36);
      line('叫你操作 ATM 的都是詐騙', w / 2, 106, 48, '#971925', w - 36);
    });

    label('atmZone', '自動化服務區 24H', 850, 100, 71);
    label('atm', '自動櫃員機', 320, 73, 54, paper, ink);
    label('foreignAtm', '外幣提款機', 320, 73, 54, paper, ink);
    label('passbookAtm', '存摺補登機（自助）', 440, 73, 51, paper, ink);
    label('passbookWelcome', '請插入存摺', 340, 130, 58, BRAND.greenDeep);
    label('takeTicket', '請抽號碼牌', 390, 100, 64);
    tile('ticket', 106, 111, '#fff', (w) => {
      line('號碼牌', w / 2, 24, 24, ink, 94);
      line('101', w / 2, 68, 52, '#171917', 94, 'monospace');
    });
    tile('accessible', 272, 272, null, (w) => {
      const c = w / 2;
      g.fillStyle = '#126347';
      g.beginPath(); g.arc(c, c, c - 5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 4;
      g.beginPath(); g.arc(c, c, c - 14, 0, Math.PI * 2); g.stroke();
      line('♥', c, 65, 66, '#fff', 120);
      line('金融友善', c, 129, 45, '#fff', 210);
      line('服務', c, 189, 48, '#fff', 155);
    });
    label('serviceBell', '愛心服務鈴', 334, 112, 58, '#e6f2ee', ink);
    label('signature', '請確認金額', 384, 180, 62, '#dff4ef', ink);
    label('finance', '理財專區 →', 490, 130, 85);

    staffNames.forEach((name, i) => {
      tile(`teller${i}`, 316, 84, paper, (w, h) => {
        g.fillStyle = BRAND.green;
        g.fillRect(0, 0, 10, h);
        line(name, w / 2 + 5, h / 2, 42, ink, w - 30);
      });
    });
    tile('formExample', 380, 228, paper, (w) => {
      g.fillStyle = BRAND.green;
      g.fillRect(0, 0, w, 73);
      line('填寫範例', w / 2, 36, 51, '#fff', 344);
      ['戶名：陳小桂', '金額：新臺幣壹仟元'].forEach((v, i) => line(v, w / 2, 115 + i * 60, 36, ink, 344));
    });
    [['deposit', '存款憑條', '#f8fcec'], ['withdrawal', '取款憑條', '#fff0ed'], ['remittance', '匯款單', '#edf6ff']]
      .forEach(([id, title, bg]) => {
        tile(id, 216, 144, bg, (w) => {
          line(title, w / 2, 27, 31, ink, w - 18);
          g.strokeStyle = '#647b74';
          g.lineWidth = 1.5;
          g.strokeRect(10, 53, w - 20, 75);
          g.beginPath();
          for (const y of [78, 103]) { g.moveTo(10, y); g.lineTo(w - 10, y); }
          g.moveTo(64, 53); g.lineTo(64, 128); g.stroke();
          ['戶名', '帳號', '金額'].forEach((v, i) => line(v, 37, 67 + i * 25, 17, ink, 48));
        });
      });

    // 螢幕畫面（靜態）：沒人的窗口是鎖定畫面，2 號是團購登記表，襄理室是監視器四分割
    // 都照 400×250 畫，縮成 320×200 放進 atmWarning 和 rates 底下的空檔
    place('screenLock', 1080, 880, 320, 200, '#0d2a22', (w, h) => {
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#12382d'); grad.addColorStop(1, '#0a1f1a');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.fillStyle = '#d8231f'; g.beginPath(); g.arc(w / 2, 78, 30, 0, 7); g.fill();
      g.fillStyle = '#b9853f'; g.beginPath(); g.arc(w / 2, 78, 13, 0, 7); g.fill();
      line('桂圓銀行', w / 2, 138, 34, '#fff', w - 40);
      line('臨櫃作業系統 GBS-400', w / 2, 172, 16, '#9fd3bd', w - 40);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(w / 2 - 110, 196, 220, 30);
      line('螢幕已鎖定', w / 2, 211, 17, '#e9f3ee', 200);
    });
    place('screenSheet', 1416, 880, 320, 200, '#f4f6f4', (w, h) => {
      g.fillStyle = '#1f6f43'; g.fillRect(0, 0, w, 30);
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `700 15px ${FONT}`; g.fillStyle = '#fff';
      g.fillText('12 月團購登記表.xlsx', 10, 16);
      g.fillStyle = '#e3e9e4'; g.fillRect(0, 30, w, 24);
      const cols = [10, 150, 230, 310];
      ['品項', '誰', '數量', '付了沒'].forEach((v, i) => { g.fillStyle = '#333'; g.font = `700 14px ${FONT}`; g.fillText(v, cols[i], 43); });
      [['鳳梨酥禮盒', '珮珮', '+2', '○'], ['滴雞精', '保全大哥', '+1', '○'], ['芋泥蛋糕', '圓圓', '+1', '還沒'],
        ['麻油雞麵線', '3 號', '?', '還沒'], ['洗衣精補充包', '珮珮', '+4', '○'], ['堅果', '襄理', '+1', '說要報公帳']]
        .forEach((row, r) => {
          const y = 54 + r * 30;
          g.fillStyle = r % 2 ? '#fff' : '#f0f4f1'; g.fillRect(0, y, w, 30);
          g.strokeStyle = '#cfd8d2'; g.lineWidth = 1; g.strokeRect(0.5, y + 0.5, w - 1, 30);
          row.forEach((v, i) => { g.fillStyle = /還沒|公帳/.test(v) ? '#c8231c' : '#222'; g.font = `600 14px ${FONT}`; g.fillText(v, cols[i], y + 16); });
        });
      g.fillStyle = '#1f6f43'; g.fillRect(0, h - 16, w, 16);
    });
    place('screenCctv', 16, 484, 320, 200, '#05080a', (w, h) => {
      const pw = w / 2, ph = h / 2;
      const pane = (i, name, scene) => {
        const px = (i % 2) * pw, py = (i >> 1) * ph;
        g.save(); g.translate(px, py); g.beginPath(); g.rect(2, 2, pw - 4, ph - 4); g.clip();
        g.fillStyle = '#39423f'; g.fillRect(0, 0, pw, ph);
        g.fillStyle = '#59635f'; g.beginPath(); g.moveTo(0, ph); g.lineTo(pw, ph); g.lineTo(pw * 0.78, ph * 0.42); g.lineTo(pw * 0.22, ph * 0.42); g.fill(); // 地板
        scene();
        g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 0, pw, 18);
        g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '700 11px monospace'; g.fillStyle = '#e8ece9'; g.fillText(`CAM ${i + 1} ${name}`, 8, 10);
        g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(pw - 14, 10, 4, 0, 7); g.fill();
        g.restore();
      };
      const man = (x, y, s, c) => { g.fillStyle = c; g.fillRect(x - 4 * s, y - 16 * s, 8 * s, 16 * s); g.beginPath(); g.arc(x, y - 20 * s, 4.5 * s, 0, 7); g.fill(); };
      pane(0, '櫃檯', () => {
        g.fillStyle = '#7a5a3a'; g.fillRect(20, 62, pw - 40, 22); g.fillStyle = '#d9dcd9'; g.fillRect(20, 58, pw - 40, 5);
        g.fillStyle = '#184d3c'; g.fillRect(20, 24, pw - 40, 34);
        man(70, 60, 1, '#20443a'); man(128, 100, 1.3, '#8a6a52');
      });
      pane(1, '大廳', () => {
        g.fillStyle = '#b3211d'; [[40, 78], [78, 78], [116, 78], [60, 100], [100, 100]].forEach(([x, y]) => g.fillRect(x, y, 26, 9));
        man(52, 78, 0.9, '#6d7f93'); man(150, 96, 1.2, '#93826b');
      });
      pane(2, '大門', () => {
        g.fillStyle = '#a9c4d6'; g.fillRect(64, 26, 72, 50); g.fillStyle = '#2b302e'; g.fillRect(98, 26, 3, 50); g.fillRect(60, 22, 80, 5);
        g.fillStyle = '#7a1418'; g.fillRect(74, 86, 52, 12); man(160, 92, 1.1, '#1d2c55');
      });
      pane(3, '自動化服務區', () => {
        g.fillStyle = '#e4e6e3'; [24, 62, 100, 138].forEach((x) => { g.fillRect(x, 34, 30, 50); });
        g.fillStyle = '#184d3c'; [24, 62, 100, 138].forEach((x) => { g.fillRect(x + 4, 42, 22, 16); });
        man(77, 104, 1.2, '#7d5f8f');
      });
      g.strokeStyle = '#05080a'; g.lineWidth = 4; g.beginPath(); g.moveTo(pw, 0); g.lineTo(pw, h); g.moveTo(0, ph); g.lineTo(w, ph); g.stroke();
    });
  });
  tex.name = '分行標示圖集';
  return { tex, cells };
}
