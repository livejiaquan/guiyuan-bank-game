// 找人來演。有指定人就用他；沒有的話從街上帶一個長相對的人，走幾步到窗口。
import * as THREE from 'three';

// 劇本裡寫給人看的打扮 → 模型做得到的樣子（characters/looks.js 的欄位）
const WEAR = [
  [/西裝/, { top: 'suit', topColors: ['#4a4650'], fabric: 'cloth', bottomColor: '#3a3740', hair: 'combover', tie: 1, width: 1.22 }],
  [/夾克/, { top: 'jacket', topColors: ['#6d6552'], fabric: 'cloth', feature: 'elder', hair: 'short', hairColors: ['#8d8a84'] }],
  [/新買的襯衫/, { skin: '#edb696', top: 'shirt', topColors: ['#f4f3ee'], topColor: '#f4f3ee', fabric: 'cloth', tucked: true, bottomColor: '#28314a', pants: 'slacks', accessories: [] }],
  [/識別證/, { accessories: ['lanyard', 'glasses'] }],
  [/花襯衫/, { fabric: 'floralB', accessories: ['bag'] }],
];
export function lookOf(look = {}) {
  const { arch, outfit = '', prop, ...own } = look, out = { expression: 'neutral' };
  for (const [re, w] of WEAR) if (re.test(outfit)) Object.assign(out, w);
  if (out.topColors) out.topColor = out.topColors[0];
  if (out.hairColors) out.hairColor = out.hairColors[0];
  if (out.tie) out.accessories = ['tie', ...(/錶/.test(outfit) ? ['watch'] : [])];
  if (/uncle|rich|guard|delivery/.test(arch)) out.wig = false;
  return { ...out, ...own };
}
const eventFor = (s, npc) => {
  const arch = npc.look?.arch ?? 'uncle', pool = s.deck.events.filter((e) => e.arch === arch && !e.protected && e.cat !== '關懷提問與阻詐');
  const e = pool[Math.floor(Math.random() * pool.length)] ?? s.deck.events.find((x) => !x.protected);
  return { ...e, arch, who: '', look: { ...lookOf(npc.look), female: npc.look?.female ?? (/媽|小姐|阿姨|嬤|姐|婦|女/.test(npc.name) && !/先生|小朋友/.test(npc.name)) } };
};

export function cast(s, k, def, who) {
  if (who) return who.person ? who : s.crowd.list.find((c) => c.person === who) ?? { person: who };
  if (s.svc) k.endService({});
  const c = s.crowd.arrive(eventFor(s, def.cast.npc));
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
    this.shows = new Set(Object.keys(N).filter((k) => N[k].lines.some((l) => this.#live(l))));
    this.soon = new Set(Object.keys(N).filter((k) => [...(N[k].choices ?? []).map((c) => c.to), N[k].silence, N[k].to].some((t) => this.shows.has(t))));
  }
  #live(l) { return l.who === 'phone' && l.cam === 'two'; }
  cue(id) {
    if (!this.c && (this.soon.has(id) || this.shows.has(id))) {
      const s = this.s, npc = this.play.def.cast.phone, look = { ...lookOf(npc.look), female: npc.look.female ?? false };
      this.c = s.crowd.visitor(npc.look.arch, { who: npc.name, look });
      this.c.speed = 1.9; this.c.pos.set(1.2, 0, -15.5);
      const a = s.branch.anchors; this.c.goTo([a.entrance, ...s.crowd.route(a.entrance, new THREE.Vector3(1.5, 0, -5.2))], () => { this.c.face(0); this.c.person.setAction('idle'); });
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
