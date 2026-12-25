// 搶匪抽號碼牌：頭套男衝進來喊搶劫，警衛請他先抽號碼牌。他乖乖坐著等，輪到他照大額提款流程辦。
// 玩家可以：照流程辦（餘額只有 87 元）、蓋退件章叫他補影本（他真的會再來一次）、按警鈴（員警到場也抽號碼牌陪他等）。
// 放著不管：他等太久，自己去對面那家。
// 他拿的是一看就知道是玩具的水槍，整段沒有任何真的搶劫手法。
import * as THREE from 'three';
import { V, mat, mesh, canvasTex, flatSheet, FONT } from './util.js';
import { T } from './lines.js';
import { makeStampMark } from '../props.js';

const SHOUT_AT = V(1.3, -6.9);
const BALANCE = 87;

// 黑色頭套：一顆挖掉眼睛那一條的球，套在頭上
function balaclava() {
  const g = new THREE.SphereGeometry(1, 26, 18).toNonIndexed();
  const p = g.attributes.position, keep = [];
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    if (cz > 0.5 && cy > -0.06 && cy < 0.36 && Math.abs(cx) < 0.74) continue; // 眼睛那一條
    for (let k = 0; k < 3; k++) keep.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat(0x17181b, 0.95, 0, { side: THREE.DoubleSide }));
  m.scale.set(0.128, 0.146, 0.132); m.position.set(0, 0.012, -0.004);
  m.castShadow = true;
  // 頭頂一顆毛球，遠遠就認得出來
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat(0x2a2c31, 1));
  pom.position.y = 1.02; m.add(pom);
  return m;
}

// 螢光綠的玩具水槍
function toyGun() {
  const g = new THREE.Group();
  const green = mat(0x49d23c, 0.45), orange = mat(0xff7a1a, 0.5);
  g.add(mesh(new THREE.BoxGeometry(0.035, 0.05, 0.17), green, 0, 0.02, 0.07));
  g.add(mesh(new THREE.BoxGeometry(0.03, 0.09, 0.04), green, 0, -0.035, 0.01));
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8).rotateX(Math.PI / 2), orange, 0, 0.025, 0.175));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 10), mat(0x66c8ff, 0.2, 0, { transparent: true, opacity: 0.75 }), 0, 0.075, 0.04)); // 水箱
  g.rotation.x = Math.PI / 2; g.position.set(0, -0.11, 0.04); g.scale.setScalar(1.7);
  return g;
}

