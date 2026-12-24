import { HIP_Y, SHIN, SHOULDER_X, SHOULDER_Y, THIGH } from './model.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const restX = SHOULDER_X + 0.036;
const restY = SHOULDER_Y - 0.525;
const COUNTER_SURFACE = 1.10;
const TYPING_SURFACE = 0.86;

export const rest = Object.freeze({
  lift: 0, fall: 0, flatten: 0, lean: 0, sway: 0, twist: 0,
  nod: 0, tilt: 0, turn: 0,
  lx: -restX, ly: restY, lz: 0.04, rx: restX, ry: restY, rz: 0.04,
  leftLeg: 0, rightLeg: 0, leftKnee: 0, rightKnee: 0,
  spread: 0, phone: 0, scroll: 0, point: 0, pick: 0, ear: 0, slap: 0, sit: 0, palmX: 0, leftPalmZ: 0, rightPalmZ: 0,
  shoulder: 0, mouth: 0, watch: 0, pen: 0, snack: 0, cup: 0, cupTilt: 0,
  filming: 0, salute: 0, pickedUp: 0, rightPalmX: 0,
  leftSide: 0, rightSide: 0, leftFoot: 0, rightFoot: 0, ticket: 0, book: 0,
  // free：腿照姿勢裡的角度擺（跳舞、昏倒）；0 是腳踩在地上，髖往哪裡移腿自己彎
  free: 0,
  // 骨盆：左右前後移、轉、往一邊沉；胸椎：前彎 chX、轉 chY、側彎 chZ；jut 脖子往前伸
  hipX: 0, hipZ: 0, hipYaw: 0, hipRoll: 0, chX: 0, chY: 0, chZ: 0, jut: 0,
  // 每隻手：聳肩 Sh、手腕跟著前臂的程度 W（0 是照舊用 palmX 那幾個角度）、翻掌 Turn（0 虎口朝上、+ 掌心朝上、- 掌心朝下）、
  // 手腕彎 Flex、握拳 Curl（0 張開、1 握緊）、食指伸直 Index、手肘往外 Pole
  lSh: 0, rSh: 0, lW: 0, rW: 0, lTurn: 0, rTurn: 0, lFlex: 0, rFlex: 0,
  lCurl: 0.26, rCurl: 0.26, lIndex: 0, rIndex: 0, lPole: 0, rPole: 0,
});

function hands(pose, x, y, z) {
  pose.lx = -x;
  pose.rx = x;
  pose.ly = pose.ry = y;
  pose.lz = pose.rz = z;
}

// 走路的樣子。stride 步幅、bounce 起伏、arm 擺手、lean 前傾、sway 左右晃、twist 肩膀跟著轉、
// lift 腳抬多高、spread 兩腳開多寬、nod 低頭、behind 手背在後面、phone 邊走邊滑。
const NORMAL = { stride: 1, bounce: 1, arm: 1, lean: 0.05, sway: 0.03, twist: 1, lift: 1, spread: 0, nod: 0 };
export const GAITS = {
  normal: NORMAL,
  elder: { ...NORMAL, stride: 0.70, bounce: 0.45, arm: 0.45, lean: 0.06, sway: 0.055, twist: 0.5, lift: 0.45, spread: 0.03 },
  swagger: { ...NORMAL, stride: 0.95, arm: 1.5, lean: -0.05, sway: 0.065, twist: 1.7, spread: 0.075 },
  hurry: { ...NORMAL, stride: 1.08, bounce: 1.1, arm: 1.25, lean: 0.09, sway: 0.02 },
  slouch: { ...NORMAL, stride: 0.9, bounce: 0.6, arm: 0.5, lean: 0.11, nod: 0.22 },
  phone: { ...NORMAL, stride: 0.82, bounce: 0.6, arm: 0.5, lean: 0.07, phone: true },
  stroll: { ...NORMAL, stride: 0.86, arm: 0.75, sway: 0.055 },
  heavy: { ...NORMAL, stride: 0.96, bounce: 1.2, arm: 0.85, sway: 0.05, spread: 0.04 },
  boss: { ...NORMAL, stride: 0.9, bounce: 0.8, arm: 0.2, lean: -0.06, sway: 0.04, behind: true },
  // 行員。襄理：小碎步、身體往前衝、手肘彎起來用力擺（pump），慢慢巡的時候（每秒 1.5 公尺以下）手背在後面；
  // 珮珮姐：拖著腳、屁股晃、邊走邊滑手機；警衛：挺直、步子平穩
  manager: { ...NORMAL, stride: 0.80, bounce: 1.15, arm: 1.5, lean: 0.14, sway: 0.022, twist: 0.8, lift: 0.85, behind: 1.5, pump: 0.09 },
  lazy: { ...NORMAL, stride: 0.80, bounce: 0.45, arm: 0.4, lean: -0.02, sway: 0.075, twist: 1.5, lift: 0.3, spread: 0.015, nod: 0.12, phone: true },
  steady: { ...NORMAL, stride: 1.0, bounce: 0.7, arm: 0.85, lean: 0, sway: 0.016, twist: 0.6, lift: 0.95, spread: 0.04 },
};

const LEG = THIGH + SHIN;
const ANKLE = 0.10; // 腳踝離地多高
const BALL = 0.11;  // 腳踝到前腳掌的距離
const clamp01 = value => Math.min(1, Math.max(0, value));
const smooth = value => { const t = clamp01(value); return t * t * (3 - 2 * t); };

