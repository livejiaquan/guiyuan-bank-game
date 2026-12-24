// 人物的演技：講話時手和身體跟著情緒動、站著坐著的小動作、被打到努力站穩、倒下去和爬起來。
// 整包延後載入（person.js 的 loadActing），不佔首屏。每一格由 person.update() 呼叫一次 perform()，
// 直接改這一格「想要的姿勢」；換手勢時設 p._cut，差距由 person.js 用慣性收掉，所以不會跳。
//
// 參考的做法：
//   手勢分「準備 → 出手 → 停住 → 收回」四段、出手對準重音（McNeill、Kendon 對說話手勢的分法）
//   身體先動、手跟上、手腕最後到（動畫的 overlapping action）
//   被打用「重心往哪裡跑，腳就跨到哪裡接住」（雙足機器人的 capture point，GTA 的 Euphoria 看起來會努力站穩也是這個道理）
import * as THREE from 'three';
import { SHIN, SHOULDER_X, SHOULDER_Y, THIGH } from './model.js';
import { rest } from './motion.js';
import './moves.js';

const TAU = Math.PI * 2;
// 演技自己的亂數：不動到遊戲的 Math.random 順序（測試固定亂數時，客人和事件才會跟沒有演技時一樣）
let seed = globalThis.__actSeed ?? Date.now() | 0;
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let v = Math.imul(seed ^ (seed >>> 15), seed | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const easeOut = (v) => 1 - (1 - clamp(v)) ** 3;
const bump = (t, a, b, c, d) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), inverse = new THREE.Matrix4();

// ================= 手勢 =================
// 座標在胸口那根骨頭上：肩膀 (±0.186, 0.514, 0)、臉 (0, 0.735, 0.15)、手臂長 0.53。A 是主要那隻手（寫在 +x 那邊，左撇子整組鏡射）、B 是另一隻。
// 手：[x, y, z, 翻掌, 手腕, 握拳, 食指, 手肘往外]。翻掌 0 虎口朝上、+1.5 掌心朝上、-1.5 掌心朝下；手腕 - 往手背翻
// 每個手勢給「準備」和「出手」兩個姿勢，出手對到重音。r、s 是身體：lean 彎腰、chX 胸口前彎、chY 肩膀轉（- 是主要那隻手往前送）、
// jut 脖子往前伸、nod 低頭、tilt 歪頭、sh 聳肩、hipZ 重心往前、hipX 重心換腳、z 整個人往前站
const FIST = 1, OPEN = -0.05, SOFT = 0.22;
const HIP_HAND = [0.205, 0.085, 0.045, -0.5, 0.9, 0.55, 0, 0.95]; // 叉腰
const DOWN_FIST = [0.245, 0.04, 0.10, 0.1, 0.1, FIST, 0, 0.35];
const LOOSE = [0.225, 0.02, 0.07, 0, 0, SOFT, 0, 0.1];

