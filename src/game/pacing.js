// 節奏總管：現在能不能派新的事過來。
// 參考 Left 4 Dead 的 AI Director：鋪陳 → 高潮 → 喘息，高潮過後強制安靜一段。
//
//   大事（主舞台，一次一件）：對手戲、荒唐事件、襄理走出來、警察處理你、家屬上門、15:29 衝刺哥、你自己在鬧
//   小事（空檔才來，一次一件）：外場跑腿、巡簽、珮珮姐離座／推客人過來、下午茶、2 號叫號、閒聊
//   大事結束後喘息 20～35 秒，只有一般辦業務；玩家主動做的事、因為你鬧出來的警察和警衛，永遠不擋。
//
// 場上有什麼是「看」出來的（#onStage），不靠誰記得還位子，所以事件中途被打斷也不會卡住。
// 跟外面的接點：
//   shift.js     start() 載入後放在 shift.pace；shift.ok(kind) 就是 ask(kind)；還沒載入好一律先不派
//   absurd/      這一班抽哪幾個由它決定，什麼時候開始由這裡決定（它自己看時鐘的「撥鐘」除外）
//   對手戲       shift.playScene(id, { person }) → Promise<outcome>；演完看 shift.scenes（done／flags／later）
//   talk/director.js  大事進行時的閒聊和 2 號叫號先問 hush()
// 網址有 ?absurd=（或 __absurdForce）就整個放行：那是指定要測哪一件事，照原本的方式觸發。
import PLAN from '../data/scene-plan.json';
import { NEW } from './new-lines.js';

const KEY = 'guiyuan.story';
const CLOSE = 15 * 60 + 30;
const rnd = (a, b) => a + Math.random() * (b - a);
const REST = [20, 35]; // 大事結束後強制安靜幾秒
const FIRST = [30, 42]; // 開班先鋪陳：第一件大事最早幾秒後
const HOLE = 48; // 兩件大事中間最多空幾秒（喘息加上辦一位客人）：中段不要整整一刻鐘都沒事
const TAIL = 24, RUSH = 17; // 打烊前留給 15:29 衝刺哥的時間；他大概在打烊前幾秒進來
const SMALL_WAIT = 14; // 小事還沒收，大事最多等它幾秒
// 小事大概要多久：離下一件大事不夠久就不派
const SMALL = { errand: 30, patrol: 55, toilet: 32, tea: 12, delivery: 32, dump: 10, call2: 4, gossip: 4 };
// 不是排好的、但會佔主舞台的。ttl：等不到位子幾秒就算了；go：等到最後還是要來（有因果的）
const BIG = { patrol_boss: { ttl: 0.5, len: 17 }, ladder: { ttl: 40, go: true }, family: { ttl: 45 }, robber_again: { ttl: 60 }, rusher: { ttl: 60, rest: false } };
const LEN = { robber: 78, goat: 78, boba: 85, coins: 88, vault: 86, temple: 170, clock: 34 }; // 荒唐事件大概幾秒，排時間用
// 正向的對手戲（劇本標 kind: nice）：一班至少 1 段、最多 2 段，夾在兩段奧客戲中間。沒標 kind 的舊檔先認這幾段
const CALM = new Set(['regular_grandma', 'nurse_sleep', 'peipei_lunch', 'last_one', 'memo_2', 'widow_phone']);
const SCENES = PLAN.filter((d) => NEW || !d.new); // new：還沒錄音的對手戲，網址加 ?new=1 才會排進來（build-scene-plan.mjs 看有沒有錄音檔）
export const isNice = (d) => d?.type !== 'absurd' && (d?.kind === 'nice' || CALM.has(d?.id));
const isPeipei = (d) => isNice(d) && (d.with === 'peipei' || /^peipei/.test(d.id)); // 珮珮姐好的那一面：連續三班不要都沒看到
const NICE_MAX = 2;
const SHOWS = 3; // 一班最多幾段對手戲：打烊壓軸、說好會再來的、茶水間那段都算在裡面。時間要留給辦業務，一班才辦得到 12 位以上
const RIOT = /^(throw_hit|hurt|knockdown|wp_(whip|kill|staff|report)|filmed)/; // 事件簿裡「你在鬧」的紀錄

export const start = (shift) => new Pace(shift);

