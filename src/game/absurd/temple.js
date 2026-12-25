// 土地公來開戶：廟公抱著神像來開戶，「本人不方便親簽」，用擲筊代替確認，三個聖筊才算同意。
// 笑點只在「表單填不下去」：櫃檯照規定一格一格問，不拿神明或信仰開玩笑。神像拿不起來、打不到：
// 往祂那邊丟的東西會自己轉彎，飛去打到襄理（襄理請假就打到警衛）。
// 玩家可以：請祂擲筊確認後核章、問祂要不要辦信用卡（DM）、蓋退件章。放著不管：祂說改天再來。
import * as THREE from 'three';
import { makeStampMark } from '../props.js';
import { V, mat, mesh, canvasTex, flatSheet, rnd, FONT } from './util.js';
import { T } from './lines.js';

// 土地公神像：坐著，白鬍子、紅袍金邊、員外帽，一手元寶一手拐杖。原點在底座下面，+z 是正面
function buildStatue() {
  const g = new THREE.Group(), red = mat(0xb3202a, 0.5), gold = mat(0xe0b040, 0.3, 0.7), skin = mat(0xe7a987, 0.6), white = mat(0xf7f5ee, 0.9), wood = mat(0x7a4a22, 0.6), dark = mat(0x2a1d18, 0.7);
  const add = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(geo, m, x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
  const ball = new THREE.SphereGeometry(1, 16, 12);
  add(new THREE.BoxGeometry(0.24, 0.035, 0.18), wood, 0, 0.018, 0); add(new THREE.BoxGeometry(0.22, 0.012, 0.165), gold, 0, 0.041, 0);
  add(new THREE.BoxGeometry(0.2, 0.2, 0.03), wood, 0, 0.14, -0.065); for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.02, 0.07, 0.1), wood, s * 0.1, 0.09, -0.02); add(ball, gold, s * 0.1, 0.245, -0.065, 0.014, 0.014, 0.014); }
  add(ball, red, 0, 0.13, -0.005, 0.078, 0.085, 0.062); add(ball, red, 0, 0.082, 0.03, 0.09, 0.042, 0.06); // 身體、坐著的腿
  add(new THREE.BoxGeometry(0.03, 0.12, 0.006), gold, 0, 0.115, 0.063).rotation.x = -0.18; add(new THREE.TorusGeometry(0.074, 0.007, 6, 24), gold, 0, 0.12, -0.003).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { const arm = add(ball, red, s * 0.075, 0.145, 0.022, 0.03, 0.05, 0.035); arm.rotation.z = s * 0.5; add(ball, skin, s * 0.078, 0.112, 0.056, 0.016, 0.016, 0.016); add(ball, dark, s * 0.036, 0.056, 0.078, 0.02, 0.013, 0.027); }
  add(ball, skin, 0, 0.245, 0.005, 0.05, 0.052, 0.048);
  add(ball, white, 0, 0.198, 0.04, 0.034, 0.05, 0.02); for (const s of [-1, 1]) { add(ball, white, s * 0.02, 0.224, 0.05, 0.022, 0.008, 0.01).rotation.z = -s * 0.35; add(ball, white, s * 0.02, 0.265, 0.046, 0.013, 0.005, 0.007).rotation.z = -s * 0.25; add(ball, dark, s * 0.018, 0.251, 0.05, 0.006, 0.003, 0.004); add(ball, mat(0xe88a78, 0.7), s * 0.03, 0.237, 0.041, 0.011, 0.008, 0.007); }
  add(ball, skin, 0, 0.241, 0.053, 0.008, 0.008, 0.007);
  add(new THREE.CylinderGeometry(0.046, 0.052, 0.036, 18), red, 0, 0.295, 0); add(new THREE.BoxGeometry(0.075, 0.034, 0.045), red, 0, 0.32, -0.012); add(new THREE.TorusGeometry(0.052, 0.005, 6, 24), gold, 0, 0.28, 0).rotation.x = Math.PI / 2; add(ball, gold, 0, 0.3, 0.05, 0.009, 0.009, 0.005);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.05, 0.014, 0.006), red, s * 0.075, 0.295, -0.01).rotation.z = s * 0.2;
  add(ball, gold, -0.078, 0.133, 0.066, 0.026, 0.012, 0.014); add(ball, gold, -0.078, 0.143, 0.066, 0.012, 0.012, 0.011); // 元寶
  const cane = add(new THREE.CylinderGeometry(0.005, 0.006, 0.23, 8), wood, 0.082, 0.15, 0.072); cane.rotation.z = 0.05; add(ball, wood, 0.077, 0.268, 0.072, 0.014, 0.012, 0.012);
  return g;
}
// 筊：一面平一面凸的半月形
function buildBlock() {
  const NU = 16, NV = 8, pos = [], idx = [];
  // 沿著彎月走，每一段的截面是半圓（凸面朝上），兩頭收尖
  for (let i = 0; i <= NU; i++) {
    const u = i / NU * 2 - 1, w = 0.019 * Math.sqrt(Math.max(0, 1 - u * u)) + 0.0004, z = -0.034 * (1 - u * u) + 0.018;
    for (let j = 0; j <= NV; j++) { const a = j / NV * Math.PI; pos.push(u * 0.06, Math.sin(a) * w * 0.95, z + Math.cos(a) * w); }
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const flat = []; // 底下那一面是平的（木頭色）
  for (let i = 0; i < NU; i++) { const a = i * (NV + 1), b = a + NV + 1; flat.push(a, a + NV, b, b, a + NV, b + NV); }
  const g = new THREE.Group();
  for (const [ix, m] of [[idx, mat(0xb02a1c, 0.35, 0, { side: THREE.DoubleSide })], [flat, mat(0xf0c79a, 0.8, 0, { side: THREE.DoubleSide })]]) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(ix);
    const q = ix === flat ? geo.toNonIndexed() : geo; q.computeVertexNormals();
    const o = new THREE.Mesh(q, m); o.position.y = -0.009; o.castShadow = true; g.add(o);
  }
  return g;
}
const idTex = () => canvasTex(344, 216, (g, w, h) => {
  g.fillStyle = '#f3ead2'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f6b4d'; g.fillRect(0, 0, w, 40);
  g.fillStyle = '#fff'; g.font = `900 22px ${FONT}`; g.textBaseline = 'middle'; g.fillText('身分資料表（廟方代填）', 12, 21);
  g.fillStyle = '#26303a'; g.font = `800 22px ${FONT}`; ['姓名　福德正神', '出生　不可考', '職業　神明', '地址　土地公廟'].forEach((t, i) => g.fillText(t, 24, 72 + i * 38));
});
const formTex = (n) => canvasTex(320, 440, (g, w, h) => {
  g.fillStyle = '#fdfbf4'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f6b4d'; g.fillRect(0, 0, w, 56); g.fillStyle = '#fff'; g.font = `900 30px ${FONT}`; g.textBaseline = 'middle'; g.fillText('開戶申請書', 16, 30);
  g.strokeStyle = '#1f6b4d'; g.lineWidth = 2;
  [['戶名', '福德正神'], ['來源', '香油錢'], ['在場', '本尊'], ['親簽', '擲筊']].forEach(([k, v], i) => { const y = 76 + i * 62; g.strokeRect(16, y, w - 32, 62); g.strokeRect(16, y, 84, 62); g.fillStyle = '#1f6b4d'; g.font = `800 20px ${FONT}`; g.fillText(k, 30, y + 32); g.fillStyle = '#1d2a36'; g.font = `700 26px ${FONT}`; g.fillText(v, 114, y + 32); });
  for (let i = 0; i < 3; i++) { g.strokeStyle = '#d7141a'; g.lineWidth = 4; g.beginPath(); g.arc(200 + i * 40, 293, 15, 0, 7); g.stroke(); if (i < n) { g.fillStyle = '#d7141a'; g.fill(); } }
  g.lineWidth = 3; g.strokeRect(w - 138, h - 104, 118, 84); g.fillStyle = '#d7141a'; g.font = `800 17px ${FONT}`; g.fillText('櫃員核章處', w - 126, h - 62);
});

