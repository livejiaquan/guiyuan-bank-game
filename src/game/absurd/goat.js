// 山羊來開戶：牧場阿伯牽一隻羊來開戶，羊的證件是耳標。
// 羊會吃號碼牌、吃單據；被惹到（拿東西丟牠、拿椅子撞牠）或繩子被放掉，就衝撞整個大廳。
// 玩家可以：趁牠沒吃掉單子趕快辦完、餵牠 DM 讓牠安靜、把繩子放掉、蓋退件章。放著不管：阿伯等到羊餓了就走。
// 羊不會受傷：打牠、撞牠只會惹牠生氣。弱勢客人牠不頂，會繞開。
import * as THREE from 'three';
import { wayAround } from '../../scene/nav.js';
import { LOBBY } from '../../scene/branch.js';
import { makeForm, makeDmFlyer, makePassbook, makeStampMark } from '../props.js';
import { V, mat, mesh, canvasTex, flatSheet, clamp, rnd, FONT } from './util.js';
import { T } from './lines.js';

const TAG = '0382';
const R = 0.26;
const WINDOW_AT = V(-0.56, -1.0); // 羊在窗口站的位置（阿伯左手邊，不會被螢幕擋到）
const KNOT = new THREE.Vector3(-0.2, 1.052, -0.4); // 繩子綁在櫃檯上的位置
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// ---------- 羊的模型 ----------
// 原點在地上、+z 是前面。rig 以後腿髖部為軸：站起來把前腳搭在櫃檯上時整個上半身往上抬。
function buildGoat() {
  const g = new THREE.Group();
  const fur = mat(0xf1ebde, 0.95), furD = mat(0xd9cfba, 0.95), horn = mat(0x6f604c, 0.6), hoof = mat(0x2c2622, 0.6), pink = mat(0xe59a9a, 0.7), amber = mat(0xd9a02a, 0.35);
  const rig = new THREE.Group(); rig.position.set(0, 0.5, -0.22); g.add(rig);
  const ball = (rx, ry, rz, m, x, y, z, seg = 14) => { const o = mesh(new THREE.SphereGeometry(1, seg, Math.max(6, seg - 4)), m, x, y, z); o.scale.set(rx, ry, rz); return o; };
  rig.add(ball(0.17, 0.165, 0.36, fur, 0, 0.05, 0.25, 18)); // 身體
  rig.add(ball(0.155, 0.12, 0.2, furD, 0, -0.03, 0.2)); // 肚子
  rig.add(ball(0.15, 0.15, 0.17, fur, 0, 0.08, 0.48)); // 肩胸
  const tail = mesh(new THREE.ConeGeometry(0.03, 0.12, 8), fur, 0, 0.2, -0.1); tail.rotation.x = -0.7; rig.add(tail);
  // 脖子和頭
  const neck = new THREE.Group(); neck.position.set(0, 0.16, 0.56); rig.add(neck);
  const nk = mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.3, 10), fur, 0, 0.11, 0.07); nk.rotation.x = 0.55; neck.add(nk);
  const collar = mesh(new THREE.TorusGeometry(0.078, 0.014, 6, 14), mat(0xc81a1a, 0.5), 0, 0.03, 0.02); collar.rotation.x = Math.PI / 2 + 0.55; neck.add(collar);
  const head = new THREE.Group(); head.position.set(0, 0.26, 0.17); neck.add(head);
  head.add(ball(0.078, 0.085, 0.1, fur, 0, 0, 0));
  head.add(ball(0.052, 0.055, 0.09, fur, 0, -0.035, 0.1)); // 口鼻
  head.add(ball(0.03, 0.02, 0.02, pink, 0, -0.03, 0.185, 8)); // 鼻子
  const jaw = new THREE.Group(); jaw.position.set(0, -0.07, 0.04); head.add(jaw);
  jaw.add(ball(0.04, 0.02, 0.07, furD, 0, 0, 0.07, 8));
  const beard = mesh(new THREE.ConeGeometry(0.025, 0.1, 6), fur, 0, -0.06, 0.05); beard.rotation.x = Math.PI; jaw.add(beard);
  for (const side of [-1, 1]) {
    // 眼睛：琥珀色，瞳孔是橫的一條
    head.add(ball(0.021, 0.021, 0.021, amber, side * 0.066, 0.022, 0.045, 10));
    const pupil = mesh(new THREE.BoxGeometry(0.004, 0.008, 0.026), hoof, side * 0.086, 0.022, 0.047, false); head.add(pupil);
    // 角：往後彎的三節
    let px = side * 0.04, py = 0.075, pz = -0.02;
    for (let i = 0; i < 3; i++) {
      const seg = mesh(new THREE.CylinderGeometry(0.02 - i * 0.006, 0.026 - i * 0.006, 0.075, 7), horn, px, py + 0.03, pz - 0.012 - i * 0.008);
      seg.rotation.x = -0.35 - i * 0.5; seg.rotation.z = -side * 0.18; head.add(seg);
      py += 0.055 - i * 0.018; pz -= 0.03 + i * 0.03; px += side * 0.012;
    }
    // 耳朵：橫著垂下來
    const ear = new THREE.Group(); ear.position.set(side * 0.075, 0.03, -0.03); ear.rotation.z = -side * 0.5; head.add(ear);
    ear.add(ball(0.065, 0.012, 0.032, fur, side * 0.06, 0, 0, 8));
    ear.add(ball(0.045, 0.006, 0.02, pink, side * 0.06, -0.008, 0, 8));
    if (side < 0) { // 耳標：黃色一片
      const tag = mesh(new THREE.BoxGeometry(0.04, 0.05, 0.005), mat(0xffd21f, 0.5), side * 0.085, -0.03, 0.018); ear.add(tag);
      ear.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8), mat(0xffd21f, 0.5), side * 0.085, -0.005, 0.018));
    }
    (g.userData.ears ??= []).push(ear);
  }
  // 腿：後腿接在地上那一層（站起來時還踩著地），前腿跟著上半身
  const leg = (parent, x, y, z) => {
    const p = new THREE.Group(); p.position.set(x, y, z); parent.add(p);
    p.add(mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.3, 8), fur, 0, -0.15, 0));
    p.add(mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.16, 8), fur, 0, -0.37, 0));
    p.add(mesh(new THREE.CylinderGeometry(0.027, 0.03, 0.06, 8), hoof, 0, -0.47, 0));
    return p;
  };
  const legs = [leg(g, -0.1, 0.5, -0.2), leg(g, 0.1, 0.5, -0.2), leg(rig, -0.1, 0, 0.5), leg(rig, 0.1, 0, 0.5)];
  // 嘴裡叼的東西（號碼牌、單據、存摺）
  const mouth = new THREE.Group(); mouth.position.set(0, -0.055, 0.17); head.add(mouth);
  g.traverse((o) => { if (o.isMesh && o.castShadow !== false) o.castShadow = true; });
  Object.assign(g.userData, { rig, neck, head, jaw, legs, tail, mouth });
  return g;
}

