// 一段對手戲從頭演到尾：一句一句講、等你選、你把話講出口、他聽完才接。
// 時間都跟著遊戲的 dt 走（暫停、慢動作、測試快轉都不會亂），講話一律經過 talk/director.js。
// 不管怎麼結束（演完、被打、你走開、他死了、警察來、打烊、重新開始）都走 #close()，那裡把鏡頭、聲音、按鍵全部還回去。
import * as THREE from 'three';
import { Rig } from './camera.js';
import { Choices, WAIT } from './choices.js';
import { Mix } from './sound.js';
import { cast, Kin, Guest } from './cast.js';
import { startOf } from './check.js';
import { Craft } from './stagecraft.js';
import { Acts, ACTS, way } from '../game/rage-acts.js';
import { NEW } from '../game/new-lines.js';
import { make } from './gear.js';
import { COUNTER_TOP } from '../scene/branch.js';
import { feel, nice } from '../game/mood.js';

const WALK = 0.75; // 離開原位多遠算走掉
const MOODS = { whisper: 'whisper' };
const GAIN = { whisper: 0.7, low: 0.8, normal: 1, loud: 1.2, shout: 1.5 };
const WHOLE = new Set(['lean_in', 'bow', 'film', 'phone']); // 這幾個是整個人的動作，不是手勢
// 劇本裡好寫的名字 → 動作線的招式
const BIG = new Set(ACTS); // 真的動起來的大動作（game/rage-acts.js）
const ACT = { point: 'thrust', slam: 'slap', beg: 'clasp', lean: 'cup', hips: 'akimbo', shrug: 'open', watch: 'wrist' };
const FACE = { furious: 'furious', angry: 'angry', smug: 'smug', plead: 'sad', scared: 'shocked', cheerful: 'happy', complain: 'bored', polite: 'neutral', neutral: 'neutral', whisper: 'neutral' };
const v = new THREE.Vector3();

export class ScenePlay {
  constructor(shift, kit, def, who, done) {
    this.s = shift; this.k = kit; this.def = def; this.done = done;
    this.on = false; // 正在演：業務先停、鏡頭歸我管
    this.over = false;
    this.free = false; // 被打斷：鏡頭已經還給你，只剩他把那句話講完
    this.flags = new Set(); this.path = []; this.t = 0;
    this.c = cast(shift, kit, def, who); // Customer；同事是 { person, staff, ready, done }
    this.p = this.c.person;
    this.guest = def.cast.crowd?.look ? new Guest(this) : null; // 插話的人有名有姓：真的走進大廳
    this.phase = 'pre';
  }

  get name() { return this.def.cast.npc?.shown ?? this.def.cast.npc?.name ?? /* shown：名牌先不破梗（假 ABC、車手） */ { boss: '林襄理', peipei: '珮珮姐' }[this.def.with]; }
  get keep() { return this.craft?.spot ?? null; } // 對話框也不要蓋到掉下來的東西
  get low() { return this.craft?.offer?.p ?? null; } // 捧著東西彎腰的人：對話框貼在他背上方，不擋他手上的東西
  get face() { return this.free ? null : this.craft?.offer ? this.p : this.rig?.who ?? this.p; } // 對話框不要蓋到誰的臉（talk/bubbles.js）

