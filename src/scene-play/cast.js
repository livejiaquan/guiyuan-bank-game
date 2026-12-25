// 找人來演。有指定人就用他；沒有的話從街上帶一個長相對的人，走幾步到窗口。
import * as THREE from 'three';
import { glassesOn } from '../characters/head.js';

// 劇本裡寫給人看的打扮 → 模型做得到的樣子（characters/looks.js 的欄位）。上面的先套，下面的蓋過去
const c1 = (c, o = {}) => ({ topColor: c, topColors: [c], fabric: 'cloth', trim: null, ...o });
const WEAR = [
  [/過大的西裝/, c1('#4a4650', { top: 'suit', bottomColor: '#3a3740', hair: 'combover', width: 1.22, accessories: ['tie', 'watch'] })],
  [/訂做西裝/, c1('#2b3242', { top: 'suit', bottomColor: '#2b3242', hair: 'short', hairColor: '#6f6a66', accessories: ['tie', 'watch'] })],
  [/合身西裝/, c1('#31466b', { top: 'suit', bottomColor: '#31466b', hair: 'short', shoes: 'leather', expression: 'happy', accessories: ['tie', 'lanyard'] })],
  [/皮外套/, c1('#2b2a30', { top: 'jacket', hair: 'long', hairColor: '#3a2a26', bottomColor: '#2f3440', shoes: 'sneaker', female: true, accessories: ['bag'] })],
  [/舊夾克/, c1('#6d6552', { top: 'jacket', feature: 'elder', hair: 'short', hairColor: '#8d8a84' })],
  [/新買的襯衫/, c1('#f4f3ee', { skin: '#edb696', top: 'shirt', tucked: true, hair: 'flat', bottomColor: '#28314a', pants: 'slacks', accessories: [] })],
  [/油漆的工作服/, c1('#7d8791', { skin: '#edb696', top: 'jacket', hair: 'helmet', helmetColor: '#e0b13a', bottomColor: '#4a5058', shoes: 'boot', accessories: [] })],
  [/行員背心/, { top: 'vest_uniform', topColor: '#1f4d3a', topColors: ['#1f4d3a'], innerColor: '#f3f0e6', fabric: null, trim: null, hair: 'flat', bottomColor: '#2b3331', pants: 'slacks', shoes: 'leather', width: 1.08, height: 1.7, accessories: ['lanyard'] }],
  [/^(?!.*行員).*識別證/, { top: 'shirt', feature: 'tired', accessories: ['lanyard', 'glasses'] }],
  [/花襯衫、防曬/, { fabric: 'floralB', accessories: ['bag', 'sleevelets'] }],
  [/花襯衫、涼鞋/, c1('#f2ead2', { top: 'shirt', fabric: 'floralB', trim: '#2f6f74', hair: 'short', shoes: 'slipper', pants: 'shorts', expression: 'happy' })],
  [/黑色緊身/, c1('#26262a', { top: 'tshirt', hair: 'spiky', bottomColor: '#4b5a73', pants: 'shorts', shoes: 'slipper', accessories: ['fannypack'] })],
  [/緊身背心/, c1('#d8452f', { top: 'tank', hair: 'flat', bottomColor: '#2c2f36', pants: 'shorts', shoes: 'sneaker', width: 1.16, accessories: [] })],
  [/工廠制服/, c1('#6f93b3', { top: 'shirt', hair: 'helmet', helmetColor: '#c8455a', bottomColor: '#3c4654', accessories: ['sleevelets', 'lanyard'] })],
  [/國旗色背心/, c1('#c83a3f', { top: 'vest', innerColor: '#f2f1ea', innerFabric: 'cloth', hair: 'short', hairColor: '#8a6238', skin: '#efc1a5', shoes: 'slipper', pants: 'shorts', bottomColor: '#2f4a86', height: 1.84, expression: 'happy', accessories: ['backpack'] })],
  [/皮衣/, c1('#2a2526', { top: 'jacket', hair: 'short', bottomColor: '#2b2d33', accessories: ['sunglasses'] })],
  [/皮外套/, c1('#3a2f33', { top: 'jacket', hair: 'bob', accessories: ['bag'] })],
  [/迷彩帽/, c1('#66704c', { top: 'vest', innerColor: '#e6e0d0', hair: 'cap', plainCapColor: '#5c6844', accessories: [] })],
  [/印著台灣的帽子/, c1('#e6e3da', { top: 'polo', hair: 'cap', plainCapColor: '#3b7a57', accessories: ['lanyard'] })],
  [/計程車背心/, c1('#6b6a52', { top: 'vest', innerColor: '#d9d5c8', innerFabric: 'plaid', hair: 'short', hairColor: '#3f3a36', accessories: [] })], // 談崩會動手：壯年的樣子，不是長輩（game/guarded.js）
  [/宮廟背心/, c1('#b5452c', { top: 'vest', innerColor: '#f0e6d0', hair: 'short', shoes: 'slipper', accessories: [] })],
  [/風衣/, c1('#c9b28c', { top: 'jacket', hair: 'bob', expression: 'bored', accessories: ['bag'] })],
  [/整套名牌/, c1('#efe6d8', { top: 'cardigan', innerColor: '#2c2b2f', hair: 'long', accessories: ['sunglasses', 'bag'] })],
  [/名牌運動服/, c1('#d98fb0', { top: 'hoodie', hair: 'long', hairColor: '#a5653a', height: 1.64, width: 0.93, expression: 'bored', shoes: 'sneaker', accessories: ['bag'] })],
  [/套裝/, c1('#a8475f', { top: 'suit', bottomColor: '#4c3a48', hair: 'perm', expression: 'happy', accessories: ['bag', 'lanyard'] })],
  [/寬鬆洋裝/, c1('#dcc3c8', { top: 'tshirt', hair: 'long', accessories: ['bag'] })],
  [/露肩洋裝/, c1('#f0c7c9', { top: 'tank', hair: 'long', expression: 'happy', accessories: ['phone'] })],
  [/針織外套/, { hair: 'bun' }],
  [/還穿著工作服/, c1('#c9dfe0', { top: 'cardigan', hair: 'bun', feature: 'tired', expression: 'sleepy', shoes: 'sneaker', accessories: ['lanyard'] })],
  [/素色外套/, c1('#8b8f96', { top: 'cardigan', hair: 'bob', hairColor: '#5c5750', accessories: ['bag'] })],
  [/早餐店圍裙/, c1('#e8b23a', { top: 'vest', innerColor: '#f6efe2', innerFabric: 'cloth', hair: 'bun', bottomColor: '#4a4f5a', pants: 'slacks', shoes: 'sneaker', accessories: ['sleevelets'] })],
  [/皺掉的西裝/, c1('#5d5a52', { top: 'suit', bottomColor: '#4a473f', hair: 'combover', expression: 'angry', accessories: ['tie'] })],
  [/吊牌沒剪/, c1('#f4f3ee', { top: 'shirt', tucked: true, hair: 'ponytail', bottomColor: '#39424f', pants: 'slacks', shoes: 'sneaker', expression: 'happy', accessories: ['backpack'] })],
  [/三支紅筆/, c1('#7c5a3c', { top: 'vest', innerColor: '#f3efe4', innerFabric: 'cloth', feature: 'elder', hair: 'short', hairColor: '#c3c0b8', bottomColor: '#4b4a46', shoes: 'leather', accessories: ['glasses'] })],
  [/運動外套、頭髮沒梳/, c1('#4f7f8c', { top: 'jacket', feature: 'tired', hair: 'flat', bottomColor: '#3d434c', shoes: 'sneaker', accessories: [] })],
  [/情侶裝/, c1('#f1a7b5', { top: 'tshirt', bottomColor: '#5b7596', shoes: 'sneaker', expression: 'happy', accessories: [] })],
  [/^(?!.*宮廟).*藍白拖/, c1('#efece2', { top: 'tshirt', skin: '#c98f66', feature: 'elder', hair: 'short', hairColor: '#9b978f', bottomColor: '#6d6a5e', pants: 'shorts', shoes: 'slipper', expression: 'happy', accessories: [] })],
  [/花店圍裙/, c1('#5f8f62', { top: 'vest', innerColor: '#efe7da', innerFabric: 'cloth', hair: 'bob', bottomColor: '#4c5562', shoes: 'sneaker', expression: 'happy', accessories: [] })],
  [/很舊的便當袋/, c1('#3f4348', { top: 'jacket', hair: 'short', hairColor: '#4a4643', feature: 'tired', bottomColor: '#33373d', shoes: 'leather', accessories: ['tote'] })],
  [/碎花袖套/, c1('#7d5f95', { top: 'cardigan', innerColor: '#f3e9d8', hair: 'perm', hairColor: '#d6d2ca', accessories: ['sleevelets'] })],
  [/淺紫洋裝/, c1('#9d8ac7', { top: 'cardigan', innerColor: '#fbf6ee', hair: 'perm', hairColor: '#6e4a34', expression: 'happy', accessories: ['bag'] })],
  [/牛仔外套/, c1('#5b7ba3', { top: 'jacket', hair: 'long', hairColor: '#5a3a2a', bottomColor: '#3b3f47', shoes: 'sneaker', accessories: [] })],
  [/開襟毛衣/, c1('#8a7460', { top: 'cardigan', accessories: ['tote'] })],
];
const SKIN = ['#efc1a5', '#dfa785', '#edb696', '#d39c77'];
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);
// 同一個人在不同段、不同天都長一樣：膚色、身高跟著名字走
export function lookOf({ name = '', persona = '', look = {} }) {
  const { arch, outfit = '', prop, ...own } = look, h = hash(/阿凱|車手/.test(name) ? '阿凱' : name), out = { expression: 'neutral', skin: SKIN[h % SKIN.length], hairColor: undefined };
  for (const [re, w] of WEAR) if (re.test(outfit)) Object.assign(out, w);
  if (/戴著老花眼鏡/.test(outfit)) out.accessories = [...(out.accessories ?? []), 'glasses'];
  if (!out.hairColor) delete out.hairColor;
  out.wig = false;
  const sex = persona.match(/([男女])性/)?.[1];
  out.female = sex ? sex === '女' : /媽|小姐|阿姨|嬤|姐|婦|女/.test(name) && !/先生|小朋友/.test(name);
  if (out.female !== undefined && !['grandma', 'auntie', 'uncle'].includes(arch)) out.build = out.female ? 'f' : 'm';
  return { ...out, ...own };
}
// 不抽到快哭的單子：那是別人的心情，會讓演戲的人（連奧客也是）被當成弱勢，丟他一下警察就來、戲演到一半人走掉。要保護的人劇本自己寫 safe
const eventFor = (s, npc, sceneId) => {
  const arch = npc.look?.arch ?? 'uncle', ok = (e) => !e.protected && !/眼眶|快哭/.test(e.emo ?? ''), pool = s.deck.events.filter((e) => e.arch === arch && ok(e) && e.cat !== '關懷提問與阻詐');
  const e = pool[Math.floor(Math.random() * pool.length)] ?? s.deck.events.find(ok);
  return { ...e, arch, who: '', npc: npc.name, sceneId, seed: s.deck.book?.roleSeed(npc.name), look: lookOf(npc), ...(npc.safe && { protected: true }) }; // safe：長輩、帶小孩的，武器打不到、警察不找
};

