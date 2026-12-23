// 共用的走路：沿著幾個點走，起步加速、快到放慢、轉彎走弧線。客人（crowd.js）、行員（Walker）、演出走位（stage.js）都用這一份。
// 腳怎麼邁、手怎麼擺不在這裡：人物自己看實際移動量算（characters/person.js、motion.js 的 GAITS）。
import * as THREE from 'three';

export const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// 每種人起步、煞車、轉身的快慢（用人物的步態名稱查）。accel／brake 是公尺每秒平方，turn 是一秒最多轉幾弧度。
const PLAIN = { accel: 2.6, brake: 4, turn: 5.5 };
const MANNER = {
  manager: { accel: 4.4, brake: 5.5, turn: 7.5 }, // 襄理：說走就走、急轉急停
  lazy: { accel: 1.5, brake: 2.6, turn: 3.6 },    // 珮珮姐：慢慢起身、拖著轉
  steady: { accel: 2.0, brake: 3.2, turn: 4.4 },  // 警衛：不急不徐
};

// 出發前叫一次。eta：有給就記下「照原本等速直線走要幾秒」，走的時候落後了會稍微加快，劇情時間才不會被拖長
export function startWalk(w, g, eta = false) {
  w.heading = g.rotation.y;
  w.v ??= 0;
  w.best = Infinity; w.stuckT = 0; w.ghostT = 0; w.detoured = false;
  w.clock = 0; w.eta = 0;
  if (eta && w.speed > 0) {
    let at = g.position;
    for (const p of w.path) { w.eta += Math.hypot(p.x - at.x, p.z - at.z); at = p; }
    w.eta /= w.speed;
  }
}

