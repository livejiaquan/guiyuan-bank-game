// 分行的環境音：冷氣、自動門、走路的腳步聲、後面辦公室的存摺印表機／點鈔機／電話、等候區的咳嗽和椅子聲。
// 叫號聲、鍵盤聲本來就跟著真的事件在響（shift.js、peipei.js），這裡不重複，只補「沒人操作也該有的聲音」。
// 全部是有位置的一次性聲音，音量壓低；同時最多兩個人的腳步。
import { LOW } from '../game/quality.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const BACK = { x: -4.5, y: 1.2, z: 3.6 }; // 後面辦公區
const DOOR = { x: 0, y: 1.4, z: -13.8 };

export class Ambience {
  constructor(shift) {
    this.s = shift;
    this.loopH = null;
    this.next = { printer: rnd(18, 40), counter: rnd(30, 60), phone: rnd(50, 90), lobby: rnd(8, 16) };
    this.walk = new Map(); // customer → { x, z, acc }
    this.seen = new WeakMap(); // customer → 上次的狀態
    this.log = [];
  }

  #play(why, name, at, volume, rate = 1) {
    this.s.audio.play?.(name, { at, volume, rate: rate * rnd(0.95, 1.06), detune: rnd(-40, 40) });
    this.log.push({ why, name, volume: +volume.toFixed(2) });
    if (this.log.length > 120) this.log.shift();
  }

  update(dt) {
    const s = this.s, audio = s.audio;
    const on = s.phase === 'shift' || s.phase === 'closing' || s.phase === 'audit';
    if (on && !this.loopH?.active && audio.ctx?.state === 'running') this.loopH = audio.loop?.('amb_aircon', { volume: 1 });
    if (!on) { if (this.loopH?.active) { this.loopH.stop(0.6); this.loopH = null; } return; }
    const open = s.phase === 'shift';
    const eye = s.camera.position;

    // 後面辦公區：印表機、點鈔機、電話
    const n = this.next;
    n.printer -= dt; n.counter -= dt; n.phone -= dt; n.lobby -= dt;
    if (n.printer <= 0) { n.printer = rnd(45, 90); this.#play('後面在印存摺', 'dot_matrix', BACK, 0.3); }
    if (n.counter <= 0) { n.counter = rnd(50, 100); this.#play('後面在點鈔', 'counting_machine', { x: 4.5, y: 1.1, z: 3.2 }, 0.22); }
    if (n.phone <= 0) { n.phone = rnd(90, 150); if (open) this.#play('後面電話響', 'desk_phone_ring', { x: -7, y: 1, z: 3.4 }, 0.16); }

    // 自動門：有人進來或出去
    let walkers = 0;
    for (const c of s.crowd.list) {
      const prev = this.seen.get(c);
      if (prev !== c.state) {
        this.seen.set(c, c.state);
        if (c.state === 'entering' || (c.state === 'leaving_out' && prev)) this.#play('自動門', 'door_slide', DOOR, 0.5);
      }
      // 腳步聲：離玩家近、正在走的人
      const p = c.pos; if (!p) continue;
      let w = this.walk.get(c);
      if (!w) { this.walk.set(c, w = { x: p.x, z: p.z, acc: rnd(0, 0.5) }); continue; }
      const moved = Math.hypot(p.x - w.x, p.z - w.z); w.x = p.x; w.z = p.z;
      if (moved < 0.004 || moved > 0.6) continue;
      w.acc += moved;
      if (w.acc > 0.62) {
        w.acc = 0;
        const d = Math.hypot(p.x - eye.x, p.z - eye.z);
        if (d < 10 && walkers < (LOW ? 1 : 2)) { walkers++; this.#play('腳步', 'footstep', { x: p.x, y: 0.05, z: p.z }, 0.34 * (c.event?.arch === 'rusher' ? 1.3 : 1), c.event?.arch === 'grandma' ? 0.85 : 1); }
      }
    }
    if (this.walk.size > 40) for (const c of this.walk.keys()) if (!s.crowd.list.includes(c)) this.walk.delete(c);

    // 等候區：咳嗽、椅子、鑰匙
    if (n.lobby <= 0) {
      n.lobby = rnd(14, 30);
      const wait = s.crowd.list.filter((c) => c.state === 'waiting');
      if (wait.length) {
        const c = wait[Math.floor(Math.random() * wait.length)];
        const name = ['cough', 'chair_creak', 'sniffle_keys', 'chair_creak'][Math.floor(Math.random() * 4)];
        this.#play('等候區', name, { x: c.pos.x, y: 1, z: c.pos.z }, 0.5);
      }
    }
  }

  stop() { this.loopH?.stop?.(0.4); this.loopH = null; }
}