// 對手是同事（with）：請他走到你旁邊。回 null 表示現在不行
export function callStaff(s, k, def, place) {
  const P = s.player, lunch = def.slot === 'lunch', to = new THREE.Vector3(), pantry = s.branch.anchors.pantry?.spot;
  if (lunch && place) P.pos.copy(pantry);
  if (lunch && Math.hypot(P.pos.x - pantry.x, P.pos.z - pantry.z) > 1.6) return null;
  const face = () => Math.atan2(P.pos.x - to.x, P.pos.z - to.z);
  if (def.with === 'boss') {
    if (s.bossAway || s.bossState !== 'office') return null;
    if (Math.abs(P.pos.x) < 1 && P.pos.z < 1.9) def.side === 'left' ? to.set(-0.95, 0, 1.75) : to.set(1.0, 0, 1.0); // side: left → 站你和珮珮姐中間，兩個人都有戲的時候鏡頭不用整個轉過去
     else to.set(Math.max(-2, Math.min(2, P.pos.x)), 0, Math.min(P.pos.z + 1.3, 3.5));
    const c = { person: s.boss, staff: true, ready: false, done: () => k.bossReturn(1200) };
    s.bossState = 'scene'; s.bossWalker.speed = 2;
    s.bossWalker.go([s.branch.anchors.bossDoor, new THREE.Vector3(-1, 0, 1.9), to], () => { s.bossWalker.yaw = face(); c.ready = true; });
    return c;
  }
  // seat：珮珮姐留在自己的座位上演，你在你的櫃檯看著她
  if (def.seat) {
    const at = s.coworker.group.position, c = { person: s.coworker, staff: true, ready: false };
    if (place) P.pos.set(0, 0, 1.05);
    if (!s.peipei?.borrow([at.clone()], Math.atan2(P.pos.x - at.x, P.pos.z - at.z), () => { c.ready = true; })) return null;
    c.done = () => s.peipei.giveBack([]);
    return c;
  }
  // 珮珮姐：午休站在流理台那邊跟你講話；平常走到你旁邊
  if (lunch) to.set(P.pos.x - 1.05, 0, P.pos.z + 0.1); else to.set(P.pos.x - 1.05, 0, Math.max(1.05, P.pos.z));
  const c = { person: s.coworker, staff: true, ready: false }, x = s.coworker.group.position.x, way = new THREE.Vector3(x, 0, 2.5);
  if (!s.peipei?.borrow([way, to], face(), () => { c.ready = true; })) return null;
  c.done = () => s.peipei.giveBack([way]);
  return c;
}

