// 場景的靜態碰撞。把分行裡看得到的三角形丟進 XZ 平面的格子，投擲物每一格只測它附近那幾片。
// 不用物理引擎：分行約 6 萬個三角形，建一次約幾十毫秒、佔 3 MB 左右；每顆投擲物每格兩條射線。
// 場景是 bank 線的，這裡不寫死任何家具座標，場景改了會自己跟上。
import * as THREE from 'three';

const CELL = 1;
const MIN_X = -14, MAX_X = 14, MIN_Z = -24, MAX_Z = 7, MIN_Y = -0.5, MAX_Y = 6;
const NX = Math.ceil((MAX_X - MIN_X) / CELL), NZ = Math.ceil((MAX_Z - MIN_Z) / CELL);

// 打到什麼材質（聲音和碎屑用）。0 一律是「硬的牆面／塑膠」。
export const SURFACES = ['hard', 'glass', 'metal', 'wood', 'soft', 'tile', 'screen'];
const S = Object.fromEntries(SURFACES.map((n, i) => [n, i]));

function surfaceOf(mat, known) {
  const m = Array.isArray(mat) ? mat[0] : mat;
  if (!m) return S.hard;
  if (known.has(m)) return known.get(m);
  if (m.transparent && (m.opacity ?? 1) < 0.6) return S.glass;
  if ((m.emissiveIntensity ?? 0) > 0.3 && m.emissiveMap) return S.screen;
  if ((m.metalness ?? 0) >= 0.5) return S.metal;
  if ((m.roughness ?? 0.5) >= 0.9) return S.soft;
  return S.hard;
}

export class World {
  constructor() {
    this.ready = false;
    this.count = 0;
    this.hit = { t: 1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, surface: 0, name: 'hard' };
  }

