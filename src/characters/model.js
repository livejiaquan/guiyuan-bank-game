import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { addHead } from './head.js';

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
  rounded: rings(8, [
    [-0.5, 0, 0], [-0.5, 0.41, 0.41], [-0.36, 0.54, 0.54],
    [0.36, 0.54, 0.54], [0.5, 0.41, 0.41], [0.5, 0, 0],
  ]),
  orb: indexedSolid(new THREE.SphereGeometry(0.5, 8, 5)),
  detail: detailShape(),
  tube: rings(8, [[-0.5, 0, 0], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0, 0]]),
  taper: rings(8, [[-0.5, 0, 0], [-0.5, 0.34, 0.34], [0.5, 0.5, 0.5], [0.5, 0, 0]]),
  star: new THREE.ShapeGeometry(star),
};

const bodyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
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
  // Untextured parts only need position and normal. Keep the original indices where present.
  baked.deleteAttribute('uv');
  const count = baked.attributes.position.count;
  if (!baked.index) {
    const indices = new Uint16Array(count);
    for (let i = 0; i < count; i++) indices[i] = i;
    baked.setIndex(new THREE.BufferAttribute(indices, 1));
  }
  // Match the old material colors, which were stored by their sRGB hex value.
  vertexColor.setHex(vertexColor.set(color).getHex());
  const colors = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3);
  for (let i = 0; i < count; i++) colors.setXYZ(i, vertexColor.r, vertexColor.g, vertexColor.b);
  baked.setAttribute('color', colors);
  return baked;
}

