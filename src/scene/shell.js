// 分行的殼：地板、牆、天花板，和天花板上的東西（平板燈、筒燈、冷氣出風口、灑水頭、偵煙器、喇叭、監視器、吊燈）。
// 參考台灣分行常見的樣子：輕鋼架天花板配 60×60 平板燈、拋光石英磚地板、白牆加深色踢腳板。
// 明暗是開場算好貼上去的（surfaces.js），不是每一格即時算。
import * as THREE from 'three';
import { quartzTiles, ceilingBoard, lightPanel, lacquerGlass, bakeFloor, bakeWall, bakeCeiling, bakedLit } from './surfaces.js';
import { std } from './builder.js';

export const ROOM = { x0: -8.8, x1: 8.8, z0: -14, z1: 4.6, h: 3.4 };
const CELL = 0.6; // 輕鋼架一格

// 四個角依逆時針（從看得到的那一面看）給，uv 是磚的重複、uv1 是整面 0~1（給烘焙的明暗用）
function panel(corners, uv, uv1) {
  const g = new THREE.BufferGeometry();
  const idx = [0, 1, 2, 0, 2, 3];
  g.setAttribute('position', new THREE.Float32BufferAttribute(idx.flatMap((i) => corners[i]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(idx.flatMap((i) => uv[i]), 2));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(idx.flatMap((i) => uv1[i]), 2));
  g.computeVertexNormals();
  return g;
}

export function buildShell(root, B, M, { low = false, reflect = !low } = {}) {
  const { x0, x1, z0, z1, h: H } = ROOM;
  const W = x1 - x0, L = z1 - z0;
  const add = (geo, mat, receive = false) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = receive; m.matrixAutoUpdate = false; root.add(m); return m; };

  // ----- 燈的位置（都落在輕鋼架的格子中心）-----
  const troffers = [];
  for (const x of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) for (const z of [-11.7, -9.3, -6.9, -4.5, -2.1, 1.5, 3.3]) {
    if (Math.abs(x) > 7 && z < -4) continue; // 兩側靠牆那排改用筒燈洗牆
    troffers.push([x, z]);
  }
  const washZ = [-12.9, -10.5, -8.1, -5.7, -3.3];
  const wallLamps = [...washZ.map((z) => [-8.1, z]), ...washZ.map((z) => [8.1, z]), ...[-5.7, -3.3, -0.9, 0.9, 3.3, 5.7].map((x) => [x, 3.9]), [8.1, 2.1]];
  const ring = { x: 0, z: -7.5, y: 2.72, r: 2.3 };

  // ----- 地板 -----
  const tiles = quartzTiles(low ? 256 : 512);
  const floorMat = bakedLit(new THREE.MeshStandardMaterial({ map: tiles.map, roughnessMap: tiles.rough, roughness: 1, metalness: 0, envMapIntensity: 0.55 }));
  if (!reflect) { floorMat.color.setScalar(1.06); floorMat.envMapIntensity = 0.9; } // 中階和手機沒有倒影那一層，地板自己亮一點
  const T = CELL * 2; // 一張貼圖是 2×2 片
  const floor = add(panel(
    [[x0, 0, z0], [x0, 0, z1 + 0.1], [x1, 0, z1 + 0.1], [x1, 0, z0]],
    [[x0 / T, z0 / T], [x0 / T, z1 / T], [x1 / T, z1 / T], [x1 / T, z0 / T]],
    [[0, 1], [0, 0], [1, 0], [1, 1]],
  ), floorMat, true);
  floor.name = '地板';

  // ----- 天花板 -----
  const board = ceilingBoard(low ? 64 : 128);
  const ceilMat = new THREE.MeshBasicMaterial({ map: board, color: 0xffffff });
  add(panel(
    [[x0, H, z0], [x1, H, z0], [x1, H, z1 + 0.1], [x0, H, z1 + 0.1]],
    [[x0 / CELL, z0 / CELL], [x1 / CELL, z0 / CELL], [x1 / CELL, z1 / CELL], [x0 / CELL, z1 / CELL]],
    [[0, 1], [1, 1], [1, 0], [0, 0]],
  ), ceilMat);
  ceilMat.aoMap = bakeCeiling({ x0, x1, z0, z1, glow: [[ring.x, ring.z, 3.6, 0.5], [0, -13.6, 5, 0.45], ...troffers.map(([x, z]) => [x, z, 1.1, 0.16])] });
  ceilMat.aoMap.channel = 1;

  // ----- 牆 -----
  // 側牆是不反光的白漆，整面的光直接用烘焙的（不吃即時燈光，最省）
  const wall = (lamps, len) => {
    const m = new THREE.MeshBasicMaterial({ color: 0xfaf9f5 });
    m.map = bakeWall(len, H, lamps, low ? { s: 16 } : {}); m.map.channel = 1;
    return m;
  };
  const side = (x) => (x < 0
    ? panel([[x, 0, z1], [x, 0, z0], [x, H, z0], [x, H, z1]], [[0, 0], [1, 0], [1, 1], [0, 1]], [[1, 0], [0, 0], [0, 1], [1, 1]])
    : panel([[x, 0, z0], [x, 0, z1], [x, H, z1], [x, H, z0]], [[0, 0], [1, 0], [1, 1], [0, 1]], [[0, 0], [1, 0], [1, 1], [0, 1]]));
  const lampsOn = (x) => wallLamps.filter((l) => Math.abs(l[0] - x) < 1).map(([lx, z]) => [z - z0, Math.abs(x - lx)]);
  add(side(x0), wall(lampsOn(x0), L));
  add(side(x1), wall(lampsOn(x1), L));
  // 櫃員背後：深綠烤漆玻璃
  const glassTex = lacquerGlass();
  const back = new THREE.MeshStandardMaterial({ map: glassTex, roughness: 0.14, metalness: 0.05, envMapIntensity: 1.1 });
  back.lightMap = bakeWall(W, H, wallLamps.filter((l) => l[1] > 3.5).map(([x, z]) => [x - x0, z1 - z]), { base: 0.5, gain: 0.9, ...(low ? { s: 16 } : {}) });
  back.lightMap.channel = 1; back.lightMapIntensity = 1.6;
  const pw = W / 9, ph = H / 2;
  add(panel([[x1, 0, z1], [x0, 0, z1], [x0, H, z1], [x1, H, z1]],
    [[x1 / pw, 0], [x0 / pw, 0], [x0 / pw, H / ph], [x1 / pw, H / ph]], [[1, 0], [0, 0], [0, 1], [1, 1]]), back, true);

  // 踢腳板
  const skirt = std(0x34383a, 0.55);
  B.box(0.03, 0.1, L, x0 + 0.015, 0.05, (z0 + z1) / 2, skirt, { shadow: false });
  B.box(0.03, 0.1, L, x1 - 0.015, 0.05, (z0 + z1) / 2, skirt, { shadow: false });
  B.box(W, 0.1, 0.03, 0, 0.05, z1 - 0.015, skirt, { shadow: false });

  // ----- 天花板上的東西 -----
  const down = { rx: Math.PI / 2, shadow: false };
  const y = H - 0.004;
  const panelMat = new THREE.MeshBasicMaterial({ map: lightPanel() });
  for (const [x, z] of troffers) B.plane(CELL - 0.03, CELL - 0.03, x, y, z, panelMat, down);
  const disc = new THREE.CircleGeometry(0.07, 14), trim = new THREE.CircleGeometry(0.1, 14);
  for (const [x, z] of wallLamps) { B.add(trim, M.white, x, y, z, down); B.add(disc, M.light, x, y - 0.002, z, down); }
  // 吸頂式冷氣：四邊出風口，中間回風格柵
  const grille = std(0x8f949a, 0.6);
  for (const [x, z] of [[-3.3, -5.7], [3.3, -5.7], [-3.3, -10.5], [3.3, -10.5], [-3.3, 2.7], [3.3, 2.7]]) {
    B.rbox(CELL - 0.02, 0.035, CELL - 0.02, 0.012, x, H - 0.012, z, M.white, { shadow: false });
    B.box(0.34, 0.008, 0.34, x, H - 0.033, z, grille, { shadow: false });
    for (const [dx, dz, w, d] of [[0, 0.24, 0.42, 0.035], [0, -0.24, 0.42, 0.035], [0.24, 0, 0.035, 0.42], [-0.24, 0, 0.035, 0.42]]) B.box(w, 0.008, d, x + dx, H - 0.033, z + dz, M.black, { shadow: false });
  }
  // 灑水頭、偵煙器、廣播喇叭
  for (const x of [-6.3, -2.7, 0.9, 5.1]) for (const z of [-12.3, -8.7, -3.3, 2.1]) {
    B.cyl(0.028, 0.028, 0.008, x, H - 0.004, z, M.steel, { shadow: false }, 10);
    B.cyl(0.008, 0.014, 0.035, x, H - 0.022, z, M.steel, { shadow: false }, 8);
  }
  for (const [x, z] of [[0.3, -5.7], [-5.7, -10.5], [5.7, -3.3], [0.3, 2.7], [-6.9, 3.3]]) {
    B.cyl(0.055, 0.062, 0.03, x, H - 0.015, z, M.white, { shadow: false }, 14);
    B.cyl(0.006, 0.006, 0.006, x + 0.03, H - 0.033, z, M.red, { shadow: false }, 6);
  }
  for (const [x, z] of [[-5.7, -8.1], [5.7, -8.1], [-0.3, -12.3], [5.7, 2.7]]) {
    B.cyl(0.11, 0.11, 0.012, x, H - 0.006, z, M.white, { shadow: false }, 18);
    B.cyl(0.085, 0.085, 0.004, x, H - 0.014, z, grille, { shadow: false }, 18);
  }
  // 半球監視器
  const cams = [[-6.9, -13.1], [6.9, -13.1], [-7.5, -9.3], [0.3, -1.5], [6.3, -1.5], [3.3, 2.1], [-4.5, 0.9]];
  const dome = new THREE.SphereGeometry(0.058, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  for (const [x, z] of cams) {
    B.cyl(0.075, 0.075, 0.02, x, H - 0.01, z, M.white, { shadow: false }, 16);
    B.add(dome, M.black, x, H - 0.02, z, { shadow: false });
  }
  // 大廳中間的環形吊燈
  const ringGeo = new THREE.TorusGeometry(ring.r, 0.055, 8, low ? 40 : 72);
  B.add(ringGeo, M.white, ring.x, ring.y, ring.z, { rx: Math.PI / 2, shadow: false });
  B.add(new THREE.RingGeometry(ring.r - 0.045, ring.r + 0.045, low ? 40 : 72), M.light, ring.x, ring.y - 0.056, ring.z, down);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + 0.4;
    B.cyl(0.004, 0.004, H - ring.y, ring.x + Math.cos(a) * ring.r, (H + ring.y) / 2, ring.z + Math.sin(a) * ring.r, M.steel, { shadow: false }, 5);
  }

  // 地板的明暗要等家具都擺好才知道哪裡有影子
  const lights = [
    ...troffers.map(([x, z]) => [x, z, 2.5, 0.5]),
    ...wallLamps.map(([x, z]) => [x, z, 1.3, 0.28]),
    ...[0, 1, 2, 3, 4, 5].map((k) => [ring.x + Math.cos(k * 1.047) * ring.r, ring.z + Math.sin(k * 1.047) * ring.r, 1.9, 0.16]),
    [0, -13.2, 3.4, 0.4], [-5.6, -13.6, 3, 0.3], [5.6, -13.6, 3, 0.3], // 門口和落地窗照進來的天光
  ];
  const bake = (shadows) => {
    floorMat.aoMap?.dispose();
    floorMat.aoMap = bakeFloor({ x0, x1, z0, z1: z1 + 0.1, lights, shadows, s: low ? 14 : 20 });
    floorMat.aoMap.channel = 1;
    floorMat.needsUpdate = true;
  };
  return { floor, bake, troffers, wallLamps, ring };
}
