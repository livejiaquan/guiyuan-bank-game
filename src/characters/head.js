import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const SIDES = 16;
const TAU = 2 * Math.PI;
const PROFILE = [
  [-0.122, 0, 0, 0.023], [-0.113, 0.042, 0.041, 0.026],
  [-0.087, 0.065, 0.064, 0.013], [-0.046, 0.080, 0.080, 0.004],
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

function ringMesh(points, sides) {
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
  const indexed = mergeVertices(geometry);
  indexed.computeVertexNormals();
  geometry.dispose();
  return indexed;
}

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

function hairShell(style) {
  const points = [];
  // The front hairline ends high and the shell wraps down towards the nape.
  for (const step of [1, 0.77, 0.52, 0.26, 0]) {
    for (let i = 0; i < SIDES; i++) {
      const a = i * TAU / SIDES;
      const front = Math.cos(a);
      let edge = 1.74 - 0.53 * front;
      if (style === 'short') edge += 0.13 * Math.sin(a * 2) * Math.max(0, front);
      if (style === 'long') edge += 0.36 * (1 - Math.max(0, front));
      if (style === 'flat') edge = 1.62 - 0.38 * front;
      if (style === 'helmet') edge = 1.78 - 0.57 * front;
      const theta = step * edge;
      const frontDepth = front > 0 ? front ** 0.67 : front;
      const helmet = style === 'helmet';
      points.push([
        (helmet ? 0.104 : 0.095) * Math.sin(a) * Math.sin(theta),
        0.025 + (helmet ? 0.120 : 0.109) * Math.cos(theta),
        -0.004 + (helmet ? 0.102 : 0.096) * frontDepth * Math.sin(theta),
      ]);
    }
  }
  return ringMesh(points, SIDES);
}

const hairGeometry = Object.fromEntries(['short', 'long', 'flat', 'helmet'].map(name => [name, hairShell(name)]));

function addHair(mesh, pivot, look) {
  const { hair, hairColor, accessories, kind } = look;
  if (hair === 'helmet' || accessories.has('helmet')) {
    const color = look.topColor === '#6d8596' ? '#657682' : '#a69864';
    mesh(pivot, hairGeometry.helmet, color, 0, 0, 0, 1, 1, 1);
    mesh(pivot, 'rounded', '#4c5054', 0, 0.064, 0.070, 0.179, 0.027, 0.086);
    for (const side of [-1, 1]) {
      mesh(pivot, 'box', '#42464a', side * 0.081, -0.047, 0.025, 0.012, 0.099, 0.011)
        .rotation.set(-0.41, 0, side * -0.20);
    }
    return;
  }
  if (hair === 'bald') {
    mesh(pivot, 'orb', hairColor, 0, 0.017, -0.046, 0.170, 0.102, 0.088);
    for (const side of [-1, 1]) {
      mesh(pivot, 'orb', hairColor, side * 0.075, 0.017, -0.021, 0.034, 0.091, 0.098);
    }
  } else {
    const shell = hair === 'long' ? 'long' : hair === 'flat' || hair === 'spiky' || hair === 'cap' ? 'flat' : 'short';
    mesh(pivot, hairGeometry[shell], hairColor, 0, 0, 0, 1, 1, 1);
    if (hair === 'perm') {
      for (const [y, rx, rz, count] of [[0.071, 0.078, 0.071, 10], [0.112, 0.050, 0.042, 6], [0.037, 0.081, 0.072, 6]]) {
        for (let i = 0; i < count; i++) {
          const a = y > 0.05 ? (i + 0.25) * TAU / count : 0.92 + i * (TAU - 1.84) / (count - 1);
          const size = 0.051 + 0.006 * Math.sin(i * 4 + y * 19);
          mesh(pivot, 'detail', hairColor, rx * Math.sin(a), y + 0.006 * Math.sin(i * 3),
            -0.005 + rz * Math.cos(a), size, size * 1.1, size);
        }
      }
    } else if (hair === 'bun' || hair === 'ponytail') {
      const tail = hair === 'ponytail';
      mesh(pivot, 'detail', '#584843', 0, 0.004, -0.093, 0.039, 0.039, 0.032);
      mesh(pivot, 'orb', hairColor, 0.005, tail ? -0.058 : 0.001, tail ? -0.100 : -0.113,
        tail ? 0.061 : 0.078, tail ? 0.143 : 0.066, tail ? 0.057 : 0.058).rotation.x = -0.19;
    } else if (hair === 'short') {
      mesh(pivot, 'orb', hairColor, -0.025, 0.095, 0.050, 0.107, 0.056, 0.086)
        .rotation.z = kind === 'boss' ? 0.40 : 0.24;
    }
  }
  if (hair === 'cap' || accessories.has('cap')) {
    const color = look.plainCapColor ?? (kind === 'guard' ? '#253654' : '#825445');
    mesh(pivot, 'rounded', color, 0, 0.098, -0.001, 0.183, 0.078, 0.179);
    mesh(pivot, 'rounded', color, 0, 0.067, 0.088, 0.180, 0.017, 0.098);
    if (!look.plainCapColor) {
      mesh(pivot, 'detail', '#b5a375', 0, 0.105, 0.087, 0.023, 0.020, 0.009);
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

export function addHead(mesh, pivot, look, atlas) {
  const { skin, accessories, kind } = look;
  mesh(pivot, head, skin, 0, 0, 0, 1, 1, 1);
  for (const side of [-1, 1]) {
    mesh(pivot, 'orb', skin, side * 0.086, -0.019, -0.006, 0.029, 0.052, 0.033)
      .rotation.z = -side * 0.13;
  }
  addHair(mesh, pivot, look);
  const face = atlas.expressions.get(look.expression) ?? atlas.expressions.get('neutral');
  const eyes = mesh(pivot, face.eyes, atlas.material, 0, 0, 0, 1, 1, 1);
  const mouth = mesh(pivot, face.mouth, atlas.material, 0, 0, 0, 1, 1, 1);
  eyes.castShadow = mouth.castShadow = false;
  mesh(pivot, 'orb', skin, 0, -0.020, 0.084, 0.035, 0.051, 0.039).rotation.x = -0.18;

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
  return { eyes, mouth };
}