// 一隻腳在一步裡的位置（相對於髖關節，z 沿著移動方向）。踩地時等速往後，所以腳掌不會在地上滑；
// 最後一段腳跟先離地（pitch，前腳掌還踩著，腳踝的位置由 person.js 照角度補）；離地後抬起來往前擺。
function footAt(foot, p, reach, stance, lift, roll) {
  foot.down = p < stance;
  if (foot.down) {
    const t = p / stance;
    foot.z = reach * (0.8 - 2 * t);
    foot.y = 0;
    // 腳跟先著地、放平，最後踮起來
    foot.pitch = roll * smooth((t - 0.6) / 0.4) - Math.min(0.26, reach * 1.1) * (1 - smooth(t / 0.16));
  } else {
    const u = (p - stance) / (1 - stance);
    foot.z = reach * (-1.2 + 2 * smooth(u));
    foot.y = lift * Math.sin(Math.PI * u) ** 1.2;
    foot.pitch = roll * (1 - smooth(u * 2.2)) - Math.min(0.26, reach * 1.1) * smooth((u - 0.45) / 0.5);
  }
}

// 把走路疊到目前的姿勢上。walk：{ phase 步伐進度, half 半步長（往前，模型單位）, side 半步長（往旁邊）, weight 0～1, run,
// feet 兩隻腳要踩的地方（person.js 拿去解腿的角度）, push 加減速, bank 轉彎 }
// 上半身照原本的動作；只有垂在身旁的手會跟著擺。
export function locomote(pose, walk, look) {
  const style = GAITS[look.gait] ?? NORMAL;
  const { weight: w, run, stance } = walk;
  if (w < 0.004) return;
  const p = walk.phase - Math.floor(walk.phase);
  const half = walk.half * w;
  const side = walk.side * w;
  const reach = Math.hypot(half, side);
  const along = reach > 1e-5 ? half / reach : 1;
  const across = reach > 1e-5 ? side / reach : 0;
  // 髖的高度：前腳落地時腿剛好伸直，單腳撐著的時候再高一點；跑步騰空時整個人浮起來
  const front = Math.min(0.8 * reach, LEG * 0.7);
  const low = LEG - Math.sqrt(LEG * LEG - front * front) * 0.992;
  const rise = 0.5 - 0.5 * Math.cos(4 * Math.PI * (p - 0.04));
  const air = run ? 0.5 - 0.5 * Math.cos(4 * Math.PI * (p - stance / 2 - 0.25)) : 0;
  pose.lift += -low * (1 - 0.7 * rise * Math.min(1.2, style.bounce)) * (run ? 0.6 : 1) + 0.05 * air * w;
  const height = (run ? 0.17 : 0.070) * style.lift * w + 0.012;
  const roll = Math.min(0.72, reach * 2.3) * (run ? 1.1 : 1);
  for (const i of [0, 1]) {
    const foot = walk.feet[i];
    footAt(foot, (p + i * 0.5) % 1, reach, stance, height, roll);
    foot.x = foot.z * across;
    foot.z *= along;
  }
  // 第 0 隻腳在前面時是 1，換另一隻在前面是 -1
  const swing = Math.cos(TAU * (p - 0.02));
  const over = Math.sin(TAU * (p - 0.06)); // 重心在第 0 隻腳上是 1
  const big = Math.min(1, reach * 4) * w;
  pose.spread += style.spread * w;
  pose.lean += (style.lean + (run ? 0.17 : 0)) * w + walk.push;
  // 骨盆跟著腿往前送、往抬腳那邊沉一點；肩膀反方向轉
  pose.hipYaw += 0.10 * swing * big * (0.6 + 0.4 * style.twist);
  pose.hipRoll += 0.045 * over * big;
  pose.hipX -= 0.022 * over * w;
  pose.twist -= 0.11 * swing * big;
  pose.chY -= (0.05 + 0.09 * style.twist) * Math.cos(TAU * (p - 0.05)) * big;
  pose.sway += style.sway * over * w - walk.bank;
  pose.chZ -= 0.05 * over * big;
  pose.turn += walk.bank * 2.4 + 0.05 * swing * big; // 頭先轉過去，而且不跟著肩膀晃
  pose.nod += (style.nod + (style.phone ? 0.30 : 0)) * w - style.lean * 0.5 * w + 0.02 * Math.cos(2 * TAU * p) * big;
  // 擺手：跟同一邊的腳相反，比腳慢一點點
  // behind：手背在後面。true 是一直背著；給數字是走得比這個速度慢才背著（快起來就放下來擺手）
  const hold = style.behind && !run && freeArm(pose, 'l') && freeArm(pose, 'r')
    ? (style.behind === true ? 1 : smooth((style.behind - (walk.speed ?? 0)) / 0.4)) : 0;
  const amount = (0.03 + reach * 0.42) * style.arm * (run ? 1.4 : 1) * (1 - hold);
  if (hold > 0) {
    const k = w * hold;
    pose.lx += (-0.045 - pose.lx) * k; pose.rx += (0.050 - pose.rx) * k;
    pose.ly += 0.085 * k; pose.ry += 0.075 * k;
    pose.lz += (-0.150 - pose.lz) * k; pose.rz += (-0.150 - pose.rz) * k;
    if (hold >= 1) return;
    // 手正要放下來或背回去：兩邊各擺一點，下面不再用「手是不是垂著」判斷
    pose.lz -= swing * amount; pose.rz += swing * amount;
    return;
  }
  const pump = style.pump ?? 0;
  if (style.phone && !run && freeArm(pose, 'r')) {
    pose.phone = 1;
    pose.scroll = Math.sin(walk.phase * 9);
    pose.rx = 0.105; pose.ry = 0.259; pose.rz = 0.255;
  }
  for (const [k, side2, lead] of [['l', -1, -1], ['r', 1, 1]]) {
    if (!freeArm(pose, k)) continue;
    const a = lead * Math.cos(TAU * (p - 0.06)); // 1 是擺到最前面
    const fore = Math.max(0, a);
    pose[k + 'z'] += (a + 0.12) * amount;
    // 往前擺的時候手肘彎起來、手往中間帶；往後擺手臂比較直
    pose[k + 'y'] += (fore * amount * 0.55 + (run ? 0.20 : pump)) * w;
    pose[k + 'x'] += side2 * (style.spread * 0.6 - fore * amount * 0.12) * w;
    pose[k + 'W'] = 0.75 * w;
    pose[k + 'Flex'] = -0.22 * Math.sin(TAU * (p - 0.06)) * lead * Math.min(1, amount * 6) * w;
    pose[k + 'Curl'] += (run ? 0.6 : 0.12) * w;
  }
}

