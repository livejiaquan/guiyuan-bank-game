// 對手戲快轉：每一段劇本、從頭到尾的每一條路（每個選項和每次不講話的所有組合）都走一次，不開瀏覽器、不畫畫面。
// 用的是遊戲裡真的那份 play.js、cast.js、check.js 和對話總管 director.js；鏡頭、泡泡、選項按鈕、人物模型換成空的。
// 每條路檢查：該講的每一句都真的輪到、順序對、講的人對；收場對；旗標和後續有記到；演完場子有還、人有放走、同事有回去。
// 另外每一段都試：被打、你走開、他死了、打烊、插嘴。   node tools/scene-logic.mjs [id…]　　NEW=1 …：照 ?new=1（新句子沒錄音也演）走
import { sceneJob } from '../src/game/casebook.js';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
globalThis.location ??= { search: process.env.NEW ? '?new=1' : '' }; globalThis.matchMedia ??= () => ({ matches: false }); globalThis.window ??= globalThis; globalThis.innerWidth ??= 390; globalThis.innerHeight ??= 844;
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.document ??= { body: { classList: { add() {}, remove() {} } } };
const { ScenePlay } = await import('../src/scene-play/play.js');
const { callStaff, callTrainee } = await import('../src/scene-play/cast.js');
const { check, startOf } = await import('../src/scene-play/check.js');
const { Director } = await import('../src/talk/director.js');
const V = THREE.Vector3, DT = 0.1, only = process.argv.slice(2), t0 = Date.now();