  // skip：會動、會被撞倒的東西（門、鐵門、紅龍、可以拿的小物），不算進靜態碰撞
  build(branch, skip = new Set()) {
    const t0 = performance.now();
    const M = branch.materials ?? {};
    const known = this.known = new Map(); this.out = []; this.has = new WeakSet(); // out：有一部分超出範圍、被切掉的模型（馬路對面），子彈飛出範圍時照模型本身看。 has：已經算進靜態碰撞的模型，子彈另外看的時候不用再看一次
    const tag = (keys, s) => { for (const k of keys) if (M[k]) known.set(M[k], s); };
    tag(['glass'], S.glass); tag(['steel', 'darkSteel'], S.metal); tag(['wood'], S.wood);
    tag(['redFabric'], S.soft); tag(['floor'], S.tile);
    for (const o of [branch.doors?.left, branch.doors?.right, branch.anchors?.gate?.group, branch.anchors?.peipeiStool]) if (o) skip.add(o); // 會動的：珮珮姐的椅子會滑走

    const tris = [], surf = [], one = []; // one：只有正面看得到的面（單面的牌子）。子彈從背後過去不算打到
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    branch.root.updateMatrixWorld(true);
    branch.root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.noCollide) return;
      for (let q = o; q; q = q.parent) if (q.visible === false || skip.has(q)) return;
      const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m0 || m0.visible === false || (m0.transparent && m0.opacity === 0)) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index;
      if (!pos) return;
      this.has.add(o);
      const s = surfaceOf(o.material, known), mw = o.matrixWorld;
      const n = idx ? idx.count : pos.count, single = m0.side === THREE.FrontSide ? 1 : 0, flip = mw.determinant() < 0; let cut = false;
      for (let i = 0; i < n; i += 3) {
        a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(mw);
        b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(mw);
        if (a.x === b.x && a.y === b.y && a.z === b.z) continue; // 被挖掉的三角形（紅龍暫時版本）
        c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(mw);
        if (Math.max(a.x, b.x, c.x) < MIN_X || Math.min(a.x, b.x, c.x) > MAX_X || Math.max(a.z, b.z, c.z) < MIN_Z || Math.min(a.z, b.z, c.z) > MAX_Z || Math.max(a.y, b.y, c.y) < MIN_Y || Math.min(a.y, b.y, c.y) > MAX_Y) { cut = true; continue; }
        if (flip) tris.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z); else tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        surf.push(s); one.push(single);
      }
      if (cut) this.out.push(o);
    });
    this.count = surf.length;
    this.tri = new Float32Array(tris);
    this.surf = new Uint8Array(surf); this.one = new Uint8Array(one);
    this.stamp = new Uint32Array(this.count); this.tick = 0;
    // 兩趟：先數每格幾片，再填
    const cnt = new Uint32Array(NX * NZ + 1);
    const each = (fn) => {
      const T = this.tri;
      for (let i = 0; i < this.count; i++) {
        const k = i * 9;
        const x0 = this.#cx(Math.min(T[k], T[k + 3], T[k + 6])), x1 = this.#cx(Math.max(T[k], T[k + 3], T[k + 6]));
        const z0 = this.#cz(Math.min(T[k + 2], T[k + 5], T[k + 8])), z1 = this.#cz(Math.max(T[k + 2], T[k + 5], T[k + 8]));
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) fn(z * NX + x, i);
      }
    };
    each((cell) => { cnt[cell + 1]++; });
    for (let i = 0; i < NX * NZ; i++) cnt[i + 1] += cnt[i];
    this.start = cnt;
    this.items = new Uint32Array(cnt[NX * NZ]);
    const fill = new Uint32Array(NX * NZ);
    each((cell, i) => { this.items[cnt[cell] + fill[cell]++] = i; });
    this.ready = true;
    this.buildMs = performance.now() - t0;
    return this;
  }

  // 一片玻璃碎了：這個框裡的玻璃三角形壓成一個點，之後什麼都穿得過去。回傳補回來的函式
  cut(box) {
    const T = this.tri, keep = [], own = T; if (!this.ready) return () => {};
    for (let i = 0; i < this.count; i++) {
      if (this.surf[i] !== S.glass) continue; const k = i * 9; let all = true;
      for (let j = 0; j < 9 && all; j += 3) all = T[k + j] >= box.min.x && T[k + j] <= box.max.x && T[k + j + 1] >= box.min.y && T[k + j + 1] <= box.max.y && T[k + j + 2] >= box.min.z && T[k + j + 2] <= box.max.z;
      if (!all) continue; keep.push([k, T.slice(k, k + 9)]); for (let j = 3; j < 9; j++) T[k + j] = T[k + j % 3];
    }
    return () => { if (this.tri === own) for (const [k, v] of keep) T.set(v, k); };
  }

  // 這個材質算哪一種面（門、鐵門這種不在靜態碰撞裡的東西，子彈打到時用）
  nameOf(material) { return SURFACES[surfaceOf(material, this.known ?? new Map())]; }

  #cx(x) { return Math.max(0, Math.min(NX - 1, Math.floor((x - MIN_X) / CELL))); }
  #cz(z) { return Math.max(0, Math.min(NZ - 1, Math.floor((z - MIN_Z) / CELL))); }

  // 這一點在不在碰撞範圍裡
  inside(x, z) { return x > MIN_X && x < MAX_X && z > MIN_Z && z < MAX_Z; }

  // 線段 a→b 最先撞到哪。有撞到回傳 this.hit（t 是 0～1），沒有回傳 null。
  // seen：只算畫面上看得到的面（子彈用）；丟出去的東西兩面都算，才不會從背後穿牆
  segment(ax, ay, az, bx, by, bz, seen = false) {
    if (!this.ready) return null;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const x0 = this.#cx(Math.min(ax, bx)), x1 = this.#cx(Math.max(ax, bx));
    const z0 = this.#cz(Math.min(az, bz)), z1 = this.#cz(Math.max(az, bz));
    const T = this.tri, st = this.stamp, tk = ++this.tick;
    let best = 1.0000001, bi = -1;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const cell = z * NX + x;
      for (let p = this.start[cell], e = this.start[cell + 1]; p < e; p++) {
        const i = this.items[p];
        if (st[i] === tk) continue; st[i] = tk;
        const k = i * 9;
        // Möller–Trumbore
        const e1x = T[k + 3] - T[k], e1y = T[k + 4] - T[k + 1], e1z = T[k + 5] - T[k + 2];
        const e2x = T[k + 6] - T[k], e2y = T[k + 7] - T[k + 1], e2z = T[k + 8] - T[k + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-10 && det < 1e-10 || seen && det < 0 && this.one[i]) continue;
        const inv = 1 / det;
        const tx = ax - T[k], ty = ay - T[k + 1], tz = az - T[k + 2];
        const u = (tx * px + ty * py + tz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (t >= 0 && t < best) { best = t; bi = i; }
      }
    }
    if (bi < 0) return null;
    const k = bi * 9, h = this.hit;
    const e1x = T[k + 3] - T[k], e1y = T[k + 4] - T[k + 1], e1z = T[k + 5] - T[k + 2];
    const e2x = T[k + 6] - T[k], e2y = T[k + 7] - T[k + 1], e2z = T[k + 8] - T[k + 2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (nx * dx + ny * dy + nz * dz > 0) { nx = -nx; ny = -ny; nz = -nz; } // 法線朝來的方向
    h.t = Math.min(1, best); h.x = ax + dx * h.t; h.y = ay + dy * h.t; h.z = az + dz * h.t;
    h.nx = nx; h.ny = ny; h.nz = nz; h.surface = this.surf[bi]; h.name = SURFACES[h.surface];
    return h;
  }

  // 腳下最近的面有多高（找不到回傳 -Infinity）
  groundY(x, y, z, reach = 0.5) {
    const h = this.segment(x, y, z, x, y - reach, z);
    return h && h.ny > 0.5 ? h.y : -Infinity;
  }
}