function idTexture() {
  return canvasTex(344, 216, (g, w, h) => {
    g.fillStyle = '#e6eef2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f6b4d'; g.fillRect(0, 0, w, 40);
    g.fillStyle = '#fff'; g.font = `900 22px ${FONT}`; g.textBaseline = 'middle'; g.fillText('桂圓國民身分證', 12, 21);
    // 大頭照：也戴著頭套
    g.fillStyle = '#fff'; g.fillRect(14, 54, 118, 148); g.strokeStyle = '#8fa3b5'; g.lineWidth = 3; g.strokeRect(14, 54, 118, 148);
    g.save(); g.beginPath(); g.rect(14, 54, 118, 148); g.clip();
    g.fillStyle = '#6f8f7a'; g.beginPath(); g.arc(73, 214, 56, 0, 7); g.fill();
    g.fillStyle = '#17181b'; g.beginPath(); g.ellipse(73, 118, 36, 44, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(73, 70, 9, 0, 7); g.fill();
    g.fillStyle = '#e3bd9f'; g.fillRect(48, 106, 50, 15);
    g.fillStyle = '#222'; g.beginPath(); g.arc(61, 114, 3.4, 0, 7); g.arc(85, 114, 3.4, 0, 7); g.fill();
    g.restore();
    g.fillStyle = '#26303a'; g.font = `800 19px ${FONT}`;
    g.fillText('姓名　王大明', 146, 74); g.fillText('出生　78.03.12', 146, 108); g.fillText('性別　男', 146, 142);
    g.fillStyle = 'rgba(200,30,40,0.3)'; g.font = `900 24px ${FONT}`; g.save(); g.translate(240, 180); g.rotate(-0.2); g.fillText('遊戲道具', -40, 0); g.restore();
  });
}

function formTexture(second) {
  return canvasTex(320, 440, (g, w, h) => {
    g.fillStyle = '#fdfbf4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#9a3412'; g.fillRect(0, 0, w, 56);
    g.fillStyle = '#fff'; g.font = `900 30px ${FONT}`; g.textBaseline = 'middle'; g.fillText('大額提款單', 16, 30);
    g.strokeStyle = '#9a3412'; g.lineWidth = 2; g.font = `800 20px ${FONT}`;
    [['戶名', '王大明'], ['金額', '全部'], ['用途', '搶劫'], ['附件', second ? '證件影本 1 份' : '（無）']].forEach(([k, v], i) => {
      const y = 76 + i * 62;
      g.strokeRect(16, y, w - 32, 62); g.strokeRect(16, y, 84, 62);
      g.fillStyle = '#9a3412'; g.fillText(k, 30, y + 32);
      g.fillStyle = '#1d2a36'; g.font = `700 26px ${FONT}`; g.fillText(v, 114, y + 32); g.font = `800 20px ${FONT}`;
    });
    g.strokeStyle = '#d7141a'; g.lineWidth = 3; g.strokeRect(w - 138, h - 104, 118, 84);
    g.fillStyle = '#d7141a'; g.font = `800 17px ${FONT}`; g.fillText('櫃員核章處', w - 126, h - 62);
  });
}

export class Robber {
  constructor(a) { this.a = a; this.s = a.s; this.visit = 0; this.officers = []; this.props = []; }

  begin() { this.#enter(false); }
  get offstage() { return this.away; } // 被退件、回去補影本：他不在場

  // 他是誰：給之後武器線接（例如看到玩家也有槍）
  actors() { return [this.c && { person: this.c.person, role: 'robber', customer: this.c }, ...this.officers.map((o) => ({ person: o.p, role: 'police' }))].filter(Boolean); }

  #enter(second) {
    const a = this.a, s = this.s;
    this.visit++; this.second = second; this.phase = 'rush'; this.waitT = 0; this.cutSaid = false; this.rejected = false; this.gone = false;
    const c = this.c = a.customer(this, {
      title: '大額提款', who: '戴頭套的大哥', arch: 'student', emo: '裝沒事', amount: '全部', run: !second, reg: ['王大明', 78, '78/03/12'], look: { female: false }, // 跟下面證件上寫的一樣
      open: T(second ? 'robber.open2' : 'robber.open'), ask: T('robber.ask'),
    });
    c.person._model.head.add(balaclava());
    c.person._model.arms[1].hand.add(toyGun());
    c.idleAction = 'ticket';
    if (second) { a.jump(c); return; } // 第二次來：照一般人進門、抽號、坐下
    // 第一次：衝到大廳中間喊搶劫
    c.state = 'ab_scene';
    const en = s.branch.anchors.entrance;
    c.goTo([V(c.pos.x * 0.3, -16), en, ...s.crowd.route(en, SHOUT_AT)], () => this.#shout(), { run: true });
    s.audio.play('door_chime', { at: { x: 0, y: 2.5, z: -13.8 }, volume: 0.6 });
  }

  #shout() {
    const a = this.a, s = this.s, c = this.c;
    if (this.gone) return;
    c.face(0); c.person.setAction('angry_point'); c.person.setExpression('angry');
    a.say(c, 'robber.shout');
    // 沒有人理他：最近的兩個人抬頭看一眼，繼續滑手機
    const lookers = a.near(c.pos, 7, 2);
    for (const o of lookers) { o.person.lookAt(a.head(c)); a.later(2.6, () => o.person.lookAt(null)); }
    a.later(2.0, () => { if (lookers[0] && !this.gone) a.say(lookers[0], 'robber.queue'); });
    const g = a.guardTake();
    this.shouted = true;
    const goKiosk = () => {
      if (this.gone || this.phase !== 'rush') return; // 看到你拿槍，已經自己去抽號碼牌了
      a.say(c, 'robber.oh');
      c.person.setExpression('neutral');
      a.later(1.2, () => this.#toKiosk());
    };
    if (g) {
      a.move(g, [c.pos.clone().add(V(0.95, -0.7))], 2.2, () => {
        if (this.gone) { a.guardHome(); return; }
        g.group.rotation.y = Math.atan2(c.pos.x - g.group.position.x, c.pos.z - g.group.position.z);
        g.setAction('point_down'); g.setAction('talk');
        a.say('guard', 'robber.guard');
        a.later(2.4, () => { goKiosk(); a.guardHome(); });
      }, 'idle');
    } else {
      a.later(3.6, () => { if (lookers[1] ?? lookers[0]) a.say(lookers[1] ?? lookers[0], 'robber.queue2'); });
      a.later(5.6, goKiosk);
    }
  }

  #toKiosk() {
    const s = this.s, c = this.c, k = s.branch.anchors.ticketMachine;
    if (this.gone || this.phase !== 'rush') return;
    this.phase = 'kiosk';
    c.goTo(s.crowd.route(c.pos, k), () => {
      s.audio.play('ticket_print', { at: { x: k.x, y: 1.1, z: k.z } });
      c.person.setAction('ticket');
      this.a.jump(c);
      this.a.later(1.3, () => this.#toSeat());
    });
  }

  #toSeat() {
    const s = this.s, c = this.c;
    if (this.gone || c.state !== 'ab_scene') return;
    const seat = c.seat;
    c.state = 'entering'; this.phase = 'wait';
    c.goTo(s.crowd.route(c.pos, seat ? seat.pos : V(0, -8.6)), () => {
      c.state = 'waiting';
      if (seat) c.face(seat.face);
      c.person.setAction('ticket');
      s.crowd.onSeated?.(c);
    });
  }

  tick(dt) {
    const a = this.a, s = this.s, c = this.c;
    for (const o of this.officers) this.#tickOfficer(o, dt);
    if (this.over || this.gone || !c) return;
    if (!s.crowd.list.includes(c)) { this.#left('gone'); return; } // 被別的系統帶走（打烊散場、被打跑）
    if (c.state === 'leaving' || c.state === 'leaving_out') { if (!this.rejected && s.svc?.customer !== c && this.a.mySvc?.customer !== c) this.#left('gone'); return; }
    this.#seeGun();
    if (this.second && this.phase === 'rush' && c.state === 'waiting') this.phase = 'wait';
    if (this.phase === 'wait' && c.state === 'waiting') {
      this.waitT += dt;
      if (!this.cutSaid && this.waitT > 14) {
        this.cutSaid = true;
        const n = a.near(c.pos, 4, 1)[0];
        if (n) { a.say(n, 'robber.cut', { urgent: false }); n.person.lookAt(a.head(c)); a.later(2.5, () => n.person.lookAt(null)); }
      }
      if (this.waitT > 170 || (s.phase !== 'shift' && this.waitT > 2)) {
        // 沒人叫他：等太久，自己走
        a.say(c, 'robber.bored');
        c.person.setAction('check_watch');
        this.gone = true;
        a.later(2.2, () => {
          if (c.dead || this.over) return; // 話才說完就倒下了：由 onDead 收場，不記成自行離去
          s.crowd.leave(c, { angry: false });
          a.log('robber', `來賓 ${a.nameOf(c)} 進門表明搶劫，經警衛引導抽號碼牌候位，因等候逾時自行離去，稱將改往他行`);
          this.#escort();
          a.finish(this, 'bored');
        });
      }
    }
  }

  // 看到你手上也有槍：以為是同行。不喊了，乖乖去抽號碼牌、坐好等叫號
  #seeGun() {
    const a = this.a, s = this.s, c = this.c, gun = s.react.mayhem.weapons?.cur;
    if (this.too || (gun !== 'pistol' && gun !== 'shotgun') || s.react.mayhem.bodies.busy(c.person)) return;
    const shouting = c.state === 'ab_scene' && this.phase === 'rush' && this.shouted, waiting = c.state === 'waiting', window = s.svc?.customer === c && s.svc.arrived;
    if (!(shouting || waiting || window) || c.pos.distanceTo(s.player.pos) > 11) return;
    this.too = true;
    a.stage.watch(c.person, 3);
    c.person.setExpression('shocked');
    if (shouting) c.person.setAction('hands_up');
    a.say(c, 'robber.too');
    a.log('robber_too', `來賓 ${a.nameOf(c)} 見行員亦持有防身用品，誤認為同業，改為安靜候位`);
    a.later(2.6, () => { if (c.dead || this.gone) return; c.person.setExpression('neutral'); if (shouting && this.phase === 'rush') this.#toKiosk(); });
  }

  // 他倒下了：陪他等的員警收隊（看到是你開槍的話，會先由 handOver 交給派出所那邊）
  onDead() {
    this.gone = true;
    this.alarmSeq?.cancel();
    this.#escort();
    if (!this.over) this.a.log('robber', '表明搶劫之來賓服務提前終止，搶案結案，存款餘額 87 元未提領');
  }
  extras() { return this.officers.filter((o) => o.state !== 'done').map((o) => ({ person: o.p, kind: 'police' })); }
  handOver() {
    const list = this.officers.filter((o) => o.state !== 'done' && o.p.group.position.z > -13.4);
    if (!list.length) return [];
    this.alarmSeq?.cancel();
    for (const o of list) { this.#standUp(o); o.state = 'done'; this.a.stage.stop(o.p); this.a.actors.delete(o.p); o.p.setAction('idle'); }
    this.officers = this.officers.filter((o) => !list.includes(o));
    return list.map((o) => o.p);
  }
  #standUp(o) { if (!o.seat) return; o.p.group.position.set(o.seat.pos.x, 0, o.seat.pos.z); o.p.sitHeight = 0; o.seat.taken = null; o.seat = null; }

  // ---------- 輪到他 ----------
  onCalled(svc) {
    svc.steps = this.second ? ['id', 'stamp', 'give'] : ['ask', 'id', 'stamp', 'give'];
    svc.acct = { balance: `NT$ ${BALANCE}`, tag: '往來等級：一般戶', vip: false, brokeBully: false };
    this.phase = 'called';
  }

  onArrived(svc) {
    const s = this.s, a = this.a, c = this.c;
    this.phase = 'window';
    c.person.setAction('angry_point');
    a.later(2.2, () => { if (s.svc === svc && c.person.action === 'angry_point') c.person.setAction('idle'); });
    a.k.monitor([
      `${a.nameOf(c)}　大額提款・全部`,
      `存款餘額：NT$ ${BALANCE}`,
      '!用途（客戶自述）：搶劫',
      '👉 大額提款：關懷提問、核對證件、提款單核章',
    ]);
    // 證件照也戴著頭套；單子是大額提款單
    const id = svc.items.idcard, form = svc.items.form;
    if (id) { const o = flatSheet(0.086, 0.054, idTexture()); o.position.y = 0.0046; id.add(o); }
    if (form) { const o = flatSheet(0.16, 0.22, formTexture(this.second)); o.position.y = 0.0036; form.add(o); this.formAt = form.position.clone(); }
  }

  #prop(o) { this.s.scene.add(o); this.s.dynamic.push(o); this.props.push(o); } // 跟著桌上的東西一起收

  use(id, h) {
    const s = this.s, c = this.c, svc = s.svc;
    if (this.over || !c) return false;
    if (id === 'alarm_btn' && !this.alarmed && !this.gone && s.phase === 'shift') { this.#alarm(); return true; }
    if (svc?.customer !== c || !svc.arrived || this.rejected) return false;
    const held = s.held?.kind;
    if (id === 'form' && held === 'reject_stamp') {
      s.player.playHands('stamp', 0.4); s.audio.play('stamp');
      const m = makeStampMark('退件'), f = this.formAt ?? svc.items.form?.position;
      if (f) { m.position.set(f.x + 0.02, f.y + 0.006, f.z + 0.04); this.#prop(m); }
      this.a.k.drop();
      this.#reject(svc);
      return true;
    }
    if (id === 'customer' && (held === 'stamp' || held === 'reject_stamp')) {
      s.player.playHands('stamp', 0.4); s.audio.play('stamp_face', { at: this.a.head(c) });
      c.person.stampFace('退件'); c.person.hit(new THREE.Vector3(0, 0, -1), 0.4);
      this.a.k.drop();
      this.#reject(svc, true);
      return true;
    }
    return false;
  }

  // 退件：證件影本沒附。他真的回去印，印好再來抽一次號碼牌
  #reject(svc, face = false) {
    const a = this.a, s = this.s, c = this.c;
    this.rejected = true;
    const again = !this.second && !this.alarmed && s.minutes < 15 * 60 + 2;
    c.person.setAction('shrug'); c.person.setExpression('sad');
    a.say(c, again ? 'robber.reject' : 'robber.reject2');
    a.k.monitor([`${a.nameOf(c)}　大額提款`, '!退件：證件影本未附', '請客戶補齊後重新抽號', '']);
    a.later(2.6, () => { if (s.svc === svc) a.k.endService({}); });
    const where = face ? '退件章蓋於當事人額頭' : '提款單蓋退件章';
    if (this.second) a.log('robber', `搶案二度退件（${where}），當事人表示放棄`);
    else a.log('robber', `來賓 ${a.nameOf(c)} 臨櫃表明搶劫，因證件影本未附退件（${where}）${again ? '，當事人表示補件後再來' : ''}`);
    this.again = again;
  }

  onSvcEnd(svc, done) {
    const a = this.a, s = this.s, c = this.c;
    this.gone = true;
    this.#escort();
    if (this.rejected) {
      if (this.again) { this.away = true; const back = () => { const go = s.ok('robber_again'); if (!this.over && s.phase === 'shift' && s.minutes < 15 * 60 + 10 && go >= 0) { if (!go) return a.later(0.5, back); this.away = false; this.#enter(true); } else a.finish(this, 'rejected'); }; a.later(40, back); this.again = false; return; }
      a.finish(this, this.second ? 'gaveup' : 'rejected');
      return;
    }
    if (done) {
      // 照流程辦完：餘額全數提領，87 元
      const at = s.branch.anchors.docSpot;
      for (let i = 0; i < 7; i++) s.projectiles.spawn('coin', new THREE.Vector3(at.x - 0.1 + i * 0.03, at.y + 0.08, at.z - 0.05), new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.6, -0.3 - Math.random() * 0.3), { pool: 'coin', color: 0xd9b44a, ttl: 8 });
      s.audio.play('coins', { at });
      a.say(c, 'robber.paid', { delay: 1.5 });
      a.log('robber', `來賓 ${a.nameOf(c)} 臨櫃表明搶劫，依大額提款流程完成關懷提問及證件核對，提領存款餘額 ${BALANCE} 元`);
      a.finish(this, 'served');
    } else if (c.state === 'w2') {
      a.log('robber', `來賓 ${a.nameOf(c)} 臨櫃表明搶劫，經轉介 2 號櫃檯續辦`);
      a.finish(this, 'shoved');
    } else {
      a.log('robber', `來賓 ${a.nameOf(c)} 臨櫃表明搶劫，候辦逾時離去`);
      a.finish(this, 'ignored');
    }
  }

  #left(why) {
    this.gone = true;
    this.#escort();
    this.a.log('robber', '表明搶劫之來賓未及辦理即離開營業廳');
    this.a.finish(this, why);
  }

  // ---------- 按警鈴：員警到場，也抽號碼牌陪他等 ----------
  #alarm() {
    const a = this.a, s = this.s, c = this.c;
    this.alarmed = true;
    s.player.playHands('press');
    const bell = s.audio.loop?.('alarm_bell', { volume: 0.8 });
    a.later(3.2, () => bell?.stop?.(0.4));
    a.log('robber_alarm', '按下警民連線按鈕。員警到場確認當事人已抽號碼牌，依序候位，俟其辦畢帶回');
    const atWindow = () => s.svc?.customer === c || c.state === 'called' || c.state === 'at_window';
    for (let i = 0; i < 2; i++) {
      const p = a.actor({ seed: 4300 + i * 7, role: 'police' }, 'police');
      p.group.position.set(i ? 0.8 : -0.5, 0, -17.5 - i);
      this.officers.push({ p, i, state: 'in' });
    }
    const [o1, o2] = this.officers;
    const en = s.branch.anchors.entrance;
    this.alarmSeq = a.seq([
      2.2,
      (next) => {
        const to = atWindow() ? V(0.9, -2.6) : c.pos.clone().add(V(0.2, -1.2));
        a.move(o2.p, [en, ...s.crowd.route(en, to.clone().add(V(1.0, -0.2)))], 3.6, null, 'hands_hips', { run: true });
        a.move(o1.p, [en, ...s.crowd.route(en, to)], 3.8, next, 'angry_point', { run: true });
      },
      () => { o1.p.group.rotation.y = Math.atan2(c.pos.x - o1.p.group.position.x, c.pos.z - o1.p.group.position.z); a.say({ person: o1.p, name: '陳警員' }, 'robber.police1'); },
      2.4,
      () => { if (!this.gone) { c.person.setAction('wave'); a.say(c, 'robber.me'); } },
      2.6,
      () => { o1.p.setAction('idle'); a.say({ person: o1.p, name: '陳警員' }, 'robber.police2'); if (!this.gone && c.state === 'waiting') c.person.setAction('ticket'); },
      2.4,
      () => {
        if (this.gone) return this.#escort();
        // 兩位員警也去抽號碼牌，回來坐他旁邊
        const k = s.branch.anchors.ticketMachine;
        for (const o of this.officers) {
          o.state = 'kiosk';
          a.move(o.p, s.crowd.route(o.p.group.position, k.clone().add(V(o.i * 0.5, 0.3))), 1.5, () => {
            s.audio.play('ticket_print', { at: { x: k.x, y: 1.1, z: k.z } });
            a.later(1 + o.i * 0.6, () => { if (o.state === 'kiosk') this.#sit(o); });
          }, 'ticket');
        }
      },
    ]);
  }

  #sit(o) {
    const s = this.s, a = this.a;
    if (this.gone || o.state !== 'kiosk') return this.#escort();
    const c = this.c;
    const free = s.branch.anchors.seats.filter((x) => !x.taken && s.crowd.sitSpot(x)).sort((p, q) => p.pos.distanceTo(c.pos) - q.pos.distanceTo(c.pos))[0];
    o.state = 'toSeat';
    if (!free) { a.move(o.p, s.crowd.route(o.p.group.position, c.pos.clone().add(V(o.i ? 0.9 : -0.9, -0.9))), 1.4, () => { o.state = 'stand'; }, 'arms_crossed'); return; }
    free.taken = o; o.seat = free;
    a.move(o.p, s.crowd.route(o.p.group.position, free.pos), 1.4, () => {
      if (o.state !== 'toSeat') return;
      const spot = s.crowd.sitSpot(free);
      o.p.group.position.set(spot.x, 0, spot.z); o.p.group.rotation.y = free.face; o.p.sitHeight = spot.height;
      o.p.setAction('sit_ticket'); o.state = 'sit';
    }, 'idle');
  }

  #tickOfficer(o) {
    // 走到一半他就離開了：站起來跟出去（#escort 會處理）
    if (o.state === 'out' && !this.a.stage.moving(o.p) && o.p.group.position.z < -17) { this.a.dismiss(o.p); o.state = 'done'; }
  }

  // 他要走了：員警起身，跟著一起出去
  #escort() {
    const a = this.a, s = this.s;
    const live = this.officers.filter((o) => o.state !== 'out' && o.state !== 'done');
    if (!live.length) return;
    for (const o of live) {
      this.#standUp(o);
      o.state = 'out';
      const en = s.branch.anchors.entrance;
      a.later(0.8 + o.i * 0.5, () => o.state === 'out' && a.move(o.p, [...s.crowd.route(o.p.group.position, V(o.i ? 0.7 : -0.7, -12.4)), en, V(o.i ? 1.2 : -1.2, -18.5)], 1.6, null, 'idle'));
    }
    if (!this.c?.dead) a.say({ person: live[0].p, name: '陳警員' }, 'robber.police3', { delay: 0.6 });
    if (this.c && s.crowd.list.includes(this.c)) a.say(this.c, 'robber.ok', { delay: 2.2, urgent: false });
  }

  lingering() { return this.officers.some((o) => o.state !== 'done'); }

  dispose() {
    for (const o of this.officers) { if (o.seat) o.seat.taken = null; this.a.dismiss(o.p); }
    this.officers.length = 0;
  }
}
Robber.prototype.exclusive = true;