export class Temple {
  constructor(a) { this.a = a; this.s = a.s; }
  actors() { return this.c ? [{ person: this.c.person, role: 'temple_keeper', customer: this.c }] : []; }

  begin() {
    const a = this.a;
    this.yes = 0; this.casts = 0; this.waitT = 0; this.turned = 0; this.fly = [];
    const c = this.c = a.customer(this, { title: '開戶', who: '廟公大哥', arch: 'uncle', emo: '笑得很客氣但很堅持', open: T('temple.open'), ask: T('temple.ask') });
    c.goods = []; for (const g of ['docs', 'sack', 'envelope']) c.person.carry(g, false);
    c.idleAction = 'idle'; c.abSure = true; a.jump(c);
    this.statue = a.add(buildStatue()); this.statue.scale.setScalar(1.35);
    this.hitS = a.hitBox(0.34, 0.42, 0.28, 'god', '土地公（請勿觸摸）'); this.hitS.position.y = 0.17; this.statue.add(this.hitS);
  }

  tick(dt, t) {
    const a = this.a, s = this.s, c = this.c, here = s.crowd.list.includes(c);
    this.#turn(dt);
    this.#blocks(dt);
    // 神像：抱在胸前走；到窗口請到檯面上
    const st = this.statue;
    if (this.goHome !== undefined) this.#float(dt); else if (this.onDesk) { const to = v.set(-0.46, 1.08, -0.34); st.position.lerp(to, Math.min(1, dt * 6)); st.rotation.y += (0.32 - st.rotation.y) * Math.min(1, dt * 6); } else if (here) {
      const f = c.person.group.rotation.y, d = 0.3; st.position.set(c.pos.x + Math.sin(f) * d, (c.sit > 0.5 ? 0.72 : 0.92) + Math.sin(t * 2) * 0.004, c.pos.z + Math.cos(f) * d); st.rotation.y = f;
      const rig = c.person.rig; if (rig?.armL && !this.arms) { this.arms = true; c.person.nudge('armL', 0.01, 0, 0); } if (rig) { rig.armL.rotation.set(-0.95, 0, -0.18); rig.armR.rotation.set(-0.95, 0, 0.18); c.person._rigActive = true; }
    }
    if (this.over) return;
    if (!here || ((c.state === 'leaving' || c.state === 'leaving_out') && a.mySvc?.customer !== c && !this.ended)) { this.#end('gone', '福德正神由廟方陪同到行，未及辦理即離開'); return; }
    if (c.state === 'waiting') {
      this.waitT += dt;
      if (this.waitT > 6 && !this.hi) { this.hi = true; const n = a.near(c.pos, 5, 1)[0]; if (n) { n.person.setAction('bow'); a.say(n, 'temple.neighbor', { urgent: false }); a.later(3, () => { if (n.state === 'waiting') n.person.setAction(n.idleAction); }); } }
      if (this.waitT > 170 || (s.phase !== 'shift' && this.waitT > 2)) { a.say(c, 'temple.bored'); a.later(2.5, () => s.crowd.leave(c)); this.#end('bored', '福德正神由廟方陪同到行欲辦理開戶，候位期間經擲筊決定改日再來'); }
    }
  }

  // 抱神像的人倒下了：神像不會掉，自己飄回門口（沒有人敢去搬）
  onDead() {
    this.svc = null; this.onDesk = false; this.a.unhit(this.hitS); this.#armsDown();
    for (const b of this.pair ?? []) this.a.remove(b); this.a.remove(this.hitB); this.pair = null;
    this.goHome = 0;
    this.#end('dead', '廟方人員服務提前終止，福德正神未受影響，自行離開營業廳');
  }
  #float(dt) {
    const st = this.statue, p = st.position, en = this.s.branch.anchors.entrance; this.goHome += dt;
    if (this.goHome < 1.5) { p.y += (1.75 - p.y) * Math.min(1, dt * 2.5); return; } // 先升到大家頭上
    const to = p.z > en.z + 0.3 ? v.set(en.x, 2.15, en.z) : v.set(en.x, 2.15, -19), d = v2.copy(to).sub(p), len = d.length();
    if (len > 0.05) { p.addScaledVector(d, Math.min(1, dt * 2.2 / len)); st.rotation.y = Math.atan2(d.x, d.z); }
    if (p.z < -18.5) this.away = true;
  }
  // 防身用品四種都打不到祂：往祂那邊去的，轉彎打到襄理（襄理不在就是警衛）
  thing() { return this.statue.parent && !this.away ? { at: hitAt.copy(this.statue.position).setY(this.statue.position.y + 0.2), r: 0.26, obj: this.statue } : null; }
  struck(h) {
    const s = this.s, m = s.react.mayhem, boss = !s.bossAway && s.boss.group.visible && s.bossState !== 'vault', who = boss ? s.boss : s.guard;
    const head = who.getHeadPosition(new THREE.Vector3()), from = h.at.clone(), up = from.clone().lerp(head, 0.5).setY(3.1);
    s.audio.play('sting_tada', { volume: 0.35, rate: 1.3 }); m.sparks(from, v.set(0, 1, 0), 8, [0xffe788, 0xffc94b], 2.6);
    h.tracer(from, up); this.a.later(0.08, () => h.tracer(up, head));
    this.a.later(0.16, () => m.weapons.after.hit({ kind: boss ? 'boss' : 'guard', person: who }, { weapon: h.weapon, zone: 'head', dir: head.clone().sub(up).normalize(), at: head, dmg: 1, power: h.W.power }));
    this.turned++;
    if (this.turned <= 2) this.a.log('temple_turn', `行員使用${h.name}，於福德正神前轉向，擊中${boss ? '襄理' : '警衛'}`, { boss: 1 });
    if (this.turned === 1) this.a.say(this.c, 'temple.turn', { delay: 1.2 });
  }

