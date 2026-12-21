// 世界對玩家亂玩的反應。不跟玩家說誰是什麼個性：每個人有看不到的個性值，
// 被丟、被晾著、被一直戳、看到你走進大廳、叫號鈕被狂按、鐵門白天拉下來……
// 依個性加權抽一種反應，同一個人同一招第二次會換別的反應。
// 脆弱的人（阿嬤、被騙的人、快哭的人）一律是受傷的反應，旁人會圍過來，不會有任何獎勵。
import * as THREE from 'three';
import { makeTicket } from './props.js';
import { WINDOWS_X } from '../scene/branch.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];

const TEMPER = { 聲音越來越大: 0.85, 理直氣壯: 0.75, 一臉不耐煩: 0.7, 小聲但很急: 0.5, 笑得很客氣但很堅持: 0.3, 裝沒事: 0.35, 眼眶紅紅的: 0.1, 快哭出來: 0.05 };
const HUMOR = { student: 0.55, delivery: 0.5, rusher: 0.45, uncle: 0.35, rich: 0.4 };
const PHONE = { student: 0.75, office: 0.55, rusher: 0.6, auntie: 0.45, delivery: 0.5, accountant: 0.35 };

const LINES = {
  yell: ['你丟我幹嘛？！', '你們銀行就這樣對客人喔？', '你叫什麼名字？我要客訴你！', '欸！你什麼態度！'],
  slam: ['到底在搞什麼！', '你再丟一次試試看！'],
  throwback: ['還你啦！', '接好喔！', '丟回去！'],
  laugh: ['哈哈哈你很敢欸', '你們銀行是在拍綜藝喔？', '好啦好啦，我也很想丟我們主管'],
  film: ['我錄起來了喔，等一下 PO 爆料公社', '來來來大家看，銀行員丟客人', '這個一定會紅'],
  guard: ['警衛！警衛！', '保全呢？有人丟東西啦！'],
  boss: ['叫你們主管出來！', '你們主管在哪裡？我要找主管！'],
  leave: ['我不辦了！', '什麼爛銀行，我去別家！', '算了，我明天再來，換別人辦'],
  stunned: ['……蛤？', '……'],
  hurtGrandma: ['哎唷……你怎麼這樣……', '我做錯什麼了……', '我耳朵不好，你好好講就好啊……'],
  hurt: ['你、你為什麼要丟我……', '……我只是來領錢的……', '我今天已經很慘了……'],
  bystander: ['阿嬤你還好嗎？', '欸你很過分欸！', '這樣對老人家喔？', '我要拍下來給大家看'],
  away1: ['欸？人咧？', '櫃檯有人嗎？', '喂？'],
  away2: ['有人在嗎！', '我在等欸！'],
  awayBack: ['你剛剛去哪裡？', '終於回來了……'],
  lobbyAsk: ['輪到我了沒？', '你們今天開幾個窗口啊？', '請問換外幣在哪裡辦？', '廁所在哪裡？', '你是不是要下班了？', '我的號碼剛剛是不是有叫？'],
  lobbyGrab: ['你過來！我等快一個小時了你知道嗎？', '你們是不是在摸魚？', '我要找你們主管，你們一個窗口要辦多久？'],
  lobbyGrandma: ['妹妹，我的號碼是不是過了？', '妹妹你吃飯沒？', '妹妹，那台補摺的機器我不會用……'],
  spamArgue: ['我先的！', '我號碼比較前面欸！', '剛剛叫的是我吧？', '到底叫誰啦？'],
  notDone: ['欸，我還沒辦完欸', '你在按什麼？', '你要叫下一個了喔？那我呢？'],
  gatePanic: ['欸！還沒三點半欸！', '我要出去啦！開門！', '幹嘛拉鐵門？！', '我車停在外面欸！'],
  poke: [['嗯？'], ['幹嘛？', '怎麼了？'], ['你一直點我幹嘛啦', '你到底要不要辦？'], ['我要叫你們主管了喔', '……（瞪你）']],
  pokeSoft: [['嗯？'], ['妹妹，怎麼了？'], ['要我再簽一次嗎？'], ['……（有點害怕）']],
  coworkerBack: ['還你啦！自己的客人自己顧！'],
  coworkerTattle: ['襄理～他丟我！'],
  coworkerIgnore: ['……', '（繼續滑手機）'],
  bossOffice: ['你，下班來我辦公室一趟。'],
  bossSmile: ['呵呵……年輕人很有活力喔。', '這個……我們等一下再聊。'],
  guardWarn: ['欸！我在站崗耶！', '再丟我就登記了喔。'],
  guardLaugh: ['哈，丟得不錯。下次瞄準一點。'],
};

