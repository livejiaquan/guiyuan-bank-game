import { prepPerson } from './quality.js';
// 一班的遊戲邏輯：14:00 → 15:30 叫號辦業務、反擊、同事主管、鐵門、抓帳、結局。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';
import { WINDOWS_X, COUNTER_TOP, drawMonitor, drawMemo, STAFF_PASS } from '../scene/branch.js';
import { STEP_DEFS, deskItemsFor, bizOf, accountInfoFor, openingLineFor, askReplyFor, roastLineFor } from './events.js';
import { ERRANDS } from './errands.js';
import { Reactions } from './reactions.js';
import { Ledger, witness } from './ledger.js';
import { SOUND_NAMES } from '../audio/sfx.js';
import { makeTicket, makeStampProp, makePassbook, makeIdCard, makeForm, makeCash, makeCoin, makeStampMark, makeDmFlyer, makeBentoBox } from './props.js';

const START = 14 * 60, CLOSE = 15 * 60 + 30;

const SEC_PER_MIN = 6.6; // 90 遊戲分鐘 ≈ 10 分鐘
const REACH = 2.5;

const EMO_GROUP = {
  聲音越來越大: 'cust_angry', 理直氣壯: 'cust_angry', 一臉不耐煩: 'cust_angry',
  小聲但很急: 'cust_urgent', 笑得很客氣但很堅持: 'cust_polite', 裝沒事: 'cust_calm',
  眼眶紅紅的: 'cust_sad', 快哭出來: 'cust_sad',
};
const EMO_FACE = {
  聲音越來越大: 'angry', 理直氣壯: 'smug', 一臉不耐煩: 'bored', 小聲但很急: 'shocked',
  笑得很客氣但很堅持: 'forced_smile', 裝沒事: 'neutral', 眼眶紅紅的: 'sad', 快哭出來: 'crying',
};
const PATIENCE = { 聲音越來越大: 38, 理直氣壯: 42, 一臉不耐煩: 40, 小聲但很急: 46, 笑得很客氣但很堅持: 60, 裝沒事: 58, 眼眶紅紅的: 70, 快哭出來: 70 };

const RUSHER_EVENT = {
  id: 'R1529', core: 'R', cat: '存提匯款與票據', title: '15:29 衝進來要存錢', who: '15:29 衝刺哥', arch: 'rusher', emo: '理直氣壯', amount: '',
  text: '鐵門要拉了，他衝進來說要存錢、開戶、順便換日幣，「很快的！」', protected: false,
  choices: {
    professional: { text: '收件，加班確定', fx: { san: -8, complaint_risk: -5, boss: 3, performance: 2, accuracy: 0, conscience: 2 } },
    fantasy: { text: '拉下鐵門，讓他跟鐵門合照', fx: { san: 18, complaint_risk: 12, boss: -2, performance: 0, accuracy: 0, conscience: 0, fun: 25 } },
    lazy_or_risky: { text: '裝沒看到，請警衛擋門', fx: { san: 4, complaint_risk: 8, boss: 0, performance: 0, accuracy: 0, conscience: -2 } },
  },
};

const COIN_SPOTS = [
  { pos: [1.55, 0.44, 1.3], where: '垃圾桶裡' },
  { pos: [-3.25, 0.012, 1.55], where: '珮珮姐椅子底下' },
  { pos: [2.95, 0.012, 3.75], where: '補登機旁邊' },
  { pos: [4.25, 0.012, 4.1], where: '飲水機底下' },
  { pos: [6.2, 0.012, 3.9], where: '金庫門前' },
  { pos: [-1.9, 0.012, 0.95], where: '櫃檯下面' },
];

class Walker {
  constructor(person) { this.person = person; this.path = []; this.speed = 1.3; this.cb = null; this.after = 'idle'; }
  go(points, cb, after = 'idle') { this.path = points.map((p) => p.clone()); this.cb = cb; this.after = after; this.person.setAction('walk'); }
  update(dt, t) {
    const g = this.person.group;
    if (this.path.length) {
      const tg = this.path[0], dx = tg.x - g.position.x, dz = tg.z - g.position.z, d = Math.hypot(dx, dz);
      if (d < 0.06) {
        this.path.shift();
        if (!this.path.length) { this.person.setAction(this.after); const cb = this.cb; this.cb = null; cb?.(); }
      } else {
        const s = Math.min(d, this.speed * dt);
        g.position.x += (dx / d) * s; g.position.z += (dz / d) * s;
        this.yaw = Math.atan2(dx, dz);
      }
    }
    if (this.yaw !== undefined) {
      let dy = this.yaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      g.rotation.y += dy * Math.min(1, dt * 8);
    }
    this.person.update(dt, t);
  }
}

