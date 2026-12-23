// 分行裡「有人在用」的痕跡：櫃檯正面的木皮和踢腳、窗口號碼燈、牆上和柱子上的告示、消防設備、
// 後場的公文櫃和業績白板，還有桌上、大廳那些拿得起來的小東西。
//
// 小東西全部合成一個 mesh（一個 draw call），但每一件都留著自己的資料，掛在 branch.breakables：
//   { id, kind, material, pos, size, ry, taken, take() }
//   material 是材質類別：'紙' '塑膠' '金屬' '玻璃' '布' '木'（陶瓷杯、盆器算玻璃那一類：會碎）
//   pos 是底部正中央的位置，size 是長寬高（公尺）
//   take() 把這一件從合併的 mesh 裡拿掉，回傳一個獨立的 Mesh（原點在底部正中央），之後要丟、要砸都用它
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, BRAND, FONT } from './textures.js';
import { walnut } from './surfaces.js';
import { atlasPlane, std, tint } from './builder.js';

const WX = [-6, -3, 0, 3, 6], TOP = 1.101; // 跟 branch.js 的 WINDOWS_X、檯面高度一致

// ---------- 告示、貼紙、號碼燈：畫在同一張圖上 ----------
function prints() {
  const cells = {};
  const tex = canvasTexture(1024, 1024, (g, W) => {
    let x = 4, y = 4, rowH = 0;
    const tile = (id, w, h, bg, draw) => {
      if (x + w + 4 > W) { x = 4; y += rowH + 8; rowH = 0; }
      g.save(); g.translate(x, y); g.fillStyle = bg; g.fillRect(-2, -2, w + 4, h + 4); draw(w, h); g.restore();
      cells[id] = [(x + 0.5) / W, 1 - (y + h - 0.5) / W, (x + w - 0.5) / W, 1 - (y + 0.5) / W];
      x += w + 8; rowH = Math.max(rowH, h);
    };
    const t = (s, px, py, size, color = '#222', weight = 700, rot = 0) => {
      g.save(); g.translate(px, py); g.rotate(rot); g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore();
    };
    const paper = '#fbfaf3', pen = '#1d3f9c', red = '#c8231c';
    tile('respect', 280, 200, paper, (w, h) => {
      g.fillStyle = BRAND.green; g.fillRect(0, 0, w, 44); t('敬告客戶', w / 2, 23, 26, '#fff', 800);
      t('請尊重臨櫃同仁', w / 2, 84, 30, '#111', 900);
      t('辱罵、恐嚇、騷擾行為', w / 2, 126, 21); t('本行將錄影存證並依法處理', w / 2, 156, 21);
      t('桂圓銀行 雲朵路分行', w / 2, 186, 13, '#666', 500);
    });
    tile('bring', 280, 200, paper, (w, h) => {
      g.fillStyle = BRAND.red; g.fillRect(0, 0, w, 44); t('臨櫃辦理請備妥', w / 2, 23, 25, '#fff', 800);
      t('身分證件', w / 2, 82, 28, '#111', 900); t('原留印鑑・存摺', w / 2, 120, 28, '#111', 900);
      t('忘記帶的話，我們也變不出來', w / 2, 168, 17, pen, 700, -0.03);
    });
    for (let n = 1; n <= 5; n++) tile(`led${n}`, 96, 60, '#140606', (w, h) => {
      g.shadowColor = '#ff3b30'; g.shadowBlur = 8;
      t(String(n), 26, h / 2 + 2, 46, '#ff4136', 900); t(n === 5 ? '暫停' : '服務中', 66, h / 2 + 2, 15, n === 5 ? '#ffb020' : '#49e06a', 800);
    });
    tile('exit', 300, 100, '#0b8a3e', (w, h) => {
      g.fillStyle = '#fff'; g.fillRect(14, 16, 62, 68);
      g.fillStyle = '#0b8a3e'; g.beginPath(); g.arc(50, 34, 8, 0, 7); g.fill(); g.fillRect(42, 44, 14, 22); g.fillRect(34, 48, 26, 6); g.fillRect(38, 64, 8, 16); g.fillRect(52, 64, 8, 14);
      t('緊急出口', 185, 40, 44, '#fff', 900); t('EXIT', 185, 80, 22, '#fff', 800);
    });
    tile('mat', 480, 190, '#7a1418', (w, h) => {
      g.strokeStyle = '#3d0a0c'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
      for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.16})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 2); }
      t('歡 迎 光 臨', w / 2, h / 2 - 8, 62, '#f1d9a6', 900); t('WELCOME', w / 2, h - 34, 20, '#f1d9a6', 700);
      g.fillStyle = 'rgba(60,50,40,0.28)'; g.beginPath(); g.ellipse(w / 2, h / 2, 150, 60, 0, 0, 7); g.fill(); // 大家都踩中間
    });
    tile('helmet', 200, 200, '#fff', (w, h) => {
      g.strokeStyle = red; g.lineWidth = 12; g.beginPath(); g.arc(w / 2, 78, 60, 0, 7); g.stroke();
      g.fillStyle = '#333'; g.beginPath(); g.arc(w / 2, 82, 34, Math.PI, 0); g.fill(); g.fillRect(w / 2 - 34, 82, 68, 10); g.fillRect(w / 2 - 22, 96, 44, 16);
      g.beginPath(); g.moveTo(w / 2 - 42, 36); g.lineTo(w / 2 + 42, 120); g.stroke();
      t('進入本行請脫', w / 2, 160, 22, '#111', 900); t('安全帽・口罩', w / 2, 186, 22, '#111', 900);
    });
    tile('cctv', 220, 80, '#f7d21a', (w, h) => { t('錄影監視中', w / 2, 30, 30, '#111', 900); t('本行與警局連線', w / 2, 62, 17, '#111', 700); });
    tile('broken', 200, 280, paper, (w, h) => {
      t('本機暫停服務', w / 2, 70, 29, '#111', 900); t('造成不便', w / 2, 118, 22); t('敬請見諒', w / 2, 148, 22);
      t('已報修', w / 2 - 12, 206, 28, red, 800, -0.07); t('（第 3 次）', w / 2 + 14, 242, 22, red, 700, -0.07);
      g.fillStyle = 'rgba(200,190,150,0.75)'; g.fillRect(70, -2, 60, 18); g.fillRect(70, h - 16, 60, 18); // 膠帶
    });
    tile('one', 200, 70, '#fff36b', (w, h) => { t('抽一張就好', w / 2, 24, 26, pen, 800, -0.02); t('謝謝配合', w / 2, 52, 19, pen, 700, -0.02); });
    tile('board', 470, 300, '#f9faf8', (w, h) => {
      t('12 月業績　櫃檯組', 150, 26, 24, '#111', 800);
      g.strokeStyle = '#333'; g.lineWidth = 2;
      [['信用卡', '12', '2'], ['保險', '6', '1'], ['定期定額', '10', '0'], ['數位帳戶', '20', '3']].forEach(([a, b, c], i) => {
        const yy = 82 + i * 42; g.beginPath(); g.moveTo(14, yy + 20); g.lineTo(300, yy + 20); g.stroke();
        t(a, 70, yy, 23, '#1b1b1b', 700); t(b, 180, yy, 23, '#1b1b1b', 700); t(c, 255, yy, 27, c === '0' ? red : pen, 800, -0.05);
      });
      t('目標', 180, 54, 15, '#666', 600); t('實績', 255, 54, 15, '#666', 600);
      t('月底前補齊！', 388, 96, 25, red, 900, -0.1); t('—襄理', 420, 130, 18, red, 700, -0.1);
      g.strokeStyle = red; g.lineWidth = 3; g.beginPath(); g.ellipse(255, 166, 26, 19, -0.1, 0, 7); g.stroke();
      t('便當 11:00 前登記', 388, 206, 17, pen, 700); t('雞腿 5　排骨 3　素 1', 388, 232, 17, pen, 700); t('逾時自理', 388, 260, 17, pen, 700);
      t('距月底還有 8 個營業日', 150, 276, 15, '#555', 600);
    });
    tile('day', 150, 210, '#fff', (w, h) => {
      g.fillStyle = red; g.fillRect(0, 0, w, 36); t('12 月', w / 2, 19, 22, '#fff', 800);
      t('21', w / 2, 100, 92, red, 900); t('星期一', w / 2, 158, 18, '#333', 700);
      t('宜 納財', 42, 190, 15, '#333', 700); t('忌 口舌', 108, 190, 15, '#333', 700);
    });
    tile('pantry', 280, 200, paper, (w, h) => {
      t('茶水間公約', w / 2, 26, 25, '#111', 900);
      ['微波爐一次一個便當', '便當請寫名字', '冰箱每週五清', '沒寫名字的算公家的'].forEach((s, i) => t(s, w / 2, 68 + i * 32, 20));
      t('魚請不要微波，拜託', w / 2, 184, 17, pen, 700, -0.03);
    });
    tile('memo', 200, 280, paper, (w, h) => {
      t('資訊室通知', w / 2, 34, 23, '#111', 900);
      ['密碼請勿貼在', '螢幕、鍵盤、', '桌墊下面'].forEach((s, i) => t(s, w / 2, 86 + i * 34, 23));
      t('（抽屜裡也不行）', w / 2, 206, 18); t('上次稽核 5 張', w / 2, 250, 19, red, 800, -0.05);
    });
    tile('ext', 100, 240, red, (w, h) => { ['滅', '火', '器'].forEach((s, i) => t(s, w / 2, 48 + i * 72, 56, '#fff', 900)); });
  });
  return { tex, cells };
}

