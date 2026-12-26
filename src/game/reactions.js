// 世界對玩家亂玩的反應。畫面上不講誰是什麼個性、不跳數值：
// 同一招丟在不同的人身上，每種人有自己的「動詞」（撿起來看、沒收、錄影、記名牌、打給經理、接住丟回來、擺回去排好……），
// 同一個人第二次、第三次會升級；旁邊的人依距離有不同反應，有人會真的走去找警衛講；
// 看過你做什麼的人，輪到他時態度不一樣；有些後果過幾分鐘才找上門。全部記在 ledger。
// 脆弱的人（阿嬤、被騙的人、快哭的人）被欺負只有壞後果。
import * as THREE from 'three';
import { makeTicket } from './props.js';
import { grab } from '../load.js';
import { WINDOWS_X } from '../scene/branch.js';
import { Stage, act, faceTo } from './stage.js';
import { whoIs } from './who.js';
import { guarded } from './guarded.js';
import { huff } from './first-words.js';
import { bizOf } from './events.js';
import { feel, fits } from './mood.js';
import { OBJ, OBJ_NAME, HIT, HURT, ROAST, REJECT, CAUGHT, DM, STAFF, ARRIVAL, LINES } from './reaction-tables.js';

export { OBJ_NAME, HIT };

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
const V = (x, z) => new THREE.Vector3(x, 0, z);
const GUARD_HOME = V(3.3, -12.7);
const NO_MAYHEM = { update() {}, take: () => null, meshFor: () => null, putBack() {} };

const TEMPER = { 聲音越來越大: 0.85, 理直氣壯: 0.75, 一臉不耐煩: 0.7, 小聲但很急: 0.5, 笑得很客氣但很堅持: 0.3, 裝沒事: 0.35, 眼眶紅紅的: 0.1, 快哭出來: 0.05, 開心: 0.1, 平常: 0.25, 客氣: 0.12, 有點緊張: 0.15 };
const HUMOR = { student: 0.7, delivery: 0.6, rusher: 0.45, uncle: 0.35, rich: 0.3, auntie: 0.3, office: 0.15, accountant: 0.1 };
const PHONE = { student: 0.8, office: 0.5, rusher: 0.5, auntie: 0.55, delivery: 0.45, accountant: 0.3, rich: 0.3, uncle: 0.15 };

export class Reactions {
  constructor(shift, kit) {
    this.s = shift; // Shift：公開欄位（crowd、voice、audio、player、camera、hud、ledger…）
    this.k = kit; // Shift 的私有能力：endService、monitor、leds、bossReturn、snap
    this.traits = new WeakMap();
    this.ray = new THREE.Raycaster();
    this.stage = new Stage();
    this.stage.route = (from, points) => shift.crowd?.aroundBelts?.(from, points); // 警衛照固定路線走的時候繞過紅龍（people 線的 crowd 有提供才有作用）
    // 亂丟亂砸的碰撞、聲音、打擊感：另外一包，開始上班才載（不佔首屏）。還沒載到之前東西照丟，只是只會碰地板和檯面。
    // 場景只有一份，所以總管跟著 projectiles 活著，每一班重新接上。
    shift.projectiles.latest = this; // 最新的一班：分塊還在載就又開了一班時，舊班的回呼可能比較晚到，不能把總管綁回去
    this.mayhem = shift.projectiles.fx?.rebind(shift, this) ?? NO_MAYHEM;
    if (this.mayhem === NO_MAYHEM) {
      grab(() => import('./mayhem/mayhem.js')).then(({ Mayhem }) => {
        if (shift.projectiles.latest !== this) return; // 這一班已經換掉了
        this.mayhem = shift.projectiles.fx?.rebind(shift, this) ?? new Mayhem(shift, this);
      }).catch((e) => console.warn('[mayhem] 載入失敗，維持簡單版', e));
    }
    // 奧客的怒氣、你先開口、日常的好人：一樣延後載入
    this.rage = this.greet = this.daily = this.stall = this.halt = this.pranks = null;
    grab(() => Promise.all([import('./rage.js'), import('./greet.js'), import('./daily.js'), import('./stall.js'), import('./pranks.js')])).then(([a, b, d, w, q]) => { if (shift.projectiles.latest !== this) return; this.rage = new a.Rage(this); this.greet = new b.Greet(this); this.daily = new d.Daily(this); this.stall = new w.Stall(this); this.halt = new w.Halt(this); this.pranks = new q.Pranks(this); });
    // 大家看到你手上拿著武器（notice.js）
    this.notice = null;
    grab(() => import('./notice.js')).then((m) => { if (shift.projectiles.latest === this) this.notice = new m.Notice(this); });
    this.reset();
  }

  reset() {
    this.rage?.clear(); this.greet?.end(); this.stall?.end(); this.halt?.end(); this.daily?.clear(); this.pranks?.clear(); this.notice?.clear();
    this.stage.reset();
    this.time = 0; this.presses = []; this.spamCd = 0;
    this.lobbyTick = 0; this.lobbyCd = 2;
    this.away = { t: 0, stage: 0, svc: null };
    this.informer = null; this.informCd = 0;
    this.guardHeat = 0; this.guardBusy = false;
    this.staffHits = { guard: 0, boss: 0 };
    this.viral = false; this.micUses = 0; this.lastMicLobby = '';
    this.s.crowd.onSeated = (c) => this.#onSeated(c);
    Object.defineProperty(this.s, 'reactionLog', { get: () => this.log, configurable: true }); // 測試工具（tools/monkey.mjs）在讀
  }

  get ledger() { return this.s.ledger; }
  // 舊介面：測試工具還在讀 reactionLog／kinds
  get log() { return this.ledger.timeline.map((e) => ({ type: e.kind, who: e.who ?? '', min: Math.round(e.min) })); }
  get kinds() { return new Set(this.ledger.timeline.map((r) => r.kind)); }
  record(kind, who = '') { this.ledger.log(kind, '', { who }); }

  // ---------- 個性（不顯示） ----------
  traitsOf(person, info = {}) {
    let t = this.traits.get(person);
    if (t) return t;
    const arch = info.arch ?? 'uncle', emo = info.emo ?? '';
    const hot = TEMPER[emo] ?? rnd(0.2, 0.7);
    const fragile = info.protected ? 0.9 : arch === 'grandma' || arch === 'scam_victim' ? 0.7 : /眼眶|快哭/.test(emo) ? 0.75 : rnd(0.05, 0.25);
    t = {
      temper: clamp01(hot + rnd(-0.1, 0.1)),
      patience: clamp01(1 - hot + rnd(-0.15, 0.15)),
      fragile: clamp01(fragile + rnd(-0.05, 0.05)),
      humor: clamp01((HUMOR[arch] ?? 0.25) + rnd(-0.15, 0.2)),
      phoneHappy: clamp01((PHONE[arch] ?? 0.2) + rnd(-0.2, 0.2)),
    };
    this.traits.set(person, t);
    return t;
  }
  custTraits(c) { return this.traitsOf(c.person, { arch: c.event?.arch, emo: c.event?.emo, protected: c.event?.protected }); }
  isFragileCust(c) { return guarded(c, this.custTraits(c).fragile); } // 規則在 guarded.js，全遊戲同一套
  archOf(c) { const a = c.event?.arch; return HIT[a] ? a : 'uncle'; }

