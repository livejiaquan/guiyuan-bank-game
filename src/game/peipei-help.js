// 同事好的時候：珮珮姐真的幫忙（不用先討好她）、她一班最多一次的「迴光返照」、襄理笨拙地稱讚人、阿龍幫你留便當。
// 跟 daily.js 一起延後載入。她平常的樣子還在 peipei.js：照樣滑手機、團購、嫌你。
// 對她好會更常幫，一直弄她就比較少，但不會歸零。
// 參考：Papers, Please 的 Jorji（討厭鬼偶爾救你一次，比一直親切的人更讓人記得）；Left 4 Dead 的導演（喘息的時候才給補給）。
import * as THREE from 'three';
import { whoIs } from './who.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (L) => L[Math.floor(Math.random() * L.length)];
const HOT = /聲音越來越大|理直氣壯|一臉不耐煩/;
// 隔多久幫一次（秒），看她現在對你的態度；ACE：那一班會不會迴光返照
const EVERY = { warm: [42, 60], flat: [58, 84], cold: [150, 210] }, ACE = { warm: 1, flat: 0.7, cold: 0.25 };
const DUE = [14, 32, 54], TALK = 3; // 開門後幾分鐘以前要幫到第幾次（鬧到被警察追會提早收班，不能排太後面）；幫忙最多講幾句，再來只用動作
const MAX = { queue: 2, shoo: 1, step: 2, treat: 1, boss: 1, tip: 1, rescue: 2 }; // 每一種一班最多幾次；warm 各多一次
const STALL = 13; // 同一步卡住幾秒，她才開口提醒

export const HELP = {
  rescue: ['你先跑啦！單子我幫你看！', '欸欸欸，你不要進來喔！'], // 有人衝進來追你
  queue: ['來來來，後面那位來我這，他那邊要排到打烊。', '我收一個。不用謝我，我只是坐到屁股痛。', '那邊那位，來 2 號。對，2 號有開，不用這麼驚訝。', '後面的分一個給我啦，我這邊椅子都涼了。'],
  // 一句話打發掉：[她講的, 他回的]。他不會變客氣，只是突然有別的事
  shoo: [['門口那台機車是你的喔？拖吊車來了餒。', '蛤？！欸欸欸，等一下！'], ['我認得你。你媽每個禮拜二都來，要不要我跟她講一聲？', '……不用！我自己回去處理！'], ['要客訴喔？來，一式三份，寫完我幫你從頭唸一次。', '誰有空寫那個啦！神經病！'], ['你講完了齁？好，換我講。先坐下。', '……瘋子，你們整間都瘋子！']],
  step: {
    ask: '先問他要幹嘛啦，問了才不會白做。', id: '證件，證件還沒看。', computer: '電腦還沒查喔，它在等你。', count: '錢還沒點。放點鈔機，不要用心算。', stamp: '章，章還沒蓋，我從這邊都看得到。',
    passbook: '存摺拿去刷一下，人家就是來刷這個的。', phone: '電話要打喔，這個不能省。', drawer: '抽屜，錢在抽屜，它不會自己走出來。', give: '東西還人家啦，你捨不得喔？',
  },
  shrimp: ['吃一片啦，蝦餅。團購湊免運湊出來的。', '這包給你，快到期了，要吃快一點。'],
  water: ['喝水。你今天一口都沒喝，我有在看。', '來，溫的。喉嚨顧一下，等一下還要講到三點半。'],
  tip: ['教你一招，他越大聲，你越小聲。他會自己靠過來聽。', '罵人的你就低頭一直寫，寫什麼都好。他看你在寫，就不敢亂講。', '叫號以前先吞口水。不是緊張，是等一下你沒空吞。', '腳踏板往左邊踩，腰才不會痛。我坐壞三張椅子才知道的。'],
  boss: [['襄理～總行電話，二線，好像很急喔。', '二線？好好好，我馬上接，我馬上接。'], ['襄理，你車燈好像沒關餒。', '蛤？我今天坐捷運……等一下，我有開車嗎？']],
  ace: ['……好。我今天就認真這一次，看清楚。', '讓開，姐來。計時。'],
  aceDone: ['好了，額度用完了。下次請等明年。', '收工。不要看我，我腰要斷了。'],
  aceCust: ['蛤？好了？我還沒坐熱欸。', '我筆才剛拿起來欸。', '剛剛是不是有一陣風？'],
  aceGuard: '她十年前每天都這樣，我還以為我看錯。',
  bossNice: ['那個……你剛剛那位，處理得，嗯，有在處理。不錯。', '你今天的章蓋得很正。我是說，都在框框裡面。', '我剛剛在後面聽，你講話很清楚。對，很清楚。就這樣。', '總行今天沒有打電話來罵。這個……算你的功勞吧。', '你下班早點走。我是說，帳平了以後。'],
  guardNice: ['便當我幫你留了一個，排骨的。我有盯著，沒有人敢拿。', '你腳踏車我牽到裡面了，坐墊曬太久會燙屁股。', '剛剛有人在門口說要罵你，我跟他說廁所在左邊，他就走了。', '我女兒說上次提款卡是你幫她弄的，叫我跟你說謝謝。我忘了三個禮拜。', '你今天比較累齁？累就看我一下，我站在這邊。'],
};