// 走一格。w 是走路的人的狀態：path（剩下的點）、speed、v（現在的速度）、heading（現在往哪走）、person；g 是他的 group。
// o.top 最高速度（預設 w.speed）　o.fast 跑步　o.near 中途的點靠多近就算到（預設 0.26）
// o.exact 照點走得準一點（行員身邊都是桌椅）：要去的方向在背後就先原地轉過去再走，轉角前先放慢、不甩出去
// o.others 要閃的人　o.push(x, z) 把位置推出家具　o.around(from, to) 被擋住時回傳要先繞過去的點
// 回傳 2：走到最後一點了（呼叫的人自己設動作、叫回呼）；1：到了中途的點；0：往前走了一步。
export function walkStep(w, g, dt, o = {}) {
  const tgt = w.path[0], last = w.path.length === 1;
  const dx = tgt.x - g.position.x, dz = tgt.z - g.position.z, d = Math.hypot(dx, dz);
  if (d < (last ? 0.08 : o.near ?? 0.26)) {
    w.path.shift();
    w.best = Infinity; w.stuckT = 0;
    if (!w.path.length) { w.v = 0; return 2; }
    return 1;
  }
  const m = MANNER[w.person?.gait] ?? PLAIN;
  let top = o.top ?? w.speed;
  if (w.eta > 0) {
    // 照原本的走法這時候該走到哪了：落後就加快一點（最多兩成，而且不會快到變成跑步）
    w.clock += dt;
    let left = d;
    for (let i = 1; i < w.path.length; i++) left += Math.hypot(w.path[i].x - w.path[i - 1].x, w.path[i].z - w.path[i - 1].z);
    const need = left / Math.max(0.25, w.eta - w.clock);
    top = THREE.MathUtils.clamp(need, top, Math.max(top, Math.min(top * 1.2, o.fast ? 9 : 2.5)));
  }
  const rate = o.fast ? Math.max(8, m.turn) : m.turn;
  let want = top;
  let aim = Math.atan2(dx, dz);
  let squeeze = 0;
  // 別人：同方向的跟在後面，擋路的從旁邊繞，貼太近就推開
  let px = 0, pz = 0;
  if (o.others && !(last && d < 0.6) && !(w.ghostT > 0)) {
    const hx = Math.sin(w.heading), hz = Math.cos(w.heading);
    for (const p of o.others) {
      if (p === w || p.sit > 0.5 || p.person?.group.visible === false) continue;
      const ox = p.pos.x - g.position.x, oz = p.pos.z - g.position.z, od = Math.hypot(ox, oz);
      if (od > 1.5 || od < 1e-4) continue;
      const ahead = ox * hx + oz * hz, side = ox * hz - oz * hx; // side > 0：他在我左手邊
      if (ahead > 0.05 && ahead < 1.25 && Math.abs(side) < 0.52) {
        const same = p.path?.length && p.v > 0.25 && Math.cos(p.heading - w.heading) > 0.4;
        if (same) want = Math.min(want, Math.max(0.15, p.v * THREE.MathUtils.clamp((ahead - 0.55) / 0.35, 0, 1.2)));
        else {
          const near = 1 - ahead / 1.25, gap = 1 - Math.abs(side) / 0.52;
          aim += (side > 0 ? -1 : 1) * near * gap * 1.5;
          want = Math.min(want, top * (1 - 0.5 * near * gap));
        }
      }
      if (od < 0.75 && Math.abs(ahead) < 0.45 && (0.75 - od) / 0.3 > Math.abs(squeeze)) squeeze = (0.75 - od) / 0.3 * (side > 0 ? 1 : -1);
      if (od < 0.5) { px -= ox / od * (0.5 - od); pz -= oz / od * (0.5 - od); }
    }
  }
  if (w.ghostT > 0) w.ghostT -= dt;
  const diff = turn(w.heading, aim);
  // 快到終點、要轉大彎的時候放慢
  if (last) want = Math.min(want, Math.sqrt(2 * 0.6 * m.brake * d) + 0.3);
  else if (o.exact) {
    const nx2 = w.path[1], bend = Math.abs(turn(Math.atan2(dx, dz), Math.atan2(nx2.x - tgt.x, nx2.z - tgt.z)));
    const through = top * THREE.MathUtils.clamp(1.2 - bend / 1.3, 0.3, 1); // 過這個轉角時該剩多少速度
    want = Math.min(want, Math.sqrt(through * through + 2 * 0.6 * m.brake * d));
  }
  want *= THREE.MathUtils.clamp(1.25 - Math.abs(diff) / 1.4, o.exact ? 0 : 0.22, 1);
  if (Math.abs(diff) > 0.35) want = Math.min(want, Math.max(0.3, d * rate * 0.55));
  w.v += THREE.MathUtils.clamp(want - w.v, -m.brake * dt, (o.fast ? Math.max(5, m.accel) : m.accel) * dt);
  w.heading += THREE.MathUtils.clamp(diff, -rate * dt, rate * dt);
  // 最後一小段直接對準，不然會在終點旁邊繞圈
  const go = last && d < 0.4 ? Math.atan2(dx, dz) : w.heading;
  const step = Math.min(d, w.v * dt);
  let nx = g.position.x + Math.sin(go) * step + px * Math.min(1, dt * 6);
  let nz = g.position.z + Math.cos(go) * step + pz * Math.min(1, dt * 6);
  if (o.push) {
    const fx = nx, fz = nz;
    [nx, nz] = o.push(nx, nz);
    // 貼著家具或紅龍走過去：身體轉一點，側著過
    const rub = Math.hypot(nx - fx, nz - fz);
    if (rub > 1e-4 && !squeeze) squeeze = Math.min(1, rub / Math.max(1e-4, step) * 1.6) * (((nx - fx) * Math.cos(go) - (nz - fz) * Math.sin(go)) > 0 ? -1 : 1);
  }
  g.position.x = nx; g.position.z = nz;
  w.squeeze = THREE.MathUtils.damp(w.squeeze ?? 0, THREE.MathUtils.clamp(squeeze, -1, 1), 7, dt);
  // 卡住了（被人擋死）：先不管別人直接穿過去，總比永遠走不到好
  const left = Math.hypot(tgt.x - nx, tgt.z - nz);
  if (left < w.best - 0.02) { w.best = left; w.stuckT = 0; }
  else if ((w.stuckT += dt) > 1.2) {
    // 先看是不是被家具、紅龍擋住：是的話從它的角落繞過去
    const around = o.around?.(g.position, tgt) ?? [];
    if (around.length && !w.detoured) { w.path.unshift(...around); w.detoured = true; } else w.ghostT = 1.6;
    w.stuckT = 0; w.best = Infinity;
  }
  return 0;
}

// 行員、訪客用的：給幾個點就走過去，走到叫 cb。yaw 是站定之後要面對的方向，外面可以隨時改。
export class Walker {
  constructor(person) { this.person = person; this.path = []; this.speed = 1.3; this.cb = null; this.after = 'idle'; this.v = 0; }
  go(points, cb, after = 'idle') {
    this.path = points.map((p) => p.clone()); this.cb = cb; this.after = after;
    startWalk(this, this.person.group, true);
    this.person.setAction('walk');
  }
  get moving() { return this.path.length > 0; }
  // 只管走位和轉身；人物的動畫另外有人更新時用這個
  tick(dt) {
    const g = this.person.group;
    if (this.path.length) {
      const r = walkStep(this, g, dt, WALKER);
      if (r === 2) { this.person.setAction(this.after); const cb = this.cb; this.cb = null; cb?.(); }
      else if (r === 0) this.yaw = this.heading;
    } else this.v = 0;
    if (this.yaw !== undefined) g.rotation.y += turn(g.rotation.y, this.yaw) * Math.min(1, dt * 8);
  }
  update(dt, t) { this.tick(dt); this.person.update(dt, t); }
}
// 行員照排好的點走，中途的點要走得比客人準（後場通道窄）
export const WALKER = { near: 0.16, exact: true };
