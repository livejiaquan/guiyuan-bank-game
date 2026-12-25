// 冷場的地方補一個當下看得到的反應、廣播、一次一件事。跟 notice.js 同一包延後載入，reactions／shift／police／rage 只叫這裡的一個方法。
// 參考：POSTAL 2（同一個人惹越多次反應越大，不會重播同一段）、Hitman（打到 B，站在前面的 A 會回頭看）、
//       GTA 的路人（誇張的事旁邊一定有人轉頭看）、Left 4 Dead 的 Director（高潮當下不派別的事）。
// 台詞全部是已經錄好的，查不到錄音就只做動作。
import * as THREE from 'three';
import { SAY, MIC } from './moment-lines.js';
import { fits } from './mood.js';
let micNow = [], micWas = []; // 廣播過哪幾則：這一班、上一班（每一班都是新的物件，記在外面）

const V = (x, z) => new THREE.Vector3(x, 0, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const HUSH = 2.5; // 武器打中人之後，這麼久不要有別的事搶戲
const BUSY = 4; // 詐騙案、對手戲演完，再等幾秒才輪到奧客翻櫃檯

export class Moments {
  constructor(n) { this.n = n; this.r = n.r; this.s = n.s; this.clear(); }
  clear() { this.t = 0; this.hushT = -9; this.busyT = -9; this.shotT = -99; this.lookCd = {}; if (micNow.length) micWas = micNow; micNow = this.mics = []; this.rideT = 0; this.reports = 0; this.toured = false; this.tour = null; this.eye = null; this.shown = new Set(); this.stats = {}; }

  // ---------- 小工具 ----------
  #key(who, text, voice) { const v = this.s.voice; if (text[0] === '@') { const k = text.slice(1), kv = `${k}_${/^m/.test(voice) ? 'm' : 'f'}`; return v.manifest[k] ? k : v.manifest[kv] ? kv : null; } return v.keyForText(text, { speaker: voice, person: who }); }
  // 從一組句子挑一句這個聲音有錄、這一班沒講過的。again：都講過了就重講最久以前那句（玩家主動問的，不能沒人理）
  line(person, name, set, { voice = person?.voiceId, again = false, ...o } = {}) {
    const D = this.s.director, L = SAY[set].map((t) => { const k = this.#key(person, t, voice); return [k, t[0] === '@' ? this.s.voice.manifest[k]?.text : t]; }).filter(([k, t]) => k && t); // 錄音清單只有群組句存了文字
    let ok = L.filter(([, t]) => !D.heard.has(t)); if (!ok.length && again) ok = L;
    if (!ok.length) return false;
    const now = ok.filter(([key, text]) => fits(this.s, { person, key, text, speaker: voice, ...o })); if (now.length) ok = now; // 正在兇的人不會說「嚇我一跳」：先挑他現在講得出口的，不然會整句被擋掉、變成沒反應
    const [key, text] = ok[Math.floor(Math.random() * ok.length)];
    this.s.voice.say({ name, key, text, person, speaker: voice, interrupt: false, tier: 'A', force: true, flow: again, ...o }); return true;
  }
  #free(c) { return c.state === 'waiting' && !c.path.length && !c.informing && !c.rage && !c.dead && !this.r.mayhem.bodies?.busy?.(c.person); }
  #back(c, sec) { this.r.later(sec, () => { if (this.#free(c)) c.person.setAction(c.idleAction ?? 'idle'); }); }
  #near(pos, rad, except) { return this.s.crowd.list.filter((o) => o !== except && this.#free(o) && flat(o.pos, pos) < rad).sort((a, b) => flat(a.pos, pos) - flat(b.pos, pos)); }
  #turn(c, at) { c.face(Math.atan2(at.x - c.pos.x, at.z - c.pos.z)); }

  // ---------- 一次一件事 ----------
  hit() { this.hushT = this.t; } // 武器打中人（mayhem/cleanup.js）
  get hush() { return this.t - this.hushT < HUSH; }
  // 窗口正在辦關懷提問的案子、或在演對手戲：奧客先在外面瞪，巡簽先等
  get stage() { const s = this.s, v = s.svc; return !!(s.sceneplay && !s.sceneplay.over) || (!!v?.arrived && v.event?.cat === '關懷提問與阻詐' && !v.customer.rage); }
  get wait() { return this.hush || this.t - this.busyT < BUSY; }

  tick(dt) {
    this.t += dt; if (this.stage) this.busyT = this.t;
    if ((this.scanT = (this.scanT ?? 0) - dt) <= 0) { this.scanT = 0.25; this.#watchRide(); this.#mustSee(); }
    this.#tour(dt); if (this.eye) this.#eye(dt);
  }

  // ---------- 演在你背後的好戲：鏡頭帶過去看一眼 ----------
  // who：人或座標。你在走路、在轉視角、在演對手戲、有人在打你就不搶；看 sec 秒，再轉回你原本看的方向
  show(who, sec = 2) {
    const s = this.s, P = s.player; if (s.eyes?.show) return s.eyes.show(who, sec);
    if (this.eye || !P.enabled || P.moving || P.turnT < 2.5 || s.sceneplay?.on || s.bail?.ui || s.police.chasing || s.react.rage?.hot || document.body.classList.contains('greeting') || (s.svc && !s.svc.arrived)) return false; // 叫到的人正走過來：不要這時候把鏡頭帶走，不然招呼的選項跳出來了、人在畫面外
    if (P.guideT > 0 && P.guideT < 5) { P.guideT = 0; s.lastGoalKey = null; } P.gaze?.(sec + 2.5); // 被我打斷的「看下一步」：看完再補，不然要點的東西會留在畫面外
    // 正在自動走去哪裡：gaze 會記著，看完繼續走
    this.eye = { who, sec, t: 0, life: 0, yaw0: P.yaw, pitch0: P.pitch, yaw: P.yaw, pitch: P.pitch, back: false }; this.stats.show = (this.stats.show ?? 0) + 1; return true;
  }
  #eye(dt) {
    const e = this.eye, s = this.s, P = s.player, cam = s.camera.position;
    if (Math.abs(P.yaw - e.yaw) > 0.004 || Math.abs(P.pitch - e.pitch) > 0.004 || P.moving || !P.enabled || (e.life += dt) > e.sec + 5) { this.eye = null; return; } // 玩家自己轉了：放手
    const v = e.back ? null : e.who.getHeadPosition ? e.who.getHeadPosition(this.v ??= new THREE.Vector3()) : e.who, far = v && Math.hypot(v.x - cam.x, v.z - cam.z);
    const wy = v ? Math.atan2(-(v.x - cam.x), -(v.z - cam.z)) : e.yaw0, wp = v ? THREE.MathUtils.clamp(Math.atan2(v.y - 0.15 - cam.y, Math.max(0.3, far)), -0.9, 0.6) : e.pitch0;
    let dy = wy - P.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const dp = wp - P.pitch, cap = 3 * dt, k = Math.min(1, dt * 7);
    P.yaw += THREE.MathUtils.clamp(dy * k, -cap, cap); P.pitch += THREE.MathUtils.clamp(dp * k, -cap, cap); e.yaw = P.yaw; e.pitch = P.pitch;
    if (Math.abs(dy) > 0.12) return;
    if (e.back) { if (Math.abs(dy) < 0.02) this.eye = null; } else if ((e.t += dt) > e.sec) e.back = true;
  }
  #once(key, who, sec) { if (this.shown.has(key)) return; if (this.show(who, sec)) this.shown.add(key); }
  #mustSee() {
    const s = this.s, k = s.absurd?.find?.('clock');
    if (k && !k.over && k.state === 'pull') this.#once('clock', s.boss, 2.4); // 襄理拿掃把撥鐘，在你背後
    if (s.phase === 'closing' || s.gateAnim || s.phase === 'shift') { const c = s.crowd.list.find((x) => x.flattened && !this.shown.has(x)); if (c) { this.shown.add(c); this.show(c.pos.clone().setY(0.4), 2); } } // 鐵捲門壓到人
  }

  // ---------- 連續丟同一個人：一次比一次大 ----------
  // 力道的倍率（mayhem.js 算怎麼倒之前問）
  force(c) { const n = c.hits ?? 0; return n < 1 ? 1 : Math.min(2.6, 1 + n * 0.32); }
  pelt(c) {
    const n = c.hits, s = this.s, r = this.r, p = c.person, name = r.nameOf(c); if (n < 2 || r.isFragileCust(c)) return;
    this.stats.pelt = Math.max(this.stats.pelt ?? 0, n);
    if (n === 2) { // 旁邊的人全部轉頭
      for (const o of this.#near(c.pos, 4)) { this.#turn(o, c.pos); o.person.setExpression('shocked'); o.person.setAction('peek'); this.#back(o, 3); }
    } else if (n === 3) { // 旁邊的人站起來讓開，留他一個在中間；手上的東西掉一地
      r.mayhem.bodies?.fumble?.(p, V(0, -0.3));
      for (const o of this.#near(c.pos, 2.4).slice(0, 3)) this.#aside(o, c.pos);
      this.#witness(c, 'dodge');
    } else if (n === 4) { // 全大廳看過來，有人開始錄
      s.audio.play('crowd_gasp'); let film = 0;
      for (const o of this.#near(c.pos, 14)) { this.#turn(o, film < 2 ? s.player.pos : c.pos); o.person.setExpression('shocked'); o.person.setAction(film++ < 2 ? 'film' : 'hands_up'); this.#back(o, 5); }
      this.#coworker('enough');
    } else if (n % 2) { s.guard.lookAt(c.pos); this.#witness(c, 'scared'); } else this.#coworker('pelt');
    const say = n === 2 ? 'hit2' : n === 3 ? 'hit3' : 'hit4';
    r.later(0.45, () => { if (!c.dead && s.crowd.list.includes(c)) this.line(p, name, say, { voice: `${/^m/.test(c.voice) ? 'm' : 'f'}_mad`, hit: true, cut: true, mood: 'furious' }) || r.rage?.shout?.(c); });
  }
  #aside(o, from) {
    const s = this.s, d = flat(o.pos, from) || 1, to = V(THREE.MathUtils.clamp(o.pos.x + (o.pos.x - from.x) / d * 1.7, -8.2, 8.2), THREE.MathUtils.clamp(o.pos.z + (o.pos.z - from.z) / d * 1.2 - 0.5, -13, -1.6));
    o.person.setExpression('shocked');
    o.goTo(s.crowd.route(o.pos, to), () => { this.#turn(o, from); o.person.setAction('hands_up'); this.r.later(4, () => { if (this.#free(o)) s.crowd.sendHome(o); }); }, { run: true });
  }
  #witness(c, set) { const o = this.#near(c.pos, 8, c).find((x) => !this.r.isFragileCust(x)); if (o) this.r.later(1.9, () => { if (this.#free(o)) this.line(o.person, this.r.nameOf(o), set, { voice: o.voice, tier: 'B', mood: 'scared' }); }); }
  #coworker(set) { const s = this.s, w = s.coworker; if (!s.peipei.present || s.sceneplay?.on) return; w.lookAt(s.camera.position); s.peipei.flinch = Math.max(s.peipei.flinch ?? 0, 0.6); this.r.later(1.6, () => this.line(w, '珮珮姐', set, { tier: 'B', mood: 'complain' })); }

  // ---------- 丟歪砸到後面的人：前面這位回頭看，後面那位站起來指你 ----------
  stray(c) {
    const s = this.s, svc = s.svc, r = this.r, front = svc?.arrived ? svc.customer : null;
    if (!front || front === c || c.pos.z > -1.6 || front.rage || s.sceneplay?.on) return;
    this.stats.stray = (this.stats.stray ?? 0) + 1;
    const f = front.person; f.setExpression('shocked'); f.setAction('cower'); f.nudge?.('head', -3, 0, 0);
    r.later(0.55, () => { if (s.svc !== svc || s.sceneplay?.on) return; this.#turn(front, c.pos); f.setAction('peek'); });
    r.later(1.9, () => { if (s.svc !== svc || s.sceneplay?.on) return; front.face(0); f.setAction(r.isFragileCust(front) ? 'idle' : 'point_down'); this.line(f, r.nameOf(front), r.isFragileCust(front) ? 'straySoft' : 'stray', { voice: front.voice, cut: true, mood: 'scared' }); });
    r.later(4.4, () => { if (s.svc === svc && ['point_down', 'peek'].includes(f.action)) f.setAction('idle'); });
    if (this.#free(c) && !r.isFragileCust(c)) r.later(1.2, () => { if (!this.#free(c)) return; this.#turn(c, s.player.pos); c.person.setAction('angry_point'); this.#back(c, 3.6); });
  }

  // ---------- 誇張的事要有人看 ----------
  // 開槍（mayhem/cleanup.js 的 shot）：珮珮姐、襄理、窗口這位
  shot() {
    const s = this.s; this.shotT = this.t; if (s.sceneplay?.on || s.police.chasing) return;
    const ride = s.absurd?.rocket?.riding, near = (p) => flat(p.group.position, s.player.pos);
    if (ride && s.peipei.present && near(s.coworker) < 6) return this.#ooh('shotRide');
    if (!s.bossAway && s.bossState === 'office' && (this.lookCd.boss ?? 0) < this.t && near(s.boss) < 9) { this.lookCd.boss = this.t + 25; this.r.later(1.5, () => this.line(s.boss, '林襄理', ride ? 'bossRide' : 'bossShot', { cut: true, mood: 'scared' })); this.stats.bossShot = 1; }
  }
  #watchRide() {
    const s = this.s, k = s.absurd?.rocket; if (!k?.riding || s.phase !== 'shift' || s.sceneplay?.on) { this.rideT = 0; return; }
    const sp = k.vel.length(); if (sp < 1.4) return;
    this.rideT += 0.25; this.toured = true;
    for (const [key, p, name, on] of [['coworker', s.coworker, '珮珮姐', s.peipei.present && !s.peipei.busy], ['bossRide', s.boss, '林襄理', !s.bossAway && ['office', 'patrol_wait', 'patrol'].includes(s.bossState)]]) {
      if (!on || flat(p.group.position, k.pos) > 5.5 || (this.lookCd[key] ?? 0) > this.t) continue;
      this.lookCd[key] = this.t + 22; this.stats[key] = 1; p.lookAt(k.pos); p.setExpression(key === 'coworker' ? 'smug' : 'shocked');
      if (key === 'coworker') { s.peipei.hold = Math.max(s.peipei.hold ?? 0, 3); p.setAction(sp > 4 ? 'cheer' : 'clap'); this.r.later(3, () => { if (/cheer|clap/.test(p.action)) p.setAction('phone'); }); this.line(p, name, sp > 4 ? 'rideFast' : 'rideSlow', { mood: 'smug' }); }
      else this.line(p, name, 'bossRide', { cut: true, mood: 'complain' });
      this.r.later(4, () => p.lookAt(null)); return;
    }
    if ((this.lookCd.lobby ?? 0) < this.t && k.pos.z < -1) { // 滑到大廳：坐著的人整排轉頭跟著看
      const L = this.#near(k.pos, 6); if (!L.length) return; this.lookCd.lobby = this.t + 7; this.stats.lobbyRide = 1;
      L.forEach((o, i) => { this.#turn(o, k.pos); o.person.lookAt(k.pos); o.person.setExpression(i % 2 ? 'happy' : 'shocked'); o.person.setAction(['peek', 'clap', 'film', 'hands_up'][i % 4]); this.#back(o, 3.2); this.r.later(3.2, () => o.person.lookAt(null)); });
    }
  }
  #ooh(set) { const w = this.s.coworker; this.lookCd.coworker = this.t + 12; this.stats.ooh = 1; w.lookAt(this.s.camera.position); w.setExpression('shocked'); w.setAction('hands_up'); this.s.peipei.hold = Math.max(this.s.peipei.hold ?? 0, 3); this.r.later(1.2, () => this.line(w, '珮珮姐', set, { cut: true })); this.r.later(3.4, () => { if (w.action === 'hands_up') { w.setAction('phone'); w.lookAt(null); } }); }

  // ---------- 跟襄理報告：看今天出了什麼事，他一定回你一句 ----------
  report() {
    const s = this.s, b = s.boss, L = s.ledger, W = s.react.mayhem.weapons, dead = W?.after.visible() ?? 0;
    const set = W?.cur ? 'repArmed' : s.police.present ? 'repCop' : dead || this.t - this.shotT < 60 ? 'repShot' : L.count('throw_hit') + L.count('hurt') >= 2 ? 'repThrow' : s.s.perf < 3 && this.reports % 2 === 0 ? 'repPerf' : 'repIdle';
    const act = { repArmed: ['hands_up', 'shocked'], repCop: ['bow', 'forced_smile'], repShot: ['cower', 'shocked'], repThrow: ['scold', 'angry'], repPerf: ['point_down', 'bored'], repIdle: ['shrug', 'bored'] }[set], was = b.action;
    this.reports++; b.lookAt(s.camera.position); b.setAction(act[0]); b.setExpression(act[1]); this.stats.report = set;
    this.r.later(3.4, () => { if (b.action === act[0]) { b.setAction(was === act[0] ? 'arms_crossed' : was); b.lookAt(null); } });
    return this.line(b, '林襄理', set, { again: true, cut: true, mood: set === 'repArmed' || set === 'repShot' ? 'scared' : undefined });
  }

  // ---------- 抓到偽鈔 ----------
  fake(svc) {
    const s = this.s, c = svc?.customer, r = this.r; if (!c || s.svc !== svc) return;
    const p = c.person, soft = r.isFragileCust(c); this.stats.fake = 1;
    p.setExpression('shocked'); p.setAction(soft ? 'beg' : 'stunned'); p.nudge?.('torso', -2.4, 0, 0);
    r.later(0.8, () => { if (s.svc !== svc) return; p.setAction(soft ? 'beg' : 'lean_in'); this.line(p, r.nameOf(c), soft ? 'fakeSoft' : 'fake', { voice: c.voice, cut: true, mood: soft ? 'sad' : 'scared' }); });
    r.later(3.2, () => { if (s.svc === svc && ['beg', 'lean_in'].includes(p.action)) { p.setAction('rummage'); p.setExpression('sad'); } }); // 翻自己的皮夾，看還有沒有
    r.later(6, () => { if (s.svc === svc && p.action === 'rummage') p.setAction('idle'); });
    for (const o of this.#near(c.pos, 7).slice(0, 3)) r.later(0.9, () => { if (this.#free(o)) { o.person.setAction('peek'); this.#back(o, 3); } });
    if (s.peipei.present) s.coworker.lookAt(c.pos);
  }

  // ---------- 保釋回來（bail.js） ----------
  back() {
    const s = this.s, L = this.#near(s.player.pos, 13).slice(0, 7); this.stats.back = L.length;
    L.forEach((o, i) => { this.#turn(o, s.player.pos); o.person.lookAt(s.camera.position); o.person.setExpression(i % 3 ? 'shocked' : 'smug'); o.person.setAction(['whisper', 'peek', 'film', 'arms_crossed'][i % 4]); this.#back(o, 6 + i * 0.6); this.r.later(7 + i * 0.6, () => o.person.lookAt(null)); });
    const o = L.find((x) => !this.r.isFragileCust(x)); if (o) this.r.later(1.4, () => { if (this.#free(o)) this.line(o.person, this.r.nameOf(o), 'back', { voice: o.voice, mood: 'smug' }); });
    if (s.peipei.present) this.r.later(4.6, () => this.line(s.coworker, '珮珮姐', 'backPeipei', { tier: 'B', mood: 'whisper' }));
  }

  // ---------- 廣播：按下去馬上有內容，看現在的狀況挑，用過的排到最後 ----------
  // 回傳挑到的那一筆 { id, who }；沒有就回 null（照舊的流程）
  mic(svc) {
    const s = this.s, D = s.director, c = svc?.arrived ? svc.customer : null, soft = c && this.r.isFragileCust(c), waiting = s.crowd.waiting.length;
    const has = { soft: !!soft, roast: !!c && !soft, bully: !!c && !soft && !!svc.acct?.brokeBully, noid: svc?.flaw === 'supermarket', male: /^m/.test(c?.voice ?? ''), queue: waiting >= 2, peipei: s.peipei.present, any: true };
    const list = MIC.filter((m) => m.when.every((w) => has[w])).map((m) => ({ ...m, last: this.mics.lastIndexOf(m.id) }));
    if (!list.length) return null;
    // 上兩次用過的不挑；其他的越貼近狀況越優先，最近用過的扣分
    const n = this.mics.length, score = (m) => m.fit - (m.last < 0 ? 0 : Math.max(0, 8 - 2 * (n - m.last))) - (m.fit < 8 && micWas[n] === m.id ? 20 : 0) + Math.random() * 3; // 上一班這個時候廣播過的，這次換一個
    const fresh = list.filter((m) => m.last < 0 || n - m.last > 2), m = (fresh.length ? fresh : list).sort((x, y) => score(y) - score(x))[0];
    let text = m.text; if (m.id === 'bully') text = `全行廣播：3號櫃檯這位帳戶餘額 ${svc.acct.rawBal.replace('NT$ ', '')} 元的貴賓，說他跟總經理很熟要求免手續費十五元，請總經理下樓認親～`;
    const key = s.voice.keyForText(text, { speaker: m.voice ?? 'announcer' }); if (!key) return null;
    this.mics.push(m.id); s.voice.prefetch?.([key]);
    if (D.cur && !D.hold) D.cutOff(D.cur); // 廣播就是會蓋過別人
    this.r.later(0.35, () => s.voice.say({ name: '3 號櫃檯廣播', key, text, speaker: m.voice ?? 'announcer', tier: 'A', flow: true, cut: true, force: true }));
    return m;
  }

  // ---------- 辦公椅自己會被看到 ----------
  // 開班一陣子、沒事的時候：珮珮姐去後面坐上那張椅子，從你背後滑過來，停在你旁邊就走回去。玩家自己坐過就不演
  #tour(dt) {
    const s = this.s, k = s.absurd?.rocket, pp = s.peipei, w = s.coworker;
    if (!k || this.toured && !this.tour) return;
    if (!this.tour && ['等一下，我計時。', '還可以，襄理上次比你快。'].some((x) => s.director.stale(x))) { this.toured = true; return; } // 上一班才帶你參觀過
    const q = this.tour;
    if (!q) {
      if (s.phase !== 'shift' || this.t < 45 || k.riding || k.ext === 'held' || s.pace?.on || s.pace?.near || s.sceneplay?.on || s.police.job || s.police.chasing || s.react.rage?.busy || this.n.key || s.player.pos.z < 0.7 || s.bossState !== 'office' || flat(k.pos, V(5.3, 2.6)) > 0.8) return;
      if ((this.tourCd = (this.tourCd ?? 0) - dt) > 0) return; this.tourCd = 3;
      if (pp.borrow([V(3.4, 2.35), V(k.pos.x - 0.55, k.pos.z)], Math.PI / 2, () => { if (this.tour) this.tour.on = true; })) { this.toured = true; this.tour = { t: 0, on: false, w0: k.pos.clone() }; }
      return;
    }
    if ((q.life = (q.life ?? 0) + dt) > 30 || k.riding || s.phase !== 'shift' || (s.police.chasing && !q.done)) return this.#tourEnd(); // 你搶走椅子、出大事：她就不玩了
    if (!q.on || q.done) return;
    if (!q.sat) { q.sat = true; q.t = 0; this.stats.tour = 1; w.sitHeight = 0.47; w.setAction('sit_scroll'); w.setExpression('happy'); s.audio.play('chair_creak', { at: k.pos, volume: 0.8 }); q.stop = V(1.75, 2.0); q.v = 0; }
    q.t += dt;
    const d = flat(k.pos, q.stop); q.v = Math.min(2.6, q.v + dt * 2.2, 0.25 + d * 1.1); // 蹬一下，越滑越慢
    if (d > 0.08 && q.t < 9) {
      const ux = (q.stop.x - k.pos.x) / d, uz = (q.stop.z - k.pos.z) / d, kx = Math.min(d, q.v * dt);
      k.pos.x += ux * kx; k.pos.z += uz * kx; k.yaw = Math.atan2(ux, uz) + Math.PI + Math.sin(q.t * 2.2) * 0.5; // 一邊滑一邊轉
      k.chair.position.copy(k.pos); k.chair.rotation.y = k.yaw; w.group.position.set(k.pos.x, 0, k.pos.z); w.group.rotation.y = s.peipei.mv.yaw = k.yaw + Math.PI;
      if ((q.roll = (q.roll ?? 0) - dt) <= 0) { q.roll = 0.5; s.audio.play('chair_roll', { at: k.pos, volume: 1, rate: 0.9 + q.v * 0.2 }); }
      if (q.t > 1 && !q.said) { q.said = true; w.setAction('sit_phone'); this.line(w, '珮珮姐', 'tour', { tier: 'B', mood: 'happy' }); }
      return;
    }
    q.done = true; this.r.later(1.1, () => this.#tourEnd());
  }
  #tourEnd() {
    const q = this.tour; if (!q) return; this.tour = null; const s = this.s, w = s.coworker, k = s.absurd?.rocket;
    w.sitHeight = 0; if (k && q.sat) w.group.position.set(k.pos.x - 0.6, 0, k.pos.z); w.setAction('idle'); s.peipei.giveBack([V(-1.2, 2.0)]);
  }
}
