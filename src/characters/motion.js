import { HIP_Y, SHIN, SHOULDER_X, SHOULDER_Y, THIGH } from './model.js';

export const TAU = Math.PI * 2;
export const mix = (a, b, t) => a + (b - a) * t;
export const restX = SHOULDER_X + 0.036;
export const restY = SHOULDER_Y - 0.525;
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

export function hands(pose, x, y, z) {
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
  // 心情好的客人：步子有彈性、手甩開、頭跟著點；緊張的客人：步子小、手貼著身體、低頭看路
  light: { ...NORMAL, stride: 1.02, bounce: 1.5, arm: 1.3, lean: 0.01, sway: 0.045, twist: 1.35, lift: 1.25, nod: -0.05 },
  timid: { ...NORMAL, stride: 0.74, bounce: 0.6, arm: 0.28, lean: 0.075, sway: 0.012, twist: 0.4, lift: 0.7, nod: 0.16 },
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

export function easeBetween(time, start, end) {
  const progress = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return progress * progress * (3 - 2 * progress);
}

export function gesture(time, start, raised, release, end) {
  return easeBetween(time, start, raised) * (1 - easeBetween(time, release, end));
}

export function wristHeight(pose, scaleY, look, height, reach) {
  // Undo the torso pitch and hip drop to meet a surface at a fixed scene height.
  const lean = pose.lean + look.lean;
  const hip = HIP_Y + pose.lift - sittingDrop(pose.sit);
  return (height / scaleY - hip + reach * Math.sin(lean)) / Math.cos(lean);
}

// 一進遊戲就看得到的動作。其他的在 moves.js（跟演技一起延後載入），載好之前先站著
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
  arms_crossed(pose, time) {
    pose.tilt = Math.sin(time * 2) * 0.05;
    pose.lx = 0.125;
    pose.rx = -0.125;
    pose.ly = 0.320;
    pose.ry = 0.258;
    pose.lz = 0.169;
    pose.rz = 0.179;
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
};
// 延後載入的動作自己報到，坐著也能做（sit_ 開頭）
export function addMotions(more) { Object.assign(motions, more); for (const k in more) supported.add(k).add('sit_' + k); }

const SEATED = ['scroll', 'ticket', 'peek', 'rummage', 'check_watch', 'phone', 'sigh', 'talk', 'arms_crossed', 'desk_type', 'eat', 'drink', 'idle'];
// Keep the public action list aligned with callers' existing labels.
export const ACTIONS = Object.freeze([...('idle walk run scroll ticket peek rummage angry_point scold slam_counter phone arms_crossed wave cheer stunned flattened hit_react nose_pick clap beg shrug dance faint check_watch tap_counter sigh lean_in hands_hips write eat drink talk sit_type bow pick_up cower film hands_up salute point_down whisper catch_reach catch_hold windup throw_fwd aim_gun aim_warn aim_hide climb rage_sweep rage_perch rage_vault rage_grab rage_shove rage_strike rage_lie rage_kick hand_cup pull_cord').split(' '), ...SEATED.map(name => 'sit_' + name)]);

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
export const supported = new Set([...ACTIONS, 'sit']);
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
  const upper = action.startsWith('sit_') && action !== 'sit_type' ? action.slice(4) : null;
  if (upper) {
    // 先坐好，再做上半身的動作；腿和高度維持坐姿
    sit(target, t + phase);
    const { palmX } = target;
    motions[upper]?.(target, time, scaleY, look);
    target.lift = 0;
    target.lean = Math.min(target.lean, 0.16);
    target.leftLeg = target.rightLeg = -1.45;
    target.leftKnee = target.rightKnee = 1.45;
    target.spread = 0;
    if (!target.palmX) target.palmX = palmX * 0.4;
  } else {
    (action === 'sit' ? sit : motions[action] ?? motions.idle)(target, time, scaleY, look);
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
