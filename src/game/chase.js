// 追捕：員警衝進來、追你、找你、壓制你、把你架出去。延後載入，由 police.js 的 pursue() 叫起來。
// 做法參考：GTA III～SA（近身碰到才算抓到、你惹的事決定來多少人）、RDR2（可以舉手投降、躲過之後還是會有人來找）、
//           POSTAL 2（路人各有反應，警察倒了會有人再來）。畫面上不出現等級、星星、倒數，全靠人的動作和喊聲。
//
// 每位員警隨時都在下面這張表的其中一格。每一格都有最長時間和時間到的下一步，所以不會有人站在那裡等一件不會發生的事。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';
import { prepPerson } from './quality.js';
import { act, faceTo } from './stage.js';
import { wayAround } from '../scene/nav.js';
import { CHASE_LINES as L } from './chase-lines.js';
import { grab } from '../load.js';
import { BAIL_LINES as B } from './bail-lines.js';
import { ChaseFx } from './chase-fx.js';
import { Getaway, PATROL_LOBBY } from './chase-run.js';

export const STATES = {
  come: { name: '來的路上', max: 13, next: 'close' }, //  街上 → 門內。鐵門關著先拍門，警衛走過來拉起來才進得來
  close: { name: '靠近', max: 9, next: 'chase' }, //      往你這邊跑，還沒開始抓
  chase: { name: '追', max: 30, next: 'rush' }, //         翻櫃檯、繞員工通道、近身抓
  aim: { name: '瞄準', max: 7, next: 'chase' }, //         舉槍喊話；你有武器不放 → 鳴槍 → 開槍
  search: { name: '搜', max: 27, next: 'leave' }, //       看不到你：一個一個地方找
  rush: { name: '撲上去', max: 6, next: 'pin' }, //        追太久了：全速衝，什麼都擋不住
  down: { name: '倒地', max: 5, next: 'chase' }, //        被打倒，爬起來更兇
  pin: { name: '壓制', max: 7, next: 'escort' }, //        演出接手
  escort: { name: '帶走', max: 11, next: 'gone' },
  post: { name: '守門口', max: 32, next: 'leave' }, //     搜不到，留一位
  leave: { name: '撤', max: 18, next: 'gone' }, //         走出門就移除；走太久直接移除
};
const CAP = 80; // 從第一位進門算起，追到這麼久就全速撲上去或收隊：最晚 90 秒有結果
const NEAR = 0.62; // 帶走的時候，離鏡頭這麼近的客人先不畫
const HIDE_OK = 25; // 這麼久沒看到你就撤
const COMEBACK = [38, 55]; // 撤了之後多久再來
const TRIES = 2; // 找了幾趟都沒找到就不再來了
const SIDE = 0.98; // 你舉手的時候，他站在你旁邊多遠上銬：太近只看得到制服
const FACE = { come: 'angry', close: 'angry', chase: 'furious', rush: 'furious', aim: 'angry', search: 'neutral', post: 'bored', leave: 'bored', down: 'dizzy' }; // 每一格的臉：追你、舉槍的時候不會笑
const TOUCH = 0.85, PACE = 3.1, FASTER = 0.03, FASTEST = 4.1; // 碰到你的距離；員警剛進門的跑速、每追一秒快多少、最快多少。玩家逃跑 3.5：剛開始甩得開，拖越久越難，要靠翻櫃檯、轉彎、紅龍、椅子、躲
const GATE_HOLD = 3.6; // 鐵門關著：拍幾秒門，警衛才去拉
const SPAWN = [[-0.3, -18.6], [0.9, -19.4], [-1.5, -19.6], [2.0, -18.8]], DOOR = [-0.3, -12.9];
const COVER = [[-4.2, -6.4, 1.15], [4.4, -8.6, 1.2], [0, -9.8, 1.0], [5.8, -3.2, 0.95]]; // 大廳裡能擋的東西：填單桌、理財桌、排椅、沙發 [x, z, 站多遠]
export const HIDES = {
  desk: { at: [0, 1.05], eye: [0, 0.42, 0.72], yaw: Math.PI, label: '躲到櫃檯底下', low: true },
  pantry: { at: [0.2, 3.1], eye: [0.55, 0.52, 3.72], yaw: 0.25, label: '躲進茶水間桌子底下', low: true },
  vault: { at: [6.6, 3.7], eye: [6.6, 1.25, 4.15], yaw: 0.35, label: '躲進金庫，把門關上', slit: true },
};
const LOOK_AT = [[-1.8, 1.6], [5.5, 2.3], PATROL_LOBBY[0], [0.2, 2.7], PATROL_LOBBY[1], [6.4, 3.3], [-4.6, 1.6], PATROL_LOBBY[2], [3.8, 2.6], [-6, -8], PATROL_LOBBY[3], [5.6, -9.5]]; // 一位先找櫃檯裡，一位先看大廳

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = THREE.MathUtils.clamp, smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const V = (x, z, y = 0) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const back = (z) => z > 0.35; // 櫃檯後面

export class Chase {
  constructor(police) {
    this.pol = police; this.s = police.s; this.units = []; this.on = false; this.burned = new Map(); // 躲過、被發現的地方 → 在哪
    this.fx = new ChaseFx(this); this.run = new Getaway(this); this.P.edge = (dx, dz) => this.run.edge(dx, dz); this.reset(); this.#dom(); this.#hideouts();
  }
  get P() { return this.s.player; }
  get asideLines() { return L.cop.aside.map((x) => x[0]); }
  get W() { return this.s.react.mayhem?.weapons; }
  get armed() { return !!this.W?.cur; }
  // 最急的那個狀態，給測試和提示看
  get state() { return this.act ? this.act.stage : this.units.map((u) => u.st).sort((a, b) => ORDER.indexOf(b) - ORDER.indexOf(a))[0] ?? null; }

  reset() {
    this.#clearNear(null); for (const u of this.units) this.#gunOff(u);
    this.units = []; this.on = false; this.look = null; this.act = null; this.hidden = null; this.hands = 0; this.lv = 0; this.T = 0; this.comeback = null; this.rounds = 0; this.empty = 0; this.run.reset();
    this.burned.clear(); this.log = []; if (this.chair) { this.chair.position.set(5.2, 0, 1.75); this.chair.userData.v.set(0, 0, 0); } this.sayCd = 0; this.locked = null; this.grace = -99; this.clock = 0; this.scared = [];
    if (this.P) { this.P.pace = 1; this.P.shotDown = false; }
    this.car?.parent?.remove(this.car); this.#cuffs(false); this.#slit(false); this.btn?.classList.add('hidden'); document.body.classList.remove('cuffed', 'hiding', 'chased'); this.fx.off(); this.fx.duck = false;
  }

  dispose() { this.run.dispose(); if (this.act?.again) this.s.camera.userData.fovOverride = undefined; this.bail?.dispose(); this.blinds?.userData.toss(); removeEventListener('keydown', this.key); for (const o of [...(this.fx.arm ?? []), ...(this.cuff ?? []), this.chain]) o?.removeFromParent(); this.btn?.parentElement?.remove(); this.sl?.remove(); }

