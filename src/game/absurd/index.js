// 荒唐突發事件的總管：這一班抽哪幾個、什麼時候開始、誰在場，還有事件共用的小工具。
// 原則：發生極度荒唐的事，銀行的人照流程正經處理。畫面上沒有量表，結果記在事件簿（公文語氣）。
// 整包延後載入（shift.js 開始上班才 import），不佔首屏。
//
// 跟外面的接點只有這些：
//   shift.js   start() 載入並呼叫 start(shift, kit)；update() 呼叫 tick(dt, t)；#use() 開頭問 use(hover)；#release() 開頭問 release()
//   events.js  事件物件可以自己帶開場白（open）和「問用途」的回話（ask）
//   網址 ?absurd=robber 直接觸發某一個（逗號可以排好幾個；?absurd=none 這一班不出事件）
//
// 跟武器（mayhem/weapons.js、cleanup.js）的接點：
//   extras()    不在人群名單裡、但打得到的人（陪搶匪的員警、珍奶工程師）
//   things()    打不死但會有反應的東西：事件的 thing() 回 { at, r, obj }（obj 是模型），被打到呼叫 struck()（羊、神像）
//   onDead()    事件帶來的客人倒下了，由事件自己收場；倒下的人之後歸 cleanup.js 管（收屍、拖走）
//   handOver()  員警看到你開槍，不陪搶匪等了，交給 police.js
import * as THREE from 'three';
import { whoIs } from '../who.js';
import { seedOf } from '../identity.js';
import { Stage } from '../stage.js';
import { prepPerson } from '../quality.js';
import { createPerson } from '../../characters/person.js';
import { T } from './lines.js';
import { V, GUARD_HOME } from './util.js';
import { Robber } from './robber.js';
import { Rocket } from './rocket.js';
import { Goat } from './goat.js';
import { Boba } from './boba.js';
import { Coins } from './coins.js';
import { Vault } from './vault.js';
import { Temple } from './temple.js';
import { Clock } from './clock.js';
import { Slick } from './slick.js';
import { OBJ_NAME } from '../reaction-tables.js';

const EVENTS = { robber: Robber, goat: Goat, boba: Boba, coins: Coins, vault: Vault, temple: Temple, clock: Clock };
// 事件簿寫「被○○打倒」時用的名字
Object.assign(OBJ_NAME, { chair: '辦公椅', goat: '山羊', extinguisher: '滅火器', boba: '地上的珍珠奶茶', coin1: '地上的一元硬幣' });
const KEY = 'guiyuan.absurd.last';
const HIT_MAT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
let current = null;

export function start(shift, kit) {
  current?.dispose();
  current = new Absurd(shift, kit);
  return current;
}
export const eventNames = () => Object.keys(EVENTS);

class Absurd {
  constructor(shift, kit) {
    this.s = shift; this.k = kit;
    this.stage = new Stage();
    this.stage.route = (from, points) => shift.crowd?.aroundBelts?.(from, points);
    this.clock = 0;
    this.active = []; // 進行中的事件
    this.history = []; // 這一班發生過的：{ name, outcome }
    this.owned = new Set(); // 放進場景的東西，收班時一起拿掉
    this.hits = new Set(); // 加進 branch.interact 的東西
    this.actors = new Set(); // 不在人群名單裡的人（自己要 update）
    this.toys = [];
    this.slick = new Slick(this); // 地上會滑的範圍
    this.plan = this.#plan();
    this.rocket = new Rocket(this); this.toys.push(this.rocket); // 辦公椅和滅火器：每一班都在，不用等事件
  }

