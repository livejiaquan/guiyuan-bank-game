// 誰能開口：所有台詞（voice.say）都先到這裡排隊，同一時間只有一個人出聲音。
//   A 正在跟你互動的客人、警察、襄理叫你、叫號廣播：會蓋過 B 和 C，彼此之間排隊
//   B 針對你剛做的事的反應：等空檔，超過 4 秒就不講了
//   C 閒聊：A 講完 3 秒內不准插，而且要安靜一陣子才輪得到
// 做法參考 Valve 的 response system（條件挑句、講過不重複）和一般 bark 系統（優先順序、冷卻、逾時放棄）。
// 一句話講到哪裡，看錄音真的播到哪裡（voice.pos），不看遊戲時間：影格掉了、慢動作、網路慢都不會歪。
// 測試快轉（main.js 的 advance）沒有真的時間，就照遊戲時間算；快轉過的那一句會一直照遊戲時間（o.loose）。
import { speakable } from '../audio/voice-id.js';
import { firstWords, firstSaid } from '../game/first-words.js';
import { gate, spoke, frame } from '../game/mood.js';
const COOL = { peipei: 45, guard: 18, boss: 20, crowd: 5 }; // 同一種人兩句之間至少隔幾秒（A 級和回應你的不受限）
export const LATE = 0.35; // 音檔要抓一下：對話框和動作最多等這麼久
const WAIT = 1.5, GIVE = 12; // 音檔還沒到：最多等 1.5 秒才先出字；再等到 12 秒真的沒有就放棄。到了一律從頭播，字重新對時
const TTL = { A: 10, B: 4, C: 2.5 }, C_GAP = 14;
const ROLES = [[/珮珮/, 'peipei'], [/襄理/, 'boss'], [/阿龍/, 'guard'], [/警員|員警/, 'police'], [/叫號/, 'call'], [/廣播|^你/, 'you']];
const ACTS = /^(throw|hurt|mic|gate|wp_|reject|obj_|alarm|shove|knockdown|poke|absurd)/; // 事件簿裡「你剛做的事」
const GROUP_MOOD = [[/slam|leave_angry/, 'furious'], [/angry|rusher|_hit|stamped|money/, 'angry'], [/polite|thanks|snack/, 'polite'], [/sad|urgent/, 'plead'], [/nag|patrol/, 'complain']];
const FACE_MOOD = { furious: 'furious', angry: 'angry', smug: 'smug', sad: 'plead', crying: 'plead', shocked: 'scared', happy: 'cheerful', forced_smile: 'polite', polite: 'polite', nervous: 'neutral', bored: 'complain' };
export const roleOf = (name = '') => ROLES.find(([re]) => re.test(name))?.[1] ?? 'crowd';

// 玩家的選擇：sub 頭頂＋下方／只用下方；swear 開／消音；calm 減少鏡頭晃動（沒選過就看系統設定）
export const PREF = { sub: 'head', swear: 'on' };
try { Object.assign(PREF, JSON.parse(localStorage.getItem('guiyuan.talk') || '{}')); } catch { /* 沒存過 */ }
export function setPref(k, v) { PREF[k] = v; try { localStorage.setItem('guiyuan.talk', JSON.stringify(PREF)); } catch { /* 無痕模式 */ } }

// 上一班講過的句子：第二班開頭要不一樣。重新整理也記得
const KEEP = 'guiyuan.lines';
let live = null, last = new Set();
try { last = new Set(JSON.parse(localStorage.getItem(KEEP) || '[]')); } catch { /* 不能存就算了 */ }
const save = () => { try { localStorage.setItem(KEEP, JSON.stringify([...last].slice(-400))); } catch { /* 同上 */ } };
globalThis.addEventListener?.('pagehide', () => { if (live?.size > 20) { last = live; save(); } });

const CALLS = /^(少年仔|妹妹(?=啊|你|，我的|，那台))/;
export class Director {
  constructor(shift) {
    this.s = shift; this.v = shift.voice; this.v.stop(); shift.hud.subtitleOff(); this.v.director = this; // 上一班還沒講完的：聲音和字幕一起停
    this.pack = null; // 對話框、髒話、消音（index.js）
    shift.ledger.on((e) => { if (ACTS.test(e.kind)) this.acted = this.now; });
    this.reset();
  }

  reset() {
    if (this.cur) this.#end(true);
    this.q = []; this.hold = null; this.now = 0; this.seq = 0; this.end = -9; this.lastA = -9; this.nextC = 0; this.acted = -99;
    if (live?.size) { last = live; save(); }
    this.you = null; this.heard = live = new Set(); this.cool = {}; this.reeling = new Map(); // 被打到站不穩的人 → 幾秒以後才講得出話
    this.stats = { said: 0, cut: 0, repeat: 0, expired: { A: 0, B: 0, C: 0 }, lost: [] };
    this.pack?.clear();
  }

