// 客人接住你丟的東西、丟回來、罵你，還有之後怎麼收場。
// 流程：東西快到之前決定接不接 → 伸手 → 接住（啪一聲、停一下）→ 看著你蓄力 → 把同一個東西丟回來 → 罵你 → 看你接下來做什麼。
// 參考：Half-Life 2 的 D0G（接住、停一下、看著你、丟回來）；Knockout City（東西快到才接，接不接從預備動作看得出來）。
// 畫面上沒有量表：被丟中只有鏡頭晃、聲音、東西彈開；後果記在事件簿。
import * as THREE from 'three';
import { OBJ, OBJ_NAME, CATCH } from '../reaction-tables.js';
import { powerOf } from './kinds.js';

// ---------- 可以調的數字 ----------
const LOOKAHEAD = 0.4;   // 東西到他身上之前最多幾秒決定接不接（人在窗口、飛不到這麼久的，出手那一刻就決定）
const REACH = 0.2;              // 伸手至少要這麼久：太近來不及的話，東西最後那一小段會慢一點
const BASE = 0.24;              // 合格的人接一樣普通的東西：接住的機率
const TEMPER_UP = 0.10;         // 火氣大的最多再加這麼多（照脾氣 0～1 的比例）
const YOUNG_UP = 0.07;          // 學生
const DELIVERY_UP = 0.10;       // 外送員
const LIGHT_UP = 0.05;          // 輕的東西（號碼牌、DM、原子筆、面紙盒…）好接
const HEAVY_MUL = 0.75;         // 重的東西難接：機率乘這個
const HARD_MUL = { stamp: 0.5, reject_stamp: 0.5, coinbag: 0.4, coinroll: 0.5 }; // 印章、零錢特別難接
const FOOD_MUL = 0.7;           // 便當、飲料
const GUARD_UP = 0.12;          // 同一個人之前每被丟中一次，有防備，加這麼多
const GUARD_MAX = 0.24;
const P_MAX = 0.55;             // 再怎麼加也不超過這個：打中還是占大多數
const PITY = 7;                 // 一班裡連丟幾次都沒人接，下一個合格的客人一定接
const FACING = 0.25;            // 要面向丟過來的方向才接得到（正對是 1、側面是 0）
const NO_CATCH = new Set(['sign', 'invoicebox', 'tray', 'cactus', 'glasses', 'passbook']); // 太大、會刺、一碰就碎、或是客人自己的東西
const HOLD = 0.3;               // 接住之後停多久，讓你看懂發生什麼事
const WINDUP = 0.5;             // 蓄力多久才出手
const AIM_LOCK = 0.2;           // 出手前這麼久就瞄好了，之後你走開就丟不中
const BACK_SPEED = 9;           // 丟回來多快（公尺／秒）
const SHAKE = 0.055, SHAKE_TOUCH = 0.028; // 被丟中鏡頭晃多大（手機小一點）
const SMEAR_SEC = 1.8;          // 便當、飲料糊在鏡頭上多久（不擋操作）
const SCOLD_GAP = 1.7;          // 第一句罵完隔多久講第二句
const SETTLE = 4.2;             // 罵完之後開始看你接下來做什麼
const IGNORE_SEC = 20;          // 完全不理他這麼久，他就去找警衛或襄理
// 來回對打：他丟回來、快到你面前時按「丟」就接住轟回去，他有機會再接
const RALLY_WINDOW = 0.45;      // 東西到你面前之前這麼久內按都算（人就在窗口的，從他蓄力的後半段就開始算）
const RALLY_REACH = 0.8;        // 離你這麼近就接得到（公尺）
const RALLY_SPEED = 13, RALLY_FASTER = 0.12; // 你轟回去多快；每多一回合雙方都快這個比例
const RALLY_CATCH = [0.85, 0.72, 0.58, 0.45, 0.3, 0]; // 你第幾次轟回去、他接得住的機率：第 6 次一定接不住
const GUN_LOCK = 0.35;          // 拿著防身用品時：從他蓄力到東西落地（或被你接走），再過這麼久扳機才恢復
const RALLY_POWER = 1.9;        // 他沒接到：再輕的東西也打得飛
const ANY_RATE = 0.5;           // 罵的話有這麼高的機率是「你什麼意思啊？叫你主管出來！小心我報警喔！」，其餘照他是什麼人

// 這些動作中的人才有空接；滑手機、錄影、翻包包、正在演別的反應的都不接
const CALM = new Set(['idle', 'whisper', 'sit', 'talk', 'ticket', 'peek', 'check_watch', 'sigh', 'arms_crossed', 'tap_counter', 'lean_in', 'hands_hips',
  'sit_talk', 'sit_ticket', 'sit_peek', 'sit_check_watch', 'sit_sigh', 'sit_arms_crossed']);
const SMEAR = { bento: ['#faf8ee', '#e9e2cf', '#a8622c', '#5aa33a'], lunch: ['#faf8ee', '#e9e2cf', '#a8622c', '#5aa33a'], drink: ['#b98a55', '#a06c3a', '#d9c3a0'], orange: ['#f49822', '#f7b24a'] };
// 同一時間只有一個人在伸手、拿著、蓄力、丟（看得清楚是誰）；罵完在等你、襄理在賠罪、在講電話的，不擋別人接
const SHOWING = new Set(['pick', 'reach', 'hold', 'windup', 'returned']);
const THROWN_BLOCK = 1.2;       // 東西丟出去這麼久之後，才輪得到下一個人接
const MAX_ACTS = 4;             // 同時最多幾個人的事還沒收場
const V = (x, z) => new THREE.Vector3(x, 0, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
// 怎麼拿：量出東西的大小，最薄的方向朝前、最長的方向朝上（稍微歪一點）；mid 是它的中心
function gripOf(mesh) {
  const pos = mesh.position.clone(), rot = mesh.quaternion.clone();
  mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(mesh);
  mesh.position.copy(pos); mesh.quaternion.copy(rot);
  if (box.isEmpty()) return { quat: new THREE.Quaternion(), mid: new THREE.Vector3() };
  const size = box.getSize(new THREE.Vector3()).toArray(), [a, b, c] = [0, 1, 2].sort((i, j) => size[i] - size[j]);
  const to = []; to[a] = new THREE.Vector3(0, 0, 1); to[c] = new THREE.Vector3(0, c === 2 ? -1 : 1, 0); // 平放的紙、便當：靠近自己的那一邊朝下，字才是正的
 to[b] = new THREE.Vector3(1, 0, 0);
  if (tmp.crossVectors(to[0], to[1]).dot(to[2]) < 0) to[b].negate();
  const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(...to));
  return { quat: quat.premultiply(turn.setFromAxisAngle(tmp.set(0, 0, 1), -0.3)), mid: box.getCenter(new THREE.Vector3()) };
}