const G = {
  // ---- 罵人 ----
  jab: { // 食指連點你
    A: [[0.22, 0.50, 0.23, -0.6, -0.30, FIST, 1, 0.15], [0.18, 0.55, 0.60, -0.9, 0, FIST, 1, 0]], B: [DOWN_FIST, DOWN_FIST], aim: 1, hold: 0.45,
    r: { lean: 0.10, chX: -0.02, chY: 0.04, jut: 0.01, nod: -0.05, sh: 0.012 }, s: { lean: 0.27, chX: 0.10, chY: -0.48, jut: 0.05, nod: 0.02, sh: 0.02, hipZ: 0.05 }, z: 0.12 },
  thrust: { once: 2.75, hit: 0.42, z: 0.24, zAt: 0.12, aim: 1, keys: [ // 整隻手臂伸直指到你臉前面，停住，收回去再連點三下
    [0, { A: [0.23, 0.42, 0.22, -0.4, 0, FIST, 0.6, 0.2], B: DOWN_FIST, s: { lean: 0.05, nod: -0.05 } }],
    [0.28, { A: [0.27, 0.56, 0.12, -0.6, -0.4, FIST, 1, 0.5], B: DOWN_FIST, k: 0.2, s: { lean: 0.0, chX: -0.07, chY: 0.24, nod: -0.10, sh: 0.03 } }],
    [0.42, { A: [0.18, 0.55, 0.60, -0.95, 0, FIST, 1, 0], B: [0.25, 0.10, 0.02, 0.1, 0.1, FIST, 0, 0.6], k: 1, s: { lean: 0.36, chX: 0.13, chY: -0.72, jut: 0.06, sh: 0.02, hipZ: 0.07 } }],
    [1.05, { A: [0.18, 0.55, 0.60, -0.95, 0, FIST, 1, 0], B: [0.25, 0.10, 0.02, 0.1, 0.1, FIST, 0, 0.6], k: 1, s: { lean: 0.38, chX: 0.11, chY: -0.62, jut: 0.06, tilt: 0.05, sh: 0.02, hipZ: 0.07 } }],
    [1.22, { A: [0.22, 0.52, 0.30, -0.9, -0.3, FIST, 1, 0.1], B: DOWN_FIST, k: 0.9, s: { lean: 0.30, chX: 0.04, chY: -0.14, jut: 0.04 } }],
    [1.33, { A: [0.18, 0.55, 0.60, -0.95, 0.05, FIST, 1, 0], B: DOWN_FIST, k: 1, s: { lean: 0.35, chX: 0.12, chY: -0.62, jut: 0.06, nod: 0.05, hipZ: 0.06 } }],
    [1.50, { A: [0.21, 0.53, 0.36, -0.9, -0.25, FIST, 1, 0.1], B: DOWN_FIST, k: 0.95, s: { lean: 0.33, chX: 0.06, chY: -0.22, jut: 0.05 } }],
    [1.60, { A: [0.18, 0.55, 0.60, -0.95, 0.05, FIST, 1, 0], B: DOWN_FIST, k: 1, s: { lean: 0.35, chX: 0.12, chY: -0.62, jut: 0.06, nod: 0.05, hipZ: 0.06 } }],
    [1.77, { A: [0.21, 0.53, 0.36, -0.9, -0.25, FIST, 1, 0.1], B: DOWN_FIST, k: 0.95, s: { lean: 0.34, chX: 0.06, chY: -0.22, jut: 0.05 } }],
    [1.88, { A: [0.18, 0.55, 0.60, -0.95, 0.05, FIST, 1, 0], B: DOWN_FIST, k: 1, s: { lean: 0.37, chX: 0.14, chY: -0.72, jut: 0.065, nod: 0.05, hipZ: 0.07 } }],
    [2.75, { A: [0.19, 0.54, 0.57, -0.95, 0, FIST, 1, 0], B: DOWN_FIST, k: 1, s: { lean: 0.34, chX: 0.09, chY: -0.56, jut: 0.06, tilt: 0.06, hipZ: 0.06 } }],
  ] },
  planted: { // 一手撐在檯面上，另一手越過櫃檯指著你
    A: [[0.23, 0.52, 0.30, -0.8, -0.25, FIST, 1, 0.1], [0.18, 0.55, 0.60, -0.95, 0.05, FIST, 1, 0]], B: [[0.25, 0.13, 0.44, -1.45, -0.75, OPEN, 0, 0.5], [0.25, 0.12, 0.45, -1.45, -0.8, OPEN, 0, 0.6]], desk: 1, aim: 1, hold: 0.6,
    r: { lean: 0.28, chX: 0.06, chY: -0.12, jut: 0.03, sh: 0.02, hipZ: 0.04 }, s: { lean: 0.36, chX: 0.16, chY: -0.62, jut: 0.06, tilt: 0.05, sh: 0.025, hipZ: 0.06 }, z: 0.22 },
  slap: { // 手掌拍櫃檯
    A: [[0.25, 0.70, 0.20, -1.2, -0.5, OPEN, 0, 0.35], [0.15, 0.12, 0.52, -1.5, -0.55, OPEN, 0, 0.25]], B: [[0.21, 0.13, 0.42, -1.4, -0.7, OPEN, 0, 0.3], [0.22, 0.12, 0.44, -1.4, -0.7, OPEN, 0, 0.4]], desk: 1, slow: 1, hold: 0.6,
    r: { lean: 0.10, chX: -0.08, chY: 0.16, nod: -0.08, sh: 0.03 }, s: { lean: 0.38, chX: 0.14, chY: -0.18, jut: 0.05, nod: -0.16, sh: 0.02, hipZ: 0.06, lift: -0.012 }, z: 0.24 },
  slapHand: { // 沒有櫃檯：手背拍自己手心
    A: [[0.23, 0.56, 0.25, 0.9, -0.3, OPEN, 0, 0.2], [0.035, 0.335, 0.335, 1.35, 0.1, OPEN, 0, 0.2]], B: [[0.07, 0.28, 0.33, 1.45, -0.1, OPEN, 0, 0.1], [0.05, 0.27, 0.33, 1.45, -0.1, OPEN, 0, 0.1]], slow: 1,
    r: { lean: 0.04, chX: -0.03, nod: -0.07, sh: 0.02 }, s: { lean: 0.15, chX: 0.10, jut: 0.045, nod: 0.09 }, z: 0.05 },
  open: { // 雙手一攤「啊不然咧」
    A: [[0.17, 0.33, 0.25, 0.5, 0.1, SOFT, 0, 0], [0.42, 0.39, 0.25, 1.45, -0.45, OPEN, 0, 0]], B: [[0.17, 0.32, 0.25, 0.5, 0.1, SOFT, 0, 0], [0.41, 0.36, 0.26, 1.45, -0.45, OPEN, 0, 0]], hold: 0.75,
    r: { lean: 0.07, chX: 0.04, nod: 0.04 }, s: { lean: -0.01, chX: -0.07, jut: 0.05, nod: -0.10, tilt: 0.15, sh: 0.042, hipX: 0.03 } },
  akimbo: { // 叉腰前傾
    A: [HIP_HAND, HIP_HAND], B: [HIP_HAND, HIP_HAND], hold: 0.4,
    r: { lean: 0.08, chX: 0.0, jut: 0.02, nod: -0.05, chY: 0.05, hipX: -0.025, sh: 0.01 }, s: { lean: 0.27, chX: 0.10, jut: 0.065, nod: -0.13, chY: -0.10, hipX: 0.025, tilt: 0.06, sh: 0.022 }, z: 0.08 },
  chop: { // 手刀一字一下，切在另一手掌心
    A: [[0.18, 0.56, 0.24, 0.15, -0.15, OPEN, 0, 0.15], [0.09, 0.335, 0.40, 0.25, 0.1, OPEN, 0, 0.1]], B: [[0.09, 0.27, 0.37, 1.35, -0.1, OPEN, 0, 0], [0.08, 0.255, 0.37, 1.35, -0.1, OPEN, 0, 0]],
    r: { lean: 0.05, nod: -0.05, chY: 0.05, sh: 0.008 }, s: { lean: 0.13, chX: 0.07, nod: 0.11, chY: -0.10, jut: 0.03 }, z: 0.04 },
  rage: { // 兩個拳頭壓在胸前往下頓
    A: [[0.20, 0.44, 0.27, 0.2, 0, FIST, 0, 0.35], [0.19, 0.27, 0.33, 0.2, 0.15, FIST, 0, 0.45]], B: [[0.20, 0.44, 0.27, 0.2, 0, FIST, 0, 0.35], [0.19, 0.27, 0.33, 0.2, 0.15, FIST, 0, 0.45]], shake: 0.006,
    r: { lean: 0.04, chX: -0.05, nod: -0.14, sh: 0.05 }, s: { lean: 0.20, chX: 0.15, nod: 0.02, jut: 0.06, sh: 0.035, lift: -0.02 }, z: 0.06 },
  crowd: { // 手往旁邊一揮、轉頭找人評理，再轉回來瞪你
    A: [[0.20, 0.40, 0.28, 0.4, 0, SOFT, 0, 0], [0.47, 0.50, 0.14, 1.2, -0.35, OPEN, 0, 0]], B: [HIP_HAND, HIP_HAND], hold: 0.85, look: 1.15,
    r: { lean: 0.07, jut: 0.02 }, s: { lean: 0.02, chX: -0.03, chY: 0.34, twist: 0.12, sh: 0.02, hipX: 0.03, nod: -0.04 } },
  pound: { // 捏著存摺敲桌面
    A: [[0.21, 0.42, 0.30, -0.1, -0.3, 0.7, 0, 0.3], [0.15, 0.17, 0.45, -0.1, 0.25, 0.7, 0, 0.3]], B: [[0.21, 0.13, 0.40, -1.4, -0.7, OPEN, 0, 0.3], [0.21, 0.13, 0.40, -1.4, -0.7, OPEN, 0, 0.3]], desk: 1, book: 1, side: -1,
    r: { lean: 0.15, chY: 0.05, nod: -0.05, sh: 0.02 }, s: { lean: 0.25, chX: 0.08, chY: -0.08, nod: 0.06, jut: 0.035 }, z: 0.13 },
  sleeves: { once: 2.0, z: 0.16, keys: [ // 捲袖子，往前逼一步
    [0, { A: LOOSE, B: LOOSE, s: { nod: -0.05 } }],
    [0.28, { A: [0.02, 0.20, 0.31, -0.6, 0.3, 0.75, 0, 0.35], B: [0.115, 0.19, 0.30, -0.2, 0, FIST, 0, 0.1], s: { nod: 0.14, chY: -0.10, lean: 0.05 } }],
    [0.58, { A: [-0.155, 0.27, 0.19, -0.6, 0.3, 0.8, 0, 0.45], B: [0.125, 0.23, 0.33, -0.2, 0, FIST, 0, 0.1], s: { nod: 0.05, chY: -0.18, lean: 0.05, sh: 0.02 } }],
    [0.86, { A: [0.115, 0.19, 0.30, -0.2, 0, FIST, 0, 0.1], B: [0.02, 0.20, 0.31, -0.6, 0.3, 0.75, 0, 0.35], s: { nod: 0.10, chY: 0.10, lean: 0.07 } }],
    [1.14, { A: [0.125, 0.23, 0.33, -0.2, 0, FIST, 0, 0.1], B: [-0.155, 0.27, 0.19, -0.6, 0.3, 0.8, 0, 0.45], s: { nod: -0.05, chY: 0.18, lean: 0.10, sh: 0.02 } }],
    [1.44, { A: [0.25, 0.10, 0.15, 0.1, 0.1, FIST, 0, 0.5], B: [0.25, 0.10, 0.15, 0.1, 0.1, FIST, 0, 0.5], s: { nod: -0.12, lean: 0.22, chX: 0.06, jut: 0.06, sh: 0.04 } }],
    [2.0, { A: [0.25, 0.08, 0.13, 0.1, 0.1, FIST, 0, 0.5], B: [0.25, 0.08, 0.13, 0.1, 0.1, FIST, 0, 0.5], s: { nod: -0.12, lean: 0.20, chX: 0.04, jut: 0.05, sh: 0.03 } }],
  ] },
  turnback: { once: 3.1, free: 1, path: [[0, 0, 0], [0.35, 0, 0], [1.15, -0.42, 2.35], [1.55, -0.46, 2.45], [2.05, -0.12, 0.15], [2.4, 0.02, 0], [3.1, 0.04, 0]], look: [0.2, 1.62], keys: [ // 甩手轉身走兩步，又氣不過回頭補一句
    [0, { A: [0.17, 0.46, 0.26, -0.6, 0, SOFT, 0, 0.1], B: LOOSE, s: { nod: -0.05 } }],
    [0.30, { A: [0.40, 0.52, 0.26, -1.0, -0.5, OPEN, 0, 0.1], B: LOOSE, s: { chX: -0.05, nod: -0.12, tilt: 0.10, sh: 0.02 } }],
    [0.75, { A: [0.27, 0.05, 0.02, 0, 0, SOFT, 0, 0.1], B: LOOSE, s: { lean: 0.07, nod: 0.12 } }],
    [1.45, { A: [0.24, 0.03, 0.10, 0, 0, 0.6, 0, 0.1], B: LOOSE, s: { lean: 0.04, nod: -0.10, sh: 0.03 } }],
    [1.95, { A: [0.24, 0.58, 0.20, -0.7, -0.3, FIST, 1, 0.3], B: DOWN_FIST, s: { lean: 0.08, chY: 0.10, nod: -0.06 } }],
    [2.12, { A: [0.13, 0.56, 0.50, -0.95, 0.1, FIST, 1, 0.1], B: DOWN_FIST, s: { lean: 0.22, chX: 0.10, chY: -0.26, jut: 0.06, nod: 0.03, sh: 0.02 } }],
    [2.34, { A: [0.16, 0.54, 0.40, -0.9, -0.1, FIST, 1, 0.1], B: DOWN_FIST, s: { lean: 0.17, chX: 0.07, chY: -0.16, jut: 0.05, sh: 0.02 } }],
    [2.52, { A: [0.13, 0.55, 0.50, -0.95, 0.1, FIST, 1, 0.1], B: DOWN_FIST, s: { lean: 0.23, chX: 0.11, chY: -0.26, jut: 0.06, nod: 0.05, sh: 0.02 } }],
    [3.1, { A: [0.15, 0.52, 0.44, -0.9, 0, FIST, 1, 0.1], B: DOWN_FIST, s: { lean: 0.18, chX: 0.07, chY: -0.2, jut: 0.05, sh: 0.02 } }],
  ] },
  // ---- 生氣（沒那麼兇） ----
  wag: { // 食指豎起來左右搖「不是這樣算的」
    A: [[0.27, 0.53, 0.27, -0.1, -0.1, FIST, 1, 0], [0.13, 0.55, 0.31, -0.5, 0.05, FIST, 1, 0]], B: [HIP_HAND, HIP_HAND], hold: 0.1,
    r: { chY: 0.04, tilt: -0.07, nod: -0.05, lean: 0.05 }, s: { chY: -0.07, tilt: 0.08, nod: 0.03, lean: 0.09, jut: 0.03 } },
  wrist: { // 點自己手錶
    A: [[0.05, 0.47, 0.28, -0.9, -0.2, FIST, 1, 0.5], [-0.045, 0.37, 0.30, -1.0, 0.3, FIST, 1, 0.55]], B: [[0.03, 0.34, 0.29, -1.3, 0.1, 0.7, 0, 0.35], [0.03, 0.33, 0.29, -1.3, 0.1, 0.7, 0, 0.35]],
    r: { lean: 0.05, nod: -0.06 }, s: { lean: 0.11, nod: 0.10, chX: 0.05, jut: 0.02 } },
  fling: { // 甩手「算了啦」
    A: [[0.10, 0.42, 0.27, -0.9, 0.35, SOFT, 0, 0.2], [0.37, 0.47, 0.33, -1.1, -0.65, OPEN, 0, 0.1]], B: [LOOSE, LOOSE], hold: 0.35,
    r: { chY: -0.12, nod: 0.05, lean: 0.04 }, s: { chY: 0.14, nod: -0.10, tilt: 0.12, chX: -0.03, hipX: 0.025 } },
  temple: { // 指自己太陽穴
    A: [[0.24, 0.62, 0.19, -0.3, 0.2, FIST, 1, 0.4], [0.175, 0.725, 0.105, -0.3, 0.35, FIST, 1, 0.6]], B: [HIP_HAND, HIP_HAND], hold: 0.5,
    r: { lean: 0.06, tilt: -0.04 }, s: { lean: 0.12, tilt: -0.12, nod: 0.06, jut: 0.04 } },
  count: { // 一條一條數給你聽
    A: [[0.13, 0.45, 0.31, -0.8, -0.1, FIST, 1, 0.3], [0.035, 0.385, 0.34, -0.9, 0.25, FIST, 1, 0.35]], B: [[0.07, 0.33, 0.33, 1.1, 0, OPEN, 0, 0], [0.065, 0.32, 0.33, 1.1, 0, OPEN, 0, 0]],
    r: { nod: 0.02, lean: 0.06 }, s: { nod: 0.13, lean: 0.10, chX: 0.04 } },
  // ---- 碎念 ----
  half: { // 一手掌心朝上掂一掂
    A: [[0.23, 0.27, 0.26, 0.7, 0, SOFT, 0, 0], [0.31, 0.37, 0.30, 1.35, -0.3, 0.08, 0, 0]], B: [LOOSE, LOOSE], hold: 0.35,
    r: { nod: 0.05, hipX: -0.02 }, s: { nod: -0.05, tilt: 0.11, sh: 0.018, chY: -0.07, hipX: 0.02 } },
  crossed: { // 抱胸搖頭
    A: [[-0.105, 0.275, 0.175, -0.9, 0.1, 0.35, 0, 0.5], [-0.105, 0.285, 0.175, -0.9, 0.1, 0.35, 0, 0.5]], B: [[-0.105, 0.325, 0.150, -0.9, 0.1, 0.4, 0, 0.45], [-0.105, 0.335, 0.150, -0.9, 0.1, 0.4, 0, 0.45]], hold: 0.3, headshake: 0.12,
    r: { hipX: -0.03, chX: 0.02 }, s: { hipX: 0.03, nod: -0.09, tilt: 0.09, sh: 0.022, chX: -0.03 } },
  neck: { // 手搭後頸，煩
    A: [[0.20, 0.70, -0.02, 0.4, 0.7, 0.4, 0, 0.9], [0.165, 0.665, -0.045, 0.4, 0.8, 0.5, 0, 0.9]], B: [LOOSE, HIP_HAND], hold: 0.5,
    r: { nod: 0.14, tilt: -0.08 }, s: { nod: -0.04, tilt: -0.14, chY: 0.10, sh: 0.012 } },
  // ---- 拜託 ----
  clasp: { // 雙手合十拜託
    A: [[0.034, 0.43, 0.27, 0, -0.95, OPEN, 0, 0.35], [0.034, 0.36, 0.33, 0, -0.75, OPEN, 0, 0.35]], B: [[0.034, 0.43, 0.27, 0, -0.95, OPEN, 0, 0.35], [0.034, 0.36, 0.33, 0, -0.75, OPEN, 0, 0.35]],
    r: { lean: 0.08, nod: -0.08, sh: 0.012 }, s: { lean: 0.21, chX: 0.08, nod: 0.10, tilt: 0.06 }, z: 0.04 },
  reach: { // 手心朝上伸過來
    A: [[0.18, 0.31, 0.26, 0.9, 0, 0.1, 0, 0], [0.15, 0.40, 0.43, 1.4, -0.2, OPEN, 0, 0]], B: [[0.06, 0.40, 0.17, -0.9, 0.2, SOFT, 0, 0.4], [0.05, 0.42, 0.16, -0.9, 0.2, SOFT, 0, 0.4]], hold: 0.5,
    r: { lean: 0.08, nod: 0.02 }, s: { lean: 0.19, chX: 0.06, nod: -0.10, tilt: 0.12, jut: 0.03 }, z: 0.04 },
  heart: { // 手按胸口
    A: [[0.12, 0.34, 0.24, -0.8, 0.1, 0.1, 0, 0.3], [0.045, 0.415, 0.155, -0.9, 0.25, 0.06, 0, 0.5]], B: [LOOSE, [0.24, 0.24, 0.27, 1.2, -0.2, 0.05, 0, 0]], hold: 0.7,
    r: { lean: 0.05 }, s: { lean: 0.13, nod: 0.07, tilt: 0.10, chX: 0.05, sh: 0.012 } },
  // ---- 得意、酸人 ----
  chin: { // 抱胸抬下巴
    A: [[-0.105, 0.275, 0.175, -0.9, 0.1, 0.35, 0, 0.5], [-0.105, 0.285, 0.175, -0.9, 0.1, 0.35, 0, 0.5]], B: [[-0.105, 0.325, 0.150, -0.9, 0.1, 0.4, 0, 0.45], [-0.105, 0.335, 0.150, -0.9, 0.1, 0.4, 0, 0.45]], hold: 0.6,
    r: { chX: -0.05, nod: -0.08, hipX: -0.03, lean: -0.03 }, s: { chX: -0.07, nod: -0.20, tilt: -0.10, hipX: 0.03, lean: -0.05, sh: 0.012 } },
  thumb: { // 大拇指比自己
    A: [[0.20, 0.42, 0.25, 0.4, 0, 0.9, 0, 0.3], [0.115, 0.43, 0.19, 0.7, 0.3, 0.95, 0, 0.55]], B: [HIP_HAND, HIP_HAND], hold: 0.55,
    r: { chX: -0.02 }, s: { chX: -0.09, nod: -0.15, tilt: -0.07, chY: 0.08, lean: -0.03 } },
  flick: { // 手背掃兩下，懶得理你
    A: [[0.18, 0.44, 0.28, -0.9, 0.55, 0.3, 0, 0.1], [0.25, 0.50, 0.36, -1.0, -0.6, 0.02, 0, 0]], B: [LOOSE, LOOSE], hold: 0.15,
    r: { nod: -0.10, tilt: -0.05, hipX: -0.03, lean: -0.02 }, s: { nod: -0.15, tilt: -0.12, chY: 0.07, hipX: -0.03, lean: -0.03 } },
  // ---- 客氣 ----
  front: { // 兩手交疊在前面，微微點頭
    A: [[0.03, 0.15, 0.225, -0.8, 0.1, 0.3, 0, 0.15], [0.03, 0.17, 0.23, -0.8, 0.1, 0.3, 0, 0.15]], B: [[0.02, 0.13, 0.20, -0.8, 0.1, 0.35, 0, 0.15], [0.02, 0.15, 0.205, -0.8, 0.1, 0.35, 0, 0.15]], hold: 0.1,
    r: { lean: 0.03 }, s: { lean: 0.11, chX: 0.05, nod: 0.17 } },
  offer: { // 掌心朝上請
    A: [[0.19, 0.26, 0.25, 0.7, 0, 0.12, 0, 0], [0.27, 0.36, 0.36, 1.25, -0.2, 0.03, 0, 0]], B: [LOOSE, LOOSE], hold: 0.5,
    r: { nod: 0.02 }, s: { nod: 0.06, tilt: 0.07, chY: -0.07, lean: 0.06 } },
  // ---- 害怕 ----
  guard: { // 兩手擋在前面
    A: [[0.17, 0.52, 0.27, -1.0, -0.9, OPEN, 0, 0.1], [0.20, 0.55, 0.36, -1.0, -1.05, OPEN, 0, 0.1]], B: [[0.16, 0.45, 0.29, -1.0, -0.9, OPEN, 0, 0.1], [0.19, 0.48, 0.38, -1.0, -1.05, OPEN, 0, 0.1]], hold: 0.6, shake: 0.007,
    r: { lean: -0.05, chX: 0.12, sh: 0.05, nod: 0.03, lift: -0.02 }, s: { lean: -0.13, chX: 0.15, sh: 0.06, nod: 0.03, tilt: 0.08, lift: -0.035, hipZ: -0.05 }, z: -0.14 },
  clutch: { // 抓著自己胸口，手指發抖
    A: [[0.08, 0.40, 0.18, -0.6, 0.2, 0.7, 0, 0.35], [0.05, 0.44, 0.16, -0.6, 0.3, 0.8, 0, 0.4]], B: [[0.05, 0.36, 0.19, -0.7, 0.2, 0.6, 0, 0.3], [0.03, 0.40, 0.18, -0.7, 0.2, 0.7, 0, 0.3]], hold: 0.7, shake: 0.006,
    r: { chX: 0.10, sh: 0.04, lean: -0.03 }, s: { chX: 0.14, sh: 0.055, lean: -0.08, nod: 0.05, hipZ: -0.03 }, z: -0.10 },
  shaky: { // 抖著手指過來
    A: [[0.16, 0.45, 0.27, -0.7, -0.1, FIST, 0.8, 0.2], [0.14, 0.52, 0.43, -0.8, 0.1, FIST, 1, 0.1]], B: [[0.05, 0.38, 0.18, -0.7, 0.2, 0.6, 0, 0.3], [0.04, 0.41, 0.17, -0.7, 0.2, 0.7, 0, 0.3]], hold: 0.7, shake: 0.010, aim: 0.6,
    r: { lean: -0.05, chX: 0.09, sh: 0.04 }, s: { lean: -0.10, chX: 0.08, sh: 0.05, nod: -0.04, hipZ: -0.05 }, z: -0.12 },
  // ---- 講悄悄話 ----
  cup: { // 手遮嘴邊湊過去
    A: [[0.22, 0.57, 0.20, 0.2, -0.1, 0.1, 0, 0.3], [0.195, 0.615, 0.225, 0.25, -0.1, 0.08, 0, 0.35]], B: [LOOSE, LOOSE], hold: 0.9,
    r: { lean: 0.12, chY: 0.05 }, s: { lean: 0.22, chX: 0.10, chY: 0.10, jut: 0.03, tilt: -0.12, nod: 0.05, sh: 0.018 }, z: 0.06 },
  glance: { // 先左右看有沒有人在聽
    A: [[0.14, 0.60, 0.21, 0.2, -0.2, 0.1, 0, 0.3], [0.195, 0.605, 0.225, 0.25, -0.1, 0.08, 0, 0.35]], B: [LOOSE, LOOSE], hold: 0.8, peek: 0.75,
    r: { lean: 0.10, sh: 0.02 }, s: { lean: 0.18, chX: 0.09, sh: 0.03, nod: 0.05 }, z: 0.05 },
  sly: { // 手壓低，用拇指偷比旁邊
    A: [[0.19, 0.38, 0.26, 0.1, 0, 0.9, 0, 0.1], [0.26, 0.47, 0.25, 0.2, -0.2, 0.95, 0, 0.2]], B: [LOOSE, LOOSE], hold: 0.6,
    r: { lean: 0.10 }, s: { lean: 0.17, chX: 0.09, tilt: 0.12, nod: 0.07, chY: 0.08 }, z: 0.05 },
  // ---- 開心 ----
  spread: { // 張開手
    A: [[0.20, 0.32, 0.26, 0.6, 0, SOFT, 0, 0], [0.43, 0.52, 0.24, 1.2, -0.3, OPEN, 0, 0]], B: [[0.20, 0.32, 0.26, 0.6, 0, SOFT, 0, 0], [0.42, 0.50, 0.24, 1.2, -0.3, OPEN, 0, 0]], hold: 0.45,
    r: { lift: -0.012, nod: 0.03 }, s: { chX: -0.08, nod: -0.10, lift: 0.004, tilt: 0.08, sh: 0.02 } },
  claps: { // 邊講邊拍手
    A: [[0.14, 0.40, 0.29, 0.1, -0.3, OPEN, 0, 0.2], [0.022, 0.40, 0.31, 0.1, -0.3, OPEN, 0, 0.2]], B: [[0.14, 0.40, 0.29, 0.1, -0.3, OPEN, 0, 0.2], [0.022, 0.40, 0.31, 0.1, -0.3, OPEN, 0, 0.2]],
    r: { nod: -0.05, lean: 0.02 }, s: { nod: 0.07, lean: 0.07, hipX: 0.015 } },
  thumbup: { // 比讚
    A: [[0.20, 0.38, 0.26, 0, 0, 0.9, 0, 0.1], [0.19, 0.49, 0.38, 0, -0.1, 0.98, 0, 0.1]], B: [LOOSE, LOOSE], hold: 0.7,
    r: { nod: 0.02 }, s: { nod: 0.08, tilt: 0.10, lean: 0.07, chY: -0.10 } },
  // ---- 平常 ----
  roll: { // 手腕繞著講
    A: [[0.20, 0.31, 0.27, 0.2, 0.15, SOFT, 0, 0], [0.27, 0.38, 0.32, 0.9, -0.25, 0.1, 0, 0]], B: [LOOSE, LOOSE], hold: 0.2,
    r: { nod: 0.02 }, s: { nod: 0.05, chY: -0.06, tilt: 0.05, lean: 0.03 } },
  both: { // 兩手比一個大小
    A: [[0.16, 0.29, 0.27, 0.1, 0, 0.15, 0, 0], [0.19, 0.35, 0.31, 0.3, -0.05, 0.05, 0, 0]], B: [[0.16, 0.29, 0.27, 0.1, 0, 0.15, 0, 0], [0.19, 0.35, 0.31, 0.3, -0.05, 0.05, 0, 0]], hold: 0.3,
    r: { nod: 0 }, s: { nod: 0.07, lean: 0.06, chX: 0.02 } },
};