  // 還沒講過的（of：從一筆裡拿出那句話）。上一班講過的先不用
  fresh(list, of = (x) => x) { const a = list.filter((x) => !this.heard.has(of(x)) && !this.odd(of(x))), b = a.filter((x) => !last.has(of(x))); return b.length ? b : a; }
  // 長輩怎麼叫你：這一班先聽到「少年仔」就都是少年仔，不會下一句又變妹妹
  odd(text) { const m = CALLS.exec(text ?? ''); return !!m && !!this.you && this.you !== m[1]; }
  stale(text) { return last.has(text); }

  get pref() { return PREF; }
  get busy() { return !!this.cur; }

  add(o) {
    const s = this.s, role = o.role = roleOf(o.name), c = s.svc?.arrived ? s.svc.customer : null;
    o.cust = !!c && o.person === c.person;
    if (/^call2_/.test(o.key ?? '')) o.tier = 'B'; // 2 號叫號：燈和叮咚都有了，擠不進去就不唸
    o.tier ??= o.cust || role === 'police' || role === 'call' || role === 'you' || (s.phase !== 'shift' && role !== 'crowd') || (role === 'boss' && o.interrupt !== false) ? 'A'
      : o.interrupt === false && this.now - this.acted > 8 ? 'C' : 'B';
    o.must = !!o.flow || o.tier === 'A' && (role === 'police' || role === 'boss' || role === 'call'); // 流程和重大事件：不能被擠掉
    o.state = 'wait'; o.wait = 0; o.seq = this.seq++;
    if (s.police?.chasing && (role === 'call' || role === 'boss' && !o.chase)) { o.state = 'dropped'; return o; } // 追捕中：不叫號，襄理不講業績
    if (s.react?.mayhem?.weapons?.after?.fear.mutes(o) === 'drop') { o.state = 'dropped'; return o; } // 剛開過槍，他還抱著頭：不講平常的話（mayhem/fear.js）
    if (s.pace?.hush(o)) { o.state = 'dropped'; return o; } // 有大事在演：閒聊先收聲
    if (s.audio?.hush && !o.scene && !o.cust && role === 'crowd' && this.now - this.acted > 8) { o.state = 'dropped'; return o; } // 感人的段落（habits.js）：大廳連吵架的都先閉嘴。你剛動手的那幾秒例外
    if (!firstWords(s, o) || !gate(s, o)) { o.state = 'dropped'; return o; } // 剛翻臉的人：第一句要對得上他在氣什麼；跟現在的心情相反的不講（mood.js）
    const dup = o.first && this.q.find((x) => x.first === o.first && x.person === o.person);
    if (dup) { o.state = 'dropped'; if (o.cut && !dup.cut) { dup.hurry = true; this.#pump(); } return o; } // 已經在排隊就不要重排；這次比較急（又被丟一下）就讓排著的那句先講
    if (o.first) o.must = o.tier === 'A';
    if (!o.key && o.group && !(o = this.#fresh(o))) return null;
    if (role !== 'call' && role !== 'police' && !o.flow && o.text && this.heard.has(o.text) && !o.spice) { this.stats.repeat++; o.state = 'dropped'; return o; }
    if (o.person && this.q.some((x) => x.person === o.person && (x.cut || x.hurry))) o.hurry = true; // 換掉的那句本來可以插嘴：新的這句也可以，不然又要等別人唸完
    if (o.person) this.q = this.q.filter((x) => x.person !== o.person || x.tier < o.tier || x.flow || role === 'police' || this.#drop(x)); // 同一個人改口：只講最新的
    this.q.push(o);
    this.#pump();
    if (o.state === 'wait') this.v.prefetch([o.key ?? this.v.keyForText(o.text, o)]); // 排隊的時候先抓
    return o;
  }

  // 群組台詞：挑一句今天還沒講過的；都講過了就不講
  #fresh(o) {
    const n = this.v.count(o.group), at = Math.floor(Math.random() * n);
    for (const again of [false, true]) for (let i = 0; i < n; i++) { // 上一班講過的先不用，沒別的才拿出來
      const p = this.v.pickKey(o.group, o.speaker, o.index ?? (at + i) % n);
      if (p && !this.heard.has(p.text) && (again || !last.has(p.text))) { o.key = p.key; o.text = p.text; return o; }
    }
    if (o.spice) return o;
    this.stats.repeat++; o.state = 'dropped';
    return null;
  }

  // 話還在排隊、人已經不在場景裡或倒了（倒下的人不在 crowd.list，要看收屍那邊的名單）；cut 是倒下那一刻的最後一句
  #gone(o) {
    const p = o.person;
    return o.gone?.() || (p?.group && !p.group.parent) || (p && !o.cut && !!this.s.react?.mayhem?.weapons?.after?.corpses.some((c) => c.p === p));
  }

  // 被打到踉蹌、倒地（mayhem/bodies.js 呼叫）：講到一半的話斷掉，站穩了才開得了口。流程和警察的話等一下重講
  hurt(person, sec) {
    this.reeling.set(person, this.now + Math.min(3, sec));
    const o = this.cur;
    if (o?.person !== person) return;
    this.stats.cut++; this.#end(true);
    if ((o.flow && !o.again) || o.role === 'police') { o.again = true; o.state = 'wait'; o.wait = 0; this.q.push(o); } // 只重講一次：一直被噴的人不會一直從頭講他要辦什麼
  }

  // 對手戲（src/scene-play/）把場子接過去：其他人先不講，戲演完再輪到他們
  take(h) {
    this.hold = h;
    if (this.cur && !h.allows(this.cur)) { this.stats.cut++; this.#end(true); }
    this.q = this.q.filter((o) => h.allows(o) || (o.must && o.person !== h.p) || this.#drop(o));
  }
  give(h) { if (this.hold === h) { this.hold = null; this.nextC = Math.max(this.nextC, this.now + 6); } } // 演完先安靜一下
  // 話講到一半被插嘴、或整段收掉
  cutOff(o) {
    if (this.cur === o) { this.stats.cut++; this.#end(true); }
    this.q = this.q.filter((x) => x !== o || this.#drop(x));
  }

  #drop(o) { o.state = 'dropped'; return false; }
  #fear(o) { return !!this.s.react?.mayhem?.weapons?.after?.fear.mutes(o); }

  #can(o) {
    const { cur, now } = this;
    if (this.#gone(o) || (this.hold && !this.hold.allows(o))) return false;
    if (this.#fear(o)) return false;
    if (!o.cut && o.person && now < (this.reeling.get(o.person) ?? 0)) return false;
    if (o.flow && !o.scene && o.person?.huff && now - o.person.huff.t < 8) return false; // 剛被你惹到：先回你這一句，再講他要辦什麼
    if (o.tier === 'A' && cur && cur.tier !== 'A' && !o.cut && cur.left < 1.5) return false; // 快講完了，讓他講完
    if (o.tier === 'A') return !cur || cur.tier !== 'A' || ((o.cut || o.hurry) && (cur.person === o.person || now - cur.t0 > 0.8)) || (o.must && !cur.must && o.wait > 2.5);
    if (cur || this.s.react?.mayhem.catches?.tense) return false; // 對丟的時候大家都屏住氣
    if (!o.hit && !o.force && now < (this.cool[o.role] ?? 0)) return false;
    if (o.tier === 'B') return now - this.end >= 0.5;
    return now - this.lastA >= 3 && now - this.end >= 2.5 && now >= this.nextC;
  }

  #pump() {
    if (!this.q.length) return;
    this.q.sort((a, b) => (a.tier < b.tier ? -1 : a.tier > b.tier ? 1 : (b.must || b.hit ? 1 : 0) - (a.must || a.hit ? 1 : 0) || a.seq - b.seq));
    const i = this.q.findIndex((o) => this.#can(o));
    if (i >= 0) this.#start(this.q.splice(i, 1)[0]);
  }

  #start(o) {
    if (!firstWords(this.s, o) || !gate(this.s, o)) return void (o.state = 'dropped'); // 排隊的時候心情可能又變了
    if (this.cur) { this.stats.cut++; this.#end(true); }
    if (o.spice) this.pack?.spice(o, this.heard);
    if (!o.text && !o.key) { o.state = 'dropped'; return; }
    if (o.role !== 'call' && o.role !== 'police' && !o.flow && this.heard.has(o.text)) { this.stats.repeat++; o.state = 'dropped'; return; }
    if (o.role !== 'call') this.heard.add(o.text); this.you ??= CALLS.exec(o.text ?? '')?.[1] ?? null;
    Object.assign(o, { sounding: false, over: false, loose: false, acted: false, lead: 0, hang: 0, stall: 0, pos: -1 }); // pos -1：還沒開口，一個字都不露
    o.state = 'said'; o.t0 = this.now; o.mood ??= this.#mood(o); o.mood = frame(o); spoke(this.s, o); firstSaid(o);
    const p = o.person;
    if (p) o.at = p.getHeadPosition?.(this.s.tmp.clone());
    // 「……」：只出對話框和動作，不佔住說話的位置（對手戲的停頓照舊等它）
    if (!o.key && !o.flow && !speakable(o.text)) { o.acted = true; this.v.subtitle?.(o.name, o.text, 1.6, o); p?.speak?.({ mood: o.mood, seconds: 1.6, text: o.text, target: o.target ?? this.s.camera.position, first: o.act }); return; }
    this.cur = o; this.stats.said++;
    this.pack?.censor(o, this.v);
    // 音檔要抓一下才有聲音：真的出聲那一刻重新算長度，框、動作、聲音才會一起結束
    o.started = () => { o.sounding = true; if (this.cur !== o) return; o.left = o.seconds; o.pos = -1; this.pack?.started(o); this.#act(o); o.told?.(o.text); }; // told：真的講出口的是哪一句（事件簿引用的話照這句寫）
    o.left = o.seconds = this.v.play(o);
    if (o.sounding) this.#act(o);
    if (o.tier === 'C') this.nextC = this.now + o.seconds + C_GAP;
    if (COOL[o.role]) this.cool[o.role] = this.now + COOL[o.role];
  }

  // 身體開始演。跟聲音一起開始；音檔 LATE 秒還沒來就先演
  #act(o) {
    if (o.acted || !o.seconds) return;
    o.acted = true;
    o.person?.speak?.({ mood: o.mood, seconds: o.seconds, text: o.display ?? o.text, target: o.target ?? this.s.camera.position, first: o.act });
  }

  // 這句可以上字了：出聲了，或等不到了
  open(o) { return this.cur !== o || (o.loose || this.v.step == null ? o.sounding || this.now - o.t0 >= LATE : o.sounding ? o.pos + (o.early ?? 0) >= (o.lead ?? 0) : o.hang > WAIT); }

  // 這句還剩多久
  #clock(c, dt) {
    const real = this.v.step; if (real == null) c.loose = true;
    c.early = Math.max(0.03, Math.min(0.1, (real ?? 0) * 0.7));
    if (c.loose) c.left -= dt;
    else {
      const at = this.v.pos(c);
      if (at != null) {
        c.stall = at > c.pos ? 0 : c.stall + real; if (c.stall > 2) c.loose = true; // 聲音卡死了：不要整場戲跟著停
        c.left = Math.max(0.001, c.seconds - at);
      } else if (c.over) c.left = 0;
      else if (c.sounding) { c.left -= real; if (this.v.reading(c)) c.left = Math.max(0.01, c.left); } // 瀏覽器代唸：唸完才收
      else if ((c.hang += real) > WAIT) { c.left -= real; if (c.left <= 0 && c.hang < GIVE) c.left = 0.01; }
    }
    c.pos = c.loose || c.sounding || c.hang > WAIT ? c.seconds - c.left : -1;
    if (!c.acted && (c.loose ? this.now - c.t0 > LATE : c.hang > WAIT)) this.#act(c);
  }

  #end(cut) {
    const o = this.cur; this.cur = null;
    this.end = this.now; if (o.tier === 'A') this.lastA = this.now;
    if (cut) { this.v.stop(); this.pack?.cut(o); } else this.v.late(); // 講完了音檔才抓到：不要再播
    o.person?.hush?.();
  }

  #mood(o) {
    const t = o.text ?? '';
    if (/^（小聲|^（裝沒/.test(t)) return 'whisper';
    if (o.group) for (const [re, m] of GROUP_MOOD) if (re.test(o.group)) return m;
    if (o.role === 'police' || o.role === 'call' || o.role === 'you') return 'neutral';
    const f = FACE_MOOD[o.person?._expression];
    if (/！[！？]?$/.test(t) && (f === 'furious' || f === 'angry')) return f;
    return f ?? (o.role === 'peipei' || o.role === 'boss' ? 'complain' : 'neutral');
  }

  tick(dt) {
    this.now += dt;
    const c = this.cur;
    if (c) { this.#clock(c, dt); if (c.left <= 0) this.#end(false); else if (c.person?.group && !c.person.group.parent) { this.stats.cut++; this.#end(true); } } // 講到一半人已經走出大門：聲音跟著停，不要只剩聲音
    if (this.q.length) {
      this.q = this.q.filter((o) => {
        if (this.#gone(o)) return this.#drop(o);
        if (this.hold && o.must && !this.hold.allows(o)) return true; // 重要的話留到戲演完
        if (this.#fear(o)) return o.flow ? true : this.#drop(o); // 嚇到了：要答的話等他緩過來再答
        if ((o.wait += dt) <= (o.must ? 20 : o.cust ? 16 : o.ttl ? Math.min(o.ttl, TTL[o.tier]) : TTL[o.tier])) return true;
        this.stats.expired[o.tier]++; if (o.tier === 'A') this.stats.lost.push(`${o.flow ? '【流程】' : ''}${o.name}：${o.text}`);
        return this.#drop(o);
      });
      this.#pump();
    }
    this.pack?.tick(dt);
  }
}
