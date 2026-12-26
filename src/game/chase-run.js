// 被追的時候你能做的事：翻過櫃檯、坐進大廳裝客人、讓撲過來的員警撲空、被倒下的紅龍絆倒、從門口跑掉。每一格由 chase.js 叫。
// 做法參考：GTA（員警一開始追不太上，越追越快；看不到你一陣子就收隊）、Hitman（混在人群裡，盯著人看或一直轉頭才會被懷疑）、
//           Payday 2（舉手才算投降，跑就是跑）。畫面上沒有量表：員警停下來、轉過來、彎腰看你，就是他在懷疑了。
import * as THREE from 'three';
import { act, faceTo } from './stage.js';
import { textTexture } from '../scene/textures.js';

const FRONT = 0.2, BACK = 0.2; // 衝到大門、推開後門，外面剛好沒有人的機會。整體大約一成跑得掉（tools/chase-test.mjs 量）
const CLIMB = 0.72, TIRED = 0.16; // 你翻過櫃檯幾秒；同一次追捕每多翻一次慢多少（腿軟）
const DIVE = { near: 1.05, far: 1.95, wind: 0.16, fly: 0.46, speed: 7.3, hit: 0.72, cd: 6 }; // 飛撲：離多近會撲、撲多久、多快、碰到算抓到、隔多久再撲
const SEAT = { near: 3.3, stare: 0.8, fidget: 0.55, look: 0.13, down: 0.015, cool: 0.14, stop: 0.38 }; // 坐著裝客人：每秒加多少懷疑（盯著他看、一直轉頭、只是坐著、低頭看雜誌），多少會停下來看你
const AWAY_MIN = 8; // 跑掉之後過幾分鐘才溜回來
const KEY = 'guiyuan.wanted'; // 上一班跑掉過：這一班牆上會有協尋單，員警看到你會認得
export const PATROL_LOBBY = [[-4.2, -4.6], [4.4, -6.7], [0.1, -8.1], [-4.2, -8.4]]; // 找人的時候大廳裡多走的幾個點：椅子前面

const clamp = THREE.MathUtils.clamp, smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const back = (z) => z > 0.35;
const v = new THREE.Vector3();

