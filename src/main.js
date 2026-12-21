import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildBranch } from './scene/branch.js';
import { Player } from './game/player.js';
import { Crowd } from './game/crowd.js';
import { EventDeck } from './game/events.js';
import { Projectiles, MoneyRain } from './game/props.js';
import { Shift } from './game/shift.js';
import { LOW } from './game/quality.js';
import { GameAudio } from './audio/sfx.js';
import { VoicePlayer } from './audio/voice.js';
import { Hud, ENDINGS } from './ui/hud.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('world');
const isTouch = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1.25 : 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = LOW ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
// 省電模式：場景陰影只在開場和鐵門移動時重算，不是每一格都算
if (LOW) renderer.shadowMap.autoUpdate = false;
const refreshShadows = () => { renderer.shadowMap.needsUpdate = true; };
refreshShadows();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe1f5);
scene.fog = new THREE.Fog(0xdfeaf0, 30, 70);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 140);
scene.add(camera);

// 燈光：天花板嵌燈的柔光＋一盞投影燈（避免桌面純白過曝，保留立體陰影與細節層次）
scene.add(new THREE.HemisphereLight(0xf7f9fc, 0xb8c0bc, 1.02));
const key = new THREE.DirectionalLight(0xfff4e2, 1.38);
key.position.set(4, 9, -3);
key.target.position.set(0, 0, -3);
key.castShadow = true;
key.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -12, near: 1, far: 30 });
key.shadow.bias = -0.0005;
scene.add(key, key.target);
const deskLight = new THREE.PointLight(0xfff0d6, 2.2, 6.5, 1.6);
deskLight.position.set(0, 2.85, 0.55);
scene.add(deskLight);

const branch = buildBranch(scene);
const hud = new Hud();
hud.drawLogo();
const audio = new GameAudio();
const voice = new VoicePlayer(audio);
const deck = new EventDeck();
const player = new Player(camera, canvas, branch.colliders);
const projectiles = new Projectiles(scene);
const money = new MoneyRain(scene);
let crowd = null, shift = null;
let state = 'menu';

const ready = Promise.all([deck.load(import.meta.env.BASE_URL + 'data/events.json'), voice.load()]);

// 標題畫面背景：慢慢掃過大廳
const menuCam = { t: 0 };
function menuCamera(dt) {
  menuCam.t += dt * 0.08;
  camera.position.set(Math.sin(menuCam.t) * 3, 1.75, 1.6);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(-0.08, Math.sin(menuCam.t) * 0.35, 0);
}

function unlocked() { try { return JSON.parse(localStorage.getItem('guiyuan.endings') || '[]'); } catch { return []; } }
function saveEnding(k) { const u = new Set(unlocked()); u.add(k); localStorage.setItem('guiyuan.endings', JSON.stringify([...u])); }
function refreshEndingCount() { document.getElementById('endingCount').textContent = `${unlocked().length}/${Object.keys(ENDINGS).length}`; }
refreshEndingCount();

async function begin() {
  await audio.unlock();
  audio.setListener(camera);
  await ready;
  voice.prefetch(['coworker_nag_0', 'cust_angry_0_m', 'cust_angry_0_f', 'call_101', 'call_102', 'call_103']);
  const skip = document.getElementById('skipIntro').checked;
  if (!skip) {
    hud.view('opening');
    const ac = new AbortController();
    const onSkip = (e) => { if (e.type === 'click' || e.code === 'Space') ac.abort(); };
    addEventListener('keydown', onSkip); document.getElementById('skip').addEventListener('click', onSkip);
    audio.play('phone_notify');
    await hud.playOpening(ac.signal);
    removeEventListener('keydown', onSkip);
  }
  startShift();
}

function startShift() {
  crowd?.list.forEach((c) => crowd.remove(c));
  crowd = new Crowd(scene, branch, deck);
  if (shift) { for (const p of [shift.coworker, shift.boss, shift.guard]) scene.remove(p.group); }
  shift = new Shift({ scene, camera, branch, player, crowd, deck, audio, voice, hud, projectiles, money });
  shift.onStaticChange = refreshShadows;
  refreshShadows();
  shift.onEnd = onEnd;
  shift.onPause = pause;
  shift.start({ chill: document.getElementById('chill').checked });
  hud.view('play');
  state = 'play';
  if (!player.isTouch && !params.has('shot')) Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
}

