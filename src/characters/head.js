import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const SIDES = 16;
const TAU = 2 * Math.PI;
const PROFILE = [
  [-0.122, 0, 0, 0.023], [-0.114, 0.046, 0.042, 0.026],
  [-0.088, 0.069, 0.065, 0.013], [-0.046, 0.082, 0.080, 0.004],
  [0.004, 0.089, 0.083, 0], [0.045, 0.088, 0.078, 0],
  [0.083, 0.074, 0.066, -0.004], [0.111, 0.051, 0.049, -0.007],
  [0.123, 0, 0, -0.011],
];

function headPoint([y, rx, rz, z], i) {
  const angle = i * TAU / SIDES;
  const facing = Math.cos(angle);
  const depth = facing > 0 ? facing ** 0.67 : facing;
  return [rx * Math.sin(angle), y, z + rz * depth];
}

function ringMesh(points, sides, merge = true) {
  const indices = [];
  for (let offset = 0; offset + sides < points.length; offset += sides) {
    for (let i = 0; i < sides; i++) {
      const a = offset + i;
      const b = offset + (i + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setIndex(indices);
  const indexed = merge ? mergeVertices(geometry) : geometry;
  indexed.computeVertexNormals();
  if (merge) geometry.dispose();
  return indexed;
}

const tint = new THREE.Color();
const shade = (color, amount) => '#' + tint.set(color).multiplyScalar(amount).getHexString();

const head = ringMesh(PROFILE.flatMap(ring => Array.from({ length: SIDES }, (_, i) => headPoint(ring, i))), SIDES);
const vertices = head.attributes.position;
const frontTriangles = [];
for (let i = 0; i < head.index.count; i += 3) {
  const [a, b, c] = [0, 1, 2].map(offset => new THREE.Vector3().fromBufferAttribute(vertices, head.index.getX(i + offset)));
  const det = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (det > 1e-8) frontTriangles.push({ a, b, c, det });
}

// Project a decal onto the actual front triangles so it follows the jaw and cheeks.
export function faceDepth(x, y) {
  for (const { a, b, c, det } of frontTriangles) {
    const dx = x - a.x;
    const dy = y - a.y;
    const u = (dx * (c.y - a.y) - dy * (c.x - a.x)) / det;
    const v = (dy * (b.x - a.x) - dx * (b.y - a.y)) / det;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001) return a.z + u * (b.z - a.z) + v * (c.z - a.z);
  }
  return 0.024;
}

export function facePatch(x, y, width, height, angle = 0, clearance = 0.003, columns = 14, rows = 12) {
  const patch = new THREE.PlaneGeometry(1, 1, columns, rows);
  const positions = patch.attributes.position;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let i = 0; i < positions.count; i++) {
    const u = positions.getX(i) * width;
    const v = positions.getY(i) * height;
    const px = x + u * cos - v * sin;
    const py = y + u * sin + v * cos;
    positions.setXYZ(i, px, py, faceDepth(px, py) + clearance);
  }
  patch.computeVertexNormals();
  return patch;
}

// 頭髮外殼：從頭頂往下包，髮際線的高低照髮型變。每一欄深淺不同，看起來像一束一束的頭髮。
function hairShell(style) {
  const points = [];
  const tones = [];
  const big = style === 'helmet';
  const puff = style === 'perm' ? 1.10 : style === 'flat' ? 1.02 : 1.06;
  for (const step of [1, 0.9, 0.72, 0.5, 0.26, 0]) {
    for (let i = 0; i < SIDES; i++) {
      const a = i * TAU / SIDES;
      const front = Math.cos(a);
      const side = Math.abs(Math.sin(a));
      let edge = 1.74 - 0.53 * front;
      if (style === 'short') edge += 0.20 * Math.sin(a + 0.7) * Math.max(0, front) + 0.30 * side ** 6 * (front > -0.2);
      if (style === 'long' || style === 'bob') edge += 0.42 * (1 - Math.max(0, front)) + 0.50 * side ** 3;
      if (style === 'long') edge += 0.20 * Math.max(0, -front);
      if (style === 'bangs') edge += 0.30 * Math.max(0, front) ** 2 * (1 + 0.25 * Math.cos(a * 9)) + 0.30 * side ** 4;
      if (style === 'flat') edge = 1.62 - 0.38 * front + 0.16 * side ** 6;
      if (style === 'perm') edge += 0.10 * Math.cos(a * 7);
      if (big) edge = 1.78 - 0.57 * front;
      const theta = step * Math.min(edge, 2.75);
      const frontDepth = front > 0 ? front ** 0.67 : front;
      points.push([
        (big ? 0.104 : 0.094 * puff) * Math.sin(a) * Math.sin(theta),
        0.025 + (big ? 0.120 : 0.104 * puff) * Math.cos(theta),
        -0.004 + (big ? 0.102 : 0.094 * puff) * frontDepth * Math.sin(theta),
      ]);
      tones.push(big ? 1 : (1 + 0.13 * Math.sin(i * 2.4 + 1) + 0.07 * Math.sin(i * 5.3)) * (step === 1 ? 0.84 : 1 + 0.10 * (1 - step)));
    }
  }
  const geometry = ringMesh(points, SIDES, false);
  geometry.setAttribute('tone', new THREE.Float32BufferAttribute(tones, 1));
  return geometry;
}

const hairGeometry = Object.fromEntries(['short', 'long', 'bob', 'bangs', 'flat', 'perm', 'helmet'].map(name => [name, hairShell(name)]));
const SHELL = { long: 'long', bob: 'bob', ponytail: 'bangs', bun: 'bangs', perm: 'perm', flat: 'flat', spiky: 'flat', cap: 'flat' };

// 條碼頭的一撮：貼著頭皮，從左耳上面梳到右邊，越往後越細
function strand(i) {
  const g = new THREE.PlaneGeometry(1, 1, 14, 1), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const u = p.getX(k) + 0.5, a = -1.35 + 2.3 * u;
    const z = 0.052 - i * 0.021 - 0.018 * u * u - p.getY(k) * 0.017 * (1 - 0.7 * u);
    let r = 0; // 從頭的中心往外走，走到頭皮為止
    for (; r < 0.14; r += 0.001) {
      const y = 0.02 + r * Math.cos(a), n = PROFILE.findIndex(q => q[0] > y);
      if (n < 1) break;
      const [A, B] = [PROFILE[n - 1], PROFILE[n]], t = (y - A[0]) / (B[0] - A[0]), at = c => A[c] + (B[c] - A[c]) * t;
      if (((r * Math.sin(a)) / at(1)) ** 2 + ((z - at(3)) / at(2)) ** 2 > 1) break;
    }
    r += 0.008;
    p.setXYZ(k, r * Math.sin(a), 0.02 + r * Math.cos(a), z);
  }
  g.computeVertexNormals();
  return g;
}

