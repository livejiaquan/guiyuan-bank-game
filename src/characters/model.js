import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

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

const corners = [];
for (let axis = 0; axis < 3; axis++) {
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        const corner = new THREE.Vector3(x * 0.35, y * 0.35, z * 0.35);
        corner.setComponent(axis, Math.sign(corner.getComponent(axis)) * 0.5);
        corners.push(corner);
      }
    }
  }
}

export const geometry = {
  box: new THREE.BoxGeometry(),
  rounded: new ConvexGeometry(corners),
  head: new RoundedBoxGeometry(1, 1, 1, 1, 0.17),
  orb: new THREE.SphereGeometry(0.5, 8, 4),
  detail: new THREE.SphereGeometry(0.5, 6, 3),
  dome: new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2),
  tube: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  taper: new THREE.CylinderGeometry(0.5, 0.36, 1, 6),
  spike: new THREE.ConeGeometry(0.5, 1, 5),
  plane: new THREE.PlaneGeometry(),
  star: new THREE.ShapeGeometry(star),
};

const materials = new Map();
const colorKey = new THREE.Color();
export function makeParts() {
  const owned = new Map();

  function mesh(parent, geo, color, x, y, z, w, h, d = 1) {
    let material = color;
    if (!color?.isMaterial) {
      const key = colorKey.set(color).getHex();
      let entry = owned.get(key);
      if (!entry) {
        entry = materials.get(key);
        if (!entry) {
          entry = {
            material: new THREE.MeshStandardMaterial({ color: key, roughness: 0.82 }),
            refs: 0,
          };
          materials.set(key, entry);
        }
        owned.set(key, entry);
        entry.refs++;
      }
      material = entry.material;
    }
    const part = new THREE.Mesh(geometry[geo] ?? geo, material);
    part.castShadow = true;
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    parent.add(part);
    return part;
  }

  function release() {
    for (const [key, entry] of owned) {
      if (--entry.refs === 0) {
        entry.material.dispose();
        materials.delete(key);
      }
    }
    owned.clear();
  }

  return { mesh, release };
}