function tagCard() {
  return canvasTex(344, 216, (g, w, h) => {
    g.fillStyle = '#ffd21f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d2a36'; g.fillRect(0, 0, w, 40);
    g.fillStyle = '#ffd21f'; g.font = `900 22px ${FONT}`; g.textBaseline = 'middle'; g.fillText('家畜耳標　登記證明', 12, 21);
    g.fillStyle = '#1d2a36'; g.beginPath(); g.arc(60, 72, 9, 0, 7); g.fill();
    g.font = `900 72px ${FONT}`; g.fillText(TAG, 96, 104);
    g.font = `800 22px ${FONT}`; g.fillText('姓名　小白', 24, 160); g.fillText('種別　山羊', 190, 160); g.fillText('飼主　阿伯', 24, 192);
  });
}
function formTex() {
  return canvasTex(320, 440, (g, w, h) => {
    g.fillStyle = '#fdfbf4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f6b4d'; g.fillRect(0, 0, w, 56);
    g.fillStyle = '#fff'; g.font = `900 30px ${FONT}`; g.textBaseline = 'middle'; g.fillText('開戶申請書', 16, 30);
    g.strokeStyle = '#1f6b4d'; g.lineWidth = 2; g.font = `800 20px ${FONT}`;
    [['戶名', '小白'], ['職業', '羊'], ['證件', `耳標 ${TAG}`], ['親簽', '（蹄印）']].forEach(([k, v], i) => {
      const y = 76 + i * 62;
      g.strokeRect(16, y, w - 32, 62); g.strokeRect(16, y, 84, 62);
      g.fillStyle = '#1f6b4d'; g.fillText(k, 30, y + 32);
      g.fillStyle = '#1d2a36'; g.font = `700 26px ${FONT}`; g.fillText(v, 114, y + 32); g.font = `800 20px ${FONT}`;
    });
    g.strokeStyle = '#d7141a'; g.lineWidth = 3; g.strokeRect(w - 138, h - 104, 118, 84);
    g.fillStyle = '#d7141a'; g.font = `800 17px ${FONT}`; g.fillText('櫃員核章處', w - 126, h - 62);
  });
}

// 兩點之間一條繩子（兩節，中間垂一點）
class Rope {
  constructor(a) {
    this.g = new THREE.Group();
    const m = mat(0xb08a52, 0.9);
    this.segs = [0, 1].map(() => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 5), m); this.g.add(s); return s; });
    a.add(this.g);
  }
  set(p0, p1, sag = 0.16) {
    const mid = p0.clone().add(p1).multiplyScalar(0.5); mid.y -= sag;
    [[p0, mid], [mid, p1]].forEach(([a, b], i) => {
      const s = this.segs[i], d = b.clone().sub(a), len = d.length() || 0.001;
      s.position.copy(a).addScaledVector(d, 0.5); s.scale.set(1, len, 1);
      s.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, d.divideScalar(len));
    });
  }
}

export class Goat {
  constructor(a) { this.a = a; this.s = a.s; }

  actors() { return [this.c && { person: this.c.person, role: 'farmer', customer: this.c }, this.goat && { object: this.goat, role: 'goat' }].filter(Boolean); }