// cast.npc.staff：新進行員。從後場小跑步過來，站在櫃檯裡你的左手邊（你和珮珮姐中間），演完走回後場
export function callTrainee(s, k, def, place) {
  const P = s.player, home = s.branch.anchors.bossDoor;
  if (place) P.pos.set(0, 0, 1.05);
  if (s.trainee || Math.abs(P.pos.x) > 0.6 || P.pos.z < 0.5 || P.pos.z > 1.7 || s.peipei?.present === false) return null; // 你要在自己的櫃檯，珮珮姐要在座位上（她有台詞）
  const to = new THREE.Vector3(P.pos.x - 1.2, 0, P.pos.z - 0.32), aisle = [new THREE.Vector3(-4.4, 0, 2.4), new THREE.Vector3(-1.5, 0, 2.2)];
  const w = k.newStaff(lookOf(def.cast.npc)), c = { person: w.person, staff: true, ready: false, voice: 'm' };
  w.person.group.position.copy(home); w.speed = 2.6;
  const at = (q) => Math.atan2(q.x - to.x, q.z - to.z);
  c.turn = (q) => { const a = at(P.pos); w.yaw = q ? a + Math.atan2(Math.sin(at(q) - a), Math.cos(at(q) - a)) * 0.6 : a; }; // 對客人講話就轉過去，留一點側臉給你看
  w.go([...aisle, to], () => { c.turn(null); c.ready = true; });
  c.done = () => { w.speed = 1.5; w.leave = () => w.go([...aisle.slice().reverse(), home], () => k.dropStaff()); };
  return c;
}

