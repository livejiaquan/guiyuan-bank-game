// 等候區的排椅和分行常見的盆栽。全部進 Builder 的合併批次，不多 draw call。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LOW } from '../game/quality.js';
import { std } from './builder.js';
import { rng } from './surfaces.js';

// ---------- 排椅：鋼樑上一排獨立座墊，兩端有扶手 ----------
const PITCH = 0.56, FRONT = 0.58, TOP = 0.44; // 座位間距、椅面前緣離椅背的距離、椅面高度

// (cx, cz) 是椅背那條線的中心；face 是坐的人面向哪邊（0 朝櫃檯、π 朝大門）。
// 每個座位登記成 { pos, face, taken, sit }：pos 是椅子前面站的位置，sit 是坐下去的位置和椅面高度。
export function beamSeats(B, M, seats, cx, cz, face, n = 3) {
  const f = Math.cos(face) >= 0 ? 1 : -1, half = (n * PITCH) / 2, Z = (d) => cz + f * d;
  B.box(n * PITCH + 0.02, 0.05, 0.08, cx, 0.335, Z(0.3), M.darkSteel);
  for (const s of [-1, 1]) {
    const x = cx + s * (half - 0.2), ax = cx + s * (half + 0.012);
    B.box(0.05, 0.3, 0.06, x, 0.16, Z(0.3), M.steel);
    B.box(0.06, 0.025, 0.54, x, 0.0125, Z(0.3), M.steel);
    // 扶手
    B.box(0.028, 0.2, 0.028, ax, 0.5, Z(0.14), M.steel, { shadow: false });
    B.box(0.028, 0.2, 0.028, ax, 0.5, Z(0.48), M.steel, { shadow: false });
    B.box(0.05, 0.03, 0.42, ax, 0.61, Z(0.31), M.black, { shadow: false });
  }
  for (let i = 0; i < n; i++) {
    const x = cx + (i - (n - 1) / 2) * PITCH;
    // 座墊和椅背是圓角方塊；省電模式圓角少切一段（一塊 300 → 108 個三角形）
    B.add(new RoundedBoxGeometry(0.5, 0.08, 0.46, LOW ? 1 : 2, 0.03), M.redFabric, x, 0.402, Z(0.35), { rx: -f * 0.05 });
    B.add(new RoundedBoxGeometry(0.5, 0.4, 0.065, LOW ? 1 : 2, 0.03), M.redFabric, x, 0.72, Z(0.075), { rx: -f * 0.16 });
    B.box(0.05, 0.5, 0.022, x, 0.55, Z(0.035), M.steel, { rx: -f * 0.16, shadow: false });
    seats.push({ pos: new THREE.Vector3(x, 0, Z(FRONT + 0.36)), face, taken: null, sit: { x, z: Z(FRONT - 0.2), height: TOP } });
  }
  return { minX: cx - half - 0.04, maxX: cx + half + 0.04 };
}

// 背靠背兩排
export function seatIsland(B, M, seats, cx, cz, n = 3) {
  const { minX, maxX } = beamSeats(B, M, seats, cx, cz + 0.03, 0, n);
  beamSeats(B, M, seats, cx, cz - 0.03, Math.PI, n);
  B.solid(minX, maxX, cz - 0.03 - FRONT, cz + 0.03 + FRONT);
}

// ---------- 盆栽 ----------
let leafDark = null, soil = null;
const LEAF = new THREE.OctahedronGeometry(1, 0);
const put = (B, mat, geo, sx, sy, sz, lift, pitch, yaw, x, y, z, shadow = true) => {
  const g = geo.clone().scale(sx, sy, sz).translate(0, lift[0], lift[1]).rotateX(pitch).rotateY(yaw).translate(x, y, z);
  B.add(g, mat, 0, 0, 0, { shadow });
  g.dispose();
};
const pot = (B, M, x, z, r, h) => {
  soil ??= std(0x3b2f26, 0.95);
  B.cyl(r, r * 0.76, h, x, h / 2, z, M.pot, {}, 16);
  B.cyl(r + 0.012, r + 0.004, 0.035, x, h, z, M.pot, {}, 16);
  B.cyl(r + 0.03, r + 0.03, 0.015, x, 0.0075, z, M.pot, { shadow: false }, 16);
  B.cyl(r - 0.012, r - 0.012, 0.012, x, h + 0.012, z, soil, { shadow: false }, 12);
};

// 發財樹（馬拉巴栗）：編辮子的樹幹，上面一叢一叢的掌狀葉
function moneyTree(B, M, x, z, seed) {
  const R = rng(seed), H = 0.4;
  pot(B, M, x, z, 0.21, H);
  const seg = 6, top = 1.02;
  for (let k = 0; k < 3; k++) for (let i = 0; i < seg; i++) {
    const p = (t) => { const a = k * 2.094 + t * 7.2, r = 0.03 * (1 - t * 0.35); return new THREE.Vector3(x + Math.cos(a) * r, H + t * (top - H), z + Math.sin(a) * r); };
    const a = p(i / seg), b = p((i + 1) / seg), d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(0.024, 0.027, d.length() + 0.012, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    B.add(g, M.wood, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); g.dispose();
  }
  const crowns = [[0, 0.62, 0]];
  for (let k = 0; k < 9; k++) { const a = k * 2.4 + R() * 0.5, r = 0.16 + R() * 0.2; crowns.push([Math.cos(a) * r, 0.1 + (k / 9) * 0.42 + R() * 0.08, Math.sin(a) * r]); }
  for (const [dx, dy, dz] of crowns) {
    const c = new THREE.Vector3(x + dx, top + dy, z + dz), from = new THREE.Vector3(x, top - 0.02, z), d = c.clone().sub(from);
    const stem = new THREE.CylinderGeometry(0.007, 0.011, d.length(), 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    B.add(stem, M.plant, (c.x + from.x) / 2, (c.y + from.y) / 2, (c.z + from.z) / 2, { shadow: false }); stem.dispose();
    const n = 7, a0 = R() * 6.28;
    for (let i = 0; i < n; i++) {
      const L = 0.125 + R() * 0.04;
      put(B, M.plant, LEAF, 0.05, 0.007, L, [0, L + 0.012], 0.22 + R() * 0.3, a0 + (i / n) * 6.283, c.x, c.y, c.z);
    }
  }
}

// 虎尾蘭：一叢直立的劍形葉
function snakePlant(B, M, x, z, seed) {
  const R = rng(seed), H = 0.32;
  leafDark ??= std(0x2a6a3a, 0.55);
  pot(B, M, x, z, 0.19, H);
  for (let i = 0; i < 16; i++) {
    const a = R() * 6.283, r = R() * 0.11, h = 0.32 + R() * 0.24 - r, lean = 0.05 + r * 2.4 + R() * 0.08;
    put(B, i % 4 ? leafDark : M.plant, LEAF, 0.042 + R() * 0.016, h, 0.008, [h * 0.92, 0], lean, a, x + Math.sin(a) * r, H, z + Math.cos(a) * r);
  }
}

export function pottedPlant(B, M, x, z, kind = 'money', seed = 7) {
  (kind === 'snake' ? snakePlant : moneyTree)(B, M, x, z, seed);
  B.solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3);
}