// ---------- 小東西的形狀（原點在底部正中央） ----------
const box = (w, h, d, c, x = 0, y = 0, z = 0, ry = 0) => tint(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y + h / 2, z), c);
const cyl = (r1, r2, h, c, x = 0, y = 0, z = 0, seg = 10) => tint(new THREE.CylinderGeometry(r1, r2, h, seg).translate(x, y + h / 2, z), c);
const ball = (r, c, x = 0, y = 0, z = 0, sy = 1) => tint(new THREE.SphereGeometry(r, 10, 7).scale(1, sy, 1).translate(x, y, z), c);
const KINDS = {
  sanitizer: ['塑膠', () => [cyl(0.03, 0.034, 0.13, 0xdcefe9), cyl(0.011, 0.011, 0.045, 0xf5f5f5, 0, 0.13), box(0.05, 0.012, 0.016, 0xf5f5f5, 0.014, 0.172)]],
  mug: ['玻璃', (c = 0xf1ede2) => [cyl(0.04, 0.034, 0.09, c), box(0.012, 0.05, 0.028, c, 0.047, 0.02), cyl(0.034, 0.034, 0.004, 0x5a3a22, 0, 0.082)]],
  tray: ['塑膠', () => [box(0.26, 0.012, 0.34, 0x3c4046), box(0.26, 0.05, 0.01, 0x3c4046, 0, 0, 0.165), box(0.26, 0.05, 0.01, 0x3c4046, 0, 0, -0.165), box(0.01, 0.05, 0.34, 0x3c4046, 0.125), box(0.01, 0.05, 0.34, 0x3c4046, -0.125), box(0.21, 0.028, 0.297, 0xfbfaf4, 0, 0.012, 0, 0.04)]],
  vouchers: ['紙', () => [box(0.09, 0.04, 0.19, 0xf4efda), box(0.094, 0.042, 0.012, 0xb8862f, 0, 0, 0.03), box(0.09, 0.002, 0.19, 0xf7d9d2, 0, 0.04)]], // 橡皮筋綁著的一疊傳票
  penCup: ['塑膠', () => [cyl(0.035, 0.03, 0.09, 0x2d2f33), cyl(0.004, 0.004, 0.14, 0x1f5fbf, 0.01, 0.02, 0, 6), cyl(0.004, 0.004, 0.15, 0xd02a2a, -0.012, 0.02, 0.008, 6), cyl(0.004, 0.004, 0.13, 0x222222, 0, 0.02, -0.012, 6)]],
  tissue: ['紙', () => [box(0.22, 0.07, 0.115, 0x86b9d6), box(0.07, 0.035, 0.02, 0xffffff, 0, 0.07)]],
  stapler: ['金屬', () => [box(0.035, 0.018, 0.13, 0x23262a), box(0.03, 0.018, 0.125, 0xaeb4ba, 0, 0.022)]],
  inkpad: ['金屬', () => [cyl(0.042, 0.042, 0.02, 0xa81c1c, 0, 0, 0, 14), cyl(0.036, 0.036, 0.004, 0xd9b54a, 0, 0.02, 0, 14)]],
  cactus: ['玻璃', () => [cyl(0.04, 0.03, 0.05, 0xf1ebdd), cyl(0.022, 0.026, 0.07, 0x3d8b46, 0, 0.05, 0, 8), ball(0.022, 0x3d8b46, 0, 0.12)]],
  deskCal: ['紙', () => [box(0.16, 0.11, 0.012, 0xfdfcf6, 0, 0, 0.022).rotateX(-0.32), box(0.16, 0.11, 0.012, 0x2b2f35, 0, 0, -0.022).rotateX(0.32), box(0.16, 0.025, 0.014, BRAND.red, 0, 0.088, 0.024).rotateX(-0.32)]],
  plush: ['布', () => [ball(0.065, 0x9a6634, 0, 0.06, 0, 0.92), ball(0.011, 0x111111, -0.022, 0.075, 0.058), ball(0.011, 0x111111, 0.022, 0.075, 0.058), box(0.05, 0.008, 0.026, 0x3f9b4b, 0.02, 0.118, 0, 0.5), cyl(0.005, 0.005, 0.02, 0x5a3a22, 0, 0.115)]], // 桂圓吉祥物
  invoiceBox: ['塑膠', () => [box(0.13, 0.16, 0.1, 0xe4f1f6), box(0.132, 0.03, 0.102, 0xd7141a, 0, 0.16), box(0.11, 0.05, 0.004, 0xffffff, 0, 0.07, 0.051)]], // 發票捐贈箱
  flyers: ['紙', (c = 0xf3ead2) => [box(0.21, 0.03, 0.297, c), box(0.21, 0.002, 0.1, BRAND.green, 0, 0.03, -0.09)]],
  snack: ['塑膠', () => [box(0.15, 0.2, 0.045, 0x2f9a4a).rotateX(-0.12), box(0.1, 0.06, 0.047, 0xf7e36a, 0, 0.09).rotateX(-0.12)]], // 放在機器上保佑不當機的綠色零食
  glasses: ['玻璃', () => [box(0.05, 0.004, 0.032, 0xcfe3ee, -0.032), box(0.05, 0.004, 0.032, 0xcfe3ee, 0.032), box(0.016, 0.004, 0.005, 0x333333), box(0.004, 0.004, 0.12, 0x333333, -0.058, 0, 0.06), box(0.004, 0.004, 0.12, 0x333333, 0.058, 0, 0.06)]],
  wetSign: ['塑膠', () => [box(0.3, 0.62, 0.02, 0xf5c518, 0, 0, 0.09).rotateX(-0.2), box(0.3, 0.62, 0.02, 0xf5c518, 0, 0, -0.09).rotateX(0.2), box(0.22, 0.2, 0.004, 0x222222, 0, 0.26, 0.103).rotateX(-0.2)]],
  extinguisher: ['金屬', () => [cyl(0.07, 0.07, 0.4, 0xc81a1a, 0, 0, 0, 14), ball(0.07, 0xc81a1a, 0, 0.4, 0, 0.6), cyl(0.02, 0.02, 0.06, 0x222222, 0, 0.44), box(0.03, 0.02, 0.12, 0x222222, 0, 0.5, 0.03), cyl(0.012, 0.012, 0.32, 0x222222, 0.075, 0.12, 0, 6), box(0.1, 0.14, 0.002, 0xf4f1e6, 0, 0.16, 0.071)]],
  suggestion: ['木', () => [box(0.22, 0.2, 0.15, 0x9c6b3f), box(0.24, 0.02, 0.17, 0x7d532f, 0, 0.2), box(0.1, 0.004, 0.012, 0x1a1a1a, 0, 0.22), box(0.16, 0.07, 0.002, 0xfbfaf3, 0, 0.07, 0.076)]], // 意見箱
  clipboard: ['木', () => [box(0.23, 0.006, 0.32, 0xa9793f), box(0.2, 0.004, 0.28, 0xfbfaf4, 0, 0.006, 0.01), box(0.09, 0.016, 0.025, 0xaeb4ba, 0, 0.006, -0.145)]],
  binder: ['紙', (c = 0x2d5f9a) => [box(0.07, 0.31, 0.26, c), box(0.04, 0.1, 0.002, 0xfbfaf3, 0, 0.14, 0.131)]],
  coinRoll: ['金屬', () => [cyl(0.014, 0.014, 0.1, 0xc9a85c, 0, 0.014, 0, 8).rotateX(Math.PI / 2), cyl(0.014, 0.014, 0.1, 0xc9a85c, 0.03, 0.014, 0, 8).rotateX(Math.PI / 2)]],
};