export class Shift {
  constructor(k) {
    Object.assign(this, k); // scene, camera, branch, player, crowd, deck, audio, voice, hud, projectiles, money, onEnd
    this.ray = new THREE.Raycaster();
    this.tmp = new THREE.Vector3();
    this.dynamic = []; // 桌上客人的東西（可互動）
    this.timeScale = 1;
    this.slowmo = 0;
    this.ledger = new Ledger(() => this.minutes ?? START); // 今天真的發生了什麼（取代理智／爽度量表）
    this.#setupStaff();
    // 世界對亂玩的反應（個性看不到，只看得到人的反應）
    this.react = new Reactions(this, {
      applyFx: (fx) => this.#applyFx(fx),
      endService: (o) => this.#endService(o),
      highlight: (text, fx) => { this.#scheduleSnap(text, 0.15); this.#fantasy(text, fx); },
      monitor: (lines) => this.#monitor(lines),
      leds: () => this.#leds(),
      coworkerHelp: () => { this.helpTimer = 15; this.helpTick = 2; setTimeout(() => this.coworker.setAction('idle'), 1600); },
      bossReturn: (ms) => this.#bossReturn(ms),
    });
    this.projectiles.onHit = (p, t, dir) => this.#onHit(p, t, dir);
    this.player.onAction = (a) => this.#onAction(a);
    this.player.onTap = (nx, ny, cx, cy) => this.tapAt(nx, ny, cx, cy);
    this.voice.subtitle = (who, text, sec) => this.hud.subtitle(who, text, sec);
    // 下一個要點的東西：發光脈動圈
    const rc = document.createElement('canvas'); rc.width = rc.height = 128;
    { const g = rc.getContext('2d'); g.lineWidth = 12; g.strokeStyle = '#ffd21f'; g.shadowColor = '#ffd21f'; g.shadowBlur = 14; g.beginPath(); g.arc(64, 64, 44, 0, Math.PI * 2); g.stroke(); }
    this.ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(rc), depthTest: false, transparent: true }));
    this.ring.renderOrder = 20; this.ring.visible = false;
    this.scene.add(this.ring);
    this.isTouch = matchMedia('(pointer: coarse)').matches;
  }

  // 手機：直接點畫面上的東西。回傳 true 表示點到了可以操作的東西
  tapAt(nx, ny, cx, cy) {
    if (this.phase === 'ended' || !this.player.enabled) return false;
    this.#hover({ x: nx, y: ny });
    if (!this.hover && this.errand && this.#rayHitsErrand({ x: nx, y: ny })) {
      // 點到遠處的外場任務：自動走過去，到了再處理
      this.errand.walkUse = true; this.player.guide(30);
      this.hud.toast('走過去處理…（拉搖桿可以取消）');
      return true;
    }
    if (!this.hover && this.#rayHitsFar({ x: nx, y: ny })) {
      // 點到看得到、但太遠的東西：先自動走回櫃檯（到了再點一次）
      this.player.guide(30);
      this.hud.toast('太遠了，先走過去…');
      return true;
    }
    if (!this.hover) return false;
    this.lastTap = { x: cx, y: cy };
    this.#squash(this.hover.obj);
    this.#use();
    return true;
  }

  // 點到的東西壓扁再彈回
  #squash(obj) {
    if (!obj?.scale || obj.isObject3D !== true || obj.userData.squashing) return;
    const base = obj.scale.clone(); obj.userData.squashing = true;
    const t0 = performance.now();
    const tick = () => {
      const k = (performance.now() - t0) / 260;
      if (k >= 1) { obj.scale.copy(base); obj.userData.squashing = false; return; }
      const w = Math.sin(k * Math.PI) * (1 - k) * 0.5;
      obj.scale.set(base.x * (1 + w), base.y * (1 - w), base.z * (1 + w));
      requestAnimationFrame(tick);
    };
    tick();
  }

  // 在點到的位置（沒有就畫面中央）跳數字
  // 只留工作流程的小確認（「✓ 問完了」）。加分、扣分、爽度這類字一律不出現。
  #pop(text, kind = '') {
    if (!/^✓/.test(text) || /\d/.test(text)) return;
    const p = this.lastTap ?? { x: innerWidth / 2, y: innerHeight * 0.46 };
    this.hud.pop(p.x, p.y - 30, text, 'small');
  }

  // ---------- 開局 ----------
  start({ chill = false } = {}) {
    // 沒有理智、爽度、分數。san／fun／complaint／score 只是留給舊程式讀的欄位，不顯示也不影響結局。
    this.s = {
      san: 70, complaint: 0, boss: 50, perf: 0, accuracy: 70, conscience: 50, fun: 0,
      served: 0, fantasyCount: 0, scamsStopped: 0, chill, score: 0, fakesCaught: 0, bestCombo: 0,
      flawsCaught: 0, roasts: 0, shoves: 0, bentoEaten: 0, dmSold: 0, cctvUrl: null, cctvCaption: '',
      cashDiff: null, cashNote: '', auditNotes: [],
    };
    this.ledger.reset();
    // 襄理聽得到今天發生的事：客訴、或帶 boss 權重的紀錄，都會讓他走出來
    this.bossHeat = 0; this.bossLevel = 0; this.bossDue = null; this.bossWhy = null; this.bossBusy = false; this.bossWatch = 0;
    this.bossListener ??= (e) => this.#bossHears(e);
    this.ledger.listeners = (this.ledger.listeners ?? []).filter((f) => f !== this.bossListener);
    this.ledger.on(this.bossListener);
    this.react.reset(); this.combo = 0; this.stepIdle = 0; this.lastGoalKey = ''; this.fakeIntro = false; this.tutorialPicked = false;
    this.#clearErrand(); this.errandCd = 40; this.errandsDone = new Set(); this.s.errands = 0;
    this.minutes = START;
    this.phase = 'shift';
    this.svc = null;
    this.held = null;
    this.awakened = false;
    this.awakenT = 0;
    this.bentoBites = 3;
    this.micCd = 0;
    this.coworkerBusy = 0;
    this.shoveCount = 0;
    this.pendingSnap = null;
    this.afterTimers = [];
    this.nextArrival = 6;
    this.nagTimer = 18;
    this.bossTimer = 45;
    this.helpTimer = 0; this.helpTick = 0;
    this.rusher = null;
    this.ended = false;
    this.quitArmed = 0;
    if (this.branch.anchors.bento) this.branch.anchors.bento.visible = true;
    this.branch.anchors.bentoMeat?.forEach((m) => { m.visible = true; });
    if (this.branch.anchors.stamp) this.branch.anchors.stamp.visible = true;
    if (this.branch.anchors.rejectStamp) this.branch.anchors.rejectStamp.visible = true;
    if (this.branch.anchors.memoTex) drawMemo(this.branch.anchors.memoTex, 0);
    this.crowd.prefill(8);
    this.player.pos.set(0, 0, 1.05); this.player.yaw = this.isTouch ? 0.85 : 0; this.player.pitch = this.isTouch ? -0.55 : -0.2; // 手機一開始就看著叫號鈕
    this.player.enabled = true;
    this.branch.anchors.gate.set(1);
    this.#monitor(['桂圓銀行 臨櫃作業系統', '3 號櫃檯　待叫號', '今日協銷：0 / 3', '!公告：注意證件真偽與憑條塗改']);
    this.#leds();
    this.hud.stats(this.s);
    this.hud.deckBadges?.(this.bentoBites, this.s.perf);
    this.hud.queue(0, this.crowd.waiting.length);
    this.hud.task(null);
    this.ambience = this.audio.loop?.('amb_lobby', { volume: 0.55 });
    this.street = this.audio.loop?.('amb_street', { at: { x: 0, y: 1.5, z: -15 }, volume: 0.8 });
  }

  #setupStaff() {
    const x2 = WINDOWS_X[1];
    this.coworker = prepPerson(createPerson({ seed: 77, role: 'coworker', archetype: 'office', look: { hair: 'bun' } }));
    this.coworker.group.position.set(x2, 0, 1.15);
    this.coworker.group.rotation.y = Math.PI - 0.9; // 側身朝向 3 號，方便你看到她在滑手機
    this.coworker.setAction('phone');
    this.coworker.setExpression('bored');
    this.scene.add(this.coworker.group);

    this.boss = prepPerson(createPerson({ seed: 12, role: 'boss' }));
    this.boss.group.position.copy(this.branch.anchors.bossOffice);
    this.boss.group.rotation.y = Math.PI;
    this.boss.setAction('arms_crossed');
    this.scene.add(this.boss.group);
    this.bossWalker = new Walker(this.boss);
    this.bossState = 'office';

    this.guard = prepPerson(createPerson({ seed: 5, role: 'guard' }));
    this.guard.group.position.set(3.3, 0, -12.7);
    this.guard.group.rotation.y = -0.4;
    this.guard.setAction('arms_crossed');
    this.scene.add(this.guard.group);
  }

  // ---------- 每幀 ----------
  update(rawDt, t) {
    if (this.pendingSnap && this.pendingSnap.t > 0) this.pendingSnap.t -= rawDt;
    if (this.afterTimers?.length) {
      for (let i = this.afterTimers.length - 1; i >= 0; i--) {
        this.afterTimers[i].t -= rawDt;
        if (this.afterTimers[i].t <= 0) {
          const fn = this.afterTimers.splice(i, 1)[0].fn;
          fn?.();
        }
      }
    }
    if (this.micCd > 0) this.micCd -= rawDt;
    if (this.awakenT > 0) {
      this.awakenT -= rawDt;
      if (this.awakenT <= 0) this.hud.toast('桂圓覺醒結束，恢復社畜狀態');
    }
    if (this.coworkerBusy > 0) {
      this.coworkerBusy -= rawDt;
      if (this.coworkerBusy <= 0) this.coworker.setAction('phone');
    }
    if (this.slowmo > 0) { this.slowmo -= rawDt; this.timeScale = this.slowmo > 0 ? 0.28 : 1; if (this.slowmo <= 0) this.audio.play('slowmo_out'); }
    const dt = rawDt * this.timeScale;
    const playing = this.phase !== 'ended';
    if (playing && this.phase !== 'audit') this.#tickClock(dt);
    if (this.phase === 'audit') this.#tickAudit(dt, t);

    this.crowd.update(dt, t);
    this.ledger.tick();
    this.react.tick(dt);
    this.coworker.update(dt, t);
    this.bossWalker.update(dt, t);
    this.guard.update(dt, t);
    this.projectiles.update(dt);
    this.money.update(dt);
    this.voice.update(dt);
    this.hud.update(rawDt);
    this.#tickGate(dt);
    if (this.phase === 'ended') return;

    this.#tickService(dt);
    this.#tickErrand(dt);
    this.#tickStaff(dt);
    this.#tickArrivals(dt);
    this.#tickHold(t);
    this.#hover();
    this.#autoTarget(dt);
    if (this.quitArmed > 0) this.quitArmed -= rawDt;
    // 人物看向玩家
    const eye = this.camera.position;
    if (this.svc?.customer.state === 'at_window') this.svc.customer.person.lookAt(eye);
    this.guard.lookAt(this.svc?.customer.pos ? this.tmp.copy(this.svc.customer.pos).setY(1.5) : null);
  }

  #tickClock(dt) {
    this.minutes += dt / SEC_PER_MIN;
    const late = this.minutes >= 15 * 60 + 15;
    this.hud.clock(Math.min(this.minutes, CLOSE), late);
    if (Math.floor(this.minutes) !== this.lastMin) { this.lastMin = Math.floor(this.minutes); this.#leds(); }
    if (this.phase === 'shift' && this.minutes >= 15 * 60 + 27.5 && !this.rusher) this.#spawnRusher();
    if (this.phase === 'shift' && this.minutes >= CLOSE) this.#closeShop();
    if (this.phase === 'closing' && !this.svc && this.closingT !== undefined) {
      this.closingT -= dt;
      if (this.closingT <= 0) this.#startAudit();
    }
  }

  #tickArrivals(dt) {
    if (this.phase !== 'shift') return;
    this.nextArrival -= dt;
    if (this.nextArrival <= 0) {
      const lateness = (this.minutes - START) / (CLOSE - START);
      this.nextArrival = THREE.MathUtils.lerp(34, 18, lateness) * (0.7 + Math.random() * 0.6);
      if (this.crowd.list.length < 15) {
        this.crowd.arrive(this.deck.draw({ late: lateness > 0.6 }));
        this.audio.play('door_chime', { at: { x: 0, y: 2.5, z: -13.8 }, volume: 0.6 });
      }
    }
    this.hud.queue(this.s.served, this.crowd.waiting.length);
  }

  // ---------- 叫號與服務 ----------
  #callNext() {
    if (this.phase === 'audit') return;
    if (this.react.onCallPress()) { this.audio.play('number_beep'); this.player.playHands('press'); return; }
    const c = this.crowd.callNext();
    this.audio.play('dingdong');
    this.audio.play('number_beep', { at: { x: 0, y: 3, z: -0.3 } });
    this.player.playHands('press');
    if (!c) return;
    this.#leds();
    setTimeout(() => this.voice.say({ key: `call_${c.number}`, name: '叫號廣播', text: `來賓，A${c.number}號，請到，3號櫃檯。`, display: `來賓 A${c.number} 號，請到 3 號櫃檯` }), 900);
    if (this.s.served === 0 && !this.tutorialPicked) {
      // 第一位當教學：步驟少、不是需要保護的客人
      this.tutorialPicked = true;
      for (let i = 0; i < 60; i++) { const e = this.deck.draw(); const st = this.deck.stepsFor(e); if (!e.protected && st.length <= 3 && st.includes('id')) { c.event = e; break; } }
    }
    const steps = c.event === RUSHER_EVENT ? ['ask', 'id', 'count', 'stamp', 'give'] : this.deck.stepsFor(c.event);
    const acct = accountInfoFor(c.event, c.number);
    let flaw = null;
    if (this.s.served >= 1 && !c.event.protected && c.event !== RUSHER_EVENT && !acct.vip && Math.random() < 0.34) {
      if (steps.includes('id') && Math.random() < 0.55) flaw = 'supermarket';
      else if (steps.includes('stamp')) flaw = 'scribble';
    }
    this.svc = {
      customer: c, event: c.event, steps, stepIndex: 0, patience: 1, arrived: false, items: {}, warned: 0,
      scamPhone: c.event.protected && c.event.cat === '關懷提問與阻詐', phoneSmashed: false,
      acct, flaw, flawState: flaw ? 'hidden' : 'none', dmPushed: false,
    };
    c.onAtWindow = () => this.#customerArrived();
    this.hud.task(this.svc);
  }

  #customerArrived() {
    const svc = this.svc; if (!svc) return;
    const c = svc.customer, e = svc.event;
    svc.arrived = true;
    svc.patienceMax = (PATIENCE[e.emo] ?? 50) * (this.minutes > 15 * 60 ? 0.8 : 1) * (this.s.chill ? 1.6 : 1);
    c.person.setExpression(EMO_FACE[e.emo] ?? 'neutral');
    c.person.setAction(svc.scamPhone ? 'phone' : 'idle');
    this.#placeItems();
    this.hud.task(svc);
    const openLine = openingLineFor(e);
    if (e.arch === 'rusher') {
      this.voice.say({ group: 'rusher', speaker: c.voice, person: c.person, name: `A${c.number}`, at: this.#head(c) });
    } else if (openLine) {
      this.voice.say({ name: `A${c.number}`, text: openLine, person: c.person, at: this.#head(c) });
    } else {
      const group = EMO_GROUP[e.emo] ?? 'cust_angry';
      this.voice.say({ group, speaker: c.voice, person: c.person, name: `A${c.number}`, at: this.#head(c) });
    }
    this.#monitor([
      `A${c.number}　${bizOf(e)}${e.amount ? '・' + e.amount : ''}`,
      `存款餘額：${svc.acct.balance}`,
      svc.acct.tag,
      `今日協銷業績：${this.s.perf} / 3`,
    ]);
    if (svc.scamPhone) svc.scamTimer = 7;
    if (this.step === 'stamp' && svc.flaw === 'scribble' && svc.flawState === 'hidden') this.#revealScribble();
  }

  #revealScribble() {
    const svc = this.svc; if (!svc || svc.flaw !== 'scribble' || svc.flawState === 'shown') return;
    svc.flawState = 'shown';
    this.audio.play('complaint_alarm', { volume: 0.45 });
    this.#pop('🚨 憑條金額塗黑亂改！拿退件章', 'bad');
    this.#monitor([
      `A${svc.customer.number}　單據異常！`,
      '!憑條大寫金額塗改（「參萬」塗改「三百萬」）',
      '!依規定金額塗改無效，不得核章',
      '👉 請拿【退件章】蓋單據（或蓋他額頭）',
    ]);
  }

  #placeItems() {
    const svc = this.svc, base = this.branch.anchors.docSpot;
    const items = deskItemsFor(svc.steps);
    const offs = { form: [0, 0, 0], idcard: [-0.2, 0.004, -0.05], passbook: [0.22, 0.006, -0.05], cash: [-0.36, 0, 0.02] };
    for (const it of items) {
      const m = it === 'idcard'
        ? makeIdCard({ flaw: svc.flaw === 'supermarket' })
        : it === 'form'
          ? makeForm({ flaw: svc.flaw === 'scribble' })
          : { passbook: makePassbook, cash: makeCash }[it]();
      const o = offs[it];
      m.position.set(base.x + o[0], base.y + o[1], base.z + o[2]);
      m.rotation.y = (Math.random() - 0.5) * 0.3;
      const label = {
        form: svc.flaw === 'scribble' ? '塗改憑條（拿退件章退回！）' : '單據（拿印章來蓋）',
        idcard: svc.flaw === 'supermarket' ? '可疑證件（好鄰居買菜卡？！）' : '查證件',
        passbook: '拿存摺',
        cash: '點鈔',
      }[it];
      m.traverse((o2) => { if (o2.isMesh) o2.userData.interact = { id: it, label }; });
      if (m.isMesh) m.userData.interact = { id: it, label };
      this.scene.add(m);
      this.dynamic.push(m);
      svc.items[it] = m;
    }
  }

  #clearItems(list = this.dynamic) {
    for (const m of list) this.scene.remove(m);
    if (list === this.dynamic) this.dynamic = [];
  }

  get step() { return this.svc?.arrived ? this.svc.steps[this.svc.stepIndex] : null; }

  #advance(msg) {
    const svc = this.svc; if (!svc) return;
    svc.stepIndex++;
    svc.patience = Math.min(1, svc.patience + 0.18);
    if (msg) this.#pop('✓ ' + msg);
    // 有在動，客人就先不催（已經拍桌的不會消氣）
    if ((svc.warned ?? 0) > 0 && svc.warned < 4 && !svc.scamPhone) svc.customer.person.setAction('idle');
    this.stepIdle = 0;
    this.hud.task(svc);
    if (this.step === 'stamp' && svc.flaw === 'scribble' && svc.flawState === 'hidden') this.#revealScribble();
    if (svc.stepIndex >= svc.steps.length) this.#finishProfessional();
  }

  #finishProfessional() {
    const svc = this.svc, c = svc.customer, e = svc.event;
    {
      const fx = e.choices.professional?.fx;
      const isSalesCat = e.cat === '外匯卡險與業績';
      this.#applyFx(fx && {
        ...fx,
        performance: isSalesCat ? 1 : 0, // 一般存提款不會自動算協銷業績，要推 DM 或辦卡險才有業績
      });
    }
    this.s.served++;
    const who = `A${c.number}`;
    this.ledger.log('served', `${who} ${bizOf(e)}辦完`, { who });
    // 辦完的聲音就是櫃檯真的會有的聲音：補摺機或收傳票
    this.audio.play(svc.steps.includes('passbook') ? 'passbook_printer' : 'paper');
    if (e.cat === '關懷提問與阻詐') {
      this.s.scamsStopped++;
      this.ledger.log('scam_stopped', `${who} 那筆${e.amount ? ' ' + e.amount : '錢'}沒有匯出去`, { who });
    }
    c.person.setExpression('happy'); c.person.setAction('wave');
    const snack = e.arch === 'grandma' || e.cat === '常客溫暖與突發';
    this.voice.say({ group: snack ? 'grandma_snack' : 'cust_thanks', speaker: c.voice, person: c.person, name: who, at: this.#head(c) });
    this.#endService({});
  }

  #endService({ angry = false, dazed = false } = {}) {
    const svc = this.svc; if (!svc) return;
    if (angry) { this.combo = 0; this.hud.combo(0); }
    this.svc = null;
    if (this.held && this.held.kind !== 'ticket') this.#drop(); // 客人走了，手上的印章／存摺放回桌上
    const old = this.dynamic; this.dynamic = [];
    setTimeout(() => this.#clearItems(old), 600); // 只清這位客人的東西，不會誤刪下一位的單據
    this.crowd.leave(svc.customer, { angry, dazed });
    this.hud.task(null);
    this.hud.stats(this.s);
    this.#monitor(['等候客人……', `今日已服務：${this.s.served} 位`, '']);
    if (svc.customer.event === RUSHER_EVENT || this.phase === 'closing') this.closingT = 2.5;
  }

  // 等得不耐煩不用條顯示：看錶 → 敲櫃檯 → 嘆氣探頭 → 拍桌 → 走人。看人就知道。
  #tickWaiting(svc) {
    const c = svc.customer, p = c.person, who = `A${c.number}`;
    const stage = svc.patience <= 0 ? 5 : svc.patience < 0.2 ? 4 : svc.patience < 0.4 ? 3 : svc.patience < 0.6 ? 2 : svc.patience < 0.8 ? 1 : 0;
    if (stage <= (svc.warned ?? 0)) return;
    svc.warned = stage;
    const soft = /眼眶|快哭|客氣|裝沒事/.test(svc.event.emo ?? '') || svc.event.protected;
    const act = (a, fb) => { if (svc.scamPhone && !svc.phoneSmashed) return; p.setAction(fb); p.setAction(a); };
    const say = (o) => this.voice.say({ speaker: c.voice, person: p, name: who, at: this.#head(c), interrupt: false, ...o });
    const one = (arr) => arr[Math.floor(Math.random() * arr.length)];
    if (stage === 1) {
      act('check_watch', 'idle');
      say({ text: one(soft ? ['不好意思，請問還要多久？', '請問……這樣資料夠嗎？'] : ['請問還要多久？', '我後面還有事欸。', '這個要弄很久嗎？']) });
    } else if (stage === 2) {
      act('tap_counter', 'arms_crossed');
      if (soft) say({ text: one(['是不是我哪裡寫錯了？', '我可以先坐著等嗎？']) });
      else say({ group: 'cust_angry' });
    } else if (stage === 3) {
      act(Math.random() < 0.5 ? 'lean_in' : 'sigh', 'arms_crossed');
      if (!soft) p.setExpression('angry');
      say({ text: one(soft ? ['我、我真的有點趕……', '還是我明天再來？'] : ['你們電腦是不是又當了？', '是卡在哪裡？我看一下。', '唉……每次來都這樣。', '前面那個也沒辦這麼久。']) });
    } else if (stage === 4) {
      if (soft) { act('sigh', 'beg'); p.setExpression('sad'); say({ text: one(['我真的不能再等了……', '拜託，可以快一點嗎？']) }); }
      else {
        act('slam_counter', 'slam_counter'); p.setExpression('furious');
        this.audio.play('slap', { at: this.#head(c) });
        say({ group: 'cust_slam', interrupt: true });
      }
    } else {
      // 等到走人。會不會客訴看人：有人摸摸鼻子走了，有人出門就打 0800
      this.#applyFx(svc.event.choices.lazy_or_risky?.fx);
      if (soft) {
        say({ text: one(['那我明天再來好了……', '沒關係，我改天再來。']), interrupt: true });
        this.ledger.log('left_waiting', `${who} 等不到，自己走了`, { who });
      } else {
        say({ group: 'cust_leave_angry', interrupt: true });
        this.ledger.complaint('等太久沒人理', { who });
        if (Math.random() < 0.5) this.ledger.later(4 + Math.random() * 5, () => this.ledger.complaint('在櫃檯等了半天沒人理，最後沒辦成', { who, via: '0800' }), 'wait_0800');
      }
      this.#endService({ angry: true });
    }
  }

  #tickService(dt) {
    const svc = this.svc;
    if (svc && !svc.arrived) {
      // 保險：叫到的人卡住（被鐵門擋、被壓扁）超過 20 秒就當他放棄
      svc.walkT = (svc.walkT ?? 0) + dt;
      if (svc.walkT > 20) {
        this.svc = null;
        this.hud.task(null);
        this.hud.toast(`A${svc.customer.number} 過號了`);
        if (svc.customer.state !== 'leaving_out') this.crowd.leave(svc.customer);
        if (this.phase === 'closing') this.closingT = 2.5;
      }
      return;
    }
    if (!svc) return;
    const c = svc.customer;
    if (svc.scamPhone && !svc.phoneSmashed) {
      svc.scamTimer -= dt;
      if (svc.scamTimer <= 0 && !this.voice.busy) { svc.scamTimer = 11; this.voice.say({ group: 'scammer_phone', name: '（客人手機傳來）', at: this.#head(c), interrupt: false }); }
    }
    svc.patience -= dt / svc.patienceMax;
    this.#tickWaiting(svc);
    // 珮珮姐被丟中後幫忙
    if (this.helpTimer > 0) {
      this.helpTimer -= dt; this.helpTick -= dt;
      const st = this.step;
      if (this.helpTick <= 0 && st && !['ask', 'give', 'passbook'].includes(st)) {
        this.helpTick = 3;
        this.audio.play(st === 'count' ? 'counting_machine' : st === 'stamp' ? 'stamp' : 'keyboard', { at: { x: -3, y: 1.1, z: 0.5 } });
        this.#advance(`珮珮姐幫你「${STEP_DEFS[st].label}」`);
      }
      if (this.helpTimer <= 0) { this.coworker.setAction('phone'); this.voice.say({ group: 'coworker_done', person: this.coworker, name: '珮珮姐', interrupt: false }); }
    }
  }

  // ---------- 互動 ----------
  #onAction(a) {
    if (this.phase === 'ended') return;
    if (a === 'pause' || a === 'unlocked') { this.onPause?.(); return; }
    if (a === 'throw') return this.#throw();
    if (a === 'quick:call') return this.#callNext();
    if (a === 'quick:mic') return this.#useMic();
    if (a === 'quick:shove') return this.#shoveToCoworker();
    if (a === 'quick:bento') return this.#useBento();
    if (a === 'quick:dm') return this.#pushDm();
    if (a === 'useRelease') return this.#release();
    if (a === 'use') return this.#use();
  }

  #hover(ndc = { x: 0, y: 0 }) {
    const cam = this.camera;
    cam.updateMatrixWorld();
    this.ray.setFromCamera(ndc, cam);
    this.ray.far = REACH;
    const objs = [...this.branch.interact, ...this.dynamic, ...(this.errand?.hits ?? [])];
    const hits = this.ray.intersectObjects(objs, true);
    let best = null;
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.interact) o = o.parent;
      if (!o) continue;
      let shown = true; for (let q = o; q; q = q.parent) if (q.visible === false) { shown = false; break; }
      if (!shown) continue; // 拿在手上而隱藏的物件（例如印章）不能再被點到
      { best = { id: o.userData.interact.id, label: o.userData.interact.label, obj: o, dist: h.distance }; break; }
    }
    // 人：射線打球（頭）
    const people = [];
    if (this.svc?.customer.state === 'at_window') people.push({ id: 'customer', p: this.svc.customer.person });
    people.push({ id: 'coworker', p: this.coworker }, { id: 'boss', p: this.boss });
    if (this.errand?.npc) people.push({ id: 'errand', p: this.errand.npc.person });
    for (const pp of people) {
      const head = pp.p.getHeadPosition(new THREE.Vector3());
      const d = this.#raySphere(head, 0.34);
      const body = this.#raySphere(this.tmp.copy(pp.p.group.position).setY(1.0), 0.38);
      const dist = Math.min(d ?? 99, body ?? 99);
      if (dist < 2.9 && (!best || dist < best.dist)) best = { id: pp.id, obj: pp.p, dist, head: d !== null };
    }
    this.hover = best;
    this.hud.hint(best ? this.#labelFor(best) : null);
  }

  #raySphere(c, r) {
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    const oc = this.tmp.copy(o).sub(c);
    const b = oc.dot(d), cc = oc.lengthSq() - r * r, h = b * b - cc;
    if (h < 0) return null;
    const t = -b - Math.sqrt(h);
    return t > 0 ? t : null;
  }

  #labelFor(h) {
    const st = this.step, held = this.held?.kind;
    switch (h.id) {
      case 'customer': {
        if (held === 'stamp' || held === 'reject_stamp') return '往他額頭蓋【退件】！';
        if (st === 'ask') return '問用途';
        if (st === 'give') return '交還';
        return '說話';
      }
      case 'coworker': return this.phase === 'audit' && this.coin?.follow ? '抓珮珮姐討回 100 元！' : '戳珮珮姐';
      case 'boss': return '跟襄理報告';
      case 'form':
        if (held === 'reject_stamp') return '蓋【退件章】退回！';
        if (held === 'stamp') return '蓋核准章';
        return this.svc?.flawState === 'shown' ? '問題單據（先拿退件章！）' : '單據（先拿印章）';
      case 'stamp': return held === 'stamp' ? '放回核准章' : '拿核准章';
      case 'reject_stamp': return held === 'reject_stamp' ? '放回退件章' : '拿【退件章】（抓包／蓋臉）';
      case 'mic': return this.svc?.arrived ? '🎤 全大廳廣播公開處刑！' : '🎤 全行廣播（催客人去ATM／虧珮珮姐）';
      case 'bento': return this.bentoBites > 0 ? `🍱 偷吃排骨便當（剩 ${this.bentoBites} 口）` : '🍱 拿起三色豆空便當盒（拿去丟人）';
      case 'shove_sign': return '👉 甩鍋給隔壁 2 號珮珮姐！';
      case 'dm_rack': return this.svc?.arrived ? '💳 硬塞信用卡／基金 DM（衝業績）' : '💳 拿協銷傳單（可丟人）';
      case 'call': return '叫號';
      case 'gate_switch': return this.branch.anchors.gate.state.open > 0.5 ? '拉下鐵捲門' : '升起鐵捲門';
      case 'coin': return this.coin?.follow ? '抓珮珮姐討回 100 元！' : '撿起 1 元';
      case 'errand': return '處理外場狀況';
      default: return h.label;
    }
  }

  #use() {
    const h = this.hover;
    if (!h) { if (this.held) this.hud.toast('右鍵／F 把手上的東西丟出去'); return; }
    const st = this.step, held = this.held?.kind, svc = this.svc;
    switch (h.id) {
      case 'call': return this.#callNext();
      case 'counter_machine': case 'cash':
        this.holding = { id: 'counter_machine', t0: performance.now() / 1000, done: false };
        return;
      case 'stamp':
        if (held === 'stamp') { this.#drop(); return; }
        return this.#pick('stamp', makeStampProp(), '核准章');
      case 'reject_stamp':
        if (held === 'reject_stamp') { this.#drop(); return; }
        return this.#pick('reject_stamp', makeStampProp({ reject: true }), '退件章');
      case 'mic': return this.#useMic();
      case 'bento': return this.#useBento();
      case 'shove_sign': return this.#shoveToCoworker();
      case 'dm_rack': return this.#pushDm();
      case 'ticket_roll': return this.#pick('ticket', makeTicket(), '號碼牌');
      case 'form':
        if (held !== 'stamp' && held !== 'reject_stamp') {
          if (svc?.flaw === 'scribble' && svc.flawState === 'hidden') { this.#revealScribble(); return; }
          this.hud.toast(svc?.flawState === 'shown' ? '單據有問題！拿紅色【退件章】蓋下去' : '先拿印章（點鈔機旁邊）');
          return;
        }
        this.player.playHands('stamp', 0.4);
        this.audio.play('stamp');
        if (held === 'reject_stamp') {
          const mark = makeStampMark('退件');
          const f = svc?.items.form;
          if (f) { mark.position.set(f.position.x + 0.02, f.position.y + 0.005, f.position.z + 0.04); this.scene.add(mark); this.dynamic.push(mark); }
          this.#drop();
          return this.#handleRejectForm();
        }
        { const mark = makeStampMark(st === 'stamp' ? '已核章' : '桂圓'); const f = svc?.items.form; if (f) { mark.position.set(f.position.x + 0.04 + Math.random() * 0.02, f.position.y + 0.004, f.position.z + 0.05); this.scene.add(mark); this.dynamic.push(mark); } }
        if (svc?.flaw) {
          this.#applyFx({ accuracy: -16, boss: -4 });
          this.combo = 0; this.hud.combo(0);
          this.hud.toast('⚠️ 瑕疵單據也蓋核准？！帳務正確度 -16', 'bad');
          svc.flaw = null; svc.flawState = 'missed';
        }
        if (st === 'stamp') { this.#advance('蓋好了'); this.#drop(); } // 蓋完自動放回，免得下一步按 E 變成蓋客人臉
        else { this.s.accuracy -= 2; this.hud.toast('蓋了一個不用蓋的章', 'bad'); }
        return;
      case 'idcard':
        this.player.playHands('grab');
        this.audio.play('paper');
        if (svc?.flaw === 'supermarket') {
          svc.flawState = 'shown';
          this.audio.play('complaint_alarm', { volume: 0.5 });
          this.#monitor([
            `身分核對：A${svc.customer.number}`,
            '!抓包：這是【好鄰居超市買菜會員卡】！',
            '!照片是一顆高麗菜，買菜紅利 87 點',
            '👉 請拿【退件章】蓋單據（或蓋他臉）退回！',
          ]);
          this.#pop('🚨 拿超市買菜卡充數！蓋退件章', 'bad');
          this.voice.say({ name: `A${svc.customer.number}`, text: '買菜會員卡也有我名字啊！別家銀行都給過啦！', person: svc.customer.person, at: this.#head(svc.customer) });
          return;
        }
        if (st !== 'id') { this.hud.toast('證件看起來沒問題'); return; }
        this.#monitor([
          `身分核對：A${svc.customer.number}（本人無誤）`,
          `存款餘額：${svc.acct.balance}`,
          svc.acct.tag,
          '核對完成',
        ]);
        return this.#advance('證件核對完成');
      case 'passbook':
        this.scene.remove(h.obj); this.dynamic = this.dynamic.filter((m) => m !== h.obj);
        return this.#pick('passbook', makePassbook(), '存摺');
      case 'passbook_printer':
        if (held !== 'passbook') { this.hud.toast('補登機：請放入存摺'); return; }
        this.audio.play('passbook_printer', { at: { x: 2.6, y: 1, z: 4 } });
        this.player.playHands('press');
        if (st === 'passbook') this.#advance('存摺補登好了');
        return;
      case 'keyboard':
        this.audio.play('keyboard');
        this.player.playHands('press', 0.25);
        if (st !== 'computer') { this.#monitor(['你偷開了排骨便當團購表', `目前協銷業績：${this.s.perf} / 3`, '不行，林襄理在看']); return; }
        {
          const e = svc.event;
          this.#monitor([
            `客戶查詢：A${svc.customer.number}（${bizOf(e)}）`,
            `可用餘額：${svc.acct.balance}`,
            svc.acct.tag,
            e.cat === '關懷提問與阻詐' ? '!大額警示：請執行關懷提問並通報165' : svc.flaw ? '!單據異常：請用【退件章】退回' : '帳戶狀態：正常',
          ]);
        }
        return this.#advance('查詢完成');
      case 'phone':
        this.audio.play('phone_notify');
        this.player.playHands('press');
        if (st === 'phone') return this.#advance('已通報 165，主管也知道了');
        this.hud.toast('電話那頭：「您撥的號碼是珮珮姐的團購專線。」');
        return;
      case 'drawer':
        this.audio.play('cash_drawer');
        this.player.playHands('grab');
        if (st === 'drawer') return this.#advance('現金點交完成');
        this.hud.toast('抽屜裡有錢，也有一張「帳不平自己賠」的便條');
        return;
      case 'fakebill':
        this.#clearFakeBill();
        if (svc) svc.fake = 'caught';
        this.s.fakesCaught++;
        this.s.score += 200; this.hud.score(this.s.score);
        this.audio.play('stamp'); this.audio.play('success');
        this.player.playHands('grab');
        this.#pop('抓到偽鈔！+200', 'good');
        if (this.step === 'count') this.#advance('點鈔完成');
        return;
      case 'errand': return this.#doErrand();
      case 'customer': return this.#useCustomer();
      case 'coworker':
        if (this.phase === 'audit' && this.coin?.follow) return this.#foundCoin();
        this.voice.say({ group: 'coworker_nag', person: this.coworker, name: '珮珮姐' });
        this.#applyFx({ san: -1 });
        return;
      case 'boss':
        this.voice.say({ group: 'boss_patrol', person: this.boss, name: '林襄理' });
        return;
      case 'boss_bell': return this.#summonBoss();
      case 'pause_sign': return this.#lazy();
      case 'gate_switch': return this.#gate();
      case 'trash':
        this.audio.play('paper');
        if (this.phase === 'audit' && this.coin?.spot.where === '垃圾桶裡') return this.#foundCoin();
        this.hud.toast('只有珮珮姐的團購單和三張發票');
        return;
      case 'coin': return this.#foundCoin();
      case 'back_door':
        if (this.quitArmed > 0) return this.#end('quit');
        this.quitArmed = 3;
        this.hud.toast('真的要推開後門直接走？再按一次就下班了。', 'bad');
        return;
    }
  }

  #useCustomer() {
    const svc = this.svc, c = svc.customer, e = svc.event, st = this.step, held = this.held?.kind;
    if (held === 'stamp' || held === 'reject_stamp') {
      this.player.playHands('stamp', 0.4);
      this.audio.play('stamp_face', { at: this.#head(c) });
      c.person.stampFace('退件');
      c.person.hit(new THREE.Vector3(0, 0, -1), 0.5);
      this.#scheduleSnap(`把【退件章】直接蓋在 A${c.number} 額頭上`);
      if (svc?.flaw && !this.react.isFragileCust(c)) {
        this.s.flawsCaught++; this.s.served++;
        this.s.score += 420; this.hud.score(this.s.score);
        this.#drop();
        this.#pop('💥 物理退件蓋額頭！+420', 'good');
        return this.#fantasy('單據亂寫？直接蓋額頭退件！', { san: 10, fun: 16, accuracy: 6, complaint_risk: 5 }, () => this.#endService({ dazed: true }));
      }
      if (!this.react.isFragileCust(c)) this.voice.say({ group: 'cust_stamped', speaker: c.voice, person: c.person, name: `A${c.number}`, at: this.#head(c) });
      this.#drop();
      return this.react.hitCustomer(c, { atWindow: true, stampFace: true });
    }
    if (st === 'ask') {
      this.voice.say({ name: `A${c.number}`, text: askReplyFor(e), person: c.person, at: this.#head(c) });
      return this.#advance('問完了');
    }
    if (st === 'give') {
      this.player.playHands('grab');
      this.audio.play('paper');
      if (this.held?.kind === 'passbook') this.#clearHeld();
      if (svc?.flaw) {
        this.#applyFx({ accuracy: -14 });
        this.hud.toast('⚠️ 買菜卡沒退件就放行！帳務正確度 -14', 'bad');
      }
      return this.#advance('交還完成');
    }
    this.react.onPoke(c);
  }

  // ---------- 新增白目＆真實互動：退件、廣播處刑、吃排骨便當、甩鍋珮珮姐、塞業績DM ----------
  #handleRejectForm() {
    const svc = this.svc;
    if (!svc?.arrived) return;
    const c = svc.customer;
    if (svc.flaw) {
      const fast = svc.flawState === 'hidden';
      this.s.flawsCaught++;
      this.s.served++;
      this.combo++; this.s.bestCombo = Math.max(this.s.bestCombo, this.combo);
      const pts = fast ? 380 : 260;
      this.s.score += pts; this.hud.score(this.s.score); this.hud.combo(this.combo);
      this.#applyFx({ accuracy: 6, san: 5, boss: 3, fun: 6 });
      this.audio.play('cha_ching');
      this.#pop(fast ? '👁️ 神眼秒抓包退件！+380' : '✓ 抓包退件！+260', 'good');
      c.person.setExpression('shocked');
      this.voice.say({
        name: `A${c.number}`,
        text: svc.flaw === 'supermarket' ? '嘖，買菜會員卡不行就不行，我回家拿身分證啦！' : '塗改一下也不給過，我去旁邊重寫一張總行了吧！',
        person: c.person, at: this.#head(c),
      });
      this.#endService({});
      return;
    }
    // 沒瑕疵卻故意蓋退件章找碴
    if (this.react.isFragileCust(c)) {
      return this.react.hitCustomer(c, { atWindow: true, stampFace: true });
    }
    c.person.setExpression('furious'); c.person.setAction('slam_counter');
    this.voice.say({ name: `A${c.number}`, text: '我單子明明一字不漏寫對，你給我蓋退件？！你故意找碴喔！', person: c.person, at: this.#head(c) });
    this.#scheduleSnap(`無故把 A${c.number} 正常單據蓋【退件】趕走`);
    this.#fantasy('看你不順眼，退件重寫！', { san: 8, fun: 12, complaint_risk: 9, boss: -4 }, () => this.#endService({ angry: true }));
  }

  #useMic() {
    if (this.micCd > 0) { this.hud.toast('廣播麥克風冷卻中…'); return; }
    this.micCd = 10;
    this.player.playHands('press');
    this.audio.play('dingdong');
    const svc = this.svc;
    if (svc?.arrived) {
      const c = svc.customer;
      if (this.react.isFragileCust(c)) {
        this.voice.say({ name: '3號櫃檯廣播', text: '警衛阿龍請支援 3 號窗口，幫這位貴賓倒杯溫開水～' });
        svc.patience = Math.min(1, svc.patience + 0.25);
        this.#applyFx({ conscience: 3, san: 2 });
        this.#pop('溫馨廣播 +耐心', 'good');
        return;
      }
      this.s.roasts++;
      const roast = roastLineFor(svc.event, c.number, svc.acct);
      this.voice.say({ name: '📣 全大廳處刑廣播', text: roast });
      for (const o of this.crowd.list) {
        if (o !== c && o.state === 'waiting') {
          o.person.setExpression('happy');
          o.person.setAction(Math.random() < 0.5 ? 'clap' : 'cheer');
          setTimeout(() => { if (o.state === 'waiting') o.person.setAction(o.idleAction ?? 'idle'); }, 4500);
        }
      }
      setTimeout(() => this.audio.play('crowd_cheer'), 650);
      c.person.setExpression('shocked'); c.person.setAction('stunned');
      this.#scheduleSnap(`全行廣播公開處刑 A${c.number}（大廳鼓掌）`);
      setTimeout(() => {
        if (this.svc === svc) {
          this.voice.say({ name: `A${c.number}`, text: '你、你廣播那麼大聲幹嘛啦！丟臉死了我不辦了！', person: c.person, at: this.#head(c) });
        }
      }, 2400);
      this.#fantasy('全行廣播公開處刑！社死現場', { san: 14, fun: 20, complaint_risk: 7, boss: -5 }, () => {
        if (this.svc === svc) this.#endService({ angry: true });
      });
      return;
    }
    // 窗口沒人：廣播趕人去 ATM 或公開虧珮珮姐
    const waiting = this.crowd.list.filter((c) => c.state === 'waiting' && !c.event?.protected && c !== this.rusher);
    if (waiting.length && (!this.lastMicLobby || this.lastMicLobby === 'peipei')) {
      this.lastMicLobby = 'atm';
      const target = waiting[waiting.length - 1];
      this.voice.say({ name: '📣 3號櫃檯廣播', text: '溫馨提醒：領一千塊跟刷存摺不用排半小時，左邊 ATM 不用等喔～' });
      setTimeout(() => {
        if (target.state === 'waiting') {
          this.voice.say({ name: `A${target.number}`, text: '……對吼，那我排屁喔，去按 ATM 好了。', person: target.person, interrupt: false });
          this.crowd.leave(target);
          this.hud.queue(this.s.served, this.crowd.waiting.length);
          this.#pop('成功勸退 1 人去 ATM！', 'good');
        }
      }, 2200);
      this.#applyFx({ san: 5, fun: 8 });
    } else {
      this.lastMicLobby = 'peipei';
      this.s.roasts++;
      this.voice.say({ name: '📣 3號櫃檯廣播', text: '報告全體來賓：隔壁 2 號櫃檯珮珮姐團購的面膜已經結單了，她現在很有空可以幫忙叫號～' });
      this.coworker.setExpression('furious'); this.coworker.setAction('angry_point');
      setTimeout(() => {
        this.voice.say({ name: '珮珮姐', text: '你廣播屁喔！誰准你講我買面膜的！', person: this.coworker });
        setTimeout(() => { if (this.coworkerBusy <= 0) this.coworker.setAction('phone'); }, 2600);
      }, 2500);
      this.#applyFx({ san: 7, fun: 12, boss: -2 });
    }
  }

  #useBento() {
    if (this.bentoBites <= 0) {
      if (this.branch.anchors.bento) this.branch.anchors.bento.visible = false;
      return this.#pick('bento', makeBentoBox({ empty: true }), '三色豆便當盒（拿去丟人）');
    }
    this.bentoBites--;
    this.s.bentoEaten++;
    this.hud.deckBadges?.(this.bentoBites, this.s.perf);
    if (this.bentoBites === 1 && this.branch.anchors.bentoMeat?.[0]) this.branch.anchors.bentoMeat[0].visible = false;
    if (this.bentoBites === 0) this.branch.anchors.bentoMeat?.forEach((m) => { m.visible = false; });
    this.player.playHands('grab', 0.5);
    this.audio.play('paper');
    const svc = this.svc;
    if (this.bossState === 'patrol_wait' || this.bossState === 'summoned') {
      this.boss.setExpression('furious');
      this.voice.say({ name: '林襄理', text: '上班時間在櫃檯啃排骨？！你的服務熱忱被你吃下肚了嗎！', person: this.boss });
      this.#scheduleSnap('在林襄理眼皮底下偷啃排骨便當');
      this.#applyFx({ san: 8, fun: 14, boss: -10 });
      this.#pop('當襄理面吃排骨！理智 +8', 'good');
      return;
    }
    if (svc?.arrived) {
      const c = svc.customer;
      if (svc.event.arch === 'grandma' || svc.acct?.vip) {
        svc.patience = Math.min(1, svc.patience + 0.35);
        this.hud.patience(svc.patience);
        this.voice.say({ name: `A${c.number}`, text: '哎唷到現在還沒吃午飯喔？快吃快吃，排骨冷掉傷胃，我不急！', person: c.person, at: this.#head(c) });
        this.#applyFx({ san: 14, conscience: 2 });
        this.#pop('暖心客人等你吃飯！理智 +14', 'good');
      } else {
        c.person.setExpression('furious'); c.person.setAction('slam_counter');
        this.audio.play('slap', { at: this.#head(c) });
        svc.patience = Math.max(0.08, svc.patience - 0.25);
        this.hud.patience(svc.patience);
        this.voice.say({ name: `A${c.number}`, text: '我在趕時間等你蓋章，你當著我的面吃排骨便當？！', person: c.person, at: this.#head(c) });
        this.#scheduleSnap(`當著 A${c.number} 的面大口吃排骨便當`);
        this.#applyFx({ san: 12, fun: 15, complaint_risk: 7 });
        this.#pop('當奧客面啃排骨！爽 +15', 'good');
      }
      return;
    }
    this.#applyFx({ san: 10 });
    this.#pop(`偷咬一口排骨 理智+10（剩 ${this.bentoBites} 口）`, 'good');
    if (this.bentoBites === 0) this.hud.toast('排骨跟滷蛋吃光了，只剩萬惡三色豆（再點可拿去丟人）');
  }

  #shoveToCoworker() {
    const svc = this.svc;
    if (!svc?.arrived) { this.hud.toast('目前沒客人可以推給珮珮姐'); return; }
    if (svc.event === RUSHER_EVENT) { this.hud.toast('15:29 衝刺哥死賴在 3 號不肯走！'); return; }
    if (this.coworkerBusy > 0) { this.hud.toast('珮珮姐還在跟上一個被你推過去的客人吵架！', 'bad'); return; }
    if (this.shoveCount >= 3) {
      this.coworker.setExpression('furious'); this.coworker.setAction('angry_point');
      this.voice.say({ name: '珮珮姐', text: '你今天推幾個過來了？！林襄理～3號都在擺爛推客人啦！', person: this.coworker });
      this.#applyFx({ boss: -8, san: -2 });
      return;
    }
    this.shoveCount++;
    this.s.shoves++;
    this.coworkerBusy = 18;
    const c = svc.customer;
    this.player.playHands('press');
    this.audio.play('dingdong');
    if (this.held && this.held.kind !== 'ticket') this.#drop();
    const old = this.dynamic; this.dynamic = [];
    setTimeout(() => this.#clearItems(old), 500);
    this.svc = null;
    this.hud.task(null);
    this.#scheduleSnap(`把 A${c.number} 甩鍋推去 2 號櫃檯找珮珮姐`);
    this.#fantasy('禍水東引：請洽隔壁 2 號資深王牌珮珮姐！', { san: 10, fun: 16, complaint_risk: 3, boss: -3 });
    c.state = 'shoved';
    c.goTo([new THREE.Vector3(WINDOWS_X[1], 0, -1.05)], () => {
      c.face(0);
      c.person.setAction('slam_counter'); c.person.setExpression('furious');
      this.coworker.setAction('beg'); this.coworker.setExpression('shocked');
      this.voice.say({ name: `A${c.number}`, text: '小姐！隔壁說你是二十年王牌，快點幫我辦啦！', person: c.person, at: this.#head(c) });
      setTimeout(() => {
        this.voice.say({ name: '珮珮姐', text: '欸？！干我屁事啦！我今天腰痛不能打鍵盤耶！', person: this.coworker });
      }, 2400);
      setTimeout(() => {
        if (c.state === 'shoved') this.crowd.leave(c, { angry: true });
      }, 11000);
    });
  }

  #pushDm() {
    const svc = this.svc;
    if (!svc?.arrived) {
      return this.#pick('dm', makeDmFlyer(), '基金信用卡 DM（可丟人）');
    }
    if (svc.dmPushed) { this.hud.toast('這位已經推銷過了，再塞會被打'); return; }
    svc.dmPushed = true;
    this.player.playHands('grab');
    this.audio.play('paper');
    const c = svc.customer;
    const tr = this.react.custTraits(c);
    if (svc.acct?.vip) {
      this.s.perf += 2; this.s.dmSold += 2;
      this.hud.deckBadges?.(this.bentoBites, this.s.perf);
      this.s.score += 600; this.hud.score(this.s.score);
      if (this.branch.anchors.memoTex) drawMemo(this.branch.anchors.memoTex, this.s.perf);
      this.#applyFx({ san: 10, boss: 14 });
      this.audio.play('cha_ching');
      c.person.setExpression('happy'); c.person.setAction('wave');
      this.voice.say({ name: `A${c.number}（鑽石大戶）`, text: '好啊看你年輕人這麼打拚，基金幫我扣十萬，無限卡也順便辦一張！', person: c.person, at: this.#head(c) });
      this.#pop('💎 大戶阿莎力簽單！業績 +2', 'good');
      return;
    }
    if (this.react.isFragileCust(c)) {
      this.s.perf += 1; this.s.dmSold += 1;
      this.hud.deckBadges?.(this.bentoBites, this.s.perf);
      if (this.branch.anchors.memoTex) drawMemo(this.branch.anchors.memoTex, this.s.perf);
      this.#applyFx({ boss: 5, conscience: -10, san: -3 });
      this.voice.say({ name: `A${c.number}`, text: '阿嬤看不懂字啦，妹妹你說這個保本不會賠，那阿嬤就幫你簽……', person: c.person, at: this.#head(c) });
      this.hud.toast('業績 +1，但推銷高風險基金給長輩，良心有點痛（良心 -10）', 'bad', 3500);
      return;
    }
    if (tr.temper >= 0.62) {
      c.person.setExpression('furious'); c.person.setAction('angry_point');
      svc.patience = Math.max(0.06, svc.patience - 0.22);
      this.hud.patience(svc.patience);
      // 客人把 DM 揉爛丟回你臉上
      const from = this.#head(c);
      const dir = this.camera.position.clone().sub(from).normalize();
      this.projectiles.throw(makeDmFlyer(), from.clone().addScaledVector(dir, 0.5), dir, { kind: 'back', speed: 8.5 });
      setTimeout(() => { this.player.shake(0.35, 0.06); this.audio.play('hit_soft'); }, 220);
      this.voice.say({ name: `A${c.number}`, text: '我來辦正事你給我塞信用卡傳單？！還你啦！', person: c.person, at: from });
      this.#applyFx({ san: -3, complaint_risk: 3, fun: 4 });
      this.#pop('DM 被揉爛丟回來！', 'bad');
      return;
    }
    this.s.perf += 1; this.s.dmSold += 1;
    this.hud.deckBadges?.(this.bentoBites, this.s.perf);
    this.s.score += 180; this.hud.score(this.s.score);
    if (this.branch.anchors.memoTex) drawMemo(this.branch.anchors.memoTex, this.s.perf);
    this.#applyFx({ boss: 6, san: 2 });
    this.audio.play('success');
    this.voice.say({ name: `A${c.number}`, text: '好啦看你被襄理盯得這麼緊，幫你填一張衝個業績。', person: c.person, at: this.#head(c) });
    this.#pop(`💳 協銷成功！業績 ${this.s.perf}/3`, 'good');
  }

  #tickHold() {
    const h = this.holding;
    if (!h || h.done) return;
    const held = performance.now() / 1000 - h.t0;
    if (held > 1.1) { h.done = true; this.#overdrive(); }
  }

  #release() {
    const h = this.holding; this.holding = null;
    if (!h || h.done) return;
    // 一般點鈔
    this.audio.play('counting_machine', { at: { x: -0.95, y: 1.2, z: 0.2 } });
    this.player.playHands('count', 0.8);
    const amount = this.svc?.event.amount || '';
    const svc = this.svc;
    if (this.step === 'count' && svc) {
      // 14:20 以後：點鈔機偶爾抓到疑似偽鈔，要先把那張挑出來
      if (svc.fake === undefined) svc.fake = this.minutes >= 14 * 60 + 20 && Math.random() < 0.35 ? 'pending' : 'none';
      if (svc.fake === 'pending') {
        svc.fake = 'shown';
        this.audio.play('complaint_alarm', { volume: 0.5 });
        this.#spawnFakeBill();
        if (!this.fakeIntro) { this.fakeIntro = true; this.hud.caption('新規定：點鈔機抓到偽鈔，要挑出來！', 2.4); }
        this.#pop('嗶！疑似偽鈔', 'bad');
        return;
      }
      if (svc.fake === 'shown') {
        // 沒挑出偽鈔就硬點
        svc.fake = 'missed';
        this.#clearFakeBill();
        this.#applyFx({ accuracy: -12, complaint_risk: 4 });
        this.combo = 0; this.hud.combo(0);
        this.#pop('偽鈔混進去了！帳差', 'bad');
        return this.#advance('');
      }
      return this.#advance(`點鈔完成 ${amount}`);
    }
    if (this.step === 'count') this.#advance(`點鈔完成 ${amount}`);
    else this.hud.toast('點鈔機空轉了一下');
  }

  #spawnFakeBill() {
    const f = this.svc?.items.form ?? null;
    const base = this.branch.anchors.docSpot;
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 0.11), new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0x881010, roughness: 0.6 }));
    bill.position.set(base.x - 0.55, base.y + 0.03, base.z + 0.18);
    bill.rotation.y = 0.4;
    // 大一點的點擊範圍
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    bill.add(hit);
    bill.userData.interact = { id: 'fakebill', label: '挑出偽鈔' }; hit.userData.interact = bill.userData.interact;
    this.scene.add(bill); this.dynamic.push(bill);
    this.fakeBill = bill;
  }

  #clearFakeBill() {
    if (!this.fakeBill) return;
    this.scene.remove(this.fakeBill); this.dynamic = this.dynamic.filter((m) => m !== this.fakeBill);
    this.fakeBill = null;
  }

  #overdrive() {
    const cm = this.branch.anchors.countingMachine;
    const origin = cm.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3, 0));
    this.audio.play('counting_machine_overdrive', { at: origin });
    setTimeout(() => this.audio.play('paper_flutter', { at: origin }), 900);
    this.money.burst(origin, 2.4);
    this.player.playHands('count', 1.2);
    this.#scheduleSnap('點鈔機超頻狂噴千鈔下錢雨', 0.45);
    for (const c of this.crowd.list) if (c.state === 'waiting') { c.person.setAction('cheer'); c.person.setExpression('happy'); setTimeout(() => c.person.setAction(c.idleAction), 4000); }
    setTimeout(() => this.audio.play('crowd_cheer'), 700);
    const svc = this.svc;
    if (svc?.arrived) {
      const c = svc.customer;
      this.voice.say({ group: 'cust_money_rain', speaker: c.voice, person: c.person, name: `A${c.number}`, at: this.#head(c) });
      c.person.setAction('dance');
      this.#fantasy('點鈔機超頻：今天大家都有錢', { san: 10, complaint_risk: 6, accuracy: -18, boss: -6, fun: 22 }, () => {
        if (this.svc === svc && this.step === 'count') this.#advance('呃……也算點完了吧');
      });
    } else {
      this.#fantasy('點鈔機超頻：錢雨', { san: 8, accuracy: -14, fun: 18 });
    }
  }

  #pick(kind, mesh, name) {
    if (this.held) this.#drop();
    this.held = { kind, mesh };
    mesh.scale.setScalar(kind === 'ticket' ? 1.2 : 1);
    mesh.rotation.set(kind === 'ticket' ? 0.3 : 0, 0, 0);
    this.player.setHeld(mesh);
    this.player.playHands('grab');
    if (kind === 'stamp') this.branch.anchors.stamp.visible = false;
    if (kind === 'reject_stamp') this.branch.anchors.rejectStamp.visible = false;
    this.hud.held(name);
  }

  #drop() {
    if (this.held?.kind === 'stamp') this.branch.anchors.stamp.visible = true;
    if (this.held?.kind === 'reject_stamp') this.branch.anchors.rejectStamp.visible = true;
    if (this.held?.kind === 'bento' && this.branch.anchors.bento) this.branch.anchors.bento.visible = true;
    if (this.held?.kind === 'passbook' && this.svc?.items.passbook) {
      // 放回櫃檯
      const m = makePassbook(); const b = this.branch.anchors.docSpot;
      m.position.set(b.x + 0.22, b.y + 0.006, b.z - 0.05);
      m.userData.interact = { id: 'passbook', label: '拿存摺' };
      this.scene.add(m); this.dynamic.push(m);
    }
    this.#clearHeld();
  }

  #clearHeld() { this.held = null; this.player.setHeld(null); this.hud.held(null); }

  #throw() {
    const kind = this.held?.kind ?? 'ticket';
    const mkMesh = () => {
      if (kind === 'stamp') return makeStampProp();
      if (kind === 'reject_stamp') return makeStampProp({ reject: true });
      if (kind === 'passbook') return makePassbook();
      if (kind === 'dm') return makeDmFlyer();
      if (kind === 'bento') return makeBentoBox({ empty: true });
      const t = makeTicket(); t.scale.setScalar(1.6); return t;
    };
    if (kind === 'stamp') setTimeout(() => { this.branch.anchors.stamp.visible = true; }, 2500);
    if (kind === 'reject_stamp') setTimeout(() => { this.branch.anchors.rejectStamp.visible = true; }, 2500);
    if (kind === 'bento') setTimeout(() => { if (this.branch.anchors.bento) this.branch.anchors.bento.visible = true; }, 3500);
    if (kind !== 'ticket') this.#clearHeld();
    const dir = this.player.forward();
    // 自動瞄準：準星附近（約 14 度內）有人就朝他的頭丟，手機上比較丟得中
    { let best = null, bestA = 0.25; const eye = this.camera.position;
      const cands = [this.svc?.customer.person, this.errand?.npc?.person, this.coworker, this.boss, ...this.crowd.list.filter((c) => c.state === 'waiting').map((c) => c.person)].filter(Boolean);
      for (const pp of cands) { const h = pp.getHeadPosition(new THREE.Vector3()); const v = h.sub(eye); const d = v.length(); if (d > 14) continue; const ang = v.normalize().angleTo(dir); if (ang < bestA) { bestA = ang; best = v.clone(); } }
      if (best) dir.copy(best).add(new THREE.Vector3(0, 0.04, 0)).normalize(); }
    const from = this.camera.position.clone().addScaledVector(dir, 0.35).add(new THREE.Vector3(0, -0.12, 0));
    const hard = kind === 'stamp' || kind === 'reject_stamp' || kind === 'bento';
    const proj = this.projectiles.throw(mkMesh(), from, dir, { kind: hard ? 'stamp' : kind, speed: hard ? 12 : 10 });
    // 桂圓覺醒：號碼牌散彈連發 5 張！
    if (this.awakenT > 0) {
      const up = new THREE.Vector3(0, 1, 0);
      for (const ang of [-0.15, -0.075, 0.075, 0.15]) {
        const extra = makeTicket(); extra.scale.setScalar(1.6);
        const d2 = dir.clone().applyAxisAngle(up, ang);
        this.projectiles.throw(extra, from.clone(), d2, { kind: 'ticket', speed: 12.5 });
      }
    }
    this.react.onThrow(proj, from, dir, this.projectiles.targets.map((t) => t.person));
    this.player.playHands('throw', 0.32);
    this.audio.play('throw_whoosh');
    if (kind === 'bento') this.#scheduleSnap('把吃剩的三色豆便當盒砸出去', 0.18);
  }

  #onHit(p, target, dir) {
    if (p.kind === 'back') return; // 別人丟回來的，不算你丟的
    const who = target.kind;
    const hard = p.kind === 'stamp';
    const at = target.person.getHeadPosition(new THREE.Vector3());
    this.audio.play(hard ? 'hit_hard' : 'hit_soft', { at });
    if (who === 'coworker') {
      this.coworker.hit(dir, 1);
      if (this.phase === 'audit' && this.coin?.follow) return this.#foundCoin();
      return this.react.hitCoworker();
    }
    if (who === 'boss') { this.boss.hit(dir, 1.2); this.#scheduleSnap('拿東西精準砸中林襄理的頭', 0.12); return this.react.hitBoss(); }
    if (who === 'errand') return this.#hitErrand(dir);
    if (who === 'guard') { this.guard.hit(dir, 0.6); return this.react.hitGuard(); }
    // 客人
    const c = target.customer;
    const svc = this.svc;
    const atWindow = svc?.customer === c && svc.arrived;
    if (atWindow && svc.scamPhone && !svc.phoneSmashed) {
      svc.phoneSmashed = true;
      c.person.setAction('stunned'); c.person.setExpression('shocked');
      this.voice.say({ group: 'scammer_lost', name: '（手機飛出去前）', at });
      this.s.scamsStopped++;
      this.react.record('phone_smash', `A${c.number}`);
      this.#fantasy('詐團電話，掛了', { ...(svc.event.choices.fantasy?.fx ?? {}), conscience: 6, complaint_risk: 2 }, () => {
        c.person.setAction('idle'); c.person.setExpression('sad');
      });
      return;
    }
    c.person.hit(dir, 1);
    if (!this.react.isFragileCust(c)) this.voice.say({ group: 'cust_hit', speaker: c.voice, person: c.person, name: `A${c.number}`, at });
    if (!atWindow) this.audio.play('crowd_gasp');
    this.react.hitCustomer(c, { atWindow, kind: p.kind });
  }

  // 以前這裡是慢動作＋「名場面」字卡＋爽度。現在只是記一筆今天發生的事，後果照常。
  #fantasy(text, fx, after) {
    this.s.fantasyCount++;
    if (text) this.ledger.log('act', text);
    this.#applyFx(fx);
    if (after) this.afterTimers.push({ t: 1.2, fn: after });
  }

  #lazy() {
    const svc = this.svc;
    if (!svc?.arrived) { this.audio.play('paper'); return; }
    const c = svc.customer;
    this.audio.play('slap', { at: this.#head(c), volume: 0.5 });
    this.#applyFx(svc.event.choices.lazy_or_risky?.fx);
    this.ledger.complaint('單子被推回來，不幫我辦', { who: `A${c.number}` });
    this.voice.say({ group: 'cust_leave_angry', speaker: c.voice, person: c.person, name: `A${c.number}`, at: this.#head(c) });
    this.#endService({ angry: true });
  }

  #summonBoss() {
    this.audio.play('cash_drawer', { volume: 0.4 });
    this.audio.play('number_beep');
    if (this.bossState !== 'office' && this.bossState !== 'patrol_wait') return;
    const svc = this.svc;
    this.bossState = 'summoned';
    const spot = new THREE.Vector3(0.95, 0, 0.95);
    this.bossWalker.speed = 2.2;
    this.bossWalker.go([this.branch.anchors.bossDoor, new THREE.Vector3(-1, 0, 1.9), spot], () => {
      this.bossWalker.yaw = Math.PI;
      if (!this.svc?.arrived || this.svc !== svc) {
        this.voice.say({ name: '林襄理', key: null, text: '叫我幹嘛？', person: this.boss });
        this.ledger.log('boss_summon', '沒事按鈴叫襄理出來', { boss: 1 });
        return this.#bossReturn(2500);
      }
      const c = svc.customer, e = svc.event;
      this.boss.setAction('beg'); this.boss.setExpression('shocked');
      c.person.setAction('angry_point'); c.person.setExpression('furious');
      this.voice.say({ group: 'boss_summoned', person: this.boss, name: '林襄理' });
      if (e.protected) {
        this.#applyFx({ boss: 2, san: 4 });
        setTimeout(() => { if (this.svc === svc) this.#finishProfessional(); this.#bossReturn(1500); }, 4200);
        return;
      }
      this.ledger.log('boss_summon', `A${c.number} 要找主管，按鈴把襄理叫出來擋`, { who: `A${c.number}`, boss: 1 });
      setTimeout(() => { if (this.svc === svc) this.#endService({ angry: true }); this.#bossReturn(2000); }, 4200);
    }, 'idle');
  }

  #bossReturn(delay) {
    setTimeout(() => {
      this.boss.setAction('walk'); this.boss.setExpression('bored');
      this.bossWalker.speed = 1.2;
      this.bossWalker.go([new THREE.Vector3(-1, 0, 1.9), this.branch.anchors.bossDoor, this.branch.anchors.bossOffice], () => { this.bossState = 'office'; this.bossWalker.yaw = Math.PI; this.boss.setExpression('forced_smile'); }, 'arms_crossed');
    }, delay);
  }

  #gate() {
    const g = this.branch.anchors.gate;
    if (this.gateAnim) return;
    const down = g.state.open > 0.5;
    this.audio.play(down ? 'gate_down' : 'gate_up', { at: { x: 0, y: 2.5, z: -13.8 } });
    this.player.playHands('press');
    const from = g.state.open, to = down ? 0 : 1, dur = down ? 1.8 : 2.0;
    this.gateAnim = { from, to, t: 0, dur };
    this.gateAnim.down = down; // 由 #tickGate 跟著遊戲時間推進
    if (down && this.phase === 'shift') {
      const rusherNear = this.rusher && !this.rusher.flattened && this.rusher.state !== 'waiting' && this.rusher.pos.z < -12.5;
      if (this.minutes >= 15 * 60 + 25 && rusherNear) return; // 交給壓扁判定
      if (this.minutes < 15 * 60 + 28 && (this.earlyGates = (this.earlyGates ?? 0) + 1) > 1) {
        // 同一招第二次就不好笑了：只有客訴，沒有反擊加分
        this.#applyFx({ complaint_risk: 10, boss: -8 });
        this.audio.play('crowd_boo');
        this.react.onGateEarly(true);
        setTimeout(() => { if (this.phase === 'shift' && g.state.open < 0.5) this.#gate(); }, 4000);
      } else if (this.minutes < 15 * 60 + 28) {
        this.#fantasy('鐵門在下午拉下來了', { complaint_risk: 18, boss: -15, san: 10, fun: 15 });
        this.audio.play('crowd_boo');
        this.react.onGateEarly(false);
        setTimeout(() => { if (this.phase === 'shift' && g.state.open < 0.5) this.#gate(); }, 6500);
      }
    }
  }

  #tickGate(dt) {
    const a = this.gateAnim; if (!a) return;
    const g = this.branch.anchors.gate;
    a.t += dt;
    g.set(THREE.MathUtils.lerp(a.from, a.to, Math.min(1, a.t / a.dur)));
    this.onStaticChange?.();
    // 鐵門壓到人
    if (a.down) for (const c of this.crowd.list) {
      if (c.flattened) continue;
      // 判定放寬：門降到頭的高度、人在門口前後 1.4 公尺內就算（衝刺哥跑很快，太嚴格根本壓不到）
      if (Math.abs(c.pos.z + 14) < 1.4 && Math.abs(c.pos.x) < 2.4 && g.state.open < 0.75) this.#flatten(c);
    }
    if (a.t >= a.dur) this.gateAnim = null;
  }

  #flatten(c) {
    c.flattened = true;
    c.path = []; c.person.setAction('flattened'); c.person.setExpression('dizzy');
    this.audio.play('squash', { at: c.pos }); this.audio.play('slide_whistle_down');
    this.voice.say({ group: 'cust_flat', speaker: c.voice, person: c.person, name: c === this.rusher ? '15:29 衝刺哥' : `A${c.number}` });
    this.#scheduleSnap(c === this.rusher ? '15:29 拉下鐵捲門把衝刺哥壓成紙片' : `拉下鐵捲門壓扁 A${c.number}`, 0.15);
    if (c === this.rusher) {
      this.#fantasy(RUSHER_EVENT.choices.fantasy.text, RUSHER_EVENT.choices.fantasy.fx);
    } else {
      this.#applyFx({ complaint_risk: 10 });
    }
    setTimeout(() => this.crowd.remove(c), 5000);
  }

  // ---------- 同事與主管 ----------
  #tickStaff(dt) {
    if (this.phase !== 'shift' && this.phase !== 'closing') return;
    this.nagTimer -= dt;
    if (this.nagTimer <= 0 && this.helpTimer <= 0 && this.coworkerBusy <= 0) {
      this.nagTimer = 30 + Math.random() * 18;
      if (!this.voice.busy) {
        this.voice.say({ group: 'coworker_nag', person: this.coworker, name: '珮珮姐（隔壁 2 號）' });
        this.#applyFx({ san: this.minutes > 15 * 60 ? -3 : -2 });
        this.audio.play('phone_buzz', { at: { x: -3, y: 1.2, z: 1 }, volume: 0.6 });
      }
      this.coworker.setAction(Math.random() < 0.35 ? 'nose_pick' : 'phone');
    }
    if (this.#tickBossLadder(dt)) return;
    this.bossTimer -= dt;
    if (this.bossTimer <= 0 && this.bossState === 'office') {
      this.bossTimer = 60 + Math.random() * 30;
      this.bossState = 'patrol';
      this.bossWalker.speed = 1.2;
      const behind = this.#behindPlayer();
      this.bossWalker.go([this.branch.anchors.bossDoor, new THREE.Vector3(-2, 0, 2.6), behind], () => {
        this.bossState = 'patrol_wait';
        this.bossWalker.yaw = Math.atan2(this.player.pos.x - behind.x, this.player.pos.z - behind.z);
        this.boss.lookAt(this.camera.position);
        this.voice.say({ group: 'boss_patrol', person: this.boss, name: '林襄理' });
        setTimeout(() => { if (this.bossState === 'patrol_wait') { this.boss.lookAt(null); this.#bossReturn(0); } }, 5000);
      }, 'arms_crossed');
    }
  }

  #behindPlayer() {
    return new THREE.Vector3(THREE.MathUtils.clamp(this.player.pos.x, -2, 2), 0, Math.min(Math.max(this.player.pos.z, 1.05) + 1.4, 3.6));
  }

  // ---------- 襄理階梯：今天的事會傳到他耳朵裡 ----------
  // 客訴一件算 1，別的紀錄可以帶 boss: 1~3（例如當著他的面吃便當、誤觸警鈴）。
  #bossHears(e) {
    if (this.phase === 'ended') return;
    const w = e.kind === 'complaint' ? 1 : Math.max(0, Math.min(3, +e.boss || 0));
    if (!w) return;
    this.bossHeat += w;
    this.bossWhy = e;
    const level = this.bossHeat >= 8 ? 4 : this.bossHeat >= 5 ? 3 : this.bossHeat >= 3 ? 2 : 1;
    if (level > this.bossLevel && (!this.bossDue || level > this.bossDue.level)) this.bossDue = { level, why: e };
  }

  // 回傳 true 表示襄理正在處理這件事，例行巡櫃先不要插進來
  #tickBossLadder(dt) {
    if (this.bossWatch > 0) {
      // 第二次以後：站在你背後盯到你辦完一位，或者站夠久
      this.bossWatch -= dt;
      if (this.bossWatch <= 0 || this.s.served > this.bossWatchServed) {
        this.bossWatch = 0;
        if (this.bossState === 'ladder') { this.boss.lookAt(null); this.bossState = 'returning'; this.#bossReturn(0); }
      }
      return true;
    }
    if (this.bossBusy) return true;
    const due = this.bossDue;
    if (!due || this.bossState !== 'office' || this.phase !== 'shift') return false;
    this.bossDue = null; this.bossBusy = true;
    const level = this.s.chill ? Math.min(due.level, 3) : due.level;
    this.bossLevel = Math.max(this.bossLevel, level);
    // 先是辦公室的電話響（0800 轉進來、或有人跑去敲他的門）
    const office = this.branch.anchors.bossOffice;
    const ring = SOUND_NAMES.includes('desk_phone_ring') ? 'desk_phone_ring' : 'phone_buzz';
    this.audio.play(ring, { at: { x: office.x, y: 1.1, z: office.z }, volume: 1 });
    this.afterTimers.push({ t: 1.4, fn: () => this.audio.play(ring, { at: { x: office.x, y: 1.1, z: office.z }, volume: 1 }) });
    this.afterTimers.push({ t: 3.2, fn: () => this.#bossWalksOut(level, due.why) });
    return true;
  }

  #bossWalksOut(level, why) {
    if (this.phase === 'ended' || this.bossState !== 'office') { this.bossBusy = false; this.bossDue ??= { level, why }; return; }
    this.bossState = 'ladder';
    this.bossWalker.speed = level >= 3 ? 2.0 : 1.5;
    this.boss.setExpression(level >= 3 ? 'angry' : 'forced_smile');
    const behind = this.#behindPlayer();
    const what = (why?.kind === 'complaint' ? why.text?.split('：').pop() : '') || ''; // 只引用客人講的話，不唸流水帳
    const via = why?.kind === 'complaint' ? (why.via === '0800' ? '剛剛 0800 轉來一通，' : why.via === '當場' ? '剛剛那位客人在門口跟我講，' : `剛剛${why.via}那邊來消息，`) : '我在裡面都聽到了，';
    const lines = {
      1: `${via}說 3 號櫃檯${what ? '「' + what + '」' : '有狀況'}。你注意一下。`,
      2: `又是 3 號。${what ? '這次是「' + what + '」。' : ''}我站這裡看你辦完這一位。`,
      3: `${what ? '「' + what + '」……' : ''}你，下班來我辦公室一趟。`,
      4: '你東西收一收，先回家。剩下的我請珮珮接。',
    };
    this.bossWalker.go([this.branch.anchors.bossDoor, new THREE.Vector3(-2, 0, 2.6), behind], () => {
      this.bossBusy = false;
      if (this.phase === 'ended') return;
      this.bossWalker.yaw = Math.atan2(this.player.pos.x - behind.x, this.player.pos.z - behind.z);
      this.boss.setAction(level >= 3 ? 'angry_point' : 'arms_crossed');
      this.boss.lookAt(this.camera.position);
      this.voice.say({ name: '林襄理', key: null, text: lines[level], person: this.boss });
      this.ledger.log('boss_talk', ['', '襄理走到背後唸了一句', '襄理站在背後盯著辦完一位', '襄理：「下班來我辦公室一趟」', '襄理：「東西收一收，先回家」'][level]);
      if (level === 4) { this.afterTimers.push({ t: 4.2, fn: () => this.endNow('fired') }); return; }
      this.bossWatch = level === 1 ? 5 : level === 2 ? 22 : 8;
      this.bossWatchServed = level === 2 ? this.s.served : Infinity;
    }, 'arms_crossed');
  }

  // ---------- 15:29 與打烊 ----------
  #spawnRusher() {
    const c = this.crowd.arrive(RUSHER_EVENT, { run: true });
    this.rusher = c;
    c.speed = 1.2;
    c.pos.set(-6, 0, -21);
    c.path = [new THREE.Vector3(-1, 0, -17.5), new THREE.Vector3(0, 0, -14), new THREE.Vector3(0, 0, -11)];
    c.person.setAction('run');
    c.onArrive = () => { c.state = 'waiting'; c.person.setAction('idle'); };
    this.voice.say({ group: 'rusher', speaker: 'young', person: c.person, name: '15:29 衝刺哥', at: c.pos });
    setTimeout(() => this.voice.say({ name: '警衛阿龍', text: '欸欸欸，對面有人衝過來了！', person: this.guard, interrupt: false }), 2600);
  }

  #closeShop() {
    this.phase = 'closing';
    this.hud.clock(CLOSE, true);
    this.voice.say({ group: 'guard_gate', person: this.guard, name: '警衛阿龍' });
    if (this.branch.anchors.gate.state.open > 0.5) setTimeout(() => this.#gate(), 1500);
    // 還在等的人：衝刺哥進來了就讓他當最後一位，其他人散場
    for (const c of [...this.crowd.list]) {
      if (c === this.rusher && !c.flattened && c.pos.z > -13) continue;
      if (this.svc?.customer === c) continue;
      if (c.state === 'waiting' || c.state === 'entering') { c.person.setExpression('angry'); this.crowd.leave(c, { angry: true }); }
    }
    if (this.rusher && !this.rusher.flattened && this.rusher.pos.z > -13 && !this.svc) {
      setTimeout(() => { if (!this.svc) this.#callNext(); }, 2500);
    }
    this.closingT = 4;
  }

  #startAudit() {
    if (this.phase === 'audit' || this.phase === 'ended') return;
    this.phase = 'audit';
    // 白天留下的東西，軋帳時才被翻出來（傳票上的滷汁、少蓋的章……）
    const notes = this.ledger.fireAudit().map(String);
    this.s.auditNotes = notes;
    for (const n of notes) this.ledger.log('audit_note', `軋帳：${n}`, { boss: 1 });
    // 整天流程沒出錯：傳票一對就平
    if (this.s.accuracy >= 92 && this.s.served >= 6) {
      this.coin = null;
      this.s.cashDiff = 0; this.s.cashNote = '一次就平';
      this.ledger.log('cash_ok', '軋帳，一次就平');
      this.audio.play('counting_machine');
      this.hud.toast('帳平了', '', 2600);
      this.voice.say({ name: '珮珮姐', text: '蛤？你今天帳一次就平了喔？', person: this.coworker, key: null });
      this.hud.task(null);
      setTimeout(() => this.#end(this.#judge()), 2500);
      return;
    }
    this.auditT = 75;
    const chasePeipei = Math.random() < 0.42;
    this.s.cashDiff = chasePeipei ? 100 : 1; this.s.cashNote = '還在找';
    this.ledger.log('cash_diff', `軋帳，帳差 ${this.s.cashDiff} 元`);
    if (chasePeipei) {
      this.hud.toast('帳差 100 元', 'bad', 3000);
      this.voice.say({ name: '珮珮姐', text: '帳差一百喔？哎呀我要趕去拿團購的面膜，先走囉～', person: this.coworker, key: null });
      const w = new Walker(this.coworker); w.speed = 1.45; this.coworkerWalker = w;
      const loopWalk = () => {
        if (this.phase !== 'audit' || !this.coin) return;
        w.go([
          new THREE.Vector3(5.6, 0, 2.5),
          new THREE.Vector3(1.8, 0, 3.35),
          new THREE.Vector3(-2.6, 0, 2.4),
        ], loopWalk, 'walk');
      };
      loopWalk();
      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.01, 0.09), new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xaa2020 }));
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: 0.85 }));
      bill.add(glint);
      const inter = { id: 'coin', label: '攔住珮珮姐討回 100 元！' };
      bill.userData.interact = inter; glint.userData.interact = inter;
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      hit.userData.interact = inter; bill.add(hit);
      bill.position.copy(this.coworker.group.position).setY(1.05);
      this.scene.add(bill); this.dynamic.push(bill);
      this.coin = { mesh: bill, spot: { where: '準備落跑的珮珮姐口袋裡' }, glint, ping: 1.5, follow: this.coworker };
      this.hud.task(null);
      return;
    }
    this.hud.toast('帳差 1 元', 'bad', 3000);
    this.voice.say({ name: '珮珮姐', text: '帳差一塊喔，你慢慢找，我先下班囉～', person: this.coworker, key: null });
    // 珮珮姐下班
    const w = new Walker(this.coworker); this.coworkerWalker = w;
    setTimeout(() => w.go([new THREE.Vector3(-3, 0, 2.2), new THREE.Vector3(6, 0, 2.6), new THREE.Vector3(8.6, 0, 2.6)], () => { this.coworker.group.visible = false; }), 2500);
    const spot = COIN_SPOTS[Math.floor(Math.random() * COIN_SPOTS.length)];
    const coin = makeCoin(); coin.position.set(...spot.pos); coin.scale.setScalar(2.2);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.8 }));
    glint.position.y = 0.01; coin.add(glint);
    coin.userData.interact = { id: 'coin', label: '撿起 1 元' };
    glint.userData.interact = coin.userData.interact;
    // 硬幣本體才 2 公分，另外放一顆看不見的大球當點擊範圍，不然準星很難對準
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.16 / 2.2, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.userData.interact = coin.userData.interact; coin.add(hit);
    this.scene.add(coin); this.dynamic.push(coin);
    this.coin = { mesh: coin, spot, glint, ping: 1 };
    this.hud.task(null);
  }

  #tickAudit(dt, t) {
    if (!this.coin && this.auditT === undefined) return;
    this.auditT -= dt;
    this.hud.clock(CLOSE + (75 - this.auditT) / 2, true);
    this.coworkerWalker?.update(dt, t);
    if (!this.coin) return;
    if (this.coin.follow) {
      this.coin.mesh.position.copy(this.coin.follow.group.position).setY(1.05);
    }
    this.coin.glint.scale.setScalar(1 + Math.sin(t * 8) * 0.6);
    if (Math.ceil(this.auditT) !== this.auditShown) {
      this.auditShown = Math.ceil(this.auditT);
      const hint = this.coin.follow ? '快攔住正在櫃檯後面繞圈拿包包的珮珮姐！' : (this.auditT < 30 ? `珮珮姐傳訊息：「好像在${this.coin.spot.where}？」` : '');
      this.hud.audit(this.auditT, hint);
    }
    this.coin.ping -= dt;
    if (this.coin.ping <= 0) { this.coin.ping = 3.2; this.audio.play('coin_single', { at: this.coin.mesh.position, volume: 1 }); }
    if (Math.floor(this.auditT) % 15 === 0 && Math.floor(this.auditT) !== this.lastAuditToast && this.auditT > 1) {
      this.lastAuditToast = Math.floor(this.auditT);
      this.hud.toast(`還剩 ${Math.floor(this.auditT)} 秒`);
    }
    if (this.auditT <= 0) { this.s.cashNote = '沒找到'; this.ledger.log('cash_lost', `差的 ${this.s.cashDiff} 元到下班都沒找到`); this.#end('overnight'); }
  }

  #foundCoin() {
    if (!this.coin) return;
    const fromPeipei = !!this.coin.follow;
    const where = this.coin.spot.where;
    this.audio.play('coin_single');
    this.s.cashNote = fromPeipei ? '珮珮姐早上借的，討回來了' : `在${where}找到了`;
    this.ledger.log('cash_found', fromPeipei ? '帳差的 100 元是珮珮姐早上借去買便當的' : `差的 1 元在${where}`);
    if (fromPeipei) {
      this.coworkerWalker.path = [];
      this.coworker.setAction('beg'); this.coworker.setExpression('shocked');
      this.voice.say({ name: '珮珮姐', text: '哎唷好啦好啦！早上找零錢跟你借一百塊買排骨便當忘了還嘛，兇什麼兇！', person: this.coworker });
    }
    this.hud.toast(`帳平了，在${where}`, '', 2400);
    this.scene.remove(this.coin.mesh);
    this.coin = null;
    this.hud.task(null);
    setTimeout(() => this.#end(this.#judge()), 2200);
  }

  // 結局只看今天真的發生的事
  #judge() {
    const s = this.s, L = this.ledger;
    if (L.count('filmed') >= 2 || L.count('viral') > 0) return 'viral';
    if (Math.max(s.scamsStopped, L.count('scam_stopped')) >= 2) return 'guardian';
    if (s.served >= 9 && L.complaints.length === 0 && this.#hitCount() === 0 && this.#hurtCount() === 0) return 'legend';
    if (s.perf < 3 && (this.bossLevel >= 1 || s.boss < 45)) return 'fund';
    return 'normal';
  }

  // 丟中人、弄哭人的次數：以 ledger 為準，反應紀錄當備援（兩邊記的是同一件事，取大的）
  #hitCount() { return Math.max(this.ledger.count('throw_hit'), (this.reactionLog ?? []).filter((r) => /^(hit_|coworker_|boss_|guard_)/.test(r.type)).length); }
  #hurtCount() { return Math.max(this.ledger.count('hurt'), (this.reactionLog ?? []).filter((r) => /^hurt/.test(r.type)).length); }

  // 給別的系統直接收班：endNow('arrested')、endNow('fired')
  endNow(key) { this.#end(key); }

  // ---------- 內部記帳（不顯示） ----------
  // 只留襄理火氣、帳務正確度、良心、協銷業績。san／fun／complaint_risk 已經不存在，傳進來會被忽略。
  #applyFx(fx) {
    if (!fx) return;
    const s = this.s;
    const add = (k, v) => { s[k] = THREE.MathUtils.clamp(s[k] + (v || 0), 0, 100); };
    add('boss', fx.boss); add('accuracy', fx.accuracy); add('conscience', fx.conscience);
    if (fx.performance) {
      s.perf += fx.performance;
      if (this.branch.anchors.memoTex) drawMemo(this.branch.anchors.memoTex, s.perf);
    }
  }

  #scheduleSnap(caption, delay = 0.22) {
    this.pendingSnap = { t: delay, caption };
  }

  // 在 renderer.render 之後立刻擷取畫面，轉成黑白高反差 CCTV 監視器外流照
  afterRender(srcCanvas) {
    if (!this.pendingSnap || this.pendingSnap.t > 0) return;
    const { caption } = this.pendingSnap;
    this.pendingSnap = null;
    try {
      const w = 640, h = 360;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      const sw = srcCanvas.width, sh = srcCanvas.height;
      const targetAspect = w / h, srcAspect = sw / Math.max(1, sh);
      let sx = 0, sy = 0, cw = sw, ch = sh;
      if (srcAspect > targetAspect) { cw = sh * targetAspect; sx = (sw - cw) / 2; }
      else { ch = sw / targetAspect; sy = (sh - ch) / 2; }
      g.filter = 'grayscale(100%) contrast(145%) brightness(92%)';
      g.drawImage(srcCanvas, sx, sy, cw, ch, 0, 0, w, h);
      g.filter = 'none';
      // 監視器綠灰暗角與掃描線
      g.fillStyle = 'rgba(16, 38, 26, 0.18)';
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0, 0, 0, 0.22)';
      for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 2);
      // 四角準星框
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3;
      for (const [bx, by, dx, dy] of [[16, 16, 1, 1], [w - 16, 16, -1, 1], [16, h - 16, 1, -1], [w - 16, h - 16, -1, -1]]) {
        g.beginPath(); g.moveTo(bx, by + dy * 22); g.lineTo(bx, by); g.lineTo(bx + dx * 22, by); g.stroke();
      }
      // REC 與時間戳
      g.fillStyle = 'rgba(0,0,0,0.62)'; g.fillRect(24, 22, 228, 30); g.fillRect(w - 252, 22, 228, 30);
      g.fillStyle = '#ff2a2a'; g.beginPath(); g.arc(38, 37, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.font = '900 17px monospace'; g.textBaseline = 'middle';
      g.fillText('REC  CAM-03 3號櫃檯', 52, 37);
      const m = Math.min(this.minutes, CLOSE);
      const ts = `115/12/21 ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}:${String(Math.floor((m * 60) % 60)).padStart(2, '0')}`;
      g.fillText(ts, w - 242, 37);
      if (caption) {
        g.fillStyle = 'rgba(0,0,0,0.78)'; g.fillRect(0, h - 46, w, 46);
        g.fillStyle = '#ffd21f'; g.font = '900 20px sans-serif'; g.textAlign = 'center';
        g.fillText(`【監視器外流】${caption}`, w / 2, h - 22);
      }
      this.s.cctvUrl = c.toDataURL('image/jpeg', 0.84);
      this.s.cctvCaption = caption;
    } catch { /* WebGL context lost 等極端狀況略過 */ }
  }

  #end(key) {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.player.enabled = false;
    document.exitPointerLock?.();
    this.ambience?.stop?.(1); this.street?.stop?.(1);
    this.audio.play('stamp'); // 日報蓋章
    const L = this.ledger, s = this.s;
    s.facts = {
      served: s.served,
      complaints: L.complaints.map((c) => ({ min: c.min, who: c.who, via: c.via, text: c.text })),
      cashDiff: s.cashDiff, cashNote: s.cashNote, auditNotes: s.auditNotes ?? [],
      perf: s.perf,
      bossTalks: L.count('boss_talk'), bossLevel: this.bossLevel,
      police: L.count('police_visit'), alarms: L.count('alarm_false'),
      hits: this.#hitCount(), hurt: this.#hurtCount(), filmed: L.count('filmed'),
      scams: Math.max(s.scamsStopped, L.count('scam_stopped')),
      bento: L.count('bento_bite'), microwave: L.count('microwave'), cracker: L.count('cracker'),
      timeline: L.report.filter((e) => e.text && e.kind !== 'served').map((e) => ({ min: e.min, text: e.text, kind: e.kind })),
    };
    setTimeout(() => this.onEnd?.(key, this.s), 1200);
  }

  // ---------- 小工具 ----------
  // 誰看到了：在場客人記下 saw[act]，輪到他時態度會不一樣
  witness(act, pos, opts) { return witness(this.crowd, act, pos ?? this.player.pos, opts); }

  #head(c) { return c.person.getHeadPosition(new THREE.Vector3()); }

  #monitor(lines) { drawMonitor(this.branch.anchors.monitor.tex, lines.filter((l) => l !== undefined)); }

  #leds() {
    const n = this.crowd.calledNumber;
    const w = this.crowd.waiting.length;
    this.branch.leds.lobby.draw(n > 100 ? `A${n}` : '----', n > 100 ? '請至 3 號櫃檯' : '');
    this.branch.leds.teller.draw(n > 100 ? `A${n}` : '----', `等候 ${w} 人`);
    const m = Math.min(this.minutes, CLOSE);
    this.branch.leds.clock.draw(`115/12/21 ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`);
  }

  // 每一格：決定「現在要做什麼」、下一個要點的東西、自動走的目標，並更新提示
  #autoTarget(dt = 0) {
    const a = this.branch.anchors, p = this.player;
    const desk = a.playerSpot;
    const at = (obj) => obj?.getWorldPosition ? obj.getWorldPosition(new THREE.Vector3()) : obj ?? null;
    const kb = () => this.branch.interact.find((m) => m.userData.interact.id === 'keyboard');
    let tgt = null, goal = null, icon = '👆', kind = '', mark = null;
    const st = this.step, held = this.held?.kind, svc = this.svc;
    if (this.phase === 'audit') {
      p.autoTarget = null;
      this.hud.goal(this.coin?.follow ? '快攔住落跑的珮珮姐討回 100 元！' : '跟著「叮」聲，找出 1 元', this.coin?.follow ? '🏃‍♀️' : '👂', 'alert');
      this.#mark(this.coin?.follow ? this.coin.mesh.position : null); return;
    }
    if (this.phase === 'ended') { this.hud.goal(null); this.#mark(null); return; }
    if (!svc) {
      if (this.crowd.waiting.length) { goal = this.s.served === 0 ? '點紅色按鈕，叫第一位客人' : '點紅色按鈕叫下一號'; mark = at(a.callButton); }
      else { goal = '大廳暫時沒人，喘口氣'; icon = '☕'; kind = 'wait'; }
      tgt = { pos: desk, look: at(a.callButton) };
    } else if (!svc.arrived) {
      goal = `A${svc.customer.number} 走過來了…`; icon = '🚶'; kind = 'wait';
      tgt = { pos: desk, look: this.#head(svc.customer) };
    } else if (svc.scamPhone && !svc.phoneSmashed) {
      goal = '他在跟詐團講電話！按🎯丟他手機'; icon = '📵'; kind = 'alert';
      mark = this.#head(svc.customer); tgt = { pos: desk, look: mark };
    } else if (svc.fake === 'shown' && this.fakeBill) {
      goal = '嗶！點紅色偽鈔挑出來'; icon = '🚨'; kind = 'alert';
      mark = at(this.fakeBill); tgt = { pos: desk, look: mark };
    } else if (svc.flawState === 'shown') {
      if (held === 'reject_stamp') { goal = '點單據蓋【退件】（或直接蓋他額頭！）'; icon = '🔴'; kind = 'alert'; mark = at(svc.items.form); }
      else { goal = '單據有鬼！拿起紅色【退件章】'; icon = '🚨'; kind = 'alert'; mark = at(a.rejectStamp); }
      tgt = { pos: desk, look: mark };
    } else if (st === 'stamp') {
      if (held === 'stamp') { goal = '點單據，蓋章！'; mark = at(svc.items.form); }
      else { goal = '先拿起印章'; mark = at(a.stamp); }
      tgt = { pos: desk, look: mark };
    } else if (st === 'passbook') {
      if (held === 'passbook') { goal = '拿去後面的補登機'; mark = new THREE.Vector3(2.6, 0.95, 4.1); tgt = { pos: new THREE.Vector3(2.6, 0, 3.45), look: mark }; }
      else { goal = '拿起客人的存摺'; mark = at(svc.items.passbook ?? a.docSpot); tgt = { pos: desk, look: mark }; }
    } else if (st === 'ask') { goal = '點客人，問清楚錢要做什麼'; icon = '💬'; mark = this.#head(svc.customer); tgt = { pos: desk, look: mark }; }
    else if (st === 'give') { goal = '點客人，把東西交還'; icon = '🤝'; mark = this.#head(svc.customer); tgt = { pos: desk, look: mark }; }
    else if (st === 'id') { goal = '點身分證核對'; icon = '🪪'; mark = at(svc.items.idcard); tgt = { pos: desk, look: mark }; }
    else if (st === 'count') { goal = '按點鈔機數錢'; icon = '💵'; mark = at(a.countingMachine).add(new THREE.Vector3(0, 0.12, 0)); tgt = { pos: desk, look: mark }; }
    else if (st === 'computer') { goal = '點鍵盤，電腦查詢'; icon = '⌨️'; mark = at(kb()); tgt = { pos: desk, look: mark }; }
    else if (st === 'phone') { goal = '點電話，通報主管和 165'; icon = '☎️'; mark = at(a.phone); tgt = { pos: desk, look: mark }; }
    else if (st === 'drawer') { goal = '點抽屜拿現金'; icon = '🗄️'; mark = at(a.drawer); tgt = { pos: desk, look: mark }; }
    const er = this.errand;
    if (er && (!svc || this.#outside())) {
      const ep = er.spot.clone().setY(er.npc ? 1.25 : 1.0);
      const out = this.#outside();
      goal = out ? er.def.goal + (er.npc ? '，點他' : '，點它') : '外場：' + er.def.goal; icon = er.def.icon; kind = 'alert';
      mark = out || this.camera.position.distanceTo(ep) < 6 ? ep : new THREE.Vector3(STAFF_PASS.minX + 0.5, 1.0, 0.2);
      tgt = { pos: this.#routeTo(er.stop), look: ep };
    } else if (this.#outside() || (p.guideT > 5 && p.pos.distanceTo(desk) > 0.3)) {
      goal = this.#outside() ? '回櫃檯（右邊員工通道）' : '走回 3 號座位'; icon = '↩️'; kind = 'wait';
      mark = new THREE.Vector3(STAFF_PASS.minX + 0.5, 1.0, 0.2); tgt = { pos: this.#routeTo(desk), look: a.callButton ? at(a.callButton) : null };
    }
    if (this.phase === 'closing' && !svc) { goal = '鐵門拉下了，等抓帳…'; icon = '🔒'; kind = 'wait'; mark = null; }
    p.autoTarget = tgt;
    // 自動走到了就停（免得一直鎖住視角）
    if (tgt && p.guideT > 1 && !er?.walkUse && Math.hypot(p.pos.x - tgt.pos.x, p.pos.z - tgt.pos.z) < 0.25) p.guideT = 0.4;
    // 外場任務／回櫃檯：點提示條就自動走過去（手機不用自己找路）
    let onTap = null;
    if (er && (!svc || this.#outside())) onTap = () => { er.walkUse = true; p.guide(30); };
    else if (this.#outside()) onTap = () => p.guide(30);
    else if (mark && tgt && (!this.markScreen?.onScreen || p.pos.distanceTo(desk) > 0.6)) onTap = () => p.guide(12);
    this.hud.goal(goal, icon, kind, onTap);
    // 換到新的一步：手機自動把視線轉過去（玩家不用自己找）
    if (er?.walkUse && this.camera.position.distanceTo(er.spot.clone().setY(1.6)) < 2.3) { er.walkUse = false; this.player.guideT = 0; this.#doErrand(); }
    const key = `${er?.def.id ?? ''}:${svc?.customer.number ?? '-'}:${st ?? (svc ? 'walk' : 'idle')}:${held ?? ''}:${svc?.fake ?? ''}:${svc?.flawState ?? ''}`;
    if (key !== this.lastGoalKey) {
      this.lastGoalKey = key; this.stepIdle = 0;
      if (this.isTouch && tgt && mark) p.guide(2.5);
    }
    this.stepIdle += dt;
    this.#mark(mark, this.s.served < 1 || this.stepIdle > 6);
  }

  // ---------- 外場任務 ----------
  #outside() { return this.player.pos.z < 0.7; }

  // 走路的下一個點：櫃員區和大廳之間要經過右邊的員工通道
  #routeTo(dest) {
    const p = this.player.pos, gx = (STAFF_PASS.minX + STAFF_PASS.maxX) / 2;
    const meIn = p.z > 0.7, destIn = dest.z > 0.7;
    if (meIn === destIn) {
      if (!meIn) return dest.clone().setY(0).add(new THREE.Vector3(0, 0, 0));
      return dest.clone();
    }
    const inner = new THREE.Vector3(gx, 0, 1.05), outer = new THREE.Vector3(gx, 0, -1.35);
    const inPass = p.x > STAFF_PASS.minX && p.z < 0.9 && p.z > -1.1;
    if (inPass) return meIn ? outer : inner;
    const first = meIn ? inner : outer;
    return Math.hypot(p.x - first.x, p.z - first.z) < 0.25 ? (meIn ? outer : inner) : first;
  }

  #tickErrand(dt) {
    if (this.phase !== 'shift') { if (this.errand) this.#clearErrand(); return; }
    if (!this.errand) {
      this.errandCd -= dt;
      if (this.errandCd <= 0 && !this.svc && this.s.served >= 1 && this.minutes < 15 * 60 + 20) this.#startErrand();
      return;
    }
    const er = this.errand;
    er.t -= dt;
    er.npc?.update(dt, performance.now() / 1000);
    if (er.npc) er.npc.person.lookAt(this.camera.position);
    if (er.t <= 0) {
      this.#applyFx({ complaint_risk: 5, san: -3 });
      this.hud.toast(`外場沒人處理：${er.def.goal}（客訴 +5）`, 'bad');
      this.#clearErrand();
    }
  }

  #startErrand() {
    const pool = ERRANDS.filter((e) => !this.errandsDone.has(e.id));
    if (!pool.length) { this.errandCd = 9999; return; }
    const def = pool[Math.floor(Math.random() * pool.length)];
    const spot = new THREE.Vector3(def.at[0], 0, def.at[1]);
    const stand = spot.clone();
    // 玩家走到的位置：在人／機器前面 1.1 公尺（往大廳中間），不要撞進去
    const toCenter = new THREE.Vector3(-1, 0, -7).sub(spot).setY(0).normalize();
    const er = { def, spot: stand.clone(), stop: spot.clone().addScaledVector(toCenter, 1.6), t: 70, hits: [] };
    if (def.npc) {
      const person = prepPerson(createPerson({ seed: 900 + Math.floor(Math.random() * 99), role: 'customer', archetype: def.npc.archetype }));
      person.group.position.copy(stand);
      this.scene.add(person.group);
      const w = new Walker(person); w.yaw = def.face;
      person.group.rotation.y = def.face;
      person.setAction(def.npc.action); person.setExpression(def.npc.expr);
      er.npc = w;
    }
    // 機器或人：都給一個看不見的大點擊範圍
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.9, 1.0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hit.position.copy(spot).setY(0.95);
    hit.userData.interact = { id: 'errand', label: def.goal };
    this.scene.add(hit); er.hits.push(hit);
    this.errand = er;
    this.refreshTargets();
    this.audio.play('phone_notify');
    this.hud.pop(innerWidth / 2, innerHeight * 0.3, `${def.icon} 外場狀況！`, 'bad');
    this.voice.say({ name: def.line[0], text: def.line[1], at: stand.clone().setY(1.5) });
  }

  #rayHitsFar(ndc) {
    this.ray.setFromCamera(ndc, this.camera); this.ray.far = 30;
    const hit = this.ray.intersectObjects([...this.branch.interact, ...this.dynamic], true).some((h) => { let o = h.object; while (o && !o.userData.interact) o = o.parent; return !!o; });
    this.ray.far = REACH;
    return hit;
  }

  #rayHitsErrand(ndc) {
    const er = this.errand; if (!er) return false;
    this.ray.setFromCamera(ndc, this.camera); this.ray.far = 40;
    const hit = this.ray.intersectObjects(er.hits, false).length > 0;
    this.ray.far = REACH;
    return hit;
  }

  #doErrand(viaFantasy = false) {
    const er = this.errand; if (!er) return;
    const d = er.def;
    this.errandsDone.add(d.id); this.s.errands++;
    if (!viaFantasy) {
      this.#applyFx(d.fx);
      if (d.scam) this.s.scamsStopped++;
      this.voice.say({ name: d.done[0], text: d.done[1], at: er.spot.clone().setY(1.5) });
      this.hud.toast('✔ ' + d.toast.replace(/（.*?）/g, ''), 'good', 3200);
      this.audio.play('cha_ching');
      this.player.playHands(d.npc ? 'grab' : 'press');
      if (!d.npc) this.audio.play('stamp');
      if (er.npc) { er.npc.person.setAction(d.id === 'line_cutter' ? 'shrug' : 'wave'); er.npc.person.setExpression(d.id === 'line_cutter' ? 'bored' : 'happy'); }
    }
    this.s.score += d.score; this.hud.score(this.s.score);
    this.#pop(`+${d.score} 外場支援`, 'good');
    const old = er;
    this.errand = null; this.errandCd = 55 + Math.random() * 35;
    this.refreshTargets();
    setTimeout(() => this.#clearErrand(old), 2600);
  }

  #hitErrand(dir) {
    const er = this.errand; if (!er?.npc) return;
    const d = er.def, p = er.npc.person;
    if (!d.canHit) { p.hit?.(dir, 0.4); return this.react.hurtPerson(p, d.line[0], er.spot); }
    p.hit?.(dir, 1);
    if (d.canHit === 'phone') {
      this.s.scamsStopped++;
      this.#fantasy('詐團電話，我幫你掛了！', { conscience: 8, san: 8, fun: 12, complaint_risk: 2 });
      this.voice.say({ group: 'scammer_lost', name: '（手機飛出去前）', at: er.spot.clone().setY(1.5) });
      this.hud.toast(d.toast, 'good', 3200);
      return this.#doErrand(true);
    }
    this.#fantasy(d.fantasy ?? '號碼牌伺候', d.fantasyFx ?? { san: 6, fun: 10, complaint_risk: 3 });
    p.setAction('stunned'); p.setExpression('dizzy');
    this.#doErrand(true);
  }

  #clearErrand(er = this.errand) {
    if (!er) return;
    if (er.npc) this.scene.remove(er.npc.person.group);
    for (const h of er.hits) this.scene.remove(h);
    if (er === this.errand) { this.errand = null; this.refreshTargets(); }
  }

  // 3D 發光圈＋教學手指／畫面外箭頭
  #mark(pos, hand = false) {
    if (!pos) { this.ring.visible = false; this.hud.pointer(null); this.markScreen = null; return; }
    const t = performance.now() / 1000;
    this.ring.visible = true;
    this.ring.position.copy(pos);
    const d = this.camera.position.distanceTo(pos);
    this.ring.scale.setScalar(Math.max(0.16, d * 0.12) * (1 + Math.sin(t * 6) * 0.15));
    const v = pos.clone().project(this.camera);
    const behind = v.z > 1;
    let x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
    const m = 40;
    const onScreen = !behind && x > m && x < innerWidth - m && y > m + 120 && y < innerHeight - 170;
    this.markScreen = { x, y, onScreen };
    if (onScreen) { this.hud.pointer({ x, y, onScreen: true }, hand); return; }
    // 畫面外：在邊緣畫箭頭指過去
    let dx = x - innerWidth / 2, dy = y - innerHeight / 2;
    if (behind) { dx = -dx; dy = -dy; }
    const ang = Math.atan2(dy, dx);
    const rx = innerWidth / 2 - 50, ry = innerHeight / 2 - 150;
    const k = Math.min(rx / Math.abs(Math.cos(ang) || 1e-6), ry / Math.abs(Math.sin(ang) || 1e-6));
    this.hud.pointer({ x: innerWidth / 2 + Math.cos(ang) * k, y: innerHeight / 2 + Math.sin(ang) * k, onScreen: false, angle: ang }, false);
  }

  // 截圖／測試用：直接叫號並讓客人瞬間到櫃檯
  debugCall({ safe = true } = {}) {
    this.#callNext();
    const c = this.svc?.customer; if (!c) return;
    if (safe && c.event.protected) { let e; do { e = this.deck.draw(); } while (e.protected); c.event = e; this.svc.event = e; this.svc.steps = this.deck.stepsFor(e); this.svc.scamPhone = false; this.hud.task(this.svc); }
    c.path = []; c.pos.copy(this.branch.anchors.custSpot); c.person.group.rotation.y = 0; c.targetYaw = 0;
    c.state = 'at_window'; this.#customerArrived();
  }
  debugFantasy() { const c = this.svc?.customer; if (c) this.#onHit({ kind: 'ticket' }, { kind: 'customer', person: c.person, customer: c }, new THREE.Vector3(0, 0, -1)); }
  debugOverdrive() { this.#overdrive(); }
  debugFake() { const svc = this.svc; if (!svc) return; const i = svc.steps.indexOf('count'); if (i < 0) svc.steps.splice(svc.stepIndex, 0, 'count'); else svc.stepIndex = i; svc.fake = 'shown'; this.#spawnFakeBill(); this.hud.task(svc); }
  debugErrand(id) { if (this.errand) this.#clearErrand(); const keep = ERRANDS.filter((e) => e.id !== id).map((e) => e.id); this.errandsDone = new Set(keep); this.#startErrand(); this.errandsDone = new Set(); }
  get errandInfo() { const e = this.errand; return e ? { id: e.def.id, x: e.spot.x, z: e.spot.z } : null; }
  debugAudit() { this.minutes = CLOSE; this.#closeShop(); this.#startAudit(); }

  // 給 main 用：丟東西目標清單
  refreshTargets() {
    const t = this.crowd.list.filter((c) => !c.flattened && c.state !== 'outside').map((c) => ({ person: c.person, kind: 'customer', customer: c }));
    t.push({ person: this.coworker, kind: 'coworker' }, { person: this.boss, kind: 'boss' }, { person: this.guard, kind: 'guard' });
    if (this.errand?.npc) t.push({ person: this.errand.npc.person, kind: 'errand' });
    this.projectiles.targets = t;
  }
}
