import assert from 'node:assert/strict';
import { resolveLook } from '../src/characters/looks.js';
import { ACTIONS, rest, samplePose } from '../src/characters/motion.js';
import '../src/characters/moves.js';

const newActions = [
  'check_watch', 'tap_counter', 'sigh', 'lean_in', 'hands_hips', 'write',
  'eat', 'drink', 'talk', 'sit_type', 'bow', 'pick_up', 'cower', 'film',
  'hands_up', 'salute', 'point_down', 'whisper',
];
for (const action of newActions) {
  assert.ok(ACTIONS.includes(action), `Missing action: ${action}`);
}

const look = resolveLook({});
const poseKeys = Object.keys(rest).sort();
const sampleCount = 30;
for (const action of ACTIONS) {
  for (let i = 0; i < sampleCount; i++) {
    const time = i / 7;
    const pose = {};
    samplePose(pose, action, time, time, 1, 0, look);
    assert.deepEqual(Object.keys(pose).sort(), poseKeys, `${action} at ${time}s has unexpected fields`);
    for (const [field, value] of Object.entries(pose)) {
      assert.ok(Number.isFinite(value), `${action}.${field} at ${time}s is ${value}`);
    }
  }
}
console.log(`Checked ${ACTIONS.length} actions × ${sampleCount} samples (${poseKeys.length} fields per pose).`);
