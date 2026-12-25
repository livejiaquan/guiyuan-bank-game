// 窗口前面誰站哪裡：正中間只給正在辦的那一位；鬧事的站左右各一個位子，最多兩位，再多的在紅龍外面。
// 沒人在辦的時候，鬧事的可以站正中間罵你；下一位走到他背後，就把他擠到旁邊去（身體不重疊，兩張臉都看得到）。
// 參考：Papers, Please 窗口永遠只有一個人、下一位要等前一位離開；Overcooked 的客人各有自己的格子，不會站在同一格；
//       Left 4 Dead 的總管把同時逼近玩家的人數限住，其他的在外圍等。
// rage.js 每格叫 tick()，要站位子的時候叫 place()。只看平面座標，加減乘除而已。
import * as THREE from 'three';
import { way } from './rage-acts.js';

const V = (x, z) => new THREE.Vector3(x, 0, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ease = (k) => k * k * (3 - 2 * k);
// 左右的位子：手機直的拿也看得到臉。右邊前面擺著你的電腦螢幕，要站進來、退後一點，臉才不會被螢幕擋住；所以先站左邊
export const SIDE = { '-1': { x: -0.74, z: -1.3 }, 1: { x: 0.64, z: -1.75 } };
export const GAP = 0.62;                  // 兩個人的中心近到這樣就算擠在一起
const OUT = [[2.1, -1.75], [-2.1, -1.75], [2.05, -3.05], [-2.05, -3.05], [2.1, -4.3], [-2.1, -4.3]]; // 紅龍外面
const LIE = [[2.05, -2.25], [-2.05, -2.25]]; // 躺地上的：不要躺在下一位要走的那條路上
const TAP = 0.3;                          // 下一位在他背後站多久才動手擠

export class Front {
  constructor(rage) { this.g = rage; this.s = rage.s; this.at = new Map(); this.moves = []; this.shoves = 0; }
  clear() { this.at.clear(); this.moves.length = 0; }
  get spot() { return this.s.branch.anchors.custSpot; }
  // 正中間現在是誰的：對手戲的主角、正在辦的、已經叫到號正走過來的
  get owner() {
    const s = this.s, P = s.sceneplay?.on && s.sceneplay.c, c = P?.pos && P.pos.z < 0 ? P : s.svc?.customer;
    return c && !c.dead && c.pos.z < 0.5 ? c : null;
  }
  moving(c) { return this.moves.some((m) => m.c === c); }

  // 站在窗口附近、不歸這裡管的人（警衛、員警、送東西的阿嬤、家屬……）：他們要站哪裡，鬧事的就讓
  #others(c) {
    const s = this.s, out = [];
    for (const p of [s.guard, ...(s.police?.officers ?? [])]) if (p.group.visible && p.group.position.z < 0 && p.group.position.z > -4.6) out.push({ pos: p.group.position, r: 0.8, p });
    for (const o of s.crowd.list) {
      if (o === c || o.dead || (o.rage && o.rage.mode !== 'exit') || o === s.svc?.customer || /outside|leaving|called/.test(o.state)) continue;
      const to = o.path.at(-1); if (to && to.z > -4.6) out.push({ pos: to, r: GAP }); else if (!to && o.pos.z > -4.6 && o.pos.z < 0) out.push({ pos: o.pos, r: GAP });
    }
    return out;
  }
  #free(c, x, z, others) {
    const q = { x, z }; for (const [o, a] of this.at) if (o !== c && flat(a, q) < GAP) return false;
    return !others.some((o) => flat(o.pos, q) < o.r);
  }
  // 給他一個位子。side：0 正中間、±1 左右、2 紅龍外面
  place(c, { mid = true, out = false } = {}) {
    const L = this.#others(c), s = this.spot, take = (x, z, side) => { const a = V(x, z); a.side = side; this.at.set(c, a); return a; };
    this.at.delete(c);
    if (!out) {
      if (mid && !this.owner && this.#free(c, s.x, s.z, L)) return take(s.x, s.z, 0);
      for (const i of [-1, 1]) if (this.#free(c, SIDE[i].x, SIDE[i].z, L)) return take(SIDE[i].x, SIDE[i].z, i);
    }
    const o = OUT.map(([x, z]) => V(x, z)).sort((a, b) => flat(a, c.pos) - flat(b, c.pos)).find((q) => this.#free(c, q.x, q.z, L)) ?? V(OUT[0][0], -5.2);
    return take(o.x, o.z, 2);
  }
  lie(c) { const L = this.#others(c); this.at.delete(c); const q = LIE.map(([x, z]) => V(x, z)).sort((a, b) => flat(a, c.pos) - flat(b, c.pos)); const a = q.find((k) => this.#free(c, k.x, k.z, L)) ?? q[0]; a.side = 2; this.at.set(c, a); return a; }
  // 圍過來看的人站哪裡：離他想站的地方最近、又不會壓到別人、不擋住正在辦的那一位
  near(c, x, z) {
    const L = this.#others(c), ok = (q) => q.z < -1.25 && q.z > -4.4 && Math.abs(q.x) < 3.4 && !(Math.abs(q.x) > 0.9 && Math.abs(q.x) < 1.8 && q.z < -2.3) && flat(q, this.spot) > 0.85 && this.#free(c, q.x, q.z, L);
    for (let r = 0; r < 2.4; r += 0.3) for (let i = 0; i < (r ? 10 : 1); i++) { const q = V(x + Math.sin(i / 5 * Math.PI) * r, z + Math.cos(i / 5 * Math.PI) * r); if (ok(q)) return q; }
    return V(x, Math.min(z, -2));
  }

  tick(dt) {
    for (const c of [...this.at.keys()]) { const r = c.rage; if (!r || c.dead || r.in || r.mode === 'exit') this.at.delete(c); }
    for (const m of [...this.moves]) this.#slide(m, dt);
    const o = this.owner, spot = this.spot, B = this.g.r.mayhem.bodies;
    for (const r of this.g.list) {
      const { c, p } = r; if (c === o || c.dead || r.in || r.escort || r.climb || r.jump || r.mode === 'exit' || this.moving(c) || B?.busy?.(p) || c.state === 'called') continue;
      const a = this.at.get(c);
      if (c.path.length) { // 還在走：本來要站的正中間已經是別人的了，換到旁邊
        if (a?.side === 0 && o) { const q = this.place(c); if (q.side < 2) c.path.at(-1).copy(q); else c.path = way(this.s, c.pos, q); }
        continue;
      }
      if (c.pos.z > -0.6 || c.pos.z < -4.6) continue;
      if (o && flat(c.pos, spot) < GAP) { // 他擋在正中間
        const d = flat(o.pos, c.pos); if (d < 1.2 || o.state === 'at_window') { if ((r.tapT = (r.tapT ?? 0) + dt) > TAP) this.#shove(r, o); }
      } else {
        r.tapT = 0; if (r.acts.cur?.name === 'lie_down' && !r.acts.cur.over) continue;
        if (this.#others(c).some((q) => flat(q.pos, c.pos) < Math.min(q.r, 0.72)) || (a && [...this.at].some(([k, b]) => k !== c && flat(b, c.pos) < 0.5 && !k.path.length))) this.#go(r, this.place(c, { mid: false }));
      }
    }
  }
  #go(r, to) { const { c } = r; r.acts.stop(); c.goTo(way(this.s, c.pos, to), () => { c.face(Math.atan2(this.s.player.pos.x - c.pos.x, this.s.player.pos.z - c.pos.z)); r.p.setAction('arms_crossed'); }); }

  // 擠到旁邊去。三種：屁股一頂，踉蹌兩步；一寸一寸硬擠；他罵到一半回頭看到後面有人，很自然讓開，讓完繼續罵
  #shove(r, by) {
    const { c, p } = r, s = this.s, soft = !!by.event?.protected || by.voice === 'grandma' || this.g.r.isFragileCust(by), kind = soft ? 'polite' : ['bump', 'squeeze', 'polite'][this.shoves++ % 3], to = this.place(c, { mid: false });
    r.tapT = 0; r.side = to.side; r.shoved = (r.shoved ?? 0) + 1; c.path = []; c.onArrive = null; if (r.mode !== 'warn') r.acts.stop();
    if (to.side === 2) return this.#go(r, to); // 兩邊都有人了：退到紅龍外面
    const k = to.x > c.pos.x ? 1 : -1; r.next = Math.max(r.next, 1.6);
    this.moves.push({ c, p, r, kind, k, to, from: c.pos.clone(), t: 0, dur: { bump: 0.42, squeeze: 1.05, polite: 0.75 }[kind] });
    if (kind === 'polite') { p.setAction('nice_nod'); p.setExpression('polite'); p.nudge?.('head', 0, -k * 3, 0); } else { p.setExpression('shocked'); p.setAction('stunned'); }
    if (kind === 'bump') { by.person.nudge?.('hips', 0, 0, -k * 5); by.person.nudge?.('torso', 0, 0, k * 2.5); p.nudge?.('torso', 0, 0, -k * 6); p.nudge?.('head', 0, 0, -k * 4); }
    s.audio.play('cloth_rustle', { at: c.pos.clone().setY(1), volume: 0.7 }); if (kind === 'bump') this.g.r.mayhem.sound?.one?.('擠開', 'hit_soft', c.pos, { volume: 0.8, rate: 0.85 });
    if (kind === 'polite' && c.voice === 'f') this.g.r.say(p, this.g.r.nameOf(c), '啊，對不起，我是不是擋到後面的人？', { speaker: 'f', interrupt: false, tier: 'B' });
  }
  #slide(m, dt) {
    const { c, p, r } = m, end = () => this.moves.splice(this.moves.indexOf(m), 1);
    if (c.dead || c.path.length || r.climb || r.jump || r.in || r.mode === 'exit' || c.rage !== r || this.g.r.mayhem.bodies?.busy?.(p)) return end();
    m.t += dt; let u = Math.min(1, m.t / m.dur), k = ease(u);
    if (m.kind === 'squeeze') { const n = Math.min(2, Math.floor(u * 3)), f = u * 3 - n; k = (n + ease(Math.min(1, f * 1.6))) / 3; if (n !== m.n) { m.n = n; p.nudge?.('torso', 0, 0, -m.k * 3.2); this.s.svc?.customer.person.nudge?.('torso', 0, 0, -m.k * 2); } }
    c.pos.x = m.from.x + (m.to.x - m.from.x) * k; c.pos.z = m.from.z + (m.to.z - m.from.z) * k;
    if (u < 1) return;
    end(); c.face(Math.atan2(this.s.player.pos.x - c.pos.x, this.s.player.pos.z - c.pos.z)); // 站穩了：臉一變，接著罵
    p.setExpression('furious'); p.setAction(m.kind === 'polite' ? 'hands_hips' : 'angry_point');
  }
}
