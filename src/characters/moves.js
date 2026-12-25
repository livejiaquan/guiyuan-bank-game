// 平常不會馬上用到的動作（指人、拍桌、跳舞、昏倒、接東西…），跟 performance.js 一起延後載入，不佔首屏。
import { HIP_Y, SHIN, THIGH } from './model.js';
import { TAU, addMotions, easeBetween, gesture, hands, mix, rest, restX, restY, wristHeight } from './motion.js';

const COUNTER_SURFACE = 1.10;

function crouch(pose, thigh, knee) {
  pose.leftLeg = pose.rightLeg = -thigh;
  pose.leftKnee = pose.rightKnee = knee;
  pose.lift -= THIGH * (1 - Math.cos(thigh)) + SHIN * (1 - Math.cos(knee - thigh));
}

addMotions({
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
  // 接東西：右手舉到臉前等它飛進來；接住之後手往回收一點、低頭看手上的東西
  catch_reach(pose) {
    pose.rx = 0.15; pose.ry = 0.70; pose.rz = 0.41;
    pose.rightPalmX = -2.55; pose.rCurl = 0.22; // 指尖朝上、掌心朝外，像接手套；不要垂著手腕，看起來會像在抹臉
    pose.lean = -0.05;
    pose.nod = -0.05;
  },
  catch_hold(pose, time) {
    const give = 1 - easeBetween(time, 0, 0.16);
    pose.rx = 0.16; pose.ry = 0.63 - 0.05 * give; pose.rz = 0.36 - 0.11 * give;
    pose.rightPalmX = -2.35; pose.rCurl = 0.62;
    pose.lean = -0.05 - 0.07 * give;
    pose.nod = 0.12;
    pose.turn = -0.25;
  },
  // 蓄力：東西舉到頭後面、肩膀往後轉、左手往前平衡
  windup(pose, time) {
    const k = easeBetween(time, 0, 0.3);
    pose.rx = mix(0.16, 0.36, k); pose.ry = mix(0.58, 0.86, k); pose.rz = mix(0.30, -0.02, k);
    pose.twist = 0.32 * k;
    pose.rightPalmX = mix(-2.35, -3.0, k); pose.rCurl = 0.62;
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
    pose.rightPalmX = mix(-3.0, -1.0, k); pose.rCurl = mix(0.62, 0.05, k);
    pose.lean = mix(-0.14, 0.26, k);
    pose.lx = -0.20; pose.ly = mix(0.40, 0.10, k); pose.lz = mix(0.36, -0.05, k);
    pose.nod = -0.1;
    pose.spread = 0.07;
  },
});
