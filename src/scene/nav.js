// 玩家自動走路（按住 Q、點提示條）的路線：算出繞過大廳家具和紅龍的整條最短路，回傳下一個要走過去的點。
// 做法：每個碰撞框往外加一圈之後的四個角當節點，互相看得到的連起來，從目的地往回算每個節點的最短距離。
// 這樣不管站在哪，選的都是「到那個角的距離＋那個角到目的地的距離」最小的角，剩下的路一定越走越短，
// 不會在兩個障礙之間來回。碰撞框有變（紅龍被推倒）才重建節點，每個目的地的距離表也會留著。
import * as THREE from 'three';

// 玩家走得到的兩塊地方（player.js 的 LOBBY、TELLER 內縮一點）。has：哪些碰撞框算在這一塊（門牆、停在遠處的不算）
const ROOMS = {
  lobby: { minX: -8.58, maxX: 8.58, minZ: -13.58, maxZ: -0.92, has: (c) => c.maxZ < -0.6 && c.minZ > -13.7 },
  desk: { minX: -8.48, maxX: 8.48, minZ: 0.77, maxZ: 4.28, has: (c) => c.maxZ > 0.5 && c.minZ < 5 },
};
const roomOf = (a, b) => (a.z > 0.7 && b.z > 0.7 ? 'desk' : 'lobby');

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
// p 離 c 多遠（在框外是正的）：c 往外加不到這麼多，p 都還在外面
const slack = (p, c) => Math.max(c.minX - p.x, p.x - c.maxX, c.minZ - p.z, p.z - c.maxZ);
const len = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const graphs = new Map(); // 一塊地方、一種半徑一張圖：玩家、警察、客人輪流問也不用重算
function build(colliders, r, room) {
  let sig = r;
  const boxes = [], BOUND = ROOMS[room], id = `${room}${r}`, graph = graphs.get(id);
  for (const c of colliders) {
    if (!BOUND.has(c)) continue;
    boxes.push(c);
    sig = (sig * 31 + c.minX * 7.1 + c.maxX * 13.3 + c.minZ * 17.7 + c.maxZ * 23.9) % 1e9;
  }
  if (graph && graph.sig === sig && graph.count === boxes.length) return graph;
  const pad = r + 0.05, out = r + 0.14, nodes = [];
  for (const c of boxes) {
    for (const [x, z] of [[c.minX - out, c.minZ - out], [c.maxX + out, c.minZ - out], [c.minX - out, c.maxZ + out], [c.maxX + out, c.maxZ + out]]) {
      if (x < BOUND.minX || x > BOUND.maxX || z < BOUND.minZ || z > BOUND.maxZ) continue;
      const v = new THREE.Vector3(x, 0, z);
      if (!boxes.some((o) => slack(v, o) < pad)) nodes.push(v);
    }
  }
  const n = nodes.length, edge = new Float32Array(n * n).fill(Infinity);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (!boxes.some((c) => crosses(nodes[i], nodes[j], c, pad))) edge[i * n + j] = edge[j * n + i] = len(nodes[i], nodes[j]);
  }
  const G = { sig, count: boxes.length, boxes, nodes, edge, pad, r, bound: BOUND, toDest: new Map() };
  graphs.set(id, G);
  return G;
}

// 目的地在家具裡面（倒在椅子上的人、垃圾桶裡的東西）：換成旁邊站得住的地方
function standable(G, to) {
  const B = G.bound, R = G.r + 0.03, ok = (x, z) => x >= B.minX && x <= B.maxX && z >= B.minZ && z <= B.maxZ && !G.boxes.some((c) => Math.max(c.minX - x, x - c.maxX, c.minZ - z, z - c.maxZ) < R - 0.02);
  if (ok(to.x, to.z)) return to;
  let best = null, cost = Infinity;
  const xs = [to.x, B.minX, B.maxX], zs = [to.z, B.minZ, B.maxZ];
  for (const c of G.boxes) if (slack(to, c) < 1.5) { xs.push(c.minX - R, c.maxX + R); zs.push(c.minZ - R, c.maxZ + R); }
  for (const x of xs) for (const z of zs) { const d = Math.hypot(x - to.x, z - to.z); if (d < cost && ok(x, z)) { cost = d; best = [x, z]; } }
  return best ? new THREE.Vector3(best[0], 0, best[1]) : to;
}

// p 看不看得到 q：p 可以是貼著家具的任意點，那個框就用比較小的外擴（不然會以為自己已經在裡面）
function sees(G, p, q, qFree = false) {
  for (const c of G.boxes) {
    let pad = Math.min(G.pad, slack(p, c) - 0.01);
    if (qFree) pad = Math.min(pad, slack(q, c) - 0.01);
    if (pad > -0.25 && crosses(p, q, c, pad)) return false; // 人已經在框裡面很深（被擠進去）就不管這個框，先走出來
  }
  return true;
}

