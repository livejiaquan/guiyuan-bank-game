// 人物動作展示頁：選人、選情緒、播一句台詞、打他一下、看他走路；可以放慢、轉視角。不進正式版。
// 開發時：npm run dev 之後開 /tools/motion-stage.html
// 自動錄影和量測（tools/motion-shots.mjs、motion-check.mjs）用 window.__stage 控制，時間一格一格推。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as Person from '../src/characters/person.js';
const { createPerson } = Person;
import { Bodies } from '../src/game/mayhem/bodies.js';

const $ = (id) => document.getElementById(id);
const VOICES = window.__voices ? null : import.meta.env.BASE_URL + 'voices/'; // 打包成單一檔案時語音已經在頁面裡
const COUNTER = { x: 0, z: 1, d: -0.525, top: 1.11 };
const SPOT = new THREE.Vector3(0, 0, -1.05), EYE = new THREE.Vector3(0, 1.62, 1.05);

const PEOPLE = [
  ['奧客阿伯', { archetype: 'uncle', seed: 81 }], ['聲音很大的大叔', { archetype: 'uncle', who: '聲音很大的大叔', seed: 9 }],
  ['裝潢大哥', { archetype: 'uncle', who: '穿拖鞋的大哥', seed: 14 }], ['西裝業務', { archetype: 'rich', who: '西裝筆挺的業務', seed: 21 }],
  ['大姐', { archetype: 'auntie', seed: 112 }], ['會計姐', { archetype: 'accountant', seed: 143 }], ['上班族', { archetype: 'office', seed: 40 }],
  ['大學生', { archetype: 'student', seed: 236 }], ['外送員', { archetype: 'delivery', seed: 5 }], ['阿嬤', { archetype: 'grandma', seed: 50 }],
  ['珮珮姐', { role: 'coworker', archetype: 'office', seed: 77, look: { hair: 'bun' } }], ['林襄理', { role: 'boss', seed: 12 }], ['警衛阿龍', { role: 'guard', seed: 5 }],
];
export const MOODS = [
  ['furious', '暴怒'], ['angry', '生氣'], ['complain', '碎念'], ['plead', '拜託'], ['smug', '酸人'],
  ['polite', '客氣'], ['scared', '害怕'], ['whisper', '悄悄話'], ['cheerful', '開心'], ['neutral', '平常'],
];
// [情緒, 台詞, 男聲檔, 女聲檔]
// 正在演的招式（performance.js 裡的名字）
const SHOWN = { jab: '食指連點', thrust: '伸直指到臉前', planted: '撐桌指人', slap: '拍櫃檯', slapHand: '手背拍掌心', open: '雙手一攤', akimbo: '叉腰逼近', chop: '手刀', rage: '握拳往下頓', crowd: '找旁人評理', pound: '拿存摺敲桌', sleeves: '捲袖子', turnback: '轉身又回頭', wag: '搖食指', wrist: '點手錶', fling: '甩手', temple: '指太陽穴', count: '一條條數', half: '單手一攤', crossed: '抱胸搖頭', neck: '摸後頸', clasp: '合掌', reach: '伸手', heart: '按胸口', chin: '抬下巴抱胸', thumb: '拇指比自己', flick: '手背掃開', front: '雙手交疊', offer: '請', guard: '雙手擋', clutch: '抓胸口', shaky: '發抖指', cup: '遮嘴湊近', glance: '左右張望', sly: '偷比旁邊', spread: '張開手', claps: '拍手', thumbup: '比讚', roll: '繞手腕／轉脖子', both: '比大小', peek: '伸頭看前面', look: '左右看', tap: '點腳尖', sigh: '嘆氣', nose: '抓鼻子', watch: '看錶', back: '手背後面', hips: '單手叉腰', jiggle: '抖腳', slump: '癱著', flinch: '縮一下', stagger: '踉蹌', hop: '抱腿單腳跳' };
const LINES = [
  ['furious', '叫你們經理出來！我今天跟你沒完！', 't_1kubmbw', 't_1jqkrm3'],
  ['furious', '你過來！我等快一個小時了你知道嗎？', 't_1s9yikz', 't_12t51mu'],
  ['furious', '你看！你們行員拿東西丟我，你說要怎麼處理！', 't_7r3m1g', 't_1psgwjp'],
  ['angry', '我寫三遍了！哪裡錯你指給我看！', 't_r0u7lr', 't_rvjeby'],
  ['angry', '警衛！這個行員拿東西丟我，都沒有人要管嗎？', 't_mdb3vv', 't_eg7k1i'],
  ['complain', '啊怎麼只有兩個人在辦？效率很差耶！', 't_1bj16mm', 't_6apjsv'],
  ['plead', '拜託快一點，我真的趕時間。', 'cust_urgent_0_m', 'cust_urgent_0_f'],
  ['smug', '好啊，看你年輕人這麼拚，基金幫我扣十萬。', 't_c9fesl', 't_1dsg8k6'],
  ['polite', '謝謝喔，辛苦了。', 'cust_thanks_0_m', 'cust_thanks_0_f'],
  ['scared', '你還丟！警衛！警衛！', 't_1jldtf0', 't_1wnx3yn'],
  ['whisper', '剛剛警察來是在查什麼？跟你有關嗎？', 't_rtonwn', 't_q3fq9q'],
  ['cheerful', '對對對就是我！所以可以先辦我了嗎？', 't_1dcvgxq', 't_vwhl4r'],
  ['neutral', '你還好嗎？要不要我幫你打給家人？', 't_1rf8o9n', 't_9cs1yc'],
];
// 還沒有 speak() 的舊版本：遊戲裡原本是這樣演的
const OLD = { furious: 'slam_counter', angry: 'angry_point', complain: 'sigh', plead: 'beg', smug: 'arms_crossed', polite: 'bow', scared: 'cower', whisper: 'whisper', cheerful: 'cheer', neutral: 'talk' };

