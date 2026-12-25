import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { addHead } from './head.js';
import { atlasTexture, BANDS, DOCS, PRINTS, WHITE as BLANK, SIZE, mapUV } from './atlas.js';
import { nearFade } from './near-fade.js';

const TAU = Math.PI * 2;

const star = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const angle = Math.PI / 2 + i * Math.PI / 5;
  const radius = i % 2 === 0 ? 0.5 : 0.23;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius;
  if (i === 0) star.moveTo(x, y);
  else star.lineTo(x, y);
}
star.closePath();

export const geometry = {
  box: new THREE.BoxGeometry(),
  plane: new THREE.PlaneGeometry(),
  rounded: lathe(8, [
    [-0.5, 0, 0], [-0.5, 0.41, 0.41], [-0.36, 0.54, 0.54],
    [0.36, 0.54, 0.54], [0.5, 0.41, 0.41], [0.5, 0, 0],
  ]),
  orb: indexedSolid(new THREE.SphereGeometry(0.5, 10, 7)),
  curl: indexedSolid(new THREE.SphereGeometry(0.5, 7, 4)),
  detail: detailShape(),
  tube: lathe(8, [[-0.5, 0, 0], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0, 0]]),
  taper: lathe(8, [[-0.5, 0, 0], [-0.5, 0.34, 0.34], [0.5, 0.5, 0.5], [0.5, 0, 0]]),
  star: new THREE.ShapeGeometry(star),
};

let sharedMaterial;
// 全身共用一個材質：頂點色乘上貼圖集（素色的地方對到一塊白）
const bodyMaterial = () => (sharedMaterial ??= nearFade(new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.82, map: atlasTexture(), alphaTest: 0.5,
})));
const vertexColor = new THREE.Color();

class PersonBody extends THREE.SkinnedMesh {
  updateWorldMatrix(updateParents, updateChildren) {
    super.updateWorldMatrix(updateParents, updateChildren);
    // Box3.setFromObject uses this path to read vertices outside the render loop.
    this.bindMatrixInverse.copy(this.matrixWorld).invert();
  }
}

function bakePart(part, color, transform) {
  const baked = part.geometry.clone();
  if (transform) baked.applyMatrix4(transform);
  const count = baked.attributes.position.count;
  const { fabric, print } = part.userData;
  let uv = baked.attributes.uv;
  if (!uv || !(fabric || print)) {
    // 沒有花樣的零件全部對到貼圖上的白色
    uv = new THREE.Float32BufferAttribute(count * 2, 2);
    for (let i = 0; i < count; i++) uv.setXY(i, BLANK[0] / SIZE, 1 - BLANK[1] / SIZE);
    baked.setAttribute('uv', uv);
  } else if (print) {
    mapUV(baked, ...print);
  } else {
    // fabric = [布料, 繞幾圈（以整張貼圖寬為 1）, 用這條帶子的哪一段高度]
    const [name, wraps, v0 = 0, v1 = 1] = fabric;
    const [top, height] = BANDS[name];
    for (let i = 0; i < count; i++) {
      const v = v0 + uv.getY(i) * (v1 - v0);
      uv.setXY(i, uv.getX(i) * wraps, 1 - (top + (1 - v) * height) / SIZE);
    }
  }
  if (!baked.index) {
    const indices = new Uint16Array(count);
    for (let i = 0; i < count; i++) indices[i] = i;
    baked.setIndex(new THREE.BufferAttribute(indices, 1));
  }
  // Match the old material colors, which were stored by their sRGB hex value.
  vertexColor.setHex(vertexColor.set(color).getHex());
  const colors = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3);
  // tone：同一個顏色裡每個頂點的深淺（頭髮的髮流）
  const tone = baked.attributes.tone;
  for (let i = 0; i < count; i++) {
    const t = tone ? tone.getX(i) : 1;
    colors.setXYZ(i, vertexColor.r * t, vertexColor.g * t, vertexColor.b * t);
  }
  baked.deleteAttribute('tone');
  baked.setAttribute('color', colors);
  return baked;
}

