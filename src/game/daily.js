// 日常的好人在分行裡的樣子：辦到一半跟你聊一句、請你喝水、在大廳順手幫忙；你對他亂來，他先替你找理由，再來才會受傷。
// 跟 rage.js、greet.js 一起延後載入，掛在 reactions.js 底下。台詞在 daily-people.js。
// 規矩：奧客不會因為有好人在就變好，頂多被打岔幾秒；好人被你欺負，連專程來吵架的人都會看不下去。
// 參考：動物森友會的路人各做各的小事；Undertale 對你手下留情的人，第二次出手才會真的傷到他；Left 4 Dead 的喘息時間才放這些。
import * as THREE from 'three';
import { NICE, BOSS_GIFT } from './daily-people.js';
import { Help } from './peipei-help.js';
import './recorded-lines.js';
import { OBJ_NAME } from './reaction-tables.js';
import { makeDrinkCup, makeOrangeBag, makeGuavaBag, makeRiceBall } from './props.js';
import { act } from './stage.js';
import { huff } from './first-words.js';

const V = (x, z) => new THREE.Vector3(x, 0, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (L) => L[Math.floor(Math.random() * L.length)];
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const HOT = /聲音越來越大|理直氣壯|一臉不耐煩/;
const HELLO = { 開心: 'wave', 客氣: 'nice_nod', 有點緊張: 'nice_fuss' }; // 走到窗口的第一個動作
const FREE = /^(sit(_(scroll|ticket|peek|rummage|check_watch|sigh|phone|arms_crossed|nice_\w+))?|idle|phone|scroll|ticket|peek|rummage|check_watch|sigh|nice_\w+)$/;
const MAX = 4, FIRST = [34, 60], GAP = [55, 90]; // 天使一班最多幾次、第一次多久後、兩次之間隔多久

// ---------- 帶來給你的東西 ----------
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });
const part = (g, geo, m, x, y, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
function makeBottle() {
  const g = new THREE.Group();
  part(g, new THREE.CylinderGeometry(0.031, 0.033, 0.13, 14), mat(0xbfe3f2, { transparent: true, opacity: 0.55, roughness: 0.15 }), 0, 0.065);
  part(g, new THREE.CylinderGeometry(0.034, 0.034, 0.045, 14), mat(0x2f8f6b), 0, 0.075);
  part(g, new THREE.CylinderGeometry(0.014, 0.03, 0.03, 12), mat(0xbfe3f2, { transparent: true, opacity: 0.55 }), 0, 0.145);
  part(g, new THREE.CylinderGeometry(0.014, 0.014, 0.018, 12), mat(0xf4f4ee), 0, 0.168);
  return g;
}
function makeOrange() {
  const g = new THREE.Group(); part(g, new THREE.SphereGeometry(0.036, 18, 14), mat(0xf28a1c, { roughness: 0.62 }), 0, 0.034).scale.y = 0.9;
  part(g, new THREE.CylinderGeometry(0.004, 0.006, 0.008, 6), mat(0x5b7a34), 0, 0.068); const l = part(g, new THREE.SphereGeometry(0.014, 8, 6), mat(0x4c8a3a), 0.013, 0.069); l.scale.set(1, 0.16, 0.5); l.rotation.z = 0.3; return g;
}
function makeOranges() { const g = new THREE.Group(); for (const [x, z, r] of [[-0.04, 0, 0], [0.042, 0.014, 1.7]]) { const o = makeOrange(); o.position.set(x, 0, z); o.rotation.y = r; g.add(o); } return g; } // 常客阿嬤放在櫃檯上的兩顆
function makeFriedBag() {
  const g = new THREE.Group(), paper = mat(0xe8d3a8, { roughness: 0.9 });
  part(g, new THREE.CylinderGeometry(0.05, 0.038, 0.12, 4, 1, true), Object.assign(paper, { side: THREE.DoubleSide }), 0, 0.06).rotation.y = 0.6;
  part(g, new THREE.BoxGeometry(0.05, 0.004, 0.05), paper, 0, 0.004);
  for (const [x, y, z, r] of [[-0.018, 0.112, 0.01, 0.02], [0.016, 0.118, -0.008, 0.022], [0.002, 0.122, 0.018, 0.018], [0.004, 0.108, -0.02, 0.02]]) part(g, new THREE.IcosahedronGeometry(r, 0), mat(0xb9742c, { roughness: 0.95 }), x, y, z);
  part(g, new THREE.CylinderGeometry(0.003, 0.003, 0.13, 5), mat(0xd9b27a), 0.022, 0.15).rotation.z = -0.35;
  return g;
}
function makeCactus() {
  const g = new THREE.Group(), green = mat(0x4b9445, { roughness: 0.85 });
  part(g, new THREE.CylinderGeometry(0.042, 0.032, 0.06, 12), mat(0xb5653a, { roughness: 0.9 }), 0, 0.03);
  part(g, new THREE.CylinderGeometry(0.037, 0.037, 0.008, 12), mat(0x5b3d26, { roughness: 1 }), 0, 0.06);
  part(g, new THREE.CapsuleGeometry(0.026, 0.05, 4, 10), green, 0, 0.11); part(g, new THREE.CapsuleGeometry(0.011, 0.02, 3, 8), green, 0.034, 0.115).rotation.z = -0.5;
  part(g, new THREE.SphereGeometry(0.011, 8, 6), mat(0xe58ab0), 0.004, 0.166);
  return g;
}
// kind：丟出去的時候當成哪一種東西（重量、聲音、砸到會怎樣，mayhem/kinds.js）
export const GIFTS = {
  drink: { kind: 'drink', name: '飲料', gave: '請你喝飲料', use: '喝了', snd: 'slurp', make: makeDrinkCup },
  water: { kind: 'drink', name: '水', gave: '請你喝水', use: '喝了', snd: 'slurp', make: makeBottle },
  orange: { kind: 'orange', name: '橘子', gave: '拿了一袋自己種的橘子給你', use: '剝來吃了', eat: '剝一顆', snd: 'chew', yum: '很甜', n: 3, make: makeOrangeBag, one: makeOrange },
  snack: { kind: 'snack', name: '鹹酥雞', gave: '塞了一包鹹酥雞給你', use: '偷吃了', snd: 'chew', make: makeFriedBag },
  cactus: { kind: 'cactus', name: '仙人掌', gave: '送你一盆仙人掌', make: makeCactus },
};

// 常客阿嬤辦完會塞給你的：順序跟 lines.json 的 grandma_snack 一樣
const GRANNY = [
  { kind: 'snack', name: '飯糰', gave: '塞了一個飯糰給你', use: '吃了', snd: 'chew', yum: '還是溫的', make: makeRiceBall },
  { kind: 'snack', name: '芭樂', gave: '拿了一袋芭樂給你', use: '啃了', snd: 'chew', yum: '很脆，籽有點多', make: makeGuavaBag },
];

const SNAP = { throw: '被你丟中', rude: '被你不客氣地回了一句', mic: '被你全行廣播唸了一頓', aim: '被你拿東西指著', idle: '在窗口被你晾著不理', spray: '被你用滅火器噴了一身' };

export class Daily {
  constructor(react) { this.r = react; this.s = react.s; this.help = new Help(this); this.clear(); }
  clear() { this.help.clear(); this.next = rnd(...FIRST); this.did = 0; this.victims = 0; this.job = null; this.at = null; this.gift = null; this.scolded = Math.random() < 0.5; this.stats = {}; this.owed = []; this.owedCd = 0; }

  is(c) { return !!c?.event?.kind && !c.turned; } // turned：看不下去，已經站起來找你算帳的
  #who(c) { return this.r.nameOf(c); }
  #v(c) { return c.voice === 'grandma' ? 'g' : c.voice === 'f' ? 'f' : 'm'; }
  // 同一句一班只講一次（talk/director.js）：先挑還沒講過的
  #line(set, c, speaker = c.voice) { const L = set[this.#v(c)] ?? set.m, l = this.s.director.fresh(this.s.spoken.list(L, { speaker })); return l.length ? pick(l) : null; }
  // 單子沒問題卻被退：一定要當場開口，今天別人講過了也照講
  #redo(c) { const L = ['我、我哪裡寫錯嗎？', '是不是我哪裡寫錯了？', '歹勢，我再寫一張。', '……對不起，我再寫一張。', '阿嬤再寫一張，你不要生氣。'].filter((t) => this.s.spoken.has(t, { speaker: c.voice })); return this.s.director.fresh(L)[0] ?? L[0]; }
  #own(text, c) { return this.s.spoken.one(text, { speaker: c.voice }); }
  #say(c, text, o = {}) { if (text) this.r.say(c.person, this.#who(c), text, { interrupt: false, ...o }); return !!text; }
  #free(c) { return c.state === 'waiting' && !c.path.length && !c.informing && !c.rage && !c.dead && !c.wronged && FREE.test(c.person.action) && !c.person._reel && !c.person._fall; }
  #here(c) { return this.s.crowd.list.includes(c) && !c.dead; }
  #rest(c) { if (this.#here(c) && c.state === 'waiting' && !c.path.length) c.person.setAction(c.idleAction ?? 'idle'); }

  // ---------- 你直接弄到「正常」的客人 ----------
  // 他不替你找理由：變成真的奧客，之後走 rage.js 原本那一套（再弄一次就往上一級）。天使、來問理財的、需要保護的人不會，照下面 wrong 的規則
  // by：throw 丟中、rude 罵、mic 廣播唸、aim 拿東西指著他、idle 故意晾著。戳他、退他的單子不算
  snap(c, by) {
    const e = c?.event, s = this.s, R = this.r.rage; if (e?.kind !== 'normal' || !SNAP[by] || c.turned || c.wounded || e.protected || this.r.isFragileCust(c) || !R) return false;
    c.event = { ...e, kind: undefined, was: 'normal', emo: '一臉不耐煩', wait: undefined }; if (!R.can(c)) { c.event = e; return false; }
    if (s.svc?.customer === c) s.svc.event = c.event;
    { const p = c.person, cross = (a) => (/^sit_/.test(a) ? 'sit_arms_crossed' : 'arms_crossed'), sweet = /nice_/; if (sweet.test(c.idleAction ?? '')) c.idleAction = cross(c.idleAction); if (sweet.test(p.action ?? '')) p.setAction(cross(p.action)); p.setExpression('angry'); } // 哼歌、整理袋子這些好人的小動作收掉
    huff(s, c, by); this.r.traits.delete(c.person); const n = this.#who(c); s.ledger.log('nice_snap', `${n} 本來好好在等，${SNAP[by]}，翻臉了`, { who: n, by });
    this.victims++; if (by === 'throw' && Math.random() < 0.5) this.#hothead(c, 3.4, this.victims < 2); // 旁邊看不下去的人照樣會站起來，但他自己也在氣
    return true;
  }

  // 滅火器噴到（absurd/rocket.js）：一直噴的話，每 4 秒算一次
  sprayed(c) {
    const R = this.r.rage; if (!c || !R || R.time - (c.sprayT ?? -9) < 4) return;
    c.sprayT = R.time; this.snap(c, 'spray'); R.add(c, 1, { prov: true, by: 'spray' });
  }
  // ---------- 你對好人亂來 ----------
  // 回傳 false：不歸這裡管；{ say }：長輩這些需要保護的人第二次（或一開始就很重），走原本受傷的那一套，講自己的這一句；true：這裡處理完了
  wrong(c, { by = 'throw', kind = 'ticket', heavy = false, atWindow = this.s.svc?.customer === c && this.s.svc.arrived } = {}) {
    if (!this.is(c) || c.dead) return false;
    const r = this.r, s = this.s, e = c.event, p = c.person, name = this.#who(c), mine = this.gift, back = by === 'throw' && mine?.c === c && mine.took && kind === mine.g.kind;
    if (/leaving/.test(c.state)) return true;
    if (this.snap(c, by)) return false;
    c.wronged = (c.wronged ?? 0) + (back ? 2 : 1); // 把人家請你的東西丟回去：不用找理由了
    if (back) { s.ledger.log('nice_giftback', `你把${mine.g.name}丟回 ${name} 身上，那是 ${name} 剛剛請你的`, { who: name, boss: 1 }); this.gift = null; }
    const hurt = e.hit?.[1] ? this.#own(e.hit[1], c) : this.#line(NICE.hurt, c);
    if (r.isFragileCust(c) && by === 'throw' && (c.wronged > 1 || heavy)) { c.wronged = 2; return { say: hurt }; }
    if (c.wronged === 1) {
      const line = by === 'reject' ? this.#redo(c) : by === 'rude' ? this.#line(NICE.rude, c) ?? this.#line(NICE.excuse, c) : by === 'throw' && e.hit ? this.#own(e.hit[0], c) : this.#line(NICE.excuse, c) ?? e.hit?.[0];
      r.later(by === 'rude' ? 0.2 : 0.7, () => { if (!this.#here(c)) return; p.setExpression(e.emo === '有點緊張' ? 'nervous' : 'polite'); this.#say(c, line, { mood: 'polite', hit: true, tier: atWindow ? 'A' : 'B', told: (t) => { if (wrote) wrote.text = `${name} 沒有生氣，只說：「${t}」`; } }); });
      if (by === 'throw') act(p, 'shrug', 'idle');
      r.later(3.6, () => { if (atWindow && s.svc?.customer === c) p.setAction('idle'); else this.#rest(c); });
      const wrote = s.ledger.log('nice_excuse', `${name} 沒有生氣`, { who: name, by });
      this.victims++; // 只丟一個，專程來吵架的先發作；丟到第二個人，本來好好在等的也坐不住了
      if (by !== 'poke') { if (Math.random() < 0.85) this.#hothead(c, 2.2, this.victims < 2); else this.#aside(c, 2.4); }
      return true;
    }
    if (c.wounded) return true; // 已經在走了
    c.wounded = true;
    // 第二次：不吵，難過，走人
    p.setExpression('sad'); act(p, 'sigh', 'idle');
    r.later(0.6, () => { if (this.#here(c)) { p.setExpression('sad'); this.#say(c, hurt, { mood: 'plead', hit: true, tier: 'A' }); } });
    s.ledger.log('nice_hurt', `${name} 說：「${hurt ?? '……'}」，沒辦完就走了`, { who: name, by, boss: 1 });
    if (mine?.c === c && !mine.took && mine.g.kind === 'cactus') { r.k.gift(null); this.gift = null; } // 牠比較怕人
    r.later(3.4, () => {
      if (!this.#here(c) || c.dead) return;
      if (s.svc?.customer === c) r.k.endService({ dazed: true }); else if (c.state === 'waiting') s.crowd.leave(c, { dazed: true });
    });
    this.#aside(c, 1.6); this.#hothead(c, 2.6); this.#hothead(c, 4.4);
    s.ledger.later(rnd(4, 7), () => { if (Math.random() < 0.5) s.ledger.complaint('大廳有人看不下去，寫說行員欺負老實客人', { who: '旁邊的客人', via: '意見表' }); }, 'nice_slip');
    return true;
  }
  // 旁邊講公道話的人
  #aside(c, wait) {
    const o = this.s.crowd.list.filter((x) => x !== c && this.#free(x) && !x.event?.protected && x.voice !== 'grandma' && flat(x.pos, c.pos) < 9).sort((a, b) => flat(a.pos, c.pos) - flat(b.pos, c.pos))[0], t = o && this.#line(NICE.aside, o);
    if (t) this.r.later(wait, () => { if (!this.#here(o) || o.state !== 'waiting') return; o.person.setExpression('shocked'); o.person.lookAt(this.s.camera.position); this.#say(o, t, { tier: 'B' }); this.r.later(3, () => o.person.lookAt(null)); });
  }
  // 有人看不下去，過來找你算帳：先輪到專程來吵架的，沒有的話，本來好好在等的大人也會站起來（onlyBad：只算前一種）
  // 那一刻旁邊剛好沒有人能站出來，就先記著：當時在場的人 45 秒內空下來，還是會站起來
  #hothead(c, wait, onlyBad = false) {
    if (!this.r.rage) return;
    this.r.later(wait, () => { if (!this.#stand(c, onlyBad) && !onlyBad && this.owed.length < 4) this.owed.push({ c, left: 45, at: c.pos.clone(), saw: new Set(this.s.crowd.list) }); });
  }
  #payback(dt) {
    if (!this.owed.length) return; for (const o of this.owed) o.left -= dt; this.owed = this.owed.filter((o) => o.left > 0);
    if ((this.owedCd -= dt) > 0 || this.s.sceneplay?.on || this.s.police?.chasing || !this.owed.length) return; this.owedCd = 2;
    if (this.#stand(this.owed[0].c, false, this.owed[0])) { this.owed.shift(); this.owedCd = 7; }
  }
  #stand(c, onlyBad = false, { at = c.pos, saw = null } = {}) {
    const R = this.r.rage;
    const calm = (x) => /^(normal|invest)$/.test(x.event?.kind ?? '') && x.event.emo !== '有點緊張' && !x.wounded && !this.r.isFragileCust(x);
    const able = (x) => { const was = x.turned; x.turned = true; const ok = R.can(x); x.turned = was; return ok; }; // 長輩、需要保護的人不能發作：先濾掉，不然最近的剛好是他就沒人站出來
    if (R.list.filter((q) => q.mode !== 'exit').length >= 4) return false;
    const o = this.s.crowd.list.filter((x) => x !== c && (!saw || saw.has(x)) && !x.rage && !x.dead && x.state === 'waiting' && flat(x.pos, at) < 14 && able(x) && (R.can(x) || (!onlyBad && calm(x))))
      .sort((a, b) => !!a.event.kind - !!b.event.kind || HOT.test(b.event.emo) - HOT.test(a.event.emo) || flat(a.pos, at) - flat(b.pos, at))[0];
    if (!o) return false;
    const bad = !o.event.kind, n = this.#who(o), t = this.#line(bad ? NICE.hothead : NICE.stand, o, o.voice === 'f' ? 'f_mad' : 'm_mad'); o.turned = true; if (!R.can(o)) return (o.turned = false);
    this.#say(o, t, { tier: 'A', speaker: o.voice === 'f' ? 'f_mad' : 'm_mad', mood: 'furious' });
    this.s.ledger.log('hothead', bad ? `${n} 本來是來吵架的，看到你欺負 ${this.#who(c)}，改成找你算帳` : `${n} 本來安安靜靜在等，看到你欺負 ${this.#who(c)}，站起來了`, { who: n });
    R.add(o, 2); return true;
  }

  // 一直戳好人。回傳 true 表示這裡接手
  poke(c) {
    if (!this.is(c) || this.r.isFragileCust(c)) return false;
    if (c.pokes % 3 === 0) return this.wrong(c, { by: 'poke' });
    this.#say(c, c.pokes % 3 === 1 ? '嗯？' : '怎麼了？', { tier: 'A' }); return true;
  }

  // 單子真的有問題被你抓到。回傳那一句
  caught(c, f) {
    if (f.id === 'someone' && this.is(c)) return c.voice === 'grandma' ? '阿嬤再寫一張，你不要生氣。' : '……對不起，我再寫一張。'; // 戶名寫成別人：不是塗改，也不是寫錯一個字
    const k = f.id === 'market' ? 'supermarket' : f.kind === 'card' ? null : /name|date/.test(f.id) ? 'typo' : 'scribble'; return k && this.is(c) ? this.#line(NICE.caught[k], c) : null;
  }

  // 塞傳單。來問理財的人：你什麼都沒問就塞最貴的，他不會買
  dm(c) {
    if (!this.is(c)) return false;
    const e = c.event, p = c.person, name = this.#who(c), svc = this.s.svc, ask = e.kind === 'invest';
    p.setExpression(ask ? 'shocked' : 'polite'); act(p, 'shrug', 'idle');
    const line = e.dm ?? this.#line(NICE.dm, c); this.#say(c, line, { tier: 'A', mood: 'polite' });
    if (ask) { c.pushed = true; if (svc?.customer === c) svc.patience = Math.max(0.1, svc.patience - 0.2); }
    this.s.ledger.log(ask ? 'dm_pushy' : 'dm', ask ? `${name} 是自己來問理財的，你什麼都沒問就塞傳單，結果嚇到了：「${line}」` : `塞 DM 給 ${name}，客客氣氣還給你`, { who: name });
    this.r.later(3, () => { if (svc && this.s.svc === svc) { p.setAction('idle'); p.setExpression(e.look?.expression ?? 'neutral'); } });
    return true;
  }

  // 被你丟過才輪到他：不會記仇
  arrival(c) { return this.is(c) && c.hits > 0 ? this.#line(NICE.excuse, c) : null; }

  // 辦完了（shift.js 的 #finishProfessional）
  done(svc) {
    const c = svc.customer, e = svc.event, name = this.#who(c); if (!this.is(c)) return false;
    if (e.emo === '客氣') act(c.person, 'nice_nod', 'idle');
    this.#say(c, e.done, { tier: e.kind === 'normal' ? 'B' : 'A' });
    if (e.kind === 'invest') this.s.ledger.log(c.pushed ? 'invest_lost' : 'invest_done', c.pushed ? `${name} 說要回家再想想，傳單留在櫃檯上` : `${name} 填了風險問卷，也知道可能會賠，轉給理專慢慢談`, { who: name });
    return !!e.done; // 自己有一句道謝的，不用再講一般那種
  }

  // ---------- 每格 ----------
  get busy() { return !!this.job; }
  tick(dt) {
    const s = this.s; if (dt <= 0) return;
    if (s.phase === 'shift' || s.phase === 'closing') { this.#window(dt); this.#hold(); }
    this.help.tick(dt); // 珮珮姐、襄理、阿龍好的時候
    if (this.job) { this.job.t += dt; const j = this.job; if (j.t > 32 || j.c.state !== 'waiting' || !this.#here(j.c) || j.c.wronged || s.police?.chasing) { this.lost = { what: j.what, t: +j.t.toFixed(1), st: j.c.state, wronged: j.c.wronged ?? 0, here: this.#here(j.c), chase: !!s.police?.chasing }; this.job = null; j.off?.(); if (this.#here(j.c) && j.c.state === 'waiting') s.crowd.sendHome(j.c); } else j.tick?.(dt); return; }
    if (s.phase === 'shift') { this.#payback(dt); this.#lobby(dt); }
  }

  // 站在窗口的好人：先打招呼的動作，拿東西給你，辦到一半聊一句
  #window(dt) {
    const s = this.s, svc = s.svc, c = svc?.customer; if (!svc?.arrived || !this.is(c) || s.sceneplay?.on) return;
    if (this.at !== svc) { this.at = svc; this.t = 0; this.spoke = 0; this.mid = !svc.event.mid || svc.steps[0] === 'ask' || Math.random() < 0.35 /* 不是每個人都話多 */; const a = HELLO[svc.event.emo]; if (a) this.r.later(0.15, () => { if (s.svc === svc) act(c.person, a, 'idle'); }); }
    this.t += dt;
    const cur = s.director.cur; if (cur?.person === c.person) this.spoke += dt;
    const G = GIFTS[svc.event.gift];
    if (G && !svc.gave && !c.wronged && (this.spoke > 1.3 || this.t > 9 || svc.stepIndex > 0)) this.#give(svc, c, G);
    if (!this.mid && svc.stepIndex > 0 && !s.react.greet?.on && !cur && !s.director.q.some((o) => o.person === c.person)) { this.mid = true; if (!c.wronged) this.#say(c, svc.event.mid, { tier: 'B', flow: false, gone: () => s.svc !== svc }); }
  }
  #give(svc, c, g) {
    const s = this.s, name = this.#who(c); svc.gave = true; act(c.person, 'stage_give', 'idle');
    this.r.later(0.55, () => {
      if (s.svc !== svc) return; this.place(g, name, c);
      s.ledger.log('gift', `${name} ${g.gave}`, { who: name });
      s.witness('kind', c.pos, { radius: 5, except: c });
    });
    // 襄理嘴上說不能收，也就是嘴上
    if (!this.scolded && !s.bossAway) { this.scolded = true; this.r.later(rnd(6, 9), () => { if (this.gift && s.bossState === 'office' && !this.r.rage?.hot) this.r.say(s.boss, '林襄理', this.#line({ m: BOSS_GIFT, f: BOSS_GIFT, g: BOSS_GIFT }, c, 'boss'), { interrupt: false, tier: 'B', mood: 'complain' }); }); }
  }
  // 放一樣東西在你桌上。c：誰給的（客人才有，同事是 null）
  place(g, name, c = null, how = '請你的') {
    this.s.audio.play('paper', { volume: 0.5 });
    const own = { ...g, label: `${name}${c ? ' ' : ''}${how}${g.name}`, hint: g.use ? `對著空的地方再按一下：${g.eat ?? `${g.use.replace('了', '')}掉`}。拿給珮珮姐、襄理也可以` : null };
    this.gift = { c, g, own, took: false, name, how, left: g.n ?? 1 }; this.r.k.gift(own);
  }
  // 常客阿嬤辦完要走：桌上空著才給。回傳她講第幾句，沒東西給就是 null
  granny(c, name) {
    const s = this.s; if (this.gift || s.gift) return null;
    const [i] = s.director.fresh([0, 1], (k) => s.voice.textOf?.('grandma_snack', k)); if (i === undefined) return null;
    this.place(GRANNY[i], name, c); s.ledger.log('gift', `${name} ${GRANNY[i].gave}`, { who: name }); return i;
  }
  // 拿起來了（shift.js 按到那樣東西）
  took() { if (this.gift) this.gift.took = true; }
  // 手上拿著人家請的東西，對著空的地方再按一下：喝掉、吃掉。回傳 true 表示這裡接手
  eatable(kind) { const g = this.gift?.g; return g?.use && g.kind === kind ? `${/喝/.test(g.use) ? '喝掉' : '吃掉'}${g.name}` : null; }
  use() {
    const q = this.gift, s = this.s; if (!q?.took || s.held?.kind !== q.g.kind || !q.g.use) return false;
    s.audio.play(q.g.snd); s.player.playHands('grab'); this.spend();
    if (q.g.kind === 'snack') s.lunch?.full?.(); s.ledger.log('gift_used', `你${q.g.use}${q.own.label}`, { who: q.name });
    s.hud.toast((q.g.yum ?? (q.g.kind === 'drink' ? '活過來了' : '指頭油油的，值得')) + (q.left > 0 && q.g.n ? `，還有 ${q.left} 顆` : '')); return true;
  }
  // 用掉一份（吃掉、分給同事）：還有剩就留在手上
  spend() { const q = this.gift; if (q && --q.left <= 0) { this.gift = null; this.r.k.clearHeld(); } }
  oranges(name, n) { this.place({ ...GIFTS.orange, n, make: makeOranges }, name, null, '留給你的'); this.gift.left = n; }
  // 拿在手上的東西不見了：丟出去的記一筆；被別的事打斷放掉的，放回桌上
  #hold() {
    const q = this.gift, s = this.s; if (!q?.took) return;
    if (s.held?.kind === q.g.kind) { q.held = true; return; }
    if (!q.held) return;
    this.gift = null;
    if (s.projectiles.list.some((p) => p.mine && p.kind === q.g.kind && p.life < 1.5)) { this.gift = q; q.held = false; q.away = true; this.r.later(1.6, () => { if (this.gift === q) { this.gift = null; s.ledger.log('nice_giftaway', `你把${q.own.label}丟了出去`, { who: q.name }); } }); }
    else { this.gift = { ...q, took: false, held: false }; this.r.k.gift(q.own); }
  }

  // ---------- 天使在大廳 ----------
  #angel(f = () => true) { const L = this.s.crowd.list.filter((c) => c.event?.kind === 'angel' && this.#free(c) && c.pos.z > -13.4 && f(c)); return pick(L); }
  #walker() { return this.#angel((c) => !c.event.protected && c.voice !== 'grandma'); }
  #lobby(dt) {
    const s = this.s, r = this.r;
    if (this.next > 8 && !this.stats.angel_pick && this.#loose()) this.next = 8; // 你剛丟了東西：第一次很快就有人撿
    if ((this.next -= dt) > 0 || this.did >= MAX || s.sceneplay?.on || s.police?.chasing) return;
    if ((this.poll = (this.poll ?? 0) - dt) > 0) return; this.poll = 0.5;
    if (this.#word()) return;
    if (r.rage?.hot || s.svc?.customer.rage) return;
    this.#fetch() || ((this.stats.angel_teach ?? 0) < 2 && this.#teach());
  }
  #start(c, what, text, extra = {}) { this.did++; this.next = rnd(...GAP); this.stats[what] = (this.stats[what] ?? 0) + 1; this.job = { c, what, t: 0, ...extra }; this.s.ledger.log(what, text, { who: this.#who(c) }); return this.job; }
  #end(j, wait = 1.6) { this.r.later(wait, () => { if (this.job !== j) return; this.job = null; this.s.crowd.sendHome(j.c); }); }

  // 有人在鬧：幫你講一句話。他不會因此變好，只是被打岔一下
  #word() {
    const s = this.s, R = this.r.rage, x = R?.list.find((q) => q.lvl >= 1 && ['stew', 'out'].includes(q.mode) && q.c.pos.z < 0.6 && this.#here(q.c)); if (!x || s.director.cur?.tier === 'A' && s.director.cur.left > 2.5) return false; // 他快罵完了就接得上
    const c = this.#angel((o) => flat(o.pos, x.c.pos) < 11), t = c && this.#line(NICE.word, c); if (!t) return false;
    const n = this.#who(c), j = this.#start(c, 'angel_word', `${n} 看不下去，幫你跟 ${this.#who(x.c)} 講了一句：「${t}」`);
    c.person.lookAt(x.c.person.getHeadPosition(new THREE.Vector3())); c.person.setAction(c.person.action.startsWith('sit') ? 'sit' : 'talk'); this.#say(c, t, { tier: 'A', mood: 'polite', target: x.c.person });
    x.next = Math.max(x.next, 4.5); // 他轉頭去回嘴，這幾秒沒空理你
    this.r.later(2.8, () => { const b = this.#line(NICE.butt, x.c); if (!this.#here(x.c) || x.c.rage !== x || !b) return; x.c.person.lookAt(c.person.getHeadPosition(new THREE.Vector3())); this.#say(x.c, b, { tier: 'A', speaker: x.c.voice === 'f' ? 'f_mad' : 'm_mad', mood: 'angry' }); this.r.later(2, () => x.c.person.lookAt(null)); });
    this.r.later(4.6, () => { c.person.lookAt(null); if (this.job === j) { this.job = null; this.#rest(c); } });
    return true;
  }

  // 撿你丟出去的東西還你
  #loose() { return this.s.projectiles.list.find((q) => q.mine && q.resting && !q.debris && !q.back && OBJ_NAME[q.kind] && q.mesh.position.y < 0.6 && q.mesh.position.z < -1.6 && q.mesh.position.z > -12 && q.life < q.ttl - 14); }
  #fetch() {
    const s = this.s, P = s.projectiles, p = this.#loose(); if (!p) return false;
    const c = this.#walker(); if (!c || !(s.pace?.room(14) ?? true)) return false;
    const at = p.mesh.position.clone().setY(0), n = this.#who(c), what = OBJ_NAME[p.kind]; p.ttl += 20;
    const j = this.#start(c, 'angel_pick', `${n} 把你丟出去的${what}撿回來還你`), near = at.clone().add(c.pos.clone().sub(at).setY(0).setLength(0.42));
    c.goTo(s.crowd.route(c.pos, near), () => {
      if (this.job !== j) return; c.face(Math.atan2(at.x - c.pos.x, at.z - c.pos.z)); act(c.person, 'pick_up', 'idle');
      this.r.later(0.9, () => {
        if (this.job !== j) return; P.remove(p); const spot = V(-1.05, -1.25);
        c.goTo(s.crowd.aroundBelts(c.pos, s.crowd.route(c.pos, spot)), () => { if (this.job !== j) return; c.face(0.25); act(c.person, 'stage_give', 'wave'); c.person.lookAt(s.camera.position); this.#say(c, this.#line(NICE.pick, c), { tier: 'B', hit: true }); this.r.later(2, () => c.person.lookAt(null)); this.#end(j, 2.4); });
      });
    });
    return true;
  }

  // 倒掉的紅龍（breakables.js 先問這裡，再問警衛）。回傳 true 表示有人去扶了
  tidy(spots, done) {
    const s = this.s; if (this.job || this.did >= MAX || spots.length > 4 || this.next > GAP[0] - 25 || s.phase !== 'shift' || s.sceneplay?.on || this.r.rage?.hot) return false;
    const c = this.#walker(); if (!c || !(s.pace?.room(14) ?? true)) return false;
    const j = this.#start(c, 'angel_belt', `${this.#who(c)} 把倒掉的紅龍扶起來，還順手排直`); let i = 0; j.off = () => done?.();
    const go = () => {
      const sp = spots[i++]; if (this.job !== j) return;
      if (!sp) { j.off = null; done?.(); this.#say(c, this.#line(NICE.belt, c), { tier: 'B', hit: true }); c.person.setAction('hands_hips'); return this.#end(j, 2.2); }
      c.goTo(s.crowd.aroundBelts(c.pos, s.crowd.route(c.pos, V(sp.at.x + 0.38, Math.min(sp.at.z - 0.42, -1.3)))), () => { if (this.job !== j) return; c.face(Math.atan2(sp.at.x - c.pos.x, sp.at.z - c.pos.z)); act(c.person, 'pick_up', 'idle'); this.r.later(0.9, () => { if (this.job !== j) return; sp.fix(); this.r.later(0.4, go); }); });
    };
    go(); return true;
  }

  // 教剛進門的人抽號碼牌
  #teach() {
    const s = this.s, M = s.branch.anchors.ticketMachine, k = s.crowd.list.find((c) => c.state === 'entering' && c !== s.rusher && !c.running && !c.abOwner && c.path.length && c.pos.z < -15.5); if (!k) return false;
    const c = this.#walker(); if (!c || k === c || !(s.pace?.room(14) ?? true)) return false;
    const j = this.#start(c, 'angel_teach', `${this.#who(c)} 教剛進門的 ${this.#who(k)} 怎麼抽號碼牌`), sp = k.speed; let there = false, held = false;
    j.off = () => { if (held) k.speed = sp; };
    c.goTo(s.crowd.route(c.pos, V(M.x + 0.95, M.z + 0.35)), () => { there = true; c.face(-2.2); });
    j.tick = () => {
      if (!this.#here(k) || k.state !== 'entering') { j.off(); j.tick = null; return this.#end(j, 0.2); }
      if (!held && flat(k.pos, M) < 0.5) { held = true; k.speed = 0.04; k.person.setAction('peek'); }
      if (!held || !there) return;
      j.tick = null; act(c.person, 'nice_show', 'talk'); c.person.lookAt(k.person.getHeadPosition(new THREE.Vector3())); this.#say(c, this.#line(NICE.teach, c), { tier: 'B', target: k.person });
      this.r.later(3.2, () => { c.person.lookAt(null); if (this.#here(k)) { k.speed = sp; held = false; act(k.person, 'nice_nod', 'idle'); if (k.path.length) this.r.later(0.8, () => { if (k.path.length) k.person.setAction('walk'); }); if (k.voice !== 'grandma') this.#say(k, this.#line(NICE.taught, k), { tier: 'B' }); } });
      this.#end(j, 4.4);
    };
    return true;
  }
}
