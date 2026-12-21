// 桂圓銀行分行：全部用程式拼出來。
// 參考台灣大型銀行分行常見樣子：亮白地磚與牆、櫃員背後深綠亮面磁磚牆、紅色窗口號碼橫帶、
// 紅色圓章 logo、白色弧形櫃檯配木紋隔板與玻璃、大廳紅色圓沙發、紅色 LED 日期鐘、天花板圓形燈槽。
// 座標：公尺，y 朝上。櫃檯沿 z=0，櫃員區 z>0（玩家），大廳 z<0，大門在 z=-14，街道更遠。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BRAND, floorTiles, greenTiles, woodGrain, ceilingTiles, textTexture, ledBoard,
  logoTexture, brandBanner, canvasTexture, FONT,
} from './textures.js';

export const WINDOWS_X = [-6, -3, 0, 3, 6]; // 1~5 號櫃檯
export const MY_WINDOW = 2; // index → 3 號櫃檯
export const COUNTER_TOP = 1.05;
export const LOBBY = { minX: -8.6, maxX: 8.6, minZ: -13.6, maxZ: -0.9 };
export const TELLER = { minX: -8.5, maxX: 8.5, minZ: 0.75, maxZ: 4.3 };

class Builder {
  constructor(root) {
    this.root = root;
    this.batches = new Map(); // material -> geometries
    this.colliders = []; // 玩家 XZ 碰撞盒 {minX,maxX,minZ,maxZ}
  }
  add(geo, mat, x, y, z, { rx = 0, ry = 0, rz = 0, s = null, batch = true, shadow = true } = {}) {
    if (!batch) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      if (s) m.scale.set(...s);
      m.castShadow = shadow; m.receiveShadow = true;
      this.root.add(m);
      return m;
    }
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const mtx = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      s ? new THREE.Vector3(...s) : new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(mtx);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!this.batches.has(mat)) this.batches.set(mat, []);
    this.batches.get(mat).push(g);
    return null;
  }
  box(w, h, d, x, y, z, mat, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, o); }
  rbox(w, h, d, r, x, y, z, mat, o = {}) { return this.add(new RoundedBoxGeometry(w, h, d, 2, r), mat, x, y, z, o); }
  cyl(rt, rb, h, x, y, z, mat, o = {}, seg = 24) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, o); }
  plane(w, h, x, y, z, mat, o = {}) { return this.add(new THREE.PlaneGeometry(w, h), mat, x, y, z, { shadow: false, ...o }); }
  solid(minX, maxX, minZ, maxZ) { this.colliders.push({ minX, maxX, minZ, maxZ }); }
  finish() {
    for (const [mat, geos] of this.batches) {
      const merged = mergeGeometries(geos, false);
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = !mat.transparent; m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      this.root.add(m);
      geos.forEach((g) => g.dispose());
    }
    this.batches.clear();
  }
}

const std = (color, roughness = 0.7, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function signMesh(tex, w, h, { emissive = 0, transparent = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, transparent, emissive: emissive ? 0xffffff : 0, emissiveMap: emissive ? tex : null, emissiveIntensity: emissive });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  return m;
}