export function makeParts() {
  const solids = new Map();
  const ownedGeometries = new Set();
  const pieces = new Map();
  let indexBackup = null;

  function mesh(parent, geo, color, x, y, z, w, h, d = 1) {
    const part = new THREE.Mesh(geometry[geo] ?? geo, color?.isMaterial ? color : bodyMaterial());
    if (!color?.isMaterial) solids.set(part, color);
    part.castShadow = true;
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    parent.add(part);
    return part;
  }

  function dynamicMesh(parent, geo, color, x, y, z, w, h, d) {
    const part = mesh(parent, geo, color, x, y, z, w, h, d);
    if (color?.isMaterial) return part;
    part.geometry = bakePart(part, color);
    ownedGeometries.add(part.geometry);
    solids.delete(part);
    return part;
  }

  function mergeRigid(parent) {
    const bakedParts = [];
    for (const part of [...parent.children]) {
      part.updateMatrix();
      bakedParts.push(bakePart(part, solids.get(part), part.matrix));
      solids.delete(part);
      part.removeFromParent();
    }
    const merged = mergeGeometries(bakedParts);
    ownedGeometries.add(merged);
    mesh(parent, merged, bodyMaterial(), 0, 0, 0, 1, 1);
  }

  function buildBody(visual, bounds) {
    visual.updateWorldMatrix(true, true);
    const bindInverse = visual.matrixWorld.clone().invert();
    const bones = new Map();
    const boneId = bone => {
      if (!bones.has(bone)) bones.set(bone, bones.size);
      return bones.get(bone);
    };
    const bakedParts = [];
    let cursor = 0;
    for (const [part, color] of solids) {
      const bone = part.parent;
      part.updateMatrix();
      const baked = bakePart(part, color, part.matrix);
      // piece：可以整組藏起來或拿下來的零件（帽子、安全帽、假髮，還有帽子底下的頭髮）
      const piece = part.userData.piece;
      if (piece) {
        let entry = pieces.get(piece);
        if (!entry) pieces.set(piece, entry = { ranges: [], sources: [], bone, shown: true });
        entry.ranges.push([cursor, baked.index.count]);
        entry.sources.push({ geometry: part.geometry, userData: part.userData, color, matrix: part.matrix.clone() });
      }
      cursor += baked.index.count;
      const position = baked.attributes.position;
      const count = position.count;
      const indices = new Uint8Array(count * 4);
      const weights = new Uint8Array(count * 4);
      // 大部分零件只跟一根骨頭；手肘、膝蓋那一段照高度混兩根，彎起來才沒有接縫。
      const [other, from, to] = part.userData.blend ?? bone.userData.blend ?? [];
      const first = boneId(bone);
      const second = other ? boneId(other) : first;
      // 袖子最上面那段跟著胸口（top：[胸口, 從哪個高度開始, 到哪裡, 最多跟多少]），手抬起來肩線才不會整顆鼓起來
      const [root, low, high, most] = part.userData.top ?? [];
      const third = root ? boneId(root) : first;
      for (let i = 0; i < count; i++) {
        let weight = 0;
        if (root && position.getY(i) > low) {
          const t = Math.min(1, (position.getY(i) - low) / (high - low));
          const share = Math.round(most * t * t * (3 - 2 * t) * 255);
          indices.set([first, third], i * 4); weights.set([255 - share, share], i * 4);
          continue;
        }
        if (other) {
          const t = Math.min(1, Math.max(0, (position.getY(i) - from) / (to - from)));
          weight = Math.round(t * t * (3 - 2 * t) * 255);
        }
        indices[i * 4] = first;
        weights[i * 4] = 255 - weight;
        indices[i * 4 + 1] = second;
        weights[i * 4 + 1] = weight;
      }
      baked.applyMatrix4(bindInverse.clone().multiply(bone.matrixWorld));
      baked.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
      baked.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
      bakedParts.push(baked);
      part.removeFromParent();
    }
    solids.clear();

    const merged = mergeGeometries(bakedParts);
    ownedGeometries.add(merged);
    const body = new PersonBody(merged, bodyMaterial());
    body.castShadow = true;
    // Leave space around the rest pose for limb travel and hip lift.
    body.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
    body.boundingSphere.radius += UPPER_ARM + LOWER_ARM + 0.12;
    body.bind(new THREE.Skeleton([...bones.keys()]), visual.matrixWorld);
    visual.add(body);
    return body;
  }

  // 把一組零件藏起來或顯示出來：整個人是合併成一個模型的，所以改的是索引（藏起來的三角形全部指到同一點）
  function showPiece(body, name, on) {
    const entry = pieces.get(name);
    if (!entry || entry.shown === on) return;
    entry.shown = on;
    const index = body.geometry.index;
    indexBackup ??= index.array.slice();
    for (const [start, count] of entry.ranges) {
      if (on) index.array.set(indexBackup.subarray(start, start + count), start);
      else index.array.fill(0, start, start + count);
    }
    index.needsUpdate = true;
  }

  // 拿下來之後單獨存在的那一個：同樣的形狀和顏色，原點移到底部中間（放在地上是平的）。
  // 回傳 { geometry, bone 原本掛在哪根骨頭, offset 原點在骨頭座標裡的位置 }
  function loosePiece(name) {
    const entry = pieces.get(name);
    if (!entry) return null;
    if (!entry.loose) {
      const geometry = mergeGeometries(entry.sources.map(source => bakePart(source, source.color, source.matrix)));
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      const offset = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
      geometry.translate(-offset.x, -offset.y, -offset.z);
      ownedGeometries.add(geometry);
      entry.loose = { geometry, bone: entry.bone, offset };
    }
    return entry.loose;
  }

  function release() {
    for (const geo of ownedGeometries) geo.dispose();
    ownedGeometries.clear();
  }

  return { mesh, dynamicMesh, mergeRigid, buildBody, showPiece, loosePiece, hasPiece: name => pieces.has(name), release };
}

export function joint(parent, x = 0, y = 0, z = 0) {
  const bone = new THREE.Bone();
  bone.position.set(x, y, z);
  parent.add(bone);
  return bone;
}

function indexedSolid(geometry) {
  geometry.deleteAttribute('uv');
  const indexed = mergeVertices(geometry);
  if (!indexed.hasAttribute('normal')) indexed.computeVertexNormals();
  geometry.dispose();
  return indexed;
}

function detailShape() {
  const ico = new THREE.IcosahedronGeometry(0.5);
  ico.deleteAttribute('normal');
  return indexedSolid(ico);
}

// 一圈一圈由下往上疊出來的形狀。接縫放在背後，u 繞一圈、v 由下到上，花樣才貼得上去。
function lathe(sides, profile, turn = Math.PI / sides) {
  const n = sides + 1;
  const points = [];
  const uvs = [];
  const indices = [];
  const bottom = profile[0][0];
  const span = profile.at(-1)[0] - bottom || 1;
  profile.forEach(([y, rx, rz, z = 0], ring) => {
    for (let i = 0; i < n; i++) {
      const angle = Math.PI + turn + i * TAU / sides;
      points.push(rx * Math.sin(angle), y, z + rz * Math.cos(angle));
      uvs.push(i / sides, (y - bottom) / span);
    }
    if (!ring) return;
    for (let i = 0; i < sides; i++) {
      const a = (ring - 1) * n + i;
      indices.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  // 接縫兩邊、頭尾收口的法線各自平均，看不出縫
  const normal = shape.attributes.normal;
  const sum = new THREE.Vector3();
  const one = new THREE.Vector3();
  profile.forEach(([, rx], ring) => {
    const same = rx === 0 ? Array.from({ length: n }, (_, i) => ring * n + i) : [ring * n, ring * n + sides];
    sum.set(0, 0, 0);
    for (const i of same) sum.add(one.fromBufferAttribute(normal, i));
    sum.normalize();
    for (const i of same) normal.setXYZ(i, sum.x, sum.y, sum.z);
  });
  return shape;
}

const WHITE = '#eee9db';
const RED = '#b72636';
const SOLE = '#353435';

export const HIP_Y = 0.879;
export const SHOULDER_Y = 0.514;
export const SHOULDER_X = 0.186;
export const UPPER_ARM = 0.284;
export const LOWER_ARM = 0.248;
export const THIGH = 0.410;
export const SHIN = 0.367;
const ARM = UPPER_ARM + LOWER_ARM;
const LEG = THIGH + SHIN;
export const HEAD_Y = 0.735;
const HEAD_SCALE = 1.3;

// 體型：[臀, 腰, 胸, 肩, 肚子往前, 胸部往前]
const BUILDS = {
  m: [0.150, 0.148, 0.172, 0.190, 0, 0],
  f: [0.156, 0.126, 0.150, 0.166, 0, 0.020],
  belly: [0.166, 0.190, 0.182, 0.190, 0.052, 0],
  elder: [0.160, 0.158, 0.158, 0.160, 0.022, 0.012],
};
const DEPTH = 0.63;

function torsoRows(build, hem) {
  const [hip, waist, chest, shoulder, belly, bust] = BUILDS[build];
  const low = (hip + waist) / 2, out = hem < 0; // out：沒紮進去，下襬蓋在褲子外面，要比骨盆和大腿寬，不然褲子會穿出來
  const wide = (v, min) => (out ? Math.max(v, min) : v);
  return [
    [hem, 0, 0, belly * 0.4],
    [hem, wide(hip * 1.05, 0.180), wide(hip * DEPTH * 1.06, 0.122), belly * 0.4],
    ...(out ? [[0.02, wide(hip * 1.02, 0.168), wide(hip * DEPTH * 1.04, 0.118), belly * 0.6]] : []),
    [0.08, wide(low, 0.155), wide(low * DEPTH + belly * 0.25, 0.106), belly * 0.75],
    [0.20, waist, waist * DEPTH + belly * 0.30, belly],
    [0.34, chest, chest * DEPTH + bust * 0.4, belly * 0.35 + bust],
    [0.44, chest * 0.4 + shoulder * 0.62, chest * DEPTH * 0.94, bust * 0.3],
    [0.502, shoulder * 1.03, 0.100, 0],
    [0.534, 0.098, 0.076, 0.004],
    [0.548, 0.052, 0.052, 0.008],
    [0.548, 0, 0, 0.008],
  ];
}

// 衣服正面在某個高度、某個左右位置的 z（領子、鈕扣、識別證都貼著這個面）
function surface(rows, y, x = 0, back = false) {
  let i = 1;
  while (i < rows.length - 2 && rows[i + 1][0] < y) i++;
  const [y0, rx0, rz0, z0] = rows[i];
  const [y1, rx1, rz1, z1] = rows[i + 1];
  const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0 || 1)));
  const rx = rx0 + (rx1 - rx0) * t;
  const rz = (rz0 + (rz1 - rz0) * t) * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
  return z0 + (z1 - z0) * t + (back ? -rz : rz);
}