export function freeArm(pose, k) {
  return Math.abs(Math.abs(pose[k + 'x']) - restX) + Math.abs(pose[k + 'y'] - restY) + Math.abs(pose[k + 'z'] - rest.lz) < 0.03;
}

function easeBetween(time, start, end) {
  const progress = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return progress * progress * (3 - 2 * progress);
}

function gesture(time, start, raised, release, end) {
  return easeBetween(time, start, raised) * (1 - easeBetween(time, release, end));
}

function wristHeight(pose, scaleY, look, height, reach) {
  // Undo the torso pitch and hip drop to meet a surface at a fixed scene height.
  const lean = pose.lean + look.lean;
  const hip = HIP_Y + pose.lift - sittingDrop(pose.sit);
  return (height / scaleY - hip + reach * Math.sin(lean)) / Math.cos(lean);
}

function crouch(pose, thigh, knee) {
  pose.leftLeg = pose.rightLeg = -thigh;
  pose.leftKnee = pose.rightKnee = knee;
  pose.lift -= THIGH * (1 - Math.cos(thigh)) + SHIN * (1 - Math.cos(knee - thigh));
}

const motions = {
  idle(pose, time, scaleY, look) {
    if (look.accessories.has('phone')) motions.scroll(pose, time);
  },
  // 走和跑的腳步由 locomote() 依實際移動速度疊上去，這裡不用動
  walk() {},
  run() {},
  // 低頭滑手機
  scroll(pose, time) {
    const glance = gesture(time % 7, 5.2, 5.6, 6.3, 6.8);
    pose.phone = 1;
    pose.scroll = Math.sin(time * 6);
    pose.nod += 0.34 - 0.40 * glance;
    pose.rx = 0.105;
    pose.ry = 0.259;
    pose.rz = 0.255;
  },
  // 看一下手上的號碼牌，再抬頭看叫號燈
  ticket(pose, time) {
    const cycle = time % 6;
    const read = gesture(cycle, 0.2, 0.8, 2.6, 3.2);
    const up = gesture(cycle, 3.0, 3.6, 5.0, 5.6);
    pose.ticket = 1;
    pose.lx = mix(-restX, -0.060, read);
    pose.ly = mix(restY + 0.03, 0.330, read);
    pose.lz = mix(0.09, 0.250, read);
    pose.leftPalmZ = -0.5 * read;
    pose.palmX = -0.9 * read;
    pose.nod += 0.36 * read - 0.22 * up;
    pose.turn = -0.10 * read;
    pose.lift += 0.012 * up;
  },
  // 伸長脖子看叫號螢幕
  peek(pose, time) {
    const cycle = time % 5;
    const crane = gesture(cycle, 0.2, 1.0, 3.0, 3.8);
    const side = Math.sin(time * 0.9) > 0 ? 1 : -1;
    pose.lean = 0.10 * crane;
    pose.sway = 0.14 * crane * side;
    pose.lift += 0.022 * crane;
    pose.nod += -0.26 * crane;
    pose.tilt = -0.10 * crane * side;
    pose.shoulder = 0.012 * crane;
  },
  // 翻包包找印章：一手撐開包包、一手在裡面掏
  rummage(pose, time) {
    const dig = Math.sin(time * TAU * 2.2);
    const pause = gesture(time % 4.5, 3.2, 3.5, 4.0, 4.4);
    pose.lean = 0.16;
    pose.nod += 0.42 - 0.3 * pause;
    pose.turn = -0.16;
    pose.lx = -0.150;
    pose.ly = 0.130;
    pose.lz = 0.215;
    pose.rx = -0.020 + 0.030 * dig * (1 - pause);
    pose.ry = 0.120 + 0.035 * Math.cos(time * TAU * 2.2) * (1 - pause);
    pose.rz = 0.235;
    pose.rightPalmX = -0.7;
    pose.palmX = -0.5;
    pose.shoulder = 0.010 * dig;
  },
  angry_point(pose, time) {
    pose.point = 1;
    pose.lean = 0.17;
    pose.nod = -0.13 + Math.sin(time * 11) * 0.09;
    pose.lx = -0.205;
    pose.ly = 0.056;
    pose.lz = 0.084;
    pose.rx = 0.156;
    pose.ry = 0.48 + Math.sin(time * 9) * 0.036;
    pose.rz = 0.449 + Math.sin(time * 9) * 0.045;
  },
  // 指著你的臉罵（angry_point 指得比較低，隔著櫃檯會被檯面擋住）
  scold(pose, time) {
    pose.point = 1;
    pose.lean = 0.12;
    pose.nod = -0.1 + Math.sin(time * 11) * 0.07;
    pose.lx = -0.205; pose.ly = 0.056; pose.lz = 0.084;
    pose.rx = 0.24; pose.ry = 0.66 + Math.sin(time * 9) * 0.03; pose.rz = 0.42 + Math.sin(time * 9) * 0.045;
  },
  slam_counter(pose, time, scaleY, look) {
    const beat = (time * 1.36) % 1;
    const drop = Math.min(1, Math.max(0, (beat - 0.46) / 0.12));
    const windup = Math.sin(Math.min(1, beat / 0.46) * Math.PI / 2);
    const raise = windup * (1 - drop ** 2);
    const recover = Math.max(0, Math.min(1, (beat - 0.70) / 0.20));
    const strike = drop * (1 - recover);
    // Torso-local Y adjusted for body scale, bob, and forward lean.
    pose.lean = 0.045 + strike * 0.15;
    pose.slap = 1 - raise;
    pose.sway = 0;
    const z = mix(0.328, 0.219, raise);
    const lean = pose.lean + look.lean;
    // The wrist sits above the counter so the underside of the palm lands on it.
    const counter = (1.05 / scaleY + 0.006 - HIP_Y - pose.lift + (z + 0.045) * Math.sin(lean)) / Math.cos(lean);
    hands(pose, mix(0.173, 0.245, raise), mix(counter, 0.637, raise), z);
    pose.nod = strike * -0.19;
    pose.leftKnee = pose.rightKnee = strike * 0.10;
  },
  phone(pose, time) {
    pose.phone = 1;
    pose.ear = 1;
    pose.nod = 0.058 + Math.sin(time * 2.4) * 0.027;
    pose.tilt = -0.077;
    pose.rx = 0.151;
    pose.ry = 0.626;
    pose.rz = 0.014;
  },
  arms_crossed(pose, time) {
    pose.tilt = Math.sin(time * 2) * 0.05;
    pose.lx = 0.125;
    pose.rx = -0.125;
    pose.ly = 0.320;
    pose.ry = 0.258;
    pose.lz = 0.169;
    pose.rz = 0.179;
  },
  wave(pose, time) {
    pose.rx = 0.38 + Math.sin(time * 10) * 0.092;
    pose.ry = 0.755 + Math.cos(time * 10) * 0.035;
    pose.rz = 0.107;
    pose.rightPalmZ = 2.65 + Math.sin(time * 10) * 0.33;
    pose.tilt = -0.09;
  },
  cheer(pose, time) {
    pose.free = 1;
    const bounce = (1 + Math.sin(time * 10)) / 2;
    pose.lift += 0.105 * bounce;
    hands(pose, 0.34 + 0.12 * bounce, 0.72 + 0.10 * bounce, 0.125);
    pose.nod = -0.13;
    pose.leftPalmZ = -2.7;
    pose.rightPalmZ = 2.7;
    pose.spread = 0.12;
  },
  stunned(pose, time) {
    const wobble = Math.sin(time * 6);
    pose.sway = 0.095 * wobble;
    pose.tilt = -0.15 * wobble;
    hands(pose, 0.47, 0.23, 0.153);
  },
  flattened(pose, time) {
    pose.free = 1;
    pose.flatten = 0.96 + 0.03 * Math.sin(time * 7);
    pose.nod = 0.08;
    hands(pose, 0.66, 0.37, 0.08);
    pose.spread = 0.25;
  },
  hit_react(pose, time) {
    pose.lean = -0.30 * Math.cos(time * 12) * Math.exp(-time * 3);
    pose.sway = 0.13 * Math.sin(time * 10) * Math.exp(-time * 2.4);
    hands(pose, 0.52, 0.48, 0.23);
  },
  nose_pick(pose, time) {
    pose.pick = 1;
    pose.turn = 0.01;
    pose.tilt = 0.025;
    pose.rx = 0.019;
    pose.ry = 0.640 + Math.sin(time * 11) * 0.009;
    pose.rz = 0.107;
  },
  clap(pose, time) {
    const spread = (1 - Math.cos(time * TAU * 2.8)) * 0.5;
    hands(pose, 0.036 + spread * 0.18, 0.414, 0.284 - 0.04 * spread);
    pose.palmX = -0.52;
    pose.leftPalmZ = 0.63;
    pose.rightPalmZ = -0.63;
    pose.nod = spread * 0.08;
  },
  beg(pose, time) {
    const plead = Math.sin(time * 7);
    hands(pose, 0.055, 0.502 + 0.052 * plead, 0.30);
    pose.lean = 0.17;
    pose.palmX = -1.10;
    pose.nod = -0.14 + 0.13 * plead;
  },
  shrug(pose, time) {
    const shrug = (1 - Math.cos(time * 4)) / 2;
    hands(pose, 0.34 + 0.18 * shrug, 0.25 + 0.27 * shrug, 0.15);
    pose.lift += 0.022 * shrug;
    pose.tilt = 0.20 * shrug;
  },
  dance(pose, time) {
    pose.free = 1;
    const swing = Math.sin(time * 7.5);
    const kick = Math.cos(time * 7.5);
    pose.lift += 0.07 * Math.abs(kick);
    pose.sway = 0.21 * swing;
    pose.twist = 0.40 * swing;
    pose.tilt = -0.21 * swing;
    pose.turn = -0.22 * swing;
    pose.leftLeg = -0.38 * kick;
    pose.rightLeg = 0.38 * kick;
    pose.leftKnee = 0.31 * Math.max(0, kick);
    pose.rightKnee = 0.31 * Math.max(0, -kick);
    pose.spread = 0.13;
    hands(pose, 0.43, 0.65, 0.18);
    pose.ly += 0.17 * swing;
    pose.ry -= 0.17 * swing;
  },
  faint(pose, time) {
    pose.free = 1;
    const progress = Math.min(1, time / 0.65);
    pose.fall = -Math.PI * 0.5 * progress * progress;
    pose.nod = -0.07 * (1 - progress);
  },
  check_watch(pose, time) {
    const cycle = time % 2;
    const check = gesture(cycle, 0.06, 0.36, 1.43, 1.88);
    const shake = gesture(cycle, 0.75, 0.96, 1.28, 1.51);
    pose.watch = 1;
    pose.lx = mix(-restX, 0.025, check);
    pose.ly = mix(restY, 0.40, check);
    pose.lz = mix(rest.lz, 0.235, check);
    pose.leftPalmZ = -0.88 * check;
    pose.nod += 0.38 * check;
    pose.turn = check * -0.10 + 0.22 * shake * Math.sin(cycle * TAU * 3.2);
    pose.lean = 0.065 * check;
  },
  tap_counter(pose, time, scaleY, look) {
    const beat = time * TAU * 4.1;
    const lift = ((1 - Math.cos(beat)) * 0.5) ** 1.6;
    const weight = Math.sin(time * TAU * 1.4);
    pose.lean = 0.12;
    pose.sway = 0.095 * weight;
    pose.twist = 0.045 * weight;
    pose.nod += 0.11 + 0.045 * Math.sin(beat * 0.5);
    pose.rx = 0.156;
    pose.rz = 0.31;
    pose.ry = wristHeight(pose, scaleY, look, COUNTER_SURFACE + 0.045, pose.rz) + 0.056 * lift;
    pose.rightPalmX = -1.28;
  },
  sigh(pose, time) {
    const cycle = time % 3;
    const inhale = gesture(cycle, 0.13, 0.93, 1.13, 1.61);
    const exhale = gesture(cycle, 1.23, 1.81, 2.37, 2.98);
    pose.shoulder = 0.043 * inhale - 0.021 * exhale;
    pose.lift += 0.022 * inhale - 0.015 * exhale;
    pose.lean = -0.075 * inhale + 0.17 * exhale;
    pose.nod += -0.31 * inhale + 0.36 * exhale;
    pose.mouth = 0.50 * gesture(cycle, 1.08, 1.38, 1.56, 1.99);
    hands(pose, restX + 0.023 * inhale, restY + pose.shoulder, rest.lz);
  },
  lean_in(pose, time) {
    const scan = Math.sin(time * TAU * 0.41);
    pose.lean = 0.35 + 0.035 * Math.cos(time * TAU * 0.82);
    pose.sway = 0.13 * scan;
    pose.twist = 0.17 * scan;
    pose.turn = 0.32 * scan;
    pose.tilt = -0.13 * scan;
    pose.nod += 0.085;
    hands(pose, 0.24, 0.071, 0.16);
  },
  hands_hips(pose, time) {
    const weight = Math.sin(time * TAU * 0.68);
    hands(pose, 0.173, 0.099, 0.032);
    pose.leftPalmZ = -0.34;
    pose.rightPalmZ = 0.34;
    pose.sway = 0.125 * weight;
    pose.twist = 0.075 * weight;
    pose.turn = -0.095 * weight;
    pose.nod += -0.19;
  },
  write(pose, time, scaleY, look) {
    const cycle = time % 2.4;
    const stroke = cycle * TAU * 3 / 2.4;
    const line = Math.sin(cycle * TAU / 2.4);
    const lift = gesture(cycle, 1.60, 1.80, 1.97, 2.24);
    pose.pen = 1;
    pose.lean = 0.23;
    pose.sway = 0;
    pose.nod += 0.40;
    pose.turn = 0.12;
    pose.lx = -0.17;
    pose.lz = 0.27;
    pose.ly = wristHeight(pose, scaleY, look, COUNTER_SURFACE + 0.086, pose.lz);
    pose.rx = 0.105 + 0.063 * line + 0.017 * Math.sin(stroke);
    pose.rz = 0.31 + 0.021 * Math.cos(stroke);
    pose.ry = wristHeight(pose, scaleY, look, COUNTER_SURFACE + 0.126, pose.rz) + 0.036 * lift;
    pose.rightPalmZ = -0.26;
  },
  eat(pose, time) {
    const cycle = time % 2.6;
    const bite = gesture(cycle, 0.10, 0.64, 0.85, 1.24);
    const chew = gesture(cycle, 0.84, 1.11, 1.98, 2.39);
    const jaw = (1 - Math.cos(cycle * TAU * 4.5)) * 0.5;
    pose.snack = 1;
    pose.rx = mix(0.218, 0.038, bite);
    pose.ry = mix(0.315, 0.654, bite);
    pose.rz = mix(0.222, 0.182, bite);
    pose.rightPalmZ = -0.40 * bite;
    pose.nod += 0.14 * bite + 0.11 * chew * jaw;
    pose.mouth = 0.48 * chew * jaw + 0.58 * gesture(cycle, 0.38, 0.65, 0.68, 0.86);
  },
  drink(pose, time) {
    const cycle = time % 3.2;
    const raise = gesture(cycle, 0.23, 0.86, 1.86, 2.52);
    const sip = gesture(cycle, 0.86, 1.27, 1.80, 2.04);
    pose.cup = 1;
    pose.cupTilt = -0.53 * sip;
    pose.rx = mix(0.235, 0.052, raise);
    pose.ry = mix(0.335, 0.579, raise) + 0.042 * sip;
    pose.rz = mix(0.216, 0.186, raise);
    pose.nod += 0.17 * raise - 0.28 * sip;
  },
  talk(pose, time) {
    const cycle = time % 2.6;
    const right = gesture(cycle, 0.03, 0.31, 0.61, 1.19);
    const left = gesture(cycle, 0.87, 1.23, 1.66, 2.35);
    const cadence = Math.sin(cycle * TAU * 4.5);
    pose.rx = mix(0.21, 0.405, right);
    pose.ry = mix(0.14, 0.41 + 0.044 * cadence, right);
    pose.rz = mix(0.12, 0.30, right);
    pose.lx = mix(-0.21, -0.37, left);
    pose.ly = mix(0.14, 0.41 + 0.038 * cadence, left);
    pose.lz = mix(0.12, 0.32, left);
    pose.leftPalmZ = 0.90 * left;
    pose.rightPalmZ = -0.97 * right;
    pose.palmX = -0.48;
    pose.turn = 0.10 * right - 0.13 * left;
    pose.nod += (right + left) * (0.045 + 0.06 * cadence);
    pose.mouth = Math.max(right, left) * (0.27 + 0.24 * cadence);
  },
  sit_type(pose, time, scaleY, look) {
    sit(pose);
    const cadence = time * TAU * 5.3;
    pose.lean = 0.13;
    pose.nod += 0.28 + Math.sin(time * TAU * 0.62) * 0.10;
    pose.rz = 0.31 + 0.012 * Math.sin(cadence * 0.49);
    pose.lz = 0.31 - 0.018 * Math.sin(cadence * 0.49);
    pose.ry = wristHeight(pose, scaleY, look, TYPING_SURFACE + 0.070, pose.rz)
      + 0.025 * (1 + Math.sin(cadence));
    pose.ly = wristHeight(pose, scaleY, look, TYPING_SURFACE + 0.070, pose.lz)
      + 0.025 * (1 + Math.sin(cadence + 2.4));
  },
  bow(pose, time) {
    const cycle = time % 2.15;
    const bow = gesture(cycle, 0.15, 0.76, 1.11, 1.88);
    pose.lean = 0.93 * bow;
    pose.nod += 0.24 * bow;
    pose.sway *= 1 - bow;
    hands(pose, 0.162, 0.038, 0.045 + bow * 0.045);
  },
  pick_up(pose, time, scaleY, look) {
    const cycle = time % 3.1;
    const reach = gesture(cycle, 0.10, 0.90, 1.12, 1.95);
    const inspect = gesture(cycle, 1.22, 2.00, 2.52, 3.05);
    pose.pickedUp = gesture(cycle, 1.03, 1.20, 2.64, 3.05);
    const thigh = 1.22;
    const forwardLean = 1.19;
    const wristY = 0.32;
    const wristZ = 0.47;
    const lean = forwardLean + look.lean;
    // Fit the shin angle to the lowered wrist so shorter avatars stop above the floor.
    const hipAtReach = 0.14 / scaleY - wristY * Math.cos(lean) + wristZ * Math.sin(lean);
    const shinCos = 1 - (HIP_Y - hipAtReach - THIGH * (1 - Math.cos(thigh))) / SHIN;
    const knee = thigh + Math.acos(Math.max(-1, Math.min(1, shinCos)));
    crouch(pose, thigh * reach, knee * reach);
    pose.lean = forwardLean * reach + 0.06 * inspect;
    pose.sway = 0.10 * reach;
    pose.lz = mix(rest.lz, 0.12, reach);
    pose.ly = mix(restY, 0.16, reach);
    pose.rx = mix(mix(restX, 0.165, reach), 0.101, inspect);
    pose.ry = mix(mix(restY, wristY, reach), 0.44, inspect);
    pose.rz = mix(mix(rest.rz, wristZ, reach), 0.265, inspect);
    pose.turn = 0.18 * inspect;
    pose.nod += -0.13 * reach + 0.46 * inspect;
    pose.rightPalmX = -lean * reach;
    pose.rightPalmZ = -0.88 * inspect;
  },
  cower(pose, time) {
    const cycle = time % 1.7;
    const flinch = gesture(cycle, 0.12, 0.27, 0.31, 0.73);
    const shake = 0.013 * Math.sin(time * TAU * 7);
    crouch(pose, 0.57 + 0.24 * flinch, 1.09 + 0.37 * flinch);
    pose.lean = 0.27 + 0.17 * flinch;
    pose.sway = 0.075 + 0.15 * flinch + shake;
    pose.shoulder = 0.026;
    hands(pose, 0.172 + 0.035 * flinch, 0.688 - 0.025 * flinch, 0.145);
    pose.ly += shake;
    pose.ry -= shake;
    pose.leftPalmZ = 2.40;
    pose.rightPalmZ = -2.54;
    pose.nod += 0.26 + 0.11 * flinch;
    pose.turn = -0.22;
    pose.spread = 0.12;
  },
  film(pose, time) {
    const aim = Math.sin(time * TAU * 0.57);
    pose.phone = pose.filming = 1;
    pose.lean = 0.065;
    pose.twist = 0.11 * aim;
    pose.sway = -0.035 * aim;
    pose.turn = 0.07 * aim;
    pose.rx = 0.169 + 0.028 * aim;
    pose.ry = 0.656 + 0.014 * Math.sin(time * TAU * 0.79);
    pose.rz = 0.47;
    pose.lx = 0.079 + 0.025 * aim;
    pose.ly = pose.ry - 0.024;
    pose.lz = 0.404;
    pose.leftPalmZ = 0.93;
    pose.nod += 0.095;
  },
  hands_up(pose, time) {
    const tremble = Math.sin(time * TAU * 6.2);
    hands(pose, 0.345 + 0.012 * tremble, 0.723 + 0.014 * tremble, 0.15);
    pose.ry += 0.023 * Math.cos(time * TAU * 6.2);
    pose.leftPalmZ = -2.78 + 0.08 * tremble;
    pose.rightPalmZ = 2.78 - 0.08 * tremble;
    pose.lean = -0.08;
    pose.nod += -0.10;
  },
  salute(pose, time) {
    const cycle = time % 2.35;
    const salute = gesture(cycle, 0.12, 0.44, 0.95, 1.27);
    const flick = gesture(cycle, 0.88, 1.01, 1.10, 1.30);
    pose.salute = salute;
    pose.rx = mix(restX, 0.161, salute) + 0.11 * flick;
    pose.ry = mix(restY, 0.745, salute) + 0.075 * flick;
    pose.rz = mix(rest.rz, 0.106, salute);
    pose.rightPalmZ = -1.33 * salute - 0.48 * flick;
    pose.nod += -0.105 * salute;
    pose.tilt = -0.10 * salute;
  },
  point_down(pose, time, scaleY, look) {
    const lift = (1 - Math.cos(time * TAU * 1.75)) * 0.5;
    pose.point = 1;
    pose.lean = 0.20;
    pose.rightPalmX = -1.47;
    pose.rx = 0.138;
    pose.rz = 0.31 - 0.097 * lift;
    pose.ry = wristHeight(pose, scaleY, look, COUNTER_SURFACE + 0.12, pose.rz) + 0.16 * lift;
    pose.nod += 0.28 - 0.15 * lift;
  },
  whisper(pose, time) {
    const cadence = Math.sin(time * TAU * 4);
    pose.sway = -0.22 + 0.035 * Math.sin(time * TAU * 0.56);
    pose.lean = 0.16;
    pose.twist = 0.20;
    pose.turn = 0.38;
    pose.tilt = -0.17;
    pose.nod += 0.06 + 0.035 * cadence;
    pose.rx = 0.150;
    pose.ry = 0.625 + 0.010 * cadence;
    pose.rz = 0.105;
    pose.rightPalmZ = -2.66;
    pose.mouth = 0.19 + 0.13 * cadence;
  },
};