  begin() {
    const a = this.a, s = this.s;
    this.eaten = 0; this.dm = 0; this.tickets = 0; this.angry = 0; this.butts = 0; this.hitN = 0; this.flying = []; this.waitT = 0; this.gone = false; this.rejected = false;
    this.gs = 'lead'; this.rear = 0; this.dip = 0; this.chew = 0; this.shakeT = 0; this.phase = 0; this.speed = 0; this.bleatT = rnd(3, 6);
    const c = this.c = a.customer(this, { title: '開戶', who: '牧場阿伯', arch: 'uncle', emo: '裝沒事', open: T('goat.open'), ask: T('goat.ask') });
    c.idleAction = 'idle';
    const goat = this.goat = a.add(buildGoat());
    this.gp = goat.position; this.gp.set(c.pos.x + 0.5, 0, c.pos.z - 0.9); this.heading = 0;
    this.rope = new Rope(a);
    // 點得到羊（餵 DM）
    this.hitBall = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    this.hitBall.position.set(0, 0.2, 0.1); goat.userData.head.add(this.hitBall);
    // 進門：抽號碼牌（羊把第一張吃掉）
    c.state = 'ab_scene';
    const en = s.branch.anchors.entrance, k = s.branch.anchors.ticketMachine;
    c.goTo([V(c.pos.x * 0.3, -16), en, k], () => this.#kiosk());
    a.later(5.5, () => { if (!this.gone && !s.react.guardBusy) { a.say('guard', 'goat.guard'); s.guard.setAction('point_down'); a.later(2.2, () => s.guard.setAction('arms_crossed')); } });
  }

  #kiosk() {
    const a = this.a, s = this.s, c = this.c, k = s.branch.anchors.ticketMachine;
    if (this.gone) return;
    const at = { x: k.x, y: 1.1, z: k.z };
    c.person.setAction('ticket');
    s.audio.play('ticket_print', { at });
    a.seq([
      1.0,
      () => { this.#eat('ticket'); this.tickets++; },
      1.4,
      () => { if (!this.gone) { a.say(c, 'goat.kiosk'); s.audio.play('ticket_print', { at }); } },
      1.8,
      () => { if (!this.gone) { a.jump(c); this.#toSeat(); } },
    ]);
  }

  #toSeat() {
    const s = this.s, c = this.c;
    if (c.state !== 'ab_scene') return;
    const seat = c.seat;
    c.state = 'entering';
    c.goTo(s.crowd.route(c.pos, seat ? seat.pos : V(0, -8.6)), () => {
      c.state = 'waiting';
      if (seat) c.face(seat.face);
      c.person.setAction('idle');
      s.crowd.onSeated?.(c);
    });
  }

  // 羊吃東西：低頭、嚼、紙屑。what 只是嘴裡叼什麼
  #eat(what, sec = 2.4) {
    const s = this.s, g = this.goat.userData;
    this.chew = sec; this.dipT = 0.5;
    g.mouth.clear();
    const m = what === 'dm' ? makeDmFlyer() : what === 'passbook' ? makePassbook() : makeForm();
    m.scale.setScalar(what === 'ticket' ? 0.45 : 0.6); m.rotation.set(0.3, 0, 1.2); g.mouth.add(m);
    this.mouthT = what === 'passbook' ? 1e9 : sec * 0.8;
    const at = this.#headPos();
    s.audio.play('chew', { at, volume: 0.9 });
    s.react.mayhem.sparks?.(at, new THREE.Vector3(0, 0.4, 0), 6, [0xffffff, 0xf3efe2], 1.1);
  }
  #headPos() { return this.goat.userData.head.getWorldPosition(new THREE.Vector3()); }
  #bleat(vol = 0.8, rate = 1) { this.s.audio.play('goat_bleat', { at: this.#headPos(), volume: vol, rate: rate * rnd(0.92, 1.08) }); this.jawT = 0.6; }

  // ---------- 每幀 ----------
  tick(dt) {
    const a = this.a, s = this.s, c = this.c;
    const here = c && s.crowd.list.includes(c);
    this.#hits();
    this.#tickFlying();
    if (this.gs === 'rampage') this.#rampage(dt);
    else if (!here) { // 阿伯已經出門：羊跟出去
      this.#walkTo(this.gp.z > -12.9 ? wayAround(s.crowd.colliders, this.gp, DOOR, R) : V(0.4, -17.5), 2.4, dt); // 沒有人牽的時候自己繞過長椅和紅龍
      if (this.gp.z < -15.5) { this.#removeGoat(); if (!this.over) { a.log('goat', '牧場主人攜山羊離開營業廳'); a.finish(this, 'gone'); } return; }
    } else if (this.gs === 'window') {
      let d = this.#walkTo(WINDOW_AT, 2.2, dt, 0.3);
      if (d < 0.32) { this.gp.lerp(WINDOW_AT, Math.min(1, dt * 5)); d = this.gp.distanceTo(WINDOW_AT); } // 最後一小段直接靠上櫃檯
      if (d < 0.08) { this.heading += turn(this.heading, 0) * Math.min(1, dt * 8); this.rear = Math.min(1, this.rear + dt * 2.2); this.#windowLife(dt); }
    } else { // 跟著阿伯
      this.rear = Math.max(0, this.rear - dt * 3);
      const f = c.person.group.rotation.y, seated = c.state === 'waiting' && c.sit > 0.5;
      const to = seated ? v.set(c.pos.x + Math.cos(f) * 0.75, 0, c.pos.z - Math.sin(f) * 0.75 + 0.15) : v.set(c.pos.x - Math.sin(f) * 0.85 + Math.cos(f) * 0.3, 0, c.pos.z - Math.cos(f) * 0.85 - Math.sin(f) * 0.3);
      const d = this.#walkTo(to, clamp(this.gp.distanceTo(c.pos) * 1.6, 1.2, 4.6), dt, 0.25);
      if (d < 0.3 && seated) this.heading += turn(this.heading, f) * Math.min(1, dt * 3);
    }
    this.#pose(dt);
    this.#ropeNow();
    if (this.over || this.gone || !here) return;
    if (c.state === 'leaving' || c.state === 'leaving_out') { if (!this.rejected && this.a.mySvc?.customer !== c && this.gs !== 'rampage' && !this.leaving) { this.gone = true; a.log('goat', '牧場主人攜山羊未及辦理即離開營業廳'); a.finish(this, 'gone'); } return; }
    if (c.state === 'waiting' && this.gs === 'lead') {
      this.waitT += dt;
      this.bleatT -= dt; if (this.bleatT <= 0) { this.bleatT = rnd(9, 16); this.#bleat(0.6); }
      // 等太久：羊把旁邊的人手上的單子吃了
      if (!this.nibbled && this.waitT > 16) {
        const n = a.near(c.pos, 2.6, 3).find((o) => !s.react.isFragileCust(o) && !o.event?.protected);
        this.nibbled = true;
        if (n) { this.#eat('form'); this.eaten++; n.person.carry?.('docs', false); n.goods = n.goods?.filter((x) => x !== 'docs'); a.say(n, 'goat.neighbor', { urgent: false }); n.person.setAction('angry_point'); a.later(2.5, () => { if (n.state === 'waiting') n.person.setAction(n.idleAction); }); }
      }
      if (this.waitT > 165 || (s.phase !== 'shift' && this.waitT > 2)) {
        this.gone = true;
        a.say(c, 'goat.bored'); this.#bleat();
        a.later(2, () => s.crowd.leave(c));
        a.log('goat', `山羊乙隻（耳標 ${TAG}）由飼主陪同到行欲辦理開戶，候位逾時離去${this.#ate()}`);
        a.finish(this, 'bored');
      }
    }
  }

  #ate() {
    const bits = [this.tickets && `號碼牌 ${this.tickets} 張`, this.eaten && `存款憑條等單據 ${this.eaten} 張`, this.dm && `DM ${this.dm} 份`].filter(Boolean);
    return bits.length ? `；在場期間食用${bits.join('、')}` : '';
  }

  // 走到某個點：會繞開家具，不出大廳。回傳還差多遠
  #walkTo(to, top, dt, stop = 0.05) {
    const p = this.gp, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz);
    const want = d > stop ? Math.min(top, d * 3 + 0.3) : 0;
    this.speed += (want - this.speed) * Math.min(1, dt * 6);
    if (d > stop) {
      const h = Math.atan2(dx, dz);
      this.heading += turn(this.heading, h) * Math.min(1, dt * (this.gs === 'rampage' ? 9 : 6));
      let nx = p.x + Math.sin(this.heading) * this.speed * dt, nz = p.z + Math.cos(this.heading) * this.speed * dt;
      if (nz > -15) { // 在大廳裡：出界、撞家具滑開（門外那段直接走）
        nx = clamp(nx, LOBBY.minX + R, LOBBY.maxX - R); if (nz > LOBBY.maxZ - R) nz = LOBBY.maxZ - R;
        for (const c of this.s.branch.colliders) {
          if (nz < -13.7 && Math.abs(nx) < 2.3) break; // 大門口
          const cx = clamp(nx, c.minX, c.maxX), cz = clamp(nz, c.minZ, c.maxZ), ex = nx - cx, ez = nz - cz, e = Math.hypot(ex, ez);
          if (e < R && e > 1e-4) { nx = cx + (ex / e) * R; nz = cz + (ez / e) * R; }
        }
      }
      p.x = nx; p.z = nz;
    }
    this.phase += this.speed * dt * 7.5;
    return d;
  }

  // 姿勢：走路的腿、站起來搭櫃檯、低頭吃、嚼、甩頭
  #pose(dt) {
    const u = this.goat.userData, k = this.rear, sp = this.speed;
    this.goat.rotation.y = this.heading;
    const sw = Math.min(1, sp / 1.5) * 0.55, run = this.gs === 'rampage' && sp > 2.5;
    u.legs.forEach((l, i) => {
      const ph = this.phase + (run ? (i < 2 ? 0 : Math.PI * 0.8) : (i === 0 || i === 3 ? 0 : Math.PI));
      l.rotation.x = Math.sin(ph) * sw * (1 - (i > 1 ? k : 0)) + (i > 1 ? k * -0.75 : 0);
    });
    u.rig.rotation.x = -k * 0.86 + (run ? Math.sin(this.phase) * 0.07 : 0);
    u.rig.position.y = 0.5 + Math.abs(Math.sin(this.phase)) * 0.018 * Math.min(1, sp);
    this.dipT = Math.max(0, (this.dipT ?? 0) - dt);
    const dip = this.dipT > 0 ? Math.sin((this.dipT / 0.5) * Math.PI) : 0;
    const charge = run ? 0.55 : 0;
    u.neck.rotation.x = k * 0.55 + dip * 0.6 + charge;
    this.shakeT = Math.max(0, this.shakeT - dt);
    u.head.rotation.set(k * 0.35 - charge * 0.3, this.shakeT > 0 ? Math.sin(this.shakeT * 38) * 0.5 : Math.sin(performance.now() * 0.0011) * 0.12, 0);
    this.chew = Math.max(0, this.chew - dt); this.jawT = Math.max(0, (this.jawT ?? 0) - dt);
    u.jaw.rotation.x = this.chew > 0 ? 0.12 + Math.abs(Math.sin(this.chew * 13)) * 0.3 : this.jawT > 0 ? 0.45 : 0;
    u.jaw.position.x = this.chew > 0 ? Math.sin(this.chew * 13) * 0.012 : 0; // 羊是左右磨著嚼
    u.tail.rotation.z = Math.sin(performance.now() * 0.012) * 0.5;
    u.ears.forEach((e, i) => { e.rotation.x = Math.sin(performance.now() * 0.004 + i * 2) * 0.12; });
    if (this.mouthT !== undefined) { this.mouthT -= dt; if (this.mouthT <= 0) { u.mouth.clear(); this.mouthT = undefined; } }
  }

  #ropeNow() {
    const c = this.c, u = this.goat.userData;
    const neck = u.neck.getWorldPosition(new THREE.Vector3());
    if (this.gs === 'rampage' || !c || !this.s.crowd.list.includes(c)) { // 繩子拖在地上
      this.rope.set(neck, new THREE.Vector3(this.gp.x - Math.sin(this.heading) * 1.0, 0.02, this.gp.z - Math.cos(this.heading) * 1.0), 0.05);
    } else if (this.gs === 'window' && this.rear > 0.5) this.rope.set(neck, KNOT, 0.1);
    else this.rope.set(neck, c.person._model.arms[1].hand.getWorldPosition(new THREE.Vector3()), 0.14);
  }