// 每個節點到目的地的最短距離，和往目的地的下一個節點（-1 是直接走到目的地）
function distances(G, to) {
  const key = `${to.x.toFixed(2)},${to.z.toFixed(2)}`;
  let D = G.toDest.get(key);
  if (D) return D;
  const n = G.nodes.length, dist = new Float32Array(n).fill(Infinity), next = new Int16Array(n).fill(-2), done = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (sees(G, to, G.nodes[i])) { dist[i] = len(to, G.nodes[i]); next[i] = -1; }
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break;
    done[u] = 1;
    for (let v = 0; v < n; v++) {
      const w = G.edge[u * n + v];
      if (w < Infinity && dist[u] + w < dist[v]) { dist[v] = dist[u] + w; next[v] = u; }
    }
  }
  if (G.toDest.size > 24) G.toDest.clear();
  G.toDest.set(key, D = { dist, next });
  return D;
}

// 中途點帶 via 記號：走到中途點不算「到了」，自動走路不要在那裡停下來（shift.js 會看）
const via = (v) => { const q = v.clone(); q.via = true; return q; };

// 從 from 走到 to（都在大廳，或都在櫃檯後面）：回傳現在要朝哪個點走。路上沒東西就是 to 本身。
export function wayAround(colliders, from, to, r = 0.28) {
  const G = build(colliders, r, roomOf(from, to));
  if (sees(G, from, to, true)) return to;
  const { dist, next } = distances(G, to);
  let best = -1, cost = Infinity;
  for (let i = 0; i < G.nodes.length; i++) {
    if (dist[i] === Infinity) continue;
    const d = len(from, G.nodes[i]);
    if (d + dist[i] < cost && sees(G, from, G.nodes[i])) { cost = d + dist[i]; best = i; }
  }
  if (best < 0) return to; // 被圍住或目的地走不到：直直走，靠碰撞滑過去
  // 已經站在這個角上了：走它的下一個點
  if (len(from, G.nodes[best]) < 0.15) return next[best] < 0 ? to : via(G.nodes[next[best]]);
  return via(G.nodes[best]);
}

// 這條路大概多長（測試和除錯用）；走不到回傳 Infinity
export function routeLength(colliders, from, to, r = 0.28) {
  const G = build(colliders, r, roomOf(from, to));
  if (sees(G, from, to, true)) return len(from, to);
  const { dist } = distances(G, to);
  let cost = Infinity;
  for (let i = 0; i < G.nodes.length; i++) if (dist[i] < Infinity && sees(G, from, G.nodes[i])) cost = Math.min(cost, len(from, G.nodes[i]) + dist[i]);
  return cost;
}

// 走不到的地方（襄理室裡面）：走到離它最近、走得到的那個角
function nearest(G, from, to) {
  const { dist } = distances(G, from); let best = null, cost = Infinity;
  for (let i = 0; i < G.nodes.length; i++) if (dist[i] < Infinity) { const d = len(G.nodes[i], to); if (d < cost) { cost = d; best = G.nodes[i]; } }
  return best && cost < len(from, to) - 0.1 ? best : from;
}
function inRoom(colliders, p, dest) {
  const G = build(colliders, 0.28, roomOf(p, dest));
  let to = standable(G, dest);
  if (!sees(G, p, to, true) && !distances(G, to).dist.some((d, i) => d < Infinity && sees(G, p, G.nodes[i]))) to = nearest(G, p, to).clone();
  return wayAround(colliders, p, to);
}

// 玩家要去 dest 的下一個點。櫃員區（z > 0.7）和大廳之間要經過右邊的員工通道 pass。
// 通道扣掉櫃檯和小門柱之後只剩十幾公分寬：先對準正中間才直直走過去，不要斜著切進去卡在柱子上。
export function routeTo(colliders, pass, p, dest) {
  dest = dest.clone().setY(0);
  const meIn = p.z > 0.7, destIn = dest.z > 0.7, r = 0.28;
  let lo = pass.minX; for (const c of colliders) if (c.maxZ > pass.minZ && c.minZ < pass.maxZ && c.maxX < pass.maxX) lo = Math.max(lo, c.maxX + r);
  const gx = (lo + pass.maxX) / 2, inner = via(new THREE.Vector3(gx, 0, 1.32)), outer = via(new THREE.Vector3(gx, 0, -1.4));
  if (p.z > -1.1 && (p.z <= 0.7 ? p.x > pass.minX : p.z < 1.25 && p.x > lo - 0.06)) return destIn ? inner : outer; // 正在通道裡（含裡面那個口）
  if (meIn === destIn) return inRoom(colliders, p, dest);
  if (Math.abs(p.x - gx) < 0.06 && Math.abs(p.z) < 1.5) return meIn ? outer : inner; // 對準了
  return via(inRoom(colliders, p, meIn ? inner : outer));
}
