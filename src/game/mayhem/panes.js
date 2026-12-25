// 玻璃一片一片碎。整間分行的玻璃合成一個模型，這裡把它拆回一片一片（隔板、襄理室、大門、落地窗），記每片中了幾槍：
// 第一槍裂，之後的子彈穿得過去（隔著玻璃也打得到人），第三槍整片碎掉，框上留一圈碎邊。下一班有人換好新的。
import * as THREE from 'three';
import { LOW } from '../quality.js';

const BREAK = 3, MIN = 0.4; // 第幾槍碎；長寬都要超過這麼大才算一片玻璃（杯子、小隔片不算）
const rnd = (a, b) => a + Math.random() * (b - a), v = new THREE.Vector3(), size = new THREE.Vector3();

export class Panes {
  constructor(m) { this.m = m; this.list = null; this.waste = []; }
  get branch() { return this.m.s.branch; }

  // 第一次有子彈打到玻璃才拆：頂點位置相同的三角形算同一塊
  #build() {
    this.list = []; const glass = this.branch.materials?.glass; if (!glass) return;
    this.branch.root.updateMatrixWorld(true);
    this.branch.root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.material !== glass || o.userData.noCollide) return;
      if (o.userData.shared !== false) { o.geometry = o.geometry.clone(); o.userData.shared = false; } // 兩扇大門本來共用同一個形狀：各用各的，才不會打一扇兩扇一起不見
      const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count, at = (i) => (idx ? idx.getX(i) : i), up = new Map(), key = (i) => `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
      const root = (k) => { while (up.get(k) !== k) k = up.get(k); return k; };
      for (let i = 0; i < n; i += 3) { const K = [0, 1, 2].map((j) => key(at(i + j))); for (const k of K) if (!up.has(k)) up.set(k, k); up.set(root(K[1]), root(K[0])); up.set(root(K[2]), root(K[0])); }
      const parts = new Map();
      for (let i = 0; i < n; i++) { const r = root(key(at(i))); if (!parts.has(r)) parts.set(r, { mesh: o, verts: new Set(), box: new THREE.Box3(), hits: 0, broken: false }); const p = parts.get(r); p.verts.add(at(i)); p.box.expandByPoint(v.fromBufferAttribute(pos, at(i))); }
      const scale = o.getWorldScale(new THREE.Vector3());
      for (const p of parts.values()) { p.box.getSize(size).multiply(scale); const d = [size.x, size.y, size.z].sort((a, b) => b - a); if (d[1] > MIN && d[2] < 0.2) this.list.push(p); }
    });
  }
  // 這一點在哪一片上。門會滑動，所以換成它自己的座標再比
  at(point) {
    if (!this.list) this.#build();
    for (const p of this.list) if (p.box.distanceToPoint(p.mesh.worldToLocal(v.copy(point))) < 0.02) return p;
    return null;
  }
  open(point) { const p = this.at(point); return !!p && p.hits > 0; } // 已經中過一槍：子彈穿得過去
  // 一槍算一次（霰彈槍算兩次）。回傳這一下有沒有碎
  hit(point, dir, n = 1) {
    const p = this.at(point); if (!p || p.broken) return null;
    p.hits += n; if (p.hits < BREAK) return null;
    this.#shatter(p, point, dir); return p;
  }

  #shatter(p, point, dir) {
    p.broken = true; const m = this.m, o = p.mesh, pos = o.geometry.attributes.position, scene = m.s.scene, c = p.box.getCenter(new THREE.Vector3()), s = p.box.getSize(new THREE.Vector3());
    p.keep = [...p.verts].map((i) => [i, pos.getX(i), pos.getY(i), pos.getZ(i)]); for (const [i] of p.keep) pos.setXYZ(i, c.x, c.y, c.z); pos.needsUpdate = true;
    p.kids = o.children.filter((k) => k.visible && !k.userData.glass); for (const k of p.kids) k.visible = false; // 貼在門上的貼紙
    p.world = m.world.cut?.(p.box.clone().applyMatrix4(o.matrixWorld).expandByScalar(0.01));
    for (const h of m.weapons.fx.holes) if (h.userData.glass && p.box.distanceToPoint(o.worldToLocal(h.getWorldPosition(v))) < 0.05) h.visible = false;
    // 框上剩一圈碎邊：下面長、旁邊短。跟著門一起動，所以掛在同一個模型底下
    const thinX = s.x < s.z, w = thinX ? s.z : s.x, h = s.y, q = [], tri = (a, b, d) => { for (const [x, y] of [a, b, d]) q.push(thinX ? 0 : x, y, thinX ? x : 0); };
    const edge = (len, put, lo, hi) => { let x = 0; while (x < len) { const k = Math.min(len - x, rnd(0.07, 0.2)); tri(put(x, 0), put(x + k, 0), put(x + k * rnd(0.2, 0.8), rnd(lo, hi))); x += k; } }, big = Math.min(1, h / 1.6);
    edge(w, (x, y) => [x - w / 2, y - h / 2], 0.06 * big, 0.3 * big); edge(w, (x, y) => [x - w / 2, h / 2 - y], 0.04 * big, 0.16 * big); edge(h, (x, y) => [y - w / 2, x - h / 2], 0.03 * big, 0.14 * big); edge(h, (x, y) => [w / 2 - y, x - h / 2], 0.03 * big, 0.14 * big);
    const rim = this.#mesh(q); rim.position.copy(c); o.add(rim); p.rim = rim;
    // 掉在地上的一片碎玻璃
    const W = o.localToWorld(c.clone()), side = Math.sign(thinX ? dir.x : dir.z) || 1, g = [];
    for (let i = 0; i < Math.min(LOW ? 26 : 60, 14 + w * h * 9); i++) { const a = rnd(0, 6.28), r = rnd(0.02, 0.075), off = side * rnd(-0.25, 0.9) * Math.min(1, h), al = rnd(-0.5, 0.5) * w, x = W.x + (thinX ? off : al), z = W.z + (thinX ? al : off), y = this.#floor(x, W.y, z); for (const k of [0, 1, 2]) g.push(x + Math.cos(a + k * 2.1 + rnd(-0.4, 0.4)) * r, y, z + Math.sin(a + k * 2.1 + rnd(-0.4, 0.4)) * r); }
    const lay = this.#mesh(g); scene.add(lay); this.waste.push(lay);
    // 噴出去的碎片
    const n = Math.min(LOW ? 16 : 44, Math.round(12 + w * h * 8));
    for (let i = 0; i < n; i++) { v.set(thinX ? 0 : rnd(-0.5, 0.5) * w, rnd(-0.5, 0.5) * h, thinX ? rnd(-0.5, 0.5) * w : 0).add(c); o.localToWorld(v); m.projectiles.spawn('bit', v.clone(), dir.clone().multiplyScalar(rnd(0.6, 2.6)).add(size.set(rnd(-0.7, 0.7), rnd(-0.4, 1), rnd(-0.7, 0.7))), { pool: 'bit', simple: true, color: [0xe9fbff, 0xffffff, 0xbfe6ee][i % 3], scale: rnd(0.02, 0.05), ttl: rnd(0.7, 1.4) }); }
    m.sound.one('玻璃碎掉', 's_glass_1', W, { volume: 1.3, prio: 2, force: true }); m.sound.one('玻璃碎掉:地上', 's_glass_2', W, { volume: 1, rate: 0.85, prio: 2, force: true });
    m.shake(0.22, 0.045);
  }
  #floor(x, y, z) { const g = this.m.world.groundY?.(x, y, z, 4); return (g > -1 ? g : 0) + 0.012; }
  #mesh(list) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.computeVertexNormals(); this.mat ??= new THREE.MeshStandardMaterial({ color: 0xdff6ff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }); const o = new THREE.Mesh(g, this.mat); o.userData.noCollide = true; o.raycast = () => {}; return o; }

  // 新的一班：全部換新
  reset() {
    for (const p of this.list ?? []) {
      p.hits = 0; if (!p.broken) continue; p.broken = false;
      const pos = p.mesh.geometry.attributes.position; for (const [i, x, y, z] of p.keep) pos.setXYZ(i, x, y, z); pos.needsUpdate = true;
      for (const k of p.kids) k.visible = true; p.rim.removeFromParent(); p.rim.geometry.dispose(); p.world?.(); p.keep = p.kids = p.rim = p.world = null;
    }
    for (const o of this.waste) { o.removeFromParent(); o.geometry.dispose(); } this.waste = [];
  }
}
