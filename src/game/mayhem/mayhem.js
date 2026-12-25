// 亂丟亂砸的總管：聲音、打擊感（頓格、鏡頭震動、撞擊的碎屑和閃光、壓扁回彈）、人物倒地、可撞倒的東西、連續命中越來越誇張。
// 畫面上不出現任何數字：連續命中只靠聲音、鏡頭和旁人的反應表現。
// 做法參考 Vlambeer〈The Art of Screenshake〉（命中時停一下、鏡頭震動、聲音加低頻）和 Juice it or lose it（壓扁回彈、碎屑）。
import * as THREE from 'three';
import { LOW } from '../quality.js';
import { World } from './world.js';
import { Bodies } from './bodies.js';
import { Breakables } from './breakables.js';
import { Impacts } from '../../audio/impacts.js';
import { Ambience } from '../../audio/ambience.js';
import { kindOf } from './kinds.js';
import { makeStampMark } from '../props.js';
import { Weapons } from './weapons.js';
import { Catches } from './catch.js';
import { CoinRun } from './coinrun.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const DUST = { hard: [0xe9e6de, 0xcfcac0], glass: [0xdff3f7, 0xffffff], metal: [0xdadde0, 0xffffff], wood: [0xc79a62, 0xa77a45], soft: [0xd94a44, 0xf0ebe2], tile: [0xf3f1ec, 0xdad6cd], screen: [0x2c3138, 0x7fd0ff] };
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

function burstTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  g.fillStyle = '#fff6c9'; g.strokeStyle = '#ff9d1c'; g.lineWidth = 5; g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, r = i % 2 ? 26 : 58; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fill(); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Mayhem {
  constructor(shift, react) {
    this.s = shift; this.react = react;
    this.projectiles = shift.projectiles;
    this.player = shift.player;
    this.clock = 0;
    this.sound = new Impacts(shift.audio);
    this.world = new World();
    this.bodies = new Bodies(this);
    this.breakables = new Breakables(this);
    this.ambience = new Ambience(shift);
    this.catches = new Catches(this); // 客人接住丟回來
    this.fx = { frozen: false }; // 截圖工具用：frozen 時不動
    this.stop = 0; this.stopCd = 0;
    this.streak = 0; this.streakT = 0;
    this.squash = []; this.marks = []; this.flashes = [];
    this.stats = { hits: 0, world: 0, stops: 0 };
    // 場景碰撞：一進來就建（幾十毫秒）
    try {
      this.breakables.before(shift.branch);
      this.world.build(shift.branch, this.breakables.skip);
      this.breakables.after(shift.branch, this.world);
    } catch (e) { console.warn('[mayhem] 場景碰撞沒建起來，退回只有地板和檯面', e); this.world.ready = false; }
    this.projectiles.world = this.world;
    this.projectiles.fx = this;
    // 命中閃光（共用 3 張）
    const tex = burstTexture();
    for (let i = 0; i < (LOW ? 2 : 3); i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
      sp.visible = false; sp.renderOrder = 15; shift.scene.add(sp);
      this.flashes.push({ sp, t: 1, size: 0.4 });
    }
    this.weapons = new Weapons(this); // 防身用品抽屜、武器、收屍、警察到場（weapons.js／cleanup.js）
  }

  // ---------- 誰可以拿來搞笑 ----------
  // 老人、被騙的人、快哭的人被打只有壞後果：不倒地、不出怪聲、不算連續命中，旁邊也沒有人笑。
  canSlapstick(target) {
    if (target.kind === 'customer') return !this.react.isFragileCust(target.customer);
    if (target.kind === 'errand') return !!this.s.errand?.def?.canHit;
    return true;
  }
  infoOf(target) {
    const person = target.person;
    let memo = this.voiceMemo?.get(person);
    if (!memo) {
      const female = target.kind === 'customer' ? target.customer.voice !== 'm' : target.kind === 'coworker';
      memo = { female, pitch: rnd(0.88, 1.14), helmet: person._look?.hair === 'helmet' };
      (this.voiceMemo ??= new WeakMap()).set(person, memo);
    }
    return memo;
  }

  // ---------- Projectiles 的回呼 ----------
  thrown(p) {
    this.sound.whoosh(p.K.m, p.mesh.position);
    this.breakables.release(p.kind, true, p);
  }

  // 砸到人。回 false = 這個人不搞笑
  hitPerson(p, target, dir, speed) {
    const at = p.mesh.position.clone(), power = p.power * (target.customer ? this.react?.notice?.more.force(target.customer) ?? 1 : 1), info = this.infoOf(target); // 同一個人越丟倒得越誇張
    this.stats.hits++;
    if (!this.canSlapstick(target)) {
      this.sound.hit('soft', 'body', 3, at, { why: '人:不搞笑' });
      this.streak = 0;
      return false;
    }
    const n = this.#bump();
    this.sound.body(p.K.snd, p.zone, power, at, { helmet: info.helmet && !this.bodies.hatGone(target.person) });
    if (power >= 0.9) this.sound.vocal('yelp', info.female, at, { pitch: info.pitch });
    else if (power >= 0.3 || Math.random() < 0.5) this.sound.vocal('grunt', info.female, at, { pitch: info.pitch, volume: power < 0.3 ? 0.55 : 1 });
    // 身體反應（這個人自己的 hit() 動畫只留一點點，其餘由 bodies 接手）
    const type = this.bodies.react(target.person, { zone: p.zone, power, dir, info: { ...info, sweep: p.zone === 'legs' }, by: { obj: p.kind } });
    target.person.hitScale = type === 'stagger' || type === 'flinch' ? Math.min(1, 0.25 + power * 0.6) : 0.04;
    (this.scaled ??= []).push(target.person); // 下一幀清掉，免得沒用到的倍率留到別的地方
    // 打擊感
    const heavy = power >= 0.9;
    if (heavy) this.hitStop(0.07 + Math.min(0.05, n * 0.008));
    this.shake(heavy ? 0.16 : 0.07, (heavy ? 0.02 : 0.006) * (1 + Math.min(n, 6) * 0.12), at);
    if (heavy) this.punch(1.6 + Math.min(n, 6) * 0.3);
    this.flash(at, heavy ? 0.55 : 0.28);
    this.sparks(at, dir, heavy ? 9 : 4, [0xffe788, 0xffffff, 0xffc94b], 2.6);
    this.#squash(p);
    this.#escalate(n, target, at);
    return true;
  }

  // 已經打過的人又彈到一下
  bump(p, speed) { this.sound.hit(p.K.snd, 'body', speed * 0.6, p.mesh.position, { why: '人:彈到' }); }

  // 砸到場景
  hitWorld(p, hit, speedN) {
    const at = v1.set(hit.x, hit.y, hit.z).clone();
    const K = p.K, first = p.bounces === 1;
    this.stats.world++;
    this.sound.hit(K.snd, hit.name, speedN, at, p.debris ? { scale: 0.7 } : undefined);
    if (p.kind === 'coin' && hit.ny > 0.6 && speedN < 3 && !p.rolled) { p.rolled = true; if (Math.random() < 0.35) this.sound.one('硬幣在滾', 'coin_roll', at, { volume: 0.4, gap: 0.5 }); }
    if (K.flutter && first) this.sound.one('紙在飄', 'paper_flap', at, { volume: 0.35, gap: 0.2 });
    if (p.debris) return;
    const force = K.m * speedN; // 動量
    if (speedN > 3 && force > 0.3) {
      const n = Math.min(LOW ? 4 : 9, Math.round(2 + force * 2.5));
      this.sparks(at, v2.set(hit.nx, hit.ny, hit.nz), n, DUST[hit.name] ?? DUST.hard, 1.6);
      this.shake(0.08, Math.min(0.012, force * 0.005), at);
      this.#squash(p);
    }
    if (K.mark && speedN > 4 && first) this.#mark(K.mark, hit);
    if (K.beep && speedN > 4) this.sound.one('計算機被摔到', 'number_beep', at, { volume: 0.5, rate: 1.4, gap: 0.3 });
    if (first && !p.hit) this.react.onImpact?.(p, hit);
  }

  burst(p, type) {
    const at = p.mesh.position;
    if (type === 'sheets') this.sound.one('傳票散開', 'paper_flutter', at, { volume: 0.8 });
    else if (type === 'coins') this.sound.one('零錢噴出來', 'coin_spill', at, { volume: 0.9 });
    else if (type === 'shatter') this.sound.hit('click', 'glass', 9, at, { why: `${p.kind}碎掉` });
    else if (type === 'oranges') this.sound.one('橘子滾出來', 'o_soft', at, { volume: 0.8, rate: 1.3 });
    if (type === 'food' && p.hit) this.#splat(p);
  }

  settle(p) { if (Math.random() < 0.3) this.sound.one('硬幣停下來', 'o_coin_2', p.mesh.position, { volume: 0.16, rate: 1.4, gap: 0.12 }); }

  // ---------- 打擊感 ----------
  hitStop(sec) {
    if (this.stopCd > 0 || this.s.slowmo > 0) return;
    this.stop = sec; this.stopCd = 0.3; this.stats.stops++;
    this.s.timeScale = 0.05;
  }
  shake(sec, amp, at) {
    const d = at ? this.s.camera.position.distanceTo(at) : 0;
    const k = Math.max(0, 1 - d / 13);
    if (k * amp > 0.0015) this.player.shake?.(sec, amp * k);
  }
  punch(deg) { const cam = this.s.camera; cam.fov = Math.max(40, cam.fov - deg); cam.updateProjectionMatrix(); }
  flash(at, size) {
    const f = this.flashes.reduce((a, b) => (b.t > a.t ? b : a));
    f.t = 0; f.size = size; f.sp.position.copy(at); f.sp.visible = true; f.sp.material.rotation = rnd(0, 6.28);
  }
  sparks(at, dir, n, colors, speed) {
    if (LOW) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      v2.set(dir.x * rnd(0.2, 1) + rnd(-1, 1), dir.y * rnd(0.2, 1) + rnd(0.2, 1.3), dir.z * rnd(0.2, 1) + rnd(-1, 1)).multiplyScalar(speed);
      this.projectiles.spawn('bit', at, v2, { pool: 'bit', simple: true, color: colors[i % colors.length], scale: rnd(0.01, 0.022), ttl: rnd(0.35, 0.7) });
    }
  }
  // 倒地揚起的灰
  puff(at, n) {
    if (LOW) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.28);
      v2.set(Math.cos(a) * rnd(0.8, 1.8), rnd(0.3, 0.9), Math.sin(a) * rnd(0.8, 1.8));
      this.projectiles.spawn('bit', at, v2, { pool: 'bit', simple: true, color: 0xe6e2d8, scale: rnd(0.018, 0.034), ttl: rnd(0.3, 0.55) });
    }
  }
  #squash(p) { if (!p.pool && !p.squashing) { p.squashing = true; this.squash.push({ p, t: 0, base: p.mesh.scale.clone() }); } }

  // 印章砸在牆上、玻璃上、地上會留一個章
  #mark(text, hit) {
    const m = makeStampMark(text);
    m.scale.setScalar(2.4);
    m.position.set(hit.x + hit.nx * 0.004, hit.y + hit.ny * 0.004, hit.z + hit.nz * 0.004);
    m.rotation.set(0, 0, 0);
    m.quaternion.setFromUnitVectors(v2.set(0, 0, 1), new THREE.Vector3(hit.nx, hit.ny, hit.nz));
    m.rotateZ(rnd(-0.6, 0.6));
    m.userData.noCollide = true;
    this.s.scene.add(m); this.marks.push(m);
    if (this.marks.length > (LOW ? 6 : 14)) this.s.scene.remove(this.marks.shift());
  }

  // 便當砸在人身上：幾粒飯黏在原地
  #splat(p) {
    const at = p.mesh.position;
    for (let i = 0; i < (LOW ? 3 : 7); i++) {
      v2.set(at.x + rnd(-0.12, 0.12), at.y + rnd(-0.15, 0.12), at.z + rnd(-0.12, 0.12));
      const b = this.projectiles.spawn('bit', v2, v1.set(0, 0, 0), { pool: 'bit', color: [0xfafaf5, 0xe85d2a, 0x4ea832][i % 3], scale: rnd(0.008, 0.014), ttl: rnd(1.2, 2.2) });
      b.resting = true; if (b.pool) b.pool.put(b.slot, b.mesh);
    }
  }

  // ---------- 連續命中：越來越誇張（只有聲音、鏡頭和旁人） ----------
  #bump() {
    this.streak = this.streakT > 0 ? this.streak + 1 : 1;
    this.streakT = 4.5;
    return this.streak;
  }
  #escalate(n, target, at) {
    if (n < 2) return;
    const crowd = this.s.crowd.list.filter((c) => (c.state === 'waiting' || c.state === 'visitor') && c !== target.customer && !this.react.isFragileCust(c) && !c.informing && !c.filming);
    const near = crowd.map((c) => ({ c, d: c.pos.distanceTo(at) })).filter((o) => o.d < 10).sort((a, b) => a.d - b.d);
    const who = near[0]?.c, where = who ? who.person.getHeadPosition(new THREE.Vector3()) : at;
    const S = this.sound;
    this.#later(0.22, () => {
      if (n === 2) S.crowd('snicker', where);
      else if (n === 3) { S.one('連中三下', 'rimshot', undefined, { volume: 0.5, vary: 0.02, gap: 1 }); if (who) S.crowd('snicker', where); }
      else if (n === 4) { S.crowd('ooh', where); S.one('連中四下', 'sting_boing', undefined, { volume: 0.4, gap: 1 }); }
      else if (n === 5) { S.crowd('laugh', where); S.crowd('claps', where); }
      else {
        S.one('連中很多下', 'sting_tada', undefined, { volume: 0.45, rate: 1 + Math.min(0.3, (n - 6) * 0.05), vary: 0.01, gap: 1.2 });
        if (near.length) { S.crowd('claps', where); S.crowd('laugh', where, { volume: 0.8 }); }
        if (n >= 8 && n % 2 === 0 && near.length > 1) S.one('大家歡呼', 'crowd_cheer', undefined, { volume: 0.4, gap: 3 });
      }
    });
    // 旁邊的人有動作：偷看 → 拍手 → 歡呼
    if (n >= 4) for (const { c } of near.slice(0, n >= 6 ? 3 : 1)) {
      const p = c.person, was = p._action;
      if (this.bodies.busy(p) || was === 'clap' || was === 'cheer') continue;
      const act = n >= 6 ? 'cheer' : 'clap';
      this.#later(rnd(0.3, 0.7), () => { if (p._action === was) { p.setAction(act); this.#later(1.7, () => { if (p._action === act) p.setAction(c.idleAction ?? was ?? 'idle'); }); } });
    }
  }

  #later(t, fn) { (this.timers ??= []).push({ t, fn }); }

  // 給反應系統：地上／牆上多了一筆亂象（紅龍倒了之類），目前只記給測試看
  onMess(kind, at) { (this.mess ??= []).push({ kind, t: +this.clock.toFixed(1) }); if (this.mess.length > 60) this.mess.shift(); }

  // ---------- 每幀（dt 已經乘過 timeScale） ----------
  update(dt) {
    const s = this.s;
    const ts = s.timeScale || 1;
    if (dt <= 0 || this.fx.frozen) return;
    const raw = dt / ts;
    // 頓格：用真實時間倒數
    if (this.stop > 0) {
      this.stop -= raw;
      if (this.stop <= 0 && s.slowmo <= 0) s.timeScale = 1;
    } else if (s.timeScale === 0.05 && s.slowmo <= 0) s.timeScale = 1;
    if (this.stopCd > 0) this.stopCd -= raw;
    this.clock += dt;
    this.sound.tick(dt);
    if (this.scaled?.length) { for (const p of this.scaled) p.hitScale = undefined; this.scaled.length = 0; }
    if (this.streakT > 0) { this.streakT -= dt; if (this.streakT <= 0) this.streak = 0; }
    if (this.timers?.length) for (let i = this.timers.length - 1; i >= 0; i--) { const q = this.timers[i]; q.t -= dt; if (q.t <= 0) { this.timers.splice(i, 1); q.fn(); } }
    this.bodies.update(dt);
    this.catches.update(dt);
    if (this.coinRun && !this.coinRun.update(dt)) this.coinRun = null;
    this.breakables.update(dt);
    this.ambience.update(dt);
    this.weapons.update(dt, raw);
    // 壓扁回彈
    for (let i = this.squash.length - 1; i >= 0; i--) {
      const q = this.squash[i]; q.t += raw;
      const k = Math.min(1, q.t / 0.16), a = Math.sin(k * Math.PI) * 0.32;
      if (q.p.dead || q.p.ttl - q.p.life < 0.5) { this.squash.splice(i, 1); continue; }
      q.p.mesh.scale.set(q.base.x * (1 + a), q.base.y * (1 - a), q.base.z * (1 + a));
      if (k >= 1) { q.p.mesh.scale.copy(q.base); q.p.squashing = false; this.squash.splice(i, 1); }
    }
    // 命中閃光
    for (const f of this.flashes) {
      if (!f.sp.visible) continue;
      f.t += raw / 0.13;
      if (f.t >= 1) { f.sp.visible = false; continue; }
      const sc = f.size * (0.5 + f.t * 0.9); f.sp.scale.set(sc, sc, 1);
      f.sp.material.opacity = 1 - f.t * f.t;
    }
  }

  // ---------- shift.js 要用的三個小入口 ----------
  // 準星對著可以拿的小物按「用」：回 { kind, mesh, name }，沒有就回 null
  take(id) { return typeof id === 'string' && id.startsWith('mh:') ? this.breakables.take(id) : null; }
  // 要丟出去的模型；不是這邊的東西回 null
  meshFor(kind) { return this.breakables.meshFor(kind) ?? this.extra?.(kind); } // extra：對手戲掉出來的東西（scene-play/gear.js）
  // 手上的東西放下來（沒丟）
  putBack(kind) { this.breakables.release(kind, false); }
  // 客人丟回來、掉在桌上地上的東西：準星對得到的那些模型；撿起來回 { kind, mesh, name }
  loose() { return this.catches.looseMeshes; }
  // 軋帳：會跑的 1 元。回傳 shift.coin 要的那包
  runCoin(found) { this.coinRun?.clean(); this.coinRun = new CoinRun(this, found); return this.coinRun.coin; }
  takeLoose(obj) { return this.catches.takeLoose(obj); }

  // 武器那一包（weapons.js）：shift.js 的 #onAction、#use、提示條、日報各問一次
  act(a) { return this.weapons.act(a); }
  use(h) { return this.weapons.use(h); }
  goal() { return this.weapons.after.goal(); }
  facts() { return this.weapons.after.facts(); }

  // 每一班都會重新 new Shift／Reactions，但場景和這個總管只有一份
  rebind(shift, react) {
    this.bodies.clear(); this.ambience.stop(); this.coinRun = null;
    this.s = shift; this.react = react; this.player = shift.player;
    this.sound.audio = shift.audio; this.ambience.s = shift;
    this.projectiles.clear();
    for (const m of this.marks) shift.scene.remove(m);
    this.marks.length = 0; this.streak = 0; this.stop = 0; this.timers = [];
    this.breakables.reset();
    this.weapons.rebind();
    this.catches.reset();
    return this;
  }
}

export { kindOf };
