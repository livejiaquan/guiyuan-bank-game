import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createPerson } from '../src/characters/person.js';
import { EXPRESSIONS } from '../src/characters/faces.js';
import { ACTIONS, actionExpressions } from '../src/characters/motion.js';

const $ = id => document.getElementById(id);
const viewport = $('viewport');
const personSelect = $('person');
const actionSelect = $('action');
const expressionSelect = $('expression');
const talkButton = $('talk');

const expressions = [
  '一般', '生氣', '暴怒', '得意', '開心', '難過', '驚嚇', '無聊', '暈眩',
  '職業假笑', '爆哭', '想睡',
];
const actions = [
  '待機', '走路', '跑步', '指著罵', '拍櫃檯', '滑手機', '抱胸', '揮手', '歡呼',
  '愣住', '壓扁', '被打反應', '挖鼻孔', '拍手', '拜託', '聳肩', '跳舞', '昏倒',
];

const roster = [
  ['奧客阿伯', 'customer', 'uncle', 'angry'],
  ['插隊大姐', 'customer', 'auntie', 'smug'],
  ['公司會計姐', 'customer', 'accountant', 'neutral'],
  ['真大戶', 'customer', 'rich', 'neutral'],
  ['裝潢大哥', 'customer', 'scam_victim', 'sad'],
  ['上班族', 'customer', 'office', 'bored'],
  ['警衛大哥', 'guard', undefined, 'neutral'],
  ['常客阿嬤', 'customer', 'grandma', 'happy'],
  ['大學生', 'customer', 'student', 'sleepy'],
  ['老鳥姐', 'coworker', undefined, 'bored', 'phone'],
  ['襄理', 'boss', undefined, 'forced_smile', 'arms_crossed'],
  ['15:29 衝刺哥', 'customer', 'rusher', 'shocked'],
  ['外送員', 'customer', 'delivery', 'neutral'],
];
const FRONT_START = 7;

function createRenderer() {
  try {
    return new THREE.WebGLRenderer({ antialias: true });
  } catch (error) {
    $('error').hidden = false;
    throw error;
  }
}

const renderer = createRenderer();
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.domElement.setAttribute('aria-label', '可拖曳旋轉的立體角色展示');
viewport.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#dce8df');
scene.fog = new THREE.Fog('#dce8df', 14, 41);

const camera = new THREE.PerspectiveCamera(38, 1, 0.06, 60);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 1.65;
controls.maxDistance = 32;
controls.minPolarAngle = 0.24;
controls.maxPolarAngle = Math.PI / 2 - 0.055;

scene.add(new THREE.HemisphereLight('#fff9e8', '#7e9c9b', 2.1));
const key = new THREE.DirectionalLight('#fff0d1', 2.4);
key.position.set(-3.9, 7.4, 6);
key.castShadow = true;
key.shadow.mapSize.set(1536, 1536);
Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.4, far: 23 });
key.shadow.normalBias = 0.027;
key.shadow.bias = -0.00015;
scene.add(key);

const rim = new THREE.DirectionalLight('#c0e6fb', 1.2);
rim.position.set(4, 4, -5);
scene.add(rim);

function platform(w, h, d, x, y, z, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.88 }));
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

platform(48, 0.20, 48, 0, -0.205, 0, '#b7cec2');
platform(9.4, 0.145, 4.45, 0, -0.0735, -0.16, '#f5e7c9');
platform(9.35, 0.038, 4.40, 0, -0.122, -0.16, '#2d6f5c');
platform(9.05, 0.56, 1.74, 0, 0.279, -1.21, '#dce6cd');
platform(9.07, 0.031, 1.76, 0, 0.559, -1.21, '#f2e6c5');
platform(9.06, 0.05, 0.012, 0, 0.49, -0.336, '#7aa992');

const markerGeometry = new THREE.CircleGeometry(0.385, 32);
const markerMaterial = new THREE.MeshStandardMaterial({ color: '#e2d4b8', roughness: 0.94 });
const selectedMaterial = new THREE.MeshStandardMaterial({ color: '#83b59b', roughness: 0.94 });
const people = roster.map(([label, role, archetype, expression, action = 'idle'], index) => {
  const person = createPerson({ role, archetype, seed: 81 + 31 * index });
  const front = index >= FRONT_START;
  const x = front ? (index - FRONT_START - 2.5) * 1.36 : (index - 3) * 1.24;
  const y = front ? 0 : 0.5745;
  const z = front ? 1.05 : -1.23;
  person.group.position.set(x, y, z);
  person.group.rotation.y = -x * 0.033;
  scene.add(person.group);
  person.setAction(action);
  person.setExpression(expression);

  const marker = new THREE.Mesh(markerGeometry, markerMaterial);
  marker.position.set(x, y + 0.002, z);
  marker.rotation.x = -Math.PI / 2;
  marker.receiveShadow = true;
  scene.add(marker);

  const name = document.createElement('button');
  name.className = 'name';
  name.type = 'button';
  name.textContent = label;
  name.addEventListener('click', () => selectPerson(index));
  $('names').append(name);
  personSelect.add(new Option(label, index));
  return { person, name, marker, expression, action, talking: false };
});