const view = $('view');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
view.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#d3dcd2');
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false; controls.minDistance = 1; controls.maxDistance = 9; controls.maxPolarAngle = 1.62;
scene.add(new THREE.HemisphereLight('#fff9ee', '#8b9a92', 2.0));
const sun = new THREE.DirectionalLight('#fff1d8', 2.3);
sun.position.set(-2.4, 5, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, far: 14 });
scene.add(sun, sun.target); sun.target.position.set(0, 0.8, -1);
const solid = (w, h, d, x, y, z, color) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  m.position.set(x, y, z); m.receiveShadow = m.castShadow = true; return m;
};
const floor = solid(24, 0.1, 24, 0, -0.05, 0, '#c9cfc4'); floor.castShadow = false; scene.add(floor);
const grid = new THREE.GridHelper(24, 48, '#9fae9f', '#b4c0b2'); grid.position.y = 0.002; scene.add(grid); // 地上的格子：腳有沒有滑一看就知道
const desk = new THREE.Group();
desk.add(solid(3.4, 1.05, 0.95, 0, 0.525, 0.05, '#f1efe8'), solid(3.4, 0.05, 1.15, 0, 1.075, 0.05, '#3f6d5b'));
scene.add(desk);
const chair = solid(0.6, 0.45, 0.5, 0, 0.225, -1.25, '#7c9a88'); chair.visible = false; scene.add(chair);
// 大廳：後面一排椅子、右後方一根紅龍，踉蹌的時候有東西可以扶
const hall = new THREE.Group(), BOXES = [[-1.5, -0.42, -2.62, -2.12, 0.86], [0.42, 0.54, -2.02, -1.90, 0.95]];
hall.add(solid(1.08, 0.1, 0.5, -0.96, 0.42, -2.30, '#c8202c'), solid(1.08, 0.44, 0.07, -0.96, 0.64, -2.16, '#c8202c'), solid(0.9, 0.4, 0.06, -0.96, 0.2, -2.3, '#555b60'), solid(0.05, 0.92, 0.05, 0.48, 0.46, -1.96, '#c9a24a'), solid(0.3, 0.03, 0.3, 0.48, 0.015, -1.96, '#c9a24a'));
scene.add(hall);

// ---------- 狀態 ----------
const S = { t: 0, person: null, index: 0, mood: 'furious', place: 'counter', walk: 0, lineEnd: 0, audio: null, slow: 1, loop: null, hits: 0 };
const nope = () => {};
const mock = {
  s: { branch: { colliders: [] } }, world: { ready: true, groundY: (x, y, z) => mock.s.branch.colliders.find((c) => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ)?.top ?? 0 }, // 被打的反應直接用遊戲裡那一份（mayhem/bodies.js），聲音和道具換成空的
  clock: 0, react: null, puff: nope, shake: nope, sound: { one: nope, vocal: nope, body: nope }, breakables: { pushAt: nope }, infoOf: () => ({}), canSlapstick: () => false,
  projectiles: { targets: [], list: [], remove: (p) => p.mesh?.removeFromParent(),
    spawn: (kind, pos, vel, { mesh } = {}) => { const m = mesh ?? new THREE.Object3D(); if (mesh) scene.add(m); const p = { mesh: m, vel, K: { snd: 'soft' }, resting: false, t: 0 }; mock.projectiles.list.push(p); return p; } },
};
let bodies = new Bodies(mock);