const MOODS = {
  furious: { set: ['jab', 'thrust', 'planted', 'slap', 'open', 'akimbo', 'chop', 'rage', 'crowd', 'pound', 'sleeves', 'turnback'], amp: 1.12, speed: 1.15, face: 'furious', tense: 1 },
  angry: { set: ['jab', 'planted', 'open', 'akimbo', 'chop', 'wag', 'wrist', 'fling', 'temple', 'count', 'crowd'], amp: 0.9, speed: 1, face: 'angry', tense: 0.5 },
  complain: { set: ['half', 'crossed', 'neck', 'fling', 'count'], amp: 0.85, speed: 0.85, face: 'bored' },
  plead: { set: ['clasp', 'reach', 'heart', 'half'], amp: 0.95, speed: 0.9, face: 'sad' },
  smug: { set: ['chin', 'thumb', 'flick', 'half'], amp: 0.95, speed: 0.75, face: 'smug' },
  polite: { set: ['front', 'offer', 'both', 'roll'], amp: 0.8, speed: 0.85, face: null },
  scared: { set: ['guard', 'clutch', 'shaky'], amp: 1, speed: 1.2, face: 'shocked', tense: 0.4 },
  whisper: { set: ['cup', 'glance', 'sly'], amp: 0.9, speed: 0.8, face: null },
  cheerful: { set: ['spread', 'claps', 'thumbup', 'both'], amp: 1, speed: 1, face: 'happy' },
  neutral: { set: ['half', 'roll', 'both', 'offer'], amp: 0.75, speed: 0.85, face: null },
};

// 每種人的力度、節奏和偏好的招。like 裡的比較常出現，never 不會用
const KINDS = {
  uncle: { amp: 1.12, speed: 1, like: ['jab', 'thrust', 'slap', 'planted', 'sleeves'] },
  rich: { amp: 0.88, speed: 1.12, like: ['wrist', 'chop', 'wag', 'thumb'], never: ['sleeves', 'rage'] },
  office: { amp: 0.86, speed: 1.12, like: ['wrist', 'open', 'temple', 'pound'], never: ['sleeves'] },
  student: { amp: 0.72, speed: 0.95, like: ['open', 'fling', 'neck', 'half'], never: ['sleeves', 'akimbo'] },
  auntie: { amp: 1.05, speed: 1.1, like: ['crowd', 'akimbo', 'chop', 'wag'], never: ['sleeves'] },
  accountant: { amp: 0.8, speed: 1.15, like: ['count', 'chop', 'pound', 'wrist'], never: ['sleeves', 'rage'] },
  delivery: { amp: 0.95, speed: 1.2, like: ['wrist', 'open', 'turnback'] },
  rusher: { amp: 1, speed: 1.25, like: ['wrist', 'open', 'rage'] },
  scam_victim: { amp: 0.85, speed: 0.9, like: ['heart', 'clasp', 'open'], never: ['sleeves', 'rage', 'slap', 'pound', 'thrust', 'planted'] },
  grandma: { amp: 0.7, speed: 0.72, like: ['count', 'half', 'heart'], never: ['sleeves', 'rage', 'slap', 'pound', 'turnback', 'akimbo'] },
  coworker: { amp: 0.85, speed: 0.9, like: ['akimbo', 'fling', 'flick', 'half'], never: ['sleeves', 'slap', 'pound'] },
  boss: { amp: 0.95, speed: 1.15, like: ['chop', 'jab', 'clasp'], never: ['sleeves', 'pound'] },
  guard: { amp: 0.85, speed: 0.9, like: ['jab', 'akimbo', 'offer'], never: ['sleeves', 'pound', 'crowd'] },
};
const PLAIN = { amp: 0.95, speed: 1, like: [] };