export class Pace {
  constructor(shift) {
    this.s = shift;
    this.off = globalThis.__absurdForce !== undefined && globalThis.__absurdForce !== null || new URLSearchParams(location.search).has('absurd');
    this.now = 0;
    this.on = null; // 主舞台上現在是什麼
    this.restAt = 0; // 喘息到什麼時候
    this.small = null; // 現在的小事
    this.hold = null; // 剛給出去的位子：事情還沒真的看得到之前先佔著 { k, until }
    this.queue = new Map(); // 在排隊的 kind → { t0, last }
    this.heat = []; this.riotUntil = -1;
    this.log = []; // { t, what }：測試和除錯看的
    this.item = null; this.plan = null; this.run = null; this.bossTimes = 0;
    this.endAt = 0; this.was = null; // 上一件大事什麼時候結束、是什麼（還沒有就從開班算）
    this.story = { flags: [], seen: {}, last: [], carry: [] };
    try { Object.assign(this.story, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* 無痕模式或壞掉的紀錄 */ }
    this.prev = this.story.last; // 上一班演過的
    shift.scenes ??= { done: {}, flags: new Set(), later: [] };
    for (const f of this.story.flags) shift.scenes.flags.add(f); // 前幾班的事他們還記得
    this.onLog = (e) => { if (RIOT.test(e.kind)) this.heat.push(this.now, ...(/^(hurt|wp_)/.test(e.kind) ? [this.now] : [])); };
    shift.ledger.on(this.onLog);
  }

  // ---------- 場上現在有什麼 ----------
  #onStage() {
    const s = this.s, P = s.police;
    if (this.run) return `scene:${this.run.id}`;
    if (s.sceneplay && !s.sceneplay.over) return 'scene';
    const e = s.absurd?.active.find((x) => !x.over && !x.offstage); if (e) return `absurd:${e.name}`;
    if (P.job && P.job.type !== 'patrol' && !P.job.leaving) return ['assist', 'rowdy'].includes(P.job.type) ? 'police:called' : 'police';
    if (s.bossBusy || !['office', 'returning'].includes(s.bossState)) return 'boss';
    if (s.crowd.list.some((c) => c.kin && c.state === 'visitor')) return 'family';
    if (s.rusher?.state === 'entering' && s.crowd.list.includes(s.rusher)) return 'rusher';
    if (P.chasing || P.chase?.comeback != null) return 'police'; // 撤了還會再來：這段不算喘息
    if (s.react.rage?.busy) return 'riot';
    if (this.riotUntil > this.now || s.react.mayhem.catches?.acts.length) return 'riot';
    return null;
  }
  #smallNow() {
    const s = this.s, p = s.peipei;
    if (s.errand) return 'errand';
    if (s.police.job?.type === 'patrol') return 'patrol';
    if (['toilet', 'return', 'dumping'].includes(p.state) || p.orphan) return 'peipei';
    if (p.offer || p.delivery) return 'tea';
    return null;
  }

  get quiet() { return !this.off && !!this.on; } // 有大事：其他人安靜
  get near() { return this.quiet || (!!this.item && this.item.at - this.now < 4); } // 大事快來了，小事該收了
  get resting() { return this.now < this.restAt; }
  // 背景裡的小事（好心的客人撿東西、扶紅龍，daily.js）：不佔位子；你鬧事的時候他照樣去撿，對手戲、荒唐事件和趕關門的人才要讓
  room(sec) { return !!this.off || (!/^(scene|absurd|family|rusher|audit)/.test(this.on ?? '') && !this.run && !(this.item && this.item.at - this.now < sec) && this.left > sec); }

  // 珮珮姐迴光返照要整整一分鐘：把這段時間訂下來，對手戲往後挪；挪不了、或挪了會少一段對手戲就不出
  book(sec) {
    if (this.off) return true;
    if (!this.room(sec) && (/^(scene|absurd|family|rusher|audit)/.test(this.on ?? '') || this.run || !this.item || this.item.final || this.left <= sec)) return false;
    if (!this.spare(sec)) return false;
    this.restAt = Math.max(this.restAt, this.now + sec); if (this.item) this.item.at = Math.max(this.item.at, this.restAt);
    return true;
  }
  // 多花 sec 秒在別的大事上，剩下的還湊不湊得到 3 段對手戲
  spare(sec) {
    if (this.off || !this.plan || !this.#player) return true;
    const more = this.plan.filter((x) => x.type === 'scene' && !x.after).map((x) => x.sec + 45).sort((a, b) => a - b).slice(0, Math.max(0, SHOWS - (this.played?.length ?? 0)));
    return !more.length || sec + REST[1] + more.reduce((n, x) => n + x, 0) - 45 <= this.left - TAIL;
  }

  // ---------- 別人來要位子 ----------
  // 1 可以、0 先等（下一格再問）、-1 算了。會自己冒出來的事都先問；玩家做的事不要問
  ask(k) {
    if (this.off) return 1;
    if (this.s.react.notice?.hush) return 0; // 武器剛打中人那兩三秒（反應組的 notice）：先讓大家反應，不要插進別的事
    return k in SMALL ? this.#askSmall(k) : this.#askBig(k);
  }
  #askSmall(k) {
    if (this.#caring) return 0; // 正在攔詐騙：巡簽、跑腿、2 號推人過來都不要插進來
    if (this.s.react.greet?.on || this.on || this.small || this.hold || this.run || this.resting || (this.item && this.item.at - this.now < SMALL[k]) || this.left - TAIL < SMALL[k]) return 0;
    this.#take(k, 2); this.small = k;
    return 1;
  }
  #askBig(k) {
    const B = BIG[k], q = this.queue.get(k);
    if (!q || this.now - q.last > 3) this.queue.set(k, { t0: this.now, last: this.now }); else q.last = this.now;
    const waited = this.now - this.queue.get(k).t0;
    const first = [...this.queue].filter(([, v]) => this.now - v.last < 3).sort((a, b) => a[1].t0 - b[1].t0)[0][0] === k;
    // 襄理因為你鬧事走出來：跟你在鬧、警察在場是同一件事，不擋；對手戲和荒唐事件演到一半才要等
    let ok = !this.s.react.greet?.on && !this.on && !this.hold && first && (B.rest === false || !this.resting);
    if (/^(patrol_boss|family)$/.test(k) && this.#caring) return 0; // 他們晚點再來。因為你鬧事才來的（ladder）不擋
    if (k === 'ladder') ok = !this.s.react.greet?.on && !this.hold && !/^(scene|absurd|family)/.test(this.on ?? '');
    if (k === 'patrol_boss') ok = this.bossGo || ok && !this.small && this.bossTimes < 2 && this.left > 80 && (!this.item || this.item.at - this.now > B.len + REST[0]);
    if (ok || (B.go && waited > B.ttl)) { this.queue.delete(k); if (k === 'patrol_boss') { this.bossTimes++; this.bossGo = false; } this.#take(k, 4); return 1; }
    if (waited > B.ttl) { this.queue.delete(k); if (k !== 'patrol_boss') this.#note(`${k} 等太久，取消`); return -1; }
    return 0;
  }
  #take(k, sec) { this.hold = { k, until: this.now + sec }; this.#note(k); }
  #note(what) { this.log.push({ t: +this.now.toFixed(1), what }); }

  // 大事進行時，路人閒聊、珮珮姐碎念、2 號叫號都先收聲；有別的小事也不再加閒聊
  hush(o) {
    if (this.s.react.rage?.hot && o.tier !== 'A' && (o.tier === 'C' || /coworker|guard|boss/.test(o.role))) return true; // 有人衝進櫃檯了：不聊天
    if (this.off) return false;
    if (/^call2_/.test(o.key ?? '')) return !!this.on;
    return o.tier === 'C' && !!(this.on || this.small);
  }

  // ---------- 每幀 ----------
  tick(dt) {
    const s = this.s;
    if (dt <= 0) return;
    this.now += dt;
    if (this.off) return;
    while (this.heat.length && this.now - this.heat[0] > 10) this.heat.shift();
    if (this.heat.length >= 2) this.riotUntil = this.now + 6;
    const was = this.on;
    this.on = this.#onStage(); this.small = this.#smallNow();
    if (this.hold && (this.now > this.hold.until || (this.hold.k in SMALL ? this.small : this.on))) this.hold = null;
    if (this.on) {
      if (this.on !== was) this.#note(`▶ ${this.on}`);
    } else if (was) {
      // 你請來處理客人的警察是辦業務的一部分，不是高潮：人走了停一下就好
      this.restAt = Math.max(this.restAt, this.now + (was === 'police:called' ? 5 : this.#tight ? REST[0] : rnd(...REST)));
      this.#note(`■ ${was}`); this.endAt = this.now; this.was = was;
      this.item = null; // 重新算下一件排什麼、排在什麼時候
    }
    if (s.phase !== 'shift') { this.item = null; return; }
    if (!s.absurd) return;
    if (!this.plan) { this.plan = this.#draw(); for (const x of SCENES) if (x.slot === 'lunch') s.prepScene?.(x.id); }
    for (const x of this.plan) if (x.type === 'scene' && !x.got) { x.got = true; s.prepScene?.(x.id); } // 劇本先抓好，開演不用等網路
    this.#collect();
    if (this.on) return;
    this.#pantry();
    this.item ??= this.#next();
    const it = this.item;
    if (!it || this.now < it.at - (s.svc || it.tries || this.now < 25 ? 0 : 6) || this.resting || this.hold || (this.small && this.now < it.at + SMALL_WAIT)) return;
    if (this.#soon() && this.now < it.at + 25 || this.#cops || s.react.greet?.on) return; // 客人在等你選第一句話：先不要插別的事進來
    if (it.type === 'boss') { this.item = null; this.plan.splice(this.plan.indexOf(it), 1); if (s.bossState === 'office' && !s.bossBusy) { this.bossGo = true; s.bossTimer = 0; this.#take(it.id, 2); } return; }
    if (it.type === 'absurd') { this.item = null; this.plan.splice(this.plan.indexOf(it), 1); this.#take(it.id, 3); s.absurd.cue(it.id); return; }
    if (s.errand || s.player.pos.z < 0.2) return; // 你在大廳忙：對手戲在窗口演，等你回櫃檯
    if (!s.svc) this.#play(it); // 手上這位辦完才演：下一位走上來的就是他
  }

  // 警察已經在路上，或窗口這位多半會請警察來（關懷提問）：先不要開戲
  #soon() { const s = this.s; return s.police.calls.some((c) => c.at - s.minutes < 6) || this.#caring || !!s.react.rage?.list.some((r) => r.mode !== 'exit'); } // 有人正在悶著，隨時會拍桌：也先等一下
  // 有人倒下、有人報案，警察在路上（一定會到，不會等太久）：到了再說。不然對手戲演到一半，警察只能站在門外等
  get #cops() { return /called|coming/.test(this.s.react.mayhem?.weapons?.after?.cops.state ?? ''); }
  get #caring() { const v = this.s.svc; return !!v?.arrived && v.event.cat === '關懷提問與阻詐'; } // 窗口這位正在被騙

  // ---------- 這一班演什麼 ----------
  // 剩下的對手戲快排不下了：喘息就用最短的 20 秒，不要多等那十幾秒，結果你剛好請警察來，壓軸就沒了
  get #tight() { const l = (this.plan ?? []).filter((x) => x.type === 'scene'); return !!l.length && l.reduce((n, x) => n + x.sec + 45, 60) > this.left - TAIL - (this.s.absurd?.names.includes('clock') ? LEN.clock : 0); }
  get left() { return (CLOSE - this.s.minutes) * this.s.secPerMin; } // 離打烊幾秒
  get #player() { return globalThis.__playScene ?? this.s.playScene?.bind(this.s); }

  #open(d) { return (d.needs ?? []).every((f) => this.s.scenes.flags.has(f)) && !(d.with === 'boss' && this.s.bossAway); }

  // 這一班演過的、正在演的、排好的對手戲一共幾段
  get #shows() { const l = (this.plan ?? []).filter((x) => x.type === 'scene'); return (this.played?.length ?? 0) + l.length + (this.run && !l.includes(this.run) ? 1 : 0); }
  // 滿了還要再排一段（說好會再來的、茶水間那段）：拿一段還沒演、同一類的換，奧客戲沒得換就換壓軸。這一班唯一一段正向的不換掉。換不了回 false
  #makeRoom(d) {
    if (this.#shows < SHOWS) return true;
    const l = this.plan.filter((x) => x.type === 'scene' && !x.after && x !== this.run), same = l.filter((x) => isNice(x) === isNice(d)), mid = (x) => !x.final;
    const out = same.find(mid) ?? (isNice(d) ? l.find(mid) : same[0] ?? (this.#nices > 1 ? l.find(mid) : null)); if (!out) return false;
    this.#note(`${out.id} 讓給 ${d.id}`); this.plan.splice(this.plan.indexOf(out), 1); if (this.story.carry.includes(out.id) || out.later) this.#carry(out.id); if (this.item === out) this.item = null;
    return true;
  }

  // 抽這一班的節目：3 段對手戲＋1～2 件荒唐事件，時間不夠就少一點。上一班出過的不出
  #draw() {
    const s = this.s, S = this.story, picks = [], ab = s.absurd.names.filter((n) => n !== 'clock').map((id) => ({ type: 'absurd', id, sec: LEN[id] ?? 60, heat: 2.5 }));
    const clock = s.absurd.names.includes('clock');
    const room = this.left - FIRST[1] - TAIL - (clock ? LEN.clock : 0), cost = (l) => l.reduce((n, x) => n + x.sec + 32, 0);
    if (!this.#player) return ab;
    // 演過的少出現（6：一班只有 3 段，壓重一點，連玩二十幾班才看得到大部分）；故事線的下一段優先（看過前面的人在等後續），故事線演過的那段不重演
    S.noPeipei = S.sawPeipei === false ? (S.noPeipei ?? 0) + 1 : 0; S.sawPeipei = false; // 前面連續幾班沒看到
    const nices = () => picks.filter(isNice).length;
    const arcs = new Set(), pool = SCENES.filter((d) => d.slot !== 'lunch' && this.#open(d) && !S.last.includes(d.id) && !(d.arc && S.seen[d.id]));
    const take = (d) => { if (!d) return; pool.splice(pool.indexOf(d), 1); if (d.arc) arcs.add(d.arc); picks.push({ type: 'scene', ...d, heat: d.w }); };
    const draw = (f = () => true) => {
      const l = pool.filter((d) => f(d) && !(d.arc && arcs.has(d.arc)) && !(isNice(d) && nices() >= NICE_MAX)), W = (d) => d.w * (d.needs ? 2 : 1) * (isNice(d) ? 2 : 1) / (1 + 6 * (S.seen[d.id] ?? 0));
      let r = Math.random() * l.reduce((n, d) => n + W(d), 0);
      return l.find((d) => (r -= W(d)) <= 0) ?? l.at(-1);
    };
    for (const id of S.carry) if (picks.length < 2) take(pool.find((d) => d.id === id)); // 上一班說好會再來、還沒來的
    const shows = () => picks.filter((p) => p.type === 'scene').length;
    if (S.noPeipei >= 2 && !picks.some(isPeipei)) take(draw(isPeipei));
    if (!nices()) take(draw((d) => isNice(d) && d.slot !== 'closing') ?? draw(isNice));
    if (!NEW && shows() < SHOWS && nices() < NICE_MAX && Math.random() < 0.6) take(draw(isNice)); // 新的那 14 段還沒錄音：錄好的溫暖劇情排得比較常見
    const nAb = Math.random() < 0.5 ? 1 : 2;
    if (ab[0]) picks.push(ab[0]);
    while (shows() < SHOWS) { const d = draw((x) => x.slot !== 'closing' || !picks.some((p) => p.slot === 'closing')); if (!d) break; take(d); }
    // 跟最近 12 班的組合一模一樣：換掉一段（說好會再來的、太久沒看到珮珮姐才補的那段不換）
    { const key = () => picks.filter((p) => p.type === 'scene').map((p) => p.id).sort().join(); S.combos ??= [];
      for (let n = 0; n < 15 && S.combos.includes(key()); n++) { // 只有 3 段，換一次常常又撞到別班的組合：多試幾次
        const l = picks.filter((p) => p.type === 'scene' && !S.carry.includes(p.id) && !(S.noPeipei >= 2 && isPeipei(p))).sort((a, b) => !!a.needs * 2 + isNice(a) - !!b.needs * 2 - isNice(b)), old = l[n % Math.max(1, l.length)]; if (!old) break; // 先換奧客戲，再來正向的；故事線的下一段最後才換（晚一班再演）
        const i = picks.indexOf(old); picks.splice(i, 1); if (old.arc) arcs.delete(old.arc);
        const d = draw((x) => isNice(x) === isNice(old) && (x.slot === 'closing') === (old.slot === 'closing')); if (d) take(d); else { picks.splice(i, 0, old); if (old.arc) arcs.add(old.arc); }
      }
      S.combos = [key(), ...S.combos].slice(0, 12); }
    if (nAb > 1 && ab[1] && !clock && cost([...picks, ab[1]]) + 90 < room) picks.push(ab[1]); // 90：少演一段對手戲省下來的時間是給客人的，不要換成第二件荒唐事件
    if (!s.bossAway && !picks.some((p) => p.sec > 120) && cost([...picks, { sec: 17 }]) < room) picks.push({ type: 'boss', id: '襄理巡視', sec: 17, heat: 1.5 });
    // 起伏：最重的留到打烊前，其他的輕的先，荒唐事件夾在中間
    const last = picks.find((p) => p.slot === 'closing') ?? picks.filter((p) => p.type === 'scene').sort((a, b) => isNice(a) - isNice(b) || b.heat - a.heat)[0] ?? picks[0]; // 正向的不當壓軸（打烊那兩段例外）。 壓軸是對手戲：荒唐事件比較長，排最後常常被別的事擠掉
    const rest = picks.filter((p) => p !== last).sort((a, b) => a.heat + Math.random() - b.heat - Math.random());
    if (rest.length > 1 && rest[0].type !== 'scene') [rest[0], rest[1]] = [rest[1], rest[0]];
    { const i = rest.findIndex((p) => p.type === 'absurd'); const long = i >= 0 && rest[i].sec > 120; if (long || i > 1) { const [a] = rest.splice(i, 1); rest.splice(long ? 1 : 1 + Math.floor(Math.random() * 2), 0, a); } } // 第一件荒唐事件放前半，免得最後排不下被砍
    // 兩段奧客戲中間夾一段正向的：從壓軸往前，一段一段換著排（位子不動，只換誰坐）
    { const at = rest.flatMap((p, i) => (p.type === 'scene' ? [i] : [])), sc = at.map((i) => rest[i]), side = [sc.filter((p) => !isNice(p)), sc.filter(isNice)]; let next = isNice(last) ? 1 : 0;
      for (const i of at.reverse()) { const want = 1 - next, from = side[want].length ? want : next; rest[i] = side[from].pop(); next = from; } }
    if (last) last.final = true;
    this.#save();
    return last ? [...rest, last] : rest;
  }

  // 下一件排誰、排在什麼時候。時間不夠的直接不演，不會擠到後面一次爆出來
  #next() {
    const clock = this.s.absurd.names.includes('clock') ? LEN.clock : 0;
    const from = Math.max(this.now, this.restAt), stop = this.now + this.left - TAIL - clock; // 最晚要在這之前演完
    const fits = (x, t = from) => t + x.sec <= stop;
    for (const x of this.plan.filter((x) => !fits(x))) {
      this.plan.splice(this.plan.indexOf(x), 1); this.#note(`${x.id} 時間不夠，不演`);
      if (!x.final || !this.#player) continue; // 壓軸排不下（警察剛走之類的）：換一段短的，打烊前還是要有一件大事
      this.#filler(stop - from);
    }
    // 壓軸早早演完、說好會再來的又排不下：最後兩分半鐘不要空著，補一段短的
    if (!this.plan.length && this.#player && this.left < 150) this.#filler(stop - from);
    // 排不下的時候先砍襄理巡視和荒唐事件，喘息不壓縮
    const need0 = () => this.plan.reduce((n, x) => n + x.sec + REST[1], -REST[1]);
    while (from + need0() > stop) { const i = this.plan.findLastIndex((x) => x.type !== 'scene' && !x.final); if (i < 0) break; this.#note(`${this.plan[i].id} 排不下，砍掉`); this.plan.splice(i, 1); }
    // 荒唐事件和襄理巡視開始前先確認：演完它還排得下，讓這一班湊到 3 段對手戲（每段多留 45 秒給喘息和手上那位）；排不下就讓開。
    // 巡視是墊檔的、拜拜那件要將近三分鐘：再多留 30 秒才准排（奧客發作、你請警察來都會用掉時間）：以前拜拜那件 170 秒演完再接巡視，最後一段對手戲就沒了
    for (let a; (a = this.plan.find((x) => !x.final && !x.after)) && a.type !== 'scene' && this.#player;) {
      const more = this.plan.filter((x) => x.type === 'scene' && !x.after).map((x) => x.sec + 45).sort((x, y) => x - y).slice(0, Math.max(0, SHOWS - (this.played?.length ?? 0)));
      if (from + a.sec + REST[1] + more.reduce((n, x) => n + x, 0) - (more.length ? 45 : REST[1]) + ((a.type === 'boss' || a.sec > 120) && more.length ? 30 : 0) <= stop) break;
      this.plan.splice(this.plan.indexOf(a), 1); this.#note(`${a.id} 排不下，砍掉`);
    }
    // 對手戲排滿 3 段了，剩下的時間攤下去每段還是空超過 HOLE：墊一次襄理巡視（自己走出來的也算，一班最多 2 次，不連著來）
    if (this.#player && this.#shows >= SHOWS && !this.s.bossAway && !this.bossGo && this.was !== 'boss' && this.bossTimes < 2 && !this.plan.some((x) => x.type === 'boss' || x.sec > 120)
      && this.#hole(this.plan, stop) > HOLE && from + 17 + this.plan.reduce((n, x) => n + x.sec + REST[1], 0) <= stop) this.plan.unshift({ type: 'boss', id: '襄理巡視', sec: 17, heat: 1.5 });
    const fin = this.plan.find((x) => x.final), due = this.plan.find((x) => x.after && x.after <= from);
    let it = due ?? this.plan.find((x) => !x.final && !x.after);
    if (it && fin && it !== fin && from + it.sec + REST[0] + 8 + fin.sec > stop) { // 只夠再演一件：留給壓軸
      for (const x of this.plan.filter((x) => x !== fin)) { this.plan.splice(this.plan.indexOf(x), 1); if (x.later) this.#carry(x.id); this.#note(`${x.id} 讓給壓軸，不演`); }
      it = null;
    }
    if (!it && !fin) return this.plan.filter((x) => x.after).sort((a, b) => a.after - b.after).map((x) => Object.assign(x, { at: Math.max(from, x.after) }))[0] ?? null;
    if (!it && !fin.now) { // 離壓軸還很久：中間墊一段短的；沒有合適的就早點演壓軸，後面再補
      const late = Math.max(from, stop - fin.sec - 70); // 70：前面那段談崩會接著打一場、你又請一次警察來，壓軸還是排得下
      if (late - from > HOLE - REST[0] && this.#filler(stop - from - fin.sec - REST[1] - 40, false)) { it = this.plan.at(-1); it.at = from + rnd(4, 12); return it; }
      fin.at = Math.min(late, from + this.#share([fin], from, stop, 0)); return fin; // 3 段排滿了：壓軸前後空得差不多長，不要演完就一路空到打烊
    }
    if (!it) { fin.at = from; return fin; }
    // 多出來的時間平均分給每個空檔（跑腿、巡簽、下午茶在這裡），整班才不會前面擠後面空
    it.at = this.log.some((x) => x.what[0] === '▶') ? from + this.#share(this.plan, from, stop, this.left * 0.1) * rnd(0.8, 1.1) : Math.max(from, rnd(...FIRST)); // 0.1：你請警察來之類的事會用掉的時間，先留著；越接近打烊留越少
    return it;
  }
  // 剩下沒事的時間，平均攤給每一件的前面和最後一件到打烊那一段：每段空幾秒。keep：先留著的秒數
  #hole(list, stop, keep = 0) { return (stop - this.endAt + TAIL - RUSH - keep - list.reduce((n, x) => n + x.sec, 0)) / (list.length + 1); }
  // 喘息完再等幾秒才演下一件。8：等手上這位辦完
  #share(list, from, stop, keep) { return Math.max(0, this.#hole(list, stop, keep) - (from - this.endAt) - 8); }

  get #nices() { return [...(this.played ?? []).map((id) => SCENES.find((d) => d.id === id)), ...(this.plan ?? [])].filter(isNice).length; } // 這一班演過的加上排好的
  #filler(room, final = true) {
    if (this.#shows >= SHOWS) return false;
    const d = SCENES.filter((y) => !y.slot && !y.arc && y.sec <= room && this.#open(y) && !this.prev.includes(y.id) && !this.played?.includes(y.id) && !this.plan.some((z) => z.id === y.id) && !(isNice(y) && this.#nices >= NICE_MAX)).sort((p, q) => (this.#nices ? 0 : isNice(q) - isNice(p)) || q.w - p.w)[0]; // 還沒演過正向的就先補正向的
    if (d) this.plan.push({ type: 'scene', ...d, heat: d.w, final, now: final });
    return !!d;
  }

  // ---------- 對手戲 ----------
  // 午休那段在茶水間演：你自己走過去、場上又沒事的時候
  #pantry() {
    if (!this.#player || this.resting || this.small || this.lunchDone || !this.s.lunch.nearPantry || (this.item && this.item.at - this.now < 60)) return;
    const d = SCENES.find((x) => x.slot === 'lunch' && this.#open(x) && !this.story.last.includes(x.id)); this.lunchDone = true;
    if (d && isNice(d) && this.#nices >= NICE_MAX) { const i = this.plan.findIndex((x) => isNice(x) && !x.final && !x.after); if (i >= 0) { this.#note(`${this.plan[i].id} 讓給茶水間那段`); this.plan.splice(i, 1); } }
    if (d && this.#makeRoom(d)) this.#play({ type: 'scene', ...d });
  }

  async #play(it) {
    const s = this.s; this.item = null; this.run = it; this.on = `scene:${it.id}`; this.#note(`▶ ${this.on}`);
    // 對手戲的人直接走到窗口，發牌的（events.js）不知道他來過：奧客戲算一位在生氣，溫暖的戲就重新算
    const deck = s.deck, angry = deck?.angry ?? 0; if (deck) deck.angry = isNice(it) ? 0 : angry + 1;
    let out = 'error';
    try { out = await this.#player(it.id, {}); } catch (e) { console.error('[pacing]', it.id, e); }
    if (this.run !== it) return; // 這一班已經收掉了
    this.run = null;
    if (out === 'busy' && deck) deck.angry = angry;
    if (out === 'busy') { // 同事在忙、你不在櫃檯：不算演過，也不用喘息。5 秒後再叫；叫 4 次還不行就先演別的，它排到後面
      this.on = null; this.#note(`${it.id} 還不能演，晚點再試`);
      it.tries = (it.tries ?? 0) + 1; it.at = this.now + 5; this.item = it;
      const other = this.plan.filter((x) => x !== it && !x.final && !x.after);
      if (it.tries % 4 === 0 && other.length && this.plan.includes(it) && !it.final) { this.plan.splice(this.plan.indexOf(it), 1); this.plan.splice(this.plan.indexOf(other.at(-1)) + 1, 0, it); this.item = null; }
      if (it.tries < 16 && it.slot !== 'lunch') return;
      this.item = null;
    }
    const i = this.plan.indexOf(it); if (i >= 0) this.plan.splice(i, 1);
    if (['busy', 'closed', 'error'].includes(out)) return;
    this.played = [...this.played ?? [], it.id]; if (isPeipei(it)) this.story.sawPeipei = true;
    this.story.seen[it.id] = (this.story.seen[it.id] ?? 0) + 1; this.story.last = this.played;
    this.story.carry = this.story.carry.filter((x) => x !== it.id);
    this.#collect(); this.#save();
  }

  // 演完說「之後會再來」的（shift.scenes.later）：這一班排得進去就排，排不進去下一班優先
  #collect() {
    const L = this.s.scenes.later;
    while (L.length) {
      const l = L.shift(), d = SCENES.find((x) => x.id === l.scene); if (!d || this.plan.some((x) => x.id === d.id)) continue;
      const fin = this.plan.find((x) => x.final && x !== this.run), fits = this.#shows < SHOWS || (l.after ?? 0) + d.sec + (fin ? fin.sec + 45 : 0) < this.left - TAIL; // 滿了要換掉別段：先確定他回來的時候還演得完
      if (fits && this.#makeRoom(d)) { this.plan.push({ type: 'scene', ...d, heat: d.w, after: this.now + (l.after ?? 0), later: true }); this.item = null; } else this.#note(`${d.id} 這一班滿了，下一班再來`);
      this.#carry(d.id); this.#save();
    }
  }
  #carry(id) { if (!this.story.carry.includes(id)) this.story.carry.push(id); }
  #save() {
    this.story.flags = [...this.s.scenes.flags];
    // 每一段都看過了：故事線從頭再來一次
    if (SCENES.every((d) => !d.arc || this.story.seen[d.id])) { const arc = new Set(SCENES.flatMap((d) => (d.arc ? d.needs ?? [] : []))); this.story.flags = this.story.flags.filter((f) => !arc.has(f)); for (const d of SCENES) if (d.arc) delete this.story.seen[d.id]; }
    try { localStorage.setItem(KEY, JSON.stringify(this.story)); } catch { /* 無痕模式 */ }
  }
}
