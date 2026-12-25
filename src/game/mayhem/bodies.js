// 人被打到之後身體怎麼反應：晃一下、轉圈、跌坐、整個人倒下去、往前趴，帽子假髮飛掉、身上的東西掉滿地、撞到旁邊的人。
// 一定會爬起來，不流血。（例外：武器那邊（cleanup.js）給 info.stay 的人躺著不再起來，之後由它搬走。）
//
// ★ 跟人物模型有接觸的地方全部在這個檔（其他 mayhem 檔案只叫 Bodies 的方法）。
// 人物模型有給的接點就用（people 線，說明在 src/characters/person.js）：
//   person.nudge(部位, x, y, z)、person.rig[部位].rotation：頭、身體、手、腳各自彈一下／多轉一點
//   person.dropCarried()：手上的東西全部掉出來，回傳一模一樣的 Mesh（userData.carry 是名字）。掉在地上，過幾秒他自己彎腰撿回來（carry(名字, true)）
//   person.detachHeadwear()／attachHeadwear()：帽子、安全帽、假髮飛掉（userData.headwear 是哪一種），過幾秒自己撿起來戴回去
//   這些 Mesh 的幾何和材質是那個人的，這裡只負責丟出去和收掉，不 dispose。
// 沒有上面這幾個方法的人物照舊：手上的東西用 carry(名字, false) 加 props.js 另外做一個掉在地上，帽子另外做一頂飛出去。
// 還沒有的接點（有了會優先用，下面的暫時做法就自動停用）：
//   person.playTumble(type, dirWorld, power) → 回傳秒數。type：flinch｜stagger｜hop｜spin｜rock｜pratfall｜flat｜trip｜chair
// 暫時做法用到的內部欄位：person._offset（整個人的位移／旋轉）、_action、_pose.sit、_look、_carried、_backDepth、_model.hips、_scaleY、update()。
import * as THREE from 'three';
import { LOW } from '../quality.js';
import { makeHeadwear, makeLoosePhone, makePen } from './items.js';
import * as Props from '../props.js';

