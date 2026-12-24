// 奧客的怒氣：只升不降，四級，用身體演。畫面上沒有血條，看他人在哪、在做什麼就知道。
//   1 嘴（敲桌、看錶、錄影）→ 2 拍桌、掃桌面、往你這邊摔 → 3 闖（衝側門、翻櫃檯、躺地上、叫人圍）→ 4 動手（推、揪領帶、打、丟、砸螢幕）
// 你在幫他辦事的時候先忍著，不辦就繼續往上。要他走只有：真的打倒、阿龍架走、警察、襄理送贈品（他贏）、你夠狠把他嚇跑。
// 參考：RDR2 的對峙一步一步升級；GTA 路人被打會還手、打了就跑；Left 4 Dead 的總管（同時衝進來的人數有上限、打到你之後留空檔）。
// 弱勢（長輩、移工、被騙的人）不會進來這裡，走原本的反應。
import * as THREE from 'three';
import { Acts, beside, INSIDE, way } from './rage-acts.js';
import { RAGE, STAFF_SAY } from './rage-lines.js';
import { faceTo } from './stage.js';

const V = (x, z) => new THREE.Vector3(x, 0, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (L) => L[Math.floor(Math.random() * L.length)];
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const MAX_IN = 3;       // 櫃檯裡同時最多幾位，其他的在外面叫囂
const MERCY = 4.5;      // 打到你一次之後，全部的人至少隔幾秒才會再打到
const STUN = 1.2;       // 一次最多站不穩幾秒
const FED_UP = [26, 38]; // 闖進來鬧幾秒沒人處理，阿龍或襄理就會出面
const TOO_LONG = 65;    // 再怎樣也不會鬧超過這麼久
const DOOR = V(0.4, -12.3), GUARD_HOME = V(3.3, -12.7);
// 個性。bomb 一上來就爆、sly 陰的、victim 裝可憐、leader 吆喝大家、flop 賴著躺、runner 打了就跑
const CALM = new Set(['sneak', 'won', 'scared', 'beaten', 'victim']); // 不是用罵的
const TYPES = ['bomb', 'sly', 'victim', 'leader', 'flop', 'runner'];
const BY_ARCH = { // 每種人比較像哪一種（數字是份量）
  uncle: [5, 0, 1, 2, 2, 1], auntie: [2, 1, 3, 3, 2, 0], student: [2, 3, 1, 1, 0, 4], office: [2, 4, 1, 1, 0, 1],
  rich: [3, 2, 1, 2, 1, 0], delivery: [3, 0, 0, 1, 1, 5], accountant: [2, 4, 1, 2, 0, 0], rusher: [3, 0, 0, 0, 1, 4],
};
const draw = (w) => { let r = Math.random() * w.reduce((a, b) => a + b, 0); return TYPES[w.findIndex((x) => (r -= x) < 0)] ?? 'bomb'; };

export class Rage {
  constructor(react) {
    this.r = react; this.s = react.s;
    this.list = []; this.later = []; this.cd = 0; this.time = 0; this.back = 0; this.gate = [];
    this.stats = { held: 0, hits: 0, top: {}, end: {} }; // 測試看的
    this.off = /[?&]rage=off/.test(location.search); // 測別的東西時關掉
    this.only = null; // 測試、拍片用：指定個性
  }
  clear() { for (const r of this.list) { r.acts.stop(); r.c.rage = null; } this.list.length = 0; this.later.length = 0; this.#fixScreen(); }

  // ---------- 誰會被惹毛 ----------
  can(c) {
    const e = c?.event;
    return !this.off && !!e && !c.dead && !c.staff && !c.abOwner && !c.kin && !e.protected && c.voice !== 'grandma' && c !== this.s.rusher && !this.r.isFragileCust(c) && !/leaving/.test(c.state) && this.s.crowd.list.includes(c);
  }
  #name(c) { return this.r.nameOf(c); }
  #start(c, lvl = 1) {
    const type = this.only ?? draw(BY_ARCH[c.event.arch] ?? BY_ARCH.uncle);
    const r = c.rage = { c, p: c.person, type, lvl: 0, did: 0, next: 1.2, t: 0, warT: 0, hits: 0, downs: 0, landed: 0, acts: new Acts(this.s), mode: 'stew', limit: rnd(...FED_UP) };
    this.list.push(r); this.#to(r, lvl);
    return r;
  }
  #to(r, lvl) {
    if (lvl <= r.lvl) return;
    r.lvl = Math.min(4, lvl); r.did = 0; r.next = Math.min(r.next, 0.6); r.p.setExpression(r.lvl > 1 ? 'furious' : 'angry');
    if (r.lvl === 3) this.s.ledger.log('rage_3', `${this.#name(r.c)} 越過了紅龍，決定親自進櫃檯處理`, { who: this.#name(r.c), type: r.type });
  }

  // 惹到他（被唸、被退件、被晾著、開場就被兇）
  add(c, n = 1) {
    if (!this.can(c)) return false;
    if (!c.rage) { this.#start(c, n > 1 ? 2 : 1).next = 3.2; return true; }
    c.rage.next = Math.min(c.rage.next, 0.8); if (n > 1 || Math.random() < 0.5) this.#to(c.rage, c.rage.lvl + 1);
    return true;
  }
  // 被你丟到、蓋到。回傳 true 表示這裡接手，不用再走原本的反應表
  hit(c, { hard = false } = {}) {
    if (!this.can(c)) return false;
    let r = c.rage; const first = !r;
    r ??= this.#start(c, hard ? 2 : 1); r.hits++;
    if (r.mode === 'exit') return true;
    if (r.loot) this.#dropLoot(r);
    if (first && !hard) { r.next = 3.4; return false; } // 第一下先照每種人自己的反應，然後開始算帳
    // 夠狠才嚇得跑：連打好幾下
    if (r.hits >= 4 && Math.random() < (r.type === 'bomb' ? 0.08 : 0.2) + (r.hits - 4) * 0.05) { this.#exit(r, 'scared'); return true; }
    this.#to(r, r.lvl + (hard ? 2 : 1)); r.next = r.mode === 'stew' ? 1.1 : Math.min(r.next, 0.7);
    if (Math.random() < 0.6) this.r.later(0.6, () => { if (c.rage === r) this.#yell(r, 'up', { spice: Math.min(3, 1 + r.hits), hit: true }); });
    return true;
  }
  // 對手戲談崩（outcome 開頭 war_）：馬上動手
  war(c, name) { if (!c.rage && !this.can(c)) return void this.s.crowd.leave(c, { angry: true }); if (name) c.label ??= name; const r = c.rage ?? this.#start(c, 3); this.#to(r, 3); this.#loose(r); r.next = 0.3; }
  // 撂話走人（outcome 開頭 back_、被趕出去不甘心的）：過幾分鐘帶人回來，快打烊了就改成在門口等
  promise(c, name = this.#name(c)) {
    const keep = { arch: c.event?.arch ?? 'uncle', look: c.event?.look, who: name };
    if (this.back < 2 && this.s.minutes < 15 * 60 + 18) { this.back++; this.s.ledger.later(rnd(4, 7), () => this.#return(keep), 'rage_back'); } else this.gate.push(name);
  }

  // ---------- 每格 ----------
  tick(dt) {
    const s = this.s; if (dt <= 0) return;
    this.time += dt; this.cd -= dt;
    if (s.player.stunT > 0) this.stats.held += dt;
    if (this.crack && (this.crack.t -= dt) <= 0) this.#fixScreen();
    if (s.phase === 'audit' && this.gate.length) this.#atGate();
    if (!this.list.length) return;
    for (const r of [...this.list]) { try { this.#one(r, dt); } catch (e) { console.error(e); this.#drop(r); if (s.crowd.list.includes(r.c)) s.crowd.leave(r.c, { angry: true }); } }
  }
  get busy() { return this.list.some((r) => r.lvl >= 2 && r.mode !== 'exit'); }
  // 上面那條提示和手機的自動轉頭：有人在追你的時候，看的是他，不是叫號鈕
  goal() {
    const s = this.s, r = this.list.filter((o) => o.lvl >= 3 && o.mode !== 'exit' && o.c.state === 'visitor').sort((a, b) => flat(a.c.pos, s.player.pos) - flat(b.c.pos, s.player.pos))[0]; if (!r) return null;
    return { goal: r.mode !== 'war' ? '他越鬧越大了' : r.type === 'sly' ? '他溜進來了，丟他或躲開' : r.climb ? '他要翻過來了！' : '他衝進來了！丟他，或是快跑', icon: '😡', kind: 'alert', mark: null, tgt: { pos: s.player.pos, look: this.#look(r) } };
  }
  #look(r) { const v = r.p.getHeadPosition(this.eye ??= new THREE.Vector3()); if (r.jump) v.y = Math.min(v.y, 1.6); return v; } // 從頭上跳過來的時候不要跟著仰頭看天花板
  get inside() { return this.list.filter((r) => r.in).length; }

  #one(r, dt) {
    const { c, p } = r, s = this.s, m = this.r.mayhem;
    if (c.dead || !s.crowd.list.includes(c) || /leaving/.test(c.state)) return this.#drop(r, c.dead ? 'dead' : null);
    r.t += dt; if (r.lvl >= 3) r.warT += dt;
    if (r.loot) { p.getHandPosition(r.loot.mesh.position, 1); r.loot.mesh.position.y += 0.06; }
    if (r.mode === 'exit') return this.#leaving(r, dt);
    if (m.bodies?.busy?.(p)) { // 被打到踉蹌、倒下：爬起來再說
      if (m.bodies.isDown(p) && !r.down) { r.down = true; r.downs++; r.acts.stop(); c.path = []; r.jump = null; if (p.group.position.y > 0) p.group.position.y = 0; r.swing = null; }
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
    if (s.sceneplay?.on || s.police?.holding) return; // 有人在跟你講話、警察在問你：先在旁邊瞪
    const q = m.catches?.acts?.find((x) => x.c === c); // 正在接、丟回來：那一段演完再說
    if (q) { if (r.lvl >= 3) m.catches.cut(c); else { r.next = Math.max(r.next, 0.8); return; } }
    if (r.jump) return this.#jump(r, dt);
    if (r.swing) return this.#swing(r, dt);
    if (r.mode === 'war') return this.#fight(r, dt);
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
    if (Math.abs(c.pos.z - spot.z) > 0.5 || Math.abs(c.pos.x) > 1.5) { // 人不在櫃檯前：插隊過去
      if (r.going) { r.acts.barge(c); if (r.t - r.going > 12) { r.going = 0; this.#to(r, 3); } r.next = 0; return; }
      const taken = s.svc && s.svc.customer !== c, side = this.list.some((o) => o !== r && o.side === 1) ? -1 : 1;
      this.#loose(r); r.side = taken ? side : 0; r.going = r.t;
      c.speed = Math.max(1.3, c.speed);
      c.goTo(way(s, c.pos, V(taken ? side * 0.95 : spot.x, spot.z)), () => { r.going = 0; c.face(0); p.setAction('angry_point'); r.next = 0.3; }, { run: true });
      this.#yell(r, 'stew', { spice: 1 });
      return;
    }
    if (r.type === 'sly' && r.did === 0) return this.#steal(r);
    const act = r.did === 0 ? pick(['slam', 'sweep']) : pick(['sweep', 'throw_at_you', 'spit_word', 'slam']);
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

  // ---------- 3 闖 ----------
  // 不再是「在排隊、在窗口」的人：號碼和座位都放掉，誰都丟得到他
  #loose(r) {
    const { c } = r, s = this.s;
    if (s.svc?.customer === c) this.r.k.endService({ angry: true, stay: true });
    if (r.c.informing) { c.informing = false; if (this.r.informer?.c === c) this.r.informer = null; }
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.path = []; c.onArrive = null; c.state = 'visitor'; c.label ||= this.#name(c); c.filming = false;
    s.refreshTargets();
  }
  #storm(r) {
    const { c, p } = r, s = this.s, A = r.acts;
    if (c.state !== 'visitor') this.#loose(r);
    if (r.type === 'victim' && !r.wept) { r.wept = true; p.setExpression('crying'); this.#yell(r, 'victim'); A.start(c, p, 'lie_down'); r.next = 5; if (Math.random() < 0.6) this.r.later(1.5, () => this.#boss('客人躺在地上')); return; }
    if (r.type === 'flop' && !r.wept) { r.wept = true; this.#yell(r, 'flop'); A.start(c, p, 'lie_down'); r.next = rnd(8, 12); return; }
    if (r.type === 'leader' && !r.wept) { r.wept = true; this.#yell(r, 'crowd'); A.start(c, p, 'call_crowd'); r.next = 3.4; this.r.later(3, () => this.#mob(r)); return; }
    if (r.type === 'sly' && !r.wept) { r.wept = true; if (Math.random() < 0.5 && this.#boss('客人告狀', '不好意思，他是新人，我會處理……')) { p.setExpression('smug'); p.setAction('film'); r.next = 7; return; } }
    // 櫃檯裡已經有三個人了：在外面叫囂，等位子
    if (this.inside >= MAX_IN && c.pos.z < INSIDE && s.player.pos.z > INSIDE) { A.start(c, p, pick(['throw_at_you', 'slam', 'spit_word'])); this.#yell(r, 'desk', { spice: 2 }); r.next = rnd(2.5, 4); return; }
    if (s.isTouch) s.player.guide(3); r.mode = 'war'; r.in = true; r.chaseT = 0; r.next = 0; r.lost = 0; r.said = 0;
    c.keep ??= c.speed; c.speed = r.type === 'sly' ? 1.15 : 1.32; // 跑起來約 2.5～2.9，比你快走一點點
    // 正對著你、櫃檯前沒東西擋：直接翻過去
    const P = s.player.pos, near = Math.abs(c.pos.x) < 0.5 && c.pos.z > -1.6 && c.pos.z < 0 && Math.abs(P.x) < 1.2 && P.z > INSIDE;
    if (near && (r.vault ?? (r.type !== 'sly' && Math.random() < 0.55))) { this.#yell(r, 'vault'); A.start(c, p, 'climb'); r.climb = true; return; }
    A.stop(); if (p.barrier) { p._wall = p.barrier; p.barrier = null; }
    this.#yell(r, r.type === 'sly' ? 'sneak' : 'storm');
  }
  // 一起進來：旁邊本來就不爽的人
  #mob(r) {
    if (!r.c.rage || r.mode === 'exit') return;
    const near = this.s.crowd.list.filter((o) => o !== r.c && !o.rage && o.state === 'waiting' && this.can(o)).sort((a, b) => a.pos.distanceTo(r.c.pos) - b.pos.distanceTo(r.c.pos)).slice(0, 2);
    r.acts.pals = r.acts.pals.filter((o) => !near.includes(o));
    near.forEach((o, i) => this.r.later(i * 0.9, () => { if (o.rage || !this.can(o)) return; const n = this.#start(o, 3); n.type = 'bomb'; n.vault = false; n.next = 0.4; n.follower = true; }));
  }
  // 從櫃檯上跳進來
  #jump(r, dt) {
    const { c, p } = r, j = r.jump, g = p.group.position; j.t += dt;
    const k = Math.min(1, j.t / 0.5); g.z = j.z + (1.12 - j.z) * k; g.y = Math.max(0, j.y * (1 - k * k) + 0.25 * Math.sin(k * Math.PI));
    if (k < 1) return;
    r.jump = null; g.y = 0; r.acts.cur = null; p.setAction('idle'); r.chaseT = 0;
    this.r.mayhem.sound?.one?.('跳進櫃檯', 'thud_body', g, { volume: 1, force: true }); this.s.player.shake?.(0.25, 0.04);
    const P = this.s.player; if (flat(P.pos, c.pos) < 1.1) P.knock?.({ x: 0, z: 1 }, 5.5, 0.4);
    this.#yell(r, 'face');
  }

  // ---------- 4 追、動手 ----------
  #fight(r, dt) {
    const { c, p } = r, s = this.s, P = s.player.pos, d = flat(c.pos, P);
    if (r.climb) { // 蹲在櫃檯上瞪你一下，再跳進來
      if (r.acts.cur?.set && r.acts.cur.t > 1.5) { r.climb = false; p.setAction('rage_vault'); r.jump = { t: 0, z: c.pos.z, y: p.group.position.y }; }
      return;
    }
    if (r.warT > TOO_LONG) return this.#exit(r, 'tired');
    if (r.warT > r.limit) return this.#ending(r);
    r.next -= dt; r.chaseT -= dt; r.hush = (r.hush ?? 0) - dt;
    if (d > 1.2) {
      r.close = 0; if (c.path.length) { r.acts.barge(c); r.p.setExpression('furious'); }
      if (r.chaseT <= 0) {
        // 追不到：先換一條路，再不行就在原地丟東西，最後放棄
        const moved = flat(c.pos, r.was ?? c.pos); r.was = c.pos.clone(); r.chaseT = 0.45;
        r.lost = moved < 0.12 ? r.lost + 1 : Math.max(0, r.lost - 0.5);
        const goal = beside(s, c.pos, 0.95);
        if (r.lost > 3 && r.lost < 5) goal.set(P.x + rnd(-0.8, 0.8), 0, P.z + rnd(-0.6, 0.6));
        if (r.lost > 12) return this.#ending(r);
        if (r.lost >= 5 && d < 6 && r.next <= 0) { r.next = 2.6; r.swing = { kind: 'throw', t: 0 }; c.path = []; return; }
        if (!c.path.length || flat(goal, r.goal ?? P) > 0.35) { r.goal = goal; const v = c.v; c.goTo(way(s, c.pos, goal), () => { c.face(Math.atan2(P.x - c.pos.x, P.z - c.pos.z)); }, { run: r.type !== 'sly' || d > 4 }); c.v = v; }
        if (d > 2 && s.player.moving && r.hush <= 0) { r.hush = rnd(5, 8); this.#yell(r, 'chase', { spice: 2 }); }
      }
      if (d < 4.5 && d > 2 && r.next <= 0 && Math.random() < dt * 0.25 && (P.z > INSIDE) === (c.pos.z > INSIDE)) { c.path = []; r.swing = { kind: 'throw', t: 0 }; r.next = 3; } // 邊追邊丟
      return;
    }
    // 貼到你面前。太近看不到臉：讓開一點
    if (d < 0.7 && !r.sidestep) { r.sidestep = 1.2; c.goTo([beside(s, c.pos, 0.95)], null); }
    if (r.sidestep > 0) { r.sidestep -= dt; if (c.path.length && r.sidestep > 0) return; r.sidestep = 0; }
    if (c.path.length) c.path = [];
    if (d < 0.94 && d > 0.05) { const k = Math.min(dt * 0.9, 0.95 - d) / d, x = c.pos.x + (c.pos.x - P.x) * k, z = c.pos.z + (c.pos.z - P.z) * k; if (c.pos.z < INSIDE || (z > 0.95 && z < 4.1)) { c.pos.x = x; c.pos.z = z; } } // 退半步
    c.face(Math.atan2(P.x - c.pos.x, P.z - c.pos.z)); r.lost = 0;
    if (!r.close) { r.close = this.time; if (s.isTouch && !s.player.moving) s.player.guide(1.6); this.#to(r, 4); if (r.next < 0.9) r.next = r.landed ? 0.7 : 1.5; p.setAction(pick(['angry_point', 'scold', 'angry_point'])); if (r.hush <= 0) { r.hush = 3; this.#yell(r, 'face', { spice: r.landed ? 2 : 0 }); } }
    if (r.next > 0 || this.cd > 0 || this.list.some((o) => o !== r && o.swing)) return; // 一次一個人動手
    const mon = s.branch.anchors.monitor?.mesh?.getWorldPosition(new THREE.Vector3());
    const kind = !this.crack && mon && r.landed && flat(mon, c.pos) < 1.5 && Math.random() < 0.6 ? 'screen' : pick(r.type === 'sly' ? ['shove', 'shove', 'strike'] : ['shove', 'grab', 'strike', 'shove', 'grab']);
    r.swing = { kind: this.force ?? kind, t: 0 }; r.next = rnd(2.4, 3.6);
  }
  // 一下：先舉手（看得到、躲得掉），再打到
  #swing(r, dt) {
    const w = r.swing, { c, p } = r, s = this.s, P = s.player, first = w.t === 0; w.t += dt;
    if (first) {
      if (w.kind === 'grab') r.acts.start(c, p, 'grab_tie'); else if (w.kind === 'throw') r.acts.start(c, p, 'throw_at_you', { kind: pick(['umbrella', 'passbook', 'coinbag', 'ticket']) });
      else p.setAction(w.kind === 'shove' ? 'rage_shove' : 'rage_strike');
      if (w.kind === 'screen') { const m = s.branch.anchors.monitor.mesh.getWorldPosition(new THREE.Vector3()); c.face(Math.atan2(m.x - c.pos.x, m.z - c.pos.z)); this.#yell(r, 'screen'); }
    }
    const at = w.kind === 'grab' ? 0.2 : w.kind === 'shove' ? 0.3 : 0.44;
    if (!w.done && w.t >= at) {
      w.done = true;
      if (w.kind === 'screen') this.#smash(r); else if (w.kind !== 'throw') this.#land(r, w.kind);
    }
    if (w.t < (w.kind === 'grab' ? 1.5 : w.kind === 'throw' ? 1.3 : 1.05)) return;
    r.swing = null; if (/^rage_/.test(p.action ?? '')) p.setAction('angry_point');
    if (r.type === 'runner' && r.landed) { this.#yell(r, 'run'); this.#exit(r, 'hitrun', true); } // 打了就跑
  }
  #land(r, kind) {
    const s = this.s, P = s.player, { c } = r, dx = P.pos.x - c.pos.x, dz = P.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1, snd = this.r.mayhem.sound;
    if (d > 1.4 || this.cd > 0) { snd?.one?.('揮空', 'whoosh_heavy', c.pos, { volume: 0.7 }); r.next = Math.min(r.next, 1); return; } // 躲掉了
    this.cd = MERCY; r.landed++; this.stats.hits++;
    const back = kind === 'grab' ? -0.9 : kind === 'shove' ? 5 : 2.8, stun = kind === 'grab' ? 1.1 : kind === 'shove' ? 0.7 : 0.6;
    P.knock?.({ x: dx / d, z: dz / d }, back, Math.min(STUN, stun));
    P.shake?.(0.35, kind === 'grab' ? 0.03 : 0.07);
    snd?.one?.('打到你', kind === 'shove' ? 'thud_body' : 'hit_soft', s.camera.position, { volume: 1, force: true });
    if (s.held && kind !== 'grab') { this.r.k.drop?.(); snd?.one?.('手上的東西掉了', 'clatter_small', P.pos, { volume: 0.8 }); }
    s.combo = 0;
    const what = { shove: '推了你一把', grab: '揪住你的領帶', strike: '往你頭上招呼了一下' }[kind];
    s.ledger.log('rage_hit', `${this.#name(c)} ${what}`, { who: this.#name(c), how: kind });
    s.witness('yelled', c.pos, { radius: 9, except: c });
    if (Math.random() < 0.7) this.#yell(r, 'hit', { spice: Math.random() < 0.4 ? 3 : 0 });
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
    if (Math.random() < 0.3 && this.#boss('客人衝進櫃檯了', pick(STAFF_SAY.boss))) { r.limit += 60; r.gift = true; return this.r.later(4.5, () => { if (r.c.rage === r && r.mode !== 'exit') this.#exit(r, 'won'); }); }
    if (!busy) return this.#guard(r);
    if (r.limit > 70) return this.#exit(r, 'tired');
    r.limit += 6;
  }
  #boss(why, line) { return this.r.bossComes(why, line); }
  // 阿龍跑進來把人架出去
  #guard(r) {
    const s = this.s, g = s.guard, st = this.r.stage; r.limit += 25; this.r.guardBusy = true;
    const done = () => st.move(g, way(s, g.group.position, GUARD_HOME), 1.4, () => { g.setAction('arms_crossed'); g.group.rotation.y = -0.4; this.r.guardBusy = false; }, 'arms_crossed');
    let n = 0;
    const chase = () => {
      if (!this.list.includes(r) || r.mode === 'exit') return done();
      const at = g.group.position;
      if (flat(at, r.c.pos) < 1.3) {
        faceTo(g, r.c.pos); g.setAction('talk'); this.r.say(g, '警衛阿龍', pick(STAFF_SAY.guard));
        this.r.later(0.9, () => { this.#exit(r, 'guard'); }); 
        const walk = () => { if (!this.s.crowd.list.includes(r.c) || r.c.pos.z < -11 || n++ > 40) return done(); st.move(g, way(s, at, V(r.c.pos.x + 0.35, r.c.pos.z + 0.75)), 2.2, null, 'talk'); this.r.later(0.6, walk); };
        return this.r.later(1.6, walk);
      }
      if (n++ > 40) return done();
      st.move(g, way(s, at, r.c.pos), 3, null, 'talk', { run: true }); this.r.later(0.5, chase);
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
    if (how !== 'hitrun') this.#yell(r, { won: 'won', scared: 'scared', beaten: 'beaten', guard: 'guard' }[how] ?? 'leave', { spice: how === 'guard' ? 2 : 0 });
    const text = { won: '拿著贈品，像得獎一樣走了', scared: '被你嚇到用跑的出去', beaten: '一拐一拐走出去，說自己是滑倒', guard: '被警衛阿龍架了出去', hitrun: '打了就跑，車還停在紅線' }[how];
    if (text) s.ledger.log('rage_end', `${this.#name(c)} ${text}`, { who: this.#name(c), how });
    if (how === 'won') s.ledger.complaint('服務態度不佳，主管已致贈衛生紙', { who: this.#name(c), via: '當場' });
    if (how === 'guard' || how === 'won') for (const o of this.list) if (o !== r && o.lvl >= 3) this.r.later(rnd(2, 7), () => { if (o.c.rage === o) this.#exit(o, 'tired'); }); // 帶頭的走了，其他人也散了
    run ||= how === 'scared'; c.speed = how === 'beaten' ? 0.85 : run ? 1.6 : 1.45;
    if (r.follower ? false : Math.random() < { guard: 0.5, beaten: 0.45, tired: 0.4, hitrun: 0.3, closed: 1 }[how]) this.promise(c);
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
    if (how === 'leave') this.s.crowd.leave(r.c, { angry: r.how !== 'beaten' });
  }

  // ---------- 回來算帳 ----------
  #return({ arch, look, who }) {
    const s = this.s; if (s.phase !== 'shift') { this.gate.push(who); return; }
    if (s.sceneplay?.on || s.police?.holding) return void s.ledger.later(0.5, () => this.#return({ arch, look, who }), 'rage_back');
    const team = [s.crowd.visitor(arch, { who, look, x: -1 }), s.crowd.visitor(pick(['uncle', 'delivery', 'student']), { who: `${who} 的朋友`, x: 1 })];
    s.refreshTargets(); s.ledger.log('rage_back', `${who} 帶著朋友回來了`, { who });
    s.audio.play('door_chime', { at: { x: 0, y: 2.5, z: -13.8 }, volume: 0.6 });
    team.forEach((c, i) => {
      c.speed = 1.5; const spot = V(i ? 0.95 : -0.2, -1.5), door = s.branch.anchors.entrance;
      c.goTo([V(i ? 1 : -1, -16), door, ...way(s, door, spot)], () => {
        if (c.state !== 'visitor' || c.dead || s.phase !== 'shift') return;
        c.face(0); const r = this.#start(c, 3); r.type = i ? 'leader' : 'bomb'; r.wept = true; r.follower = !!i; r.next = 1.2 + i; r.back = true;
        if (!i) { this.#yell(r, 'back'); c.person.setAction('angry_point'); }
      }, { run: true });
    });
  }
  // 打烊了：鐵門外面有人在敲
  #atGate() {
    const s = this.s, who = this.gate[0], at = { x: 0, y: 1.2, z: -14 }; this.gate.length = 0;
    s.ledger.log('rage_gate', `打烊後，${who} 還坐在鐵門外面等你下班`, { who });
    for (const t of [3, 3.4, 3.8, 9, 9.4]) this.r.later(t, () => s.audio.play('hit_hard', { at, volume: 0.9 }));
    this.r.later(4.4, () => s.voice.say({ name: `（鐵門外）${who}`, text: pick(RAGE.gate), at, interrupt: false, tier: 'A' }));
  }

  #yell(r, key, o = {}) { this.r.say(r.p, this.#name(r.c), pick(RAGE[key]), { speaker: CALM.has(key) ? r.c.voice : `${r.c.voice}_mad`, mood: r.type === 'sly' && r.lvl < 4 ? 'polite' : key === 'victim' ? 'plead' : 'furious', interrupt: false, tier: r.follower ? 'B' : 'A', chance: 0.5, ...o }); }
}