function pause() {
  if (state !== 'play') return;
  state = 'paused';
  hud.view('paused');
  document.exitPointerLock?.();
  hud.panel(`<h1>休息一下</h1><p>主管沒在看。</p>
    <div class="row"><button class="primary" id="resume">繼續上班</button><button class="ghost" id="howto2">操作說明</button><button class="ghost" id="toMenu">回標題</button></div>`);
  document.getElementById('resume').onclick = resume;
  document.getElementById('howto2').onclick = () => { hud.panel(hud.howtoHtml() + '<div class="row"><button class="primary" id="resume">繼續上班</button></div>'); document.getElementById('resume').onclick = resume; };
  document.getElementById('toMenu').onclick = () => location.reload();
}
function resume() {
  state = 'play'; hud.view('play');
  if (!player.isTouch && !params.has('shot')) Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
}

function onEnd(key, s) {
  state = 'ending';
  saveEnding(key);
  refreshEndingCount();
  hud.view('ending');
  hud.panel(hud.endingHtml(key, s, unlocked().length));
  document.getElementById('again').onclick = () => { startShift(); };
  document.getElementById('share').onclick = () => hud.shareImage(key, s);
}

// 標題畫面按鈕
document.getElementById('begin').onclick = begin;
document.getElementById('howto').onclick = () => {
  hud.view('ending');
  hud.panel(hud.howtoHtml() + '<div class="row"><button class="ghost" id="closePanel">返回</button></div>');
  document.getElementById('closePanel').onclick = () => hud.view('menu');
};
document.getElementById('settingsBtn').onclick = () => {
  hud.view('ending');
  hud.panel(`<h1>設定</h1>
    <label>音樂<input type="range" id="vMusic" min="0" max="100" value="60"></label>
    <label>音效<input type="range" id="vSfx" min="0" max="100" value="90"></label>
    <label>語音<input type="range" id="vVoice" min="0" max="100" value="100"></label>
    <p style="font-size:13px;color:#667">語音為 AI 合成（Edge 神經語音，原型暫代）。</p>
    <div class="row"><button class="ghost" id="closePanel">返回</button></div>`);
  const upd = () => audio.setVolumes({ music: vMusic.value / 100, sfx: vSfx.value / 100, voice: vVoice.value / 100 });
  const [vMusic, vSfx, vVoice] = ['vMusic', 'vSfx', 'vVoice'].map((id) => document.getElementById(id));
  [vMusic, vSfx, vVoice].forEach((el) => { el.oninput = upd; });
  document.getElementById('closePanel').onclick = () => hud.view('menu');
};
document.getElementById('endingsBtn').onclick = () => {
  hud.view('ending');
  hud.panel(hud.endingsListHtml(unlocked()));
  document.getElementById('closePanel').onclick = () => hud.view('menu');
};

// 主迴圈
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (state === 'menu' || !shift) {
    menuCamera(dt);
  } else if (state === 'play' || state === 'ending') {
    shift.refreshTargets();
    player.update(state === 'play' ? dt * shift.timeScale : 0, t);
    shift.update(dt, t);
    const baseFov = camera.userData.fovOverride ?? (innerWidth < innerHeight ? 78 : 70); // 直向手機用廣一點
    camera.fov = THREE.MathUtils.damp(camera.fov, shift.slowmo > 0 ? baseFov - 12 : baseFov, 8, dt);
    camera.updateProjectionMatrix();
  }
  audio.update?.(dt);
  renderer.render(scene, camera);
  shift?.afterRender?.(canvas);
  requestAnimationFrame(frame);
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth < innerHeight ? 78 : 70;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
}
addEventListener('resize', resize);
resize();
frame();

// 截圖／除錯用：?shot=play 直接進遊戲
// advance(sec)：不靠影格率，直接把遊戲時間往前推（截圖、自動測試用）
function advance(sec, step = 1 / 30) {
  for (let k = 0; k < sec / step; k++) {
    clock.elapsedTime += step;
    scene.updateMatrixWorld();
    if (shift && (state === 'play' || state === 'ending')) { shift.refreshTargets(); player.update(step * shift.timeScale, clock.elapsedTime); shift.update(step, clock.elapsedTime); }
  }
}
window.__game = { get shift() { return shift; }, startShift, player, camera, hud, branch, audio, advance, renderer, scene, state: () => state };
if (params.get('shot') === 'play') { ready.then(() => startShift()); }