  // ---------- 開始 ----------
  // lv 2：空手追；3：拔槍。已經在追就只會往上升，不會重來
  start(lv, why = '', { again = false, look = null } = {}) {
    const s = this.s, pol = this.pol;
    if (this.act || this.run.out || s.phase === 'ended' || s.phase === 'audit' || this.clock < this.grace) return false;
    if (this.on) { if (this.look && !look) this.#count(); /* 還在門外又多一件要抓的 */ this.#raise(lv); return true; }
    { const d = s.director; if (d?.q) d.q = d.q.filter((o) => !['police', 'call', 'boss'].includes(o.role)); if (['call', 'boss'].includes(d?.cur?.role)) d.cutOff(d.cur); } // 還沒講出口的勸導、叫號、業績都不講了
    this.before = { comeback: this.comeback, wanted: this.run.wanted }; this.why = why; this.look = pol.officers.some((o) => o.group.position.z > -13.4) ? null : look; // 人已經在裡面：剛剛才看過，不用再看
    pol.takeOver(); // 手上原本的事（簽名、陪客人、勸導）先放下
    this.on = true; this.lv = lv; this.T = 0; this.unseen = 0; this.inside = false; this.warned = 0; this.armedT = 0; this.stillT = 0; this.shotAt = 0; this.firedAt = -99; this.runT = 0; this.bolts = 0; this.hid = null; this.hadGun = this.armed; this.ordered = false; this.asked = false; this.told = false; this.fought = false; this.slips = lv > 2 ? 2 : 3; this.backup = 0; this.comeback = null;
    this.lastSeen = this.P.pos.clone(); this.enterAt = null;
    pol.holding = true; pol.job = { type: 'chase' }; if (!this.look) this.#count();
    this.run.begin(); again ||= this.run.known(); // 上一班跑掉過：員警一進門就認得你
    if (!pol.officers.length) this.#siren();
    while (pol.officers.length < 2) this.#spawn();
    this.units = pol.officers.map((p, i) => this.#unit(p, i));
    for (const u of this.units) pol.stage.stop(u.p);
    for (const u of this.units) u.p.setExpression(FACE.come);
    if (this.units.some((u) => u.g.z > -13.4)) { this.inside = true; this.enterAt = 0; this.#arrived(again); }
    this.again = again; this.preload();
    this.P.pace = 1.35; // 腎上腺素：跑得比平常快
    this.log.push(`start${lv}`);
    return true;
  }
  // 這一趟是衝著你來的：記進事件簿、員警記得你。要等進門再看一次的，看完才記
  #count() {
    const pol = this.pol, s = this.s, lv = this.lv; this.look = null; pol.strikesSeen = pol.strikes;
    pol.visits++; this.known = pol.met++ > 0; pol.level = 3; pol.lastVisitMin = s.minutes; this.rounds++;
    s.ledger.log('police_visit', this.why || (lv > 2 ? '員警拔槍衝進大廳' : '員警跑進來找 3 號櫃檯'), { who: 'police', level: lv, about: 'you' }); this.#teach();
  }
  // 踏進門，地上已經乾淨、你手上也沒東西：不抓人，當作還沒開始追，走過來看看
  #calm() {
    const { look, before } = this; this.look = null; this.run.wanted = before.wanted; this.log.push('calm');
    for (const u of this.units) u.p.setExpression('neutral');
    this.fx.off(); this.btn.classList.add('hidden'); document.body.classList.remove('chased'); this.#close(); this.comeback = before.comeback;
    if (!look.calm()) this.pol.sendHome(); // 剛好打烊：不看了，直接回去
  }
  // 第一次被追：講一次有哪些事可以做
  #teach() { if (this.taught) return; this.taught = true; this.s.hud.toast(this.P.isTouch ? '往櫃檯跑會翻過去。藍色牌子點了可以躲、可以坐' : '往櫃檯跑會翻過去。藍色牌子按 E 可以躲、可以坐', '', 5200); }
  #raise(lv) {
    if (lv <= this.lv) return;
    this.lv = lv; this.#scare();
    for (const u of this.units) if (u.st === 'chase' || u.st === 'close') this.#set(u, 'aim');
    this.#say(this.units[0], 'enter3', 1);
  }
  #siren() { const a = this.s.audio; a.play('police_siren_far', { at: { x: 4, y: 2, z: -20 }, volume: this.lv > 2 ? 1.6 : 1 }); }
  #spawn() {
    const pol = this.pol, i = pol.officers.length;
    const o = prepPerson(createPerson({ seed: 4100 + i * 7, role: 'police' }));
    o.voiceId = 'police'; o.group.position.set(SPAWN[i % 4][0], 0, SPAWN[i % 4][1]);
    this.s.scene.add(o.group); pol.officers.push(o); this.s.refreshTargets?.();
    return o;
  }
  #unit(p, i) { return { p, i, g: p.group.position, st: 'come', t: 0, v: 0, hurt: 0, mad: 0, way: null, wayT: 0, stuck: 0, last: null, ghost: 0, climb: null, looked: false, seen: new Set(), flank: i % 2 === 1, gun: null, goal: null, delay: i * 0.35 }; }
  #set(u, st) {
    if (u.st === st) return;
    if (!u.climb && u.g.y < 0) u.g.y = 0;
    u.leap = null; u.eye = 0; u.p.setExpression(FACE[st] ?? 'neutral');
    u.cover = null; u.st = st; u.t = 0; u.goal = null; u.last = null; u.stuck = 0; u.seen.clear(); u.way = null;
    if (st === 'aim' || st === 'close' && this.lv > 2) this.#gunOn(u); else if (!['chase', 'close', 'down'].includes(st) || this.lv < 3) this.#gunOff(u);
  }

  // ---------- 台詞 ----------
  #say(u, key, i = -1, force = true) {
    if (!u || (!force && this.sayCd > 0)) return;
    this.sayCd = 2.6;
    const list = L.cop[key] ?? B.cop[key === 'again2' ? 'again' : key], [text] = i >= 0 ? list[i % list.length] : pick(list);
    this.s.voice.say({ name: this.pol.nameOf(u.p) ?? '員警', text, person: u.p, interrupt: true });
  }
  #other(person, name, line, o = {}) { if (person?.group?.parent) this.s.voice.say({ name, text: line[0], person, interrupt: false, ...o }); }

  // ---------- 每格 ----------
  tick(dt) {
    this.clock += dt; this.sayCd -= dt; this.bail?.watch();
    const s = this.s;
    this.#rollChair(dt);
    if (this.locked) this.#roomTick(dt);
    if (this.hidden) this.#hideTick(dt);
    if (this.run.away(dt)) return;
    if (this.run.climb && !this.on) this.run.vault(dt); // 平常自己翻櫃檯，翻到一半
    this.showSpots(!this.act && !this.locked && s.phase !== 'ended' && (this.on || this.comeback !== null || !!s.react.mayhem?.weapons?.after?.expecting));
    if (s.phase === 'ended') { if (this.act) { this.#cuffs(true, 1, 0); if (this.car?.parent) this.#blink(); } return; } // 結局畫面後面：手銬和警燈留著
    if (this.comeback !== null && !this.on) {
      this.comeback -= dt;
      if (s.phase === 'closing') this.comeback = Math.min(this.comeback, 0);
      if (this.comeback <= 0 && !this.pol.job) { this.comeback = null; this.start(this.lastLv, '員警第二趟進來找人', { again: true }); }
    }
    const live = this.on && !this.act && this.units.some((u) => !['leave', 'post'].includes(u.st));
    document.body.classList.toggle('chased', live); // 跑的時候只留搖桿、丟／開槍、舉手
    this.fx.tick(dt); if (live) this.fx.boss(); else if (!this.on || !this.act) this.fx.bossUp();
    if (!this.on) return;
    if (s.phase === 'closing') s.closingT = Math.max(s.closingT ?? 0, 1); // 抓到人或收隊之前先不軋帳
    s.nextArrival = Math.max(s.nextArrival, 3); s.introT = Math.max(s.introT, 0.2); s.bossTimer = Math.max(s.bossTimer ?? 0, 6); s.bossCd = Math.max(s.bossCd ?? 0, 4); s.peipei.hold = Math.max(s.peipei.hold ?? 0, 1); // 這時候不進新客人，鏡頭也不自動轉
    { const q = this.goal(); s.hud.goal(q?.goal ?? null, q?.icon, q?.kind, null); }
    if (this.act) return this.#actTick(dt);
    if (this.inside) this.T += dt;
    this.#player(dt);
    if (this.act || !this.on) return;
    for (const u of [...this.units]) { this.#step(u, dt); if (this.act || !this.on) return; }
    if (this.inside) this.#sight(dt);
    if (this.T > CAP) for (const u of this.units) if (u.st !== 'rush' && u.st !== 'leave' && u.st !== 'post') this.#set(u, this.hidden ? 'leave' : 'rush');
    if (this.backup > 0 && (this.backup -= dt) <= 0 && this.units.length < 4 && !this.hidden) {
      for (let k = 0; k < 2 && this.pol.officers.length < 4; k++) this.units.push(this.#unit(this.#spawn(), this.pol.officers.length - 1));
      this.#siren(); this.#say(this.units.at(-1), 'backup');
    }
    this.btn.classList.toggle('hidden', !(this.units.some((u) => u.st === 'aim') && !this.hands && !this.hidden));
    if (!this.P.isTouch) { const t = this.armed ? '收起武器 [H]' : '舉手 [H]'; if (this.btn.textContent !== t) this.btn.textContent = t; }
    if (!this.units.some((u) => !['leave', 'post'].includes(u.st))) this.#over();
  }

  // 你在幹嘛：拿著武器、站著不動、舉手
  #player(dt) {
    const P = this.P, near = Math.min(...this.units.map((u) => flat(u.g, P.pos)));
    if (this.run.climb || (!this.hidden && !this.hands && !P.shotDown && P.enabled)) { if (this.run.vault(dt)) { this.stillT = 0; return; } if (this.run.doors()) return; }
    this.hadGun = this.armed; this.runT = P.moving && !this.hidden ? this.runT + dt : Math.max(0, this.runT - dt * 2);
    if (P.shotDown) { P.pace = 0; this.s.camera.position.y = THREE.MathUtils.lerp(1.62, 0.72, smooth((this.clock - this.shotAt) / 0.5)); return; }
    const aimed = this.units.some((u) => u.st === 'aim');
    this.stillT = !P.moving && !this.armed && this.inside && !this.hidden && near < 9 ? this.stillT + dt : 0;
    if (this.hands) {
      this.hands += dt; P.pace = 0;
      this.bolt = this.hands > 0.7 && this.#pushing() ? (this.bolt ?? 0) + dt : 0; if (this.bolt > 0.35) return this.#bolt();
      const k = smooth(this.hands / 0.5);
      for (const [h, x] of [[P.handL, -0.2], [P.handR, 0.2]]) { h.position.set(x * (this.s.camera.aspect < 1 ? 0.75 : 1.2), -0.27 + 0.3 * k, -0.5); h.rotation.set(1.2 * k, 0, 0); }
    } else if (aimed && this.stillT > 3.2) this.surrender();
    this.armedT = this.armed && aimed ? this.armedT + dt : Math.max(0, this.armedT - dt);
  }
  // 搖桿或 WASD 正在推
  #pushing() { const P = this.P, k = P.keys; return Math.hypot(P.stick.x, P.stick.y) > 0.6 || k.w || k.a || k.s || k.d || k.arrowup || k.arrowdown || k.arrowleft || k.arrowright; }
  // 手舉到一半又跑：不算配合
  #bolt() {
    this.hands = 0; this.bolt = 0; this.bolts++; this.stillT = 0; this.fought = true; this.P.pace = 1.35; this.log.push('bolt');
    if (this.bolts === 1) this.s.ledger.log('police_bolt', '你手舉到一半，又跑了');
    this.#say(this.units[0], 'stop', 2);
  }
  surrender() {
    if (!this.on || this.act || this.hands || this.run.climb) return;
    this.W?.lose('hands');
    this.hands = 0.01; this.log.push('hands'); this.s.audio.play('cloth_rustle');
    this.s.ledger.log('police_hands', '你把手舉起來了');
    for (const u of this.units) if (['aim', 'close', 'chase'].includes(u.st)) this.#set(u, 'chase');
    this.#say(this.units[0], 'polite', 0);
  }

  // ---------- 一位員警這一格做什麼 ----------
  #step(u, dt) {
    const s = this.s, P = this.P, B = s.react.mayhem?.bodies;
    u.t += dt;
    const D = STATES[u.st];
    if (this.locked && B?.isDown(u.p)) { u.t -= dt; u.v = 0; return; } // 會議室那段：追捕已經結束，被撞倒就躺著，爬起來繼續走，不回頭抓人
    if (u.st !== 'down' && B?.isDown(u.p)) { if (u.st === 'rush') { /* 撲上去的時候擋不住 */ } else return this.#fell(u); }
    if (u.stun > 0 && u.st !== 'rush') { u.stun -= dt; u.v = 0; return; }
    if (u.t > D.max && !u.climb) { // 逾時：照表走下一步
      this.log.push(`${u.st}逾時`);
      if (D.next === 'pin') { u.g.set(P.pos.x + 0.5, 0, P.pos.z + (back(P.pos.z) ? 0.4 : -0.4)); return this.#caught(u); }
      if (D.next === 'gone') return this.#gone(u);
      if (u.st === 'come') { u.g.set(DOOR[0] + u.i * 0.5, 0, DOOR[1]); this.#enter(u); if (!this.on) return; }
      if (u.st === 'search' && this.hidden) return this.#giveUp();
      this.#set(u, D.next); return;
    }
    const run = Math.min(FASTEST, PACE + FASTER * this.T + (this.lv > 2 ? 0.08 : 0)) * (1 + 0.03 * Math.min(3, u.mad));
    switch (u.st) {
      case 'come': {
        if (u.t < u.delay) return;
        const gate = s.branch.anchors.gate.state;
        if (u.g.z < -14.6 && gate.open < 0.5 && u.t < 11) { this.gateT = (this.gateT ?? 0) + (u === this.units[0] ? dt : 0); if (!s.gateAnim && this.gateT > GATE_HOLD) { this.gateT = GATE_HOLD - 1.2; this.#gateUp(); } if (this.#go(u, V(SPAWN[u.i % 4][0] * 0.6, -15.2), run, dt)) act(u.p, 'pound', 'angry_point'); return; }
        if (this.#go(u, V(DOOR[0] + (u.i % 2) * 0.7, DOOR[1]), run, dt)) { this.#enter(u); if (this.on) this.#set(u, 'close'); }
        break;
      }
      case 'close': {
        if (this.hidden) return this.#set(u, 'search');
        const d = flat(u.g, P.pos);
        if (this.lv > 2 && !u.flank) { const c = this.#cover(u); if (this.#go(u, c, run, dt) || d < 1.6) { const at = u.goal; this.#set(u, 'aim'); if (d >= 1.6) u.cover = at; } }
        else { this.#hunt(u, run, dt); if (d < (this.lv > 2 ? 5 : 6)) this.#set(u, this.lv > 2 && this.armed ? 'aim' : 'chase'); }
        break;
      }
      case 'aim': return this.#aim(u, dt);
      case 'chase': {
        if (this.hidden) return this.#set(u, 'search');
        if (this.run.dive(u, dt)) return;
        if (this.lv > 2 && this.armed && !this.hands && u.t > 0.6 && !u.climb && flat(u.g, P.pos) < 8 && (this.runT < 0.5 || this.clock - this.firedAt < 3)) return this.#set(u, 'aim'); // 你在跑就用追的；站著拿槍、或剛開過槍，才舉槍對著你
        this.#hunt(u, this.hands ? 1.9 : run, dt, false, this.hands && this.lv > 2 ? 'aim_gun' : null);
        if (!this.hands && this.sayCd < -1.5) this.#say(u, 'stop', -1, false);
        break;
      }
      case 'rush': this.#hunt(u, 6.4, dt, true); break;
      case 'search': this.#search(u, dt); break;
      case 'down': if (!B?.busy(u.p)) { if (this.locked) { this.#set(u, 'leave'); break; } u.mad++; this.#set(u, 'chase'); this.#say(u, 'up'); } break; // 會議室那段：追捕已經結束，被紅龍絆倒的爬起來繼續走，不回頭抓人（不然沒有人往下演，整班卡住）
      case 'post': {
        if (this.#go(u, V(1.35, -12.1), 2.2, dt)) { u.p.group.rotation.y = 0; act(u.p, 'hands_hips', 'arms_crossed'); }
        break;
      }
      case 'leave': if (this.#go(u, V(SPAWN[u.i % 4][0], SPAWN[u.i % 4][1]), 2.1, dt)) this.#gone(u); break;
    }
  }
  #enter() { if (this.inside) return; this.inside = true; this.enterAt = this.clock; this.pol.present = true; this.s.witness('police', V(...DOOR), { loud: true }); if (this.look) { const why = this.look.why(); if (!why) return this.#calm(); this.why = why; this.#count(); } this.#arrived(this.again); }
  #arrived(again) {
    const u = this.units[0];
    // 今天見過你：不再從「通通趴下」那套開始。講過的不講第二次，都講過了就直接上
    const L3 = L.cop.enter3.map((x) => x[0]), text = this.pol.fresh(...(again || this.known ? [this.lv > 2 || again ? L.cop.again[0][0] : L.cop.up[1][0], L.cop.up[1][0], L.cop.again[0][0]] : []), ...(this.lv > 2 ? L3 : [L.cop.stop[1][0], L.cop.stop[0][0]]));
    if (text) { this.sayCd = 2.6; this.s.voice.say({ name: this.pol.nameOf(u.p) ?? '員警', text, person: u.p, interrupt: true }); }
    if (this.lv > 2) this.#scare();
  }
  #gateUp() { const g = this.s.branch.anchors.gate; this.s.audio.play('gate_up', { at: { x: 0, y: 2.5, z: -13.8 } }); this.s.gateAnim = { from: g.state.open, to: 1, t: 0, dur: 1.6, down: false }; }
  // 掩護：你在櫃檯後面，他蹲在櫃檯前面探頭；你在大廳，他躲在桌子、排椅的另一邊
  #cover(u) {
    const P = this.P.pos; if (u.goal) return u.goal;
    if (back(P.z) && P.x < 8.1) return u.goal = V(clamp(P.x + 0.3, -7.6, 7.4), -1.0);
    const [x, z, r] = COVER.map((c) => [c, Math.hypot(c[0] - P.x, c[1] - P.z)]).filter(([, d]) => d > 2.5).sort((a, b) => a[1] - b[1])[0][0], d = Math.hypot(x - P.x, z - P.z);
    return u.goal = V(x + (x - P.x) / d * r, z + (z - P.z) / d * r);
  }

  // 追：不同邊就翻櫃檯，或從員工通道繞；同一邊就直接上
  #hunt(u, speed, dt, ghost = false, pose = null) {
    const P = this.P;
    if (u.mad > 0 || ghost) u.flank = false;
    if (ghost) u.ghost = 1;
    this.#go(u, P.pos, speed, dt, TOUCH * 0.6, pose);
    if (!u.climb && back(u.g.z) === back(P.pos.z) && flat(u.g, P.pos) < TOUCH && !(P.pos.x > 8.1 && Math.abs(u.g.x - P.pos.x) > 0.7)) this.touched(u, ghost);
  }
  touched(u, ghost = false) { const P = this.P; if (!ghost && (P.moving || this.run.climb) && !P.shotDown && !this.hands && this.slips > 0) this.#slip(u); else this.#caught(u); }
  shove(g) { this.#push(g); }
  // 自己跌倒（撲空、被紅龍絆到）：不是你打的，不叫支援
  trip(u, type, yaw, lie) {
    this.s.react.mayhem?.bodies.react(u.p, { zone: 'legs', power: 1.6, dir: V(Math.sin(yaw), Math.cos(yaw)), type, info: { quiet: true, lie } });
    this.#set(u, 'down'); u.v = 0; this.slipped = { u, at: this.clock };
  }
  // 支援直接從大門進來
  reinforce() {
    if (this.pol.officers.length >= 4) return;
    const u = this.#unit(this.#spawn(), this.pol.officers.length - 1); u.g.set(clamp(this.P.pos.x, -1.4, 1.4), 0, -14.7); u.delay = 0; this.units.push(u); u.st = 'chase'; u.p.setExpression(FACE.chase); u.stun = 0.5; this.#say(u, 'backup');
  }
  // 你跑掉了：這一趟結束，今天不再為這件事來
  calledOff() {
    if (this.hidden) this.unhide(); for (const u of [...this.units]) this.#gone(u);
    this.fx.off(); this.btn.classList.add('hidden'); document.body.classList.remove('chased'); this.#close(); this.comeback = null; this.lastLv = null; this.grace = this.clock + 30; this.pol.gotAway(); this.pol.level = 1; this.pol.strikesSeen = this.pol.strikes;
  }

  // 還在跑的時候被拉住袖子：扯開一次，他踉蹌一下，你多跑兩步
  #slip(u) {
    this.slips--; u.stun = 1.7; this.fought = true; this.log.push('slip');
    this.fx.pull(); this.P.shake(0.35, 0.07); this.P.playHands('throw', 0.3); this.s.audio.play('cloth_rustle', { volume: 1 }); this.s.audio.play('grunt_m_1', { volume: 0.6 });
    act(u.p, 'catch_reach', 'stunned'); this.#say(u, 'grab', this.slips);
    this.s.ledger.log('police_slip', '員警拉住你的袖子，被你扯開');
  }

  // 舉槍喊話。你沒拿武器：喊幾秒沒反應就上來抓。拿著不放：鳴槍一次，再來就真的打
  #aim(u, dt) {
    const P = this.P;
    if (this.hidden) return this.#set(u, 'search');
    const d = flat(u.g, P.pos), warn = this.warned === 1 && this.clock - this.warnT < 0.9 && this.warner === u;
    if (!u.cover && !this.hands && (d > 2.5 || back(u.g.z) !== back(P.pos.z))) this.#go(u, P.pos, d > 5 ? 2.4 : 1.25, dt, 2.4, 'aim_gun'); // 沒有掩護的那位一步一步從側邊逼近
    faceTo(u.p, P.pos); u.p.lookAt(this.s.camera.position);
    const duck = u.cover && !warn && !this.hands && u.t2 % 2.9 < 0.75; u.t2 = (u.t2 ?? 0.8) + dt; // 縮回去、探出來
    if (u.cover) u.g.y = THREE.MathUtils.damp(u.g.y, duck ? -0.72 : -0.16, 9, dt);
    if (!u.climb) this.#pose(u, warn ? 'aim_warn' : duck ? 'aim_hide' : 'aim_gun');
    if (!this.ordered) { this.ordered = true; this.#say(u, 'enter3', 1 + (this.armed ? 1 : 0)); }
    if (this.hands) return this.#set(u, 'chase');
    if (!this.armed) { if (u.t > (P.moving ? 0.7 : 2.6 + u.i * 0.6)) this.#set(u, 'chase'); return; }
    if (this.runT > 0.7 && this.clock - this.firedAt > 3) return this.#set(u, 'chase'); // 拿著槍在跑、沒有再開：不打你，用追的
    u.t = Math.min(u.t, STATES.aim.max - 0.5); // 你手上還有武器：等 armedT 決定
    if (this.warned === 0 && this.armedT > 5) return this.#warn(u);
    if (this.warned === 1 && this.clock - this.warnT > 2.8) this.#shoot(u);
  }
  #warn(u) {
    this.warned = 1; this.warnT = this.clock; this.warner = u; if (!u.climb) this.#pose(u, 'aim_warn'); this.#say(u, 'warn'); this.log.push('warn');
    const at = this.#muzzle(u); at.y = Math.max(at.y, 1.9);
    this.#bang(at, V(at.x, at.z, 3.4));
    this.s.ledger.log('police_warnshot', '員警對空鳴槍');
  }
  #shoot(u) {
    if (this.P.shotDown || this.act) return;
    const P = this.P, hit = !P.moving || this.near > 0 && Math.random() < 0.35, at = this.#muzzle(u), to = this.s.camera.position.clone();
    this.near = (this.near ?? 0) + 1; // 在跑的人，第一槍一定打不中
    this.warnT = this.clock - (hit ? 0 : 1); // 沒打中：再過一下補一槍
    if (!hit) { to.x += rnd(0.5, 1) * (Math.random() < 0.5 ? -1 : 1); to.y += 0.3; }
    this.#bang(at, to.addScaledVector(to.clone().sub(at).normalize(), hit ? 0 : 2));
    if (!hit) return;
    P.shotDown = true; this.shotAt = this.clock; this.W?.lose('shot'); this.log.push('shot');
    this.#flash(); P.shake(0.6, 0.16); this.s.audio.play('s_body_1', { volume: 1 }); this.s.audio.play('oof_m', { volume: 0.7 });
    this.s.ledger.log('police_shot', '腳一軟，跪在地上');
    this.#say(u, 'shoot');
    for (const q of this.units) if (!['down', 'come'].includes(q.st)) { this.#set(q, 'chase'); q.flank = false; }
  }
  // 你又開了一槍（cleanup.js 叫）
  shotFired() {
    if (!this.on || this.act) return;
    this.firedAt = this.clock; this.#raise(3); this.lastSeen.copy(this.P.pos); if (this.hidden) this.unhide(true);
    const u = this.units.find((q) => q.st === 'aim'); if (!u) return;
    if (!this.warned) this.#warn(u); else this.warnT = Math.min(this.warnT, this.clock - 2.2);
  }
  #muzzle(u) { return u.gun ? u.gun.getWorldPosition(new THREE.Vector3()) : V(u.g.x, u.g.z, 1.4); }
  #bang(from, to) {
    const m = this.s.react.mayhem;
    m.sound.one('員警開槍', 'wp_shot', from, { volume: 1, gap: 0.04, prio: 2, force: true }); m.flash(from, 0.9);
    const len = from.distanceTo(to), t = this.tracer ??= new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 1), new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.85, depthWrite: false }));
    t.position.copy(from).lerp(to, 0.5); t.lookAt(to); t.scale.z = len; this.s.scene.add(t); this.pol.stage.later(0.07, () => t.parent?.remove(t));
  }
  #gunOn(u) { if (u.gun || !this.W) return; const g = u.gun = this.W.models.pistol.clone(); g.visible = true; g.scale.setScalar(1.45); g.traverse((o) => { if (o.isMesh && o.material.color && o.material.color.g > o.material.color.r * 1.3 && o.material.color.g > o.material.color.b * 1.05) { o.material = this.black ??= new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.5 }); } }); this.s.scene.add(g); }
  #gunOff(u) { u.gun?.parent?.remove(u.gun); u.gun = null; }
  #holdGun(u) { if (!u.gun) return; u.p.getHandPosition(u.gun.position, 1); u.gun.position.y += 0.05; const q = u.p.action === 'aim_warn' ? v2.set(u.gun.position.x, 9, u.gun.position.z + 0.2) : u.st === 'aim' || this.hands ? this.s.camera.position : v2.set(u.g.x + Math.sin(u.p.group.rotation.y) * 3, 0.6, u.g.z + Math.cos(u.p.group.rotation.y) * 3); u.gun.lookAt(q); u.gun.rotateY(Math.PI); }

  // ---------- 看不看得到你、搜 ----------
  #sees(u, range = 12) {
    if (['come', 'down', 'leave'].includes(u.st)) return false;
    const P = this.P.pos, d = flat(u.g, P); if (d > range) return false;
    return Math.abs(wrap(Math.atan2(P.x - u.g.x, P.z - u.g.z) - u.p.group.rotation.y)) < 1.35 || d < 2;
  }
  #sight(dt) {
    if (!this.hidden) { this.unseen = 0; this.lastSeen.copy(this.P.pos); return; }
    if (!this.units.some((u) => !['leave', 'post'].includes(u.st))) return; // 已經在撤了
    this.unseen += dt;
    if (this.unseen > HIDE_OK) this.#giveUp();
  }
  #search(u, dt) {
    if (!this.hidden) return this.#set(u, 'chase');
    if (u.eye > 0) { u.eye -= dt; u.v = 0; faceTo(u.p, this.P.pos); return; } // 停下來看你（chase-run.js）
    if (!u.goal) {
      if (u.i === 0 && !this.asked) { this.asked = true; u.goal = V(-3.2, -0.95); u.ask = true; this.#say(u, 'lost', 0); }
      else {
        const burned = [...this.burned.keys()].find((k) => !u.seen.has(k)), told = this.told && !u.seen.has('told') ? this.hidden.key : null;
        const k = told ?? burned;
        if (k) { u.seen.add(told ? 'told' : k); const at = told ? this.hidden.at : this.burned.get(k); u.goal = V(at[0] + 0.3, at[1] - 0.1); u.sure = true; if (!told && this.hidden.seat && k === 'seat') u.sure = at === this.hidden.at; }
        else { const i = LOOK_AT.findIndex((_, j) => !u.seen.has(j) && !this.units.some((q) => q !== u && q.seen.has(j))); if (i < 0) { u.seen.clear(); return; } u.seen.add(i); u.goal = V(...LOOK_AT[i]); u.sure = false; }
        this.#say(u, 'search', -1, false);
      }
      u.look = 0;
    }
    if (!this.#go(u, u.goal, 2.3, dt)) return;
    if ((u.look += dt) === dt) {
      if (u.ask) { faceTo(u.p, this.s.coworker.group.position); act(u.p, 'talk', 'idle'); this.#say(u, 'askPeipei'); }
      else this.#pose(u, 'peek', 0);
    }
    if (u.ask) {
      if (u.look > 1.9 && !u.answered) {
        u.answered = true;
        const mean = this.s.ledger.timeline.some((e) => /coworker/.test(e.who ?? '') || (e.kind === 'wp_staff' && /珮珮/.test(e.text))); // 你今天打過她：一定出賣你
        this.told = mean || Math.random() < 0.3; this.log.push(this.told ? 'sold' : 'covered');
        if (this.told) act(this.s.coworker, 'angry_point', 'talk');
        this.#other(this.s.coworker, '珮珮姐', pick(L.peipei[this.told ? 'sell' : 'cover']));
        this.s.ledger.log(this.told ? 'peipei_sold' : 'peipei_cover', this.told ? '珮珮姐跟員警說了你躲在哪' : '員警問珮珮姐，她說沒看到');
      }
      if (u.look > 3.6) { u.ask = false; u.goal = null; }
      return;
    }
    if (u.look < 1.2) return;
    const h = this.hidden, near = Math.hypot(u.g.x - h.at[0], u.g.z - h.at[1]) < 1.5;
    if (near && !u.seen.has('try') && (u.sure || !h.seat && Math.random() < 0.3)) return this.#found(u);
    if (near) u.seen.add('try');
    u.goal = null;
  }
  #found(u) { this.log.push('found'); this.hid = this.hidden.key; this.#say(u, 'found'); this.unhide(true); for (const q of this.units) if (q.st === 'search') this.#set(q, 'chase'); }
  #giveUp() {
    const s = this.s;
    this.log.push('giveup'); this.#say(this.units[0], 'giveup');
    s.ledger.log('police_lost', '員警在行裡找了一圈，沒找到你，先撤，留一位在門口');
    this.units.forEach((u, i) => this.#set(u, i === this.units.length - 1 ? 'post' : 'leave'));
    if (this.hidden) this.burned.set(this.hidden.key, this.hidden.at); // 這個地方下次第一個找
    this.empty++;
  }
  // 沒抓到：收隊。留在門口那位還看得到你；之後會再來
  #over() {
    const pol = this.pol, s = this.s, post = this.units.find((u) => u.st === 'post');
    this.P.pace = 1; pol.holding = false; this.btn.classList.add('hidden');
    if (post && !this.hidden && this.#sees(post, this.armed ? 13 : 6.5)) { // 你走出來了
      this.lv = this.lastLv ?? this.lv; for (const u of this.units) this.#set(u, 'chase'); this.unseen = 0; this.T = Math.min(this.T, 30); this.warned = 0; this.ordered = false; pol.holding = true; this.P.pace = 1.35; this.#say(post, 'found', 0); return;
    }
    if (this.lastLv == null || this.calmed !== true) { this.calmed = true; this.lastLv = this.lv; this.#unscare(); s.nextArrival = 4; }
    if (this.units.length) return;
    if (this.empty >= TRIES) return this.run.escape('hid'); // 兩趟都沒找到：算你躲過了
    this.#close(); this.comeback = s.phase === 'shift' ? rnd(...COMEBACK) : null;
  }
  #close() {
    const pol = this.pol; if (this.look) this.#count(); // 還沒進門就收場（你從大門跑了）：這一趟照算
    this.on = false; this.calmed = false; this.units = []; pol.job = null; pol.present = pol.officers.length > 0; pol.holding = false; pol.lastVisitMin = this.s.minutes; this.gateT = 0;
    this.P.pace = 1; this.P.shotDown = false; this.hands = 0; this.#unscare();
  }
  #gone(u) { this.#gunOff(u); this.units = this.units.filter((q) => q !== u); this.pol.removeOfficer(u.p); }

  // ---------- 員警被打 ----------
  // power：東西砸到 1、武器 2。打不死；倒了同事會叫支援，爬起來更兇
  hit(person, power = 1, weapon = power >= 2, thrown = false) {
    this.fought = true; if (this.look) this.#count(); // 動過手就沒有客氣版了，除非你自己舉手
    const u = this.units.find((q) => q.p === person); if (!u) return;
    if (this.act || ['rush', 'leave'].includes(u.st)) return;
    u.hurt += power;
    if (weapon) this.#raise(3);
    if (u.climb) { u.climb = null; u.g.y = 0; u.g.z = u.g.z > 0 ? 1.0 : -0.95; } // 爬到一半被打下去
    if (u.hurt >= 3 || power >= 2) {
      u.hurt = 0;
      const B = this.s.react.mayhem.bodies;
      if (!B.isDown(person)) B.react(person, { zone: 'body', power: 2, dir: V(u.g.x - this.P.pos.x, u.g.z - this.P.pos.z), type: 'flat', info: { quiet: true, lie: 2.4 } });
      this.#fell(u);
    } else { u.stun = 0.8; this.#say(u, 'hurt', thrown ? -1 : 1, false); } // 「你丟我？」只有真的被東西丟到才說
  }
  #fell(u) {
    const k = this.slipped; if (k && k.u !== u && this.clock - k.at < 1.5 && flat(k.u.g, u.g) < 1.6) { this.log.push('domino'); u.leap = null; return this.#set(u, 'down'); } // 被跌倒的同事帶倒：不是你打的
    u.leap = null; if (u.climb) { u.climb = null; u.g.y = 0; u.g.z = u.g.z > 0 ? 1.0 : -0.95; }
    this.#set(u, 'down'); this.log.push('copdown');
    const mate = this.units.find((q) => q !== u && q.st !== 'down');
    this.s.ledger.log('police_down', `${this.pol.nameOf(u.p) ?? '員警'}被你放倒，過一下自己爬起來`);
    if (this.lv > 2 || !mate) this.backup = this.backup > 0 ? Math.min(this.backup, mate ? 6 : 3) : mate ? 6 : 3; // 全倒了也會有人來
    if (mate) this.#say(mate, 'down');
  }

  // ---------- 走路 ----------
  // 回 true = 到了。兩邊隔著櫃檯：flank 的走員工通道，其他人翻過去。卡住 1 秒就直接穿過去，不會永遠到不了
  #go(u, to, speed, dt, stop = 0.25, pose = null) {
    const g = u.g; if (this.run.stumble(u)) return false;
    if (u.climb) {
      const c = u.climb; c.t += dt / 1.15;
      const k = clamp(c.t, 0, 1); g.z = THREE.MathUtils.lerp(c.z0, c.z1, smooth(k)); g.y = Math.sin(Math.min(1, k * 1.15) * Math.PI) ** 0.6 * 1.02; if (!(g.y >= 0)) g.y = 0;
      this.#pose(u, 'climb'); u.p.group.rotation.y = c.z1 > c.z0 ? 0 : Math.PI;
      if (k >= 1) { g.y = 0; u.climb = null; this.s.audio.play('footstep', { at: { x: g.x, y: 0, z: g.z }, volume: 1 }); u.v = 1; }
      return false;
    }
    let q = to, last = true;
    if (back(g.z) !== back(to.z)) {
      last = false; const mine = back(g.z);
      if (g.x > 8.12 && g.z > -1.65 && g.z < 1.4) q = V(8.38, mine ? -1.35 : 1.45); // 外面那盆發財樹在 (8.2, -2)，不能走太出去
      else if (u.flank && u.ghost <= 0) q = V(8.38, mine ? 1.0 : -1.3);
      else {
        q = V(clamp(to.x + (Math.abs(to.z) < 2.2 ? (to.x > 6.4 || u.i % 2 === 0 && to.x > -6.6 ? -1 : 1) : 0), -7.9, 7.6), mine ? 1.0 : -0.95); // 落在你旁邊，不要落在你身上
        if (flat(g, q) < 0.35) { u.climb = { t: 0, z0: g.z, z1: mine ? -0.95 : 1.02 }; if (!mine) this.#say(u, 'climb', -1, false); this.s.audio.play('o_wood_1', { at: { x: g.x, y: 1, z: 0 }, volume: 1 }); return false; }
      }
    }
    const d = flat(g, q);
    if (last && d < stop) { u.v = 0; if (u.p.action === 'run' || u.p.action === 'walk') u.p.setAction('idle'); return true; }
    let w = q;
    const out = q.z < -13.5 && g.z < -12.4 && Math.abs(g.x) < 1.9; // 已經在門口了，直接出去
    if (!back(g.z) && g.z > -13.5 && u.ghost <= 0 && !out) { if ((u.wayT -= dt) <= 0 || !u.way) { u.wayT = 0.25; u.way = wayAround(this.s.branch.colliders, g, q.z < -13.5 ? V(DOOR[0], DOOR[1]) : q, 0.26).clone(); } w = u.way; if (flat(g, w) < 0.2) { u.wayT = 0; w = q; } }
    if (g.z < -13.4 && q.z > -13.4) w = Math.abs(g.x - DOOR[0]) > 1.6 ? V(DOOR[0], -14.6) : V(DOOR[0] + (u.i % 2) * 0.7, DOOR[1] + 0.3);
    const yaw = Math.atan2(w.x - g.x, w.z - g.z), turn = wrap(yaw - u.p.group.rotation.y);
    u.p.group.rotation.y += clamp(turn, -8 * dt, 8 * dt);
    u.v += clamp(speed * clamp(1.3 - Math.abs(turn), 0.25, 1) - u.v, -14 * dt, 5.5 * dt);
    const st = Math.min(u.v * dt, flat(g, w)); g.x += Math.sin(yaw) * st; g.z += Math.cos(yaw) * st;
    this.#pose(u, pose ?? (u.v > 2.7 ? 'run' : 'walk'), 0);
    // 同事之間不要疊在一起
    for (const o of this.units) { if (o === u || o.climb) continue; const dx = g.x - o.g.x, dz = g.z - o.g.z, e = Math.hypot(dx, dz); if (e < 0.6 && e > 1e-3) { g.x += dx / e * (0.6 - e) * 0.2; g.z += dz / e * (0.6 - e) * 0.2; } }
    if (u.ghost > 0) u.ghost -= dt; else this.#push(g);
    // 一秒走不到 20 公分就是卡住了：接下來直接穿過去
    if ((u.stuck += dt) > 1) { if (u.last && flat(g, u.last) < 0.2) { u.ghost = 1.2; u.way = null; this.log.push(`ghost(${u.st}${u.i}@${g.x.toFixed(1)},${g.z.toFixed(1)}→${q.x.toFixed(1)},${q.z.toFixed(1)})`); } u.stuck = 0; (u.last ??= new THREE.Vector3()).copy(g); }
    return false;
  }
  #pose(u, name) { if (!u?.p) return; if (u.p.action !== name) act(u.p, name, name === 'run' ? 'walk' : 'idle'); }
  #push(g) {
    for (const c of this.s.branch.colliders) {
      if (c.minZ < -1e4) continue;
      const cx = clamp(g.x, c.minX, c.maxX), cz = clamp(g.z, c.minZ, c.maxZ), dx = g.x - cx, dz = g.z - cz, d = Math.hypot(dx, dz);
      if (d < 0.22 && d > 1e-4) { g.x = cx + dx / d * 0.22; g.z = cz + dz / d * 0.22; }
    }
  }
  afterPeople() { for (const u of this.units) this.#holdGun(u); }

  // ---------- 躲 ----------
  #hideouts() {
    const s = this.s, old = s.branch.chaseKit; // 重新上班時分行是同一間：上一班放的先收掉
    if (old) { for (const o of old) o.parent?.remove(o); s.branch.interact.splice(0, s.branch.interact.length, ...s.branch.interact.filter((o) => !old.some((q) => q === o || q === o.parent))); }
    const geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    for (const [k, size, pos] of [['pantry', [0.95, 0.62, 0.9], [0.95, 0.34, 3.85]], ['vault', [1.7, 1.7, 0.3], [6.6, 1.15, 4.4]], ['desk', [0.9, 0.55, 0.12], [0.75, 0.32, 0.74]]]) {
      const m = new THREE.Mesh(geo, mat); m.scale.set(...size); m.position.set(pos[0], pos[1] - 50, pos[2]); m.userData.interact = { id: `wp:hide:${k}`, label: HIDES[k].label }; m.userData.noCollide = true;
      s.scene.add(m); s.branch.interact.push(m); (this.spots ??= []).push(m);
      const sp = new THREE.Sprite(this.signMat ??= sign('躲')); sp.scale.setScalar(0.34); sp.position.set(pos[0], (k === 'vault' ? 1.9 : 1.0) - 50, pos[2] - 0.15); sp.renderOrder = 19; s.scene.add(sp); this.spots.push(sp);
    }
    // 大廳的空位：坐下來裝客人。每張椅子一個看不見的框，每一組椅子上面飄一塊牌子
    this.chairs = s.branch.anchors.seats.map((q, i) => { const m = new THREE.Mesh(geo, mat); m.scale.set(0.5, 0.95, 0.6); m.position.set(q.pos.x - Math.sin(q.face) * 0.42, 0.5 - 50, q.pos.z - Math.cos(q.face) * 0.42); m.userData.interact = { id: `wp:hide:seat:${i}`, label: '坐下來裝客人' }; m.userData.noCollide = true; s.scene.add(m); s.branch.interact.push(m); return m; });
    this.seatSigns = [0, 1, 2].map(() => { const sp = new THREE.Sprite(this.seatMat ??= sign('坐')); sp.scale.setScalar(0.34); sp.position.set(0, -50, 0); sp.renderOrder = 19; s.scene.add(sp); return sp; });
    // 備用椅：放在員工通道那一側，推出去會把追過來的人絆倒，停下來就擋在路上
    const c = this.chair = new THREE.Group(), M = (x) => new THREE.MeshStandardMaterial({ color: x, roughness: 0.6 }), black = M(0x22262a), green = M(0x1f6f54);
    const add = (g2, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(g2, m); o.position.set(x, y, z); o.rotation.x = rx; c.add(o); };
    add(new THREE.BoxGeometry(0.46, 0.09, 0.46), green, 0, 0.48, 0); add(new THREE.BoxGeometry(0.44, 0.5, 0.07), green, 0, 0.84, 0.23, 0.12); add(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), black, 0, 0.27, 0);
    for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.27), black), a = i / 5 * Math.PI * 2; o.position.set(Math.sin(a) * 0.13, 0.08, Math.cos(a) * 0.13); o.rotation.y = a; c.add(o); }
    c.traverse((o) => { o.userData.interact = { id: 'wp:hide:chair', label: '把椅子推出去' }; o.userData.noCollide = true; if (o.isMesh) s.branch.interact.push(o); });
    c.position.set(5.2, 0, 1.75); c.userData.v = new THREE.Vector3(); s.scene.add(c);
    s.branch.chaseKit = [...this.spots, ...this.chairs, ...this.seatSigns, c];
  }
  // 平常不擋著別的東西，只有警察來的時候才點得到
  #seatSpots(on) {
    const Q = this.s.branch.anchors.seats, best = [null, null, null], P = this.P.pos; this.seatT = 0.4;
    this.chairs.forEach((m, i) => { const free = on && !Q[i].taken, y = 0.5 - (free ? 0 : 50); if (m.position.y !== y) { m.position.y = y; m.updateMatrixWorld(); } const g = i < 6 ? 0 : i < 12 ? 1 : 2; if (free && (best[g] === null || flat(Q[i].pos, P) < flat(Q[best[g]].pos, P))) best[g] = i; });
    this.seatSigns.forEach((sp, g) => { const i = best[g]; if (i === null || this.hidden) sp.position.y = -50; else { const m = this.chairs[i].position; sp.position.set(m.x, 0.82, m.z); } /* 椅背的高度：掛在頭的高度會貼在旁邊客人的臉上 */ });
  }
  showSpots(on) { if ((this.seatT = (this.seatT ?? 0) - 1 / 30) <= 0 || this.shown !== on) this.#seatSpots(on); if (this.shown === on) return; this.shown = on; for (const m of this.spots) { m.position.y += on ? 50 : -50; m.updateMatrixWorld(); } }
  hide(key) {
    if (key === 'chair') return this.#pushChair();
    const h = key.startsWith('seat:') ? this.run.spot(+key.slice(5)) : HIDES[key]; if (!h || this.hidden || this.act || this.hands || this.P.shotDown || this.run.climb) return;
    this.W?.lose('hide');
    const saw = this.on && this.inside && this.units.some((u) => u.climb || this.#sees(u, 6));
    this.hidden = { key: h.seat ? 'seat' : key, ...h, t: 0, from: this.P.pos.clone() }; if (h.seat) this.run.sit(this.hidden); this.log.push(`hide:${key}${saw ? ':seen' : ''}`);
    if (saw) { this.told = true; this.asked = true; } // 有人看著你鑽進去：直接走過來拉你
    this.P.yaw = h.yaw; this.P.pitch = h.seat ? -0.12 : 0;
    this.s.audio.play(h.slit ? 'door_slide' : 'cloth_rustle', { volume: 0.8 });
    this.#slit(!!(h.slit || h.low), !!h.low);
    document.body.classList.add('hiding');
    this.s.ledger.log('police_hide', `你${h.label}`);
  }
  #pushChair() {
    const c = this.chair, P = this.P; if (this.hidden || this.act) return;
    c.userData.v.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)).multiplyScalar(5.2); c.userData.hit = new Set();
    P.playHands('count', 0.35); this.s.audio.play('chair_roll', { at: c.position, volume: 1 }); this.log.push('chair');
  }
  #rollChair(dt) {
    const c = this.chair, v = c.userData.v, sp = v.length(); 
    if (sp > 0.05) {
      const p = c.position; p.addScaledVector(v, dt); c.rotation.y += sp * dt * 1.3; v.multiplyScalar(Math.exp(-1.5 * dt)); if (v.length() < 0.15) v.set(0, 0, 0);
      const x = p.x, z = p.z; this.#push(p); if (Math.abs(p.x - x) > 1e-4) v.x *= -0.35; if (Math.abs(p.z - z) > 1e-4) v.z *= -0.35;
      p.x = clamp(p.x, -8.2, 8.4); p.z = clamp(p.z, -13, 4);
      if (!back(p.z) && p.z > -0.8) p.z = Math.min(p.z, -0.8);
    }
    for (const u of this.units) {
      const h = c.userData.hit ??= new Set(); if (u.climb || h.has(u) || ['down', 'rush', 'leave', 'post'].includes(u.st) || flat(u.g, c.position) > 0.6) continue;
      h.add(u); this.s.audio.play('chair_creak', { at: c.position, volume: 1 }); this.log.push('trip');
      if (sp > 1.5) this.hit(u.p, 3, false); else u.stun = 0.9; // 滾著的會絆倒，停在路上的要搬開（沒有人丟他，不喊）
    }
  }
  backDoor() {
    if (!this.on) return false;
    if (this.run.behind()) return true; // 外面剛好沒有人
    this.s.audio.play('door_slide', { volume: 0.9 }); this.P.shake(0.25, 0.04);
    if (!this.backSaid) { this.backSaid = true; this.s.ledger.log('police_backdoor', '你推開後門，外面也站著員警，又把門關上'); }
    this.s.voice.say({ name: '後門的員警', text: L.cop.back[0][0], speaker: 'police', interrupt: true });
    return true;
  }
  unhide(found = false) {
    const h = this.hidden; if (!h) return;
    this.hidden = null; if (h.seat) this.run.stand(h); this.#slit(false); document.body.classList.remove('hiding'); this.P.pos.set(h.at[0], 0, h.at[1]);
    this.burned.set(h.key, h.at); this.unseen = 0;
    if (found) this.P.shake(0.4, 0.06); else this.s.audio.play('cloth_rustle', { volume: 0.6 });
  }
  #hideTick(dt) {
    const h = this.hidden, P = this.P, cam = this.s.camera;
    h.t += dt;
    if (this.act) return;
    if (this.run.blend(dt) === 'found') return this.#found(this.run.eyeing ?? this.units[0]);
    const push = this.#pushing();
    h.push = push && h.t > 0.8 ? (h.push ?? 0) + dt : 0;
    if (h.push > 0.35 || this.armed) return this.unhide();
    P.pos.set(h.at[0], 0, h.at[1]);
    { const w = h.seat ? 1.3 : 0.7; P.yaw = h.yaw + clamp(wrap(P.yaw - h.yaw), -w, w); P.pitch = clamp(P.pitch, h.seat ? -0.75 : -0.3, 0.35); }
    const e = smooth(h.t / 0.5); v2.set(h.eye[0], h.eye[1] + Math.sin(this.clock * 2.2) * 0.006, h.eye[2]);
    cam.position.lerp(v2, e); cam.rotation.set(P.pitch, P.yaw, 0);
    P.handL.position.y -= 0.4 * e; P.handR.position.y -= 0.4 * e;
  }

  // ---------- 大廳的人 ----------
  #scare() {
    const s = this.s; let n = 0;
    if (s.svc) { const c = s.svc.customer, n = s.react.nameOf(c); if (s.svc.arrived && !c.dead) s.ledger.log('left_chase', `${n} 辦到一半，看到員警衝著你來，先走了`, { who: n }); this.pol.k.endService({}); if (!s.react.isFragileCust(c)) s.crowd.leave(c, { angry: true }); }
    for (const c of [...s.crowd.list]) {
      if (c.dead || c.abOwner || !['waiting', 'entering', 'visitor'].includes(c.state)) continue;
      c.person.setExpression('shocked');
      if (!s.react.isFragileCust(c) && c.state === 'waiting' && n % 2 === 0) { const q = c; this.pol.stage.later(rnd(0.1, 1), () => { if (!q.dead && q.state === 'waiting') s.crowd.leave(q, { angry: true }); }); } // 一半往外跑
      else { act(c.person, n % 3 === 1 ? 'film' : 'cower', 'stunned'); this.scared.push(c); }
      if (n < 2) this.#other(c.person, s.react.nameOf(c), L.crowd.scream[n], { speaker: c.voice });
      n++;
    }
    s.audio.play('crowd_gasp', { volume: 0.8 });
  }
  #unscare() { for (const c of this.scared) if (!c.dead && ['waiting', 'visitor'].includes(c.state)) { c.person.setAction(c.idleAction ?? 'idle'); c.person.setExpression('neutral'); } this.scared = []; }

  // ---------- 被抓到：演出 ----------
  // 撲上來 → 壓在櫃檯（或地上）→ 上銬 → 架起來 → 從大廳走出去 → 門口警車。整段 10～15 秒，時間照走
  #caught(u) {
    if (this.act) return;
    const s = this.s, P = this.P, cam = s.camera, chill = s.bossAway, again = !chill && this.arrests > 0, coop = this.hands > 0 || (this.stillT > 1.5 && !P.shotDown && !this.fought), polite = again || coop; // again：第二次，員警認得你，不用撲。coop：真的舉了手、或站著等，才算配合
    if (this.hidden) { this.hid = this.hidden.key; this.unhide(true); } this.run.climb = null;
    const behind = back(P.pos.z) && P.pos.x < 8.1;
    const mate = this.units.filter((q) => q !== u && !['come', 'down'].includes(q.st)).sort((a, b) => flat(a.g, P.pos) - flat(b.g, P.pos))[0] ?? this.units.find((q) => q !== u);
    this.catchAt = this.clock; this.log.push(polite ? 'polite' : 'tackle');
    for (const q of this.units) { q.climb = null; q.g.y = 0; this.#gunOff(q); s.react.mayhem.bodies.busy(q.p) || q.p.setAction('idle'); }
    P.pace = polite ? 0 : 0.25; this.W?.lose('caught');
    this.fx.off(); this.btn.classList.add('hidden'); document.body.classList.remove('chased'); document.body.classList.add('cuffed');
    if (flat(this.chair.position, P.pos) < 2) { this.chair.position.set(7.4, 0, 3.6); this.chair.userData.v.set(0, 0, 0); } // 椅子不要擋在鏡頭前面
    const from = cam.position.clone(), press = behind ? V(clamp(P.pos.x, -7.8, 7.5), 0.74, 1.22) : V(clamp(P.pos.x, -7.6, 7.3), clamp(P.pos.z, -12.6, -1.7), 0.34);
    const yaw0 = P.yaw, to = V(0, press.z > -5 ? -9.5 : -3.5), yaw1 = behind ? 0 : Math.atan2(-(to.x - press.x), -(to.z - press.z)); // 臉貼著地板，看得到大廳的人
    const shot = P.shotDown; this.act = { t: 0, stage: 'pin', u, mate, polite, again, behind, chill, from, press, yaw0, yaw1, pitch0: P.pitch, side: Math.random() < 0.5 ? 1 : -1, cues: new Set(), hurt: P.shotDown, spoke: 0,
      A: polite ? 0.6 : 0.8, B: polite ? 1.4 : 3.3, C: polite ? 3.2 : 5.1, D: polite ? 4.4 : 6.4 };
    this.act.over = behind && (u?.g.z ?? -2) < -0.5; P.shotDown = false; this.hands = 0; if (!chill) { this.arrests = (this.arrests ?? 0) + 1; if (this.arrests < 2) this.#loadBail(); }
    if (behind && polite && !this.act.over && u) { const x = P.pos.x, d = u.g.x - x; if (Math.abs(d) > 0.2) this.act.side = Math.sign(d); if (x + this.act.side * SIDE > 7.7 || x + this.act.side * SIDE < -7.9) this.act.side *= -1; } // 他從哪一邊來就站哪一邊，那邊是牆就換一邊
    pol_log(s, coop, shot, this.#how(coop)); this.hid = null;
    if (!polite) { P.shake(0.5, 0.12); s.audio.play('thud_body', { volume: 1 }); s.audio.play('oof_m', { volume: 0.8 }); this.#say(u, 'pin', 0); } else this.#say(u, again ? 'again2' : 'polite', again ? 0 : 1);
    if (again) this.#shutOut();
    // 聽到警笛進來看熱鬧的人：沿路才有人錄影
    for (let i = s.crowd.waiting.length; i < 5; i++) this.pol.stage.later(i * 0.35, () => { if (this.act) s.crowd.arrive(s.deck.draw(), { run: true }); });
    // 出去的路：櫃檯後面的先被拉過櫃檯，再從紅龍、椅子旁邊繞出去
    const path = [behind ? V(press.x, -1.05) : V(P.pos.x, P.pos.z)]; let at = path[0];
    for (let i = 0; i < 14; i++) { const w = wayAround(s.branch.colliders, at, V(0, -12.9), 0.45); path.push(w.clone().setY(0)); at = w; if (flat(w, V(0, -12.9)) < 0.05) break; }
    path.push(V(0.2, -15.6));
    let len = 0; for (let i = 1; i < path.length; i++) len += flat(path[i], path[i - 1]);
    Object.assign(this.act, { path, len, sec: clamp(len / 2.1, again ? 5.2 : 3.5, 6.8) });
    if (s.branch.anchors.gate.state.open < 0.6 && !s.gateAnim) this.#gateUp();
  }
  // 事件簿、日報寫的那一句：你今天是怎麼被抓到的
  #how(coop) {
    const R = this.run, sec = Math.round(this.T); if (coop) return '';
    return { seat: '你坐在大廳裝客人，雜誌拿反了，', desk: '你躲在櫃檯底下，鞋子露在外面，', pantry: '你躲在茶水間桌子底下，被便當味道出賣，', vault: '你把自己關進金庫，忘了裡面沒有別的門，' }[this.hid]
      ?? (R.vaults > 2 ? `你翻了 ${R.vaults} 次櫃檯，最後一次腿軟，` : R.misses + R.posts > 1 ? `員警自己跌倒 ${R.misses + R.posts} 次之後，` : sec > 25 ? `你在大廳繞了 ${sec} 秒，` : '');
  }
  // 上銬的時候鏡頭朝哪裡：臉放在中間偏旁邊一點，上面留一個對話泡泡的高度。手跟著鏡頭走，低不低頭都看得到
  #copView(a, eye, dt) {
    const cam = this.s.camera, h = a.u.p.getHeadPosition(v4), H = innerHeight, tall = innerWidth < H, half = Math.tan(cam.fov * Math.PI / 360);
    if (!a.head) a.head = h.clone(); else for (const k of ['x', 'y', 'z']) a.head[k] = THREE.MathUtils.damp(a.head[k], h[k], k === 'y' ? 5 : 9, dt); // 看他的頭，不是看他站的地方（他彎腰的時候差很多）；點頭、喘氣的時候鏡頭不跟著晃
    const dx = a.head.x - eye.x, dz = a.head.z - eye.z, room = tall ? 185 : 95; // 直的手機：上面還有時鐘那一塊
    const dist = Math.hypot(dx, dz), wide = Math.atan(half * cam.aspect) - Math.atan(0.16 / Math.max(0.3, dist)) - 0.04; // 臉旁邊還剩多少空間
    return { yaw: Math.atan2(-dx, -dz) + a.side * clamp(wide, 0, Math.min(0.2, half * cam.aspect * 0.16)), pitch: clamp(Math.atan2(a.head.y + 0.2 - eye.y, dist) - Math.atan(half * (1 - 2 * room / H)), -0.62, 0.12) };
  }
  #cue(name, at, fn) { const a = this.act; if (a.t >= at && !a.cues.has(name)) { a.cues.add(name); fn(); } }
  #actTick(dt) {
    const a = this.act, s = this.s, P = this.P, cam = s.camera;
    a.t += dt;
    const t = a.t, by = (u, x, z, face, name) => { if (!u) return; u.g.x = THREE.MathUtils.damp(u.g.x, x, 9, dt); u.g.z = THREE.MathUtils.damp(u.g.z, z, 9, dt); u.g.y = THREE.MathUtils.damp(u.g.y, 0, 12, dt); u.p.group.rotation.y = face; if (name) this.#pose(u, name); };
    if (t > a.A && P.enabled) { P.enabled = false; P.keys = {}; P.stick.x = P.stick.y = 0; } // 先慢、再不能走、最後不能轉頭
    P.handL.position.y -= 1; P.handR.position.y -= 1;
    const calm = P.calm?.() ? 0.3 : 1, eye = v2, side = a.side;
    let yaw, pitch, roll = 0;
    if (!a.chill) this.#cue('rival', a.C - 0.6, () => this.fx.rival(a)); // 被你打過的人先跑到路邊等你
    if (t < a.D) {
      const down = a.polite ? 0 : smooth(t / a.A) * (1 - smooth((t - a.B) / 0.8)), look = smooth((t - a.B) / 0.7) * (1 - smooth((t - a.C) / 0.9));
      eye.copy(a.from).lerp(v3.set(a.press.x, a.press.y + (a.behind && !a.polite ? 0.02 : 0), a.press.z), down);
      if (!a.polite) eye.y += Math.sin(t * 9) * 0.008 * down;
      eye.y = THREE.MathUtils.lerp(eye.y, 1.5, 1 - down); 
      yaw = a.yaw0 + wrap((a.polite ? a.yaw0 : a.behind ? side * 0.45 : a.yaw1) - a.yaw0) * smooth(t / (a.A * 1.2)); roll = side * 1.05 * down * calm;
      // 一位壓在你身上，一位過來幫忙
      const far = 0.71 + 0.3 * smooth((t - a.B) / 0.6), ox = clamp(a.press.x + (a.behind ? side : Math.cos(a.yaw1) * side) * far, -8.3, 8.3), oz = a.behind ? 1.0 : a.press.z - Math.sin(a.yaw1) * far * side; // 扣手銬的時候他直起身、退一點
      if (a.polite && a.behind) { const x = a.from.x + side * (a.over ? 0.55 : SIDE), z = a.over ? -1.08 : Math.max(0.95, a.from.z - 0.12); by(a.u, x, z, Math.atan2(a.from.x - x, a.from.z - z), 'offer'); } /* 你在櫃檯後面：他從哪一邊來就站哪一邊，不要站進櫃檯裡 */
      else if (a.polite) { const f = V(-Math.sin(a.yaw0), -Math.cos(a.yaw0)); by(a.u, a.from.x + f.x * 1.2 + f.z * 0.35, a.from.z + f.z * 1.2 - f.x * 0.35, a.yaw0, 'offer'); } else by(a.u, ox, oz, Math.atan2(a.press.x - ox, a.press.z - oz - 0.4), 'lean_in');
      { const f = V(-Math.sin(a.yaw1), -Math.cos(a.yaw1)), mx = a.behind ? a.press.x - side * 0.9 : a.press.x + f.x * 1.9 + f.z * 0.5 * side, mz = a.behind ? -1.2 : a.press.z + f.z * 1.9 - f.x * 0.5 * side; by(a.mate, mx, mz, Math.atan2(a.press.x - mx, a.press.z - mz + (a.behind ? 0.5 : 0)), 'angry_point'); } // 另一位站在你看得到的地方指著你
      { const q = this.#copView(a, eye, dt), turn = a.polite ? smooth(t / (a.A * 1.2)) : look; yaw += wrap(q.yaw - yaw) * turn; pitch = THREE.MathUtils.lerp(THREE.MathUtils.lerp(a.pitch0, 0.02, down), q.pitch, look); } // 上銬：看著手，也看得到他整張臉
      if (!a.polite) this.#cue('still', 1.9, () => this.#say(a.u, 'pin', 1));
      if (t > a.B) this.#cuffs(true, smooth((t - a.B) / 0.6), 0);
      this.#cue('c1', a.B + 0.75, () => this.#click(1)); this.#cue('c2', a.B + 1.25, () => this.#click(1.12));
      this.#cue('say', a.B + 1.0, () => this.#say(a.u, a.again ? 'again2' : 'cuff', a.polite ? 1 : -1));
      if (a.behind && t > a.C) { const k = smooth((t - a.C) / (a.D - a.C)); eye.z = THREE.MathUtils.lerp(eye.z, a.path[0].z, k); eye.x = THREE.MathUtils.lerp(eye.x, a.path[0].x, k); eye.y += Math.sin(k * Math.PI) * 0.55; yaw = yaw * (1 - k); this.#cue('over', a.C + 0.1, () => s.audio.play('cloth_rustle', { volume: 1 })); }
      else if (t > a.C) { const k = smooth((t - a.C) / (a.D - a.C)), p1 = a.path[1] ?? a.path[0]; yaw += wrap(Math.atan2(-(p1.x - a.path[0].x), -(p1.z - a.path[0].z)) - yaw) * k; }
      a.yaw = yaw; P.pos.set(eye.x, 0, eye.z);
    } else {
      if (a.chill) return this.#toRoom();
      a.stage = 'escort'; this.#car();
      const k = clamp((t - a.D) / a.sec, 0, 1); let left = k * a.len, i = 1;
      while (i < a.path.length - 1 && left > flat(a.path[i], a.path[i - 1])) { left -= flat(a.path[i], a.path[i - 1]); i++; }
      const p0 = a.path[i - 1], p1 = a.path[i], d = flat(p0, p1) || 1; eye.copy(p0).lerp(p1, clamp(left / d, 0, 1)); const x = eye.x, z = eye.z;
      const head = Math.atan2(-(p1.x - p0.x), -(p1.z - p0.z)), stop = k >= 1;
      // 轉頭看旁邊正在錄你的人
      const o = this.#onlooker(x, z, head), w = a.rival && a.rivalSaid && a.t - a.spoke < 1.8 ? a.rival.pos : o; let want = head; if (w && !stop) want = head + clamp(wrap(Math.atan2(-(w.x - x), -(w.z - z)) - head), -0.75, 0.75) * 0.8;
      a.yaw += wrap(want - a.yaw) * (1 - Math.exp(-3.2 * dt)); yaw = a.yaw;
      const b = t * 8.5; eye.y = 1.5 + (stop ? 0 : Math.abs(Math.sin(b)) * 0.035 * calm); roll = stop ? 0 : Math.sin(b) * 0.018 * calm; pitch = -0.1 + (stop ? 0.02 : 0);
      this.#cuffs(true, 1, Math.sin(b) * 0.012);
      if (a.again) return this.#dragged(a, k, x, z, head, stop, dt);
      const fx = -Math.sin(head), fz = -Math.cos(head), rx = Math.cos(head), rz = -Math.sin(head);
      if (Math.floor(b / Math.PI) !== a.foot && !stop) { a.foot = Math.floor(b / Math.PI); s.audio.play('footstep', { at: { x, y: 0, z }, volume: 0.7 }); }
      by(a.u, x + fx * 1.35 + rx * 0.48, z + fz * 1.35 + rz * 0.48, head + Math.PI, stop ? 'idle' : 'walk'); by(a.mate, x + fx * 0.35 - rx * 0.8, z + fz * 0.35 - rz * 0.8, head + Math.PI, stop ? 'idle' : 'walk');
      this.fx.rivalTick(a, k);
      this.#cue('walk', a.D + 0.5, () => { this.#say(a.u, 'walk'); if (s.crowd.list.length > 2) { s.audio.play('applause', { volume: 0.6 }); s.audio.play('crowd_boo', { volume: 0.4 }); } });
      this.#cue('bye', a.D + a.sec * 0.8, () => { act(s.guard, 'salute', 'wave'); this.#other(s.guard, '警衛阿龍', L.guard.bye[0]); });
      P.pos.set(x, 0, z);
      if (t > a.D + a.sec + 1.6) this.#leave(a);
    }
    cam.position.copy(eye); cam.rotation.set(pitch, yaw, roll); P.yaw = yaw; P.pitch = pitch; this.#clearNear(eye);
    if (P.shakeT > 0) { cam.position.x += (Math.random() - 0.5) * P.shakeAmp; cam.position.y += (Math.random() - 0.5) * P.shakeAmp; }
    if (this.car?.parent) this.#blink();
  }
  // 貼到鏡頭前面的人先不畫：不然手銬會從他的頭穿過去。eye 給 null＝全部放回來
  #clearNear(eye) {
    for (const c of this.s?.crowd?.list ?? []) {
      const near = !!eye && c !== this.act?.rival && Math.hypot(c.pos.x - eye.x, c.pos.z - eye.z) < NEAR; if (near === !!c.tooNear) continue; c.tooNear = near; c.person.group.visible = !near;
    }
  }
  // 第二次：襄理不出來了，站在玻璃後面看你一眼，把百葉窗放下來
  #shutOut() {
    const s = this.s, b = s.boss; if (!this.Bail) return; this.fx.duck = false; s.bossWalker.path = []; s.bossBusy = false; s.bossWatch = 0; s.bossState = 'office';
    b.group.visible = true; b.group.position.set(-7, 0, 2.95); b.group.rotation.y = s.bossWalker.yaw = Math.PI; b.lookAt(s.camera.position); act(b, 'arms_crossed'); b.setExpression('bored');
    this.blinds ??= this.Bail.makeBlinds(s.scene);
  }
  // 倒著被拖出去：看著自己的櫃檯和襄理室越來越遠
  #dragged(a, k, x, z, head, stop, dt) {
    const s = this.s, P = this.P, cam = s.camera, b = a.t * 6.5, calm = P.calm?.() ? 0.3 : 1, fx = -Math.sin(head), fz = -Math.cos(head), rx = Math.cos(head), rz = -Math.sin(head), room = Math.atan2(-(-7 - x), -(2.4 - z)), T = a.t - a.D;
    // 先看襄理室的百葉窗放下來，再看著櫃檯
    const want = T < 3.1 ? room : Math.atan2(x, z - 1), first = a.back === undefined; a.back = first ? P.yaw : a.back + wrap(want - a.back) * (1 - Math.exp(-7 * dt));
    // 走遠了也看得清楚：鏡頭拉近襄理室，對到眼，再看百葉窗放下來
    const near = this.blinds ? smooth((T - 0.2) / 0.6) * (1 - smooth((T - 3.0) / 0.5)) : 0; cam.userData.fovOverride = near > 0 ? THREE.MathUtils.lerp(innerWidth < innerHeight ? 78 : 70, clamp(230 / Math.hypot(-7 - x, 2.4 - z), 20, 50), near) : undefined; if (near > 0) { cam.fov = cam.userData.fovOverride; cam.updateProjectionMatrix(); }
    if (Math.floor(b / Math.PI) !== a.foot && !stop) { a.foot = Math.floor(b / Math.PI); s.audio.play('footstep', { at: { x, y: 0, z }, volume: 0.7, rate: 0.85 }); }
    for (const [u, sd] of [[a.u, 1], [a.mate, -1]]) if (u) { u.g.x = THREE.MathUtils.damp(u.g.x, x + rx * 0.62 * sd - fx * 0.75, 9, dt); u.g.z = THREE.MathUtils.damp(u.g.z, z + rz * 0.62 * sd - fz * 0.75, 9, dt); u.g.y = THREE.MathUtils.damp(u.g.y, 0, 12, dt); u.p.group.rotation.y = head; this.#pose(u, stop ? 'idle' : 'walk'); }
    this.#cue('blind', a.D + 1.75, () => { s.audio.play('paper_slide', { volume: 0.9, rate: 0.7 }); act(s.boss, 'pull_cord', 'pick_up'); });
    if (this.blinds) this.blinds.userData.set((T - 1.9) / 0.9); if (T > 3) s.boss.group.visible = false;
    this.#cue('walk', a.D + 3.2, () => this.#say(a.u, 'againWalk'));
    this.#cue('bye', a.D + a.sec * 0.85, () => { act(s.guard, 'salute', 'wave'); });
    cam.position.set(x, 1.36 + (stop ? 0 : Math.abs(Math.sin(b)) * 0.045 * calm), z); cam.rotation.set(-0.06 + 0.1 * near, a.back, Math.sin(b) * 0.03 * calm); P.pos.set(x, 0, z); P.yaw = a.back; P.pitch = -0.06;
    if (T > a.sec + 1.4) this.#leave(a);
    if (this.car?.parent) this.#blink();
  }
  #leave(a) { this.#clearNear(null); a.stage = 'gone'; this.took = +(this.clock - this.catchAt).toFixed(1); this.total = +this.T.toFixed(1); this.#jail(a); }

  // 沿路的人：錄影、拍手、嗆你。回傳現在最值得看的那個人的位置
  #onlooker(x, z, head) {
    const a = this.act, s = this.s; let best = null, bd = 4.5;
    for (const c of s.crowd.list) {
      if (c.dead || !['waiting', 'visitor', 'entering'].includes(c.state)) continue;
      const d = Math.hypot(c.pos.x - x, c.pos.z - z), ang = Math.abs(wrap(Math.atan2(-(c.pos.x - x), -(c.pos.z - z)) - head));
      if (d < 8 && !c.sawArrest) { c.sawArrest = true; const n = a.saw = (a.saw ?? 0) + 1; c.person.lookAt(s.camera.position); if (!s.react.isFragileCust(c)) this.fx.watch(c, n, x, z); }
      if (d < bd && ang < 1.3) { bd = d; best = c; }
    }
    if (best && a.t > a.D + 1 && a.t - a.spoke > 1.9 && !best.jeered && !s.react.isFragileCust(best)) { best.jeered = true; a.spoke = a.t; a.line = ((a.line ?? Math.floor(Math.random() * 6)) + 1) % L.crowd.walk.length; this.#other(best.person, s.react.nameOf(best), L.crowd.walk[a.line], { speaker: best.voice, interrupt: true, tier: 'A' }); }
    return best?.pos ?? null;
  }
  #click(rate) { this.s.audio.play('s_metal_1', { volume: 0.9, rate: 1.5 * rate }); this.s.audio.play('o_click', { volume: 1, rate: 0.8 * rate }); }

  // 手銬：兩隻手收到畫面中間，手腕各一圈，中間一條鍊子
  #cuffs(on, k = 1, sway = 0) {
    const P = this.P; if (!P?.handL) return;
    if (on && !this.cuff) {
      const m = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.2, metalness: 0.9, emissive: 0x30343a }), ring = new THREE.TorusGeometry(0.052, 0.009, 8, 20);
      this.cuff = [0, 1].map(() => { const g = new THREE.Group(); for (const z of [-0.008, 0.012]) { const r = new THREE.Mesh(ring, m); r.position.z = z; g.add(r); } const lock = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.03), m); lock.position.y = 0.055; g.add(lock); return g; });
      this.chain = new THREE.Group(); for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 6, 12), m); r.position.x = (i - 1.5) * 0.018; r.rotation.x = i % 2 ? Math.PI / 2 : 0; this.chain.add(r); }
    }
    if (!this.cuff) return;
    if (!on) { for (const c of this.cuff) c.parent?.remove(c); this.chain.parent?.remove(this.chain); return; }
    if (!this.cuff[0].parent) { P.handL.add(this.cuff[0]); P.handR.add(this.cuff[1]); P.hands.add(this.chain); }
    const y = THREE.MathUtils.lerp(-0.55, -0.2, k) + sway;
    for (const [h, sd] of [[P.handL, -1], [P.handR, 1]]) { h.position.set(sd * THREE.MathUtils.lerp(0.2, 0.082, k), y, -0.44); h.rotation.set(0.38, sd * 0.16, sd * -0.5); }
    this.chain.position.set(0, y + 0.012, -0.44);
    const now = this.act ?? this.jailed, locked = now?.cues.has('c1'); for (const c of this.cuff) c.visible = !!locked; this.chain.visible = !!now?.cues.has('c2') || (!!locked && k >= 1 && now.stage === 'escort');
  }

  // 門口的警車（只在帶走的時候出現）
  #car() {
    if (this.car?.parent) return;
    if (!this.car) {
      const g = this.car = new THREE.Group(), M = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.2, emissive: e });
      const add = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
      const white = M(0xf4f6f8), blue = M(0x1c4fa3), dark = M(0x1b2027), tyre = M(0x15171a);
      add(4.3, 0.62, 1.75, 0, 0.62, 0, white); add(2.3, 0.56, 1.55, -0.15, 1.2, 0, dark); add(2.1, 0.06, 1.5, -0.15, 1.5, 0, white); add(4.34, 0.16, 1.78, 0, 0.62, 0, blue);
      for (const x of [-1.35, 1.35]) for (const z of [-0.85, 0.85]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.2, 18), tyre); w.rotation.x = Math.PI / 2; w.position.set(x, 0.33, z); g.add(w); }
      this.lamps = [[0xff2222, -0.45], [0x2a5cff, 0.45]].map(([c, x]) => { const m = new THREE.MeshBasicMaterial({ color: c }); add(0.62, 0.16, 0.34, x - 0.15, 1.62, 0, m);
        const cv = document.createElement('canvas'); cv.width = cv.height = 64; const q = cv.getContext('2d'), r = q.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.25, '#' + c.toString(16).padStart(6, '0')); r.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = r; q.fillRect(0, 0, 64, 64);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.setScalar(2.6); sp.position.set(x - 0.15, 1.65, 0.3); g.add(sp); return { m, sp, c }; });
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const q = cv.getContext('2d'); q.fillStyle = '#f4f6f8'; q.fillRect(0, 0, 256, 64); q.fillStyle = '#1c4fa3'; q.font = '900 46px "Noto Sans TC","PingFang TC",sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('警　察', 128, 34);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.26), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cv) })); sign.position.set(0, 0.84, 0.885); g.add(sign);
      g.position.set(0.5, 0, -19);
    }
    this.s.scene.add(this.car); this.s.audio.play('police_siren_far', { at: { x: 0, y: 2, z: -18 }, volume: 0.9 });
  }
  #blink() { const on = Math.floor(this.clock * 5) % 2; this.lamps.forEach((l, i) => { const lit = on === i; l.sp.visible = lit; l.m.color.setHex(lit ? l.c : 0x331a22); }); }

  // ---------- 「襄理今天請假」：關進會議室（襄理室）坐一下再放出來 ----------
  #toRoom() {
    const a = this.act, s = this.s, P = this.P;
    this.took = +(this.clock - this.catchAt).toFixed(1); this.total = +this.T.toFixed(1);
    const [u, m] = [a.u, a.mate];
    this.#clearNear(null); this.act = null; this.locked = { t: 0, u, out: false };
    this.#cuffs(false); document.body.classList.remove('cuffed');
    P.pos.set(-6.6, 0, 3.1); P.yaw = 0; P.pitch = -0.05; P.enabled = true; P.pace = 0.6; this.W?.confiscate(25);
    if (this.W) this.W.after.keeper = '警察先生';
    u.g.set(-6.2, 0, 1.55); u.p.group.rotation.y = 0; act(u.p, 'hands_hips', 'arms_crossed'); this.#say(u, 'room', 0);
    if (m) this.#set(m, 'leave');
    for (const q of this.units) if (q !== u && q !== m) this.#set(q, 'leave');
    this.#set(u, 'post'); u.hold = true;
    s.ledger.log('police_room', '襄理今天請假，員警請你在會議室坐一下，冷靜冷靜');
    this.#flash(0x000000, 0.7); s.audio.play('door_slide', { volume: 1 });
    this.on = false; this.pol.holding = true;
  }
  #roomTick(dt) {
    const r = this.locked, P = this.P, s = this.s; r.t += dt;
    if (s.phase === 'closing') s.closingT = Math.max(s.closingT ?? 0, 1); // 關在裡面的時候打烊：放出來再軋帳
    for (const u of [...this.units]) if (u !== r.u || r.out) this.#step(u, dt);
    if (!r.out) {
      P.pos.x = clamp(P.pos.x, -8.3, -5.6); P.pos.z = clamp(P.pos.z, 2.75, 3.2);
      if (r.t < 8) return;
      r.out = true; this.#say(r.u, 'room', 1); P.pos.set(-4.7, 0, 1.6); P.yaw = -Math.PI / 2; s.audio.play('door_slide', { volume: 1 }); this.#set(r.u, 'leave');
      s.ledger.log('police_room_out', '員警把你放出來，要你回櫃檯上班');
      P.pace = 1; this.grace = this.clock + 25; this.#unscare(); s.nextArrival = 3; this.pol.level = 1; this.pol.strikesSeen = this.pol.strikes;
    }
    if (!this.units.length || r.t > 24) { for (const u of [...this.units]) this.#gone(u); this.locked = null; this.#close(); }
  }

  // ---------- 畫面上的小東西 ----------
  #dom() {
    document.getElementById('chaseUi')?.remove(); document.querySelector('.chaseSlit')?.remove();
    const el = document.createElement('div'); el.id = 'chaseUi';
    el.innerHTML = `<style>
#chaseUi .fl{position:absolute;inset:0;pointer-events:none;opacity:0;background:#fff}
.chaseSlit{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,#07090b 0 23%,rgba(7,9,11,.6) 25%,transparent 29% 73%,rgba(7,9,11,.6) 77%,#07090b 79%);transition:opacity .35s}
#chaseUi button{position:absolute;left:50%;bottom:calc(30% + env(safe-area-inset-bottom));transform:translateX(-50%);min-width:132px;height:58px;border:3px solid #fff;border-radius:29px;background:#174f8f;color:#fff;font:800 21px/1 inherit;letter-spacing:.1em;pointer-events:auto;box-shadow:0 5px 0 #0c2d55;touch-action:manipulation}
body:not(.touch) #chaseUi button{bottom:22px;height:46px;min-width:120px;font-size:18px} /* 電腦：靠下緣，準星下面要看得到人 */
#chaseUi button:active{transform:translate(-50%,4px);box-shadow:0 1px 0 #0c2d55}
.chaseSlit.low{background:linear-gradient(180deg,#0b0d0e 0 17%,rgba(11,13,14,.55) 19%,transparent 24%)}
.chaseSlit.hidden,#chaseUi .hidden{display:none;opacity:0}
body.chased #consoleDeck .deck-keys,body.chased #wpGuard,body.chased #wpSwitch,body.chased #keys{visibility:hidden!important}body.chased #consoleDeck .deck-keys *{visibility:hidden!important}
body.hiding #consoleDeck,body.hiding #consoleDeck *,body.hiding #wpGuard,body.hiding #wpSwitch{visibility:hidden!important}
body.cuffed #touch,body.cuffed #consoleDeck,body.cuffed #goal,body.cuffed #wpGuard,body.cuffed #wpSwitch,body.cuffed #wpCross,body.cuffed #keys{visibility:hidden!important}body.cuffed #consoleDeck *{visibility:hidden!important}</style><div class="fl"></div><button type="button" class="hidden">舉手</button>`;
    el.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:4';
    (document.getElementById('hud') ?? document.body).append(el);
    this.btn = el.querySelector('button'); this.fl = el.querySelector('.fl'); this.sl = document.createElement('div'); this.sl.className = 'chaseSlit hidden'; (document.getElementById('hud') ?? document.body).prepend(this.sl);
    if (!this.P?.isTouch) this.btn.textContent = '舉手 [H]';
    this.btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); this.surrender(); });
    if (this.key) removeEventListener('keydown', this.key);
    addEventListener('keydown', this.key = (e) => { if (e.key.toLowerCase() === 'h' && !e.repeat && !this.btn.classList.contains('hidden') && !this.hadGun && !this.armed) this.surrender(); }); // 手上有武器：這一下是收起來（weapons.js），空手再按才是舉手
  }
  // 第一次被帶走：保釋過場（bail.js）；第二次：結局
  #jail(a) {
    const s = this.s;
    if (this.arrests > 1) return s.endNow('arrested');
    if (this.bail) { a.stage = 'bail'; this.bail.start(a.u, a.rival); } else if (a.t > a.D + a.sec + 8) s.endNow('arrested'); else a.stage = 'escort'; // 還在下載：在警車旁邊等一下，等太久（斷線）就照舊進結局
  }
  // 標題畫面就先抓好了（shift.js 的 warm），這裡再要一次；斷線會自己一直重試。真的被抓才搭場景
  preload() { return this.bailing ??= grab(() => import('./bail.js')).then((m) => { this.Bail = m; }); }
  #loadBail() { const go = () => { if (this.Bail && !this.pol.gone) this.bail ??= new this.Bail.Bail(this); }; go(); if (!this.bail) this.preload().then(go); }
  cuffs(on, k, sway) { this.#cuffs(on, k, sway); }
  flash(color, op) { this.#flash(color, op); }
  #slit(on, low = false) { this.sl?.classList.toggle('hidden', !on); this.sl?.classList.toggle('low', low); } // low：桌子底下，上面一條桌面
  #flash(color = 0xffffff, op = 0.85) { this.fl.style.background = '#' + color.toString(16).padStart(6, '0'); this.fl.animate([{ opacity: op }, { opacity: 0 }], { duration: color ? 420 : 900, easing: 'ease-out' }); }
  goal() {
    if (this.act || this.locked) return null;
    if (this.hidden) return { goal: this.on ? '別出聲' : '外面好像安靜了', icon: '🤫', kind: 'alert', onTap: null };
    if (!this.on) return null;
    if (this.units.every((u) => ['leave', 'post'].includes(u.st))) return { goal: '門口還留了一位員警', icon: '🚓', kind: 'alert', onTap: null };
    if (!this.inside) return { goal: '警笛停在門口了，跑或躲', icon: '🚨', kind: 'alert', onTap: null };
    return { goal: this.units.some((u) => u.st === 'aim') ? (this.armed ? '員警要你把東西放下' : '員警要你不要動') : '員警衝著你來了', icon: '🚨', kind: 'alert', onTap: null };
  }
}
// 飄在躲藏點上面的小牌子
function sign(text) {
  const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
  x.fillStyle = '#174f8f'; x.beginPath(); x.arc(48, 48, 42, 0, 7); x.fill(); x.lineWidth = 6; x.strokeStyle = '#fff'; x.stroke();
  x.fillStyle = '#fff'; x.font = '900 48px "Noto Sans TC","PingFang TC",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 48, 51);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false });
}
const ORDER = ['leave', 'post', 'come', 'search', 'down', 'close', 'chase', 'aim', 'rush', 'pin', 'escort'];
const v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
function pol_log(s, coop, shot, how = '') { // coop：真的舉手或站著等；how：怎麼被抓到的（#how）
  const room = !!s.bossAway, kind = room ? 'police_catch' : 'police_arrest';
  if (shot) return s.ledger.log(kind, room ? '你被員警開槍打中，拖去會議室' : '你被員警開槍打中，倒地後上銬，架出大廳，回派出所做筆錄');
  if (coop) return s.ledger.log(kind, room ? '你配合員警，被帶去會議室' : '你配合員警，上銬後走出大廳，回派出所做筆錄');
  s.ledger.log(kind, how + (room ? '被員警壓制，拖去會議室' : '被員警壓制上銬，架出大廳，回派出所做筆錄'));
}