export class Reactions {
  constructor(shift, kit) {
    this.s = shift; // Shift：公開欄位（crowd、voice、audio、player、camera、hud…）
    this.k = kit; // Shift 的私有能力：applyFx、endService、highlight、monitor、leds、coworkerHelp、bossReturn
    this.traits = new WeakMap();
    this.used = new WeakMap();
    this.ray = new THREE.Raycaster();
    this.reset();
  }

  reset() {
    this.log = []; this.s.reactionLog = this.log;
    this.time = 0; this.presses = []; this.spamCd = 0;
    this.lobbyTick = 0; this.lobbyCd = 2; this.watchers = [];
    this.movers = []; this.timers = [];
    this.away = { t: 0, stage: 0, svc: null };
  }

  record(type, who = '') { this.log.push({ type, who, min: Math.round(this.s.minutes ?? 0) }); }
  get kinds() { return new Set(this.log.map((r) => r.type)); }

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
      humor: clamp01((HUMOR[arch] ?? 0.25) + rnd(-0.2, 0.25)),
      phoneHappy: clamp01((PHONE[arch] ?? 0.2) + rnd(-0.2, 0.2)),
    };
    this.traits.set(person, t);
    return t;
  }
  custTraits(c) { return this.traitsOf(c.person, { arch: c.event?.arch, emo: c.event?.emo, protected: c.event?.protected }); }
  isFragileCust(c) { return this.custTraits(c).fragile >= 0.6; }

  // 加權抽，同一個人用過的先排除
  #pick(person, opts) {
    let used = this.used.get(person);
    if (!used) { used = new Set(); this.used.set(person, used); }
    let pool = opts.filter((o) => o.w > 0 && !used.has(o.id));
    if (!pool.length) { used.clear(); pool = opts.filter((o) => o.w > 0); }
    let r = Math.random() * pool.reduce((a, o) => a + o.w, 0);
    for (const o of pool) { r -= o.w; if (r <= 0) { used.add(o.id); return o.id; } }
    const o = pool[pool.length - 1]; used.add(o.id); return o.id;
  }

  // ---------- 小工具 ----------
  #head(p) { return p.getHeadPosition(new THREE.Vector3()); }
  #say(person, name, text, { interrupt = true } = {}) {
    return this.s.voice.say({ name, text, person, at: person ? this.#head(person) : null, interrupt });
  }
  #later(sec, fn) { this.timers.push({ t: sec, fn }); }
  #watch(person, sec) { this.watchers.push({ person, t: sec }); }
  #move(person, points, speed, cb, after = 'idle') {
    this.movers = this.movers.filter((m) => m.person !== person);
    person.setAction('walk');
    this.movers.push({ person, path: points.map((p) => p.clone()), speed, cb, after });
  }
  #fx(fx) { this.k.applyFx(fx); }
  #count() { this.s.s.fantasyCount++; }
  #name(c) { return `A${c.number}`; }

  // 每幀
  tick(dt) {
    this.time += dt;
    if (this.spamCd > 0) this.spamCd -= dt;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i]; tm.t -= dt;
      if (tm.t <= 0) { this.timers.splice(i, 1); try { tm.fn(); } catch (e) { console.error(e); } }
    }
    const eye = this.s.camera.position;
    for (let i = this.watchers.length - 1; i >= 0; i--) {
      const w = this.watchers[i]; w.t -= dt;
      if (w.t <= 0) { w.person.lookAt(null); this.watchers.splice(i, 1); } else w.person.lookAt(eye);
    }
    for (let i = this.movers.length - 1; i >= 0; i--) {
      const m = this.movers[i], g = m.person.group, tg = m.path[0];
      if (!tg) { this.movers.splice(i, 1); continue; }
      const dx = tg.x - g.position.x, dz = tg.z - g.position.z, d = Math.hypot(dx, dz);
      if (d < 0.08) {
        m.path.shift();
        if (!m.path.length) { this.movers.splice(i, 1); m.person.setAction(m.after); m.cb?.(); }
      } else {
        const st = Math.min(d, m.speed * dt);
        g.position.x += (dx / d) * st; g.position.z += (dz / d) * st;
        g.rotation.y = Math.atan2(dx, dz);
      }
    }
    if (this.s.phase !== 'shift' && this.s.phase !== 'closing') return;
    this.#tickAway(dt);
    this.lobbyTick -= dt; this.lobbyCd -= dt;
    if (this.lobbyTick <= 0) { this.lobbyTick = 0.4; this.#tickLobby(); }
  }

  // ---------- 被丟到：客人 ----------
  hitCustomer(c, { atWindow = false, kind = 'ticket', stampFace = false } = {}) {
    const t = this.custTraits(c);
    c.hits = (c.hits ?? 0) + 1;
    if (t.fragile >= 0.6) return this.#hurt(c, atWindow);
    const p = c.person, name = this.#name(c);
    const hard = kind === 'stamp' || stampFace;
    const id = c.hits >= 3 ? 'leave' : this.#pick(p, [
      { id: 'yell', w: 0.3 + t.temper },
      { id: 'slam', w: atWindow ? t.temper * 0.8 : 0 },
      { id: 'throwback', w: stampFace ? 0 : t.temper * 0.5 + t.humor * 0.3 },
      { id: 'stunned', w: hard ? 0.6 : 0.35 },
      { id: 'laugh', w: t.humor * (hard ? 0.4 : 1) },
      { id: 'film', w: t.phoneHappy * 0.8 },
      { id: 'guard', w: 0.2 + (1 - t.temper) * 0.2 },
      { id: 'boss', w: t.temper * 0.4 + (this.s.bossState === 'office' && atWindow ? 0.3 : 0) },
      { id: 'leave', w: 0.12 + (1 - t.patience) * 0.3 + (c.hits >= 2 ? 0.8 : 0) },
    ]);
    this.record('hit_' + id, name);
    this.#count();
    const svc = this.s.svc;
    switch (id) {
      case 'yell':
        p.setAction('angry_point'); p.setExpression(t.temper > 0.6 ? 'furious' : 'angry');
        this.#later(0.9, () => this.#say(p, name, pickOne(LINES.yell)));
        this.#fx({ complaint_risk: 4, fun: 5, san: 3 });
        if (svc?.customer === c) svc.patience = Math.max(0.05, svc.patience - 0.2);
        break;
      case 'slam':
        p.setAction('slam_counter'); p.setExpression('furious');
        this.s.audio.play('slap', { at: this.#head(p) });
        this.#later(0.6, () => this.#say(p, name, pickOne(LINES.slam)));
        this.#fx({ complaint_risk: 5, fun: 4, san: 1 });
        if (svc?.customer === c) svc.patience = Math.max(0.05, svc.patience - 0.25);
        break;
      case 'throwback':
        p.setExpression('smug');
        this.#later(0.5, () => { this.#throwBack(p); this.#say(p, name, pickOne(LINES.throwback)); });
        this.#fx({ san: -3, fun: 6, complaint_risk: 2 });
        break;
      case 'stunned':
        p.setAction('stunned'); p.setExpression('dizzy');
        this.k.highlight('正中額頭', { fun: 8, san: 4, complaint_risk: 3 });
        this.s.s.fantasyCount--; // highlight 自己會算一次
        this.#later(1.2, () => this.#say(p, name, pickOne(LINES.stunned)));
        if (atWindow) this.#later(2.2, () => { if (this.s.svc?.customer === c) this.k.endService({ dazed: true }); });
        else this.#later(2.5, () => p.setAction(c.idleAction ?? 'idle'));
        break;
      case 'laugh':
        p.setAction(Math.random() < 0.5 ? 'clap' : 'cheer'); p.setExpression('happy');
        this.#later(0.7, () => this.#say(p, name, pickOne(LINES.laugh)));
        this.#fx({ fun: 6, san: 4 });
        this.#later(3, () => p.setAction(atWindow ? 'idle' : c.idleAction ?? 'idle'));
        break;
      case 'film': {
        p.setAction('phone'); p.setExpression('smug');
        this.#later(0.8, () => this.#say(p, name, pickOne(LINES.film)));
        // 旁邊愛拍的人也拿出手機
        for (const o of this.s.crowd.list) {
          if (o === c || o.state !== 'waiting') continue;
          if (o.pos.distanceTo(c.pos) < 7 && this.custTraits(o).phoneHappy > 0.45) { o.person.setAction('phone'); this.#watch(o.person, 6); }
        }
        this.#fx({ complaint_risk: 8, boss: -4, fun: 4 });
        break;
      }
      case 'guard':
        p.setAction('angry_point'); p.setExpression('angry');
        this.#later(0.6, () => this.#say(p, name, pickOne(LINES.guard)));
        this.#guardComes(c.pos);
        this.#fx({ complaint_risk: 3, boss: -3, san: -2, fun: 3 });
        break;
      case 'boss':
        p.setAction('angry_point'); p.setExpression('furious');
        this.#later(0.6, () => this.#say(p, name, pickOne(LINES.boss)));
        this.#bossComes();
        this.#fx({ complaint_risk: 4, boss: -8, fun: 4 });
        break;
      case 'leave':
        p.setExpression('furious');
        this.#later(0.4, () => this.#say(p, name, pickOne(LINES.leave)));
        this.#fx({ complaint_risk: 8, fun: 6, san: 3 });
        if (atWindow && this.s.svc?.customer === c) this.#later(0.8, () => { if (this.s.svc?.customer === c) this.k.endService({ angry: true }); });
        else if (c.state === 'waiting') this.s.crowd.leave(c, { angry: true });
        break;
    }
  }

  // 脆弱的人：只有受傷的反應，旁人圍過來，沒有任何獎勵
  #hurt(c, atWindow) {
    const p = c.person, name = this.#name(c);
    c.hurt = (c.hurt ?? 0) + 1;
    p.setExpression('crying'); p.setAction(c.hurt > 1 ? 'beg' : 'stunned');
    this.record(c.hurt > 1 ? 'hurt_leave' : 'hurt', name);
    this.#later(0.7, () => this.#say(p, name, pickOne(c.event?.arch === 'grandma' ? LINES.hurtGrandma : LINES.hurt)));
    this.#bystanders(c.pos, c);
    this.#guardComes(c.pos, true);
    this.s.audio.play('crowd_boo');
    this.#fx({ complaint_risk: c.hurt > 1 ? 20 : 15, conscience: -12, san: -6, boss: -6 });
    if (c.hurt > 1) {
      if (atWindow && this.s.svc?.customer === c) this.#later(2.5, () => { if (this.s.svc?.customer === c) this.k.endService({ angry: true }); });
      else if (c.state === 'waiting') this.#later(2.5, () => this.s.crowd.leave(c, { angry: true }));
    }
  }

  // 一般的人被丟（外場的阿嬤這類脆弱的人）
  hurtPerson(person, name, at, grandma = true) {
    person.setExpression('crying'); person.setAction('beg');
    this.record('hurt', name);
    this.#later(0.7, () => this.#say(person, name, pickOne(grandma ? LINES.hurtGrandma : LINES.hurt)));
    this.#bystanders(at, null);
    this.#guardComes(at, true);
    this.s.audio.play('crowd_boo');
    this.#fx({ complaint_risk: 15, conscience: -12, san: -6, boss: -6 });
  }

  #bystanders(pos, except) {
    const near = this.s.crowd.list.filter((o) => o !== except && o.state === 'waiting' && o.pos.distanceTo(pos) < 9)
      .sort((a, b) => a.pos.distanceTo(pos) - b.pos.distanceTo(pos)).slice(0, 3);
    near.forEach((o, i) => {
      o.person.setExpression('shocked');
      this.#watch(o.person, 6);
      if (i === 0 && pos.z < -0.8) {
        // 最近的那位走過去關心
        const home = o.pos.clone();
        const to = pos.clone().add(new THREE.Vector3(rnd(-0.6, 0.6), 0, -0.7));
        this.#move(o.person, [to], 1.6, () => {
          o.person.setAction('angry_point');
          this.#say(o.person, this.#name(o), pickOne(LINES.bystander), { interrupt: false });
          this.#later(5, () => { if (o.state === 'waiting') this.#move(o.person, [home], 1.3, () => o.person.setAction(o.idleAction ?? 'idle')); });
        });
      } else o.person.setAction('angry_point');
    });
  }

  // 警衛走過來盯你
  #guardComes(pos, protect = false) {
    const g = this.s.guard, home = new THREE.Vector3(3.3, 0, -12.7);
    if (this.guardBusy) { if (protect) this.s.voice.say({ group: 'guard_protect', person: g, name: '警衛阿龍', interrupt: false }); return; }
    this.guardBusy = true;
    const spot = new THREE.Vector3(THREE.MathUtils.clamp(pos.x + 0.7, -8, 8), 0, Math.min(pos.z - 0.5, -1.3));
    this.#move(g, [spot], 2.4, () => {
      g.setAction('arms_crossed'); this.#watch(g, 7);
      if (protect) this.s.voice.say({ group: 'guard_protect', person: g, name: '警衛阿龍' });
      else this.#say(g, '警衛阿龍', '怎麼了？誰在丟東西？', { interrupt: false });
      this.#later(7, () => this.#move(g, [home], 1.4, () => { g.setAction('arms_crossed'); g.group.rotation.y = -0.4; this.guardBusy = false; }, 'arms_crossed'));
    }, 'arms_crossed');
  }

  // 襄理被叫出來（客人告狀）
  #bossComes() {
    const s = this.s;
    if (s.bossState !== 'office') return;
    s.bossState = 'summoned';
    s.bossWalker.speed = 2.2;
    s.bossWalker.go([s.branch.anchors.bossDoor, new THREE.Vector3(-1, 0, 1.9), new THREE.Vector3(0.95, 0, 0.95)], () => {
      s.bossWalker.yaw = Math.PI;
      s.boss.setExpression('forced_smile'); s.boss.setAction('beg');
      this.#say(s.boss, '林襄理', '不好意思不好意思，我來處理……', { interrupt: false });
      this.#later(2.6, () => { s.boss.setExpression('angry'); s.boss.lookAt(s.camera.position); this.#say(s.boss, '林襄理', '（小聲）你等一下給我進來。', { interrupt: false }); this.#fx({ san: -4 }); });
      this.#later(5, () => { s.boss.lookAt(null); this.k.bossReturn(0); });
    }, 'idle');
  }

  // 客人把號碼牌丟回來
  #throwBack(person) {
    const from = this.#head(person);
    const eye = this.s.camera.position.clone();
    const dir = eye.clone().sub(from).normalize();
    from.addScaledVector(dir, 0.55);
    const m = makeTicket(); m.scale.setScalar(1.6);
    this.s.projectiles.throw(m, from, dir.clone().setY(dir.y - 0.08), { kind: 'back', speed: 8 });
    person.setAction('angry_point');
    this.s.audio.play('throw_whoosh', { at: from });
    const t = from.distanceTo(eye) / 8;
    this.#later(t, () => { this.s.player.shake(0.35, 0.06); this.s.audio.play('hit_soft'); });
  }

  // ---------- 被丟到：員工 ----------
  hitCoworker() {
    const p = this.s.coworker;
    const id = this.#pick(p, [{ id: 'help', w: 0.4 }, { id: 'throwback', w: 0.3 }, { id: 'tattle', w: 0.2 }, { id: 'ignore', w: 0.3 }]);
    this.record('coworker_' + id, '珮珮姐');
    switch (id) {
      case 'help':
        this.s.voice.say({ group: 'coworker_hit', person: p, name: '珮珮姐' });
        this.k.coworkerHelp();
        this.#fx({ san: 6, fun: 8 });
        break;
      case 'throwback':
        p.setExpression('angry');
        this.#later(0.5, () => { this.#throwBack(p); this.#say(p, '珮珮姐', LINES.coworkerBack[0]); });
        this.#fx({ fun: 5, san: -2 });
        break;
      case 'tattle':
        p.setExpression('crying'); p.setAction('beg');
        this.#later(0.5, () => this.#say(p, '珮珮姐', LINES.coworkerTattle[0]));
        this.s.bossTimer = 1.5; // 襄理馬上出來巡
        this.#fx({ boss: -6, san: -3, fun: 6 });
        this.#later(4, () => p.setAction('phone'));
        break;
      case 'ignore':
        p.setExpression('bored'); p.setAction('phone');
        this.#later(0.8, () => this.#say(p, '珮珮姐', pickOne(LINES.coworkerIgnore)));
        this.#fx({ fun: 3 });
        break;
    }
  }

  hitBoss() {
    const p = this.s.boss;
    const id = this.#pick(p, [{ id: 'record', w: 0.4 }, { id: 'office', w: 0.35 }, { id: 'smile', w: 0.3 }]);
    this.record('boss_' + id, '林襄理');
    if (id === 'record') {
      this.s.voice.say({ group: 'boss_hit', person: p, name: '林襄理' });
      this.k.highlight('號碼牌，正中襄理', { san: 12, boss: -12, complaint_risk: 2, fun: 15 });
    } else if (id === 'office') {
      p.setExpression('angry'); this.#watch(p, 4);
      this.#later(0.6, () => this.#say(p, '林襄理', LINES.bossOffice[0]));
      this.#count(); this.#fx({ boss: -8, san: -6, fun: 8 });
    } else {
      p.setExpression('forced_smile'); this.#watch(p, 4);
      this.#later(0.6, () => this.#say(p, '林襄理', pickOne(LINES.bossSmile)));
      this.#count(); this.#fx({ boss: -4, san: 5, fun: 8 });
    }
  }

  hitGuard() {
    const p = this.s.guard;
    const id = this.#pick(p, [{ id: 'warn', w: 0.4 }, { id: 'stare', w: 0.35 }, { id: 'laugh', w: 0.25 }]);
    this.record('guard_' + id, '警衛阿龍');
    if (id === 'stare') { this.#guardComes(this.s.player.pos.clone().setZ(-0.8)); this.#fx({ san: -3, fun: 3 }); }
    else { this.#watch(p, 3); this.#later(0.5, () => this.#say(p, '警衛阿龍', pickOne(id === 'warn' ? LINES.guardWarn : LINES.guardLaugh))); this.#fx({ fun: 3 }); }
  }

  // ---------- 丟到東西 ----------
  onThrow(proj, from, dir, people) {
    const s = this.s;
    this.ray.set(from, dir); this.ray.far = 14; this.ray.camera = s.camera;
    const skip = new Set(people.map((p) => p.group));
    const hits = this.ray.intersectObjects(s.branch.root ? [s.branch.root] : s.scene.children, true);
    let hit = null;
    for (const h of hits) {
      let o = h.object, bad = false;
      for (let q = o; q; q = q.parent) if (skip.has(q) || q.isSprite || q === proj.mesh) { bad = true; break; }
      if (bad || o.isSprite || o.material?.visible === false || (o.material?.opacity === 0)) continue;
      hit = h; break;
    }
    if (!hit) return;
    // 有人擋在前面就交給人的判定
    for (const p of people) {
      const c = p.group.position.clone().setY(1.2);
      const v = c.clone().sub(from); const along = v.dot(dir);
      if (along > 0 && along < hit.distance && v.addScaledVector(dir, -along).length() < 0.45) return;
    }
    const pt = hit.point, mat = hit.object.material;
    const at = (x, z, r) => Math.hypot(pt.x - x, pt.z - z) < r;
    let type = 'obj_thud';
    const mon = s.branch.anchors.monitor?.mesh?.getWorldPosition?.(new THREE.Vector3());
    if (mon && pt.distanceTo(mon) < 0.45) type = 'obj_monitor';
    else if (mat?.transparent && (mat.opacity ?? 1) < 0.5) type = 'obj_glass';
    else if (pt.x < -7.6 && pt.z < -5.2 && pt.z > -12.2) type = 'obj_atm';
    else if (at(-5.6, -12.4, 0.8)) type = 'obj_kiosk';
    else if (at(8.49, -11.25, 0.9)) type = 'obj_water';
    else if (pt.y > 1.7 && Math.abs(pt.z) > 8.5) type = 'obj_wall';
    const delay = hit.distance / 10;
    this.#later(delay, () => {
      proj.v.multiplyScalar(-0.2); proj.v.y = 1;
      this.record(type);
      switch (type) {
        case 'obj_monitor':
          s.audio.play('hit_hard', { at: pt });
          this.k.monitor(['!系統錯誤 0x3A', '偵測到外力撞擊', '', '請洽資訊室分機 1234']);
          break;
        case 'obj_glass': {
          s.audio.play('hit_hard', { at: pt, volume: 0.7 });
          const c = s.svc?.arrived ? s.svc.customer : null;
          if (c) { c.person.hit(new THREE.Vector3(0, 0, -1), 0.3); c.person.setExpression('shocked'); this.#later(0.5, () => this.#say(c.person, this.#name(c), pickOne(['嚇死人喔！', '你幹嘛敲玻璃？']), { interrupt: false })); }
          break;
        }
        case 'obj_atm':
          s.audio.play('number_beep', { at: pt }); this.#later(0.25, () => s.audio.play('number_beep', { at: pt }));
          this.#nearestSays(pt, ['ATM 剛剛叫了一聲欸', '嚇死我了……']);
          break;
        case 'obj_kiosk':
          s.audio.play('number_beep', { at: pt });
          this.#nearestSays(pt, ['它是不是又卡紙了？', '號碼牌機被打到了啦']);
          break;
        case 'obj_water':
          s.audio.play('paper_flutter', { at: pt });
          this.#nearestSays(pt, ['水灑出來了啦！']);
          this.#fx({ complaint_risk: 1 });
          break;
        default:
          s.audio.play('hit_soft', { at: pt });
      }
    });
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
    c.pokes = (c.pokes ?? 0) + 1;
    const soft = t.fragile >= 0.6 || t.temper < 0.3;
    const stage = Math.min(c.pokes - 1, 3);
    const line = pickOne((soft ? LINES.pokeSoft : LINES.poke)[stage]);
    this.record(soft ? 'poke_soft' : 'poke_' + stage, this.#name(c));
    this.#say(c.person, this.#name(c), line);
    if (stage >= 2 && !soft) {
      c.person.setAction(stage === 3 ? 'slam_counter' : 'arms_crossed'); c.person.setExpression('angry');
      const svc = this.s.svc; if (svc?.customer === c) svc.patience = Math.max(0.05, svc.patience - 0.12);
      if (stage === 3) { this.s.audio.play('slap', { at: this.#head(c.person) }); this.#fx({ complaint_risk: 2 }); }
    } else if (soft && stage >= 2) c.person.setExpression('sad');
  }

  // ---------- 辦到一半人不見 ----------
  #tickAway(dt) {
    const s = this.s, svc = s.svc, a = this.away;
    if (!svc?.arrived || svc.customer.state !== 'at_window') { a.t = 0; a.stage = 0; a.svc = null; return; }
    if (a.svc !== svc) { a.svc = svc; a.t = 0; a.stage = 0; }
    const desk = s.branch.anchors.playerSpot;
    const gone = Math.hypot(s.player.pos.x - desk.x, s.player.pos.z - desk.z) > 1.6;
    const c = svc.customer, p = c.person, name = this.#name(c);
    if (!gone) {
      if (a.stage >= 1) { this.record('away_back', name); this.#say(p, name, pickOne(LINES.awayBack), { interrupt: false }); p.setAction('arms_crossed'); }
      a.t = 0; a.stage = 0; return;
    }
    a.t += dt;
    if (a.stage === 0 && a.t > 5) {
      a.stage = 1; this.record('away_call', name);
      p.setExpression('bored'); this.#say(p, name, pickOne(LINES.away1), { interrupt: false });
    } else if (a.stage === 1 && a.t > 10) {
      a.stage = 2; this.record('away_knock', name);
      p.setAction('slam_counter'); p.setExpression('angry');
      s.audio.play('slap', { at: this.#head(p) }); this.#later(0.35, () => s.audio.play('slap', { at: this.#head(p) }));
      this.#say(p, name, pickOne(LINES.away2), { interrupt: false });
      this.#fx({ complaint_risk: 2 });
    } else if (a.stage === 2 && a.t > 17) {
      a.stage = 3;
      const t = this.custTraits(c);
      const toWin2 = t.fragile < 0.6 && Math.random() < 0.6;
      this.record(toWin2 ? 'away_cut_in' : 'away_leave', name);
      this.#fx({ complaint_risk: 8, boss: -3 });
      s.combo = 0; s.hud.combo(0);
      this.k.endService({ angry: true });
      if (toWin2) {
        // 跑去 2 號窗口插隊
        this.#later(0.7, () => {
          c.path = [];
          c.goTo([new THREE.Vector3(WINDOWS_X[1], 0, -1.05)], () => {
            c.face(0); p.setAction('angry_point');
            this.#say(p, name, '那我在這裡辦啦！', { interrupt: false });
            this.#later(2.2, () => { s.coworker.setExpression('shocked'); this.#say(s.coworker, '珮珮姐', '欸……這不是我的號碼耶……', { interrupt: false }); });
            this.#later(6, () => s.crowd.leave(c, { angry: true }));
          });
        });
      } else this.#say(p, name, pickOne(LINES.leave), { interrupt: false });
    }
  }

  // ---------- 走進大廳 ----------
  #tickLobby() {
    const s = this.s;
    if (s.player.pos.z > -0.9 || this.lobbyCd > 0) return;
    const me = s.player.pos;
    const near = s.crowd.list.filter((c) => c.state === 'waiting' && !c.lobbyTalked && Math.hypot(c.pos.x - me.x, c.pos.z - me.z) < 2.1);
    if (!near.length) return;
    const c = near[0];
    c.lobbyTalked = true; this.lobbyCd = 5;
    const t = this.custTraits(c), p = c.person, name = this.#name(c);
    // 旁邊的人抬頭看你
    for (const o of s.crowd.list) if (o.state === 'waiting' && Math.hypot(o.pos.x - me.x, o.pos.z - me.z) < 4.5) this.#watch(o.person, 3 + Math.random() * 2);
    this.#watch(p, 5);
    if (c.event?.arch === 'grandma') { this.record('lobby_grandma', name); this.#say(p, name, pickOne(LINES.lobbyGrandma), { interrupt: false }); p.setAction('wave'); this.#later(3, () => p.setAction(c.idleAction ?? 'idle')); return; }
    if (t.temper > 0.6) {
      this.record('lobby_grab', name);
      p.setAction('angry_point'); p.setExpression('angry');
      this.#say(p, name, pickOne(LINES.lobbyGrab), { interrupt: false });
      this.#fx({ complaint_risk: 2, san: -2 });
      this.#later(4, () => p.setAction(c.idleAction ?? 'idle'));
    } else {
      this.record('lobby_ask', name);
      this.#say(p, name, pickOne(LINES.lobbyAsk), { interrupt: false });
    }
  }

  // ---------- 叫號鈕 ----------
  // 回傳 true 表示這次按鈕被「亂按」吃掉了
  onCallPress() {
    const s = this.s;
    this.presses = this.presses.filter((t) => this.time - t < 2.5);
    this.presses.push(this.time);
    if (s.svc && this.presses.length === 1) {
      const c = s.svc.customer;
      if (s.svc.arrived) { this.record('call_not_done', this.#name(c)); this.#say(c.person, this.#name(c), pickOne(LINES.notDone), { interrupt: false }); }
      return true;
    }
    if (this.presses.length < 3 || this.spamCd > 0) return !!s.svc;
    this.spamCd = 20; this.presses = [];
    this.record('call_spam');
    // 號碼亂跳，好幾個人一起走過來吵誰先
    s.crowd.calledNumber += 2 + Math.floor(Math.random() * 3);
    this.k.leds();
    s.audio.play('dingdong'); this.#later(0.3, () => s.audio.play('dingdong')); this.#later(0.6, () => s.audio.play('number_beep'));
    s.voice.say({ key: '__tts', name: '叫號廣播', text: '來賓……A1……A1……請到……來賓……', display: '來賓……A1……A1……請到……來賓……' });
    const pool = s.crowd.list.filter((c) => c.state === 'waiting' && c !== s.svc?.customer).sort(() => Math.random() - 0.5).slice(0, 3);
    pool.forEach((c, i) => {
      const home = c.pos.clone(), face = c.person.group.rotation.y;
      c.goTo([new THREE.Vector3(-1.2 + i * 1.2 + rnd(-0.2, 0.2), 0, -1.6 - Math.random() * 0.4)], () => {
        if (c.state !== 'waiting') return;
        c.face(0); c.person.setAction('angry_point'); c.person.setExpression('angry');
        this.#later(0.4 + i * 0.9, () => this.#say(c.person, this.#name(c), pickOne(LINES.spamArgue), { interrupt: false }));
        this.#later(7 + i, () => { if (c.state === 'waiting') c.goTo([home], () => { c.face(face); c.person.setAction(c.idleAction ?? 'idle'); }); });
      });
    });
    this.#fx({ complaint_risk: 4, boss: -3, fun: 4 });
    return true;
  }

  // ---------- 白天拉鐵門 ----------
  onGateEarly(repeat) {
    const s = this.s;
    this.record(repeat ? 'gate_early_again' : 'gate_early');
    const waiting = s.crowd.list.filter((c) => c.state === 'waiting');
    waiting.forEach((c) => { c.person.setExpression('shocked'); this.#watch(c.person, 4); });
    // 兩三個人衝去門口拍鐵門
    waiting.sort(() => Math.random() - 0.5).slice(0, repeat ? 2 : 3).forEach((c, i) => {
      const home = c.pos.clone(), face = c.person.group.rotation.y;
      c.goTo([new THREE.Vector3(-1.5 + i * 1.5, 0, -12.9)], () => {
        if (c.state !== 'waiting') return;
        c.face(Math.PI); c.person.setAction('slam_counter');
        s.audio.play('slap', { at: c.pos.clone().setY(1.2) });
        this.#later(1.0 + i * 0.8, () => this.#say(c.person, this.#name(c), pickOne(LINES.gatePanic), { interrupt: false }));
        this.#later(8, () => { if (c.state === 'waiting') c.goTo([home], () => { c.face(face); c.person.setAction(c.idleAction ?? 'idle'); }); });
      }, { run: true });
    });
    this.#later(2, () => this.#say(s.guard, '警衛阿龍', '欸欸欸，現在才幾點？', { interrupt: false }));
    this.#later(repeat ? 3 : 5.5, () => this.#say(s.boss, '林襄理', '誰拉的鐵門？！升起來！'));
  }
}
