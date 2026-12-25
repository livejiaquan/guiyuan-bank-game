// 日報上那張監視器照片。聽事件簿：發生大事或好笑的事，等動作做到一半，從天花板的角度真的拍一張，把你也站進去（你平常只有兩隻手）。
// 每一類留一張，收班時照結局挑（pick）。說明文字跟著照片走，拍到誰就寫誰。沒有大事就用平常辦業務的那一張。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';
import { TODAY } from './today.js';
import { paperOf } from './endings.js';

const W = 640, H = 360, CLOSE = 15 * 60 + 30, V = () => new THREE.Vector3(), a = V(), b = V(), p = V(), dir = V();
const strip = (t) => t.replace(/（.*?）$/, '');
// 事件簿的種類 → [哪一類, 分數, 說明, 幾秒後拍, 你在做什麼]
const MOMENTS = {
  police_arrest: ['arrest', 110, () => '3 號行員，上銬', 0, 'hands_up'], police_catch: ['arrest', 108, () => '3 號行員，被請去會議室', 1.2, 'hands_up'],
  wp_kill: ['kill', 100, (e) => `${e.who} 服務提前終止`, 0.22, 'aim_gun'],
  gate_flatten: ['gate', 84, (e) => `鐵捲門壓到 ${e.who}`, 1.1, 'shrug'],
  rage_3: ['raid', 76, (e) => `${e.who} 正要進櫃檯`, 1.6, 'hands_up'], rage_hit: ['raid', 79, (e) => `${e.who} 已經進櫃檯了`, 0.15, 'cower'],
  knockdown: ['down', 75, (e) => strip(e.text), 0.45, 'throw_fwd'],
  throw_hit: ['hit', 55, (e) => strip(e.text), 0.12, 'throw_fwd'],
  filmed: ['film', 58, (e) => strip(e.text), 0.8, 'idle'],
  stamp_boss: ['stamp', 96, () => '林襄理的額頭，已蓋章', 0.35, 'talk', '林襄理'], stamp_coworker: ['stamp', 90, () => '珮珮姐的額頭，已蓋章', 0.35, 'talk', '珮珮姐'],
  wig_wear: ['wig', 98, () => '3 號行員，頭髮來源不明', 1.2, 'shrug', ''], wig_on: ['wig', 94, (e) => `${e.who}，換了髮型`, 0.8, 'talk'],
  boss_talk: ['boss', 45, () => '林襄理走出來了', 0.8, 'bow', '林襄理'],
  peipei_cover: ['nice', 62, () => '珮珮姐難得站起來', 0.6, 'talk', '珮珮姐'],
};
// 結局要配哪一類的照片：先找對得上結局的，沒有再看哪張分數最高
const FIT = { arrested: ['arrest'], guardian: ['scam', 'warm', 'care'], overnight: ['kill', 'arrest', 'gate', 'wig', 'down', 'hit'], viral: ['film', 'stamp', 'wig', 'down', 'hit'], legend: ['warm', 'scam', 'care', 'nice'], fund: ['wig', 'boss'], fired: ['wig', 'boss'] };

export class Cctv {
  constructor(shift) {
    this.s = shift; this.shots = {}; this.took = {}; this.wait = []; this.cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 60);
    this.hats = new Set(); shift.ledger.on(this.hear = (e) => this.#hear(e));
  }