// 坐著也能做的動作：setAction('sit_scroll')、'sit_ticket'…
Object.assign(motions, {
  // 接東西：右手舉到臉前等它飛進來；接住之後手往回收一點、低頭看手上的東西
  catch_reach(pose) {
    pose.rx = 0.15; pose.ry = 0.70; pose.rz = 0.41;
    pose.rightPalmX = -1.25;
    pose.lean = -0.05;
    pose.nod = -0.05;
  },
  catch_hold(pose, time) {
    const give = 1 - easeBetween(time, 0, 0.16);
    pose.rx = 0.16; pose.ry = 0.63 - 0.05 * give; pose.rz = 0.36 - 0.11 * give;
    pose.rightPalmX = -1.25;
    pose.lean = -0.05 - 0.07 * give;
    pose.nod = 0.12;
    pose.turn = -0.25;
  },
  // 蓄力：東西舉到頭後面、肩膀往後轉、左手往前平衡
  windup(pose, time) {
    const k = easeBetween(time, 0, 0.3);
    pose.rx = mix(0.16, 0.36, k); pose.ry = mix(0.58, 0.86, k); pose.rz = mix(0.30, -0.02, k);
    pose.twist = 0.32 * k;
    pose.rightPalmX = -1.25;
    pose.lean = -0.14 * k;
    pose.lx = -0.10; pose.ly = mix(restY, 0.40, k); pose.lz = mix(0.04, 0.36, k);
    pose.nod = -0.08;
    pose.spread = 0.07 * k;
  },
  // 丟出去：手從頭後面甩到前面，整個人往前壓
  throw_fwd(pose, time) {
    const k = easeBetween(time, 0, 0.13);
    pose.rx = mix(0.26, 0.12, k); pose.ry = mix(0.80, 0.34, k); pose.rz = mix(-0.16, 0.50, k);
    pose.twist = mix(0.55, -0.38, k);
    pose.lean = mix(-0.14, 0.26, k);
    pose.lx = -0.20; pose.ly = mix(0.40, 0.10, k); pose.lz = mix(0.36, -0.05, k);
    pose.nod = -0.1;
    pose.spread = 0.07;
  },
});