class Person {
  constructor(x = 0, z = -1) { this.group = new THREE.Group(); this.group.position.set(x, 0, z); this.group.parent = {}; this.voiceId = 'm'; this._model = { head: new THREE.Group() }; }
  getHeadPosition(t = new V()) { return t.copy(this.group.position).setY(1.55); }
  getHandPosition(t) { return t.copy(this.group.position).setY(1.1); }
  hit() {} setAction(a) { this.action = a; } setExpression() {} lookAt() {} speak() {} hush() {} setMouth() {}
}
const parts = {
  Rig: class { constructor(s, p) { this.who = p; } shot(c, vol, other) { this.who = other ?? this.who; } tick() {} release() {} back() { return true; } drop() {} },
  Mix: class { constructor(s) { this.s = s; s.mix = 1; } line() {} tick() {} dispose() { this.s.mix = 0; } },
  Choices: class { constructor() { this.open = false; } show() { this.open = true; } left() {} chosen() { this.open = false; } clear() { this.open = false; } tick() {} dispose() {} speak() {} started() {} },
};
function world(flags = []) {
  const said = [], s = {
    phase: 'shift', player: { pos: new V(0, 0, 1.05) }, camera: { position: new V(0, 1.62, 1.05), quaternion: new THREE.Quaternion() }, scene: { traverseVisible() {}, add() {}, remove() {} }, tmp: new V(), hud: { goal() {}, task() {}, subtitleOff() {} },
    afterScene(id, log = '') { const j = sceneJob(id, log); if (!j?.biz || !j.steps?.length || !j.acct?.balance) throw new Error(`${id} 演完沒有接到要辦的業務`); this.job = j; }, // 演完人還在窗口：換成他剛剛講的那件事
    ledger: { rows: [], log(k, t, d) { this.rows.push([k, t, d]); }, on() {} }, boss: new Person(-7, 3), coworker: new Person(-3, 1.15), guard: new Person(3, -4), bossState: 'office', scenes: { done: {}, flags: new Set(flags), later: [] },
    branch: { anchors: { custSpot: new V(0, 0, -1.05), entrance: new V(0, 0, -13), bossDoor: new V(-5, 0, 1.6), pantry: { spot: new V(0.1, 0, 3.3) } } },
    afterTimers: [], deck: { events: ['grandma', 'auntie', 'uncle', 'office', 'rich', 'accountant', 'rusher', 'student', 'delivery'].map((arch) => ({ arch, cat: '' })) },
    react: { presses: [], rage: { war: (c) => { s.war = c; }, promise() {} }, mayhem: { weapons: { cur: null }, bodies: { busy: () => false }, catches: { acts: [] } } }, voiceSaid: said, svc: null,
  };
  const go = (c, pts, cb) => { c.path = pts; c.t = 1.5; c.cb = cb; c.end = pts.at(-1); };
  s.bossWalker = { go: (p, cb) => go(s.bossWalker, p, () => { s.boss.group.position.copy(p.at(-1)); cb(); }), path: [] };
  s.peipei = { state: 'phone', path: [], borrow(p, f, cb) { if (this.state !== 'phone') return false; this.state = 'scene'; go(this, p, () => { s.coworker.group.position.copy(p.at(-1)); cb(); }); return true; }, giveBack() { this.state = 'phone'; } };
  s.crowd = {
    list: [], make(e, state) { const c = { event: e, state, path: [], person: new Person(1, -14), voice: e.look?.female ? 'f' : 'm', patience: 0.5, face() {}, goTo: (p, cb) => go(c, p, cb) }; c.pos = c.person.group.position; this.list.push(c); return c; },
    arrive(e) { return this.make(e, 'waiting'); }, visitor(arch, o) { return this.make({ arch, ...o }, 'visitor'); }, remove(c) { this.list = this.list.filter((x) => x !== c); }, route: (a, b) => [b.clone()], aroundBelts: (a, p) => p,
    leave(c) { c.state = 'leaving'; this.remove(c); }, requeue(c) { c.state = 'waiting'; c.back = true; },
  };
  for (const v of ['f', 'm']) { const c = s.crowd.make({ arch: 'uncle', look: { female: v === 'f' } }, 'waiting'); c.pos.set(v === 'f' ? 1.5 : -1.5, 0, -6); }
  s.audio = { play() {} };
  s.voice = { stop() {}, late() {}, play(o) { said.push(o); return 0.3; }, say(o) { return this.director.add(o); }, count: () => 0 };
  s.director = new Director(s);
  const k = { parts, newStaff() { const w = s.trainee = { person: new Person(), path: [], go: (p, cb) => go(w, p, () => { w.person.group.position.copy(p.at(-1)); cb(); }) }; return w; }, dropStaff() { s.trainee = null; }, callNext() { const c = s.crowd.list.find((x) => x.number === -1); s.svc = { customer: c, arrived: true }; c.state = 'called'; }, endService({ stay } = {}) { const c = s.svc?.customer; s.svc = null; if (c && !stay) s.crowd.leave(c); }, bossReturn() { s.bossState = 'office'; } };
  s.step = () => {
    for (const c of [...s.crowd.list, s.bossWalker, s.peipei, ...(s.trainee ? [s.trainee] : [])]) if (c.path?.length && (c.t -= DT) <= 0) { if (c.pos) c.pos.copy(c.end); c.path = []; const cb = c.cb; c.cb = null; cb?.(c); }
    if (s.trainee?.leave) { const f = s.trainee.leave; s.trainee.leave = null; f(); }
    s.director.tick(DT); s.sceneplay?.tick(DT, DT);
  };
  return { s, k, said };
}
// plan：這條路每次選第幾個（0＝不講話）。act：{ at: 第幾次輪到選擇, run }
function play(d, plan, { act = null, cut = false, flags = [] } = {}) {
  const { s, k, said } = world(flags); let out = null, n = 0, seen = -1, acted = false;
  const staff = d.with ? callStaff(s, k, d, true) : d.cast.npc.staff ? callTrainee(s, k, d, true) : null; if ((d.with || d.cast.npc?.staff) && !staff) return { out: '同事沒來' };
  const P = s.sceneplay = new ScenePlay(s, k, d, staff, (o) => { out = o; });
  for (let i = 0; i < 12000 && out === null; i++) {
    s.step(); if (out !== null) break;
    if (act && !acted && P.phase === 'choose') { acted = true; act(P, s); continue; }
    if (cut && P.phase === 'line' && P.choices?.open && !acted) { acted = true; P.pick(0); }
    if (P.phase === 'choose' && seen !== P.path.length) { const w = act || cut ? 1 : plan[n]; n++; if (w === 0 || w === undefined) seen = P.path.length; else P.pick(w - 1); }
  }
  for (let i = 0; i < 20; i++) s.step();
  return { out, P, s, said, left: [s.director.hold && '沒把場子還給大家', s.mix && '音量沒還', s.bossState !== 'office' && '襄理沒回去', s.peipei.state !== 'phone' && '珮珮姐沒回去', Object.hasOwn(P.p, 'hit') && 'hit 沒還', s.trainee && '新進行員沒走', s.sceneplay && '戲還掛著', s.crowd.list.some((c) => c.state === 'visitor') && '插話的人沒走'].filter(Boolean) };
}
const paths = (d, start = d.start) => { const all = [], go = (at, plan, lines) => { const n = d.nodes[at].quiet && !process.env.NEW ? { ...d.nodes[at], ...d.nodes[at].quiet } : d.nodes[at], L = [...lines, ...(n.lines ?? [])]; if (n.end) { all.push({ plan, lines: L, end: n.end, at }); return; } if (n.to) return go(n.to, plan, L); n.choices.forEach((c, i) => go(c.to, [...plan, i + 1], [...L, { who: 'you', text: c.say }])); go(n.silence, [...plan, 0], L); }; go(start, [], []); return all; };

