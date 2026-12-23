// 伸縮帶紅龍柱。每根柱子、每段帶子都是獨立的物件：之後要被撞倒、搬走、扯掉都從這裡的介面動手。
//
// buildStanchions() 回傳的東西會掛在 branch.stanchions：
//   posts  [{ id, row, group, pos, r, h, standing, belts, box }]
//          group 的原點在底座正中央貼地的位置；pos 就是 group.position；box 是現在的 XZ 碰撞盒（跟著位置算）
//   belts  [{ id, mesh, a, b, attached, release(), attach() }]
//          帶子每一格自己量兩端柱頭的位置重拉，柱子怎麼動、怎麼倒它都跟著；拉超過 2.3 公尺會自己彈回去（release）
//   setStanding(post, standing)  柱子倒了／扶起來，擋路的碰撞框跟著重算
//   refresh()                    柱子被搬動之後叫一次，重算碰撞框
//   colliders                    擋路用的碰撞框（同一批物件也在 branch.colliders 裡；沒用到的停在 z = -1e6）
//   lanes                        同 branch.anchors.queueLanes
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, BRAND, FONT } from './textures.js';

// 尺寸照市售伸縮帶欄柱：柱高 99、底座直徑 33、柱身 5.08、柱頭 7.4、帶寬 4.8（公分）
export const POST = { h: 0.99, baseR: 0.165, poleR: 0.0254, headR: 0.037, headY: 0.925, beltW: 0.048, maxBelt: 2.3 };
const PARK = -1e6;

// 每排從櫃檯往大門方向排；排在兩個窗口中間，帶子都跟櫃檯垂直，窗口前面留出一條走道
const ROWS = [
  { id: 'a', x: -4.5, zs: [-2.7, -3.9] },
  { id: 'b', x: -1.35, zs: [-2.7, -3.85, -5.0] },
  { id: 'c', x: 1.35, zs: [-2.7, -3.85, -5.0] },
];
// 有車道的窗口（窗口編號 → 依序：入口、出口）。沒列到的窗口照原本的走法。
const LANES = { 2: [[-2.7, -5.2], [-3, -2.2]], 3: [[0, -5.2], [0, -2.2]] };

function tint(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

function postGeometry(low) {
  const seg = low ? 10 : 18, chrome = 0xdfe3e6, dark = 0x1b1d20;
  const V = (x, y) => new THREE.Vector2(x, y);
  const parts = [
    // 底座：扁圓頂鑄鐵外包不鏽鋼，邊緣一圈黑色防滑膠條
    tint(new THREE.LatheGeometry([V(0.166, 0), V(0.166, 0.01)], seg), dark),
    tint(new THREE.LatheGeometry([V(0.164, 0.01), V(0.158, 0.022), V(0.13, 0.034), V(0.07, 0.044), V(0.034, 0.05), V(0.03, 0.062)], seg), chrome),
    tint(new THREE.CylinderGeometry(POST.poleR, POST.poleR, 0.83, seg, 1, true).translate(0, 0.062 + 0.415, 0), chrome),
    // 柱頭：黑色帶匣，上下各一圈亮面
    tint(new THREE.CylinderGeometry(POST.headR, POST.poleR + 0.003, 0.012, seg, 1, true).translate(0, 0.886, 0), chrome),
    tint(new THREE.CylinderGeometry(POST.headR, POST.headR, 0.066, seg, 1, true).translate(0, POST.headY, 0), dark),
    tint(new THREE.LatheGeometry([V(POST.headR, 0.958), V(POST.headR, 0.978), V(0.03, 0.988), V(0, 0.99)], seg), chrome),
  ];
  // 四面的帶頭卡榫
  for (let k = 0; k < 4; k++) parts.push(tint(new THREE.BoxGeometry(0.02, 0.056, 0.007).translate(0, POST.headY, POST.headR + 0.002).rotateY(k * Math.PI / 2), 0x3a3d42));
  const g = mergeGeometries(parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; q.deleteAttribute('uv'); return q; }), false);
  parts.forEach((p) => p.dispose());
  g.computeBoundingSphere();
  return g;
}

