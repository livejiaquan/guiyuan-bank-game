// 沒人在理他們的時候，客人自己會有的小動作；對手戲上演時，後排看熱鬧的人的戲。跟著 rage.js 延後載入，時間跟遊戲的 dt。
// 平常五個：等太久腳打拍子、被叫到號跳起來、拍遍全身找印章、哈一口氣蓋下去、簽名簽到沒水甩筆。
// 看熱鬧：盯著看、錄影、咬耳朵、掩嘴偷笑；你贏了拍手。都不出聲講話，不搶對話。
// 參考：動物森友會的路人各做各的小事、GTA 街上有事時路人會停下來拿手機拍。
import * as THREE from 'three';
import '../characters/stage-moves.js';
import { LOW } from './quality.js';

const rnd = (a, b) => a + Math.random() * (b - a), pick = (L) => L[Math.floor(Math.random() * L.length)];
const CALM = new Set(['idle', 'phone', 'scroll', 'ticket', 'peek', 'rummage', 'check_watch', 'sigh', 'sit', 'sit_scroll', 'sit_ticket', 'sit_peek', 'sit_rummage', 'sit_check_watch', 'sit_sigh', 'sit_phone', 'sit_arms_crossed', 'nice_hum', 'nice_fuss', 'sit_nice_hum', 'sit_nice_fuss']);
const WON = /^left_(shamed|ashamed|loud|angry|caught)/; // 你把他講到走人
const OLD = new Set(['grandma']);
const v = new THREE.Vector3();

export class Habits {
  constructor(s) { this.s = s; this.busy = new Map(); this.next = 4; this.look = 1; this.seen = new WeakSet(); }

  dispose() { this.s.audio.hush = false; this.play = null; for (const b of this.busy.values()) b.prop?.removeFromParent(); this.busy.clear(); } // 換班：手上那顆章收掉
  tick(dt) {
    const s = this.s;
    for (const [c, b] of this.busy) { // 做完的放回去；中途被別的事叫走的就不管他
      const p = c.person, gone = c.dead || !s.crowd.list.includes(c) || p.action !== b.act && !b.walk;
      b.t -= dt; b.step?.(dt, b);
      if (gone || b.t <= 0) { this.busy.delete(c); b.off?.(); if (!gone) { if (!b.walk) p.setAction(b.then ?? (b.act.startsWith('sit_') ? 'sit' : 'idle')); if (b.gaze) p.lookAt(null); if (b.face) p.setExpression('neutral'); if (b.after) b.after(); } }
    }
    const P = this.play;
    if (P && (P.over || P.free)) { this.play = null; this.s.audio.hush = false; for (const [c, b] of this.busy) if (b.show && !b.clap) b.t = 0; }
    if (this.play) return void this.#audience(dt);
    if (s.react?.rage?.hot || s.police?.chasing || s.sceneplay || s.phase !== 'shift') return;
    this.#called(); this.#window(dt);
    if ((this.next -= dt) > 0) return;
    this.next = rnd(5, 9); const L = s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length && this.#free(c) && c.patience < 0.75);
    const c = pick(L); if (c) this.#do(c, c.person.action.startsWith('sit') ? 'sit_stage_tap' : 'stage_tap', rnd(3.5, 5.5));
  }
  #free(c) { return !this.busy.has(c) && !c.dead && !c.rage && !c.informing && !c.filming && CALM.has(c.person.action) && !c.person._reel && !c.person._fall && !c.person._talk; }
  #do(c, act, t, o = {}) { c.person.setAction(act); if (c.person.action !== act) return null; const b = { act, t, ...o }; this.busy.set(c, b); return b; }

