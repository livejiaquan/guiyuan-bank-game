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

// 分行的靜態標示共用一張圖集。預留邊距，避免縮小時取樣到相鄰標示。
export function branchSigns(staffNames) {
  const cells = Object.create(null);
  const gutter = 8;
  const ink = '#17362e';
  const paper = '#fffdf5';
  const tex = canvasTexture(2048, 2048, (g, width, height) => {
    let x = gutter, y = gutter, rowHeight = 0;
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
      x += w + gutter * 2;
      rowHeight = Math.max(rowHeight, h);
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
  });
  tex.name = '分行標示圖集';
  return { tex, cells };
}
