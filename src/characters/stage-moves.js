// 對手戲的動作：甩鈔票、撕紙、貼、遞、收走、滑倒煞車、九十度鞠躬奉上、抹眼淚、聞禮盒、偷笑……
// 跟著對手戲延後載入。時間都從動作開始算；手的座標是身體座標（原點在髖，肩膀高 0.51，手最遠 0.53）。
import { SHIN, THIGH } from './model.js';
import { addMotions, easeBetween as ease, hands, mix, restX, restY, supported, wristHeight } from './motion.js';

for (const k of ['film', 'clap', 'cheer']) supported.add('sit_' + k); // 坐著錄影、拍手

const right = (p, x, y, z, k = 1) => { p.rx = mix(restX, x, k); p.ry = mix(restY, y, k); p.rz = mix(0.04, z, k); };
const left = (p, x, y, z, k = 1) => { p.lx = mix(-restX, x, k); p.ly = mix(restY, y, k); p.lz = mix(0.04, z, k); };
export const FLING = 0.5, RIP = 0.5, REACH = 0.42, BOW = 0.34, COIN = 3.0;

addMotions({
  // 舉過頭、整疊甩出去
  stage_fling(p, t) {
    const up = ease(t, 0, 0.3), go = ease(t, 0.4, 0.55), out = 1 - ease(t, 1.1, 1.6);
    p.lean = (-0.12 * up + 0.42 * go) * out; p.twist = (0.4 * up - 0.75 * go) * out; p.nod = -0.08;
    right(p, mix(0.3, 0.05, go), mix(0.92, 0.56, go), mix(-0.08, 0.5, go), up * out); p.rCurl = mix(0.9, 0, go);
    left(p, -0.24, 0.12, 0.05);
  },
  // 兩手捏著撕：一上一下錯開
  stage_rip(p, t) {
    const up = ease(t, 0, 0.28), go = ease(t, 0.44, 0.58), out = 1 - ease(t, 1.25, 1.7), k = up * out;
    p.lean = 0.06 * k + 0.05 * go * out; p.nod = 0.14 * (1 - go);
    right(p, mix(0.035, 0.27, go), mix(0.5, 0.36, go), 0.38, k); left(p, mix(-0.035, -0.27, go), mix(0.5, 0.64, go), 0.38, k);
    p.rCurl = p.lCurl = 0.85 * k;
  },
  // 手掌往旁邊的玻璃一拍
  stage_stick(p, t) {
    const back = ease(t, 0, 0.24), go = ease(t, 0.3, 0.42), out = 1 - ease(t, 1.2, 1.6);
    p.twist = (-0.3 * back + 0.35 * go) * out; p.lean = 0.24 * go * out;
    right(p, mix(0.32, 0.36, go), mix(0.5, 0.74, go), mix(0.02, 0.42, go), back * out); p.rCurl = mix(0.4, -0.1, go);
  },
  // 單手遞過來（收走也用這個）
  stage_give(p, t) {
    const go = ease(t, 0, 0.36), out = 1 - ease(t, 1.0, 1.45), k = go * out;
    p.lean = 0.16 * k; right(p, 0.09, 0.44, 0.48, k); p.rTurn = 0.7 * k; p.rCurl = 0.45;
  },
  // 蹲到底，右手摸著地板；蹲著左右看一眼（1.0～2.5 秒），撿起來（2.9 秒）再站起來
  stage_coin(p, t, scaleY, look) {
    const k = ease(t, 0, 0.75) * (1 - ease(t, COIN, COIN + 0.8)), a = 1.9 * k, n = 2.45 * k, grope = ease(t, 0.7, 0.95) * (1 - ease(t, COIN - 0.3, COIN));
    p.leftLeg = p.rightLeg = -a; p.leftKnee = p.rightKnee = n; p.lift -= THIGH * (1 - Math.cos(a)) + SHIN * (1 - Math.cos(n - a));
    p.spread = 0.3 * k; p.lean = 0.86 * k; p.turn = k * 1.0 * (ease(t, 0.95, 1.25) * (1 - ease(t, 1.6, 1.8)) - ease(t, 1.7, 1.95) * (1 - ease(t, 2.35, 2.6))); p.nod = k * (0.3 - 0.62 * ease(t, 0.9, 1.2) * (1 - ease(t, 2.4, 2.65)));
    const z = 0.40 + 0.02 * Math.sin(t * 7) * grope; right(p, 0.10 + 0.03 * Math.cos(t * 7) * grope, wristHeight(p, scaleY, look, 0.07, z), z, k); p.rightPalmX = -(p.lean + look.lean) * k; p.rCurl = 0.3 * k;
    left(p, -0.22, 0.20, 0.36, k); p.lCurl = 0.5 * k; // 另一隻手撐著膝蓋
  },
  // 兩手往前倒、往外灑
  stage_dump(p, t) {
    const up = ease(t, 0, 0.3), sh = Math.sin(t * 24) * 0.035 * ease(t, 0.35, 0.45) * (1 - ease(t, 1.1, 1.3)), out = 1 - ease(t, 1.3, 1.7);
    p.lean = 0.16 * up * out; p.nod = 0.25 * up * out;
    right(p, 0.12, 0.58 + sh, 0.36, up * out); left(p, -0.12, 0.58 + sh, 0.36, up * out); p.lCurl = p.rCurl = 0.8;
  },
  // 衣服底下的東西要掉了：抱著肚子抖兩下
  stage_shake(p, t) {
    const k = ease(t, 0, 0.12) * (1 - ease(t, 1.1, 1.5)), s = Math.sin(t * 34);
    p.lift += 0.018 * Math.abs(s) * k; p.sway = 0.05 * s * k; p.lean = 0.16 * k; p.nod = 0.42 * k; p.spread = 0.12 * k;
    right(p, 0.17, 0.3, 0.2, k); left(p, -0.17, 0.3, 0.2, k);
  },
  // 皮鞋打滑：兩腳開開、身體後仰、手亂揮
  stage_slide(p, t) {
    const w = t * 21; p.free = 1; p.leftLeg = -0.62; p.rightLeg = 0.32; p.leftKnee = 0.1; p.rightKnee = 0.5; p.spread = 0.12;
    p.lift -= 0.07; p.lean = -0.3 + 0.05 * Math.sin(w); p.sway = 0.09 * Math.sin(w * 0.7); p.nod = -0.12;
    right(p, 0.44, 0.62 + 0.14 * Math.sin(w), 0.1); left(p, -0.44, 0.62 - 0.14 * Math.sin(w), 0.1); p.lCurl = p.rCurl = 0;
  },
  // 九十度鞠躬，兩手舉過頭捧著（維持到換動作）
  stage_offer(p, t) {
    const k = ease(t, 0, BOW), over = Math.sin(Math.min(1, t / 0.5) * Math.PI) * 0.08, shiver = Math.sin(t * 27) * 0.006 * k;
    p.lean = 1.24 * k + over; p.nod = 0.34 * k; p.hipZ = -0.1 * k; p.spread = -0.02;
    right(p, 0.13, 0.98 + shiver, -0.02, k); left(p, -0.13, 0.98 + shiver, -0.02, k);
    p.rCurl = p.lCurl = 0.3; p.rTurn = p.lTurn = 0.5 * k;
  },
  // 一直鞠躬，停不下來
  stage_bows(p, t) {
    const b = 0.5 - 0.5 * Math.cos(t * 7.4); p.lean = 0.16 + 1.0 * b; p.nod = 0.28 * b; p.hipZ = -0.07 * b;
    hands(p, 0.06, 0.36 + 0.1 * b, 0.3);
  },
  // 單手高舉著跑出來
  stage_raise(p, t) { const s = Math.sin(t * 13) * 0.03; right(p, 0.2, 0.96 + s, 0.16); p.lean = 0.12; p.rCurl = 0.7; left(p, -0.22, 0.5, 0.3); p.lCurl = 0; },
  // 哭：兩手揉眼睛、肩膀一抽一抽
  stage_sob(p, t) {
    const k = ease(t, 0, 0.2), s = Math.max(0, Math.sin(t * 13)) * k; p.nod = 0.16 * k; p.lift += 0.012 * s; p.lean = 0.07 * k; p.shoulder = 0.02 * s;
    left(p, -0.075, 0.74 + 0.012 * s, 0.17, k); p.lCurl = 0.95 * k; p.lSh = p.rSh = 0.03 * s;
    right(p, 0.3, 0.42 + 0.02 * s, 0.4, k); p.rCurl = 0.9 * k; p.rIndex = k; // 右手還指著你
  },
  // 手背一抹
  stage_wipe(p, t) {
    const k = ease(t, 0, 0.14) * (1 - ease(t, 0.52, 0.8)), go = ease(t, 0.16, 0.46);
    right(p, mix(-0.09, 0.16, go), 0.75, 0.17, k); p.rCurl = 0.7 * k; p.turn = mix(0.18, -0.16, go) * k;
  },
  // 得意：捧著禮盒湊到鼻子前深深一聞
  stage_sniff(p, t) {
    const k = ease(t, 0, 0.35) * (1 - ease(t, 2.0, 2.4)), in1 = Math.sin(Math.min(1, Math.max(0, (t - 0.45) / 1.1)) * Math.PI);
    right(p, 0.12, 0.56, 0.24, k); left(p, -0.12, 0.56, 0.24, k); p.nod = (0.3 - 0.5 * in1) * k; p.lift += 0.03 * in1 * k; p.shoulder = 0.02 * in1; p.lean = 0.1 * k - 0.12 * in1 * k;
  },
  // 飛吻
  stage_kiss(p, t) {
    const k = ease(t, 0, 0.25) * (1 - ease(t, 1.5, 1.9)), go = ease(t, 0.6, 0.85);
    right(p, mix(0.02, 0.24, go), mix(0.68, 0.66, go), mix(0.16, 0.46, go), k); p.rTurn = go * k; p.rCurl = 0.05; p.tilt = 0.14 * k; p.sway = 0.05 * k; left(p, -0.2, 0.08, 0.02);
  },
  // 兩指比自己的眼睛再比你：我盯著你
  stage_eyes(p, t) {
    const k = ease(t, 0, 0.2) * (1 - ease(t, 1.7, 2.1)), c = Math.sin(Math.max(0, t - 0.35) * 5.4), go = ease(c, -0.2, 0.5);
    right(p, mix(0.06, 0.16, go), mix(0.72, 0.6, go), mix(0.2, 0.48, go), k); p.rCurl = 0.55 * k; p.rIndex = k; p.lean = 0.1 * k; p.nod = 0.06;
  },
  // 順手摸走一顆：眼睛看別的地方，手偷偷伸出去再縮回口袋
  stage_steal(p, t) {
    const go = ease(t, 0.25, 0.7), back = ease(t, 0.95, 1.35), k = go * (1 - ease(t, 1.7, 2.0));
    p.turn = -0.5 * ease(t, 0, 0.25) * (1 - back); p.nod = -0.12 * (1 - back);
    right(p, mix(0.2, 0.2, back), mix(0.34, -0.02, back), mix(0.5, 0.06, back), k); p.lean = 0.2 * go * (1 - back); p.rCurl = mix(0.1, 0.9, ease(t, 0.75, 0.9));
  },
  // 掩著嘴偷笑
  stage_snicker(p, t) {
    const k = ease(t, 0, 0.3), s = Math.sin(t * 17) * 0.5 + 0.5; p.lean = 0.14 * k; p.nod = 0.12 * k; p.lift += 0.008 * s * k; p.shoulder = 0.014 * s * k;
    right(p, 0.02, 0.66, 0.2, k); p.rCurl = 0.12; left(p, 0.05, 0.2, 0.2, k);
  },
  // 靠過去咬耳朵（人已經轉向旁邊的人）
  stage_whisper(p, t) {
    const k = ease(t, 0, 0.35), s = Math.sin(t * 6) * 0.03; p.lean = 0.2 * k; p.turn = 0.12 * k; p.nod = 0.05 + s; p.mouth = 0.3 + 0.3 * Math.sin(t * 15);
    right(p, 0.09, 0.68, 0.24, k); p.rCurl = 0; p.rTurn = -0.2;
  },
  // 哈一口氣、對準、用力蓋下去、轉一圈
  stage_seal(p, t) {
    const c = t % 3.2, breath = ease(c, 0, 0.3) * (1 - ease(c, 0.9, 1.15)), down = ease(c, 1.3, 1.42) * (1 - ease(c, 2.3, 2.6)), tw = Math.sin(Math.max(0, c - 1.5) * 12) * 0.06 * down;
    p.lean = 0.12 + 0.2 * down; p.nod = 0.2 + 0.2 * down; p.mouth = 0.55 * breath;
    right(p, mix(0.05, 0.05, down), mix(0.66, 0.34, down) + 0.03 * Math.sin(c * 20) * breath, mix(0.2, 0.36, down)); p.rCurl = 0.8; p.twist = tw; left(p, -0.16, 0.32, 0.34);
  },
  // 找印章：拍左胸、拍右胸、拍屁股、拍額頭
  stage_pat(p, t) {
    const b = Math.floor(t / 0.42) % 4, k = Math.abs(Math.sin((t / 0.42) * Math.PI));
    const [x, y, z] = [[-0.06, 0.4, 0.2], [0.13, 0.4, 0.2], [0.24, -0.02, -0.04], [0.03, 0.8, 0.17]][b]; right(p, x, y - 0.03 * k, z + 0.05 * (1 - k)); p.rCurl = 0;
    const [u, v, w] = [[-0.24, 0.02, 0.05], [-0.13, 0.4, 0.2], [-0.24, -0.02, -0.04], [-0.2, 0.1, 0.05]][b]; left(p, u, v, w); p.lCurl = 0; p.nod = b === 3 ? -0.05 : 0.3; p.turn = [0.15, -0.15, 0.3, 0][b];
  },
  // 簽名簽到一半沒水：甩兩下、看筆尖
  stage_dry(p, t) {
    const c = Math.min(1, t / 0.2), sh = Math.sin(t * 26) * ease(t, 0.15, 0.25) * (1 - ease(t, 0.95, 1.1)), look = ease(t, 1.1, 1.35);
    p.pen = 1; p.lean = 0.1; right(p, 0.24, mix(0.42, 0.6, look) + 0.09 * sh, mix(0.36, 0.24, look), c); p.nod = 0.12; p.turn = -0.14 * look; left(p, -0.16, 0.32, 0.32); p.rCurl = 0.8;
  },
  // 終於叫到了：蹲一下跳起來，兩手舉高
  stage_jump(p, t) {
    const dip = Math.sin(Math.min(1, t / 0.22) * Math.PI), air = Math.sin(Math.min(1, Math.max(0, (t - 0.2) / 0.42)) * Math.PI);
    p.free = 1; p.leftLeg = p.rightLeg = -0.55 * dip - 0.35 * air; p.leftKnee = p.rightKnee = 0.95 * dip + 0.8 * air; p.lift += 0.24 * air - 0.12 * dip;
    const k = ease(t, 0.14, 0.32) * (1 - ease(t, 0.75, 0.95)); right(p, 0.3, 0.98, 0.1, k); left(p, -0.3, 0.98, 0.1, k); p.rCurl = p.lCurl = 0.9; p.nod = -0.2 * k;
  },
  // 兩手伸到腦後把頭髮綁起來
  stage_bun(p, t) {
    const k = ease(t, 0, 0.35) * (1 - ease(t, 1.75, 2.1)), w = Math.sin(t * 13) * 0.025 * ease(t, 0.35, 0.5);
    right(p, 0.06 + w, 0.86, -0.15, k); left(p, -0.06 + w, 0.86 - w, -0.15, k); p.rPole = p.lPole = 0.9 * k; p.rCurl = p.lCurl = 0.7 * k; p.nod = 0.2 * k; p.lean = 0.05 * k;
  },
  // 一手點鈔、一手蓋章，停不下來
  stage_ace(p, t) {
    const c = (t * 2.7) % 1, down = ease(c, 0.32, 0.46) * (1 - ease(c, 0.6, 0.86)), f = Math.sin(t * 40);
    p.lean = 0.15 + 0.06 * down; p.nod = 0.26; p.turn = 0.3 * Math.sin(t * 2.2); p.lift -= 0.012 * down;
    right(p, 0.17, mix(0.54, 0.3, down), 0.36); p.rCurl = 0.85; left(p, -0.16, 0.36 + 0.014 * f, 0.34); p.lCurl = 0.5 + 0.3 * f;
  },
  // 隔著客人比手勢（襄理）：搓手指要錢、比六、抹脖子、拜託、假裝看天花板
  stage_money(p, t) {
    const k = ease(t, 0, 0.2), r = Math.sin(t * 22); right(p, 0.17, 0.72, 0.26, k); p.rCurl = 0.62 + 0.2 * r; p.rIndex = 0.4; left(p, -0.05, 0.5 + 0.03 * Math.sin(t * 7), 0.42, k); p.lIndex = k; p.lCurl = 0.9 * k; p.lean = 0.1; p.jut = 0.03;
  },
  stage_six(p, t) {
    const k = ease(t, 0, 0.2), w = Math.sin(t * 15); right(p, 0.27, 0.8 + 0.02 * w, 0.18, k); p.rTurn = 0.4 * w; p.rCurl = 0.55; left(p, -0.24, 0.66, 0.24, k); p.lCurl = 0; p.lift += 0.02 * Math.max(0, w); p.nod = -0.06;
  },
  stage_cut(p, t) {
    const c = (t * 1.25) % 1, go = ease(c, 0.15, 0.5); right(p, mix(-0.13, 0.24, go), 0.6, 0.17); p.rCurl = 0; p.rTurn = -1; p.nod = -0.1; p.tilt = 0.12 * go; left(p, -0.2, 0.3, 0.2);
  },
  stage_pray(p, t) { const s = Math.sin(t * 16) * 0.035; hands(p, 0.025, 0.6 + s, 0.27); p.rCurl = p.lCurl = 0; p.lean = 0.2 + s; p.nod = 0.12; p.leftKnee = p.rightKnee = 0.2; },
  stage_ceiling(p, t) { const k = ease(t, 0, 0.16); p.nod = -0.5 * k; p.turn = 0.35 * Math.sin(t * 1.1) * k; right(p, 0.09, -0.02, -0.17, k); left(p, -0.09, -0.02, -0.17, k); p.rightFoot = -0.25 * Math.max(0, Math.sin(t * 6)); },
  // 不耐煩：叉腰、腳尖打拍子、仰頭吐氣
  stage_tap(p, t) {
    const tap = Math.max(0, Math.sin(t * 9)), sigh = ease(t % 4.6, 2.6, 3.0) * (1 - ease(t % 4.6, 3.7, 4.1));
    right(p, 0.29, 0.1, 0.03); left(p, -0.29, 0.1, 0.03); p.rCurl = p.lCurl = 0.5; p.rPole = p.lPole = 0.8;
    p.rightFoot = -0.32 * tap; p.sway = -0.05; p.nod = -0.34 * sigh; p.lean = -0.05 * sigh; p.shoulder = 0.02 * sigh; p.turn = 0.25 * Math.sin(t * 0.9) * (1 - sigh);
  },
});