// 地中海：只剩兩側和後面一圈
function addFringe(mesh, pivot, hairColor) {
  mesh(pivot, 'orb', hairColor, 0, 0.017, -0.046, 0.176, 0.102, 0.092);
  for (const side of [-1, 1]) {
    mesh(pivot, 'orb', hairColor, side * 0.078, 0.017, -0.018, 0.034, 0.091, 0.104);
  }
}

// 帽子、安全帽、假髮是可以被打飛的（person.detachHeadwear()）：這些零件標成 headwear，
// 戴著的時候看不到、拿掉才露出來的頭髮標成 under。
function addHair(plain, pivot, look) {
  const { hair, accessories, kind } = look;
  const wig = look.headwear === 'wig';
  // 假髮比本人的髮色（眉毛、鬍渣、底下那一圈）黑一截，也比頭大一點：仔細看才看得出來
  const hairColor = wig ? shade(look.hairColor, 0.6) : look.hairColor;
  const dark = shade(hairColor, 0.82);
  // 頭上那一頂掛在自己的骨頭上，戴歪的時候轉這根就好
  const hat = look.headwear && pivot.add(new THREE.Object3D()).children.at(-1);
  const wear = (_, ...args) => {
    const part = plain(hat, ...args);
    part.userData.piece = 'headwear';
    return part;
  };
  const under = (...args) => {
    const part = plain(...args);
    part.userData.piece = 'under';
    return part;
  };
  // 珮珮姐的頭髮也掛在自己的骨頭上：額頭被蓋章的時候瀏海往後推（person.js 的 stampFace）
  const loose = kind === 'coworker' && !hat ? pivot.add(new THREE.Object3D()).children.at(-1) : null;
  pivot.userData.hair = hat ?? loose;
  // 假髮：整頂頭髮是戴上去的，底下是地中海
  const mesh = wig ? wear : loose ? (_, ...args) => plain(loose, ...args) : plain;
  if (wig) {
    hat.scale.set(1.05, 1.02, 1.05);
    addFringe(under, pivot, look.hairColor);
  }
  if (hair === 'helmet' || accessories.has('helmet')) {
    const color = look.helmetColor ?? '#a69864';
    wear(pivot, hairGeometry.helmet, color, 0, 0, 0, 1, 1, 1);
    wear(pivot, 'rounded', '#4c5054', 0, 0.064, 0.070, 0.179, 0.027, 0.086);
    wear(pivot, 'box', shade(color, 0.7), 0, 0.090, -0.004, 0.030, 0.090, 0.200);
    for (const side of [-1, 1]) {
      wear(pivot, 'box', '#42464a', side * 0.081, -0.047, 0.025, 0.012, 0.099, 0.011)
        .rotation.set(-0.41, 0, side * -0.20);
    }
    // 安全帽底下：被壓得扁扁的頭髮
    under(pivot, hairGeometry.flat, hairColor, 0, 0, 0, 1, 1, 1);
    return;
  }
  if (hair === 'bald' || hair === 'combover') {
    addFringe(mesh, pivot, hairColor);
    if (hair === 'combover') {
      // 條碼頭：幾撮頭髮從旁邊梳過去
      for (let i = 0; i < 6; i++) mesh(pivot, strand(i), i % 2 ? dark : hairColor, 0, 0, 0, 1, 1, 1);
    }
  } else {
    mesh(pivot, hairGeometry[SHELL[hair] ?? 'short'], hairColor, 0, 0, 0, 1, 1, 1);
    if (hair === 'perm') {
      // 小捲：一顆一顆疊上去，深淺交錯
      for (const [y, rx, rz, count] of [[0.078, 0.084, 0.078, 11], [0.118, 0.054, 0.046, 7], [0.036, 0.088, 0.078, 7], [0.136, 0, 0, 1]]) {
        for (let i = 0; i < count; i++) {
          const a = y > 0.05 ? (i + 0.25) * TAU / count : 0.95 + i * (TAU - 1.9) / (count - 1);
          const size = 0.052 + 0.008 * Math.sin(i * 4 + y * 19);
          mesh(pivot, 'curl', (i + count) % 3 ? hairColor : dark, rx * Math.sin(a), y + 0.006 * Math.sin(i * 3),
            -0.005 + rz * Math.cos(a), size, size, size);
        }
      }
    } else if (hair === 'bun' || hair === 'ponytail') {
      const tail = hair === 'ponytail';
      mesh(pivot, 'detail', look.tieColor ?? '#584843', 0, tail ? 0.030 : 0.060, tail ? -0.100 : -0.096, 0.040, 0.040, 0.032);
      mesh(pivot, 'orb', hairColor, 0, tail ? -0.040 : 0.070, tail ? -0.118 : -0.118,
        tail ? 0.058 : 0.078, tail ? 0.170 : 0.070, tail ? 0.056 : 0.066).rotation.x = tail ? -0.26 : 0;
    } else if (hair === 'long') {
      // 長髮披在背後和肩膀前面
      mesh(pivot, 'rounded', hairColor, 0, -0.090, -0.062, 0.170, 0.200, 0.066);
      for (const side of [-1, 1]) mesh(pivot, 'orb', dark, side * 0.078, -0.080, 0.006, 0.040, 0.180, 0.070);
    } else if (hair === 'short') {
      mesh(pivot, 'orb', hairColor, -0.022, 0.104, 0.046, 0.120, 0.060, 0.096)
        .rotation.z = kind === 'boss' ? 0.40 : 0.24;
    } else if (hair === 'spiky') {
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9;
        mesh(pivot, 'taper', i % 2 ? dark : hairColor, 0.05 * Math.sin(a), 0.128, 0.02 + 0.05 * Math.cos(a), 0.040, 0.050, 0.040)
          .rotation.set(0.5 * Math.cos(a), 0, -0.5 * Math.sin(a));
      }
    }
    if (hair === 'long' || hair === 'bob' || hair === 'bun' || hair === 'ponytail') {
      // 瀏海：往兩邊撥
      for (const side of [-1, 1]) {
        mesh(pivot, 'orb', side > 0 ? hairColor : dark, side * 0.040, 0.092, 0.060, 0.094, 0.052, 0.070)
          .rotation.z = -side * 0.55;
      }
    }
  }
  if (hair === 'cap' || accessories.has('cap')) {
    const color = look.plainCapColor ?? (kind === 'guard' ? '#253654' : '#825445');
    wear(pivot, 'rounded', color, 0, 0.098, -0.001, 0.190, 0.082, 0.186);
    wear(pivot, 'rounded', shade(color, 0.85), 0, 0.068, 0.092, 0.184, 0.016, 0.104);
    if (!look.plainCapColor) {
      wear(pivot, 'detail', '#b5a375', 0, 0.105, 0.092, 0.023, 0.020, 0.009);
    }
  }
}