export function cast(s, k, def, who) {
  if (who) return who.person ? who : s.crowd.list.find((c) => c.person === who) ?? { person: who };
  if (s.svc) k.endService({});
  const c = s.crowd.arrive(eventFor(s, def.cast.npc, def.id));
  if (/頭上推著老花眼鏡/.test(def.cast.npc.look?.outfit ?? '')) c.specs = glassesOn(c.person);
  if (c.seat) { c.seat.taken = null; c.seat = null; }
  c.path = []; c.onArrive = null; c.state = 'waiting';
  const keep = c.number; c.number = -1; // 插隊到最前面
  s.tutorialPicked = true; s.react.presses = [];
  k.callNext();
  c.number = keep; s.crowd.calledNumber = keep; s.hud.task(s.svc);
  const to = s.branch.anchors.custSpot;
  c.pos.set(to.x, 0, to.z - 2.2); c.person.group.rotation.y = 0;
  c.goTo([to], () => { c.state = 'at_window'; c.face(0); c.onAtWindow?.(c); });
  return c;
}

// 電話那頭的人自己走進來（媽寶的兒子）：再一步就輪到他的時候從門口進來，輪到他就走到講電話那個人身後
export class Kin {
  constructor(play) {
    this.play = play; this.s = play.s; this.here = false; this.wait = 0;
    const N = play.def.nodes;
    this.shows = new Set(Object.keys(N).filter((k) => (N[k].lines ?? []).some((l) => this.#live(l))));
    this.soon = new Set(Object.keys(N).filter((k) => [...(N[k].choices ?? []).map((c) => c.to), N[k].silence, N[k].to].some((t) => this.shows.has(t))));
  }
  #live(l) { return l.who === 'phone' && l.cam === 'two'; }
  cue(id) {
    if (!this.c && (this.soon.has(id) || this.shows.has(id))) {
      const s = this.s, npc = this.play.def.cast.phone, look = lookOf(npc);
      this.c = s.crowd.visitor(npc.look.arch, { who: npc.name, look });
      this.c.speed = 1.9; this.c.pos.set(1.2, 0, -15.5);
      const a = s.branch.anchors; this.c.goTo([a.entrance, ...s2(s, { pos: a.entrance }, new THREE.Vector3(1.5, 0, -5.2))], () => { this.c.face(0); this.c.person.setAction('idle'); });
    }
    if (this.shows.has(id) && !this.near) {
      this.near = true;
      const p = this.play.p.group.position, to = new THREE.Vector3(p.x + 0.62, 0, p.z - 0.72), c = this.c;
      c.speed = 2.1; c.goTo(s2(this.s, c, to), () => { this.here = true; c.face(Math.atan2(this.s.player.pos.x - to.x, this.s.player.pos.z - to.z)); c.person.setAction('idle'); });
    }
  }
  // 輪到他講了可是人還沒到：等他，最多 6 秒
  late(l, dt) {
    if (!this.#live(l) || this.here || (this.wait += dt) > 6) { if (this.#live(l)) this.here = true; return false; }
    return true;
  }
  done() { const c = this.c; this.c = null; if (c && !c.dead && c.state === 'visitor') this.s.crowd.leave(c); }
}
const s2 = (s, c, to) => s.crowd.aroundBelts(c.pos, s.crowd.route(c.pos, to));

// 插話的人在劇本裡有名有姓（cast.crowd.look）：開演就從門口進來，走到窗口客人左邊，兩個人都看得到
const MOB = { pay_4: 4 }; // 後面還跟著幾個人
export class Guest {
  constructor(play) {
    this.play = play; const s = this.s = play.s, npc = play.def.cast.crowd, a = s.branch.anchors;
    this.wait = 0; this.pals = [];
    this.c = s.crowd.visitor(npc.look.arch, { who: npc.name, look: lookOf(npc) });
    this.c.event.look = null;
    const at = a.custSpot, walk = (c, x, z, from) => {
      c.speed = 2.3; c.pos.set(from, 0, -15 - Math.abs(from) * 0.4);
      const to = new THREE.Vector3(x, 0, z);
      c.goTo([a.entrance, ...s.crowd.aroundBelts(a.entrance, s.crowd.route(a.entrance, to))], () => { c.face(Math.atan2(s.player.pos.x - x, s.player.pos.z - z)); c.person.setAction('idle'); });
    };
    walk(this.c, at.x - 0.82, at.z - 0.28, 0.6); // 站左邊：右邊會被你桌上的螢幕擋住
    for (let i = 0; i < (MOB[play.def.id] ?? 0); i++) { const c = s.crowd.visitor(['auntie', 'uncle', 'office', 'delivery'][i % 4]); this.pals.push(c); walk(c, at.x + 1.3 - i * 0.95, at.z - 1.5 - (i % 2) * 0.5, -1.2 + i * 0.8); }
  }
  get struck() { return this.c.dead || !!this.c.person._reel || !!this.c.person._fall; }
  // 輪到他講、人還在門口：等他走近，最多 7 秒
  late(l, dt) { return l.who === 'crowd' && !this.c.dead && this.c.path.length > 0 && this.c.pos.distanceTo(this.play.p.group.position) > 2.6 && (this.wait += dt) < 7; }
  done() { for (const c of [this.c, ...this.pals]) if (!c.dead && c.state === 'visitor') this.s.crowd.leave(c); }
}
