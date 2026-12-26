// 你手上拿著武器，大家看得到。看距離、有沒有對著他、拿的是什麼，每個人照自己的個性反應。延後載入，reactions.js 只負責叫它。
// 參考：RDR2 亮槍和拿槍指著人是兩級，指久了再升一級，收起來對方才慢慢鬆懈；GTA 店員被指著會舉手、旁邊的人有的跑有的錄影；
//       Hitman 的警衛先喝令、給你幾秒放下，不放才動手；POSTAL 2 路人被指著會求饒或反嗆，看個性。
// 界線：長輩、移工、被騙的人、帶小孩的不驚嚇、不當笑點，他們只會愣一下、反過來關心你。
// 效能：一秒算十次，只用平面座標加減乘除；沒對著的人輪流看，一次三個。沒拿武器、也沒有人還在緩的時候什麼都不做。
import * as THREE from 'three';
import { WEAPONS } from './mayhem/weapon-table.js';
import { SEE } from './notice-lines.js';
import { turn } from './walk.js';
import { addMotions } from '../characters/motion.js';
import { Moments } from './moments.js';
import { feel } from './mood.js';

const V = (x, z) => new THREE.Vector3(x, 0, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const STEP = 0.1, PER = 3;
const SIGHT = { whip: 5, knife: 7, pistol: 15, shotgun: 17 }; // 多遠看得到你手上那個
const GUN = { pistol: 1, shotgun: 1 };
const FORGET = 1.7; // 這麼久沒再看到，才當作收起來了
const CALM = [2.4, 3.6]; // 收起來之後，被指過的人手還會舉多久
const HOLD = 20; // 打烊後你還拿著武器，窗口那位不敢動最多幾秒
const GLANCE = 18; // 之後還會偷瞄你多久
const PLANTS = [[8.2, -13.2], [-8.2, -2], [8.2, -2]]; // 大廳的發財樹（跟 mayhem/cleanup.js 同一份位置）
const GUARD_HOME = V(3.3, -12.7), GUARD_YAW = -0.4;
const DESK = V(-6.82, 4.26); // 襄理的桌子後面，躲在螢幕旁邊那個空檔：假髮頂和手露在桌面上
// 員警喝令：腳跨開、右手按槍套、左手往前擋。最後一次的時候身體壓低、手伸得更前面
const order = (far) => (pose, time) => { const k = 0.012 * Math.sin(time * 9); pose.rx = 0.2; pose.ry = 0.07; pose.rz = -0.02; pose.rightPalmZ = 0.5; pose.lx = -0.17; pose.ly = 0.53 + k; pose.lz = 0.4 + far * 0.08; pose.leftPalmX = -1.45; pose.spread = 0.17; pose.lean = 0.1 + far * 0.12; pose.nod = -0.04; pose.twist = 0.18; };
addMotions({ cop_order: order(0), cop_last: order(1) });
const FIRM = { gun: [3.4, 2.6], toy: [4.5, 4] }; // 員警喝令：第一聲之後等幾秒、第二聲之後等幾秒
const STYLES = { film: (t) => t.phoneHappy * 1.5, gawk: (t) => t.humor * 1.2, blind: (t) => t.patience * 0.8, hide: (t) => 0.75 - t.temper * 0.5, cower: (t) => 0.7 - t.temper * 0.5, hands: () => 0.45, drop: () => 0.5 };

export class Notice {
  constructor(react) {
    this.r = react; this.s = react.s; this.f = new THREE.Vector3(); this.people = new Map(); this.more = new Moments(this); // more：冷場、廣播、一次一件事（moments.js）
    this.stats = {}; // 測試看的：誰用什麼方式反應過
    this.clear();
  }
  clear() {
    for (const st of this.people.values()) this.#stool(st, 0);
    this.people.clear(); this.timers = []; this.clock = 0; this.acc = 0; this.i = 0; this.key = null; this.up = 0; this.target = null;
    this.sayCd = 0; this.used = {}; this.spots = new Map(); this.cop = null; this.orders = 0; this.logged = 0; this.shotCd = 0;
    if (this.s.police) this.s.police.standoff = false;
    if (this.s.boss) this.s.boss.group.position.y = 0;
    this.more.clear();
  }
  dispose() { this.clear(); }

  // ---------- 給別人問的 ----------
  get hush() { return this.more.hush; } // 武器剛打中人：這幾秒不要派別的事（pacing.js 的 ask 會問）
  // 窗口這位現在不敢動（你拿著武器對著他，或剛收起來還在緩）：業務停住、耐心不扣
  // 打烊後不能一直停著，不然軋不了帳：長輩、弱勢過 HOLD 秒照常等，等不到就自己走（其他人是嚇跑，見 #cust）
  get frozen() { const c = this.s.svc?.arrived && this.s.svc.customer, st = c && this.people.get(c.person); return !!st && (st.lvl === 2 && !(st.soft && st.late > HOLD) || st.shock > 0); }
  // 他還在緩的時候你跟他講話：先回一句，不往下辦。回 true 表示這裡接手
  talk(c) {
    if (!this.frozen || this.s.svc?.customer !== c) return false;
    const st = this.people.get(c.person);
    if (!st.soft) this.#say(st, st.bold ? 'boldMore' : st.lvl === 2 ? 'aim' : 'afterWin', { now: true });
    st.person.nudge?.('head', -2, 0, 0);
    return true;
  }
  // 每格最後叫一次（shift.js 把大家的視線排好之後）：偷瞄、假裝沒看到
  eyes(eye) { for (const st of this.people.values()) if (st.look !== undefined) st.person.lookAt(st.look ? eye : null); }

  // ---------- 每格 ----------
  tick(dt) {
    if (dt <= 0) return;
    this.clock += dt; this.sayCd -= dt; this.shotCd -= dt; this.more.tick(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) { const q = this.timers[i]; if ((q.t -= dt) <= 0) { this.timers.splice(i, 1); try { q.fn(); } catch (e) { console.error(e); } } }
    for (const st of this.people.values()) st.move?.(dt);
    if ((this.acc += dt) < STEP) return;
    const step = Math.min(this.acc, 0.4); this.acc = 0;
    this.#scan(step);
    for (const st of [...this.people.values()]) { try { this.#run(st, step); } catch (e) { console.error(e); this.people.delete(st.person); } }
    this.#police(step);
  }
  #later(t, fn) { this.timers.push({ t, fn }); }

  // 現在亮在手上的武器；手上拿著別的東西（印章、零錢袋）、躲著、被追、過場的時候都不算
  #armed() {
    const s = this.s, W = s.react.mayhem?.weapons;
    return W?.cur && !s.held && !s.bail && !s.player.shotDown && !s.police.chase?.hidden && !s.police.chasing && (s.phase === 'shift' || s.phase === 'closing') ? W.cur : null;
  }
  #cast() {
    const s = this.s, out = [];
    for (const c of s.crowd.list) if (!c.dead && !c.flattened && !['outside', 'leaving', 'leaving_out', 'dead'].includes(c.state)) out.push({ person: c.person, kind: 'cust', c });
    if (s.coworker.group.visible) out.push({ person: s.coworker, kind: 'coworker' });
    if (!s.bossAway && s.boss.group.visible) out.push({ person: s.boss, kind: 'boss' });
    out.push({ person: s.guard, kind: 'guard' });
    return out;
  }
  #scan(dt) {
    const s = this.s, key = this.#armed();
    if (key !== this.key) { this.key = key; this.up = 0; }
    if (!key) { this.target = null; return; }
    this.up += dt; if (this.up < 0.3) return;
    const cast = this.#cast(), eye = s.camera.position, f = s.player.forward(this.f), h = Math.hypot(f.x, f.z) || 1e-3, fx = f.x / h, fz = f.z / h, reach = Math.min(18, Math.max(WEAPONS[key].reach * 1.25, SIGHT[key] * 0.8));
    // 準星壓在誰身上：把人當成一根直的柱子
    let best = null, bd = reach;
    for (const o of cast) {
      const g = o.person.group.position, dx = g.x - eye.x, dz = g.z - eye.z; o.d = Math.hypot(dx, dz);
      const along = dx * fx + dz * fz; if (along < 0.2 || along > bd) continue;
      if (eye.z > 0.6 && g.z < -0.5 && eye.y + f.y / h * (eye.z - 0.1) / Math.max(0.2, -fz) < 1.08) continue; // 低頭看桌上的單據：槍口對著的是櫃檯
      const y = eye.y + f.y / h * along, top = o.c?.sit > 0.5 ? 1.35 : 1.9;
      if (Math.abs(dx * fz - dz * fx) < 0.3 + along * 0.02 && y > -0.1 && y < top) { best = o; bd = along; }
    }
    this.target = best?.person ?? null;
    if (best) { const st = this.#state(best); st.seen = this.clock; if (this.clock - st.aimAt > 0.35) st.aimT = 0; st.aimAt = this.clock; if ((st.aimT += dt) > 0.19) st.aimed = this.clock; st.d = best.d; } // 掃過去不算，停在他身上 0.2 秒才算
    // 其他人輪流：背對著你、又離得遠的看不到
    for (let k = 0; k < Math.min(PER, cast.length); k++) {
      const o = cast[this.i++ % cast.length]; if (o === best) continue;
      const g = o.person.group, a = Math.abs(turn(g.rotation.y, Math.atan2(eye.x - g.position.x, eye.z - g.position.z)));
      if (o.d > SIGHT[key] || (a > 1.9 && o.d > 2.6)) continue;
      const st = this.#state(o); st.seen = this.clock; st.d = o.d;
    }
  }
  #state(o) {
    let st = this.people.get(o.person); if (st) return st;
    st = { ...o, lvl: 0, t: 0, step: 0, seen: -9, aimed: -9, aimAt: -9, aimT: 0, times: 0, shock: 0, glance: 0, look: undefined, act: null, face: o.person._expression, d: 9 };
    if (o.c) this.#nature(st);
    this.people.set(o.person, st);
    return st;
  }
  // 他是哪一種人。同一間大廳裡不要大家都做一樣的事：同分的時候挑比較少人用的
  #nature(st) {
    const { c } = st, R = this.r, t = R.custTraits(c), A = R.mayhem.weapons?.after;
    st.soft = !!A?.protects({ kind: 'customer', customer: c, person: c.person });
    st.bold = !st.soft && (!!c.rage || (t.temper >= 0.66 && !c.abOwner));
    let best = 'hands', top = -9;
    for (const k in STYLES) { const v = STYLES[k](t) + rnd(0, 0.25) - (this.used[k] ?? 0) * 0.35; if (v > top) { top = v; best = k; } }
    st.style = best;
  }

  // ---------- 一個人的狀態：0 沒事、1 看到了、2 對著我 ----------
  #run(st, dt) {
    const s = this.s, now = this.clock, W = this.key;
    if (!st.person.group.parent || (st.c && (st.c.dead || !s.crowd.list.includes(st.c)))) { this.#stool(st, 0); this.people.delete(st.person); return; }
    const want = !W ? 0 : now - st.aimed < (st.lvl === 2 ? 0.9 : 0.15) ? 2 : now - st.seen < FORGET ? 1 : 0;
    if (want !== st.lvl) { st.was = st.lvl; st.lvl = want; st.t = 0; st.step = 0; if (want) { st.times += want > st.was ? 1 : 0; st.kindOf = W; st.glance = 0; } } else st.t += dt;
    if (st.kind === 'cust') this.#cust(st, dt); else if (st.kind === 'coworker') this.#peipei(st, dt); else if (st.kind === 'boss') this.#boss(st, dt); else this.#guard(st, dt);
  }
  #mark(st, what) { (this.stats[st.kind === 'cust' ? (st.soft ? 'soft' : st.bold ? 'bold' : 'cust') : st.kind] ??= {})[what] = 1; st.did = what; }
  #act(st, name, face) { st.act = name; st.person.setAction(name); if (face) st.person.setExpression(face); }
  // 別的系統正在用這個人（被打倒、對丟、演對手戲、發作、走路）就不要搶
  #free(st) {
    const s = this.s, c = st.c, m = this.r.mayhem;
    if (st.mute > this.clock || m.bodies?.busy?.(st.person) || s.sceneplay?.p === st.person) return false;
    if (!c) return true;
    if (st.lvl < 2 && m.weapons?.after.fear.scared(c)) return false; // 剛開過槍：抱頭蹲著（mayhem/fear.js），不會站起來看熱鬧
    return !c.path.length && !c.informing && !c.abOwner && !c.kin && !c.staff && !(c.rage && c.rage.mode !== 'stew') && ['waiting', 'at_window'].includes(c.state) && !m.catches?.acts?.some((x) => x.c === c);
  }
  #rest(st) { const c = st.c; return c.state === 'at_window' ? 'idle' : c.idleAction ?? 'idle'; }
  #say(st, key, { now = false, tier, mood, off = null } = {}) {
    const s = this.s, [voice, ...L] = SEE[key];
    if ((!now && this.sayCd > 0) || (this.cop && !this.cop.ok) || (st.kind === 'cust' && s.police.chasing)) return false; // 員警正在喝令、衝過來抓你：其他人只做動作，不搶話（追的時候有 chase.js 自己的尖叫）
    const V0 = st.person.voiceId ?? st.c?.voice, speaker = voice === 'mad' ? `${/^m/.test(st.c.voice) ? 'm' : 'f'}_mad` : V0;
    const M = s.voice.manifest, find = (t) => (t[0] === '@' ? `${t.slice(1)}_${/^m/.test(st.c?.voice ?? '') ? 'm' : 'f'}` : s.voice.keyForText(t, { speaker, person: st.person }));
    const ready = L.map((t) => { const k = find(t); return [k, t[0] === '@' ? M[k]?.text : t]; }).filter(([k, t]) => k && M[k] && t && !s.director.heard.has(t)); // 這個聲音有錄、這一班還沒講過
    if (!ready.length) return false;
    const [k, t] = ready[Math.floor(Math.random() * ready.length)], name = st.c ? this.r.nameOf(st.c) : st.kind === 'coworker' ? '珮珮姐' : st.kind === 'boss' ? '林襄理' : '警衛阿龍';
    s.voice.say({ name, key: k, text: t, person: st.person, speaker, interrupt: false, tier: tier ?? (now ? 'A' : 'B'), force: true, fear: now, cut: now, mood: mood ?? (voice === 'mad' ? 'smug' : voice === 'soft' ? 'neutral' : 'scared'), gone: () => !st.person.group.parent || !!off?.(), ...(voice === 'cust' && /^aim/.test(key) && { tone: 'fear' }) }); // 槍口下說「你慢慢來，我不趕」是在怕
    this.sayCd = now ? 2.6 : 5; return true;
  }

  // ---------- 客人 ----------
  #cust(st, dt) {
    const { c, person: p } = st, s = this.s, free = this.#free(st), win = c.state === 'at_window', gun = GUN[st.kindOf];
    if (st.shock > 0 && !this.key) st.shock -= dt;
    if (c.path.length && !st.hiding) { st.act = null; if (st.lvl) p.setExpression('shocked'); } // 走路中：只有臉色變
    if (win && s.phase === 'closing' && (st.lvl === 2 || st.shock > 0)) st.late = (st.late ?? 0) + dt;
    if (st.soft) return this.#soft(st, dt, free);
    if (st.late > HOLD && win && !c.rage) return this.r.mayhem.weapons?.after?.scareOff(c); // 打烊了你還拿著武器不放：受不了，跑了
    if (st.lvl === 2) {
      st.look = true; if (st.t > 1) st.pointed = true; // 真的被指著超過 1 秒
      if (st.bold) {
        if (st.step === 0) { st.step = 1; feel(s, p, 'aim', 'mad'); this.#mark(st, 'bold'); if (free) this.#act(st, 'hands_hips', 'smug'); if (st.times < 3) this.#later(0.5, () => { if (st.lvl === 2) this.#say(st, 'bold', { now: true }); }); }
        else if (st.step === 1 && st.t > 3) { st.step = 2; if (free) this.#act(st, win ? 'lean_in' : 'arms_crossed', 'angry'); }
        else if (st.step === 2 && st.t > 5) { st.step = 3; if (free) this.#act(st, 'scold', 'furious'); if (win && s.svc?.arrived) { this.r.daily?.snap(c, 'aim'); this.r.rage?.add(c, 1, { prov: true, by: 'aim' }); } this.#say(st, 'boldMore', { now: true }); }
      } else {
        if (st.step === 0) {
          st.step = 1; feel(s, p, 'aim'); st.shock = rnd(...CALM); this.#mark(st, 'hands_up'); this.#leaveSpot(st);
          p.nudge?.('torso', -3.4, 0, 0); p.nudge?.('head', -4, 0, 0);
          if (free) { this.#act(st, 'hands_up', 'shocked'); if (gun && st.times < 2) this.r.mayhem.bodies?.fumble?.(p, V(0, -0.2)); }
          this.r.mayhem.sound?.vocal?.('gasp', !/^m/.test(c.voice), c.pos, { volume: 0.6 });
          this.#later(0.55, () => { if (st.lvl === 2) this.#say(st, 'aim', { now: true }); });
          if (win && !this.logged++) s.ledger.log('wp_aim', `行員手持${WEAPONS[st.kindOf].name}請 ${this.r.nameOf(c)} 稍候，來賓表示不急`, { who: this.r.nameOf(c) });
        } else if (st.step === 1 && st.t > 4) { st.step = 2; if (free) this.#act(st, 'beg', 'sad'); this.#say(st, 'aimMore', { now: true }); }
        else if (st.step === 2 && st.t > 8) { st.step = 3; if (free) this.#act(st, 'cower', 'shocked'); }
        st.shock = Math.max(st.shock, CALM[0]);
      }
      if (free && st.act && p.action !== st.act) p.setAction(st.act);
      return;
    }
    if (st.lvl === 1) {
      if (st.was === 2 && st.t < 2.2) return; // 槍口剛移開：手先不敢放下
      st.look = st.style !== 'blind';
      if (st.step === 0) {
        st.step = 1; if (!free) return;
        if (st.bold && (c.rage || (this.used.stare ?? 0) < 1)) { this.used.stare = (this.used.stare ?? 0) + 1; this.#mark(st, 'stare'); this.#act(st, c.sit > 0.5 ? 'sit_arms_crossed' : 'arms_crossed', 'angry'); return; } // 瞪你的一次一個就好，其他人照個性
        if (win) { this.#mark(st, 'freeze'); this.#act(st, st.was === 2 ? 'hands_up' : 'peek', 'shocked'); return; } // 在窗口：看著你手上那個
        if (!gun && st.d > 4.5) { this.#act(st, 'peek', 'shocked'); return; }
        this.#seen(st);
      } else if (st.hiding && !c.path.length) { // 躲在盆栽後面：蹲一下、探頭看一下
        const peek = st.t % 4.2 > 3; if (free || peek) this.#act(st, peek ? 'peek' : 'cower', 'shocked');
      } else if (free && st.act && p.action !== st.act && st.style !== 'blind') p.setAction(st.act);
      return;
    }
    // 收起來了：指著的時候不敢動，放下來才發火（只有日常正常的客人，daily.js 決定）
    if (st.pointed) { st.pointed = false; this.#later(1.4, () => { if (this.r.daily?.snap(c, 'aim')) this.r.rage?.add(c, 1, { prov: true, by: 'aim' }); }); }
    if (st.shock > 0) { st.look = true; if (free && st.act && p.action !== st.act) p.setAction(st.act); return; }
    if (!st.glance && (st.act || st.hiding || st.was)) {
      const held = p.action === st.act; st.glance = st.was || st.act ? GLANCE : 0;
      if (st.hiding || st.home) this.#back(st);
      else if (held && free) p.setAction(this.#rest(st));
      if (free) p.setExpression(st.bold ? 'angry' : win ? 'shocked' : st.face ?? 'neutral');
      st.act = null; if (!st.bold) this.#say(st, win ? 'afterWin' : 'after');
      return;
    }
    if ((st.glance -= dt) <= 0) { st.look = undefined; if (free) p.setExpression(st.face ?? 'neutral'); this.people.delete(p); return; }
    // 偷瞄：低著頭，每隔一下抬眼看你手上
    const k = (st.peekT = (st.peekT ?? 0) + dt) % (win ? 2.1 : 3.4); st.look = k < 0.7;
    if (k < dt && free) p.nudge?.('head', 1.6, 0, 0);
  }
  // 看到了，但沒對著他：照個性
  #seen(st) {
    const { c, person: p } = st, style = st.style; this.used[style] = (this.used[style] ?? 0) + 1; this.#mark(st, style); feel(this.s, p, 'saw');
    if (style === 'film') { this.#act(st, 'film', 'shocked'); this.#say(st, 'film'); }
    else if (style === 'gawk') { this.#act(st, 'peek', 'smug'); this.#say(st, 'gawk'); }
    else if (style === 'blind') { this.#act(st, c.seat ? 'sit_scroll' : 'scroll', 'forced_smile'); if (c.seat) c.face(c.seat.face + (c.number % 2 ? 0.5 : -0.5)); this.#say(st, 'blind'); }
    else if (style === 'hands') this.#act(st, 'hands_up', 'shocked');
    else if (style === 'cower') { this.#act(st, 'cower', 'shocked'); this.#say(st, 'cower'); }
    else if (style === 'drop') { // 存摺嚇到掉了：愣住，等一下自己彎腰撿
      p.nudge?.('armL', -7, 0, 0); p.nudge?.('torso', -2.5, 0, 0); this.#act(st, 'stunned', 'shocked');
      if (c.goods[0]) p.carry(c.goods[0], true);
      this.r.mayhem.bodies?.fumble?.(p, V(0, 0.2)); this.#later(1.1, () => { if (st.act === 'stunned' && this.#free(st)) this.#act(st, 'cower', 'shocked'); });
    } else if (style === 'hide') this.#hide(st);
  }
  // 躲到盆栽後面，離你遠的那一側
  #hide(st) {
    const { c, person: p } = st, s = this.s, P = s.player.pos;
    const at = PLANTS.map((q, i) => ({ i, x: q[0], z: q[1], d: Math.hypot(q[0] - c.pos.x, q[1] - c.pos.z) })).filter((q) => !this.spots.has(q.i) && q.d < 9 && Math.hypot(q.x - P.x, q.z - P.z) > 3).sort((a, b) => a.d - b.d)[0];
    if (!at || c.state !== 'waiting' || !c.seat || this.r.mayhem.bodies?.busy?.(p)) { st.style = 'cower'; return this.#act(st, 'cower', 'shocked'); }
    this.spots.set(at.i, c); st.hiding = at.i + 1;
    const n = Math.hypot(at.x - P.x, at.z - P.z) || 1;
    const spot = V(clamp(at.x + (at.x - P.x) / n * 0.7, -8.3, 8.3), clamp(at.z + (at.z - P.z) / n * 0.7, -13.2, -1.2));
    p.setExpression('shocked'); st.act = null;
    c.goTo(s.crowd.route(c.pos, spot), () => { if (!st.hiding || c.state !== 'waiting') return; c.face(Math.atan2(P.x - c.pos.x, P.z - c.pos.z)); this.#act(st, 'cower', 'shocked'); }, { run: true });
  }
  #leaveSpot(st) { if (st.hiding) { this.spots.delete(st.hiding - 1); st.hiding = 0; st.home = true; } }
  #back(st) {
    const { c } = st, s = this.s; this.#leaveSpot(st); st.home = false;
    if (c.state !== 'waiting' || !c.seat || c.pos.distanceTo(c.seat.pos) < 0.5) return; // 還在跑去躲的路上就收起來了：直接折回去
    const seat = c.seat; c.goTo(s.crowd.route(c.pos, seat.pos), () => { c.face(seat.face); c.person.setAction(c.idleAction); });
  }
  // 長輩、移工、被騙的人：不嚇他們。停下來看你一眼，擔心你
  #soft(st, dt, free) {
    const { person: p } = st;
    if (st.lvl === 2) {
      st.look = true;
      if (!st.step) { st.step = 1; this.#mark(st, 'soft'); if (free) this.#act(st, 'idle', 'sad'); } // 擔心的臉：剛打完招呼還在笑的話，看起來像沒看到你手上的東西
      else if (st.step === 1 && st.t > 1.4) { st.step = 2; p.nudge?.('head', 0, 0, 2.4); if (st.times < 3) this.#say(st, 'soft', { now: true }); }
      if (free && p.action !== 'idle' && st.c.state === 'at_window') p.setAction('idle');
      return;
    }
    if (st.lvl === 1) { st.look = st.t < 2.5; return; }
    if (st.act && free && st.c.state !== 'at_window') p.setAction(this.#rest(st));
    st.look = undefined; this.people.delete(p);
  }

  // ---------- 珮珮姐：假裝在滑手機，連人帶椅子慢慢滑開 ----------
  #stool(st, dx, sitting = false) {
    const g = this.s.branch.anchors.peipeiStool; if (st.kind !== 'coworker' || !g) return;
    g.position.x = dx; if (!sitting && st.slid) { st.slid = 0; st.move = null; }
  }
  #peipei(st, dt) {
    const s = this.s, pp = s.peipei, p = st.person, g = p.group.position, free = this.#free(st) && !['scene', 'closed'].includes(pp.state) && !pp.mv.moving && !s.sceneplay?.on;
    if (!free) { if (st.slid) { pp.slide = false; this.#stool(st, 0); p.sitHeight = undefined; } st.look = undefined; if (!st.lvl) this.people.delete(p); return; }
    const home = s.branch.anchors.peipeiStool ? -3 : g.x;
    if (st.lvl) {
      pp.hold = Math.max(pp.hold, 1.5); pp.flinch = Math.max(pp.flinch, 0.5);
      if (st.lvl === 2) {
        st.look = true; if (st.step) return;
        st.step = 1; this.#mark(st, 'hands_up'); st.goal = null; p.nudge?.('torso', -3, 0, 0); this.#act(st, 'hands_up', 'shocked');
        this.#later(0.4, () => { if (st.lvl === 2) this.#say(st, 'peipeiAim', { now: true }); });
        return;
      }
      if (st.was === 2 && st.t < 1.5) return;
      if (st.step || pp.busy || (!GUN[st.kindOf] && st.d > 4)) { if (pp.busy) st.look = st.t < 1.2; return; }
      st.step = 1; st.look = false; this.#mark(st, 'slide'); st.slid = 1; pp.slide = true; // 連人帶椅滑開：還算坐在位子上（peipei.js 的 home）
      p.sitHeight = 0.58; g.z = 1.25; pp.mv.yaw = Math.PI - 0.5; this.#act(st, 'sit_scroll', 'forced_smile'); st.goal = home - 0.95;
      this.#say(st, 'peipei');
      st.move ??= (q) => { // 眼睛黏在手機上，椅子一下一下往旁邊滑
        if (st.goal === null || p.action !== 'sit_scroll') return;
        const left = st.goal - g.x; if (Math.abs(left) < 0.01) return;
        st.push = (st.push ?? 0) + q; const k = st.push % 1.1; if (k < q) s.audio.play('chair_roll', { at: g, volume: 0.35, rate: 1.3 });
        g.x += clamp(left, -q, q) * 0.62 * Math.max(0, 1 - k * 1.25); this.#stool(st, g.x - home, true);
      };
      return;
    }
    // 收起來：先瞄一眼，再滑回來
    if (st.t < 1.6) { st.look = st.t > 0.6; if (p.action === 'hands_up' && st.t > 1.2) { this.#act(st, st.slid ? 'sit_scroll' : 'phone', 'bored'); } return; }
    if (st.slid && Math.abs(g.x - home) > 0.02) { pp.hold = Math.max(pp.hold, 1); st.goal = home; st.look = false; if (p.action !== 'sit_scroll') this.#act(st, 'sit_scroll', 'bored'); return; }
    if (st.slid) { pp.slide = false; this.#stool(st, 0); g.x = home; g.z = 1.15; pp.mv.yaw = Math.PI - 0.9; }
    if (p.action === st.act && pp.state !== 'serve') { p.setAction('phone'); p.setExpression('bored'); }
    st.look = undefined; this.people.delete(p);
  }

  // ---------- 襄理：在外面就舉著手退回去；在辦公室就躲到桌子後面，只露一隻手 ----------
  #boss(st, dt) {
    const s = this.s, p = st.person, g = p.group.position, W = s.bossWalker, office = s.bossState === 'office' && !W.moving, busy = !this.#free(st) || s.sceneplay?.on;
    if (st.duck && (!office || busy)) { st.duck = 0; g.y = 0; if (office) g.copy(s.branch.anchors.bossOffice); st.move = null; }
    if (busy) { st.look = undefined; if (!st.lvl) this.people.delete(p); return; }
    if (st.lvl) {
      if (!office) {
        if (s.bossState !== 'patrol' && s.bossState !== 'patrol_wait') { if (st.lvl === 2 && !st.step && s.bossState !== 'returning') { st.step = 1; this.#mark(st, 'aim'); this.#act(st, 'hands_up', 'shocked'); this.#say(st, 'bossAim', { now: true }); } return; } // 正在講你、出來賠罪：講完那一段
        if (!st.step) { // 舉著手，慢慢後退兩步，轉身就跑
          st.step = 1; this.#mark(st, 'retreat'); W.path = []; W.cb = null; s.bossState = 'returning'; W.yaw = Math.atan2(s.player.pos.x - g.x, s.player.pos.z - g.z);
          st.look = true; this.#act(st, 'hands_up', 'shocked'); this.#say(st, st.lvl === 2 ? 'bossAim' : 'boss', { now: true });
          this.#later(1.7, () => { if (s.bossState !== 'returning' || W.moving) return; st.look = undefined; W.speed = 3; W.go([s.branch.anchors.bossDoor, s.branch.anchors.bossOffice], () => { s.bossState = 'office'; W.yaw = Math.PI; }, 'arms_crossed'); });
        }
        return;
      }
      s.bossTimer = Math.max(s.bossTimer, 8); st.look = undefined;
      if (!GUN[st.kindOf] && st.lvl < 2 && !st.duck) return;
      if (!st.duck) {
        st.duck = 0.001; st.wave = 0; this.#mark(st, 'duck'); W.yaw = Math.PI; p.setExpression('shocked');
        this.#later(1.4, () => { if (st.duck) this.#say(st, 'bossHide', { mood: 'whisper' }); });
        st.move = (q) => {
          const up = st.lvl ? 1 : -1; st.duck = clamp(st.duck + up * q * 1.5, 0, 1); st.wave += q;
          const k = st.duck, a = s.branch.anchors.bossOffice; g.x = a.x + (DESK.x - a.x) * Math.min(1, k * 1.6); g.z = a.z + (DESK.z - a.z) * Math.min(1, k * 1.6);
          const w = st.wave % 5.2, peek = this.target === p ? 0 : THREE.MathUtils.smoothstep(w, 2.4, 3.3) * (1 - THREE.MathUtils.smoothstep(w, 4.3, 4.5)); // 慢慢探出眼睛，被發現就縮回去
          g.y = -(0.92 - 0.27 * peek) * clamp(k * 2.2 - 1.2, 0, 1); // 桌子擋住人：假髮頂和兩隻手露在桌面上
          p.setAction(k < 0.55 ? 'cower' : w < 1.5 ? 'wave' : 'hands_up');
          if (k <= 0) { g.copy(a); p.setAction('arms_crossed'); p.setExpression('forced_smile'); st.move = null; st.duck = 0; this.people.delete(p); }
        };
      }
      return;
    }
    if (!st.duck && (office || !W.moving)) { st.look = undefined; if (p.action === 'hands_up') p.setAction('arms_crossed'); this.people.delete(p); }
  }

  // ---------- 阿龍：轉過去看牆壁，當作沒看到 ----------
  #guard(st, dt) {
    const s = this.s, p = st.person, g = p.group, home = flat(g.position, GUARD_HOME) < 0.6, free = this.#free(st) && home && !this.r.guardBusy && s.police.job?.type !== 'patrol' && !this.r.stage.moving(p);
    if (!free) { st.look = undefined; st.move = null; if (!st.lvl) this.people.delete(p); return; }
    st.move ??= (q) => { if (st.yaw !== undefined && !this.r.stage.moving(p)) g.rotation.y += turn(g.rotation.y, st.yaw) * Math.min(1, q * 3.2); };
    if (st.lvl === 2 && st.d < 9) {
      st.look = true; st.yaw = Math.atan2(s.player.pos.x - g.position.x, s.player.pos.z - g.position.z);
      if (!st.step) { st.step = 1; this.#mark(st, 'hands_up'); this.#act(st, 'hands_up', 'shocked'); this.#later(0.4, () => { if (st.lvl === 2) this.#say(st, 'guardAim', { now: true }); }); }
      return;
    }
    if (this.radio) return; // 正在用對講機報案
    if (st.lvl) {
      if (!GUN[st.kindOf]) { st.look = st.t < 2; return; }
      if (st.step || st.t < 0.6) return;
      st.step = 1; st.look = false; st.yaw = 2.4; this.#mark(st, 'wall'); this.#act(st, 'idle', 'forced_smile'); // 盯著門外的車
      if (st.times < 2) this.#later(1.2, () => { if (st.lvl === 1) this.#say(st, 'guard'); });
      return;
    }
    if (st.t < 1.5) return;
    st.yaw = GUARD_YAW; st.look = true; if (p.action === st.act) { p.setAction('arms_crossed'); p.setExpression('neutral'); st.act = null; }
    if (st.t > 3.5) { g.rotation.y = GUARD_YAW; st.look = undefined; this.people.delete(p); }
  }

  // ---------- 你真的開槍了（mayhem/cleanup.js 叫） ----------
  shot() {
    this.more.shot(); for (const x of this.people.values()) if (x.kind === 'cust') x.mute = this.clock + 4.5; // 槍響那幾秒照 cleanup.js 的 #panic 演：抱頭、趴下、跑
    const s = this.s, st = this.#state({ person: s.guard, kind: 'guard', d: 9 }), P = s.police;
    if (this.shotCd > 0 || P.aware || this.r.guardBusy || this.radio || !this.#free(st) || flat(s.guard.group.position, GUARD_HOME) > 0.6) return;
    this.shotCd = 45; this.radio = true; st.seen = this.clock; st.lvl = 1; st.step = 1; this.#mark(st, 'radio');
    const g = s.guard; g.setAction('cower'); g.setExpression('shocked'); st.yaw = undefined; st.act = 'cower';
    this.#later(0.5, () => this.#say(st, 'guardShot', { now: true }));
    this.#later(4.2, () => { if (this.r.guardBusy || P.coming) return; g.setAction('phone'); s.audio.play('walkie_talkie', { at: g.group.position, volume: 1 }); });
    this.#later(4.8, () => { if (!this.r.guardBusy && !P.coming) this.#say(st, 'guardCall', { now: true, mood: 'whisper', off: () => P.coming }); }); // 排隊等到開口時警察已經出發：不用講了
    this.#later(9.6, () => { this.radio = false; if (!this.r.guardBusy && g.action === 'phone') { g.setAction('arms_crossed'); g.setExpression('neutral'); } });
  }

  // ---------- 員警：喝令 → 最後一次 → 追 ----------
  #police(dt) {
    const s = this.s, P = s.police, k = this.cop, near = P.officers[0];
    const on = !!this.key && P.present && !!near && !P.chasing && !P.holding && !P.job?.leaving && !s.sceneplay?.on && s.phase === 'shift' && P.officers.some((o) => flat(o.group.position, s.player.pos) < 15);
    const cop = (o, key, i = 0) => { const L = SEE[key], text = L[1 + (i % (L.length - 1))]; s.voice.say({ name: P.nameOf(o) ?? '員警', text, person: o, interrupt: true, tier: 'A', cut: true, mood: 'furious' }); };
    if (!k) {
      if (!on || this.up < 0.45) return;
      P.standoff = true; const gun = !!GUN[this.key] || this.key === 'knife';
      this.cop = { t: 0, step: 0, gun, name: WEAPONS[this.key].name, who: P.officers.reduce((a, b) => (flat(b.group.position, s.player.pos) < flat(a.group.position, s.player.pos) ? b : a)) };
      this.stats.police = { ...this.stats.police, order: 1 };
      for (const o of P.officers) { o.setAction('idle'); o.setAction(gun ? 'cop_order' : 'hands_hips'); o.setExpression('angry'); }
      cop(this.cop.who, gun ? 'copGun' : 'copToy', this.orders++);
      return;
    }
    if (P.chasing || !P.officers.includes(k.who)) { this.cop = null; P.standoff = false; return; }
    for (const o of P.officers) { const g = o.group; g.rotation.y += turn(g.rotation.y, Math.atan2(s.player.pos.x - g.position.x, s.player.pos.z - g.position.z)) * Math.min(1, dt * 7); o.lookAt(s.camera.position); }
    if (!on && !k.ok && P.armed) { this.cop = null; P.standoff = false; for (const o of P.officers) { o.setAction(P.stage.moving(o) ? 'walk' : 'hands_hips'); } return; } // 還拿在手上（走遠了、有人來講話）：不會說「這樣很好」
    if (!on) { // 放下了：鬆一口氣，接著做原本的事
      if (!k.ok) { k.ok = 0.001; this.stats.police.ok = 1; cop(k.who, 'copOk', this.orders - 1); for (const o of P.officers) o.setAction('hands_hips'); s.ledger.log('police_order', `員警喝令放下${k.name}，行員照辦`, { who: 'police', boss: k.gun && this.orders < 2 ? 1 : 0 }); }
      if ((k.ok += dt) > 1.8) { this.cop = null; P.standoff = false; for (const o of P.officers) { o.setAction(P.stage.moving(o) ? 'walk' : 'idle'); o.setExpression('neutral'); } }
      return;
    }
    if (k.ok) { k.ok = 0; k.step = 1; k.t = 0; cop(k.who, k.gun ? 'copLast' : 'copToyLast'); for (const o of P.officers) o.setAction(k.gun ? 'cop_last' : 'angry_point'); return; } // 又拿出來
    const [a, b] = FIRM[k.gun ? 'gun' : 'toy']; k.t += dt * (P.officers.includes(this.target) || this.#atCop() ? 1.8 : 1); // 對著員警：他沒有那麼多耐心
    if (k.step === 0 && k.t > a) { k.step = 1; k.t = 0; cop(k.who, k.gun ? 'copLast' : 'copToyLast'); for (const o of P.officers) o.setAction(k.gun ? 'cop_last' : 'angry_point'); }
    else if (k.step === 1 && k.t > b) { P.standoff = false; this.cop = null; this.stats.police.chase = 1; if (!P.pursue(k.gun ? 3 : 2, `員警喝令放下${k.name}，行員沒有放下`)) this.up = -2; }
  }
  // 準星有沒有壓在員警身上
  #atCop() { const f = this.f, e = this.s.camera.position; return this.s.police.officers.some((o) => { const g = o.group.position, d = flat(g, e); return ((g.x - e.x) * f.x + (g.z - e.z) * f.z) / d > 0.985; }); }
}
