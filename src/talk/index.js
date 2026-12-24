// 說話的外觀和口氣：頭頂對話框、髒話、消音。跟標題畫面分開載，按「打卡上櫃」之前會載好。
import './bubbles.css';
import { Bubbles } from './bubbles.js';
import { swearFor, censorText, BELL } from './swears.js';
import { guessSeconds } from '../audio/voice.js';
import { Director, PREF } from './director.js';

export { PREF, setPref } from './director.js';
// 開始上班：接上總管和對話框
export function startTalk(shift) { shift.player.calm = () => PREF.calm === 'on'; const d = new Director(shift); d.pack = new TalkPack(shift); return d; }

export class TalkPack {
  constructor(shift) { this.s = shift; this.view = new Bubbles(shift); }
  clear() { this.view.clear(); }
  show(who, text, sec, line) { this.view.show(who, text, sec, line); }
  started(line) { if (line.own) this.view.mine?.started(line); else this.view.started(line); }
  cut(line) { this.view.cut(line); }
  tick(dt) { this.view.tick(dt); }

  // 換成罵人的版本（有人物、有年紀、有口氣；弱勢的人和警察、襄理、警衛、珮珮姐不會走到這裡）
  spice(o, heard) {
    if (Math.random() > (o.chance ?? 0.75)) return;
    const c = this.s.crowd.list.find((x) => x.person === o.person);
    if (!c || c.event?.protected || (c.event?.kind && !c.turned) || // 日常的好人不罵髒話
      c.voice === 'grandma' || this.s.react.isFragileCust(c)) return;
    const l = swearFor(c, o.by ? 'by' : null, o.spice, heard);
    if (!l) return;
    Object.assign(o, { text: l.say, display: l.show, key: null, group: null, speaker: l.voice, mood: o.spice > 1 ? 'furious' : 'angry' });
  }

  // 要蓋掉哪幾段。manifest 的 cut 是髒話從第幾秒到第幾秒、bell 是結尾的叮咚幾秒響（tools/check_recordings.py --cuts 對出來的）；沒記的照字數估
  censor(o, voice) {
    const key = o.key ?? voice.keyForText(o.text, o), m = voice.manifest[key];
    const r = censorText(o.display ?? o.text, PREF.swear === 'bleep', m?.mute);
    if (!r) return;
    o.display = r.display;
    const sec = m?.seconds ?? guessSeconds(o.text);
    o.mutes = [...(r.words.length ? m?.cut ?? r.words.map(([a, b]) => [a * sec - 0.12, b * sec + 0.12]) : []), ...(BELL.test(r.display) ? [[m?.bell ?? Math.max(0.2, sec - (m ? 0.28 : 0.8)), sec + 1]] : [])]
      .map(([a, b]) => [Math.max(0, a), b]);
  }
}