// 帶子：長度 1 的織帶（實際長度用 scale.x 拉），中間自然下垂；兩面各一片，字都是正的
function beltGeometry(low) {
  const n = low ? 4 : 10, sag = 0.022, h = POST.beltW / 2, pos = [], uv = [], idx = [];
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const u = i / n, y = -sag * 4 * u * (1 - u);
      pos.push(u, y + h, side * 0.0012, u, y - h, side * 0.0012);
      const tu = (side > 0 ? u : 1 - u) * 2;
      uv.push(tu, 1, tu, 0);
    }
    for (let i = 0; i < n; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const beltTexture = () => canvasTexture(512, 32, (g, w, h) => {
  g.fillStyle = BRAND.red; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.10)'; for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h); // 織紋
  g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2);
  g.fillStyle = '#fff'; g.font = `700 19px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillText('請依號碼牌順序辦理', w * 0.27, h / 2 + 1);
  g.fillText('桂圓銀行', w * 0.76, h / 2 + 1);
}, { repeat: [1, 1] });

export function buildStanchions(root, B, { low = false } = {}) {
  const group = new THREE.Group(); group.name = '紅龍'; root.add(group);
  const postGeo = postGeometry(low), beltGeo = beltGeometry(low);
  const postMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.78, envMapIntensity: 1.3 });
  const tex = beltTexture(); tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
  const beltMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 });
  const posts = [], belts = [], colliders = [];
  const A = new THREE.Vector3(), Bv = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), basis = new THREE.Matrix4();

  ROWS.forEach((row) => {
    row.posts = row.zs.map((z, i) => {
      const g = new THREE.Group(); g.position.set(row.x, 0, z); g.name = `紅龍柱 ${row.id}${i}`;
      const mesh = new THREE.Mesh(postGeo, postMat); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
      group.add(g);
      const post = {
        id: `${row.id}${i}`, row: row.id, group: g, mesh, pos: g.position, r: POST.baseR, h: POST.h, standing: true, belts: [],
        get box() { const p = g.position; return { minX: p.x - POST.baseR, maxX: p.x + POST.baseR, minZ: p.z - POST.baseR, maxZ: p.z + POST.baseR }; },
      };
      posts.push(post);
      B.blob(row.x, z, 0.2, 0.55);
      // 每根柱子配一個擋路框的名額：整排都站著時合成一個，中間倒了才拆開用
      const c = B.solid(0, 0, PARK, PARK, { shadow: false }); colliders.push(c);
      return post;
    });
    row.boxes = colliders.slice(-row.posts.length);
    for (let i = 0; i + 1 < row.posts.length; i++) {
      const a = row.posts[i], b = row.posts[i + 1];
      const mesh = new THREE.Mesh(beltGeo, beltMat); mesh.name = `紅龍帶 ${row.id}${i}`;
      mesh.castShadow = !low; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
      group.add(mesh);
      const belt = {
        id: `${row.id}${i}`, mesh, a, b, attached: true, key: '',
        release() { belt.attached = false; mesh.visible = false; refresh(); },
        attach() { belt.attached = true; mesh.visible = true; belt.key = ''; refresh(); },
      };
      // 畫之前看一下兩端柱頭有沒有動，有動才重拉
      mesh.onBeforeRender = () => span(belt);
      a.belts.push(belt); b.belts.push(belt); belts.push(belt);
      span(belt);
    }
  });

  function span(belt) {
    const ga = belt.a.group, gb = belt.b.group;
    const key = `${ga.position.x},${ga.position.y},${ga.position.z},${ga.quaternion.x},${ga.quaternion.z},${ga.quaternion.w},${gb.position.x},${gb.position.y},${gb.position.z},${gb.quaternion.x},${gb.quaternion.z},${gb.quaternion.w}`;
    if (key === belt.key) return;
    belt.key = key;
    ga.updateMatrixWorld(); gb.updateMatrixWorld();
    A.set(0, POST.headY, 0).applyMatrix4(ga.matrixWorld); Bv.set(0, POST.headY, 0).applyMatrix4(gb.matrixWorld);
    X.subVectors(Bv, A);
    const len = X.length() - POST.headR * 2;
    if (len > POST.maxBelt) { belt.release(); return; } // 拉太長：帶頭鬆脫，縮回帶匣
    X.normalize();
    Y.set(0, 1, 0); Z.crossVectors(X, Y);
    if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1);
    Z.normalize(); Y.crossVectors(Z, X);
    basis.makeBasis(X, Y, Z);
    belt.mesh.matrix.copy(basis).scale(new THREE.Vector3(Math.max(0.01, len), 1, 1)).setPosition(A.addScaledVector(X, POST.headR));
    belt.mesh.matrixWorld.multiplyMatrices(group.matrixWorld, belt.mesh.matrix);
  }

  // 擋路框：一排裡連續站著、帶子還拉著的柱子合成一個細長的框；落單的柱子自己一個小框；倒了的不擋路
  function refresh() {
    const pad = 0.1;
    for (const row of ROWS) {
      const runs = [];
      let run = null;
      row.posts.forEach((p, i) => {
        if (!p.standing) { run = null; return; }
        const prev = row.posts[i - 1], link = run && prev && belts.find((b) => b.a === prev && b.b === p)?.attached;
        if (link) run.push(p); else runs.push(run = [p]);
      });
      row.boxes.forEach((c, i) => {
        const r = runs[i];
        if (!r) { c.minX = c.maxX = 0; c.minZ = c.maxZ = PARK; return; }
        c.minX = Math.min(...r.map((p) => p.pos.x)) - pad; c.maxX = Math.max(...r.map((p) => p.pos.x)) + pad;
        c.minZ = Math.min(...r.map((p) => p.pos.z)) - pad; c.maxZ = Math.max(...r.map((p) => p.pos.z)) + pad;
      });
    }
  }
  refresh();

  const V = ([x, z]) => new THREE.Vector3(x, 0, z);
  const lanes = Object.fromEntries(Object.entries(LANES).map(([n, pts]) => [n, pts.map(V)]));
  // 車道口地上的等候線貼條
  for (const pts of Object.values(LANES)) B.box(1.5, 0.004, 0.07, pts[0][0], 0.003, -5.12, B.tape ??= new THREE.MeshStandardMaterial({ color: 0xe9b90c, roughness: 0.7 }), { shadow: false });

  return {
    posts, belts, colliders, lanes, refresh,
    setStanding(post, standing) { post.standing = standing; refresh(); },
  };
}
