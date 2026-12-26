import * as THREE from 'three';
import { buildBranch } from './scene/branch.js';
import { setupLighting, addFloorReflection } from './scene/lighting.js';
import { Player } from './game/player.js';
import { Crowd } from './game/crowd.js';
import { EventDeck } from './game/events.js';
import { Projectiles, MoneyRain } from './game/props.js';
import { loadActing } from './characters/person.js';
import { hideClose } from './characters/near-fade.js';
import { LOW, QUALITY, REFLECT } from './game/quality.js';
import { GameAudio } from './audio/sfx.js';
import { VoicePlayer } from './audio/voice.js';
import { Hud } from './ui/hud.js';
import { ENDING_IDS } from './game/ending-ids.js';
import { grab, net } from './load.js';

// 開始上班才用得到的：叫號辦業務、客人反應、珮珮姐、午餐、警察（shift.js 一整包），標題畫面在背景先抓。
// 放在蓋場景之前就開始抓，按下打卡的時候通常已經好了；沒好就在按鈕上說一聲，等抓到再開始（begin）
const shiftCode = grab(() => import('./game/shift.js'));

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('world');
const isTouch = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1.25 : QUALITY === 'mid' ? 1.5 : 1.75));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe1f5);
scene.fog = new THREE.Fog(0xdfeaf0, 30, 70);

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 140);
scene.add(camera);

// 燈光、環境反射、陰影設定都在 scene/lighting.js
const { refreshShadows } = setupLighting(renderer, scene, { low: LOW, touch: isTouch });
refreshShadows();

const branch = buildBranch(scene);
if (REFLECT) addFloorReflection(branch.floor, { skip: branch.mirrorSkip }); // 只有高畫質畫地板倒影（quality.js）
const hud = new Hud();
const audio = new GameAudio();
const voice = new VoicePlayer(audio);
const deck = new EventDeck();
const player = new Player(camera, canvas, branch.colliders);
player.touch.button('goal', () => hud.goalTap?.()); player.touch.button('aside', () => hud.asideTap?.()); // 便利貼：點了自動走過去
const projectiles = new Projectiles(scene);
const money = new MoneyRain(scene);
let crowd = null, shift = null, Shift = null, report = null; // report：日報（ui/report.js），跟 shift 同一包
let state = 'menu', talk = null; // talk：誰能開口、對話框、髒話（src/talk/），不佔首屏

const ready = Promise.all([shiftCode.then((m) => { Shift = m.Shift; report = m.report; }), grab(() => deck.load(import.meta.env.BASE_URL + 'data/events.json')), voice.load(), grab(() => import('./talk/index.js')).then((m) => { talk = m; }), loadActing()]); // 人物動作也先載好：蓄力、丟東西的姿勢沒到，丟回來的東西會從腰間飛出去撞櫃檯

ready.then(() => shiftCode).then((m) => m.warm()); // 上班中才會用到的也先抓：警察、奧客、荒唐事件、亂丟亂砸、對手戲

// 標題畫面背景：慢慢掃過大廳
const menuCam = { t: 0 };
function menuCamera(dt) {
  menuCam.t += dt * 0.08;
  camera.position.set(Math.sin(menuCam.t) * 3, 1.75, 1.6);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(-0.08, Math.sin(menuCam.t) * 0.35, 0);
}

function unlocked() { try { return JSON.parse(localStorage.getItem('guiyuan.endings') || '[]').filter((k) => ENDING_IDS.includes(k)); } catch { return []; } }
function saveEnding(k) { const u = new Set(unlocked()); u.add(k); localStorage.setItem('guiyuan.endings', JSON.stringify([...u])); }
function refreshEndingCount() { document.getElementById('endingCount').textContent = `${unlocked().length}/${ENDING_IDS.length}`; }
refreshEndingCount();

// 開場的群組訊息：每一班不一樣，上過班的話會有人提上一班發生的一件事（report-text.js）。可以略過
const note = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
async function intro() {
  const skip = params.has('shot') || document.getElementById('skipIntro').checked;
  if (!skip) {
    hud.view('opening');
    const ac = new AbortController();
    const onSkip = (e) => { if (e.type === 'click' || e.code === 'Space') ac.abort(); };
    addEventListener('keydown', onSkip); document.getElementById('skip').addEventListener('click', onSkip);
    audio.play('phone_notify');
    const turn = note('guiyuan.opening') ?? 0; note('guiyuan.opening', turn + 1);
    await hud.playOpening(ac.signal, report.openingMsgs(note('guiyuan.last'), turn));
    removeEventListener('keydown', onSkip); document.getElementById('skip').removeEventListener('click', onSkip);
    document.body.classList.add('fresh-in'); setTimeout(() => document.body.classList.remove('fresh-in'), 900); // 「略過」跟「丟」在同一個角落：連點兩下的第二下不要變成丟東西
  }
}
async function begin() {
  await audio.unlock();
  audio.setListener(camera);
  await ready;
  voice.prefetch(['coworker_nag_0', 'cust_angry_0_m', 'cust_angry_0_f', 'call_101', 'call_102', 'call_103']);
  await intro();
  startShift();
}