export function buildBranch(scene) {
  const root = new THREE.Group();
  root.name = '桂圓銀行・雲朵路分行';
  scene.add(root);
  const B = new Builder(root);
  const interact = []; // 可互動物件 mesh（userData.interact = {id,label}）
  const anchors = {};

  // ---------- 材質 ----------
  const M = {
    floor: std(0xffffff, 0.16, 0, { map: floorTiles(18, 30) }),
    white: std(0xf6f6f3, 0.3),
    whiteMatte: std(0xf2f2ef, 0.85),
    ceiling: std(0xffffff, 0.95, 0, { map: ceilingTiles(9, 15) }),
    green: std(0xffffff, 0.18, 0.05, { map: greenTiles(9, 2) }),
    greenFlat: std(BRAND.green, 0.4),
    red: std(BRAND.red, 0.45),
    redFabric: std(0xc8121a, 0.95),
    wood: std(0xffffff, 0.55, 0, { map: woodGrain(1, 1) }),
    steel: std(0xc9ccd0, 0.32, 0.85),
    darkSteel: std(0x5b6168, 0.4, 0.7),
    black: std(0x111317, 0.35),
    screen: std(0x0d1a24, 0.2, 0, { emissive: 0x16324a, emissiveIntensity: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xd8f0ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false }),
    light: new THREE.MeshBasicMaterial({ color: 0xfffaf0 }),
    plant: std(0x2f8f3c, 0.8),
    pot: std(0xe9e4da, 0.6),
    asphalt: std(0x4a4d52, 0.95),
    sidewalk: std(0xb9b1a4, 0.9),
    rubber: std(0x22252a, 0.8),
    beige: std(0xe8dcc6, 0.8),
  };

  // ---------- 地板、天花板、牆 ----------
  const W = 17.6, zFront = -14, zBack = 4.7, L = zBack - zFront;
  B.box(W, 0.1, L, 0, -0.05, (zFront + zBack) / 2, M.floor, { shadow: false });
  B.box(W, 0.1, L, 0, 3.45, (zFront + zBack) / 2, M.ceiling, { shadow: false });
  // 側牆
  B.box(0.2, 3.5, L, -8.9, 1.75, (zFront + zBack) / 2, M.whiteMatte);
  B.box(0.2, 3.5, L, 8.9, 1.75, (zFront + zBack) / 2, M.whiteMatte);
  // 櫃員後牆：深綠磁磚
  B.box(W, 3.5, 0.2, 0, 1.75, zBack, M.green);
  // 牆腳白色踢腳
  B.box(W, 0.12, 0.05, 0, 0.06, zBack - 0.12, M.white);

  // 後牆 logo 圓章（像參考照片中央那顆紅章）
  const logo = signMesh(logoTexture(512), 1.3, 1.3, { transparent: true });
  logo.material.alphaTest = 0.5;
  logo.position.set(0, 2.35, zBack - 0.11); logo.rotation.y = Math.PI;
  root.add(logo);

  // 天花板：嵌燈、大廳圓形燈槽
  const downlight = new THREE.CircleGeometry(0.09, 16);
  for (let x = -7; x <= 7; x += 2.33) for (let z = -12.5; z <= 4; z += 2.2) {
    B.add(downlight, M.light, x, 3.39, z, { rx: Math.PI / 2, shadow: false });
  }
  const cove = new THREE.TorusGeometry(3.2, 0.12, 8, 64);
  B.add(cove, M.light, 0, 3.3, -7.5, { rx: Math.PI / 2, shadow: false });
  B.add(new THREE.TorusGeometry(3.45, 0.18, 8, 64), M.white, 0, 3.22, -7.5, { rx: Math.PI / 2 });

  // ---------- 櫃檯 ----------
  // 白色亮面櫃檯（客人側），木紋隔板，玻璃鰭片
  B.rbox(16.6, COUNTER_TOP, 0.95, 0.06, 0, COUNTER_TOP / 2, 0.05, M.white);
  B.box(16.8, 0.05, 1.15, 0, COUNTER_TOP + 0.025, 0.05, M.white);
  B.solid(-8.4, 8.4, -0.55, 0.62);
  // 客人側底部間接照明帶
  B.box(16.4, 0.04, 0.04, 0, 0.12, -0.44, M.light, { shadow: false });
  for (let i = 0; i <= 5; i++) {
    const x = -7.5 + i * 3;
    B.box(0.32, COUNTER_TOP + 0.08, 0.5, x, (COUNTER_TOP + 0.08) / 2, -0.35, M.wood);
    B.box(0.02, 0.75, 0.55, x, COUNTER_TOP + 0.4, -0.15, M.glass, { shadow: false });
  }
  // 窗口小號碼牌（客人看的那面）
  WINDOWS_X.forEach((x, i) => {
    const t = signMesh(textTexture(String(i + 1), { w: 128, h: 128, bg: BRAND.red, fg: '#fff', size: 92 }), 0.22, 0.22);
    t.position.set(x + 1.1, COUNTER_TOP + 0.2, -0.62); t.rotation.y = Math.PI;
    t.rotation.y = 0; root.add(t);
  });
  // 櫃檯正面品牌字
  const front = signMesh(brandBanner({ fg: BRAND.green }), 2.6, 0.65, { transparent: true });
  front.material.alphaTest = 0.3;
  front.position.set(0, 0.55, -0.43); root.add(front);

  // 紅色橫帶與窗口號碼（大廳看得到；從櫃員側看是背面，所以兩面都貼）
  B.box(16.6, 0.26, 0.14, 0, 2.72, -0.25, M.red);
  B.box(16.6, 0.6, 0.12, 0, 3.15, -0.25, M.whiteMatte);
  WINDOWS_X.forEach((x, i) => {
    const tex = textTexture(String(i + 1), { w: 128, h: 96, bg: null, fg: '#fff', size: 78 });
    const n = signMesh(tex, 0.36, 0.27, { transparent: true });
    n.position.set(x, 2.72, -0.33); root.add(n);
  });

  // 叫號 LED（大廳側，掛在橫帶上方）
  const lobbyLed = ledBoard(640, 200, { size: 104 });
  const led = signMesh(lobbyLed.tex, 1.8, 0.5, { emissive: 1.2 });
  led.position.set(0, 3.13, -0.32); root.add(led);
  B.box(1.9, 0.56, 0.1, 0, 3.13, -0.28, M.black);
  // 櫃員側小螢幕（玩家看得到的叫號狀態）
  const tellerLed = ledBoard(512, 200, { size: 92 });
  const tled = signMesh(tellerLed.tex, 0.62, 0.24, { emissive: 1.2 });
  tled.position.set(-1.05, COUNTER_TOP + 0.42, 0.18); tled.rotation.y = Math.PI; root.add(tled);
  B.box(0.66, 0.28, 0.04, -1.05, COUNTER_TOP + 0.42, 0.2, M.black);
  B.box(0.04, 0.3, 0.04, -1.05, COUNTER_TOP + 0.15, 0.22, M.darkSteel);

  // 窗口暫停服務牌（1、4、5 號：人手不足）
  [0, 3, 4].forEach((i) => {
    const s = signMesh(textTexture('暫停服務\n請洽 3 號櫃檯', { w: 256, h: 160, bg: '#fff', fg: BRAND.red, size: 40, border: BRAND.red }), 0.46, 0.29);
    s.position.set(WINDOWS_X[i], COUNTER_TOP + 0.17, -0.2); s.rotation.x = -0.25; s.rotation.y = Math.PI; root.add(s);
    const s2 = s.clone(); s2.rotation.y = 0; s2.position.z = -0.22; s2.rotation.x = 0.25; root.add(s2);
  });

  // 每個窗口的櫃員桌面配備（螢幕、鍵盤）
  WINDOWS_X.forEach((x, i) => {
    if (i === MY_WINDOW) return;
    B.box(0.55, 0.36, 0.04, x + 0.5, COUNTER_TOP + 0.3, 0.32, M.black, { ry: Math.PI + 0.2 });
    B.box(0.45, 0.03, 0.16, x + 0.35, COUNTER_TOP + 0.02, 0.42, M.darkSteel);
    // 櫃員椅
    B.cyl(0.24, 0.24, 0.08, x, 0.55, 1.25, M.black);
    B.cyl(0.03, 0.03, 0.5, x, 0.28, 1.25, M.darkSteel);
  });

  // ---------- 我的工作站（3 號櫃檯）----------
  const X = WINDOWS_X[MY_WINDOW];
  const top = COUNTER_TOP + 0.03;
  const desk = new THREE.Group(); desk.name = '3號櫃檯桌面'; root.add(desk);
  const mk = (geo, mat, x, y, z, id, label, opts = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(X + x, y, z);
    if (opts.ry) m.rotation.y = opts.ry;
    m.castShadow = true; m.receiveShadow = true;
    if (id) { m.userData.interact = { id, label }; interact.push(m); }
    desk.add(m);
    return m;
  };
  // 叫號鈕：紅色大圓鈕
  mk(new THREE.CylinderGeometry(0.09, 0.1, 0.04, 24), M.darkSteel, -0.45, top + 0.02, 0.42);
  const callBtn = mk(new THREE.CylinderGeometry(0.065, 0.07, 0.05, 24), std(0xff2a2a, 0.35, 0, { emissive: 0x660000 }), -0.45, top + 0.06, 0.42, 'call', '叫下一號');
  anchors.callButton = callBtn;
  // 點鈔機
  const cm = new THREE.Group(); cm.position.set(X - 0.95, top, 0.2); desk.add(cm);
  const cmBody = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.22, 0.3, 2, 0.03), std(0xe7e9ec, 0.4));
  cmBody.position.y = 0.11; cmBody.castShadow = true; cm.add(cmBody);
  const cmHop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.12), M.black); cmHop.position.set(0, 0.22, -0.06); cmHop.rotation.x = 0.5; cm.add(cmHop);
  const cmLed = signMesh(textTexture('0000', { w: 128, h: 48, bg: '#071', fg: '#bfffb0', size: 36 }), 0.12, 0.045);
  cmLed.position.set(0, 0.16, 0.151); cmLed.rotation.y = 0; cm.add(cmLed);
  cmBody.userData.interact = { id: 'counter_machine', label: '點鈔（長按 = 超頻）' }; interact.push(cmBody);
  anchors.countingMachine = cm;
  // 印章與印泥
  const stampGroup = new THREE.Group(); stampGroup.position.set(X - 0.48, top, 0.28); desk.add(stampGroup);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 20), std(0x8a0d12, 0.6)); pad.position.set(0.1, 0.012, 0.06); stampGroup.add(pad);
  const stamp = makeStamp(); stamp.position.set(-0.03, 0, 0); stampGroup.add(stamp);
  stamp.traverse((o) => { if (o.isMesh) { o.userData.interact = { id: 'stamp', label: '拿印章' }; interact.push(o); } });
  anchors.stamp = stamp; anchors.stampHome = stampGroup;
  // 電腦螢幕＋鍵盤
  const mon = mk(new THREE.BoxGeometry(0.56, 0.36, 0.03), M.black, 0.55, top + 0.32, 0.25, null, null, { ry: Math.PI - 0.25 });
  const monScreenTex = canvasTexture(512, 320, () => {});
  const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.32), new THREE.MeshBasicMaterial({ map: monScreenTex }));
  monScreen.position.set(0, 0, -0.017); monScreen.rotation.y = Math.PI; mon.add(monScreen);
  mk(new THREE.BoxGeometry(0.04, 0.3, 0.04), M.darkSteel, 0.55, top + 0.12, 0.23);
  const kb = mk(new THREE.BoxGeometry(0.46, 0.025, 0.16), std(0x2a2e35, 0.6), 0.32, top + 0.012, 0.5, 'keyboard', '打電腦（查資料）', { ry: -0.12 });
  anchors.monitor = { mesh: mon, tex: monScreenTex };
  // 桌上電話
  const phone = mk(new THREE.BoxGeometry(0.2, 0.06, 0.16), std(0xdfe3e6, 0.5), 1.0, top + 0.03, 0.42, 'phone', '撥電話（通報／找主管）', { ry: -0.3 });
  mk(new THREE.BoxGeometry(0.2, 0.05, 0.05), std(0x30353b, 0.5), 1.0, top + 0.08, 0.37, null, null, { ry: -0.3 });
  anchors.phone = phone;
  // 叫主管鈴（金色服務鈴）
  const bell = mk(new THREE.SphereGeometry(0.055, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(0xd4a63a, 0.25, 0.9), 1.2, top, 0.15, 'boss_bell', '按鈴叫主管出來面對');
  mk(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 18), M.black, 1.2, top + 0.003, 0.15);
  anchors.bell = bell;
  // 暫停服務立牌（擺爛）
  const pauseTex = textTexture('暫停服務', { w: 256, h: 112, bg: '#fff', fg: BRAND.red, size: 52, border: BRAND.red });
  const pause = mk(new THREE.BoxGeometry(0.34, 0.15, 0.02), new THREE.MeshStandardMaterial({ map: pauseTex, roughness: 0.6 }), 0.95, top + 0.08, 0.1, 'pause_sign', '放「暫停服務」牌（擺爛）', { ry: 0.25 });
  anchors.pauseSign = pause;
  // 現金抽屜（櫃檯櫃員側正面）
  const drawer = mk(new THREE.BoxGeometry(0.5, 0.12, 0.05), M.steel, 0.15, COUNTER_TOP - 0.12, 0.6, 'drawer', '開現金抽屜');
  anchors.drawer = drawer;
  // 號碼牌捲（可以無限丟）
  const roll = mk(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 16), std(0xffffff, 0.6), -0.2, top + 0.04, 0.47, 'ticket_roll', '拿號碼牌（右鍵丟）');
  roll.rotation.z = Math.PI / 2;
  // 文件放置區：客人把證件、存摺、單據放這裡
  anchors.docSpot = new THREE.Vector3(X + 0.05, top + 0.005, -0.12);
  anchors.custSpot = new THREE.Vector3(X, 0, -1.05);
  anchors.playerSpot = new THREE.Vector3(X, 0, 1.05);
  // 員工小抄
  const memo = signMesh(textTexture('今日目標\n信用卡 5 張\n基金 3 檔\n微笑 ∞', { w: 256, h: 256, bg: '#fff59a', fg: '#333', size: 40 }), 0.16, 0.16);
  memo.position.set(X + 0.55 - 0.3, top + 0.42, 0.28); memo.rotation.y = Math.PI - 0.25; root.add(memo);

  // ---------- 櫃員區後方 ----------
  // 補登機
  const pb = new THREE.Group(); pb.position.set(2.6, 0, 4.25); root.add(pb);
  const pbBody = new THREE.Mesh(new RoundedBoxGeometry(0.75, 1.15, 0.55, 2, 0.05), std(0xeef0f2, 0.4)); pbBody.position.y = 0.575; pbBody.castShadow = true; pb.add(pbBody);
  const pbSlot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.05), M.black); pbSlot.position.set(0, 0.95, -0.27); pb.add(pbSlot);
  const pbLabel = signMesh(textTexture('補登機', { w: 256, h: 96, bg: BRAND.green, fg: '#fff', size: 56 }), 0.4, 0.15); pbLabel.position.set(0, 1.05, -0.28); pbLabel.rotation.y = Math.PI; pb.add(pbLabel);
  pbBody.userData.interact = { id: 'passbook_printer', label: '補登存摺' }; interact.push(pbBody);
  B.solid(2.2, 3.0, 3.95, 4.6);
  anchors.passbookPrinter = pb;
  // 金庫門
  const vault = new THREE.Group(); vault.position.set(6.6, 0, 4.55); root.add(vault);
  const vd = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.18, 40), std(0x9aa1a8, 0.3, 0.9)); vd.rotation.x = Math.PI / 2; vd.position.y = 1.15; vault.add(vd);
  const vw = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 8, 24), std(0xd0d4d8, 0.2, 1)); vw.position.set(0, 1.15, -0.12); vault.add(vw);
  vault.userData.wheel = vw;
  // 飲水機、影印機、垃圾桶、盆栽
  B.rbox(0.4, 1.2, 0.4, 0.04, 4.6, 0.6, 4.3, M.white); B.cyl(0.17, 0.17, 0.4, 4.6, 1.4, 4.3, std(0x9fd3ff, 0.1, 0, { transparent: true, opacity: 0.7 }));
  B.solid(4.35, 4.85, 4.05, 4.6);
  B.rbox(1.0, 1.0, 0.6, 0.04, -2.6, 0.5, 4.25, std(0xdedfe1, 0.5)); B.box(0.9, 0.05, 0.4, -2.6, 1.03, 4.2, M.black);
  B.solid(-3.15, -2.05, 3.9, 4.6);
  const trash = mk(new THREE.CylinderGeometry(0.17, 0.14, 0.42, 18), std(0x6b7178, 0.6), 1.55, 0.21, 1.25, 'trash', '翻垃圾桶');
  trash.position.set(1.55, 0.21, 1.3);
  anchors.trash = trash;
  plant(B, M, -8.3, 4.2); plant(B, M, 8.3, 4.2); plant(B, M, 8.2, -13.2); plant(B, M, -8.2, -2); plant(B, M, 8.2, -2);

  // 主管辦公室（玻璃隔間，左後方）
  const ox0 = -8.8, ox1 = -5.2, oz0 = 2.3;
  B.box(ox1 - ox0, 2.6, 0.05, (ox0 + ox1) / 2, 1.3, oz0, M.glass, { shadow: false });
  B.box(0.05, 2.6, zBack - oz0, ox1, 1.3, (oz0 + zBack) / 2, M.glass, { shadow: false });
  B.box(ox1 - ox0, 0.08, 0.08, (ox0 + ox1) / 2, 2.6, oz0, M.steel);
  B.solid(ox0, ox1 + 0.05, oz0 - 0.05, oz0 + 0.05);
  B.solid(ox1 - 0.05, ox1 + 0.05, oz0, zBack);
  B.rbox(1.4, 0.75, 0.7, 0.03, -7.2, 0.375, 3.7, M.wood);
  B.box(0.5, 0.32, 0.03, -7.2, 0.95, 3.85, M.black);
  const ot = signMesh(textTexture('襄理室', { w: 256, h: 96, bg: '#fff', fg: BRAND.green, size: 56 }), 0.6, 0.22);
  ot.position.set((ox0 + ox1) / 2, 2.35, oz0 - 0.04); ot.rotation.y = Math.PI; root.add(ot);
  const sv = signMesh(textTexture('服務熱忱\n微笑是最好的語言', { w: 512, h: 256, bg: BRAND.red, fg: '#fff', size: 56 }), 1.3, 0.65);
  sv.position.set(-8.78, 1.9, 3.4); sv.rotation.y = Math.PI / 2; root.add(sv);
  anchors.bossOffice = new THREE.Vector3(-7.1, 0, 3.0);
  anchors.bossDoor = new THREE.Vector3(-5.0, 0, 1.6);

  // 員工出入口（右側牆）：走出去＝爽快離職
  const door = new THREE.Group(); door.position.set(8.78, 0, 2.6); root.add(door);
  const dpanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.1, 1.0), std(0x8c96a0, 0.5, 0.4)); dpanel.position.y = 1.05; door.add(dpanel);
  const exitTex = textTexture('員工出入口', { w: 256, h: 64, bg: '#0a8f3c', fg: '#fff', size: 40 });
  const exitSign = signMesh(exitTex, 0.6, 0.15, { emissive: 1 }); exitSign.position.set(-0.04, 2.3, 0); exitSign.rotation.y = -Math.PI / 2; door.add(exitSign);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.7), M.steel); bar.position.set(-0.06, 1.0, 0); door.add(bar);
  dpanel.userData.interact = { id: 'back_door', label: '推開後門……（直接下班？）' }; interact.push(dpanel);
  anchors.backDoor = door;

  // 櫃員區與大廳間：左右端小門擋住
  B.solid(-8.9, -8.3, -0.6, 0.8); B.solid(8.3, 8.9, -0.6, 0.8);

  // 紅色 LED 日期時鐘（櫃員後牆，玩家回頭看得到；大廳右牆也一個）
  const clockLed = ledBoard(768, 160, { size: 96 });
  const cl = signMesh(clockLed.tex, 1.6, 0.33, { emissive: 1.2 }); cl.position.set(-3.4, 2.6, zBack - 0.11); cl.rotation.y = Math.PI; root.add(cl);
  B.box(1.7, 0.42, 0.05, -3.4, 2.6, zBack - 0.08, std(0xf4f4f2, 0.4));
  B.box(1.7, 0.05, 0.06, -3.4, 2.38, zBack - 0.09, M.greenFlat);
  const lobbyClock = signMesh(clockLed.tex, 1.6, 0.33, { emissive: 1.2 }); lobbyClock.position.set(8.78, 2.5, -4); lobbyClock.rotation.y = -Math.PI / 2; root.add(lobbyClock);
  B.box(0.05, 0.42, 1.7, 8.8, 2.5, -4, std(0xf4f4f2, 0.4));

  // ---------- 大廳 ----------
  // 紅色圓沙發（中間有圓柱靠背）
  const sofaSpots = [];
  const roundSofa = (cx, cz) => {
    B.cyl(1.05, 1.05, 0.42, cx, 0.21, cz, M.redFabric, {}, 32);
    B.cyl(1.07, 1.07, 0.06, cx, 0.03, cz, M.white, {}, 32);
    B.cyl(0.32, 0.45, 0.65, cx, 0.74, cz, M.redFabric, {}, 24);
    B.solid(cx - 1.05, cx + 1.05, cz - 1.05, cz + 1.05);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.3;
      sofaSpots.push({ pos: new THREE.Vector3(cx + Math.cos(a) * 1.4, 0, cz + Math.sin(a) * 1.4), face: Math.atan2(Math.cos(a), Math.sin(a)), taken: null });
    }
  };
  roundSofa(-4.2, -6.4); roundSofa(4.4, -8.6);
  // 波浪紅長椅
  for (let k = 0; k < 5; k++) {
    const x = -1.8 + k * 0.95, z = -9.8 + Math.sin(k * 0.9) * 0.35;
    B.rbox(0.95, 0.4, 0.7, 0.12, x, 0.3, z, M.redFabric, { ry: Math.cos(k * 0.9) * 0.3 });
    B.box(0.04, 0.1, 0.04, x, 0.05, z, M.steel);
    sofaSpots.push({ pos: new THREE.Vector3(x, 0, z + 0.75), face: 0, taken: null });
  }
  B.solid(-2.4, 2.5, -10.3, -9.3);
  anchors.seats = sofaSpots;
  // 排隊紅龍柱
  for (let k = 0; k < 4; k++) {
    B.cyl(0.05, 0.05, 0.95, -2.2 + k * 1.4, 0.475, -2.6, M.steel);
    B.cyl(0.16, 0.18, 0.04, -2.2 + k * 1.4, 0.02, -2.6, M.steel);
    if (k < 3) B.box(1.35, 0.05, 0.01, -1.5 + k * 1.4, 0.85, -2.6, M.red);
  }
  // 取號機
  const tm = new THREE.Group(); tm.position.set(-5.6, 0, -12.4); root.add(tm);
  const tmb = new THREE.Mesh(new RoundedBoxGeometry(0.5, 1.35, 0.4, 2, 0.05), std(0xf3f3f1, 0.35)); tmb.position.y = 0.675; tmb.castShadow = true; tm.add(tmb);
  const tms = signMesh(textTexture('取號機\n存提款・匯款・其他', { w: 256, h: 160, bg: BRAND.green, fg: '#fff', size: 38 }), 0.4, 0.25); tms.position.set(0, 1.15, 0.205); tm.add(tms);
  B.solid(-5.9, -5.3, -12.65, -12.15);
  anchors.ticketMachine = new THREE.Vector3(-5.6, 0, -11.75);
  // ATM 牆
  for (let k = 0; k < 3; k++) {
    const z = -11.5 + k * 1.5;
    B.box(0.7, 1.7, 1.1, -8.45, 0.85, z, std(0xb8bec4, 0.35, 0.7));
    B.box(0.02, 0.35, 0.45, -8.09, 1.3, z, M.screen);
    B.box(0.12, 0.05, 0.6, -8.05, 1.05, z, M.darkSteel);
  }
  const atmSign = signMesh(textTexture('自動櫃員機 24H', { w: 512, h: 96, bg: BRAND.red, fg: '#fff', size: 56 }), 2.6, 0.48); atmSign.position.set(-8.78, 2.3, -10); atmSign.rotation.y = Math.PI / 2; root.add(atmSign);
  B.solid(-8.9, -8.05, -12.2, -8.8);
  // 牆上電視（理財廣告）
  const tvTex = textTexture('桂圓理財\n年化報酬 0.0001%\n穩穩的，不會漲', { w: 640, h: 360, bg: '#0f3d2f', fg: '#ffe9a8', size: 62 });
  const tv = signMesh(tvTex, 1.9, 1.07, { emissive: 0.7 }); tv.position.set(8.77, 2.0, -9.5); tv.rotation.y = -Math.PI / 2; root.add(tv);
  B.box(0.06, 1.15, 2.0, 8.82, 2.0, -9.5, M.black);
  // 填單桌
  B.rbox(1.6, 1.0, 0.7, 0.05, 5.8, 0.5, -3.2, M.white);
  B.box(1.5, 0.02, 0.6, 5.8, 1.01, -3.2, M.wood);
  B.solid(5.0, 6.6, -3.55, -2.85);
  const formSign = signMesh(textTexture('填單區\n請先填單再抽號', { w: 256, h: 160, bg: '#fff', fg: BRAND.green, size: 38 }), 0.5, 0.31);
  formSign.position.set(5.8, 1.25, -3.2); formSign.rotation.y = Math.PI; root.add(formSign);
  // 海報
  const posterTex = textTexture('防詐三步驟\n一聽 二掛 三查證\n☎ 165', { w: 360, h: 512, bg: '#fff7df', fg: '#b3121a', size: 56 });
  const poster = signMesh(posterTex, 0.7, 1.0); poster.position.set(-8.78, 1.6, -4.4); poster.rotation.y = Math.PI / 2; root.add(poster);
  const poster2 = signMesh(textTexture('辦卡送\n桂圓乾一包', { w: 360, h: 512, bg: BRAND.red, fg: '#fff', size: 64 }), 0.7, 1.0); poster2.position.set(8.78, 1.6, -6.6); poster2.rotation.y = -Math.PI / 2; root.add(poster2);

  // ---------- 門面、自動門、鐵捲門 ----------
  // 前牆：兩側玻璃落地窗＋中間自動門
  B.box(6.4, 3.5, 0.15, -5.6, 1.75, zFront, M.glass, { shadow: false });
  B.box(6.4, 3.5, 0.15, 5.6, 1.75, zFront, M.glass, { shadow: false });
  for (const x of [-8.8, -2.4, 2.4, 8.8]) B.box(0.15, 3.5, 0.2, x, 1.75, zFront, M.steel);
  B.box(4.8, 0.7, 0.3, 0, 3.1, zFront, M.whiteMatte);
  B.solid(-8.9, -2.35, zFront - 0.2, zFront + 0.15);
  B.solid(2.35, 8.9, zFront - 0.2, zFront + 0.15);
  // 窗上貼字
  const winText = signMesh(textTexture('營業時間 09:00–15:30', { w: 512, h: 64, bg: null, fg: '#ffffff', size: 40 }), 2.4, 0.3, { transparent: true });
  winText.position.set(-5.6, 2.3, zFront + 0.09); winText.rotation.y = Math.PI; root.add(winText);
  // 自動門兩片
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.75, 0.06), M.glass); doorL.position.set(-1.15, 1.375, zFront); root.add(doorL);
  const doorR = doorL.clone(); doorR.position.x = 1.15; root.add(doorR);
  const doorFrameMat = M.steel;
  B.box(4.8, 0.08, 0.1, 0, 2.77, zFront, doorFrameMat);
  anchors.entrance = new THREE.Vector3(0, 0, zFront + 0.8);
  anchors.outside = new THREE.Vector3(0, 0, zFront - 3);
  // 鐵捲門：一片片橫向鐵片，捲在門頂盒子裡
  const gate = new THREE.Group(); gate.position.set(0, 0, zFront + 0.25); root.add(gate);
  const slatGeo = new THREE.BoxGeometry(4.75, 0.16, 0.05);
  const slatMat = std(0xa9b0b6, 0.45, 0.75);
  const slatMat2 = std(0x949ca3, 0.45, 0.75);
  const slats = [];
  for (let k = 0; k < 18; k++) {
    const s = new THREE.Mesh(slatGeo, k % 2 ? slatMat : slatMat2);
    s.castShadow = true; gate.add(s); slats.push(s);
  }
  const gateBox = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.45, 0.45), std(0x7e868d, 0.5, 0.6)); gateBox.position.set(0, 3.05, 0); gate.add(gateBox);
  const gateState = { open: 1 };
  const setGate = (open) => {
    gateState.open = THREE.MathUtils.clamp(open, 0, 1);
    const bottom = 2.85 * gateState.open; // 鐵門下緣高度
    slats.forEach((s, k) => {
      const y = bottom + k * 0.158 + 0.08;
      s.visible = y < 2.9;
      s.position.set(0, y, 0);
    });
  };
  setGate(1);
  anchors.gate = { group: gate, set: setGate, state: gateState };
  // 鐵門開關（櫃員區右側柱子上）
  const gsw = new THREE.Group(); gsw.position.set(7.9, 1.25, 0.72); root.add(gsw);
  const gswBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.08), std(0xf0c419, 0.5)); gsw.add(gswBox);
  const gswBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 16), std(0xd7141a, 0.4)); gswBtn.rotation.x = Math.PI / 2; gswBtn.position.z = 0.05; gsw.add(gswBtn);
  const gswLabel = signMesh(textTexture('鐵捲門', { w: 128, h: 48, bg: '#111', fg: '#ffd21f', size: 32 }), 0.2, 0.075); gswLabel.position.set(0, 0.24, 0.045); gsw.add(gswLabel);
  gsw.rotation.y = Math.PI;
  gswBox.userData.interact = { id: 'gate_switch', label: '拉鐵捲門！' }; interact.push(gswBox);
  gswBtn.userData.interact = gswBox.userData.interact; interact.push(gswBtn);
  B.box(0.3, 3.4, 0.3, 8.05, 1.7, 0.75, M.white); // 柱子

  // ---------- 街道 ----------
  B.box(30, 0.12, 4, 0, -0.06, -16.2, M.sidewalk, { shadow: false });
  B.box(40, 0.1, 9, 0, -0.1, -22.7, M.asphalt, { shadow: false });
  for (let x = -18; x < 18; x += 3) B.box(1.6, 0.01, 0.15, x, -0.04, -22.7, std(0xf5f5f0, 0.8), { shadow: false });
  // 機車停一排
  for (let k = 0; k < 7; k++) scooter(B, M, -9 + k * 1.1 + (k > 3 ? 6 : 0), -17.2, k);
  // 對街店面（虛構招牌）
  const shops = [
    { name: '阿姐早餐', bg: '#ff8a1f', x: -11 },
    { name: '好鄰居便利商店', bg: '#1f7fd6', x: -3.5 },
    { name: '雲朵巷手搖飲', bg: '#5a3b8c', x: 4 },
    { name: '永和豆漿大王', bg: '#d61f2b', x: 11.5 },
  ];
  shops.forEach((s, k) => {
    B.box(7.2, 9 + (k % 2) * 2, 3, s.x, 4.5 + (k % 2), -28.5, std([0xeadfcf, 0xd9dde2, 0xe6d2c6, 0xdfe4d6][k], 0.9));
    B.box(6.8, 2.6, 0.1, s.x, 1.3, -26.95, std(0x2b3440, 0.3, 0, { emissive: 0x1a2430, emissiveIntensity: 0.6 }));
    const sign = signMesh(textTexture(s.name, { w: 512, h: 128, bg: s.bg, fg: '#fff', size: 72 }), 6, 1.4, { emissive: 0.6 });
    sign.position.set(s.x, 3.4, -26.9); root.add(sign);
    for (let f = 0; f < 3; f++) for (let wx = -2; wx <= 2; wx += 2) B.box(1.2, 1.0, 0.05, s.x + wx, 5.5 + f * 1.8, -26.95, std(0x9cc3d8, 0.15, 0.2));
  });
  // 天空
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 16, 8), new THREE.MeshBasicMaterial({ color: 0xbfe1f5, side: THREE.BackSide, fog: false }));
  root.add(sky);

  B.finish();

  return {
    root, interact, anchors, colliders: B.colliders,
    leds: { lobby: lobbyLed, teller: tellerLed, clock: clockLed, counter: cmLed },
    doors: {
      left: doorL, right: doorR, open: 0,
      set(v) { this.open = v; doorL.position.x = -1.15 - v * 1.9; doorR.position.x = 1.15 + v * 1.9; },
    },
    materials: M,
  };
}