function styleOf(p) {
  if (p._manner) return p._manner;
  const look = p._look, base = KINDS[look.kind] ?? PLAIN, r = hash(p._phase * 7.31 + look.height * 97);
  const old = look.feature === 'elder' || look.build === 'elder';
  return (p._manner = {
    amp: base.amp * mix(0.9, 1.12, r) * (old ? 0.85 : 1), speed: base.speed * mix(0.92, 1.1, hash(r * 311)) * (old ? 0.82 : 1),
    like: base.like, never: new Set([...(base.never ?? []), ...(old ? ['sleeves', 'rage', 'turnback', 'pound', 'slap', 'thrust', 'planted'] : [])]),
    side: hash(r * 77) < 0.22 ? -1 : 1, old, seed: r,
  });
}
const hash = (x) => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ================= 重音 =================
// 有錄音：抓音量突然變大的地方。算一次，記在那段錄音上
const beatCache = new WeakMap();
function beatsOf(buffer) {
  if (beatCache.has(buffer)) return beatCache.get(buffer);
  const data = buffer.getChannelData(0), hop = Math.round(buffer.sampleRate * 0.01), n = Math.floor(data.length / hop);
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * hop; k < (i + 1) * hop; k += 4) s += data[k] * data[k]; env[i] = Math.sqrt(s / (hop / 4)); }
  let peak = 0, y = 0;
  for (let i = 0; i < n; i++) { y += (env[i] - y) * 0.3; env[i] = y; peak = Math.max(peak, y); }
  const found = [];
  for (let i = 3; i < n - 3; i++) {
    if (env[i] < peak * 0.38 || env[i] < env[i - 1] || env[i] <= env[i + 1]) continue;
    let low = env[i]; for (let k = Math.max(0, i - 16); k < i; k++) low = Math.min(low, env[k]);
    const power = (env[i] / peak) * 0.6 + ((env[i] - low) / peak) * 0.6;
    if (power > 0.36) found.push({ t: i * 0.01 - 0.035, power: clamp(power, 0.4, 1) });
  }
  // 太密的留強的：手來不及一個音打一下
  found.sort((a, b) => b.power - a.power);
  const beats = [];
  for (const b of found) if (beats.every((o) => Math.abs(o.t - b.t) > 0.34)) beats.push(b);
  beats.sort((a, b) => a.t - b.t);
  beatCache.set(buffer, beats);
  return beats;
}
// 沒有錄音：照字數和標點估。句首、驚嘆號前面、每三四個字一下
function beatsFrom(text, seconds) {
  const chars = [...(text || '').replace(/（[^）]*）/g, '')];
  let clock = 0; const marks = []; let run = 0;
  chars.forEach((c, i) => {
    if (/[，。！？、…～—\s!?,.]/.test(c)) { clock += /[。！？!?…]/.test(c) ? 1.7 : 1; run = 0; return; }
    const next = chars[i + 1] ?? '。', end = /[！？!?]/.test(next);
    if (run === 0) marks.push([clock, 0.75]);
    else if (end) marks.push([clock, 1]);
    else if (run % 4 === 0) marks.push([clock, 0.6]);
    run++; clock++;
  });
  const beats = [];
  for (const [at, power] of marks) {
    const t = 0.1 + at / Math.max(1, clock) * Math.max(0.3, seconds - 0.2), last = beats.at(-1);
    if (last && t - last.t < 0.34) { if (power > last.power) Object.assign(last, { t, power }); } else beats.push({ t, power });
  }
  return beats.length ? beats : [{ t: 0.25, power: 0.8 }];
}
// 沒聲音只有動作的（遊戲直接 setAction('angry_point') 那種）：一陣一陣地來
function beatsRandom(seed) {
  const beats = []; let t = 0.35;
  for (let i = 0; i < 60; i++) { const r = hash(seed + i * 3.7); beats.push({ t, power: 0.6 + 0.4 * r }); t += i % 4 === 3 ? 1.1 + r : 0.42 + 0.3 * r; }
  return beats;
}

// 現在手在「準備」（0）和「出手」（1）之間的哪裡。先往反方向收一點，加速打出去、略微過頭，停一下再慢慢收
function drive(beats, t, g, speed) {
  let i = -1;
  while (i + 1 < beats.length && beats[i + 1].t <= t) i++;
  const hold = g.hold ?? 0;
  const strike = (g.slow ? 0.13 : 0.10) / speed, wind = strike + (g.slow ? 0.26 : 0.17) / speed;
  let v = 0;
  if (i >= 0) {
    const b = beats[i], a = t - b.t, top = 0.62 + 0.38 * b.power;
    const over = 1 + 0.10 * Math.exp(-a * 9) * Math.sin(a * 24); // 到定點過頭一點再回來
    v = top * over * mix(1, hold, smooth((a - 0.10 - hold * 0.35) / ((0.42 + hold * 0.5) / speed)));
  }
  const n = beats[i + 1];
  if (n) {
    const d = n.t - t, top = 0.62 + 0.38 * n.power;
    if (d < strike) { const u = 1 - d / strike; const from = mix(v, -0.16, 0.85 + 0.15 * hold); v = mix(from, top, u * u * (1.35 - 0.35 * u)); }
    else if (d < wind) v = mix(v, mix(v, -0.16, 0.85 + 0.15 * hold), smooth((wind - d) / (wind - strike)));
  }
  return v;
}

// ================= 主流程 =================
// 遊戲用動作名字叫出來的「罵人、聊天」，下半身照站著，上半身交給手勢
const ACTED = { angry_point: 'angry', scold: 'angry', slam_counter: 'furious', talk: 'neutral', beg: 'plead' };
const FIRST = { angry_point: 'jab', scold: 'jab', slam_counter: 'slap' };
const LOCKED = /^(catch_|aim_|climb|windup|throw_fwd|hit_react|flattened|faint|stunned|dance|cheer|hands_up|cower|pick_up|bow|salute|film|nose_pick|rage_|stage_)/;
const STILL = new Set(['idle', 'arms_crossed', 'phone', 'scroll', 'ticket', 'hands_hips', 'talk', 'check_watch', 'sigh']);

export function baseAction(p) {
  if (ACTED[p._action]) return 'idle';
  if (p._talk && !p._talk.over && /^(whisper|shrug|wave|tap_counter|lean_in|hands_hips|point_down)$/.test(p._action)) return 'idle';
  return null;
}

export function perform(p, pose, dt, t) { play(p, pose, dt, t); p._swap = p._cut; }
function play(p, pose, dt, t) {
  const home = p.shift; let wantX = 0, wantZ = 0, wantYaw = 0;
  if (p._pointAt) p._pointAt.k = 0;
  if (p._plant) p._plant[0] = p._plant[1] = 0;
  if (p._grab) p._grab.k = 0;
  if (!p._reel && p._lead) p._lead = null;
  if (p._fall) { fall(p, pose); return; }
  const locked = LOCKED.test(p._action);
  let talk = p._talk;
  if (!talk && ACTED[p._action]) talk = p._mute?.action === p._action ? p._mute : (p._mute = { mood: ACTED[p._action], action: p._action, first: FIRST[p._action], seconds: Infinity, t: 0, mute: true });
  else if (talk || p._mute?.action !== p._action) { if (p._mute) { p._cut = true; p._show = p._gaze = null; if (!talk && !locked) simmer(p, MOODS[p._mute.mood]); } p._mute = null; }
  if (talk && p._after) p._after = null;
  if (talk) {
    talk.t += dt;
    if (talk.over || talk.t > talk.seconds + 0.45) { endTalk(p, talk); talk = null; }
    else if (!locked) { const to = act(p, talk, pose, t); if (to) [wantX, wantZ, wantYaw] = to; }
  }
  const standing = !p._walk.moving && !(pose.sit > 0.01) && !locked;
  if (!p._reel && standing) weight(p, pose, dt, t, talk);
  if (p._after) cool(p, pose, dt, t, standing && p._action === 'idle');
  if (!talk && !p._reel && !p._walk.moving && !locked && !p._after) fidget(p, pose, dt, t);
  else if (p._habit) { p._habit = null; p._cut = true; }
  if (p._reel) { reel(p, pose, dt); return; }
  // 身體往前逼、往後縮、轉身踱步：跟過去，腳會自己踩
  if (!standing) wantX = wantZ = wantYaw = 0;
  const k = 1 - Math.exp(-dt * (p._walk.moving ? 5 : wantYaw || home.yaw ? 7 : 3.2));
  // 走回去有速度上限：太快的話腳跟不上，髖部會被拉低
  const gx = (wantX - home.x) * k, gz = (wantZ - home.z) * k, cap = Math.min(1, (wantYaw ? 1.6 : 0.75) * dt / Math.max(1e-6, Math.hypot(gx, gz)));
  home.x += gx * cap; home.z += gz * cap; home.yaw += (wantYaw - home.yaw) * k;
  if (Math.abs(home.x) + Math.abs(home.z) + Math.abs(home.yaw) < 1e-4) home.x = home.z = home.yaw = 0;
}

// 罵完氣還沒消：眼睛還瞪著、咬牙、胸口起伏、拳頭握著，兩三秒才慢慢退
const COOLED = new Set(['happy', 'smug', 'sad', 'shocked', 'crying', 'dizzy', 'sleepy', 'forced_smile', 'polite', 'nervous']);
const shownFace = (p) => p._actionExpression ?? p._expression;
function simmer(p, mood) {
  if (mood.face !== 'furious' && mood.face !== 'angry') return;
  p._after = { mood, t: 0, was: shownFace(p) }; p._face2 = mood.face; p._refreshFace();
}
function heave(p, pose, t, k) { // 喘
  const h = Math.sin(t * 6.8 + p._phase);
  pose.chX += k * (0.035 - 0.040 * h); pose.shoulder += k * (0.012 + 0.013 * h); pose.nod += k * 0.02 * h; pose.jut += 0.02 * k;
}
function cool(p, pose, dt, t, free) {
  const A = p._after, was = A.was, now = shownFace(p); A.t += dt;
  if (A.t > 3.1 || p._reel || now !== was && COOLED.has(now)) { p._after = null; if (p._face2) { p._face2 = null; p._refreshFace(); } p._cut = true; return; }
  if (A.t > 1.5 && p._face2 === 'furious') { p._face2 = 'angry'; p._refreshFace(); }
  const k = 1 - smooth((A.t - 1.4) / 1.6);
  heave(p, pose, t, k * (0.6 + 0.4 * (A.mood.tense ?? 0)));
  if (!free) return;
  pose.lean += 0.07 * k; pose.nod -= 0.02 * k;
  arm(p, pose, 1, DOWN_FIST, k, false); arm(p, pose, -1, DOWN_FIST, k, false);
}

function endTalk(p, talk) {
  if (p._talk === talk) p._talk = null;
  p._show = null; p._cut = true; p._gaze = null;
  if (p._face2) { p._face2 = null; p._refreshFace(); }
  simmer(p, MOODS[talk.mood] ?? MOODS.neutral);
}