const SEATED = ['scroll', 'ticket', 'peek', 'rummage', 'check_watch', 'phone', 'sigh', 'talk', 'arms_crossed'];
// Keep the public action list aligned with callers' existing labels.
export const ACTIONS = Object.freeze([...Object.keys(motions), ...SEATED.map(name => 'sit_' + name)]);

function sit(pose, time = 0) {
  pose.sit = 1;
  pose.lift = 0;
  pose.lean = 0.055;
  pose.leftLeg = pose.rightLeg = -1.45;
  pose.leftKnee = pose.rightKnee = 1.45;
  pose.palmX = -1.18;
  hands(pose, 0.113, 0.080, 0.22);
  // 坐久了會換一下重心
  pose.sway += 0.03 * Math.sin(time * 0.5);
}
export const actionExpressions = new Map([
  ['angry_point', 'angry'], ['slam_counter', 'furious'], ['cheer', 'happy'],
  ['stunned', 'shocked'], ['nose_pick', 'bored'], ['beg', 'sad'], ['dance', 'happy'],
  ['flattened', 'dizzy'], ['hit_react', 'shocked'], ['faint', 'sleepy'],
  ['sigh', 'bored'], ['bow', 'sad'], ['cower', 'shocked'],
]);

const keys = Object.keys(rest);
export function samplePose(target, action, time, t, scaleY, phase, look) {
  Object.assign(target, rest);
  // 呼吸（4 秒左右一次，吸得快吐得慢）和站著本來就會有的微晃，每個人的節奏錯開
  const breath = Math.sin(t * 1.55 + phase + 0.45 * Math.sin(t * 1.55 + phase));
  target.shoulder = 0.0035 * breath;
  target.chX = -0.012 * breath;
  target.sway = 0.007 * Math.sin(t * 0.83 + phase) + 0.005 * Math.sin(t * 1.37 + phase * 2.3);
  target.nod = 0.012 * Math.sin(t * 0.71 + phase * 1.7) + 0.006 * breath;
  if (action.startsWith('sit_') && motions[action.slice(4)]) {
    // 先坐好，再做上半身的動作；腿和高度維持坐姿
    sit(target, t + phase);
    const { palmX } = target;
    motions[action.slice(4)](target, time, scaleY, look);
    target.lift = 0;
    target.lean = Math.min(target.lean, 0.16);
    target.leftLeg = target.rightLeg = -1.45;
    target.leftKnee = target.rightKnee = 1.45;
    target.spread = 0;
    if (!target.palmX) target.palmX = palmX * 0.4;
  } else {
    (action === 'sit' ? sit : motions[action])(target, time, scaleY, look);
  }
  target.lean += look.lean;
  if (look.accessories.has('files') && (action === 'idle' || action === 'walk' || action === 'phone')) {
    target.lx = -0.060;
    target.ly = 0.217;
    target.lz = 0.201;
    if (action !== 'phone') {
      target.rx = 0.065;
      target.ry = 0.191;
      target.rz = 0.215;
    }
  }
}