  // ---------- 這一班抽哪幾個 ----------
  // 每班 2～3 個，第一個一定在前兩分鐘內；上一班出過的這一班不出（存 localStorage）。
  #plan() {
    const q = globalThis.__absurdForce ?? new URLSearchParams(location.search).get('absurd'); // __absurdForce：測試用，不用重新載入就能指定
    if (q !== null) return q.split(',').filter((n) => EVENTS[n]).map((name, i) => ({ name, at: 3 + i * 50, forced: true }));
    let last = [];
    try { last = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { /* 沒有就算了 */ }
    const ok = (n) => !(this.s.bossAway && EVENTS[n].needsBoss);
    const all = Object.keys(EVENTS).filter(ok);
    let pool = all.filter((n) => !last.includes(n));
    if (!pool.length) pool = all; // 事件太少排不開的時候才會重複
    pool.sort(() => Math.random() - 0.5);
    const want = Math.min(pool.length, Math.random() < 0.5 ? 2 : 3);
    const first = pool.find((n) => !EVENTS[n].late);
    const picks = first ? [first, ...pool.filter((n) => n !== first)].slice(0, want) : pool.slice(0, want);
    // 只能排在最後的（撥時鐘）放最後，它自己看時鐘觸發
    picks.sort((a, b) => (EVENTS[a].late ? 1 : 0) - (EVENTS[b].late ? 1 : 0));
    try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch { /* 無痕模式 */ }
    const slots = [[35, 95], [230, 300], [400, 460]];
    return picks.map((name, i) => ({ name, at: EVENTS[name].late ? 1e9 : slots[i][0] + Math.random() * (slots[i][1] - slots[i][0]) }));
  }

  get names() { return this.plan.map((p) => p.name); }
  get busy() { return this.active.some((e) => e.exclusive && !e.over); }
  find(name) { return this.active.find((e) => e.name === name) ?? null; }

  // 節奏總管說：輪到這一件了
  cue(name) { const p = this.plan.find((x) => x.name === name); if (p) p.started = true; return this.begin(name); }

  begin(name) {
    const E = EVENTS[name]; if (!E || this.find(name)) return null;
    const ev = new E(this);
    ev.name = name; ev.over = false;
    this.active.push(ev);
    try { ev.begin(); } catch (e) { console.error('[absurd]', name, e); ev.over = true; }
    return ev;
  }

  // 事件收場：記這一班發生過，東西由事件自己收
  finish(ev, outcome) {
    if (ev.over) return;
    ev.over = true; ev.outcome = outcome;
    this.history.push({ name: ev.name, outcome, at: +this.clock.toFixed(1) });
  }

  // ---------- 每幀 ----------
  tick(dt, t) {
    const s = this.s;
    if (dt <= 0) return;
    this.clock += dt;
    this.stage.tick(dt, s.camera.position);
    for (const p of this.actors) p.update(dt, t);
    if (s.phase === 'shift') {
      for (const p of this.plan) {
        if (p.started || (!p.forced && !EVENTS[p.name].late)) continue; // 平常什麼時候開始由節奏總管決定（cue）；這裡只管網址指定的和自己看時鐘的
        const E = EVENTS[p.name];
        const due = E.late && !p.forced ? s.minutes >= E.late : this.clock >= p.at;
        if (!due) continue;
        if (!E.late && s.minutes > 15 * 60 + 12) { p.started = true; continue; } // 快打烊了，不開新的
        if (E.prototype.exclusive && this.busy) continue; // 前一個要到窗口辦的還沒收場，等它
        p.started = true;
        this.begin(p.name);
      }
    }
    this.#watchDead();
    this.#watchSvc();
    for (let i = this.active.length - 1; i >= 0; i--) {
      const ev = this.active[i];
      try { ev.tick?.(dt, t); } catch (e) { console.error('[absurd]', ev.name, e); this.finish(ev, 'error'); }
      if (ev.over && !ev.lingering?.()) { this.active.splice(i, 1); try { ev.dispose?.(); } catch (e) { console.error(e); } }
    }
    for (const toy of this.toys) toy.tick(dt, t);
    this.slick.tick(dt);
    this.#unstick(dt);
  }

