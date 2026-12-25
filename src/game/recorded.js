// 只用錄好的句子（預設）。新台詞還沒錄音，iPhone 上等於沒聲音，所以講出口以前先過這一關：
//   有錄音 → 照講；沒錄音 → 換成意思最接近、同一個人聲錄過、今天還沒講過的一句（recorded-lines.js）；
//   都講過了、或對照表裡沒有 → 不開口，只做動作。沒有例外：玩家聽不到的話就不要只出現字。
// 錄好一句，那一句就自己上場，不用改程式。網址加 ?new=1：新句子和新對手戲全部上場（沒錄的由瀏覽器代唸）。
import LINES from '../data/lines.json';
import { NEW } from './new-lines.js';
import { speakable, textKey } from '../audio/voice-id.js';
import { fits, stead } from './mood.js';
const TWIN = { '少年仔～這台機器怎麼都不吐出來，我的存摺被吃掉了啦……': '妹妹，那台補摺的機器我不會用……', '妹妹，那台補摺的機器我不會用……': '少年仔～這台機器怎麼都不吐出來，我的存摺被吃掉了啦……' }; // 同一件事的另一種叫法

export const SAME = new Map(); // 新句子 → [[最像的…], [通用的…]]，前面的先用
// 講「剛剛怎樣」的句子：真的發生過、而且還算剛剛（幾分鐘內，遊戲時間）才能講。act 是 shift.js witness() 記的
export const NEEDS = { '剛剛看你出去幫忙，人不錯耶。': ['help', 15], '剛剛那個人很誇張齁，辛苦了。': ['yelled', 5], '我看到你剛剛怎麼對人家的。': ['hurt throw_hit mic_roast', 20], '欸你很過分欸！': ['hurt throw_hit mic_roast', 20], '你這樣很白目欸，人家又沒惹你。': ['hurt throw_hit mic_roast', 20], '他又沒怎樣，你丟他幹嘛？': ['hurt throw_hit', 20], '來啊，剛剛不是很會丟？': ['hurt throw_hit', 20], '你剛剛很大聲嘛，再大聲一點啊！': ['mic_roast', 20] };
const GROUP = new Map(Object.entries(LINES.lines).flatMap(([g, l]) => l.items.map((t, i) => [t, [g, i]])));

export class Recorded {
  constructor(shift) {
    const s = this.s = shift, v = this.v = shift.voice, say = Object.getPrototypeOf(v).say;
    this.log = []; // 換掉的：[原本要講的, 換成什麼]（量測用）
    v.say = (o) => { const x = this.swap(o); return x ? say.call(v, x) : null; };
    s.spoken = this;
  }
  // 這句這個人錄過沒有。回傳音檔的 key；沒有字可以唸的回 true
  key(text, o = {}) {
    if (!speakable(text)) return true;
    if ((o.speaker ?? o.person?.voiceId) === 'grandma') { const k = textKey('grandma', text); return this.v.manifest[k] ? k : null; } // 阿嬤只用阿嬤自己錄的，不借小姐的聲音
    const k = this.v.keyForText(text, o); if (k) return k;
    const g = GROUP.get(text); if (!g) return null;
    const p = this.v.pickKey(g[0], o.speaker ?? o.person?.voiceId, g[1]); return p && this.v.manifest[p.key] ? p.key : null;
  }
  has(text, o) { return NEW || !Object.keys(this.v.manifest).length || !!this.key(text, o); } // 清單還沒下載到：先照舊
  happened(text) { const n = NEEDS[text], s = this.s; return !n || n[0].split(' ').some((a) => s.minutes - (s.seenAt?.[a] ?? -99) <= n[1]); }
  // 這句可以怎麼講：錄過的就是它自己，沒錄過的換成錄好的那幾句
  ways(text, o) {
    if (this.has(text, o) && this.happened(text)) return [text];
    const D = this.s.director; if (!SAME.has(text)) return [];
    for (const tier of SAME.get(text)) { const l = D.fresh(tier.filter((t) => this.has(t, o) && this.happened(t) && fits(this.s, o ?? {}, t))); if (l.length) return l; } // 換的那句也要合他現在的心情
    return [];
  }
  list(L, o) { return [...new Set(L.flatMap((t) => this.ways(t, o)))]; }
  one(text, o) { const l = this.ways(text, o); return l[Math.floor(Math.random() * l.length)] ?? null; }
  swap(o) {
    if (NEW || !o?.text || o.group || (o.key && (this.v.manifest[o.key] || /^sc_/.test(o.key)))) return o; // sc_：對手戲，整段錄好才會排進來
    o.key = undefined; if (this.s.director.odd?.(o.text)) { const x = TWIN[o.text] ?? this.one2('妹妹啊～幫阿嬤刷一下本子，看這個月老人年金進來了沒？', o); if (this.s.director.odd(x)) return null; o.text = x; if (!o.flow && !TWIN[o.text]) return null; }
    const was = o.text, again = o.flow && SAME.has(was) && this.s.director.heard.has(was); // 一定要講的開場白，今天別人講過了：換一句
    const t = again ? this.one2(was, o) : this.one(was, o); if (t === was) return this.#fix(o);
    this.log.push([was, t]); if (!t) { const x = o.flow && stead(this.s, o); if (!x) return null; o.text = x; return this.#fix(o); }
    o.text = t; return this.#fix(o);
  }
  one2(text, o) { if (!SAME.has(text)) return text; for (const tier of SAME.get(text)) { const l = this.s.director.fresh(tier.filter((t) => this.has(t, o) && this.happened(t) && fits(this.s, o, t))); if (l.length) return l[Math.floor(Math.random() * l.length)]; } return text; }
  #fix(o) { if (!this.v.keyForText(o.text, o)) { const k = this.key(o.text, o); if (typeof k === 'string') o.key = k; } return o; } // 錄在群組裡的：直接指那個檔
}