const shapes = new Map();
function shape(key, sides, rows) {
  if (!shapes.has(key)) shapes.set(key, lathe(sides, rows()));
  return shapes.get(key);
}

const pelvis = lathe(10, [
  [-0.088, 0, 0], [-0.082, 0.070, 0.072], [-0.045, 0.138, 0.096],
  [0.000, 0.154, 0.102], [0.025, 0.150, 0.098], [0.092, 0.108, 0.064], [0.092, 0, 0], // 腰以上往內收：彎腰時補住縫，站直時不會穿出衣服
]);
const armRows = {
  long: [[-ARM, 0, 0], [-ARM, 0.033, 0.036], [-0.50, 0.034, 0.037], [-0.33, 0.041, 0.044],
    [-0.30, 0.042, 0.045], [-0.27, 0.043, 0.046], [-0.13, 0.048, 0.052], [-0.085, 0.050, 0.054], [-0.045, 0.050, 0.054],
    [-0.014, 0.041, 0.047], [0.004, 0.020, 0.026], [0.008, 0, 0]],
  bare: [[-ARM, 0, 0], [-ARM, 0.029, 0.032], [-0.48, 0.031, 0.034], [-0.33, 0.038, 0.040],
    [-0.30, 0.038, 0.041], [-0.27, 0.039, 0.042], [-0.13, 0.043, 0.046], [-0.075, 0.045, 0.048], [-0.04, 0.045, 0.048], [-0.012, 0.030, 0.034], [0, 0, 0]],
  short: [[-0.165, 0, 0], [-0.165, 0.054, 0.057], [-0.10, 0.051, 0.055], [-0.07, 0.051, 0.055], [-0.04, 0.050, 0.054],
    [-0.012, 0.041, 0.047], [0.004, 0.020, 0.026], [0.008, 0, 0]],
  cap: [[-0.050, 0, 0], [-0.050, 0.050, 0.054], [-0.03, 0.049, 0.053], [-0.010, 0.040, 0.046], [0.005, 0.020, 0.026], [0.009, 0, 0]],
};
const legRows = {
  pants: [[-LEG - 0.012, 0, 0], [-LEG - 0.012, 0.058, 0.064], [-0.60, 0.056, 0.061], [-0.45, 0.060, 0.065],
    [-0.41, 0.063, 0.068], [-0.37, 0.066, 0.071], [-0.20, 0.079, 0.086], [-0.06, 0.087, 0.096],
    [0.008, 0.068, 0.084], [0.040, 0, 0]],
  // 衣服沒紮進去：大腿最上面收窄，藏在下襬裡面
  'pants-in': [[-LEG - 0.012, 0, 0], [-LEG - 0.012, 0.058, 0.064], [-0.60, 0.056, 0.061], [-0.45, 0.060, 0.065],
    [-0.41, 0.063, 0.068], [-0.37, 0.066, 0.071], [-0.20, 0.079, 0.086], [-0.105, 0.083, 0.092], [-0.078, 0.074, 0.088],
    [0.020, 0.058, 0.080], [0.056, 0, 0]],
  bare: [[-LEG, 0, 0], [-LEG, 0.036, 0.040], [-0.66, 0.040, 0.044], [-0.56, 0.050, 0.055], [-0.45, 0.046, 0.050],
    [-0.41, 0.049, 0.053], [-0.37, 0.052, 0.056], [-0.26, 0.060, 0.064], [-0.26, 0, 0]],
  shorts: [[-0.345, 0, 0], [-0.345, 0.081, 0.087], [-0.20, 0.083, 0.089], [-0.05, 0.089, 0.095],
    [0.020, 0.072, 0.082], [0.052, 0, 0]],
  'shorts-in': [[-0.345, 0, 0], [-0.345, 0.081, 0.087], [-0.20, 0.083, 0.089], [-0.105, 0.083, 0.092], [-0.078, 0.074, 0.088],
    [0.020, 0.058, 0.080], [0.052, 0, 0]],
};
const shoeShape = lathe(8, [
  [-0.5, 0, 0], [-0.5, 0.52, 0.53], [-0.26, 0.54, 0.54],
  [0.19, 0.51, 0.51], [0.5, 0.38, 0.30, -0.15], [0.5, 0, 0],
]);
const strapShape = lathe(4, [
  [-0.5, 0, 0], [-0.5, Math.SQRT1_2, Math.SQRT1_2],
  [0.5, Math.SQRT1_2, Math.SQRT1_2], [0.5, 0, 0],
]);
const trimColor = new THREE.Color();

function shade(color, amount) {
  return '#' + trimColor.set(color).multiplyScalar(amount).getHexString();
}

function strap(mesh, parent, from, to, width, depth, color) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const center = start.clone().lerp(end, 0.5);
  const piece = mesh(parent, strapShape, color, center.x, center.y, center.z, width, start.distanceTo(end), depth);
  piece.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, end.sub(start).normalize());
  return piece;
}