// 哪隻手沒空：拿手機、筆、咖啡、包包，或別的程式把東西放到他手上（掃把、玩具槍、麥克風）
function busyHand(p, pose, i) {
  const hand = p._model.arms[i].hand;
  const kids = (hand.userData.kids ??= hand.children.length);
  if (hand.children.length > kids) return true;
  if (p.rig[i ? 'armR' : 'armL'].rotation.lengthSq() > 0.02) return true;
  if (i) return pose.phone > 0.5 || pose.pen > 0.5 || pose.snack > 0.5 || pose.cup > 0.5 || p._carried.has('sack') || p._carried.has('drink');
  return pose.ticket > 0.5 || p._carried.has('bag') || p._carried.has('umbrella') || p._carried.has('envelope') || p.has('tote') || p.has('files');
}

function choose(p, talk, left) {
  const mood = MOODS[talk.mood] ?? MOODS.neutral, me = styleOf(p);
  const sitting = p._pose.sit > 0.3, moving = p._walk.moving, desk = !!p._desk;
  const used = (p._used ??= []);
  let best = null, score = -1;
  for (let name of mood.set) {
    if (me.never.has(name)) continue;
    const g = G[name];
    if (g.desk && !desk) { if (name === 'slap') name = 'slapHand'; else continue; }
    if (g.once && (sitting || moving || left < g.once - 0.25 || talk.mute && name === 'turnback')) continue;
    if (sitting && /akimbo|sleeves/.test(name)) continue;
    const s = rand() + (me.like.includes(name) ? 0.35 : 0) + (desk && /thrust|planted|^slap$/.test(name) ? 0.25 : 0) - (used.at(-1) === name ? 9 : used.includes(name) ? 0.55 : 0);
    if (s > score) { score = s; best = name; }
  }
  best ??= 'half';
  used.push(best); if (used.length > 4) used.shift();
  return best;
}

const CH = ['lean', 'chX', 'nod', 'jut', 'hipZ', 'lift'], MIRRORED = ['chY', 'twist', 'sway', 'tilt', 'turn', 'hipX', 'hipRoll'];
const hand8 = [0, 0, 0, 0, 0, 0, 0, 0];

// 沒說是什麼情緒（voice.js 直接播聲音）：照現在的表情猜
const FACE_MOOD = { furious: 'furious', angry: 'angry', smug: 'smug', happy: 'cheerful', sad: 'plead', crying: 'plead', shocked: 'scared', bored: 'complain', polite: 'polite' };
function act(p, talk, pose, t) {
  talk.mood ??= FACE_MOOD[shownFace(p)] ?? 'neutral';
  const mood = MOODS[talk.mood] ?? MOODS.neutral, me = styleOf(p);
  const speed = me.speed * mood.speed;
  // 情緒寫在臉上，講完還原
  if (!talk.on) {
    talk.on = true; p._cut = true;
    talk.beats = talk.mute ? beatsRandom(me.seed * 50) : beatsFrom(talk.text, talk.seconds);
    const face = talk.mute ? null : mood.face; // 上一句留下來的臉也在這裡換掉
    if ((p._face2 ?? null) !== face) { p._face2 = face; p._refreshFace(); }
  }
  if (talk.heard && !talk.heard.used) {
    talk.heard.used = true; const at = talk.heard.at;
    if (talk.heard.buffer) { talk.beats = beatsOf(talk.heard.buffer).map((b) => ({ t: b.t + at, power: b.power })); talk.seconds = Math.max(talk.seconds, at + talk.heard.buffer.duration); }
  }
  if (talk.mute && talk.t > talk.beats.at(-1).t - 0.5) { talk.t -= talk.beats.at(-1).t - 1; talk.seg = null; }
  // 沒有人餵嘴型（還沒開始播、或這句沒有聲音）：自己動嘴
  if (!talk.mute && p._clock - (p._mouthAt ?? -9) > 0.25 || talk.mute && p._action === 'talk') pose.mouth = talk.t < talk.seconds - 0.1 ? 0.18 + 0.5 * Math.abs(Math.sin(talk.t * 11.3)) * (0.55 + 0.45 * Math.sin(talk.t * 3.7)) : 0;
  // 看著對方
  const eye = lookPoint(p, talk.target);
  // 換手勢：一招演 1.5～2.6 秒，等到兩個重音中間才換
  let seg = talk.seg;
  if (!seg || talk.t > seg.until && nextBeat(talk) > 0.22 && talk.seconds - talk.t > 0.8) {
    const left = talk.seconds - talk.t, name = seg ? choose(p, talk, left) : (G[talk.first] && !me.never.has(talk.first) && (G[talk.first].desk ? p._desk : true) && talk.first) || choose(p, talk, left);
    const g = G[name];
    const wait = g.hit ? clamp(nextBeat(talk) - g.hit, 0, 0.6) : 0; // 編好的動作也對準下一個重音
    seg = talk.seg = { name, g, from: talk.t + wait, until: talk.t + wait + (g.once ?? mix(1.5, 2.7, rand()) / speed), side: g.side ?? me.side * (rand() < 0.14 ? -1 : 1) };
    // 主要那隻手沒空就換另一隻
    if (busyHand(p, pose, seg.side > 0 ? 1 : 0) && !busyHand(p, pose, seg.side > 0 ? 0 : 1) && !g.book) seg.side *= -1;
    p._show = seg; p._cut = true;
  }
  const { g, side } = seg, amp = me.amp * mood.amp * (pose.sit > 0.3 ? 0.8 : 1), at = Math.max(0, talk.t - seg.from);
  // 整句結束前慢慢放下
  const w = 1 - smooth((talk.t - talk.seconds + 0.05) / 0.5); // 開頭不用淡入，換招的差距由 cutPose 收
  const typing = p._action === 'sit_type' || p._action === 'sit_scroll';
  const shake = g.shake ? g.shake * Math.sin(t * 61 + p._phase) : 0;
  let move = [0, (g.z ?? 0) * w, 0];
  const put = (key, value, add = true) => { pose[key] = add ? pose[key] + value * w : mix(pose[key], value, w); };

  if (g.once) {
    // 一整段編好的動作：在關鍵姿勢之間走，快到定點時慢下來
    const u = Math.min(at, g.once), keys = g.keys;
    let i = 0; while (i < keys.length - 2 && keys[i + 1][0] <= u) i++;
    const [ta, a] = keys[i], [tb, b] = keys[i + 1], e = smooth((u - ta) / (tb - ta));
    for (const key of [...CH, ...MIRRORED]) { const v = mix(a.s[key] ?? 0, b.s[key] ?? 0, e); if (v) put(key, MIRRORED.includes(key) ? v * side : v); }
    put('shoulder', mix(a.s.sh ?? 0, b.s.sh ?? 0, e));
    for (const which of ['A', 'B']) { for (let k = 0; k < 8; k++) hand8[k] = mix(a[which][k], b[which][k], e); const s = which === 'A' ? side : -side; if (g.aim && which === 'A') aim(p, eye, s, hand8, mix(a.k ?? 0, b.k ?? 0, e) * w); arm(p, pose, s, hand8, w, typing); }
    if (g.path) {
      let j = 0; while (j < g.path.length - 2 && g.path[j + 1][0] <= u) j++;
      const [t0, z0, y0] = g.path[j], [t1, z1, y1] = g.path[j + 1], k = smooth((u - t0) / (t1 - t0));
      move = [0, mix(z0, z1, k) * w, mix(y0, y1, k) * side * w];
    }
    if (g.look && u > g.look[0] && u < g.look[1]) p._gaze = ahead(p, move[2]); else p._gaze = eye;
    if (g.z) move[1] = g.z * smooth((u - (g.zAt ?? 1.15)) / 0.4) * w;
    return move;
  }

  // 身體早一點、手腕晚一點
  const kb = drive(talk.beats, talk.t + 0.045, g, speed), ka = drive(talk.beats, talk.t, g, speed), kw = drive(talk.beats, talk.t - 0.045, g, speed);
  const calm = Math.sin(t * 1.9 + p._phase) * 0.008;
  for (const key of CH) { const v = mix(g.r[key] ?? 0, g.s[key] ?? 0, kb) * amp; if (v) put(key, v); }
  for (const key of MIRRORED) { const v = mix(g.r[key] ?? 0, g.s[key] ?? 0, kb) * side * amp; if (v) put(key, v); }
  put('shoulder', mix(g.r.sh ?? 0, g.s.sh ?? 0, kb) + (mood.tense ?? 0) * 0.008);
  if (g.headshake) put('turn', g.headshake * Math.sin(talk.t * 5.2) * bump(talk.t % 2.4, 0.1, 0.4, 1.2, 1.6));
  if (g.peek) { const c = at * speed; put('turn', side * g.peek * (bump(c, 0, 0.3, 0.45, 0.75) - bump(c, 0.6, 0.95, 1.05, 1.4))); }
  // 換腳：每次重音重心往前腳壓一點，講得越久左右換邊
  put('hipX', 0.022 * Math.sin(talk.t * 1.3 * speed + p._phase));
  put('lift', -0.010 * Math.max(0, kb) * amp);
  for (const which of ['A', 'B']) {
    const s = which === 'A' ? side : -side, [r, h] = g[which];
    // 另一隻手跟得沒那麼準、力氣小一點，才不會左右完全一樣
    const k = which === 'A' ? ka : drive(talk.beats, talk.t - 0.05 - 0.03 * me.seed, g, speed) * 0.92, kk = which === 'A' ? kw : k;
    for (let j = 0; j < 8; j++) hand8[j] = mix(r[j], h[j], j < 3 || j === 7 ? k : kk);
    if (!g.desk) { hand8[1] = r[1] + (h[1] - r[1]) * k * mix(1, amp, 0.6); }
    // 走弧線，不走直線
    const arc = 0.05 * Math.max(0, 1 - (2 * clamp(k) - 1) ** 2);
    hand8[0] += arc * 0.7 + calm; hand8[1] += arc * 0.4 + calm * 0.7 + shake; hand8[2] += shake;
    if (g.aim && which === 'A') aim(p, eye, s, hand8, g.aim * clamp(0.35 + k) * w);
    if (g.desk && p._desk && !(which === 'A' && g.aim)) (p._plant ??= [0, 0])[s > 0 ? 1 : 0] = w * (which === 'A' ? smooth(k * 1.15) : 1) * (busyHand(p, pose, s > 0 ? 1 : 0) ? 0 : 1);
    arm(p, pose, s, hand8, w, typing);
  }
  // 拍下去那一下：全身跟著一震
  if (g.desk || g.slow) {
    let hit = 9, power = 0; for (const b of talk.beats) if (b.t <= talk.t) { hit = talk.t - b.t; power = b.power; }
    const J = Math.exp(-8 * hit) * Math.sin(46 * hit) * power;
    put('nod', 0.11 * J); put('shoulder', 0.024 * J); put('lift', -0.014 * J); put('chX', 0.05 * J); put('tilt', 0.05 * J * side);
  }
  // 停頓的時候喘
  talk.quiet = mix(talk.quiet ?? 0, p._mouthOpen > 0.04 || talk.mute ? 0 : 1, 0.12);
  if (mood.tense) heave(p, pose, t, talk.quiet * mood.tense * w);
  if (g.book) pose.book = 1;
  // 找旁邊的人評理：出手那一下轉頭過去，其他時候瞪回來
  p._gaze = g.look && ka > 0.45 && w > 0.5 ? ahead(p, side * g.look) : eye;
  // 對方不在正前方：上半身先轉過去
  if (eye) {
    const yaw = clamp(wrap(Math.atan2(eye.x - p._last.x, eye.z - p._last.z) - p.group.rotation.y), -Math.PI, Math.PI);
    if (Math.abs(yaw) > 0.25) { const y = clamp(yaw - Math.sign(yaw) * 0.25, -1.45, 1.45) * smooth((Math.PI - Math.abs(yaw)) / 0.9); put('chY', y * 0.35); if (!p._walk.moving && !p.barrier) move[2] += y * 0.55 * w; }
  }
  return move;
}

