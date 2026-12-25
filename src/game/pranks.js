// 你對同事做的事：章蓋在額頭上、撿走假髮、把客人請的東西分出去、推推看金庫門、隔著玻璃吵襄理、收班差一塊錢去找他。
// 跟 rage.js 一起延後載入，掛在 reactions.js 底下（react.pranks）。
// 規矩：做過的事留在畫面上（章留在臉上、假髮留在頭上），之後看到的人才有反應；沒有新錄音，只用錄好的句子，講過的就剩動作。長輩、移工、被騙的人、帶小孩的不能拿來玩。
// 參考：Untitled Goose Game（東西被拿走，主人會停下手邊的事來找）、女神異聞錄（送同事東西，看他喜不喜歡）。
import * as THREE from 'three';
import { COUNTER_TOP, WINDOWS_X } from '../scene/branch.js';
import { makeStampMark, makeOrangeBag, makeCoin, makeDmFlyer } from './props.js';
import { act } from './stage.js';
import { SAY } from './pranks-lines.js';

const V = (x, z) => new THREE.Vector3(x, 0, z), rnd = (a, b) => a + Math.random() * (b - a), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const KEEP = 150, SEE = 4.6, WIG_CUST = 60, WIG_STAFF = 45, FETCH = 55; // 章留多久、看得到的距離、假髮戴在別人頭上多久、你戴著多久他會來拿（秒）
const GIVE = /^(orange|snack|drink|cactus)$/;

export class Pranks {
  constructor(react) {
    this.r = react; const s = this.s = react.s;
    const v = this.vault = s.branch.root.children.find((o) => o.userData.wheel); // 金庫門：平常打不開，可是可以推
    if (v && !v.userData.interact) { v.userData.interact = { id: 'vault_door', label: '推推看金庫門' }; s.branch.interact.push(v); }
    this.#shredder(); s.ledger.on(this.hear = (e) => this.#hear(e)); this.clear();
  }

  clear() {
    for (const p of this.marks?.keys() ?? []) p.clearStamps?.();
    this.#undress(); this.wig = null; this.marks = new Map(); this.n = {}; this.t = 0; this.pushes = 0; this.spin = 0; this.deal = null; this.gifts?.forEach((m) => m.removeFromParent()); this.gifts = []; this.dms?.clear(); this.back = 0; this.fringe?.removeFromParent(); this.fringe = null;
    this.s.boss?.attachHeadwear?.();
  }