  // ---------- 往祂那邊丟的東西會轉彎 ----------
  #turn(dt) {
    const s = this.s, c = this.c;
    if (!this.statue.parent || !s.crowd.list.includes(c)) return;
    const at = v.copy(this.statue.position).setY(this.statue.position.y + 0.2), body = v2.copy(c.pos).setY(1.2);
    for (const p of [...s.projectiles.list]) {
      if (p.debris || p.resting || p.grounded || p.kind === 'back' || p.life < 0.02) continue;
      const d = Math.min(p.mesh.position.distanceTo(at), p.mesh.position.distanceTo(body)), toward = v3.copy(at).sub(p.mesh.position).dot(p.v) > 0;
      if (d > 0.95 || !toward) continue;
      const mesh = p.mesh, from = mesh.position.clone(), kind = p.kind;
      s.projectiles.remove(p); s.scene.add(mesh); this.a.owned.add(mesh);
      this.fly.push({ mesh, kind, from, dir: p.v.clone().normalize(), t: 0 });
      s.audio.play('sting_tada', { volume: 0.35, rate: 1.3 });
    }
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const f = this.fly[i], who = s.bossAway || !s.boss.group.visible ? s.guard : s.boss, head = who.getHeadPosition(new THREE.Vector3());
      f.t += dt / 1.15; const k = Math.min(1, f.t);
      // 先順著原本的方向一點點，再繞一個大彎、從上面越過隔間
      const c1 = v.copy(f.from).addScaledVector(f.dir, 0.5).add(v3.set(0.9, 0.9, 0)), c2 = v2.copy(head).add(v3.set(1.1, 1.35, -0.7)), u = 1 - k;
      f.mesh.position.set(0, 0, 0).addScaledVector(f.from, u * u * u).addScaledVector(c1, 3 * u * u * k).addScaledVector(c2, 3 * u * k * k).addScaledVector(head, k * k * k);
      f.mesh.rotation.x += dt * 14; f.mesh.rotation.z += dt * 9;
      if (k < 0.93) continue;
      this.fly.splice(i, 1); this.a.owned.delete(f.mesh); s.scene.remove(f.mesh); this.turned++;
      const dir = head.clone().sub(f.mesh.position).normalize(), start = head.clone().addScaledVector(dir, -0.35);
      s.projectiles.throw(f.mesh, start, dir, { kind: f.kind, speed: 9, aim: head });
      if (this.turned === 1) { this.a.say(this.c, 'temple.turn', { delay: 1.2 }); this.a.log('temple_turn', `行員投擲物品，物品於福德正神前轉向，擊中${who === s.boss ? '襄理' : '警衛'}`, { boss: 1 }); }
    }
  }

  // ---------- 輪到祂 ----------
  onCalled(svc) { svc.steps = ['ask', 'id', 'stamp', 'give']; svc.acct = { balance: 'NT$ 0', tag: '新開戶', vip: false, brokeBully: false }; }
  onArrived(svc) {
    const a = this.a; this.svc = svc; svc.patienceMax *= 1.5; this.onDesk = true; this.#armsDown();
    this.c.person.setAction('bow'); a.later(1.6, () => { if (this.s.svc === svc) this.c.person.setAction('idle'); });
    this.#screen('!親簽欄：本人不方便親簽', '👉 問用途、核對資料、擲筊確認後核章');
    const id = svc.items.idcard; if (id) { const o = flatSheet(0.086, 0.054, idTex()); o.position.y = 0.0046; id.add(o); }
    this.#form(svc);
    // 一對筊放在單子右邊
    this.pair = [0, 1].map((i) => { const b = a.add(buildBlock()); b.scale.setScalar(1.25); b.position.set(BX, HOME_Y, BZ + i * 0.09); b.rotation.y = i ? 0 : Math.PI; return b; });
    this.hitB = a.add(a.hitBox(0.24, 0.04, 0.17, 'bwa', '擲筊（請祂確認）')); this.hitB.position.set(BX, 1.125, BZ + 0.05);
    a.later(3.4, () => { if (this.s.svc === svc) a.say('peipei', 'temple.peipei', { urgent: false }); });
  }
  #armsDown() { const r = this.c.person.rig; if (r) { r.armL.rotation.set(0, 0, 0); r.armR.rotation.set(0, 0, 0); } }
  #screen(a1, a2) { this.a.k.monitor([`${this.a.nameOf(this.c)}　開戶・戶名：福德正神`, `本人意願確認：聖筊 ${this.yes} / 3`, a1, a2]); }
  #form(svc) { const f = svc.items.form; if (!f) return; if (this.sheet) { this.sheet.removeFromParent(); this.sheet.material.map.dispose(); } this.sheet = flatSheet(0.16, 0.22, formTex(this.yes)); this.sheet.position.y = 0.0036; f.add(this.sheet); }

  use(id) {
    const a = this.a, s = this.s, c = this.c, svc = s.svc, held = s.held?.kind;
    if (id === 'ab:god') { s.hud.toast('（還是不要亂碰好了）'); return true; }
    if (this.over || !svc || svc !== this.svc || this.ended) return false;
    if (id === 'ab:bwa') { if (this.yes >= 3) s.hud.toast('三個聖筊了，可以核章'); else this.#cast(); return true; }
    if (id === 'dm_rack') { this.card = true; a.say(c, 'temple.card'); a.later(1.6, () => this.#cast('no')); return true; }
    if (id === 'form' && held === 'stamp' && this.yes < 3) { a.say(c, 'temple.need'); s.hud.toast('親簽欄還沒確認：先擲筊，三個聖筊才算同意'); this.#screen('!尚未取得本人同意', '👉 點旁邊那對紅色的筊'); return true; }
    if ((id === 'form' || id === 'customer') && held === 'reject_stamp') {
      s.player.playHands('stamp', 0.4); s.audio.play('stamp');
      const f = svc.items.form?.position; if (f) { const m = makeStampMark('退件'); m.position.set(f.x + 0.02, f.y + 0.006, f.z + 0.04); s.scene.add(m); s.dynamic.push(m); }
      a.k.drop(); this.ended = true; c.person.setAction('bow'); a.say(c, 'temple.reject'); this.#screen('!退件：出生年月日填寫「不可考」', '');
      a.later(2.8, () => { if (s.svc === svc) a.k.endService({}); });
      this.#end('rejected', '福德正神申請開戶，因出生年月日不可考退件，廟方表示將回去請示'); return true;
    }
    return false;
  }

  // 該擲筊的時候，便利貼、黃圈和自動看過去都指著那對筊；不然會一直叫人蓋章，蓋又蓋不下去
  goal() {
    if (this.s.step !== 'stamp' || this.yes >= 3 || this.over || this.ended || this.s.held?.kind === 'reject_stamp') return null;
    const m = new THREE.Vector3(BX, 1.125, BZ + 0.05);
    return { goal: this.casts ? `繼續擲筊，三個聖筊才算同意（${this.yes} / 3）` : '本人不方便簽名：點那對紅色的筊，請祂確認', icon: '🙏', kind: '', mark: m, tgt: { pos: this.s.branch.anchors.playerSpot, look: m } };
  }

  // 擲筊：一平一凸是聖筊
  #cast(force = null) {
    const s = this.s; if (this.throwT !== undefined && this.throwT < 1.5) return;
    s.player.playHands('grab'); this.casts++; this.throwT = 0;
    const r = force === 'no' ? 0.95 : this.casts > 6 ? 0 : Math.random(); // 最多丟六次就會順，不讓人卡在這裡
    this.res = r < 0.66 ? 'yes' : r < 0.84 ? 'laugh' : 'no';
    const flip = this.res === 'yes' ? (Math.random() < 0.5 ? [0, 1] : [1, 0]) : this.res === 'laugh' ? [1, 1] : [0, 0]; // 1 = 平面朝上
    this.pair.forEach((b, i) => { b.userData = { from: b.position.clone(), to: new THREE.Vector3(BX + rnd(-0.05, 0.05), HOME_Y, BZ + i * 0.11 - 0.01 + rnd(-0.012, 0.012)), rx: b.rotation.x, end: Math.PI * (4 + (flip[i] ? 1 : 0)), ry: rnd(-0.7, 0.7) + (i ? 0 : Math.PI), hop: rnd(0.34, 0.44) }; });
  }
  #blocks(dt) {
    if (this.throwT === undefined || !this.pair) return;
    const was = this.throwT; this.throwT += dt;
    const k = Math.min(1, this.throwT / 0.75);
    for (const b of this.pair) {
      const u = b.userData; if (!u.to) continue;
      const y = k < 0.72 ? Math.sin((k / 0.72) * Math.PI) * u.hop : Math.sin(((k - 0.72) / 0.28) * Math.PI) * 0.05;
      b.position.lerpVectors(u.from, u.to, k); b.position.y = HOME_Y + y; b.rotation.x = Math.min(1, k / 0.72) * u.end; b.rotation.y = u.ry;
    }
    if (was < 0.54 && this.throwT >= 0.54) this.s.audio.play('o_wood_1', { at: this.pair[0].position, rate: 1.4 });
    if (was < 0.62 && this.throwT >= 0.62) this.s.audio.play('o_wood_2', { at: this.pair[1].position, rate: 1.5 });
    if (was < 1.0 && this.throwT >= 1.0) this.#result();
  }
  #result() {
    const a = this.a, s = this.s, svc = this.svc; if (!svc || s.svc !== svc || this.over) return;
    svc.patience = Math.min(1, svc.patience + 0.2);
    if (this.res === 'yes') {
      this.yes = Math.min(3, this.yes + 1); s.audio.play('success', { volume: 0.6 }); s.hud.toast(`聖筊　${this.yes} / 3`); this.#form(svc);
      if (this.yes >= 3) { a.say(this.c, 'temple.yes'); this.#screen('本人已同意', '👉 可以核章了'); } else { this.#screen('', '👉 繼續擲筊'); if (this.yes === 1) a.say(this.c, 'temple.one'); }
    } else { a.say(this.c, this.card ? 'temple.cardno' : this.res === 'laugh' ? 'temple.laugh' : 'temple.no'); this.card = false; s.hud.toast(this.res === 'laugh' ? '笑筊' : '陰筊'); this.#screen(this.res === 'laugh' ? '!本人未表示意見' : '!本人不同意，請重新說明', '👉 再擲一次'); }
  }

  onSvcEnd(svc, done) {
    this.svc = null; this.onDesk = false; this.arms = false;
    for (const b of this.pair ?? []) this.a.remove(b); this.a.remove(this.hitB); this.pair = null;
    if (this.over) return;
    if (done) { this.a.say(this.c, 'temple.done', { delay: 1.2 }); this.#end('served', `福德正神由廟方陪同辦理開戶完成，親簽欄以擲筊代替，計擲 ${this.casts} 次，取得聖筊 3 次`); }
    else if (this.c.state === 'w2') this.#end('shoved', '福德正神申請開戶，經轉介 2 號櫃檯續辦');
    else this.#end('ignored', `福德正神申請開戶，擲筊 ${this.casts} 次未取得共識，改日再辦`);
  }
  #end(o, text) { if (this.over) return; this.ended = true; this.a.log('temple', text); this.a.finish(this, o); }
  lingering() { return this.goHome !== undefined ? !this.away : this.s.crowd.list.includes(this.c); }
  dispose() { this.a.unhit(this.hitS); this.a.remove(this.statue); for (const b of this.pair ?? []) this.a.remove(b); this.a.remove(this.hitB); for (const f of this.fly) this.a.remove(f.mesh); }
}
Temple.prototype.exclusive = true;
const HOME_Y = 1.125, BX = 0.13, BZ = 0.08;
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), hitAt = new THREE.Vector3();