export function joint(parent, x = 0, y = 0, z = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

const WHITE = '#fff4df';
const RED = '#d7141a';
const SOLE = '#272a36';
const FACE_Z = 0.206;
const TOP = 0.153;
const PIXEL = 0.00245;

function addHair(mesh, head, look, role) {
  const { hair, hairColor, accessories } = look;
  const helmet = hair === 'helmet' || accessories.has('helmet');
  const cap = hair === 'cap' || accessories.has('cap');
  if (helmet) {
    mesh(head, 'dome', '#267673', 0, 0.036, -0.018, 0.54, 0.5, 0.47);
    mesh(head, 'orb', '#236560', 0, -0.04, -0.138, 0.47, 0.39, 0.25);
    mesh(head, 'rounded', '#254457', 0, 0.059, 0.205, 0.47, 0.058, 0.095);
    mesh(head, 'rounded', '#efcf63', 0, 0.144, 0.189, 0.098, 0.045, 0.037);
    for (const side of [-1, 1]) {
      mesh(head, 'box', '#283343', side * 0.224, -0.085, 0.043, 0.031, 0.22, 0.034)
        .rotation.x = -0.26;
    }
    return;
  }

  if (hair === 'bald') {
    for (const side of [-1, 1]) {
      mesh(head, 'orb', hairColor, side * 0.227, 0.058, -0.032, 0.068, 0.13, 0.24);
    }
  } else {
    mesh(head, 'orb', hairColor, 0, 0.071, -0.071, 0.512, 0.375, 0.363);
    for (const side of [-1, 1]) {
      mesh(head, 'orb', hairColor, side * 0.225, 0.07, 0.005, 0.083,
        hair === 'long' ? 0.41 : 0.18, 0.31);
    }
    if (hair === 'perm') {
      for (let i = 0; i < 5; i++) {
        mesh(head, 'orb', hairColor, (i - 2) * 0.093,
          0.16 + (2 - Math.abs(i - 2)) * 0.027, 0.127, 0.137, 0.155, 0.177);
      }
    } else if (hair === 'spiky') {
      for (let i = 0; i < 4; i++) {
        mesh(head, 'spike', hairColor, (i - 1.5) * 0.089, 0.229, 0.075,
          0.185, 0.145 + (i % 2) * 0.037, 0.22).rotation.z = -0.42 + i * 0.16;
      }
    } else {
      mesh(head, 'orb', hairColor, -0.048, 0.174, 0.139, 0.375, 0.113, 0.188)
        .rotation.z = role === 'boss' ? 0.46 : 0.19;
      mesh(head, 'orb', hairColor, 0.138, 0.166, 0.133, 0.177, 0.086, 0.173)
        .rotation.z = -0.39;
    }

    if (hair === 'long') {
      mesh(head, 'rounded', hairColor, 0, -0.13, -0.151, 0.411, 0.46, 0.195);
    } else if (hair === 'bun' || hair === 'ponytail') {
      const tail = hair === 'ponytail';
      mesh(head, 'orb', '#ecb85b', 0.095, 0.022, -0.211, 0.134, 0.113, 0.095);
      mesh(head, 'orb', hairColor, 0.099, tail ? -0.122 : 0.088, -0.251,
        tail ? 0.164 : 0.208, tail ? 0.325 : 0.196, 0.163).rotation.z = 0.18;
    }
  }

  if (cap) {
    const color = role === 'guard' ? '#253654' : '#b95242';
    mesh(head, 'dome', color, 0, 0.128, 0, 0.53, 0.25, 0.47);
    mesh(head, 'rounded', color, 0, 0.13, 0.17, 0.453, 0.043, 0.265);
    mesh(head, 'detail', '#e1bf66', 0, 0.186, 0.208, 0.074, 0.059, 0.023);
  }
}

function addGlasses(mesh, head, sun, onHead) {
  const glasses = joint(head, 0, onHead ? 0.159 : 0.017, onHead ? 0.204 : 0.226);
  if (onHead) glasses.rotation.x = -0.39;
  const frame = '#39303c';
  for (const side of [-1, 1]) {
    const x = side * 0.083;
    if (sun) {
      mesh(glasses, 'rounded', frame, x, 0, 0, 0.135, 0.076, 0.024);
      mesh(glasses, 'box', '#66708c', x, 0.016, 0.013, 0.088, 0.008, 0.006)
        .rotation.z = 0.13;
    } else {
      for (const y of [-0.046, 0.046]) mesh(glasses, 'box', frame, x, y, 0, 0.142, 0.012, 0.012);
      for (const edge of [-1, 1]) mesh(glasses, 'box', frame, x + edge * 0.066, 0, 0, 0.012, 0.093, 0.012);
    }
    mesh(glasses, 'box', frame, side * 0.185, 0.021, -0.039, 0.09, 0.01, 0.011)
      .rotation.y = side * 0.85;
  }
  mesh(glasses, 'box', frame, 0, 0.018, 0, 0.044, 0.011, 0.016);
}

function buildHead(mesh, torso, look, role, archetype, faceAtlas) {
  const head = joint(torso, 0, 0.757, 0.019);
  const { skin, accessories } = look;
  mesh(head, 'head', skin, 0, 0, 0, 0.489, 0.438, 0.408);
  for (const side of [-1, 1]) {
    mesh(head, 'orb', skin, side * 0.242, -0.034, -0.013, 0.086, 0.117, 0.095);
  }
  addHair(mesh, head, look, role);

  const face = faceAtlas.expressions.get(look.expression) ?? faceAtlas.expressions.get('neutral');
  const eyes = mesh(head, face.eyes, faceAtlas.material, 0, TOP - PIXEL * 49.5, FACE_Z, 0.356, PIXEL * 99);
  const mouth = mesh(head, face.mouth, faceAtlas.material, 0, TOP - PIXEL * 112, FACE_Z, 0.356, PIXEL * 32);
  mesh(head, 'orb', skin, 0, -0.061, 0.21, 0.058, 0.056, 0.057);

  if (accessories.has('glasses') || accessories.has('sunglasses')) {
    const sun = accessories.has('sunglasses') && !accessories.has('glasses');
    addGlasses(mesh, head, sun, sun && archetype === 'uncle');
  }
  if (accessories.has('mask')) {
    mesh(head, 'rounded', '#a7ded8', 0, -0.105, 0.22, 0.313, 0.121, 0.05);
    for (const y of [-0.085, -0.115]) {
      mesh(head, 'box', '#77b9b7', 0, y, 0.246, 0.246, 0.007, 0.003);
    }
    for (const side of [-1, 1]) {
      mesh(head, 'box', '#f6ebd8', side * 0.194, -0.071, 0.154, 0.133, 0.011, 0.01)
        .rotation.y = side * 0.88;
    }
  }
  if (archetype === 'rusher') {
    for (const [x, y] of [[0.172, 0.079], [0.194, 0.13]]) {
      mesh(head, 'detail', '#55d2ea', x, y, 0.204, 0.034, 0.071, 0.02)
        .rotation.z = -0.23;
    }
  }
  if (archetype === 'grandma') {
    for (const side of [-1, 1]) {
      mesh(head, 'detail', WHITE, side * 0.246, -0.091, 0.027, 0.035, 0.045, 0.035);
    }
  }
  return { head, eyes, mouth };
}

function addClothes(mesh, torso, look, role, archetype) {
  const { skin, top, topColor, accessories } = look;
  const formal = top === 'suit';
  const vest = top === 'vest_uniform';
  const collared = formal || vest || top === 'shirt' || top === 'polo';
  const shirt = vest || formal ? WHITE : role === 'guard' ? '#435574' : '#f4dfc1';
  const depth = archetype === 'uncle' ? 0.322 : 0.274;
  const front = depth / 2;
  mesh(torso, 'rounded', topColor, 0, 0.284, 0, 0.461, 0.456, depth);
  mesh(torso, 'tube', skin, 0, 0.551, 0.01, 0.137, 0.135, 0.119);

  if (collared) {
    if (formal || vest) {
      mesh(torso, 'box', shirt, 0, 0.43, front + 0.003, 0.164, 0.153, 0.015);
      if (formal) {
        for (const side of [-1, 1]) {
          mesh(torso, 'box', role === 'boss' ? '#484d5a' : '#546d94',
            side * 0.083, 0.408, front + 0.014, 0.059, 0.161, 0.018).rotation.z = side * -0.38;
        }
      }
    }
    for (const side of [-1, 1]) {
      mesh(torso, 'box', shirt, side * 0.057, 0.475, front + 0.017, 0.083, 0.04, 0.019)
        .rotation.z = side * 0.52;
    }
  }
  if (accessories.has('tie') || vest) {
    const tie = archetype === 'rich' && role !== 'boss' ? '#dca750' : RED;
    mesh(torso, 'box', tie, 0, 0.449, front + 0.03, 0.038, 0.039, 0.02)
      .rotation.z = Math.PI / 4;
    mesh(torso, 'box', tie, vest ? -0.025 : 0, vest ? 0.409 : 0.386, front + 0.027,
      0.038, vest ? 0.089 : 0.111, 0.017).rotation.z = vest ? -0.41 : 0;
  }

  if (top === 'hoodie') {
    mesh(torso, 'orb', topColor, 0, 0.438, -0.113, 0.395, 0.212, 0.27);
    mesh(torso, 'rounded', '#5a9b79', 0, 0.166, front, 0.24, 0.095, 0.031);
    for (const side of [-1, 1]) mesh(torso, 'box', WHITE, side * 0.051, 0.399, front + 0.018, 0.011, 0.102, 0.011);
  }
  if (top === 'jacket') {
    if (archetype === 'grandma') {
      mesh(torso, 'box', '#edafbf', 0, 0.304, front + 0.005, 0.098, 0.375, 0.012);
      for (const y of [0.26, 0.32, 0.38]) mesh(torso, 'detail', WHITE, -0.045, y, front + 0.017, 0.022, 0.022, 0.01);
    } else {
      mesh(torso, 'box', '#414754', 0, 0.283, front + 0.008, 0.017, 0.382, 0.012);
      mesh(torso, 'box', WHITE, 0, 0.422, front + 0.013, 0.028, 0.037, 0.011);
    }
  }

  if (role === 'guard') {
    mesh(torso, 'box', '#e6bd67', -0.133, 0.392, front + 0.014, 0.061, 0.053, 0.012);
    mesh(torso, 'box', '#151e30', 0, 0.097, front + 0.013, 0.417, 0.049, 0.022);
    mesh(torso, 'box', '#bdc8ce', 0, 0.099, front + 0.028, 0.062, 0.037, 0.014);
  }
  if (archetype === 'auntie') {
    for (const [x, y] of [[-0.14, 0.22], [0.11, 0.29], [-0.075, 0.365], [0.15, 0.414], [0.046, 0.138]]) {
      mesh(torso, 'star', '#ffc380', x, y, front + 0.002, 0.072, 0.072).rotation.z = x * 8;
    }
  }
  if (archetype === 'rusher') {
    mesh(torso, 'box', WHITE, 0, 0.33, front + 0.004, 0.32, 0.056, 0.015).rotation.z = -0.19;
  }

  if (accessories.has('lanyard')) {
    const z = front + 0.038;
    for (const side of [-1, 1]) {
      mesh(torso, 'box', '#b92c45', side * 0.061, 0.38, z, 0.015, 0.221, 0.011)
        .rotation.z = side * -0.43;
    }
    mesh(torso, 'box', '#dfe7db', 0, 0.243, z, 0.09, 0.097, 0.021);
    mesh(torso, 'box', '#28755d', 0, 0.269, z + 0.012, 0.064, 0.022, 0.003);
  }
  if (accessories.has('pearls')) {
    for (const i of [-2, -1, 0, 1, 2]) {
      mesh(torso, 'detail', '#fff0c8', i * 0.035, 0.427 + i * i * 0.012, front + 0.047,
        0.036, 0.034, 0.034);
    }
  }
  if (accessories.has('fannypack')) {
    mesh(torso, 'box', '#553849', 0, 0.143, front + 0.015, 0.427, 0.039, 0.015)
      .rotation.z = -0.11;
    const pack = mesh(torso, 'rounded', '#ad526d', 0.062, 0.136, front + 0.038, 0.227, 0.112, 0.094);
    pack.rotation.z = -0.11;
    mesh(torso, 'box', '#f1ac80', 0.06, 0.154, front + 0.087, 0.155, 0.011, 0.005)
      .rotation.z = -0.11;
  }
  if (accessories.has('bag')) {
    if (archetype === 'student') {
      mesh(torso, 'rounded', '#8056a7', 0, 0.275, -0.175, 0.355, 0.34, 0.213);
      for (const side of [-1, 1]) {
        mesh(torso, 'box', '#563e7d', side * 0.144, 0.326, front + 0.015, 0.037, 0.24, 0.022)
          .rotation.z = side * 0.09;
      }
    } else {
      mesh(torso, 'box', '#6e4550', -0.01, 0.309, front + 0.05, 0.027, 0.422, 0.019)
        .rotation.z = -0.94;
      mesh(torso, 'rounded', '#93574c', -0.2, 0.139, 0.146, 0.195, 0.223, 0.127)
        .rotation.z = -0.16;
      mesh(torso, 'box', '#edc072', -0.206, 0.151, 0.215, 0.047, 0.03, 0.012);
    }
  }
  if (accessories.has('phone')) {
    mesh(torso, 'rounded', '#29374b', 0.173, 0.172, front + 0.009, 0.075, 0.11, 0.03)
      .rotation.z = -0.14;
  }
}

export const HIP_Y = 0.702;
export const SHOULDER_Y = 0.455;
export const SHOULDER_X = 0.273;
export const UPPER_ARM = 0.223;
export const LOWER_ARM = 0.221;
export const THIGH = 0.32;
export const SHIN = 0.292;

function buildArm(mesh, torso, side, look) {
  const { top, topColor, skin } = look;
  const shortSleeve = top === 'polo' || top === 'tshirt';
  const sleeve = top === 'vest_uniform' ? WHITE : topColor;
  const upper = joint(torso, side * SHOULDER_X, SHOULDER_Y, 0);
  mesh(upper, 'taper', shortSleeve ? skin : sleeve, 0, -0.112, 0, 0.123, 0.247, 0.123);
  mesh(upper, 'orb', sleeve, 0, -0.03, 0, 0.151, 0.163, 0.149);
  if (shortSleeve) {
    mesh(upper, 'tube', sleeve, 0, -0.078, 0, 0.141, 0.123, 0.14);
  }
  const lower = joint(torso);
  mesh(lower, 'taper', shortSleeve ? skin : sleeve, 0, -0.103, 0, 0.11, 0.232, 0.11);
  const hand = joint(torso);
  mesh(hand, 'orb', skin, 0, 0, 0, 0.108, 0.111, 0.109);
  const thumb = mesh(hand, 'detail', skin, -side * 0.033, 0.019, 0.039, 0.054, 0.067, 0.051);
  const finger = side === 1
    ? mesh(hand, 'detail', skin, -0.018, 0, 0.067, 0.043, 0.123, 0.043)
    : null;
  if (finger) finger.visible = false;
  return { upper, lower, hand, thumb, finger };
}

function buildLeg(mesh, hips, side, look, role, archetype) {
  const leg = joint(hips, side * 0.117, 0.008);
  const knee = joint(leg, 0, -THIGH);
  const ankle = joint(knee, 0, -SHIN);
  const running = archetype === 'rusher';
  const shoe = running ? '#e9ecdd' : role === 'guard' ? '#252c38' : '#35323d';
  mesh(leg, 'taper', look.bottomColor, 0, -0.148, 0, 0.181, 0.342, 0.168);
  mesh(knee, 'taper', look.bottomColor, 0, -0.135, 0, 0.159, 0.31, 0.153);
  mesh(ankle, 'rounded', shoe, 0, -0.028, 0.049, 0.171, 0.101, 0.25);
  mesh(ankle, 'box', running ? '#f3bf58' : SOLE, 0, -0.087, 0.05, 0.167, 0.02, 0.247);
  if (running) {
    mesh(ankle, 'box', '#ea5a46', side * 0.067, 0.001, 0.075, 0.032, 0.018, 0.12);
  }
  return { leg, knee, ankle };
}

export function buildModel(parts, visual, look, role, archetype, faceAtlas) {
  const { mesh } = parts;
  const hips = joint(visual, 0, HIP_Y);
  const torso = joint(hips);
  mesh(hips, 'rounded', look.bottomColor, 0, 0.028, 0, 0.405, 0.181, 0.245);
  addClothes(mesh, torso, look, role, archetype);
  const face = buildHead(mesh, torso, look, role, archetype, faceAtlas);
  const arms = [-1, 1].map(side => buildArm(mesh, torso, side, look));
  const legs = [-1, 1].map(side => buildLeg(mesh, hips, side, look, role, archetype));

  const phone = joint(arms[1].hand, -0.021, 0.062, 0.017);
  phone.rotation.x = -0.23;
  mesh(phone, 'rounded', '#272538', 0, 0, 0, 0.103, 0.168, 0.027);
  mesh(phone, 'box', '#84d4d8', 0, 0.002, -0.014, 0.084, 0.143, 0.004);
  mesh(phone, 'detail', '#5b647d', 0.026, 0.053, 0.016, 0.031, 0.031, 0.012);
  phone.visible = false;

  return { hips, torso, ...face, arms, legs, phone };
}