function startShift() {
  crowd?.list.forEach((c) => crowd.remove(c));
  crowd = new Crowd(scene, branch, deck);
  shift?.sceneplay?.abort();
  if (shift) { for (const p of [shift.coworker, shift.boss, shift.guard]) { scene.remove(p.group); p.dispose(); } scene.remove(shift.ring); shift.ring.material.map.dispose(); shift.sweep(); /* 桌上的東西、抓帳沒找到的 1 元、還沒走掉的外送員 */ shift.police?.dispose(); shift.react.greet?.end(); shift.react.rage?.dispose(); shift.react.notice?.dispose(); }
  shift = new Shift({ startTalk: talk.startTalk, scene, camera, branch, player, crowd, deck, audio, voice, hud, projectiles, money });
  shift.onStaticChange = refreshShadows;
  refreshShadows();
  shift.onEnd = onEnd;
  shift.onPause = pause;
  shift.start({ chill: document.getElementById('chill').checked });
  hud.view('play');
  state = 'play';
  if (params.has('scene')) shift.playScene(params.get('scene'), { place: true });
  if (!player.isTouch && !params.has('shot')) Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
}

function pause() {
  if (state !== 'play') return;
  player.onAction?.('useRelease'); // 按著的動作先放開，暫停中收不到放開鍵
  state = 'paused'; player.enabled = false; // 暫停時按鍵、滑鼠都不作用
  hud.view('paused');
  hush();
  document.exitPointerLock?.();
  const armed = shift?.hand?.gear?.unlocked && !player.isTouch; // 拿過防身用品：把按鍵寫出來
  hud.panel(`<h1>暫停</h1>${armed ? '<p class="fine">防身用品：左鍵出手、R 換彈、滾輪換一把、H 收起來</p>' : ''}
    <div class="row"><button class="primary" id="resume">繼續上班</button><button class="ghost" id="howto2">怎麼玩</button><button class="ghost" id="toMenu">回標題</button></div>`, 'slim');
  document.getElementById('resume').onclick = resume;
  document.getElementById('howto2').onclick = () => { hud.panel(hud.howtoHtml() + '<div class="row"><button class="primary" id="resume">繼續上班</button></div>', 'howto'); document.getElementById('resume').onclick = resume; };
  document.getElementById('toMenu').onclick = () => location.reload();
}
function resume() {
  state = 'play'; player.enabled = true; hud.view('play'); hush();
  if (!player.isTouch && !params.has('shot')) Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
}

// 暫停、切到別的 App：聲音跟字一起停在原位，回來一起接著走。
// 手機接電話、鎖螢幕會把聲音停掉，要玩家點一下才准再開：開不起來就跳暫停選單，不要變成沒有聲音繼續演
const hush = () => { const off = state === 'paused' || document.hidden; audio.freeze(off); voice.freeze(off); };
for (const [on, type] of [[document, 'visibilitychange'], [window, 'pageshow'], [window, 'pagehide'], [window, 'focus']]) on.addEventListener(type, hush);
for (const type of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, () => audio.wake(), { capture: true, passive: true }); // 系統只認這幾種「點了一下」
audio.onBlocked = () => { if (!document.hidden && !params.has('shot')) pause(); };

let lastEnding = null;
function onEnd(key, s) {
  state = 'ending'; lastEnding = key;
  saveEnding(key);
  refreshEndingCount();
  hud.view('ending');
  hud.panel(report.endingHtml(key, s, unlocked().length), 'report');
  note('guiyuan.last', { key, msgs: report.recall(key, s.facts) });
  const free = report.wireSave(key, s, { btn: document.getElementById('share'), box: document.getElementById('saved'), touch: isTouch });
  document.getElementById('again').onclick = async (e) => { e.target.disabled = true; free(); await intro(); startShift(); };
}