  #hear(e) {
    const kind = e.kind.replace(/_more$/, ''), M = MOMENTS[kind];
    if (kind === 'throw_hit' && /額頭/.test(e.text)) return this.ask({ group: 'stamp', score: 78, caption: `${e.who} 的額頭，已蓋章`, who: e.who, delay: 0.3, pose: 'talk' });
    if (kind === 'scam_stopped') { const cop = /員警/.test(e.text); if (e.who) this.ask({ group: cop ? 'scam' : 'care', score: cop ? 82 : 60, caption: cop ? `員警陪 ${e.who} 講完電話，錢沒有匯出去` : `${e.who}，錢沒有匯出去`, who: e.who, delay: 0.2, pose: 'talk' }); return; }
    if (kind === 'scene' && ['with', 'both', 'kind_to_me', 'caught'].includes(paperOf(e))) return this.ask({ group: 'warm', score: 80, caption: `${e.who}，在 3 號櫃檯`, who: e.who, delay: 0, pose: 'talk' });
    if (M) this.ask({ group: M[0], score: kind === 'gate_flatten' && e.min >= CLOSE ? 44 : M[1], caption: M[2](e), who: M[5] ?? e.who, delay: M[3], pose: M[4], gun: kind === 'wp_kill' && /手槍/.test(e.text) ? 'pistol' : /霰彈/.test(e.text) ? 'shotgun' : null, ready: M[0] === 'arrest' && kind !== 'police_catch' ? () => this.s.police.chase?.act?.cues.has('c2') : null });
  }

  // 同一類最多拍兩次（每拍一次要多畫兩遍畫面），第二次比較好才換
  ask(o) {
    if (this.s.phase === 'ended' && o.group !== 'desk' || (this.took[o.group] ?? 0) >= 2 || this.wait.some((x) => x.group === o.group)) return;
    const person = this.#find(o.who); if (o.who && !person && o.group !== 'arrest') return; // 拍不到本人就不拍，照片不能跟說明對不上
    this.wait.push({ t: o.delay ?? 0.2, limit: 8, ...o, person });
  }

  #find(who) {
    const s = this.s; if (!who) return null;
    return { 林襄理: s.boss, 襄理: s.boss, 珮珮姐: s.coworker, 警衛阿龍: s.guard }[who] ?? s.crowd.list.find((c) => s.react.nameOf(c) === who || c.label === who || `A${c.number}` === who)?.person ?? s.react.mayhem.weapons?.after?.corpses.findLast((q) => q.who === who)?.p ?? null; // 倒下的人已經不在客人名單裡
  }

  tick(dt) {
    const s = this.s; for (const w of this.wait) { w.t -= dt; w.limit -= dt; }
    // 假髮飛起來那一下沒有記在事件簿，自己看
    for (const k of s.react.mayhem.bodies?.pickups ?? []) {
      if (!k.hat || this.hats.has(k.p)) continue; this.hats.add(k.p);
      if (k.p.mesh?.userData.headwear === 'wig') { const boss = k.person === s.boss, name = boss ? '林襄理' : s.react.nameOf(s.crowd.list.find((c) => c.person === k.person) ?? {}); if (boss || !/undefined/.test(name)) this.wait.push({ t: 0.2, limit: 3, group: 'wig', score: boss ? 97 : 92, caption: `${name} 的頭髮先走一步`, person: k.person, pose: 'throw_fwd', also: k.p.mesh }); }
    }
    const v = s.svc; if (!this.shots.desk && !this.wait.length && v?.arrived && v.stepIndex >= 1 && !s.sceneplay && !s.police.chasing) this.ask({ group: 'desk', score: 10, caption: `3 號櫃檯，正在辦 ${s.react.nameOf(v.customer)}`, who: s.react.nameOf(v.customer), delay: 1, pose: 'talk' });
  }

  // 收班：還沒拍過就拍你自己
  last() { if (!Object.keys(this.shots).length) { this.wait.length = 0; this.wait.push({ t: 0, limit: 3, group: 'desk', score: 5, caption: '3 號櫃檯，收班', pose: 'idle' }); } }
  pick(key) {
    const list = Object.values(this.shots), best = FIT[key]?.map((g) => this.shots[g]).find(Boolean) ?? list.sort((x, y) => y.score - x.score)[0];
    return best ? { cctvUrl: best.url, cctvCaption: best.caption, cctvGroup: best.group } : {};
  }

  // main.js 每畫完一格叫一次。拍的時候借同一塊畫布的一角畫，畫完馬上把原本的畫面補回去，玩家看不到
  after(renderer) {
    const i = this.wait.findIndex((w) => w.t <= 0 && (!w.ready || w.ready()) || w.limit <= 0); if (i < 0 || this.s.bail) return;
    const w = this.wait.splice(i, 1)[0]; if (w.ready && !w.ready()) return; // 等太久
    if (w.person && !w.person.group.parent) return;
    try { this.#take(w, renderer); } catch (e) { console.warn('[cctv]', e); }
  }

  #you(w) {
    const s = this.s, P = s.player.pos;
    this.me ??= createPerson({ seed: 303, role: 'teller' }); this.me.setShadow?.(false);
    const g = this.me.group, to = w.person?.group.position; g.position.set(P.x, 0, P.z);
    g.rotation.y = to && Math.hypot(to.x - P.x, to.z - P.z) > 0.3 ? Math.atan2(to.x - P.x, to.z - P.z) : s.player.yaw + Math.PI;
    this.me.setAction('idle'); this.me.setAction(w.pose ?? 'idle'); this.me.setExpression({ arrest: 'shocked', raid: 'shocked', kill: 'neutral', warm: 'happy', scam: 'happy', care: 'happy' }[w.group] ?? 'neutral');
    s.react.pranks?.dressMe(this.me); s.scene.add(g); for (let i = 0; i < 14; i++) this.me.update(1 / 30, i / 30); g.updateMatrixWorld(true);
    const model = w.gun && s.react.mayhem.weapons?.models?.[w.gun];
    if (model) { const m = this.gun = model.clone(); m.visible = true; m.scale.setScalar(1.35); m.traverse((o) => { o.visible = true; }); this.me.getHandPosition(m.position, 1); m.position.y += 0.05; const look = w.person ? w.person.getHeadPosition(b).setY(b.y - 0.3) : b.set(P.x, 1.4, P.z - 3); s.scene.add(m); m.lookAt(look); m.rotateY(Math.PI); m.updateMatrixWorld(true); }
  }

  // 看不看得到：玻璃不算擋住
  #clear(from, to) {
    const w = this.s.react.mayhem.world; if (!w?.ready) return true;
    let x = from.x, y = from.y, z = from.z;
    for (let n = 0; n < 5; n++) { const h = w.segment(x, y, z, to.x, to.y, to.z); if (!h || h.t > 0.97) return true; if (h.name !== 'glass') return false; const l = Math.hypot(to.x - h.x, to.y - h.y, to.z - h.z) || 1; x = h.x + (to.x - h.x) / l * 0.03; y = h.y + (to.y - h.y) / l * 0.03; z = h.z + (to.z - h.z) / l * 0.03; }
    return false;
  }

  // 找一個看得到兩個人的角度：繞著他們一圈，天花板下面
  #aim(w) {
    const you = this.me.getHeadPosition(V()); you.y -= 0.35;
    const him = w.person ? w.person.getHeadPosition(V()) : you.clone(); if (w.person) him.y = Math.max(0.35, him.y - 0.3);
    const both = him.distanceTo(you) < 7, mid = both ? him.clone().add(you).multiplyScalar(0.5) : him, pts = both ? [him, you] : [him], hair = w.also?.getWorldPosition(V()), face = w.person ? w.person.group.rotation.y : this.me.group.rotation.y, C = this.cam;
    if (hair) { pts.push(hair); him.lerp(hair, 0.35); } // 飛出去的假髮也要在畫面裡
    let best = -1, at = V();
    for (const r of [2.4, 3.1, 3.9]) for (const y of [2.25, 2.6]) for (let k = 0; k < 16; k++) {
      const t = k / 16 * Math.PI * 2; p.set(mid.x + Math.sin(t) * r, y, mid.z + Math.cos(t) * r);
      if (Math.abs(p.x) > 8.3 || p.z < -13.2 || p.z > 4.1 || (w.group === 'gate' && p.z < him.z + 1.4)) continue; // 鐵捲門：從大廳裡面往外拍，不要貼著門板
      const see = this.#clear(p, him), seeYou = !both || this.#clear(p, you); if (!see && !seeYou) continue;
      const front = Math.cos(t - face), spread = both ? 1 - Math.abs(dir.copy(him).sub(you).setY(0).normalize().dot(a.copy(mid).sub(p).setY(0).normalize())) : 0.5; // 從旁邊拍，兩個人才不會疊在一起
      const crowd = this.s.crowd.list.some((c) => c.person !== w.person && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 0.7) ? 1 : 0;
      const v = (see ? 6 : 0) + (seeYou ? 4 : 0) + front * 1.6 + spread * 2.2 - r * 0.25 - crowd * 2; if (v > best) { best = v; at.copy(p); }
    }
    if (best < 0) return false;
    C.position.copy(at); C.lookAt(mid); C.updateMatrixWorld(true);
    let half = 0.3; const inv = C.matrixWorldInverse.copy(C.matrixWorld).invert();
    for (const q of pts) { for (const [dy, dx] of [[0.65, 0.3], [-0.85, 0.3], [0, -0.4]]) { a.copy(q); a.y += dy; a.applyMatrix4(inv); const z = Math.max(0.4, -a.z); half = Math.max(half, Math.abs(a.y) / z, (Math.abs(a.x) + Math.abs(dx)) / z * H / W); } }
    C.fov = THREE.MathUtils.clamp(Math.atan(half) * 2 * 180 / Math.PI * 1.04, 26, 78); C.updateProjectionMatrix();
    return best >= 6;
  }

  #take(w, renderer) {
    const s = this.s, cam = s.camera, cv = renderer.domElement, off = [];
    this.#you(w); const hide = (o) => { if (o?.visible) { o.visible = false; off.push(o); } };
    try {
      if (!this.#aim(w)) return;
      for (const o of cam.children) hide(o); hide(s.ring); // 飄在鏡頭前的手、武器、黃圈圈
      s.scene.traverseVisible((o) => { if (o.isSprite && o.material.depthTest === false) off.push(o); }); for (const o of off) o.visible = false;
      const pr = renderer.getPixelRatio(), pw = Math.min(W, cv.width), ph = Math.round(pw * H / W), old = renderer.getViewport(new THREE.Vector4());
      renderer.setViewport(0, 0, pw / pr, ph / pr); renderer.setScissor(0, 0, pw / pr, ph / pr); renderer.setScissorTest(true); renderer.render(s.scene, this.cam);
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      g.filter = 'saturate(55%) brightness(88%) contrast(116%)'; g.drawImage(cv, 0, cv.height - ph, pw, ph, 0, 0, W, H); g.filter = 'none';
      renderer.setScissorTest(false); renderer.setViewport(old);
      if (this.#blank(c)) return; // 被什麼東西整個擋住：這張不要
      this.#print(g); this.took[w.group] = (this.took[w.group] ?? 0) + 1;
      this.shots[w.group] = { url: c.toDataURL('image/jpeg', 0.84), caption: w.caption, score: w.score, group: w.group };
    } finally {
      renderer.setScissorTest(false); for (const o of off) o.visible = true; this.me.group.removeFromParent(); this.gun?.removeFromParent(); this.gun = null;
      renderer.render(s.scene, cam);
    }
  }

  #blank(c) {
    const t = document.createElement('canvas'); t.width = 32; t.height = 18; const g = t.getContext('2d'); g.drawImage(c, 0, 0, 32, 18);
    const d = g.getImageData(0, 0, 32, 18).data; let sum = 0, sq = 0; for (let i = 0; i < d.length; i += 4) { const v = d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1; sum += v; sq += v * v; }
    const n = d.length / 4; return Math.sqrt(sq / n - (sum / n) ** 2) < 16;
  }

  // 掃描線、四角、時間：日期跟牆上的鐘一樣
  #print(g) {
    g.fillStyle = 'rgba(16,38,26,0.14)'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(0,0,0,0.15)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 2);
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3;
    for (const [x, y, dx, dy] of [[14, 14, 1, 1], [W - 14, 14, -1, 1], [14, H - 14, 1, -1], [W - 14, H - 14, -1, -1]]) { g.beginPath(); g.moveTo(x, y + dy * 20); g.lineTo(x, y); g.lineTo(x + dx * 20, y); g.stroke(); }
    const m = Math.min(this.s.minutes, CLOSE), two = (n) => String(Math.floor(n)).padStart(2, '0');
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(22, 20, 118, 28); g.fillRect(W - 236, 20, 214, 28);
    g.fillStyle = '#ff2a2a'; g.beginPath(); g.arc(36, 34, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = '900 16px monospace'; g.textBaseline = 'middle'; g.fillText('CAM-03', 50, 35); g.fillText(`${TODAY.roc} ${two(m / 60)}:${two(m % 60)}:${two((m * 60) % 60)}`, W - 226, 35);
  }

  dispose() { this.s.ledger.listeners = this.s.ledger.listeners.filter((f) => f !== this.hear); this.wait.length = 0; this.me?.group.removeFromParent(); this.me?.dispose(); this.me = null; }
}
