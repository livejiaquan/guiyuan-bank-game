// 奧客發作時整個人的動作：掃桌面、蹲上櫃檯、翻過來、揪領帶、推、拿東西打、躺地上耍賴、踢門。
// 跟著 src/game/rage-acts.js 延後載入，不佔首屏。時間都從動作開始算（person.setAction 時歸零）。
import { addMotions, easeBetween as ease, hands, mix, restX, restY } from './motion.js';

const tuck = (pose, thigh, knee) => { pose.free = 1; pose.leftLeg = pose.rightLeg = -thigh; pose.leftKnee = pose.rightKnee = knee; };

addMotions({
  // 手臂貼著檯面從右掃到左，身體跟著轉
  rage_sweep(pose, time) {
    const back = ease(time, 0, 0.3), go = ease(time, 0.34, 0.62), out = 1 - ease(time, 1.0, 1.5);
    pose.lean = (0.1 + 0.32 * back) * out; pose.twist = (-0.5 * back + 1.15 * go) * out;
    pose.rx = mix(restX, mix(0.44, -0.3, go), back * out); pose.ry = mix(restY, 0.33, back * out); pose.rz = mix(0.04, mix(0.3, 0.42, go), back * out);
    pose.rightPalmX = -1.3 * back * out; pose.nod = -0.1;
    pose.lx = -0.22; pose.ly = 0.12; pose.lz = 0.22 * back;
  },
  // 蹲在櫃檯上往下瞪：一手撐著檯面、一手指你
  rage_perch(pose, time) {
    const k = ease(time, 0, 0.25), jab = Math.sin(time * 11);
    tuck(pose, 1.95 * k, 2.25 * k); pose.lift -= 0.42 * k; pose.spread = 0.3 * k;
    pose.lean = 0.62 * k; pose.nod = 0.3 * k + 0.05 * jab;
    pose.lx = -0.16; pose.ly = mix(restY, 0.02, k); pose.lz = 0.34 * k;
    pose.point = 1; pose.rx = 0.17; pose.ry = 0.5 + 0.03 * jab; pose.rz = 0.42 + 0.05 * jab;
  },
  // 騰空翻過去：腳縮起來、一手撐
  rage_vault(pose, time) {
    const k = ease(time, 0, 0.16) * (1 - ease(time, 0.5, 0.72));
    tuck(pose, 1.6 * k, 1.8 * k); pose.sway = -0.34 * k; pose.lean = 0.3 * k;
    pose.rx = 0.34; pose.ry = mix(0.3, 0.05, k); pose.rz = 0.2; pose.lx = -0.42; pose.ly = 0.62 * k; pose.lz = 0.12;
  },
  // 揪住領帶往自己這邊扯
  rage_grab(pose, time) {
    const k = ease(time, 0, 0.18), yank = ease(time, 0.26, 0.42), s = Math.sin(time * 19) * 0.02 * yank;
    pose.lean = 0.2 * k - 0.12 * yank; pose.nod = -0.12; pose.jut = 0.04;
    pose.rx = 0.05 + s; pose.ry = mix(0.4, 0.84, k); pose.rz = mix(0.2, 0.46, k) - 0.14 * yank;
    pose.lx = -0.24; pose.ly = mix(restY, 0.6, yank); pose.lz = mix(0.05, 0.12, yank);
  },
  // 兩手往前猛推
  rage_shove(pose, time) {
    const back = ease(time, 0, 0.2), go = ease(time, 0.22, 0.33), out = 1 - ease(time, 0.6, 0.95);
    hands(pose, 0.15, mix(restY, mix(0.6, 0.86, go), back * out), mix(0.04, mix(0.14, 0.53, go), back * out));
    pose.palmX = -1.3 * back; pose.lean = (-0.1 * back + 0.42 * go) * out; pose.nod = -0.15;
  },
  // 高舉過頭往下打（雨傘、鞋子、號碼機）
  rage_strike(pose, time) {
    const up = ease(time, 0, 0.32), go = ease(time, 0.36, 0.48), out = 1 - ease(time, 0.75, 1.1);
    pose.rx = mix(restX, mix(0.26, 0.08, go), up * out); pose.ry = mix(restY, mix(0.98, 0.74, go), up * out); pose.rz = mix(0.04, mix(-0.08, 0.5, go), up * out);
    pose.rightPalmX = -0.9 * up; pose.twist = (0.32 * up - 0.7 * go) * out; pose.lean = (-0.12 * up + 0.42 * go) * out;
    pose.lx = -0.2; pose.ly = 0.34 * up; pose.lz = 0.24 * up; pose.nod = -0.1;
  },
  // 躺平，兩腳亂踢、兩手捶地板
  rage_lie(pose, time) {
    const k = ease(time, 0, 0.55), a = Math.sin(time * 9), b = Math.sin(time * 9 + Math.PI);
    pose.free = 1; pose.fall = -Math.PI / 2 * k * k;
    pose.leftLeg = -k * (0.55 + 0.5 * a); pose.rightLeg = -k * (0.55 + 0.5 * b);
    pose.leftKnee = k * (0.7 + 0.5 * b); pose.rightKnee = k * (0.7 + 0.5 * a);
    hands(pose, 0.42, 0.4, 0.05); pose.lz = 0.16 + 0.16 * a; pose.rz = 0.16 + 0.16 * b; pose.nod = 0.25 * k + 0.12 * a; pose.turn = 0.25 * Math.sin(time * 2.3);
  },
  // 踢一腳（門、椅子）
  rage_kick(pose, time) {
    const back = ease(time, 0, 0.2), go = ease(time, 0.22, 0.34), out = 1 - ease(time, 0.5, 0.8);
    pose.free = 0.99 * out; pose.rightLeg = (0.5 * back - 1.75 * go) * out; pose.rightKnee = (1.1 * back - 1.0 * go) * out; pose.lean = -0.24 * go * out;
    hands(pose, 0.36, 0.35, 0.12);
  },
});
