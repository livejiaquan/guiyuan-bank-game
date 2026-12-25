// 你先開口：客人走到窗口先停下來看你，選一句（或什麼都不講），他才接話。
// 參考 RDR2 的打招呼／挑釁：同一顆鍵，講什麼決定對方等一下的態度。
// 會一直等你選（choices.js 的 WAIT 秒），不會替你選：他等不到就自己開口。熟練的人不用選，直接拿證件、按鍵盤就開始辦。
import * as THREE from 'three';
import '../scene-play/scene.css';
import { Choices, WAIT } from '../scene-play/choices.js';
import { GREET } from './rage-lines.js';

const pick = (L) => L[Math.floor(Math.random() * L.length)];
const { hi: HI, sir: [SIR], warm: WARM, rude: RUDE, cold: COLD, wait: LONG, cash: CASH } = GREET, NONE = ['（不理他，繼續蓋章）', null];

const svcMoved = (g) => g.svc.stepIndex > 0 || !!g.c.rage; // 已經辦下去了、或他自己也翻臉了：不用再問
export class Greet {
  constructor(react) { this.r = react; this.s = react.s; this.on = false; this.rig = { face: new THREE.Vector3(), size: 0.2 }; this.off = /[?&]greet=off/.test(location.search); }

  // 回傳 true：這位由我開場。opening 是他原本的第一句，seen 是他在大廳看過你做什麼
  start(svc, opening, seen) {
    const c = svc.customer, s = this.s;
    if (this.off || c === s.rusher || c.event?.arch === 'rusher' || s.sceneplay || c.rage || s.phase !== 'shift' || svc.scamPhone || s.police?.chasing || s.away) return false; // 人不在位子上：他對著空椅子講他的
    this.end();
    const nice = !this.r.rage?.can(c), hi = c.voice === 'm' && Math.random() < 0.5 ? SIR : pick(HI);
    this.list = nice && c.event.kind && !this.r.isFragileCust(c) ? [hi, pick(WARM.filter((w) => w[1] !== hi[1])), pick([...RUDE, ...COLD])] // 好人你也可以兇，他會先替你找理由
      : nice ? [hi, pick(WARM.filter((w) => w[1] !== hi[1]))] : [hi, svc.steps.includes('count') && Math.random() < 0.6 ? CASH : s.minutes > 14 * 60 + 20 && Math.random() < 0.5 ? LONG : pick([...RUDE, ...COLD]), NONE];
    Object.assign(this, { on: true, svc, c, opening, seen, t: 0, n: 0 });
    s.voice.prefetch(this.list.map(([, text, key, seconds]) => { if (key) s.voice.manifest[key] ??= { text, seconds }; return text && (key ?? s.voice.keyForText(text, { speaker: 'self' })); })); // 你能選的都先抓
    this.ui = new Choices(s, this); this.ui.show(this.list.map(([label]) => ({ label })));
    document.body.classList.add('greeting'); c.person.setAction('idle');
    return true;
  }

  // 有人在旁邊要衝進來：選項先收起來（字條、選項、鏡頭講的都是那個人），那邊完了再問一次
  pause() { if (!this.on) return; this.on = false; this.held = true; this.ui?.dispose(); this.ui = null; document.body.classList.remove('greeting'); } // 整個收掉：不然 1～3 會被它先吃掉
  get #other() { const r = this.r.rage?.star; return !!r && r.c !== this.c && (/warn|war/.test(r.mode) || r.climb || r.jump); }
  #back2() { this.held = false; this.on = true; this.t = Math.min(this.t, 9); this.ui = new Choices(this.s, this); this.ui.show(this.list.map(([label]) => ({ label }))); document.body.classList.add('greeting'); }
  // 直接開始辦（按叫號、廣播不算）：你沒講話，他自己開口
  quick(id) { if (id === 'heckler') return; if (this.held && id && !['call', 'mic', 'shove_sign'].includes(id)) { this.held = false; this.on = true; } if (this.on && id && !['call', 'mic', 'shove_sign'].includes(id)) this.#silent(true); }
  #silent(busy = false) {
    const { c, svc, s } = this; this.on = false; this.ui?.clear(); this.doneT = 0.1; /* 選項可能先收起來了（有人在旁邊要衝進來） */ c.person.setAction('idle');
    if (!busy) svc.patience = Math.min(svc.patience, 0.82); // 站了 25 秒你都沒理他
    this.#his(busy);
  }

