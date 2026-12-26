// 奧客的怒氣：只升不降，四級，用身體演。畫面上沒有血條，看他人在哪、在做什麼就知道。
//   1 嘴（敲桌、看錶、錄影）→ 2 拍桌、掃桌面、往你這邊摔 → 3 闖（衝側門、翻櫃檯、躺地上、叫人圍）→ 4 動手（推、揪領帶、打、丟、砸螢幕）
// 你在幫他辦事的時候先忍著，不辦就繼續往上。要他走只有：真的打倒、阿龍架走、警察、襄理送贈品（他贏）、你夠狠把他嚇跑。
// 參考：RDR2 的對峙一步一步升級；GTA 路人被打會還手、打了就跑；Left 4 Dead 的總管（同時衝進來的人數有上限、打到你之後留空檔）。
// 弱勢（長輩、移工、被騙的人）不會進來這裡，走原本的反應。
// 跟警察的交界：警察優先。
//   有人在追你（警車到了、還沒進門）→ 不再有新的人衝進來；已經在追你的繼續
//   員警進了門、在問你話、正在銬你 → 動手的立刻放手，退開兩步看戲錄影（mode: watch）；打了就跑的直接跑；躺地上的繼續躺
//   警察的事結束 → 看戲的說一句就走，不會接著打你。襄理送贈品送到一半也不算數，他沒贏
// 一次一件大事：同一時間只有一位在大聲鬧（star），字條、選項、鏡頭講的都是他。其他人排隊：瞪你、叉手、錄影，輪到才上。
//   你直接丟、罵的那個不用排：跟著衝進來，但打你、罵你照樣一次一個（Left 4 Dead 的特感也是輪流上）
// 窗口站位（front.js）：正中間只給正在辦的，鬧事的站左右，最多兩位，其他的在紅龍外
import { Habits } from './habits.js';
import * as THREE from 'three';
import { huff } from './first-words.js';
import { feel } from './mood.js';
import { Acts, beside, INSIDE, way } from './rage-acts.js';
import { RAGE, STAFF_SAY } from './rage-lines.js';
import { TalkDown } from './talkdown.js';
import { SOFTEN } from './talk-lines.js';
import { bizOf } from './events.js';
import { faceTo } from './stage.js';
import { Front } from './front.js';