  // 事件帶來的客人被防身用品放倒：一個人只通知一次，事件自己收場
  #watchDead() {
    for (const ev of this.active) {
      const c = ev.c; if (!c?.dead || c.abDead) continue;
      c.abDead = true;
      try { ev.onDead?.(c); } catch (e) { console.error('[absurd]', ev.name, e); }
      this.finish(ev, 'dead');
    }
  }
  extras() { return this.active.flatMap((e) => e.extras?.() ?? []); }
  things() { const out = []; for (const e of this.active) { const q = e.thing?.(); if (q) out.push({ thing: e, ...q }); } return out; }
  handOver() { return this.active.flatMap((e) => e.handOver?.() ?? []); }

  // 事件的客人走不到目的地就當作到了（大廳坐滿時的臨時站位有可能剛好落在紅龍柱裡，永遠走不到，事件就卡住）
  #unstick(dt) {
    for (const c of this.s.crowd.list) {
      if (!c.abOwner || !c.path.length || (c.state !== 'entering' && c.state !== 'ab_scene')) { c.abStuck = 0; continue; }
      c.abAt ??= c.pos.clone();
      if (c.pos.distanceTo(c.abAt) > 0.12) { c.abAt.copy(c.pos); c.abStuck = 0; } else if ((c.abStuck = (c.abStuck ?? 0) + dt) > 3 && !this.s.react.mayhem.bodies?.busy(c.person)) {
        c.abStuck = 0; c.path = []; c.person.setAction('idle');
        const cb = c.onArrive; c.onArrive = null; cb?.(c);
      }
    }
  }

  // 事件帶來的客人被叫到號、走到窗口、離開窗口：轉給那個事件
  #watchSvc() {
    const s = this.s, svc = s.svc;
    if (svc && svc.customer.abOwner && !svc.ab) {
      const c = svc.customer;
      svc.ab = c.abOwner;
      if (svc.event !== c.abEvent) svc.event = c.event = c.abEvent; // 第一位會被換成教學用的事件，換回來
      svc.flaw = null; svc.flawState = 'none'; svc.scamPhone = false;
      svc.ab.onCalled?.(svc);
      s.hud.task(svc);
      this.mySvc = svc;
    }
    if (svc?.ab && svc.arrived && !svc.abArrived) {
      svc.abArrived = true;
      svc.patienceMax *= 1.7; // 荒唐的客人比較有耐心：玩家要有時間看懂發生什麼事
      svc.ab.onArrived?.(svc);
    }
    if (this.mySvc && s.svc !== this.mySvc) {
      const old = this.mySvc; this.mySvc = null;
      if (!old.customer.dead) old.ab.onSvcEnd?.(old, old.stepIndex >= old.steps.length);
    }
  }

  // ---------- shift.js 的兩個入口 ----------
  use(h) {
    if (this.s.phase === 'ended') return false;
    const id = h?.id ?? null;
    for (const e of [...this.toys, ...this.active]) {
      try { if (e.use?.(id, h)) return true; } catch (err) { console.error('[absurd]', err); }
    }
    return false;
  }
  // 這一位的流程跟平常不一樣時，由事件自己指路（土地公要先擲筊）
  goal(svc) {
    for (const e of this.active) if (e.goal && e.svc && e.svc === svc) return e.goal();
    return null;
  }
  release() {
    for (const e of [...this.toys, ...this.active]) if (e.release?.()) return true;
    return false;
  }

  // ---------- 事件共用的小工具 ----------
  // 說一句。who：'peipei'｜'guard'｜'boss'｜Customer｜{ person, name }；key 是 lines.js 的鍵
  say(who, key, { urgent = true, delay = 0 } = {}) { if (who?.dead) return; this.s.talk.say(who, T(key), { urgent, delay, ttl: 9, tier: urgent && who !== 'peipei' ? 'A' : 'B' }); }
  // 記進事件簿（日報會列出來）。公文語氣。
  log(kind, text, extra = {}) { return this.s.ledger.log(`absurd_${kind}`, text, extra); }
  later(sec, fn) { return this.stage.later(sec, fn); }
  seq(steps) { return this.stage.seq(steps); }
  move(person, points, speed, cb, after, opts) { return this.stage.move(person, points, speed, cb, after, opts); }

  add(obj) { this.s.scene.add(obj); this.owned.add(obj); return obj; }
  remove(obj) { if (!obj) return; obj.parent?.remove(obj); this.owned.delete(obj); this.unhit(obj); }
  // 準星點得到：obj（或它底下的 mesh）按「用」會送 id 給事件的 use()
  hit(obj, id, label) {
    obj.userData.interact = { id: `ab:${id}`, label };
    if (!this.hits.has(obj)) { this.hits.add(obj); this.s.branch.interact.push(obj); }
    return obj;
  }
  unhit(obj) {
    if (!this.hits.delete(obj)) return;
    const list = this.s.branch.interact, i = list.indexOf(obj);
    if (i >= 0) list.splice(i, 1);
  }
  // 看不見的點擊範圍
  hitBox(w, h, d, id, label) { return this.hit(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), HIT_MAT), id, label); }

  // 不在人群名單裡的人（員警之類）
  actor(opts, voiceId) {
    const p = prepPerson(createPerson(opts));
    if (voiceId) p.voiceId = voiceId;
    this.s.scene.add(p.group); this.actors.add(p);
    return p;
  }
  dismiss(p) { if (!p) return; this.stage.stop(p); this.actors.delete(p); this.s.scene.remove(p.group); p.dispose?.(); }

  // 事件帶來的客人：照一般客人進門、抽號、等叫號，叫到了走一般的臨櫃流程
  customer(owner, o) {
    const event = {
      id: `AB_${owner.name}`, core: `AB_${owner.name}_${Math.random().toString(36).slice(2, 6)}`, cat: '開戶與帳戶狀態',
      title: o.title, who: o.who, arch: o.arch, emo: o.emo ?? '裝沒事', amount: o.amount ?? '', text: '', protected: false,
      absurd: owner.name, open: o.open, ask: o.ask, ...(o.reg && { reg: o.reg, seed: seedOf(o.reg[0]), look: o.look }), // reg：[名字, 哪一年生, 生日]。單子、電腦、日報是同一個人，回來第二次也長一樣
      choices: { professional: { fx: {} }, fantasy: { fx: {} }, lazy_or_risky: { fx: {} } },
    };
    const c = this.s.crowd.arrive(event, { run: !!o.run });
    c.abOwner = owner; c.abEvent = event;
    return c;
  }
  // 排到最前面（跟號碼最小的那位換號碼）：不然要等前面十個人辦完才輪到他。
  // 一定要是第一位：2 號窗口（珮珮姐）自己叫號時專挑第二位，第一位留給 3 號，這樣事件的客人才不會被她叫走。
  jump(c) {
    const q = this.s.crowd.list.filter((x) => (x.state === 'waiting' || x.state === 'entering') && x !== c && !x.abOwner).sort((a, b) => a.number - b.number);
    const other = q[0];
    if (!other || other.number > c.number) return;
    if (other.event?.back) { c.turn = (other.turn ?? other.number) - 0.5; return; } // 拿證件回來的那位，號碼是剛剛辦過的那張：不能換給別人，只排到他前面
    [c.number, other.number] = [other.number, c.number];
  }
  // 叫號叫到他之前的那一位是誰（被插隊的人）
  nameOf(c) { return whoIs(c); }
  head(c) { return (c.person ?? c).getHeadPosition(new THREE.Vector3()); }
  near(pos, r = 6, n = 2) {
    return this.s.crowd.list.filter((c) => c.state === 'waiting' && !c.abOwner && c.pos.distanceTo(pos) < r)
      .sort((a, b) => a.pos.distanceTo(pos) - b.pos.distanceTo(pos)).slice(0, n);
  }

  // 借用警衛：他沒在忙才借得到；用完叫他回門口
  guardTake() {
    const r = this.s.react;
    if (r.guardBusy || r.mayhem?.bodies?.busy?.(this.s.guard)) return null;
    r.guardBusy = true;
    return this.s.guard;
  }
  guardHome() {
    const g = this.s.guard, r = this.s.react;
    this.stage.move(g, [GUARD_HOME], 1.4, () => { g.setAction('arms_crossed'); g.group.rotation.y = -0.4; r.guardBusy = false; }, 'arms_crossed');
  }

  // 測試用：把事件帶來的客人直接叫到窗口
  debugCall(c) {
    const s = this.s;
    if (s.svc) this.k.endService({});
    this.stage.stop(c.person);
    c.path = []; c.onArrive = null; c.state = 'waiting';
    const keep = c.number; c.number = -1;
    s.tutorialPicked = true; if (s.react) s.react.presses = [];
    this.k.callNext();
    c.number = keep; s.crowd.calledNumber = keep;
    if (s.svc?.customer !== c) return false;
    this.#watchSvc();
    c.path = []; c.pos.copy(s.branch.anchors.custSpot); c.person.group.rotation.y = 0; c.targetYaw = 0;
    c.state = 'at_window'; c.onAtWindow?.(c);
    this.#watchSvc();
    return true;
  }

  dispose() {
    for (const ev of this.active) { try { ev.dispose?.(); } catch (e) { console.error(e); } }
    for (const toy of this.toys) { try { toy.dispose?.(); } catch (e) { console.error(e); } }
    this.active.length = 0;
    for (const p of [...this.actors]) this.dismiss(p);
    for (const o of [...this.owned]) this.remove(o);
    for (const o of [...this.hits]) this.unhit(o);
    this.stage.reset();
    if (current === this) current = null;
  }
}
