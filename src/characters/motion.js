import { HIP_Y, SHOULDER_X, SHOULDER_Y } from './model.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const restX = SHOULDER_X + 0.036;
const restY = SHOULDER_Y - 0.415;

export const rest = Object.freeze({
  lift: 0, fall: 0, flatten: 0, lean: 0, sway: 0, twist: 0,
  nod: 0, tilt: 0, turn: 0,
  lx: -restX, ly: restY, lz: 0.04, rx: restX, ry: restY, rz: 0.04,
  leftLeg: 0, rightLeg: 0, leftKnee: 0, rightKnee: 0,
  spread: 0, phone: 0, scroll: 0, point: 0, pick: 0,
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
  idle() {},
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
    pose.lx = -0.28;
    pose.ly = 0.20;
    pose.lz = 0.15;
    pose.rx = 0.23;
    pose.ry = 0.43 + Math.sin(time * 9) * 0.036;
    pose.rz = 0.37 + Math.sin(time * 9) * 0.045;
  },
  slam_counter(pose, time, scaleY) {
    const beat = (time * 1.36) % 1;
    const drop = Math.min(1, Math.max(0, (beat - 0.46) / 0.12));
    const windup = Math.sin(Math.min(1, beat / 0.46) * Math.PI / 2);
    const raise = windup * (1 - drop ** 2);
    const recover = Math.max(0, Math.min(1, (beat - 0.70) / 0.20));
    const strike = drop * (1 - recover);
    // Torso-local Y adjusted for body scale, bob, and forward lean.
    pose.lean = 0.035 + strike * 0.105;
    const z = mix(0.31, 0.19, raise);
    const counter = (1 / scaleY - HIP_Y - pose.lift + z * Math.sin(pose.lean)) / Math.cos(pose.lean);
    hands(pose, mix(0.25, 0.32, raise), mix(counter, 0.743, raise), z);
    pose.nod = strike * -0.19;
    pose.leftKnee = pose.rightKnee = strike * 0.10;
  },
  phone(pose, time) {
    pose.phone = 1;
    pose.scroll = Math.sin(time * 17);
    pose.nod = 0.53;
    pose.tilt = -0.10;
    pose.lean = 0.08;
    pose.lx = -0.13;
    pose.ly = 0.27;
    pose.lz = 0.24;
    pose.rx = 0.064;
    pose.ry = 0.43;
    pose.rz = 0.278;
  },
  arms_crossed(pose, time) {
    pose.tilt = Math.sin(time * 2) * 0.05;
    pose.lx = 0.111;
    pose.rx = -0.111;
    pose.ly = 0.305;
    pose.ry = 0.247;
    pose.lz = 0.139;
    pose.rz = 0.141;
  },
  wave(pose, time) {
    pose.rx = 0.38 + Math.sin(time * 10) * 0.092;
    pose.ry = 0.755 + Math.cos(time * 10) * 0.035;
    pose.rz = 0.107;
    pose.tilt = -0.09;
  },
  cheer(pose, time) {
    const bounce = (1 + Math.sin(time * 10)) / 2;
    pose.lift += 0.105 * bounce;
    hands(pose, 0.34 + 0.12 * bounce, 0.72 + 0.10 * bounce, 0.125);
    pose.nod = -0.13;
    pose.spread = 0.12;
  },
  stunned(pose, time) {
    const wobble = Math.sin(time * 6);
    pose.sway = 0.095 * wobble;
    pose.tilt = -0.15 * wobble;
    hands(pose, 0.49, 0.32, 0.185);
  },
  flattened(pose, time) {
    pose.flatten = 0.96 + 0.03 * Math.sin(time * 7);
    pose.nod = 0.08;
    hands(pose, 0.66, 0.39, 0.08);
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
    pose.rx = 0.027;
    pose.ry = 0.717 + Math.sin(time * 11) * 0.014;
    pose.rz = 0.269;
    pose.lx = -0.29;
    pose.ly = 0.19;
    pose.lz = 0.152;
  },
  clap(pose, time) {
    const spread = (1 - Math.cos(time * TAU * 2.8)) * 0.5;
    hands(pose, 0.054 + spread * 0.18, 0.407, 0.303 - 0.045 * spread);
    pose.nod = spread * 0.08;
  },
  beg(pose, time) {
    const plead = Math.sin(time * 7);
    hands(pose, 0.055, 0.502 + 0.052 * plead, 0.30);
    pose.lean = 0.17;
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

export const ACTIONS = Object.freeze(Object.keys(motions));
export const actionExpressions = new Map([
  ['angry_point', 'angry'], ['slam_counter', 'furious'], ['cheer', 'happy'],
  ['stunned', 'shocked'], ['nose_pick', 'bored'], ['beg', 'sad'], ['dance', 'happy'],
  ['flattened', 'dizzy'], ['hit_react', 'shocked'], ['faint', 'sleepy'],
]);

const keys = Object.keys(rest);
export function samplePose(target, action, time, t, scaleY, phase) {
  Object.assign(target, rest);
  target.lift = 0.004 * (1 + Math.sin(t * 3.2 + phase));
  target.sway = Math.sin(t * 1.9 + phase) * 0.014;
  target.nod = Math.sin(t * 2.1 + phase) * 0.017;
  motions[action](target, time, scaleY);
}

export function blendPose(target, from, to, progress) {
  const eased = progress * progress * (3 - 2 * progress);
  for (const key of keys) target[key] = mix(from[key], to[key], eased);
}