let fail = 0, total = 0, ends = 0, lines = 0, extra = 0; const note = (id, m) => { fail++; if (fail < 40) console.log(`✗ ${id}：${m}`); };
const ids = readdirSync('src/data/scenes').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((i) => !only.length || only.includes(i));
for (const id of ids) {
  const d = JSON.parse(readFileSync(`src/data/scenes/${id}.json`)), bad = check(d); if (bad.length) { note(id, bad.join('；')); continue; }
  // starts：每一種開場都走
  const all = [paths(d), ...(d.starts ?? []).map(([f]) => paths(d, startOf(d, new Set([f]))).map((p) => ({ ...p, flags: [f] })))].flat(), was = fail; total += all.length; ends += Object.values(d.nodes).filter((n) => n.end).length;
  for (const p of all) {
    const r = play(d, p.plan, { flags: p.flags }), said = r.said?.map((o) => o.text) ?? [], want = p.lines.map((l) => l.text), k = want.findIndex((t, i) => said[i] !== t);
    lines += said.length;
    if (r.out !== p.end.outcome) { note(id, `走 ${p.plan} 應該是 ${p.end.outcome}，結果 ${r.out}`); continue; }
    if (k >= 0 || said.length !== want.length) note(id, `走 ${p.plan} 第 ${k + 1} 句應該是「${want[k]}」，結果「${said[k]}」`);
    if (r.left.length) note(id, `走 ${p.plan} 演完${r.left}`);
    r.said.forEach((o, i) => { const l = p.lines[i]; if (l && !o.person && !o.phone && !o.under && l.who !== 'you') note(id, `「${l.text}」找不到講的人（${l.who}）`); if (l?.gloss && o.gloss !== l.gloss) note(id, `「${l.text}」少了國語意思`); });
    const book = r.s.scenes; if (book.done[id] !== p.end.outcome || (p.end.set ?? []).some((f) => !book.flags.has(f)) || !!p.end.later !== !!book.later.length) note(id, `走 ${p.plan} 旗標或後續沒記到`);
    const c = r.P.c; if (!d.with && !d.cast.npc.staff && !(/^stay/.test(r.out) ? r.s.svc?.customer === c : /^wait/.test(r.out) ? c.back && !r.s.svc : /^war/.test(r.out) ? r.s.war === c && !r.s.svc : c.state === 'leaving')) note(id, `走 ${p.plan} 收場 ${r.out}，但是人的狀態是 ${c.state}`);
  }
  const X = { 被打: [(P) => P.p.hit(), d.hit.end.outcome], 走開: [(P, s) => { s.player.pos.x += 1; }, d.leave.end.outcome], 打烊抓帳: [(P, s) => { s.phase = 'audit'; }, 'closed'], ...(!d.with && { 他死了: [(P) => { P.c.dead = true; }, 'dead'] }), ...(d.cast.crowd?.look && { 插話的人被打: [(P) => { P.guest.c.person._reel = {}; }, d.hit.end.outcome] }) };
  for (const [name, [act, want]] of Object.entries(X)) { extra++; const r = play(d, [], { act }); if (r.out !== want || r.left.filter((x) => x !== '襄理沒回去' || r.out !== 'closed').length) note(id, `${name}：應該 ${want}，結果 ${r.out} ${r.left}`); }
  extra++; const r = play(d, [], { cut: true }); if ((!r.P.cuts && Object.values(d.nodes).some((n) => n.choices && n.lines?.length)) || r.left.length || !r.out) note(id, `插嘴：${r.out} ${r.left}`);
  if (only.length || fail > was) console.log(`${fail > was ? '✗' : '✓'} ${id} ${all.length} 條路`);
}
console.log(`${ids.length} 段、${total} 條路、${ends} 種收場、一共講了 ${lines} 句，加上 ${extra} 次中斷和插嘴；${fail} 個錯，${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
process.exit(fail ? 1 : 0);