// 蝦餅、一杯溫水（跟客人送的東西走同一套：放櫃檯、拿起來、吃掉或丟掉）
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
function makeShrimp() {
  const g = new THREE.Group(), bag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.035), mat(0xe8683f, { roughness: 0.35 })); bag.position.y = 0.075; bag.rotation.x = -0.12; bag.castShadow = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.121, 0.045, 0.036), mat(0xfff3d6)); band.position.y = 0.08; band.rotation.x = -0.12; g.add(bag, band);
  for (const [x, z] of [[0.09, 0.03], [0.105, -0.01]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.005, 10), mat(0xf6b98a)); c.position.set(x, 0.004, z); g.add(c); }
  return g;
}
function makeWarmCup() {
  const g = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.027, 0.085, 16, 1, true), mat(0xf7f7f2, { side: THREE.DoubleSide })); c.position.y = 0.043; c.castShadow = true;
  const w = new THREE.Mesh(new THREE.CircleGeometry(0.033, 16), mat(0xcfe6ee, { roughness: 0.1 })); w.rotation.x = -Math.PI / 2; w.position.y = 0.068; g.add(c, w);
  return g;
}
const TREAT = {
  shrimp: { kind: 'snack', name: '蝦餅', gave: '塞了一包蝦餅給你', use: '吃了', snd: 'cracker_crunch', make: makeShrimp },
  water: { kind: 'drink', name: '溫水', gave: '幫你倒了一杯溫水', use: '喝了', snd: 'slurp', make: makeWarmCup },
};