export function makeParts() {
  const solids = new Map();
  const ownedGeometries = new Set();

  function mesh(parent, geo, color, x, y, z, w, h, d = 1) {
    const part = new THREE.Mesh(geometry[geo] ?? geo, color?.isMaterial ? color : bodyMaterial);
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
    mesh(parent, merged, bodyMaterial, 0, 0, 0, 1, 1);
  }

  function buildBody(visual, bounds) {
    visual.updateWorldMatrix(true, true);
    const bindInverse = visual.matrixWorld.clone().invert();
    const bones = new Map();
    const bakedParts = [];
    for (const [part, color] of solids) {
      const bone = part.parent;
      if (!bones.has(bone)) bones.set(bone, bones.size);
      const boneIndex = bones.get(bone);
      const baked = bakePart(part, color, bindInverse.clone().multiply(part.matrixWorld));
      const count = baked.attributes.position.count;
      const indices = new Uint8Array(count * 4);
      const weights = new Uint8Array(count * 4);
      // Each part follows a single joint, with no stretching across the joints.
      for (let i = 0; i < count * 4; i += 4) {
        indices[i] = boneIndex;
        weights[i] = 255;
      }
      baked.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
      baked.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
      bakedParts.push(baked);
      part.removeFromParent();
    }
    solids.clear();

    const merged = mergeGeometries(bakedParts);
    ownedGeometries.add(merged);
    const body = new PersonBody(merged, bodyMaterial);
    body.castShadow = true;
    // Leave space around the rest pose for limb travel and hip lift.
    body.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
    body.boundingSphere.radius += UPPER_ARM + LOWER_ARM + 0.12;
    body.bind(new THREE.Skeleton([...bones.keys()]), visual.matrixWorld);
    visual.add(body);
    return body;
  }

  function release() {
    for (const geo of ownedGeometries) geo.dispose();
    ownedGeometries.clear();
  }

  return { mesh, dynamicMesh, mergeRigid, buildBody, release };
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

// Rings run from bottom to top. The half-step puts a flat panel at the front.
function rings(sides, profile, angleOffset = Math.PI / sides) {
  const points = profile.flatMap(([y, rx, rz, z = 0]) =>
    Array.from({ length: sides }, (_, i) => {
      const angle = i * 2 * Math.PI / sides + angleOffset;
      return [rx * Math.sin(angle), y, z + rz * Math.cos(angle)];
    }));
  const indices = [];
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let i = 0; i < sides; i++) {
      const a = ring * sides + i;
      const b = ring * sides + (i + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  shape.setIndex(indices);
  return indexedSolid(shape);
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
const HEAD_Y = 0.692;

const torsoShapes = {
  regular: rings(10, [
    [0.021, 0, 0], [0.021, 0.163, 0.111], [0.079, 0.169, 0.119],
    [0.197, 0.150, 0.107], [0.337, 0.179, 0.123], [0.461, 0.187, 0.115],
    [0.494, 0.176, 0.101], [0.54, 0.066, 0.061, 0.012], [0.54, 0, 0],
  ]),
  belly: rings(10, [
    [0.021, 0, 0], [0.021, 0.169, 0.119, 0.011], [0.09, 0.176, 0.135, 0.029],
    [0.208, 0.183, 0.150, 0.043], [0.337, 0.178, 0.13, 0.026],
    [0.465, 0.176, 0.114], [0.494, 0.167, 0.102],
    [0.54, 0.063, 0.06, 0.006], [0.54, 0, 0],
  ]),
};
const pelvis = rings(8, [
  [-0.105, 0, 0], [-0.105, 0.139, 0.088], [-0.052, 0.160, 0.102],
  [0.027, 0.154, 0.101], [0.093, 0.143, 0.093], [0.093, 0, 0],
]);
const upperSleeve = rings(8, [
  [-0.5, 0, 0], [-0.5, 0.43, 0.43], [0.10, 0.51, 0.51],
  [0.34, 0.43, 0.43], [0.50, 0.27, 0.32], [0.50, 0, 0],
]);
const shoeShape = rings(8, [
  [-0.5, 0, 0], [-0.5, 0.52, 0.53], [-0.26, 0.54, 0.54],
  [0.19, 0.51, 0.51], [0.5, 0.38, 0.30, -0.15], [0.5, 0, 0],
]);
const strapShape = rings(4, [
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

function addClothes(mesh, torso, look) {
  const { skin, top, topColor, accessories, kind } = look;
  const formal = top === 'suit';
  const vest = top === 'vest_uniform';
  const collared = formal || vest || top === 'shirt' || top === 'polo';
  const belly = kind === 'uncle';
  const shirt = vest || formal ? WHITE : shade(topColor, 1.23);
  const seam = shade(topColor, 0.66);
  mesh(torso, belly ? torsoShapes.belly : torsoShapes.regular, topColor, 0, 0, 0, 1, 1, 1);
  mesh(torso, 'taper', skin, 0, 0.567, 0.008, 0.099, 0.155, 0.10);
  if (top !== 'polo') {
    mesh(torso, 'rounded', seam, 0, 0.042, 0, 0.306, 0.042, 0.212);
  }
  if (top === 'polo' || kind === 'guard') {
    const z = belly ? 0.162 : 0.115;
    mesh(torso, 'rounded', '#423632', 0, 0.043, belly ? 0.021 : 0, 0.324, 0.033, belly ? 0.275 : 0.233);
    mesh(torso, 'box', '#9b9481', 0, 0.043, z, 0.041, 0.025, 0.014);
  }

  if (collared) {
    if (formal || vest) {
      mesh(torso, 'box', WHITE, 0, 0.453, 0.111, 0.122, 0.130, 0.014).rotation.x = -0.27;
      if (formal) {
        for (const side of [-1, 1]) {
          strap(mesh, torso, [side * 0.095, 0.503, 0.090], [side * 0.028, 0.350, 0.125],
            0.046, 0.014, shade(topColor, 1.34));
        }
      }
    } else {
      strap(mesh, torso, [0, 0.505, 0.088], [0, 0.389, belly ? 0.146 : 0.120], 0.020, 0.012, seam);
      mesh(torso, 'detail', shirt, 0, 0.407, belly ? 0.145 : 0.122, 0.012, 0.012, 0.008);
    }
    for (const side of [-1, 1]) {
      mesh(torso, 'box', shirt, side * 0.043, 0.510, 0.094, 0.077, 0.035, 0.019)
        .rotation.set(-0.46, 0, side * 0.53);
    }
  }
  if (accessories.has('tie') || vest) {
    mesh(torso, 'box', RED, 0, 0.494, 0.109, 0.026, 0.026, 0.016).rotation.z = Math.PI / 4;
    strap(mesh, torso, [0, 0.486, 0.118], [vest ? -0.04 : 0, vest ? 0.426 : 0.322, 0.129],
      vest ? 0.018 : 0.025, 0.013, RED);
  }

  if (top === 'hoodie') {
    mesh(torso, 'orb', seam, 0, 0.477, -0.079, 0.219, 0.151, 0.188);
    mesh(torso, 'rounded', shade(topColor, 0.83), 0, 0.164, 0.101, 0.225, 0.081, 0.032);
    for (const side of [-1, 1]) {
      strap(mesh, torso, [side * 0.037, 0.513, 0.082], [side * 0.050, 0.398, 0.119], 0.005, 0.006, WHITE);
    }
  }
  if (top === 'cardigan') {
    mesh(torso, 'rounded', kind === 'grandma' ? '#e3c2ae' : WHITE, 0, 0.321, 0.102, 0.111, 0.32, 0.050);
    for (const side of [-1, 1]) {
      strap(mesh, torso, [side * 0.054, 0.49, 0.104], [side * 0.052, 0.124, 0.124], 0.016, 0.012, seam);
    }
    for (const y of [0.172, 0.228, 0.284, 0.340]) {
      mesh(torso, 'detail', '#d0b597', 0.052, y, 0.132, 0.012, 0.012, 0.007);
    }
    if (kind === 'grandma') {
      for (const [i, y] of [0.222, 0.266, 0.308, 0.352, 0.389, 0.426].entries()) {
        const x = i % 2 ? -0.022 : 0.016;
        mesh(torso, 'star', i % 3 ? '#a85870' : '#886486', x, y, 0.131, 0.028, 0.028).rotation.z = i;
        mesh(torso, 'detail', '#d7aa60', x, y, 0.133, 0.008, 0.008, 0.006);
      }
    }
  }
  if (top === 'jacket') {
    for (const side of [-1, 1]) {
      strap(mesh, torso, [side * 0.118, 0.469, 0.101], [side * 0.172, 0.414, 0.083],
        0.037, 0.009, kind === 'delivery' ? '#53565b' : seam);
    }
    for (const [y, z, nextY, nextZ] of [[0.06, 0.111, 0.20, 0.106], [0.20, 0.106, 0.34, 0.122],
      [0.34, 0.122, 0.46, 0.114], [0.46, 0.114, 0.513, 0.084]]) {
      strap(mesh, torso, [0, y, z], [0, nextY, nextZ], 0.009, 0.009, seam);
    }
    mesh(torso, 'box', '#c7c5ba', 0, 0.454, 0.121, 0.012, 0.020, 0.009);
  }

  if (kind === 'guard') {
    mesh(torso, 'box', '#b5a375', -0.115, 0.392, 0.114, 0.036, 0.025, 0.012);
  }
  if (accessories.has('lanyard')) {
    for (const side of [-1, 1]) {
      strap(mesh, torso, [side * 0.061, 0.51, 0.098], [0, 0.324, 0.143], 0.011, 0.009, '#953c50');
    }
    mesh(torso, 'box', '#e1e4dc', 0, 0.288, 0.144, 0.057, 0.064, 0.012);
    mesh(torso, 'box', '#436d61', 0, 0.305, 0.151, 0.043, 0.012, 0.003);
  }
  if (accessories.has('pearls')) {
    for (const i of [-2, -1, 0, 1, 2]) {
      mesh(torso, 'detail', WHITE, i * 0.018, 0.449 + i * i * 0.006, 0.125, 0.017, 0.017, 0.014);
    }
  }
  if (accessories.has('fannypack')) {
    mesh(torso, 'rounded', '#594744', 0, 0.097, belly ? 0.03 : 0, 0.356, 0.028, belly ? 0.287 : 0.237);
    mesh(torso, 'rounded', '#76524c', 0.053, 0.103, belly ? 0.177 : 0.121, 0.173, 0.076, 0.056);
    mesh(torso, 'box', '#b99679', 0.053, 0.117, belly ? 0.204 : 0.148, 0.113, 0.006, 0.004);
  }
  if (accessories.has('backpack') || (kind === 'student' && accessories.has('bag'))) {
    mesh(torso, 'rounded', '#595071', 0, 0.266, -0.158, 0.272, 0.315, 0.179);
    mesh(torso, 'rounded', '#6c607f', 0, 0.203, -0.253, 0.198, 0.133, 0.046);
    for (const side of [-1, 1]) {
      strap(mesh, torso, [side * 0.118, 0.515, -0.038], [side * 0.131, 0.493, 0.073], 0.031, 0.019, '#514760');
      strap(mesh, torso, [side * 0.131, 0.493, 0.073], [side * 0.131, 0.221, 0.117], 0.028, 0.017, '#514760');
    }
  } else if (accessories.has('bag')) {
    const z = belly ? 0.191 : 0.137;
    strap(mesh, torso, [0.129, 0.515, 0.078], [0, 0.327, z], 0.022, 0.012, '#664b44');
    strap(mesh, torso, [0, 0.327, z], [-0.164, 0.108, z - 0.037], 0.022, 0.012, '#664b44');
    strap(mesh, torso, [0.129, 0.515, 0.078], [0.130, 0.504, -0.093], 0.022, 0.014, '#664b44');
    strap(mesh, torso, [0.130, 0.504, -0.093], [-0.164, 0.108, -0.106], 0.022, 0.012, '#664b44');
    mesh(torso, 'rounded', '#956f58', -0.163, 0.085, z - 0.011, 0.156, 0.170, 0.089)
      .rotation.z = -0.12;
    mesh(torso, 'box', '#c9a27a', -0.162, 0.091, z + 0.038, 0.035, 0.020, 0.009);
  }
}

function buildArm({ mesh, dynamicMesh }, torso, side, look) {
  const { top, topColor, skin, accessories, kind } = look;
  const short = top === 'polo' || top === 'tshirt' || kind === 'auntie';
  const sleeve = top === 'vest_uniform' ? WHITE : topColor;
  const upper = joint(torso, side * SHOULDER_X, SHOULDER_Y, 0);
  if (short) {
    mesh(upper, upperSleeve, sleeve, 0, -0.084, 0, 0.119, 0.195, 0.126);
    mesh(upper, 'taper', skin, 0, -0.230, 0, 0.086, 0.136, 0.093);
    mesh(upper, 'tube', shade(sleeve, 0.77), 0, -0.175, 0, 0.103, 0.016, 0.109);
  } else {
    mesh(upper, upperSleeve, sleeve, 0, -0.081, 0, 0.116, 0.215, 0.125);
    mesh(upper, 'taper', sleeve, 0, -0.199, 0, 0.101, 0.198, 0.110);
  }
  const lower = joint(torso);
  mesh(lower, 'orb', short ? skin : sleeve, 0, -0.009, 0, 0.075, 0.088, 0.077);
  mesh(lower, 'taper', short ? skin : sleeve, 0, -0.115, 0, 0.084, 0.263, 0.087);
  if (!short) {
    mesh(lower, 'tube', shade(sleeve, top === 'vest_uniform' ? 0.88 : 0.74),
      0, -0.231, 0, 0.061, 0.032, 0.063);
  }
  if (side === -1 && accessories.has('watch')) addWatch(mesh, lower);
  const hand = joint(torso);
  mesh(hand, 'orb', skin, 0, -0.047, 0.004, 0.073, 0.133, 0.052);
  const thumb = joint(hand, -side * 0.027, -0.023, 0.022);
  mesh(thumb, 'orb', skin, 0, 0, 0, 0.029, 0.056, 0.028).rotation.z = side * 0.28;
  const finger = side === 1
    ? dynamicMesh(hand, 'detail', skin, -0.017, -0.072, 0.035, 0.023, 0.076, 0.023)
    : null;
  if (finger) finger.visible = false;
  return { upper, lower, hand, thumb, finger };
}

function addWatch(mesh, wrist) {
  mesh(wrist, 'tube', '#b59043', 0, -0.228, 0, 0.069, 0.022, 0.066);
  mesh(wrist, 'rounded', '#d4b266', 0, -0.227, 0.033, 0.038, 0.036, 0.015);
  mesh(wrist, 'box', '#53504c', 0, -0.227, 0.041, 0.024, 0.022, 0.003);
}

function buildLeg(mesh, hips, side, look) {
  const leg = joint(hips, side * 0.089);
  const knee = joint(leg, 0, -THIGH);
  const ankle = joint(knee, 0, -SHIN);
  const running = look.kind === 'rusher';
  const sandals = look.kind === 'uncle';
  const shoe = running ? '#e3e3d8' : look.kind === 'guard' ? '#242c38' : '#3a3538';
  mesh(leg, 'taper', look.bottomColor, 0, -0.183, 0, 0.171, 0.445, 0.190);
  mesh(knee, 'orb', look.bottomColor, 0, -0.003, 0, 0.113, 0.102, 0.129);
  mesh(knee, 'taper', look.bottomColor, 0, sandals ? -0.156 : -0.174, 0,
    0.126, sandals ? 0.330 : 0.373, 0.138);
  mesh(knee, 'tube', shade(look.bottomColor, 0.81), 0, sandals ? -0.313 : -0.358, 0, 0.094, 0.027, 0.102);
  mesh(ankle, shoeShape, sandals ? look.skin : shoe, 0, -0.049, 0.043, 0.116, 0.078, 0.221);
  mesh(ankle, shoeShape, running ? '#babdb9' : SOLE, 0, -0.091, 0.045, 0.119, 0.022, 0.225);
  if (sandals) {
    mesh(ankle, 'rounded', '#65524a', 0, -0.031, 0.082, 0.114, 0.049, 0.065);
    mesh(ankle, 'tube', look.skin, 0, 0.014, 0, 0.081, 0.096, 0.084);
  }
  if (running) {
    mesh(ankle, 'box', '#657985', side * 0.052, -0.054, 0.050, 0.013, 0.019, 0.114);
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

export function buildModel(parts, visual, look, faceAtlas) {
  const { mesh } = parts;
  const hips = joint(visual, 0, HIP_Y);
  const torso = joint(hips);
  torso.rotation.x = look.lean;
  mesh(hips, pelvis, look.bottomColor, 0, 0, 0, 1, 1, 1);
  addClothes(mesh, torso, look);
  const head = joint(torso, 0, HEAD_Y, 0.012);
  head.scale.x = look.width ** -0.68;
  head.rotation.x = -look.lean * 0.62;
  const face = addHead(mesh, head, look, faceAtlas);
  const arms = [-1, 1].map(side => buildArm(parts, torso, side, look));
  const legs = [-1, 1].map(side => buildLeg(mesh, hips, side, look));
  addCarryProps(mesh, arms, look);

  const phone = joint(arms[1].hand, -0.021, 0.038, 0.024);
  mesh(phone, 'rounded', '#2d2a32', 0, 0, 0, 0.069, 0.127, 0.016);
  mesh(phone, 'box', '#73949d', 0, 0.001, -0.009, 0.057, 0.110, 0.004);
  mesh(phone, 'detail', '#747886', 0.018, 0.044, 0.009, 0.016, 0.016, 0.006);
  phone.visible = false;

  return { hips, torso, head, ...face, arms, legs, phone };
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

  for (const prop of [watch, pen, snack, key, cup, recordingScreen, salute]) {
    if (!prop) continue;
    mergeRigid(prop);
    prop.visible = false;
  }
  return { watch, pen, snack, key, cup, recordingScreen, salute };
}