  // ---------- 開場 ----------
  #begin() {
    const s = this.s, P = s.player;
    this.on = true; this.t = 0;
    this.home = P.pos.clone(); this.gun = !!s.react.mayhem.weapons?.cur;
    this.c.label = this.name;
    const K = this.k.parts ?? { Rig, Mix, Choices, Craft }; // 測試只走邏輯時換成空的（tools/scene-logic.mjs）
    this.rig = new K.Rig(s, this.p); this.mix = new K.Mix(s, this.p); this.choices = new K.Choices(s, this);
    this.acts = new Acts(s); this.acts.rig = this.rig;
    this.craft = K.Craft ? new K.Craft(this) : null; // 道具、眼淚、鈔票、襄理跑出來（stagecraft.js）
    s.director.take(this);
    document.body.classList.add('in-scene');
    s.hud.goal(null); s.hud.subTimer = 0.01; P.guideT = 0; P.autoTarget = null; // 上一位客人的字幕也收掉
    this.p.setAction('idle');
    // 任何方式打到他（丟、蓋章、武器、推）最後都會呼叫 person.hit 或讓他站不穩
    const proto = Object.getPrototypeOf(this.p).hit;
    this.p.hit = (...a) => { this.struck = true; return proto.apply(this.p, a); };
    this.kin = this.def.cast.phone?.look ? new Kin(this) : null;
    this.#go(startOf(this.def, s.scenes?.flags));
    this.wait = 0.55; // 鏡頭先動，他才開口
  }

  #go(id) {
    const N = this.def.nodes[id], quiet = N.quiet && !NEW && !(N.lines ?? []).every((l) => this.s.voice?.manifest?.[`sc_${this.def.id}_${l.id}`]); // quiet：這個節點的新句子還沒錄音，先演不用新句子的版本（?new=1 或錄好了就演原本的）
    this.node = quiet ? { ...N, ...N.quiet } : N; this.at = id; this.path.push(id); this.voices?.node(id);
    if (id === 'glasses' && this.c.specs) for (let i = 1; i <= 8; i++) this.s.afterTimers.push({ t: 0.5 + i * 0.05, fn: () => this.c.specs(i / 8) }); // 被你提醒：摸到眼鏡，拉下來戴好
    this.kin?.cue(id); this.craft?.cue(this.node);
    this.i = 0; this.line = null; this.phase = 'line'; this.wait = 0.12;
    if (this.node.stage === 'pick_bill') this.#pickBill();
    const w = this.#client; if (w && this.path.length > 1) { w.person.setAction('idle'); w.person.setAction(['check_watch', 'lean_in', 'tap_counter'][this.path.length % 3]); }
  }
  // 不用講話的回報：等候區的先生自己站起來，走過去把他鞋子底下那張鈔票撿起來，放回櫃檯。旁邊的人都在看。
  // 奧客照樣在講他那兩句，鈔票放好了才接下一段（busy，最多多等 7 秒）；走你左手邊，右手邊會被電腦螢幕擋住
  #pickBill() {
    this.#speaker('crowd'); const eye = this.p.group.position, no = (c) => (c.event?.protected ? 1 : 0) + (c.event?.early ? 1 : 0); // 沒有看得到臉的先生：找坐在別處的一位，他會自己走過來
    this.fan ??= this.s.crowd.list.filter((c) => c !== this.c && c !== this.kin?.c && c.state === 'waiting' && !c.dead && !c.rage && c.voice === 'm').sort((a, b) => no(a) - no(b) || a.pos.distanceTo(eye) - b.pos.distanceTo(eye))[0] ?? null;
    const s = this.s, c = this.fan, R = s.react; if (!c || this.guest || !this.craft) return; // 沒有人站得出來：直接往下演
    const g = this.p.group.position, side = -1, at = new THREE.Vector3(g.x + side * 0.3, 0, g.z - 0.12), spot = new THREE.Vector3(g.x + side * 0.72, 0, g.z - 0.05), was = c.speed, bill = make('bill'), on = () => !this.over && this.lend === c && !c.dead, V = () => new THREE.Vector3();
    this.lend = c; this.lendSpeed = was; c.standing = true; c.speed = Math.max(was ?? 0, 2.1); this.busy = 7; bill.position.copy(at).setY(0.012); s.scene.add(bill); this.bill = bill;
    this.rig.shot('two', 'normal', c.person);
    const look = s.crowd.list.filter((o) => o !== c && o !== this.c && o.state === 'waiting' && !o.path.length && !o.dead && o.pos.distanceTo(g) < 9).slice(0, 6); for (const o of look) o.person.lookAt(c.person.getHeadPosition(V()));
    c.goTo(s.crowd.route(c.pos, spot), () => {
      if (!on()) return; c.face(Math.atan2(at.x - c.pos.x, at.z - c.pos.z)); c.person.setAction('idle'); c.person.setAction('pick_up'); this.p.lookAt(c.person.getHeadPosition(V())); this.p.setExpression('shocked'); for (const o of look) o.person.lookAt(c.person.getHeadPosition(V()));
      R.later(0.85, () => { if (!on()) return; s.audio.play('paper', { at: { x: at.x, y: 0.4, z: at.z }, volume: 0.8 }); bill.visible = false; });
      R.later(1.5, () => { if (!on()) return; c.face(0); c.person.setAction('idle'); c.person.setAction('stage_give'); });
      R.later(2.1, () => { if (!on()) return; bill.visible = true; bill.position.set(spot.x, COUNTER_TOP + 0.012, (s.crowd.counter?.d ?? -0.6) + 0.16); bill.rotation.y = 0.3; s.audio.play('paper_slide', { at: bill.position, volume: 0.9 }); s.ledger.log('angel_bill', `${this.def.cast.crowd?.name ?? '等候區的客人'}沒有講話，走過去把最後一張鈔票撿起來，放回你的櫃檯`, { who: this.def.cast.crowd?.name }); this.p.setExpression('angry'); });
      R.later(3, () => { if (!on()) return; c.person.setAction('idle'); this.busy = 0; });
    });
    R.later(9, () => { for (const o of look) if (!o.dead) o.person.lookAt(null); });
  }
  #lendBack() { const c = this.lend; if (this.bill) { this.bill.removeFromParent(); this.bill = null; } if (!c) return; this.lend = null; c.standing = false; c.speed = this.lendSpeed; if (!c.dead && !c.rage && c.state === 'waiting' && this.s.crowd.list.includes(c)) { c.person.lookAt(null); this.s.crowd.sendHome(c); } }

  // 對手是同事的時候，窗口那位客人還在等
  get #client() { const v = this.s.svc, w = v?.arrived && v.customer; return this.c.staff && w && !w.dead && !w.rage ? w : null; }
  // 同事的戲演完：客人催你一句（用錄好的），剛剛那段不算他等的時間
  #resume() {
    const s = this.s, w = this.#client, v = s.svc; if (!w || s.phase !== 'shift') return;
    const who = `A${w.number}`, soft = v.event.protected || /客氣|裝沒事|快哭|眼眶/.test(v.event.emo ?? '');
    v.patience = 1; v.warned = 0; w.person.setAction('idle');
    s.ledger.log('overheard', `${who} 在窗口等，把${this.name}那件事從頭聽到尾`, { who });
    s.react.later(0.9, () => { if (s.svc === v && !s.sceneplay?.on && !w.dead) s.voice.say({ ...(soft ? { group: 'cust_calm' } : { text: '請問還要多久？' }), speaker: w.voice, person: w.person, name: who, at: w.person.getHeadPosition(new THREE.Vector3()), interrupt: false }); });
  }

  // ---------- 誰在講 ----------
  #speaker(who) {
    const s = this.s;
    if (who === 'npc' || who === this.def.with) return { person: this.p, name: this.name, speaker: this.c.voice ?? this.p.voiceId };
    if (who === 'you') return { person: null, name: '你' };
    const N = this.def.cast[who]?.name;
    if (who === 'phone') {
      if (this.kin?.here) return { person: this.kin.c.person, name: N, speaker: this.kin.c.voice }; // 電話那頭的人已經走進來了
      return { person: null, name: N ?? '電話裡的人', phone: true, at: this.p.getHeadPosition(new THREE.Vector3()), anchor: this.handset ??= { getHeadPosition: (t) => { if (this.c.staff) t.copy(this.s.camera.position).lerp(this.p.getHeadPosition(v), 0.6).setY(1.32); else { this.p.getHandPosition(t, 1); t.y -= 0.12; } return t; } } };
    }
    if (who === 'peipei') return { person: s.coworker, name: '珮珮姐' };
    if (who === 'guard') return { person: s.guard, name: '警衛阿龍' };
    if (who === 'boss') return s.bossAway ? null : { person: s.boss, name: '林襄理' };
    if (this.def.cast[who]?.under) return { person: null, name: N, under: true, speaker: 'f', at: this.#below(new THREE.Vector3()), anchor: this.floor ??= { getHeadPosition: (t) => this.#below(t) } }; // 櫃檯下面的小朋友：看不到人，聲音和對話框從檯面底下出來
    if (this.guest) return { person: this.guest.c.dead ? null : this.guest.c.person, name: N, speaker: this.guest.c.voice };
    const eye = this.p.group.position; // 圍觀的人：離他最近、還醒著的那一位，一段戲裡都是同一個人
    const man = N ? /先生|伯|哥|弟/.test(N) : null, fits = (c) => c !== this.c && c !== this.kin?.c && !c.dead && (man == null || (c.voice === 'm') === man);
    if (this.lend && !this.lend.dead) this.fan = this.lend; else if (!s.crowd.list.includes(this.fan) || this.fan.state !== 'w2' && (this.fan.state !== 'waiting' || !this.#sees(this.fan))) this.fan = s.crowd.list.filter((c) => fits(c) && c.state === 'waiting').sort((a, b) => a.pos.distanceTo(eye) - b.pos.distanceTo(eye)).find((c) => this.#sees(c)) ?? null;
    if (this.fan) return { person: this.fan.person, name: N ?? '旁邊的客人', speaker: this.fan.voice };
    // 沒有人看得到臉：鏡頭不轉，對話框貼在畫面邊緣、寫名字、箭頭指向大廳那一邊
    const near = s.crowd.list.find((c) => fits(c) && c.state === 'waiting'), side = (near?.pos.x ?? -1) < eye.x ? -3 : 3;
    return { person: null, name: N ?? '旁邊的客人', speaker: near?.voice, aside: true, anchor: { getHeadPosition: (t) => t.set(eye.x + side, 1.5, eye.z - 4) } };
  }

  #below(t) { const g = this.p.group.position; return t.set(g.x - 0.12, 0.86, (this.s.crowd.counter?.d ?? -0.6) - 0.12); }

  // 從你站的地方看不看得到他的臉：沒被螢幕、柱子、眼前這位客人擋住，也不是背對著你
  #sees(c) {
    const from = v.set(this.home.x, 1.62, this.home.z).clone(), to = c.person.getHeadPosition(new THREE.Vector3()).sub(from), far = to.length(); to.normalize();
    const yaw = c.person.group.rotation.y, npc = this.p.getHeadPosition(new THREE.Vector3()).sub(from).normalize();
    if (-(Math.sin(yaw) * to.x + Math.cos(yaw) * to.z) < 0.35 || npc.angleTo(to) < 0.13) return false;
    const still = [], low = to.clone().multiplyScalar(far); low.y -= 0.3; // 臉和胸口都要看得到
    this.s.scene.traverseVisible((o) => { if (o.isMesh && !o.isSkinnedMesh && !o.material.transparent) still.push(o); });
    return [to, low.normalize()].every((d) => !new THREE.Raycaster(from, d, 0.1, far - 0.45).intersectObjects(still, false).length);
  }

  #say(l) {
    const w = this.#speaker(l.who); if (!w) return null;
    const vol = l.vol ?? (/^（小聲）/.test(l.text) ? 'whisper' : 'normal'), own = !this.free && this.craft?.owns(l), big = BIG.has(l.act) && w.person === this.p && !this.c.staff && !own, act = own || WHOLE.has(l.act) || (big && l.act !== 'slam') ? undefined : ACT[l.act] ?? l.act ?? (vol === 'whisper' ? 'cup' : undefined);
    const o = { ...w, key: `sc_${this.def.id}_${l.id}`, text: l.text, mood: l.mood ?? MOODS[vol] ?? 'neutral', vol, act, tier: 'A', flow: true, scene: this, gain: GAIN[vol], own: l.who === 'you', gloss: l.gloss };
    o.gone = () => this.over || this.line !== o; // 還在排隊、戲已經收了：不要再講
    // 客人把手機拿起來聽；同事那幾段響的是你桌上的電話
    if (w.phone && !this.free && !this.c.staff) this.p.setAction('phone'); else if (w.person === this.p && !this.acts.cur?.hold) this.p.setAction(WHOLE.has(l.act) ? l.act : 'idle');
    if (w.person && FACE[o.mood]) w.person.setExpression(FACE[o.mood]);
    if (typeof this.c.turn === 'function' && w.person === this.p) { /* 珮珮姐插到最前面的客人，turn 是排第幾（數字） */ // 新進行員：cam two 的話是對窗口外的客人講的，其他是對你講的
      const g = l.cam === 'two' && this.guest && !this.guest.c.dead ? this.guest.c : null;
      this.c.turn(g?.pos); if (g) o.target = g.person.getHeadPosition(new THREE.Vector3());
    }
    this.line = o; this.lineT = 0; if (w.person === this.p) this.mood = o.mood;
    if (big && !this.free) { this.acts.start(this.c, this.p, l.act, { talking: l.act === 'slam' }); if (/lie_down|charge/.test(l.act)) l = { ...l, cam: 'wide' }; }
    this.s.voice.say(o);
    if (!this.free) { this.rig.shot(l.cam, vol, w.person && w.person !== this.p ? w.person : null); if (big && l.act === 'charge') this.rig.size = 0.02; // 他在跑：視野拉開，看得到他從哪裡繞進來
      else if (big && /^(slam|sweep)$/.test(l.act)) this.craft?.see(this.p, 0.125, 0.55, 1.1); // 拍桌、掃桌面要看到桌上的東西跳起來
      this.mix.line(vol); this.craft?.line(l, o); }
    return o;
  }
  // 這句講完了沒（講完、被丟掉、或太久沒輪到）
  #done() { const o = this.line; return !o || o.state === 'dropped' || (o.state === 'said' && this.s.director.cur !== o) || this.lineT > 25; }

  // ---------- 每格 ----------
  tick(dt, raw) {
    if (this.over) { this.acts?.tick(dt); this.#ease(raw); if (this.s.sceneplay !== this) this.acts?.land(); return; }
    const s = this.s, P = s.player;
    this.t += dt; this.lineT += dt;
    const lost = this.#lost();
    if (lost) { this.#close(lost); return; }
    if (this.phase === 'pre') {
      if (this.c.staff ? this.c.ready : this.c.state === undefined || this.c.state === 'at_window' || this.c.state === 'visitor' && !this.c.path.length) { if (this.#stand(dt)) this.#begin(); }
      else if (this.t > 45) this.#close('gone');
      return;
    }
    if (!this.free) {
      const m = s.react.mayhem, gun = !!m.weapons?.cur, drew = gun && !this.gun; this.gun = gun; // 空手拔出武器會嚇到他；本來就拿著的換彈、換一把、收起來都不算
      if (this.struck || m.bodies.busy(this.p) || this.p._reel || m.catches.acts.some((q) => q.person === this.p) || this.guest?.struck || drew) return this.#break('hit');
      if (Math.hypot(P.pos.x - this.home.x, P.pos.z - this.home.z) > WALK) return this.#break('leave');
    }
    this.acts.tick(dt); this.craft?.tick(dt);
    this.#play(dt);
    if (this.over) return;
    if (this.free) { this.#ease(raw); return; }
    this.rig.tick(raw, this.phase === 'choose' && this.think > 0 ? Math.min(1, this.think / 8) : 0); // 等你開口：鏡頭 8 秒慢慢推近，之後停住
    this.mix.tick(dt);
    this.choices.tick(dt);
  }

  // 他到窗口了，你也要站在窗口正中間才開演：站歪一點就幫你挪過來（不然臉會被螢幕擋住），人在別的地方就等你回來
  #stand(dt) {
    const s = this.s, P = s.player, d = s.branch.anchors.playerSpot; if (this.c.staff || !d) return true;
    if (s.away) { if ((this.alone = (this.alone ?? 0) + dt) < 40) this.t -= dt; return false; }
    const x = d.x - P.pos.x, z = d.z - P.pos.z, far = Math.hypot(x, z), k = Math.min(1, dt * 2.4 / (far || 1));
    if (far > 0.05) { P.pos.x += x * k; P.pos.z += z * k; }
    return far < 0.15;
  }

  // 演不下去的情況
  #lost() {
    const s = this.s, c = this.c;
    if (s.phase === 'ended' || s.phase === 'audit') return 'closed';
    if (c.dead) return 'dead';
    if (s.police?.holding) return 'police';
    if (!this.p.group.parent) return 'gone';
    if (!this.free && this.on && c.state && c.state !== 'at_window' && c.state !== 'visitor') return 'gone'; // 別的事把他請走了
    return null;
  }

  // 等你開口的時候他不會呆站著：盯著你 → 敲桌子 → 看錶 → 手叉胸前 → 又敲。
  // 正在講電話、躺在地上、捧著東西的照他原本的樣子；難過的、客氣的不敲桌子，只嘆氣、探頭看你
  #waiting(dt) {
    if (this.knock > 0 && (this.knockT = (this.knockT ?? 0) - dt) <= 0) { this.knock--; this.knockT = 0.22; this.s.audio.play('o_wood_2', { at: this.p.getHeadPosition(v).setY(1.12), volume: 0.35 }); }
    const t = this.think, p = this.p, soft = /plead|sad|scared|polite|whisper|cheerful/.test(this.mood ?? '') || this.c.staff;
    const n = t < (soft ? 6 : 3) ? 0 : t < 8 ? 1 : t < 13 ? 2 : t < 19 ? 3 : 4; if (n === (this.bored ?? 0)) return;
    this.bored = n; if (!n || this.acts.cur || this.craft?.offer || !/^(idle|tap_counter|check_watch|arms_crossed|sigh|peek|lean_in|talk)$/.test(p.action)) return;
    p.setAction((soft ? ['peek', 'sigh', 'peek', 'sigh'] : ['tap_counter', 'check_watch', 'arms_crossed', 'tap_counter'])[n - 1]); if (!soft) p.setExpression('bored');
    if (!soft && (n === 1 || n === 4)) this.knock = 3; // 指節敲三下
  }

  #play(dt) {
    if ((this.wait -= dt) > 0) return;
    if (this.phase === 'you') { if (this.#done()) { this.choices.clear(); this.wait = 0.28; this.#go(this.next); this.wait = 0.4; } return; }
    const N = this.node, L = N.lines ?? [];
    if (this.phase === 'line') {
      if (this.line) {
        const o = this.line;
        // 最後一句講到剩半秒選項才出來：不要搶在台詞前面，手快的人還是可以插嘴
        if (N.choices && this.i >= L.length && !this.choices.open && this.acts.ready() && o.state === 'said' && this.lineT > (o.seconds ?? 1) - 0.5) this.choices.show(N.choices);
        if (!this.#done()) return;
        this.line = null; this.wait = o.vol === 'shout' ? 0.55 : 0.22;
        if (this.p !== o.person && !this.free) this.rig.shot(null, 'normal', null); // 轉回來看他
        return;
      }
      if (!this.free && !this.acts.ready()) return; // 他還在衝過來、爬上來
      if (this.i < L.length && (this.kin?.late(L[this.i], dt) || this.guest?.late(L[this.i], dt) || !this.free && this.craft?.late(L[this.i], dt))) return; // 他正走過來，等他站定
      if (this.i < L.length && /^…/.test(L[this.i].text) && !this.held) { this.held = true; this.wait = 0.45; return; } // 「……」先停一拍
      this.held = false;
      while (this.i < L.length) if (this.#say(L[this.i++])) return;
      if (N.choices) { if (!this.choices.open) this.choices.show(N.choices); this.phase = 'choose'; this.think = 0; this.bored = 0; this.mix.line('normal'); } else if (N.to) { if (this.busy > 0 && this.lend && !this.lend.dead) { this.busy -= dt; return; } this.#go(N.to); } else if (!this.free && !this.bye) { this.bye = true; this.wait = 0.8; } else if (!this.free && !this.proud && /^win/.test(N.end?.outcome)) { this.proud = true; this.wait = this.craft?.gloat(N.end) ?? 0; } else this.#finish(N.end); // 最後一句講完停一下再收
      return;
    }
    if (this.phase === 'choose') {
      this.think += dt; this.choices.left(WAIT - this.think); if (this.phase !== 'choose') return; /* 剛跳出來就按的那一下，現在算數 */ this.#waiting(dt);
      if (this.think >= WAIT) { this.choices.clear(); this.said = null; this.curt = false; this.path.push('…'); this.#go(N.silence); }
    }
  }

  // 選了（choices.js 呼叫）。他還在講就是插嘴：他的話斷掉、愣一下
  pick(i) {
    const N = this.node, ch = N?.choices?.[i];
    if (!ch || !this.choices.open || (this.phase !== 'choose' && this.phase !== 'line') || this.over || this.free) return false;
    const o = this.line; this.cutIn = false;
    if (o && !this.#done()) { this.cutIn = true; this.cuts = (this.cuts ?? 0) + 1; this.s.director.cutOff(o); this.p.setExpression('shocked'); }
    for (const f of ch.set ?? []) this.flags.add(f);
    this.path.push(`${this.at}#${i + 1}`);
    this.choices.chosen(i);
    if (this.bored) { this.bored = 0; if (/^(tap_counter|check_watch|arms_crossed|sigh|peek)$/.test(this.p.action)) this.p.setAction('idle'); }
    const soft = N.choices.some((x) => !/snarky|blunt/.test(x.tone ?? '')); // 有好好講的選項可以選，才算你故意的
    this.sass ||= soft && ch.tone === 'snarky'; this.curt = soft && ch.tone === 'blunt';
    this.phase = 'you'; this.next = ch.to; this.wait = 0;
    this.#say({ id: `${this.at}_c${i + 1}`, who: 'you', text: ch.say, gloss: ch.gloss, mood: ch.tone, vol: ch.vol ?? 'normal', cam: 'hold' });
    return true;
  }

  // 跳過這一句（空白鍵、畫面下面那顆）：聲音和字一起收掉，馬上接下一句。他人還在走、動作還沒做完的照樣等他
  get skippable() { const o = this.line; return this.on && !this.over && !this.free && /^(line|you)$/.test(this.phase) && o?.state === 'said' && this.s.director.cur === o; }
  skip() { if (!this.skippable || this.lineT < 0.35) return false; this.skips = (this.skips ?? 0) + 1; this.s.director.cutOff(this.line); return true; }

  // ---------- 收場 ----------
  // 被打、你走掉：鏡頭馬上還你，他把那句話講完
  #break(kind) {
    this.path.push(kind);
    if (this.line) this.s.director.cutOff(this.line);
    this.craft?.end(kind); this.#release(); this.#calm();
    this.free = true;
    const n = this.def[kind];
    this.node = { lines: n.lines ?? [], end: { outcome: kind, ...n.end } };
    this.i = 0; this.line = null; this.phase = 'line'; this.wait = 0.2;
  }

  // 窗口這位是好人。rude：這一段溫暖的是別人，他是來罵人的（angel_shield）
  get warm() { return this.def.kind === 'nice' && !this.def.cast.npc?.rude; }

  // 正向劇本的人被丟第一下是替你找理由，不是翻過櫃檯來：把剛剛記上去的那筆帳劃掉
  #calm() {
    const R = this.s.react.rage, r = this.c.rage; if (this.def.kind !== 'nice' || !R || !r) return;
    r.acts.stop(); this.c.rage = null; R.list.splice(R.list.indexOf(r), 1);
    if (this.c.state === 'visitor' && !this.home2 && !this.war && !this.c.dead) this.s.crowd.leave(this.c); // 他已經鬧到離開窗口、正在往外走（被推給 2 號再惹他一次）：不鬧了也要走完，不然會一直站在門口
  }

  #finish(end = {}) {
    const s = this.s, c = this.c, svc = s.svc, out = end.outcome ?? 'done';
    if (end.log) s.ledger.log('scene', end.log, { who: this.name, scene: this.def.id, outcome: out, paper: end.paper }); // paper：日報放哪一格（game/endings.js）
    const book = s.scenes ??= { done: {}, flags: new Set(), later: [] }; // 節奏總管看這裡：演過什麼、之後要接哪一段
    book.done[this.def.id] = out; for (const f of [...this.flags, ...end.set ?? []]) book.flags.add(f);
    if (end.later) book.later.push({ ...end.later, at: this.t, from: this.def.id, person: c });
    // 櫃檯業務看 outcome 的開頭：left_ 走人、wait_ 回去坐著重新等號（打烊了就走）、其他的留在窗口繼續辦
    // win_ 他贏了，得意地走；back_ 撂話走人、之後會回來；war_ 戲結束、馬上動手（game/rage.js 接手）
    const back = out.startsWith('wait') && s.phase === 'shift', war = out.startsWith('war') && !c.staff && !c.dead, go = back || /^(left|wait|win|back|war)/.test(out);
    this.kin?.done(go && !back);
    if (!c.dead && !s.react.mayhem.catches.acts.some((q) => q.person === this.p)) {
      const angry = /^(back|war)|angry|rage|furious/.test(out), inside = c.pos?.z > 0.68;
      if (out.startsWith('win')) this.p.setExpression('smug');
      if (out.startsWith('back') && !c.staff) s.react.rage?.promise(c, this.name);
      if (war && s.react.rage) { if (svc?.customer === c) this.k.endService({ angry, stay: true }); this.war = true; }
      else if (inside && !go && c.goTo) { this.home2 = true; if (svc) { svc.patience = 1; svc.warned = 0; } } // 衝進來過、談好了：走回窗口外面
      else if (svc?.customer === c) { if (go) { this.k.endService({ angry, stay: back }); if (back) s.crowd.requeue(c); } else { svc.patience = 1; svc.warned = 0; s.afterScene(this.def.id, end.log); } } else if (go && c.state === 'visitor') s.crowd.leave(c, { angry });
    }
    if (!c.staff) feel(s, this.p, 'scene', nice(this.def.kind, out)); // 演完是什麼心情，接下來就是什麼心情
    this.#calm();
    // 戲演完他還是好人，跟日常的好人同一套（game/daily.js）：第一次丟他，他替你找理由；第二次難過、走人。戲裡已經被你弄到過就算一次
    if (this.warm && c.event && !c.staff) { c.event = { ...c.event, kind: c.event.kind ?? 'guest' }; if (s.svc?.customer === c) s.svc.event = c.event; if (this.struck) c.wronged = Math.max(c.wronged ?? 0, 1); }
    this.#close(out); this.#resume();
    if (this.war) s.react.rage.war(c, this.name, { rude: !!(this.struck || this.sass || this.curt) }); // 打過他、嗆過他，或是直說的那句引爆他：你先惹的
    if (this.home2) { const p = this.p, A = this.acts; c.state = 'visitor'; c.goTo(way(s, c.pos, s.branch.anchors.custSpot), () => { A.wall(p); c.face(0); if (s.svc?.customer === c) c.state = 'at_window'; }); }
  }

  // 把借走的東西全部還回去。可以重複呼叫
  #release() {
    if (!this.on) return;
    this.on = false;
    document.body.classList.remove('in-scene');
    this.acts.stop(); this.choices.dispose(); this.mix.dispose(); this.rig.release();
    delete this.p.hit;
    if (!this.p._fall && !this.c.dead && !this.gone) this.p.setAction('idle'); // gone：他已經自己走掉了（stagecraft.js 的 $off）
  }

  #close(out) {
    if (this.over) return;
    this.over = true; this.outcome = out; this.voices?.done();
    if (this.line) this.s.director.cutOff(this.line);
    this.craft?.end(out); this.#release();
    this.kin?.done(true); this.guest?.done(); this.#lendBack(); this.c.done?.();
    this.s.director.give(this);
    if (this.s.sceneplay === this && !this.rig) this.s.sceneplay = null;
    if (this.p.group.parent && !this.c.dead) this.p.lookAt(null);
    this.done(out);
  }
  // 外面要它停：重新開始、回標題
  abort(why = 'gone') { this.#close(why); this.acts?.land(); this.rig?.drop(); if (this.s.sceneplay === this) this.s.sceneplay = null; }

  // 鏡頭慢慢退回原本的視野（0.35 秒），退完就沒我的事了
  #ease(raw) { if ((!this.rig || this.rig.back(raw)) && this.over && this.s.sceneplay === this) this.s.sceneplay = null; }

  // ---------- 外面問的 ----------
  // 誰可以講話（talk/director.js）：演的時候只有戲裡的人和警察；被打斷之後只管他本人不要搶話
  allows(o) { return o.scene === this || o.role === 'police' || (this.free && o.person !== this.p); }
  // 這個按鍵現在不能用（shift.js）：叫號、廣播、請洽 2 號先停；手上沒章就不能「用」他
  blocks(a) { return this.on && (a.startsWith('quick:') || (a === 'use' && this.s.hover?.id === 'customer' && !/stamp/.test(this.s.held?.kind ?? ''))); }
}