export function dressBranch(root, B, M) {
  const { tex, cells } = prints();
  const printMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 });
  const print = (id, w, h, x, y, z, rot = {}) => B.add(atlasPlane(w, h, cells[id]), printMat, x, y, z, { ...rot, shadow: false });
  const N = { ry: Math.PI }, E = { ry: Math.PI / 2 }; // 朝大門、朝東

  // ---------- 櫃檯正面：木皮面板、不鏽鋼收邊、黑色踢腳、掛包包的鉤子 ----------
  const veneer = walnut(); veneer.repeat.set(5, 1);
  const panel = std(0xffffff, 0.5, 0, { map: veneer, envMapIntensity: 0.5 });
  WX.forEach((wx, i) => {
    B.box(2.66, 0.76, 0.014, wx, 0.57, -0.431, panel);
    B.box(2.68, 0.014, 0.02, wx, 0.958, -0.432, M.steel, { shadow: false });
    B.box(2.68, 0.1, 0.03, wx, 0.05, -0.405, M.black, { shadow: false });
    for (const dx of [-0.45, 0.45]) { B.cyl(0.006, 0.006, 0.05, wx + dx, 0.97, -0.46, M.steel, { rx: Math.PI / 2 }, 6); B.cyl(0.006, 0.006, 0.035, wx + dx, 0.955, -0.485, M.steel, {}, 6); }
    // 窗口號碼燈：小小一塊雙面的，架在左邊玻璃上緣；行員這一面也看得到自己窗口的狀態
    B.box(0.012, 0.1, 0.012, wx - 1.2, TOP + 0.81, -0.26, M.steel, { shadow: false });
    B.box(0.2, 0.115, 0.03, wx - 1.2, TOP + 0.915, -0.26, M.black, { shadow: false });
    print(`led${i + 1}`, 0.184, 0.105, wx - 1.2, TOP + 0.915, -0.2755, N);
    print(`led${i + 1}`, 0.184, 0.105, wx - 1.2, TOP + 0.915, -0.2445);
    // 玻璃上緣的不鏽鋼壓條
    for (const s of [-1, 1]) B.box(0.57, 0.012, 0.022, wx + s * 1.06, TOP + 0.76, -0.26, M.steel, { shadow: false });
  });
  // 柱子上的告示（貼久了有點歪）
  [-4.5, -1.5, 1.5, 4.5].forEach((x, i) => print(i % 2 ? 'bring' : 'respect', 0.27, 0.193, x, 0.8, -0.604, { ...N, rz: [0.012, -0.02, 0.015, -0.008][i] }));

  // ---------- 大廳：消防、出口、門口 ----------
  B.box(0.62, 0.22, 0.05, 0, 2.62, -13.5, M.white, { shadow: false }); print('exit', 0.6, 0.2, 0, 2.62, -13.473); // 掛在鐵捲門箱下緣
  for (const dx of [-0.24, 0.24]) B.box(0.012, 0.1, 0.012, dx, 2.78, -13.5, M.steel, { shadow: false });
  B.box(0.07, 0.24, 0.1, -8.76, 1.62, -3.2, M.red, { shadow: false }); print('ext', 0.1, 0.24, -8.722, 1.62, -3.2, E);
  // 緊急照明燈
  B.box(0.09, 0.14, 0.3, 8.75, 2.55, -12.5, M.white, { shadow: false });
  for (const dz of [-0.09, 0.09]) B.cyl(0.045, 0.035, 0.05, 8.68, 2.55, -12.5 + dz, M.light, { rz: Math.PI / 2, shadow: false }, 10);
  print('mat', 2.3, 0.91, 0, 0.007, -12.95, { rx: -Math.PI / 2 });
  for (const x of [-2.95, 2.95]) {
    print('helmet', 0.3, 0.3, x, 1.5, -13.92); print('helmet', 0.3, 0.3, x, 1.5, -14.08, N);
    print('cctv', 0.3, 0.11, x, 1.24, -13.92); print('cctv', 0.3, 0.11, x, 1.24, -14.08, N);
  }
  print('broken', 0.2, 0.28, -8.02, 1.23, -7.07, { ...E, rz: 0.02 });
  print('one', 0.2, 0.07, -5.6, 0.86, -12.205, { rz: -0.03 });
  // 大門進來的地方、櫃檯前面的地板被踩得比較舊
  B.shade(-1.5, 1.5, -13.6, -11.9, 0.3); B.shade(-7, 7, -1.5, -0.6, 0.25);

  // ---------- 後場：公文櫃、業績白板、日曆、茶水間公約 ----------
  for (let k = 0; k < 2; k++) {
    const x = 0.82 + k * 0.67;
    B.box(0.66, 1.05, 0.3, x, 0.525, 4.44, M.whiteMatte);
    for (const y of [0.3, 0.78]) { B.box(0.6, 0.006, 0.004, x, y - 0.22, 4.288, M.darkSteel, { shadow: false }); B.box(0.14, 0.02, 0.02, x, y, 4.28, M.darkSteel, { shadow: false }); }
  }
  B.solid(0.48, 1.83, 4.28, 4.6);
  B.box(1.58, 1.03, 0.025, 1.5, 1.92, 4.585, M.steel, { shadow: false }); print('board', 1.5, 0.957, 1.5, 1.92, 4.57, N);
  B.box(1.2, 0.03, 0.06, 1.5, 1.4, 4.55, M.steel, { shadow: false });
  print('memo', 0.21, 0.294, 3.3, 1.72, 4.588, { ...N, rz: -0.02 });
  print('day', 0.24, 0.336, 3.75, 1.78, 4.588, N);
  print('pantry', 0.3, 0.214, -0.95, 1.62, 4.588, { ...N, rz: 0.015 });

  // ---------- 拿得起來的小東西 ----------
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const items = [], geos = [];
  let cursor = 0, merged = null;
  const build = (kind, arg) => {
    const parts = KINDS[kind][1](arg).map((p) => { const q = p.index ? p.toNonIndexed() : p; q.deleteAttribute('uv'); return q; });
    const g = mergeGeometries(parts, false); parts.forEach((p) => p.dispose());
    return g;
  };
  const put = (kind, x, y, z, ry = 0, arg) => {
    const g = build(kind, arg); g.computeBoundingBox();
    const n = g.attributes.position.count, start = cursor; cursor += n;
    const it = {
      id: `${kind}-${items.length}`, kind, material: KINDS[kind][0], pos: new THREE.Vector3(x, y, z), size: g.boundingBox.getSize(new THREE.Vector3()), ry, taken: false, mesh: null,
      take() {
        if (it.taken) return it.mesh;
        const p = merged.geometry.attributes.position;
        for (let i = start; i < start + n; i++) p.setXYZ(i, 0, -50, 0);
        p.needsUpdate = true;
        const m = new THREE.Mesh(build(kind, arg), mat); m.position.copy(it.pos); m.rotation.y = ry; m.castShadow = true; m.name = it.id;
        root.add(m); it.taken = true; it.mesh = m;
        return m;
      },
    };
    geos.push(g.rotateY(ry).translate(x, y, z)); items.push(it);
    return it;
  };
  WX.forEach((wx, i) => {
    // 客人這一側
    put('sanitizer', wx - 1.23, TOP, -0.4, i * 0.7);
    put(['plush', 'tissue', 'invoiceBox', 'cactus', 'tissue'][i], wx + 1.22, TOP, -0.39, [0.3, 0.1, -0.2, 0, -0.12][i] + Math.PI);
    if (i === 2) return; // 3 號是玩家的桌子，上面的東西另外有互動
    // 行員這一側：每個人的桌子不太一樣
    put('tray', wx - 0.66, TOP, 0.3, [0.06, -0.05, 0, 0.1, -0.08][i]);
    put('vouchers', wx - 0.3, TOP, 0.24, [0.3, -0.2, 0, 0.15, 1.2][i]);
    put('mug', wx - 0.16, TOP, 0.5, i * 1.3, [0xf1ede2, 0x2e6f9e, 0, 0xd9534f, 0x3f9b4b][i]);
    put('penCup', wx - 0.98, TOP, 0.46);
    put(['stapler', 'inkpad', '', 'deskCal', 'tissue'][i], wx - 0.36, TOP, 0.52, [0.4, 0, 0, Math.PI + 0.2, 0.1][i]);
    put(['deskCal', 'cactus', '', 'coinRoll', 'inkpad'][i], wx + 1.0, TOP, 0.42, [Math.PI - 0.3, 0, 0, 0.5, 0][i]);
  });
  // 填單桌
  put('glasses', 6.36, 1.021, -3.32, 0.4); put('suggestion', 5.17, 1.021, -3.04, 0); put('clipboard', 6.3, 1.021, -3.06, -0.15);
  // 大廳地上
  put('wetSign', 7.45, 0, -10.4, 0.5); put('extinguisher', -8.6, 0, -3.2, Math.PI / 2); put('extinguisher', 8.6, 0, 3.45, -Math.PI / 2);
  // 機器上面、公文櫃上面
  put('snack', -8.42, 1.82, -7.15, Math.PI / 2); put('snack', 0.62, 1.05, 4.42, Math.PI + 0.2);
  [0x2d5f9a, 0x2d5f9a, 0x1f7a4d, 0x8a2f2f, 0x2d5f9a, 0x555a60].forEach((c, k) => put('binder', 0.86 + k * 0.078, 1.05, 4.44, Math.PI + (k === 5 ? 0.12 : 0), c));
  put('flyers', 1.55, 1.05, 4.44, Math.PI / 2 - 0.1, 0xe9eef2);

  merged = new THREE.Mesh(mergeGeometries(geos, false), mat);
  merged.castShadow = merged.receiveShadow = true; merged.matrixAutoUpdate = false; merged.name = '小東西';
  root.add(merged); geos.forEach((g) => g.dispose());
  return items;
}