function makeStamp() {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.09, 14), std(0x7a3b17, 0.5)); handle.position.y = 0.09;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10), std(0x7a3b17, 0.5)); knob.position.y = 0.14;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.045, 18), std(0xd9c9a3, 0.6)); base.position.y = 0.025;
  const ink = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.006, 18), std(0xc4141b, 0.5)); ink.position.y = 0.002;
  for (const m of [handle, knob, base, ink]) { m.castShadow = true; g.add(m); }
  return g;
}

function plant(B, M, x, z) {
  B.cyl(0.25, 0.2, 0.5, x, 0.25, z, M.pot);
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9;
    B.add(new THREE.SphereGeometry(0.22, 8, 6), M.plant, x + Math.cos(a) * 0.15, 0.75 + (k % 3) * 0.22, z + Math.sin(a) * 0.15, { s: [1, 1.6, 0.6], ry: a });
  }
  B.solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3);
}

function scooter(B, M, x, z, k) {
  const colors = [0xd7141a, 0xf2f2f2, 0x1f6fd6, 0x222222, 0xf0c419, 0x2fa36b, 0x9a9a9a];
  const c = std(colors[k % colors.length], 0.4, 0.2);
  B.rbox(0.42, 0.45, 1.3, 0.12, x, 0.5, z, c, { ry: Math.PI / 2 + 0.15 });
  B.rbox(0.3, 0.12, 0.65, 0.05, x, 0.78, z, M.rubber, { ry: Math.PI / 2 + 0.15 });
  B.cyl(0.22, 0.22, 0.1, x - 0.55, 0.22, z, M.rubber, { rz: Math.PI / 2, ry: 0.15 }, 14);
  B.cyl(0.22, 0.22, 0.1, x + 0.55, 0.22, z, M.rubber, { rz: Math.PI / 2, ry: 0.15 }, 14);
  B.box(0.06, 0.5, 0.06, x - 0.6, 0.95, z, M.darkSteel);
  B.box(0.06, 0.06, 0.55, x - 0.6, 1.2, z, M.darkSteel);
}

export function drawMonitor(tex, lines, accent = '#1d4a3c') {
  const c = tex.userData.canvas, g = c.getContext('2d');
  g.fillStyle = '#eef3f0'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = accent; g.fillRect(0, 0, c.width, 44);
  g.fillStyle = '#fff'; g.font = `900 26px ${FONT}`; g.textBaseline = 'middle'; g.fillText('桂圓銀行 櫃員作業系統 v1.0（請勿關機）', 14, 22);
  g.fillStyle = '#123'; g.font = `700 24px ${FONT}`;
  lines.forEach((l, i) => {
    g.fillStyle = l.startsWith('!') ? '#c4141b' : '#123';
    g.fillText(l.replace(/^!/, ''), 18, 76 + i * 34);
  });
  tex.needsUpdate = true;
}