function setPerson(i) {
  if (S.person) { bodies.clear(); S.person.group.removeFromParent(); S.person.dispose(); }
  S.index = i;
  S.person = createPerson(PEOPLE[i][1]);
  S.person.group.traverse((o) => { o.frustumCulled = false; });
  scene.add(S.person.group);
  setPlace(S.place);
}
function setPlace(place) {
  S.place = place; const p = S.person;
  hall.visible = place === 'free'; mock.s.branch.colliders = place === 'free' ? BOXES.map(([minX, maxX, minZ, maxZ, top]) => ({ minX, maxX, minZ, maxZ, top })) : [];
  desk.visible = place === 'counter'; chair.visible = place === 'sit';
  p.barrier = place === 'counter' ? COUNTER : null;
  p.group.position.copy(SPOT); p.group.rotation.y = 0; p.sitHeight = 0;
  if (place === 'sit') { p.group.position.z = -1.2; p.sitHeight = 0.45; }
  p.setAction(place === 'sit' ? 'sit' : place === 'walk' ? 'walk' : 'idle');
  p.setExpression('neutral');
  p.lookAt(place === 'walk' ? null : EYE);
  S.walk = 0; S.v = 0;
}
const female = () => { const l = S.person._look; return l.female ?? l.build === 'f' ? true : l.kind === 'grandma'; };

// 播一句：有 speak() 就用新的介面，沒有就照舊版遊戲的演法
async function say(mood, line, { sound = true } = {}) {
  const p = S.person; S.mood = mood;
  const L = line ?? LINES.find((l) => l[0] === mood) ?? LINES[0];
  const buffer = await load(female() ? L[3] : L[2]);
  if (p !== S.person) return 0;
  const seconds = buffer.duration;
  $('line').textContent = L[1];
  S.lineEnd = S.t + seconds; S.audio = { data: buffer.getChannelData(0), rate: buffer.sampleRate, from: S.t };
  if (p.speak) { p.speak({ mood, seconds, text: L[1], target: EYE }); p.hear?.(buffer); }
  else { p.setAction('idle'); p.setAction(OLD[mood]); p.setExpression({ furious: 'furious', angry: 'angry', smug: 'smug', plead: 'sad', scared: 'shocked', cheerful: 'happy', complain: 'bored' }[mood] ?? 'neutral'); }
  if (sound && live) {
    const src = ctx().createBufferSource(); src.buffer = buffer; src.playbackRate.value = S.slow; src.connect(ctx().destination); src.start(); S.src?.stop?.(); S.src = src;
  }
  return seconds;
}
const cache = new Map();
let ac = null;
const ctx = () => (ac ??= new (window.AudioContext ?? window.webkitAudioContext)());
function load(key) {
  if (!cache.has(key)) cache.set(key, fetch(window.__voices?.[key] ?? VOICES + key + '.mp3').then((r) => r.arrayBuffer()).then((b) => new OfflineAudioContext(1, 1, 24000).decodeAudioData(b)));
  return cache.get(key);
}

function hit(zone, power, from = 1) {
  bodies.react(S.person, { zone, power, dir: new THREE.Vector3(0.15, 0, -from).normalize(), info: { female: female() } });
  S.person.hit?.(new THREE.Vector3(0.15, 0, -from), Math.min(1, power) * 0.25);
}

function step(dt) {
  S.t += dt; mock.clock += dt;
  const p = S.person, g = p.group;
  if (S.place === 'walk') { // 繞操場：直線、轉彎、走走停停
    const c = S.t % 9, want = c < 6.5 ? S.speed ?? 1.25 : 0;
    S.v += THREE.MathUtils.clamp(want - S.v, -4 * dt, 2.6 * dt);
    if (S.v > 0.01) {
      const turn = c > 2 && c < 3.6 ? Math.PI / 1.6 : 0;
      g.rotation.y += turn * dt;
      g.position.x += Math.sin(g.rotation.y) * S.v * dt; g.position.z += Math.cos(g.rotation.y) * S.v * dt;
      if (p.action !== 'walk' && want) p.setAction('walk');
    } else if (p.action === 'walk') p.setAction('idle');
    if (g.position.length() > 7 && !want) g.position.set(0, 0, -1);
    controls.target.lerp(new THREE.Vector3(g.position.x, 0.9, g.position.z), 0.2);
    sun.position.set(g.position.x - 2.4, 5, g.position.z + 3.4); sun.target.position.copy(g.position);
  }
  // 嘴型：照聲音的音量（跟遊戲的 voice.js 同一條公式）
  const a = S.audio;
  if (a) {
    const i = Math.floor((S.t - a.from) * a.rate);
    let s = 0; for (let k = 0; k < 512; k++) { const v = a.data[i + k] ?? 0; s += v * v; }
    p.setMouth(Math.min(1, Math.max(0, (Math.sqrt(s / 512) - 0.012) * 7)));
    if (S.t > S.lineEnd) { p.setMouth(0); p.hush?.(); S.audio = null; $('line').textContent = ''; if (!p.speak) { p.setAction('idle'); p.setExpression('neutral'); } }
  }
  bodies.update(dt);
  p.update(dt, S.t);
  for (const q of mock.projectiles.list) { // 掉出來的東西：簡單往下掉
    q.vel.y -= 9.8 * dt; q.mesh.position.addScaledVector(q.vel, dt);
    if (q.mesh.position.y < 0.01) { q.mesh.position.y = 0.01; q.vel.set(0, 0, 0); q.resting = true; }
  }
  if (S.loop) S.loop();
}
function frameAt(cam) { // 給錄影用：指定鏡頭
  if (!cam) return;
  camera.position.set(...cam.p); controls.target.set(...cam.l); camera.fov = cam.fov ?? 45; camera.updateProjectionMatrix(); camera.lookAt(controls.target);
}
const CAMS = { counter: { p: [0.35, 1.6, 1.35], l: [0, 1.15, -1.05], fov: 62 }, free: { p: [1.5, 1.45, 1.9], l: [0, 0.9, -1.05], fov: 45 }, sit: { p: [1.3, 1.3, 1.4], l: [0, 0.8, -1.1], fov: 45 }, walk: { p: [2.6, 1.4, 2.6], l: [0, 0.9, -1], fov: 45 } };