  pick(i) {
    if (!this.on || !this.list[i]) return;
    const { c, svc, s } = this, [, text, key, seconds] = this.list[i], rude = [...RUDE, LONG, CASH].includes(this.list[i]);
    this.on = false; this.ui.chosen(i); this.doneT = text ? 5 : 0.4;
    c.person.setAction('idle');
    if (text) {
      if (key) s.voice.manifest[key] ??= { text, seconds };
      s.voice.say({ name: '你', speaker: 'self', key, text, own: true, tier: 'A', flow: true, mood: rude ? 'complain' : 'polite', gone: () => s.svc !== svc }); // 前面還有人在講、輪到你時這位已經走了：不講了，不要對著下一位講
    } else s.audio.play('stamp', { at: { x: 0.4, y: 1, z: 0.3 }, volume: 0.8 });
    const who = this.r.nameOf(c);
    if (rude || !text) { s.ledger.log('greet_rude', rude ? `你對 ${who} 說：「${text}」` : `${who} 站在窗口，你頭也沒抬，繼續蓋章`, { who }); if (rude && this.r.daily?.is(c) && !this.r.daily.snap(c, 'rude')) this.scold = true; else this.r.rage?.add(c, 1, { mild: true, prov: true, by: rude ? 'rude' : 'cold' }); }
    if (COLD.includes(this.list[i])) { s.ledger.log('greet_cold', `你問 ${who}：「${text}」`, { who }); c.person.setExpression('bored'); c.person.setAction('shrug'); s.afterTimers.push({ t: 2.2, fn: () => { if (s.svc === svc && !c.dead && c.person.action === 'shrug') c.person.setAction('idle'); } }); }
    if (this.scold) { this.scold = false; s.afterTimers.push({ t: 1.6, fn: () => { if (s.svc === svc) this.r.daily.wrong(c, { by: 'rude' }); } }); return void s.afterTimers.push({ t: 5, fn: () => { if (s.svc === svc && svc.stepIndex === 0 && c.wronged === 1) this.opening(); } }); }
    if (c.rage && c.person.huff) return this.#back(); // 被你惹到：先回你這一句，才講他要辦什麼
    this.#his();
  }
  #back() {
    const { c, svc, s } = this, R = c.rage, still = () => s.svc === svc && svc.stepIndex === 0 && !c.dead;
    const ask = (t, n = 0) => s.afterTimers.push({ t, fn: () => { // 等他回完嘴，再講要辦什麼
      if (!still()) return;
      if (n < 22 && (c.person.huff || s.director.cur?.person === c.person)) { R.next = Math.max(R.next, 3); return ask(0.8, n + 1); }
      R.next = Math.max(R.next, 6); this.opening();
    } });
    R.next = Math.max(R.next, 5);
    s.afterTimers.push({ t: 1, fn: () => { if (still() && c.person.huff) s.voice.say({ name: this.r.nameOf(c), text: '', speaker: c.voice, person: c.person, interrupt: false, tier: 'A' }); } }); // 講哪一句由 first-words.js 挑
    ask(2.5);
  }

  // 換他開口
  #his(busy) {
    const { c, svc, s } = this, who = this.r.nameOf(c);
    if (busy && svc.steps[svc.stepIndex] === 'ask') return; // 你已經直接問他要辦什麼了，他接的是那一句
    if (this.seen) { s.voice.say({ name: who, text: this.seen.line, person: c.person, interrupt: false, tier: 'A' }); s.afterTimers.push({ t: 5.5, fn: () => { if (s.svc === svc && svc.stepIndex === 0 && !c.rage) this.opening(); } }); } else this.opening();
  }

  tick(dt) {
    if (!this.ui && !this.held) return;
    const { c, s } = this;
    if (s.svc !== this.svc || c.dead || s.sceneplay || s.police?.chasing) return this.end(); // 警察在追你：不招呼了
    if (this.held) { if (!this.#other && !this.r.rage?.talk.r) { if (svcMoved(this)) return this.end(); this.#back2(); } return; }
    c.person.getHeadPosition(this.rig.face); this.ui.tick(dt);
    if (this.on && this.#other) return this.pause();
    if (!this.on) { if (!s.director.cur?.own && (this.doneT -= dt) <= 0) this.end(); return; }
    this.t += dt; this.ui.left(WAIT - this.t);
    // 他不會呆站著等：敲桌（客氣的人探頭看你）→ 看錶、開口問 → 手叉胸前，再問一次
    const hot = this.r.rage?.can(c) && !c.event?.calm, n = this.t < 2.5 ? 0 : this.t < 9 ? 1 : this.t < 16 ? 2 : 3;
    if (n > this.n) {
      this.n = n; c.person.setAction([hot ? 'tap_counter' : 'peek', 'check_watch', hot ? 'arms_crossed' : 'sigh'][n - 1]);
      if (n > 1) s.voice.say({ name: this.r.nameOf(c), text: hot ? ['喂？', '有人在嗎！'][n - 2] : '不好意思，請問還要多久？', person: c.person, speaker: c.voice, interrupt: false, tier: 'B' });
      if (!hot) this.n = Math.max(this.n, n === 2 ? 3 : n); // 客氣的人只問一次
    }
    if (this.t >= WAIT) this.#silent();
  }
  end() { this.held = false; const d = this.s.director, o = d.cur; if (this.ui && o?.own && !o.scene && !o.chase) d.cutOff(o); // 泡泡收掉，話也停：不要只剩聲音
    this.on = false; document.body.classList.remove('greeting'); this.ui?.dispose(); this.ui = null; }
}
