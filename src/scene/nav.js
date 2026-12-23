// 玩家自動走路（按住 Q、點提示條）的路線：算出繞過大廳家具和紅龍的整條最短路，回傳下一個要走過去的點。
// 做法：每個碰撞框往外加一圈之後的四個角當節點，互相看得到的連起來，從目的地往回算每個節點的最短距離。
// 這樣不管站在哪，選的都是「到那個角的距離＋那個角到目的地的距離」最小的角，剩下的路一定越走越短，
// 不會在兩個障礙之間來回。碰撞框有變（紅龍被推倒）才重建節點，每個目的地的距離表也會留著。
import * as THREE from 'three';

const BOUND = { minX: -8.58, maxX: 8.58, minZ: -13.58, maxZ: -0.92 }; // 玩家在大廳走得到的範圍（player.js 的 LOBBY 內縮一點）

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

let graph = null;
function build(colliders, r) {
  let sig = r;
  const boxes = [];
  for (const c of colliders) {
    if (!(c.maxZ < -0.6 && c.minZ > -13.7)) continue; // 只管大廳裡的東西；門牆、櫃檯、停在遠處的不算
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
  graph = { sig, count: boxes.length, boxes, nodes, edge, pad, toDest: new Map() };
  return graph;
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

// 從 from 走到 to（都在大廳裡）：回傳現在要朝哪個點走。路上沒東西就是 to 本身。
export function wayAround(colliders, from, to, r = 0.28) {
  const G = build(colliders, r);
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
  const G = build(colliders, r);
  if (sees(G, from, to, true)) return len(from, to);
  const { dist } = distances(G, to);
  let cost = Infinity;
  for (let i = 0; i < G.nodes.length; i++) if (dist[i] < Infinity && sees(G, from, G.nodes[i])) cost = Math.min(cost, len(from, G.nodes[i]) + dist[i]);
  return cost;
}

// 玩家要去 dest 的下一個點。櫃員區（z > 0.7）和大廳之間要經過右邊的員工通道 pass。
export function routeTo(colliders, pass, p, dest) {
  const gx = (pass.minX + pass.maxX) / 2;
  const meIn = p.z > 0.7, destIn = dest.z > 0.7;
  if (meIn === destIn) return meIn ? dest.clone() : wayAround(colliders, p, dest.clone().setY(0)); // 大廳裡：繞過家具和紅龍
  const inner = via(new THREE.Vector3(gx, 0, 1.05)), outer = via(new THREE.Vector3(gx, 0, -1.35));
  const inPass = p.x > pass.minX && p.z < 0.9 && p.z > -1.1;
  if (inPass) return meIn ? outer : inner;
  const first = meIn ? inner : outer;
  if (Math.hypot(p.x - first.x, p.z - first.z) < 0.25) return meIn ? outer : inner;
  return meIn ? first : wayAround(colliders, p, first); // 從大廳走回員工通道也要繞
}