// 順著身體弧度鋪一條布：x0～x1 之間、從下襬到領口，比衣服高出 lift。平板放上去只有凸的地方會穿出來，看起來像破洞
const PANEL_Y = [0, 0.04, 0.08, 0.14, 0.20, 0.27, 0.34, 0.39, 0.44, 0.475, 0.505];
function panel(key, rows, x0, x1, lift) {
  if (shapes.has(key)) return shapes.get(key);
  const hem = rows[1][0], ys = [hem, ...PANEL_Y.filter((y) => y > hem + 0.01)], mid = [0.25, 0.5, 0.75].map((t) => x0 + (x1 - x0) * t);
  const cols = [[x0, -0.004], [x0, lift], ...mid.map((x) => [x, lift]), [x1, lift], [x1, -0.004]]; // 兩側往下折進衣服裡，側面看不到縫
  const pos = [], uv = [], index = [], n = cols.length;
  ys.forEach((y, j) => cols.forEach(([x, up]) => {
    pos.push(x, y, surface(rows, y, x) + up);
    uv.push((x - x0) / (x1 - x0), j / (ys.length - 1));
  }));
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    index.push(a, b, d, a, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  shapes.set(key, geo);
  return geo;
}

// 貼著身體的一片：每一點自己落在衣服表面外 lift 的地方，彎腰、胖瘦都不會陷進衣服裡。at(u) 給左右兩邊的 x、y；四邊往內折，側面看不到縫
function drape(key, rows, ys, half, lift, x = 0) {
  if (shapes.has(key)) return shapes.get(key);
  const cols = [[-1, 0], [-1, 1], [-0.5, 1], [0, 1], [0.5, 1], [1, 1], [1, 0]], pos = [], index = [], n = cols.length;
  ys.forEach((y) => { const w = half(y); for (const [k, up] of cols) { const at = (typeof x === 'function' ? x(y) : x) + k * w; pos.push(at, y, surface(rows, y, at) + (up ? lift : -0.004)); } });
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, c = a + n; index.push(a, a + 1, c + 1, a, c + 1, c); }
  return finish(key, pos, index);
}

// 斜背的背帶：一個斜的平面切過身體，繞一整圈（右肩上面到左腰），不會一段一段斷開
function sash(key, rows, mid, slope, width, lift) {
  if (shapes.has(key)) return shapes.get(key);
  const N = 28, pos = [], index = [], q = Math.hypot(1, slope) * width / 2;
  const half = (y) => { let i = 1; while (i < rows.length - 2 && rows[i + 1][0] < y) i++; const a = rows[i], b = rows[i + 1], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0] || 1))); return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t); };
  const point = (angle, off, out) => {
    let lo = rows[1][0], hi = 0.547;
    for (let i = 0; i < 22; i++) { const y = (lo + hi) / 2; if (mid + off + slope * half(y)[0] * Math.sin(angle) > y) lo = y; else hi = y; }
    const y = (lo + hi) / 2, on = (h) => { const [rx, rz, z0] = half(h); return [rx * Math.sin(angle), h, z0 + rz * Math.cos(angle)]; }, a = on(y), [rx, rz, z0] = half(y), up = half(y + 0.002), dn = half(y - 0.002);
    const f = ([r, d, c]) => (a[0] / r) ** 2 + ((a[2] - c) / d) ** 2, g = [2 * a[0] / rx ** 2, (f(up) - f(dn)) / 0.004, 2 * (a[2] - z0) / rz ** 2], len = Math.hypot(...g) || 1;
    return a.map((v, i) => v + g[i] / len * out);
  };
  for (let i = 0; i <= N; i++) { const angle = i / N * Math.PI * 2; for (const [off, out] of [[-q, -0.004], [-q, lift], [q, lift], [q, -0.004]]) pos.push(...point(angle, off, out)); }
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 4; index.push(a, b, b + 1, a, b + 1, a + 1); }
  return finish(key, pos, index);
}

function finish(key, pos, index) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  geo.setIndex(index); geo.computeVertexNormals(); shapes.set(key, geo);
  return geo;
}

// 平貼在衣服上的印花（貼圖集裡的一塊）
function decal(mesh, parent, print, x, y, z, w, h, turn = 0) {
  const patch = mesh(parent, 'plane', '#ffffff', x, y, z, w, h, 1);
  patch.rotation.y = turn;
  patch.userData.print = print;
  patch.castShadow = false;
  return patch;
}

// 衣服有沒有紮進褲子裡
const isTucked = (look) => look.tucked ?? (look.top === 'suit' || look.top === 'vest_uniform' || look.kind === 'guard' || look.top === 'polo');

