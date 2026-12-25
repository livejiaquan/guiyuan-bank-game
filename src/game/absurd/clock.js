// 15:29 永遠關不了門：襄理業績沒到，拿掃把把牆上的鐘往回撥。全分行都照那個鐘上班。
// 玩家可以：把鐘撥回來、跟著撥得更早、拿東西把鐘打下來（鐘壞了，就當作下班）。放著不管：撥到大家都看得出天色不對為止。
// 整局最多多出 6 分鐘（約 40 秒）。
import { TODAY } from '../today.js';
import * as THREE from 'three';
import { V, mat, mesh } from './util.js';

const AT = new THREE.Vector3(-3.4, 2.6, 4.5), SPOT = V(-3.75, 3.55);
const GAZE = new THREE.Vector3(-1.2, 7.5, 4.5); // 客人抬頭看的點：比鐘再高一點，從 3 號看過去才看得出他們在抬頭
const MAX = 6, STEP = 2, CLOSE = 15 * 60 + 30;

export class Clock {
  constructor(a) { this.a = a; this.s = a.s; }
  actors() { return []; }
  get offstage() { return this.state === 'wait'; }
  begin() {
    const a = this.a, s = this.s;
    this.ext = 0; this.t = 0; this.state = 'wait'; this.pulls = 0;
    if (a.plan.find((p) => p.name === 'clock')?.forced && s.minutes < Clock.late) s.minutes = Clock.late; // 網址直接觸發：跳到那個時間
    s.scene.traverse((o) => { if (o.isMesh && (o.material.map === s.branch.leds.clock.tex || o.material.emissiveMap === s.branch.leds.clock.tex) && o.position.z > 4) this.face = o; });
    this.fast = a.add(a.hitBox(0.85, 0.5, 0.2, 'fwd', '把鐘撥回來')); this.fast.position.set(AT.x - 0.45, AT.y, AT.z); // 背對大廳看，左右相反
    this.slow = a.add(a.hitBox(0.85, 0.5, 0.2, 'back', '再往前撥兩分鐘')); this.slow.position.set(AT.x + 0.45, AT.y, AT.z);
    a.unhit(this.fast); a.unhit(this.slow);
  }
  #broom() { const g = new THREE.Group(); g.rotation.x = Math.PI; g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 8), mat(0xc9a066, 0.7), 0, 0.35, 0)); g.add(mesh(new THREE.BoxGeometry(0.26, 0.14, 0.05), mat(0xd8b14a, 0.95), 0, 1.04, 0)); return g; }