function nextBeat(talk) { for (const b of talk.beats) if (b.t > talk.t) return b.t - talk.t; return 9; }

const look1 = new THREE.Vector3(), look2 = new THREE.Vector3();
function lookPoint(p, target) {
  if (!target) return p._hasTarget ? p._target : null;
  if (target.getHeadPosition) return target._disposed ? null : target.getHeadPosition(look1);
  if (target.isVector3) return look1.copy(target).setY(target.y > 0.8 ? target.y : 1.6); // 腳底的座標也看得到臉
  const at = target.position ?? target.pos; // 相機、玩家
  return at ? look1.copy(at).setY(at.y > 0.8 ? at.y : 1.6) : Number.isFinite(target.x) ? look1.set(target.x, target.y > 0.8 ? target.y : 1.6, target.z) : null;
}
// 他自己前方偏 yaw 的地方
function ahead(p, yaw) { const a = p.group.rotation.y + yaw; return look2.set(p._last.x + Math.sin(a) * 2.5, p.height * 0.88, p._last.z + Math.cos(a) * 2.5); }

// 食指真的對著對方：出手時把手移到肩膀和對方眼睛的連線上
function aim(p, eye, side, h, k) {
  if (!eye || k <= 0) return;
  v1.copy(eye).applyMatrix4(inverse.copy(p._model.chest.matrixWorld).invert());
  v2.set(side * SHOULDER_X, SHOULDER_Y, 0); v1.sub(v2).normalize();
  if (v1.z < 0.2) return;
  const at = (p._pointAt ??= { i: 0, k: 0, big: 0, reach: 0, dir: new THREE.Vector3(), eye: new THREE.Vector3() }); at.i = side > 0 ? 1 : 0; at.k = k; at.dir.copy(v1);
  const reach = Math.hypot(Math.abs(h[0]) - SHOULDER_X, h[1] - v2.y, h[2]);
  at.big = eye.distanceTo(p._last) < 3.2 ? 0.5 : 0; // 指到鏡頭前面：手跟著變大一點，像廣角鏡頭拍的
  at.eye.copy(eye); at.reach = reach;
  h[0] = mix(h[0], side * (v2.x + v1.x * reach), k); h[1] = mix(h[1], v2.y + v1.y * reach, k); h[2] = mix(h[2], v1.z * reach, k);
}

// 指到鏡頭前面的那隻手慢慢變大、收回來再變回去
function nearHand(at, i, hand, distance, dt) {
  const big = 1 + (at.i === i ? at.big * at.k * smooth((distance - 0.44) / 0.08) : 0), now = hand.scale.x;
  if (now !== big) hand.scale.setScalar(Math.abs(big - now) < 0.002 ? big : now + (big - now) * (1 - Math.exp(-dt * 26)));
}

// person.js 解手臂之前叫：身體這一格轉到哪裡已經知道了，照新的方向瞄（不然轉身的時候手指會慢一格）
// 瞄準、貼檯面、扶東西的修正突然不見（換招）時，差的那一段慢慢收掉，手才不會彈一下
export function aimNow(p, i, target, shoulder, dt) {
  const F = (p._fix ??= [0, 1].map(() => ({ was: new THREE.Vector3(), rest: new THREE.Vector3() })))[i];
  v3.copy(target);
  aimAt(p, i, target, shoulder);
  v3.subVectors(target, v3); // 這一格修正了多少
  if (p._swap) F.rest.add(F.was).sub(v3);
  F.was.copy(v3);
  if (F.rest.lengthSq() > 1e-7) { target.add(F.rest); F.rest.multiplyScalar(Math.exp(-dt * 15)); }
  if (p._pointAt) nearHand(p._pointAt, i, p._model.arms[i].hand, target.distanceTo(shoulder), dt);
}
function aimAt(p, i, target, shoulder) {
  const at = p._pointAt, flat = p._plant?.[i];
  if (flat > 0 && p._desk) { // 手掌拍在、撐在檯面上：對準檯面裡面 17 公分的地方，玩家才看得到
    const b = p.barrier; v1.copy(target).applyMatrix4(p._model.chest.matrixWorld);
    const go = 0.17 - (b.x * v1.x + b.z * v1.z - b.d);
    const wide = b.z * (p._last.x - v1.x) - b.x * (p._last.z - v1.z) + (i ? 0.25 : -0.25); // 兩手分開，在身體兩側
    v1.x += b.x * go + b.z * wide; v1.z += b.z * go - b.x * wide; v1.y = b.top + 0.032;
    target.lerp(v1.applyMatrix4(p._desk), flat);
  }
  const hold = p._grab;
  if (hold?.i === i && hold.k > 0) { // 扶著東西
    if (!p._desk) p.group.updateMatrixWorld();
    target.lerp(v1.copy(hold.at).applyMatrix4(p._desk ?? inverse.copy(p._model.chest.matrixWorld).invert()), hold.k);
    return;
  }
  if (!at || at.i !== i || !(at.k > 0)) return;
  if (!p._desk) p.group.updateMatrixWorld();
  v1.copy(at.eye).applyMatrix4(p._desk ?? inverse.copy(p._model.chest.matrixWorld).invert()).sub(shoulder).normalize();
  if (v1.z < 0.2) return;
  at.dir.copy(v1); target.lerp(v2.copy(shoulder).addScaledVector(v1, at.reach), at.k);
}

function arm(p, pose, side, h, w, typing) {
  const i = side > 0 ? 1 : 0, k = i ? 'r' : 'l';
  if (typing && i) w *= 0; // 打字：一隻手留在鍵盤上
  if (busyHand(p, pose, i)) w *= p._pose.phone > 0.5 && i ? 0 : 0.22;
  if (w <= 0) return;
  pose[k + 'x'] = mix(pose[k + 'x'], side * h[0], w);
  pose[k + 'y'] = mix(pose[k + 'y'], h[1], w);
  pose[k + 'z'] = mix(pose[k + 'z'], h[2], w);
  pose[k + 'W'] = mix(pose[k + 'W'], 1, w);
  pose[k + 'Turn'] = mix(pose[k + 'Turn'], h[3], w);
  pose[k + 'Flex'] = mix(pose[k + 'Flex'], h[4], w);
  pose[k + 'Curl'] = mix(pose[k + 'Curl'], h[5], w);
  pose[k + 'Index'] = mix(pose[k + 'Index'], h[6], w);
  pose[k + 'Pole'] = mix(pose[k + 'Pole'], h[7], w);
}

// ================= 沒講話的時候 =================
// 站著：每隔幾秒換一隻腳撐。髖移過去、另一邊放鬆、上半身往回靠
function weight(p, pose, dt, t, talk) {
  const S = (p._stance ??= { x: 0, v: 0, to: hash(p._phase) < 0.5 ? -1 : 1, next: 1 + 3 * hash(p._phase * 3) });
  if ((S.next -= dt) < 0) { S.to = rand() < 0.18 ? 0 : -Math.sign(S.to || 1); S.next = 3.5 + rand() * 7; }
  const w = 4.2; // 換重心大約一秒，頭尾都慢
  S.v += (w * w * (S.to - S.x) - 2 * 0.86 * w * S.v) * Math.min(dt, 0.034); S.x += S.v * Math.min(dt, 0.034);
  const d = 0.046 * S.x * (talk ? 0.35 : 1);
  pose.hipX += d; pose.hipRoll += d * 1.25; pose.sway -= d * 0.85; pose.chZ -= d * 0.55; pose.tilt += d * 0.35;
  pose.hipYaw -= d * 0.9; pose.chY += d * 0.5; pose.lift -= Math.abs(d) * 0.12;
}

// 小動作：一段編好的 [秒, { 姿勢 }]，跑完就算了。hand 要兩手都空，feet 可以跟別的動作一起
const HABITS = {
  peek: { sec: 3.2, to(o, t, s) { const k = bump(t, 0.1, 0.8, 2.2, 3); o.lean += 0.08 * k; o.sway -= 0.12 * k * s; o.hipX += 0.05 * k * s; o.lift += 0.006 * k; o.turn += s * 0.45 * bump(t, 0.3, 0.9, 1.3, 2.4); o.nod -= 0.12 * k; o.jut += 0.03 * k; o.tilt -= 0.10 * k * s; } }, // 伸頭看前面還有幾個
  look: { sec: 3, to(o, t, s) { const a = bump(t, 0.1, 0.55, 1.1, 1.6), b = bump(t, 1.2, 1.8, 2.2, 2.9); o.turn += s * (0.62 * a - 0.42 * b); o.chY += s * (0.16 * a - 0.10 * b); o.nod += 0.05 * a; } },
  tap: { sec: 3.4, feet: 1, stand: 1, to(o, t, s) { const k = bump(t, 0.1, 0.35, 2.9, 3.3); o[s > 0 ? 'rightFoot' : 'leftFoot'] -= 0.26 * k * Math.max(0, Math.sin(t * TAU * 2.1)) ** 0.7; o.hipX -= 0.02 * k * s; o.nod -= 0.05 * k; } }, // 腳尖點地
  sigh: { sec: 2.8, to(o, t) { const a = bump(t, 0.1, 0.9, 1, 1.4), b = bump(t, 1.1, 1.7, 2.1, 2.8); o.shoulder += 0.035 * a - 0.015 * b; o.chX += -0.09 * a + 0.12 * b; o.nod += -0.15 * a + 0.24 * b; o.lift += 0.004 * a - 0.006 * b; o.mouth = Math.max(o.mouth, 0.4 * bump(t, 1.1, 1.3, 1.6, 2)); } },
  roll: { sec: 2.2, to(o, t, s) { const k = bump(t, 0.05, 0.4, 1.6, 2.1); o.tilt += 0.2 * k * Math.sin(t * 3.4) * s; o.nod += 0.12 * k * Math.cos(t * 3.4); o[s > 0 ? 'rSh' : 'lSh'] += 0.025 * k * Math.max(0, Math.sin(t * 4.2)); } }, // 脖子轉一圈
  neck: { sec: 3, hand: 1, to(o, t, s, set) { const k = bump(t, 0.05, 0.6, 2.2, 2.9), r = Math.sin(t * 9) * 0.012 * bump(t, 0.6, 0.8, 1.9, 2.2); set(s, [0.17, 0.665 + r, -0.045 + r, 0.4, 0.75, 0.45, 0, 0.9], k); o.nod += 0.16 * k; o.tilt -= 0.12 * k * s; } },
  nose: { sec: 2.1, hand: 1, to(o, t, s, set) { const k = bump(t, 0.05, 0.45, 1.3, 2), r = Math.sin(t * 16) * 0.006 * k; set(s, [0.045 + r, 0.665, 0.185, -0.7, 0.35, 0.8, 0.8, 0.4], k); o.nod += 0.07 * k; } }, // 抓鼻子
  watch: { sec: 2.6, hand: 1, to(o, t, s, set) { const k = bump(t, 0.05, 0.5, 1.7, 2.4); set(-1, [0.0, 0.40, 0.255, -1.35, 0.1, 0.5, 0, 0.35], k); o.watch = k > 0.3 ? 1 : 0; o.nod += 0.3 * k; o.turn -= 0.1 * k; } },
  front: { sec: 6, hand: 1, to(o, t, s, set) { const k = bump(t, 0.05, 0.6, 5.2, 5.9); set(1, [0.03, 0.05, 0.205, -0.8, 0.1, 0.3, 0, 0.05], k); set(-1, [0.02, 0.035, 0.18, -0.8, 0.1, 0.35, 0, 0.05], k); } }, // 兩手交握
  back: { sec: 6.5, hand: 1, stand: 1, to(o, t, s, set) { const k = bump(t, 0.05, 0.7, 5.6, 6.4); set(1, [0.045, 0.06, -0.16, -0.5, 0, 0.5, 0, 0.3], k); set(-1, [0.045, 0.075, -0.16, -0.5, 0, 0.5, 0, 0.3], k); o.chX -= 0.04 * k; } }, // 手背後面
  hips: { sec: 4.5, hand: 1, stand: 1, to(o, t, s, set) { const k = bump(t, 0.05, 0.5, 3.8, 4.4); set(s, HIP_HAND, k); o.hipX += 0.02 * k * s; } },
  jiggle: { sec: 5, feet: 1, sit: 1, to(o, t, s) { const k = bump(t, 0.1, 0.5, 4.4, 4.9), a = 0.026 * k * (0.5 + 0.5 * Math.sin(t * TAU * 4.6)); const n = s > 0 ? 'right' : 'left'; o[n + 'Leg'] -= a; o[n + 'Knee'] += a * 0.4; o[n + 'Foot'] += a * 4; } }, // 抖腳
  slump: { sec: 5, sit: 1, to(o, t) { const k = bump(t, 0.1, 1, 4, 4.9); o.chX += 0.16 * k; o.nod += 0.10 * k; o.lean -= 0.05 * k; } },
};
const STAND_HANDS = ['front', 'back', 'hips', 'neck', 'nose', 'watch'], ANY = ['peek', 'look', 'sigh', 'roll', 'look'];