const V = (x, z) => new THREE.Vector3(x, 0, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (L) => L[Math.floor(Math.random() * L.length)];
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const MAX_IN = 3;       // 櫃檯裡同時最多幾位，其他的在外面叫囂
const MERCY = 4.5;      // 打到你一次之後，全部的人至少隔幾秒才會再打到
const STUN = 1.2;       // 一次最多站不穩幾秒
const RIOT = { gap: 9, max: 6 }; // 你在大廳亂丟的時候，跟著發作的人：隔幾秒一位、一班最多幾位
const ITCH = { wait: [50, 95], gap: 85, max: 3 }; // 本來就在生氣的人，坐著等也會自己發作：等幾秒開始坐不住、兩個之間隔幾秒、一班最多幾個
const FED_UP = [26, 38]; // 闖進來鬧幾秒沒人處理，阿龍或襄理就會出面
const FAIR = 3;         // 你沒先惹他的人，同一位最多真的打到你 1～2 下；這一班已經挨了這麼多下，之後每位最多 1 下
const HELP = [2.5, 4.5]; // 你真的挨打了：阿龍幾秒後就動身過來拉人
const ENOUGH = { bomb: 8 }, QUIT = 6; // 衝進來之後被你丟中幾下就自己退出去（大的東西一下算兩下）
const WILD = 20; // 鬧完這麼多秒內按警鈴都算按對了
const TOO_LONG = 65;    // 再怎樣也不會鬧超過這麼久
const STAY = 15;        // 輪到他之後，站在外面叫囂、錄影最多幾秒（遊戲時間不到 3 分鐘），就要有個了斷。排隊等著鬧的時間不算
const QUEUE = 90;       // 保險：排隊排到這麼久還輪不到，才算了
// 每種人鬧到哪裡：[衝進來, 留在外面叫囂錄影告狀]，剩下的撂一句話就走。留在外面叫囂的，再被你丟一次（跟罵、廣播唸一樣，第二次）就衝進來；只敢撂話的要第三次
const ODDS = { bomb: [0.82, 0.06], sly: [0.57, 0.27], victim: [0.67, 0.16], leader: [0.71, 0.12], flop: [0.78, 0.05], runner: [0.6, 0.06] };
const DOOR = V(0.4, -12.3), GUARD_HOME = V(3.3, -12.7);
// 個性。bomb 一上來就爆、sly 陰的、victim 裝可憐、leader 吆喝大家、flop 賴著躺、runner 打了就跑
const CALM = new Set(['sneak', 'won', 'scared', 'beaten', 'victim']); // 不是用罵的
const TYPES = ['bomb', 'sly', 'victim', 'leader', 'flop', 'runner'];
const BY_ARCH = { // 每種人比較像哪一種（數字是份量）
  uncle: [5, 0, 1, 2, 2, 1], auntie: [2, 1, 3, 3, 2, 0], student: [2, 3, 1, 1, 0, 4], office: [2, 4, 1, 1, 0, 1],
  rich: [3, 2, 1, 2, 1, 0], delivery: [3, 0, 0, 1, 1, 5], accountant: [2, 4, 1, 2, 0, 0], rusher: [3, 0, 0, 0, 1, 4],
};
const draw = (w) => { let r = Math.random() * w.reduce((a, b) => a + b, 0); return TYPES[w.findIndex((x) => (r -= x) < 0)] ?? 'bomb'; };

const HIT_SND = { wood: 'o_wood_1', plastic: 'o_plastic_1', click: 'o_click', soft: 'o_soft' }; // 被道具打到的聲音
export class Rage {
  constructor(react) {
    this.r = react; this.s = react.s;
    this.talk = new TalkDown(this); this.front = new Front(this); this.star = null;
    this.list = []; this.later = []; this.cd = 0; this.time = 0; this.back = 0; this.gate = [];
    this.stats = { held: 0, hits: 0, top: {}, end: {} }; // 測試看的
    this.off = /[?&]rage=off/.test(location.search); // 測別的東西時關掉
    this.only = null; // 測試、拍片用：指定個性
  }
  clear() { this.talk.end(); this.front.clear(); this.star = null; this.selfR = this.wild = null; document.body.classList.remove('raging', 'can-call'); this.wasHot = false; this.turn = null; this.due = 0; this.itched = 0; this.itchCd = 30; this.cried = 0; this.criedAt = -99; this.soft = 0; this.rioted = 0; this.riotAt = 0; this.shooed = false; this.sore = this.ran = 0; for (const r of this.list) { r.acts.stop(); r.c.rage = null; } this.list.length = 0; this.later.length = 0; this.#fixScreen(); }

  // 換班：砸壞的螢幕換新、他搶在手上的東西收掉（分行整場只有一間，不收會留到下一班）
  dispose() { this.#fixScreen(); for (const r of this.list) { r.loot?.mesh.removeFromParent(); r.loot = null; } this.clear(); }

  // ---------- 誰會被惹毛 ----------
  can(c) {
    const e = c?.event;
    return !this.off && !!e && (!e.kind || c.turned) /* 日常的好人不會，除非看不下去你欺負人（daily.js） */ && !c.dead && !c.staff && !c.abOwner && !c.kin && !c.flattened && c !== this.s.rusher && !this.r.isFragileCust(c) && !/leaving/.test(c.state) && this.s.crowd.list.includes(c);
  }
  #name(c) { return this.r.nameOf(c); }
  #start(c, lvl = 1) {
    const type = this.only ?? draw(BY_ARCH[c.event.arch] ?? BY_ARCH.uncle);
    const r = c.rage = { c, p: c.person, type, lvl: 0, did: 0, next: 1.2, t: 0, warT: 0, hits: 0, downs: 0, landed: 0, acts: new Acts(this.s), mode: 'stew', limit: rnd(...FED_UP) };
    { const [a, b] = ODDS[type], x = Math.random(); r.cap = this.only || lvl > 2 || x < a ? 'war' : x < a + b ? 'out' : 'bluff'; }
    this.list.push(r); feel(this.s, c.person, 'rage'); this.#to(r, lvl);
    return r;
  }
  #to(r, lvl) {
    if (lvl <= r.lvl) return;
    if (lvl >= 3 && r.cap !== 'war') { // 不是每個人都敢衝進來
      if (r.cap === 'bluff') return this.#exit(r, 'bluff');
      r.lvl = 2; if (r.mode !== 'out') { r.mode = 'out'; r.outT = 0; r.next = 0.6; } return;
    }
    r.lvl = Math.min(4, lvl); r.did = 0; r.next = Math.min(r.next, 0.6); r.p.setExpression(r.lvl > 1 ? 'furious' : 'angry');
  }

  // 惹到他（被唸、被退件、被晾著、開場就被兇）
  // mild：只是一句話不中聽，嘴上唸、拍拍桌就好，不會為了這個衝進來
  // prov：是你先惹他的（罵、廣播唸、拿東西指著他）。不受「自己衝進來一班最多一位」限制，再惹一次一定往上一級
  // by：他被怎樣了，第一句要講得出來（first-words.js）
  add(c, n = 1, { mild = false, prov = false, by } = {}) {
    if (!this.can(c) || c.calmed) return false; // 你剛剛講到他坐回去了：沒有再丟他就不會又來一次
    huff(this.s, c, by);
    if (mild && !c.rage) { const r = this.#start(c, 1); r.next = 3.2; r.prov = prov; if (r.cap === 'war' && !this.only) r.cap = 'out'; return true; }
    if (!c.rage) { const r = this.#start(c, n > 1 ? 2 : 1); r.next = 3.2; r.prov = prov; return true; }
    if (prov) { const r = c.rage; r.fair = false; if (r.mode === 'exit') return true; if (r.prov && r.cap === 'out') { r.cap = 'war'; if (r.mode === 'out') r.mode = 'stew'; } r.prov = true; }
    c.rage.next = Math.min(c.rage.next, 0.8); if (n > 1 || prov || Math.random() < 0.5) this.#to(c.rage, c.rage.lvl + 1);
    return true;
  }
  // 被你丟到、蓋到。回傳 true 表示這裡接手，不用再走原本的反應表
  hit(c, { hard = false, by = 'throw' } = {}) {
    if (!this.can(c)) return false;
    c.calmed = false; huff(this.s, c, by);
    let r = c.rage; const first = !r;
    r ??= this.#start(c, hard ? 2 : 1); r.hits++; r.hitT = this.time;
    if (r.mode === 'exit') return true;
    if (r.mode === 'listen') { r.mode = 'stew'; r.next = 0.3; } // 都要講和了你又丟他
    if (r.mode === 'warn') { this.talk.end(); r.mode = 'stew'; r.prov = true; r.fair = false; r.next = 0.3; } // 他還在撂話你就丟他：不用談了
    if ((r.mode === 'war' || r.in) && !r.climb && !r.jump && (r.took = (r.took ?? 0) + (hard ? 2 : 1)) >= (ENOUGH[r.type] ?? QUIT)) { this.#exit(r, 'beaten'); return true; } // 丟夠多下，他一定會退
    if (r.hits >= (r.cap === 'out' ? 2 : 3) && r.cap !== 'war') { r.cap = 'war'; if (r.mode === 'out') r.mode = 'stew'; }
    if (r.mode === 'war' && !r.climb && !r.jump) this.#daze(r);
    if (r.loot) this.#dropLoot(r);
    if (first && hard) this.r.later(0.6, () => { if (c.rage === r && c.person.huff) this.#yell(r, 'up'); }); // 一開始就這麼重：馬上叫出來，不要等到拍桌
    if (first && !hard) { r.next = 3.4; return false; } // 第一下先照每種人自己的反應，然後開始算帳
    // 夠狠才嚇得跑：連打好幾下
    if (r.lvl >= 3 && r.hits >= 6 && Math.random() < (r.type === 'bomb' ? 0.08 : 0.18) + (r.hits - 6) * 0.05) { this.#exit(r, 'scared'); return true; }
    this.#to(r, r.lvl + (hard ? 2 : 1)); r.next = r.mode === 'stew' ? 1.1 : Math.min(r.next, 0.7);
    if (!this.r.notice && Math.random() < 0.6) this.r.later(0.6, () => { if (c.rage === r) this.#yell(r, 'up', { spice: Math.min(3, 1 + r.hits), hit: true }); });
    return true;
  }
  shout(c) { const r = c.rage; if (r) this.#yell(r, 'up', { spice: Math.min(3, 1 + r.hits), hit: true }); return !!r; } // 連續被丟（moments.js）
  // 你還手：手上那一下斷掉，揪著你的也放開，停一下才能再來
  #daze(r) {
    const s = this.s;
    if (r.swing) { if (r.swing.kind === 'grab') { s.player.stunT = 0; s.player.free?.(); } r.swing = null; r.acts.stop(); }
    this.ran = 6; r.daze = 1.2; r.c.path = []; r.close = 0; this.cd = Math.max(this.cd, 1.8); if (this.turn === r) this.turn = null;
  }
  // 對手戲談崩（outcome 開頭 war_）：馬上動手
  // rude：對手戲裡你打過他、嗆過他（play.js）。沒有的話他照樣衝進來，只是算他自己爆的，不算你先惹他
  war(c, name, { rude = true } = {}) { if (!c.rage && !this.can(c)) return void this.s.crowd.leave(c, { angry: true }); if (name) c.label ??= name; const r = c.rage ?? this.#start(c, 3); r.cap = 'war'; r.fair = !rude && !(r.prov && !r.fair); r.prov = r.warned = true; if (/flop|victim|sly/.test(r.type)) r.type = 'bomb'; /* 談崩就是要動手，不躺地上、不偷拍 */ this.#to(r, 3); this.#loose(r); r.next = 0.3; r.staged = this.time; if (this.law) r.limit = 9; /* 行裡剛好有員警：他照衝，沒幾秒就被架走 */ }
  // 撂話走人（outcome 開頭 back_、被趕出去不甘心的）：過幾分鐘帶人回來，快打烊了就改成在門口等
  promise(c, name = this.#name(c)) {
    const keep = { prov: !!(c.rage && !c.rage.self && c.rage.hits > 0), arch: c.event?.arch ?? 'uncle', look: c.event?.look, who: name, voice: c.voice === 'm' ? 'm_mad' : 'f_mad' };
    if (this.back < 2 && this.s.minutes < 15 * 60 + 18) { this.back++; this.s.ledger.later(rnd(4, 7), () => this.#return(keep), 'rage_back'); } else this.gate.push(keep);
  }

  // ---------- 每格 ----------
  tick(dt) {
    const s = this.s; if (dt <= 0) return;
    (this.habits ??= new Habits(s)).tick(dt);
    this.time += dt; this.cd -= dt; this.#watchWild();
    if (this.talk.r && (this.talk.r.mode !== 'warn' || !this.list.includes(this.talk.r) || s.sceneplay?.on || s.police?.chasing || s.police?.holding)) this.talk.end(); // 有更大的事插進來：不談了
    if (s.player.stunT > 0) this.stats.held += dt; else if (s.player.moving) this.ran = 4;
    this.ran = (this.ran ?? 0) - dt; this.sore = Math.max(0, (this.sore ?? 0) - dt * 0.03);
    if (this.crack && (this.crack.t -= dt) <= 0) this.#fixScreen();
    if (s.phase === 'audit' && this.gate.length) this.#atGate();
    this.#mood(dt); if (this.shooed && !this.law) this.shooed = false;
    this.#itch(dt);
    this.front.tick(dt); this.#cast();
    if (!this.list.length) return;
    for (const r of [...this.list]) { try { this.#one(r, dt); } catch (e) { console.error(e); this.#drop(r); if (s.crowd.list.includes(r.c)) s.crowd.leave(r.c, { angry: true }); } }
  }
  // 現在輪到誰大聲：在櫃檯裡動手的 > 正在撂話的 > 你剛丟、剛罵的 > 本來就在鬧的 > 等最久的。站在外面錄影的最後
  #cast() {
    { const o = this.star; if (o?.mode === 'exit' && ((o.exitT ?? 9) < 3.5 || (o.exitT < 9 && this.s.director?.cur?.person === o.p)) && this.list.includes(o) && !this.list.some((r) => r !== o && /war|warn|listen/.test(r.mode))) return; } // 他正被架走、撂最後一句：講完才輪到下一位
    const L = this.list.filter((r) => !/exit|watch/.test(r.mode) && !r.c.dead && !(r.calm > 0 && r.lvl < 3) && !/called|entering/.test(r.c.state)), was = L.includes(this.star) ? this.star : null, P = this.s.player.pos;
    const war = L.filter((r) => r.mode === 'war' || r.jump || r.climb), by = (A, f) => A.sort((a, b) => f(a) - f(b))[0], hot = (r) => this.time - (r.hitT ?? -99) < 5;
    let star = war.length ? (war.includes(this.turn) ? this.turn : war.includes(was) ? was : by(war, (r) => flat(r.c.pos, P)))
      : L.find((r) => /warn|listen/.test(r.mode)) ?? by(L.filter(hot), (r) => -r.hitT) ?? (was && was.mode !== 'out' ? was : null) ?? by(L.filter((r) => r.mode === 'stew'), (r) => -r.lvl * 1000 - r.t) ?? was ?? L[0] ?? null;
    if (star !== this.star) { this.star = star; if (star) star.idle = 0; }
  }
  // 還沒輪到：不出聲、不拍桌，站著瞪你、錄影。坐著的先坐著生悶氣，不要站起來佔位子
  #queue(r, dt) {
    const { c, p } = r; if (r.lvl >= 3) r.warT -= dt; // 排隊的時間不算他鬧的
    if (c.state === 'visitor' && !c.path.length && (r.loiter = (r.loiter ?? 0) + dt) > QUEUE) { if (!r.settled) this.stats.gaveUp = (this.stats.gaveUp ?? 0) + 1; return this.#settle(r); }
    if (c.path.length || (r.idle = (r.idle ?? 0) - dt) > 0) return; r.idle = rnd(4, 7);
    p.setExpression('angry'); p.setAction(c.sit > 0.5 ? 'sit_arms_crossed' : pick(c.state === 'visitor' ? ['film', 'arms_crossed', 'hands_hips', 'check_watch'] : ['arms_crossed', 'check_watch', 'hands_hips']));
    if (c.state !== 'at_window' && Math.random() < 0.3 && this.star?.mode !== 'war') this.r.say(p, this.#name(c), pick(RAGE.stew), { speaker: c.voice, interrupt: false, tier: 'C', mood: 'whisper' }); // 小聲唸
  }
  // 賴太久了，要有個了斷：阿龍請走，或自己罵完走
  #settle(r) {
    const c = r.c;
    if (r.settled) { if (this.time - r.settled > 14) this.#exit(r, 'tired'); return; } // 阿龍半路被別的事叫走
    r.settled = this.time;
    if (r.mode === 'out' && !this.s.bossAway) { // 站了這麼久沒人理他：告狀。不是一站出來就告，先給你機會跟他講
      r.p.setAction('angry_point'); const n = this.#boss('客人告狀', '不好意思，我會好好講他……', undefined, () => { if (c.rage === r && r.mode === 'out') this.#exit(r, 'grudge'); });
      this.s.ledger.complaint('當場向襄理告狀，全程錄影', { who: this.#name(c), via: '當場' }); if (n) return;
    }
    const g = this.s.guard, free = !this.r.guardBusy && !g.dead && !this.r.mayhem.bodies?.busy?.(g) && !this.law && !this.s.police?.chasing;
    if (free && Math.random() < 0.5) return this.#guard(r);
    this.#exit(r, r.did > 1 ? 'grudge' : 'tired');
  }
  // 你主動開口（按 E／點他）：賴著的一定有得講。講好聽的他就算了，嗆他他就衝進來，什麼都不講就回去繼續瞪你
  speak(c) {
    const r = c?.rage; if (!r || /exit|listen/.test(r.mode) || this.talk.r) return !!r;
    if (r.mode === 'war' || r.climb || r.jump || r.swing || r.c.pos.z > INSIDE) { this.#yell(r, 'face', { hit: true }); return true; }
    if (r.deaf && r.mode === 'stew') { this.#yell(r, 'stew', { hit: true }); return true; } // 剛剛叫住他又不講話：這次不停下來等你了
    this.r.greet?.pause?.(); const was = r.mode; r.acts.stop(); if (!this.talk.start(r)) { this.#yell(r, 'stew', { hit: true }); return true; }
    Object.assign(r, { asked: was, mode: 'warn', warnT: 0, poseT: 0, talking: true, settled: 0, outT: Math.min(r.outT ?? 0, STAY - 5) }); c.path = []; // 講完他還是會走，不會因為你一直找他講話就賴一整天
     this.star = r;
    c.face(Math.atan2(this.s.player.pos.x - c.pos.x, this.s.player.pos.z - c.pos.z)); r.p.setAction('hands_hips'); r.p.setExpression('angry'); return true;
  }
  // 你把大廳鬧起來了：本來就一肚子火的人跟著發作。要你先亂丟才會有，好好辦業務遇不到
  #riot() {
    const s = this.s, P = s.pace; if (!P || !(P.now < P.riotUntil) || this.time < (this.riotAt ?? 0) || (this.rioted ?? 0) >= RIOT.max || s.sceneplay?.on || s.police?.chasing || this.list.filter((r) => r.mode !== 'exit').length >= 3) return;
    const c = s.crowd.list.find((x) => x.state === 'waiting' && !x.event?.kind && !x.path.length && !x.rage && !/眼眶|快哭/.test(x.event?.emo ?? '') && x.event?.cat !== '關懷提問與阻詐' && this.can(x)); if (!c || !this.add(c, 2)) return;
    this.rioted = (this.rioted ?? 0) + 1; this.riotAt = this.time + RIOT.gap; s.ledger.log('rage_riot', `大廳被你鬧起來，${this.#name(c)} 也不排了，過來找你`, { who: this.#name(c) });
  }
  // 大廳裡等到自己火大的：不用你惹他。對手戲、喘息的時候不來，一次一個
  #itch(dt) {
    const s = this.s; this.itchCd = (this.itchCd ?? 30) - dt; if ((this.itchT = (this.itchT ?? 0) - dt) > 0) return; this.itchT = 1;
    if (s.phase !== 'shift') return;
    this.#riot();
    for (const c of s.crowd.list) if (c.state === 'waiting' && !c.event?.kind && /聲音越來越大|理直氣壯|一臉不耐煩/.test(c.event?.emo ?? '')) { c.itch ??= rnd(...ITCH.wait); c.itch -= 1; }
    if (this.itchCd > 0 || (this.itched ?? 0) >= ITCH.max || this.busy || s.sceneplay?.on || s.police?.chasing || s.pace?.resting || !(s.pace?.room(24) ?? true) || !(s.pace?.spare(40) ?? true)) return;
    const c = s.crowd.list.find((x) => x.itch <= 0 && x.state === 'waiting' && !x.path.length && !x.rage && this.can(x)); if (!c || !this.add(c, 2, { by: 'idle' })) return;
    this.itched = (this.itched ?? 0) + 1; this.itchCd = ITCH.gap; s.ledger.log('rage_itch', `${this.#name(c)} 等到自己火大，在大廳開始大小聲`, { who: this.#name(c) });
  }
  // 有人衝進來了：叫號那排鍵收起來，同事不聊天了，改成對現場講話
  get hot() { return this.list.some((r) => r.lvl >= 3 && r.mode === 'war'); }
  #mood(dt) {
    const s = this.s, hot = this.hot; document.body.classList.toggle('can-call', hot && s.isTouch && s.phase === 'shift' && !s.police?.job?.right && !s.police?.chasing && !s.sceneplay?.on); // 「叫警察」那顆：叫了、警察在追你就收起來
    if (hot !== this.wasHot) {
      this.wasHot = hot; document.body.classList.toggle('raging', hot);
      const D = s.director, o = D?.cur; if (hot) { if (o && o.tier !== 'A' && /coworker|guard|boss/.test(o.role)) D.cutOff(o); D?.q.filter((x) => s.pace?.hush(x)).forEach((x) => D.cutOff(x)); }
      this.staffT = 1.4; this.staffN = 0;
    }
    if (!hot || s.sceneplay?.on || (this.staffT -= dt) > 0) return;
    this.staffT = rnd(8, 13);
    let who = this.staffN++ % 3 === 2 ? (s.bossAway ? 'coworker' : 'boss') : this.staffN % 3 === 2 && !this.r.guardBusy ? 'guard' : 'coworker';
    if (who === 'coworker' && (this.cried ?? 0) >= 2) { who = !this.r.guardBusy ? 'guard' : 'boss'; if (who === 'boss' && s.bossAway) return; } // 珮珮姐一班最多喊兩次，再來換別人喊
    if (who === 'coworker') { this.cried = (this.cried ?? 0) + 1; this.criedAt = this.time; }
    const p = { coworker: s.coworker, boss: s.boss, guard: s.guard }[who]; if (!p) return;
    this.r.say(p, { coworker: '珮珮姐', boss: '襄理', guard: '警衛阿龍' }[who], pick(STAFF_SAY[who + '_far']), { interrupt: false, tier: 'A', mood: 'scared' });
  }
  // 按警鈴算不算按對（police.js）：現在或 20 秒內有人在櫃檯裡、在打你、追你、往你這邊丟東西。回傳那個人，沒有就 null
  #watchWild() {
    const r = this.list.find((o) => o.mode === 'war' || o.mode === 'warn' || o.swing || o.jump || o.climb || (o.lvl >= 2 && /throw_at_you|sweep/.test(o.acts.cur?.name ?? '') && !o.acts.cur.over)), q = r ? null : this.r.mayhem.catches?.acts?.find((x) => x.c && !x.c.staff && this.can(x.c));
    if (r || q) this.wild = { c: (r ?? q).c, name: this.#name((r ?? q).c), t: this.time, in: !!r?.in || !!(this.wild?.c === (r ?? q).c && this.wild.in) };
  }
  get trouble() { const w = this.wild; return w && this.time - w.t < WILD ? w : null; }
  // 員警把鬧事的帶出去：一起衝進來的也一起走
  take(c) { for (const r of [...this.list]) if (r.mode !== 'exit' && (r.c === c || r.lvl >= 3)) this.#exit(r, r.c === c ? 'taken' : 'police'); this.wild = null; }
  // 給同事出手用（珮珮姐拿資料夾敲他之類，peipei.js）：need 是正在打你的那位，aid 讓他停手、愣幾秒。回傳有沒有成功
  get need() { const r = this.list.find((o) => o.mode === 'war' && o.landed > 0 && o.close && this.time - (o.landT ?? -99) < 8); return r?.c ?? null; }
  aid(c, sec = 2.4) { const r = c?.rage; if (!r || r.mode !== 'war' || r.climb || r.jump) return false; this.#daze(r); r.daze = sec; r.p.setExpression('shocked'); return true; }
  get busy() { return this.time < (this.due ?? 0) || this.list.some((r) => r.lvl >= 2 && r.mode !== 'exit'); } // due：帶人回來算帳的正在走進來
  // 上面那條提示和手機的自動轉頭：有人在追你的時候，看的是他，不是叫號鈕
  goal() {
    const s = this.s, r = this.star; if (!r || r.down || r.c.dead || this.time - (r.hold ?? -9) < 1.5 /* 在旁邊等，窗口的事比較大 */ || !s.crowd.list.includes(r.c) || !(r.mode === 'warn' || (r.lvl >= 3 && !/out|exit|listen/.test(r.mode) && r.c.state === 'visitor'))) return null;
    const how = s.isTouch ? (r.mode === 'war' && document.body.classList.contains('can-call') ? '按「丟」或「叫警察」' : '按紅色「丟」') : '按 F 丟他，或按警鈴'; // 第一秒就寫怎麼辦
    const n = this.#name(r.c), he = /^[A-Z]\d+$/.test(n) ? `${n} ` : n.length <= 4 ? n : '他'; // 同時好幾個人在吵：寫清楚是哪一位
    const text = r.asked && r.mode === 'warn' ? '跟他講點什麼' : r.mode === 'warn' ? (this.talk.on ? `${he}要衝進來了！勸他，或${s.isTouch ? how : '按 F 丟他'}` : `${he}要衝進來了！${how}`) : r.mode === 'war' && r.type === 'sly' ? `${he}溜進來了！${how}` : r.climb ? `${he}要翻過來了！${how}` : r.c.pos.z > INSIDE ? `${he}衝進來了！${how}` : r.acts.cur?.name === 'lie_down' && !r.acts.cur.over ? (s.isTouch ? '他躺在地上不走，點他講兩句' : '他躺在地上不走，按 E 講兩句') : `${he}要衝進來了！${how}`;
    // 人不在畫面裡：寫清楚他在哪一邊；只是在大廳大聲、你又沒在看他，就不掛（已經衝過來的一直掛著：這時候叫號那排鍵是收起來的，不能換成「按叫號」）
    const side = this.#side(r); if (side && !/warn|war/.test(r.mode) && r.c.pos.z < INSIDE && !r.climb && !r.jump && this.time - (r.seenT ?? this.time) > 2) return null; if (!side) r.seenT = this.time; else r.seenT ??= this.time;
    return { goal: side ? text.replace('！', `，在你${side}！`) : text, icon: r.asked ? '💬' : '😡', kind: r.asked ? 'wait' : 'alert', mark: null, tgt: { pos: s.player.pos, look: this.#look(r) } };
  }
  // 便利貼正寫著「按丟他」：你沒有自己在瞄別人的話，這一下丟的就是他，不會飛到坐在正中間、正在辦事的那位頭上（shift.js 的 #throw）
  foe() { const r = this.star; return this.goal()?.kind === 'alert' ? { person: r.p, at: this.#look(r).clone(), off: !!this.#side(r) } : null; }
  // 他不在你的畫面裡：在你左邊、右邊還是後面
  #side(r) {
    const P = this.s.player, dx = r.c.pos.x - P.pos.x, dz = r.c.pos.z - P.pos.z, f = -Math.sin(P.yaw) * dx - Math.cos(P.yaw) * dz, e = Math.cos(P.yaw) * dx - Math.sin(P.yaw) * dz, cam = this.s.camera; // f 前面、e 右邊
    if (f > 0 && Math.abs(e) / f < Math.tan(cam.fov * Math.PI / 360) * cam.aspect + 0.12) return '';
    return f < 0 && Math.abs(e) < -f ? '後面' : e < 0 ? '左邊' : '右邊';
  }
  #look(r) { const v = r.p.getHeadPosition(this.eye ??= new THREE.Vector3()); if (r.jump) v.y = Math.min(v.y, 1.6); return v; } // 從頭上跳過來的時候不要跟著仰頭看天花板
  get inside() { return this.list.filter((r) => r.in).length; }

  // 警察在場上管事：追你的員警進了門、正在問你話、正在處理客人（巡簽站在門口也算，沒有人敢在他面前動手）
  // 警察在場他就會放手退開。例外：對手戲談崩的那一位，而且員警只是來巡簽、正要走。
  // 他不能衝到你面前站兩秒，看到制服就自己走掉：照樣動手，你可以還手，沒幾秒阿龍就把他架走
  #cowed(r) { const P = this.s.police, j = P?.job; return this.law && !(r.staged !== undefined && this.time - r.staged < 45 && !P.chasing && !P.holding && !P.chase?.on && (!j || j.type === 'patrol' || j.leaving)); }
  get law() { const P = this.s.police, ch = P?.chase; return !!P && (ch?.on ? !!(ch.inside || ch.act) : P.holding || (P.present && !P.job?.leaving)); }
  // 放手、退開、看戲
  #yield(r) {
    const { c, p } = r, s = this.s, P = s.player;
    if (r.swing || this.turn === r) { P.stunT = 0; P.free?.(); }
    if (this.turn === r) this.turn = null;
    const floor = r.jump || r.climb; r.swing = r.jump = null; r.climb = false; r.daze = 0; r.acts.stop();
    if (floor) { p.group.position.y = 0; if (c.pos.z > -0.75 && c.pos.z < 0.95) c.pos.z = c.pos.z > 0.3 ? 0.95 : -0.75; }
    if (c.state !== 'visitor') this.#loose(r);
    c.path = []; c.onArrive = null; r.in = false; r.mode = 'watch'; r.watchT = 0; r.stepT = 0; r.clear = 0; if (r.loot) this.#dropLoot(r);
    if (this.law && !this.shooed && c.pos.z > INSIDE) { this.shooed = true; s.police.shoo?.(c); }
    if (r.type === 'runner') { this.#yell(r, 'run'); return this.#exit(r, 'hitrun', true); }
    p.setExpression(r.type === 'sly' ? 'smug' : 'shocked');
  }
  #watching(r, dt) {
    const { c, p } = r, s = this.s, P = s.player.pos, act = s.police?.chase?.act; r.watchT += dt; r.acts.tick(dt);
    if (act?.rival === c) return; // 被挑去路邊嗆你的那位，由 chase-fx.js 帶
    if (!this.law && !s.police?.chasing && !s.sceneplay?.on) { if ((r.clear += dt) > 1.2) this.#exit(r, 'police'); return; }
    r.clear = 0; if (r.watchT > 110) return this.#exit(r, 'police');
    if (c.path.length) return;
    const d = flat(c.pos, P), inn = c.pos.z > INSIDE;
    if (d < 1.9 && (r.stepT -= dt) <= 0 && (P.z > INSIDE) === inn) { // 讓出位置：往旁邊退，牆邊就換另一邊
      r.stepT = 1; const side = Math.sign(c.pos.x - P.x) || 1, x = Math.abs(P.x + side * 2.3) < 8 ? P.x + side * 2.3 : P.x - side * 2.3;
      c.goTo(way(s, c.pos, V(x, inn ? Math.min(3, Math.max(1.6, c.pos.z)) : Math.min(-1.6, c.pos.z))), () => {}, { run: true }); return;
    }
    c.face(Math.atan2(P.x - c.pos.x, P.z - c.pos.z));
    if (!r.shot) { r.shot = true; p.setAction('film'); p.setExpression('smug'); if (!act) this.#yell(r, 'film'); }
  }

  #one(r, dt) {
    const { c, p } = r, s = this.s, m = this.r.mayhem;
    if (c.dead || !s.crowd.list.includes(c) || /leaving/.test(c.state)) return this.#drop(r, c.dead ? 'dead' : null);
    r.t += dt; if (r.lvl >= 3 && !(r.mode !== 'exit' && (s.sceneplay?.on || s.police?.holding))) r.warT += dt; // 對手戲、警察問話的時候他只是站著等，不算他鬧的
    if (r.loot) { p.getHandPosition(r.loot.mesh.position, 1); r.loot.mesh.position.y += 0.06; }
    if (r.mode === 'exit') return this.#leaving(r, dt);
    if (m.bodies?.busy?.(p)) { // 被打到踉蹌、倒下：爬起來再說
      if (m.bodies.isDown(p) && !r.down) { r.down = true; r.downs++; p.gear?.drop?.(); r.acts.stop(); c.path = []; r.jump = null; if (p.group.position.y > 0) p.group.position.y = 0; r.swing = null; }
      r.chaseT = 0; return;
    }
    if (r.down) {
      r.down = false;
      if (r.downs >= 3) return this.#exit(r, 'beaten');
      this.#to(r, r.lvl + 1); r.next = 0.5; this.#yell(r, 'up', { spice: 3 });
      if (r.lvl >= 3) this.#loose(r);
    }
    if (s.phase === 'closing' || s.phase === 'audit') return this.#exit(r, 'closed');
    r.acts.tick(dt);
    if (r.mode === 'watch') return this.#watching(r, dt);
    if (r.lvl >= 3 && r.mode !== 'out' && r.acts.cur?.name !== 'lie_down' && this.#cowed(r)) return this.#yield(r); // 警察優先：放手、退開
    if (s.sceneplay?.on || s.police?.holding) return; // 有人在跟你講話、警察在問你：先在旁邊瞪
    const q = m.catches?.acts?.find((x) => x.c === c); // 正在接、丟回來：那一段演完再說
    if (q) { if (r.lvl >= 3) m.catches.cut(c); else { r.next = Math.max(r.next, 0.8); return; } }
    if (r.jump) return this.#jump(r, dt);
    if (r.swing) return this.#swing(r, dt);
    if (r.mode === 'warn') return this.#warning(r, dt);
    if (r.mode === 'war') return this.#fight(r, dt);
    if (r.mode === 'out') return this.#outside(r, dt);
    if (r.mode === 'listen') return; // 站著等襄理過來跟他講
    if (r !== this.star && this.star) { // 有人正在大聲鬧
      if (!(r.prov || r.hits || r.mate || this.only) || !(this.star.mode === 'war' || this.star.lvl >= 3)) return this.#queue(r, dt);
      if (r.lvl === 2 && (r.next -= dt) <= 0) this.#to(r, 3); // 你惹的：不在旁邊拍桌，直接跟著衝
      if (r.lvl < 3 || r.mode !== 'stew') return this.#queue(r, dt);
    }
    if (r.warT > TOO_LONG) return this.#exit(r, 'tired');
    if (r.warT > r.limit && (r.told || r.wept)) return this.#ending(r); // 躺著不走的也要有人來處理。還沒衝過、還沒躺下的先不收：輪到他至少讓他鬧一次
    if (r.acts.busy && !r.acts.cur.hold) return;
    // 你正在幫他辦：先忍著
    const svc = s.svc;
    if (svc?.customer === c) {
      if (svc.stepIndex !== r.step) { r.step = svc.stepIndex; if (r.t > 1) r.calm = 6; }
      if (s.holding) r.calm = Math.max(r.calm ?? 0, 2);
      if (r.calm > 0 && r.lvl < 3) { r.calm -= dt; return; }
    }
    if ((r.next -= dt) > 0) return;
    if (c.state === 'called' || c.state === 'entering') { r.next = 1; return; } // 走到了再說
    if (r.lvl === 1) return this.#mouth(r);
    if (r.lvl === 2) return this.#desk(r, dt);
    this.#storm(r);
  }

  // ---------- 1 嘴 ----------
  #mouth(r) {
    const { c, p } = r;
    if (c.sit > 0.5) { r.next = 0.8; r.lvl = 2; r.did = 0; return; } // 坐著被丟的：直接站起來找你
    p.setAction(pick(r.type === 'sly' ? ['film', 'arms_crossed'] : ['sigh', 'tap_counter', 'check_watch', 'arms_crossed', 'angry_point']));
    this.#yell(r, 'stew', { spice: Math.random() < 0.5 ? 1 : 0 });
    if (++r.did >= (r.type === 'bomb' ? 1 : 2)) this.#to(r, 2);
    r.next = rnd(2.4, 3.6);
  }

  // ---------- 2 拍桌、掃桌面、摔東西 ----------
  #desk(r) {
    const { c, p } = r, s = this.s, spot = s.branch.anchors.custSpot;
    if (r.side !== 2 && (Math.abs(c.pos.z - spot.z) > 0.5 || Math.abs(c.pos.x) > 1.5)) { // 人不在櫃檯前：插隊過去。兩邊都有人就在紅龍外面吵（side 2）
      if (r.going) { r.acts.barge(c); if (r.t - r.going > 12) { r.going = 0; this.#to(r, 3); } r.next = 0; return; }
      this.#loose(r); const to = this.front.place(c); r.going = r.t;
      c.speed = Math.max(1.3, c.speed);
      c.goTo(way(s, c.pos, to), () => { r.going = 0; r.side = to.side; c.face(Math.atan2(s.player.pos.x - c.pos.x, s.player.pos.z - c.pos.z)); p.setAction('angry_point'); r.next = 0.3; }, { run: true });
      this.#yell(r, 'stew', { spice: 1 });
      return;
    }
    if (r.type === 'sly' && r.did === 0) return this.#steal(r);
    const act = r.side > 0 ? pick(['throw_at_you', 'spit_word']) : r.did === 0 ? pick(['slam', 'sweep']) : pick(['sweep', 'throw_at_you', 'spit_word', 'slam']); // 站右邊、紅龍外面的拍不到桌子
    r.acts.start(c, p, act); this.#yell(r, 'desk', { spice: r.did ? 2 : 0 });
    s.witness('yelled', c.pos, { radius: 8, except: c });
    if (++r.did >= (r.type === 'bomb' ? 1 : 2)) this.#to(r, 3);
    r.next = rnd(1.6, 2.6);
  }
  // 陰的：笑笑地把你桌上的東西拿走
  #steal(r) {
    const { p } = r, m = this.r.mayhem, it = pick((m.breakables?.items ?? []).filter((x) => x.state === 'home' && !x.floor && x.id && /calculator|pen|folder|vouchers/.test(x.kind)));
    r.did++; r.next = 2.2; p.setAction('pick_up'); p.setExpression('smug'); this.#yell(r, 'sneak');
    if (!it) return;
    this.r.later(0.7, () => {
      const g = r.c.rage === r && !r.loot && m.take(it.id); if (!g) return;
      r.loot = g; this.s.scene.add(g.mesh); m.breakables.release(g.kind, true);
      this.s.ledger.log('rage_steal', `${this.#name(r.c)} 把你桌上的${g.name}拿走了`, { who: this.#name(r.c) });
    });
  }
  #dropLoot(r, throwIt = true) {
    const g = r.loot; if (!g) return; r.loot = null;
    if (throwIt) this.s.projectiles.throw(g.mesh, g.mesh.position.clone(), new THREE.Vector3(rnd(-1, 1), 1, rnd(-1, 1)), { kind: g.kind, speed: 2, back: true, skip: r.p }); else this.s.scene.remove(g.mesh);
  }

  // 不進來的：退到旁邊，叫囂、錄影、找襄理告狀，鬧夠了才走
  #outside(r, dt) {
    const { c, p } = r, s = this.s;
    if (c.state !== 'visitor' || !r.gone) {
      r.gone = true; this.#loose(r); const to = this.front.place(c, { out: true }); r.side = 2;
      c.goTo(way(s, c.pos, to), () => c.face(Math.atan2(s.player.pos.x - c.pos.x, s.player.pos.z - c.pos.z)));
    }
    if (c.path.length) return; if (!this.star || this.star === r) r.had = true; if (r.had) r.outT += dt; // 有人在大聲鬧、還沒輪到他：不算他賴著。輪到過了就一直算，後面再有人鬧也不會停住
    if (r.outT > STAY || r.settled) return this.star && this.star !== r && !r.settled ? this.#exit(r, 'tired') : this.#settle(r); // 別人正在大聲鬧：他自己走，不湊熱鬧
    if ((r.next -= dt) > 0) return;
    r.next = rnd(4, 6); const n = r.did++;
    if (this.star && this.star !== r) { p.setExpression('smug'); p.setAction(pick(['film', 'film', 'arms_crossed'])); return; } // 有人在大聲鬧：安靜錄影
    if (n % 4 === 0) { p.setAction('film'); this.#yell(r, 'film'); }
    else { p.setAction(pick(['angry_point', 'scold', 'arms_crossed'])); this.#yell(r, 'desk', { spice: 1 }); }
  }

  // ---------- 3 闖 ----------
  // 不再是「在排隊、在窗口」的人：號碼和座位都放掉，誰都丟得到他
  #loose(r) {
    const { c } = r, s = this.s;
    if (s.svc?.customer === c) { if (s.svc.arrived) s.hud.toast(`${this.r.nameOf(c)} 把單子收回去，不辦了`, 'bad', 4200); this.r.k.endService({ angry: true, stay: true }); } // 桌上的單子會不見：講一聲，不要讓人以為壞掉
    if (r.c.informing) { c.informing = false; if (this.r.informer?.c === c) this.r.informer = null; }
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.path = []; c.onArrive = null; c.state = 'visitor'; c.label ||= this.#name(c); c.filming = false; r.side = undefined;
    s.refreshTargets();
  }
  #storm(r) {
    const { c, p } = r, s = this.s, A = r.acts;
    if (s.police?.chasing || this.#cowed(r)) return this.#yield(r); // 警察在追你：這時候沒有人會再衝進來
    const self = !r.prov && !r.hits && !r.mate; // 你沒動手，他自己要衝的：一班最多一次，第二個起都在外面叫囂
    if (self && !this.only && this.selfR && this.selfR !== r) { r.cap = 'out'; r.lvl = 2; r.mode = 'out'; r.outT = 0; r.next = 0.6; return; }
    const M = this.r.notice?.more; // 一次一件大事：窗口在擋詐騙、演對手戲、你剛開槍打中人，先在外面瞪。你剛剛才打他的不等
    if (M && r.staged === undefined /* 對手戲談崩的那一位就是現在這件大事 */ && (M.stage || M.wait) && s.svc?.customer !== c && this.time - (r.hitT ?? -99) > 6) { r.next = 1; r.hold = this.time; if (this.r.mayhem.bodies?.busy?.(p) || c.path.length) return; p.setAction(c.sit > 0.5 ? 'sit_arms_crossed' : 'arms_crossed'); return; }
    if (self) { r.self = true; this.selfR = r; if (!r.warned && !this.only) return this.#warn(r); }
    if (c.state !== 'visitor') this.#loose(r);
    if (r.type === 'victim' && !r.wept) { r.wept = true; p.setExpression('crying'); this.#yell(r, 'victim'); this.#lie(r); r.next = 5; if (Math.random() < 0.6) this.r.later(1.5, () => this.#boss('客人躺在地上')); return; }
    if (r.type === 'flop' && !r.wept) { r.wept = true; this.#yell(r, 'flop'); this.#lie(r); r.next = rnd(8, 12); return; }
    if (r.wept && r.hits < 4 && (r.type === 'flop' || (r.type === 'victim' && (r.stay ??= Math.random() < 0.55)))) { // 賴著的就是賴著，不會動手
      if (r.acts.cur?.name !== 'lie_down' || r.acts.cur.over) this.#lie(r); this.#yell(r, r.type === 'flop' ? 'flop' : 'victim'); r.next = rnd(6, 9); return;
    }
    if (r.type === 'leader' && !r.wept) { r.wept = true; this.#yell(r, 'crowd'); A.start(c, p, 'call_crowd'); r.next = 3.4; this.r.later(3, () => this.#mob(r)); return; }
    if (r.type === 'sly' && !r.wept) { r.wept = true; if (Math.random() < 0.5 && this.#boss('客人告狀', '不好意思，他是新人，我會處理……')) { p.setExpression('smug'); p.setAction('film'); r.next = 7; return; } }
    // 櫃檯裡已經有三個人了：在外面叫囂，等位子
    if (this.inside >= MAX_IN && c.pos.z < INSIDE && s.player.pos.z > INSIDE) { A.start(c, p, pick(['throw_at_you', 'slam', 'spit_word'])); this.#yell(r, 'desk', { spice: 2 }); r.next = rnd(2.5, 4); return; }
    if (s.isTouch) s.player.guide(3); r.mode = 'war'; r.in = true; if (!r.told) { r.told = true; s.ledger.log('rage_3', `${this.#name(c)} 越過了紅龍，決定親自進櫃檯處理`, { who: this.#name(c), type: r.type }); } r.chaseT = 0; r.next = 0; r.lost = 0; r.said = 0;
    c.keep ??= c.speed; c.speed = r.type === 'sly' ? 1.15 : 1.32; // 跑起來約 2.5～2.9，比你快走一點點
    // 正對著你、櫃檯前沒東西擋：直接翻過去
    const P = s.player.pos, near = Math.abs(c.pos.x) < 1 && c.pos.z > -1.9 && c.pos.z < 0 && Math.abs(P.x) < 1.2 && P.z > INSIDE;
    if (near && (r.vault ?? (r.type !== 'sly' && Math.random() < 0.55))) { this.#yell(r, 'vault'); A.start(c, p, 'climb', { x: Math.min(0.42, Math.max(-0.42, c.pos.x)) }); r.climb = true; return; } // 站旁邊的往中間爬，不穿過隔板
    A.stop(); if (p.barrier) { p._wall = p.barrier; p.barrier = null; }
    this.#yell(r, r.type === 'sly' ? 'sneak' : 'storm');
  }
  #lie(r) { r.acts.start(r.c, r.p, 'lie_down', { to: r.c.pos.z < INSIDE ? this.front.lie(r.c) : null }); }
  // 一起進來：旁邊本來就不爽的人
  #mob(r) {
    if (!r.c.rage || r.mode === 'exit') return;
    const near = this.s.crowd.list.filter((o) => o !== r.c && !o.rage && o.state === 'waiting' && this.can(o)).sort((a, b) => a.pos.distanceTo(r.c.pos) - b.pos.distanceTo(r.c.pos)).slice(0, 2);
    r.acts.pals = r.acts.pals.filter((o) => !near.includes(o));
    near.forEach((o, i) => this.r.later(i * 0.9, () => { if (o.rage || !this.can(o)) return; const n = this.#start(o, 3); n.type = 'bomb'; n.mate = r; n.vault = false; n.next = 0.4; n.follower = true; }));
  }
  // 從櫃檯上跳進來
  #jump(r, dt) {
    const { c, p } = r, j = r.jump, g = p.group.position; j.t += dt;
    const k = Math.min(1, j.t / 0.5); g.z = j.z + (1.12 - j.z) * k; g.y = Math.max(0, j.y * (1 - k * k) + 0.25 * Math.sin(k * Math.PI));
    if (k < 1) return;
    r.jump = null; g.y = 0; r.acts.cur = null; p.setAction('idle'); r.chaseT = 0;
    this.r.mayhem.sound?.one?.('跳進櫃檯', 'thud_body', g, { volume: 1, force: true }); this.s.player.shake?.(0.25, 0.04);
    const P = this.s.player; if (flat(P.pos, c.pos) < 1.1) { P.knock?.({ x: 0, z: 1 }, 5.5, 0.4); this.s.eyes?.glance(c.person); }
    this.#yell(r, 'face');
  }

  // ---------- 4 追、動手 ----------
  #fight(r, dt) {
    const { c, p } = r, s = this.s, P = s.player.pos, d = flat(c.pos, P);
    if (r.climb) { // 蹲在櫃檯上瞪你一下，再跳進來
      if (r.acts.cur?.set && r.acts.cur.t > 1.5) { r.climb = false; p.setAction('rage_vault'); r.jump = { t: 0, z: c.pos.z, y: p.group.position.y }; }
      return;
    }
    if (P.z > INSIDE && c.pos.z < INSIDE && this.inside > MAX_IN) { r.mode = 'stew'; r.in = false; r.close = 0; c.path = []; c.onArrive = null; if (this.turn === r) this.turn = null; r.next = 0.6; return; } // 你從大廳跑回櫃檯：裡面滿了，他留在外面等位子（#storm）
    if (r.warT > TOO_LONG) return this.#exit(r, 'tired');
    if (r.warT > r.limit) return this.#ending(r);
    r.next -= dt; r.chaseT -= dt; r.hush = (r.hush ?? 0) - dt;
    if (r.daze > 0) { r.daze -= dt; return; }
    const goal = this.#spot(r), rad = r.rad; // 已經站到你面前的多留一點餘裕：剛輪到的人從 1.28 公尺往前擠，不能馬上又算「沒到位」，不然兩個人每格互換，誰都不動手
    if (d > rad + (r.close ? 0.65 : 0.3) || (P.z > INSIDE) !== (c.pos.z > INSIDE)) {
      r.close = 0; if (c.path.length) { r.acts.barge(c); r.p.setExpression('furious'); }
      if (r.chaseT <= 0) {
        // 追不到：先換一條路，再不行就在原地丟東西，最後放棄
        const moved = flat(c.pos, r.was ?? c.pos); r.was = c.pos.clone(); r.chaseT = 0.45;
        r.lost = moved < 0.12 ? r.lost + 1 : Math.max(0, r.lost - 0.5);
        if (r.lost > 3 && r.lost < 5) goal.set(P.x + rnd(-0.8, 0.8), 0, P.z + rnd(-0.6, 0.6));
        if (r.lost > 12) return this.#ending(r);
        if (r.lost >= 5 && d < 6 && r.next <= 0) { r.next = 2.6; r.swing = { kind: 'throw', t: 0 }; c.path = []; return; }
        if (!c.path.length || flat(goal, r.goal ?? P) > 0.35) { r.goal = goal; const v = c.v; c.goTo(way(s, c.pos, goal), () => { c.face(Math.atan2(P.x - c.pos.x, P.z - c.pos.z)); }, { run: r.type !== 'sly' || d > 4 }); c.v = v; }
        if (d > 2 && s.player.moving && r.hush <= 0) { r.hush = rnd(5, 8); this.#yell(r, 'chase', { spice: 2 }); }
      }
      if (d < 4.5 && d > 2 && r.next <= 0 && Math.random() < dt * 0.25 && (P.z > INSIDE) === (c.pos.z > INSIDE)) { c.path = []; r.swing = { kind: 'throw', t: 0 }; r.next = 3; } // 邊追邊丟
      return;
    }
    // 到你面前：站到自己那個方位，慢慢挪，不跟別人疊在一起
    if (c.path.length) c.path = [];
    { const gap = flat(goal, c.pos); if (gap > 0.03) { const k = Math.min(1, dt * 1.3 / gap); this.#place(c, c.pos.x + (goal.x - c.pos.x) * k, c.pos.z + (goal.z - c.pos.z) * k); } }
    for (const o of this.list) { if (o === r || !o.close || o.mode !== 'war') continue; const g = flat(o.c.pos, c.pos); if (g < 0.72) { const k = (0.72 - g) / 2 / (g || 1), x = (c.pos.x - o.c.pos.x || 0.1) * k, z = (c.pos.z - o.c.pos.z) * k; this.#place(c, c.pos.x + x, c.pos.z + z); this.#place(o.c, o.c.pos.x - x, o.c.pos.z - z); } }
    c.face(Math.atan2(P.x - c.pos.x, P.z - c.pos.z)); r.lost = 0;
    if (!r.close) { r.close = this.time; if (s.isTouch && !s.player.moving) s.player.guide(1.6); if (r.type !== 'sly' || r.hits > 2) this.#to(r, 4); if (r.next < 0.9) r.next = r.landed ? 0.7 : 1.5; p.setAction(pick(['angry_point', 'scold', 'angry_point'])); if (r.hush <= 0) { r.hush = 3; this.#yell(r, 'face', { spice: r.landed ? 2 : 0 }); } }
    if (this.ran > 0 && this.sore > 1.1 && this.cd < 1) this.cd = 1; // 你有在躲、有還手，而且已經挨過幾下：先只追著罵
    // 輪流：輪到的往前擠一步再動手，其他的退半步罵
    if (!this.turn || !this.turn.close || this.turn.mode !== 'war') this.turn = this.list.filter((o) => o.close && o.mode === 'war').sort((x, y) => (x.turnAt ?? 0) - (y.turnAt ?? 0))[0];
    if (this.turn !== r || r.next > 0 || this.list.some((o) => o !== r && o.swing)) return;
    if (this.#spent(r)) { if (d < 2) this.#rant(r); return; }
    if (this.cd > 0 || d > 1.2) return;
    if (r.type === 'sly' && r.hits < 3) { // 陰的不動手：手機貼到你臉上，笑著走
      r.turnAt = this.time; this.turn = null; r.next = 4.2; if ((r.filmed = (r.filmed ?? 0) + 1) > 3) return this.#exit(r, 'grudge');
      p.setAction('film'); p.setExpression('smug'); this.#yell(r, 'film'); return;
    }
    const mon = s.branch.anchors.monitor?.mesh?.getWorldPosition(new THREE.Vector3());
    const kind = !this.crack && mon && r.landed && flat(mon, c.pos) < 1.5 && Math.random() < 0.6 ? 'screen' : pick(r.type === 'sly' ? ['shove', 'shove', 'strike'] : this.#gear(p) ? ['strike', 'strike', 'strike', 'shove'] : ['shove', 'grab', 'strike', 'shove', 'grab']);
    r.swing = { kind: this.force ?? kind, t: 0 }; r.next = rnd(2.4, 3.6); r.turnAt = this.time;
  }
  // 是你先惹他的：丟過他、嗆過他、廣播唸他、拿東西指著他。跟著他衝進來的朋友也算
  #due(r) { return r.hits > 0 || (!!r.prov && !r.fair) || (!!r.mate && this.#due(r.mate)); }
  // 你沒先惹他，他也已經打過你了：不再真的打到你
  #spent(r) { return !this.#due(r) && r.landed >= (r.max ??= (this.soft ?? 0) >= FAIR ? 1 : 1 + Math.floor(Math.random() * 2)); }
  // 不動手了，但也不走：貼著你罵、拍桌、翻你桌上的東西、把自己的單子摔在你面前，等阿龍來拉
  #rant(r) {
    const desk = r.c.pos.z > INSIDE && r.c.pos.z < 2, L = ['scold', 'slip', ...(desk ? ['slam', 'sweep'] : [])].filter((k) => k !== r.rant);
    r.rant = pick(L); r.swing = { kind: r.rant, show: true, t: 0 }; r.next = rnd(1.4, 2.6); r.turnAt = this.time;
  }
  #show(r, dt) {
    const w = r.swing, { c, p } = r, first = w.t === 0; w.t += dt;
    if (first) {
      this.stats.rant = (this.stats.rant ?? 0) + 1; p.setExpression('furious');
      if (w.kind === 'slam' || w.kind === 'sweep') { c.face(Math.PI); r.acts.start(c, p, w.kind); this.#yell(r, 'desk', { spice: 2 }); }
      else if (w.kind === 'scold') { r.acts.start(c, p, 'spit_word'); p.setAction(pick(['scold', 'angry_point'])); this.#yell(r, 'face', { spice: 2 }); } else p.setAction('windup');
    }
    if (w.kind === 'slip' && !w.done && w.t > 0.45) { // 往你腳邊摔，不是丟你
      w.done = true; const P = this.s.player.pos; p.setAction('throw_fwd'); this.#yell(r, 'face', { spice: 2 });
      for (const k of ['ticket', 'passbook']) r.acts.toss(p, k, { dir: new THREE.Vector3(P.x - c.pos.x + rnd(-0.4, 0.4), -1.6, P.z - c.pos.z + rnd(-0.4, 0.4)), speed: rnd(3, 4) });
    }
    if (w.t < 1.7) return;
    r.swing = null; if (this.turn === r) this.turn = null; p.setAction('angry_point');
  }
  #gear(p) { const g = p.gear; return g && !g.live && g.mesh.parent ? g : null; } // 對手戲裡拿在手上的道具（scene-play/stagecraft.js）；狗不算
  #place(c, x, z) { if (c.pos.z < INSIDE) z = Math.min(z, -0.75); else { z = Math.min(4.1, Math.max(0.95, z)); x = Math.min(8.2, Math.max(-8.2, x)); } c.pos.x = x; c.pos.z = z; }
  // 圍著你的方位：每個人占一個，彼此隔開；輪到動手的站近一點
  #spot(r) {
    const P = this.s.player.pos, inn = P.z > INSIDE, c = r.c.pos, rad = r.rad = this.turn === r || this.list.filter((o) => o.mode === 'war').length < 2 ? 0.95 : 1.28;
    const at = (a, q = rad) => V(P.x + Math.sin(a) * q, P.z + Math.cos(a) * q), ok = (v) => (inn ? v.z >= 0.95 && v.z <= 4.1 && Math.abs(v.x) < 8.2 : v.z < -0.75 || Math.abs(v.x) > 9);
    const used = this.list.filter((o) => o !== r && o.mode === 'war' && o.ang !== undefined && !o.climb).map((o) => at(o.ang, o.rad)), clash = (v) => used.some((u) => flat(u, v) < 0.85);
    if (r.ang !== undefined && ok(at(r.ang)) && !clash(at(r.ang))) return at(r.ang);
    const from = beside(this.s, c, rad), mine = Math.atan2(from.x - P.x, from.z - P.z), view = this.s.player.yaw + Math.PI, off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    let best = mine, low = 1e9;
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, v = at(a); if (!ok(v)) continue; const cost = off(a, mine) + off(a, view) * 0.35 + (clash(v) ? 8 : 0); if (cost < low) { low = cost; best = a; } }
    r.ang = best; return at(best);
  }
  // 一下：先舉手（看得到、躲得掉），再打到
  #swing(r, dt) {
    if (r.swing.show) return this.#show(r, dt);
    const w = r.swing, { c, p } = r, s = this.s, P = s.player, first = w.t === 0; w.t += dt;
    if (first) {
      if (w.kind === 'grab') r.acts.start(c, p, 'grab_tie'); else if (w.kind === 'throw') r.acts.start(c, p, 'throw_at_you', { kind: pick(['umbrella', 'passbook', 'coinbag', 'ticket']) });
      else p.setAction(w.kind === 'shove' ? 'rage_shove' : 'rage_strike');
      if (w.kind === 'screen') { const m = s.branch.anchors.monitor.mesh.getWorldPosition(new THREE.Vector3()); c.face(Math.atan2(m.x - c.pos.x, m.z - c.pos.z)); this.#yell(r, 'screen'); }
    }
    const at = w.kind === 'grab' ? 0.2 : w.kind === 'shove' ? 0.3 : 0.44;
    if (w.kind !== 'throw' && w.kind !== 'screen' && w.t > at - 0.2 && w.t < at + (w.kind === 'grab' ? 1 : 0.15)) { // 整個人撲上來，手才伸得到你面前
      const dx = c.pos.x - P.pos.x, dz = c.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1, want = w.kind === 'grab' ? 0.78 : 0.66;
      if (d > want && d < 1.4) { const k = Math.max(want, d - dt * 3) / d; this.#place(c, P.pos.x + dx * k, P.pos.z + dz * k); }
    }
    if (!w.done && w.t >= at) {
      w.done = true;
      if (w.kind === 'screen') this.#smash(r); else if (w.kind !== 'throw') this.#land(r, w.kind);
    }
    if (w.t < (w.kind === 'grab' ? 1.5 : w.kind === 'throw' ? 1.3 : 1.05)) return;
    r.swing = null; if (this.turn === r) this.turn = null; if (/^rage_/.test(p.action ?? '')) p.setAction('angry_point');
    if (r.type === 'runner' && r.landed) { this.#yell(r, 'run'); this.#exit(r, 'hitrun', true); } // 打了就跑
  }
  // 打你的人在畫面外：鏡頭自己轉過去看他一眼。你在走、在拖著看就不動你的鏡頭
  #showWho(r) {
    const P = this.s.player, { c } = r; if (r.mode !== 'war' || !P.enabled || P.moving || this.s.police?.chasing) return;
    const a = Math.atan2(-(c.pos.x - P.pos.x), -(c.pos.z - P.pos.z)) - P.yaw; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > (this.s.isTouch ? 0.32 : 0.6)) { P.guide?.(0.9); this.stats.look = (this.stats.look ?? 0) + 1; }
  }
  #land(r, kind) {
    const s = this.s, P = s.player, { c } = r, dx = P.pos.x - c.pos.x, dz = P.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1, snd = this.r.mayhem.sound;
    if (d > 1.4 || this.cd > 0) { snd?.one?.('揮空', 'whoosh_heavy', c.pos, { volume: 0.7 }); r.next = Math.min(r.next, 1); return; } // 躲掉了
    const due = this.#due(r); this.cd = MERCY; r.landed++; r.landT = this.time; this.stats.hits++; if (!due) this.soft = (this.soft ?? 0) + 1;
    if (r.landed >= (due ? 4 : 1) && !r.help) { r.help = true; this.r.later(rnd(...HELP), () => this.#rescue(r)); } // 真的動手了：阿龍不能只在門口看。你先惹他的，挨到第四下他才過來
    const back = kind === 'grab' ? -0.9 : kind === 'shove' ? 5 : 2.8, stun = (kind === 'grab' ? 1.1 : kind === 'shove' ? 0.7 : 0.6) * (this.ran > 0 ? 0.55 : 1); // 邊跑邊被打到的比較快站穩
    this.sore = (this.sore ?? 0) + stun;
    P.knock?.({ x: dx / d, z: dz / d }, back, Math.min(STUN, stun)); s.eyes?.glance(r.p); // 從背後動手的：帶你看一眼是誰
    // 畫面被扯過去：推＝往後仰，揪＝整個人被拉近、頭低下去，打＝往旁邊甩
    const side = Math.random() < 0.5 ? -1 : 1;
    P.yank?.(kind === 'grab' ? { pitch: -0.2, roll: 0.16 * side, x: -dx / d * 0.16, y: -0.1, z: -dz / d * 0.16, hold: 0.95 } : kind === 'shove' ? { pitch: 0.38, roll: 0.1 * side, x: dx / d * 0.1, z: dz / d * 0.1, hold: 0.08 } : { yaw: 0.5 * side, pitch: -0.2, roll: -0.3 * side, y: -0.08, hold: 0.06 });
    if (s.isTouch || r.landed === 1) this.r.later(Math.min(STUN, stun) + 0.05, () => this.#showWho(r)); // 站穩了轉過去看是誰推的
    P.shake?.(0.35, kind === 'grab' ? 0.04 : 0.09); this.r.mayhem.hitStop?.(0.07); this.#flash();
    const ear = s.camera.position;
    snd?.one?.('打到你', 'thud_body', ear, { volume: 1, rate: kind === 'grab' ? 1.15 : 0.8, force: true, prio: 3 }); snd?.one?.('打到你:手', kind === 'strike' ? 'slap' : 'hit_soft', ear, { volume: 1, rate: 0.8, force: true, prio: 3 });
    // 東西掉地上：手上有就掉手上的，沒有就掉胸前口袋的號碼牌、桌邊的存摺
    if (s.held && kind !== 'grab') this.r.k.drop?.();
    const from = ear.clone().add(new THREE.Vector3(0.12 * side, -0.3, -0.45).applyQuaternion(s.camera.quaternion));
    for (const k of ['passbook', 'ticket']) { const q = r.acts.toss(r.p, k, { at: from.clone(), dir: new THREE.Vector3(rnd(-0.7, 0.7), 0.9, rnd(-0.5, 0.5)), speed: rnd(1.6, 2.4) }); if (q) q.hit = true; } // 只是掉到地上，不會再打到人
    snd?.one?.('手上的東西掉了', 'clatter_small', P.pos, { volume: 0.9 });
    s.combo = 0;
    const what = { shove: '推了你一把', grab: '揪住你的領帶', strike: this.#gear(r.p) ? `拿${r.p.gear.name}往你頭上招呼了一下` : '往你頭上招呼了一下' }[kind];
    if (kind === 'strike' && this.#gear(r.p)) snd?.one?.('打到你:道具', HIT_SND[r.p.gear.hit] ?? 'o_plastic_1', ear, { volume: 1, force: true, prio: 3 });
    s.ledger.log('rage_hit', `${this.#name(c)} ${what}`, { who: this.#name(c), how: kind });
    s.witness('yelled', c.pos, { radius: 9, except: c });
    if (Math.random() < 0.7) this.#yell(r, 'hit', { spice: Math.random() < 0.4 ? 3 : 0 });
  }
  // 眼前一黑一下
  #flash() {
    if (this.s.player.calm?.()) return;
    const el = document.createElement('div'); el.style.cssText = 'position:fixed;inset:0;z-index:4;pointer-events:none;background:radial-gradient(ellipse at center,transparent 35%,rgba(15,8,8,.85) 100%)'; document.body.append(el);
    const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 480, easing: 'ease-out' }); a.onfinish = a.oncancel = () => el.remove();
  }
  // 你的螢幕：裂一片，過一陣子資訊室來換
  #smash(r) {
    const s = this.s, mesh = s.branch.anchors.monitor.mesh, at = mesh.getWorldPosition(new THREE.Vector3());
    this.r.mayhem.sound?.one?.('砸螢幕', 'hit_hard', at, { volume: 1, force: true }); this.r.mayhem.sparks?.(at, new THREE.Vector3(0, 1, 0.4), 12, [0xffffff, 0x9fe8ff], 2.4); s.player.shake?.(0.3, 0.05);
    s.ledger.log('rage_screen', `${this.#name(r.c)} 把你的螢幕砸了`, { who: this.#name(r.c) });
    this.r.k.monitor(['!請勿敲打螢幕', '', '資訊室分機 1234', '（分機目前無人接聽）']);
    if (this.crack) { this.crack.t = 60; return; }
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); g.strokeStyle = 'rgba(255,255,255,.92)';
    for (let i = 0; i < 15; i++) { let x = 150, y = 110, a = i / 15 * 6.28 + rnd(-0.2, 0.2); g.lineWidth = rnd(1, 3); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { a += rnd(-0.35, 0.35); x += Math.cos(a) * 34; y += Math.sin(a) * 34; g.lineTo(x, y); } g.stroke(); }
    for (const q of [14, 34, 60]) { g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i <= 12; i++) g.lineTo(150 + Math.cos(i / 12 * 6.28) * q * rnd(0.8, 1.2), 110 + Math.sin(i / 12 * 6.28) * q * rnd(0.8, 1.2)); g.stroke(); }
    const over = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    over.raycast = () => {}; over.renderOrder = 2; mesh.add(over); this.crack = { over, t: 60 };
  }
  #fixScreen() { const k = this.crack; if (!k) return; this.crack = null; k.over.removeFromParent(); k.over.material.map.dispose(); k.over.material.dispose(); }

  // ---------- 怎麼收場 ----------
  #ending(r) {
    if (r.follower && !this.list.some((o) => !o.follower && o.mode === 'war')) return this.#exit(r, 'tired');
    const g = this.s.guard, busy = this.r.guardBusy || this.r.mayhem.bodies?.busy?.(g);
    if (Math.random() < 0.3 && this.#boss('客人衝進櫃檯了', pick(STAFF_SAY.boss))) { r.limit += 60; r.gift = true; return this.r.later(4.5, () => { if (r.c.rage !== r || r.mode === 'exit') return; if (this.law || r.mode === 'watch') { r.gift = false; if (r.mode !== 'watch') this.#yield(r); return; } this.#exit(r, 'won'); }); }
    if (!busy) return this.#guard(r);
    if (r.limit > 70) return this.#exit(r, 'tired');
    r.limit += 6;
  }
  #boss(why, line, after, met) { return this.r.bossComes(why, line, after, met); } // met：他走到、講完那一句
  // 你真的挨打了：阿龍馬上過來。被打倒了就等 #ending
  #rescue(r) { const g = this.s.guard; if (r.c.rage !== r || r.mode !== 'war' || this.law || this.s.police?.chasing || this.s.police?.job?.right /* 你按了警鈴，員警在路上：交給他們，不然員警進門時人正被阿龍架著走，還說「人咧？」 */ ) return;
    if (this.r.guardBusy || this.r.mayhem.bodies?.busy?.(g)) { if (!g.dead) this.r.later(1.2, () => this.#rescue(r)); return; } // 正在扶紅龍、送別人出去：忙完就來，不能這一聲就算了
    this.stats.rescue = (this.stats.rescue ?? 0) + 1; this.#guard(r); }
  // ---------- 衝進來之前：先撂話，你有一次機會用說的 ----------
  #warn(r) {
    const { c, p } = r, s = this.s, P = s.player.pos, at = P.z > INSIDE && c.pos.z < INSIDE && c.pos.z > -2.8 && flat(c.pos, P) < 3.6; // 人在他面前才談得起來
    r.warned = true; r.mode = 'warn'; r.warnT = 0; r.poseT = 0; r.acts.stop(); c.path = []; c.face(Math.atan2(P.x - c.pos.x, P.z - c.pos.z));
    this.r.greet?.pause?.(); r.asked = null; r.talking = at && this.talk.start(r); /* 還沒選招呼的先收起來：選項和字條講的是同一個人 */ p.setExpression('furious'); p.setAction('angry_point'); s.audio.play('hit_hard', { at: { x: c.pos.x, y: 1, z: -0.3 }, volume: 0.8 }); // 一掌拍在檯面上
    this.stats.warn = (this.stats.warn ?? 0) + 1; this.r.say(p, this.#name(c), pick(['躲在裡面很厲害是不是？我進去！', '你不出來，我進去跟你講！']), { speaker: `${c.voice}_mad`, mood: 'furious', tier: 'A', force: true, cut: true });
    if (s.isTouch && at) s.player.guide(2.4);
  }
  #warning(r, dt) {
    const { c, p } = r; r.warnT += dt;
    if ((r.poseT += dt) > 1.7) { r.poseT = 0; r.pose = (r.pose ?? 0) + 1; p.setAction(['hands_hips', 'angry_point', 'scold'][r.pose % 3]); } // 叉腰瞪你、指側門、再罵
    if (r.talking && this.talk.r !== r) r.talking = false;
    const out = r.talking ? this.talk.tick(dt) : r.warnT > 2.4 ? 'silent' : null; if (!out) return;
    const asked = r.asked; r.asked = null; r.mode = 'stew'; r.next = 0; r.talking = false;
    if (asked && out === 'silent') { r.mode = asked; r.next = 2.5; if (asked === 'stew') { r.deaf = true; if (r.lvl >= 3) { r.warned = true; r.next = 0.6; } } return; } // 是你叫他的，又不講話：賴著的繼續瞪你；本來就要衝的照衝，你一直按也不會把他定在那裡
    if (asked && out === 'rude') { r.cap = 'war'; r.warned = true; this.#to(r, 3); }
    if (out === 'rude') { r.prov = true; r.fair = false; this.s.ledger.log('talk_rude', `${this.#name(c)} 說要衝進來，你還嗆他`, { who: this.#name(c) }); }
    if (out === 'nice' || out === 'boss') this.#calm(r, out, asked);
  }
  // 聽得進去了。asked：他本來只是站在旁邊鬧，是你先開口的。
  // 好好講 → 還在等號碼的坐回去等，已經站出來的自己走；請襄理 → 他站著等，襄理真的走到、賠完不是，他才走
  #calm(r, how, asked = null) {
    const { c, p } = r, s = this.s, name = this.#name(c), svc = s.svc?.customer === c ? s.svc : null, line = pick(['不好意思不好意思，我來處理……', '不好意思，我會好好講他……']), keep = svc || c.state === 'waiting';
    let told = false; const alive = () => !c.dead && s.crowd.list.includes(c), bye = (go) => { if (told || !alive()) return; told = true; this.r.say(p, name, pick([...SOFTEN[keep ? 'win' : 'off'], ...(!keep && /繳/.test(bizOf(c.event)) ? SOFTEN.pay : [])]), { speaker: c.voice, tier: 'A', force: true, cut: true }); go?.(); };
    const came = how === 'boss' && this.#boss(asked ? '客人在窗口旁邊鬧' : '客人說要衝進櫃檯', line, undefined, () => (r.mode === 'listen' ? r.heard?.() : bye()));
    if (how === 'boss' && !came && !s.bossAway) this.r.say(s.boss, '林襄理', line, { interrupt: false }); // 他走不開：至少在辦公室門口喊一聲
    this.stats.calm = (this.stats.calm ?? 0) + 1; c.calmed = true; feel(s, p, came ? 'boss' : 'sorry'); p.setAction('arms_crossed'); p.setExpression('bored');
    { const was = asked ? '在窗口旁邊鬧' : '本來要衝進櫃檯'; s.ledger.log('calm_down', came ? `${name} ${was}，你請襄理出來，他就消氣了` : `${name} ${was}，被你好好講到${keep ? '坐回去' : '自己走了'}`, { who: name, help: asked ? `把在窗口旁邊鬧的 ${name} 勸下來` : `把要衝進櫃檯的 ${name} 勸下來` }); }
    if (!came) this.r.later(0.4, () => bye()); else this.r.later(12, () => (r.mode === 'listen' ? r.heard?.() : bye())); // 你講完他一定要回一句，叫號廣播讓開；襄理半路被叫走就不等了
    if (svc) { svc.patience = Math.max(svc.patience, 0.75); svc.warned = 0; }
    if (keep) return this.#drop(r, 'calm');
    if (!came) return this.#exit(r, 'calm');
    r.mode = 'listen'; r.heard = () => bye(() => { r.heard = null; this.r.later(1.6, () => { if (r.mode === 'listen' && c.rage === r) this.#exit(r, 'calm'); }); });
  }
  // 阿龍跑進來把人架出去
  #guard(r) {
    const s = this.s, g = s.guard, st = this.r.stage; r.limit += 25; this.r.guardBusy = true; r.escort = true;
    const done = () => st.move(g, way(s, g.group.position, GUARD_HOME), 1.4, () => { g.setAction('arms_crossed'); g.group.rotation.y = -0.4; this.r.guardBusy = false; }, 'arms_crossed');
    // 跟著他走。還遠的時候照原本的路走完，他換地方才重排：每次都重排的話，剛走過的轉角又變成第一個點，會在門口來回打轉
    let to = null;
    const follow = (goal, speed, run) => {
      const at = g.group.position, side = (v) => v.z > INSIDE, near = side(at) === side(goal) && flat(at, goal) < 5;
      if (to && st.moving(g) && !near && side(to) === side(goal) && flat(to, goal) < 2) return;
      to = goal.clone(); st.move(g, way(s, at, goal), speed, null, 'talk', { run });
    };
    let n = 0;
    const chase = () => {
      if (!this.list.includes(r) || r.mode === 'exit' || s.police?.job?.right) { r.escort = false; return done(); } // 半路上你按了警鈴：讓給員警
      const at = g.group.position;
      if (flat(at, r.c.pos) < 1.3) {
        to = null; st.stop(g);
        faceTo(g, r.c.pos); g.setAction('talk'); this.r.say(g, '警衛阿龍', pick(STAFF_SAY.guard));
        this.r.later(0.9, () => { this.#exit(r, 'guard'); }); 
        const walk = () => { if (!this.s.crowd.list.includes(r.c) || r.c.pos.z < -11 || n++ > 40) return done(); follow(V(r.c.pos.x + 0.35, r.c.pos.z + 0.75), 2.2, false); this.r.later(0.6, walk); };
        return this.r.later(1.6, walk);
      }
      if (n++ > 40) { r.escort = false; return done(); }
      follow(r.c.pos, 3, true); this.r.later(0.5, chase);
    };
    chase();
  }
  // 離開：不是摸摸鼻子，要撂話、踢門
  #exit(r, how, run = false) {
    if (r.mode === 'exit') return;
    const { c, p } = r, s = this.s; if (c.state !== 'visitor') this.#loose(r);
    r.acts.stop(); r.climb = false; r.jump = null; r.swing = null; r.in = false; r.mode = 'exit'; r.how = how; r.exitT = 0; p.group.position.y = 0; c.rageEnd = how;
    this.stats.end[how] = (this.stats.end[how] ?? 0) + 1; this.stats.top[r.lvl] = (this.stats.top[r.lvl] ?? 0) + 1;
    p.setExpression({ won: 'smug', scared: 'shocked', beaten: 'dizzy' }[how] ?? 'furious');
    if (how !== 'hitrun' && how !== 'calm') this.#yell(r, { won: 'won', scared: 'scared', beaten: 'beaten', guard: 'guard', bluff: 'bluff' }[how] ?? 'leave', { spice: how === 'guard' ? 2 : 0 });
    const text = { won: '拿著贈品，像得獎一樣走了', scared: '被你嚇到用跑的出去', beaten: '一拐一拐走出去，說自己是滑倒', guard: '被警衛阿龍架了出去', taken: '被員警帶了出去', hitrun: '打了就跑，車還停在紅線', bluff: '撂了一句話，走得比誰都快', grudge: '錄了一整段影片，說晚上見', police: '看到警察，說自己只是來刷存摺的' }[how];
    if (text) s.ledger.log('rage_end', `${this.#name(c)} ${text}`, { who: this.#name(c), how });
    if (how === 'won') s.ledger.complaint('服務態度不佳，主管已致贈衛生紙', { who: this.#name(c), via: '當場' });
    if (how === 'guard' || how === 'won') for (const o of this.list) if (o !== r && o.lvl >= 3 && (o.told || o.follower || o.mate)) this.r.later(rnd(2, 7), () => { if (o.c.rage === o) this.#exit(o, 'tired'); }); // 帶頭的走了，跟班和已經衝過的也散了；還沒輪到的接著鬧
    run ||= how === 'scared' || how === 'bluff'; c.speed = how === 'beaten' ? 0.85 : run ? 1.6 : 1.45;
    if (r.follower ? false : Math.random() < { guard: 0.5, beaten: 0.45, tired: 0.4, hitrun: 0.3, closed: 1, grudge: 0.3, police: 0.25 }[how]) this.promise(c);
    c.goTo(way(s, c.pos, DOOR), () => { r.door = 0.01; }, { run });
  }
  #leaving(r, dt) {
    const { c, p } = r; r.exitT += dt;
    if (r.c.running) r.acts.barge(c);
    if (r.door) { // 到門口：踢一腳再走
      if (r.door === 0.01) { if (/won|scared|beaten/.test(r.how)) return this.#drop(r, 'leave'); c.face(Math.PI); p.setAction('rage_kick'); }
      const was = r.door; r.door += dt;
      if (was < 0.35 && r.door >= 0.35) { this.r.mayhem.sound?.one?.('踢門', 'hit_hard', c.pos, { volume: 1, rate: 0.7, force: true }); this.s.audio.play('door_chime', { at: c.pos, volume: 0.5 }); }
      if (r.door < 0.9) return;
      return this.#drop(r, 'leave');
    }
    if (r.exitT > 30 || (!c.path.length && r.exitT > 1 && !this.r.mayhem.bodies?.busy?.(p))) this.#drop(r, 'leave');
  }
  #drop(r, how = null) {
    const i = this.list.indexOf(r); if (i < 0) return; this.list.splice(i, 1);
    r.acts.stop(); r.c.rage = null; if (r.loot) this.#dropLoot(r, how === 'dead');
    if (!r.how) { r.how = how ?? 'left'; r.c.rageEnd = r.how; this.stats.end[r.how] = (this.stats.end[r.how] ?? 0) + 1; this.stats.top[r.lvl] = (this.stats.top[r.lvl] ?? 0) + 1; }
    if (how === 'leave') this.s.crowd.leave(r.c, { angry: !/beaten|calm/.test(r.how) });
  }

  // ---------- 回來算帳 ----------
  #return({ arch, look, who, voice, prov }) {
    const s = this.s; if (s.phase !== 'shift') { this.gate.push({ who, voice }); return; }
    if (s.sceneplay?.on || s.police?.holding || s.police?.chasing) return void s.ledger.later(0.5, () => this.#return({ arch, look, who, voice, prov }), 'rage_back');
    const team = [s.crowd.visitor(arch, { who, look, x: -1 }), s.crowd.visitor(pick(['uncle', 'delivery', 'student']), { who: '一起來的朋友', x: 1 })];
    this.due = this.time + 14; s.refreshTargets(); s.ledger.log('rage_back', `${who} 帶著朋友回來了`, { who });
    s.audio.play('door_chime', { at: { x: 0, y: 2.5, z: -13.8 }, volume: 0.6 });
    team.forEach((c, i) => {
      c.speed = 1.5; const spot = V(i ? 2.1 : -0.8, i ? -1.75 : -2), door = s.branch.anchors.entrance; // 進來再看窗口前面哪裡有位子
      c.goTo([V(i ? 1 : -1, -16), door, ...way(s, door, spot)], () => {
        if (c.state !== 'visitor' || c.dead || s.phase !== 'shift') return;
        c.face(0); const r = this.#start(c, 3); r.prov = prov; r.type = i ? 'leader' : 'bomb'; r.wept = true; r.follower = !!i; r.next = 1.2 + i; r.back = true; { const to = this.front.place(c); r.side = to.side; c.goTo(way(s, c.pos, to), () => { c.face(Math.atan2(s.player.pos.x - c.pos.x, s.player.pos.z - c.pos.z)); c.person.setAction('angry_point'); }); }
        if (!i) { this.#yell(r, 'back'); c.person.setAction('angry_point'); }
      }, { run: true });
    });
  }
  // 打烊了：鐵門外面有人在敲
  #atGate() {
    const s = this.s, { who, voice } = this.gate[0], at = { x: 0, y: 1.2, z: -14 }; this.gate.length = 0;
    s.ledger.log('rage_gate', `打烊後，${who} 還坐在鐵門外面等你下班`, { who });
    for (const t of [3, 3.4, 3.8, 9, 9.4]) this.r.later(t, () => s.audio.play('hit_hard', { at, volume: 0.9 }));
    this.r.later(4.4, () => s.voice.say({ name: `（鐵門外）${who}`, text: pick(RAGE.gate), speaker: voice, at, interrupt: false, tier: 'A' }));
  }

  #yell(r, key, o = {}) { if (this.star && this.star !== r && !o.hit) return; /* 有別人正在大聲：你剛丟到、剛跟他講話的那個才出聲 */ this.r.say(r.p, this.#name(r.c), pick(RAGE[key].filter((t) => this.s.spoken?.happened(t) ?? true)), { speaker: CALM.has(key) ? r.c.voice : `${r.c.voice}_mad`, mood: r.type === 'sly' && r.lvl < 4 ? 'polite' : key === 'victim' ? 'plead' : 'furious', interrupt: false, tier: r.follower ? 'B' : 'A', chance: 0.5, ...o }); }
}