  // ---------- 輪到牠 ----------
  onCalled(svc) {
    svc.steps = ['ask', 'id', 'stamp', 'give'];
    svc.acct = { balance: 'NT$ 0', tag: '新開戶', vip: false, brokeBully: false };
  }

  onArrived(svc) {
    const a = this.a, s = this.s;
    this.gs = 'window'; this.eatT = 7; this.svc = svc;
    a.k.monitor([`${a.nameOf(this.c)}　開戶・戶名：小白`, `身分證明文件：耳標 ${TAG}`, '!職業：羊　　親簽：蹄印', '👉 開戶：關懷提問、核對證件、申請書核章']);
    const id = svc.items.idcard;
    if (id) { const o = flatSheet(0.086, 0.054, tagCard()); o.position.y = 0.0046; id.add(o); }
    this.#dressForm(svc.items.form);
    // 繩子綁在櫃檯上：可以解開
    this.knot = a.add(mesh(new THREE.TorusGeometry(0.03, 0.011, 6, 12), mat(0xb08a52, 0.9), KNOT.x, KNOT.y + 0.012, KNOT.z));
    this.knot.rotation.x = Math.PI / 2;
    const post = mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.07, 8), mat(0xc9a44a, 0.3, 0.8), 0, 0, -0.035); post.rotation.x = Math.PI / 2; this.knot.add(post);
    this.knotHit = a.add(a.hitBox(0.2, 0.14, 0.2, 'rope', '解開繩子（放羊）')); this.knotHit.position.set(KNOT.x, KNOT.y + 0.05, KNOT.z);
    a.hit(this.hitBall, 'goat', '山羊（手上有 DM 可以餵牠）');
    a.later(3.2, () => { if (s.svc === svc && !this.over) { a.say('peipei', 'goat.peipei', { urgent: false }); a.later(3, () => { if (s.svc === svc && this.gs === 'window') a.say(this.c, 'goat.hoof', { urgent: false }); }); } });
  }

  #dressForm(form) { if (form) { const o = flatSheet(0.16, 0.22, formTex()); o.position.y = 0.0036; form.add(o); } }

  // 在窗口：每隔一陣子吃一樣桌上的東西。嘴裡有 DM 的時候不吃
  #windowLife(dt) {
    const a = this.a, s = this.s, svc = this.svc;
    if (!svc || s.svc !== svc || this.rejected) return;
    this.bleatT -= dt; if (this.bleatT <= 0) { this.bleatT = rnd(7, 12); this.#bleat(0.7); }
    if (this.chew > 0) return;
    this.eatT -= dt;
    if (this.eatT > 0) return;
    this.eatT = rnd(8, 11);
    const form = svc.items.form;
    if (form?.parent && this.eaten < 3 && svc.steps[svc.stepIndex] !== 'give') {
      // 吃掉申請書：阿伯再寫一張
      s.scene.remove(form); const i = s.dynamic.indexOf(form); if (i >= 0) s.dynamic.splice(i, 1);
      svc.items.form = null;
      this.eaten++; this.#eat('form', 3);
      a.say(this.c, this.eaten === 1 ? 'goat.eat1' : 'goat.eat2');
      a.k.monitor([`${a.nameOf(this.c)}　開戶・戶名：小白`, `!開戶申請書遭申請人食用（第 ${this.eaten} 張）`, '請客戶重新填寫', '']);
      this.c.person.setAction('write');
      a.later(4.2, () => {
        if (s.svc !== svc || this.gs !== 'window') return;
        const base = s.branch.anchors.docSpot, m = makeForm();
        m.position.set(base.x, base.y, base.z); m.rotation.y = rnd(-0.15, 0.15);
        const tag = { id: 'form', label: '單據（拿印章來蓋）' };
        m.traverse((o) => { if (o.isMesh) o.userData.interact = tag; }); m.userData.interact = tag;
        s.scene.add(m); s.dynamic.push(m); svc.items.form = m; this.#dressForm(m);
        this.c.person.setAction('idle'); s.audio.play('paper_slide', { at: base });
      });
    } else this.#bleat(0.7);
  }

  use(id) {
    const s = this.s, c = this.c, svc = s.svc, mine = svc && svc === this.svc && svc.arrived && !this.rejected && this.gs === 'window';
    if (this.over || !c) return false;
    const held = s.held?.kind;
    if (id === 'ab:rope' && mine) { s.player.playHands('grab'); this.#loose('rope'); return true; }
    if (id === 'ab:goat' && this.gs === 'window') {
      if (held === 'dm') { this.a.k.clearHeld(); this.#feed(); } else { this.#bleat(); this.shakeT = 0.3; s.hud.toast('牠聞了聞你的手。（拿 DM 來餵）'); }
      return true;
    }
    if (id === 'dm_rack' && mine) { this.a.k.pick('dm', makeDmFlyer(), '協銷 DM'); return true; } // 這位客人不能推銷，只能拿來餵
    if (id === 'form' && held === 'reject_stamp' && mine) {
      s.player.playHands('stamp', 0.4); s.audio.play('stamp');
      const f = svc.items.form?.position; if (f) { const m = makeStampMark('退件'); m.position.set(f.x + 0.02, f.y + 0.006, f.z + 0.04); s.scene.add(m); s.dynamic.push(m); }
      this.a.k.drop();
      this.rejected = true;
      c.person.setAction('shrug');
      this.a.say(c, 'goat.reject'); this.#bleat();
      this.a.k.monitor([`${this.a.nameOf(c)}　開戶`, '!退件：申請人未檢附國民身分證', '（耳標不在可受理之證明文件內）', '']);
      this.a.later(2.8, () => { if (s.svc === svc) this.a.k.endService({}); });
      this.a.log('goat', `山羊乙隻（耳標 ${TAG}）申請開戶，因未檢附國民身分證退件${this.#ate()}`);
      return true;
    }
    return false;
  }

  #feed() {
    const a = this.a, s = this.s;
    this.dm++; this.#eat('dm', 12); this.eatT = 13;
    if (this.dm === 1 && !s.bossAway) a.say('boss', 'goat.dm', { delay: 1.5, urgent: false });
    a.log('goat_dm', `協銷 DM 發送 ${this.dm} 份（對象：山羊，已食用）`);
  }

  onSvcEnd(svc, done) {
    const a = this.a, s = this.s, c = this.c;
    this.#clearKnot();
    this.svc = null;
    if (this.gs === 'rampage') return;
    this.gs = 'lead'; this.gone = true;
    if (this.rejected) { a.finish(this, 'rejected'); return; }
    if (done) {
      this.#eat('passbook'); // 存摺牠自己叼著走
      a.say(c, 'goat.done', { delay: 1.2 });
      a.log('goat', `山羊乙隻（耳標 ${TAG}）由飼主陪同辦理開戶完成，以蹄印代替簽名${this.#ate()}`);
      a.finish(this, 'served');
    } else if (c.state === 'w2') { a.log('goat', `山羊乙隻（耳標 ${TAG}）臨櫃辦理開戶，經轉介 2 號櫃檯續辦${this.#ate()}`); a.finish(this, 'shoved'); }
    else { a.log('goat', `山羊乙隻（耳標 ${TAG}）臨櫃辦理開戶，候辦逾時離去${this.#ate()}`); a.finish(this, 'ignored'); }
  }

  #clearKnot() { this.a.remove(this.knot); this.a.remove(this.knotHit); this.knot = this.knotHit = null; this.a.unhit(this.hitBall); }

  // ---------- 被惹到／繩子被放掉：衝撞大廳 ----------
  // 被丟到、被椅子撞到：不會受傷，只會生氣
  #hits() {
    const s = this.s, m = s.react.mayhem;
    if (this.gs !== 'rampage' && !this.over) {
      const body = v.set(this.gp.x + Math.sin(this.heading) * 0.2, 0.55 + this.rear * 0.4, this.gp.z + Math.cos(this.heading) * 0.2);
      for (const p of s.projectiles.list) {
        if (p.debris || p.resting || p.goat || p.life < 0.04 || p.mesh.position.distanceTo(body) > 0.42 + (p.r ?? 0.05)) continue;
        p.goat = true; p.v.multiplyScalar(-0.35); p.v.y = Math.abs(p.v.y) + 1.5;
        this.#bonk(p.K?.m > 1 ? 2 : 1);
        break;
      }
    }
    const r = this.a.rocket;
    if (r?.riding && r.vel.length() > 1.5 && Math.hypot(r.pos.x - this.gp.x, r.pos.z - this.gp.z) < 0.75) {
      // 椅子撞到羊：羊不動，椅子彈回去
      const n = v.set(r.pos.x - this.gp.x, 0, r.pos.z - this.gp.z).normalize(), sp = r.vel.length();
      r.vel.copy(n).multiplyScalar(sp * 0.7); r.pos.addScaledVector(n, 0.2);
      s.player.shake(0.4, 0.07); m.shake?.(0.3, 0.05);
      this.#bonk(2);
    }
  }
  // 防身用品：打不死，被打到就暴衝（weapons.js 的 #strike）
  thing() { return this.goatGone ? null : { at: hitAt.set(this.gp.x + Math.sin(this.heading) * 0.12, 0.55 + this.rear * 0.4, this.gp.z + Math.cos(this.heading) * 0.12), r: 0.42, aim: true, obj: this.goat }; }
  struck() {
    if (this.gs === 'rampage') { this.shakeT = 0.4; this.#bleat(1, 0.75); this.rampT = Math.min(this.rampT, 14); return; } // 已經在衝了：再多衝一陣子
    this.angry = 2; this.shakeT = 0.5; this.#loose('shot');
  }
  // 牽牠的人倒下了：牠嚇到衝一輪，然後自己走出去
  onDead() {
    this.svc = null; this.#clearKnot();
    if (!this.over) this.a.log('goat', `牧場主人服務提前終止，山羊乙隻（耳標 ${TAG}）申請開戶案併案結束${this.#ate()}`);
    if (this.gs !== 'rampage' && !this.goatGone) this.#loose('owner');
  }
  #bonk(n) {
    const s = this.s;
    this.shakeT = 0.5; this.angry += n;
    s.audio.play('o_wood_1', { at: this.#headPos(), volume: 0.9 }); this.#bleat(1, 0.8);
    if (this.angry >= 2 && this.gs !== 'rampage' && !this.over) this.#loose('angry');
  }

  #loose(why) {
    const a = this.a, s = this.s, c = this.c;
    if (this.gs === 'rampage') return;
    const wasMine = s.svc && s.svc === this.svc;
    this.gs = 'rampage'; this.why = why; this.rampT = 0; this.done = new Set(); this.target = null; this.gone = true; this.rear = Math.min(this.rear, 0.4);
    this.posts0 = this.#downPosts();
    this.#bleat(1, 0.75);
    if (why === 'angry' && wasMine) { s.player.shake(0.5, 0.08); s.audio.play('hit_hard', { at: s.branch.anchors.docSpot }); } // 先頂櫃檯一下
    a.say(c, 'goat.loose');
    if (wasMine) a.k.endService({});
    else if (s.crowd.list.includes(c)) { if (c.seat) { c.seat.taken = null; c.seat = null; } c.state = 'ab_scene'; c.path = []; c.onArrive = null; }
    this.chaseT = 0;
  }
  #downPosts() { return this.s.react.mayhem.breakables?.posts?.filter((x) => x.state !== 'up').length ?? 0; }

  // 不能頂的人：受保護的、阿嬤、快哭的，還有看起來就是長輩的（退休阿伯、退休老師）。後面在追的飼主不算
  #frail(o) { return o !== this.c && (!!o.event?.protected || this.s.react.isFragileCust(o) || o.person._look?.feature === 'elder'); }

  // 頂飛：停一下、撞擊聲、整個人往前飛出去，假髮和手上的東西由 mayhem 那邊噴掉
  #launch(t, dir) {
    const s = this.s, m = s.react.mayhem, p = t.person, B = m.bodies, from = p.group.position.clone(); this.hitN++;
    const info = m.infoOf({ person: p, kind: t.key === s.guard ? 'guard' : 'customer', customer: t.key }), at = from.clone().setY(0.8);
    B.react(p, { zone: 'body', power: 2, dir, type: 'flat', info, by: { obj: 'goat' } });
    m.sound.body('hard', 'body', 2, at, {}); s.audio.play('hit_hard', { at, volume: 1 }); s.audio.play('thud_body', { at, volume: 1 });
    m.sound.vocal('yelp', info.female, at, { pitch: info.pitch });
    m.hitStop(0.13); m.punch(2.4); m.flash(at, 0.75); m.sparks(at, dir.clone().setY(0.8), 12, [0xffe788, 0xffffff, 0xffc94b], 3.2);
    const st = B.active.get(p); if (!st?.anchor) return;
    st.def = { down: 0.55, lie: 1.6, up: 0.9 }; st.lie = 1.6; st.total = 3.05;
    this.flying.push({ p, st, from, dir, len: this.#landing(from, dir), h: 0.75 });
  }
  // 往前最多飛 2.4 公尺：落點要在大廳裡、不能在家具上，也不能壓到弱勢客人
  #landing(from, dir) {
    const s = this.s, frail = s.crowd.list.filter((o) => this.#frail(o));
    let best = 0;
    for (let d = 0.3; d <= 2.4; d += 0.15) {
      const x = from.x + dir.x * d, z = from.z + dir.z * d, bx = x + dir.x * 0.8, bz = z + dir.z * 0.8;
      if (bx < LOBBY.minX || bx > LOBBY.maxX || bz < LOBBY.minZ || bz > LOBBY.maxZ) break;
      if (frail.some((o) => Math.hypot(o.pos.x - x, o.pos.z - z) < 1.3 || Math.hypot(o.pos.x - bx, o.pos.z - bz) < 1.1)) break;
      if (!s.branch.colliders.some((c) => x > c.minX - 0.25 && x < c.maxX + 0.25 && z > c.minZ - 0.25 && z < c.maxZ + 0.25)) best = d;
    }
    return best;
  }
  #tickFlying() {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i], k = Math.min(1, f.st.t / f.st.def.down);
      if (this.s.react.mayhem.bodies.active.get(f.p) !== f.st || f.st.type !== 'flat') { this.flying.splice(i, 1); continue; }
      f.st.anchor.copy(f.from).addScaledVector(f.dir, f.len * k); // 倒下去的位置跟著往前移，下一格身體就畫在那裡
      // 原本坐著的人身體被椅面墊高，飛出去以後要降回地板，不然會躺在半空；爬起來坐回去時再墊回去
      const up = Math.min(1, Math.max(0, f.st.t - f.st.def.down - f.st.lie) / f.st.def.up), seat = f.p.sitHeight ? Math.max(0, f.p.sitHeight - 0.432 * f.p._scaleY) * Math.min(1, f.p._pose?.sit ?? 0) : 0;
      f.p._offset.position.y += Math.sin(k * Math.PI) * f.h - seat * k * (1 - up);
    }
  }

  #rampage(dt) {
    const a = this.a, s = this.s, c = this.c, m = s.react.mayhem;
    this.rampT += dt; this.rear = Math.max(0, this.rear - dt * 4);
    const here = s.crowd.list.includes(c);
    // 阿伯在後面追
    if (here) {
      if (c.state === 'leaving_out' || c.state === 'leaving') { if (c.state === 'leaving_out') { c.state = 'ab_scene'; c.path = []; } }
      this.chaseT -= dt;
      if (c.state === 'ab_scene' && this.chaseT <= 0 && !this.caught) { this.chaseT = 0.9; c.speed = 1.5; c.goTo(s.crowd.route(c.pos, this.gp), null, { run: true }); }
    }
    if (this.caught) {
      // 被追上了：低頭吃地上的紙，阿伯撿起繩子
      this.speed += (0 - this.speed) * Math.min(1, dt * 6); this.phase += this.speed * dt * 7.5;
      this.caughtT -= dt;
      if (this.caughtT <= 0 || !here) this.#rampEnd();
      return;
    }
    // 頂完一下：停一下、甩甩頭再找下一個
    if (this.pauseT > 0) { this.pauseT -= dt; this.speed += (0 - this.speed) * Math.min(1, dt * 8); return; }
    if (this.rampT > 22 || this.butts >= 9 || s.phase === 'ended') {
      this.caught = true; this.caughtT = here ? 4.5 : 0; this.#eat('ticket', 4); this.tickets++;
      if (here) { c.speed = 1.5; c.goTo(s.crowd.route(c.pos, v.set(this.gp.x + 0.7, 0, this.gp.z + 0.3).clone()), () => c.person.setAction('pick_up'), { run: true }); }
      return;
    }
    // 找下一個要頂的：紅龍柱、不是弱勢的人
    if (!this.target || this.targetT > 1.6) {
      if (this.target) this.done.add(this.target.key); // 追了半天頂不到：換一個
      const frail = s.crowd.list.filter((o) => this.#frail(o));
      const beside = (p) => frail.some((o) => Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 1.15); // 旁邊有弱勢客人就不挑，不然會一直被推開
      const cands = [];
      for (const p of m.breakables?.posts ?? []) if (p.state === 'up' && !this.done.has(p)) cands.push({ pos: p.home, post: p, key: p });
      for (const o of s.crowd.list) {
        if (o === c || this.done.has(o) || o.pos.z < -13.4 || o.pos.z > -1.6 || !['waiting', 'visitor', 'entering', 'leaving_out'].includes(o.state)) continue;
        if (this.#frail(o) || m.bodies?.busy(o.person) || beside(o.pos)) continue;
        cands.push({ pos: o.pos, person: o.person, key: o });
      }
      if (!this.done.has(s.guard) && !s.react.guardBusy) cands.push({ pos: s.guard.group.position, person: s.guard, key: s.guard });
      // 柱子和人輪流頂，挑近的
      const want = cands.filter((x) => !!x.person === !this.lastWasPerson);
      const pool = (want.length ? want : cands).sort((p, q) => p.pos.distanceTo(this.gp) - q.pos.distanceTo(this.gp));
      this.target = pool[Math.min(pool.length - 1, Math.floor(Math.random() * 2.2))] ?? null; this.targetT = 0;
      if (!this.target) { this.rampT = 99; return; }
    }
    this.targetT += dt;
    const t = this.target, d = this.#walkTo(t.pos, 5.4, dt, 0.3);
    this.#avoidFragile(dt);
    if (d < (t.person ? 0.62 : 0.5)) {
      const dir = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
      if (t.post) m.breakables.pushAt(t.pos, dir, 0.3, 2.2);
      else this.#launch(t, dir);
      m.shake?.(t.person ? 0.35 : 0.25, t.person ? 0.07 : 0.04, this.gp);
      this.done.add(t.key); this.butts++; this.target = null; this.speed *= 0.2; this.pauseT = 0.6; this.shakeT = 0.35; this.lastWasPerson = !!t.person;
      if (this.butts % 3 === 0) this.#bleat(0.9, 0.85);
    }
  }
  // 阿嬤、長輩、被騙的人：靠太近就繞開
  #avoidFragile(dt) {
    for (const o of this.s.crowd.list) {
      if (!this.#frail(o)) continue;
      const dx = this.gp.x - o.pos.x, dz = this.gp.z - o.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.95 && d > 1e-3) { this.gp.x += (dx / d) * (0.95 - d) * Math.min(1, dt * 10); this.gp.z += (dz / d) * (0.95 - d) * Math.min(1, dt * 10); }
    }
  }
  #rampEnd() {
    const a = this.a, s = this.s, c = this.c;
    const posts = Math.max(0, this.#downPosts() - this.posts0);
    const hit = this.hitN;
    const bits = [posts && `撞倒紅龍柱 ${posts} 支`, hit > 0 && `頂撞來賓及同仁 ${hit} 人`].filter(Boolean);
    a.log('goat_loose', `山羊（耳標 ${TAG}）${{ rope: '牽繩經行員解開後', shot: '遭防身用品擊中未受傷，受驚後', owner: '因飼主倒地受驚，' }[this.why] ?? '受驚後掙脫牽繩'}於營業廳奔跑${bits.length ? '，' + bits.join('、') : ''}，${s.crowd.list.includes(c) ? '經飼主帶回' : '之後自行離開營業廳'}${this.#ate()}`, { boss: 2 });
    this.gs = 'lead'; this.caught = false; this.leaving = true;
    if (s.crowd.list.includes(c)) {
      const en = s.branch.anchors.entrance;
      c.speed = 1.3; c.state = 'leaving_out';
      c.goTo([...s.crowd.route(c.pos, V(0.3, -12.4)), en, s.branch.anchors.outside, V(13, -19)], () => s.crowd.remove(c));
      a.say(c, 'goat.sorry', { urgent: false });
    }
    a.finish(this, this.why === 'rope' ? 'loose' : 'angry');
  }

  #removeGoat() { this.a.remove(this.goat); this.a.remove(this.rope?.g); this.goatGone = true; }
  lingering() { return !this.goatGone; }
  dispose() { this.#clearKnot(); if (!this.goatGone) this.#removeGoat(); }
}
Goat.prototype.exclusive = true;
const DOOR = V(0.4, -13.3);
const v = new THREE.Vector3(), hitAt = new THREE.Vector3();