function addClothes(mesh, torso, look) {
  const { skin, top, topColor, accessories, kind, build } = look;
  const formal = top === 'suit';
  const uniform = top === 'vest_uniform';
  const open = top === 'cardigan' || top === 'vest';
  const collared = formal || uniform || top === 'shirt' || top === 'polo';
  const tucked = isTucked(look);
  const rows = torsoRows(build, tucked ? 0.030 : -0.078);
  const z = (y, x = 0) => surface(rows, y, x);
  const lift = BUILDS[build][4];
  const tone = look.trim ?? topColor;
  const shirt = uniform || formal ? WHITE : shade(tone, 1.23);
  const seam = shade(tone, 0.66);
  const inner = look.innerColor ?? (kind === 'grandma' ? '#e3c2ae' : WHITE);
  const fabric = look.fabric ?? (top === 'hoodie' || top === 'cardigan' ? 'knit' : 'cloth');

  const body = mesh(torso, shape(`torso-${build}-${tucked}`, 12, () => rows), topColor, 0, 0, 0, 1, 1, 1);
  body.userData.fabric = [fabric, 0.5];
  mesh(torso, 'taper', skin, 0, 0.575, 0.010, 0.104, 0.150, 0.104);

  if (tucked) {
    // 紮進去的衣服：皮帶和皮帶頭
    const belt = kind === 'boss' || formal ? '#2a2526' : '#423632';
    mesh(torso, 'rounded', belt, 0, 0.030, lift * 0.4, 0.306, 0.036, 0.202);
    mesh(torso, 'box', '#b9b29c', 0, 0.030, z(0.03) + 0.006, 0.040, 0.028, 0.012);
  }

  if (collared) {
    const collar = top === 'polo' ? shade(tone, 0.8) : shirt;
    if (formal || uniform) {
      // 西裝、背心裡面的白襯衫領口
      mesh(torso, 'box', WHITE, 0, 0.455, z(0.455) - 0.004, 0.118, 0.140, 0.014).rotation.x = -0.25;
      if (formal) {
        for (const side of [-1, 1]) {
          strap(mesh, torso, [side * 0.100, 0.512, z(0.512, 0.1) + 0.004], [side * 0.026, 0.330, z(0.33) + 0.006],
            0.052, 0.014, shade(topColor, 1.34));
        }
        for (const y of [0.25, 0.19]) mesh(torso, 'detail', '#1d1b1f', 0.012, y, z(y) + 0.006, 0.015, 0.015, 0.008);
      }
    } else {
      // 門襟和鈕扣
      strap(mesh, torso, [0, 0.508, z(0.508) + 0.002], [0, top === 'polo' ? 0.385 : tucked ? 0.045 : -0.06, z(top === 'polo' ? 0.385 : tucked ? 0.045 : 0.02) + 0.003],
        0.024, 0.008, top === 'polo' ? seam : shade(tone, 1.1));
      for (const y of top === 'polo' ? [0.47, 0.42] : [0.44, 0.35, 0.26, 0.17, 0.08]) {
        mesh(torso, 'detail', top === 'polo' ? shirt : WHITE, 0, y, z(y) + 0.008, 0.012, 0.012, 0.008);
      }
      if (top === 'shirt') {
        // 胸前口袋
        mesh(torso, 'box', shade(tone, 0.9), -0.085, 0.365, z(0.365, 0.085) + 0.002, 0.060, 0.062, 0.006);
        mesh(torso, 'box', seam, -0.085, 0.397, z(0.397, 0.085) + 0.004, 0.062, 0.006, 0.006);
      }
    }
    for (const side of [-1, 1]) {
      mesh(torso, 'box', collar, side * 0.046, 0.520, z(0.52, 0.046) + 0.012, 0.082, 0.038, 0.016)
        .rotation.set(-0.46, 0, side * 0.52);
    }
  } else if (top !== 'hoodie') {
    // 圓領：露一點脖子下面的皮膚，再加一圈領口
    mesh(torso, 'rounded', skin, 0, 0.520, 0.030, 0.118, 0.056, 0.110);
    mesh(torso, 'tube', seam, 0, 0.528, 0.022, 0.138, 0.016, 0.128).rotation.x = 0.30;
  }
  if (accessories.has('tie') || uniform) {
    mesh(torso, 'box', RED, 0, 0.494, z(0.494) + 0.006, 0.028, 0.028, 0.016).rotation.z = Math.PI / 4;
    strap(mesh, torso, [0, 0.486, z(0.486) + 0.008], [uniform ? -0.04 : 0, uniform ? 0.426 : 0.300, z(uniform ? 0.426 : 0.30) + 0.008],
      uniform ? 0.020 : 0.030, 0.012, RED);
  }
  if (uniform) {
    // 背心的 V 領邊和名牌
    for (const side of [-1, 1]) {
      strap(mesh, torso, [side * 0.088, 0.512, z(0.512, 0.088) + 0.003], [0, 0.300, z(0.30) + 0.004], 0.016, 0.008, shade(topColor, 1.5));
    }
    mesh(torso, 'box', '#d9c27a', 0.090, 0.385, z(0.385, 0.09) + 0.004, 0.052, 0.016, 0.006);
  }

  if (top === 'hoodie') {
    mesh(torso, 'orb', shade(topColor, 0.86), 0, 0.490, -0.085, 0.250, 0.170, 0.200);
    mesh(torso, 'rounded', skin, 0, 0.522, 0.034, 0.110, 0.050, 0.100);
    mesh(torso, 'tube', seam, 0, 0.526, 0.026, 0.150, 0.026, 0.136).rotation.x = 0.34;
    mesh(torso, 'rounded', shade(topColor, 0.86), 0, 0.110, z(0.11) - 0.012, 0.230, 0.100, 0.036);
    for (const side of [-1, 1]) {
      strap(mesh, torso, [side * 0.038, 0.505, z(0.505, 0.04) + 0.004], [side * 0.048, 0.390, z(0.39, 0.05) + 0.004], 0.007, 0.007, WHITE);
    }
  }
  if (open) {
    // 沒扣的外套：中間露出裡面那件
    const id = `${build}-${tucked}`;
    mesh(torso, panel(`inner-${id}`, rows, -0.056, 0.056, 0.005), inner, 0, 0, 0, 1, 1).userData.fabric = look.innerFabric && [look.innerFabric, 0.06];
    for (const side of [-1, 1]) mesh(torso, panel(`edge-${id}-${side}`, rows, side * 0.060 - 0.009, side * 0.060 + 0.009, 0.009), seam, 0, 0, 0, 1, 1);
    if (top === 'cardigan') {
      for (const y of [0.12, 0.19, 0.26, 0.33]) mesh(torso, 'detail', '#d0b597', 0.058, y, z(y, 0.058) + 0.010, 0.013, 0.013, 0.007);
    } else {
      // 背心：兩個大口袋
      for (const side of [-1, 1]) mesh(torso, 'box', shade(topColor, 0.86), side * 0.105, 0.10, z(0.10, 0.105) + 0.002, 0.070, 0.070, 0.008);
    }
  }
  if (top === 'jacket') {
    strap(mesh, torso, [0, 0.510, z(0.51) + 0.003], [0, -0.07, z(0) + 0.004], 0.010, 0.008, '#c7c5ba');
    mesh(torso, 'tube', seam, 0, 0.528, 0.012, 0.176, 0.044, 0.160);
    for (const side of [-1, 1]) {
      mesh(torso, 'box', seam, side * 0.100, 0.115, z(0.115, 0.1) + 0.002, 0.008, 0.075, 0.006).rotation.z = side * 0.30;
    }
    if (look.reflective) {
      // 工作外套的反光條
      mesh(torso, 'tube', '#d8dccf', 0, 0.300, lift, 0.356, 0.022, 0.232);
    }
  }
  if (accessories.has('apron')) {
    // 市場攤商的圍裙：胸前一片加一個大口袋，照每種體型貼著衣服
    const id = `${build}-${tucked}`;
    mesh(torso, drape(`apron-${id}`, rows, [-0.100, -0.04, 0.02, 0.08, 0.14, 0.20, 0.27, 0.34, 0.40, 0.44], (y) => (y > 0.24 ? 0.092 : 0.128), 0.022), '#7c2f38', 0, 0, 0, 1, 1, 1);
    mesh(torso, drape(`apron-pocket-${id}`, rows, [0.020, 0.06, 0.100], () => 0.075, 0.027), '#632630', 0, 0, 0, 1, 1, 1);
    for (const side of [-1, 1]) mesh(torso, drape(`apron-strap-${id}-${side}`, rows, [0.430, 0.46, 0.485, 0.505, 0.520, 0.534], () => 0.008, 0.014, (y) => side * (0.078 - 0.10 * Math.max(0, y - 0.43))), '#632630', 0, 0, 0, 1, 1, 1);
  }

  if (kind === 'guard' || kind === 'police' || kind === 'armored') {
    mesh(torso, 'box', '#b5a375', -0.095, 0.400, z(0.40, 0.095) + 0.003, 0.040, 0.028, 0.008);
    for (const side of [-1, 1]) mesh(torso, 'box', shade(topColor, 0.7), side * 0.150, 0.512, 0.004, 0.075, 0.010, 0.050);
  }
  if (look.print && !accessories.has('box')) decal(mesh, torso, PRINTS[look.print], 0, 0.330, surface(rows, 0.33, 0, true) - 0.004, 0.220, 0.110, Math.PI);
  if (look.chest) decal(mesh, torso, PRINTS[look.chest], 0.080, 0.400, z(0.40, 0.08) + 0.004, 0.070, 0.035);
  if (accessories.has('lanyard')) {
    for (const side of [-1, 1]) {
      strap(mesh, torso, [side * 0.062, 0.518, z(0.518, 0.062) + 0.006], [0, 0.300, z(0.30) + 0.010], 0.011, 0.007, '#953c50');
    }
    mesh(torso, 'box', '#e1e4dc', 0, 0.262, z(0.262) + 0.011, 0.058, 0.070, 0.008);
    mesh(torso, 'box', '#436d61', 0, 0.280, z(0.28) + 0.016, 0.044, 0.014, 0.003);
  }
  if (accessories.has('pearls')) {
    for (const i of [-2, -1, 0, 1, 2]) {
      const y = 0.470 + i * i * 0.008;
      mesh(torso, 'detail', WHITE, i * 0.020, y, z(y, i * 0.02) + 0.008, 0.018, 0.018, 0.014);
    }
  }
  if (accessories.has('fannypack')) {
    mesh(torso, 'rounded', '#594744', 0, 0.085, lift * 0.6, 0.345, 0.028, 0.236 + lift);
    mesh(torso, 'rounded', '#76524c', 0.050, 0.090, z(0.09, 0.05) + 0.012, 0.180, 0.080, 0.060);
    mesh(torso, 'box', '#b99679', 0.050, 0.108, z(0.108, 0.05) + 0.040, 0.118, 0.006, 0.004);
  }
  if (accessories.has('backpack') || accessories.has('box')) {
    const big = accessories.has('box');
    const back = surface(rows, 0.30, 0, true);
    if (big) {
      // 外送保溫箱：一看就知道是誰
      mesh(torso, 'box', look.gearColor ?? '#e2672c', 0, 0.330, back - 0.185, 0.400, 0.420, 0.330);
      mesh(torso, 'box', '#2f2d2e', 0, 0.545, back - 0.185, 0.404, 0.016, 0.334);
      if (look.print) decal(mesh, torso, PRINTS[look.print], 0, 0.330, back - 0.352, 0.330, 0.165, Math.PI);
    } else {
      mesh(torso, 'rounded', look.gearColor ?? '#595071', 0, 0.270, back - 0.075, 0.280, 0.330, 0.170);
      mesh(torso, 'rounded', shade(look.gearColor ?? '#595071', 1.2), 0, 0.200, back - 0.160, 0.200, 0.140, 0.050);
    }
    for (const side of [-1, 1]) {
      strap(mesh, torso, [side * 0.118, 0.520, -0.040], [side * 0.128, 0.500, z(0.50, 0.128) + 0.004], 0.032, 0.016, '#3f3a48');
      strap(mesh, torso, [side * 0.128, 0.500, z(0.50, 0.128) + 0.004], [side * 0.132, 0.220, z(0.22, 0.132) + 0.006], 0.028, 0.014, '#3f3a48');
    }
  } else if (accessories.has('bag')) {
    // 斜背包：背帶貼著身體從右肩繞到左腰，前後連成一圈
    mesh(torso, sash(`sash-${build}-${tucked}`, rows, 0.355, 1.5, 0.022, 0.011), '#664b44', 0, 0, 0, 1, 1, 1);
    mesh(torso, 'rounded', '#956f58', -0.205, 0.060, 0.010, 0.090, 0.170, 0.180).rotation.z = -0.10;
    mesh(torso, 'box', '#c9a27a', -0.253, 0.080, 0.010, 0.006, 0.030, 0.040);
  }
}

