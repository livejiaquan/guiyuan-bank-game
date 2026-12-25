// 你先開口：客人走到窗口先停下來看你，選一句（或什麼都不講），他才接話。
// 參考 RDR2 的打招呼／挑釁：同一顆鍵，講什麼決定對方等一下的態度。3.5 秒沒選就自動講最普通的那句。
// 熟練的人不用等：直接拿證件、按鍵盤，等於講了招呼。
import * as THREE from 'three';
import '../scene-play/scene.css';
import { Choices } from '../scene-play/choices.js';
import { GREET } from './rage-lines.js';

const WAIT = 3.5;
const pick = (L) => L[Math.floor(Math.random() * L.length)];
const { hi: HI, sir: [SIR], warm: WARM, rude: RUDE, wait: LONG, cash: CASH } = GREET, NONE = ['（不理他，繼續蓋章）', null];

export class Greet {
  constructor(react) { this.r = react; this.s = react.s; this.on = false; this.rig = { face: new THREE.Vector3(), size: 0.2 }; this.off = /[?&]greet=off/.test(location.search); }

  // 回傳 true：這位由我開場。opening 是他原本的第一句，seen 是他在大廳看過你做什麼
  start(svc, opening, seen) {
    const c = svc.customer, s = this.s;
    if (this.off || c === s.rusher || c.event?.arch === 'rusher' || s.sceneplay || c.rage || s.phase !== 'shift' || svc.scamPhone || s.police?.chasing) return false;
    this.end();
    const nice = !this.r.rage?.can(c), hi = c.voice === 'm' && Math.random() < 0.5 ? SIR : pick(HI);
    this.list = nice && c.event.kind && !this.r.isFragileCust(c) ? [hi, pick(WARM.filter((w) => w[1] !== hi[1])), pick(RUDE)] // 好人你也可以兇，他會先替你找理由
      : nice ? [hi, pick(WARM.filter((w) => w[1] !== hi[1]))] : [hi, svc.steps.includes('count') && Math.random() < 0.6 ? CASH : s.minutes > 14 * 60 + 20 && Math.random() < 0.5 ? LONG : pick(RUDE), NONE];
    Object.assign(this, { on: true, svc, c, opening, seen, t: 0 });
    s.voice.prefetch(this.list.map(([, text, key, seconds]) => { if (key) s.voice.manifest[key] ??= { text, seconds }; return text && (key ?? s.voice.keyForText(text, { speaker: 'self' })); })); // 你能選的都先抓
    this.ui = new Choices(s, this); this.ui.show(this.list.map(([label]) => ({ label })));
    document.body.classList.add('greeting'); c.person.setAction('idle');
    return true;
  }

  // 直接開始辦：自動講招呼（按叫號、拿起別的東西不算）
  quick(id) { if (this.on && id && !['call', 'mic', 'shove_sign'].includes(id)) this.pick(0, true); }

  pick(i, busy = false) {
    if (!this.on || !this.list[i]) return;
    const { c, svc, s } = this, [, text, key, seconds] = this.list[i], rude = [...RUDE, LONG, CASH].includes(this.list[i]);
    this.on = false; this.ui.chosen(i); this.doneT = text ? 5 : 0.4;
    c.person.setAction('idle');
    if (text) {
      if (key) s.voice.manifest[key] ??= { text, seconds };
      s.voice.say({ name: '你', speaker: 'self', key, text, own: true, tier: 'A', flow: true, mood: rude ? 'complain' : 'polite' });
    } else s.audio.play('stamp', { at: { x: 0.4, y: 1, z: 0.3 }, volume: 0.8 });
    const who = this.r.nameOf(c);
    if (rude || !text) { s.ledger.log('greet_rude', rude ? `你對 ${who} 說：「${text}」` : `${who} 站在窗口，你頭也沒抬，繼續蓋章`, { who }); if (rude && this.r.daily?.is(c)) this.scold = true; else this.r.rage?.add(c, 1, { mild: true }); }
    if (this.scold) { this.scold = false; s.afterTimers.push({ t: 1.6, fn: () => { if (s.svc === svc) this.r.daily.wrong(c, { by: 'rude' }); } }); return void s.afterTimers.push({ t: 5, fn: () => { if (s.svc === svc && svc.stepIndex === 0 && c.wronged === 1) this.opening(); } }); }
    if (busy && svc.steps[svc.stepIndex] === 'ask') return; // 你已經直接問他要辦什麼了，他接的是那一句
    if (this.seen) { s.voice.say({ name: who, text: this.seen.line, person: c.person, interrupt: false, tier: 'A' }); s.afterTimers.push({ t: 5.5, fn: () => { if (s.svc === svc && svc.stepIndex === 0 && !c.rage) this.opening(); } }); } else this.opening();
  }

  tick(dt) {
    if (!this.ui) return;
    const { c, s } = this;
    if (s.svc !== this.svc || c.dead || s.sceneplay || s.police?.chasing) return this.end(); // 警察在追你：不招呼了
    c.person.getHeadPosition(this.rig.face); this.ui.tick(dt);
    if (!this.on) { if (!s.director.cur?.own && (this.doneT -= dt) <= 0) this.end(); return; }
    this.t += dt; this.ui.fade(this.t / WAIT);
    if (this.t > 1.9 && c.person.action === 'idle') c.person.setAction(this.r.rage?.can(c) ? 'tap_counter' : 'peek');
    if (this.t >= WAIT) this.pick(0);
  }
  end() { const d = this.s.director, o = d.cur; if (this.ui && o?.own && !o.scene && !o.chase) d.cutOff(o); // 泡泡收掉，話也停：不要只剩聲音
    this.on = false; document.body.classList.remove('greeting'); this.ui?.dispose(); this.ui = null; }
}