  // ---------- 小工具 ----------
  #head(p) { return p.getHeadPosition(new THREE.Vector3()); }
  #say(person, name, text, { interrupt = true, ...o } = {}) {
    return this.s.voice.say({ name, text, person, interrupt, gone: person && (() => !person.group.parent), ...o });
  }
  #later(sec, fn) { return this.stage.later(sec, fn); }
  #watch(person, sec) { this.stage.watch(person, sec); }
  #move(person, points, speed, cb, after = 'idle') { return this.stage.move(person, points, speed, cb, after); }
  #name(c) { return whoIs(c); }
  nameOf(c) { return this.#name(c); }
  // mayhem/catch.js（客人接住丟回來那一段）要用的幾個入口
  say(person, name, text, o) { return this.#say(person, name, text, { ...(o?.interrupt !== false && { tier: 'A' }), ...o }); } // 正在跟你對丟、對罵的人：當成在跟你互動
  later(sec, fn) { return this.#later(sec, fn); }
  guardReport(by, o) { return this.#guardReport(by, o); }
  // 小搗蛋第一次襄理不會知道，同一招玩第二次才記他一筆（他的耐性整班只有那麼多）
  #again(kind) { return this.ledger.count(kind) >= 1 ? { boss: 1 } : {}; }
  #fill(text, c, kind) { return text.replace('{n}', this.#name(c)).replace('{o}', OBJ_NAME[kind] ?? '東西'); }
  #atWindow(c) { return this.s.svc?.customer === c && this.s.svc.arrived; }
  #restAction(c) { return this.#atWindow(c) ? 'idle' : c.idleAction ?? 'idle'; }
  #takeProj(proj) {
    if (!proj?.mesh) return;
    const L = this.s.projectiles.list, i = L.indexOf(proj);
    if (i >= 0) L.splice(i, 1);
    this.s.scene.remove(proj.mesh);
  }

  // 每幀
  tick(dt) {
    this.mayhem.update(dt);
    this.time += dt;
    if (this.spamCd > 0) this.spamCd -= dt;
    if (this.informCd > 0) this.informCd -= dt;
    this.stage.tick(dt, this.s.camera.position);
    this.rage?.tick(dt); this.greet?.tick(dt); this.stall?.tick(dt); this.halt?.tick(dt); this.daily?.tick(dt); this.pranks?.tick(dt); this.notice?.tick(dt);
    if (this.s.phase !== 'shift' && this.s.phase !== 'closing') return;
    this.#tickAway(dt);
    this.#tickInformer(dt);
    this.lobbyTick -= dt; this.lobbyCd -= dt;
    if (this.lobbyTick <= 0) { this.lobbyTick = 0.4; this.#tickLobby(); }
  }

  // ---------- 被打倒在地上：事件簿記一筆 ----------
  // 只記「誰、被什麼打倒」，給日報用；不帶 boss 權重、不算客訴，結局和襄理都不看這一筆。
  // type：pratfall 跌坐｜flat 整個人倒下｜trip 往前趴。by：{ obj 丟過去的東西 } 或 { person 倒下來撞到他的人 }
  knockedDown(person, type, by = null) {
    const who = this.#whoIs(person);
    if (!who) return;
    const pad = (n) => (/^[A-Za-z0-9]/.test(n) ? ' ' : '') + n + (/[A-Za-z0-9]$/.test(n) ? ' ' : ''); // A12 這種英數名字前後空一格
    const how = type === 'pratfall' ? '跌坐在地上' : type === 'trip' ? '往前趴在地上' : '整個人倒在地上';
    const from = by?.person ? this.#whoIs(by.person) : null;
    const text = (from ? `${pad(who)}被倒下來的${pad(from)}撞倒，${how}` : `${pad(who)}被${OBJ_NAME[by?.obj] ?? '東西'}打倒，${how}`).trim();
    this.ledger.log('knockdown', text, { who, obj: by?.obj ?? null, by: from, how: type });
  }

  #whoIs(person) {
    const s = this.s;
    if (!person) return null;
    if (person === s.coworker) return '珮珮姐';
    if (person === s.boss) return '林襄理';
    if (person === s.guard) return '警衛阿龍';
    const officer = s.police?.nameOf?.(person);
    if (officer) return officer;
    const c = s.crowd.list.find((x) => x.person === person);
    if (c) return this.#name(c);
    if (s.errand?.npc?.person === person) return '大廳那位客人'; // 外場任務的人沒有號碼牌
    return null;
  }

  // ---------- 被丟到：客人 ----------
  hitCustomer(c, { atWindow = false, kind = 'ticket', stampFace = false, proj = null } = {}) {
    const t = this.custTraits(c), name = this.#name(c), arch = this.archOf(c);
    const cls = stampFace ? 'face' : OBJ[kind] ?? 'light';
    const hard = cls === 'heavy' || cls === 'face';
    c.hits = (c.hits ?? 0) + 1; feel(this.s, c.person, stampFace ? 'face' : 'throw');
    const fragile = this.isFragileCust(c); // 長輩外型的也算（guarded.js），不是只看個性
    const what = stampFace ? `把${kind === 'stamp' ? '核准章' : '退件章'}蓋在 ${name} 額頭上` : `用${OBJ_NAME[kind] ?? '東西'}丟中 ${name}`;
    this.ledger.log(fragile ? 'hurt' : 'throw_hit', what, { who: name, arch, obj: kind, cls, nth: c.hits });
    this.k.snap?.(what);
    const seen = this.s.witness(fragile ? 'hurt' : 'throw_hit', c.pos, { radius: 9, except: c });
    this.#rings(c, seen, { heavy: hard, fragile });
    if (fragile || stampFace) this.s.police?.struckPerson?.(); // 弱勢的人被打到（彈到的也算）、蓋章在額頭：都算對人動手
    this.s.police?.incident({ fragile, heavy: hard, who: name });
    if (kind === 'coinbag') this.#coinsSpill(c);
    this.notice?.more.pelt(c); // 連續丟同一個人：一次比一次大
    const play = this.s.sceneplay; if (play?.on && play.c === c && play.warm && t.fragile < 0.6) return; // 戲裡的好人被丟：他自己有寫好的那幾句，不要又去抄你名牌、氣得走人
    this.mayhem.catches?.sawMore(c); // 還在等你給交代的人看到你又去丟別人，不管丟的是好人還是奧客
    const nice = this.daily?.wrong(c, { atWindow, kind, heavy: hard }); if (nice === true) return; // 日常的好人：先替你找理由，再來才是受傷（daily.js）
    if (this.rage?.hit(c, { hard, by: stampFace ? 'face' : 'throw' })) return; // 惹毛了：不走下面的反應表
    if (this.mayhem.catches?.hitAgain(c)) return; // 剛接住丟回來、還在氣頭上又被丟：這次真的報警
    if (c.informing) return this.#informerHit(c);
    if (fragile) return this.#hurt(c, atWindow, cls, nice?.say);
    const row = HIT[arch][cls], n = Math.min(c.hits - 1, row.length - 1);
    const cell = stampFace && kind === 'stamp' && /退件/.test(row[n].say) ? row.find((x) => !/退件/.test(x.say)) ?? row[n] : row[n]; // 蓋的是核准章：不會唸「退件」
    this.#verb(cell, c, { atWindow, kind, proj });
  }

  // 一格反應：動詞＋一句話＋事件簿
  #verb(cell, c, { atWindow = this.#atWindow(c), kind = 'ticket', proj = null } = {}) {
    const p = c.person, name = this.#name(c), s = this.s;
    if (/繳。/.test(cell.say) && !/繳/.test(bizOf(c.event))) cell = { ...cell, say: '不用了。我換一家。' }; // 他不是來繳費的
    if (cell.say?.includes('{o}')) cell = { ...cell, say: this.#fill(cell.say, c, kind) }; // 台詞裡的東西照實際丟的講
    const spice = c.hits ? Math.min(3, 1 + c.hits) : 0; // 真的被你丟到才會罵出來，越丟罵越重
    const say = (text = cell.say, d = 0.7) => this.#later(d, () => this.#say(p, name, text, { hit: true, spice, chance: 0.5, mood: spice ? 'furious' : undefined }));
    const log = (extra = {}) => this.ledger.log('react', this.#fill(cell.log, c, kind), { who: name, verb: cell.v, ...extra });
    const rest = (sec) => this.#later(sec, () => { if ((c.state === 'waiting' && !c.informing) || this.#atWindow(c)) p.setAction(this.#restAction(c)); });
    const patience = (d) => { const svc = s.svc; if (svc?.customer === c) svc.patience = Math.max(0.05, svc.patience - d); };
    switch (cell.v) {
      case 'pocket': // 撿起來看一看，收進口袋
        act(p, 'pick_up', 'beg'); p.setExpression('neutral');
        this.#later(1.0, () => this.#takeProj(proj));
        say(cell.say, 1.3); rest(3.6); log();
        break;
      case 'toGuard': // 去找警衛（在窗口的用喊的，警衛走過來）
        p.setExpression('angry');
        log();
        if (atWindow || c.state !== 'waiting' || this.informer) { act(p, 'angry_point'); say(); this.#guardReport(c, { come: true }); rest(4); } else this.#walkToGuard(c, cell.say);
        patience(0.2);
        break;
      case 'gossip': { // 轉頭跟旁邊的人講，一路傳出去
        act(p, 'whisper', 'angry_point'); p.setExpression('shocked');
        say(); log(); rest(4.5);
        const others = s.crowd.list.filter((o) => o !== c && o.state === 'waiting' && !o.informing).sort((a, b) => a.pos.distanceTo(c.pos) - b.pos.distanceTo(c.pos)).slice(0, 5);
        others.forEach((o, i) => this.#later(1.4 + i * 0.7, () => {
          if (o.state !== 'waiting' || o.informing) return;
          act(o.person, 'whisper', 'idle'); o.person.setExpression(i % 2 ? 'shocked' : 'angry'); this.#watch(o.person, 5);
          o.saw ??= {}; o.saw.throw_hit = (o.saw.throw_hit ?? 0) + 1; // 聽說的也算
          if (i === 1) this.#say(o.person, this.#name(o), pickOne(LINES.whisper), { interrupt: false, mood: 'whisper' });
          this.#later(4, () => { if (o.state === 'waiting' && !o.informing) o.person.setAction(o.idleAction ?? 'idle'); });
        }));
        patience(0.15);
        break;
      }
      case 'confiscate': // 沒收，放進包包
        act(p, 'pick_up', 'beg'); p.setExpression('smug');
        this.#later(0.9, () => this.#takeProj(proj));
        say(cell.say, 1.2); rest(3.5); log();
        break;
      case 'film': // 拿手機錄
        this.#film(c);
        say(); log(); patience(0.05);
        break;
      case 'selfie':
        act(p, 'film', 'phone'); p.setExpression('happy'); c.filming = true;
        this.ledger.log('filmed', `${name} 把額頭上的章拍下來發限動`, { who: name, stamp: true });
        this.#afterFilmed();
        say(); log(); rest(5);
        break;
      case 'catch': // 接住收下
        act(p, 'cheer', 'wave'); p.setExpression('happy');
        this.#takeProj(proj);
        say(cell.say, 0.4); rest(2.6); log();
        break;
      case 'throwBack':
        p.setExpression(cell.happy ? 'happy' : 'angry');
        // 撿起打到他的那個東西，蓄力丟回來（跟接住丟回來同一套，躲得掉）；那一包還沒載到才用舊的紙團
        if (!this.mayhem.catches?.pickAndThrow(c, proj, { say: cell.say })) {
          this.#takeProj(proj);
          this.#later(0.5, () => { this.#throwBack(p); this.#say(p, name, cell.say); });
          rest(2.4);
        }
        log(); patience(cell.happy ? 0 : 0.1);
        break;
      case 'encore': // 還想要
        act(p, 'clap', 'cheer'); p.setExpression('happy');
        say(); rest(3); log();
        break;
      case 'eatIt':
        act(p, 'eat', 'nose_pick'); p.setExpression('bored');
        say(cell.say, 1.0); rest(4); log();
        break;
      case 'helmet':
        act(p, 'shrug'); p.setExpression('neutral');
        this.#later(0.5, () => s.audio.play('hit_soft', { at: this.#head(p) }));
        say(); rest(2.6); log();
        break;
      case 'note': // 不吵，把你記下來
        act(p, cell.photo ? 'film' : 'write', 'phone'); p.setExpression('neutral');
        say(cell.say, 1.0); rest(5); log();
        s.audio.play(cell.photo ? 'phone_notify' : 'pen_scribble', { at: this.#head(p), volume: 0.5 });
        if (cell.call0800) this.#call0800(c, cell.call0800, cell.gripe);
        if (cell.slipLater) this.#slipLater(c, cell.slipLater, '櫃員朝客戶丟東西，有記錄時間');
        break;
      case 'watch': // 看錶，冷冷一句
        act(p, 'check_watch', 'arms_crossed'); p.setExpression('bored');
        say(cell.say, 1.1); rest(5); log();
        if (cell.call0800) this.#call0800(c, cell.call0800, cell.gripe);
        break;
      case 'callMgr': // 直接打給經理，襄理跑出來鞠躬
        p.setAction('phone'); p.setExpression('angry');
        s.audio.play('phone_dial', { at: this.#head(p), volume: 0.6 });
        say(cell.say, 0.9); log({ boss: cell.boss ?? 2 });
        this.#later(4.2, () => this.#bossComes('經理打電話下來了'));
        rest(8); patience(0.1);
        break;
      case 'tidy': // 擺回去、對齊，繼續做自己的事
        act(p, 'pick_up', 'beg'); p.setExpression('neutral');
        this.#later(0.9, () => {
          if (proj?.mesh) { // 東西整整齊齊放回櫃檯上
            const L = s.projectiles.list, i = L.indexOf(proj); if (i >= 0) L.splice(i, 1);
            const b = s.branch.anchors.docSpot;
            proj.mesh.position.set(b.x - 0.42, b.y + 0.02, b.z - 0.12); proj.mesh.rotation.set(0, 0, 0);
            s.leaving.add(proj.mesh); this.#later(12, () => { s.scene.remove(proj.mesh); s.leaving.delete(proj.mesh); });
          }
          if ((c.state === 'waiting' && !c.informing) || this.#atWindow(c)) act(p, 'write', 'idle');
        });
        say(cell.say, 1.4); rest(5); log();
        break;
      case 'ignore': // 完全沒感覺
        p.setAction('angry_point'); p.setExpression('smug');
        say(cell.say, 0.3); rest(3); log();
        break;
      case 'cower': { // 捂頭蹲下，旁邊的人去扶
        act(p, 'cower', 'stunned'); p.setExpression('dizzy');
        say(); log();
        const helper = this.#nearest(c, 6);
        if (helper) {
          helper.goTo(s.crowd.route(helper.pos, c.pos.clone().add(V(rnd(-0.5, 0.5), -0.7))), () => {
            if (helper.state !== 'waiting') return;
            act(helper.person, 'beg'); helper.person.setExpression('shocked');
            this.#say(helper.person, this.#name(helper), pickOne(LINES.helpUp), { interrupt: false });
            this.#later(4.5, () => s.crowd.sendHome(helper));
          });
        }
        rest(5); patience(0.25);
        break;
      }
      case 'wipe':
        act(p, 'pick_up', 'beg'); p.setExpression('sad');
        say(cell.say, 1.0); rest(4); log(); patience(0.15);
        break;
      case 'rub':
        act(p, 'nose_pick', 'stunned'); p.setExpression('angry');
        say(cell.say, 1.0); rest(4); log(); patience(0.2);
        break;
      case 'slam':
        p.setAction('slam_counter'); p.setExpression('furious');
        s.audio.play('slap', { at: this.#head(p) });
        say(cell.say, 0.5); rest(3.5); log(); patience(0.25);
        s.witness('yelled', c.pos, { radius: 8, except: c });
        break;
      case 'bill': // 當場要你賠
        act(p, 'point_down', 'angry_point'); p.setExpression('angry');
        say(); rest(4); log();
        this.ledger.complaint('衣服被行員的便當弄髒，要求賠償', { who: name, via: '當場' });
        patience(0.2);
        break;
      case 'demandBoss':
        p.setAction('angry_point'); p.setExpression('furious');
        say(cell.say, 0.6); log({ boss: 2 });
        this.#later(3.2, () => this.#bossComes('客人要找主管'));
        rest(7); patience(0.2);
        break;
      case 'call110': // 當場報警
        if (s.police?.aware) { // 警察已經在現場：直接指給他看；在路上：錄你等他來
          const here = s.police.present; p.setExpression('angry'); act(p, here ? 'angry_point' : 'film', here ? 'arms_crossed' : 'film');
          if (here) { say('是他先拿東西丟我的！你問他！', 0.9); this.ledger.log('react', `${name} 指著你，跟員警告狀`, { who: name, verb: 'tell', boss: 1 }); s.police.call('report', { who: name, text: `${name} 當面跟員警說你拿東西丟人` }); } else log();
          rest(7); break;
        }
        p.setAction('phone'); p.setExpression('angry');
        s.audio.play('phone_dial', { at: this.#head(p), volume: 0.6 });
        say(cell.say, 0.9); log();
        s.police?.call('report', { who: name, text: `${name} 報警說行員拿東西丟人` });
        rest(7);
        break;
      case 'leave':
      default:
        p.setExpression('furious');
        say(cell.say, 0.4); log();
        if (cell.slip) this.#slipLater(c, [5, 9], cell.slip);
        if (cell.back && s.minutes < 15 * 60 + 8) this.#comeBackLater(c);
        if (this.#atWindow(c)) this.#later(1.6, () => { if (this.#atWindow(c)) this.k.endService({ angry: true }); });
        else if (c.state === 'waiting' || c.state === 'visitor') this.#later(1.6, () => { if (c.state === 'waiting' || c.state === 'visitor') s.crowd.leave(c, { angry: true }); });
        break;
    }
  }

  // 拿手機錄。兩支影片以上就會被貼出去。
  #film(c) {
    const p = c.person, name = this.#name(c);
    act(p, 'film', 'phone'); p.setExpression('smug');
    if (!c.filming) { c.filming = true; this.ledger.log('filmed', `${name} 把你錄下來了`, { who: name }); }
    this.#afterFilmed();
  }
  film(c) { this.#film(c); }

  #afterFilmed() {
    if (this.viral || this.ledger.count('filmed') < 2) return;
    this.viral = true;
    this.ledger.later(rnd(3, 5), () => {
      this.ledger.log('viral', '影片被貼上爆料社團：「桂圓銀行行員丟客人」', { boss: 2 });
      // 大廳裡滑手機的人抬頭看你
      const s = this.s;
      s.audio.play('cell_alert', { volume: 0.7 });
      const watchers = s.crowd.list.filter((o) => o.state === 'waiting' && !o.informing && this.custTraits(o).phoneHappy > 0.4).slice(0, 4);
      watchers.forEach((o, i) => this.#later(i * 0.6, () => { if (o.state !== 'waiting') return; o.person.setAction('phone'); o.person.setExpression('shocked'); this.#watch(o.person, 6); o.recognises = true; }));
      if (watchers[0]) this.#later(1.2, () => this.#say(watchers[0].person, this.#name(watchers[0]), '欸……這個是不是我們這間？就是 3 號那個欸。', { interrupt: false }));
    });
  }

  // 新進來的客人：影片傳開之後會認得你
  #onSeated(c) {
    if (!this.viral || Math.random() > 0.6 || this.isFragileCust(c)) return;
    c.recognises = true;
    this.#watch(c.person, 4);
    act(c.person, 'film', 'phone');
    this.#later(0.8, () => { if (c.state === 'waiting') this.#say(c.person, this.#name(c), pickOne(LINES.recognise), { interrupt: false }); });
    this.#later(5, () => { if (c.state === 'waiting' && !c.informing) c.person.setAction(c.idleAction ?? 'idle'); });
  }

  // 過幾分鐘（遊戲時間）客服專線的客訴才進來
  #call0800(c, [a, b], gripe = '櫃員朝客戶丟東西，態度惡劣') {
    const name = this.#name(c);
    this.ledger.later(rnd(a, b), () => this.ledger.complaint(gripe, { who: name, via: '0800' }), 'call0800');
  }

  #slipLater(c, [a, b], text) {
    const name = this.#name(c);
    this.ledger.later(rnd(a, b), () => this.ledger.complaint(text, { who: name, via: '意見表' }), 'slip');
  }

  // 被氣走的人，過一陣子帶家人回來理論
  #comeBackLater(c) {
    const arch = this.archOf(c), name = this.#name(c);
    this.ledger.later(rnd(6, 9), () => this.comeBack(arch, name), 'comeback');
  }

  comeBack(arch, name) {
    const s = this.s;
    if (s.phase !== 'shift' || s.minutes > 15 * 60 + 20) return;
    const go = s.ok('family'); if (go < 1) { if (!go) this.ledger.later(0.1, () => this.comeBack(arch, name), 'comeback'); return; }
    const who = s.crowd.visitor(arch, { who: name, x: -1 });
    const kin = s.crowd.visitor('office', { who: `${name} 的家人`, x: 1 });
    who.kin = kin.kin = true; who.hits = 1; kin.speed = who.speed = 1.6;
    s.refreshTargets?.();
    this.ledger.log('comeback', `被你丟走的 ${name} 帶著家人回來`, { who: name });
    const spot = V(1.6, -2.3);
    const door = s.branch.anchors.entrance;
    kin.goTo([V(1, -16), door, ...s.crowd.route(door, spot.clone().add(V(0.7, 0.1)))], () => { if (kin.state !== 'visitor') return; kin.face(-0.5); kin.person.setExpression('angry'); act(kin.person, 'hands_hips', 'arms_crossed'); });
    who.goTo([V(-1, -16), door, ...s.crowd.route(door, spot)], () => {
      if (who.state !== 'visitor') return;
      who.face(-0.5); who.person.setAction('angry_point'); who.person.setExpression('furious');
      this.#say(who.person, name, '就是他！3 號那個！');
      this.#later(2.6, () => { if (kin.state === 'visitor') this.#say(kin.person, kin.label, '我家人說你拿東西丟他？監視器調出來，現在。'); });
      this.#later(5.5, () => {
        if (kin.state !== 'visitor') return;
        if (Math.random() < 0.5 && !s.police?.busy && !s.police?.aware) {
          kin.person.setAction('phone');
          this.#say(kin.person, kin.label, '喂，我要報案。');
          s.police?.call('report', { who: name, text: `${name} 的家人報警` });
        } else {
          this.ledger.complaint('家屬到場要求調監視器', { who: name, via: '當場' });
          this.#bossComes('家屬來了');
        }
      });
      this.#later(16, () => { if (who.state === 'visitor') s.crowd.leave(who, { angry: true }); if (kin.state === 'visitor') s.crowd.leave(kin, { angry: true }); });
    });
  }

  // 脆弱的人：只有受傷的反應，旁人圍過來，警衛和警察都會來
  // 他是哪一種不該欺負的人（只決定後果長什麼樣，不顯示）
  #hurtKind(c) {
    const e = c.event ?? {};
    if (e.arch === 'grandma') return 'elder';
    if (/抱小孩/.test(e.who ?? '')) return 'mom';
    if (e.arch === 'delivery') return 'migrant';
    if (e.cat === '關懷提問與阻詐') return 'scam';
    return 'teary';
  }

  #hurt(c, atWindow, cls = 'light', own = null) { // own：他自己的那一句（日常的客人）
    const p = c.person, name = this.#name(c), s = this.s;
    c.hurt = (c.hurt ?? 0) + 1;
    const h = HURT[this.#hurtKind(c)];
    const again = c.hurt > 1 || cls === 'heavy';
    p.setExpression('crying'); act(p, again ? 'cower' : h.act, 'stunned');
    this.#later(0.7, () => this.#say(p, name, own ?? h.say[Math.min(c.hurt - 1, h.say.length - 1)]));
    this.ledger.log('react', h.log.replace('{n}', name), { who: name, verb: 'hurt', boss: 2, cry: /哭/.test(h.log), bad: /哭/.test(h.log) }); // bad：日報寫紅字
    this.#bystanders(c.pos, c, h.by);
    this.#guardComes(c.pos, true);
    s.audio.play('crowd_boo');
    // 有人看不下去報警；欺負老人小孩的，員警來了直接從抄資料開始
    this.#later(2.2, () => s.police?.call('hurt', { who: name, text: h.police, jump: h.jump || again ? 1 : 0, elder: this.#hurtKind(c) === 'elder' }));
    this.ledger.later(rnd(4, 7), () => this.ledger.complaint(h.text, { who: name, via: h.via }), 'hurt_later');
    if (again || h.leave) {
      const d = h.leave && !again ? 4.2 : 2.8;
      if (atWindow && s.svc?.customer === c) this.#later(d, () => { if (s.svc?.customer === c) this.k.endService({ angry: true }); });
      else if (c.state === 'waiting') this.#later(d, () => { if (c.state === 'waiting' && !c.informing) s.crowd.leave(c, { angry: true }); });
    }
  }

  // 外場的人被丟（不是排隊的客人，例如補摺機前的阿嬤）
  hurtPerson(person, name, at, grandma = true) {
    person.setExpression('crying'); act(person, 'cower', 'beg');
    this.ledger.log('hurt', `用東西丟中${name}`, { who: name });
    this.ledger.log('react', `${name}哭了，旁邊的人圍過來`, { who: name, verb: 'hurt', boss: 2, bad: true, cry: true });
    this.s.witness('hurt', at, { radius: 9 });
    this.#later(0.7, () => this.#say(person, name, pickOne((grandma ? HURT.elder : HURT.teary).say)));
    this.#bystanders(at, null);
    this.#guardComes(at, true);
    this.s.audio.play('crowd_boo');
    this.s.police?.incident({ fragile: true, who: name });
    this.#later(2.2, () => this.s.police?.call('hurt', { who: name, text: '有人報警說行員欺負老人家', jump: 1, elder: grandma }));
  }

  #nearest(c, max = 6) {
    return this.s.crowd.list.filter((o) => o !== c && o.state === 'waiting' && !o.informing && o.pos.distanceTo(c.pos) < max)
      .sort((a, b) => a.pos.distanceTo(c.pos) - b.pos.distanceTo(c.pos))[0] ?? null;
  }

  #bystanders(pos, except, lines = LINES.bystander) {
    const near = this.s.crowd.list.filter((o) => o !== except && o.state === 'waiting' && !o.informing && o.pos.distanceTo(pos) < 9)
      .sort((a, b) => a.pos.distanceTo(pos) - b.pos.distanceTo(pos)).slice(0, 3);
    near.forEach((o, i) => {
      o.person.setExpression('shocked');
      this.#watch(o.person, 6);
      if (i === 0 && pos.z < -0.8) {
        // 最近的那位走過去關心
        const to = pos.clone().add(V(rnd(-0.6, 0.6), -0.7));
        o.goTo(this.s.crowd.route(o.pos, to), () => {
          if (o.state !== 'waiting') return;
          o.person.setAction('angry_point');
          this.#say(o.person, this.#name(o), pickOne(lines), { interrupt: false });
          this.#later(5, () => this.s.crowd.sendHome(o));
        });
      } else {
        o.person.setAction('angry_point');
        this.#later(5, () => { if (o.state === 'waiting' && !o.informing) o.person.setAction(o.idleAction ?? 'idle'); });
      }
    });
  }

  // ---------- 有人看到 ----------
  // 近的嚇到（躲、拍），中間的轉頭、交頭接耳，遠的沒注意。有人會起身去找警衛。
  #rings(victim, seen, { heavy = false, fragile = false } = {}) {
    const at = victim.pos, near = [], mid = [];
    for (const o of seen) {
      if (o.state !== 'waiting' || o.informing) continue;
      const d = o.pos.distanceTo(at);
      if (d < 3.2) near.push(o); else if (d < 7.5) mid.push(o);
    }
    let filmers = 0;
    near.forEach((o, i) => {
      const t = this.custTraits(o), p = o.person;
      this.#watch(p, 4 + Math.random() * 2);
      if (t.phoneHappy > 0.62 && !fragile && filmers < 1 && !o.filming && Math.random() < (heavy ? 0.6 : 0.35)) {
        filmers++;
        this.#later(0.5, () => { if (o.state === 'waiting') this.#film(o); });
        this.#later(6, () => { if (o.state === 'waiting' && !o.informing) p.setAction(o.idleAction ?? 'idle'); });
        return;
      }
      p.setExpression('shocked');
      act(p, heavy ? 'cower' : 'hit_react', 'stunned');
      if (i === 0) this.#later(0.35, () => this.#say(p, this.#name(o), pickOne(LINES.nearShock), { interrupt: false, spice: fragile ? 0 : heavy ? 2 : 1, by: true, chance: 0.6, mood: 'scared' }));
      this.#later(2.4, () => { if (o.state === 'waiting' && !o.informing) p.setAction(o.idleAction ?? 'idle'); });
    });
    mid.forEach((o, i) => {
      this.#watch(o.person, 3 + Math.random() * 2);
      if (i % 2 === 0) {
        this.#later(0.8 + i * 0.25, () => {
          if (o.state !== 'waiting' || o.informing) return;
          act(o.person, 'whisper', 'idle');
          this.#later(3, () => { if (o.state === 'waiting' && !o.informing) o.person.setAction(o.idleAction ?? 'idle'); });
        });
      }
    });
    if (near.length + mid.length) this.s.audio.play('crowd_gasp');
    if (!fragile) this.#maybeInform([...near, ...mid]);
  }

  // 目擊者起身去找警衛（或襄理）。玩家可以：叫到他的號、走過去擋他、或是丟他（那就更糟）。
  #maybeInform(witnesses) {
    if (this.informer || this.informCd > 0 || this.s.phase !== 'shift') return;
    const cand = witnesses.filter((o) => o.state === 'waiting' && !o.informed && !this.isFragileCust(o) && this.custTraits(o).humor < 0.62);
    if (!cand.length) return;
    const c = pickOne(cand);
    const sawN = (c.saw?.throw_hit ?? 0) + (c.saw?.hurt ?? 0) * 2;
    if (Math.random() > 0.08 + 0.18 * sawN) return;
    this.startInformer(c);
  }

  #informTarget(toBoss) { return toBoss ? V(-4.2, -1.6) : GUARD_HOME.clone().add(V(-0.9, 0.5)); }

  startInformer(c, { toBoss = this.guardBusy } = {}) {
    const name = this.#name(c), s = this.s;
    if (s.bossAway) toBoss = false; // 襄理請假：告狀只能找警衛
    this.informer = { c, near: 0, toBoss };
    c.informing = true; c.informed = true;
    c.person.setExpression('angry');
    this.#say(c.person, name, pickOne(LINES.informGo), { interrupt: false });
    this.ledger.log('informer_go', `${name} 起身去找${toBoss ? '襄理' : '警衛'}`, { who: name });
    c.speed = 0.95; // 走得不快：你來得及叫他的號、或走過去攔
    c.goTo(s.crowd.route(c.pos, this.#informTarget(toBoss)), () => this.#informerArrive(c));
  }

  #tickInformer(dt) {
    const inf = this.informer; if (!inf) return;
    const c = inf.c, s = this.s;
    if (c.state !== 'waiting') { // 被叫號叫走了（或走掉了）
      c.informing = false; this.informer = null; this.informCd = 12;
      if (c.state === 'called') this.ledger.log('informer_called', `${this.#name(c)} 走到一半被叫號，轉身去了櫃檯`, { who: this.#name(c) });
      return;
    }
    if (inf.hit) return;
    // 玩家走到他面前擋住
    const d = Math.hypot(s.player.pos.x - c.pos.x, s.player.pos.z - c.pos.z);
    if (d < 1.5 && s.player.pos.z < -0.9) {
      if (inf.near === 0) { c.path = []; c.person.setAction('arms_crossed'); c.person.lookAt(s.camera.position); }
      inf.near += dt;
      if (inf.near > 1.3) {
        c.informing = false; this.informer = null; this.informCd = 18;
        c.person.lookAt(null); c.person.setExpression('bored');
        this.#say(c.person, this.#name(c), pickOne(LINES.informStop));
        this.ledger.log('informer_stopped', `${this.#name(c)} 本來要去告狀，被你走過去攔下來`, { who: this.#name(c) });
        this.#later(1.4, () => s.crowd.sendHome(c));
      }
    } else if (inf.near > 0 && !c.path.length) {
      // 你走開了，他繼續走
      inf.near = 0; c.person.lookAt(null);
      c.goTo(s.crowd.route(c.pos, this.#informTarget(inf.toBoss)), () => this.#informerArrive(c));
    }
  }

  // 去告狀的路上又被你丟：用跑的，後果加倍
  #informerHit(c) {
    const name = this.#name(c);
    c.person.setExpression('furious');
    this.#say(c.person, name, pickOne(LINES.informRun));
    this.ledger.log('react', `${name} 去告狀的路上又被你丟，邊跑邊喊警衛`, { who: name, verb: 'informRun', bad: true });
    if (this.informer?.c === c) this.informer.hit = true;
    else this.informer = { c, near: 0, toBoss: false, hit: true };
    c.person.lookAt(null);
    c.goTo(this.s.crowd.route(c.pos, this.#informTarget(this.informer.toBoss)), () => this.#informerArrive(c), { run: true });
  }

  #informerArrive(c) {
    const inf = this.informer;
    if (!inf || inf.c !== c || c.state !== 'waiting') return;
    const s = this.s, name = this.#name(c);
    this.informer = null; c.informing = false; c.running = false; this.informCd = 25;
    c.person.setAction('angry_point');
    if (inf.toBoss) {
      c.face(Math.PI / 2 + 0.6);
      this.#say(c.person, name, '你們主管在嗎？我要講一下 3 號那個行員。');
      this.ledger.complaint('目擊行員拿東西丟客人，直接找襄理反映', { who: name, via: '當場' });
      this.#later(2.5, () => { if (!c.dead) this.#bossComes('有客人到辦公室門口反映'); });
    } else {
      faceTo(c.person, s.guard.group.position); c.targetYaw = c.person.group.rotation.y;
      this.#say(c.person, name, inf.line ?? pickOne(LINES.informTell));
      this.ledger.log('informer_told', `${name} 跟警衛講了`, { who: name });
      this.#later(2.4, () => this.#guardReport(c, { come: true, extra: inf.hit ? 1 : 0 }));
    }
    this.#later(4.5, () => s.crowd.sendHome(c));
  }

  // 坐著的客人自己拿東西走去找警衛
  #walkToGuard(c, line) {
    c.informing = true; c.informed = true;
    this.informer = { c, near: 0, toBoss: false, line };
    c.speed = 1.2;
    c.goTo(this.s.crowd.route(c.pos, this.#informTarget(false)), () => this.#informerArrive(c));
  }

  // 警衛接到通報：先喊一聲、再走過來站著看、第三次用對講機請派出所來
  // TODO: 待真櫃員校對——駐衛警實際的通報流程（這裡是：口頭提醒 → 到場盯 → 請派出所）
  #guardReport(by, { come = false, extra = 0 } = {}) {
    if (by?.dead) return; // 話還沒講完人就倒下了
    const s = this.s, g = s.guard;
    this.guardHeat += 1 + extra;
    const lv = this.guardHeat, who = this.#name(by);
    if (lv <= 1) {
      this.#watch(g, 5);
      this.#later(0.8, () => this.#say(g, '警衛阿龍', '3 號的！客人說你丟東西？好好講嘛。', { interrupt: false }));
      this.ledger.log('guard_report', '警衛阿龍朝櫃檯喊了一聲，要你好好講', { who });
      if (come) this.#guardComes(V(0.9, -1.6), false, 6, null);
    } else if (lv === 2) {
      this.ledger.log('guard_report', '警衛阿龍走到櫃檯旁邊站著，盯著你看', { who });
      this.#guardComes(V(1.3, -1.5), false, 16, '同一個窗口第二次了喔。我站這邊看。');
    } else if (s.police?.aware) { // 警察在場或在路上：不用再叫
      const here = s.police.present;
      this.ledger.log('guard_report', here ? '警衛阿龍指著 3 號櫃檯給員警看' : '警衛阿龍站到櫃檯旁邊，等員警到', { who, boss: 1 });
      if (here) { this.#watch(g, 6); act(g, 'angry_point', 'arms_crossed'); s.police.call('guard', { who: '警衛阿龍', text: '警衛當面跟員警說是 3 號櫃檯' }); } else this.#guardComes(V(1.3, -1.5), false, 12, null);
    } else {
      this.ledger.log('guard_report', '警衛阿龍用對講機請派出所派人過來', { who, boss: 1 });
      s.audio.play('walkie_talkie', { at: g.group.position });
      this.#watch(g, 6);
      this.#say(g, '警衛阿龍', '學長，桂圓銀行這邊，麻煩派人過來一下。對，是行員。', { interrupt: false });
      s.police?.call('guard', { who: '警衛阿龍', text: '警衛請派出所派人過來' });
    }
  }

  // 警衛走過來盯你
  #guardComes(pos, protect = false, stay = 7, line = undefined) {
    const g = this.s.guard;
    if (this.guardBusy) { if (protect) this.s.voice.say({ group: 'guard_protect', person: g, name: '警衛阿龍', interrupt: false }); return; }
    this.guardBusy = true;
    const spot = V(THREE.MathUtils.clamp(pos.x + 0.7, -8, 8), Math.min(pos.z - 0.5, -1.3));
    this.#move(g, [spot], 2.4, () => {
      g.setAction('arms_crossed'); this.#watch(g, stay);
      if (protect) this.s.voice.say({ group: 'guard_protect', person: g, name: '警衛阿龍' });
      else if (line !== null) this.#say(g, '警衛阿龍', line ?? '怎麼了？誰在丟東西？', { interrupt: false });
      this.#later(stay, () => this.#move(g, [GUARD_HOME], 1.4, () => { g.setAction('arms_crossed'); g.group.rotation.y = -0.4; this.guardBusy = false; }, 'arms_crossed'));
    }, 'arms_crossed');
  }

  // 阿龍特地走過來跟你講一句（game/peipei-help.js）。他正在忙就回 false
  guardVisit(line) {
    const s = this.s, g = s.guard; if (this.guardBusy || g.dead || this.mayhem.bodies?.busy?.(g)) return false;
    this.guardBusy = true; const x = s.svc ? 1.35 : 0.5; // 有客人在窗口就站旁邊
    this.#move(g, [V(x, -1.55)], 1.7, () => {
      g.group.rotation.y = -0.3; g.setAction('idle'); g.setAction('talk'); g.setExpression('happy'); this.#watch(g, 4);
      this.#say(g, '警衛阿龍', line, { interrupt: false, tier: 'B', hit: true, mood: 'cheerful' });
      this.#later(4.6, () => { g.setExpression('neutral'); this.#move(g, [GUARD_HOME], 1.4, () => { g.setAction('arms_crossed'); g.group.rotation.y = -0.4; this.guardBusy = false; }, 'arms_crossed'); });
    }, 'idle');
    return true;
  }

  // 警衛走過來把倒掉的紅龍一根一根扶起來，邊扶邊碎念（mayhem/breakables.js 會叫）。
  // spots：[{ at: 柱子的位置, fix(): 扶起來 }]。他正在忙就回 false，晚點再問。
  guardTidy(spots, done) {
    if (this.daily?.tidy(spots, done)) return true; // 大廳裡有好心人先去扶了
    const g = this.s.guard;
    if (this.guardBusy || !spots?.length || this.mayhem.bodies?.busy?.(g)) return false;
    this.guardBusy = true;
    const lines = ['又倒了……這個月第幾次了。', '我是警衛，不是擺紅龍的。', '扶好了，拜託不要再撞。', '等一下又要寫報告……'];
    this.ledger.log('guard_tidy', '警衛阿龍碎念著把倒掉的紅龍柱一根一根扶起來');
    let i = 0;
    const next = () => {
      const sp = spots[i++];
      if (!sp) {
        this.#move(g, [GUARD_HOME], 1.4, () => { g.setAction('arms_crossed'); g.group.rotation.y = -0.4; this.guardBusy = false; }, 'arms_crossed');
        done?.();
        return;
      }
      this.#move(g, [V(sp.at.x + 0.4, Math.min(sp.at.z - 0.45, -1.3))], 2, () => {
        faceTo(g, sp.at); g.setAction('talk');
        // 碎念有錄音，照規矩排隊：有人在講話就不念了
        if (!this.rage?.hot) this.s.voice.say({ name: '警衛阿龍', text: lines[(i - 1 + this.guardHeat) % lines.length], person: g, interrupt: false, tier: 'C', mood: 'complain' });
        this.#later(1.2, () => { sp.fix(); this.#later(0.5, next); });
      }, 'idle');
    };
    next();
    return true;
  }

  // 襄理出來鞠躬賠罪（客人告狀、上面打電話、警察來）
  #bossComes(why = '', line = '不好意思不好意思，我來處理……', after = '（小聲）你等一下給我進來。', met = null) { // met：他走到窗口、賠完不是的那一刻
    const s = this.s;
    if (s.bossAway) return false; // 請假：沒有人出來賠罪，這一段直接略過
    if (s.bossState !== 'office' || !s.bossWalker || s.bossBusy || s.police?.chasing) return false; // 警察在追你：他躲在辦公室
    s.bossState = 'summoned';
    s.bossWalker.speed = 2.2;
    this.ledger.log('boss_out', `林襄理跑出來賠罪${why ? '（' + why + '）' : ''}`);
    s.bossWalker.go([s.branch.anchors.bossDoor, V(-1, 1.9), V(0.95, 0.95)], () => {
      s.bossWalker.yaw = Math.PI;
      s.boss.setExpression('forced_smile'); act(s.boss, 'bow', 'beg');
      this.#say(s.boss, '林襄理', line, met ? { interrupt: false, tier: 'A', must: true } : { interrupt: false }); // 是你請他出來的：這一句一定要講出來
      if (met) this.#later(2.4, met);
      this.#later(2.8, () => { s.boss.setAction('idle'); s.boss.setExpression('angry'); s.boss.lookAt(s.camera.position); if (after) this.#say(s.boss, '林襄理', after, { interrupt: false }); });
      this.#later(5.2, () => { s.boss.lookAt(null); this.k.bossReturn(0); });
    }, 'idle');
    return true;
  }
  bossComes(why, line, after, met) { return this.#bossComes(why, line, after, met); }

  // 客人把東西丟回來
  #throwBack(person) {
    const from = this.#head(person);
    const eye = this.s.camera.position.clone();
    const dir = eye.clone().sub(from).normalize();
    from.addScaledVector(dir, 0.55);
    const m = makeTicket(); m.scale.setScalar(1.6);
    if (this.mayhem.catches?.throwFrom(person, m, 'back', { c: this.s.crowd.list.find((x) => x.person === person) })) return; // 蓄力、出手、打不打得中都走 mayhem/catch.js
    this.s.projectiles.throw(m, from, dir.clone().setY(dir.y - 0.08), { kind: 'back', speed: 8 });
    person.setAction('angry_point');
    this.s.audio.play('throw_whoosh', { at: from });
    const t = from.distanceTo(eye) / 8;
    this.#later(t, () => { this.s.player.shake(0.35, 0.06); this.s.audio.play('hit_soft'); });
  }

  // 零錢袋破了：硬幣滾得到處都是，旁邊的人彎腰幫忙撿
  #coinsSpill(owner) {
    const s = this.s;
    s.audio.play('coin_spill', { at: owner.pos.clone().setY(0.3) });
    this.ledger.log('react', '零錢袋破了，硬幣滾得滿大廳都是', { verb: 'coins' });
    const pick = s.crowd.list.filter((o) => o !== owner && o.state === 'waiting' && !o.informing && o.pos.distanceTo(owner.pos) < 8).slice(0, 3);
    pick.forEach((o, i) => this.#later(0.8 + i * 0.5, () => {
      if (o.state !== 'waiting' || o.informing) return;
      act(o.person, 'pick_up', 'beg');
      if (i === 0) this.#say(o.person, this.#name(o), pickOne(LINES.coinPick), { interrupt: false });
      this.#later(3.5, () => { if (o.state === 'waiting' && !o.informing) o.person.setAction(o.idleAction ?? 'idle'); });
    }));
  }

  // 你把客人的存摺、零錢袋丟出去：他急著去撿
  onOwnedThrown(c, proj, kind, giveBack) {
    if (!c || !this.#atWindow(c)) return;
    const p = c.person, name = this.#name(c), s = this.s, arch = this.archOf(c);
    const thing = kind === 'coinbag' ? '零錢袋' : '存摺';
    this.ledger.log('throw_owned', `把 ${name} 的${thing}丟出去`, { who: name });
    p.setExpression('shocked');
    this.#later(0.3, () => this.#say(p, name, kind === 'coinbag' ? pickOne(LINES.coins) : LINES.owned[arch] ?? LINES.owned.uncle));
    if (this.isFragileCust(c)) { // 脆弱的人：愣在原地，旁邊的人幫他撿
      p.setExpression('crying');
      this.ledger.log('react', `${name} 愣在原地，旁邊的人幫忙把${thing}撿回來`, { who: name, verb: 'owned_hurt', boss: 1 });
      this.#bystanders(c.pos, c);
      this.#later(6, () => { this.#takeProj(proj); giveBack?.(); });
      return;
    }
    if (arch === 'accountant' || arch === 'rich') { // 不自己撿，叫你撿
      act(p, 'point_down', 'angry_point');
      this.ledger.log('react', `${name} 站著不動，要你自己去把${thing}撿回來`, { who: name, verb: 'owned_order' });
      const svc = s.svc; if (svc) svc.patience = Math.max(0.05, svc.patience - 0.3);
      // 你不撿，旁邊的人看不下去會幫忙撿回來
      this.#later(7, () => {
        if (!this.#atWindow(c)) return;
        const helper = this.#nearest(c, 9);
        this.#takeProj(proj); giveBack?.();
        if (helper) { this.#watch(helper.person, 4); this.#say(helper.person, this.#name(helper), '喏，幫你撿回來了。這個行員是怎樣？', { interrupt: false }); }
        this.ledger.log('react', `旁邊的人幫 ${name} 把${thing}撿回來`, { who: name, verb: 'owned_helped' });
      });
      return;
    }
    // 自己跑去撿，撿回來再瞪你
    this.ledger.log('react', `${name} 跑去把${thing}撿回來`, { who: name, verb: 'owned_fetch' });
    this.#later(1.2, () => {
      if (!this.#atWindow(c) || !proj?.mesh) return;
      const m = proj.mesh.position;
      const to = V(THREE.MathUtils.clamp(m.x, -7.5, 7.5), THREE.MathUtils.clamp(m.z, -12, -1.4));
      const back = s.branch.anchors.custSpot;
      c.goTo(s.crowd.route(c.pos, to), () => {
        act(p, 'pick_up', 'beg');
        this.#later(1.1, () => {
          this.#takeProj(proj);
          if (s.svc?.customer !== c) return;
          c.goTo(s.crowd.route(c.pos, back), () => { c.face(0); p.setExpression('angry'); p.setAction('arms_crossed'); giveBack?.(); });
        });
      }, { run: arch === 'rusher' || arch === 'delivery' });
    });
  }

  // ---------- 被丟到：員工 ----------
  // 珮珮姐怎麼回應歸 peipei.js（它訂閱 ledger 的 throw_hit／who: 'coworker'）；這裡只留身體反應
  hitCoworker(kind = 'ticket') {
    const p = this.s.coworker;
    p.setExpression('shocked'); this.#watch(p, 2.5);
    this.ledger.log('throw_hit', `用${OBJ_NAME[kind] ?? '東西'}丟中珮珮姐`, { who: 'coworker', obj: kind });
    this.s.witness('throw_hit', p.group.position, { radius: 7 });
  }

  #staffCell(who, kind) {
    const n = this.staffHits[who] = (this.staffHits[who] ?? 0) + 1;
    const row = STAFF[who];
    const cell = row[Math.min(n - 1, row.length - 1)];
    this.ledger.log('throw_hit', cell.log.replace('{o}', OBJ_NAME[kind] ?? '東西'), { who, obj: kind, nth: n, boss: cell.boss });
    return cell;
  }

  hitBoss(kind = 'ticket', proj = null) {
    const p = this.s.boss, cell = this.#staffCell('boss', kind);
    this.k.snap?.('拿東西丟中林襄理');
    this.#watch(p, 4);
    if (cell.v === 'pocket' && this.s.bossState === 'office') { act(p, 'pick_up', 'beg'); this.#later(0.9, () => this.#takeProj(proj)); this.#later(2.6, () => { if (this.s.bossState === 'office') p.setAction('arms_crossed'); }); }
    p.setExpression(cell.boss >= 3 ? 'furious' : 'angry');
    this.#later(0.9, () => this.#say(p, '林襄理', cell.say));
    this.s.witness('throw_hit', p.group.position, { radius: 9 });
  }

  hitGuard(kind = 'ticket') {
    const p = this.s.guard, cell = this.#staffCell('guard', kind);
    this.#watch(p, 3);
    this.#later(0.5, () => this.#say(p, '警衛阿龍', cell.say));
    if (cell.come) this.#guardComes(V(1.3, -1.5), false, 12, null);
    if (cell.boss) this.#later(2.5, () => this.#bossComes('警衛叫的'));
  }

  // ---------- 丟到東西 ----------
  // 丟出去的東西第一次撞到場景（真的碰撞，不是出手時預測）。hit：{ x, y, z, name: 材質 }
  onImpact(proj, hit) {
    const s = this.s;
    if (proj.kind === 'back') return;
    const back = proj.back; // 客人丟回來的：螢幕、玻璃照樣有反應，但不是你砸的
    const pt = new THREE.Vector3(hit.x, hit.y, hit.z);
    const at = (x, z, r) => Math.hypot(pt.x - x, pt.z - z) < r;
    let type = 'obj_thud';
    const mon = s.branch.anchors.monitor?.mesh?.getWorldPosition?.(new THREE.Vector3());
    if (mon && pt.distanceTo(mon) < 0.45) type = 'obj_monitor';
    else if (hit.name === 'glass') type = 'obj_glass';
    else if (pt.x < -7.6 && pt.z < -5.2 && pt.z > -12.2) type = 'obj_atm';
    else if (at(-5.6, -12.4, 0.8)) type = 'obj_kiosk';
    else if (at(8.49, -11.25, 0.9)) type = 'obj_water';
    else if (pt.y > 1.7 && Math.abs(pt.z) > 8.5) type = 'obj_wall';
    if (back) {
      if (type === 'obj_monitor') { this.ledger.log('catch_stray', '客人丟回來的東西砸到你的螢幕，畫面跳出系統錯誤'); this.k.monitor(['!系統錯誤 0x3A', '偵測到外力撞擊', '', '請洽資訊室分機 1234']); }
      else if (type === 'obj_glass' && pt.z > -1 && pt.z < 1.2) this.ledger.log('catch_stray', '客人丟回來的東西砸在櫃檯玻璃上');
      return;
    }
    // 撞擊聲由 mayhem 依「東西 × 材質」處理，這裡只管後果
    switch (type) {
      case 'obj_monitor':
        this.ledger.log(type, '東西砸到自己的螢幕，畫面跳出系統錯誤', this.#again(type));
        this.k.monitor(['!系統錯誤 0x3A', '偵測到外力撞擊', '', '請洽資訊室分機 1234']);
        break;
      case 'obj_glass': {
        if (pt.z > 2.1 && pt.x < -5) { if (!this.pranks?.knock()) this.ledger.log(type, '東西砸在襄理室的玻璃上'); break; }
        if (pt.z > -1 && pt.z < 1.2) this.ledger.log(type, '東西砸在櫃檯玻璃上');
        else { this.ledger.log(type, pt.z < -11 ? '東西砸在大門玻璃上' : pt.z > 1.2 ? '東西砸在襄理辦公室的玻璃上' : '東西砸在隔間玻璃上'); break; }
        const c = s.svc?.arrived ? s.svc.customer : null;
        if (c) { c.person.hit(new THREE.Vector3(0, 0, -1), 0.3); c.person.setExpression('shocked'); this.#later(0.5, () => this.#say(c.person, this.#name(c), pickOne(['嚇死人喔！', '你幹嘛敲玻璃？']), { interrupt: false })); }
        break;
      }
      case 'obj_atm':
        s.audio.play('number_beep', { at: pt }); this.#later(0.25, () => s.audio.play('number_beep', { at: pt }));
        this.ledger.log(type, '東西砸到 ATM，機器叫了兩聲');
        this.#nearestSays(pt, ['ATM 剛剛叫了一聲欸。', '嚇死我了……我的卡還在裡面。']);
        break;
      case 'obj_kiosk':
        s.audio.play('number_beep', { at: pt });
        this.ledger.log(type, '東西砸到取號機');
        this.#nearestSays(pt, ['它是不是又卡紙了？', '號碼牌機被打到了啦。']);
        break;
      case 'obj_water':
        s.audio.play('paper_flutter', { at: pt });
        this.ledger.log(type, '東西砸到飲水機，紙杯掉一地');
        this.#nearestSays(pt, ['水灑出來了啦！']);
        break;
      default:
    }
  }

  #nearestSays(pt, lines) {
    const o = this.s.crowd.list.filter((c) => c.state === 'waiting').sort((a, b) => a.pos.distanceTo(pt) - b.pos.distanceTo(pt))[0];
    if (!o || o.pos.distanceTo(pt) > 6) return;
    o.person.setExpression('shocked'); this.#watch(o.person, 3);
    this.#later(0.4, () => this.#say(o.person, this.#name(o), pickOne(lines), { interrupt: false }));
  }

  // ---------- 一直戳同一個客人 ----------
  onPoke(c) {
    const t = this.custTraits(c);
    c.pokes = (c.pokes ?? 0) + 1; if (c.pokes >= 2) feel(this.s, c.person, 'poke');
    if (this.daily?.poke(c)) return;
    const soft = this.isFragileCust(c) || t.temper < 0.3;
    const stage = Math.min(c.pokes - 1, 3);
    const line = pickOne((soft ? LINES.pokeSoft : LINES.poke)[stage]);
    if (c.pokes >= 3) this.rage?.add(c);
    if (c.pokes === 3) this.ledger.log('poke', `一直戳 ${this.#name(c)}，戳到他不耐煩`, { who: this.#name(c) });
    this.#say(c.person, this.#name(c), line);
    if (stage >= 2 && !soft) {
      c.person.setAction(stage === 3 ? 'slam_counter' : 'arms_crossed'); c.person.setExpression('angry');
      const svc = this.s.svc; if (svc?.customer === c) svc.patience = Math.max(0.05, svc.patience - 0.12);
      if (stage === 3) { this.s.audio.play('slap', { at: this.#head(c.person) }); this.s.witness('yelled', c.pos, { radius: 8, except: c }); }
    } else if (soft && stage >= 2) c.person.setExpression('sad');
  }

  // ---------- 輪到他時：看過什麼，態度就不一樣 ----------
  // 回傳 { line }（先講這句，再講原本的開場白）或 null
  lately(act, min) { return this.s.minutes - (this.s.seenAt?.[act] ?? -99) <= min; }
  arrival(svc) {
    const c = svc.customer, p = c.person, name = this.#name(c);
    if (c === this.s.rusher) return null;
    { const line = this.daily?.arrival(c); if (line) return { line, id: 'nice' }; }
    const fragile = this.isFragileCust(c) || !!c.event?.kind; // 好人不會一到窗口就算帳、抱怨
    const rule = ARRIVAL.find((r) => (!fragile || ['saw_hurt', 'saw_throw', 'saw_yelled', 'saw_kind', 'saw_away'].includes(r.id)) && r.when(c, this));
    const said = !rule ? [] : (rule.only ? [rule.line[rule.only(c)]] : rule.line).filter((text) => fits(this.s, { person: p, text })); // 只講跟他現在心情合的
    if (!said.length) return null;
    this.ledger.log('arrive_' + rule.id, rule.log.replace('{n}', name), { who: name, ...(rule.nice ? { nice: true } : {}) });
    if (rule.face) p.setExpression(rule.face);
    if (rule.far) { // 站遠一點，不肯靠近櫃檯
      const spot = this.s.branch.anchors.custSpot;
      p.group.position.set(spot.x, 0, spot.z - 0.38);
    }
    if (rule.cower) { act(p, 'cower', 'arms_crossed'); this.#later(2.2, () => { if (this.#atWindow(c)) p.setAction('arms_crossed'); }); }
    if (rule.film) { act(p, 'film', 'phone'); c.filming = true; }
    if (rule.hurry) svc.patienceMax *= rule.hurry;
    if (rule.calm) svc.patienceMax *= rule.calm;
    return { line: pickOne(said), id: rule.id };
  }

  // ---------- 全行廣播 ----------
  roast(c) {
    const s = this.s, name = this.#name(c), arch = this.archOf(c); c.roasted = true; feel(s, c.person, 'mic'); this.#later(3.5, () => this.rage?.add(c, 1, { prov: true, by: 'mic' }));
    this.ledger.log('mic_roast', `用全行廣播唸了 ${name}`, { who: name, ...this.#again('mic_roast') });
    this.k.snap?.(`全行廣播唸 ${name}`);
    const seen = s.witness('mic_roast', c.pos, { loud: true, except: c });
    // 大廳：有人笑、有人皺眉、有人錄
    let filmed = 0;
    seen.forEach((o, i) => {
      if (o.state !== 'waiting' || o.informing) return;
      const t = this.custTraits(o), p = o.person;
      this.#later(1.6 + (i % 5) * 0.25, () => {
        if (o.state !== 'waiting' || o.informing) return;
        if (t.phoneHappy > 0.68 && filmed < 1) { filmed++; this.#film(o); }
        else if (t.humor > 0.55) { p.setExpression('happy'); act(p, 'clap', 'cheer'); }
        else if (t.temper > 0.6 || t.fragile > 0.5) { p.setExpression('angry'); act(p, 'arms_crossed'); }
        else { p.setExpression('shocked'); this.#watch(p, 3); return; }
        this.#later(4.2, () => { if (o.state === 'waiting' && !o.informing) p.setAction(o.idleAction ?? 'idle'); });
      });
    });
    const frown = seen.find((o) => o.state === 'waiting' && this.custTraits(o).humor <= 0.55 && this.custTraits(o).temper > 0.6);
    if (frown) this.#later(5.6, () => this.#say(frown.person, this.#name(frown), pickOne(['這樣廣播人家不好吧。', '等一下會不會換廣播我？']), { interrupt: false }));
    this.#later(2.6, () => { if (this.#atWindow(c) && !this.daily?.wrong(c, { by: 'mic' })) { if (this.rage?.can(c)) huff(s, c, 'mic'); this.#verb(ROAST[arch] ?? ROAST.uncle, c, { atWindow: true, kind: 'ticket' }); } });
    s.police?.incident({ roast: true, who: name });
  }

  // 沒客人時亂用麥克風
  // picked：moments.js 已經看現在的狀況挑好、也廣播出去了，這裡只管大廳的人怎麼反應；沒有就照舊輪流
  micIdle(picked = null) {
    const s = this.s, say = (o) => picked || s.voice.say(o);
    if (picked) this.lastMicLobby = { atm: '', peipei: 'atm', group: 'atm' }[picked.id] ?? 'peipei';
    this.micUses++;
    const waiting = s.crowd.list.filter((c) => c.state === 'waiting' && !c.event?.protected && c !== s.rusher && !c.informing);
    const extra = this.micUses >= 4 ? { boss: 1 } : {};
    if (waiting.length && this.lastMicLobby === '') {
      this.lastMicLobby = 'atm';
      const target = waiting[waiting.length - 1];
      say({ name: '3 號櫃檯廣播', text: '各位來賓，領一千塊跟補摺不用抽號碼牌，左手邊的自動櫃員機不用等。' });
      this.ledger.log('mic_atm', '用廣播請排隊的人去用 ATM', extra);
      this.#later(picked ? 5 : 2.4, () => {
        if (target.state !== 'waiting') return;
        this.#say(target.person, this.#name(target), '……對吼，那我排什麼。', { interrupt: false });
        s.crowd.leave(target);
        this.ledger.log('react', `${this.#name(target)} 聽了廣播，改去按 ATM`, { who: this.#name(target) });
      });
    } else if (this.lastMicLobby === 'atm') {
      this.lastMicLobby = 'peipei';
      say({ name: '3 號櫃檯廣播', text: '報告各位來賓，隔壁 2 號櫃檯的團購已經結單了，她現在可以幫忙叫號。' });
      this.ledger.log('mic_peipei', '用全行廣播講珮珮姐的團購', { who: 'coworker', ...extra });
      s.witness('mic_peipei', s.player.pos, { loud: true });
      s.crowd.list.filter((c) => c.state === 'waiting').slice(0, 4).forEach((o) => { this.#watch(o.person, 3); o.person.setExpression('happy'); });
    } else {
      this.lastMicLobby = '';
      say({ name: '3 號櫃檯廣播', text: '來賓……呃，試音，一、二、三。沒事。' });
      this.ledger.log('mic_test', '對著全大廳試音', extra);
      s.crowd.list.filter((c) => c.state === 'waiting').forEach((o) => this.#watch(o.person, 2.5));
      const o = waiting.length ? pickOne(waiting) : null;
      if (o) this.#later(2.6, () => this.#say(o.person, this.#name(o), pickOne(['是在叫誰？', '嚇我一跳。', '剛剛有叫號嗎？']), { interrupt: false }));
    }
  }

  // ---------- 退件章 ----------
  caught(c, f) {
    const name = this.#name(c); feel(this.s, c.person, 'caught');
    c.person.setExpression('shocked');
    this.ledger.log('reject', `${name} ${f.wrong}，被你看出來，退回去`, { who: name });
    this.#say(c.person, name, this.daily?.caught(c, f) ?? pickOne(f.id === 'market' ? [...CAUGHT.market, CAUGHT.supermarket[0]] : f.kind === 'card' ? CAUGHT.supermarket.slice(f.own ? 1 : 2) : f.id === 'someone' ? CAUGHT.scribble.slice(2) : /name|date/.test(f.id) ? CAUGHT.scribble.slice(1, 2) : CAUGHT.scribble));
    act(c.person, 'sigh', 'shrug');
  }

  rejectSpite(c) {
    const name = this.#name(c), arch = this.archOf(c); feel(this.s, c.person, 'reject');
    this.ledger.log('reject_spite', `${name} 的單子沒問題，你還是蓋了退件`, { who: name, ...this.#again('reject_spite') });
    this.k.snap?.(`把 ${name} 沒問題的單子蓋退件`);
    this.s.witness('yelled', c.pos, { radius: 8, except: c });
    if (!this.isFragileCust(c) && this.daily?.wrong(c, { by: 'reject' })) return 'pocket';
    // 脆弱的人不會跟你吵，只會默默重寫
    const cell = this.isFragileCust(c)
      ? (arch === 'grandma' ? REJECT.grandma : { v: 'pocket', say: '……對不起，我再寫一張。', log: '{n} 沒說什麼，默默拿了一張新的單子重寫' })
      : REJECT[arch] ?? REJECT.uncle;
    this.#verb(cell, c, { atWindow: true, kind: 'ticket' }); this.rage?.add(c);
    if (!cell.call0800 && !['leave', 'ignore', 'tidy', 'pocket'].includes(cell.v)) this.ledger.later(rnd(4, 7), () => this.ledger.complaint('單據填寫無誤卻被退件', { who: name, via: '意見表' }), 'reject_slip');
    return cell.v;
  }

  // ---------- 塞 DM ----------
  // 回傳成交幾件（0 = 沒成）
  dm(c, vip) {
    const name = this.#name(c), arch = this.archOf(c), p = c.person, t = this.custTraits(c); feel(this.s, p, 'dm');
    if (this.daily?.dm(c)) return 0;
    if (this.isFragileCust(c)) { // 不對長輩、被騙的人做不當銷售：他們只是把紙收起來
      act(p, 'pick_up', 'beg'); p.setExpression('neutral');
      this.#say(p, name, arch === 'grandma' ? '阿嬤看不懂啦，我拿回去給我兒子看。' : '……我現在沒心情看這個。');
      this.ledger.log('dm', `塞 DM 給 ${name}，他收進袋子沒說什麼`, { who: name });
      this.#later(3, () => { if (this.#atWindow(c)) p.setAction('idle'); });
      return 0;
    }
    if (t.temper >= 0.72 && !vip) { // 火氣大的：揉爛丟回來
      p.setExpression('furious'); p.setAction('angry_point');
      const svc = this.s.svc; if (svc?.customer === c) svc.patience = Math.max(0.06, svc.patience - 0.22);
      this.#later(0.3, () => this.#throwBack(p));
      this.#say(p, name, '我來辦正事，你塞傳單給我？還你啦！');
      this.ledger.log('dm', `塞 DM 給 ${name}，被揉成一團丟回來`, { who: name });
      return 0;
    }
    const cell = vip ? DM.rich : DM[arch] ?? DM.uncle;
    p.setExpression(cell.sold ? 'happy' : 'bored');
    act(p, cell.sold ? 'write' : 'shrug', cell.sold ? 'wave' : 'shrug');
    this.#say(p, name, cell.say);
    this.ledger.log(cell.sold ? 'dm_sold' : 'dm', cell.log.replace('{n}', name), { who: name });
    this.#later(3.5, () => { if (this.#atWindow(c)) p.setAction('idle'); });
    if (cell.regret) { // 沒講清楚就讓人簽的，不算業績：過幾分鐘打來取消
      this.ledger.later(rnd(5, 8), () => {
        this.ledger.complaint('當初沒講清楚就叫我簽，我要取消', { who: name, via: '0800' });
        if (this.s.s.perf > 0) { this.s.s.perf--; this.s.hud.toast(`協銷 −1：${name} 打來取消了`, 'bad'); }
      }, 'dm_regret');
    }
    return cell.sold ? cell.n ?? 1 : 0;
  }

  // ---------- 辦到一半人不見 ----------
  // 從後門直接走掉：窗口那位一樣是被晾著，跟走去大廳不回來算同一件事
  walkedOut() {
    const svc = this.s.svc, c = svc?.customer; if (!svc?.arrived || c.dead) return;
    const name = this.#name(c); this.ledger.log('away', `${name} 辦到一半，你從後門走了`, { who: name }); this.ledger.complaint('辦到一半行員不見人影', { who: name, via: '當場' });
  }
  #tickAway(dt) {
    const s = this.s, svc = s.svc, a = this.away;
    if (!svc?.arrived || svc.customer.state !== 'at_window' || s.police?.holding) { a.t = 0; a.stage = 0; a.svc = null; return; }
    if (a.svc !== svc) { a.svc = svc; a.t = 0; a.stage = 0; a.grace = 0; }
    const desk = s.branch.anchors.playerSpot;
    const gone = Math.hypot(s.player.pos.x - desk.x, s.player.pos.z - desk.z) > 1.6;
    const c = svc.customer, p = c.person, name = this.#name(c), calm = !c.rage && !c.hits && /^(calm|glad|nice|sad)$/.test(p.heart?.mood ?? ''); // 剛剛才說「慢慢來，我不趕」的人，不會十秒就拍桌
    if (!gone) {
      if (a.stage >= 1) { if (calm) p.setAction('nice_nod'); else { this.#say(p, name, pickOne(LINES.awayBack), { interrupt: false }); p.setAction('arms_crossed'); } }
      a.t = 0; a.stage = 0; a.grace = 0; return;
    }
    if (c.path?.length) return; // 他自己也離開窗口去撿東西了
    // 你是去幫他刷存摺的：他看得到，不催；刷完走回來也還有一段路
    if (s.step === 'passbook') { a.grace = 10; a.t += dt * 0.15; } else if (a.grace > 0) a.grace -= dt; else a.t += dt * (calm ? 0.55 : 1);
    if (a.stage === 0 && a.t > 5) {
      a.stage = 1; if (!calm) feel(s, p, 'away');
      p.setExpression(calm ? 'nervous' : 'bored'); act(p, 'lean_in', 'idle'); this.#say(p, name, pickOne(calm ? LINES.awayMild : LINES.away1), { interrupt: false });
    } else if (a.stage === 1 && a.t > 10) {
      a.stage = 2;
      this.ledger.log('away', `${name} 辦到一半，你人不在櫃檯`, { who: name, ...this.#again('away') });
      s.witness('away', c.pos, { radius: 9, except: c });
      if (calm) { feel(s, p, 'away'); p.setAction('check_watch'); p.setExpression('bored'); } // 客氣的人等到這時候才開始不耐煩
      else { p.setAction('slam_counter'); p.setExpression('angry'); s.audio.play('slap', { at: this.#head(p) }); this.#later(0.35, () => s.audio.play('slap', { at: this.#head(p) })); }
      this.#say(p, name, pickOne(LINES.away2), { interrupt: false });
    } else if (a.stage === 2 && a.t > 17) {
      a.stage = 3;
      const t = this.custTraits(c);
      const toWin2 = t.fragile < 0.6 && Math.random() < 0.6;
      this.ledger.complaint('辦到一半行員不見人影', { who: name, via: '當場' });
      this.k.endService({ angry: true });
      if (toWin2) {
        // 跑去 2 號窗口（珮珮姐怎麼接，歸 peipei.js：它會看到 away_cut_in）
        this.ledger.log('away_cut_in', `${name} 等不到你，跑去 2 號窗口`, { who: name });
        this.#later(0.7, () => {
          c.path = [];
          c.goTo([V(WINDOWS_X[1], -1.05)], () => {
            c.face(0); p.setAction('angry_point');
            this.#say(p, name, '那我在這裡辦啦！', { interrupt: false });
            this.#later(6, () => s.crowd.leave(c, { angry: true }));
          });
        });
      } else this.#say(p, name, pickOne(['我不辦了！', '算了，我明天再來，換別人辦。']), { interrupt: false });
    }
  }

  // ---------- 走進大廳 ----------
  #tickLobby() {
    const s = this.s;
    if (s.player.pos.z > -0.9 || this.lobbyCd > 0) return;
    const me = s.player.pos;
    const near = s.crowd.list.filter((c) => c.state === 'waiting' && !c.lobbyTalked && !c.informing && Math.hypot(c.pos.x - me.x, c.pos.z - me.z) < 2.1);
    if (!near.length) return;
    const c = near[0];
    c.lobbyTalked = true; this.lobbyCd = 5;
    const t = this.custTraits(c), p = c.person, name = this.#name(c);
    // 旁邊的人抬頭看你
    for (const o of s.crowd.list) if (o.state === 'waiting' && Math.hypot(o.pos.x - me.x, o.pos.z - me.z) < 4.5) this.#watch(o.person, 3 + Math.random() * 2);
    this.#watch(p, 5);
    if ((c.saw?.throw_hit || c.saw?.hurt) && t.humor < 0.55) { // 看過你丟人：你走近他會躲
      act(p, 'cower', 'arms_crossed'); p.setExpression('shocked');
      this.#say(p, name, pickOne(LINES.lobbySawThrow), { interrupt: false });
      this.#later(3, () => { if (c.state === 'waiting' && !c.informing) p.setAction(c.idleAction ?? 'idle'); });
      return;
    }
    if (c.event?.arch === 'grandma') { this.#say(p, name, pickOne(LINES.lobbyGrandma), { interrupt: false, tier: 'C' }); p.setAction('wave'); this.#later(3, () => { if (c.state === 'waiting') p.setAction(c.idleAction ?? 'idle'); }); return; }
    if (t.temper > 0.6) {
      p.setAction('angry_point'); p.setExpression('angry');
      this.#say(p, name, pickOne(LINES.lobbyGrab), { interrupt: false, tier: 'B' });
      s.witness('yelled', c.pos, { radius: 7, except: c });
      this.#later(4, () => { if (c.state === 'waiting' && !c.informing) p.setAction(c.idleAction ?? 'idle'); });
    } else {
      this.#say(p, name, pickOne(LINES.lobbyAsk), { interrupt: false, tier: 'C' });
    }
  }

  // ---------- 叫號鈕 ----------
  // 回傳 true 表示這次按鈕被「亂按」吃掉了
  onCallPress() {
    const s = this.s;
    this.presses = this.presses.filter((t) => this.time - t < 2.5);
    this.presses.push(this.time);
    if (s.svc?.arrived && this.presses.length === 1) { s.hud.toast('這位還沒辦完，先不叫下一號'); return true; } // 按一下只提醒；再按他才會不高興
    if (s.svc && this.presses.length <= 2) {
      const c = s.svc.customer; feel(s, c.person, 'call');
      if (s.svc.arrived) this.#say(c.person, this.#name(c), pickOne(LINES.notDone), { interrupt: false });
      return true;
    }
    if (this.presses.length < 3 || this.spamCd > 0) return !!s.svc;
    this.spamCd = 20; this.presses = [];
    this.ledger.log('call_spam', '狂按叫號鈕，號碼亂跳，好幾個人同時走到櫃檯', this.#again('call_spam'));
    { const real = s.crowd.calledNumber, wild = s.crowd.calledNumber += 2 + Math.floor(Math.random() * 3); this.#later(2.6, () => { if (s.crowd.calledNumber !== wild) return; s.crowd.calledNumber = real; this.k.leds(); }); } // 號碼亂跳一下，馬上跳回窗口這一位：大螢幕和單子要是同一個人
    this.k.leds();
    s.audio.play('dingdong'); this.#later(0.3, () => s.audio.play('dingdong')); this.#later(0.6, () => s.audio.play('number_beep'));
    s.voice.say({ name: '叫號廣播', text: '來賓……A1……A1……請到……來賓……' });
    const pool = s.crowd.list.filter((c) => c.state === 'waiting' && c !== s.svc?.customer && !c.informing).sort(() => Math.random() - 0.5).slice(0, 3);
    pool.forEach((c, i) => {
      c.goTo(s.crowd.route(c.pos, V([-1.0, 0.95, 0][i] + rnd(-0.1, 0.1), i === 2 ? -2.75 : -2.1)), () => {
        if (c.state !== 'waiting') return;
        c.face(0); c.person.setAction('angry_point'); c.person.setExpression('angry');
        this.#later(0.4 + i * 0.9, () => this.#say(c.person, this.#name(c), pickOne(LINES.spamArgue), { interrupt: false }));
        this.#later(7 + i, () => s.crowd.sendHome(c));
      });
    });
    return true;
  }

  // ---------- 白天拉鐵門 ----------
  onGateEarly(repeat) {
    const s = this.s;
    this.ledger.log('gate_early', repeat ? '又把鐵門拉下來一次' : '還沒三點半就把鐵門拉下來', { boss: repeat ? 3 : 2 });
    this.k.snap?.('營業時間拉下鐵門');
    s.witness('gate_early', s.player.pos, { loud: true });
    s.audio.play('crowd_boo');
    const waiting = s.crowd.list.filter((c) => c.state === 'waiting' && !c.informing);
    waiting.forEach((c) => { c.person.setExpression('shocked'); this.#watch(c.person, 4); });
    // 兩三個人衝去門口拍鐵門
    waiting.sort(() => Math.random() - 0.5).slice(0, repeat ? 2 : 3).forEach((c, i) => {
      c.goTo(s.crowd.route(c.pos, V(-1.5 + i * 1.5, -12.9)), () => {
        if (c.state !== 'waiting') return;
        c.face(Math.PI); c.person.setAction('slam_counter');
        s.audio.play('slap', { at: c.pos.clone().setY(1.2) });
        this.#later(1.0 + i * 0.8, () => this.#say(c.person, this.#name(c), pickOne(LINES.gatePanic), { interrupt: false }));
        this.#later(8, () => s.crowd.sendHome(c));
      }, { run: true });
    });
    this.#later(2, () => this.#say(s.guard, '警衛阿龍', '欸欸欸，現在才幾點？', { interrupt: false }));
    if (!s.bossAway) this.#later(repeat ? 3 : 5.5, () => this.#say(s.boss, '林襄理', '誰拉的鐵門？！升起來！'));
    s.police?.incident({ gate: true });
  }

  // ---------- 你幫過的人會回頭 ----------
  // 補摺機那位阿嬤，過一陣子拿一袋橘子來放在櫃檯
  thanksLater(placeBag) {
    this.ledger.later(rnd(7, 11), () => this.thanksNow(placeBag), 'thanks');
  }

  thanksNow(placeBag) {
    const s = this.s;
    if (s.phase !== 'shift' || s.minutes > 15 * 60 + 18) return;
    const g = s.crowd.visitor('grandma', { who: '補摺機那位阿嬤', x: -2 });
    s.refreshTargets?.();
    const spot = V(-1.05, -1.2);
    g.speed = 1.0;
    g.goTo([V(-1, -16), s.branch.anchors.entrance, ...s.crowd.route(s.branch.anchors.entrance, spot)], () => {
      if (g.state !== 'visitor') return;
      g.face(0.25); g.person.setExpression('happy'); g.person.setAction('wave');
      this.#say(g.person, g.label, '少年仔，這自己種的，不甜不用錢。拿去跟同事分。');
      placeBag?.();
      this.ledger.log('gift', '補摺機那位阿嬤拿了一袋自己種的橘子來放在櫃檯', { who: g.label });
      s.witness('kind', spot, { radius: 8 });
      this.#later(4.5, () => { if (g.state === 'visitor') s.crowd.leave(g); });
    });
  }
}
