// ATM 吐珍奶：有人插卡領錢，提款機噴出珍珠奶茶和鈔票，客人拿杯子排隊。地上越來越滑，走過去的人會滑倒。
// 玩家可以：打話機報修（工程師喝一口，把甜度調對，就算修好）、貼「故障」（貼一台換下一台噴）、自己也去接一杯。
// 放著不管：珍珠噴完就停，螢幕寫「今日售完」。
import * as THREE from 'three';
import { LOW } from '../quality.js';
import { makeDrinkCup } from '../props.js';
import { V, mat, mesh, canvasTex, rnd, FONT } from './util.js';

const ATMS = [-8.5, -10, -7.15]; // 三台的 z：先中間，再兩邊
const X = -7.98, SLOT_Y = 0.86;
const N = LOW ? 110 : 260;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0), up = new THREE.Vector3(0, 1, 0), dv = new THREE.Vector3();

const screen = (lines, bg = '#0f3d2f', fg = '#ffe9a8') => canvasTex(512, 266, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => { g.font = `900 ${i ? 38 : 58}px ${FONT}`; g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 66); });
});
const paperTex = () => canvasTex(220, 280, (g, w, h) => {
  g.fillStyle = '#fbfaf3'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8231c'; g.textAlign = 'center'; g.font = `900 92px ${FONT}`; g.fillText('故障', w / 2, 140);
  g.fillStyle = '#222'; g.font = `700 24px ${FONT}`; g.fillText('請使用隔壁機台', w / 2, 200); g.fillStyle = 'rgba(200,190,150,.8)'; g.fillRect(75, 0, 70, 20);
});
const puddleTex = () => canvasTex(256, 256, (g, w) => {
  const c = w / 2; g.clearRect(0, 0, w, w); g.fillStyle = '#d9b592'; g.beginPath();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = 96 + Math.sin(a * 3) * 11 + Math.sin(a * 7 + 1) * 8 + Math.sin(a * 5 + 2) * 7; g[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * r, c + Math.sin(a) * r); }
  g.closePath(); g.fill(); g.fillStyle = 'rgba(255,240,215,.35)'; g.beginPath(); g.ellipse(c - 26, c - 34, 42, 15, -0.5, 0, 7); g.fill();
  for (let i = 0; i < 46; i++) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * 88; g.fillStyle = '#2b1710'; g.beginPath(); g.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 4.6, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(c + Math.cos(a) * r - 1.4, c + Math.sin(a) * r - 1.6, 1.2, 0, 7); g.fill(); }
});

export class Boba {
  constructor(a) { this.a = a; this.s = a.s; }
  actors() { return this.eng ? [{ person: this.eng, role: 'engineer' }] : []; }