export class Getaway {
  constructor(chase) { this.c = chase; this.s = chase.s; try { this.wanted = JSON.parse(localStorage.getItem(KEY)); localStorage.removeItem(KEY); } catch { this.wanted = null; } this.reset(); if (this.wanted) this.#poster(); }
  get P() { return this.c.P; }
  reset() { this.climb = null; this.hops = 0; this.hopped = false; this.vaults = 0; this.press = 0; this.tried = {}; this.out = null; this.susp = 0; this.posts = 0; this.misses = 0; this.#mag(false); this.veil?.remove(); this.veil = null; }
  begin() { this.vaults = 0; this.press = 0; if (this.climb) this.P.pos.z = this.climb.z1; this.climb = null; this.tried = {}; this.posts = 0; this.misses = 0; this.t0 = this.c.clock; }
  dispose() { this.#mag(false); this.mag?.removeFromParent(); this.veil?.remove(); this.sheet?.removeFromParent(); }

  // ---------- 翻櫃檯 ----------
  // 正在被追、一直往櫃檯跑：撐一下就翻過去，桌上的東西會被掃掉幾樣。員警也會翻，但他落地要多半步
  vault(dt) {
    const c = this.c, P = this.P, k = this.climb;
    if (!k) {
      const z = P.pos.z, up = z < 0 && z > -1.2 && P.wz > 1.4, down = z > 0 && z < 1.12 && P.wz < -1.4;
      const ok = (up || down) && Math.abs(P.wz) > Math.abs(P.wx) * 0.6 && P.pos.x > -8 && P.pos.x < 7.7 && !(P.stunT > 0);
      this.press = ok ? this.press + dt : 0;
      if (this.press < 0.13) return false;
      this.press = 0; this.vaults++;
      this.climb = { t: 0, x: P.pos.x, z0: z, z1: up ? 0.98 : -0.98, dur: CLIMB + TIRED * Math.min(4, this.vaults - 1) };
      c.log.push('vault'); this.s.audio.play('cloth_rustle', { volume: 1 }); this.s.audio.play('o_wood_1', { at: { x: P.pos.x, y: 1, z: 0 }, volume: 0.9 });
      this.s.react.mayhem?.breakables?.sweep({ x0: P.pos.x - 0.55, x1: P.pos.x + 0.55, z0: -0.6, z1: 0.65 }, v.set(0, 0, up ? 1 : -1), 3.2, 3);
      if (this.vaults === 1) this.s.ledger.log('police_vault', '你從櫃檯上面翻過去');
      return true;
    }
    k.t += dt; const u = Math.min(1, k.t / k.dur), e = smooth(u), hop = Math.sin(Math.PI * Math.min(1, u * 1.08)) ** 0.7, calm = P.calm?.() ? 0.3 : 1, cam = this.s.camera;
    P.pos.x = k.x; P.pos.z = k.z0 + (k.z1 - k.z0) * e; P.guideT = 0;
    cam.position.set(P.pos.x, 1.62 - 0.12 * Math.sin(u * Math.PI) + 0.34 * (hop || 0), P.pos.z); cam.rotation.z += Math.sin(u * Math.PI) * 0.16 * calm;
    P.handL.position.y += 0.1 * hop; P.handR.position.y += 0.1 * hop;
    if (u >= 1) { this.climb = null; this.s.audio.play('footstep', { at: { x: k.x, y: 0, z: k.z1 }, volume: 1 }); P.shake(0.12, 0.03); }
    return true;
  }

  // ---------- 飛撲 ----------
  // 追到剩兩步就整個人撲過來，方向在起跳那一刻就定了：直直跑會被撲到，剛好轉彎他就撲在地上。回 true＝這一格他在撲
  dive(u, dt) {
    const c = this.c, P = this.P; let q = u.leap;
    if (!q) {
      u.leapCd = (u.leapCd ?? 1.5) - dt; const d = flat(u.g, P.pos);
      if (u.leapCd > 0 || c.T < 2.5 || u.climb || this.climb || c.hands || !P.moving || P.shotDown || back(u.g.z) !== back(P.pos.z) || d < DIVE.near || d > DIVE.far || Math.abs(u.g.x) > 8) return false;
      if (Math.abs(wrap(Math.atan2(P.pos.x - u.g.x, P.pos.z - u.g.z) - u.p.group.rotation.y)) > 0.6) return false;
      q = u.leap = { t: 0, yaw: Math.atan2(P.pos.x + P.wx * 0.22 - u.g.x, P.pos.z + P.wz * 0.22 - u.g.z) }; u.leapCd = DIVE.cd + this.misses * 2; u.p.group.rotation.y = q.yaw;
      act(u.p, 'catch_reach', 'run'); u.p.setExpression('furious'); this.s.audio.play('grunt_m_1', { at: { x: u.g.x, y: 1.2, z: u.g.z }, volume: 0.9 });
      return true;
    }
    q.t += dt; if (q.t < DIVE.wind) return true;
    const st = DIVE.speed * dt; u.g.x += Math.sin(q.yaw) * st; u.g.z += Math.cos(q.yaw) * st; c.shove(u.g);
    if (flat(u.g, P.pos) < DIVE.hit) { u.leap = null; c.touched(u); return true; }
    if (q.t < DIVE.wind + DIVE.fly) return true;
    u.leap = null; this.misses++; c.log.push('miss'); c.trip(u, 'flat', q.yaw, 0.7);
    if (this.misses === 1) this.s.ledger.log('police_miss', '員警飛撲過來，撲在地上，你剛好轉彎');
    return true;
  }

  // ---------- 倒在地上的紅龍 ----------
  // 用跑的踩到倒下的柱子：絆一跤。每根柱子每位員警只絆一次
  stumble(u) {
    const L = this.s.react.mayhem?.breakables?.posts; if (!L || u.v < 2.1 || u.climb || back(u.g.z) || u.st === 'rush') return false;
    for (const s of L) {
      if (s.state !== 'down' && s.state !== 'falling') continue;
      const seen = u.tripped ??= new Set(); if (seen.has(s)) continue;
      const ex = s.dir.x * s.h, ez = s.dir.z * s.h, k = clamp(((u.g.x - s.home.x) * ex + (u.g.z - s.home.z) * ez) / (ex * ex + ez * ez || 1), 0, 1);
      if (Math.hypot(u.g.x - s.home.x - ex * k, u.g.z - s.home.z - ez * k) > 0.3) continue;
      for (const o of L) if (flat(o.home, s.home) < 3) seen.add(o); // 同一排只絆一次
      this.posts++; this.c.log.push('trip:post'); this.s.audio.play('s_metal_1', { at: s.home, volume: 0.8 }); this.c.trip(u, 'trip', u.p.group.rotation.y, 0.9);
      if (this.posts === 1) this.s.ledger.log('police_trip', '員警被倒在地上的紅龍絆倒');
      return true;
    }
    return false;
  }

  // ---------- 坐進大廳裝客人 ----------
  seats() { return this.s.branch.anchors.seats; }
  spot(i) {
    const q = this.seats()[i]; if (!q || q.taken) return null; const at = this.s.crowd.sitSpot(q);
    return { at: [q.pos.x, q.pos.z], eye: [at?.x ?? q.pos.x, 1.17, at?.z ?? q.pos.z], yaw: q.face + Math.PI, label: '坐下來裝客人', seat: q };
  }
  sit(h) { h.seat.taken = this.me ??= { you: true }; this.susp = 0; this.eyeing = null; this.snitch = 0; this.#mag(true); this.P.pitch = -0.12; this.yaw1 = h.yaw; }
  stand(h) { if (h.seat.taken === this.me) h.seat.taken = null; this.#mag(false); this.eyeing = null; }
  // 每格：他走近、你盯著他看或一直轉頭，懷疑就變多；低頭看雜誌幾乎沒事。回 'found' 就是被認出來
  blend(dt) {
    const c = this.c, h = c.hidden, P = this.P, cam = this.s.camera; if (!h?.seat) return null;
    const turn = Math.abs(wrap(P.yaw - this.yaw1)) / Math.max(dt, 1e-3); this.yaw1 = P.yaw; this.turning = (this.turning ?? 0) + (Math.min(turn, 6) - (this.turning ?? 0)) * Math.min(1, dt * 5);
    let near = null, nd = SEAT.near;
    for (const u of c.units) { if (u.st !== 'search') continue; const d = flat(u.g, { x: h.at[0], z: h.at[1] }); if (d < nd) { nd = d; near = u; } }
    if (this.mag) { const m = this.mag; m.position.y = THREE.MathUtils.damp(m.position.y, -0.2, 8, dt); m.rotation.z = this.flip ? THREE.MathUtils.damp(m.rotation.z, 0, 9, dt) : Math.PI; }
    if (this.flip) return (this.flip -= dt) <= 0 ? 'found' : null; // 他伸手幫你把雜誌轉正，你就知道了
    // 旁邊坐著今天被你丟過的人：等一下會指你
    const pal = this.s.crowd.list.find((o) => o.state === 'waiting' && !o.dead && o.hits && !this.s.react.isFragileCust(o) && flat(o.pos, { x: h.at[0], z: h.at[1] }) < 1.4);
    if (pal && near && (this.snitch += dt) > 2.2 && !c.told) { c.told = true; act(pal.person, 'angry_point', 'sit'); pal.person.setExpression('smug'); c.log.push('snitch'); this.s.ledger.log('police_snitch', `${this.s.react.nameOf(pal)}被你丟過，跟員警指了指你坐的位子`); near.goal = null; }
    if (!near) { this.susp = Math.max(0, this.susp - SEAT.cool * dt); this.eyeing = null; return null; }
    near.p.getHeadPosition(v); const stare = cam.getWorldDirection(new THREE.Vector3()).angleTo(v.sub(cam.position)) < 0.24, low = P.pitch < -0.3;
    this.susp += dt * (low && this.turning < 1 ? SEAT.down : stare ? SEAT.stare : this.turning > 1 ? SEAT.fidget : SEAT.look) * (c.told ? 2.5 : 1);
    const once = nd < 2.7 && !near.looked && !(near.eye > 0); if (once) near.looked = true; // 每位經過都會停下來看你一次：這時候低著頭就沒事
    if (once || (this.susp > SEAT.stop && this.eyeing !== near)) { // 停下來、轉過來、彎腰看你
      this.eyeing = near; near.eye = 2.4; near.p.setExpression('nervous'); act(near.p, 'peek', 'idle'); c.log.push('eyeing');
      if (!this.warned) { this.warned = true; this.s.hud.toast(P.isTouch ? '他在看你。視線往下滑，看雜誌' : '他在看你。低頭看雜誌，不要盯著他'); }
    }
    if (this.susp < 1) return null;
    this.flip = 0.9; near.eye = 3; faceTo(near.p, P.pos); act(near.p, 'offer', 'idle'); near.p.setExpression('smug');
    return null;
  }
  #mag(on) {
    this.flip = 0; if (!on) { if (this.mag) this.mag.visible = false; return; }
    if (!this.mag) {
      const t = textTexture('桂圓理財月刊\n這期教你：\n怎樣存到第一個一百元', { w: 512, h: 384, bg: '#f4efe2', fg: '#1f6f54', size: 44, border: '#d7141a' });
      const g = this.mag = new THREE.Group(), m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, side: THREE.DoubleSide });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.29), m); face.renderOrder = 10; g.add(face); g.rotation.x = -0.5; this.P.hands.add(g);
    }
    this.mag.visible = true; this.mag.position.set(0, -0.6, -0.5); this.mag.rotation.z = Math.PI; // 拿反了
  }