// 標題畫面按鈕
let starting = null, stuck = 0; // 載入中再點一次不會開出兩班
const beginNote = document.querySelector('#begin small'), hours = beginNote.textContent;
const tell = () => { beginNote.textContent = !starting ? hours : stuck > 5 && navigator.onLine ? '抓不到檔案，再點一下重新整理' : stuck ? '網路不穩，正在重新連線…' : '準備中…'; };
net.onFail = (n) => { stuck = Math.max(stuck, n); if (starting) tell(); };
document.getElementById('begin').onclick = () => {
  if (starting) { if (stuck > 5 && navigator.onLine) location.reload(); return; }
  stuck = 0; starting = begin().finally(() => { starting = null; tell(); });
  setTimeout(tell, 300); // 一下就好的不用閃字
};
// 開著說明、暫停選單的時候按 Esc＝按那顆「返回」「繼續上班」
addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.repeat) return; const b = document.getElementById('closePanel') ?? document.getElementById('resume'); if (b?.offsetParent) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); } }, true);
document.getElementById('howto').onclick = () => {
  hud.view('ending');
  hud.panel(hud.howtoHtml() + '<div class="row"><button class="ghost" id="closePanel">返回</button></div>', 'howto');
  document.getElementById('closePanel').onclick = () => hud.view('menu');
};
document.getElementById('settingsBtn').onclick = async () => {
  await ready;
  hud.view('ending');
  const seg = (k, label, opts) => `<label>${label}<select data-pref="${k}">${opts.map(([v, t]) => `<option value="${v}"${talk.PREF[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  hud.panel(`<h1>聲音與字幕</h1>
    <label>環境與音效<input type="range" id="vSfx" min="0" max="100" value="90"></label>
    <label>語音<input type="range" id="vVoice" min="0" max="100" value="100"></label>
    ${seg('sub', '字幕', [['head', '頭頂＋下方'], ['bottom', '只用下方']])}
    ${seg('swear', '髒話', [['on', '開'], ['bleep', '消音（叮咚）']])}
    ${seg('calm', '鏡頭晃動', [['off', '正常'], ['on', '減少']])}
    <p class="fine">語音為 AI 合成（Edge 神經語音，原型暫代）。</p>
    <div class="row"><button class="ghost" id="closePanel">返回</button></div>`);
  document.querySelectorAll('[data-pref]').forEach((el) => { el.onchange = () => talk.setPref(el.dataset.pref, el.value); });
  const upd = () => audio.setVolumes({ sfx: vSfx.value / 100, voice: vVoice.value / 100 });
  const [vSfx, vVoice] = ['vSfx', 'vVoice'].map((id) => document.getElementById(id));
  [vSfx, vVoice].forEach((el) => { el.oninput = upd; });
  document.getElementById('closePanel').onclick = () => hud.view('menu');
};
document.getElementById('endingsBtn').onclick = async () => {
  await ready;
  hud.view('ending');
  hud.panel(report.endingsListHtml(unlocked()), 'passbook');
  document.getElementById('closePanel').onclick = () => hud.view('menu');
};

// 人貼到鏡頭上：那一格不畫，不要看到頭的裡面
hideClose(scene, () => (shift ? [...crowd.list, ...(crowd.extras ?? [])].map((c) => c.person).concat((shift.police?.chase?.units ?? []).map((u) => u.p)) : []));

// 主迴圈
const clock = new THREE.Clock();
function frame() {
  const real = clock.getDelta(), dt = Math.min(real, 0.05), t = clock.elapsedTime;
  if (state === 'menu' || !shift) {
    menuCamera(dt);
  } else if (state === 'play' || state === 'ending') {
    voice.step = Math.min(real, 0.5); // 講話照真的時間走，不管影格率和慢動作（talk/director.js）
    shift.refreshTargets();
    player.update(state === 'play' ? dt * shift.timeScale : 0, t);
    shift.update(dt, t);
    voice.step = null;
    zoom(dt);
  }
  audio.update?.(dt);
  shift?.beforeRender?.(renderer);
  renderer.render(scene, camera);
  shift?.afterRender?.(renderer);
  requestAnimationFrame(frame);
}

function zoom(dt) {
  const baseFov = camera.userData.fovOverride ?? shift?.player.autoTarget?.frame?.fov ?? (innerWidth < innerHeight ? 78 : 70); // 直向手機用廣一點；frame：臉和要點的東西要一起看得到，再廣一點（eyes.js）
  const sight = shift?.player.sight ?? 0; // 舉槍瞄準：拉近（weapons.js）
  camera.fov = THREE.MathUtils.damp(camera.fov, baseFov * (1 - 0.36 * sight), sight > 0 ? 16 : 8, dt);
  camera.updateProjectionMatrix();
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
    if (shift && (state === 'play' || state === 'ending')) { shift.refreshTargets(); player.update(step * shift.timeScale, clock.elapsedTime); shift.update(step, clock.elapsedTime); zoom(step); }
  }
}
window.__game = { get shift() { return shift; }, get ending() { return lastEnding; }, get ledger() { return shift?.ledger; }, startShift, player, camera, hud, branch, audio, advance, renderer, scene, state: () => state };
if (params.get('shot') === 'play') { ready.then(() => startShift()); }
