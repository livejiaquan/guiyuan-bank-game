// 保釋過場：第一次被抓不是結束，是代價。警車後座 → 派出所 → 襄理來簽名 → 回分行，一共 17 秒上下，點一下跳到下一段。
// 參考 GTA 的 Busted：人回得來，但是時間沒了、東西被收走、帳記在你頭上。
// 演的時候 shift.update() 只跑這裡（shift.bail），分行整個停住；時間用遊戲的 dt，暫停就跟著停。
// 進派出所那一刻把分行收乾淨（#tidy），所以不管看完還是一路跳過，回來都是同一個狀態。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';
import { prepPerson } from './quality.js';
import { act } from './stage.js';
import { addMotions } from '../characters/motion.js';
import { Choices } from '../scene-play/choices.js';
import { guessSeconds } from '../audio/voice.js';
import '../scene-play/scene.css';
import { BAIL_LINES as L } from './bail-lines.js';

const JUMP = 20, KEEP = 10, CLOSE = 15 * 60 + 30; // 回來時鐘往後跳幾分鐘；至少留幾分鐘給你玩（留不到就直接接打烊）
const LOCK = 60, CALM = 45; // 防身用品被收走幾秒；回來後幾秒內員警不會為了舊事上門
const TIRED = 90; // 剛幫你做完筆錄，派出所人手調不過來：再有人報案，多幾秒才到
const POSE = { acted: true }; // 講話時身體照我們排的動作演，不要換成一般的說話手勢
const TAP = 0.6; // 每一段剛開始這麼久不能跳過，免得連點一次跳兩段
const DESK = { on: true, l: 0.3, r: 0.3, z: 0.4, y: 0.835 }; // 打字的手：y 是手腕離地多高
const AT = new THREE.Vector3(60, 0, 0); // 派出所搭在分行外面看不到的地方
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
function paper(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map, roughness: 0.85, ...o });
}
const words = (x, s, px, X, Y, color = '#1d1d1b') => { x.fillStyle = color; x.font = `900 ${px}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, X, Y); };
const box = (g, m, w, h, d, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o; };
const sheet = (g, m, w, h, x, y, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); g.add(o); return o; };
// 遞水：右手往前伸，左手自然垂著
addMotions({ hand_cup(pose, time) { pose.rx = 0.05; pose.ry = 0.56 + 0.004 * Math.sin(time * 2); pose.rz = 0.42; pose.lean = 0.06; pose.nod = 0.04; },
  // 派出所打字：手腕高度由 #hands 每格量著補，指尖剛好落在鍵盤上；DESK.on 關掉就是停下來聽你講
  desk_type(pose, time) {
    const on = DESK.on ? 1 : 0, a = time * 23, tap = (q) => Math.max(0, Math.sin(q)) * 0.016 * on;
    pose.lx = 0.085; pose.rx = -0.085; pose.lz = DESK.z + 0.006 * Math.sin(time * 5) * on; pose.rz = DESK.z + 0.006 * Math.cos(time * 4.3) * on; pose.ly = DESK.l + tap(a); pose.ry = DESK.r + tap(a * 0.83 + 2);
    pose.lCurl = 0.3 + 0.25 * Math.sin(a) * on; pose.rCurl = 0.3 + 0.25 * Math.sin(a * 0.83 + 2) * on; pose.lean = 0.12; pose.nod += on ? 0.16 : -0.02;
  },
  // 第二次：襄理把百葉窗的繩子往下拉
  pull_cord(pose, time) { const k = smooth((time - 0.15) / 0.7); pose.rx = -0.12; pose.ry = 0.95 - 0.5 * k; pose.rz = 0.3; pose.lean = 0.05 * k; },
});
function toss(g) { g?.removeFromParent(); g?.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); } }); }

// 警車後座：頂篷、後座椅、窗框，前面是隔板和前座。紅藍光是一張會捲動的漸層貼在自發光上，不加燈
function makeCab() {
  const sweep = paper(256, 8, (x) => { const q = x.createLinearGradient(0, 0, 256, 0); for (const [k, c] of [[0, '#101216'], [0.18, '#ff2a3c'], [0.36, '#101216'], [0.6, '#101216'], [0.78, '#2f63ff'], [0.96, '#101216'], [1, '#101216']]) q.addColorStop(k, c); x.fillStyle = q; x.fillRect(0, 0, 256, 8); }).map;
  sweep.wrapS = THREE.RepeatWrapping; const lit = (c, k) => mat(c, { emissive: 0xffffff, emissiveMap: sweep, emissiveIntensity: k });
  const g = new THREE.Group(), roof = lit(0xb9bcbd, 0.42), skin = lit(0x59616b, 0.3), seat = lit(0x3a4654, 0.14), dark = mat(0x2a2f36), bar = mat(0x9aa2aa, { metalness: 0.6, roughness: 0.3 });
  box(g, roof, 3.2, 0.06, 1.7, 0.1, 1.9, 0); box(g, dark, 0.05, 0.07, 1.6, -1.42, 1.85, 0); box(g, mat(0xfff3d0, { emissive: 0xffe9b0, emissiveIntensity: 0.7 }), 0.2, 0.03, 0.12, -0.75, 1.86, 0); // 頂篷、後窗上緣、車內燈
  for (const z of [0.82, -0.82]) { box(g, skin, 2.9, 0.55, 0.06, -0.1, 0.68, z); box(g, dark, 2.9, 0.05, 0.08, -0.1, 0.97, z); box(g, skin, 0.12, 0.95, 0.08, 0.55, 1.4, z); box(g, skin, 0.22, 1.05, 0.1, -1.3, 1.42, z * 0.96).rotation.z = -0.3; box(g, bar, 0.4, 0.03, 0.03, -0.1, 1.74, z * 0.93); }
  box(g, dark, 0.5, 0.05, 1.6, -1.45, 0.97, 0); for (const z of [-0.4, 0.4]) { box(g, seat, 0.2, 0.62, 0.79, -1.0, 0.69, z); box(g, seat, 0.13, 0.17, 0.32, -1.03, 1.08, z); } // 後座椅背、頭枕
  box(g, seat, 0.62, 0.16, 1.58, -0.6, 0.42, 0); box(g, dark, 3, 0.05, 1.64, -0.1, 0.24, 0); // 椅墊、地板
  // 前座隔板：下半鐵板，上半鐵網
  box(g, dark, 0.05, 0.75, 1.6, 0.62, 0.7, 0); box(g, bar, 0.06, 0.04, 1.62, 0.62, 1.09, 0); box(g, bar, 0.06, 0.04, 1.62, 0.62, 1.78, 0); box(g, bar, 0.05, 0.7, 0.04, 0.62, 1.43, 0);
  const net = sheet(g, paper(256, 128, (x) => { x.clearRect(0, 0, 256, 128); x.strokeStyle = '#aab1b8'; x.lineWidth = 3; for (let i = -128; i < 260; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.moveTo(i + 128, 0); x.lineTo(i, 128); x.stroke(); } }, { transparent: true, side: THREE.DoubleSide }), 1.6, 0.68, 0.6, 1.43, 0); net.rotation.y = -Math.PI / 2;
  for (const z of [-0.42, 0.42]) { box(g, seat, 0.16, 0.75, 0.56, 0.86, 0.85, z); box(g, seat, 0.11, 0.18, 0.3, 0.86, 1.33, z); }
  g.userData.sweep = sweep; return g;
}

function makeStation() {
  const g = new THREE.Group(), wall = mat(0xe9ece6), blue = mat(0x1c4fa3), wood = mat(0xb08a5a), steel = mat(0x8a929b, { metalness: 0.4, roughness: 0.4 }), dark = mat(0x23272d), white = mat(0xf6f5ef);
  box(g, mat(0xb9bdb8), 6.4, 0.1, 6, 0, -0.05, -0.4); box(g, wall, 6.4, 3.1, 0.1, 0, 1.5, -2.35); box(g, wall, 0.1, 3.1, 6, -2.4, 1.5, -0.4); box(g, wall, 0.1, 3.1, 6, 2.6, 1.5, -0.4); box(g, mat(0xf3f4f0), 6.4, 0.08, 6, 0, 3.0, -0.4);
  box(g, blue, 6.4, 0.16, 0.02, 0, 1.02, -2.29); // 牆上那條藍線
  // 日光燈：發亮的材質就好，不加燈，所有材質才不用重編
  const tube = new THREE.MeshBasicMaterial({ color: 0xffffff }); for (const x of [-0.7, 0.9]) { box(g, white, 0.34, 0.05, 1.5, x, 2.93, -1.0); box(g, tube, 0.06, 0.05, 1.4, x - 0.08, 2.885, -1.0); box(g, tube, 0.06, 0.05, 1.4, x + 0.08, 2.885, -1.0); }
  // 辦公桌
  box(g, wood, 1.75, 0.05, 0.85, 0.1, 0.74, 0.02); box(g, steel, 1.65, 0.68, 0.04, 0.1, 0.37, -0.1); for (const x of [-0.7, 0.9]) box(g, steel, 0.05, 0.72, 0.7, x, 0.36, 0.02);
  box(g, dark, 0.46, 0.3, 0.03, 0.62, 1.0, -0.12, -0.55); box(g, dark, 0.05, 0.12, 0.05, 0.62, 0.82, -0.14); box(g, dark, 0.22, 0.015, 0.16, 0.62, 0.772, -0.14);
  box(g, dark, 0.4, 0.02, 0.14, 0.16, 0.775, -0.2);
  // 便當：白飯、滷蛋、排骨、青菜
  const bento = new THREE.Group(); bento.position.set(-0.27, 0.768, -0.06); bento.rotation.y = 0.2; g.add(bento);
  box(bento, mat(0xc98f4a), 0.25, 0.045, 0.18, 0, 0.022, 0); box(bento, white, 0.11, 0.02, 0.15, -0.055, 0.047, 0); box(bento, mat(0x8a4a1f), 0.1, 0.025, 0.08, 0.06, 0.05, -0.033, 0.3); box(bento, mat(0x4f8a3a), 0.09, 0.02, 0.055, 0.06, 0.047, 0.045);
  const egg = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), mat(0x9a5f2e)); egg.position.set(-0.05, 0.062, 0.03); bento.add(egg); for (const z of [-0.012, 0.012]) box(bento, mat(0xd9b98a), 0.24, 0.007, 0.007, 0.02, 0.075, z - 0.05, 0.12);
  // 筆錄
  const form = sheet(g, paper(210, 297, (x, w, h) => { x.fillStyle = '#fffdf6'; x.fillRect(0, 0, w, h); words(x, '調查筆錄', 30, w / 2, 32); x.fillStyle = '#9aa0a6'; for (let i = 0; i < 8; i++) x.fillRect(20, 66 + i * 21, i % 3 === 2 ? 110 : 170, 3); x.strokeStyle = '#1d1d1b'; x.strokeRect(20, 236, 170, 44); x.font = `700 17px ${FONT}`; x.fillText('具保人', 54, 258); }), 0.2, 0.28, 0.02, 0.768, 0.18); form.rotation.set(-Math.PI / 2, 0, 0.12);
  const seal = sheet(g, paper(64, 64, (x) => { x.clearRect(0, 0, 64, 64); x.strokeStyle = '#d9141a'; x.lineWidth = 5; x.strokeRect(6, 6, 52, 52); words(x, '林', 34, 32, 34, '#d9141a'); }, { transparent: true }), 0.05, 0.05, 0.075, 0.7705, 0.262); seal.rotation.x = -Math.PI / 2; seal.visible = false;
  // 牆上的東西（派出所是虛構的，不寫地名）
  sheet(g, paper(512, 128, (x, w, h) => { x.fillStyle = '#1c4fa3'; x.fillRect(0, 0, w, h); words(x, '派 出 所', 74, w / 2, h / 2 + 4, '#fff'); }), 1.3, 0.33, 0.35, 1.62, -2.285);
  sheet(g, paper(256, 340, (x, w, h) => { x.fillStyle = '#f6e27a'; x.fillRect(0, 0, w, h); words(x, '接到可疑電話', 34, w / 2, 60); words(x, '先掛斷', 62, w / 2, 150, '#c3161c'); words(x, '再打 165', 50, w / 2, 240, '#1c4fa3'); }), 0.48, 0.64, 1.45, 1.75, -2.285);
  // 門：襄理從這裡進來
  box(g, steel, 0.98, 2.16, 0.03, -1.05, 1.08, -2.29); box(g, mat(0x39424d), 0.86, 2.06, 0.02, -1.05, 1.03, -2.275);
  const door = new THREE.Group(); door.position.set(-1.48, 0, -2.25); g.add(door); box(door, mat(0x7f98a8), 0.86, 2.06, 0.04, 0.43, 1.03, 0); box(door, steel, 0.12, 0.03, 0.05, 0.76, 1.0, 0.03);
  // 時鐘
  const clock = new THREE.Group(); clock.position.set(0.35, 2.17, -2.27); g.add(clock);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 28), dark); rim.rotation.x = Math.PI / 2; clock.add(rim);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.245, 28), paper(256, 256, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); for (let i = 1; i < 13; i++) words(x, String(i), 32, 128 + Math.sin(i * Math.PI / 6) * 98, 130 - Math.cos(i * Math.PI / 6) * 98); })); face.position.z = 0.027; clock.add(face);
  const hand = (w, l, m, z) => { const q = new THREE.Group(); q.position.z = z; box(q, m, w, l, 0.006, 0, l * 0.42, 0); clock.add(q); return q; };
  const hour = hand(0.02, 0.13, dark, 0.034), min = hand(0.013, 0.2, mat(0xc3161c), 0.042);
  // 椅子：員警的、旁邊等做筆錄的
  for (const [x, z, ry] of [[0.16, -0.72, 0], [1.25, 0.24, -0.91]]) { const q = new THREE.Group(); q.position.set(x, 0, z); q.rotation.y = ry; g.add(q); box(q, blue, 0.44, 0.05, 0.42, 0, 0.43, 0); box(q, blue, 0.44, 0.42, 0.04, 0, 0.78, -0.22); for (const a of [-0.19, 0.19]) for (const b of [-0.18, 0.18]) box(q, steel, 0.025, 0.42, 0.025, a, 0.21, b); }
  const set = (m) => { hour.rotation.z = -m / 720 * Math.PI * 2; min.rotation.z = -m / 60 * Math.PI * 2; };
  return Object.assign(g, { userData: { door, seal, set } });
}

// 紗布：頭上繞一圈，額頭一塊
function bandage(p) {
  const head = p._model?.head; if (!head) return;
  const m = mat(0xf7f4ec, { roughness: 0.95 }), g = new THREE.Group(), ring = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.134, 0.055, 20, 1, true), m); m.side = THREE.DoubleSide;
  const ring2 = ring.clone(); ring.position.y = 0.075; ring2.position.y = 0.085; ring2.rotation.z = 0.16; g.add(ring, ring2); box(g, m, 0.07, 0.05, 0.014, 0.035, 0.08, 0.128); g.scale.set(1.02, 1, 1.08); head.add(g);
}

// 第二次被抓：襄理室玻璃裡面的百葉窗。k 0 收起來、1 放到底
export function makeBlinds(scene) {
  const n = 26, m = new THREE.InstancedMesh(new THREE.BoxGeometry(3.5, 0.085, 0.012), mat(0xe4e6e0, { roughness: 0.6 }), n), o = new THREE.Object3D();
  m.position.set(-7, 2.52, 2.36); m.frustumCulled = false; scene.add(m);
  m.userData.set = (k) => { for (let i = 0; i < n; i++) { o.position.y = -i * lerp(0.012, 0.094, smooth(k)); o.rotation.x = lerp(0.2, 1.25, smooth(k * 1.6 - 0.6)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; };
  m.userData.set(0); m.userData.toss = () => { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose(); }; return m;
}

export class Bail {
  // 被架出大廳的路上先把場景搭好，進警車才不會頓一下
  constructor(chase) {
    this.c = chase; this.s = chase.s; this.cab = makeCab(); this.room = makeStation(); this.room.position.copy(AT); this.cab.visible = this.room.visible = false; this.s.scene.add(this.cab, this.room);
    this.rig = { face: new THREE.Vector3(), size: 0.16 }; this.i = -1; this.log = [];
  }

  // 接手：從這一刻起分行停住
  start(u, rival) {
    const s = this.s, P = s.player, o = s.director.cur; if (o && o.role !== 'police') s.director.cutOff(o); // 大廳的閒聊不帶進警車
    s.bail = this; this.u = u; this.copName = s.police.nameOf(u.p) ?? '員警'; this.rival = rival; this.m0 = s.minutes; this.late = s.phase !== 'shift' || s.minutes > CLOSE - KEEP;
    this.m1 = this.late ? Math.max(s.minutes, CLOSE) : Math.max(s.minutes, Math.min(s.minutes + JUMP, CLOSE - KEEP)); this.hurt = null;
    P.enabled = true; P.pace = 0; // 開著才按得到暫停和選項；位置和鏡頭每格都由這裡決定
    s.director.q = []; s.timeScale = 1; s.slowmo = 0; s.audio.setScene?.(0.35, 1);
    this.veil = document.createElement('div'); this.veil.style.cssText = 'position:absolute;inset:0;background:#000;pointer-events:none'; document.getElementById('hud').prepend(this.veil);
    this.tip = document.createElement('div'); this.tip.textContent = P.isTouch ? '點一下略過' : '按 E 略過'; this.tip.style.cssText = 'position:absolute;right:16px;bottom:calc(18px + env(safe-area-inset-bottom));padding:7px 12px;border-radius:14px;background:rgba(10,20,16,.55);color:#fff;font:700 14px/1 inherit;pointer-events:none'; document.getElementById('hud').append(this.tip);
    document.body.classList.add('cuffed'); this.#next();
  }
  get shot() { return ['car', 'station', 'boss', 'door', 'desk'][this.i] ?? null; }

  // ---------- 每格（shift.js 呼叫） ----------
  tick(dt, t) {
    const s = this.s, P = s.player, talking = s.director.cur || s.director.q.length; this.t += dt;
    if (talking && this.t > this.len && (this.over += dt) < 4) this.t = this.len; // 話還沒講完（網路慢，聲音晚到）：這個鏡頭多停一下，不要切到尾巴
    this.now = t; P.pace = 0; P.stick.x = P.stick.y = 0; P.guideT = 0; P.autoTarget = null; s.hud.goal(null);
    if (this.i === 0) this.#car(dt); else if (this.i === 1) this.#station(dt); else if (this.i === 2) this.#boss(dt); else if (this.i === 3) this.#door(dt); else this.#desk(dt);
    s.director.tick(dt); s.voice.update(dt); s.hud.update(dt); if (this.ui) { this.u.p.getHeadPosition(this.rig.face); this.ui.tick(dt); }
    this.#fade(dt); if (this.t >= this.len && !(this.over < 4 && (s.director.cur || s.director.q.length))) this.#next();
  }
  // 點畫面、按任何動作鍵：跳到下一段
  tap() { if (this.t > TAP) { this.log.push(`skip:${this.shot}`); this.#next(); } }

  #next() {
    const s = this.s; if (this.i >= 0) this.#hush(); this.ui?.dispose(); this.ui = null; this.spent = (this.spent ?? 0) + (this.i >= 0 ? this.t : 0); this.i++; this.t = this.over = 0; this.cues = new Set();
    this.log.push(this.shot ?? 'end'); this.dark = this.i !== 2 && this.shot ? 1 : 0; this.#fade(0); // 派出所到襄理進門是同一個鏡頭；最後一段直接接回遊戲
    if (this.i === 0) this.#carIn(); else if (this.i === 1) { this.#tidy(); this.#stationIn(); } else if (this.i === 2) this.#bossIn(); else if (this.i === 3) this.#doorIn(); else if (this.i === 4) this.#deskIn(); else this.#end();
  }
  #fade(dt) { this.dark = Math.max(0, this.dark - dt * 2.6); this.veil.style.opacity = this.dark.toFixed(2); }
  #hush() { const d = this.s.director; d.q = []; if (d.cur) d.cutOff(d.cur); d.pack?.clear?.(); }
  #cue(name, at, fn) { if (this.t >= at && !this.cues.has(name)) { this.cues.add(name); fn(); } }
  #say(name, person, line, o = {}) { return this.s.voice.say({ name, person, text: line[0], tier: 'A', flow: true, chase: true, ...o }); }
  // 這句錄音幾秒：鏡頭照話的長度留，不是話照鏡頭切
  #sec(line, person, speaker) { const v = this.s.voice, k = v.keyForText(line[0], { person, speaker }); return v.manifest[k]?.seconds ?? guessSeconds(line[0]); }
  #cam(eye, yaw, pitch, roll = 0) { const s = this.s, P = s.player, c = s.camera; c.position.copy(eye); c.rotation.set(pitch, yaw, roll); P.pos.set(eye.x, 0, eye.z); P.yaw = yaw; P.pitch = pitch; }
  #look(eye, to, roll = 0) { const dx = to.x - eye.x, dz = to.z - eye.z; this.#cam(eye, Math.atan2(-dx, -dz), Math.atan2(to.y - eye.y, Math.hypot(dx, dz)), roll); }

  // ---------- 1 警車後座 ----------
  #carIn() {
    const s = this.s, w = s.coworker, G = w.group; this.len = Math.max(3.2, 0.95 + this.#sec(L.peipei.wave[0], w)); this.cab.visible = true; if (this.c.car) this.c.car.visible = false;
    for (const o of s.police.officers) o.group.visible = false;
    const d = this.driver = s.police.officers.find((o) => o !== this.u.p) ?? this.u.p; d.sitHeight = 0.42; d.lookAt?.(null); act(d, 'sit_talk'); d.group.visible = true; // 另一位員警開車
    s.peipei.mv.path = []; G.visible = true; G.position.set(0.1, 0, -15.4); G.rotation.y = Math.PI * 0.9; w.lookAt(null); act(w, 'wave'); w.setExpression('happy');
    if (s.branch.anchors.gate.state.open < 1) { s.gateAnim = null; s.branch.anchors.gate.set(1); }
    s.audio.play('door_slide', { volume: 0.9 }); s.audio.play('police_siren_far', { volume: 0.5 }); s.audio.play('car_pull_away', { volume: 1 });
  }
  #car(dt) {
    const s = this.s, t = this.t, k = t / this.len, go = k ** 1.7, on = Math.min(1, k * 3), bump = (Math.sin(t * 13) * 0.007 + Math.sin(t * 5.1) * 0.012) * on, ry = lerp(1.25, 1.72, smooth(k)), eye = V(lerp(0.7, 1.5, go), 1.3 + bump, lerp(-19.4, -26.6, go)), w = s.coworker;
    this.cab.position.copy(eye).setY(0); this.cab.rotation.y = ry; // 車頭朝外，從後車窗看回去
    this.cab.userData.sweep.offset.x = -t * 1.5; // 車頂的紅藍光掃過車裡
    const d = this.driver, q = V(1.12, 0, -0.42).applyAxisAngle(V(0, 1, 0), ry); d.group.position.set(eye.x + q.x, bump, eye.z + q.z); d.group.rotation.y = ry + Math.PI / 2; d.update(dt, this.now);
    this.#look(eye, V(0.1, lerp(1.3, 1.9, k), -15), (Math.sin(t * 2.3) * 0.016 + Math.sin(t * 7.7) * 0.005) * on);
    const turn = 1 - smooth((t - 0.45) / 0.6); if (turn) this.#cam(eye, s.player.yaw + 2.5 * turn, s.player.pitch * (1 - turn) - 0.06 * turn, 0); // 先看到前座隔板，再回頭看分行
    this.c.cuffs(true, 1, bump * 2);
    w.group.rotation.y = Math.atan2(eye.x - w.group.position.x, eye.z - w.group.position.z); w.update(dt, this.now); s.guard.update(dt, this.now); for (const c of s.crowd.list) c.person.update(dt, this.now);
    this.#cue('wave', 0.75, () => { s.audio.setScene?.(0.35, 0.18, 0.3); this.#say('珮珮姐', w, L.peipei.wave[0], POSE); }); // 引擎聲退下去，聽得到她講話
  }

  // ---------- 分行收乾淨 ----------
  #tidy() {
    const s = this.s, c = this.c, pol = s.police, m = s.react.mayhem, W = m.weapons, C = s.crowd, k = s.react.k, pp = s.peipei;
    // 旁邊坐誰：最近一位被你放倒的、嗆過你的、被你打過的，都沒有就隨便一位惹過你的
    // 長輩、抱小孩、移工、被騙的人（武器那套保護名單）不演這個角色，改坐路人；被丟到躺下（flattened）不算弱勢
    const may = (x) => x && !x.abOwner && W && !W.after.protects({ kind: 'customer', customer: Object.create(x, { flattened: { value: false } }), person: x.person });
    const down = W?.after.corpses.map((o) => o.c).filter(may).at(-1), beat = [this.rival, ...C.list].find((x) => x && !x.dead && x.hits && may(x));
    this.hurt = down ?? beat ?? null; const born = this.hurt?.born ?? { seed: 7301, role: 'customer', archetype: 'uncle' };
    if (s.sceneplay) s.sceneplay.abort(); const left = s.svc?.customer, odd = !!left && !!(left.rage || left.abOwner || left.kin || left === s.rusher), sit2 = pp.present && !/^(closed|scene)$/.test(pp.state); if (s.svc) k.endService({ stay: true }); if (s.held) k.drop(); if (s.errand) s.clearErrand(); s.clearDesk();
    if (s.absurd) { const a = s.absurd; for (const e of [...a.active]) { a.finish(e, 'bail'); try { e.dispose?.(); } catch (err) { console.error(err); } } a.active = []; a.stage.reset(); for (const p of [...a.actors]) a.dismiss(p); }
    const keep = { viral: s.react.viral, micUses: s.react.micUses }; s.react.reset(); Object.assign(s.react, keep);
    if (W) { const A = W.after, was = { ...A.count, kept: A.count.kept + A.corpses.length }, logN = A.logN; m.rebind(s, s.react); A.count = was; A.logN = logN; A.cops.seen = was.ended; W.confiscate(LOCK); A.keeper = '警衛阿龍'; A.tired = TIRED; }
    // 員警全部撤走，只留下問你話的這一位
    pol.takeOver(); pol.stage.reset(); pol.officers = pol.officers.filter((o) => o !== this.u.p); for (const o of [...pol.officers]) pol.removeOfficer(o);
    c.reset(); c.jailed = { cues: new Set(['c1', 'c2']), stage: 'escort' }; document.body.classList.add('cuffed');
    Object.assign(pol, { vowed: false, idTaken: true, job: null, present: false, holding: false, level: 1, strikesSeen: pol.strikes, lastVisitMin: this.m1, calls: [], hits: 0, patrols: pol.patrols.filter((x) => x > this.m1 + 5) });
    // 大廳：等號的坐回位子，其他人散了，再補到有生意的樣子
    for (const x of [...C.list]) {
      const stay = x.state === 'waiting' && !x.dead && !x.abOwner && !x.kin && x !== s.rusher && x !== this.hurt && !x.flattened && x.seat && C.waiting.length < 11;
      if (!stay) { if (x.seat) x.seat.taken = null; x.seat = null; x.path = []; x.onArrive = null; C.remove(x); if (x === s.rusher) s.rusher = null; continue; }
      x.path = []; x.onArrive = null; x.rage = null; x.standing = false; this.#seat(x);
    }
    C.timers = []; if (!this.late || C.waiting.length < 4) C.prefill(Math.max(0, (this.late ? 4 : 7) - C.waiting.length));
    // 同事、襄理、警衛
    Object.assign(pp, { state: 'scene', t: 0, dur: 1e9, cust: null, line2: [], orphan: null, offer: null, flinch: 0, hold: 0, wantToilet: false }); pp.mv.path = []; s.coworker.group.position.set(-3, 0, 1.15); s.coworker.lookAt(null); s.coworker.setAction('idle'); pp.agenda = pp.agenda.filter((a) => a.at > this.m1);
    s.guard.group.position.set(3.3, 0, -12.7); s.guard.group.rotation.y = -0.4; s.guard.lookAt(null); s.guard.setAction('arms_crossed');
    s.bossWalker.path = []; s.bossWalker.cb = null; s.boss.lookAt(null); s.boss.setExpression('neutral'); Object.assign(s, { bossState: 'office', bossBusy: false, bossWatch: 0, bossTimer: Math.max(s.bossTimer, 45), bossCd: Math.max(s.bossCd, 60) });
    // 時間跳過去；還沒發生的後果跟著往後延，不要一回來全部一起找上門
    for (const q of s.ledger.queue) q.at += this.m1 - s.minutes; s.minutes = this.m1; k.leds();
    s.ledger.log('police_bail', '由襄理具保領回', { who: '林襄理', boss: 3 });
    // 你被帶走的時候窗口那位：珮珮姐在位子上就由她接過去；她不在，或那位正在發火，就等不到先走。不是你晾著他，不算客訴
    if (left && !left.dead) { const n = s.react.nameOf(left), e = left.event ?? {}, take = sit2 && !odd;
      s.ledger.log(take ? 'peipei_takeover' : 'left_waiting', !take ? `你被帶走之後，${n} 等不到人，先走了` : `你被帶走之後，珮珮姐把 ${n} 接去 2 號${e.cat === '關懷提問與阻詐' ? '，繼續問清楚那筆錢' : '辦完了'}`, { who: n }); }
    if (s.pace) { s.pace.heat = []; s.pace.riotUntil = -1; s.pace.hold = null; s.pace.item = null; s.pace.restAt = Math.max(s.pace.restAt, s.pace.now + 25); }
    s.nextArrival = 10; s.gateAnim = null; s.branch.anchors.gate.set(1); s.camera.userData.fovOverride = undefined; s.onStaticChange?.(); s.refreshTargets?.();
    // 派出所裡的人
    const h = this.sit = prepPerson(createPerson(born)); h.voiceId = this.hurt?.voice ?? 'm'; if (this.hurt) bandage(h); s.scene.add(h.group); // 沒打過人：旁邊是一位等做筆錄的路人
    this.cab.visible = false; this.room.visible = true;
  }
  #seat(x) { x.state = 'waiting'; x.pos.copy(x.seat.pos).setY(0); x.person.group.rotation.y = x.targetYaw = x.seat.face; x.sit = 0; x.fresh = true; x.person.lookAt(null); x.person.setExpression('neutral'); x.person.setAction(x.idleAction ?? 'idle'); }
  #put(p, x, z, ry, name, h = 0) { p.group.visible = true; p.group.position.set(AT.x + x, 0, AT.z + z); p.group.rotation.y = ry; p.sitHeight = h; p.lookAt?.(null); act(p, name); }

  // ---------- 2 派出所：問一句，回一句 ----------
  #stationIn() {
    const s = this.s; this.glare = pick(L.crowd.bandage); this.h = this.hurt ? 0.2 + this.#sec(this.glare, this.sit, this.sit.voiceId) : 0.5; this.at = 0; DESK.on = true; s.audio.setScene?.(0, 1, 0.1); s.boss.group.visible = false;
    this.#put(this.u.p, 0.16, -0.7, 0, 'sit_desk_type', 0.455); this.u.p.setExpression('bored'); this.#put(this.sit, 1.25, 0.25, -0.91, this.hurt ? 'sit_arms_crossed' : 'sit_scroll', 0.455); this.sit.setExpression(this.hurt ? 'angry' : 'neutral');
    this.room.userData.set(this.m0); this.room.userData.door.rotation.y = 0; this.room.userData.seal.visible = false;
    this.q = Math.random() < 0.5 ? 0 : 1; this.keys = 0; this.len = this.h + 0.6 + this.#sec(L.cop.ask[this.q], this.u.p);
  }
  #station(dt) {
    const s = this.s, t = this.t, h = this.h, cop = this.u.p, eye = V(AT.x + 0.02, 1.24, AT.z + 1.2), side = 1 - smooth((t - h + 0.1) / 0.45), q = this.picked ? t - this.at : -1; // 先看到旁邊那位（被你打過的會瞪你、酸你一句），再轉回來回話
    // 你回了話：停下來、看你一眼，講完才繼續打
    if (this.picked) { const a = this.mine + 0.7; DESK.on = q > a; if (q > 0.25 && q < a) cop.lookAt(s.camera.position); else if (q > a) cop.lookAt(V(AT.x + 0.5, 1.0, AT.z - 0.1)); }
    this.#people(dt); this.#hands(1); if (DESK.on && (this.keys += dt) > 0.7) { this.keys = 0; s.audio.play('keyboard', { at: V(AT.x + 0.16, 0.8, AT.z - 0.2), volume: 0.7 }); }
    this.#cam(eye, lerp(-0.03, -0.85, side), lerp(-0.12, -0.1, side) + Math.sin(t * 1.4) * 0.004); this.c.cuffs(true, 1, Math.sin(t * 1.7) * 0.004);
    if (this.hurt) this.#cue('glare', 0.12, () => this.#say(this.hurt.label || `A${this.hurt.number}`, this.sit, this.glare, { speaker: this.sit.voiceId, ...POSE }));
    this.#cue('ask', h + 0.1, () => { this.#say(this.copName, cop, L.cop.ask[this.q], POSE); cop.lookAt(s.camera.position); });
    this.#cue('menu', h + 0.7, () => { this.ui = new Choices(s, this); this.ui.show(L.self[`ask${this.q}`].map(([label]) => ({ label }))); });
    if (this.ui?.open) this.ui.left(this.len - t);
    if (q > this.mine) this.#cue('noted', 0, () => this.#say(this.copName, cop, L.cop.noted[this.chose], POSE));
    this.sit.lookAt(this.hurt || side > 0.5 ? s.camera.position : null);
  }
  pick(i) {
    if (!this.ui?.open || this.i !== 1) return; this.picked = true; this.chose = i; this.at = this.t; this.ui.chosen(i); this.#hush(); this.mine = this.#sec(L.self[`ask${this.q}`][i], null, 'self'); this.len = this.t + this.mine + this.#sec(L.cop.noted[i], this.u.p) + 0.3;
    this.#say('你', null, L.self[`ask${this.q}`][i], { speaker: 'self', own: true, mood: 'complain' }); this.log.push(`pick:${i}`);
  }
  // 量手腕現在多高，差多少補多少：每位員警身高不同，指尖都要碰到鍵盤
  #hands(n) { const p = this.u.p, v = new THREE.Vector3(); for (let i = 0; i < n; i++) { const A = p._model?.arms; if (!A) return; for (const [k, j] of [['l', 0], ['r', 1]]) { A[j].hand.getWorldPosition(v); DESK[k] = clamp(DESK[k] + (DESK.y + (DESK.on ? 0.006 : 0) - v.y) * 0.25, 0, 0.8); } } }
  #people(dt) { for (const p of [this.u.p, this.sit, this.s.boss]) if (p.group.visible) p.update(dt, this.now); }

  // ---------- 3 時鐘快轉，襄理來簽名 ----------
  #bossIn() { const s = this.s, b = s.boss; this.nag = L.boss.nag[s.s.perf ? 0 : pick([0, 1])]; this.sign = Math.max(3.15, 1.4 + this.#sec(L.boss.sorry[0], b)); this.len = this.sign + Math.max(1.55, 0.2 + this.#sec(this.nag, b)); s.boss.group.visible = false; }
  #boss(dt) {
    const s = this.s, t = this.t, R = this.room.userData, b = s.boss, G = b.group, eye = V(AT.x + 0.02, 1.24, AT.z + 1.2), sign = this.sign, free = sign + 1.05;
    // 指針多轉一整圈，最後停在回去的時間
    const k = smooth((t - 0.15) / 1.3), m = lerp(this.m0, this.m1 + 60, k); R.set(k >= 1 ? this.m1 : m); s.hud.clock(Math.min(CLOSE, lerp(this.m0, this.m1, k)), this.m1 >= 15 * 60 + 15);
    if (t < 1.3 && Math.floor(t * 14) !== this.tickN) { this.tickN = Math.floor(t * 14); s.audio.play('o_click', { volume: 0.35, rate: 1.7 }); }
    const see = smooth((t - 1.35) / 0.5), stand = smooth((t - free) / 0.7), zoom = smooth(t / 0.3) * (1 - see), c = s.camera, wide = innerWidth < innerHeight ? 78 : 70;
    this.#cam(eye.setY(1.24 + 0.36 * stand), lerp(lerp(-0.03, -0.1, zoom), 0.2, see), lerp(lerp(-0.12, 0.26, zoom), -0.09, see)); c.userData.fovOverride = c.fov = lerp(wide, 40, zoom); c.updateProjectionMatrix();
    if (t < free) this.c.cuffs(true, 1, -0.12 * zoom);
    this.#cue('in', 1.3, () => { this.#put(b, -1.05, -2.1, 0.3, 'walk'); s.audio.play('door_slide', { at: V(AT.x - 1, 1, AT.z - 2.2), volume: 0.8 }); this.#say('林襄理', b, L.boss.sorry[0], POSE); });
    R.door.rotation.y = -1.9 * smooth((t - 1.2) / 0.35);
    if (t > 1.3) { const w = smooth((t - 1.3) / 0.9); G.position.x = AT.x + lerp(-1.05, -0.62, w); G.position.z = AT.z + lerp(-2.1, -0.62, w); G.rotation.y = lerp(0.3, 0.95, w); }
    this.#cue('bow', 2.2, () => act(b, 'bow'));
    this.#cue('sign', sign, () => { act(b, 'write'); this.#say('林襄理', b, this.nag, POSE); });
    this.#cue('seal', sign + 0.55, () => { R.seal.visible = true; s.audio.play('stamp', { volume: 1 }); });
    this.#cue('free', free, () => { this.c.cuffs(false); s.audio.play('s_metal_1', { volume: 0.8, rate: 1.6 }); act(b, 'angry_point', 'scold'); b.lookAt(s.camera.position); });
    this.#people(dt);
  }

  // ---------- 4 走回分行 ----------
  #doorIn() {
    const s = this.s, b = s.boss; this.c.cuffs(false); this.c.jailed = null; this.#leaveStation(); s.camera.userData.fovOverride = undefined; s.audio.setScene?.(1, 1, 0.2); s.hud.clock(Math.min(CLOSE, this.m1), this.m1 >= 15 * 60 + 15);
    b.group.visible = !s.bossAway; b.sitHeight = 0; b.group.position.set(-0.75, 0, -14.6); b.group.rotation.y = 0; b.lookAt(null); act(b, 'walk');
    const spots = [[0.95, -11.3], [-0.55, -11.1], [1.75, -11.5], [-1.35, -11.6]];
    this.fans = s.crowd.waiting.filter((c) => !s.react.isFragileCust(c) && c.voice !== 'grandma').slice(0, 4);
    this.fans.forEach((c, i) => { c.sit = 0; c.fresh = false; c.pos.set(spots[i][0], 0, spots[i][1]); c.person.group.rotation.y = c.targetYaw = Math.atan2(0.2 - spots[i][0], -14.5 - spots[i][1]); c.person.lookAt(s.camera.position); act(c.person, ['clap', 'cheer', 'film', 'clap'][i]); c.person.setExpression('happy'); });
    // 襄理唸你，或大廳的人虧你：一次一個人講，講完
    // 前面幾鏡都抽到長句子的話，這裡挑短的：整段過場不超過 26 秒
    const left = 25.5 - this.spent - Math.max(2.7, 0.2 + this.#sec(L.peipei.water[0], s.coworker)), back = L.crowd.back.filter((l) => this.fans[0] && 0.2 + this.#sec(l, this.fans[0].person, this.fans[0].voice) <= left);
    const f = Math.random() < 0.5 && back.length && this.fans[0], line = f ? pick(back) : L.boss.nag[2]; this.len = Math.max(2.6, 0.2 + this.#sec(line, f ? f.person : b, f?.voice));
    if (f) this.#say(s.react.nameOf(f), f.person, line, { speaker: f.voice, mood: 'smug' }); else this.#say('林襄理', b, line, POSE);
    s.audio.play('door_chime', { volume: 0.7 }); s.audio.play('claps_few', { volume: 0.9 }); s.audio.play('laugh_small', { volume: 0.9 });
  }
  #door(dt) {
    const s = this.s, k = clamp(this.t / this.len, 0, 1), b = this.t * 8, eye = V(0.25, 1.6 + Math.abs(Math.sin(b)) * 0.03, lerp(-16.0, -13.3, k));
    this.#cam(eye, Math.PI + Math.sin(this.t * 1.9) * 0.1, -0.1, Math.sin(b) * 0.008); if (Math.floor(b / Math.PI) !== this.foot) { this.foot = Math.floor(b / Math.PI); s.audio.play('footstep', { volume: 0.6 }); }
    const q = smooth(k * 1.4 - 0.3); s.boss.group.position.z = lerp(-14.1, -11.2, k); s.boss.group.position.x = lerp(0.1, -2.7, q); s.boss.group.rotation.y = -0.9 * Math.sin(q * Math.PI); s.boss.update(dt, this.now); s.guard.update(dt, this.now); for (const c of this.fans) c.person.lookAt(eye); for (const c of s.crowd.list) c.person.update(dt, this.now);
  }

  // ---------- 5 回到位子 ----------
  #deskIn() {
    const s = this.s, w = s.coworker; this.len = Math.max(2.7, 0.2 + this.#sec(L.peipei.water[0], w)); this.#home(); if (!this.late) this.#note();
    w.group.visible = true; w.group.position.set(-1.0, 0, 1.3); w.setExpression('neutral'); act(w, 'hand_cup'); w.lookAt(s.camera.position);
    const cup = this.cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.027, 0.09, 14), mat(0xfbfbf7)), at = w._model?.arms?.[1]?.hand; cup.position.set(0, -0.08, 0.035); at?.add(cup);
    this.#say('珮珮姐', w, L.peipei.water[0], POSE);
  }
  #desk(dt) {
    const s = this.s, w = s.coworker, k = smooth(this.t / 1.3), b = this.t * 8, eye = V(lerp(1.9, 0, k), 1.62 + Math.abs(Math.sin(b)) * 0.025 * (1 - k), lerp(1.75, 1.05, k)), to = smooth((this.t - 2.0) / 0.6), g = w.group, n = this.#rest;
    w.lookAt(eye); g.rotation.y = Math.atan2(eye.x - g.position.x, eye.z - g.position.z); this.#cam(eye, lerp(Math.atan2(eye.x - g.position.x, eye.z - g.position.z), n[0], to), lerp(-0.16, n[1], to)); w.update(dt, this.now); s.guard.update(dt, this.now); for (const c of s.crowd.list) c.person.update(dt, this.now);
    if (this.cup?.parent) this.cup.quaternion.copy(this.cup.parent.getWorldQuaternion(new THREE.Quaternion()).invert()); // 杯子一直直立
    this.#cue('sip', 1.75, () => { this.#cupOff(); s.audio.play('slurp', { volume: 0.7 }); act(w, 'hands_hips', 'idle'); });
  }
  #cupOff() { toss(this.cup); this.cup = null; }
  // 坐回位子時看哪裡：叫號鈕（紙條貼在上面）
  get #rest() { const a = this.s.branch.anchors.callButton.getWorldPosition(new THREE.Vector3()).add(V(0.03, 0.12, -0.15)); return [Math.atan2(-a.x, 1.05 - a.z), Math.atan2(a.y - 1.62, Math.hypot(a.x, a.z - 1.05))]; }
  // 「本櫃暫停」：貼在叫號鈕上。撕掉（點它或按叫號）才開始叫號
  #note() {
    const s = this.s, a = s.branch.anchors.callButton, g = this.paper = new THREE.Group(); a.getWorldPosition(g.position); g.position.y += 0.05; g.position.z -= 0.01; g.rotation.x = -0.62;
    sheet(g, paper(256, 200, (x, w, h) => { x.fillStyle = '#fffbe6'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c3161c'; x.lineWidth = 10; x.strokeRect(9, 9, w - 18, h - 18); words(x, '本櫃', 62, w / 2, 64, '#c3161c'); words(x, '暫停', 62, w / 2, 136, '#c3161c'); }, { side: THREE.DoubleSide }), 0.21, 0.165, 0, 0, 0);
    box(g, mat(0xd8cfa0, { transparent: true, opacity: 0.75 }), 0.07, 0.022, 0.002, 0, 0.08, 0.002);
    g.userData.interact = { id: 'call', label: '撕掉紙條' }; s.scene.add(g); s.branch.interact.push(g);
    s.note = () => { this.peel(); s.audio.play('paper_flap', { volume: 1 }); s.player.playHands('grab'); s.ledger.log('note_off', ''); return true; };
  }
  peel() { const s = this.s, i = s.branch.interact.indexOf(this.paper); if (i >= 0) s.branch.interact.splice(i, 1); toss(this.paper); this.paper = null; s.note = null; }

  // ---------- 還給你 ----------
  #leaveStation() {
    const s = this.s; if (!this.sit) return; for (const p of [this.sit, this.u.p]) { s.scene.remove(p.group); p.dispose?.(); } this.sit = null; this.room.visible = false; s.police.officers = s.police.officers.filter((o) => o !== this.u.p);
  }
  #home() { // 襄理回辦公室、站起來笑你的人坐回去
    const s = this.s, b = s.boss; b.group.visible = !s.bossAway; b.sitHeight = 0; b.group.position.copy(s.branch.anchors.bossOffice); b.group.rotation.y = Math.PI; b.lookAt(null); b.setAction('arms_crossed'); s.bossWalker.path = []; s.bossWalker.yaw = undefined;
    for (const c of this.fans ?? []) if (s.crowd.list.includes(c) && c.seat) this.#seat(c); this.fans = null;
  }
  #end() {
    const s = this.s, P = s.player, w = s.coworker; this.#leaveStation(); this.#home(); this.c.cuffs(false); this.c.jailed = null;
    if (!this.late && !this.paper) this.#note();
    this.#cupOff(); w.lookAt(null); s.peipei.state = 'scene'; s.peipei.giveBack([]);
    P.pos.set(0, 0, 1.05); this.#cam(V(0, 1.62, 1.05), ...this.#rest); P.pace = 1; P.keys = {}; P.shakeT = 0; P.yk = null; P.stunT = 0;
    this.c.grace = this.c.clock + CALM; s.camera.userData.fovOverride = undefined; s.audio.setScene?.(1, 1, 0.2); document.body.classList.remove('cuffed'); this.tip.remove(); this.veil.remove();
    toss(this.cab); toss(this.room); this.cab = this.room = null; s.bail = null; s.lastGoalKey = ''; s.introT = 0;
    s.hud.clock(Math.min(CLOSE, s.minutes), s.minutes >= 15 * 60 + 15); s.hud.queue(s.s.served, s.crowd.waiting.length);
    if (s.phase === 'closing') { for (const c of s.crowd.waiting) s.crowd.leave(c, { angry: true }); s.closingT = 2.5; } else s.react.notice?.more.back(); // 坐回位子：大廳的人都在看你
  }
  // chase.js 每格叫：打烊了還沒撕，就當作有人幫你收走
  watch() { if (this.paper && this.s.phase !== 'shift') this.peel(); }
  // 演到一半重新開始、換班
  dispose() {
    const s = this.s; this.ui?.dispose(); this.tip?.remove(); this.veil?.remove(); if (this.paper) this.peel(); this.#cupOff(); this.#leaveStation(); toss(this.cab); toss(this.room); this.cab = this.room = null; this.c.jailed = null;
    if (s.bail === this) { s.bail = null; s.player.pace = 1; s.camera.userData.fovOverride = undefined; s.audio.setScene?.(1, 1, 0.1); s.boss.group.visible = true; }
  }
}