function fidget(p, pose, dt, t) {
  const sitting = pose.sit > 0.9, me = styleOf(p);
  let H = p._habit;
  if (!H) {
    if ((p._nextHabit ??= 0.5 + 5 * hash(p._phase * 5)) > 0) { p._nextHabit -= dt; return; }
    p._nextHabit = 2.5 + rand() * 6;
    const act2 = p._action, free = (act2 === 'idle' || act2 === 'sit') && !busyHand(p, pose, 0) && !busyHand(p, pose, 1) && !p._carried.has('docs');
    const calm = act2 === 'idle' || act2 === 'sit' || act2 === 'arms_crossed' || act2 === 'sit_arms_crossed';
    if (!calm) return;
    const pool = [...ANY, ...(sitting ? ['jiggle', 'slump'] : ['tap'])];
    if (free) pool.push(...(sitting ? ['neck', 'nose', 'watch'] : STAND_HANDS));
    if (me.old) for (const n of ['jiggle', 'tap', 'peek']) { const i = pool.indexOf(n); if (i >= 0) pool.splice(i, 1); }
    const name = pool.filter((n) => n !== p._lastHabit)[Math.floor(rand() * (pool.length - 1))];
    if (!name) return;
    p._lastHabit = name;
    H = p._habit = { h: HABITS[name], t: 0, side: rand() < 0.5 ? -1 : 1, name };
  }
  H.t += dt * mix(0.85, 1.1, me.seed);
  if (H.t > H.h.sec) { p._habit = null; return; }
  const set = (side, h, k) => arm(p, pose, side, h, k, false);
  H.h.to(pose, H.t, H.side, set);
}

// ================= 被打到：努力站穩 =================
// 遊戲那邊（mayhem/bodies.js）打到人時叫。dx、dz 是他自己座標裡往哪邊被打（z- 是往後），S 是力道 0～1，type：flinch｜stagger｜hop｜spin
export function startReel(p, type, dx, dz, S, zone, room) {
  const far = Math.min(room?.far ?? 9, type === 'flinch' ? 0.05 : type === 'hop' ? 0.16 : room ? 9 : 0.16 + 0.46 * S), want = room ? Math.max(far, room.bump ? 0.5 : 0) : far;
  // 退多遠就分幾步：一步大約 35 公分，越後面越小
  const steps = far > 0.72 ? 3 : far > 0.46 ? 2 : 1, big = clamp((want - 0.4) / 0.5), run = steps === 1 ? 0.46 : 0.29 * steps + 0.06;
  p._reel = { type, dx, dz, S, zone, t: 0, side: rand() < 0.5 ? -1 : 1, from: { x: p.shift.x, z: p.shift.z }, far, steps, big, run, grab: room?.grab ?? null, bump: !!room?.bump && big > 0.1, phase: rand() * 6 };
  const R = p._reel; R.back = run + mix(0.49, 1.15, big); R.home = Math.max(1, (Math.hypot(R.from.x + dx * far, R.from.z + dz * far)) / 0.55); R.end = Math.max(2.7, R.back + R.home + 0.35);
  if (R.grab) { // 離哪隻手近就用哪隻手
    const y = p.group.rotation.y, gx = R.grab.x - p._last.x, gz = R.grab.z - p._last.z; R.hand = Math.cos(y) * gx - Math.sin(y) * gz - (R.from.x + dx * far) >= 0 ? 1 : -1;
  }
  p._cut = true;
  if (p._talk && type !== 'flinch') p._talk.over = true;
}
const SHARE = [[1], [0.58, 0.42], [0.42, 0.33, 0.25]];
// 一步一步地退，不是滑過去
function travel(R, t) {
  if (R.steps === 1) return easeOut(t / 0.46);
  let sum = 0; SHARE[R.steps - 1].forEach((s, i) => { sum += s * smooth((t - 0.02 - 0.27 * i) / 0.33); });
  return sum;
}

function reel(p, pose, dt) {
  const R = p._reel, { S, dx, dz, side, type, big } = R;
  const t = (R.t += dt);
  const small = type === 'flinch', end = small ? 0.8 : R.end;
  if (t > end) { p._reel = p._lame = p._lead = null; p._cut = true; p._gaze = null; if (p._face2) { p._face2 = null; p._refreshFace(); } if (R.mad) simmer(p, MOODS.angry); return; }
  const A = small ? 0.35 : mix(0.55, 1.15, S);
  if (p._walk.moving) R.far *= Math.exp(-dt * 3); // 他自己走掉了：不要再拖著往後
  // 身體被推出去：一步一步退，停一下，再走回來
  const out = travel(R, t), back = smooth((t - R.back) / R.home), go = R.far * out;
  p.shift.x = (R.from.x + dx * go) * (1 - back); p.shift.z = (R.from.z + dz * go) * (1 - back); p.shift.yaw *= Math.exp(-dt * 5);
  const ahead2 = R.far * Math.max(0, travel(R, t + 0.13) - out) * big; // 腳先踩到重心要去的地方
  (p._lead ??= { x: 0, z: 0 }).x = dx * ahead2; p._lead.z = dz * ahead2;
  // 上半身先被甩過去，再拉回來過頭，慢慢停
  const whip = Math.exp(-3.4 * t) * Math.sin(8.2 * t) * 1.35 * A, late = Math.exp(-3.2 * Math.max(0, t - 0.06)) * Math.sin(8.2 * Math.max(0, t - 0.06)) * 1.35 * A;
  const low = bump(t, 0.05, 0.28, R.run + 0.24, R.run + 0.84) * A;
  if (big > 0) {
    // 退的時候上半身一直往那邊倒、膝蓋彎著追；停下來（或撞到東西）再往回一折
    const m = bump(t, 0.02, 0.16, R.run - 0.12, R.run + 0.14) * big, stop = Math.max(0, t - R.run + 0.06), j = Math.exp(-4.5 * stop) * Math.sin(10 * stop) * big * (R.bump ? 1.3 : 0.8);
    const wob = Math.sin(t * TAU / 0.54 + R.phase) * m;
    pose.lean += dz * 0.30 * m - dz * 0.34 * j; pose.sway -= dx * 0.30 * m - dx * 0.30 * j + 0.13 * wob; pose.chZ -= 0.10 * wob; pose.chY += 0.24 * wob;
    pose.nod += 0.22 * m - dz * 0.25 * j; pose.lift -= 0.045 * m + 0.05 * Math.max(0, j); pose.hipX += 0.03 * wob;
  }
  pose.lean += dz * 0.42 * whip + 0.10 * low; pose.sway -= dx * 0.42 * whip;
  pose.chX += dz * 0.30 * late + (small ? 0 : 0.12 * low); pose.chZ -= dx * 0.28 * late;
  pose.chY += side * 0.42 * late * (R.zone === 'body' ? 1 : 0.6); pose.twist += side * 0.16 * whip;
  pose.hipZ -= dz * 0.09 * whip; pose.hipX -= dx * 0.09 * whip;
  const head = R.zone === 'head' ? 1 : -0.55; // 打頭：頭先被甩；打身體：頭留在原地慢一拍
  pose.nod += dz * 0.55 * head * whip + 0.10 * low; pose.tilt -= dx * 0.5 * head * whip; pose.turn += side * 0.4 * (R.zone === 'head' ? late : 0);
  pose.lift -= 0.075 * low;
  if (!small && type !== 'hop') {
    // 手張開划兩下找平衡，左右不同步
    const w = bump(t, 0.02, 0.16, mix(0.75, R.run + 0.05, big), mix(1.25, R.run + 0.5, big)), fade = Math.exp(-1.6 * t * (1 - 0.75 * big)), wide = 1 + 0.5 * big;
    for (const s of [-1, 1]) {
      const a = 9.5 * t + R.phase + (s > 0 ? 0 : 2.1), high = s === side ? 0.10 : -0.04;
      arm(p, pose, s, [0.40 + 0.07 * Math.sin(a), 0.42 + high + 0.20 * wide * Math.cos(a) * fade, 0.08 - dz * 0.20 + 0.17 * wide * Math.sin(a) * fade, -1.0, -0.5, -0.05, 0, 0.35], w, false);
    }
  }
  if (type === 'hop') {
    // 腿被打到：抱著小腿單腳跳兩下
    const up = bump(t, 0.02, 0.18, 1.0, 1.3), hop = t < 1.05 ? Math.abs(Math.sin(t * TAU * 1.45)) : 0;
    p._lame = up > 0.02 ? { i: side > 0 ? 1 : 0, y: 0.30 * up, z: 0.17 * up, hop: 0.075 * hop * up } : null;
    pose.lean += 0.34 * up; pose.nod += 0.12 * up; pose.hipX -= side * 0.07 * up; pose.sway += side * 0.06 * up;
    arm(p, pose, side, [0.10, -0.03, 0.34, 0.3, 0.3, 0.6, 0, 0.2], up, false);
    arm(p, pose, -side, [0.02, 0.0, 0.33, 0.3, 0.3, 0.6, 0, 0.2], up * 0.9, false);
  } else p._lame = null;
  // 站穩了：抬頭瞪回去，胸口起伏、拳頭握著（長輩和害怕的人只是喘口氣）
  if (!small && t > R.run + 0.34) {
    const k = bump(t, R.run + 0.39, R.run + 0.79, end - 0.5, end), mad = styleOf(p).old || p._expression === 'sad' ? 0 : 1;
    const y = p.group.rotation.y, wx = -(dx * Math.cos(y) + dz * Math.sin(y)), wz = -(-dx * Math.sin(y) + dz * Math.cos(y));
    if (p._hasTarget) p._gaze = p._target; else p._gaze = look2.set(p._last.x + wx * 2.5, 1.6, p._last.z + wz * 2.5);
    const heave = Math.sin(t * 7.5);
    pose.chX += k * (0.05 - 0.035 * heave); pose.shoulder += k * (0.018 + 0.012 * heave);
    if (mad) {
      pose.lean += 0.10 * k; pose.jut += 0.04 * k; pose.nod -= 0.03 * k;
      arm(p, pose, 1, DOWN_FIST, k, false); arm(p, pose, -1, DOWN_FIST, k, false);
      if (!R.mad) { R.mad = true; p._face2 = 'angry'; p._refreshFace(); }
    }
  } else if (!small && !p._face2) { p._face2 = 'shocked'; p._refreshFace(); }
  // 旁邊有椅背、紅龍、櫃檯：伸手扶住，身體往那邊靠，站穩了才放手
  if (R.grab && !small && type !== 'hop') {
    const k = bump(t, R.run * 0.55, R.run + 0.02, R.back - 0.1, R.back + 0.35), i = R.hand > 0 ? 1 : 0;
    if (k > 0 && !busyHand(p, pose, i)) {
      arm(p, pose, R.hand, [0.34, 0.22, 0.12, -1.3, -0.6, 0.35, 0, 0.35], k, false);
      const g = (p._grab ??= { i: 0, k: 0, at: new THREE.Vector3() }); g.i = i; g.k = k; g.at.set(R.grab.x, R.grab.y + 0.035, R.grab.z);
      pose.sway -= R.hand * 0.13 * k; pose.lean += 0.06 * k; pose.hipX -= R.hand * 0.02 * k; pose.lift -= 0.02 * k;
      pose[i ? 'rSh' : 'lSh'] += 0.02 * k;
    }
  }
}