  // 撥時間。負的是往回，整局有上限；回傳真的撥了幾分鐘
  #shift(min) {
    const s = this.s; if (min < 0) min = -Math.min(-min, MAX - this.used); if (!min) return 0;
    this.used = (this.used ?? 0) + Math.max(0, -min); if (min < 0) this.#notice(s.minutes, min); s.minutes += min; this.ext -= min;
    // 已經排好「幾點幾分發生」的事跟著撥：不然派出所的人會晚到最多 6 分鐘，窗口那位被騙的客人一直站著等
    for (const x of [...(s.police?.calls ?? []), ...s.ledger.queue]) x.at += min; if (s.police?.lastVisitMin > 0) s.police.lastVisitMin += min;
    s.audio.play('coin_counter', { at: AT, volume: 0.4 }); s.audio.play('o_click', { at: AT }); this.spin = 0.6; return min;
  }
  used = 0;

  // 玩家多半坐在 3 號、背對那面鐘。撥回去的時候讓他不用回頭也知道：背後「叩叩」兩聲、左上角的時間一分一分倒退、大廳的人一起抬頭看他背後
  #notice(from, min) {
    const s = this.s, knock = (v, rate) => s.audio.play('hit_soft', { at: AT, volume: v, rate });
    knock(1, 1.5); this.a.later(0.22, () => knock(0.9, 1.25));
    this.rew = { t: 0, from: Math.min(from, CLOSE - 0.01), n: -min };
    this.gazeT = 3.2;
    const box = document.getElementById('clock')?.parentElement;
    if (box) { const big = `scale(${innerWidth < 600 ? 1.12 : 1.55})`; box.style.transformOrigin = '0 0'; // 手機旁邊緊貼著單子，放太大會被蓋住
      box.animate?.([{ transform: 'scale(1)' }, { transform: big, background: '#c81a1a', offset: 0.12 }, { background: '#2a0d0d', offset: 0.3 }, { background: '#c81a1a', offset: 0.45 }, { background: '#2a0d0d', offset: 0.6 }, { transform: big, background: '#c81a1a', offset: 0.75 }, { transform: 'scale(1)' }], { duration: 2000, easing: 'ease-out' }); }
  }
  #tickNotice(dt) {
    const s = this.s, r = this.rew;
    if (r) { // 前 1.5 秒左上角慢慢倒著走，走完就是真的時間
      r.t += dt; const k = Math.min(1, Math.max(0, r.t - 0.3) / 1.2);
      if (k < 1) s.hud.clock(Math.floor(r.from) - Math.floor(k * (r.n + 0.99)), true); else this.rew = null;
    }
    if (this.gazeT > 0) {
      this.gazeT -= dt;
      for (const c of s.crowd.list) if (c.pos.z > -13.5 && c !== s.svc?.customer) c.person.lookAt(this.gazeT > 0 ? GAZE : null);
    }
    if (this.gazeT > 0 && s.svc?.customer.state === 'at_window') s.svc.customer.person.lookAt(GAZE); // 窗口這位平常看著玩家，這幾秒看玩家背後
  }

  tick(dt) {
    const a = this.a, s = this.s, w = s.bossWalker;
    this.t += dt; this.#fall(dt); this.#tickNotice(dt);
    if (this.spin > 0) { // 數字亂跳一下
      this.spin -= dt; const r = () => Math.floor(Math.random() * 10); if (this.spin > 0) s.branch.leds.clock.draw(`${TODAY.roc} 15:${r() % 6}${r()}`); else { const m = Math.min(s.minutes, CLOSE); s.branch.leds.clock.draw(`${TODAY.roc} ${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`); }
    }
    if (this.over) return;
    this.#hit();
    if (s.phase !== 'shift') { this.#end('stretched'); return; }
    if (this.state === 'wait') {
      if (s.minutes < CLOSE - 1.7 || s.phase !== 'shift') return;
      if (s.pace && !s.pace.off && (s.pace.quiet || s.minutes > CLOSE - 1.1)) return; // 別的大事還沒收場，襄理先不出來撥鐘；拖到快打烊就不撥了（才走出來鐵門就拉下，不好看）
      if (s.bossState !== 'office' || w.moving) return;
      s.bossState = 'clock'; this.state = 'go'; w.speed = 1.9; s.boss.setExpression('forced_smile');
      w.go([s.branch.anchors.bossDoor, SPOT], () => { this.state = 'pull'; this.pullT = 0.4; w.yaw = 0.25; this.broom = this.#broom(); s.boss._model.arms[1].hand.add(this.broom); }, 'hands_up');
      return;
    }
    if (this.state !== 'pull') { if (this.state === 'go' && s.bossState !== 'clock') this.state = 'wait'; return; }
    if (s.bossState !== 'clock') { this.#drop(); this.#end('stretched'); return; } // 被鈴叫走
    if (this.pulls) { a.hit(this.fast, 'fwd', '把鐘撥回來'); a.hit(this.slow, 'back', '再往前撥兩分鐘'); }
    this.pullT -= dt;
    if (this.pullT <= 0 && s.minutes >= CLOSE - 1) { // 每次走到 15:29 就撥回去
      this.pullT = 1; const n = this.#shift(-STEP);
      if (n) { this.pulls++; s.boss.nudge?.('torso', -3, 0, 0); if (this.pulls === 1) { a.say('boss', 'clock.pull'); a.say('peipei', 'clock.peipei', { delay: 3.4, urgent: false }); } else if (this.pulls === 2) { const c = a.near(V(0, -6), 12, 1)[0]; if (c) a.say(c, 'clock.cust'); } }
      if (this.used >= MAX) { a.later(3, () => { if (this.over) return; a.say('guard', 'clock.dark'); a.say('boss', 'clock.fine', { delay: 2.6 }); this.#leave(); this.#end('stretched'); }); this.state = 'done'; }
    }
  }

  use(id) {
    const a = this.a, s = this.s; if (this.over) return false;
    if (id === 'ab:fwd') { s.player.playHands('press'); const back = Math.max(0, this.ext); if (back) this.#shift(Math.min(back, Math.max(0, CLOSE - s.minutes))); s.boss.setExpression('shocked'); s.boss.setAction('stunned'); a.say('boss', 'clock.hey'); a.later(2.4, () => this.#leave()); this.#end('fixed'); return true; }
    if (id === 'ab:back') {
      s.player.playHands('press');
      if (!this.#shift(-STEP)) { s.hud.toast('再撥就要撥到早上了'); return true; }
      this.helped = (this.helped ?? 0) + 1; this.pullT = 1; s.boss.setExpression('happy'); if (this.helped === 1) a.say('boss', 'clock.team');
      if (this.used >= MAX) { this.state = 'done'; a.later(2.6, () => { if (this.over) return; a.say('guard', 'clock.dark'); this.#leave(); this.#end('teamed'); }); }
      return true;
    }
    return false;
  }

  // 拿東西打鐘
  #hit() {
    const s = this.s; if (!this.face) return;
    for (const p of s.projectiles.list) {
      if (p.debris || p.resting || Math.abs(p.mesh.position.x - AT.x) > 0.95 || Math.abs(p.mesh.position.y - AT.y) > 0.36 || p.mesh.position.z < 4.05) continue;
      const a = this.a; this.falling = { v: 0, w: 0, t: 0 };
      const f = this.drop = a.add(new THREE.Group()); f.position.copy(this.face.position); f.position.z = 4.38; const m = this.face.clone(); m.position.set(0, 0, -0.03); f.add(mesh(new THREE.BoxGeometry(1.66, 0.38, 0.05), mat(0xf4f4f2, 0.4), 0, 0, 0)); f.add(m);
      this.face.visible = false;
      s.audio.play('hit_hard', { at: AT }); s.react.mayhem.sparks?.(AT, new THREE.Vector3(0, 1, -1), 10, [0xffd21f, 0xff6a2a], 2.2);
      this.stopAt = '15:30'; this.#drop();
      a.say('guard', 'clock.broken', { delay: 1.4 }); a.say('boss', 'clock.no', { delay: 4.0 });
      s.boss.setAction('stunned'); s.boss.setExpression('shocked'); a.later(4.6, () => this.#leave());
      a.later(2.2, () => { if (s.phase === 'shift') s.minutes = CLOSE; });
      this.#end('smashed'); return;
    }
  }
  #fall(dt) {
    const f = this.falling, d = this.drop; if (!f || f.done) return;
    f.v -= 9.8 * dt; d.position.y += f.v * dt; d.rotation.z += dt * 1.6; d.position.z -= dt * 0.35;
    if (d.position.y < 0.72 && f.v < 0) { if (f.v < -1.6) { f.v *= -0.3; this.s.audio.play('hit_hard', { at: d.position }); this.s.react.mayhem.shake?.(0.3, 0.04, d.position); } else { f.done = true; d.position.y = 0.2; d.rotation.set(0.28, 0, 0.06); } }
  }
  #drop() { this.broom?.removeFromParent(); this.broom = null; }
  #leave() {
    const s = this.s; this.#drop(); if (s.bossState !== 'clock') return;
    s.bossState = 'returning'; s.bossWalker.speed = 1.4; s.bossWalker.go([s.branch.anchors.bossDoor, s.branch.anchors.bossOffice], () => { s.bossState = 'office'; s.bossWalker.yaw = Math.PI; s.boss.setExpression('forced_smile'); }, 'arms_crossed');
  }
  #end(o) {
    const a = this.a; if (this.over) return; a.unhit(this.fast); a.unhit(this.slow);
    if (!this.used && o === 'stretched') { a.finish(this, 'missed'); return; } // 襄理那時候在忙，沒撥成：當作沒這回事
    const n = this.used, text = { fixed: `襄理調整掛鐘 ${n} 分鐘，經行員校正恢復標準時間`, teamed: `襄理與行員共同調整掛鐘，本日營業時間延長 ${n} 分鐘`, smashed: '掛鐘遭不明物體擊落，時間停止，本行視同營業終了', stretched: n ? `襄理調整掛鐘 ${n} 分鐘，本日 15:29 共出現 ${this.pulls + 1} 次` : '' }[o];
    a.log('clock', text, o === 'smashed' ? { boss: 2 } : {}); a.finish(this, o);
    if (o === 'stretched' && this.s.bossState === 'clock') this.#leave();
  }
  lingering() { return this.s.phase !== 'ended'; }
  dispose() { if (this.gazeT > 0) for (const c of this.s.crowd.list) c.person.lookAt(null); this.#drop(); if (this.s.bossState === 'clock') { this.s.bossState = 'office'; this.s.boss.group.position.copy(this.s.branch.anchors.bossOffice); } this.a.remove(this.drop); if (this.face) this.face.visible = true; this.a.remove(this.fast); this.a.remove(this.slow); }
}
Clock.late = 15 * 60 + 28;
Clock.needsBoss = true;