// 客人手上拿的東西 → [掉在地上算哪一種（kinds.js）, 用 props.js 的哪個函式做（還沒有那個函式就不掉）, 會不會撿回來]
// 一個一個寫明是為了打包時只帶用到的那幾個
const GOODS = {
  docs: ['passbook', () => Props.makePassbook?.(), true], envelope: ['envelope', () => Props.makeEnvelope?.(), true],
  umbrella: ['umbrella', () => Props.makeUmbrella?.(), true], bag: ['tote', () => Props.makeEcoBag?.(), true],
  sack: ['coinbag', () => Props.makeCoinBag?.(), true], drink: ['drink', () => Props.makeDrinkCup?.(), false],
};
// dropCarried() 掉出來的東西（mesh.userData.carry）→ [算哪一種（kinds.js：多重、多彈、什麼聲音、會不會散開）, 會不會撿回來, 另外調整]
// 存摺和公文袋是紙、零錢袋是一袋硬幣（落地會灑出來）、雨傘是塑膠桿、環保袋是軟的、飲料會潑出來所以不撿。
// 手機、號碼牌、筆、零食、咖啡杯是做動作時才拿在手上的，換下一個動作會自己再拿出來，所以不用撿。
const CARRY = {
  docs: ['passbook', true], envelope: ['envelope', true], umbrella: ['umbrella', true], bag: ['tote', true], sack: ['coinbag', true], drink: ['drink', false],
  phone: ['phone', false], ticket: ['ticket', false], pen: ['pen', false], snack: ['snack', false], cup: ['drink', false, { m: 0.08, burst: null }],
};
// 頭上飛掉的那一頂（mesh.userData.headwear）：帽子用 kinds.js 的 hat；安全帽是硬的、重的；假髮更輕、更會飄
const HEADWEAR = { helmet: { m: 0.35, e: 0.38, drag: 0.1, flutter: 0, snd: 'plastic' }, wig: { m: 0.03, e: 0.05, drag: 1.3, flutter: 0.5 } };
const FLAT = [0, 0, 0]; // people 給的 Mesh 原點在底部、最薄的一面朝下：停下來就是平放

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeIn = (k) => k * k;
const easeOut = (k) => 1 - (1 - k) * (1 - k);
const backOut = (k) => { const c = 1.9; const u = k - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();

// 各種倒法：down 倒到地上的時間點、lie 躺多久、up 爬起來花多久
const TUMBLE = {
  flinch: { dur: 0.35 },
  stagger: { dur: 1.1 },
  hop: { dur: 1.2 },
  spin: { dur: 1.5 },
  chair: { dur: 1.7 },
  rock: { dur: 1.1 }, // 坐在椅子上被打：往後一仰、腳翹起來，再坐回去
  pratfall: { down: 0.42, lie: 1.1, up: 1.15 },
  flat: { down: 0.52, lie: 1.3, up: 1.45 },
  trip: { down: 0.48, lie: 1.1, up: 1.5 },
};
const DOWN = new Set(['pratfall', 'flat', 'trip']);

export class Bodies {
  constructor(mayhem) {
    this.m = mayhem;
    this.active = new Map(); // person → 狀態
    this.memo = new WeakMap(); // person → { hatGone, dropAt }
    this.queue = []; // 延後發生的連鎖
    this.pickups = []; // 掉在地上、等一下要撿回來的東西
  }

  // 丟東西要瞄的位置：倒在地上的人，位置在他倒下去的地方（邏輯位置可能已經走掉了）
  // 踉蹌退開的人也一樣：身體不在邏輯位置上，照看得到的位置瞄
  at(person, out) {
    const st = this.active.get(person);
    if (st?.anchor) return out.copy(st.anchor);
    const b = person.shift;
    if (!b || Math.abs(b.x) + Math.abs(b.z) < 0.15) return null;
    const y = person.group.rotation.y, c = Math.cos(y), s = Math.sin(y);
    return out.copy(person.group.position).add(v3.set(c * b.x + s * b.z, 0, -s * b.x + c * b.z));
  }

  // 往 dir 退 far 公尺，家具、櫃檯、旁邊的人擋在哪裡。回傳 { far 真的能退多少, grab 手可以扶的地方（世界座標）}
  #room(person, dir, far) {
    const from = (this.at(person, v3) ?? v3.copy(person.group.position)), x = from.x, z = from.z, pad = 0.27;
    const boxes = this.m.s?.branch?.colliders ?? [];
    let free = far, wall = null;
    for (const c of boxes) {
      if (c.minZ < -1e4 || c.maxX < x - 2 || c.minX > x + 2 || c.maxZ < z - 2 || c.minZ > z + 2) continue;
      let t0 = -Infinity, t1 = Infinity;
      for (const [p, d, a, b] of [[x, dir.x, c.minX - pad, c.maxX + pad], [z, dir.z, c.minZ - pad, c.maxZ + pad]]) {
        if (Math.abs(d) < 1e-5) { if (p <= a || p >= b) t0 = Infinity; continue; }
        const m = (a - p) / d, n = (b - p) / d; t0 = Math.max(t0, Math.min(m, n)); t1 = Math.min(t1, Math.max(m, n));
      }
      if (t0 >= t1 || t1 <= 0) continue;
      // 本來就貼著它站：往外退可以，往裡面退不行
      if (t0 < 0) { if (t1 < -t0) continue; t0 = 0; }
      if (t0 < free) { free = t0; wall = c; }
    }
    for (const t of this.m.projectiles.targets) {
      const o = t.person; if (o === person || !o.group.visible) continue;
      const g = o.group.position, ox = g.x - x, oz = g.z - z, along = ox * dir.x + oz * dir.z, off = Math.abs(ox * dir.z - oz * dir.x);
      if (along > 0 && off < 0.42) free = Math.min(free, Math.max(0, along - 0.5));
    }
    // 停下來的地方旁邊有沒有東西可以扶（椅背、紅龍、櫃檯：高度到腰附近）
    const ex = x + dir.x * free, ez = z + dir.z * free, top = (c, gx, gz) => {
      const w = this.m.world, cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2, ix = gx + Math.sign(cx - gx) * Math.min(0.05, Math.abs(cx - gx)), iz = gz + Math.sign(cz - gz) * Math.min(0.05, Math.abs(cz - gz));
      return w?.ready ? w.groundY(ix, 1.4, iz, 1) : -Infinity;
    };
    let grab = null, near = 0.72;
    for (const c of wall ? [wall, ...boxes] : boxes) {
      if (c.minZ < -1e4) continue;
      const gx = Math.min(c.maxX, Math.max(c.minX, ex)), gz = Math.min(c.maxZ, Math.max(c.minZ, ez)), d = Math.hypot(gx - ex, gz - ez);
      if (d >= near || d < 0.05) continue;
      const y = top(c, gx, gz); if (y < 0.6 || y > 1.25) continue;
      near = d; grab = { x: gx, y, z: gz };
    }
    return { far: free, grab, bump: !!wall };
  }

  hatGone(person) { return !!this.memo.get(person)?.hatGone; }
  isDown(person) { const st = this.active.get(person); return !!st && DOWN.has(st.type) && st.t > st.def.down * 0.5 && st.t < st.def.down + st.lie; }
  busy(person) { return this.active.has(person); }

  // 決定這一下怎麼倒。回傳倒法的名字
  choose(person, zone, power, dirWorld) {
    if (this.#seated(person)) return power < 0.3 ? 'flinch' : person._action === 'sit_type' ? 'chair' : 'rock'; // 旋轉椅會轉，沙發不會
    if (power < 0.3) return 'flinch';
    const behind = this.#facing(person).dot(dirWorld) > 0.35; // 從背後打到
    if (power < 0.9) return zone === 'legs' ? 'hop' : zone === 'head' && power > 0.55 ? 'spin' : 'stagger';
    if (zone === 'legs') return 'trip';
    if (behind) return 'trip';
    if (zone === 'head') return Math.random() < 0.5 || power > 1.7 ? 'flat' : 'spin';
    return power > 1.9 && Math.random() < 0.4 ? 'flat' : 'pratfall';
  }

  // 被打到（或被旁邊倒下來的人撞到）。info：{ female, depth 連鎖第幾層 }　by：{ obj 丟過來的東西 } 或 { person 倒下來撞到他的人 }，倒地時記事件簿用
  react(person, { zone = 'body', power = 1, dir, type = null, info = {}, by = null } = {}) {
    const d = v1.copy(dir).setY(0); if (d.lengthSq() < 1e-6) d.set(0, 0, -1); d.normalize();
    const dirWorld = d.clone();
    const already = this.active.get(person);
    // 已經躺在地上又被打：在地上彈一下就好
    if (already && DOWN.has(already.type) && already.t < already.def.down + already.lie) {
      already.jolt = 0.35; already.lie += 0.5;
      this.m.sound.one('倒地:又被打', 'butt_bump', already.anchor, { volume: 0.5, rate: 1.3 });
      return 'jolt';
    }
    type ??= this.choose(person, zone, power, dirWorld);
    const strength = clamp01(power / 2) * 0.7 + 0.3;
    let sec;
    if (typeof person.playTumble === 'function') sec = person.playTumble(type, dirWorld, power) ?? 1.5;
    else sec = this.#standIn(person, type, dirWorld, strength, info, zone);
    if (type !== 'flinch') this.m.s?.director?.hurt(person, sec); // 話講到一半被打斷
    this.#jolt(person, zone, dirWorld, strength, type);
    // 帽子假髮飛掉、身上東西掉出來
    if ((zone === 'head' && power > 0.5) || DOWN.has(type)) this.#hat(person, dirWorld, power);
    const dropped = power >= 0.55 ? this.#goods(person, dirWorld) : 0;
    // 力道夠大：硬幣、紙張噴出來。手上有東西的人已經掉了一地，這裡只補少量（號碼牌、手機那些做動作才拿的不算）
    // （坐在排椅上被打到往後仰的也會噴；只有辦公椅上轉圈的不噴）
    if (power >= 0.9 && type !== 'chair') this.#drops(person, dirWorld, dropped > 0 || this.pickups.some((k) => k.person === person && k.name in GOODS));
    if (DOWN.has(type) && !info.quiet) this.m.react?.knockedDown?.(person, type, by); // 整個人倒到地上：事件簿記一筆
    return type;
  }

  #seated(person) { return person._action === 'sit_type' || person._action === 'sit' || (person._pose?.sit ?? 0) > 0.5; }

  // 被打到的那個部位彈一下（頭往後甩、身體一縮、手張開、腳一軟）。人物沒有骨架接點就什麼都不做
  #jolt(person, zone, dir, S, type) {
    if (typeof person.nudge !== 'function') return;
    const yaw = person.group.rotation.y, c = Math.cos(-yaw), s = Math.sin(-yaw);
    const lx = dir.x * c + dir.z * s, lz = -dir.x * s + dir.z * c; // 世界方向 → 他自己的前後左右
    const own = this.active.get(person)?.own || this.active.get(person)?.body; // 人物自己會平衡、會撐地：這裡只補一點點抖動
    const A = (4 + 9 * S) * (own ? 0.3 : 1);
    if (zone === 'head') { person.nudge('head', lz * A, 0, -lx * A); person.nudge('torso', lz * A * 0.25, 0, -lx * A * 0.25); }
    else if (zone === 'legs') { person.nudge(Math.random() < 0.5 ? 'legL' : 'legR', -lz * A, 0, lx * A); person.nudge('torso', -lz * A * 0.4, 0, 0); person.nudge('head', -lz * A * 0.5, 0, 0); }
    else { person.nudge('torso', lz * A * 0.5, 0, -lx * A * 0.5); person.nudge('head', -lz * A * 0.6, 0, lx * A * 0.6); }
    if (S > 0.45 || type === 'spin') { person.nudge('armL', -A * 0.6, 0, -A); person.nudge('armR', -A * 0.6, 0, A); } // 手甩開
    if (type === 'rock') { person.nudge('legL', -A * 1.3, 0, 0); person.nudge('legR', -A * 1.1, 0, 0); } // 坐著：兩腳翹起來
  }
  #facing(person) { const y = person.group.rotation.y; return v2.set(Math.sin(y), 0, Math.cos(y)); }
  #head(person) { return person.getHeadPosition(new THREE.Vector3()); }

  // ---------- 暫時示意：在人物自己的動畫算完之後，再蓋上整個身體的位移和旋轉 ----------
  #standIn(person, type, dirWorld, strength, info, zone) {
    let st = this.active.get(person);
    if (!st) {
      st = { person, orig: person.update, anchor: null };
      person.update = (dt, t) => { st.orig.call(person, dt, t); if (this.active.get(person) === st) this.#apply(st, dt); };
      this.active.set(person, st);
    } else if (st.restore && person._action === 'sit') person.setAction(st.restore);
    const def = TUMBLE[type];
    if (st.body) { person.tumble(null); st.body = null; }
    Object.assign(st, { type, def, zone, t: 0, dir: dirWorld, strength, info, landed: false, upCue: false, jolt: 0, restore: null, spinTurns: 0 });
    st.lie = (def.lie ?? 0) * rnd(0.85, 1.3);
    if (info.lie) st.lie = info.lie; // 指定躺幾秒
    if (info.stay) st.lie = Infinity; // 不會再起來（cleanup.js）
    st.total = def.dur ?? def.down + st.lie + def.up;
    st.side = Math.random() < 0.5 ? -1 : 1;
    if (DOWN.has(type)) {
      st.anchor ??= person.group.position.clone();
      st.body = this.#lies(st);
      if (!st.body && type === 'pratfall') { st.restore = person._action; person.setAction('sit'); } // 屁股著地、腳翹起來
    }
    // 站得住的：身體怎麼晃、腳怎麼踩由人物自己平衡（characters/performance.js），這裡只算時間
    // 力道多大就退多遠：輕輕一下半步，快倒的那種退到一公尺（兩三步）；家具擋著就退到那裡、伸手扶
    const heavy = type === 'stagger' ? clamp01(((strength - 0.3) * 2 / 0.7 - 0.45) / 0.45) : 0;
    const room = type === 'stagger' && typeof person.reel === 'function' ? this.#room(person, dirWorld, (0.16 + 0.46 * strength) * (1 - heavy) + 1.0 * heavy) : null;
    st.own = (type === 'flinch' || type === 'stagger' || type === 'hop') && !!person.reel?.(type, dirWorld, strength, st.zone, room);
    if (type === 'spin') st.spinTurns = strength > 0.75 ? 2 : 1;
    if (type === 'chair') st.spinTurns = strength > 0.6 ? 2 : 1;
    return st.total;
  }

  // 倒下去：先看會背著地、臉朝下、還是一屁股坐下，讓身體轉到那個方向。人物演技還沒載好就回 null（用下面的舊做法）
  #lies(st) {
    const p = st.person;
    if (typeof p.tumble !== 'function') return null;
    const y = p.group.rotation.y, c = Math.cos(y), s = Math.sin(y), sign = st.type === 'trip' && st.info.sweep ? -1 : 1;
    const fx = st.dir.x * sign, fz = st.dir.z * sign, lx = fx * c - fz * s, lz = fx * s + fz * c; // 往他自己的哪個方向倒
    const front = lz > 0.1, kind = st.type === 'pratfall' && !front ? 'butt' : front ? 'front' : 'back';
    const F = { kind, phase: 'down', u: 0, t: 0, side: st.side, stay: !!st.info.stay };
    if (p.tumble(F) === null) return null;
    return { F, fx: lx, fz: lz, turn: front ? Math.atan2(lx, lz) : Math.atan2(-lx, -lz), at: new THREE.Vector3(), x: 0, z: 0 };
  }

  // 倒地 → 躺著 → 爬起來：姿勢在 performance.js，這裡管整個人轉多少、髖部落在哪、貼著地板
  #fallen(st, dt, c, s) {
    const p = st.person, off = p._offset, b = st.body, F = b.F, def = st.def, t = st.t, S = st.strength;
    const tUp = def.down + st.lie, was = F.phase;
    F.phase = t < def.down ? 'down' : t < tUp ? 'lie' : 'up';
    F.u = clamp01(F.phase === 'down' ? t / def.down : F.phase === 'up' ? (t - tUp) / def.up : 1); F.t = Math.max(0, t - def.down);
    const tilt = p.tumble(F), turnK = F.phase === 'down' ? clamp01(F.u * 1.6) : 1;
    q1.setFromAxisAngle(UP, b.turn * turnK * turnK * (3 - 2 * turnK)); q2.setFromAxisAngle(v1.set(1, 0, 0), tilt); q1.multiply(q2);
    let y = p.floorY(q1, b.at, F.kind === 'front');
    if (F.phase === 'down') y = Math.max(0, y) + Math.sin(F.u * Math.PI) * (F.kind === 'front' ? 0.03 : 0.08); // 先騰空一下
    if (st.jolt > 0) { st.jolt -= dt; y += Math.abs(Math.sin(st.jolt * 18)) * 0.09; }
    if (F.phase === 'lie' && was === 'down') { st.landed = true; this.#landed(st); }
    if (!st.upCue && t > tUp - 0.25) { st.upCue = true; this.#gettingUp(st); }
    // 髖部往倒的方向移動；落地再滑一點；爬起來在原地爬，站起來之後自己走回去
    const far = F.phase === 'down' ? F.u * F.u : 1, drop = { butt: 0.34, back: 0.72, front: 0.62 }[F.kind];
    const go = far * (drop + 0.24 * S) + (F.phase === 'down' ? 0 : (1 - Math.exp(-5 * F.t)) * 0.12 * S);
    b.x = b.fx * go; b.z = b.fz * go;
    const g = p.group.position, dx = st.anchor.x - g.x, dz = st.anchor.z - g.z; // 邏輯位置走掉了，身體留在倒下去的地方
    const X = b.x + dx * c + dz * s, Z = b.z - dx * s + dz * c;
    off.quaternion.copy(q1); off.position.set(X - b.at.x, y, Z - b.at.z);
    if (F.phase === 'up') {
      // 最後一段慢慢轉回原本面對的方向、腳踩到地上（shift 是身體離開原位多遠，person.js 會讓腳跟著踩回去）
      const k = clamp01((F.u - 0.78) / 0.22), e = k * k * (3 - 2 * k);
      p.shift.x = X; p.shift.z = Z; p.shift.yaw = b.turn;
      if (e > 0) { q2.setFromAxisAngle(UP, b.turn); off.quaternion.slerp(q2, e); off.position.lerp(v1.set(X, 0, Z), e); }
    } else p.shift.x = p.shift.z = p.shift.yaw = 0;
    if (t >= st.total) this.#end(st);
  }

  #apply(st, dt) {
    const p = st.person, off = p._offset;
    if (!off || !p.group.parent) { this.#end(st); return; }
    const baseY = off.position.y; // 人物自己這一格算好的高度（坐在椅子上會墊高），疊在上面
    st.t += dt;
    const t = st.t, def = st.def, S = st.strength;
    // 世界方向 → 人物自己的座標
    const yaw = p.group.rotation.y;
    const c = Math.cos(-yaw), s = Math.sin(-yaw);
    if (st.own) { if (t >= st.total) this.#end(st); return; }
    if (st.body) { this.#fallen(st, dt, c, s); return; }
    const lx = st.dir.x * c + st.dir.z * s, lz = -st.dir.x * s + st.dir.z * c;
    const axis = v1.set(lz, 0, -lx); // 繞這個軸轉 = 往 dir 的方向倒
    let tilt = 0, spin = 0, slide = 0, y = 0, sideTilt = 0;
    const type = st.type;

    if (type === 'flinch') {
      const k = clamp01(t / def.dur);
      tilt = Math.sin(k * Math.PI) * 0.1 * (1 - k);
      slide = Math.sin(k * Math.PI) * 0.03;
    } else if (type === 'stagger') {
      // 往後踉蹌兩三步，身體前後晃
      const k = clamp01(t / def.dur), fade = (1 - k) * (1 - k);
      slide = Math.sin(k * Math.PI * 0.9) * 0.5 * S * (1 - k * 0.6);
      tilt = Math.sin(t * 15) * 0.3 * S * fade + 0.16 * S * fade;
      sideTilt = Math.cos(t * 11) * 0.2 * S * fade;
      y = Math.abs(Math.sin(t * 11)) * 0.06 * fade;
    } else if (type === 'hop') {
      // 腳被打到：單腳跳
      const k = clamp01(t / def.dur), fade = 1 - k;
      y = Math.abs(Math.sin(t * 13)) * 0.16 * fade;
      slide = k * 0.25 * S;
      sideTilt = st.side * 0.2 * fade;
      tilt = -0.14 * fade;
    } else if (type === 'rock') {
      const k = clamp01(t / def.dur);
      tilt = Math.sin(k * Math.PI) * (0.25 + 0.4 * S) * (1 - k * 0.3) + Math.sin(t * 14) * 0.05 * (1 - k);
      y = Math.sin(k * Math.PI) * 0.03;
    } else if (type === 'spin' || type === 'chair') {
      // 被打得原地轉圈，轉完還在晃
      const turn = type === 'chair' ? 0.75 : 0.6, k = clamp01(t / (def.dur * turn));
      spin = st.side * st.spinTurns * Math.PI * 2 * easeOut(k);
      const k2 = clamp01((t - def.dur * turn) / (def.dur * (1 - turn)));
      if (type === 'spin') {
        const dizzy = k < 1 ? k : 1 - k2;
        sideTilt = Math.sin(t * 9) * 0.2 * dizzy;
        tilt = Math.cos(t * 7) * 0.13 * dizzy;
        slide = Math.sin(clamp01(t / def.dur) * Math.PI) * 0.18 * S;
        y = k < 1 ? Math.sin(k * Math.PI) * 0.05 : 0;
      } else tilt = Math.sin(k * Math.PI) * 0.12;
    } else {
      // 倒下去 → 躺著 → 爬起來
      const full = type === 'pratfall' ? 1.12 : Math.PI / 2;
      const sign = type === 'trip' ? (st.info.sweep ? -1 : 1) : 1; // 腳被掃到：上半身往丟的人那邊趴
      const tDown = def.down, tUp = def.down + st.lie;
      let k;
      if (t < tDown) {
        k = easeIn(t / tDown);
        slide = (type === 'trip' && st.info.sweep ? 0.3 : 0.28) * S * (t / tDown);
        if (type !== 'trip') y = Math.sin(t / tDown * Math.PI) * 0.1; // 先騰空一下
      } else if (t < tUp) {
        if (!st.landed) { st.landed = true; this.#landed(st); }
        const b = t - tDown;
        k = 1 - Math.abs(Math.sin(b * 16)) * 0.1 * Math.exp(-b * 6); // 落地彈兩下
        slide = (type === 'trip' && st.info.sweep ? 0.3 : 0.28) * S + (1 - Math.exp(-b * 5)) * 0.14 * S;
        if (st.jolt > 0) { st.jolt -= dt; y += Math.abs(Math.sin(st.jolt * 18)) * 0.09; }
        if (!st.upCue && t > tUp - 0.25) { st.upCue = true; this.#gettingUp(st); }
      } else {
        const u = clamp01((t - tUp) / def.up);
        k = 1 - backOut(u) * 1;
        slide = 0.42 * S * (1 - easeOut(u));
        y = Math.sin(u * Math.PI) * 0.05;
        if (type === 'pratfall' && st.restore && u > 0.35) { if (p._action === 'sit') p.setAction(st.restore); st.restore = null; }
      }
      tilt = full * k * sign;
      if (type === 'pratfall') {
        // 屁股坐到地上：把髖部放到地板
        const hip = (p._model?.hips?.position.y ?? 0.55) * (p._scaleY ?? 1);
        y += (0.13 - hip * Math.cos(tilt)) * clamp01(k);
      } else y += Math.sin(Math.abs(tilt)) * ((p._backDepth ?? 0.12) + 0.02);
    }

    // 蓋上去
    q1.setFromAxisAngle(axis.normalize(), tilt);
    if (sideTilt) { q2.setFromAxisAngle(v2.set(lx, 0, lz), sideTilt); q1.multiply(q2); }
    if (spin) { q2.setFromAxisAngle(UP, spin); q1.premultiply(q2); }
    off.quaternion.copy(q1);
    let ox = lx * slide, oz = lz * slide;
    if (st.anchor) {
      // 倒在原地：邏輯位置就算走掉了，身體也留在倒下去的地方，爬起來才追上去
      const g = p.group.position, dx = st.anchor.x - g.x, dz = st.anchor.z - g.z;
      const follow = t > def.down + st.lie ? 1 - easeOut(clamp01((t - def.down - st.lie) / def.up)) : 1;
      ox += (dx * c + dz * s) * follow; oz += (-dx * s + dz * c) * follow;
    }
    off.position.set(ox, baseY + y, oz);
    if (t >= st.total) this.#end(st);
  }

  #end(st) {
    const p = st.person;
    if (st.restore && p._action === 'sit') p.setAction(st.restore);
    if (st.body) { p.tumble(null); st.body = null; }
    if (p.update !== st.orig && this.active.get(p) === st) p.update = st.orig;
    this.active.delete(p);
  }

  // 身體碰到地板的那一下
  #landed(st) {
    const p = st.person, m = this.m;
    const at = v2.copy(st.anchor).addScaledVector(st.dir, (st.type === 'trip' && st.info.sweep ? -0.6 : 0.5)).setY(0.1).clone();
    m.sound.one(`倒地:${st.type}`, st.type === 'pratfall' ? 'butt_bump' : 'thud_body', at, { volume: st.type === 'pratfall' ? 0.9 : 1, gap: 0.1, prio: 2 });
    m.sound.vocal('oof', !!st.info.female, at, { pitch: st.info.pitch ?? 1 });
    m.puff(at, st.type === 'pratfall' ? 5 : 8);
    m.shake(0.14, 0.012 + 0.01 * st.strength, at);
    p.hit?.(st.dir, 0.02); // 星星再轉一輪
    if (typeof p.nudge === 'function') { // 落地：手腳彈一下
      const A = (6 + 6 * st.strength) * (st.body ? 0.3 : 1), k = st.type === 'pratfall' ? 0.6 : 1;
      p.nudge('legL', -A * k, 0, -A * 0.3); p.nudge('legR', -A * k * 0.8, 0, A * 0.3);
      p.nudge('armL', -A, 0, -A * 0.7); p.nudge('armR', -A * 0.8, 0, A * 0.7); p.nudge('head', A * 0.7, 0, 0);
    }
    // 倒下來壓到旁邊的人、掃到紅龍
    m.breakables.pushAt(at, st.dir, 0.5, 4 + st.strength * 3);
    if ((st.info.depth ?? 0) < 3) this.#chain(st, at);
  }

  #gettingUp(st) {
    const at = this.#head(st.person);
    this.m.sound.vocal('mutter', !!st.info.female, at, { pitch: st.info.pitch ?? 1 });
    this.m.sound.one('爬起來:衣服', 'cloth_rustle', at, { volume: 0.6 });
  }

  // 連鎖：倒下去的方向上有人，就把他撞得站不穩（太弱勢的人不算進來）
  #chain(st, at) {
    for (const t of this.m.projectiles.targets) {
      const o = t.person;
      if (o === st.person || this.active.has(o) || !o.group.visible) continue;
      const g = o.group.position, d = Math.hypot(g.x - at.x, g.z - at.z);
      if (d > 0.75) continue;
      if (!this.m.canSlapstick(t)) continue;
      const wp = st.info.quiet || st.info.wp; // 武器打倒的（cleanup.js）：長輩、抱小孩的人不會被連帶撞倒
      if (wp && this.m.weapons.after.protects(t)) continue;
      const depth = (st.info.depth ?? 0) + 1;
      const dir = new THREE.Vector3(g.x - st.anchor.x, 0, g.z - st.anchor.z).normalize();
      const big = st.strength > 0.6 && depth < 2;
      this.queue.push({ t: 0.08, fn: () => {
        const info = { ...this.m.infoOf(t), depth, wp };
        this.react(o, { zone: 'body', power: big ? 1.2 : 0.6, dir, type: big ? 'pratfall' : 'stagger', info, by: { person: st.person } });
        this.m.sound.body('soft', 'body', 0.6, g.clone().setY(1), {});
        this.m.sound.vocal('grunt', info.female, this.#head(o), { pitch: info.pitch });
      } });
    }
  }

  // ---------- 帽子／假髮 ----------
  #hat(person, dir, power) {
    const memo = this.#memo(person);
    if (memo.hatGone) return;
    // 人物有 detachHeadwear()：頭上那頂真的拿下來（底下露出頭髮或地中海），回來的 Mesh 已經在頭上的位置
    const real = typeof person.detachHeadwear === 'function';
    const mesh = real ? person.detachHeadwear() : this.#standInHat(person);
    if (!mesh) return;
    memo.hatGone = true;
    const head = this.#head(person);
    if (!real) mesh.position.copy(head).add(v1.set(0, 0.1, 0));
    // 真的拿下來的等一下要自己撿，不要飛太遠
    const far = real ? [1.0, 1.7] : [1.4, 2.4];
    const vel = new THREE.Vector3(dir.x * rnd(...far) + rnd(-0.6, 0.6), rnd(3, 4.4) + power * 0.4, dir.z * rnd(...far) + rnd(-0.6, 0.6));
    const p = this.m.projectiles.spawn('hat', mesh.position.clone(), vel, { mesh, spin: 9, ttl: real ? 45 : undefined });
    if (real) {
      p.K = { ...p.K, ...HEADWEAR[mesh.userData.headwear], lie: FLAT };
      this.pickups.push({ person, hat: true, back: true, p, at: this.m.clock + (mesh.userData.headwear === 'wig' ? rnd(9, 12) : rnd(3, 5)), t: -1 }); // 假髮：慢一點才撿，你來得及拿走（pranks.js）
    }
    this.m.sound.one('帽子飛掉', 'slide_whistle_up', head, { volume: 0.32, rate: 1.5, gap: 0.6 });
  }

  // 暫時示意：頭上的帽子是整個人合併在一起的模型，拿不下來，所以另外做一頂飛出去（頭上那頂還在）。
  // 光頭的大叔則是飛出一頂假髮。people 線提供 detachHeadwear() 之後這段就不會跑。
  #standInHat(person) {
    const look = person._look ?? {};
    const hair = look.hair, acc = look.accessories;
    if (hair === 'helmet' || acc?.has?.('helmet')) return makeHeadwear('helmet', '#e8e4d6');
    if (hair === 'cap' || acc?.has?.('cap')) return makeHeadwear('cap', look.plainCapColor ?? (look.kind === 'guard' ? '#253654' : '#825445'));
    if (hair === 'bald') return makeHeadwear('wig', '#2b2320');
    return null;
  }

  // ---------- 身上的東西掉滿地 ----------
  // few：這個人手上的東西剛掉了一地（#goods），這裡只補少量；空手的人照原本的量
  #drops(person, dir, few = false) {
    const memo = this.#memo(person), now = this.m.clock;
    if (now < (memo.dropAt ?? -99)) return;
    memo.dropAt = now + 7;
    const P = this.m.projectiles;
    const from = person.group.position.clone().setY(person.height * 0.55);
    // 看這個人身上帶什麼，口袋和包包裡噴出對應的小東西
    const acc = person._look?.accessories ?? new Set();
    const n = (LOW ? 0.5 : 1) * (few ? 0.35 : 1);
    const coins = (k) => { for (let i = 0; i < Math.ceil(k * n); i++) P.spawn('coin', from, this.#fling(dir), { pool: 'coin', color: [0xd9b44a, 0xc9c9c2, 0xc9914f][i % 3] }); };
    const sheets = (k) => { for (let i = 0; i < Math.ceil(k * n); i++) P.spawn('sheet', from, this.#fling(dir, 1.4), { pool: 'sheet', color: 0xfbf7ee }).mesh.rotation.set(rnd(-1, 1), rnd(0, 6), rnd(-1, 1)); };
    const one = (kind, mesh) => P.spawn(kind, from, this.#fling(dir), { mesh });
    if (acc.has('phone') && !few) one('phone', makeLoosePhone());
    if (acc.has('files')) sheets(7);
    if (acc.has('tote') || acc.has('bag')) { coins(4); for (let i = 0; i < (few ? 0 : 2); i++) P.spawn('orange1', from, this.#fling(dir), { pool: 'ball', color: 0xf49822, scale: 0.035 }); }
    if (acc.has('fannypack') || acc.has('watch')) coins(7);
    if (acc.has('lanyard') || acc.has('tie')) one('pen', makePen(acc.has('tie') ? 0x1c1c1c : 0x1d3f8a));
    if (acc.has('tie')) sheets(4);
    if (!acc.size) coins(3);
    this.m.sound.one('東西掉滿地', 'clatter_small', from, { volume: 0.6 });
  }

  // ---------- 手上拿的東西被打掉，過幾秒自己彎腰撿回來 ----------
  // 回傳掉了幾樣（只算存摺、公文袋、雨傘、環保袋、零錢袋、飲料這些一直拿著的）
  fumble(person, dir) { return this.#goods(person, dir); } // 沒被打到，自己嚇到掉的（notice.js）
  #goods(person, dir) {
    if (typeof person.carry !== 'function') return 0;
    const P = this.m.projectiles, now = this.m.clock;
    const from = person.group.position.clone().setY(person.group.position.y + (person.height ?? 1.6) * 0.5);
    let n = 0, hard = false;
    // 掉在腳邊，不要飛太遠（等一下要撿）
    const land = (name, kind, mesh, back, at) => {
      const p = P.spawn(kind, at, new THREE.Vector3(dir.x * rnd(0.3, 0.9) + rnd(-0.5, 0.5), rnd(1.2, 2.2), dir.z * rnd(0.3, 0.9) + rnd(-0.5, 0.5)), { mesh, spin: 5, ttl: 45 });
      p.hit = true; // 不是玩家丟的，砸到別人不算
      this.pickups.push({ person, name, back, p, at: now + rnd(3.5, 5.5), t: -1 });
      if (name in GOODS) n++;
      if (!/paper|book|soft/.test(p.K.snd)) hard = true;
      return p;
    };
    if (typeof person.dropCarried === 'function') {
      // 人物自己把手上的東西交出來：每一樣照它是什麼來算重量和聲音
      for (const mesh of person.dropCarried()) {
        const name = mesh.userData.carry;
        const [kind, back, tweak] = CARRY[name] ?? ['phone', false];
        const p = land(name, kind, mesh, back, mesh.position.clone());
        p.K = { ...p.K, ...tweak, lie: FLAT };
        if (kind === 'coinbag') { // 零錢袋一掉就灑出幾枚（不等它落地夠重才散開，那樣有時候一枚都沒有）
          p.burst = true;
          for (let i = 0; i < (LOW ? 3 : 6); i++) P.spawn('coin', p.mesh.position, this.#fling(dir, 0.6), { pool: 'coin', color: [0xd9b44a, 0xc9c9c2, 0xc9914f][i % 3] });
        }
      }
    } else {
      // 沒有 dropCarried() 的人物：手上的收起來，另外用 props.js 做一個掉在地上
      for (const name of [...(person._carried ?? [])]) {
        const [kind, make, back] = GOODS[name] ?? [];
        const mesh = make?.();
        if (!mesh) continue;
        person.carry(name, false);
        land(name, kind, mesh, back, from);
      }
    }
    if (hard) this.m.sound.one('手上的東西掉了', 'clatter_small', from, { volume: 0.5 }); // 紙和布袋落地自己有聲音，不用這一聲
    return n;
  }

  // 你把掉在地上的假髮拿走（pranks.js）：他就不自己撿了。戴回去走 rehat()
  claimHat(mesh) { const i = this.pickups.findIndex((k) => k.hat && k.t < 0 && k.p.mesh === mesh); if (i < 0) return null; const [k] = this.pickups.splice(i, 1); this.m.projectiles.detach(k.p); mesh.removeFromParent(); return k; }
  rehat(p) { if (p.attachHeadwear?.()) this.#memo(p).hatGone = false; }

  // 掉的東西回到他身上：帽子假髮戴回去、手上的拿回來
  #giveBack(k) {
    const p = k.person;
    if (!p.group.parent || !k.back) return;
    if (k.hat) { if (p.attachHeadwear?.()) this.#memo(p).hatGone = false; } else p.carry(k.name, true);
  }

  #pickups(dt) {
    const P = this.m.projectiles, now = this.m.clock, svc = this.m.s?.svc;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i], p = k.person, rig = p.rig;
      const here = !!p.group.parent, onFloor = P.list.includes(k.p);
      if (k.t < 0) {
        // 人走了、東西被收走了：算了。走到窗口辦事（東西本來就會放到檯面上）或等太久：地上那個收掉，手上的照常
        // 帽子假髮不管在不在窗口都要戴回去
        const atWindow = !k.hat && svc?.customer?.person === p && svc.arrived;
        if (!here || !onFloor || atWindow || now > k.at + 10) {
          if (onFloor) P.remove(k.p);
          if (!atWindow) this.#giveBack(k);
          this.pickups.splice(i, 1); continue;
        }
        if (!k.back) continue; // 不撿的（潑掉的飲料、手機那些）：留在地上，人走了或時間到再收
        if (now < k.at || this.active.has(p) || !k.p.resting || (p.speed ?? 0) > 0.3) continue;
        const g = p.group.position, m = k.p.mesh.position;
        if (Math.hypot(g.x - m.x, g.z - m.z) > (k.hat ? 1.9 : 1.5)) continue; // 太遠：等他走近或等到時間到
        k.t = 0;
      }
      k.t += dt;
      const u = clamp01(k.t / 1.1), bend = Math.sin(u * Math.PI);
      if (rig) { rig.torso.rotation.x = bend * 0.95; rig.armR.rotation.x = -bend * 0.7; rig.head.rotation.x = bend * 0.3; }
      if (!k.got && u > 0.5) {
        k.got = true;
        if (onFloor) P.remove(k.p);
        if (here) { this.#giveBack(k); this.m.sound.one('撿起來', 'cloth_rustle', p.group.position, { volume: 0.45 }); }
      }
      if (u >= 1 || this.active.has(p)) {
        if (rig) { rig.torso.rotation.x = 0; rig.armR.rotation.x = 0; rig.head.rotation.x = 0; }
        if (!k.got && here) { if (onFloor) P.remove(k.p); this.#giveBack(k); } // 彎腰到一半又被打：東西還是算拿回來了
        this.pickups.splice(i, 1);
      }
    }
  }

  #fling(dir, k = 1) { return new THREE.Vector3(dir.x * rnd(0.5, 2) + rnd(-1.4, 1.4) * k, rnd(1.6, 3.6), dir.z * rnd(0.5, 2) + rnd(-1.4, 1.4) * k); }
  #memo(person) { let m = this.memo.get(person); if (!m) this.memo.set(person, m = {}); return m; }

  update(dt) {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i]; q.t -= dt;
      if (q.t <= 0) { this.queue.splice(i, 1); q.fn(); }
    }
    // 人被收走了（離開場景）就不用再管
    for (const st of this.active.values()) if (!st.person.group.parent) this.#end(st);
    if (this.pickups.length) this.#pickups(dt);
  }

  clear() {
    for (const st of [...this.active.values()]) this.#end(st);
    for (const k of this.pickups) if (k.t >= 0 && k.person.rig) { k.person.rig.torso.rotation.x = 0; k.person.rig.armR.rotation.x = 0; k.person.rig.head.rotation.x = 0; }
    this.queue.length = 0; this.pickups.length = 0;
  }
}