export class Catches {
  constructor(mayhem) { this.m = mayhem; this.acts = []; this.looseList = []; this.lookahead = LOOKAHEAD; this.reach = REACH; this.reset(); }

  // 最新的那一段（之前的人可能還在等你給交代，都在 acts 裡）
  get seq() { return this.acts[this.acts.length - 1] ?? null; }
  #has(q) { return this.acts.includes(q); }
  #of(c) { return this.acts.find((q) => q.c === c); }
  #start(q) { this.acts.push(q); return q; }
  #drop(q) { const i = this.acts.indexOf(q); if (i >= 0) this.acts.splice(i, 1); }
  // 有人正在接、正要丟，或還沒收場的太多了：先不要輪到別人
  get showing() { return this.acts.length >= MAX_ACTS || this.acts.some((q) => SHOWING.has(q.stage) || (q.stage === 'thrown' && q.t < THROWN_BLOCK)); }
  // 正在接、丟、罵、理論的時候，旁邊的人先不要閒聊（peipei.js 的 Talk 會看）
  get tense() { return this.acts.some((q) => !q.simple && (SHOWING.has(q.stage) || ['thrown', 'chill', 'bossHere'].includes(q.stage) || (q.stage === 'police' && q.t < 5))); }
  // 全部收掉（換班、測試）
  clear() { for (const q of this.acts) if (q.mesh) this.m.s.scene.remove(q.mesh); this.acts.length = 0; this.#prompt(false); }

  // 每一班重新開始
  reset() {
    this.clear();
    this.lockT = 0; this.#prompt(false);
    this.since = 0; // 連續幾次沒被接
    this.lastCaught = false;
    this.looseList.length = 0;
    this.force = null; // 測試用：true 一定接、false 一定不接
    this.stats = { asked: 0, eligible: 0, caught: 0, backHit: 0, backMiss: 0 };
    this.#smearOff();
  }

  // ---------- 接不接 ----------
  // 這個人接這樣東西的機率（不看連續幾次那些規則）
  chance(kind, c) {
    const r = this.m.react, t = r.custTraits(c), arch = c.event?.arch, cls = OBJ[kind];
    let p = BASE + TEMPER_UP * t.temper + (arch === 'student' ? YOUNG_UP : 0) + (arch === 'delivery' ? DELIVERY_UP : 0);
    if (cls === 'light') p += LIGHT_UP;
    p += Math.min(GUARD_MAX, GUARD_UP * (c.hits ?? 0));
    if (cls === 'heavy') p *= HARD_MUL[kind] ?? HEAVY_MUL;
    else if (cls === 'food') p *= FOOD_MUL;
    return Math.min(P_MAX, p);
  }

  // 他為什麼接不了這樣東西；接得了回傳 null
  whyNot(p, c) {
    const person = c.person, r = this.m.react, s = this.m.s;
    if (p.owned || !OBJ[p.kind] || NO_CATCH.has(p.kind)) return '這樣東西不能接';
    if (c.event?.arch === 'grandma' || c.event?.protected || r.isFragileCust(c)) return '弱勢長輩'; // 長輩、弱勢的人不走這一段
    if (c.event?.kind || (s.sceneplay?.c === c && s.sceneplay.warm)) return '好人'; // 日常的好人、溫暖的對手戲裡那位不會丟回來（daily.js）
    if (this.#gone(c.person)) return '倒下了、手上拿著沒收的武器，或正在逃';
    if (this.#of(c)) return '他自己還沒收場';
    if (this.showing) return '別人正在接或正要丟';
    const atWindow = c.state === 'at_window' && s.svc?.customer === c && s.svc.arrived;
    if (!(c.state === 'waiting' || atWindow) || c.informing || c.path.length) return '在走路';
    if (this.m.bodies.busy(person)) return '正在被打的反應';
    if (!CALM.has(person.action) || (person.action === 'idle' && person.has('phone'))) return `在${person.action}`;
    if (person.holding('sack') || person.holding('drink')) return '右手拿著東西';
    const yaw = person.group.rotation.y, hs = Math.hypot(p.v.x, p.v.z) || 1;
    return -(Math.sin(yaw) * p.v.x + Math.cos(yaw) * p.v.z) / hs > FACING ? null : '背對'; // 背對、側對的看不到
  }
  eligible(p, c) { return !this.whyNot(p, c); }

  // Projectiles 問：這樣東西 tt 秒後會到這個人身上，他接不接？（一樣東西只問一次）
  decide(p, target, tt) {
    if (target.kind !== 'customer' || !target.customer) return false;
    if (p.rally) { // 你轟回去的：他接不接看第幾回合
      const q = p.rally;
      if (q.c !== target.customer || q.stage !== 'returned' || q.rally >= RALLY_CATCH.length) return false;
      if (!(this.force ?? Math.random() < RALLY_CATCH[q.rally - 1])) return false;
      Object.assign(q, { stage: 'reach', p, t: 0, tt, gripped: false });
      q.person.setAction('catch_reach'); q.person.setExpression('shocked');
      return true;
    }
    const c = target.customer, st = this.stats;
    st.asked++;
    const justCaught = this.lastCaught; this.lastCaught = false;
    let yes = false;
    if (this.eligible(p, c)) {
      st.eligible++;
      // 不會連續接兩次；連丟 PITY 次都沒人接，這一個一定接
      yes = this.force ?? (!justCaught && (this.since >= PITY || Math.random() < this.chance(p.kind, c)));
    }
    if (!yes) { this.since++; return false; }
    this.since = 0; this.lastCaught = true; st.caught++;
    const person = c.person;
    this.#start({ c, person, p, kind: p.kind, name: this.m.react.nameOf(c), stage: 'reach', t: 0, tt, todo: [], mesh: null });
    person.setAction('catch_reach'); person.setExpression('shocked');
    return true;
  }

  // 東西要飛到哪裡：他舉起來的那隻手（手還在往上舉的時候，用舉好之後大概的位置）
  handOf(target, out) {
    const q = this.acts.find((x) => x.person === target.person && x.stage === 'reach');
    if (!q) return null;
    const person = q.person;
    if (q.t > 0.2) return person.getHandPosition(out);
    const yaw = person.group.rotation.y;
    return person.getHeadPosition(out).add(tmp.set(Math.sin(yaw) * 0.36 + Math.cos(yaw) * 0.15, -0.02, Math.cos(yaw) * 0.36 - Math.sin(yaw) * 0.15));
  }

  // 武器那邊的人（cleanup.js）：倒下的、拿著沒收來的武器的、嚇得正要跑的，都不接也不丟
  #gone(person) {
    const A = this.m.weapons?.after;
    return !!A && (A.corpses.some((k) => k.p === person) || A.granny?.person === person || A.fleeing.some((c) => c.person === person));
  }
  // 被武器打到（或嚇跑、去沒收武器）：這一段馬上收掉，手上的東西掉地上，後面要罵的、要報警告狀的都不演了
  cut(c) {
    const q = this.#of(c), s = this.m.s;
    if (!q) return;
    q.todo.length = 0; q.pose = null;
    if (q.rally && !q.result) { // 對打到一半：記一筆就收掉，飛在路上的東西變成普通的東西
      this.m.react.ledger.log('catch_back', `${this.#rallyText(q)}，${q.name} 中途退出`, { who: q.name, obj: q.kind, rally: q.rally });
      if (q.stage === 'reach') q.p.catcher = null;
      if (q.back) q.back.rally = null;
      q.result = 'cut';
      if (q.mesh) this.#fumble(q); else this.#end(q);
      return;
    }
    if (q.stage === 'reach') { q.p.catcher = null; this.missed(q.p); return; }
    if (q.mesh) { this.#fumble(q); return; }
    if (q.stage === 'thrown' && !q.simple) { // 已經丟出來了：事件簿照記
      this.#thrown(q);
      if (!q.result) this.m.react.ledger.log('catch_back', `${q.name} 接住你丟的${OBJ_NAME[q.kind] ?? '東西'}，丟了回來`, { who: q.name, obj: q.kind });
    }
    if (!q.simple && ['thrown', 'wait', 'chill', 'boss', 'bossHere'].includes(q.stage)) this.m.react.ledger.log('catch_end', `${q.name} 吵著要找主管，話只講到一半`, { who: q.name });
    const here = q.stage === 'bossHere';
    this.#end(q);
    if (here) { s.boss.lookAt(null); this.m.react.k.bossReturn(0); } // 襄理賠罪到一半：回辦公室（還在路上的，走到了會自己回去）
  }

  // 沒接到（東西先撞到別的、或飛過頭）
  missed(p) {
    const q = this.acts.find((x) => x.p === p && x.stage === 'reach');
    if (!q) return;
    if (q.rally) return this.#rallyLost(q);
    this.stats.caught--; this.lastCaught = false;
    this.#end(q);
  }

  // 接住了
  caught(p) {
    const q = this.acts.find((x) => x.p === p && x.stage === 'reach'), m = this.m, r = m.react;
    if (!q) return;
    this.#sawMore(q.c);
    q.mesh = m.projectiles.detach(p);
    q.stage = 'hold'; q.t = 0;
    q.person.setAction('catch_hold'); q.person.setExpression('angry');
    this.#follow(q);
    const at = q.mesh.position;
    const n = q.rally ?? 0; // 對打越久：聲音越高、停頓越重
    m.sound.one('接住', 'slap', at, { volume: 1, rate: 1.2 + n * 0.1, force: true, prio: 2 });
    m.sound.hit(p.K.snd, 'soft', 4, at, { why: '接住' });
    m.hitStop(0.06 + n * 0.015);
    if (n) { m.flash(at, 0.3 + n * 0.08); m.sparks(at, tmp.set(0, 1, 0), 4 + n * 2, [0xffe788, 0xffffff], 2.4); }
    else r.ledger.log('catch', `${q.name} 單手接住你丟的${OBJ_NAME[q.kind] ?? '東西'}`, { who: q.name, obj: q.kind });
    this.#wow(q);
  }

  // 旁邊的人：「哇」一聲，最近的拍手，愛拍照的舉起手機（都是原本就有的動作，不記事件簿）
  #wow(q) {
    const m = this.m, r = m.react, at = q.c.pos;
    const near = m.s.crowd.list.filter((o) => o !== q.c && o.state === 'waiting' && !o.informing && !o.path.length && !r.isFragileCust(o) && !m.bodies.busy(o.person) && o.pos.distanceTo(at) < 7 + (q.rally ?? 0))
      .sort((a, b) => a.pos.distanceTo(at) - b.pos.distanceTo(at)).slice(0, 3 + (q.rally ?? 0) * 2);
    if (!near.length) return;
    m.sound.crowd('ooh', near[0].person.getHeadPosition(tmp2));
    near.forEach((o, i) => {
      const p = o.person, film = i > 0 && r.custTraits(o).phoneHappy > 0.62;
      r.stage.watch(p, 3);
      const doing = film ? 'film' : i === 0 || q.rally > 1 ? 'clap' : null;
      if (!doing) { p.setExpression('shocked'); return; }
      r.later(0.25 + i * 0.2, () => { if (o.state === 'waiting' && !o.informing && !o.path.length && !m.bodies.busy(p)) p.setAction(doing); });
      r.later(2.4 + i * 0.3, () => { if (p.action === doing && o.state === 'waiting') p.setAction(o.idleAction ?? 'idle'); });
    });
    if (near.length > 1) m.sound.crowd('claps', near[0].person.getHeadPosition(tmp2), { volume: Math.min(1, 0.6 + (q.rally ?? 0) * 0.1) });
  }

  // ---------- 來回對打 ----------
  // 現在按下去接得到的那一段；沒有就 null
  #canRally(q) { return !!q.c && !!OBJ[q.kind] && q.c.event?.arch !== 'grandma' && !q.c.event?.protected && !this.m.react.isFragileCust(q.c); } // 弱勢、長輩不對打
  // 正要丟、或已經往你這邊飛（還沒落地、沒打中）
  #incoming(q) { const p = q.back; return this.#canRally(q) && (q.stage === 'windup' || (q.stage === 'thrown' && !q.result && !!p && !p.dead && !p.hit && !p.bounces)); }
  // 武器那邊問：現在紅鍵是「接」不是「開槍」（weapons.js 的 act、update）
  get gunLock() { return this.lockT > 0; }
  #ready() {
    const m = this.m, cam = m.s.camera.position;
    return this.acts.find((q) => {
      if (!this.#canRally(q)) return false;
      if (q.stage === 'windup') {
        const T = Math.max(0.12, q.mesh.position.distanceTo(cam) / this.#backSpeed(q));
        return this.#windup(q) - q.t + T <= RALLY_WINDOW && (!q.aim || Math.hypot(q.aim.x - cam.x, q.aim.z - cam.z) < RALLY_REACH);
      }
      const p = q.back;
      if (q.stage !== 'thrown' || q.result || !p || p.dead || p.hit || p.bounces) return false;
      const dx = cam.x - p.mesh.position.x, dz = cam.z - p.mesh.position.z, v2 = p.v.x ** 2 + p.v.z ** 2 || 1, t = (dx * p.v.x + dz * p.v.z) / v2;
      return t > -0.03 && t <= RALLY_WINDOW && Math.hypot(dx - p.v.x * t, dz - p.v.z * t) < RALLY_REACH;
    }) ?? null;
  }
  #backSpeed(q) { return BACK_SPEED * (1 + (q.rally ?? 0) * RALLY_FASTER); }
  #windup(q) { return Math.max(0.36, WINDUP - (q.rally ?? 0) * 0.03); }

  // 按了「丟」。回 true = 這一下是接，不是另外丟東西
  parry() {
    const q = this.#ready();
    if (q) {
      if (!q.parry) { q.parry = true; this.m.player.playHands('grab', 0.3); this.#prompt(false); }
      return true;
    }
    // 對打到一半按太早、按太晚：不要變成另外丟一張號碼牌
    return this.acts.some((x) => x.rally && !x.result && (SHOWING.has(x.stage) || x.stage === 'thrown'));
  }

  // 丟回來的東西到你面前了（Projectiles 每一小步問）：按過就接住、轟回去
  deflect(p, x, z) {
    const q = this.acts.find((a) => a.back === p && a.parry && a.stage === 'thrown'), m = this.m, cam = m.s.camera.position;
    if (!q || Math.hypot(x - cam.x, z - cam.z) > RALLY_REACH) return false;
    const n = q.rally = (q.rally ?? 0) + 1;
    const mesh = m.projectiles.detach(p), aim = q.person.getHeadPosition(new THREE.Vector3());
    const from = cam.clone().add(tmp.copy(aim).sub(cam).setLength(0.45)); from.y -= 0.1;
    const speed = RALLY_SPEED * (1 + (n - 1) * RALLY_FASTER), T = from.distanceTo(aim) / speed;
    const np = m.projectiles.throw(mesh, from, tmp.copy(aim).sub(from), { kind: q.kind, speed });
    np.v.copy(aim).sub(from).divideScalar(T); np.v.y += 0.5 * 9.8 * T;
    np.K0 = np.K; np.K = { ...np.K, drag: Math.min(np.K.drag, 0.04), flutter: 0, stick: 0 };
    np.rally = q; np.minPower = RALLY_POWER;
    this.looseList.push(np);
    Object.assign(q, { stage: 'returned', t: 0, back: np, parry: false, aim: null, result: null, simple: null, pose: null, lines: q.lines ?? CATCH.scold.any });
    q.todo.length = 0;
    m.player.playHands('throw', 0.3);
    m.player.shake?.(0.12 + n * 0.02, (m.player.isTouch ? 0.008 : 0.014) * (1 + n * 0.15));
    m.sound.one('轟回去', 'slap', from, { volume: 1, rate: 0.9 + n * 0.1, force: true, prio: 2 });
    m.sound.hit(np.K.snd, 'hard', 5 + n, from, { why: '轟回去' });
    m.hitStop(0.05 + n * 0.015);
    return true;
  }

  #rallyText(q) { return `與 ${q.name} 互丟${OBJ_NAME[q.kind] ?? '東西'} ${q.rally} 回合`; }
  // 他沒接到，被打飛。之後怎麼反應、報不報警，照平常被丟中的走
  #rallyWon(q) {
    if (!this.#has(q)) return;
    const m = this.m;
    m.react.ledger.log('catch_back', `${this.#rallyText(q)}，${q.name} 不敵倒地`, { who: q.name, obj: q.kind, rally: q.rally });
    m.hitStop(0.1 + q.rally * 0.015); m.punch(2.5 + q.rally * 0.4);
    this.#wow(q);
    this.#end(q, true);
  }
  // 丟歪了、撞到別的東西：不打了，他站在那裡等你給交代
  #rallyLost(q) {
    this.m.react.ledger.log('catch_back', `${this.#rallyText(q)}，最後丟歪了`, { who: q.name, obj: q.kind, rally: q.rally });
    q.result = 'miss'; q.todo.length = 0;
    this.#settle(q);
  }

  // 可以接的那一刻：紅鍵變黃、改寫「接！」，畫面中間也跳一個
  #prompt(on) {
    if (on === !!this.prompting) return;
    this.prompting = on;
    const btn = document.getElementById('tThrow'), span = btn?.querySelector('span');
    if (!this.cue) {
      const st = document.createElement('style');
      st.textContent = `#tThrow.catch{background:radial-gradient(circle at 35% 28%,#fff6b8 0%,#ffd21f 50%,#e08a00 100%);border-color:#fff;box-shadow:0 5px 0 #8a5200,0 0 0 7px rgba(255,210,31,.45),0 0 30px #ffd21f;transform:scale(1.14)}
#tThrow.catch span{color:#5c1d08;text-shadow:none}#catchCue{position:fixed;left:50%;top:36%;transform:translate(-50%,-50%) rotate(-4deg);pointer-events:none;z-index:6;font:900 46px/1 var(--font);color:#ffd21f;-webkit-text-stroke:7px #3a1608;paint-order:stroke fill;display:none}`;
      document.head.appendChild(st);
      this.cue = document.createElement('div'); this.cue.id = 'catchCue'; this.cue.textContent = '接！';
      document.body.appendChild(this.cue);
    }
    btn?.classList.toggle('catch', on);
    if (this.m.weapons) this.m.weapons.label(); else if (span) span.textContent = on ? '接！' : '丟'; // 手上拿著武器的話，接完要變回「開槍」
    this.cue.style.display = on ? 'block' : 'none';
  }

  // ---------- 被丟中之後撿起來丟回來（反應表的 throwBack）、把 DM 揉爛丟回來 ----------
  // 用同一套蓄力、出手、躲不躲得掉；只是沒有接住那一下，也不接後面的告狀流程。
  pickAndThrow(c, proj, { say = null } = {}) {
    if (this.showing || this.#of(c) || !proj?.mesh || proj.dead || this.#gone(c.person)) return false;
    // 被打到那一下先縮完（東西照樣掉下去），再把它撿起來
    this.#start({ c, person: c.person, kind: proj.kind, name: this.m.react.nameOf(c), stage: 'pick', t: 0, todo: [], mesh: null, simple: { say, proj } });
    return true;
  }
  throwFrom(person, mesh, kind, { c = null, say = null } = {}) {
    if (this.#gone(person)) return true; // 還沒丟就倒下了：不丟
    if (this.showing || (c && this.#of(c))) return false;
    this.m.s.scene.add(mesh);
    const q = this.#start({ c, person, kind, name: c ? this.m.react.nameOf(c) : '', stage: 'hold', t: HOLD - 0.12, todo: [], mesh, simple: { say } });
    person.setAction('catch_hold');
    this.#follow(q);
    return true;
  }

  // ---------- 每幀 ----------
  update(dt) {
    this.#smearTick(dt);
    this.#loose();
    for (const q of [...this.acts]) if (this.#has(q)) this.#step(q, dt);
    const r = this.acts.length ? this.#ready() : null;
    this.#prompt(!!r && !r.parry);
    this.lockT = this.acts.some((q) => this.#incoming(q)) ? GUN_LOCK : Math.max(0, (this.lockT ?? 0) - dt);
  }

  #step(q, dt) {
    const { c, person } = q, m = this.m, s = m.s, cam = s.camera.position;
    if (!person.group.parent || person._disposed) return this.#end(q, true);
    q.t += dt;
    for (let i = q.todo.length - 1; i >= 0; i--) if (q.t >= q.todo[i].at) { const fn = q.todo.splice(i, 1)[0].fn; fn(); if (!this.#has(q)) return; }
    const keep = (action) => { if (person.action !== action) person.setAction(action); };
    // 這一段指定的姿勢（指著你罵、講電話）不讓別的東西蓋掉，例如窗口客人等太久會自己看錶、敲桌子
    if (q.pose && person.action !== q.pose && !m.bodies.busy(person)) person.setAction(q.pose);
    switch (q.stage) {
      case 'pick': {
        const proj = q.simple.proj;
        if (proj.dead || q.t > 2.5) return this.#end(q);
        if (q.t < 0.3 || m.bodies.busy(person)) break;
        q.mesh = m.projectiles.detach(proj);
        q.stage = 'hold'; q.t = HOLD - 0.12;
        person.setAction('catch_hold'); this.#follow(q);
        break;
      }
      case 'reach':
        keep('catch_reach');
        if (!q.p.dead) person.lookAt(q.p.mesh.position);
        if (q.t > q.tt + 0.6) this.missed(q.p);
        break;
      case 'hold':
        if (m.bodies.busy(person)) return this.#fumble(q);
        keep('catch_hold'); this.#follow(q);
        if (!q.simple) person.lookAt(q.mesh.position);
        if (q.t >= Math.max(0.16, HOLD - (q.rally ?? 0) * 0.03)) { q.stage = 'windup'; q.t = 0; person.setAction('windup'); person.setExpression(q.simple ? 'angry' : 'furious'); person.lookAt(cam); }
        break;
      case 'windup':
        if (m.bodies.busy(person)) return this.#fumble(q);
        keep('windup'); this.#follow(q);
        if (!q.aim) {
          const g = person.group.position, yaw = Math.atan2(cam.x - g.x, cam.z - g.z);
          if (c) c.targetYaw = yaw; else person.group.rotation.y = yaw;
          if (q.t >= this.#windup(q) - AIM_LOCK) q.aim = cam.clone().setY(cam.y - 0.05); // 瞄好了：之後你走開就丟不中
        }
        if (q.t >= this.#windup(q)) this.#release(q);
        break;
      case 'thrown': this.#thrown(q); break;
      case 'returned': { // 你轟回去的在路上
        const p = q.back;
        if (p.hits.includes(person)) this.#rallyWon(q);
        else if (p.dead || p.resting || p.grounded || p.bounces || q.t > 1.5) this.#rallyLost(q);
        break;
      }
      case 'wait': this.#wait(q, dt); break;
      case 'boss': if (q.t > 14) this.#end(q); break; // 襄理走到一半被別的事叫走
      default:
    }
  }

  #pose(q, action) { q.pose = action; q.person.setAction(action); }

  // 東西擺在他掌心前面：最寬的那一面朝前、長的那一邊朝上，看得出來他拿著什麼
  #follow(q) {
    const person = q.person, yaw = person.group.rotation.y, mesh = q.mesh;
    q.grip ??= gripOf(mesh);
    turn.setFromAxisAngle(UP, yaw).multiply(q.grip.quat);
    if (q.gripped) mesh.quaternion.copy(turn); else { mesh.quaternion.slerp(turn, 0.35); q.gripped = mesh.quaternion.angleTo(turn) < 0.1; }
    person.getHandPosition(mesh.position).add(tmp.set(Math.sin(yaw) * 0.07, 0.035, Math.cos(yaw) * 0.07)).sub(tmp.copy(q.grip.mid).applyQuaternion(mesh.quaternion));
  }

  // 拿著的時候又被別的東西打到：東西掉在地上
  #fumble(q) {
    const p = this.m.projectiles.throw(q.mesh, q.mesh.position.clone(), tmp.set(0, -1, 0), { kind: q.kind, speed: 0.4, back: true });
    p.hit = true; q.mesh = null;
    this.looseList.push(p);
    this.#end(q);
  }

  #release(q) {
    const m = this.m, person = q.person, cam = m.s.camera.position;
    const from = q.mesh.position.clone();
    const aim = q.aim ?? cam.clone();
    const T = Math.max(0.12, from.distanceTo(aim) / this.#backSpeed(q));
    const p = m.projectiles.throw(q.mesh, from, tmp.copy(aim).sub(from), { kind: q.kind, speed: this.#backSpeed(q), back: true, skip: person });
    p.v.copy(aim).sub(from).divideScalar(T); p.v.y += 0.5 * 9.8 * T;
    // 用力丟回來：紙也是直直飛過來（揉成一團），撞到東西之後才恢復原本飄的樣子
    p.K0 = p.K; p.K = { ...p.K, drag: Math.min(p.K.drag, 0.04), flutter: 0, stick: 0 };
    q.back = p; q.mesh = null; q.stage = 'thrown'; q.t = 0;
    this.looseList.push(p);
    this.#pose(q, 'throw_fwd');
    const r = m.react;
    if (q.simple) {
      if (q.simple.say) r.say(person, q.name, q.simple.say);
      q.todo.push({ at: 0.5, fn: () => this.#pose(q, 'scold') }, { at: 1.9, fn: () => this.#end(q) });
      return;
    }
    const arch = r.archOf(q.c);
    q.lines ??= Math.random() < ANY_RATE || !CATCH.scold[arch] ? CATCH.scold.any : CATCH.scold[arch];
    if (!q.rally) r.say(person, q.name, q.lines[0]); // 丟回來的同時；對打中就不說話了，專心丟
    q.todo.push(
      { at: 0.45, fn: () => { this.#pose(q, 'scold'); person.lookAt(cam); } },
      { at: SCOLD_GAP, fn: () => r.say(person, q.name, q.lines[1]) },
      { at: SETTLE, fn: () => this.#settle(q) },
    );
  }

  // 丟回來之後：有沒有打中你
  #thrown(q) {
    if (q.result || q.simple) return;
    const p = q.back;
    if (p.struck) q.result = 'hit';
    else if (p.bounces > 0 || p.resting || p.grounded || p.dead || q.t > 2.5) q.result = 'miss';
    if (!q.result) return;
    const obj = OBJ_NAME[q.kind] ?? '東西', hit = q.result === 'hit';
    this.stats[hit ? 'backHit' : 'backMiss']++;
    this.m.react.ledger.log('catch_back', q.rally ? `${this.#rallyText(q)}，${hit ? '最後正中你額頭' : '最後一下被你閃掉了'}` : hit ? `${q.name} 接住你丟的${obj}，丟回來正中你額頭` : `${q.name} 接住你丟的${obj}丟回來，被你閃掉了`, { who: q.name, obj: q.kind, hit });
  }

  // ---------- 之後怎麼收場 ----------
  // 你有沒有繼續做事：辦完一位、叫了下一號、或是手上這一位的流程往前一步（客人自己等不下去走掉不算）
  #work() { const s = this.m.s; return { served: s.s?.served ?? 0, called: s.crowd.calledNumber, svc: s.svc, step: s.svc?.stepIndex ?? -1 }; }
  #worked(w) { const s = this.m.s; return (s.s?.served ?? 0) > w.served || s.crowd.calledNumber !== w.called || (!!s.svc && s.svc === w.svc && s.svc.stepIndex > w.step); }

  #settle(q) {
    this.#thrown(q);
    q.stage = 'wait'; q.t = 0; q.idle = 0; q.work = this.#work();
    q.pose = null; // 等你的這段時間照他自己的樣子（不耐煩會看錶、敲桌子）
    q.person.setAction('arms_crossed'); q.person.setExpression('angry');
    this.m.react.stage.watch(q.person, IGNORE_SEC);
  }

  #wait(q, dt) {
    const { c, person } = q, m = this.m, s = m.s, r = m.react;
    const atWindow = c.state === 'at_window' && s.svc?.customer === c;
    if (!(c.state === 'waiting' || c.state === 'called' || atWindow)) { // 走掉了
      r.ledger.log('catch_end', `${q.name} 氣還沒消就走了`, { who: q.name });
      return this.#end(q, true);
    }
    if (c.state === 'called' || s.phase !== 'shift') return;
    // 你繼續做事（幫他辦、叫號、辦別人的）、沒有再丟：碎念幾句，氣消了
    if (r.rage?.can(c)) { if (q.t > 6) { this.#end(q); r.rage.add(c, 2, { by: 'throw' }); } return; } // 奧客不會自己消氣：等你按鈴叫襄理等 6 秒，沒等到就由 rage.js 接著算帳
    if (this.#worked(q.work)) {
      q.stage = 'cool'; q.t = 0;
      r.ledger.log('catch_end', `${q.name} 看你繼續做事，碎念了幾句，氣消了`, { who: q.name });
      q.todo.push(
        { at: 0.8, fn: () => { person.setExpression('bored'); r.say(person, q.name, pick(atWindow ? CATCH.coolWindow : CATCH.cool), { interrupt: false }); if (c.state === 'waiting') person.setAction('sigh'); } },
        { at: 3.4, fn: () => this.#end(q) },
      );
      return;
    }
    if (m.bodies.busy(person)) return;
    q.idle += dt;
    if (q.idle < IGNORE_SEC) return;
    // 完全不理他：坐著等的自己走去找警衛或襄理；在窗口的直接喊警衛
    const why = q.sawMore ? '看你還在丟別人' : '等不到人理他';
    if (c.state === 'waiting' && !r.informer) {
      const toBoss = !s.bossAway && Math.random() < 0.5;
      r.ledger.log('catch_end', `${q.name} ${why}，自己走去找${toBoss ? '襄理' : '警衛'}告狀`, { who: q.name });
      this.#drop(q); person.lookAt(null);
      r.startInformer(c, { toBoss });
      return;
    }
    r.ledger.log('catch_end', `${q.name} ${why}，朝警衛大喊行員丟東西`, { who: q.name });
    this.#pose(q, 'angry_point'); person.setExpression('furious');
    r.say(person, q.name, CATCH.guard[0]);
    r.guardReport(c, { come: true });
    q.stage = 'cool'; q.t = 0;
    q.todo.push({ at: 4, fn: () => this.#end(q) });
  }

  // 你按鈴叫襄理（shift.js 的鈴會先問這裡）。回 true = 這邊接手
  onBell() {
    const m = this.m, s = m.s, r = m.react;
    const q = this.acts.findLast((x) => !x.simple && !x.belled && (x.stage === 'wait' || (x.stage === 'thrown' && x.t > 0.6)));
    if (!q) return false;
    const { c, person } = q;
    if (s.bossAway) {
      // 襄理請假：珮珮姐代答，他改口說要報警
      q.belled = true; q.stage = 'chill'; q.t = 0; q.todo.length = 0; this.#thrown(q);
      r.stage.watch(s.coworker, 3);
      s.voice.say({ name: '珮珮姐', text: '襄理今天請假，鈴按了也沒有人出來。', person: s.coworker, tier: 'A', mood: 'neutral' });
      q.todo.push(
        { at: 2.4, fn: () => { this.#pose(q, 'scold'); person.setExpression('furious'); r.say(person, q.name, CATCH.noBoss[0]); } },
        { at: 5.6, fn: () => {
          r.ledger.log('catch_talk', `${q.name} 要找主管，珮珮姐說襄理今天請假，他改口說要報警`, { who: q.name });
          this.#settle(q); // 之後照樣看你做什麼：繼續做事他就算了，再丟他才真的報警
        } },
      );
      return true;
    }
    if (s.bossState !== 'office' || !s.bossWalker || s.bossBusy) return false;
    q.belled = true; q.stage = 'boss'; q.t = 0; q.todo.length = 0; this.#thrown(q);
    const boss = s.boss, cam = s.camera.position, obj = OBJ_NAME[q.kind] ?? '東西';
    s.bossState = 'summoned'; s.bossWalker.speed = 2.2;
    r.ledger.log('boss_out', '林襄理跑出來賠罪（客人被丟，要找主管）');
    this.#pose(q, 'angry_point');
    s.bossWalker.go([s.branch.anchors.bossDoor, V(-1, 1.9), V(0.95, 0.95)], () => {
      if (!this.#has(q)) return r.k.bossReturn(0);
      s.bossWalker.yaw = Math.PI;
      q.stage = 'bossHere'; q.t = 0;
      // 先鞠躬道歉 → 客人指著東西告狀 → 襄理轉頭念你 → 客人氣消一些
      boss.setExpression('forced_smile'); boss.setAction('bow');
      r.say(boss, '林襄理', CATCH.boss.line);
      r.ledger.complaint(`被行員拿${obj}丟，當場找襄理理論`, { who: q.name, via: '當場' });
      r.ledger.log('catch_end', `${q.name} 指著${obj}跟林襄理告狀，襄理鞠躬賠罪，回頭念了你一頓`, { who: q.name });
      q.todo.push(
        { at: 2.6, fn: () => { boss.setAction('beg'); this.#pose(q, 'angry_point'); person.setExpression('furious'); person.lookAt(boss.getHeadPosition(new THREE.Vector3())); r.say(person, q.name, CATCH.tell[0]); } },
        { at: 6.2, fn: () => { boss.setAction('idle'); boss.setExpression('angry'); boss.lookAt(cam); r.say(boss, '林襄理', CATCH.boss.after); } },
        { at: 9.0, fn: () => {
          boss.lookAt(null); r.k.bossReturn(0);
          const atWindow = c.state === 'at_window' && s.svc?.customer === c;
          person.setExpression('bored'); person.lookAt(null); this.#pose(q, 'arms_crossed');
          r.say(person, q.name, pick(atWindow ? CATCH.coolWindow : CATCH.cool));
        } },
        { at: 11.5, fn: () => this.#end(q) },
      );
    }, 'idle');
    return true;
  }

  // 還在等你給交代的人，看到你又去丟別人：不等了，馬上去告狀
  #sawMore(c) { for (const q of this.acts) if (q.c !== c && q.stage === 'wait') { q.idle = IGNORE_SEC; q.sawMore = true; } }

  // 這個人又被你丟中（reactions.js 的 hitCustomer 會先問）。回 true = 這邊接手：他真的打 110
  hitAgain(c) {
    const q = this.#of(c), m = this.m, r = m.react;
    this.#sawMore(c);
    if (!q || q.simple) return false;
    if (q.stage === 'returned') { this.#rallyWon(q); return false; } // 對打沒接到：打完才算，照平常被丟中的反應走
    if (q.stage === 'reach' || q.stage === 'hold' || q.stage === 'windup') return false; // 還拿在手上就被打到：東西掉了，照一般被丟中處理
    if (q.called) return true;
    q.called = true; q.stage = 'police'; q.t = 0; q.todo.length = 0; q.pose = null; this.#thrown(q);
    const person = q.person;
    person.setExpression('furious');
    r.ledger.log('catch_end', `${q.name} 又被你丟，這次真的打了 110`, { who: q.name });
    if (m.s.police?.present) q.todo.push( // 警察就在旁邊：當面告狀，不用打電話
      { at: 0.7, fn: () => { this.#pose(q, 'angry_point'); r.say(person, q.name, '是他先拿東西丟我的！你問他！'); } },
      { at: 1.6, fn: () => m.s.police.call('report', { who: q.name, text: `${q.name} 當面跟員警說行員一直拿東西丟他` }) },
      { at: 5, fn: () => this.#end(q) },
    ); else q.todo.push(
      { at: 0.7, fn: () => { this.#pose(q, 'phone'); m.s.audio.play('phone_dial', { at: person.getHeadPosition(tmp2), volume: 0.6 }); } },
      { at: 1.5, fn: () => r.say(person, q.name, CATCH.call110[0]) },
      { at: 1.6, fn: () => m.s.police?.call('report', { who: q.name, text: `${q.name} 報警說行員一直拿東西丟他` }) },
      { at: 7, fn: () => this.#end(q) },
    );
    return true;
  }

  // 這一段結束：他回去做原本的事（坐著等的會自己坐回去）
  #end(q, gone = false) {
    if (!this.#has(q)) return;
    this.#drop(q);
    if (q.mesh) { this.m.s.scene.remove(q.mesh); q.mesh = null; }
    if (gone) return;
    const { c, person } = q, s = this.m.s;
    person.lookAt(null);
    if (!c) { person.setAction('idle'); return; }
    if (this.m.bodies.busy(person)) return;
    const atWindow = c.state === 'at_window' && s.svc?.customer === c;
    if (atWindow) person.setAction('idle');
    else if (c.state === 'waiting' && !c.informing && !c.path.length) { person.setAction(c.idleAction ?? 'idle'); c.targetYaw = c.seat?.face ?? c.targetYaw; }
  }

  // ---------- 丟回來的東西打到你 ----------
  // Projectiles 判定打中之後叫這裡：鏡頭晃、照材質的聲音；便當飲料糊在鏡頭上一下
  hitPlayer(p, speed) {
    const m = this.m, pl = m.player, K = p.K0 ?? p.K;
    const power = powerOf(p.kind, speed);
    p.struck = true;
    pl.shake?.(0.3 + Math.min(0.15, power * 0.1), (pl.isTouch ? SHAKE_TOUCH : SHAKE) * (0.7 + Math.min(1.4, power) * 0.5));
    m.sound.body(K.snd, 'head', Math.max(0.45, power), p.mesh.position);
    if (SMEAR[p.kind]) this.#smear(SMEAR[p.kind]);
  }

  #smear(colors) {
    const el = this.el ??= (() => {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;overflow:hidden;opacity:0';
      document.body.appendChild(d);
      return d;
    })();
    let html = '';
    for (let i = 0; i < 9; i++) {
      const size = 14 + Math.random() * 22, col = colors[i % colors.length];
      html += `<i style="position:absolute;left:${10 + Math.random() * 70}%;top:${8 + Math.random() * 62}%;width:${size}vmin;height:${size * (0.6 + Math.random() * 0.5)}vmin;border-radius:50%;transform:rotate(${Math.random() * 180}deg);background:radial-gradient(closest-side,${col}e6,${col}b3 55%,transparent)"></i>`;
    }
    el.innerHTML = html;
    el.style.transition = 'none'; el.style.opacity = '1';
    this.smearT = SMEAR_SEC; // 用遊戲時間退掉（#smearTick）：暫停就停在畫面上
  }
  #smearTick(dt) { if (!(this.smearT > 0)) return; if ((this.smearT -= dt) <= 0) return this.#smearOff(); const k = Math.min(1, (SMEAR_SEC - 0.4 - this.smearT) / (SMEAR_SEC - 0.5)); this.el.style.opacity = k > 0 ? String(1 - k * k) : '1'; }
  #smearOff() { this.smearT = 0; if (this.el) { this.el.innerHTML = ''; this.el.style.opacity = '0'; } }
  get smeared() { return !!this.el?.firstChild; }

  // ---------- 丟回來掉在桌上、地上的東西：可以再撿起來丟 ----------
  #loose() {
    const L = this.looseList;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      if (p.dead) { L.splice(i, 1); continue; }
      if (p.K0 && (p.bounces > 0 || p.hit)) { p.K = p.K0; p.K0 = null; }
      if (!p.mesh.userData.interact && OBJ_NAME[p.kind] && (p.resting || p.grounded || p.bounces > 0)) {
        p.mesh.userData.interact = { id: 'loose', label: `撿起${OBJ_NAME[p.kind]}（可以再丟）` };
      }
    }
  }
  get looseMeshes() { return this.looseList.filter((p) => p.mesh.userData.interact).map((p) => p.mesh); }
  takeLoose(obj) {
    const p = this.looseList.find((x) => x.mesh === obj && !x.dead);
    if (!p) return null;
    const mesh = this.m.projectiles.detach(p);
    this.m.s.scene.remove(mesh);
    mesh.userData = { ...mesh.userData, interact: undefined };
    if (p.base) mesh.scale.copy(p.base);
    mesh.position.set(0, 0, 0);
    return { kind: p.kind, mesh, name: OBJ_NAME[p.kind] };
  }
}