// 換動作時不從舊姿勢「混」到新姿勢，而是立刻照新的演，把當下的差距和速度記下來慢慢收掉（inertialization）。
// 手不會突然停一下再走，連續換好幾個動作也不會頓。off、vel 是差距和它的速度，last 是上一格的樣子
export function cutPose(off, vel, now, last, next, dt) {
  for (const key of keys) {
    off[key] = now[key] - next[key];
    vel[key] = dt > 0 ? Math.max(-6, Math.min(6, (now[key] - last[key]) / dt)) : 0;
  }
}
export function settlePose(out, next, off, vel, dt, rate) {
  const k = Math.exp(-rate * dt);
  let left = false; // 還有沒有差距沒收完；收完就回 false，之後照抄就好
  for (const key of keys) {
    const x = off[key], v = vel[key];
    if (x === 0 && v === 0) { out[key] = next[key]; continue; }
    if (Math.abs(x) < 1e-5 && Math.abs(v) < 1e-4) { off[key] = vel[key] = 0; out[key] = next[key]; continue; }
    left = true;
    const c = v + rate * x;
    off[key] = (x + c * dt) * k;
    vel[key] = (v - rate * c * dt) * k;
    out[key] = next[key] + off[key];
  }
  return left;
}

export function sittingDrop(progress) {
  // Follow the thigh arc during the transition so the feet stay at floor level.
  return THIGH * (1 - Math.cos(1.45 * progress));
}
