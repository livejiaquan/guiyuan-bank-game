// 一卡車零錢：大叔用推車推 30 萬元的一元硬幣來存，被警衛一叫、手一放，整車倒在大廳。
// 玩家可以：慢慢數（數到一半會被問現在幾點，忘記數到哪，重來）、請他去 2 號、拿滅火器把硬幣吹走（或坐辦公椅輾過去）。
// 放著不管：他自己撿，撿完說少三塊。人踩到硬幣會滑倒，弱勢客人不會。
import * as THREE from 'three';
import { LOBBY } from '../../scene/branch.js';
import { LOW } from '../quality.js';
import { makeStampMark } from '../props.js';
import { V, mat, mesh, canvasTex, flatSheet, rnd, FONT } from './util.js';
import { T } from './lines.js';

const N = LOW ? 900 : 1800;
const SPILL = V(1.0, -7.3);
const TOTAL = 300000;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Matrix4().makeScale(0, 0, 0), tmp = new THREE.Vector3();

function sackTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#cdb184'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,65,30,.35)'; for (let i = 0; i < 32; i++) { g.beginPath(); g.moveTo(0, i * 4); g.lineTo(w, i * 4); g.stroke(); }
    g.fillStyle = '#5a3a16'; g.font = `900 58px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1元', w / 2, h / 2);
  });
}
// 平板推車＋疊起來的零錢袋。原點在地上，+z 是前面，把手在 -z
function buildCart(tex) {
  const g = new THREE.Group(), tip = new THREE.Group(); tip.position.set(0, 0.12, 0.42); g.add(tip); // 往前翻的軸在前輪
  const steel = mat(0x8b929a, 0.35, 0.8), blue = mat(0x2f6fb0, 0.6), black = mat(0x1d1f23, 0.8);
  const at = (o) => { o.position.z -= 0.42; o.position.y -= 0.12; tip.add(o); return o; };
  at(mesh(new THREE.BoxGeometry(0.72, 0.05, 1.0), blue, 0, 0.2, 0));
  for (const x of [-0.3, 0.3]) {
    at(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.85, 8), steel, x, 0.62, -0.47));
    for (const z of [-0.38, 0.4]) { const w = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 14), black, x, 0.075, z); w.rotation.z = Math.PI / 2; at(w); }
  }
  const bar = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.64, 8), steel, 0, 1.04, -0.47); bar.rotation.z = Math.PI / 2; at(bar);
  const sack = new THREE.SphereGeometry(1, 12, 9), cloth = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  const sacks = [];
  for (const [y, list] of [[0.37, [[-0.18, -0.28], [0.18, -0.28], [-0.18, 0.04], [0.18, 0.04], [-0.18, 0.34], [0.18, 0.34]]], [0.62, [[-0.12, -0.14], [0.14, -0.08], [0, 0.2]]], [0.84, [[0, 0]]]]) {
    for (const [x, z] of list) { const o = at(mesh(sack, cloth, x, y, z)); o.scale.set(0.2, 0.155, 0.19); o.rotation.y = rnd(-0.5, 0.5) - Math.PI / 2; sacks.push(o); }
  }
  g.userData = { tip, sacks };
  return g;
}

function formTex() {
  return canvasTex(320, 440, (g, w, h) => {
    g.fillStyle = '#fdfbf4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f5f8a'; g.fillRect(0, 0, w, 56);
    g.fillStyle = '#fff'; g.font = `900 30px ${FONT}`; g.textBaseline = 'middle'; g.fillText('存款憑條', 16, 30);
    g.strokeStyle = '#1f5f8a'; g.lineWidth = 2;
    [['金額', '300,000'], ['面額', '1 元'], ['枚數', '300,000 枚'], ['裝袋', '麻袋 10 只']].forEach(([k, v], i) => {
      const y = 76 + i * 62;
      g.strokeRect(16, y, w - 32, 62); g.strokeRect(16, y, 84, 62);
      g.fillStyle = '#1f5f8a'; g.font = `800 20px ${FONT}`; g.fillText(k, 30, y + 32);
      g.fillStyle = '#1d2a36'; g.font = `700 26px ${FONT}`; g.fillText(v, 114, y + 32);
    });
    g.strokeStyle = '#d7141a'; g.lineWidth = 3; g.strokeRect(w - 138, h - 104, 118, 84);
    g.fillStyle = '#d7141a'; g.font = `800 17px ${FONT}`; g.fillText('櫃員核章處', w - 126, h - 62);
  });
}

// 「小心地滑」的黃色立牌
function buildSign() {
  const g = new THREE.Group(), tex = canvasTex(128, 224, (c, w, h) => {
    c.fillStyle = '#ffd21f'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1a1a'; c.textAlign = 'center'; c.font = `900 50px ${FONT}`; c.fillText('小心', w / 2, 74); c.fillText('地滑', w / 2, 132);
    c.beginPath(); c.moveTo(64, 152); c.lineTo(94, 204); c.lineTo(34, 204); c.closePath(); c.fill(); c.fillStyle = '#ffd21f'; c.font = '900 34px sans-serif'; c.fillText('!', 64, 198);
  });
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.56, 0.012), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })); p.position.set(0, 0.27, s * 0.08); p.rotation.x = -s * 0.28; p.castShadow = true; g.add(p); }
  g.userData.tex = tex;
  return g;
}

// 一地的硬幣：一個 InstancedMesh。只有在動的才算；停下來就不花時間
class CoinSea {
  constructor(a) {
    this.a = a;
    this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.034, 0.034, 0.007, LOW ? 9 : 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.75 }), N);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    const col = new THREE.Color(), tones = [0xe0b45a, 0xd8a648, 0xeac674, 0xc99a40];
    for (let i = 0; i < N; i++) { this.mesh.setMatrixAt(i, zero); this.mesh.setColorAt(i, col.set(tones[i % 4])); }
    a.add(this.mesh);
    this.c = Array.from({ length: N }, () => ({ on: false, go: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, w: 0, blown: false, out: false, top: 0, back: null }));
    this.cols = a.s.branch.colliders.filter((k) => k.maxZ < -0.4);
    this.live = 0; this.blown = 0; this.out = 0; this.grid = new Map();
  }
  cell(x, z) { return Math.round(x / 0.3) * 1000 + Math.round(z / 0.3); }
  pour(i, x, y, z, vx, vy, vz) { const c = this.c[i]; if (!c.on) this.live++; Object.assign(c, { on: true, go: true, x, y, z, vx, vy, vz, rx: rnd(0, 6), ry: rnd(0, 6), rz: rnd(0, 6), w: rnd(8, 22), back: null }); }
  // 有沒有硬幣（會不會滑倒）
  dense(x, z) { return (this.grid.get(this.cell(x, z)) ?? 0) >= 3; }
  #settle(c, on) { const k = this.cell(c.x, c.z); if (on) { c.k = k; this.grid.set(k, (this.grid.get(k) ?? 0) + 1); } else if (c.k !== undefined) { this.grid.set(c.k, this.grid.get(c.k) - 1); c.k = undefined; } }
  // 吹：前面一個扇形裡的硬幣飛起來
  blow(from, fwd, reach, power, cone = 0.72) {
    let n = 0;
    for (const c of this.c) {
      if (!c.on || c.back || (c.go && c.y > 0.3)) continue;
      const dx = c.x - from.x, dz = c.z - from.z, d = Math.hypot(dx, dz);
      if (d > reach || d < 0.05 || (cone > -1 && (dx * fwd.x + dz * fwd.z) / d < cone)) continue;
      if (Math.random() < 0.35) continue;
      this.#settle(c, false);
      const k = power * (1 - 0.6 * d / reach) * rnd(0.6, 1.3), sx = cone > -1 ? fwd.x : dx / d, sz = cone > -1 ? fwd.z : dz / d;
      c.vx = sx * k + rnd(-0.7, 0.7); c.vz = sz * k + rnd(-0.7, 0.7); c.vy = rnd(0.6, 2.2); c.y += 0.01; c.w = rnd(10, 26); c.go = true;
      if (!c.blown) { c.blown = true; this.blown++; }
      n++;
    }
    return n;
  }
  // 全部收回去：一枚一枚跳回推車上
  gather(to, sec) { for (const c of this.c) if (c.on) { this.#settle(c, false); c.back = { t: -rnd(0, sec), x: c.x, y: c.y, z: c.z, to }; c.go = true; } }
  tick(dt) {
    let dirty = false;
    for (let i = 0; i < N; i++) {
      const c = this.c[i]; if (!c.on || !c.go) continue;
      dirty = true;
      if (c.back) {
        const b = c.back; b.t += dt; if (b.t < 0) continue;
        const k = Math.min(1, b.t / 0.55);
        c.x = b.x + (b.to.x - b.x) * k; c.z = b.z + (b.to.z - b.z) * k; c.y = b.y + (0.5 - b.y) * k + Math.sin(k * Math.PI) * 0.9; c.rx += dt * 14;
        if (k >= 1) { c.on = false; c.go = false; this.live--; this.mesh.setMatrixAt(i, zero); continue; }
      } else {
        c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.w * dt; c.rz += c.w * 0.6 * dt;
        const door = Math.abs(c.x) < 2.2;
        if (c.z < LOBBY.minZ && door) { if (!c.out) { c.out = true; this.out++; } if (c.z < -17.5) { c.z = -17.5; c.vz = 0; } } else {
          if (c.x < LOBBY.minX + 0.05) { c.x = LOBBY.minX + 0.05; c.vx *= -0.4; } else if (c.x > LOBBY.maxX - 0.05) { c.x = LOBBY.maxX - 0.05; c.vx *= -0.4; }
          if (c.z > -0.62) { c.z = -0.62; c.vz *= -0.4; } else if (c.z < LOBBY.minZ && !door) { c.z = LOBBY.minZ; c.vz *= -0.4; }
        }
        if (c.y < 0.25) for (const k of this.cols) { // 撞到家具的腳：彈開
          if (c.x > k.minX && c.x < k.maxX && c.z > k.minZ && c.z < k.maxZ && k.maxX - k.minX < 1.2) { c.x -= c.vx * dt * 1.5; c.z -= c.vz * dt * 1.5; c.vx *= -0.4; c.vz *= -0.4; break; }
        }
        // 地面：已經堆了硬幣的地方高一點，疊成一座小山
        const pile = Math.min(0.42, (this.grid.get(this.cell(c.x, c.z)) ?? 0) * 0.0062), floor = 0.004 + pile;
        if (c.y < floor && c.vy < 0) {
          c.y = floor;
          const sp = Math.hypot(c.vx, c.vz);
          if (Math.abs(c.vy) < 0.9 && sp < 0.35) { c.go = false; c.rx = rnd(-0.3, 0.3) * (pile > 0.02 ? 1.6 : 0.25); c.rz = rnd(-0.3, 0.3) * (pile > 0.02 ? 1.6 : 0.25); c.y = floor + rnd(0, 0.006); this.#settle(c, true); } else { c.vy = -c.vy * 0.36; c.vx *= pile > 0.05 ? 0.5 : 0.72; c.vz *= pile > 0.05 ? 0.5 : 0.72; }
        }
      }
      e3.set(c.rx, c.ry, c.rz); m4.compose(tmp.set(c.x, c.y, c.z), q.setFromEuler(e3), one); this.mesh.setMatrixAt(i, m4);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.a.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

export class Coins {
  constructor(a) { this.a = a; this.s = a.s; }
  actors() { return this.c ? [{ person: this.c.person, role: 'coin_uncle', customer: this.c }] : []; }

  begin() {
    const a = this.a, s = this.s;
    this.waitT = 0; this.recount = 0; this.poured = 0; this.phase = 'in';
    const c = this.c = a.customer(this, { title: '存款', who: '聲音很大的大叔', arch: 'uncle', emo: '裝沒事', amount: '30 萬元（一元硬幣）', open: T('coins.open'), ask: T('coins.ask') });
    c.idleAction = 'idle'; c.abSure = true; c.speed = 1.15;
    this.tex = sackTex();
    this.cart = a.add(buildCart(this.tex));
    this.sea = new CoinSea(a);
    c.state = 'ab_scene';
    const en = s.branch.anchors.entrance;
    c.goTo([V(0, -16), en, ...s.crowd.route(en, V(SPILL.x + 0.1, SPILL.z - 0.6))], () => this.#stopped());
    this.rollT = 0;
  }

  #stopped() {
    const a = this.a, s = this.s, c = this.c;
    if (this.phase !== 'in') return;
    this.phase = 'stop';
    c.face(0); c.person.setAction('idle');
    this.lines = a.seq([
      0.5, () => { a.say(c, 'coins.in'); },
      2.2, () => { a.say('guard', 'coins.guard'); if (!s.react.guardBusy) s.guard.setAction('point_down'); },
      1.7, () => { if (!s.react.guardBusy) s.guard.setAction('arms_crossed'); c.face(Math.PI); this.phase = 'tip'; this.tipT = 0; s.audio.play('chair_creak', { at: this.cart.position, volume: 1, rate: 0.7 }); }, // 回頭，手一放
    ]);
  }

  // 整車往前翻，硬幣倒出來
  #tip(dt) {
    const s = this.s, cart = this.cart, u = cart.userData;
    this.tipT += dt;
    const k = Math.min(1, this.tipT / 0.55);
    u.tip.rotation.x = k * k * 1.15;
    if (k > 0.55) {
      u.sacks.forEach((o, i) => { o.visible = i < 2; });
      const want = Math.min(N, Math.floor((this.tipT - 0.3) / 1.9 * N));
      const f = cart.rotation.y;
      for (; this.poured < want; this.poured++) {
        const a = f + rnd(-1.15, 1.15), sp = Math.abs(rnd(-1, 1) + rnd(-1, 1)) * 2.9 + 0.3;
        this.sea.pour(this.poured, cart.position.x + Math.sin(f) * 0.75 + rnd(-0.28, 0.28), rnd(0.35, 0.95), cart.position.z + Math.cos(f) * 0.75 + rnd(-0.28, 0.28), Math.sin(a) * sp, rnd(-0.5, 1.6), Math.cos(a) * sp);
      }
      this.clinkT = (this.clinkT ?? 0) - dt;
      if (this.clinkT <= 0) { this.clinkT = 0.16; s.audio.play('coins', { at: cart.position, volume: 1, rate: rnd(0.8, 1.25) }); }
    }
    if (!this.shook && k > 0.6) {
      this.shook = true; s.react.mayhem.shake?.(0.7, 0.06, cart.position); s.audio.play('hit_hard', { at: cart.position });
      for (const o of this.a.near(cart.position, 9, 6)) { o.person.lookAt(cart.position.clone().setY(0.2)); this.a.later(4, () => o.person.lookAt(null)); }
    }
    if (this.poured >= N) this.#spilled();
  }

  #spilled() {
    const a = this.a, s = this.s, c = this.c;
    this.phase = 'spilled';
    this.patch = a.slick.add({ x: SPILL.x, z: SPILL.z, r: 9, what: 'coin1', inside: (x, z) => this.sea.dense(x, z), onFall: (who) => { if (who === s.guard) this.#guardFell(); } });
    a.later(2.5, () => this.#signUp());
    c.face(0); c.person.setAction('shrug');
    a.seq([
      1.0, () => a.say(c, 'coins.oh'),
      2.4, () => { const n = a.near(SPILL, 8, 1)[0]; a.say('peipei', 'coins.peipei', { urgent: false }); if (n) n.person.lookAt(null); },
      1.4, () => {
        if (this.over || c.state !== 'ab_scene') return;
        const k = s.branch.anchors.ticketMachine;
        c.goTo(s.crowd.route(c.pos, k), () => {
          s.audio.play('ticket_print', { at: { x: k.x, y: 1.1, z: k.z } }); c.person.setAction('ticket'); a.jump(c);
          a.later(1.2, () => {
            if (c.state !== 'ab_scene') return;
            const seat = c.seat; c.state = 'entering';
            c.goTo(s.crowd.route(c.pos, seat ? seat.pos : V(0, -8.6)), () => { c.state = 'waiting'; if (seat) c.face(seat.face); c.person.setAction('ticket'); s.crowd.onSeated?.(c); });
          });
        });
      },
    ]);
  }

  tick(dt) {
    const a = this.a, s = this.s, c = this.c;
    this.sea.tick(dt);
    if ((this.phase === 'in' || this.phase === 'stop') && s.crowd.list.includes(c)) { // 推著走；停下來時車頭轉向櫃檯
      const f = c.person.group.rotation.y;
      this.cart.position.set(c.pos.x + Math.sin(f) * 0.95, 0, c.pos.z + Math.cos(f) * 0.95); this.cart.rotation.y = f;
      if (this.phase === 'in') s.react.mayhem.weapons?.after.shove(this.cart.position, 0.75);
      const P = c.person; P.rig?.armL?.rotation && (P.rig.armL.rotation.x = -0.9, P.rig.armR.rotation.x = -0.9);
      this.rollT -= dt; if (this.rollT <= 0 && this.phase === 'in') { this.rollT = 0.5; s.audio.play('chair_roll', { at: this.cart.position, volume: 1, rate: 0.6 }); }
    } else if (c.person.rig?.armL?.rotation && !this.armsDown) { this.armsDown = true; c.person.rig.armL.rotation.x = c.person.rig.armR.rotation.x = 0; }
    if (this.phase === 'tip') this.#tip(dt);
    if (this.phase === 'gather' && this.sea.live <= 0) { this.#cartHome(); }
    if (this.phase === 'gather' || this.phase === 'done') return;
    this.#blown(dt);
    if (this.over || !this.patch) { if (!s.crowd.list.includes(c) && !this.over) this.#end('gone', '存戶推車運送一元硬幣到行，中途離去'); return; }
    if (!s.crowd.list.includes(c) || ((c.state === 'leaving' || c.state === 'leaving_out') && a.mySvc?.customer !== c && !this.ended)) { this.#end('gone', `一元硬幣散落營業廳，存戶先行離去，由警衛代為清掃${this.#falls()}`); return; }
    if (c.state === 'waiting') {
      this.waitT += dt;
      if (this.waitT > 120 || (s.phase !== 'shift' && this.waitT > 2)) {
        a.say(c, 'coins.bored'); a.later(4, () => s.crowd.leave(c));
        this.#end('bored', `存戶攜一元硬幣 300,000 枚到行，不慎散落營業廳，候位逾時，自行拾回並表示短少 3 元${this.#falls()}`);
      }
    }
    // 數到一半被打斷
    const svc = this.svc;
    if (svc && s.svc === svc && svc.stepIndex !== this.idx) {
      this.idx = svc.stepIndex;
      if (svc.steps[1] === 'count' && this.idx > 1 && this.idx <= 4) {
        const n = this.idx - 1;
        a.k.monitor([`${a.nameOf(c)}　存款・一元硬幣`, `已清點：${(n * 1000).toLocaleString()} 枚`, `!尚餘：${(TOTAL - n * 1000).toLocaleString()} 枚`, '👉 繼續清點']);
        if (n === 2 && !this.recount) {
          this.recount = 1;
          const by = a.near(c.pos, 9, 1)[0] ?? c;
          a.later(0.8, () => a.say(by, 'coins.time'));
          a.later(3.2, () => { if (s.svc !== svc) return; a.say(c, 'coins.lost'); svc.stepIndex = 1; this.idx = 1; s.hud.task(svc); a.k.monitor([`${a.nameOf(c)}　存款・一元硬幣`, '!清點中斷：行員忘記數到哪裡', '已清點：0 枚', '👉 重新清點']); });
        }
      }
    }
  }

  // 警衛來擺「小心地滑」的牌子，第一個踩到的就是他
  #signUp() {
    const a = this.a, g = this.over ? null : a.guardTake(); if (!g) return;
    this.guard = g; g.setAction('walk');
    this.sign = buildSign(); this.sign.position.set(0, -0.35, 0.12); g._model.arms[1].hand.add(this.sign);
    a.move(g, [V(3.0, -8.6), V(2.6, -5.6), V(1.0, -5.4), V(-0.3, -5.2)], 1.7, () => this.#signDown(), 'idle');
  }
  #guardFell() {
    const a = this.a; if (!this.sign || this.signed) return;
    a.stage.stop(this.guard); a.later(3.6, () => this.#signDown());
  }
  #signDown() {
    const a = this.a, g = this.guard; if (this.signed) return; this.signed = true;
    this.sign.removeFromParent(); a.add(this.sign); this.sign.position.set(g.group.position.x + 0.45, 0, g.group.position.z + 0.35); this.sign.rotation.set(0, 0.2, 0);
    a.say('guard', 'coins.slip');
    a.later(1.6, () => { a.guardHome(); });
  }

  // 倒零錢的人倒下了：硬幣照樣收回推車，推車推出去
  onDead() { this.svc = null; this.#end('dead', `存戶服務提前終止，一元硬幣 300,000 枚由警衛代為清點裝車，暫存騎樓${this.#falls()}`); }

  #falls() { const n = this.patch?.falls ?? 0; return n ? `；期間來賓及同仁滑倒 ${n} 人次` : ''; }

  // 滅火器吹、辦公椅輾過去
  #blown(dt) {
    const a = this.a, s = this.s, sp = a.rocket.spraying();
    this.blowT = (this.blowT ?? 0) - dt;
    if (this.blowT <= 0) {
      this.blowT = 0.1;
      let n = 0;
      if (sp?.fwd) n += this.sea.blow(sp.from, sp.fwd, 3.4, 6.5);
      if (a.rocket.riding && a.rocket.vel.length() > 0.8) n += this.sea.blow(a.rocket.pos, a.rocket.vel, 0.6, a.rocket.vel.length() * 0.7, -2);
      if (n > 6) s.audio.play('coins', { at: sp?.from ?? a.rocket.pos, volume: 0.6, rate: rnd(0.9, 1.3) });
    }
    if (this.over || !this.patch || this.svc) return;
    if (this.sea.blown > N * 0.12 && !this.cried) { this.cried = true; a.say(this.c, 'coins.blow1'); this.c.person.setExpression('shocked'); }
    if (this.sea.blown > N * 0.42) {
      a.say(this.c, 'coins.blow2');
      const out = Math.round(this.sea.out / N * TOTAL);
      const c = this.c;
      if (c.seat) { c.seat.taken = null; c.seat = null; }
      c.state = 'ab_scene'; c.onArrive = null;
      c.goTo(s.crowd.route(c.pos, V(SPILL.x + 0.4, SPILL.z - 0.4)), () => c.person.setAction('pick_up'), { run: true });
      a.later(5, () => s.crowd.leave(c, { angry: true }));
      this.#end('blown', `行員以滅火器清理散落之一元硬幣，${out > 500 ? `約 ${out.toLocaleString()} 枚吹至騎樓，` : '硬幣均勻分布於營業廳，'}已請存戶自行拾回${this.#falls()}`, { boss: 2 }, 4.5);
    }
  }

  onCalled(svc) { svc.steps = ['ask', 'count', 'count', 'count', 'stamp', 'give']; svc.fake = 'none'; svc.acct = { balance: 'NT$ 1,204', tag: '往來等級：一般戶', vip: false, brokeBully: false }; }
  onArrived(svc) {
    const a = this.a; this.svc = svc; this.idx = svc.stepIndex; svc.patienceMax *= 1.6;
    a.k.monitor([`${a.nameOf(this.c)}　存款・300,000 元`, '面額：1 元　枚數：300,000', '!點鈔機每次可清點 1,000 枚', '👉 或請洽 2 號櫃檯']);
    const f = svc.items.form; if (f) { const o = flatSheet(0.16, 0.22, formTex()); o.position.y = 0.0036; f.add(o); }
  }
  use(id) {
    const s = this.s, a = this.a, c = this.c, svc = s.svc;
    if (this.over || !svc || svc !== this.svc || this.ended) return false;
    if (id === 'form' && s.held?.kind === 'reject_stamp') {
      s.player.playHands('stamp', 0.4); s.audio.play('stamp');
      const f = svc.items.form?.position; if (f) { const m = makeStampMark('退件'); m.position.set(f.x + 0.02, f.y + 0.006, f.z + 0.04); s.scene.add(m); s.dynamic.push(m); }
      a.k.drop(); this.ended = true; c.person.setAction('shrug'); a.say(c, 'coins.reject');
      a.later(2.6, () => { if (s.svc === svc) a.k.endService({}); });
      this.#end('rejected', `一元硬幣 300,000 枚存款案退件，請存戶換成千元鈔後再行辦理${this.#falls()}`);
      return true;
    }
    return false;
  }
  onSvcEnd(svc, done) {
    this.svc = null;
    if (this.over) return;
    if (done) { this.a.say(this.c, 'coins.done', { delay: 1.4 }); this.#end('served', `清點一元硬幣 300,000 枚完成，其間因來賓詢問時間，重新清點 ${this.recount} 次；短少 1 枚，已請存戶於營業廳自行尋找${this.#falls()}`); }
    else if (this.c.state === 'w2') { this.a.say('peipei', 'coins.w2', { delay: 3 }); this.#end('shoved', `一元硬幣 300,000 枚存款案，經轉介 2 號櫃檯續辦${this.#falls()}`); }
    else this.#end('ignored', `一元硬幣 300,000 枚存款案，清點未及完成，存戶逾時離去${this.#falls()}`);
  }

  // 收場：硬幣一枚一枚跳回推車，推車收走
  #end(outcome, text, extra = {}, delay = 1.5) {
    const a = this.a; if (this.over) return;
    this.ended = true;
    if (this.phase === 'in' || this.phase === 'stop') this.lines?.cancel(); // 還沒倒出來：不倒了
    a.log('coins', text, extra);
    a.finish(this, outcome);
    a.later(delay, () => { if (this.phase === 'done') return; a.slick.remove(this.patch); this.phase = 'gather'; this.cart.userData.tip.rotation.x = 0; this.sea.gather(this.cart.position, 3.2); this.gT = 0; this.s.audio.play('coins', { at: this.cart.position, volume: 0.9 }); a.later(1.6, () => this.s.audio.play('coins', { at: this.cart.position, volume: 0.8, rate: 1.2 })); });
  }
  #cartHome() {
    this.phase = 'done'; this.cart.userData.sacks.forEach((o) => { o.visible = true; });
    const c = this.c, a = this.a;
    // 警衛把推車推出去：推車自己滑到門口外面
    const from = this.cart.position.clone(), g = this.cart; let t = 0;
    const step = () => {
      const s = this.s; // 前面站著員警、警衛、玩家：等一下再過（最多等 6 秒）；躺在路上的人頂到旁邊
      s.react.mayhem.weapons?.after.shove(g.position, 0.75);
      const stop = [...s.police.officers, s.guard, ...a.actors].some((p) => p.group.position.z < g.position.z && p.group.position.distanceTo(g.position) < 1.1);
      if (stop && (this.waited = (this.waited ?? 0) + 0.05) < 6) { a.later(0.05, step); return; }
      // 先繞過長椅，再從大門中間出去
      t += 0.05; const k = Math.min(1, t / 5), z = from.z + (-18.5 - from.z) * k, out = Math.min(1, Math.max(0, (-10.6 - z) / 2.6)); g.rotation.y = Math.PI; g.position.set(from.x + (3.0 - from.x) * Math.min(1, k * 2.5) + (1.1 - 3.0) * out, 0, z); if (k < 1) a.later(0.05, step); else this.swept = true; };
    step(); void c;
  }
  lingering() { return !this.swept; }
  dispose() { if (this.sign) { this.sign.removeFromParent(); this.a.remove(this.sign); this.sign.userData.tex.dispose(); if (!this.signed) { this.signed = true; this.s.react.guardBusy = false; } } this.a.slick.remove(this.patch); this.a.remove(this.cart); this.sea.dispose(); this.tex.dispose(); }
}
Coins.prototype.exclusive = true;
