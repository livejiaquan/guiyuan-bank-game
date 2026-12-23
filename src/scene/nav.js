// 玩家自動走路（按住 Q、點提示條）用的繞路：從 from 直直走到 to 會撞到大廳的家具或紅龍，
// 就回傳要先走過去的那個角；路上沒東西就回傳 to。每一格重算一次，不用記路徑。
import * as THREE from 'three';

const within = (p, c, d) => p.x > c.minX - d && p.x < c.maxX + d && p.z > c.minZ - d && p.z < c.maxZ + d;
// 線段 a→b 有沒有穿過 c 往外加 pad 的範圍
function crosses(a, b, c, pad) {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, c.minX - pad, c.maxX + pad], [a.z, b.z - a.z, c.minZ - pad, c.maxZ + pad]]) {
    if (Math.abs(d) < 1e-6) { if (p <= lo || p >= hi) return false; continue; }
    const u = (lo - p) / d, v = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 < t1;
}

export function wayAround(colliders, from, to, r = 0.28) {
  const lobby = colliders.filter((c) => c.maxZ < -0.6 && c.minZ > -100 && c.minZ > -13.7); // 大廳裡的東西；門牆和停在遠處的不算
  // 人貼著家具走的時候用小一點的 pad，不然會以為自己已經在家具裡面
  const padOf = (c) => (within(from, c, r + 0.05) ? r - 0.04 : r + 0.05);
  const hit = lobby.filter((c) => !within(to, c, r + 0.05) && crosses(from, to, c, padOf(c)))
    .sort((a, b) => dist(from, a) - dist(from, b))[0];
  if (!hit) return to;
  const m = r + 0.22, pad = padOf(hit);
  const corner = [[hit.minX - m, hit.minZ - m], [hit.maxX + m, hit.minZ - m], [hit.minX - m, hit.maxZ + m], [hit.maxX + m, hit.maxZ + m]]
    .map(([x, z]) => new THREE.Vector3(x, 0, z))
    .filter((v) => Math.abs(v.x) < 8.2 && v.z > -13.3 && v.distanceTo(from) > 0.12 && !crosses(from, v, hit, pad) && !lobby.some((c) => c !== hit && within(v, c, r)))
    .sort((a, b) => a.distanceTo(from) + a.distanceTo(to) - b.distanceTo(from) - b.distanceTo(to))[0];
  if (!corner) return to;
  // 目標點往前多延伸一點，快到轉角時不會先慢下來
  return corner.add(corner.clone().sub(from).setY(0).normalize().multiplyScalar(0.4));
}
const dist = (p, c) => Math.hypot(p.x - THREE.MathUtils.clamp(p.x, c.minX, c.maxX), p.z - THREE.MathUtils.clamp(p.z, c.minZ, c.maxZ));