const FINGER = [[-0.080, 0, 0], [-0.078, 0.0060, 0.0060], [-0.060, 0.0088, 0.0092], [-0.034, 0.0094, 0.0100], [0.004, 0.0100, 0.0112], [0.012, 0, 0]];

function buildArm({ mesh }, torso, side, look) {
  const { top, topColor, skin, accessories } = look;
  const length = look.sleeves ?? (top === 'polo' || top === 'tshirt' ? 1 : top === 'tank' ? 0 : 2);
  const sleeve = look.sleeveColor ?? (top === 'vest_uniform' || top === 'vest' ? look.innerColor ?? WHITE : topColor);
  const fabric = look.sleeveFabric ?? (top === 'vest' ? look.innerFabric : look.fabric)
    ?? (top === 'hoodie' || top === 'cardigan' ? 'knit' : 'cloth');
  // 綁骨架時手臂是筆直垂下的，整條袖子才能做成一根沒有接縫的管子
  const upper = joint(torso, side * SHOULDER_X, SHOULDER_Y, 0);
  const lower = joint(torso, side * SHOULDER_X, SHOULDER_Y - UPPER_ARM, 0);
  const hand = joint(torso, side * SHOULDER_X, SHOULDER_Y - ARM, 0);
  const tube = (name, color, band) => {
    const part = mesh(upper, shape('arm-' + name, 8, () => armRows[name]), color, 0, 0, 0, 1, 1, 1);
    part.userData.blend = [lower, -UPPER_ARM + 0.045, -UPPER_ARM - 0.045];
    if (band) part.userData.fabric = [fabric, 0.125, ...band];
    part.userData.top = top3;
    return part;
  };
  // 袖子裡面墊一顆小的，手舉高時才不會扁掉；脖子到肩膀再補一段斜的，肩線才順
  const top3 = [torso, -0.10, 0.0, 0.85];
  const pad = shape('pad', 8, () => [[-0.5, 0, 0], [-0.32, 0.38, 0.38], [0, 0.5, 0.5], [0.32, 0.38, 0.38], [0.5, 0, 0]]);
  const inside = mesh(upper, pad, length ? sleeve : skin, -side * 0.008, -0.030, 0, 0.098, 0.098, 0.104);
  inside.userData.top = [torso, -0.08, 0.03, 0.5];
  if (length) inside.userData.fabric = [fabric, 0.125, 0.84, 1];
  const slope = mesh(torso, pad, topColor, side * 0.112, 0.492, -0.004, 0.196, 0.078, 0.140);
  slope.rotation.z = -side * 0.24;
  slope.userData.fabric = [look.fabric ?? (top === 'hoodie' || top === 'cardigan' ? 'knit' : 'cloth'), 0.25, 0.87, 0.98];
  if (length === 2) {
    tube('long', sleeve, [0, 1]);
    mesh(lower, 'tube', shade(look.trim ?? sleeve, top === 'vest_uniform' ? 0.86 : 0.74), 0, -LOWER_ARM + 0.018, 0, 0.074, 0.030, 0.080);
  } else {
    tube('bare', skin);
    tube(length ? 'short' : 'cap', sleeve, [0.62, 1]);
    if (length) mesh(upper, 'tube', shade(look.trim ?? sleeve, 0.78), 0, -0.160, 0, 0.114, 0.014, 0.120);
  }
  if (accessories.has('sleevelets')) {
    // 袖套：騎車、顧攤都會戴
    mesh(lower, 'taper', look.gearColor ?? '#3a4f78', 0, -0.130, 0, 0.082, 0.220, 0.088).userData.fabric = ['floralB', 0.06];
  }
  if (side === -1 && accessories.has('watch')) addWatch(mesh, lower);
  // 手掌、拇指、四根手指。食指自己一組骨頭，另外三根一組；每組兩節，握拳、張開、指人都靠這幾根（person.js 的 _applyHand）
  mesh(hand, 'orb', skin, 0, -0.040, 0.002, 0.070, 0.096, 0.038);
  const thumb = joint(hand, -side * 0.028, -0.026, 0.002);
  mesh(thumb, 'orb', skin, -side * 0.009, -0.024, 0, 0.024, 0.066, 0.025).rotation.z = -side * 0.36;
  const finger = (x, at, size) => {
    const base = joint(hand, at, -0.076, 0.002);
    const tip = joint(base, 0, -0.034, 0);
    base.userData.blend = [tip, -0.024, -0.042];
    for (const [i, dx] of x.entries()) {
      const part = mesh(base, shape('finger', 5, () => FINGER), skin, dx, 0.002, 0, size[i], size[i], 1);
      part.rotation.z = dx * 2.6;
    }
    return { base, tip };
  };
  const index = finger([0], -side * 0.025, [1]);
  const rest = finger([-side * 0.017, 0, side * 0.016], side * 0.009, [1.06, 1, 0.84]);
  return { upper, lower, hand, thumb, index, rest };
}