const glassesRim = new THREE.TorusGeometry(1, 0.13, 4, 10);
function addGlasses(mesh, pivot, sun, raised, grandma) {
  const frame = grandma ? '#755d53' : '#3e3433';
  const y = raised ? 0.068 : grandma ? -0.001 : 0.018;
  for (const side of [-1, 1]) {
    const x = side * 0.035;
    const z = faceDepth(x, y) + 0.006;
    if (sun) {
      mesh(pivot, 'rounded', '#414043', x, y, z, 0.054, 0.030, 0.014).rotation.y = side * 0.25;
    } else {
      mesh(pivot, glassesRim, frame, x, y, z, 0.025, grandma ? 0.019 : 0.015, 0.014).rotation.y = side * 0.27;
    }
    mesh(pivot, 'box', frame, side * 0.074, y + 0.007, 0.039, 0.007, 0.006, 0.058)
      .rotation.y = -side * 0.25;
  }
  mesh(pivot, 'box', frame, 0, y + 0.007, faceDepth(0, y) + 0.011, 0.023, 0.005, 0.007);
}

// 推在頭頂的老花眼鏡：不跟身體併在一起，可以拉下來戴好（scene-play/cast.js）。回傳 k：0 在頭上、1 戴好
export function glassesOn(person) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ roughness: 0.4 }), box = new THREE.BoxGeometry(1, 1, 1);
  addGlasses((to, geo, color, x, y, z, w, h, d) => { const o = new THREE.Mesh(geo === 'box' ? box : geo, m); m.color.set(color); o.position.set(x, y, z); o.scale.set(w, h, d); to.add(o); return o; }, g, false, false, true);
  person._model.head.add(g); const set = (k) => { g.position.set(0, 0.07 * (1 - k), 0.022 * (1 - k)); g.rotation.x = -0.42 * (1 - k); g.scale.setScalar(1.06); }; set(0); return set;
}