let live = true, last = 0;
function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
function loop(now) {
  requestAnimationFrame(loop);
  if (!live) return;
  const dt = Math.min(0.05, (now - last) / 1000) * S.slow; last = now;
  step(dt); controls.update(); renderer.render(scene, camera);
  const act = (SHOWN[S.person.doing] ?? S.person.doing); $('now').textContent = `${PEOPLE[S.index][0]}${act ? '｜' + act : ''}`;
}

// ---------- 按鈕 ----------
const button = (box, label, fn, cls) => { const b = document.createElement('button'); b.textContent = label; b.type = 'button'; if (cls) b.className = cls; b.onclick = () => fn(b); $(box).append(b); return b; };
const press = (box, b) => { for (const x of box.children) if (x.dataset.radio) x.setAttribute('aria-pressed', x === b); };
PEOPLE.forEach(([n], i) => $('who').append(new Option(n, i)));
LINES.forEach(([m, t], i) => $('text').append(new Option(`${MOODS.find((x) => x[0] === m)[1]}：${t}`, i)));
$('who').onchange = (e) => setPerson(+e.target.value);
$('text').onchange = (e) => { const l = LINES[+e.target.value]; say(l[0], l); };
for (const [id, name] of MOODS) button('moods', name, () => { const of = LINES.filter((l) => l[0] === id); const l = of[Math.floor(Math.random() * of.length)]; $('text').value = LINES.indexOf(l); say(id, l); }, /furious|angry/.test(id) ? 'go' : '');
button('acts', '重擊踉蹌', () => hit('body', 0.88)); button('acts', '輕推', () => hit('body', 0.35)); button('acts', '打身體', () => hit('body', 0.75)); button('acts', '打頭', () => hit('head', 0.8)); button('acts', '打腳', () => hit('legs', 0.7));
button('acts', '重擊', () => hit('body', 1.4)); button('acts', '打頭倒地', () => hit('head', 1.9)); button('acts', '從背後打', () => hit('body', 1.2, -1)); button('acts', '回嗆', () => say('furious', LINES[1]));
for (const [id, name] of [['counter', '窗口'], ['free', '大廳站著'], ['walk', '走路'], ['sit', '坐著']]) {
  const b = button('opts', name, () => { setPlace(id); frameAt(CAMS[id]); press($('opts'), b); }); b.dataset.radio = 1; b.setAttribute('aria-pressed', id === 'counter');
}
const slow = button('opts', '慢動作', () => { S.slow = S.slow === 1 ? 0.3 : 1; slow.setAttribute('aria-pressed', S.slow !== 1); });
for (const [n, yaw] of [['正面', 0], ['側面', 1.45], ['背面', Math.PI]]) button('opts', n, () => {
  const c = controls.target, d = camera.position.distanceTo(c); camera.position.set(c.x + Math.sin(yaw) * d, c.y + 0.35, c.z + Math.cos(yaw) * d);
});

addEventListener('resize', resize); new ResizeObserver(resize).observe(view);
async function start() {
await Person.loadActing?.(); // 舊版沒有這個，照樣能開
setPerson(0); resize(); frameAt(CAMS.counter);
requestAnimationFrame(loop);
window.__stage = { S, THREE, scene, camera, PEOPLE, LINES, MOODS, CAMS, setPerson, setPlace, say, hit, step, frameAt, bodies, renderer,
  manual() { live = false; $('panel').style.display = 'none'; $('now').style.display = 'none'; resize(); },
  draw() { renderer.render(scene, camera); } };
}
start();