  begin() {
    const a = this.a, s = this.s;
    this.t = 0; this.flow = 0; this.on = false; this.at = 0; this.signs = 0; this.cups = 0; this.served = 0; this.queue = []; this.had = new Set(); this.drops = []; this.next = 0; this.extra = []; this.puddles = [];
    const tea = new THREE.MeshStandardMaterial({ color: 0xd9b592, roughness: 0.25 }), pearl = new THREE.MeshStandardMaterial({ color: 0x24120c, roughness: 0.18 });
    this.tea = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), tea, N); this.pearl = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), pearl, N);
    for (const m of [this.tea, this.pearl]) { m.frustumCulled = false; for (let i = 0; i < N; i++) m.setMatrixAt(i, zero); a.add(m); }
    for (let i = 0; i < N; i++) this.drops.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), k: i % 4 === 0 });
    this.pTex = puddleTex(); this.tex = [this.pTex];
    this.scr = this.#panel(0.556, 0.289, null);
    this.hitAtm = a.add(a.hitBox(0.5, 1.5, 0.95, 'atm', '貼「故障」')); this.hitAtm.position.set(X - 0.05, 1.45, ATMS[0]); this.hitAtm.scale.y = 0.6;
    this.hitCup = a.add(a.hitBox(0.75, 0.75, 0.6, 'cup', '拿杯子接一杯')); a.unhit(this.hitAtm); a.unhit(this.hitCup);
    // 先有一個人來領錢
    const who = this.#pick(V(-5.5, -8.5));
    this.first = who;
    if (who) { this.had.add(who); this.#send(who, V(-7.1, -8.5), () => { who.face(-Math.PI / 2); who.person.setAction('tap_counter'); s.audio.play('atm_card_out', { at: { x: X, y: 1.2, z: -8.5 } }); a.later(1.8, () => this.#burst()); }); }
    a.later(who ? 16 : 2.5, () => this.#burst()); // 他半路被叫號了也照樣噴
  }

  #panel(w, h, tex) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); m.rotation.y = Math.PI / 2; m.visible = !!tex; this.a.add(m); this.extra.push(m); return m; }
  #show(lines, z = ATMS[this.at], bg, fg) { const t = screen(lines, bg, fg); this.tex.push(t); const m = this.#panel(0.556, 0.289, t); m.position.set(-8.02, 1.231, z + 0.08); return m; }
  #pick(from) {
    const s = this.s;
    return s.crowd.list.filter((c) => c.state === 'waiting' && !c.abOwner && !c.errandBusy && !c.path.length && !this.had.has(c) && !c.event?.protected && !s.react.isFragileCust(c) && !s.react.mayhem.bodies?.busy(c.person)).sort((p, r) => p.pos.distanceTo(from) - r.pos.distanceTo(from))[0] ?? null;
  }
  // 還是「等候中」，照樣叫得到號；被叫走就不排了
  #send(c, to, cb) { c.abSure = true; c.goTo(this.s.crowd.route(c.pos, to), () => { if (c.state === 'waiting') cb?.(); }); }

  #burst() {
    if (this.on || this.over || this.started) return;
    const a = this.a, s = this.s; this.started = true; this.on = true;
    s.audio.play('hit_hard', { at: { x: X, y: 1, z: -8.5 } }); s.react.mayhem.shake?.(0.4, 0.04, V(X, -8.5));
    this.loop = s.audio.loop?.('spray_hiss', { at: { x: X, y: 0.9, z: -8.5 }, volume: 0.8, rate: 0.5 });
    this.mainScr = this.#show(['出鈔中', '請取珍珠']);
    this.#puddle();
    this.#place();
    const c = this.first;
    if (c?.state === 'waiting' && c.pos.distanceTo(V(-7.1, -8.5)) < 1) {
      s.react.mayhem.bodies?.react(c.person, { zone: 'body', power: 0.7, dir: V(1, 0), type: 'stagger', by: { obj: 'boba' } });
      a.later(1.6, () => a.say(c, 'boba.first'));
      a.later(4.6, () => { if (c.state === 'waiting') { this.#drink(c); a.say(c, 'boba.sip', { delay: 1.2 }); a.later(3.6, () => { c.abSure = false; if (c.state === 'waiting') s.crowd.sendHome(c); }); } }); // 喝完回去坐：站著不走會擋住出口，你和後面的人都接不到
    }
    a.later(3.2, () => { const n = this.#pick(V(-6, -8.5)); if (n) a.say(n, 'boba.free'); });
    a.later(9, () => { if (this.on) a.say('guard', 'boba.guard', { urgent: false }); });
  }
  #puddle() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshStandardMaterial({ map: this.pTex, transparent: true, roughness: 0.12, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.set(-Math.PI / 2, 0, rnd(0, 6)); m.position.set(-6.85, 0.006 + this.puddles.length * 0.002, ATMS[this.at]); m.scale.setScalar(0.1); m.receiveShadow = true; this.a.add(m);
    const patch = this.a.slick.add({ x: -6.7, z: ATMS[this.at], r: 0.1, what: 'boba', onFall: () => { if (!this.fell) { this.fell = true; this.a.say('guard', 'boba.slip', { delay: 1.1 }); } } });
    this.puddles.push({ m, patch, r: 0.1 });
  }
  #place() { const z = ATMS[this.at], a = this.a; this.hitAtm.position.z = z; this.hitCup.position.set(-7.35, 0.75, z); a.hit(this.hitAtm, 'atm', '貼「故障」'); a.hit(this.hitCup, 'cup', '拿杯子接一杯'); }

  tick(dt) {
    const a = this.a, s = this.s;
    this.t += dt;
    if (this.eng && this.engC?.dead) this.#engDead();
    if (this.on) this.flow += dt;
    this.#fluid(dt);
    if (this.on) { const p = this.puddles.at(-1); if (p.r < 1.5) { p.r += dt * 0.1; p.m.scale.setScalar(p.r); p.patch.r = p.r * 0.72; } }
    if (this.drying) { for (const p of this.puddles) { p.r = Math.max(0, p.r - dt * 0.22); p.m.scale.setScalar(p.r || 0.001); p.patch.r = p.r * 0.7; } if (this.puddles.every((p) => p.r <= 0)) this.clean = true; }
    if (!this.on || this.over) return;
    if (s.phase === 'ended') { this.#stop('dry'); return; }
    this.#line(dt);
    this.cashT = (this.cashT ?? 1) - dt;
    if (this.cashT <= 0) { this.cashT = rnd(0.7, 1.6); s.projectiles.spawn('sheet', new THREE.Vector3(X + 0.1, SLOT_Y + 0.05, ATMS[this.at]), new THREE.Vector3(rnd(1.4, 2.8), rnd(1.2, 2.4), rnd(-0.8, 0.8)), { pool: 'sheet', color: 0x9fc4e6, ttl: 14 }); }
    if ((this.flow > 80 && !this.eng) || s.phase !== 'shift') this.#stop('dry');
  }

  #fluid(dt) {
    const rate = this.on ? (LOW ? 60 : 135) : 0; this.acc = (this.acc ?? 0) + rate * dt;
    const surge = 0.8 + 0.25 * Math.sin(this.t * 3) + 0.12 * Math.sin(this.t * 11);
    const mouths = this.all ? ATMS : [ATMS[this.at]];
    while (this.acc > 1) {
      this.acc--; const d = this.drops[this.next]; this.next = (this.next + 1) % N;
      d.life = 1.4; d.p.set(X, SLOT_Y + rnd(-0.015, 0.03), mouths[Math.floor(Math.random() * mouths.length)] + rnd(-0.1, 0.1)); d.v.set(rnd(1.9, 2.5) * surge, rnd(0.9, 1.6) * surge, rnd(-0.22, 0.22));
    }
    let any = false;
    for (let i = 0; i < N; i++) {
      const d = this.drops[i]; if (d.life <= 0) continue; any = true;
      d.life -= dt; d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt);
      const M = d.k ? this.pearl : this.tea;
      if (d.p.y < 0.02) { if (d.k && !d.bounced) { d.bounced = true; d.v.y = rnd(0.8, 1.6); d.v.x *= 0.5; d.v.z += rnd(-0.5, 0.5); d.p.y = 0.02; } else d.life = 0; }
      if (d.life <= 0) { d.bounced = false; M.setMatrixAt(i, zero); continue; }
      if (d.k) m4.compose(d.p, q.identity(), sc.setScalar(0.021)); else { q.setFromUnitVectors(up, dv.copy(d.v).normalize()); m4.compose(d.p, q, sc.set(0.026, 0.075, 0.026)); }
      M.setMatrixAt(i, m4);
    }
    if (any || this.wet) { this.tea.instanceMatrix.needsUpdate = this.pearl.instanceMatrix.needsUpdate = true; } this.wet = any;
  }

  // 拿杯子排隊的人：一次最多三個，接到就回去坐著喝
  #line(dt) {
    const a = this.a, s = this.s, z = ATMS[this.at];
    this.queue = this.queue.filter((e) => e.c.state === 'waiting' && s.crowd.list.includes(e.c));
    this.joinT = (this.joinT ?? 3) - dt;
    if (this.joinT <= 0 && this.queue.length < 3 && this.had.size < 9) { this.joinT = 2.2; const c = this.#pick(V(-6, z)); if (c) { this.had.add(c); this.queue.push({ c, i: -1, t: 0 }); } }
    this.queue.forEach((e, i) => {
      if (e.i !== i) { e.i = i; e.ready = false; e.c.sit = 0; this.#send(e.c, V(-6.55 + i * 0.12, z + 0.72 + i * 0.8), () => { e.ready = true; e.c.face(i ? Math.PI : -Math.PI / 2 - 0.5); e.c.person.setAction(i ? 'peek' : 'lean_in'); }); }
      if (i === 0 && e.ready) { e.t += dt; if (e.t > 2.6) { e.done = true; } }
    });
    const d = this.queue.find((e) => e.done);
    if (d) {
      this.queue = this.queue.filter((e) => e !== d); this.served++; this.#drink(d.c);
      if (this.served === 2) a.say(d.c, 'boba.more');
      a.later(2.2, () => { d.c.abSure = false; if (d.c.state === 'waiting') s.crowd.sendHome(d.c); });
    }
  }
  #drink(c) { c.person.carry('drink', true); c.goods = (c.goods ?? []).filter((g) => g !== 'drink'); c.person.setAction('drink'); c.person.setExpression('happy'); }

  use(id) {
    const a = this.a, s = this.s;
    if (this.over || !this.on) return false;
    if (id === 'ab:cup') { if (s.held) { s.hud.toast('手上先空出來才能接'); return true; } this.cups++; s.player.playHands('grab'); a.k.pick('drink', makeDrinkCup(), '珍珠奶茶'); if (this.cups === 1) a.say('peipei', 'boba.me', { delay: 1.2 }); return true; }
    if (id === 'ab:atm') { this.#paste(); return true; }
    if (id === 'phone' && !this.called && s.step !== 'phone' && !s.svc?.scamPhone) { this.called = true; s.player.playHands('press'); s.audio.play('phone_dial'); a.say({ person: null, name: '（話機）報修專線' }, 'boba.hotline', { delay: 1.4 }); a.later(5, () => this.#engineer()); return true; }
    return false;
  }

  #paste() {
    const a = this.a, s = this.s, z = ATMS[this.at];
    if (this.jam) return;
    this.jam = true; this.signs++;
    s.player.playHands('press'); s.audio.play('paper');
    const t = this.ptex ??= paperTex(); if (!this.tex.includes(t)) this.tex.push(t);
    const p = this.#panel(0.4, 0.5, t); p.position.set(-7.98, 1.02, z); p.rotation.z = rnd(-0.08, 0.08);
    this.on = false; this.loop?.setVolume?.(0.15);
    // 紙鼓起來 → 換隔壁噴
    let k = 0; const swell = () => { k += 0.05; p.scale.setScalar(1 + Math.sin(k * 22) * 0.05 * k); p.position.x = -7.98 + k * 0.05; if (k < 1) a.later(0.05, swell); else { p.scale.setScalar(1); p.position.x = -7.98; } }; swell();
    a.later(1.3, () => {
      if (this.over) return;
      this.jam = false; s.audio.play('hit_hard', { at: { x: X, y: 1, z } });
      this.on = true; this.loop?.setVolume?.(0.9);
      if (this.at < ATMS.length - 1) { this.at++; this.queue.forEach((e) => { e.i = -1; }); this.#show(['出鈔中', this.at === 2 ? 'BUBBLE TEA' : '請取珍珠']); this.#puddle(); this.#place(); if (this.signs === 1) { const n = this.queue[0]?.c ?? this.#pick(V(-6, -9)); if (n) a.say(n, 'boba.next'); } }
      else { this.all = true; a.unhit(this.hitAtm); s.react.mayhem.shake?.(1, 0.06, V(X, -8.5)); a.later(4.5, () => this.#stop('signed')); }
    });
  }

  #engineer() {
    const a = this.a, s = this.s; if (this.over || !this.on) return;
    const p = this.eng = a.actor({ seed: 881, role: 'customer', archetype: 'delivery', who: '開計程車的大哥' }, 'm'); p.sure = true;
    p.group.position.set(1, 0, -18);
    // 他不在人群名單裡：給武器那邊一個看起來像客人的東西（cleanup.js 的 #hitCustomer、#kill 用）
    this.engC = { person: p, pos: p.group.position, abOwner: this, abName: '維修工程師', event: { who: '維修工程師', arch: 'delivery' }, voice: 'm', number: 0, state: 'visitor', path: [], sit: 0, goTo() {}, flee: () => this.#engOut() };
    const w = { person: p, name: '維修工程師' }, en = s.branch.anchors.entrance, z = ATMS[this.at];
    a.move(p, [en, V(-4.6, -11.0), V(-6.9, z - 0.7)], 2.2, () => {
      if (this.over) return this.#engOut();
      p.group.rotation.y = -Math.PI / 2 + 0.6; p.carry?.('drink', true); p.setAction('drink');
      this.engSeq = a.seq([2.4, () => { p.setAction('talk'); a.say(w, 'boba.eng1'); }, 2.6, () => { p.group.rotation.y = -Math.PI / 2; p.setAction('slam_counter'); s.audio.play('o_wood_1', { at: p.group.position }); s.audio.play('hit_hard', { at: p.group.position, volume: 0.6 }); },
        1.2, () => { p.setAction('drink'); }, 2.2, () => { p.setAction('talk'); a.say(w, 'boba.eng2'); this.#stop('repaired'); }, 2.6, () => this.#engOut()]);
    }, 'idle', { run: false });
  }
  extras() { return this.engC && !this.engC.dead && this.eng ? [{ person: this.eng, kind: 'customer', customer: this.engC }] : []; }
  // 工程師倒下了：機器沒修好，照原本的樣子噴到珍珠用完
  #engDead() { const p = this.eng; this.engSeq?.cancel(); this.a.stage.stop(p); this.a.actors.delete(p); this.eng = null; this.engDown = true; }
  #engOut() { const p = this.eng; if (!p || p.leaving) return; p.leaving = true; this.engSeq?.cancel(); this.a.move(p, [V(-4.6, -11), this.s.branch.anchors.entrance, V(2, -18.5)], 1.7, () => { this.a.dismiss(p); this.eng = null; }, 'idle'); }

  #stop(outcome) {
    const a = this.a, s = this.s; if (this.over) return;
    this.on = false; this.all = false; this.loop?.stop?.(0.4);
    a.unhit(this.hitAtm); a.unhit(this.hitCup);
    const falls = this.puddles.reduce((n, p) => n + p.patch.falls, 0);
    const tail = `${this.served + this.cups ? `，其間供應來賓及同仁 ${this.served + this.cups} 杯` : ''}${falls ? `，滑倒 ${falls} 人次` : ''}${this.engDown ? '；到場工程師服務提前終止' : ''}`;
    if (outcome === 'repaired') { this.#show(['1 提款　2 轉帳', '3 珍奶（半糖）']); a.log('boba', `自動櫃員機吐出珍珠奶茶，經工程師到場試飲並校正甜度後恢復正常${tail}`); }
    else {
      this.#show(['今日售完', '明日請早'], ATMS[this.at], '#7a1418', '#fff');
      if (outcome === 'signed') a.log('boba', `自動櫃員機吐出珍珠奶茶，行員張貼「故障」公告 ${this.signs} 張，機台均已故障${tail}`);
      else a.log('boba', `自動櫃員機吐出珍珠奶茶，至珍珠用罄為止${tail}`);
      const n = this.queue[0]?.c; if (n) a.say(n, 'boba.out', { delay: 0.8 });
    }
    for (const e of this.queue) { e.c.abSure = false; if (e.c.state === 'waiting') a.later(2.4, () => s.crowd.sendHome(e.c)); }
    this.queue = [];
    if (this.first) this.first.abSure = false;
    if (this.first?.state === 'waiting') s.crowd.sendHome(this.first);
    a.later(14, () => { this.drying = true; });
    a.finish(this, outcome);
  }

  lingering() { return !this.clean || !!this.eng; }
  dispose() {
    this.loop?.stop?.(0);
    for (const p of this.puddles) { this.a.slick.remove(p.patch); this.a.remove(p.m); }
    for (const o of [...this.extra, this.tea, this.pearl, this.hitAtm, this.hitCup]) this.a.remove(o);
    for (const t of this.tex) t.dispose();
    if (this.eng) this.a.dismiss(this.eng);
  }
}
