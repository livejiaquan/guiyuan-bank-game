import { HIP_Y, SHOULDER_X, SHOULDER_Y, THIGH } from './model.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const restX = SHOULDER_X + 0.036;
const restY = SHOULDER_Y - 0.525;

export const rest = Object.freeze({
  lift: 0, fall: 0, flatten: 0, lean: 0, sway: 0, twist: 0,
  nod: 0, tilt: 0, turn: 0,
  lx: -restX, ly: restY, lz: 0.04, rx: restX, ry: restY, rz: 0.04,
  leftLeg: 0, rightLeg: 0, leftKnee: 0, rightKnee: 0,
  spread: 0, phone: 0, scroll: 0, point: 0, pick: 0, ear: 0, slap: 0, sit: 0, palmX: 0, leftPalmZ: 0, rightPalmZ: 0,
});

function hands(pose, x, y, z) {
  pose.lx = -x;
  pose.rx = x;
  pose.ly = pose.ry = y;
  pose.lz = pose.rz = z;
}

function gait(pose, time, speed, stride, bounce) {
  const phase = time * TAU * speed;
  const swing = Math.sin(phase);
  pose.lift += bounce * (1 - Math.abs(Math.cos(phase)));
  pose.leftLeg = -swing * stride;
  pose.rightLeg = swing * stride;
  pose.leftKnee = Math.max(0, swing) * stride;
  pose.rightKnee = Math.max(0, -swing) * stride;
  pose.lz = 0.03 - swing * stride * 0.36;
  pose.rz = 0.03 + swing * stride * 0.36;
  pose.ly = pose.ry = restY + stride * 0.15;
  pose.twist = swing * stride * 0.26;
}

const motions = {
  idle(pose, time, scaleY, look) {
    if (look.accessories.has('phone')) {
      pose.phone = 1;
      pose.scroll = Math.sin(time * 6);
      pose.nod += 0.31;
      pose.rx = 0.105;
      pose.ry = 0.259;
      pose.rz = 0.255;
    }
  },
  walk(pose, time) {
    gait(pose, time, 1.7, 0.55, 0.031);
    pose.lean = 0.07;
  },
  run(pose, time) {
    gait(pose, time, 2.6, 1.0, 0.105);
    pose.lean = 0.23;
    pose.ly = pose.ry = 0.235;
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
    const progress = Math.min(1, time / 0.65);
    pose.fall = -Math.PI * 0.5 * progress * progress;
    pose.nod = -0.07 * (1 - progress);
  },
};

// Keep the public action list aligned with callers' existing labels.
export const ACTIONS = Object.freeze(Object.keys(motions));

function sit(pose) {
  pose.sit = 1;
  pose.lift = 0;
  pose.lean = 0.055;
  pose.leftLeg = pose.rightLeg = -1.45;
  pose.leftKnee = pose.rightKnee = 1.45;
  pose.palmX = -1.18;
  hands(pose, 0.113, 0.080, 0.22);
}
export const actionExpressions = new Map([
  ['angry_point', 'angry'], ['slam_counter', 'furious'], ['cheer', 'happy'],
  ['stunned', 'shocked'], ['nose_pick', 'bored'], ['beg', 'sad'], ['dance', 'happy'],
  ['flattened', 'dizzy'], ['hit_react', 'shocked'], ['faint', 'sleepy'],
]);

const keys = Object.keys(rest);
export function samplePose(target, action, time, t, scaleY, phase, look) {
  Object.assign(target, rest);
  target.lift = 0.004 * (1 + Math.sin(t * 3.2 + phase));
  target.sway = Math.sin(t * 1.9 + phase) * 0.014;
  target.nod = Math.sin(t * 2.1 + phase) * 0.017;
  const motion = action === 'sit' ? sit : motions[action];
  motion(target, time, scaleY, look);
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

export function blendPose(target, from, to, progress) {
  const eased = progress * progress * (3 - 2 * progress);
  for (const key of keys) target[key] = mix(from[key], to[key], eased);
}

export function sittingDrop(progress) {
  // Follow the thigh arc during the transition so the feet stay at floor level.
  return THIGH * (1 - Math.cos(1.45 * progress));
}
