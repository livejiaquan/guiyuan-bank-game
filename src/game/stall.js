// 攔下詐騙、電話也打了：派出所的人還在路上，用兩三句話留住他（泡泡跟 greet.js 同一套）。
// 每一輪兩句留得住人的、一句會把人趕走的；沒選一次只是冷場，他還是會等。每一輪都趕他、或是從頭到尾都不講話，他就自己走了：錢還在，但是人沒有留到。
// 同一班第一位兩輪、第二位一輪、之後不再講，所以一班裡不會聽到一樣的話。
// 你和他講的都是已經錄好的句子。這裡只有「留住人、問他一聲」，沒有教誰怎麼避開銀行的問題。
import * as THREE from 'three';
import '../scene-play/scene.css';
import { Choices } from '../scene-play/choices.js';
import { scamSet } from './scam-talk.js';
export { Halt } from './halt.js';

const WAIT = 10, TURNS = [[0, 2], [1]];
// [泡泡上的字, 講出口的話, 錄音, 秒數, 會把人趕走, 只對誰講（cash 來領現金的／other 其他的／someone 他提過別人、或正在跟誰講電話）]
const ROUNDS = [
  { say: [['那個人是誰？', '他？他是誰？', 'sc_mule_1_stare_c1', 2.31, false, 'someone'], ['我去拿一張表格', '請稍等，我去拿一張表格。', 'sc_mule_2_a_c2', 2.89], ['下一位，快一點', '下一位，快一點。', null, 0, true]], back: 0 },
  { say: [['坐下，慢慢想', '沒關係，坐下，慢慢想。', 'sc_mule_3_stare_c2', 2.53], ['您坐這邊，有冷氣', '您坐我這邊吧，這邊有冷氣。', 'sc_regular_grandma_quiet_c2', 3.37], ['等很久了嗎', '等很久了嗎？我也是。', null, 0, true]], back: 1 },
  { say: [['有人打電話教您嗎？', '有沒有人打電話，教您來領錢？', 'sc_ama_300k_stare_c1', 3.73, false, 'cash'], ['您慢慢來，不急', '您慢慢來，不急。', null, 0, false, 'other'], ['沒關係，慢慢想', '……沒關係。慢慢想。', 'sc_nurse_sleep_form_c1', 2.67], ['請問您哪位？', '不好意思，請問您是哪位？', 'sc_know_who_i_am_a_c1', 3.18, true]] },
];

export class Stall {
  constructor(react) { this.r = react; this.s = react.s; this.on = false; this.times = 0; this.rig = { face: new THREE.Vector3(), size: 0.2 }; }

  start(svc) {
    const s = this.s, c = svc.customer;
    const turns = TURNS[this.times];
    if (!turns || this.on || svc.stalled || !c || c.dead || s.sceneplay || s.police?.chasing || !s.police.hold(svc, 5, 4)) return false; // 4：你一句話都不講的話，他會比員警先走；有講話的 hurry 會叫人快一點來
    svc.stalled = true; this.times++; this.r.greet?.end();
    Object.assign(this, { on: true, open: false, svc, c, turns, n: 0, bad: 0, mute: 0, gap: 0.5, ui: new Choices(s, this) });
    document.body.classList.add('greeting');
    return true;
  }

  #round() {
    const cash = !!scamSet(this.svc.event).cash; this.list = ROUNDS[this.turns[this.n]].say.filter((x) => !x[5] || (x[5] === 'someone' ? !cash || this.svc.scamPhone : (x[5] === 'cash') === cash)).sort(() => Math.random() - 0.5); this.t = 0; this.open = true;
    this.c.person.setAction('idle'); this.c.person.setExpression('nervous');
    this.ui.show(this.list.map(([label]) => ({ label })));
  }

  pick(i) {
    if (!this.open || !this.list[i]) return;
    const [, text, key, seconds, rude] = this.list[i], s = this.s;
    this.open = false; this.ui.chosen(i);
    if (key) s.voice.manifest[key] ??= { text, seconds };
    s.voice.say({ name: '你', speaker: 'self', key: key ?? undefined, text, own: true, tier: 'A', flow: true, mood: rude && !/不好意思/.test(text) ? 'complain' : 'polite' });
    this.#after(rude ? 1 : 0);
  }

  // 他的反應：留得住就講一句心裡話，留不住就看門口、收東西
  #after(rude, quiet = false) {
    const { s, c, svc } = this, back = scamSet(svc.event).back[ROUNDS[this.turns[this.n]].back], p = c.person; this.n++; this.bad += rude;
    this.gap = rude === 0.5 ? 2.4 : 4.2;
    if (!quiet && this.bad < this.n) { svc.talked = true; s.police.hurry(svc, this.n === this.turns.length ? 0.4 : 1); } // 留得住他：人就往這邊趕，最後一句講完剛好進門
    s.afterTimers.push({ t: 2.9, fn: () => {
      if (s.svc !== svc || !this.on) return;
      p.setAction('idle');
      if (rude) { p.setAction(this.n > 1 ? 'sigh' : 'check_watch'); p.setExpression('bored'); return; }
      p.setExpression('sad'); p.setAction(back ? 'peek' : 'nice_nod');
      if (back && c.voice !== 'grandma') s.voice.say({ group: back[0], index: back[1], speaker: c.voice, person: p, name: this.r.nameOf(c), interrupt: false, tier: 'A' });
    } });
  }

  tick(dt) {
    if (!this.on) return;
    const { s, c, svc } = this;
    if (s.svc !== svc || c.dead || s.sceneplay || s.police?.chasing || s.phase !== 'shift' || s.police?.helping(svc) === 'here') return this.end(); // 員警到了：換他講
    c.person.getHeadPosition(this.rig.face); this.ui.tick(dt);
    if (this.open) { this.t += dt; this.ui.left(WAIT - this.t); if (s.police.calls.some((x) => x.svc === svc && x.at - s.minutes < 0.4)) s.police.hold(svc, 0.4); /* 你還在想怎麼講：警察先不進門 */ if (this.t >= WAIT) { this.open = false; this.ui.clear(); const gone = ++this.mute >= this.turns.length; if (gone) { svc.walked = true; s.police.cancel(svc); } /* 一句話都沒講：他已經要走了，員警不會剛好這兩秒進門 */ this.#after(gone ? 1 : 0.5, true); } return; }
    if ((this.gap -= dt) > 0) return;
    if (this.n < this.turns.length) return this.#round();
    if (this.bad >= this.n || this.mute >= this.n) return this.#walk(); // 每一輪都趕他、或從頭到尾一句話都沒講：他就走了
    this.end();
  }

  #walk() {
    const { s, svc } = this, who = this.r.nameOf(this.c); this.end();
    svc.walked = true; s.police.cancel(svc);
    s.ledger.log('scam_walkout', `${who} 等不下去，先走了。單子沒有辦，派出所的人還沒到`, { who });
    s.ledger.later(4 + Math.random() * 2, () => { s.audio.play('phone_notify'); s.ledger.log('scam_found', `派出所來電：${who} 在隔壁超商被店員勸住了，錢還在`, { who }); s.hud.toast(`派出所來電：${who} 在隔壁超商被店員勸住了`, 'good'); });
    this.r.k.endService({});
  }

  end() { this.on = this.open = false; document.body.classList.remove('greeting'); this.ui?.dispose(); this.ui = null; }
}