function addWatch(mesh, wrist) {
  mesh(wrist, 'tube', '#b59043', 0, -0.224, 0, 0.074, 0.022, 0.078);
  mesh(wrist, 'rounded', '#d4b266', 0, -0.224, 0.036, 0.040, 0.038, 0.015);
  mesh(wrist, 'box', '#53504c', 0, -0.224, 0.044, 0.026, 0.024, 0.003);
}

function buildLeg(mesh, hips, side, look) {
  const leg = joint(hips, side * 0.089);
  const knee = joint(leg, 0, -THIGH);
  const ankle = joint(knee, 0, -SHIN);
  const { bottomColor, skin } = look;
  const shoes = look.shoes ?? 'leather';
  const tube = (name, color, band) => {
    const part = mesh(leg, shape('leg-' + name, 8, () => legRows[name]), color, 0, 0, 0, 1, 1, 1);
    part.userData.blend = [knee, -THIGH + 0.055, -THIGH - 0.055];
    if (band) part.userData.fabric = [band, 0.125];
    return part;
  };
  if (look.pants === 'shorts') {
    tube('bare', skin);
    tube(isTucked(look) ? 'shorts' : 'shorts-in', bottomColor, 'cloth');
    mesh(leg, 'tube', shade(bottomColor, 0.8), 0, -0.340, 0, 0.170, 0.014, 0.182);
  } else {
    tube(isTucked(look) ? 'pants' : 'pants-in', bottomColor, look.pants ?? 'slacks');
  }
  const bare = shoes === 'slipper';
  const upper = bare ? skin : look.shoeColor ?? { sneaker: '#e6e4da', boot: '#d6b33c', flat: '#3b2f36' }[shoes] ?? '#3a3538';
  if (bare || look.pants === 'shorts') mesh(ankle, 'tube', skin, 0, 0.010, 0, 0.074, 0.110, 0.080);
  mesh(ankle, shoeShape, upper, 0, bare ? -0.056 : -0.049, 0.043, bare ? 0.100 : 0.116, bare ? 0.060 : 0.078, 0.221);
  mesh(ankle, shoeShape, shoes === 'sneaker' || bare ? '#f1efe6' : shoes === 'boot' ? '#8f7a2c' : SOLE,
    0, -0.091, 0.045, 0.122, 0.022, 0.230);
  if (bare) {
    // 藍白拖
    mesh(ankle, 'rounded', '#2f62b0', 0, -0.040, 0.082, 0.118, 0.040, 0.056);
  } else if (shoes === 'sneaker') {
    mesh(ankle, 'box', look.accent ?? '#657985', side * 0.054, -0.052, 0.050, 0.010, 0.020, 0.120);
    mesh(ankle, 'box', '#fbfaf5', 0, -0.020, 0.090, 0.050, 0.010, 0.080).rotation.x = 0.42;
  } else if (shoes === 'boot') {
    mesh(ankle, 'tube', upper, 0, 0.090, 0, 0.128, 0.240, 0.138);
  }
  return { leg, knee, ankle };
}

function addCarryProps(mesh, arms, look) {
  const { accessories } = look;
  if (accessories.has('tote')) {
    const tote = joint(arms[0].hand, 0, -0.092, 0.01);
    mesh(tote, 'rounded', '#bdab90', -0.015, -0.196, 0, 0.194, 0.226, 0.096);
    for (const x of [-0.077, 0.049]) {
      strap(mesh, tote, [0, 0.011, 0.013], [x, -0.119, 0.034], 0.013, 0.010, '#89735c');
    }
    mesh(tote, 'box', '#a0836a', -0.016, -0.196, 0.052, 0.110, 0.054, 0.006);
  }
  if (accessories.has('files')) {
    const files = joint(arms[0].hand, -0.057, 0.053, 0.026);
    files.rotation.set(0.13, -0.15, -0.32);
    for (const [i, cover] of ['#667d83', '#aa7755', '#b9a46f'].entries()) {
      const z = i * 0.022 - 0.015;
      mesh(files, 'box', cover, i * 0.007, 0, z, 0.215, 0.277, 0.020);
      mesh(files, 'box', '#e5ddc9', i * 0.007 - 0.005, 0.007, z + 0.011, 0.196, 0.251, 0.006);
    }
  }
}

export function buildModel(parts, visual, look, faceAtlas, feature) {
  const { mesh } = parts;
  const hips = joint(visual, 0, HIP_Y);
  const torso = joint(hips);
  torso.rotation.x = look.lean;
  // 胸椎：上半身的衣服照高度混這兩根骨頭，腰以下跟 torso、胸口以上跟 chest，所以能扭腰、挺胸、駝背。
  // 座標跟 torso 一樣（轉動的中心在 person.js 補回來），手的位置沿用同一套數字
  const chest = joint(torso);
  torso.userData.blend = [chest, 0.10, 0.36];
  mesh(hips, pelvis, look.bottomColor, 0, 0, 0, 1, 1, 1);
  addClothes(mesh, torso, look);
  const head = joint(chest, 0, HEAD_Y, 0.012);
  // 頭比真人大一點，表情遠遠就看得到
  head.scale.set(HEAD_SCALE * look.width ** -0.68, HEAD_SCALE, HEAD_SCALE);
  head.rotation.x = -look.lean * 0.62;
  const face = addHead(mesh, head, look, faceAtlas, feature);
  const arms = [-1, 1].map(side => buildArm(parts, chest, side, look));
  const legs = [-1, 1].map(side => buildLeg(mesh, hips, side, look));
  addCarryProps(mesh, arms, look);

  const phone = joint(arms[1].hand, -0.021, 0.038, 0.024);
  mesh(phone, 'rounded', '#2d2a32', 0, 0, 0, 0.069, 0.127, 0.016);
  mesh(phone, 'box', '#73949d', 0, 0.001, -0.009, 0.057, 0.110, 0.004);
  mesh(phone, 'detail', '#747886', 0.018, 0.044, 0.009, 0.016, 0.016, 0.006);
  phone.visible = false;

  return { hips, torso, chest, head, ...face, arms, legs, phone };
}