  // ---------- 從門口跑掉 ----------
  // 大門：跑出去的時候員警要離你夠遠。外面有沒有人，一次追捕只看一次
  doors() {
    const c = this.c, P = this.P, x = P.pos.x, z = P.pos.z;
    if (z > -13.1 || Math.abs(x) > 1.95 || P.wz > -1 || this.s.branch.anchors.gate.state.open < 0.6 || this.tried.front) return false;
    this.tried.front = true;
    if (Math.random() < (this.luck ?? FRONT)) { this.escape('front'); return true; }
    c.log.push('front:blocked'); c.reinforce(); // 支援剛好到，在門口撞個正著
    P.knock(v.set(0, 0, 1), 3.4, 0.5); this.s.audio.play('thud_body', { volume: 0.7 });
    this.s.ledger.log('police_door', '你衝到大門口，正好撞上來支援的員警');
    return false;
  }
  // 沒人追你、卻一直往大門或落地窗走：手碰到玻璃，跟你說一聲為什麼出不去，警衛也看過來
  // 沒人追的時候也翻得過去：對著櫃檯一直走快一秒（edge 每 0.3 秒叫一次）。窗口有人、正在演對手戲就不翻，桌上的東西也不會被掃掉
  #hop(dx, dz) {
    const c = this.c, s = this.s, P = this.P, z = P.pos.z, up = z < 0 && z > -1.2 && dz > 0.7, down = z > 0 && z < 1.12 && dz < -0.7;
    if (!(up || down) || Math.abs(P.pos.x) > 7.7) return false;
    if (c.on || c.act || c.locked || c.hidden || this.climb || s.phase !== 'shift' || s.sceneplay?.on || s.police.holding || !P.enabled) return true;
    this.hops = c.clock - (this.hopAt ?? -9) < 0.6 ? this.hops + 1 : 1; this.hopAt = c.clock; if (this.hops < 3) return true;
    const to = up ? 0.98 : -0.98, there = [...s.crowd.list.filter((x) => !x.dead).map((x) => x.person), s.guard, s.boss, s.coworker, ...s.police.officers].filter((p) => p?.group?.parent);
    this.hops = 0; if (there.some((p) => Math.hypot(p.group.position.x - P.pos.x, p.group.position.z - to) < 0.75)) return true;
    this.climb = { t: 0, x: P.pos.x, z0: z, z1: to, dur: CLIMB }; s.audio.play('cloth_rustle', { volume: 1 }); s.audio.play('o_wood_1', { at: { x: P.pos.x, y: 1, z: 0 }, volume: 0.9 });
    if (!this.hopped) { this.hopped = true; s.ledger.log('counter_hop', '你從櫃檯上面翻過去，沒有走員工通道'); }
    return true;
  }
  edge(dx = 0, dz = 0) {
    if (this.#hop(dx, dz)) return;
    const s = this.s, P = this.P; if (this.c.on || P.pos.z > -12.6 || !/^(shift|closing|audit)$/.test(s.phase) || this.c.clock < (this.edgeAt ?? 0)) return; this.edgeAt = this.c.clock + 7;
    P.playHands('grab', 0.5); s.audio.play('o_click', { volume: 0.7, rate: 0.7 }); s.hud.toast(s.phase === 'audit' ? '帳還沒平，門不會開' : '還在上班，不能走出去。下班鐵門拉下來才走得了');
    const g = s.guard; if (g.group.visible && !s.react.guardBusy && g.action === 'arms_crossed') { g.lookAt(s.camera.position); g.setAction('shrug'); s.react.later(2, () => { g.lookAt(null); if (g.action === 'shrug') g.setAction('arms_crossed'); }); }
  }
  // 後門：平常外面也站著人。回 true＝跑掉了
  behind() { if (this.tried.back) return false; this.tried.back = true; if (Math.random() >= (this.luck ?? BACK)) return false; this.escape('back'); return true; }

  // how：front 大門、back 後門、hid 兩趟都沒找到你
  escape(how) {
    const c = this.c, s = this.s; c.log.push(`escape:${how}`); this.escaped = how;
    s.ledger.log('police_escape', { front: '你從大門跑出去，員警追到巷口跟丟了。過了一陣子你自己走回來上班', back: '顧後門的員警剛好去買便當，你從後門跑掉。過了一陣子又自己走回來上班', hid: '員警來找了兩趟都沒找到你，今天不找了' }[how], { who: 'police' });
    try { localStorage.setItem(KEY, JSON.stringify({ how })); } catch { /* 無痕模式：下一班沒有人記得 */ }
    c.calledOff();
    if (how === 'hid') return;
    this.out = { t: 0, how }; this.P.enabled = false; this.P.keys = {}; this.P.stick.x = this.P.stick.y = 0;
    const e = this.veil = document.createElement('div'); e.className = 'chaseAway'; e.style.cssText = 'position:absolute;inset:0;z-index:9;pointer-events:none;background:#07090b;opacity:0;display:grid;place-items:center;color:#f2efe4;font:800 clamp(18px,3.2vw,28px)/1.7 var(--font);text-align:center;padding:0 24px';
    e.textContent = how === 'front' ? '你跑過兩個路口，蹲在手搖飲店後面，喘了八分鐘。' : '你蹲在後巷的紙箱後面，喘了八分鐘。'; (document.getElementById('hud') ?? document.body).append(e);
    s.audio.play(how === 'front' ? 'footstep' : 'door_slide', { volume: 1 });
  }
  // 黑畫面演完：回到櫃檯，時間往後跳，有人問一句
  away(dt) {
    const o = this.out, s = this.s, P = this.P; if (!o) return false;
    o.t += dt; P.pace = 0; this.veil.style.opacity = Math.min(1, o.t / 0.35, Math.max(0, (4 - o.t) / 0.5)).toFixed(2);
    if (o.t > 1 && !o.back) {
      o.back = true; const skip = s.phase === 'shift' ? Math.min(AWAY_MIN, Math.max(0, 15 * 60 + 24 - s.minutes)) : 0; for (const q of s.ledger.queue ?? []) q.at += skip; s.minutes += skip;
      P.pos.set(7.1, 0, 2.5); P.yaw = Math.PI / 2 + 0.35; P.pitch = -0.08; P.guideT = 0; s.nextArrival = 3;
    }
    if (o.t < 4) return true;
    this.out = null; this.veil.remove(); this.veil = null; P.pace = 1; P.enabled = true;
    s.hud.toast('你從後門溜回來。沒有人攔你，可是每個人都在看你', '', 4600);
    s.voice.say({ name: '珮珮姐', text: '他去上廁所吧。', person: s.coworker, interrupt: false, tier: 'A' }); act(s.coworker, 'shrug', 'idle');
    c2(s, this);
    return false;
  }

  // ---------- 下一班 ----------
  // 員警這一班第一次找上你：認得你，不用先喊站住
  known() { const w = this.wanted; this.wanted = null; return !!w; }
  // 茶水間旁邊牆上的協尋單：畫得很潦草，但是知道是你
  #poster() {
    const s = this.s, cv = document.createElement('canvas'); cv.width = 384; cv.height = 512; const g = cv.getContext('2d'), F = '"Noto Sans TC","PingFang TC",sans-serif';
    g.fillStyle = '#fbf8ee'; g.fillRect(0, 0, 384, 512); g.fillStyle = '#d7141a'; g.fillRect(0, 0, 384, 86); g.fillStyle = '#fff'; g.font = `900 58px ${F}`; g.textAlign = 'center'; g.fillText('協　尋', 192, 63);
    g.strokeStyle = g.fillStyle = '#22302a'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.ellipse(192, 214, 74, 86, 0, 0, 7); g.stroke(); // 臉
    g.beginPath(); g.arc(192, 178, 82, Math.PI * 1.02, Math.PI * 1.98); g.lineWidth = 20; g.stroke(); g.lineWidth = 7; for (const x of [164, 220]) { g.beginPath(); g.arc(x, 212, 7, 0, 7); g.fill(); } g.beginPath(); g.moveTo(160, 262); g.quadraticCurveTo(192, 246, 226, 264); g.stroke();
    g.font = `800 34px ${F}`; g.fillText('3 號櫃檯行員', 192, 362); g.font = `700 27px ${F}`; g.fillText('特徵：跑得很快', 192, 408); g.fillText(this.wanted.how === 'hid' ? '會躲' : '會自己回來上班', 192, 446); g.font = `700 20px ${F}`; g.fillStyle = '#6a6f6a'; g.fillText('看到請打給派出所，不要追', 192, 486);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.48), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
    m.position.set(-1.98, 1.62, 4.18); m.rotation.y = Math.PI; m.userData.noCollide = true; s.scene.add(m);
  }
}

// 回來之後大廳有人問一句：你剛剛去哪裡？
function c2(s, run) {
  const c = s.crowd.list.find((o) => o.state === 'waiting' && !o.dead && !s.react.isFragileCust(o) && o.voice !== 'grandma'); if (!c) return;
  run.c.pol.stage.later(3.2, () => { if (c.dead || c.state !== 'waiting') return; c.person.lookAt(s.camera.position); s.voice.say({ name: s.react.nameOf(c), text: '你剛剛去哪裡？', person: c.person, speaker: c.voice, interrupt: false, tier: 'A' }); });
}