EXPRESSIONS.forEach((expression, index) => expressionSelect.add(new Option(expressions[index], expression)));
ACTIONS.forEach((action, index) => actionSelect.add(new Option(actions[index], action)));

let selected = 0;
let mode = 'overview';
const point = new THREE.Vector3();
const impact = new THREE.Vector3(0.4, 0, -1).normalize();

function selectPerson(index) {
  selected = index;
  people.forEach((entry, i) => {
    entry.name.setAttribute('aria-pressed', String(i === index));
    entry.marker.material = i === index ? selectedMaterial : markerMaterial;
  });
  personSelect.value = index;
  const { action, expression, talking } = people[index];
  actionSelect.value = action;
  expressionSelect.value = expression;
  talkButton.setAttribute('aria-pressed', String(talking));
  if (mode === 'focus') resetView();
}

function resetView() {
  const avatar = people[selected].person;
  if (mode === 'focus') {
    controls.target.copy(avatar.group.position).y += avatar.height * 0.56;
    const distance = Math.max(2.85, 2.0 / camera.aspect);
    camera.position.copy(controls.target).add(point.set(0.32, 0.58, distance));
  } else {
    const distance = Math.max(8.1, 14.9 / camera.aspect);
    controls.target.set(0, 0.83, -0.13);
    camera.position.copy(controls.target).add(point.set(0.05, distance * 0.36, distance));
  }
  controls.update();
}

function targets() {
  return $('all').checked ? people : [people[selected]];
}

function applyExpression() {
  for (const entry of targets()) {
    entry.expression = expressionSelect.value;
    entry.person.setExpression(entry.expression);
  }
}

function applyAction() {
  for (const entry of targets()) {
    if (entry.action === actionSelect.value) continue;
    entry.action = actionSelect.value;
    entry.person.setAction(entry.action);
    const automatic = actionExpressions.get(entry.action);
    if (automatic) entry.expression = automatic;
    else entry.person.setExpression(entry.expression);
  }
  expressionSelect.value = people[selected].expression;
}

function cycle(select, apply) {
  select.selectedIndex = (select.selectedIndex + 1) % select.options.length;
  apply();
}

personSelect.addEventListener('change', () => selectPerson(Number(personSelect.value)));
expressionSelect.addEventListener('change', applyExpression);
actionSelect.addEventListener('change', applyAction);
$('next-expression').addEventListener('click', () => cycle(expressionSelect, applyExpression));
$('next-action').addEventListener('click', () => cycle(actionSelect, applyAction));
$('hit').addEventListener('click', () => targets().forEach(({ person }) => person.hit(impact)));
$('stamp').addEventListener('click', () => targets().forEach(({ person }) => person.stampFace()));
$('clear').addEventListener('click', () => targets().forEach(({ person }) => person.clearStamps()));
talkButton.addEventListener('click', () => {
  const talking = !people[selected].talking;
  for (const entry of targets()) {
    entry.talking = talking;
    if (!talking) entry.person.setMouth(0);
  }
  talkButton.setAttribute('aria-pressed', String(talking));
});
$('focus').addEventListener('click', () => {
  mode = 'focus';
  resetView();
});
$('overview').addEventListener('click', () => {
  mode = 'overview';
  resetView();
});

let width = 0;
let height = 0;
function resize() {
  width = viewport.clientWidth;
  height = viewport.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(height, 1);
  camera.updateProjectionMatrix();
  resetView();
}

selectPerson(9);
resize();
new ResizeObserver(resize).observe(viewport);

let previous;
renderer.setAnimationLoop(milliseconds => {
  const time = milliseconds / 1000;
  const dt = previous === undefined ? 0 : Math.min(time - previous, 0.05);
  previous = time;
  controls.update(dt);
  camera.updateMatrixWorld();
  for (const [index, { person, name, talking }] of people.entries()) {
    if (talking) person.setMouth(0.49 + 0.48 * Math.sin(time * 17 + index));
    person.update(dt, time);
    person.getHeadPosition(point);
    point.y += 0.34;
    point.project(camera);
    name.hidden = point.z > 1 || Math.abs(point.x) > 0.98 || Math.abs(point.y) > 0.98
      || (mode === 'focus' && index !== selected);
    if (!name.hidden) {
      name.style.left = `${(point.x * 0.5 + 0.5) * width}px`;
      name.style.top = `${(0.5 - point.y * 0.5) * height}px`;
    }
  }
  renderer.render(scene, camera);
});