export function buildActionProps({ mesh, mergeRigid }, { arms, phone }, look) {
  const hand = arms[1].hand;
  const watch = look.accessories.has('watch') ? null : joint(arms[0].lower);
  if (watch) addWatch(mesh, watch);

  const pen = joint(hand, -0.020, -0.021, 0.031);
  pen.rotation.x = -0.37;
  mesh(pen, 'tube', '#23566e', 0, -0.039, 0, 0.016, 0.119, 0.016);
  mesh(pen, 'taper', '#202939', 0, -0.106, 0, 0.016, 0.021, 0.016);

  const snack = joint(hand, -0.025, -0.031, 0.046);
  mesh(snack, 'rounded', '#dda052', 0, 0, 0, 0.066, 0.051, 0.036);
  mesh(snack, 'rounded', '#f1dba1', 0, -0.003, 0.007, 0.067, 0.012, 0.035);

  const key = joint(hand, -0.038, -0.054, 0.033);
  key.rotation.z = 0.32;
  mesh(key, 'rounded', '#315f70', 0, 0.011, 0, 0.046, 0.051, 0.021);
  mesh(key, 'box', '#b3b9b4', 0, -0.032, 0, 0.015, 0.047, 0.010);
  mesh(key, 'box', '#aeb1ac', 0.009, -0.048, 0, 0.016, 0.011, 0.010);

  const cup = joint(hand, -0.050, 0.025, 0.032);
  mesh(cup, 'taper', '#f3e7d3', 0, 0, 0, 0.091, 0.107, 0.091);
  mesh(cup, 'taper', '#a56b42', 0, 0.005, 0, 0.086, 0.050, 0.086);
  mesh(cup, 'tube', '#454349', 0, 0.056, 0, 0.097, 0.016, 0.097);

  const recordingScreen = joint(phone, 0, 0, -0.012);
  mesh(recordingScreen, 'box', '#284e5c', 0, 0, 0, 0.056, 0.107, 0.002);
  mesh(recordingScreen, 'box', '#91c7c9', 0, 0.012, -0.002, 0.047, 0.055, 0.002);
  mesh(recordingScreen, 'orb', '#ee6657', 0, -0.033, -0.003, 0.019, 0.019, 0.003);

  const salute = joint(hand, 0, -0.099, 0.009);
  mesh(salute, 'rounded', look.skin, -0.011, -0.020, 0, 0.019, 0.054, 0.020);
  mesh(salute, 'rounded', look.skin, 0.010, -0.016, 0, 0.018, 0.047, 0.019);

  // 號碼牌：捏在左手
  const ticket = joint(arms[0].hand, 0.010, -0.075, 0.040);
  ticket.rotation.set(-0.9, 0.2, 0);
  mesh(ticket, 'box', '#f6f3ea', 0, 0.030, 0, 0.058, 0.086, 0.002);
  mesh(ticket, 'box', '#c9242b', 0, 0.064, 0.0015, 0.058, 0.016, 0.001);
  mesh(ticket, 'box', '#33343a', 0, 0.034, 0.0015, 0.034, 0.018, 0.001);

  // ---- 手上拿的東西（person.carry() 開關）。hang 開頭的會一直垂直往下掛，不跟著手轉 ----
  const left = arms[0].hand;
  // 存摺，後面夾一張憑條
  const docs = joint(left, 0.016, -0.066, 0.040);
  docs.rotation.set(0.35, -0.5, 0.2);
  mesh(docs, 'box', '#efe9d6', 0, 0.045, 0, 0.100, 0.140, 0.012);
  decal(mesh, docs, DOCS.cover, 0, 0.045, 0.0066, 0.100, 0.140);
  mesh(docs, 'box', '#fcfbf7', 0.014, 0.066, -0.008, 0.112, 0.170, 0.002);
  // 公文袋
  const envelope = joint(left, 0.016, -0.066, 0.040);
  envelope.rotation.set(0.35, -0.5, 0.2);
  mesh(envelope, 'box', '#c9a66f', 0, 0.075, 0, 0.200, 0.270, 0.012);
  mesh(envelope, 'box', '#b8935c', 0, 0.180, 0.007, 0.200, 0.060, 0.002);
  decal(mesh, envelope, DOCS.kraft, 0.050, 0.060, 0.0066, 0.050, 0.070);
  // 長柄雨傘：勾在左手腕
  const umbrella = joint(left, 0, -0.030, 0);
  mesh(umbrella, 'taper', look.gearColor ?? '#2f5d8a', 0, -0.360, 0, 0.056, 0.480, 0.056).rotation.x = Math.PI;
  mesh(umbrella, 'tube', '#2a2a2e', 0, -0.085, 0, 0.014, 0.110, 0.014);
  mesh(umbrella, 'rounded', '#6b4a2f', 0.022, -0.020, 0, 0.060, 0.034, 0.020);
  // 環保袋：提在左手
  const bag = joint(left, 0, -0.070, 0);
  mesh(bag, 'rounded', '#3f8f5f', 0, -0.240, 0, 0.290, 0.300, 0.110);
  mesh(bag, 'box', '#f1ede2', 0, -0.230, 0.056, 0.130, 0.090, 0.004);
  for (const x of [-0.07, 0.07]) strap(mesh, bag, [0, 0, 0], [x, -0.105, 0.03], 0.014, 0.008, '#e9e2cf');
  // 零錢袋（很重）、手搖飲提袋：右手
  const sack = joint(hand, 0, -0.075, 0);
  mesh(sack, 'orb', '#bc9d70', 0, -0.115, 0, 0.170, 0.150, 0.130);
  mesh(sack, 'taper', '#bc9d70', 0, -0.030, 0, 0.060, 0.060, 0.060);
  mesh(sack, 'tube', '#664c35', 0, -0.045, 0, 0.050, 0.012, 0.050);
  const drink = joint(hand, 0, -0.075, 0);
  mesh(drink, 'taper', '#f6f1e6', 0, -0.180, 0, 0.084, 0.140, 0.084).rotation.x = Math.PI;
  mesh(drink, 'taper', '#a56b42', 0, -0.200, 0, 0.078, 0.090, 0.078).rotation.x = Math.PI;
  mesh(drink, 'tube', '#e0575c', 0.012, -0.080, 0, 0.010, 0.090, 0.010);
  for (const x of [-0.045, 0.045]) strap(mesh, drink, [0, 0, 0], [x, -0.110, 0], 0.010, 0.004, '#f2f2f2');
  const carry = { docs, envelope, umbrella, bag, sack, drink };

  for (const prop of [watch, pen, snack, key, cup, recordingScreen, salute, ticket, ...Object.values(carry)]) {
    if (!prop) continue;
    mergeRigid(prop);
    prop.visible = false;
  }
  return { watch, pen, snack, key, cup, recordingScreen, salute, ticket, carry };
}