  // ---------- 誰 ----------
  #who(id) {
    const s = this.s;
    if (id === 'boss') return s.bossAway || !s.boss.group.visible ? null : { id, p: s.boss, name: '林襄理' };
    if (id === 'coworker') return s.coworker.group.visible ? { id, p: s.coworker, name: '珮珮姐' } : null;
    const c = id === 'customer' ? s.svc?.arrived && s.svc.customer : null; return c ? { id, p: c.person, name: this.r.nameOf(c), c } : null;
  }
  #down(p) { return p.dead || !!this.r.mayhem.bodies?.isDown?.(p); }
  #head(p) { return p.getHeadPosition(new THREE.Vector3()); }
  #line(p, name, set, o = {}) { const L = this.s.director.fresh(SAY[set]); if (!L.length || this.#down(p)) return null; this.r.say(p, name, L[0], { interrupt: true, tier: 'A', ...o }); return L[0]; }
  // 你和他中間隔著玻璃：回傳玻璃上那一點
  #glass(p) { const w = this.r.mayhem.world, a = this.s.camera.position, b = this.#head(p); if (!w?.ready) return null; const h = w.segment(a.x, a.y, a.z, b.x, b.y, b.z); return h?.name === 'glass' && h.t < 0.97 ? new THREE.Vector3(h.x, h.y, h.z) : null; }

  // ---------- 準星底下寫什麼、按下去做什麼（shift.js 先問這裡） ----------
  label(h) {
    const s = this.s, k = s.held?.kind; if (s.sceneplay?.on) return null;
    if (h.id === 'boss' && s.phase === 'audit' && this.deal && !this.deal.on) return '跟襄理說差 1 元';
    if (h.id === 'boss' && this.deal?.on) return ''; // 他正在撿：不要有字蓋在臉上，上面那一條已經寫「等他一下」
    if (h.id === 'vault_door') return this.pushes > 2 ? '再推一次金庫門' : '推推看金庫門';
    if (h.id === 'wig') return `撿起${this.#floor(h.obj)?.name ?? '假髮'}`;
    if (h.id === 'shredder') return k === 'wig' ? `把${this.wig?.name ?? '假髮'}送進碎紙機` : k === 'dm' ? '把 DM 碎掉' : '碎紙機';
    const w = this.#who(h.id); if (!w) return null;
    if (/^(stamp|reject_stamp)$/.test(k) && !w.c) return this.#glass(w.p) ? '蓋在玻璃上，對準他的臉' : `往${w.name}額頭蓋【退件】！`;
    if (k === 'wig') return this.wig?.owner === w.p ? `把假髮還給${w.name}` : w.c && this.r.isFragileCust(w.c) ? null : `幫${w.c ? '他' : w.name}戴上假髮`;
    if (!w.c && GIVE.test(k) && s.react.daily?.gift?.took) return `分給${w.name}`;
    return null;
  }

  use(h) {
    const s = this.s, k = s.held?.kind; if (s.sceneplay?.on) return false;
    if (!h) { if (k === 'wig') { this.#wear(); return true; } if (!s.held && this.wig?.at === 'me') { this.#offMe(); return true; } return false; }
    if (h.id === 'boss' && s.phase === 'audit' && this.deal) { if (!this.deal.on) this.#findCoin(); return true; }
    if (h.id === 'vault_door') { this.#push(); return true; }
    if (h.id === 'wig') { this.#grab(h.obj); return true; }
    if (h.id === 'shredder') { this.#shred(k); return true; }
    const w = this.#who(h.id); if (!w) return false;
    if (/^(stamp|reject_stamp)$/.test(k) && !w.c) { this.#stamp(w, k); return true; }
    if (k === 'wig' && !(w.c && this.r.isFragileCust(w.c))) { this.#dress(w); return true; }
    if (!w.c && GIVE.test(k) && s.react.daily?.gift?.took) { this.#give(w); return true; }
    return false;
  }

  // ---------- 章蓋在額頭上 ----------
  #stamp(w, kind) {
    const s = this.s, { p, name } = w, boss = w.id === 'boss', pane = this.#glass(p), text = kind === 'stamp' ? '核准' : '退件', at = this.#head(p);
    s.player.playHands('stamp', 0.4);
    if (pane) { // 蓋在玻璃上：章留在玻璃上，剛好在他臉的位置
      const m = makeStampMark(text); m.position.copy(pane).lerp(s.camera.position, 0.02); m.lookAt(s.camera.position); m.scale.setScalar(2.6); m.userData.noCollide = true; s.scene.add(m); this.gifts.push(m);
      s.audio.play('stamp', { at: pane }); s.ledger.log('stamp_glass', `隔著玻璃，把【${text}】蓋在林襄理臉的位置`, { who: '林襄理' }); this.r.k.drop(); return this.knock();
    }
    s.audio.play('stamp_face', { at }); p.stampFace(text, '#e01218', true); p.hit(at.clone().sub(s.camera.position).setY(0).normalize(), 0.4); this.r.k.drop();
    const n = this.n[w.id] = (this.n[w.id] ?? 0) + 1; this.marks.set(p, { t: 0, who: w, seen: new Set(), text, poll: 1.6 });
    s.ledger.log(`stamp_${w.id}`, `把【${text}】蓋在${name}的額頭上${n > 1 ? `，第 ${n} 次` : ''}`, { who: name, boss: boss ? 1 : 0, nth: n });
    s.witness('throw_hit', p.group.position, { radius: 7 });
    if (this.#down(p)) return;
    p.setExpression('shocked'); p.lookAt(at.clone().setY(at.y + 0.5).lerp(s.camera.position, 0.35)); // 先往上看自己的額頭
    if (!boss) { s.peipei.remember('stamped', -10, 30); s.peipei.flinch = Math.max(s.peipei.flinch, 5); }
    const calm = !boss || ['office', 'patrol_wait'].includes(s.bossState);
    if (calm) { p.setAction('idle'); p.setAction('stunned'); }
    this.r.later(1.3, () => {
      if (this.#down(p)) return; p.lookAt(s.camera.position); p.setExpression(n > 1 || !boss ? 'angry' : 'forced_smile'); if (calm) { p.setAction('idle'); p.setAction(boss ? 'arms_crossed' : 'angry_point'); }
      this.#line(p, name, boss ? 'bossStamp' : 'ppStamp', { mood: 'complain' });
    });
    this.r.later(5, () => { p.lookAt(null); if (!boss && s.peipei.present && p.action === 'angry_point') p.setAction('phone'); });
    if (boss) s.bossTimer = Math.min(s.bossTimer, 14); // 他不知道章還在，照樣出來巡
  }

  // 臉上有章的人走到哪，看得到的人就笑到哪；每個人只笑一次
  #marksTick(dt) {
    const s = this.s;
    for (const [p, m] of this.marks) {
      m.t += dt; if (!p.group.parent) { this.marks.delete(p); continue; }
      if (m.t > KEEP && !s.sceneplay?.on) { p.clearStamps(); this.marks.delete(p); act(p, 'stage_wipe', 'idle'); this.r.later(1.8, () => { if (p.action === 'stage_wipe') p.setAction(m.who.id === 'boss' ? 'arms_crossed' : 'idle'); }); continue; }
      if ((m.poll -= dt) > 0 || s.sceneplay?.on || this.r.rage?.hot || this.#down(p) || !p.group.visible) continue; m.poll = 1.4;
      const o = this.#onlooker(p, m.seen); if (o) { m.seen.add(o.p); this.#laugh(o, p, m); }
    }
  }
  // 附近還沒看過的人：等候的客人、阿龍、同事、員警
  #onlooker(p, seen) {
    const s = this.s, g = p.group.position, ok = (q) => q && q !== p && !seen.has(q) && q.group.visible && !this.#down(q) && flat(q.group.position, g) < SEE;
    if (!s.bossAway && ok(s.boss) && s.bossState !== 'vault') return { p: s.boss, name: '林襄理', id: 'boss' };
    if (ok(s.coworker) && s.peipei.present && !s.peipei.busy) return { p: s.coworker, name: '珮珮姐', id: 'coworker' };
    if (ok(s.guard) && !this.r.guardBusy) return { p: s.guard, name: '警衛阿龍', id: 'guard' };
    const cop = s.police.officers.find(ok); if (cop) return { p: cop, id: 'cop' };
    const c = s.crowd.list.find((x) => ok(x.person) && !x.rage && !x.informing && !x.scared && (x.state === 'waiting' && (x.person.speed ?? 0) < 0.3 || x === s.svc?.customer && s.svc.arrived)); return c ? { p: c.person, name: this.r.nameOf(c), id: 'cust', c } : null;
  }
  #laugh(o, p, m) {
    const s = this.s, q = o.p, was = q.action, was2 = o.c?.idleAction, mark = m.text === '退件';
    q.lookAt(this.#head(p)); q.setExpression(o.id === 'boss' ? 'shocked' : 'happy');
    q.setAction(o.id === 'guard' ? 'salute' : o.id === 'cop' ? 'sigh' : o.id === 'boss' ? 'peek' : o.c && m.seen.size % 3 === 0 ? 'film' : 'stage_snicker');
    if (o.id !== 'boss' && o.id !== 'cop' && o.id !== 'guard') this.r.later(0.4, () => s.audio.play(['snicker_1', 'snicker_2'][m.seen.size % 2], { at: this.#head(q), volume: 0.6 }));
    if (o.id === 'guard') this.#line(q, o.name, 'guard', { tier: 'B', interrupt: false });
    else if (o.c && mark && !m.read) { const v = o.c.voice, l = s.director.fresh(SAY.see.filter((t) => s.spoken.has(t, { speaker: v })))[0]; if (l && !this.r.isFragileCust(o.c)) { m.read = true; this.r.say(q, o.name, l, { tier: 'B', interrupt: false, mood: 'cheerful' }); } }
    if (!m.logged && o.c) { m.logged = true; s.ledger.log('stamp_seen', `${m.who.name}頂著額頭上的【${m.text}】走來走去，${o.name} 在旁邊偷笑`, { who: m.who.name }); }
    this.r.later(2.6, () => { q.lookAt(null); if (q.action === was || this.#down(q)) return; if (/^(salute|sigh|peek|film|stage_snicker)$/.test(q.action)) q.setAction(o.c ? was2 ?? 'idle' : o.id === 'cop' ? 'idle' : was); });
  }

  // ---------- 隔著玻璃吵襄理 ----------
  // 東西砸在襄理室的玻璃上、章蓋在玻璃上。回傳 false：他不在裡面
  knock() {
    const s = this.s, b = s.boss; if (s.bossAway || s.bossState !== 'office' || s.bossBusy || this.#down(b)) return false;
    const n = this.n.glass = (this.n.glass ?? 0) + 1; if (n > 1 && this.t < (this.knockAt ?? 0)) return true; this.knockAt = this.t + 2.5;
    b.hit(new THREE.Vector3(0, 0, 1), 0.25); b.setExpression('shocked'); b.lookAt(s.camera.position); b.setAction('idle'); b.setAction(['stunned', 'angry_point', 'scold'][Math.min(2, n - 1)]);
    this.r.later(0.7, () => { b.setExpression(n > 1 ? 'furious' : 'angry'); this.#line(b, '林襄理', 'glass', { mood: 'complain' }); });
    s.ledger.log('boss_glass', ['隔著玻璃吵林襄理，他整個人跳起來', '又隔著玻璃吵林襄理，他站起來指著你', '隔著玻璃吵林襄理第三次'][Math.min(2, n - 1)], { who: '林襄理', boss: n > 1 ? 1 : 0 });
    this.r.later(3.6, () => { if (s.bossState === 'office') { b.setAction('arms_crossed'); b.lookAt(null); } if (n === 3) s.bossTimer = 0; }); // 第三次：他自己走出來
    return true;
  }

  // ---------- 假髮 ----------
  // 掉在地上、桌上的假髮（bodies.js 的 pickups）
  #floor(mesh) { const k = this.r.mayhem.bodies?.pickups.find((q) => q.hat && q.t < 0 && q.p.mesh === mesh); return k && { k, name: k.person === this.s.boss ? '林襄理的假髮' : '假髮' }; }
  objs() {
    const L = []; for (const k of this.r.mayhem.bodies?.pickups ?? []) { const m = k.p.mesh; if (!k.hat || k.t >= 0 || m?.userData.headwear !== 'wig' || !m.parent) continue; m.userData.interact ??= { id: 'wig', label: '撿起假髮' }; L.push(m); } return L;
  }
  #grab(mesh) {
    const s = this.s, k = this.r.mayhem.bodies.claimHat(mesh); if (!k) return; const boss = k.person === s.boss, c = s.crowd.list.find((x) => x.person === k.person);
    const raw = mesh.userData.raw ?? mesh; raw.removeFromParent(); this.wig = { mesh: raw, owner: k.person, name: boss ? '林襄理的假髮' : `${c ? this.r.nameOf(c) + ' 的' : ''}假髮`, at: 'hand', t: 0 };
    this.#hold(); s.player.playHands('grab'); s.audio.play('cloth_rustle', { volume: 0.7 });
    s.ledger.log('wig_take', `把${this.wig.name}撿走了`, { who: boss ? '林襄理' : '', boss: boss ? 1 : 0 });
    if (!this.told) { this.told = true; s.hud.toast(s.isTouch ? '點空的地方戴在自己頭上，點人幫他戴上' : '對著空的地方按 E：戴在自己頭上。對著人按 E：幫他戴上', '', 4200); }
    if (boss && !this.#down(k.person)) { act(k.person, 'stage_pat', 'peek'); k.person.setExpression('shocked'); this.r.later(1.4, () => { if (this.wig?.owner === k.person) this.#line(k.person, '林襄理', 'bald', { mood: 'scared' }); }); }
  }
  #copy() { const m = this.wig.mesh.clone(); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.setScalar(1); m.visible = true; m.userData = { headwear: 'wig' }; return m; }
  #hold() { const g = new THREE.Group(), m = this.#copy(); m.scale.setScalar(0.62); m.rotation.set(-0.35, 0.5, 0); g.add(m); this.wig.held = g; this.wig.at = 'hand'; this.wig.t = 0; this.s.hand.to({ item: { kind: 'wig', mesh: g, name: '假髮' } }); }
  meshFor(kind) { if (kind !== 'wig' || !this.wig) return null; const m = this.#copy(); m.userData.raw = this.wig.mesh; return m; }
  // 假髮在原主人頭上的位置，套到別人頭上
  #fit(p) {
    const own = this.wig.owner, L = own._parts?.loosePiece('headwear'), head = p._model.head, m = this.#copy(); if (!L) return null;
    own.group.updateMatrixWorld(true); const M = new THREE.Matrix4().makeTranslation(L.offset.x, L.offset.y, L.offset.z).premultiply(L.bone.matrixWorld).premultiply(new THREE.Matrix4().copy(own._model.head.matrixWorld).invert());
    M.decompose(m.position, m.quaternion, m.scale); m.position.y += 0.004; m.scale.multiplyScalar(1.17); m.name = 'borrowed_wig'; head.add(m); return m;
  }
  #undress() { this.wig?.on?.removeFromParent(); if (this.wig) this.wig.on = null; }
  dressMe(me) { me._model.head.getObjectByName('borrowed_wig')?.removeFromParent(); if (this.wig?.at === 'me') this.#fit(me); } // cctv.js：監視器拍到的你

  #wear() {
    const s = this.s, w = this.wig; if (!w) return; this.r.k.clearHeld(); Object.assign(w, { at: 'me', t: 0 }); s.audio.play('cloth_rustle', { volume: 0.8 });
    // 自己看得到的只有額頭前面垂下來的一排瀏海
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192; const x = cv.getContext('2d'); x.lineCap = 'round';
    for (let i = 0; i < 420; i++) { const u = Math.random(), a = u * 1024, len = 60 + 80 * Math.abs(u - 0.5) + 46 * Math.sin(u * 37) ** 2 + rnd(0, 22), bend = (u - 0.42) * 70 + rnd(-10, 10), g = x.createLinearGradient(0, 0, 0, len), c = 22 + (i * 7) % 22; g.addColorStop(0, `rgb(${c},${c - 4},${c - 6})`); g.addColorStop(0.8, `rgba(${c},${c - 4},${c - 6},0.95)`); g.addColorStop(1, `rgba(${c},${c - 4},${c - 6},0)`); x.strokeStyle = g; x.lineWidth = rnd(3, 8); x.beginPath(); x.moveTo(a, -8); x.quadraticCurveTo(a + bend * 0.2, len * 0.55, a + bend, len); x.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const f = this.fringe = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.1), new THREE.MeshBasicMaterial({ map: tex, depthTest: false, transparent: true })); f.renderOrder = 18; s.camera.add(f); this.#fringeAt();
    s.ledger.log('wig_wear', `把${w.name}戴在自己頭上`, { who: w.owner === s.boss ? '林襄理' : '', boss: w.owner === s.boss ? 1 : 0 }); s.hud.toast('大小剛剛好', '', 2200);
    this.seen = new Set();
  }
  #fringeAt() { const c = this.s.camera, f = this.fringe; if (!f) return; const h = Math.tan(c.fov * Math.PI / 360) * 0.24, k = Math.max(0.6, h * c.aspect / 0.29); f.scale.set(k, Math.min(1.1, k), 1); f.position.set(0, h - 0.03 * f.scale.y, -0.24); }
  #offMe() { this.fringe?.removeFromParent(); this.fringe = null; this.#hold(); this.s.audio.play('cloth_rustle', { volume: 0.6 }); }

  #dress(w) {
    const s = this.s, W = this.wig, { p, name, c } = w; this.r.k.clearHeld(); s.player.playHands('grab'); s.audio.play('cloth_rustle', { at: this.#head(p) });
    if (p === W.owner) return this.#home(name, true);
    if (!(W.on = this.#fit(p))) return this.#home(); Object.assign(W, { at: 'on', t: 0, w }); p.nudge?.('head', 1.2, 0, 0); p.setExpression('shocked'); this.seen = new Set([p]);
    s.ledger.log('wig_on', `把${W.name}戴到 ${name} 頭上`, { who: name, boss: W.owner === s.boss ? 1 : 0 });
    if (c) { // 客人：脾氣好的笑出來，脾氣大的照被惹到算
      const hot = !this.r.daily?.is(c) && this.r.custTraits(c).temper >= 0.6;
      if (hot) this.r.later(0.8, () => { if (c.person === p && s.svc?.customer === c) this.r.onPoke(c); }); else this.r.later(0.8, () => { p.setExpression('happy'); act(p, 'cheer', 'wave'); s.audio.play('laugh_small', { volume: 0.6 }); this.r.later(2.4, () => { if (s.svc?.customer === c) p.setAction('idle'); }); });
      return;
    }
    if (w.id === 'coworker') { s.peipei.flinch = Math.max(s.peipei.flinch, 4); this.r.later(1, () => { p.lookAt(s.camera.position); p.setExpression('smug'); if (!this.#line(p, name, 'ppWig', { mood: 'complain' })) p.setAction('sigh'); }); this.r.later(4, () => { p.lookAt(null); if (s.peipei.present && !s.peipei.busy) p.setAction('phone'); }); }
  }
  // 戴回原主人頭上。by：你親手還的
  #home(name, by) {
    const s = this.s, W = this.wig, p = W?.owner; if (!W) return; this.#undress(); this.fringe?.removeFromParent(); this.fringe = null; this.wig = null;
    if (!p.group.parent) return; this.r.mayhem.bodies.rehat(p); if (!by) return;
    p.setExpression('shocked'); p.lookAt(p.group.position.clone().add(new THREE.Vector3(-2, 1.5, 1))); this.r.later(0.8, () => p.lookAt(p.group.position.clone().add(new THREE.Vector3(2, 1.5, 1)))); // 左右看有沒有人看到
    this.r.later(1.6, () => { p.lookAt(s.camera.position); p.setExpression('polite'); if (p === s.boss) this.#line(p, name, 'back'); act(p, 'nice_nod', 'idle'); }); this.r.later(3.6, () => { p.lookAt(null); if (p === s.boss && p.action === 'nice_nod') p.setAction('arms_crossed'); });
    s.ledger.log('wig_back', `把假髮還給${name}，他左右看了一下才戴回去`, { who: name }); if (p === s.boss) s.bossHeat = Math.max(0, s.bossHeat - 1);
  }
  #wigTick(dt) {
    const s = this.s, W = this.wig; if (!W) return; W.t += dt; if (!W.owner.group.parent) { this.#undress(); this.fringe?.removeFromParent(); this.fringe = null; if (s.held?.kind === 'wig') this.r.k.clearHeld(); this.wig = null; return; }
    if (W.at === 'hand' && s.held?.mesh !== W.held) { // 離手了：丟出去的，主人自己去撿；被別的東西換掉的，直接還他
      const p = s.projectiles.list.findLast((q) => q.kind === 'wig' && q.life < 1.5); if (p) { p.mesh.userData.headwear = 'wig'; p.mesh.userData.raw = W.mesh; p.ttl = 45; this.r.mayhem.bodies.pickups.push({ person: W.owner, hat: true, back: true, p, at: this.r.mayhem.clock + 9, t: -1 }); this.wig = null; } else if (W.t > 0.3) this.#home(); return;
    }
    if (W.at === 'me') { this.#fringeAt(); this.#stares(dt, s.player.pos, s.camera.position); if (W.t > FETCH && W.owner === s.boss) this.#fetch(); return; }
    if (W.at !== 'on') return; const p = W.w.p, c = W.w.c; this.#stares(dt, p.group.position, this.#head(p));
    if (c && /leaving|gone/.test(c.state) && !W.out) { W.out = true; s.ledger.log('wig_gone', `${W.w.name} 戴著${W.name}走出銀行，沒有人攔他`, { who: W.w.name }); } // 戴著走掉：不還了
    if (c ? !p.group.parent : W.t > WIG_STAFF && !s.sceneplay?.on) { if (c) { this.#undress(); this.wig = null; } else { act(p, 'stage_fling', 'idle'); s.audio.play('cloth_rustle', { at: this.#head(p) }); this.#home(); } }
  }
  // 看到有人戴著襄理的頭髮：轉頭、偷笑，一個人一次
  #stares(dt, pos, eye) {
    if ((this.stareT = (this.stareT ?? 1) - dt) > 0 || this.r.rage?.hot || this.s.sceneplay?.on) return; this.stareT = 1.6; const o = this.#onlooker({ group: { position: pos } }, this.seen ??= new Set()); if (!o) return; this.seen.add(o.p);
    const s = this.s, q = o.p, was = q.action; q.lookAt(eye); q.setExpression(o.id === 'boss' ? 'shocked' : 'happy'); q.setAction(o.id === 'boss' ? 'stage_pat' : o.id === 'cop' ? 'sigh' : o.c && this.seen.size % 3 === 0 ? 'film' : 'stage_snicker'); if (o.id !== 'boss' && o.id !== 'cop') s.audio.play(['snicker_1', 'snicker_2'][this.seen.size % 2], { at: this.#head(q), volume: 0.55 });
    if (o.id === 'guard') this.#line(q, o.name, 'guard', { tier: 'B', interrupt: false });
    this.r.later(2.8, () => { q.lookAt(null); if (/^(stage_pat|sigh|film|stage_snicker)$/.test(q.action)) q.setAction(o.c ? o.c.idleAction ?? 'idle' : o.id === 'cop' ? 'idle' : was); });
  }
  // 你戴太久：他頂著光頭走過來，當著客人的面拿回去
  #fetch() {
    const s = this.s, b = s.boss, W = this.wig; if (s.bossAway || s.bossState !== 'office' || s.bossBusy || s.phase !== 'shift' || s.sceneplay?.on || s.police?.chasing || this.r.rage?.hot || this.#down(b)) return;
    s.bossState = 'summoned'; s.bossWalker.speed = 1.9; const x = THREE.MathUtils.clamp(s.player.pos.x, -2, 2);
    s.bossWalker.go([s.branch.anchors.bossDoor, V(-2, 2.6), V(x - 0.75, Math.min(s.player.pos.z + 0.55, 3))], () => {
      b.lookAt(s.camera.position); s.bossWalker.yaw = Math.atan2(s.player.pos.x - b.group.position.x, s.player.pos.z - b.group.position.z); b.setExpression('forced_smile'); act(b, 'stage_offer', 'talk'); // 手伸出來
      this.r.later(1.8, () => { if (this.wig === W && W.at === 'me') { s.audio.play('cloth_rustle', { volume: 0.8 }); this.#home('林襄理', false); this.#line(b, '林襄理', 'back'); s.ledger.log('wig_back', '林襄理頂著光頭走到櫃檯，從你頭上把頭髮拿回去', { who: '林襄理' }); } b.setAction('arms_crossed'); });
      this.r.later(4.4, () => { b.lookAt(null); this.r.k.bossReturn(0); });
    }, 'idle');
  }

  // ---------- 碎紙機（垃圾桶旁邊） ----------
  #shredder() {
    const s = this.s, old = s.branch.interact.find((o) => o.userData.interact?.id === 'shredder'); if (old) { this.shredBox = old; old.position.x = 1.98; return; } // 分行整場只有一間：再上一班用原來那台
    const g = this.shredBox = new THREE.Group(), std = (color, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, roughness });
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    add(new THREE.BoxGeometry(0.34, 0.46, 0.26), std(0x3a4046), 0, 0.23, 0); add(new THREE.BoxGeometry(0.37, 0.13, 0.29), std(0x1d2125, 0.35), 0, 0.525, 0); add(new THREE.BoxGeometry(0.25, 0.012, 0.022), std(0x050505), 0, 0.592, 0);
    add(new THREE.BoxGeometry(0.2, 0.24, 0.01), std(0xc9d6d2, 0.3), 0, 0.24, -0.131); add(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 10), new THREE.MeshBasicMaterial({ color: 0x35d07f }), 0.13, 0.593, -0.09);
    g.position.set(1.98, 0, 1.36); g.userData.interact = { id: 'shredder', label: '碎紙機' }; s.scene.add(g); s.branch.interact.push(g);
  }
  #shred(kind) {
    const s = this.s, at = this.shredBox.position.clone().setY(0.6), W = this.wig;
    if (kind !== 'wig' && kind !== 'dm') { s.audio.play('o_plastic_1', { at }); s.hud.toast('碎紙機是空的，等一張它消化得了的東西', '', 2200); return; }
    this.r.k.clearHeld(); s.player.playHands('grab'); s.audio.play('counting_machine', { at, rate: 0.62, volume: 1 }); this.r.later(0.3, () => s.audio.play('paper_flutter', { at, volume: 0.8 }));
    // 絞成一條一條：從上面慢慢沉下去，下面跑出碎條
    const m = kind === 'wig' ? this.#copy() : new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.18), new THREE.MeshStandardMaterial({ color: 0xffd21f, side: THREE.DoubleSide })); if (kind === 'wig') m.scale.setScalar(0.7); m.position.copy(at).setY(0.66); s.scene.add(m);
    const bits = Array.from({ length: 16 }, (_, i) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.1, 0.004), new THREE.MeshStandardMaterial({ color: kind === 'wig' ? 0x1f1916 : 0xf0cf3a, roughness: 1 })); b.position.set(at.x + rnd(-0.12, 0.12), 0.012 + i * 0.003, at.z - 0.17 - rnd(0, 0.16)); b.rotation.set(Math.PI / 2, rnd(0, 6), rnd(-0.3, 0.3)); b.visible = false; s.scene.add(b); this.gifts.push(b); return b; });
    for (let i = 0; i < 16; i++) this.r.later(0.15 + i * 0.09, () => { m.position.y -= 0.018; m.scale.y *= 0.88; this.shredBox.position.x = 1.98 + (i % 2 ? 0.004 : -0.004); bits[i].visible = true; if (i === 15) { m.removeFromParent(); this.shredBox.position.x = 1.98; } });
    if (kind !== 'wig') { s.ledger.log('dm_shred', '把協銷 DM 送進碎紙機', { boss: 1 }); return; }
    this.wig = null; const p = W.owner, boss = p === s.boss; s.ledger.log('wig_shred', `把${W.name}送進碎紙機`, { who: boss ? '林襄理' : '', boss: boss ? 3 : 0 });
    if (boss) this.r.later(1.9, () => { if (this.#down(p) || s.bossAway) return; p.setExpression('crying'); act(p, 'stage_pat', 'beg'); p.lookAt(s.camera.position); this.#line(p, '林襄理', 'bald', { mood: 'sad' }); this.r.later(4, () => { p.lookAt(null); if (/stage_pat|beg/.test(p.action)) p.setAction('arms_crossed'); p.setExpression('sad'); }); });
  }

  // ---------- 客人請的東西，分給同事 ----------
  #give(w) {
    const s = this.s, D = this.r.daily, q = D.gift, { p, name } = w, boss = w.id === 'boss'; if (!q || this.#down(p)) return;
    const what = q.g.name, from = q.name, one = q.g.one ?? q.g.make; D.spend(); s.player.playHands('grab'); s.audio.play('paper', { volume: 0.5 });
    const m = one(); s.scene.add(m); this.gifts.push(m); p.setExpression('happy'); p.lookAt(s.camera.position);
    p.getHandPosition(m.position, 1); this.r.later(0.9, () => { if (boss) m.position.set(-6.85, 0.755, 3.55); else m.position.set(WINDOWS_X[1] + 0.34, COUNTER_TOP + 0.053, 0.12); });
    const l = this.#line(p, name, boss ? 'bossGift' : 'ppGift', { mood: boss ? 'complain' : 'cheerful' });
    if (boss) { p.lookAt(p.group.position.clone().add(new THREE.Vector3(-2, 1.5, -1))); this.r.later(1.4, () => p.lookAt(p.group.position.clone().add(new THREE.Vector3(2, 1.5, -1)))); this.r.later(3.2, () => { p.lookAt(null); p.setExpression('polite'); if (s.bossState === 'office') { p.setAction('idle'); p.setAction('eat'); this.r.later(4, () => { if (p.action === 'eat') p.setAction('arms_crossed'); }); } }); s.bossHeat = Math.max(0, s.bossHeat - 1); }
    else { s.peipei.remember('gift', 14, 60); s.peipei.hold = Math.max(s.peipei.hold, 6); this.r.later(1.2, () => { p.lookAt(null); if (s.peipei.present && !s.peipei.busy) { p.setAction('idle'); p.setAction('eat'); } }); }
    s.ledger.log(boss ? 'share_boss' : 'share_peipei', `把${from ? from + (q.c ? ' ' : '') + '給的' : ''}${what}分給${name}${boss ? '，他左右看了一下才收' : l ? `：「${l}」` : ''}`, { who: name });
  }
  #hear(e) { // 常客阿嬤那場戲演完：她說好的「一顆給你，一顆給那個很懶的小姐」真的放在桌上
    if (e.kind !== 'scene' || e.scene !== 'regular_grandma' || /ignored|angry/.test(e.outcome ?? '')) return;
    this.r.later(0.6, () => { const D = this.r.daily; if (D && !D.gift && !this.s.gift) D.oranges(e.who ?? '常客阿嬤', 2); });
  }

  // ---------- 金庫門 ----------
  #push() {
    const s = this.s, v = this.vault, at = new THREE.Vector3(6.6, 1.2, 4.4), n = ++this.pushes; if (s.absurd?.cur?.id === 'vault') return;
    s.player.playHands('press', 0.5); s.player.shake?.(0.25, 0.03); s.audio.play(n % 2 ? 's_metal_1' : 's_metal_2', { at, volume: 1 }); this.spin = n === 1 ? 0.4 : 3.2 + Math.min(4, n); // 轉盤會轉，門不會動
    if (n === 1) { s.hud.toast('推不動。轉盤倒是很好轉', '', 2600); if (s.peipei.present) this.r.later(1.1, () => { s.coworker.lookAt(s.camera.position); this.#line(s.coworker, '珮珮姐', 'vault', { mood: 'complain' }); this.r.later(2.6, () => s.coworker.lookAt(null)); }); s.ledger.log('vault_push', '推了推大金庫的門，沒有推開'); return; }
    if (n === 2 && s.bossAway) { this.r.later(1.4, () => { const [l] = s.director.fresh(SAY.vaultBoss); if (l) s.voice.say({ tier: 'A', name: '林襄理', speaker: 'boss', text: l, at }); }); s.hud.toast('敲了兩下。裡面有人', '', 2600); return; }
    if (n === 2) { s.hud.toast('轉盤轉了三圈，喀，又自己轉回來', '', 2600); this.r.later(1.5, () => { this.spin = -5; s.audio.play('s_metal_1', { at, volume: 0.8 }); }); return; }
    if (n === 3 && !this.r.guardBusy && !s.guard.dead) { act(s.guard, 'angry_point', 'wave'); s.guard.lookAt(s.camera.position); this.#line(s.guard, '警衛阿龍', 'vaultGuard', { mood: 'complain' }); this.r.later(3, () => { s.guard.lookAt(null); s.guard.setAction('arms_crossed'); }); return; }
    if (n === 4) { s.hud.toast('你用肩膀撞了一下。門沒事，肩膀有事', '', 2800); s.player.shake?.(0.5, 0.08); s.audio.play('thud_body', { at }); s.ledger.log('vault_push', '用肩膀撞金庫門，門沒事'); return; }
    if (n === 6) s.hud.toast('旁邊有一張小紙條：拉', '', 3200); // 其實也拉不開
  }

  // ---------- 差一塊錢 ----------
  // 珮珮姐講過那段往事，這天又剛好差一元：不藏硬幣，襄理會走到辦公室門口等你開口
  coinReady() { const s = this.s; return !!s.scenes?.flags.has('peipei_coin') && !s.bossAway && !this.#down(s.boss) && s.boss.group.visible; }
  coinDeal(found) {
    const s = this.s, b = s.boss, g = new THREE.Group(), glint = new THREE.Object3D(); g.add(glint); this.deal = { on: false, found }; s.bossBusy = true; s.bossState = 'coin'; s.bossWalker.speed = 1.1;
    this.r.later(3, () => s.bossWalker.go([s.branch.anchors.bossDoor, V(-4.2, 1.75)], () => { s.bossWalker.yaw = Math.PI / 2; b.setAction('arms_crossed'); b.setExpression('neutral'); }, 'arms_crossed'));
    return { mesh: g, glint, ping: 1e9, deal: true, goal: '差一塊錢。去找林襄理', spot: { where: '襄理腳邊' }, hint: '珮珮姐傳訊息：「差一塊喔。……去問襄理啦。」', note: '襄理從地上撿到的', log: '帳差的 1 元，林襄理說是在地上撿到的。那一塊很新' };
  }
  #findCoin() {
    const s = this.s, b = s.boss, D = this.deal, g = b.group.position; D.on = true; if (s.coin) s.coin.goal = '等他一下'; this.r.notice?.more?.show?.(b, 6.5); s.auditT = Math.max(s.auditT, 14); s.bossWalker.path = []; s.bossWalker.yaw = Math.atan2(s.player.pos.x - g.x, s.player.pos.z - g.z); b.setAction('idle');
    const side = (k) => b.lookAt(new THREE.Vector3(g.x + Math.cos(b.group.rotation.y) * k * 3, 1.5, g.z - Math.sin(b.group.rotation.y) * k * 3)), L = (t, f) => this.r.later(t, () => { if (s.phase === 'audit') f(); });
    L(0.2, () => { b.lookAt(s.camera.position); b.setExpression('neutral'); }); L(1, () => side(1)); L(1.5, () => side(-1)); // 先瞄一下有沒有人
    L(2, () => { b.lookAt(null); b.setAction('stage_coin'); }); // 蹲到底、手摸著地板，左右再看一眼才撿
    L(4.8, () => { s.audio.play('coin_single', { at: { x: g.x, y: 0.1, z: g.z }, volume: 0.8 }); const c = this.newCoin = makeCoin(); c.scale.setScalar(3); c.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.color?.set(0xffdf7a); o.material.emissive?.set(0x6a4c08); } /* 很新的一塊 */ }); s.scene.add(c); this.gifts.push(c); D.hand = c; });
    L(5.9, () => { b.lookAt(s.camera.position); b.setExpression('polite'); b.setAction('idle'); b.setAction('stage_give'); });
    L(7.1, () => { D.hand?.removeFromParent(); s.player.playHands('grab'); s.audio.play('coin_single'); s.ledger.log('boss_coin', '帳差一塊，林襄理蹲下去，手摸著地板左右看了一下，「撿到」一塊錢給你，帳平了', { who: '林襄理' }); D.found(); });
    L(7.7, () => { b.setAction('nice_nod'); b.lookAt(null); });
  }

  // ---------- 塞 DM：看得到那張紙去了哪裡 ----------
  // 推到他面前 → 簽了留著、收進袋子、揉掉、原封不動推回來。退回來的會在你這邊疊起來
  dmShow(c, sold) {
    const s = this.s, last = s.ledger.timeline.findLast((e) => /^dm/.test(e.kind))?.text ?? '', p = c.person, m = makeDmFlyer(), A = s.branch.anchors.docSpot;
    const how = sold > 0 ? 'sign' : /收進袋子/.test(last) ? 'bag' : /丟回來/.test(last) ? 'ball' : 'back', from = new THREE.Vector3(A.x - 0.3, COUNTER_TOP + 0.06, 0.12), to = new THREE.Vector3(A.x - 0.3, COUNTER_TOP + 0.056, -0.42);
    m.rotation.set(0, rnd(-0.1, 0.1), 0); m.position.copy(from); s.scene.add(m); this.gifts.push(m); const fly = this.dms ??= new Set();
    const go = (a, b, then) => { const q = { m, a: a.clone(), b, k: 0, then }; fly.add(q); };
    const gone = () => { m.removeFromParent(); }, live = () => c.person.group.parent && !c.dead;
    go(from, () => to, () => {
      if (how === 'ball') { this.r.later(0.15, gone); s.hud.toast('揉成一團丟回來了', '', 2200); return; }
      if (how === 'sign') { s.audio.play('pen_scribble', { at: to }); this.r.later(5, gone); return; }
      this.r.later(1.3, () => {
        if (how === 'bag') { go(to, () => (live() ? p.getHandPosition(new THREE.Vector3(), 1) : to), () => { gone(); s.audio.play('paper', { at: to, volume: 0.6 }); }); s.hud.toast('他折起來收進袋子了', '', 2200); return; }
        this.back = (this.back ?? 0) + 1; s.audio.play('paper', { at: to }); s.hud.toast(this.back > 1 ? `又推回來了。這是第 ${this.back} 張` : '他看了一眼，原封不動推回來', '', 2400);
        const pile = new THREE.Vector3(-0.56 + rnd(-0.02, 0.02), COUNTER_TOP + 0.054 + this.back * 0.002, -0.03); m.rotation.y = rnd(-0.35, 0.35); go(to, () => pile, () => {});
      });
    });
  }

  // ---------- 每格 ----------
  tick(dt) {
    for (const q of this.dms ?? []) { q.k = Math.min(1, q.k + dt / 0.45); const k = q.k * q.k * (3 - 2 * q.k), b = q.b(); q.m.position.lerpVectors(q.a, b, k); q.m.position.y += Math.sin(k * Math.PI) * 0.03; if (q.k >= 1) { this.dms.delete(q); q.then(); } }
    if (dt <= 0) return; this.t += dt;
    if (this.marks.size) this.#marksTick(dt); this.#wigTick(dt);
    if (this.spin) { const w = this.vault.userData.wheel; w.rotation.z += this.spin * dt; this.spin = Math.abs(this.spin) < 0.05 ? 0 : this.spin * Math.exp(-dt * 1.5); }
    if (this.deal && this.s.coin?.deal) this.s.coin.mesh.position.copy(this.s.boss.group.position);
    if (this.deal?.hand?.parent) { const h = this.s.boss.getHandPosition(this.deal.hand.position, 1); h.y += 0.05; this.deal.hand.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.s.camera.position.clone().sub(h).normalize()); }
  }
}