export class Help {
  constructor(daily) { this.d = daily; this.r = daily.r; this.s = daily.s; this.clear(); }
  clear() {
    this.next = rnd(66, 84); this.n = {}; this.last = null; this.poll = 0; this.stall = { key: null, t: 0 }; this.ace = null;
    this.aceAt = 14 * 60 + rnd(16, 58); this.aceOdds = Math.random();
    this.bossAt = 14 * 60 + rnd(22, 66); this.guardAt = 14 * 60 + rnd(10, 60); this.used = new Set(); this.talked = 0; this.savedAt = -99;
  }
  get P() { return this.s.peipei; }
  get count() { return Object.values(this.n).reduce((a, b) => a + b, 0); }
  // 沒錄音的換成錄好的（recorded.js）；沒有可以講的回 null，那次就只用動作。L 裡放 [她講的, 對方回的]
  #line(L, who = 'coworker', back = null) {
    const D = this.s.director, S = this.s.spoken, one = (x) => (Array.isArray(x) ? x[0] : x), f = D.fresh(L, one).filter((x) => !this.used.has(x)), ok = f.filter((x) => S.has(one(x), { speaker: who }));
    const l = pick(ok.length ? ok : f.length ? f : L); this.used.add(l);
    return Array.isArray(l) ? [S.one(l[0], { speaker: who }), S.one(l[1], { speaker: back })] : S.one(l, { speaker: who });
  }
  #say(text, o = {}) { if (text) this.s.talk.say('peipei', text, { urgent: true, tier: 'A', mood: 'neutral', ...o }); }
  #hint(text, o) { this.talked = (this.talked ?? 0) + 1; if (this.talked <= TALK) this.#say(text, o); } // 不講也看得懂的那種
  #can(k) { return (this.n[k] ?? 0) < MAX[k] + (this.P.mood === 'warm' ? 1 : 0); }
  // 她現在能不能管你的事：坐著、手上沒客人、沒有大事
  get free() {
    const s = this.s, P = this.P;
    return s.phase === 'shift' && P.present && !P.busy && !P.offer && P.flinch <= 0 && P.hold <= 0 && ['phone', 'line', 'snack', 'makeup'].includes(P.state) && !s.sceneplay?.on && !this.r.rage?.hot && !s.police?.chasing && (s.pace?.room(12) ?? true);
  }
  // 太久沒幫忙了：你還沒完全閒下來也可以，只要沒有人在追你、沒有在演對手戲
  get #soft() { const s = this.s, P = this.P; return s.phase === 'shift' && P.present && !P.busy && !P.offer && P.flinch <= 0 && ['phone', 'line', 'snack', 'makeup'].includes(P.state) && !s.sceneplay?.on && !this.r.rage?.hot && !s.police?.chasing; }
  // 大廳裡可以請過去 2 號的人：第一位留給你
  #queue() { return this.s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length && c !== this.s.rusher && !c.standing && !c.rage && !c.dead && !c.abOwner && !c.wronged && !c.event?.protected && !c.event?.early && c !== this.d.job?.c).sort((a, b) => a.number - b.number); }
  #done(k, text, who = '珮珮姐') { this.n[k] = (this.n[k] ?? 0) + 1; this.last = k; const e = EVERY[this.P.mood] ?? EVERY.flat; this.next = rnd(...e); this.s.ledger.log(`pp_help_${k}`, text, { who }); return true; }
  // 鏡頭帶到她：她在幫你，你要看得到（moments.js 的 show，被追、對話中不會硬轉）
  #see(who = this.P.p, sec = 2.2) { return !!this.r.notice?.more?.show?.(who, sec); }
  // 做完看你一眼：不講話，抬一下下巴
  #wink(at) { const P = this.P, p = P.p; this.r.later(at, () => { if (!P.present || P.flinch > 0) return; P.hold = Math.max(P.hold, 2.4); p.lookAt?.(this.s.camera.position); p.setExpression('smug'); p.nudge?.('head', -1.4, 0, 0); this.stats = (this.stats ?? 0) + 1; }); this.r.later(at + 2.2, () => { p.lookAt?.(null); p.setExpression('neutral'); }); }
  #turn(sec = 3) { const P = this.P, p = P.p; p.lookAt?.(this.s.camera.position); P.hold = Math.max(P.hold, sec); this.r.later(sec, () => p.lookAt?.(null)); }

  tick(dt) {
    const s = this.s; if (s.phase !== 'shift') return;
    this.next -= dt; this.#watchStep(dt); if (this.ace) this.#aceTick(dt);
    if ((this.poll -= dt) > 0) return; this.poll = 0.4;
    if (this.#boss()) return; // 襄理正走過來：不等間隔
    this.#others();
    this.#rescue();
    const late = this.count < DUE.filter((x) => s.minutes - 14 * 60 > x).length;
    if (this.ace || !(this.free || late && this.#soft)) return;
    if (this.free && this.#startAce()) return;
    if (late) this.next = Math.min(this.next, 2); // 一班至少幫三次：太久沒幫就別再等了
    if (this.next > 34) return; // 剛幫過
    if (this.#shoo() || this.#step() || this.#take()) return;
    if (this.next <= 0 && s.director.cur?.tier !== 'A') (this.last === 'treat' ? this.#tip() || this.#treat() : this.#treat() || this.#tip()) || this.#take(2) || this.#step(5);
  }

  // 你手上排超過 4 個人（或太久沒幫了）：主動收走一位
  #take(min = 4) {
    const s = this.s, q = this.#queue(), all = s.crowd.list.filter((c) => c.state === 'waiting' || (c.state === 'entering' && c.pos.z > -13)).length;
    if (all <= min || q.length < 2 || !this.#can('queue')) return false;
    const c = q[1]; if (!this.P.take(c, rnd(14, 19))) return false;
    if (!this.n.queue) this.#hint(this.#line(HELP.queue)); return this.#done('queue', `大廳排了 ${all} 個人，珮珮姐自己收走 ${whoIs(c)}`);
  }

  // 你的客人在大小聲：她一句話把他弄走。已經衝進來的不歸她管
  #shoo() {
    const s = this.s, svc = s.svc, c = svc?.customer; if (!svc?.arrived || !this.#can('shoo') || c === s.rusher || c.abOwner || c.event?.protected || this.r.isFragileCust(c) || (c.event?.kind && !c.turned)) return false;
    if (!((svc.warned ?? 0) >= 1 || (c.rage && c.rage.lvl <= 2 && c.rage.mode === 'stew')) || !(HOT.test(c.event?.emo ?? '') || c.rage) || svc.shooed) return false;
    const [a, b] = this.#line(HELP.shoo, 'coworker', c.voice), name = this.r.nameOf(c); if (!a) return false; svc.shooed = true;
    this.#turn(4); this.P.mv.yaw = Math.PI - 0.5; this.#say(a, { mood: 'smug' });
    this.r.later(3, () => { if (s.svc !== svc || c.dead) return; c.person.setExpression('shocked'); if (b) this.r.say(c.person, name, b, { tier: 'A', mood: 'angry' }); });
    this.r.later(4.6, () => { if (s.svc !== svc || c.dead) return; this.r.k.endService({ angry: true }); });
    return this.#done('shoo', `${name} 在你窗口大小聲，珮珮姐一句「${a}」，他就走了`);
  }

  // 有人衝進櫃檯追著你打：她抓起手邊那包蝦餅丟過去，讓你有幾秒可以跑。跟你交惡的時候慢一點才出手
  #rescue() {
    const s = this.s, P = this.P, R = this.r.rage; if (!R?.hot || !P.present || P.flinch > 0 || s.sceneplay?.on || s.police?.chasing || !this.#can('rescue') || R.time - (this.savedAt ?? -99) < 45) return; // 同一次追逐只救一次
    const me = P.p.group.position, d = (q) => Math.hypot(q.c.pos.x - me.x, q.c.pos.z - me.z);
    const hit = R.need, x = hit ? R.list.find((q) => q.c === hit) : R.list.filter((q) => q.mode === 'war' && q.close && !q.climb && !q.jump && !(q.daze > 0) && q.warT > (P.mood === 'cold' ? 11 : 5) && d(q) < 7).sort((a, b) => d(a) - d(b))[0]; if (!x) return;
    this.savedAt = R.time; const c = x.c, name = this.r.nameOf(c), V = THREE.Vector3;
    P.hold = Math.max(P.hold, 3); P.p.lookAt?.(c.person.getHeadPosition(new V())); P.p.setAction('idle'); P.p.setAction('windup'); P.p.setExpression('shocked');
    if (R.time - (R.criedAt ?? -99) > 15) this.#say(this.#line(HELP.rescue), { mood: 'scared' }); // 剛喊過就直接丟
    this.r.later(0.45, () => {
      if (s.phase !== 'shift' || !P.present) return; P.p.setAction('throw_fwd');
      const from = P.p.getHandPosition(new V(), 1), to = c.person.getHeadPosition(new V()), dir = to.clone().sub(from);
      s.projectiles.throw(makeShrimp(), from, dir, { kind: 'snack', speed: 9, back: true, skip: P.p, aim: to });
      this.r.later(Math.min(0.7, dir.length() / 9), () => { if (c.dead || c.rage !== x || x.mode !== 'war') return; s.audio.play('cracker_crunch', { at: { x: c.pos.x, y: 1.5, z: c.pos.z } }); c.person.hit(dir.setY(0).normalize(), 0.7); c.person.setExpression('shocked'); if (!R.aid?.(c, 3.5)) { R.hit(c); x.daze = 3.5; } });
    });
    s.hud.toast('珮珮姐把整包蝦餅丟過來，打中他的頭', 'good', 2600);
    this.r.later(1.6, () => { P.p.setAction('idle'); P.p.setAction('angry_point'); this.r.later(1.6, () => { if (P.p.action === 'angry_point') P.p.setAction('idle'); }); }); this.#wink(1.6); // 指著後面叫你跑，看你一眼
    this.#done('rescue', `${name} 衝進來追你，珮珮姐把整包蝦餅丟到他頭上，叫你先跑`);
  }

  // 同一步卡住太久：提醒你漏了什麼
  #watchStep(dt) {
    const s = this.s, svc = s.svc, st = svc?.arrived && !s.sceneplay?.on && !s.react.greet?.on ? svc.steps[svc.stepIndex] : null, key = st ? `${svc.customer.number}:${svc.stepIndex}` : null;
    if (key !== this.stall.key) this.stall = { key, st, t: 0 }; else if (st && !s.held?.scene) this.stall.t += dt;
  }
  #step(sec = STALL) {
    const { st, t } = this.stall; if (!st || t < sec || !HELP.step[st] || !this.#can('step') || this.used.has(st) || this.P.playerAway || this.s.svc?.customer.rage || (st === 'phone' && this.s.svc.labels)) return false; // labels：這一筆要你自己判斷，她不講
    const l = HELP.step[st], quiet = !this.s.spoken.has(l, { speaker: 'coworker' }) || this.s.director.stale(l) || (this.talked ?? 0) >= TALK; this.used.add(st); this.#turn();
    if (quiet) { this.P.p.setAction('idle'); this.P.p.setAction('angry_point'); this.r.later(1.8, () => this.P.p.setAction('idle')); } else this.#hint(l); // 上一班講過的，這次用手指
    return this.#done('step', quiet ? '你愣在那邊，珮珮姐伸手指了指你漏掉的那一樣' : `你愣在那邊，珮珮姐提醒你：「${l}」`);
  }

  // 蝦餅、溫水：放到你桌上
  #treat() {
    const s = this.s; if (!this.#can('treat') || this.d.gift || s.gift || this.P.playerAway) return false;
    const k = this.lastTreat === 'water' || (!this.lastTreat && Math.random() < 0.5) ? 'shrimp' : 'water', g = TREAT[k]; this.lastTreat = k;
    this.#see(undefined, 2.4); this.#turn(4); this.P.p.setAction('idle'); this.P.p.setAction('stage_give'); this.#wink(1.4); if (!this.n.treat) this.#hint(this.#line(HELP[k]), { mood: 'cheerful' });
    this.r.later(0.8, () => { if (s.phase === 'shift' && !this.d.gift && !s.gift) this.d.place(g, '珮珮姐', null, '給的'); this.P.p.setAction('idle'); });
    return this.#done('treat', `珮珮姐${g.gave}`);
  }
  #tip() { if (!this.#can('tip') || this.s.svc?.customer.rage) return false; const l = this.#line(HELP.tip); if (!l) return false; this.#turn(4); this.#say(l); return this.#done('tip', `珮珮姐教你一招：「${l}」`); }

  // 襄理出來巡、往你這邊走：她把他支開。跟她交惡的時候不會（她會出賣你，peipei.js）
  #boss() {
    const s = this.s, P = this.P; if (s.bossState !== 'patrol' || !P.present || P.playerAway || P.mood === 'cold' || s.sceneplay?.on || this.asked === s.bossWalker || !this.#can('boss')) return false;
    if (s.boss.group.position.distanceTo(P.p.group.position) > 6.5) return false;
    this.asked = s.bossWalker; if (P.mood !== 'warm' && Math.random() < 0.45) { this.r.later(40, () => { this.asked = null; }); return false; } // 有時候她在滑手機，沒看到
    this.r.later(40, () => { this.asked = null; });
    const [a, b] = this.#line(HELP.boss, 'coworker', 'boss'); if (!a) return false; s.bossState = 'returning'; s.bossWalker.path = []; s.boss.setAction('idle'); P.p.lookAt?.(s.boss.getHeadPosition(new THREE.Vector3())); this.r.later(3, () => P.p.lookAt?.(null));
    this.#say(a, { mood: 'polite' }); this.#see(undefined, 2.2);
    this.r.later(2.8, () => { this.#see(s.boss, 1.8); s.boss.setExpression('shocked'); if (b && !s.director.stale(b)) this.r.say(s.boss, '林襄理', b, { tier: 'A', mood: 'scared' }); });
    this.r.later(4.8, () => this.r.k.bossReturn(0)); this.#wink(5.2); this.r.later(5.2, () => this.#see(undefined, 1.8));
    return this.#done('boss', `襄理往你這邊走，珮珮姐一句「${a}」把他支開`);
  }

  // ---------- 迴光返照 ----------
  // 連辦三位，快到旁邊的人都在看，然後坐回去。劇情線有完整版（peipei_ace），同一班有排那段就不出
  #startAce() {
    const s = this.s, m = s.minutes; if (this.aceOff || m < this.aceAt || m > 15 * 60 + 14 || this.aceOdds > (ACE[this.P.mood] ?? 0.5)) return false;
    if ([...(s.pace?.plan ?? []), s.pace?.item, s.pace?.run].some((x) => x?.id === 'peipei_ace') || s.pace?.played?.includes('peipei_ace') ) return false;
    const q = this.#queue(); const rest = s.crowd.list.filter((c) => c.state === 'waiting' || c.state === 'entering').length; if (q.length < 3 || rest < 4 || !(s.pace?.book(60) ?? true)) return false; // 三位給她，還要留一位給你
    const p = this.P.p; this.aceOff = true; this.next = rnd(70, 90); this.ace = { q: q.length > 3 ? q.slice(1, 4) : q.slice(), t: 0, n: 0, tap: 0, on: false };
    p.setAction('idle'); p.setAction('nice_crack'); p.setExpression('smug'); this.P.hold = 6; this.#say(this.#line(HELP.ace), { mood: 'neutral' });
    s.ledger.log('pp_ace', '珮珮姐突然把手機蓋起來，連辦三位，然後說額度用完了', { who: '珮珮姐' });
    this.r.later(2.6, () => { if (!this.ace || s.phase !== 'shift') return (this.ace = null); const L = this.ace.q.filter((c) => c.state === 'waiting' && !c.rage); this.ace.all = L.length; this.ace.on = true; if (!L.length || !this.P.take(L[0], 18, L.slice(1))) this.ace = null; });
    return true;
  }
  #aceTick(dt) {
    const s = this.s, A = this.ace, P = this.P; A.t += dt; if (!A.on) return;
    if (P.state === 'serve' && (A.tap -= dt) <= 0) { A.tap = rnd(0.3, 0.6); s.audio.play(pick(['keyboard', 'stamp', 'stamp', 'counting_machine', 'paper']), { at: { x: P.p.group.position.x, y: 1.1, z: 0.4 }, volume: 0.8 }); P.p.nudge?.('head', rnd(-1, 1), rnd(-1, 1), 0); }
    if (P.cust && P.cust !== A.c) { const was = A.c; A.c = P.cust; if (was) this.#aceOut(was); }
    if (A.t === dt) return;
    if (!A.mid && A.n >= 1) { A.mid = true; if (!s.guard.dead && !this.r.guardBusy) s.talk.say('guard', HELP.aceGuard, { delay: 2.2, tier: 'B', force: true }); }
    if ((A.c && !P.cust && P.state !== 'calling') || A.t > 95) { if (A.c) this.#aceOut(A.c); this.ace = null; P.p.setAction('idle'); P.p.setAction('sigh'); P.hold = 5; this.#say(this.#line(HELP.aceDone), { mood: 'neutral', delay: 0.8, urgent: false, force: true }); }
  }
  #aceOut(c) { const A = this.ace; if (!A || c.dead) return; const l = HELP.aceCust[A.n++]; c.person.setExpression('shocked'); if (l && c.voice !== 'grandma') this.r.say(c.person, this.r.nameOf(c), l, { interrupt: false, tier: 'B', hit: true }); }

  // ---------- 襄理、阿龍：一班各一次 ----------
  #others() {
    const s = this.s, m = s.minutes; if (s.voice.busy || s.sceneplay?.on || this.r.rage?.hot || s.police?.chasing || !(s.pace?.room(14) ?? true) || this.P.playerAway) return;
    if (this.bossAt && m > this.bossAt && !s.bossAway && s.bossState === 'patrol_wait' && (s.s.served ?? 0) >= 2 && s.bossLevel < 1) { // 他巡到你後面，憋出一句
      this.bossAt = null; const l = this.#line(HELP.bossNice, 'boss'); this.r.later(3.4, () => { if (l && s.bossState === 'patrol_wait') this.r.say(s.boss, '林襄理', l, { interrupt: false, tier: 'B', hit: true, mood: 'polite' }); });
      s.ledger.log('boss_nice', `林襄理站在你後面憋了很久，${l ? `說：「${l}」` : '最後只點了個頭'}`, { who: '林襄理' }); return;
    }
    if (this.guardAt && m > this.guardAt && !this.r.guardBusy && !this.P.busy && !this.r.mayhem?.bodies?.busy?.(s.guard)) {
      this.guardAt = null; const l = this.#line(HELP.guardNice.filter((x) => !(s.lunch?.done && x.startsWith('便當'))), 'guard'); if (!l || !this.r.guardVisit(l)) return; s.ledger.log('guard_nice', `警衛阿龍特地走過來跟你說：「${l}」`, { who: '警衛阿龍' });
    }
  }
}