// ================= 倒下去、躺著、爬起來 =================
// 狀態由 mayhem/bodies.js 每格給：p._fall = { kind 'back'｜'front'｜'butt', phase 'down'｜'lie'｜'up', u 這一段的進度, t 躺了幾秒, side }。
// 整個人的傾斜（root）也在這裡算，bodies.js 拿 fallTilt() 去轉；高度由 person.floorY() 貼著地板。
// legs [左, 右] 大腿往前抬的角度（負的是往前）、knees 膝蓋彎、A B 兩隻手、root 整個人的傾斜（後仰是負、前趴是正）
const POSES = {
  stand: { root: 0, legs: [0, 0], knees: [0, 0], A: [0.23, 0.02, 0.08], B: [0.23, 0.02, 0.08], lean: 0, chX: 0, nod: 0, free: 0 },
  // 往後倒：膝蓋先軟、手往後撐、下巴收起來護住後腦
  backAir: { root: -0.75, legs: [-0.55, -0.30], knees: [0.95, 0.65], A: [0.40, 0.18, -0.26], B: [0.36, 0.40, -0.10], lean: 0.28, chX: 0.25, nod: 0.45, free: 1, curl: -0.05 },
  backLie: { root: -1.55, legs: [-0.10, -0.72], knees: [0.18, 1.48], A: [0.44, 0.30, 0.03], B: [0.06, 0.26, 0.20], lean: 0, chX: 0.02, nod: 0.06, free: 1, curl: 0.3 },
  sitUp: { root: -0.35, legs: [-1.38, -1.86], knees: [0.38, 1.36], A: [0.32, 0.13, -0.26], B: [0.12, 0.60, 0.19], lean: 0.30, chX: 0.26, nod: 0.18, free: 1, curl: 0.1 }, // 坐起來，一手撐地、一手摸頭
  // 跌坐
  buttAir: { root: -0.35, legs: [-0.80, -0.65], knees: [0.95, 0.75], A: [0.38, 0.20, -0.18], B: [0.40, 0.30, -0.08], lean: 0.10, chX: 0.10, nod: 0.30, free: 1, curl: -0.05 },
  buttSit: { root: -0.32, legs: [-1.42, -1.88], knees: [0.36, 1.32], A: [0.31, 0.10, -0.26], B: [0.32, 0.11, -0.24], lean: 0.12, chX: 0.14, nod: 0.02, free: 1, curl: -0.05 },
  // 蹲著要站起來：手撐膝蓋
  squat: { root: 0.10, legs: [-1.75, -1.55], knees: [2.25, 2.05], A: [0.17, 0.08, 0.38], B: [0.17, 0.10, 0.36], lean: 0.62, chX: 0.16, nod: -0.25, free: 1, curl: 0.4 },
  rise: { root: 0.03, legs: [-0.85, -0.72], knees: [1.30, 1.12], A: [0.17, 0.06, 0.31], B: [0.20, 0.10, 0.27], lean: 0.50, chX: 0.12, nod: -0.18, free: 0.5, curl: 0.4 },
  // 往前撲：兩手伸出去撐
  frontAir: { root: 0.70, legs: [0.05, 0.25], knees: [0.45, 0.85], A: [0.20, 0.55, 0.46], B: [0.23, 0.48, 0.44], lean: 0.12, chX: -0.08, nod: -0.40, free: 1, curl: -0.05 },
  frontLie: { root: 1.52, legs: [0, 0.03], knees: [0.10, 0.30], A: [0.30, 0.64, 0.12], B: [0.33, 0.30, 0.10], lean: 0, chX: 0, nod: -0.30, turn: 0.55, free: 1, curl: 0.15 },
  pushUp: { root: 1.12, legs: [-0.35, -0.10], knees: [0.75, 0.50], A: [0.22, 0.46, 0.44], B: [0.22, 0.44, 0.44], lean: 0.05, chX: -0.05, nod: -0.35, free: 1, curl: -0.05 },
  allFours: { root: 0.12, legs: [-0.12, 0.02], knees: [1.62, 1.55], A: [0.20, 0.44, 0.47], B: [0.20, 0.42, 0.47], lean: 1.18, chX: 0.08, nod: -0.30, free: 1, curl: -0.05 },
  kneel: { root: 0.04, legs: [-1.52, 0.10], knees: [1.55, 1.62], A: [0.12, 0.12, 0.38], B: [0.24, 0.0, 0.14], lean: 0.42, chX: 0.14, nod: -0.10, free: 1, curl: 0.4 },
};
const UP = {
  back: [['backLie', 0], ['sitUp', 0.34], ['squat', 0.62], ['rise', 0.82], ['stand', 1]],
  butt: [['buttSit', 0], ['squat', 0.46], ['rise', 0.75], ['stand', 1]],
  front: [['frontLie', 0], ['pushUp', 0.22], ['allFours', 0.42], ['kneel', 0.64], ['rise', 0.84], ['stand', 1]],
};
const LIE = { back: 'backLie', butt: 'buttSit', front: 'frontLie' }, AIR = { back: 'backAir', butt: 'buttAir', front: 'frontAir' };

function between(F) {
  if (F.phase === 'down') return F.u < 0.55 ? ['stand', AIR[F.kind], easeOut(F.u / 0.55)] : [AIR[F.kind], LIE[F.kind], smooth((F.u - 0.55) / 0.45)];
  if (F.phase === 'lie') return [LIE[F.kind], LIE[F.kind], 0];
  const keys = UP[F.kind]; let i = 0;
  while (i < keys.length - 2 && keys[i + 1][1] <= F.u) i++;
  return [keys[i][0], keys[i + 1][0], smooth((F.u - keys[i][1]) / (keys[i + 1][1] - keys[i][1]))];
}
// 整個人的傾斜：往後是負、往前是正
export function fallTilt(F) {
  if (F.phase === 'down') return POSES[LIE[F.kind]].root * F.u * F.u;
  const [a, b, k] = between(F);
  const settle = F.phase === 'lie' ? 0.06 * Math.exp(-7 * F.t) * Math.abs(Math.sin(F.t * 15)) : 0; // 落地彈一下
  return mix(POSES[a].root, POSES[b].root, k) * (1 - settle);
}

function fall(p, pose) {
  const F = p._fall, [an, bn, k] = between(F), a = POSES[an], b = POSES[bn], s = F.side;
  const own = smooth(F.phase === 'down' ? F.u * 4 : F.phase === 'up' ? (1 - F.u) * 5 : 1); // 一開始和最後跟原本的動作接起來
  const get = (key) => mix(a[key] ?? 0, b[key] ?? 0, k);
  for (const key of Object.keys(rest)) if (own > 0 && !/Palm|palm|phone|ticket|pen|snack|cup|mouth|scroll|filming/.test(key)) pose[key] = mix(pose[key], rest[key], own);
  pose.sit *= 1 - own; pose.palmX *= 1 - own;
  pose.lean += get('lean') * own; pose.chX += get('chX') * own; pose.nod += get('nod') * own; pose.turn += get('turn') * own * s;
  pose.free = Math.max(pose.free, get('free')); pose.lift = 0;
  const near = s > 0 ? ['left', 'right'] : ['right', 'left'];
  near.forEach((n, i) => { pose[n + 'Leg'] = mix(a.legs[i], b.legs[i], k); pose[n + 'Knee'] = mix(a.knees[i], b.knees[i], k); });
  pose.spread = 0.09 * get('free');
  // 躺著：胸口還在喘，偶爾動一下腳
  if (F.phase === 'lie' && !F.stay) { pose.chX += 0.03 * Math.sin(F.t * 5); pose.turn += 0.18 * Math.sin(F.t * 2.3) * smooth((F.t - 0.5) * 2); }
  const flail = F.phase === 'down' ? Math.sin(F.u * Math.PI) * 0.05 : 0;
  for (const [which, side, w] of [['A', s, 1], ['B', -s, 1]]) {
    const x = a[which], y = b[which], i = side > 0 ? 'r' : 'l';
    pose[i + 'x'] = mix(pose[i + 'x'], side * mix(x[0], y[0], k), own * w);
    pose[i + 'y'] = mix(pose[i + 'y'], mix(x[1], y[1], k) + flail, own); pose[i + 'z'] = mix(pose[i + 'z'], mix(x[2], y[2], k), own);
    pose[i + 'W'] = own; pose[i + 'Curl'] = mix(pose[i + 'Curl'], get('curl') || 0.26, own); pose[i + 'Turn'] = -1.1 * own; pose[i + 'Flex'] = -0.5 * own * (F.phase === 'lie' ? 0.2 : 1); pose[i + 'Pole'] = 0.3 * own;
  }
}

// 共用的暫存（不每格新增物件）
const quat = new THREE.Quaternion(), quat2 = new THREE.Quaternion(), axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), axisZ = new THREE.Vector3(), point = new THREE.Vector3();
// 照目前的姿勢、整個人轉成 q 之後，最低的地方離原點多低（正的，公尺）。躺著、跪著、坐在地上時拿來貼地
// at 會填上髖部轉完之後的位置
export function floorY(p, q, at, hands = false) { // hands：往前撲、四肢著地時手也撐著地；躺著坐著時不算，不然會被手肘墊高
  const { hips, torso, chest, legs, arms } = p._model, size = p._visual.scale;
  let low = Infinity;
  const probe = (v, r) => { v.multiply(size).applyQuaternion(q); low = Math.min(low, v.y - r); };
  quat.copy(hips.quaternion);
  for (const { leg, knee } of legs) {
    quat2.copy(quat).multiply(leg.quaternion);
    const top = axisX.copy(leg.position).applyQuaternion(quat).add(hips.position);
    const k = axisY.set(0, -THIGH, 0).applyQuaternion(quat2).add(top);
    const foot = axisZ.set(0, -SHIN, 0).applyQuaternion(quat2.multiply(knee.quaternion)).add(k);
    probe(point.copy(k), 0.065); probe(point.copy(foot), 0.085);
  }
  probe(point.copy(hips.position), 0.105);
  quat.multiply(torso.quaternion);
  quat2.copy(quat).multiply(chest.quaternion);
  const base = axisX.copy(chest.position).applyQuaternion(quat).add(hips.position);
  probe(point.set(0, 0.40, 0).applyQuaternion(quat2).add(base), 0.115);
  probe(point.copy(p._model.head.position).applyQuaternion(quat2).add(base), 0.125);
  if (hands) for (const { hand, lower } of arms) { probe(point.copy(hand.position).applyQuaternion(quat2).add(base), 0.035); probe(point.copy(lower.position).applyQuaternion(quat2).add(base), 0.045); }
  at?.copy(hips.position).multiply(size).applyQuaternion(q);
  return -low;
}
