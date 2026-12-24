// 聲音跟著場景走：對手戲時背景退到後面，悄悄話時幾乎全靜，怒吼時大廳有一瞬間什麼聲音都沒有、大家轉頭看。
const LEVEL = { whisper: [0.06, 0.12], low: [0.22, 0.4], normal: [0.34, 0.6], loud: [0.3, 0.6], shout: [0, 0.12] }; // [環境音和音樂, 音效]
const HUSH = 1.1, STARE = 2.6;

export class Mix {
  constructor(s, person) { this.s = s; this.p = person; this.hush = 0; this.stare = 0; this.line('normal'); }
  line(vol) {
    const [bed, sfx] = this.lv = LEVEL[vol] ?? LEVEL.normal;
    this.s.audio.setScene?.(bed, sfx, vol === 'shout' ? 0.02 : 0.25);
    if (vol === 'shout') { this.hush = HUSH; this.stare = STARE; this.#turn(); }
  }
  #turn() {
    const at = this.p.group.position;
    this.fans = this.s.crowd.list.filter((c) => c.person !== this.p && !c.dead && c.pos.distanceTo(at) < 11).map((c) => c.person);
    this.fans.push(this.s.coworker, this.s.guard);
  }
  tick(dt) {
    if (this.hush > 0 && (this.hush -= dt) <= 0) this.s.audio.setScene?.(...LEVEL.normal, 0.5);
    if (this.stare > 0) {
      this.stare -= dt;
      for (const f of this.fans) f.lookAt(this.stare > 0 ? this.p.group.position.clone().setY(1.5) : null);
    }
  }
  dispose() {
    this.s.audio.setScene?.(1, 1, 0.15);
    if (this.stare > 0) for (const f of this.fans) f.lookAt(null);
    this.stare = 0;
  }
}
