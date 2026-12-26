// 派出所。銀行跟警察的往來比想像中多：
// 巡簽（來巡邏箱簽名、跟警衛打招呼、在門口站幾分鐘）、有人報案（口頭勸導 → 抄資料 → 帶回派出所）、
// 警民連線誤觸、臨櫃阻詐請員警到場、ATM 車手、櫃檯有人咆哮。
// 最多同時兩位員警，離開就移除。所有事情記在 ledger，畫面上不跳任何數值。
// TODO: 待真櫃員校對——以下流程是照新聞稿和公開資料拼的，細節（誰打電話、要不要填表）請真的櫃員看過。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';
import { prepPerson } from './quality.js';
import { grab } from '../load.js';
import { Stage, act, faceTo } from './stage.js';
import { OBJ_NAME } from './reaction-tables.js';
import { scamSet, endOf } from './scam-talk.js';
import { feel } from './mood.js';

const V = (x, z) => new THREE.Vector3(x, 0, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const START = 14 * 60;
const NAMES = ['陳警員', '吳警員', '林警員', '許警員'];
const SPAWN = [V(-0.3, -18.6), V(0.9, -19.4)];
const DOOR = V(-0.3, -13.2);
// 大廳中間有一排長椅，走左邊繞過去
const IN = [V(-2.95, -11.7), V(-2.9, -8.9), V(-1.3, -4.6)];
const AT_COUNTER = [V(1.05, -1.45), V(1.95, -1.95)];
const GUARD_SIDE = V(2.3, -12.3);
export const PATROL_BOX = V(2.42, -13.86); // 巡邏箱掛在大門右邊的柱子上（branch.js 也用這個位置）
const BOX_STAND = V(2.42, -13.15);
const WATCH_SPOT = V(1.35, -12.1);

// ---------- 節奏：亂玩多久會被帶走 ----------
// 員警處理過你一次（口頭勸導／抄資料）之後，要隔這麼久才會再處理一次：
// 再派人來要等、人在現場看到也只是再喊一聲。一趟只升一級，所以最快也要第三趟才帶走。
// 單位是遊戲分鐘（一班 90 遊戲分鐘 = 594 秒，1 遊戲分鐘 = 6.6 秒）；20 就是 132 秒。
const VISIT_GAP_MIN = 20;
// 只砸東西、沒有直接丟中人：最多到這一級（2 = 抄資料），不會被帶走。
// 「直接丟中」是出手後沒先撞到別的東西就打到人；彈開波及的不算。弱勢的人被打到（彈到的也算）、蓋章在額頭、鐵門壓到人都算對人動手。
const PROPERTY_MAX_LEVEL = 2;

export class Police {
  constructor(shift, react, kit) {
    this.s = shift; this.r = react; this.k = kit;
    this.stage = new Stage();
    this.stage.route = (from, points) => this.s.crowd?.aroundBelts?.(from, points); // 進出大廳不穿過紅龍
    this.officers = [];
    this.chase = null; // 追捕（chase.js）延後載入；還沒載好之前有人要追，先記在 wantChase
    grab(() => import('./chase.js')).then((m) => { if (this.gone) return; this.chase = new m.Chase(this); if (this.wantChase) this.pursue(...this.wantChase); });
    this.reset();
  }

  // 下一班是新的一組警察：這一班的人、警車、按鍵都收乾淨
  dispose() { this.gone = true; this.reset(); this.chase?.dispose(); }

  reset() {
    this.chase?.reset(); this.wantChase = null; this.strikes = 0; this.strikesSeen = 0;
    this.#removeAll();
    this.stage.reset();
    this.bell?.stop?.(0.1); this.bell = null;
    this.met = 0; this.ran = false; this.vowed = false; this.idTaken = false; this.rights = 0; // 今天為了你來過幾趟、有沒有說過「再有下一次就請你回所裡」、抄過資料沒
    this.level = 0; this.lastVisitMin = -99; // 0 沒事、1 口頭勸導過、2 抄過資料、3 帶回派出所
    this.struck = false; // 今天有沒有對人動手（見 PROPERTY_MAX_LEVEL）
    this.job = null; this.calls = [];
    this.present = false; this.holding = false; this.holdSvc = null;
    this.time = 0; this.lastEsc = -99; this.visits = 0; this.assists = 0; this.alarms = 0; this.hits = 0;
    this.frozen = []; this.remarked = {}; this.mule = null;
    this.forged = false; this.boxLooks = 0; this.signs = ['10:05　陳○成', '12:10　吳○廷'];
    this.patrols = [START + rnd(15, 24)];
    if (Math.random() < 0.75) this.patrols.push(START + rnd(50, 62));
    this.s.crowd.doorWatch = () => this.#nearDoor();
  }

  get busy() { return !!this.job || this.calls.length > 0; }
  get onSite() { return this.present; }
  get ledger() { return this.s.ledger; }

  // ---------- 小工具 ----------
  #head(p) { return p.getHeadPosition(new THREE.Vector3()); }
  #say(person, name, text, interrupt = true, flow) { if (!text) return void (person && act(person, 'angry_point', 'hands_hips')); return this.s.voice.say({ name, text, person, interrupt, flow }); } // flow：這句一定要講到
  #osay(i, text) { const o = this.officers[i]; if (o) { act(o, 'talk', 'idle'); this.#say(o, NAMES[i], text); } }
  // ---------- 記性 ----------
  // 同一班講過的話不講第二次：挑第一句還沒講過的；都講過了回空字串，#say 收到空的就只指著你、手叉腰
  fresh(...list) { const h = this.s.director.heard; return list.find((t) => !h.has(t)) ?? ''; }
  get armed() { return !!this.r.mayhem.weapons?.cur; }
  // 派出所已經知道了（人在現場、在路上、有人正在打）：誰都不用再打一次
  get coming() { return this.present || this.chasing || !!this.wantChase || /report|alarm|inspect|chase/.test(this.job?.type ?? ''); }
  get aware() { return this.coming || this.calls.some((c) => c.type === 'report' && c.at - this.s.minutes < 6) || !!this.r.mayhem.weapons?.after?.expecting; }
  #guardSay(text) { this.#say(this.s.guard, '警衛阿龍', text, false); }
  #nearDoor() {
    const near = (p) => Math.abs(p.z + 14) < 2.4 && Math.abs(p.x) < 2.8;
    return this.officers.some((o) => near(o.group.position)) || (this.mule ? near(this.mule.walker.person.group.position) : false);
  }

  // ---------- 追捕 ----------
  // lv 2：對人動手第二次以上，跑進來抓你；lv 3：開槍、有人倒下、打員警，拔槍衝進來。現在排不進去回 false
  // look：（可以不給）{ why, calm }。踏進門那一刻再問一次 why()：有理由才抓，回 null 就收起來，改走 calm()
  pursue(lv, why = '', look = null) {
    if (this.s.phase !== 'shift' && this.s.phase !== 'closing') return false;
    if (!this.chase) { this.wantChase = [lv, why, look]; return true; }
    if (!look) this.strikesSeen = this.strikes; // 有 look 的等踏進門、真的要抓才算（chase.js #count）
    return this.chase.start(lv, why, { look });
  }
  get chasing() { return !!(this.chase?.on || this.chase?.locked); }
  // 有客人正在櫃檯裡動手（rage.js）：最近的員警先把他喝退
  shoo(c) {
    const o = [...this.officers].sort((a, b) => a.group.position.distanceTo(c.pos) - b.group.position.distanceTo(c.pos))[0]; if (!o || !this.chase) return;
    this.#say(o, this.nameOf(o) ?? '員警', this.fresh(...this.chase.asideLines));
    this.ledger.log('police_aside', `員警叫${this.r.nameOf(c)}放手、退後`, { who: this.r.nameOf(c) });
  }
  // 你從他們手上跑掉過（chase.js calledOff）：之後再來，不會跟你說沒事就好
  gotAway() { this.ran = true; }
  takeOver() { this.#cancelJob(); this.#unfreeze(); this.bell?.stop?.(0.2); this.bell = null; this.holdSvc = null; this.calls = []; }
  sendHome() { this.#leave(); }
  removeOfficer(o) { this.#remove(o); if (!this.officers.length) this.present = false; }
  // 今天已經處理過你一次，之後又對人動手：不再用講的
  get #fedUp() { return this.level >= 1 && this.strikes >= 2 && this.strikes > this.strikesSeen; }

  #spawn(n = 1) {
    n = Math.min(2, n);
    while (this.officers.length < n) {
      const i = this.officers.length;
      const o = prepPerson(createPerson({ seed: 4100 + i * 7, role: 'police' }));
      o.voiceId = 'police';
      o.group.position.copy(SPAWN[i]);
      this.s.scene.add(o.group);
      this.officers.push(o);
    }
    this.s.refreshTargets?.();
  }

  #remove(o) {
    this.stage.stop(o);
    this.s.scene.remove(o.group); o.dispose?.();
    this.officers = this.officers.filter((x) => x !== o);
    this.s.refreshTargets?.();
  }
  #removeAll() { for (const o of [...this.officers]) this.#remove(o); }

  // 從街上走進來。spots：每位員警最後站的位置；via：進門之後要經過的點
  #walkIn(spots, { via = IN, speed = 2.0, run = false } = {}, cb) {
    this.officers.forEach((o, i) => {
      if (o.group.position.z > -13.4) { // 人已經在裡面了（例如巡簽到一半）
        this.stage.move(o, [spots[i] ?? spots[0]], speed, i === 0 ? cb : null, 'idle', { run });
        return;
      }
      this.stage.move(o, [DOOR.clone().add(V(i * 0.8, 0))], speed, () => {
        if (i === 0 && !this.present) { this.present = true; this.s.witness('police', o.group.position, { loud: true }); }
        this.stage.move(o, [...via.map((p) => p.clone().add(V(i * 0.7, i * 0.5))), spots[i] ?? spots[0]], speed, i === 0 ? cb : null, 'idle', { run });
      }, 'idle', { run });
    });
  }

  // 走出去，出門就移除
  #leave(n = 0) {
    if (this.armed && this.present && this.s.phase === 'shift' && !this.s.sceneplay?.on && n < 4) return void this.stage.later(0.8, () => this.#leave(n + 1)); // 你手上還拿著武器：不走，notice.js 會叫你放下
    if (this.job) this.job.leaving = true;
    const list = [...this.officers];
    if (!list.length) { this.job = null; this.present = false; return; }
    list.forEach((o, i) => {
      o.lookAt(null);
      const far = o.group.position.z > -11;
      const path = [...(far ? [...IN].reverse() : []), DOOR.clone().add(V(i * 0.7, 0)), SPAWN[i]].map((p) => p.clone());
      this.stage.move(o, path, 1.7, () => {
        this.#remove(o);
        if (!this.officers.length) { this.job = null; this.present = false; }
      });
    });
  }

  #cancelJob() {
    const j = this.job; if (!j) return;
    j.seq?.cancel(); try { j.cleanup?.(); } catch (e) { console.error(e); }
  }

  #abort() {
    this.#cancelJob();
    this.#unfreeze();
    this.bell?.stop?.(0.2); this.bell = null;
    this.#removeAll();
    this.job = null; this.present = false; this.holdSvc = null; this.calls = [];
  }

  tick(dt, t) {
    this.time += dt;
    const s = this.s;
    for (const o of this.officers) o.update(dt, t);
    this.chase?.afterPeople();
    if (this.mule) this.mule.walker.update(dt, t);
    if (!this.standoff) this.stage.tick(dt, s.camera.position); // 正在喝令你放下武器（notice.js）：手上原本的事先停著
    this.chase?.tick(dt);
    if (this.chasing) return;
    if (s.phase === 'ended') return;
    if (s.phase === 'audit') { this.chase?.comeback != null && (this.chase.comeback = null); if (this.officers.length || this.job) this.#abort(); return; }
    if (this.holdSvc) {
      if (s.svc === this.holdSvc && s.svc.arrived) s.svc.patience = Math.max(s.svc.patience, 0.7); // 等警察來的時候客人不會走
      else this.holdSvc = null;
    }
    const closing = s.phase === 'closing'; // 鐵門拉下了：只有你打電話請來陪櫃檯這位的還會到，不然他在窗口等不到人，整班收不掉
    const now = s.minutes;
    if (this.job && !closing && s.phase === 'shift' && (this.job.type === 'patrol' || this.job.leaving) && !this.standoff && this.officers.length === 1 && this.calls.some((c) => c.svc && c.at <= now)) { // 員警本來就在行裡（巡簽、正要走）：直接走過來，不用再等一位從派出所出發
      const o = this.officers[0]; this.#cancelJob(); this.stage.stop(o); o.setAction('idle'); this.job = null;
    }
    if (this.job || (s.phase !== 'shift' && !closing)) return;
    // 報案排好時間之後，員警可能又在現場處理過你一次（巡簽時看到、被你丟到）：出發前再看一次間隔，不然會連續兩趟
    const talk = !!s.sceneplay && !s.sceneplay.over && !this.r.mayhem.weapons?.cur; // 有人正在窗口跟你講心事：來勸導你的先在外面等
    const i = this.calls.findIndex((c) => c.at <= now && (!closing || (c.svc && c.svc === s.svc)) && (c.type !== 'report' || !talk && now - this.lastVisitMin >= VISIT_GAP_MIN));
    if (i >= 0) return this.#run(this.calls.splice(i, 1)[0]);
    if (closing) return;
    if (this.patrols.length && now >= this.patrols[0] && (now >= 15 * 60 + 20 || s.ok('patrol') > 0)) {
      this.patrols.shift();
      if (now < 15 * 60 + 20) this.#patrol();
    }
  }

  #run(call) {
    if (call.type === 'assist') return this.#assist(call.svc);
    if (call.type === 'rowdy') return this.#rowdy(call.svc);
    return this.#report(call);
  }

  // ---------- 巡簽 ----------
  // 員警來巡邏箱簽名、跟警衛打招呼、在門口站幾分鐘（重點守望）。這段時間你做什麼他都看得到。
  #patrol() {
    const s = this.s, g = s.guard;
    this.#spawn(1);
    const o = this.officers[0];
    const job = this.job = { type: 'patrol' };
    const guardFree = () => !this.r.guardBusy && g.group.position.distanceTo(V(3.3, -12.7)) < 0.6;
    s.audio.play('walkie_talkie', { at: { x: 0, y: 1.5, z: -14.5 }, volume: 0.7 });
    job.seq = this.stage.seq([
      (next) => this.#walkIn([GUARD_SIDE], { via: [], speed: 1.5 }, next),
      () => {
        if (!guardFree()) return;
        faceTo(o, g.group.position); act(o, 'salute', 'wave');
        job.hi = this.fresh('學長，巡簽。今天有沒有什麼狀況？'); if (job.hi) this.#say(o, NAMES[0], job.hi); // 第二趟：敬個禮就好
        if (this.met) this.stage.later(1.6, () => this.stage.watch(o, 5)); // 今天為了你來過：先看你一眼
      },
      3.4,
      () => {
        if (!guardFree()) return;
        const rough = this.ledger.count('throw_hit') + this.ledger.count('hurt') > 0;
        act(g, 'salute', 'wave');
        if (job.hi) this.#guardSay(rough ? '還好啦……就 3 號櫃檯那個，你等一下自己看。' : '都正常，辛苦了。');
      },
      3.0,
      () => { g.setAction('arms_crossed'); },
      (next) => this.stage.move(o, [BOX_STAND], 1.3, next),
      () => {
        faceTo(o, PATROL_BOX); act(o, 'write', 'idle');
        s.audio.play('pen_scribble', { at: { x: PATROL_BOX.x, y: 1.3, z: PATROL_BOX.z } });
        const m = s.minutes;
        this.signs.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}　陳○成`);
        this.ledger.log('police_patrol', '派出所員警來巡簽，在巡邏箱簽了名');
      },
      2.6,
      (next) => {
        if (!this.forged || this.remarked.forged) return next();
        this.remarked.forged = true;
        this.#say(o, NAMES[0], '……這一格是誰簽的？「桂圓」？學長，有人在亂簽我的表。');
        this.stage.later(4.2, () => { this.#guardSay('3 號的啦。我等一下跟襄理講。'); });
        this.ledger.log('patrol_forged_found', '員警發現巡邏簽到表被人亂簽，警衛說是 3 號', { boss: 1 });
        this.stage.later(7.5, next);
      },
      (next) => this.stage.move(o, [WATCH_SPOT], 1.2, next),
      () => { o.group.rotation.y = 0.12; act(o, 'hands_hips', 'arms_crossed'); },
      (next) => { let n = rnd(24, 32); const look = () => ((n -= 1) <= 0 || s.pace?.near ? next() : this.stage.later(1, look)); look(); }, // 重點守望：站著看幾分鐘（遊戲時間約 4 分鐘）；有大事要來就先走
      () => {
        if (guardFree()) { faceTo(o, g.group.position); act(o, 'salute', 'wave'); act(g, 'salute', 'wave'); }
        { const t = this.fresh('學長我先走，有事對講機叫。'); if (t) this.#say(o, NAMES[0], t, false); }
      },
      2.6,
      () => { g.setAction('arms_crossed'); this.#leave(); },
    ]);
  }

  // 玩家去翻巡邏箱：第一次看簽到表，第二次手癢自己簽
  box() {
    const s = this.s;
    s.player.playHands?.('grab');
    s.audio.play('paper');
    this.boxLooks++;
    if (this.boxLooks === 1 || this.forged) {
      s.hud.toast(`巡邏簽到表：${this.signs.slice(-3).join('／')}${this.forged ? '／桂圓' : ''}`, '', 3600);
      return;
    }
    this.forged = true;
    s.audio.play('pen_scribble');
    this.ledger.log('patrol_forged', '在巡邏箱的簽到表上簽了自己的名字');
    s.hud.toast(`巡邏簽到表：${this.signs.slice(-2).join('／')}／桂圓`, '', 3200); // 不解釋，表上就多了一格
  }

  // 今天對人動手了（直接丟中、蓋章在額頭、弄哭弱勢的人、鐵門壓到人）：之後警察可以一路處理到帶走
  struckPerson() { this.struck = true; if (this.time - (this.struckAt ?? -9) > 2) this.strikes++; this.struckAt = this.time; } // 同一下打到好幾個人只算一次

  // ---------- 有人報警 ----------
  // reason：'report'（客人打 110）、'guard'（警衛用對講機）、'hurt'（欺負老人家，jump 直接跳一級）
  call(reason, { who = '', text = '', jump = 0, delay, elder = false } = {}) {
    const s = this.s;
    if (reason === 'hurt') this.struckPerson();
    if (!this.stocked) { this.stocked = true; import('../audio/stock.js').then((m) => m.stockPolice(s.voice)).catch(() => {}); }
    if (s.phase !== 'shift' || this.holding) return;
    if (this.present) {
      const soon = s.minutes - this.lastVisitMin < VISIT_GAP_MIN; // 這一趟已經處理過你，現場只會再喊一聲
      this.incident({ report: true, fragile: jump > 0, who, text });
      if (!(reason === 'hurt' && soon)) return; // 欺負弱勢的報案不會因為間隔拉長就不見：照樣排下一趟
    }
    if (this.job?.type === 'report') { this.job.call.jump = Math.max(this.job.call.jump ?? 0, jump); return; } // 已經在路上
    const same = this.calls.find((c) => c.type === 'report');
    if (same) { same.jump = Math.max(same.jump ?? 0, jump); return; }
    // 上一趟才剛走，派出所不會馬上又派人：至少隔 VISIT_GAP_MIN（遊戲時間）
    this.calls.push({ type: 'report', at: Math.max(s.minutes + (delay ?? rnd(2, 3.5)), (this.lastVisitMin ?? -99) + VISIT_GAP_MIN), reason, who, text, jump, elder });
  }

  #report(call) {
    const s = this.s;
    if (this.#fedUp && this.pursue(2, call.text)) return;
    const job = this.job = { type: 'report', call };
    s.audio.play('police_siren_far', { at: { x: 4, y: 2, z: -22 } });
    job.seq = this.stage.seq([
      3.4,
      () => {
        s.audio.play('siren_stop', { at: { x: 0, y: 2, z: -18 }, volume: 0.6 });
        s.audio.play('walkie_talkie', { at: { x: 0, y: 1.5, z: -15 }, volume: 0.8 });
        this.#spawn(this.level >= 1 || call.jump ? 2 : 1);
      },
      (next) => this.#walkIn(AT_COUNTER, { speed: 2.6 }, next), // 快步走過來
      () => this.#ladder(job.call),
    ]);
  }

  // 員警人在現場，親眼看到（或有人當場跟他講）
  incident({ fragile = false, roast = false, gate = false, report = false, who = '', text = '' } = {}) {
    if (!this.present || this.holding || !this.officers.length) return;
    const o = this.officers[0];
    if (roast || gate) { // 不到報案的程度，唸一句
      const key = roast ? 'roast' : 'gate';
      if (this.remarked[key]) return;
      this.remarked[key] = true;
      this.stage.later(2.5, () => { if (this.officers.includes(o)) this.#say(o, NAMES[0], roast ? '廣播不是這樣用的吧。' : '營業時間拉鐵門？裡面的人怎麼出去？', false); });
      this.ledger.log('police_remark', roast ? '員警在場聽到你用廣播唸客人，皺了一下眉頭' : '員警在場看到鐵門被拉下來', { boss: 1 });
      return;
    }
    if (this.time - this.lastEsc < 9) return; // 同一件事不重複算
    if (this.s.minutes - this.lastVisitMin < VISIT_GAP_MIN) { // 才剛處理過你：人還在場就再喊一聲，不會連續升級
      this.lastEsc = this.time;
      this.stage.watch(o, 5);
      this.#say(o, NAMES[0], this.fresh('我還站在這裡喔。', '剛剛才講過，東西放下。', '你是聽不懂是不是？'), false);
      return;
    }
    this.lastEsc = this.time;
    if (this.#fedUp && this.pursue(2, '員警當場看到你又對人動手')) return;
    this.#cancelJob();
    this.#unfreeze();
    const job = this.job = { type: 'report', call: { onSite: true, jump: fragile ? 1 : 0, who, text: text || (report ? '有人當場跟員警說你丟人' : `員警當場看到你${fragile ? '欺負客人' : '拿東西丟人'}`) } };
    this.stage.watch(o, 6);
    this.#say(o, NAMES[0], report ? this.fresh('怎麼了？誰丟誰？', '你是聽不懂是不是？') : this.fresh('欸欸欸！我人站在這裡你還丟？', '喂！3 號那個，你在幹嘛？', '你是聽不懂是不是？'));
    job.seq = this.stage.seq([
      1.2,
      (next) => this.#walkIn(AT_COUNTER, { speed: 2.6 }, next),
      () => this.#ladder(job.call),
    ]);
  }

  nameOf(person) { const i = this.officers.indexOf(person); return i >= 0 ? NAMES[i] : null; }

  // 你丟到警察。direct：出手後直接丟中（false 是別的地方彈過去波及到的）
  hit(person, kind, dir, direct = true) {
    const i = Math.max(0, this.officers.indexOf(person));
    person.hit?.(dir, 0.8);
    if (this.chase?.on) { if (direct) { this.hits++; this.chase.hit(person, ['stamp', 'coinbag', 'reject_stamp', 'orange'].includes(kind) ? 1.6 : 1, false, true); } return; }
    if (!direct) { // 彈過去的不算故意丟警察：當成他人在現場看到你亂丟
      this.ledger.log('throw_hit', `丟出去的${OBJ_NAME[kind] ?? '東西'}彈到${NAMES[i]}身上`, { who: 'police', obj: kind, boss: 1 });
      this.s.witness('throw_hit', person.group.position, { radius: 10 });
      return this.incident({ who: NAMES[i] });
    }
    this.struckPerson();
    this.hits++;
    this.ledger.log('throw_hit', `用${OBJ_NAME[kind] ?? '東西'}丟中${NAMES[i]}`, { who: 'police', obj: kind, boss: 3 });
    this.s.witness('throw_hit', person.group.position, { radius: 10 });
    if (this.holding) return;
    if ((this.hits >= 2 || this.level >= 1) && this.pursue(2, `拿東西丟${NAMES[i]}`)) return; // 丟警察第二次，或已經被處理過：直接上來抓
    if (this.s.minutes - this.lastVisitMin < VISIT_GAP_MIN) { // 這一趟已經處理過你：一趟只升一級，這筆記著，下一趟再算
      if (this.time - this.lastEsc >= 9) { this.lastEsc = this.time; this.stage.watch(person, 8); this.#say(person, NAMES[i], this.fresh('……你剛剛，是丟我嗎？', '欸欸欸！我人站在這裡你還丟？', '你是聽不懂是不是？'), false); }
      if (this.s.phase === 'shift' && !this.calls.some((c) => c.type === 'report')) this.calls.push({ type: 'report', at: this.lastVisitMin + VISIT_GAP_MIN, reason: 'report', who: NAMES[i], text: `拿東西丟${NAMES[i]}`, jump: 1, assault: true });
      return;
    }
    this.#cancelJob();
    this.#unfreeze();
    this.lastEsc = this.time;
    const job = this.job = { type: 'report', call: { onSite: true, jump: 1, assault: true, text: `拿東西丟${NAMES[i]}` } };
    this.stage.watch(person, 8);
    job.seq = this.stage.seq([
      0.6,
      () => this.#say(person, NAMES[i], this.fresh('……你剛剛，是丟我嗎？', '欸欸欸！我人站在這裡你還丟？')),
      2.8,
      (next) => this.#walkIn(AT_COUNTER, { speed: 2.4 }, next),
      () => this.#ladder(job.call),
    ]);
  }

  // 給 mayhem/cleanup.js：有人報案說銀行裡有槍聲（或員警當場看到）。員警走進來站到 spots，之後怎麼演交給 run。
  // force：手上原本的事先放下。回 false = 現在排不進去。
  // run 拿到 { say(i, 台詞), walk(i, 點, cb), seq(步驟), leave(), arrest(事件簿文字) }
  inspect(run, { force = false, spots = AT_COUNTER } = {}) {
    const s = this.s;
    if (s.phase !== 'shift' || this.holding || (this.job && !force)) return false;
    this.#cancelJob(); this.#unfreeze();
    const job = this.job = { type: 'inspect' };
    const kit = {
      say: (i, text) => this.#osay(i, text),
      walk: (i, points, cb) => (this.officers[i] ? this.stage.move(this.officers[i], points, 1.6, cb, 'idle') : cb?.()),
      seq: (steps) => { job.seq?.cancel(); return (job.seq = this.stage.seq(steps)); },
      leave: () => this.#leave(),
      arrest: (text) => this.pursue(3, text),
      known: this.met > 0, // 今天見過你了
      again: (text, shots = true) => { job.type = 'report'; this.#walkIn(AT_COUNTER, { speed: 2.6 }, () => this.#ladder({ text, shots })); }, // 不再巡一圈：直接走到你面前
    };
    const go = () => { if (this.job !== job) return; if (kit.known) return run(kit); this.met++; this.level = Math.max(this.level, 1); this.visits++; this.lastVisitMin = s.minutes; for (const o of this.officers) { faceTo(o, s.camera.position); this.stage.watch(o, 12); } run(kit); };
    if (this.officers.length) { this.#walkIn(spots, { speed: 2.4 }, go); return true; }
    s.audio.play('police_siren_far', { at: { x: 4, y: 2, z: -22 } });
    job.seq = this.stage.seq([
      2.6,
      () => { s.audio.play('siren_stop', { at: { x: 0, y: 2, z: -18 }, volume: 0.6 }); this.#spawn(2); },
      (next) => this.#walkIn(spots, { speed: 2.1 }, next),
      go,
    ]);
    return true;
  }

  // 接手已經在大廳裡的員警（荒唐事件「搶匪」按警鈴叫來的那兩位）
  adopt(people) {
    for (const o of people) if (this.officers.length < 2) { o.voiceId = 'police'; this.officers.push(o); }
    this.present = this.officers.length > 0; this.s.refreshTargets?.();
  }

  // 三級：口頭勸導 → 抄資料 → 帶回派出所。一次升一級。
  #ladder(call) {
    const s = this.s, job = this.job, [a, b] = this.officers;
    if (!a || !job) return;
    this.lastEsc = this.time;
    // 一次只升一級：再誇張也要第三次到場才帶走，不然亂玩兩三分鐘就結束了。沒對人動手的話停在抄資料
    // 「襄理今天請假」是給人純惡搞的：就算對人動手，也停在抄資料，一定玩得到打烊
    const guns = this.r.mayhem.weapons?.after.count.shots ?? 0, shots = call.shots || guns > (this.shotsTold ?? 0); this.shotsTold = guns; // 這一趟之前你開過槍：講的是槍，不是「東西不能丟」
    if ((this.struck && this.level >= PROPERTY_MAX_LEVEL || this.vowed && (shots || this.struck)) && this.pursue(2, call.text)) return; // 說過「再有下一次」：說到做到
    this.strikesSeen = this.strikes;
    this.level = Math.min(PROPERTY_MAX_LEVEL, this.level + 1);
    this.lastVisitMin = s.minutes;
    const lv = this.level;
    this.visits++;
    for (const o of this.officers) { faceTo(o, s.camera.position); this.stage.watch(o, 30); }
    const known = this.met++ > 0, vow = () => { if (this.struck || shots) this.vowed = true; this.#osay(0, this.struck || shots ? this.fresh('我講白一點。再有下一次，就是請你回所裡說明了。', '下次不要再讓我看到。') : this.fresh('下次不要再讓我看到。')); }; // 只砸東西的不會被帶走：不講做不到的話
    const why = call.text || (shots ? '有人報案說銀行裡有槍聲' : '有民眾報案說行員拿東西丟人');
    this.ledger.log('police_visit', `派出所員警到櫃檯前：${why}`, { who: call.who ?? '', level: lv, about: 'you' }); // about：警察這一趟是為了誰。you 衝著你來、care 陪客人防詐騙、other 處理別人。日報照這個分，不看文字
    const open = call.assault ? this.fresh('丟警察，這個叫妨害公務，你知道嗎？', '你是聽不懂是不是？')
      : call.bell ? '' : call.onSite ? this.fresh('我在旁邊看得很清楚。', '又是你。', '你是聽不懂是不是？')
      : known ? this.fresh('派出所。又是 3 號櫃檯。', '又是你。', '你是聽不懂是不是？')
        : call.jump ? `你好，派出所。有人報案，說這邊的行員對客人動手，${call.elder ? '客人年紀還不小' : '人都被弄哭了'}。`
          : shots ? '派出所。有人報案，說這裡有槍聲。'
            : lv === 1 ? '你好，派出所。有民眾報案，說這邊有行員拿東西丟人。3 號櫃檯，是你嗎？' : this.fresh('派出所。又是 3 號櫃檯。', '又是你。');
    if (lv === 1) {
      job.seq = this.stage.seq([
        () => this.#osay(0, open),
        2.2,
        () => this.#osay(0, this.fresh('手先放桌上，我看得到的地方。')),
        3.0,
        () => this.r.bossComes('警察來了', '警察先生不好意思，是我們管教不周，內部一定檢討……', null),
        () => { act(a, 'point_down', 'talk'); if (shots) vow(); else this.#say(a, NAMES[0], '這次先口頭勸導。客人再怎麼樣，東西不能丟，好不好？'); },
        () => this.ledger.log('police_warn', shots ? '員警口頭勸導：營業大廳不可以有槍聲' : '員警口頭勸導：客人再怎麼樣，東西不能丟'), // 襄理已經出來鞠躬了，這一筆不再另外算
        4.8,
        () => this.#leave(),
      ]);
    } else if (this.idTaken) { // 資料早就抄過了：看著你、嘆氣，一句話就走
      job.seq = this.stage.seq([
        () => { act(a, 'angry_point', 'hands_hips'); if (b) act(b, 'sigh', 'arms_crossed'); this.#say(a, NAMES[0], open); },
        3.2,
        () => act(a, 'sigh', 'hands_hips'),
        1.8,
        () => { act(a, 'point_down', 'hands_hips'); vow(); },
        () => this.ledger.log('police_warn', '員警第三次為了 3 號櫃檯跑一趟，看著你搖頭'),
        4.4,
        () => this.#leave(),
      ]);
    } else if (lv === 2) {
      this.idTaken = true;
      job.seq = this.stage.seq([
        () => this.#osay(0, open),
        4.2,
        () => {
          act(a, 'write', 'idle');
          s.audio.play('pen_scribble', { at: this.#head(a) });
          this.#say(a, NAMES[0], '身分證借我登記一下。姓名、出生年月日，唸給我。');
          if (b) act(b, 'hands_hips', 'arms_crossed');
        },
        () => this.ledger.log('police_id', '員警抄了你的資料，說再一次就請你回派出所', { boss: 2 }),
        4.8,
        () => this.r.bossComes('警察第二次來', '是、是，我們一定處理，一定處理……', '（小聲）你到底想怎樣？'),
        vow,
        4.6,
        () => this.#leave(),
      ]);
    }
  }

  // ---------- 警民連線按鈕 ----------
  // 櫃檯下面那顆。有人闖進櫃檯、在打你、追你、丟你（或剛鬧完不到 20 秒，rage.js 的 trouble）＝按對了：員警進來把他帶走。
  // 真的沒事才是誤觸：員警還是會衝進來確認，襄理出來鞠躬。
  alarm() {
    const s = this.s;
    if (s.phase !== 'shift' || this.holding || this.job?.type === 'alarm') return;
    const bad = this.r.rage?.trouble ?? null;
    if (bad) return this.#alarmRight(bad);
    const n = ++this.alarms;
    s.player.playHands?.('press');
    this.#cancelJob();
    this.bell?.stop?.(0.1);
    this.bell = s.audio.loop?.('alarm_bell', { volume: 0.9 });
    this.ledger.log('alarm_press', n === 1 ? '按了櫃檯下面的警民連線按鈕，警鈴大響' : `第 ${n} 次按警民連線按鈕`);
    s.witness('alarm_false', s.player.pos, { loud: true });
    this.#freeze();
    const job = this.job = { type: 'alarm', cleanup: () => { this.bell?.stop?.(0.3); this.bell = null; this.#unfreeze(); } };
    this.stage.later(0.8, () => this.#guardSay('大家先蹲下！不要動！'));
    const inside = this.present && this.officers.length > 0;
    job.seq = this.stage.seq([
      inside ? 0.6 : 2.6,
      () => { if (!inside) s.audio.play('police_siren_far', { at: { x: 4, y: 2, z: -22 }, volume: 1 }); },
      inside ? 0.2 : 3.6,
      () => { if (!inside) s.audio.play('siren_stop', { at: { x: 0, y: 2, z: -18 } }); this.#spawn(2); },
      (next) => this.#walkIn([V(0.9, -2.3), V(-1.6, -3.5)], { speed: 4.4, run: true }, next),
      () => {
        const [a, b] = this.officers;
        faceTo(a, s.camera.position); act(a, 'angry_point', 'angry_point');
        if (b) { b.group.rotation.y = Math.PI; act(b, 'hands_hips', 'arms_crossed'); }
        if (n === 1) this.#say(a, NAMES[0], this.fresh('警察！通通不要動！', '警察！通通趴下！')); // 第二次按：衝進來一看又是你，不喊了
      },
      n === 1 ? 2.8 : 1.4,
      () => { if (n > 1) { for (const o of this.officers) act(o, 'sigh', 'hands_hips'); return; } const b = this.officers[1] ?? this.officers[0]; this.#say(b, NAMES[this.officers.indexOf(b)], '……搶匪呢？'); },
      2.6,
      () => {
        this.bell?.stop?.(0.4); this.bell = null;
        // 先讓襄理出來鞠躬，再記這一筆（他之後還會找你算）
        this.r.bossComes('警鈴響了', '誤觸！誤觸！警察先生不好意思，是同仁不小心按到的……', '（小聲）那一顆你也敢按？');
        this.ledger.log('alarm_false', n === 1 ? `員警衝進來才發現是誤觸${s.bossAway ? '' : '，襄理出來鞠躬賠罪'}` : `第 ${n} 次誤觸警民連線，員警又白跑一趟`, { boss: 2 });
      },
      3.4,
      (next) => {
        const a = this.officers[0];
        if (n === 1 || (n === 2 && s.bossAway)) { // 襄理請假：第二次沒有人可以簽報告，員警照第一次那樣唸
          this.#osay(0, this.fresh('誤觸我們也是要到場確認。那顆不是叫號鈕，下次看清楚。', '下次不要再讓我看到。'));
          this.stage.later(4.8, next);
        } else if (n === 2) {
          act(a, 'write', 'idle'); s.audio.play('pen_scribble', { at: this.#head(a) });
          this.#say(a, NAMES[0], '又是這一間。第二次了，這次要寫報告，襄理麻煩在這邊簽名。');
          this.ledger.log('alarm_report', '第二次誤觸警鈴：員警要求寫報告，襄理在上面簽了名', { boss: 2 }); // 第二次，襄理的火氣加倍
          this.stage.later(5.4, next);
        } else {
          this.#unfreeze();
          this.#osay(0, this.fresh('一個下午按三次，這個我沒辦法當誤觸。', '你是聽不懂是不是？'));
          this.stage.later(4.0, () => { this.job = { type: 'report', call: {} }; this.level = Math.max(this.level, 1); this.#ladder({ bell: true, text: '一個下午按了三次警民連線' }); }); // 講的是警鈴：直接抄資料，不講「東西不能丟」
        }
      },
      () => {
        this.#unfreeze();
        const c = s.crowd.list.find((x) => x.state === 'waiting');
        if (c) this.#say(c.person, this.r.nameOf(c), pick(['嚇死人了啦！', '我以為真的有搶劫……', '我心臟不好捏。']), false);
        this.#leave();
      },
    ]);
  }

  // 按對了：兩位員警衝進來，把闖進櫃檯的帶出去。不算誤觸、不算客訴，襄理不罵人
  #alarmRight({ c, name, in: inside }) {
    const s = this.s, here = this.present && this.officers.length > 0, G = this.r.rage;
    s.player.playHands?.('press'); this.#cancelJob();
    this.bell?.stop?.(0.1); this.bell = s.audio.loop?.('alarm_bell', { volume: 0.9 });
    this.ledger.log('alarm_right', inside ? '有人闖進櫃檯，你按了警鈴' : `${name} 在櫃檯鬧事，你按了警鈴`, { who: name });
    this.#freeze();
    const job = this.job = { type: 'alarm', right: true, cleanup: () => { this.bell?.stop?.(0.3); this.bell = null; this.#unfreeze(); } };
    const still = () => s.crowd.list.includes(c) && !c.dead && !/leaving/.test(c.state) && c.rage && c.rage.mode !== 'exit';
    this.stage.later(0.8, () => this.#guardSay('大家先蹲下！不要動！'));
    job.seq = this.stage.seq([
      here ? 0.4 : 1.8,
      () => { if (!here) s.audio.play('police_siren_far', { at: { x: 4, y: 2, z: -22 }, volume: 1 }); },
      here ? 0.2 : 2.8,
      () => { if (!here) s.audio.play('siren_stop', { at: { x: 0, y: 2, z: -18 } }); this.#spawn(2); },
      (next) => this.#walkIn([V(0.9, -2.0), V(-1.6, -3.2)], { speed: 4.6, run: true }, next),
      () => {
        const [a, b] = this.officers; this.bell?.stop?.(0.4); this.bell = null;
        for (const o of this.officers) { if (still()) faceTo(o, c.pos); else faceTo(o, s.camera.position); }
        act(a, 'angry_point', 'angry_point'); if (b) act(b, 'hands_hips', 'arms_crossed');
        this.#say(a, NAMES[0], this.fresh('警察！通通不要動！', '警察！通通趴下！', '手舉起來！讓我看到你的手！'));
      },
      2.6,
      (next) => {
        if (!still()) { // 他先跑了
          const b = this.officers[1] ?? this.officers[0]; act(b, 'peek', 'arms_crossed'); this.#say(b, NAMES[this.officers.indexOf(b)], this.fresh('人咧？剛剛還在這裡。', '分開找。'));
          this.ledger.log('police_visit', `${inside ? '有人闖進櫃檯，' : ''}員警趕到的時候 ${name} 已經跑了`, { who: name, good: true, about: 'other' });
          return this.stage.later(3, next);
        }
        const a = this.officers[0]; faceTo(a, c.pos); act(a, 'angry_point', 'hands_hips');
        this.#say(a, NAMES[0], c.pos.z > 0 ? this.fresh('好了，出來吧。不要再鬧了。', '沒你的事，手放開！', '走，看前面。') : this.fresh('好，那跟我們回去講清楚。', '走，看前面。'));
        if ((c.hits ?? 0) > 0 && !c.rage.self) this.stage.later(2.6, () => { if (still()) { act(c.person, 'angry_point', 'arms_crossed'); this.#say(c.person, name, '是他先拿東西丟我的！你問他！'); } }); // 是你先惹他的，他會講；但闖進來的還是他
        this.stage.later((c.hits ?? 0) > 0 && !c.rage.self ? 6 : 3.4, () => {
          if (still()) { G.take(c); this.ledger.log('police_visit', `${name} 闖進櫃檯，被員警帶了出去`, { who: name, good: true, about: 'other' }); }
          const b = this.officers[1]; if (b) this.stage.move(b, [V(2.6, -5.5)], 2, () => faceTo(b, c.pos), 'arms_crossed'); // 一位跟著他走
          this.stage.later(2.2, next);
        });
      },
      () => { const a = this.officers[0]; if (!a) return; faceTo(a, s.camera.position); this.#osay(0, this.armed || this.ran ? '' : this.fresh('好，沒事就好。有狀況再打來。', '辛苦了。以後有這種的，一樣打給我們。')); this.#unfreeze(); }, // 你手上還拿著武器：不可能沒事，指著你
      3.4,
      () => {
        s.witness('police', s.player.pos, { loud: true });
        const w = s.coworker; if (s.peipei.present && !s.sceneplay?.on) { w.lookAt(s.camera.position); this.stage.later(3, () => w.lookAt(null)); }
        this.#leave();
      },
    ]);
  }

  #freeze() {
    const s = this.s;
    this.frozen = s.crowd.list.filter((c) => c.state === 'waiting' || c.state === 'at_window');
    this.frozen.forEach((c, i) => {
      if (c.informing) return;
      c.person.setExpression('shocked');
      act(c.person, i % 3 === 0 ? 'hands_up' : 'cower', 'stunned');
    });
    act(s.guard, 'angry_point', 'arms_crossed');
  }

  #unfreeze() {
    const s = this.s;
    for (const c of this.frozen) {
      if (c.informing) continue;
      if (c.state === 'waiting') { c.person.setAction(c.idleAction ?? 'idle'); c.person.setExpression('neutral'); }
      else if (c.state === 'at_window') c.person.setAction('arms_crossed');
    }
    if (this.frozen.length) s.guard.setAction('arms_crossed');
    this.frozen = [];
  }

  // ---------- 桌上話機 ----------
  // 回傳 true 表示這通電話是打給派出所（阻詐護鈔、或有人在櫃檯咆哮）
  // 這位客人已經請派出所來了：'coming' 在路上、'here' 人到了正在講
  helping(svc) {
    if (!svc?.policeAsked) return null;
    if (this.holdSvc === svc && this.job && /assist|rowdy/.test(this.job.type)) return svc.copHere ? 'here' : 'coming'; // 走到窗口才算到
    return this.calls.some((c) => c.svc === svc) ? 'coming' : null;
  }
  canCall(svc) { return !svc.policeAsked && !this.holding && !this.job && !this.calls.some((c) => c.type !== 'report'); }

  phone(svc) {
    const s = this.s;
    if (s.phase !== 'shift' || !svc?.arrived) return false;
    // 已經報過案、人在路上或就在現場：講實話，不出團購專線的笑話
    const coming = svc.policeAsked || this.holding || this.calls.some((c) => c.svc === svc);
    if (coming || this.chasing) { s.audio.play('phone_dial'); s.hud.toast(this.present || this.helping(svc) === 'here' ? '派出所：「員警就在你們那邊，直接跟他說。」' : '派出所：「已經派人過去了，請稍等。」'); return true; }
    this.calls = this.calls.filter((c) => !c.svc || c.svc === s.svc); // 上一位的案子，人已經走了：不用派了
    const c = svc.customer;
    const scam = svc.event?.cat === '關懷提問與阻詐' && !svc.phoneSmashed;
    const rowdy = !scam && !this.r.isFragileCust(c) && ((svc.warned ?? 0) >= 4 || (c.pokes ?? 0) >= 4 || c.rowdy);
    if (!scam && !rowdy) return false;
    if (rowdy && this.job && this.job.type !== 'patrol') { s.hud.toast('派出所：「員警已經在你們那邊了。」'); return true; } // 詐騙案照樣排進去，現場的事處理完就換這一件
    if (scam && this.assists >= 2) return false; // 同一班第三位起：165 在電話裡就處理掉了，不再請人跑一趟（舞台留給對手戲）
    svc.policeAsked = true;
    this.holdSvc = svc;
    s.audio.play('phone_dial');
    const name = this.r.nameOf(c);
    if (scam) {
      const k = scamSet(svc.event);
      if (k.cash) this.#say(null, '你（話機）', '派出所你好，桂圓銀行雲朵路分行。有位客人要領比較大筆的現金，想請你們以護鈔名義過來協助。');
      else s.hud.toast(`你跟派出所說：${name} ${k.why}，請他們來一趟`);
      this.ledger.log('police_called', k.cash ? `打話機請派出所以護鈔名義到場，協助 ${name}` : `打話機請派出所過來，陪 ${name} 問清楚`, { who: name });
    } else {
      this.#say(null, '你（話機）', '派出所你好，桂圓銀行。櫃檯有客人大聲咆哮、拍桌，麻煩派人過來。');
      this.ledger.log('police_called', `打話機請派出所來處理在櫃檯拍桌的 ${name}`, { who: name });
    }
    const near = this.present && this.officers.length === 1; // 從你掛電話到人站在窗口：15 秒內（巡邏車就在附近）。due：再怎麼拖也是這個時候出發
    this.calls.push({ type: scam ? 'assist' : 'rowdy', at: s.minutes + (near ? 0.15 : rnd(0.5, 0.8)), due: s.minutes + (near ? 0.6 : 1.3), svc });
    return true;
  }

  #stillHere(svc) { return this.s.svc === svc && svc.arrived && svc.customer.state === 'at_window'; }

  // 這位在等警察嗎；他的事都辦完了就快一點到，不要讓他一直站著
  waitingFor(svc) { return !!svc && this.holdSvc === svc && (this.job?.type === 'assist' || this.calls.some((c) => c.type === 'assist' && c.svc === svc)); }
  hold(svc, min, due = 0) { const c = this.calls.find((x) => x.svc === svc); if (c && due) c.due = Math.max(c.due ?? 0, this.s.minutes + due); if (c) c.at = Math.min(c.due ?? 1e9, this.s.minutes + min); return !!c; } // 還在跟他說話：晚一點進門，但是最晚不超過 due
  cancel(svc) { this.calls = this.calls.filter((x) => x.svc !== svc); if (this.holdSvc === svc) this.holdSvc = null; }
  hurry(svc, min = 0.4) { const c = this.calls.find((x) => x.svc === svc); if (c) c.at = Math.min(c.at, this.s.minutes + min); }

  // 臨櫃阻詐：員警到場，耐心解說、舉最近的案例，陪客人當場打電話給家人確認
  #assist(svc) {
    const s = this.s, c = svc.customer, p = c.person, name = this.r.nameOf(c), k = scamSet(svc.event), first = this.assists++ === 0;
    this.#spawn(1);
    const o = this.officers[0]; let mine = false; // mine：人已經交給員警，窗口還給你了
    const lost = () => mine && (c.dead || !s.crowd.list.includes(c) || c.state !== 'visitor' || (c.rage && c.rage.mode !== 'exit')); // 被你打了、氣起來了：這一段就到這裡
    const job = this.job = { type: 'assist', cleanup: () => { if (this.holdSvc === svc) this.holdSvc = null; if (mine && !lost()) { p.setAction('idle'); s.crowd.leave(c); } } };
    s.audio.play('walkie_talkie', { at: { x: 0, y: 1.5, z: -15 }, volume: 0.7 });
    const gone = () => {
      if (mine ? !lost() : this.#stillHere(svc)) return false;
      job.seq?.cancel(); this.holdSvc = null;
      if (!mine) { this.#say(o, NAMES[0], this.armed || this.ran ? '' : this.fresh('客人已經離開了？好，沒事就好。有狀況再打。', '人走了？好，那我巡一下就離開。'), false); this.ledger.log('police_visit', '員警到場時客人已經離開', { about: 'care' }); }
      this.stage.later(mine ? 1 : 3, () => this.#leave());
      return true;
    };
    const hush = (next) => { let n = 0; const t = () => (s.voice.busy && n++ < 12 ? this.stage.later(0.4, t) : next()); t(); }; // 等上一句講完：最後那句道謝不能被擠掉
    const bye = () => { feel(s, p, 'saved'); /* 打完電話醒過來了：不記的話他還在氣，道謝會被換成「這個要弄很久嗎」 */ const L = endOf(svc.event, c.voice), l = s.director.fresh(L)[0]; if (l) this.#say(p, name, l, true, true); }; // 領現金的說不領了，匯款的說改天再來
    job.seq = this.stage.seq([
      (next) => this.#walkIn([V(0.95, -1.25)], { speed: 3.3, run: true }, next),
      () => {
        if (gone()) return;
        this.visits++; svc.copHere = true; svc.phoneSmashed = true; // 電話那頭不講了
        faceTo(o, c.pos); p.setAction('idle'); p.setExpression(first ? 'sad' : 'shocked');
        if (first && k.cash) this.#osay(0, '您好，我是派出所的。聽說您今天要領比較大筆的現金，我們過來陪您一下。'); else act(o, 'nice_nod', 'idle');
      },
      first && k.cash ? 4.8 : 0.9, hush,
      // 帶他到旁邊慢慢打電話：窗口空出來，你可以先叫下一位，不用站著等
      () => {
        if (gone()) return;
        const amt = svc.event?.amount ? ` ${svc.event.amount}` : '錢', at = this.r.rage?.front?.near(c, 2.3, -1.95) ?? V(2.3, -1.95);
        if (first) this.#osay(0, '不然這樣，您現在打給家裡的人問一聲，我在旁邊陪您。');
        s.s.scamsStopped++; s.s.served++;
        this.ledger.log('scam_stopped', `${name} 那筆${amt}${k.kept}（員警到場，陪他打電話回家確認）`, { who: name, cop: true }); // cop：員警有到
        s.witness('kind', c.pos, { radius: 9, except: c });
        this.holdSvc = null; mine = true; svc.taken = true;
        this.k.endService({ stay: true });
        c.label ||= name; c.path = []; c.onArrive = null; c.state = 'visitor';
        c.goTo([at], () => c.face(Math.PI / 2));
        this.stage.move(o, [V(1.5, -1.05), at.clone().add(V(0.78, 0.05))], 1.7, () => faceTo(o, c.pos));
        act(o, 'salute', 'idle');
      },
      3.4, hush,
      () => { if (gone()) return; o.setAction('idle'); p.setAction('phone'); s.audio.play('phone_dial', { at: this.#head(p), volume: 0.6 }); if (first && k.home) this.#say(p, name, '……喂？你沒事喔？你人在家？……好，好，沒事就好。', false, true); },
      first && k.home ? 4.4 : 3, hush,
      () => { if (gone()) return; p.setAction('idle'); p.setExpression('happy'); bye(); },
      2.6, hush,
      () => { if (gone()) return; p.setExpression('polite'); act(p, 'bow', 'nice_nod'); },
      1.8,
      () => {
        if (gone()) return;
        s.crowd.leave(c); act(o, 'salute', 'wave');
        if (first) this.#say(o, NAMES[0], '辛苦了。以後有這種的，一樣打給我們。', false);
      },
      2.4,
      () => this.#leave(),
    ]);
  }

  // 櫃檯有人咆哮：員警警告，客人拿手機錄警察。客人要是被你丟過，他會當場講出來。
  #rowdy(svc) {
    const s = this.s, c = svc.customer, p = c.person, name = this.r.nameOf(c);
    this.#spawn(1);
    const o = this.officers[0];
    const job = this.job = { type: 'rowdy', cleanup: () => { this.holdSvc = null; } };
    s.audio.play('walkie_talkie', { at: { x: 0, y: 1.5, z: -15 }, volume: 0.7 });
    const gone = () => {
      if (this.#stillHere(svc)) return false;
      job.seq?.cancel(); this.holdSvc = null;
      this.#say(o, NAMES[0], this.armed || this.ran ? '' : this.fresh('人走了？好，那我巡一下就離開。', '客人已經離開了？好，沒事就好。有狀況再打。'), false);
      this.ledger.log('police_visit', '員警到場時鬧事的客人已經走了', { about: 'other' });
      this.stage.later(3, () => this.#leave());
      return true;
    };
    job.seq = this.stage.seq([
      (next) => this.#walkIn([V(0.95, -1.25)], { speed: 3.3, run: true }, next),
      () => {
        if (gone()) return;
        this.visits++; svc.copHere = true;
        faceTo(o, c.pos);
        this.#osay(0, this.fresh(c.voice === 'm' ? '先生，這裡是公共場所，後面還有人在等。有話好好講。' : '小姐，這裡是公共場所，後面還有人在等。有話好好講。', '我還站在這裡喔。'));
      },
      4.2,
      () => { if (gone()) return; act(p, 'film', 'phone'); p.setExpression('angry'); this.#say(p, name, '警察了不起喔？我錄起來！我要 PO 網！'); },
      3.6,
      () => { if (gone()) return; act(o, 'hands_hips', 'arms_crossed'); this.#say(o, NAMES[0], this.fresh('可以錄，那是你的權利。但是再這樣大聲，我就要請你離開了。')); },
      4.6,
      (next) => {
        if (gone()) return;
        if ((c.hits ?? 0) > 0) { // 是你先動手的
          p.setAction('angry_point');
          this.#say(p, name, '是他先拿東西丟我的！你問他！');
          this.ledger.log('police_visit', `員警來處理 ${name}，結果 ${name} 說是你先丟他的`, { who: name, about: 'you' });
          this.holdSvc = null;
          this.stage.later(3.4, () => { this.job = { type: 'report', call: {} }; this.#ladder({ onSite: true, who: name, text: `${name} 當著員警的面說你先拿東西丟他` }); });
          return;
        }
        p.setAction('arms_crossed'); p.setExpression('bored');
        this.#say(p, name, '……好啦。我小聲一點啦。');
        svc.patience = Math.max(svc.patience, 0.75); svc.warned = 1;
        this.ledger.log('police_visit', `員警警告在櫃檯拍桌的 ${name}；他安靜了，但全程拿手機錄警察`, { who: name, about: 'other' });
        s.witness('police', c.pos, { loud: true });
        this.holdSvc = null;
        this.stage.later(3.2, next);
      },
      () => this.#leave(),
    ]);
  }

  // ---------- ATM 車手（外場） ----------
  // 你走過去關心，警衛用對講機通報，員警在門口把人攔下來。er.npc 是 shift 的 Walker；done() 收掉外場任務。
  muleReport(er, done) {
    const s = this.s, w = er.npc, m = w.person;
    this.#cancelJob();
    this.mule = { walker: w, done };
    const job = this.job = { type: 'mule', cleanup: () => this.#muleEnd() };
    m.lookAt(null);
    this.#say(null, '你', '先生，機器有問題嗎？需要幫忙嗎？');
    job.seq = this.stage.seq([
      2.4,
      () => { m.setAction('phone'); m.setExpression('shocked'); this.#say(m, '戴安全帽的人', '沒、沒有。我幫朋友領的。'); },
      3.0,
      () => {
        s.audio.play('walkie_talkie', { at: s.guard.group.position });
        this.#guardSay('學長，桂圓銀行 ATM 這邊有一位，麻煩過來看一下。');
        this.ledger.log('police_called', 'ATM 前有人戴著安全帽一直換卡領錢，你過去關心，警衛通報派出所');
      },
      3.2,
      () => { this.#spawn(2); w.speed = 0.9; w.go([V(-5.6, -10.4), V(-3.9, -11.3)], null, 'phone'); },
      (next) => this.#walkIn([V(-3.1, -11.9), V(-2.6, -11.0)], { via: [], speed: 2.2 }, next),
      () => {
        const a = this.officers[0];
        this.visits++;
        w.path = []; act(m, 'hands_up', 'stunned'); m.setExpression('shocked');
        faceTo(a, m.group.position);
        this.#osay(0, '先生不好意思，證件借看一下。口袋那幾張卡，都是你本人的嗎？');
      },
      4.8,
      () => this.#say(m, '戴安全帽的人', '……我只是打工的。他叫我領，我就領。'),
      3.8,
      () => {
        this.#osay(0, '好，那跟我們回去講清楚。');
        s.s.scamsStopped++;
        this.ledger.log('scam_stopped', 'ATM 前的車手被員警帶走，身上有六張不同名字的提款卡');
        this.ledger.log('police_visit', '員警在門口把 ATM 前那個人攔下來帶走', { about: 'care' });
        s.witness('police', m.group.position, { loud: true });
      },
      3.0,
      () => {
        w.speed = 1.6; m.setExpression('sad');
        w.go([DOOR, V(0.4, -18.9)], () => this.#muleEnd(), 'idle');
        this.#leave();
      },
    ]);
  }

  // 你拿東西丟他：人跑了
  muleFled(er, done) {
    const s = this.s, w = er.npc, m = w.person;
    this.mule = { walker: w, done };
    m.lookAt(null); m.setExpression('shocked');
    this.#say(m, '戴安全帽的人', '靠！');
    w.speed = 4.6;
    w.go([V(-5.2, -10.8), V(-2.9, -11.9), DOOR, V(-6, -19)], () => this.#muleEnd(), 'idle');
    m.setAction('run');
    this.ledger.log('mule_fled', '拿東西丟 ATM 前那個戴安全帽的，他丟下兩張提款卡跑了', { boss: 1 });
    s.witness('throw_hit', m.group.position, { radius: 9 });
    this.stage.later(1.6, () => this.#guardSay('你丟他幹嘛！人跑了啦！我才剛要叫警察！'));
  }

  #muleEnd() {
    const mu = this.mule; if (!mu) return;
    this.mule = null;
    try { mu.done?.(); } catch (e) { console.error(e); }
  }
}