  // ---------- 被叫到號 ----------
  #called() {
    for (const c of this.s.crowd.list) {
      if (c.state !== 'called' || this.seen.has(c)) continue; this.seen.add(c);
      if (OLD.has(c.event?.arch) || c.event?.protected || c.person.has('cane') || Math.random() < 0.4 || !c.path.length) continue;
      const sp = c.speed; c.speed = 0.05; c.person.setAction('stage_jump'); c.person.setExpression('happy'); // 先跳起來，落地再跑過去
      this.busy.set(c, { act: 'stage_jump', walk: true, t: 0.95, off: () => { c.speed = sp * 1.5; c.running = true; if (c.path.length) c.person.setAction('run'); c.person.setExpression('neutral'); } });
      const was = c.onArrive; c.onArrive = (x) => { c.speed = sp; was?.(x); };
    }
  }

  // ---------- 站在你窗口，等你辦的時候 ----------
  #window(dt) {
    const svc = this.s.svc, c = svc?.customer; if (!svc?.arrived || svc.scamPhone || !c?.goods || c.state !== 'at_window') return;
    if (this.at !== svc) { this.at = svc; this.wait = rnd(2.2, 3.6); this.plan = c.event?.arch === 'delivery' || Math.random() < 0.5 ? ['stage_pat', 'stage_seal'] : ['write', 'stage_dry', 'write']; }
    if (!this.plan.length || (this.wait -= dt) > 0 || (svc.warned ?? 0) > 0 || !this.#free(c) || this.s.director?.cur?.person === c.person) return;
    const act = this.plan.shift(); this.wait = act === 'write' && this.plan.length ? 0 : 0.05;
    const b = this.#do(c, act, { stage_pat: 2.2, stage_seal: 3.1, write: 1.9, stage_dry: 1.7 }[act]); if (!b) return;
    if (act === 'stage_seal') this.#seal(c, b);
    if (act === 'write') this.#hear('pen_scribble', c, 0.5); if (act === 'stage_pat') this.#hear('cloth_rustle', c, 0.6);
  }
  #hear(name, c, volume) { this.s.react.mayhem?.sound?.one?.('小動作:' + name, name, c.pos, { volume, gap: 0.6 }); }
  // 手上捏一顆木頭印章，蓋下去在單子上留一個紅印（掛在單子上，單子收走就一起不見；他的手還在櫃檯外面，不能印在手的位置）
  #seal(c, b) {
    const s = this.s, m = new THREE.Mesh(SEAL.g, SEAL.wood); s.scene.add(m); let t = 0, hit = false;
    b.step = (dt) => { t += dt; c.person.getHandPosition(m.position, 1); m.position.y -= 0.035; if (!hit && t > 1.42) { hit = true; const f = s.svc?.customer === c && s.svc.items.form; if (f?.parent) { const k = new THREE.Mesh(SEAL.mark, sealInk(s.svc.paper?.name ?? c.name)); k.rotation.set(-Math.PI / 2, 0, rnd(-0.12, 0.12)); k.position.set(0.06 + rnd(-0.003, 0.003), 0.0045, -0.0405 + rnd(-0.002, 0.002)); f.add(k); /* 蓋在戶名旁邊，不是櫃員核章處：那格要留給你 */ } this.#hear('stamp', c, 0.7); } };
    b.prop = m; b.off = () => m.removeFromParent();
  }

  // ---------- 對手戲的觀眾 ----------
  watch(play, node) {
    if (play.c.staff && play.def.slot === 'lunch') return; // 茶水間沒有觀眾
    this.play = play; this.quiet = this.s.audio.hush = play.def.kind === 'nice'; this.look = Math.min(this.look, 0.8);
    if (!this.quiet && WON.test(node.end?.outcome ?? '')) this.won = 0.9; // 他要被你講到走人了：先笑，最後拍手
  }
  #near() {
    const P = this.play, at = P.p.group.position;
    return this.s.crowd.list.filter((c) => c.person !== P.p && c !== P.guest?.c && c !== P.kin?.c && c.state === 'waiting' && !c.path.length && this.#free(c) && this.s.director?.cur?.person !== c.person && !P.acts?.pals.includes(c) && c.pos.distanceTo(at) < 9).sort((a, b) => a.pos.distanceTo(at) - b.pos.distanceTo(at));
  }
  #audience(dt) {
    const P = this.play, n = [...this.busy.values()].filter((b) => b.show).length;
    if (this.won > 0) { // 一起笑，走之前拍手
      if (P.bye || P.i >= (P.node?.lines?.length ?? 0) && !P.node?.choices && P.node?.end) { this.won = 0; for (const [, b] of this.busy) if (b.show) b.t = 0; this.clap = 0.05; return; }
      if ((this.won -= dt) <= 0) { this.won = 2.4; for (const c of this.#near().slice(0, LOW ? 3 : 5)) this.#show(c, 'stage_snicker', rnd(1.8, 2.6), 'happy'); this.#hear(pick(['laugh_small', 'snicker_1', 'snicker_2']), P.c, 0.55); }
      return;
    }
    if (this.clap > 0 && (this.clap -= dt) <= 0) { for (const c of this.#near().slice(0, 6)) { const b = this.#show(c, 'clap', rnd(2.4, 3.6), 'happy'); if (b) b.clap = true; } this.#hear('claps_few', P.c, 0.8); return; }
    if ((this.look -= dt) > 0 || n >= (LOW ? 3 : 4)) return;
    this.look = rnd(1.1, 2.2); const L = this.#near().slice(0, 7), c = pick(L); if (!c) return;
    if (this.quiet) { if (Math.random() < 0.5) this.#show(c, 'peek', rnd(3, 5), 'neutral'); return; } // 感人的段落：有人轉頭看一下，沒有人笑、沒有人拍
    const pal = L.find((o) => o !== c && o.pos.distanceTo(c.pos) < 1.4), r = Math.random();
    if (pal && r < 0.36) { this.#show(c, 'stage_whisper', 3, 'smug', pal); const b = this.#show(pal, 'stage_snicker', 3.2, 'happy', c); if (b) b.t += 0.3; if (Math.random() < 0.4) this.#hear('snicker_1', c, 0.3); }
    else if (r < 0.66 && !OLD.has(c.event?.arch)) this.#show(c, 'film', rnd(4, 7), 'smug');
    else if (r < 0.84) this.#show(c, 'stage_snicker', rnd(2, 3), 'happy');
    else this.#show(c, 'peek', rnd(2.5, 4), 'shocked');
  }
  #show(c, act, t, face, to = null) {
    const sit = c.person.action.startsWith('sit'), b = this.#do(c, sit ? 'sit_' + act : act, t, { show: true, gaze: true, face: true }); if (!b) return null;
    c.person.setExpression(face); c.person.lookAt(to ? to.person.getHeadPosition(v.clone()) : this.play.p.group.position.clone().setY(1.5)); if (!sit) { const q = to?.pos ?? this.play.p.group.position; c.face(Math.atan2(q.x - c.pos.x, q.z - c.pos.z)); }
    return b;
  }
}
const SEAL = { g: new THREE.CylinderGeometry(0.011, 0.011, 0.065, 10), wood: new THREE.MeshStandardMaterial({ color: 0x8a4b22, roughness: 0.45 }), mark: new THREE.PlaneGeometry(0.021, 0.021), red: null };
// 印章蓋出來的樣子：四個字的方章，從右邊那行開始唸（林金水印）。外國人的名字只蓋第一個字母
function sealInk(name) {
  const c = SEAL.c ??= Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d'), n = String(name ?? '').replace(/\s.*$/, ''), han = /^[\u4e00-\u9fff]{2,4}$/.test(n);
  g.clearRect(0, 0, 64, 64); g.strokeStyle = g.fillStyle = '#cf2018'; g.lineWidth = 5; g.strokeRect(4, 4, 56, 56); g.textAlign = 'center'; g.textBaseline = 'middle';
  if (han) { g.font = '900 25px "Noto Serif TC","PMingLiU",serif'; [...(n + '印章').slice(0, 4)].forEach((ch, i) => g.fillText(ch, i < 2 ? 45 : 19, i % 2 ? 46 : 20)); } else { g.font = '900 40px serif'; g.fillText((n[0] ?? '印').toUpperCase(), 32, 35); }
  SEAL.red ??= new THREE.MeshBasicMaterial({ map: Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); SEAL.red.map.needsUpdate = true; return SEAL.red;
}