export function addHead(mesh, pivot, look, atlas, feature) {
  const { skin, accessories, kind } = look;
  mesh(pivot, head, skin, 0, 0, 0, 1, 1, 1);
  const flush = shade(skin, 0.90);
  for (const side of [-1, 1]) {
    mesh(pivot, 'orb', flush, side * 0.088, -0.014, -0.004, 0.028, 0.052, 0.034)
      .rotation.z = -side * 0.13;
  }
  if (feature) mesh(pivot, feature.patch, skin, 0, 0, 0, 1, 1, 1).userData.print = feature.print;
  addHair(mesh, pivot, look);
  const face = atlas.expressions.get(look.expression) ?? atlas.expressions.get('neutral');
  const eyes = mesh(pivot, face.eyes, atlas.material, 0, 0, 0, 1, 1, 1);
  const mouth = mesh(pivot, face.mouth, atlas.material, 0, 0, 0, 1, 1, 1);
  const lids = mesh(pivot, atlas.lids, atlas.lidMaterial(skin), 0, 0, 0, 1, 1, 1);
  lids.visible = false;
  eyes.castShadow = mouth.castShadow = lids.castShadow = false;
  // 鼻子：小小一顆，顏色比臉深一點才看得出來
  mesh(pivot, 'orb', flush, 0, -0.022, 0.086, 0.026, 0.036, 0.030).rotation.x = -0.18;

  if (accessories.has('glasses') || accessories.has('sunglasses')) {
    const sun = accessories.has('sunglasses') && !accessories.has('glasses');
    addGlasses(mesh, pivot, sun, sun && kind === 'uncle', kind === 'grandma');
  }
  if (accessories.has('mask')) {
    mesh(pivot, 'rounded', '#b9d4ce', 0, -0.061, 0.075, 0.133, 0.073, 0.042);
    for (const y of [-0.056, -0.072]) {
      mesh(pivot, 'box', '#93b7b2', 0, y, 0.097, 0.102, 0.003, 0.003);
    }
    for (const side of [-1, 1]) {
      mesh(pivot, 'box', '#ede7d9', side * 0.074, -0.034, 0.040, 0.004, 0.004, 0.067)
        .rotation.set(0.52, -side * 0.49, 0);
    }
  }
  if (kind === 'rusher') {
    for (const [x, y] of [[0.065, 0.039], [0.074, 0.066]]) {
      mesh(pivot, 'detail', '#7aaebe', x, y, faceDepth(x, y) + 0.007, 0.009, 0.020, 0.009)
        .rotation.z = -0.22;
    }
  }
  return { eyes, mouth, lids };
}
