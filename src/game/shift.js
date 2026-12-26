import { RightHand } from './hand.js';
import { DeskFeel } from './desk-feel.js';
import { prepPerson } from './quality.js';
import { manOn, pickAt, idOf, belowFace, CHEST } from './aim.js';
import { Eyes } from './eyes.js';
// 一班的遊戲邏輯：14:00 → 15:30 叫號辦業務、反擊、同事主管、鐵門、抓帳、結局。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';
import { WINDOWS_X, COUNTER_TOP, drawMonitor, drawMemo, STAFF_PASS } from '../scene/branch.js';
import { verdictOf, VERDICTS, FAREWELL } from './verdict.js';
import { scamSet, endOf } from './scam-talk.js';
import { TODAY } from './today.js';
import { STEP_DEFS, deskItemsFor, bizOf, amountOf, accountInfoFor, openingLineFor, askReplyFor, roastLineFor } from './events.js';
import { ERRANDS } from './errands.js';
import { Reactions } from './reactions.js';
import { Police } from './police.js';
import { recastDelivery } from './crowd.js';
import { whoIs } from './who.js';
import { Ledger, witness } from './ledger.js';
import { feel, another } from './mood.js';
import { SOUND_NAMES } from '../audio/sfx.js';
import { Peipei, Talk } from './peipei.js';
import { Walker } from './walk.js';
import { Lunch } from './lunch.js';
import { ticketFrom, makeTicket, makeStampProp, makePassbook, makeIdCard, makeForm, makeCash, makeCoin, makeStampMark, makeDmFlyer, makeBentoBox } from './props.js';
import { routeTo } from '../scene/nav.js';
import { grab } from '../load.js';
import { foresee, stockOpening } from '../audio/stock.js';

// 上班中第一次用到才需要的分塊：標題畫面閒著的時候先抓好，用到時就不用等、斷網也照演。一個一個來，不跟畫面搶
export async function warm() {
  for (const get of [() => import('./mayhem/mayhem.js'), () => import('./pacing.js'), () => import('./greet.js'), () => import('./rage.js'), () => import('./notice.js'), () => import('./daily.js'), () => import('./stall.js'), () => import('./absurd/index.js'), () => import('./chase.js'), () => import('./bail.js'), () => import('../scene-play/index.js')]) await grab(get);
}
import { Cctv } from './cctv.js';
import { collect, judge, tell } from './endings.js';
import { Recorded } from './recorded.js';
export * as report from '../ui/report.js'; // 日報跟這一包一起載入，不佔首屏
import { makeCoinBag, makeOrangeBag, makeSeal, makeInkPad } from './props.js';

const START = 14 * 60, CLOSE = 15 * 60 + 30;

const SEC_PER_MIN = 6.6; // 90 遊戲分鐘 ≈ 10 分鐘
const REACH = 2.5;
// 收走的單子、證件、印章：形狀也還給顯示卡，不然一班幾十張一直疊上去。共用的（keep，documents.js）留著；萬一之後又拿出來用，three.js 會自己再傳一次
const scrap = (m) => m.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
const LOBBY_VIEW = new THREE.Vector3(0, 1.0, -4.6); // 坐在位子上平常看出去的地方

// ---------- 節奏：亂玩多久會被襄理請回家（襄理階梯）----------
// 今天的事會累積成火氣：客訴一件 1 分，別的紀錄可以帶 boss: 1~3。到了門檻他就走出來，一次只升一級：
// 1 走到背後唸一句 → 2 站在背後盯你辦完一位 → 3「下班來我辦公室一趟」→ 4「東西收一收，先回家」（這一班提前結束）。
// 襄理走到你背後講的話：客訴的種類 → 第一、二、三次
const BOSS_LINES = {
  throw: ['剛剛有客人來講，說你拿東西丟人。你注意一下。', '又是 3 號，又是丟東西。我站這裡看你辦完這一位。', '客人說你拿東西丟他……你，下班來我辦公室一趟。'],
  wait: ['剛剛有客人來講，說 3 號都沒人理他。你注意一下。', '又是 3 號，又放客人在那邊等。我站這裡看你辦完這一位。', '客人說等了半天沒人理……你，下班來我辦公室一趟。'],
  refuse: ['剛剛有客人來講，說你不幫他辦。你注意一下。', '又是 3 號，又把客人推掉。我站這裡看你辦完這一位。', '客人說你不幫他辦……你，下班來我辦公室一趟。'],
  phone: ['剛剛 0800 轉來一通，說 3 號櫃檯有狀況。你注意一下。', '又是 3 號。我站這裡看你辦完這一位。', '你，下班來我辦公室一趟。'],
  told: ['剛剛那位客人在門口跟我講，說 3 號櫃檯有狀況。你注意一下。', '又是 3 號。我站這裡看你辦完這一位。', '你，下班來我辦公室一趟。'],
  heard: ['我在裡面都聽到了，說 3 號櫃檯有狀況。你注意一下。', '又是 3 號。我站這裡看你辦完這一位。', '你，下班來我辦公室一趟。'],
};
const OWN = /^(ticket|wig|orange|snack|drink|cactus)$/; // 你自己的東西：客人走了還拿在手上
const BOSS_HEAT = [2, 5, 9, 14]; // 火氣累積到幾分升到第 1～4 級
// 升到第 1、2、3 級之後，至少隔幾秒才會再走出來升下一級（他走出來講話、站著盯的時間不算在內）。
// 越後面隔越久：前面很快就有人來唸你，最後那一步留比較長的時間。警察那邊的節奏在 police.js 開頭。
const BOSS_STEP_GAP = [90, 140, 180];
const BOSS_RETRY = 5; // 輪到他走出來、但人不在位子上（在巡櫃或處理別的事）：過幾秒再試一次
const BOSS_WATCH = [5, 22, 8]; // 第 1、2、3 級走出來之後，在你背後站幾秒才回辦公室

const EMO_GROUP = {
  聲音越來越大: 'cust_angry', 理直氣壯: 'cust_angry', 一臉不耐煩: 'cust_angry',
  小聲但很急: 'cust_urgent', 笑得很客氣但很堅持: 'cust_polite', 裝沒事: 'cust_calm',
  眼眶紅紅的: 'cust_sad', 快哭出來: 'cust_sad',
  開心: 'cust_polite', 平常: 'cust_calm', 客氣: 'cust_polite', 有點緊張: 'cust_calm', // 日常的客人（daily-people.js）
};
const EMO_FACE = {
  聲音越來越大: 'angry', 理直氣壯: 'smug', 一臉不耐煩: 'bored', 小聲但很急: 'shocked',
  笑得很客氣但很堅持: 'forced_smile', 裝沒事: 'neutral', 眼眶紅紅的: 'sad', 快哭出來: 'crying',
  開心: 'happy', 平常: 'neutral', 客氣: 'polite', 有點緊張: 'nervous',
};
const PATIENCE = { 聲音越來越大: 38, 理直氣壯: 42, 一臉不耐煩: 40, 小聲但很急: 46, 笑得很客氣但很堅持: 60, 裝沒事: 58, 眼眶紅紅的: 70, 快哭出來: 70, 開心: 76, 平常: 62, 客氣: 82, 有點緊張: 66 };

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

export class Shift {
  constructor(k) {
    Object.assign(this, k); // scene, camera, branch, player, crowd, deck, audio, voice, hud, projectiles, money, onEnd
    this.ray = new THREE.Raycaster();
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3();
    this.dynamic = []; // 桌上客人的東西（可互動）
    this.leaving = new Set(); // 已經沒人用、過一下才收走的東西：換班時還沒收的由 sweep 一起收
    this.timeScale = 1;
    this.slowmo = 0;
    this.ledger = new Ledger(() => this.minutes ?? START); // 今天真的發生了什麼（取代理智／爽度量表）
    this.crowd.known = (c) => { const who = whoIs(c); return this.ledger.timeline.some((e) => e.who === who); }; // 事件簿上有名字的人不換號碼
    this.ledger.here = (who) => !/^A\d+$/.test(who) || this.crowd.list.some((c) => whoIs(c) === who); // 這個號碼的人還在行裡嗎
    this.#setupStaff();
    // 世界對亂玩的反應（個性看不到，只看得到人的反應）
    const kit = {
      endService: (o) => this.#endService(o),
      monitor: (lines) => this.#monitor(lines),
      leds: () => this.#leds(),
      bossReturn: (ms) => this.#bossReturn(ms),
      snap: (text, d = 0.15) => this.#scheduleSnap(text, d),
      drop: () => this.#drop(), clearHeld: () => this.#clearHeld(),
      gift: (g) => (g ? this.#placeGift(g) : this.#clearGift()), // 客人請你的東西放在櫃檯上（daily.js）
    };
    this.hand = new RightHand(this, (it) => this.#putBack(it)); // 右手拿什麼：全部從這裡算（hand.js）
    this.desk = new DeskFeel(this); // 蓋章、點鈔、丟東西的準星
    this.react = new Reactions(this, kit);
    this.police = new Police(this, this.react, kit); // 巡簽、報案、警民連線、阻詐護鈔
    ticketFrom(() => [this.crowd.nextNumber, this.crowd.waiting.length]); // 號碼牌上印的：下一張幾號、前面還有幾個人
    this.projectiles.onHit = (p, t, dir) => this.#onHit(p, t, dir);
    this.eyes = new Eyes(this); // 鏡頭什麼時候帶到誰臉上（eyes.js）
    this.player.onAction = (a, key) => this.#onAction(a, key);
    this.player.onTap = (nx, ny, cx, cy) => this.tapAt(nx, ny, cx, cy);
    this.player.holdable = (nx, ny) => this.#holdable(nx, ny);
    new Recorded(this); this.director = this.startTalk(this); // 誰能開口、對話框（src/talk/）
    this.voice.subtitle = (who, text, sec, line) => (line ? this.director.pack.show(who, text, sec, line) : this.hud.subtitle(who, text, sec));
    // 下一個要點的東西：發光脈動圈
    const rc = document.createElement('canvas'); rc.width = rc.height = 128;
    { const g = rc.getContext('2d'); g.lineWidth = 12; g.strokeStyle = '#ffd21f'; g.shadowColor = '#ffd21f'; g.shadowBlur = 14; g.beginPath(); g.arc(64, 64, 44, 0, Math.PI * 2); g.stroke(); }
    this.ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(rc), depthTest: false, transparent: true }));
    this.ring.renderOrder = 20; this.ring.visible = false;
    this.scene.add(this.ring);
    this.isTouch = matchMedia('(pointer: coarse)').matches;
  }

  // 要按著不放才有用的：數鈔票（按久會超頻）、拖倒在地上的人、滅火器
  #holdable(x, y) {
    if (this.phase === 'ended' || this.bail) return false;
    if (this.held?.kind === 'extinguisher') return true;
    this.#hover({ x, y }, true); const id = this.hover?.id; this.downHit = { x, y, h: this.hover }; this.hover = null; this.hud.hint(null);
    return id === 'counter_machine' || id === 'cash' || id === 'wp:body';
  }

  // 手機：直接點畫面上的東西。回傳 true 表示點到了可以操作的東西
  tapAt(nx, ny, cx, cy) {
    if (this.phase === 'ended' || !this.player.enabled) return false;
    if (this.bail) { this.bail.tap(); return true; }
    this.#hover({ x: nx, y: ny }, true);
    { const d = this.downHit; this.downHit = null; if (d?.h && d.x === nx && d.y === ny && (d.h.obj.parent || d.h.obj.group?.parent)) this.hover = d.h; } // 點到什麼看按下那一刻：放開之前鏡頭、客人可能動了
    if (!this.hover && this.errand && this.#rayHitsErrand({ x: nx, y: ny })) {
      // 點到遠處的外場任務：自動走過去，到了再處理
      this.errand.walkUse = true; this.player.guide(30);
      this.hud.toast('走過去處理…（拉搖桿可以取消）');
      return true;
    }
    if (!this.hover && this.away && this.#rayHitsFar({ x: nx, y: ny })) {
      // 點到看得到、但太遠的東西：先自動走回櫃檯（到了再點一次）
      this.player.guide(30);
      this.hud.toast('太遠了，先走過去…');
      return true;
    }
    if (!this.hover && !this.inScene && this.#peekAt({ x: nx, y: ny })) return true;
    if (this.sceneplay?.blocks('use')) return false;
    if (!this.hover) return !!this.react.daily?.use(); // 點空的地方：把手上請你的東西吃掉、喝掉
    const G = this.react.greet; // 你還沒開口：點他本人不算選了哪一句；直接拿證件、按鍵盤，等於講了招呼
    if (G?.on) { if (this.hover.id === 'customer') return false; if (this.hover.id !== 'heckler') G.quick(this.hover.id); }
    this.lastTap = { x: cx, y: cy };
    this.#squash(this.hover.obj);
    this.#use();
    return true;
  }

  // 手機點電腦螢幕、點貼在上面的便條：拉近看（再點一次放掉）
  #peekAt(ndc) {
    if (this.eyes.zoom) { this.eyes.zoom.t = 0; return true; }
    this.ray.setFromCamera(ndc, this.camera); this.ray.far = REACH; const mon = this.branch.anchors.monitor.mesh, h = this.ray.intersectObject(mon, true)[0]; if (!h) return false;
    this.eyes.peek(h.object === this.branch.anchors.memo ? 'memo' : 'monitor', 5); return true;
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
    // 「襄理今天請假」：他整天不在。人從場景拿掉，也不走階梯、不巡櫃、不接客訴、叫不出來；警察最多抄資料（police.js）
    this.bossAway = chill === true;
    this.boss.group.visible = !this.bossAway;
    if (this.bossAway) this.scene.remove(this.boss.group); else if (!this.boss.group.parent) this.scene.add(this.boss.group);
    // 襄理聽得到今天發生的事：客訴、或帶 boss 權重的紀錄，都會讓他走出來
    this.bossHeat = 0; this.bossLevel = 0; this.bossCd = 0; this.bossDue = null; this.bossWhy = null; this.bossBusy = false; this.bossWatch = 0;
    this.bossListener ??= (e) => this.#bossHears(e);
    this.ledger.listeners = (this.ledger.listeners ?? []).filter((f) => f !== this.bossListener);
    this.ledger.on(this.bossListener);
    this.cctv?.dispose(); this.cctv = new Cctv(this);
    this.react.reset(); this.combo = 0; this.stepIdle = 0; this.lastGoalKey = ''; this.fakeIntro = false; this.tutorialPicked = false;
    this.#clearErrand(); this.errandCd = 40; this.errandsDone = new Set(); this.s.errands = 0;
    this.minutes = START;
    this.police.reset(); this.earlyGates = 0; this.#clearGift();
    this.phase = 'shift';
    this.svc = null;
    this.player.setHeld(null); this.#clearHeld(); // 上一班下班時手上拿著的（玩家的手整頁共用一份，模型和字都要收掉）
    this.thrownFx = []; // 剛丟出去、畫面上還在從手滑進飛行路線的東西
    this.awakened = false;
    this.awakenT = 0;
    this.bentoBites = 3;
    this.micCd = 0;
    this.coworkerBusy = 0;
    this.shoveCount = 0;
    this.afterTimers = [];
    this.nextArrival = 6;
    this.nagTimer = 18;
    this.bossTimer = 45;
    this.helpTimer = 0; this.helpTick = 0;
    this.director.reset(); this.talk.reset(); this.peipei.reset(); this.lunch.reset();
    this.rusher = null;
    this.ended = false;
    this.quitArmed = 0; this.seenAt = {}; // 剛剛發生過什麼、幾點（客人講「剛剛…」之前要核對）
    if (this.branch.anchors.bento) this.branch.anchors.bento.visible = true;
    this.branch.anchors.bentoMeat?.forEach((m) => { m.visible = true; });
    if (this.branch.anchors.stamp) this.branch.anchors.stamp.visible = true;
    if (this.branch.anchors.rejectStamp) this.branch.anchors.rejectStamp.visible = true;
    if (this.branch.anchors.memoTex) drawMemo(this.branch.anchors.memoTex, 0);
    this.crowd.prefill(8);
    // 電腦版開場稍微往左下看：叫號鈕要露在畫面裡，不能壓在最下面那排按鍵說明底下
    // 手機開場視線壓到 -0.27：頭上的 3 號窗口吊牌整個在畫面外（-0.2 的時候下半截卡在畫面上緣，被叫號燈切一半）
    this.player.pos.set(0, 0, 1.05); this.player.yaw = this.isTouch ? 0 : 0.16; this.player.pitch = this.isTouch ? -0.27 : -0.32;
    this.introT = this.isTouch ? 1.6 : 0; // 手機開場先正對大廳（看得到客人和櫃檯）停一下，再把視線帶到叫號鈕
    this.player.enabled = true;
    this.branch.anchors.gate.set(1);
    this.#monitor(['桂圓銀行 臨櫃作業系統', '3 號櫃檯　待叫號', '今日協銷：0 / 3', '!公告：注意證件真偽與憑條塗改']);
    this.#leds();
    this.hud.stats(this.s);
    this.hud.deckBadges?.(this.bentoBites, this.s.perf);
    this.hud.queue(0, this.crowd.waiting.length);
    this.hud.task(null);
    this.#after(() => stockOpening(this), 2500);
    this.ambience = this.audio.loop?.('amb_lobby', { volume: 0.55 });
    this.street = this.audio.loop?.('amb_street', { at: { x: 0, y: 1.5, z: -15 }, volume: 0.8 });
    // 荒唐突發事件（搶匪抽號碼牌、山羊開戶……）：整包延後載入，不佔首屏
    // 節奏總管（pacing.js）：自己會冒出來的事都先問它，主舞台一次只有一件大事
    grab(() => Promise.all([import('./absurd/index.js'), import('./pacing.js')])).then(([m, p]) => {
      if (this.projectiles.latest !== this.react) return; // 網路慢，抓到的時候已經換下一班了
      this.pace = p.start(this);
      this.absurd = m.start(this, {
        pick: (kind, mesh, name) => this.#pick(kind, mesh, name), drop: () => this.#drop(), clearHeld: () => this.#clearHeld(),
        advance: () => this.#advance(), endService: (o) => this.#endService(o), monitor: (lines) => this.#monitor(lines), callNext: () => { this.note?.(); this.#callNext(); },
      });
    });
  }

  // 自己會冒出來的事（kind 見 pacing.js）現在能不能來：1 可以、0 先等、-1 算了。還沒載入好先不派
  ok(kind) { return this.pace?.ask(kind) ?? 0; }
  get secPerMin() { return SEC_PER_MIN; }

  #setupStaff() {
    const x2 = WINDOWS_X[1];
    this.coworker = prepPerson(createPerson({ seed: 77, role: 'coworker', archetype: 'office', look: { hair: 'bun' } }));
    this.coworker.voiceId = 'coworker';
    this.coworker.group.position.set(x2, 0, 1.15);
    this.coworker.group.rotation.y = Math.PI - 0.9; // 側身朝向 3 號，方便你看到她在滑手機
    this.coworker.setAction('phone');
    this.coworker.setExpression('bored');
    this.scene.add(this.coworker.group);

    this.boss = prepPerson(createPerson({ seed: 12, role: 'boss' }));
    this.boss.voiceId = 'boss';
    this.boss.group.position.copy(this.branch.anchors.bossOffice);
    this.boss.group.rotation.y = Math.PI;
    this.boss.setAction('arms_crossed');
    this.scene.add(this.boss.group);
    this.bossWalker = new Walker(this.boss);
    this.bossState = 'office';

    this.guard = prepPerson(createPerson({ seed: 5, role: 'guard' }));
    this.guard.voiceId = 'guard';
    this.guard.group.position.set(3.3, 0, -12.7);
    this.guard.group.rotation.y = -0.4;
    this.guard.setAction('arms_crossed');
    this.scene.add(this.guard.group);
    // 客人走路時也會繞開這幾個人（crowd.js 的 Customer.#walk）
    this.crowd.extras = [this.guard, this.boss, this.coworker].map((p) => ({ pos: p.group.position, person: p }));

    // 珮珮姐的一天、午餐（WP-C）
    this.talk = new Talk(this);
    this.peipei = new Peipei(this, { handOff: () => this.#handOff() });
    this.lunch = new Lunch(this, { pick: (kind, mesh, name) => this.#pick(kind, mesh, name) });
  }

  // 過幾毫秒做一件事。跟著遊戲時間走，暫停就停（不要用 setTimeout）
  #after(fn, ms) { this.afterTimers.push({ t: ms / 1000, fn }); }

  // ---------- 每幀 ----------
  // 現在演的是哪一場。換場就把上一場的字、選項全部收掉：被上銬了還掛著「員警在巡，裝沒事」就是沒收
  get place() { const ch = this.police?.chase; return this.bail ? 'bail' : this.phase === 'ended' ? 'ended' : ch?.act || ch?.locked ? 'taken' : ch?.on ? 'chase' : this.phase === 'audit' ? 'audit' : 'shift'; }
  #sweep() {
    const p = this.place, was = this.wasPlace; if (p === was) return; this.wasPlace = document.body.dataset.place = p; if (!was) return;
    this.hud.sweep(); this.react.greet?.end(); this.react.stall?.end();
    if (p === 'taken' || p === 'bail' || p === 'ended') this.hud.task(null); else if (p === 'shift' && this.svc) this.hud.task(this.svc);
  }
  update(rawDt, t) {
    this.#sweep();
    if (this.bail) return this.bail.tick(rawDt, t); // 保釋過場（bail.js）：分行先停住
    this.cctv?.tick(rawDt);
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
    this.police.tick(dt, t);
    this.talk.tick(dt); this.peipei.tick(dt, t); this.lunch.tick(dt);
    this.coworker.update(dt, t);
    this.bossWalker.update(dt, t);
    if (this.trainee) { const w = this.trainee; w.update(dt, t); if (!w.leave) this.peipei.hold = Math.max(this.peipei.hold, 1); if (w.leave && !this.react.mayhem?.bodies.busy(w.person)) { const go = w.leave; w.leave = null; go(); } } // 被打倒了就等他爬起來再走
    this.guard.update(dt, t);
    this.projectiles.update(dt);
    this.#thrownFx();
    this.money.update(dt);
    this.director.tick(dt);
    this.voice.update(dt);
    this.hud.update(rawDt);
    this.#tickGate(dt);
    this.absurd?.tick(dt, t);
    this.pace?.tick(dt);
    this.sceneplay?.tick(dt, rawDt);
    if (this.phase === 'ended') return;

    this.#tickService(dt);
    if (!this.sceneplay?.on) this.#tickErrand(dt);
    this.#tickStaff(dt);
    this.#tickArrivals(dt);
    this.#tickHold(t); this.desk.tick(dt);
    if (this.look) this.deck.paper.tickHold(this, dt); // 拿起來看的單子
    if (this.deck.paper) (this.choose ??= new this.deck.paper.Choose(this, (id) => { this.hover = { id, obj: id === 'stamp' ? this.branch.anchors.stamp : this.branch.anchors.rejectStamp }; this.#use(); })).tick(); // 兩顆章上面的牌子
    this.#hover(); if (this.hover) { this.lastHover = this.hover; this.missT = 0; } else this.missT = (this.missT ?? 1) + dt;
    if (this.svc?.arrived) this.svc.hereT = (this.svc.hereT ?? 0) + dt;
    this.eyes.tick(dt);
    if (this.inScene) { this.quietT = 3; this.#mark(null); this.hud.aside(null); } else { this.#autoTarget(dt); if (this.desk.acting) this.#mark(null); }
    if (this.quitArmed > 0) this.quitArmed -= rawDt;
    // 人物看向玩家
    const eye = this.camera.position;
    if (this.svc?.cashIn && this.step === 'count') { this.svc.cashIn = false; const m = this.svc.items.cash; if (m) { m.visible = true; this.audio.play('cash_drawer', { at: m.position }); } }
    if (this.svc?.customer.state === 'at_window' && !this.sceneplay?.on) this.svc.customer.person.lookAt(eye);
    this.guard.lookAt(this.svc?.customer.pos ? this.tmp.copy(this.svc.customer.pos).setY(1.5) : null);
    this.react.notice?.eyes(eye);
  }

  #tickClock(dt) {
    this.minutes += dt / SEC_PER_MIN;
    const late = this.minutes >= 15 * 60 + 15;
    this.hud.clock(Math.min(this.minutes, CLOSE), late);
    if (Math.floor(this.minutes) !== this.lastMin) { this.lastMin = Math.floor(this.minutes); this.#leds(); }
    if (this.phase === 'shift' && this.minutes >= 15 * 60 + 27.5 && !this.rusher && this.ok('rusher') > 0) this.#spawnRusher();
    if (this.phase === 'shift' && this.minutes >= CLOSE) this.#closeShop();
    if (this.phase === 'closing' && !this.svc && this.closingT !== undefined) {
      this.closingT -= dt;
      if (this.closingT <= 0) this.#startAudit();
    }
  }

  #tickArrivals(dt) {
    this.hud.queue(this.s.served, this.crowd.waiting.length); // 鐵門拉下來之後辦完的也要算進左上角，跟電腦、日報同一個數字
    if (this.phase !== 'shift') return;
    this.nextArrival -= dt;
    if (this.nextArrival <= 0) {
      const lateness = (this.minutes - START) / (CLOSE - START);
      this.nextArrival = THREE.MathUtils.lerp(34, 18, lateness) * (0.7 + Math.random() * 0.6);
      if (this.crowd.list.length < 15) {
        this.crowd.arrive(this.deck.draw({ late: lateness > 0.6, at: lateness, spare: !this.rusher && this.minutes > CLOSE - 8 ? 1 : 0 }));
        this.audio.play('door_chime', { at: { x: 0, y: 2.5, z: -13.8 }, volume: 0.6 });
      }
    }
    const w = this.crowd.waiting.length; if (w !== this.ledW) { this.ledW = w; this.#leds(); } // 窗口上的燈跟左上角寫同一個數字
  }

  // ---------- 叫號與服務 ----------
  #callNext() {
    if (this.phase === 'audit' || this.note?.()) return; // note：位子上貼著「本櫃暫停」，先撕掉（bail.js）
    if (this.react.onCallPress()) { this.audio.play('number_beep'); this.player.playHands('press'); return; }
    const c = this.crowd.callNext();
    this.audio.play('dingdong');
    this.audio.play('number_beep', { at: { x: 0, y: 3, z: -0.3 } });
    this.player.playHands('press');
    if (!c) return;
    this.s.called = (this.s.called ?? 0) + 1; this.#leds();
    this.#after(() => { if (this.svc?.customer === c && !this.svc.arrived) this.callVoice = this.voice.say({ cut: true, gone: () => this.svc?.customer !== c || this.svc.arrived, key: `call_${c.number}`, name: '叫號廣播', text: `來賓，A${c.number}號，請到，3號櫃檯。`, display: `來賓 A${c.number} 號，請到 3 號櫃檯` }); }, 350);
    if (this.s.served === 0 && !this.tutorialPicked) {
      // 第一位當教學：步驟少、不是需要保護的客人
      this.tutorialPicked = true;
      if (!this.deck.first(c.event)) for (let i = 0; i < 60; i++) { const e = this.deck.draw({ book: true }); if (this.deck.first(e)) { c.event = e; break; } }
    }
    if (c.number === -1 && c.event.who === '' && this.deck.book) c.event = this.deck.book.plain(c.event); // 對手戲找來的人（scene-play/cast.js）：台詞在劇本裡，單子不要冒出別的事
    const verdict = c.event === RUSHER_EVENT ? null : verdictOf(c.event); // 這位該不該辦（verdict.js）
    const steps = c.event === RUSHER_EVENT ? ['ask', 'id', 'count', 'stamp', 'give'] : verdict?.steps ? [...verdict.steps] : this.deck.stepsFor(c.event);
    const acct = accountInfoFor(c.event, c.number);
    // 單子或證件有沒有問題（faults.js）
    const fault = c.event === RUSHER_EVENT ? null : this.deck.paper?.trouble(this, { e: c.event, steps, verdict, vip: acct.vip, served: this.s.served, sum: !!amountOf(c.event) }) ?? null;
    const who = this.deck.paper?.identify(c, this) ?? null; if (who) this.ledger.names[whoIs(c)] = who.name; // 這位是誰（identity.js）：證件、單子、螢幕、日報都用這一份
    this.svc = {
      customer: c, event: c.event, who, docs: null, steps, stepIndex: 0, patience: 1, arrived: false, items: {}, warned: 0,
      scamPhone: c.event.protected && c.event.cat === '關懷提問與阻詐', phoneSmashed: false,
      acct, fault, flaw: fault?.kind ?? null, flawState: fault ? 'hidden' : 'none', dmPushed: false, verdict, paper: null, sheets: c.event.sheets ?? 1,
    };
    this.#papers(this.svc);
    c.onAtWindow = () => this.#customerArrived();
    this.hud.task(this.svc);
    foresee(this, c, EMO_GROUP[c.event.emo] ?? 'cust_angry');
  }

  #customerArrived() {
    const svc = this.svc; if (!svc) return;
    const c = svc.customer, e = svc.event;
    svc.arrived = true; if (this.callVoice) { this.director.cutOff(this.callVoice); this.callVoice = null; } // 人已經站到櫃檯：廣播不用再叫他
    this.ledger.fireNextCustomer(svc);
    svc.patienceMax = (PATIENCE[e.emo] ?? 50) * (this.minutes > 15 * 60 ? 0.8 : 1) * (this.s.chill ? 1.6 : 1) * (e.calm ? 1.6 : 1);
    c.person.setExpression(EMO_FACE[e.emo] ?? 'neutral');
    c.person.setAction(svc.scamPhone ? 'phone' : 'idle');
    if (svc.docs?.who !== svc.who || svc.docs?.biz !== bizOf(e)) this.#papers(svc);
    if (svc.verdict?.id === 'scam') svc.labels = { phone: '你決定' }; // 兩個選項在 halt.js
    this.#placeItems();
    if (/零錢|硬幣/.test(bizOf(e))) svc.items.coinbag = this.#placeOwned('coinbag'); // 換零錢的人會拎一袋硬幣來
    this.hud.task(svc);
    // 他在大廳看過你做了什麼，走到窗口的第一句話就不一樣
    const seen = this.react.arrival(svc);
    const opening = () => {
      if (e.scene) return; // 對手戲自己有台詞
      const openLine = openingLineFor(e);
      if (e.arch === 'rusher') {
        this.voice.say({ group: 'rusher', speaker: c.voice, person: c.person, name: whoIs(c), at: this.#head(c) });
      } else if (openLine) {
        this.voice.say({ name: whoIs(c), text: another(this, { text: openLine, person: c.person, speaker: c.voice }), flow: true, open: true, gone: () => this.svc !== svc, person: c.person, at: this.#head(c) }); // flow：你問了他一定要答，不會因為別人講過就不講
      } else {
        const group = EMO_GROUP[e.emo] ?? 'cust_angry';
        this.voice.say({ group, speaker: c.voice, person: c.person, name: whoIs(c), at: this.#head(c) });
      }
    };
    if (this.react.greet?.start(svc, opening, seen)) { /* 你先開口，他才接話（greet.js） */ } else if (seen) {
      this.voice.say({ name: whoIs(c), text: seen.line, person: c.person, at: this.#head(c) });
      this.afterTimers.push({ t: 4.2, fn: () => { if (this.svc === svc && svc.stepIndex === 0) opening(); } });
    } else opening();
    this.#monitor([
      `${whoIs(c)}　${bizOf(e)}${amountOf(e) ? '・' + amountOf(e) : ''}`,
      ...this.#owner(svc),
      `存款餘額：${svc.acct.balance}`,
      svc.acct.tag,
      `今日協銷業績：${this.s.perf} / 3`,
    ]);
    if (svc.scamPhone) svc.scamTimer = 7;
  }

  // 客人自己帶來、放在櫃檯上的東西（零錢袋）。拿起來丟出去他會急。
  #placeOwned(kind) {
    const b = this.branch.anchors.docSpot;
    const m = makeCoinBag();
    m.position.set(b.x + 0.44, b.y + 0.004, b.z - 0.12);
    const tag = { id: kind, label: '客人的零錢袋' };
    m.traverse((o) => { if (o.isMesh) o.userData.interact = tag; });
    this.scene.add(m); this.dynamic.push(m);
    return m;
  }

  // 客人送來的東西：阿嬤的橘子、飲料、水……（daily.js 的 GIFTS）
  #placeGift(g = { kind: 'orange', label: '阿嬤送的橘子', make: makeOrangeBag }) {
    this.#clearGift();
    const m = g.make();
    m.position.set(-0.35, COUNTER_TOP + 0.052, -0.4); // 客人手邊、印章後面：坐著就看得到（原本那個位置被叫號機和點鈔機擋住）
    const tag = { id: 'orange', label: g.label }, hit = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); hit.position.y = 0.06; m.add(hit); // 看不見的大球：小東西也對得準
    m.userData.interact = tag; // 掛在最外層：branch.interact 裡的東西都是這樣
    this.scene.add(m); this.branch.interact.push(m);
    this.gift = m; m.userData.gift = g;
  }

  #clearGift() {
    const m = this.gift; if (!m) return;
    this.scene.remove(m);
    const i = this.branch.interact.indexOf(m); if (i >= 0) this.branch.interact.splice(i, 1);
    this.gift = null;
  }

  // 這位的單子和證件寫什麼（casebook.js 的 paperOf、documents.js 的 cardOf）。叫到號就先配好，照片在他走過來的路上拍（beforeRender）
  #papers(svc) {
    const F = this.deck.paper, c = svc.customer, e = svc.event, biz = bizOf(e); svc.paper = null; svc.docs = null; if (!F || !this.deck.book || !svc.who) return;
    svc.paper = this.deck.book.paperOf({ biz, amount: amountOf(e), flaw: svc.flaw === 'form' ? svc.fault.id : null, who: svc.who });
    const card = F.cardOf(svc.who, c.person, c.born, svc.fault);
    svc.docs = { who: svc.who, biz, card, nhi: /開戶|變更/.test(biz) && !svc.who.foreign ? F.cardOf(svc.who, c.person, c.born) : null, shot: false, onDesk: false, ring: false }; // TODO(待真櫃員校對)：開戶、變更資料的第二張證件收哪幾種
    if (svc.fault) svc.fault.wrong = card.wrong ?? svc.paper.wrong ?? svc.fault.wrong; // 事件簿、回來找你的時候都講這一句
  }
  #owner(svc) { const w = svc.who; return w && svc.paper ? [`戶名：${w.name}　${w.birth} 生`] : []; } // 螢幕上的是銀行留的資料，永遠是對的
  #form(svc) { const m = makeForm(); if (svc.paper) this.deck.paper.fillForm(m, svc.paper); return m; }
  #card(svc, nhi = false) {
    const m = makeIdCard(), F = this.deck.paper, d = svc.docs; if (!d) return m;
    if (d.card.photo && !d.shot) F.sketch(d.card.photo.look ?? {}); // 照片還沒拍好：先放剪影，拍好會換掉
    nhi ? F.fillNhi(m, d.nhi) : F.fillCard(m, d.card); d.onDesk = true; return m;
  }
  #book(svc, open = false) { const m = makePassbook({ open }); if (svc?.who && this.deck.paper) { this.deck.paper.paintBook(svc.who, svc.acct.balance, svc.event.who); this.deck.paper.fillBook(m, open); } return m; }
  // 畫面畫出來之前：這位的證件照還沒拍就拍一張（portrait.js）
  beforeRender(renderer) { if (this.svc?.docs && !this.svc.docs.shot) this.deck.paper.develop(this, renderer); }

  // 對手戲演完、人還在窗口：接著辦他要辦的那件事（casebook.js 的 SCENE），單子、步驟、桌上的東西一起換
  afterScene(id, log) {
    const svc = this.svc, job = svc && this.deck.book?.sceneJob(id, log); if (!job || (job.biz === bizOf(svc.event) && job.amount === amountOf(svc.event))) return;
    svc.event = { ...svc.event, ...job }; svc.steps = [...job.steps]; svc.stepIndex = 0; svc.acct = job.acct; svc.looked = false;
    this.#clearItems(); svc.items = {}; this.#papers(svc); this.#placeItems(); this.hud.task(svc);
    this.#monitor([`${whoIs(svc.customer)}　${job.biz}${job.amount ? '・' + job.amount : ''}`, ...this.#owner(svc), `存款餘額：${svc.acct.balance}`, svc.acct.tag]);
  }

  // 把單子和證件拿起來看（inspect.js）。哪裡不對自己看：蓋章以前什麼都不講，第一次只教要比哪幾個地方
  #look(svc) {
    this.audio.play('paper'); this.player.playHands('grab');
    const F = this.deck.paper; if (!svc?.paper) return this.hud.toast('先拿印章（點鈔機旁邊）');
    F.hold(this, svc); svc.looked = true;
    if (this.step === 'stamp' && !F.taught('look')) { F.teach('look'); this.hud.toast('比一比：照片是不是他？名字、生日、金額、日期對不對？', '', 5200); }
  }

  // 蓋了章才講對錯：把單子和證件舉起來，不對的地方圈起來，寫清楚是哪裡不對
  #outcome(svc, good, text) {
    const F = this.deck.paper; this.hud.toast(`${good ? '✓' : '✗'} ${text}`, good ? 'good' : 'bad', 4600);
    if (!F || !svc.docs || !svc.fault) return;
    svc.docs.ring = true; svc.fault.kind === 'card' ? F.paintCard(svc.docs.card, true) : F.paintForm(svc.paper, true); F.hold(this, svc, { mark: true, t: 2.4 });
  }

  // 過幾分鐘同一個人回來：等他真的走出去了才進門，不會同時看到兩個他；半路倒下的不會回來
  #comeBack(c, min, fn, label) { this.ledger.later(min, () => { if (c.dead) return; if (this.crowd.list.includes(c)) this.#comeBack(c, 0.4, fn, label); else fn(); }, label); }
  // 有問題你還是辦了：當下沒事。過幾分鐘他會回來，軋帳也會被翻出來
  #missed(svc) {
    const c = svc.customer, e = svc.event, who = whoIs(c), what = svc.fault.wrong; svc.flaw = null; svc.flawState = 'missed';
    this.#applyFx({ accuracy: -14 });
    this.ledger.log('flaw_missed', `${who} ${what}，你還是讓他辦了`, { who });
    let back = false;
    this.#comeBack(c, 3 + Math.random() * 3, () => {
      if (this.phase !== 'shift' || this.minutes > CLOSE - 5) return;
      back = true; this.audio.play('phone_notify'); this.hud.toast(`總行把 ${who} 那筆退回來了：${what}`, 'bad');
      const b = this.crowd.arrive({ ...e, kind: undefined, back: true, emo: '有點緊張', open: '是不是我哪裡寫錯了？', ask: undefined, sheets: undefined, steps: ['computer', 'stamp'], look: { ...e.look, female: c.voice === 'f' }, seed: c.born.seed });
      b.number = c.number; this.ledger.log('flaw_back', `${who} 又回來排隊：${what}，總行把那筆退了`, { who });
    }, 'flaw_back');
    this.ledger.atAudit(() => (back ? null : `${who} 那筆${what}，傳票被打回來`));
  }

  #placeItems() {
    const svc = this.svc, base = this.branch.anchors.docSpot;
    const items = deskItemsFor(svc.steps);
    const offs = { form: [0, 0, 0], idcard: [-0.2, 0.004, -0.05], passbook: [0.22, 0.006, -0.05], cash: [-0.36, 0, 0.02] };
    for (const it of items) {
      const m = { idcard: () => this.#card(svc), form: () => this.#form(svc), passbook: () => this.#book(svc, true), cash: makeCash }[it]();
      const o = offs[it];
      m.position.set(base.x + o[0], base.y + o[1], base.z + o[2]);
      m.rotation.y = (Math.random() - 0.5) * 0.3;
      const label = {
        form: '單子（拿起來看）',
        idcard: '看證件',
        passbook: '拿存摺',
        cash: '點鈔',
      }[it];
      m.traverse((o2) => { if (o2.isMesh) o2.userData.interact = { id: it, label }; });
      if (m.isMesh) m.userData.interact = { id: it, label };
      if (it === 'cash' && /提款|領現/.test(svc.paper?.biz ?? bizOf(svc.event)) && svc.steps.indexOf('count') > svc.stepIndex) { m.visible = false; svc.cashIn = true; } // 領錢的鈔票是銀行的：看完證件、輪到點鈔才從抽屜拿出來
      this.scene.add(m);
      this.dynamic.push(m);
      svc.items[it] = m;
    }
    if (items.includes('idcard') && svc.docs?.nhi) { // 開戶、改資料的多帶一張健保卡：跟身分證同一個人
      const m = this.#card(svc, true); m.position.set(base.x - 0.2, base.y + 0.004, base.z + 0.075); m.traverse((o) => { if (o.isMesh) o.userData.interact = { id: 'nhi', label: '看健保卡' }; });
      this.scene.add(m); this.dynamic.push(m); svc.items.nhi = m;
    }
    // 要蓋章的業務：客人自己的印章和印泥也擺在單子旁邊（只是擺著，不能點）
    if (svc.steps.includes('stamp')) for (const [make, x, z] of [[makeSeal, 0.115, 0.14], [makeInkPad, 0.2, 0.15]]) {
      const m = make();
      m.position.set(base.x + x, base.y, base.z + z);
      this.scene.add(m);
      this.dynamic.push(m);
    }
  }

  #clearItems(list = this.dynamic) {
    for (const m of list) { this.scene.remove(m); scrap(m); }
    if (list === this.dynamic) this.dynamic = [];
  }

  #clearLater(list, ms) {
    for (const m of list) this.leaving.add(m);
    this.#after(() => { this.#clearItems(list); for (const m of list) this.leaving.delete(m); }, ms);
  }
  // 桌上的東西、等著收的東西現在就收：保釋過場（bail.js）分行整個停住，「幾秒後再收」不會倒數，一回來會看到上一位的單據還擺著
  clearDesk() { this.#clearItems(); this.#clearItems([...this.leaving]); this.leaving.clear(); }
  // 換班（main.js）：這一班放進場景的東西全部收走。「幾秒後再收」的計時器跟著這一班停了，不能靠它
  sweep() {
    this.clearDesk(); if (this.look) this.deck.paper.drop(this); this.choose?.dispose();
    this.#clearErrand(); this.#clearGift(); this.dropStaff(); this.peipei?.sweep(); this.react.rage?.habits?.dispose();
  }

  // 對手戲的入口（src/scene-play/，延後載入）：演完回傳 outcome。person 不給就自己帶一個人走到窗口
  async playScene(id, opts) {
    const m = await grab(() => import('../scene-play/index.js'), { tries: 4 }); // 抓不到就跳過這段（pacing.js 會接住）
    return m.playScene(this, { callNext: () => { this.note?.(); this.#callNext(); }, endService: (o) => this.#endService(o), bossReturn: (ms) => this.#bossReturn(ms), newStaff: (look) => this.#newStaff(look), dropStaff: () => this.dropStaff() }, id, opts);
  }

  // 節目排好就先把劇本抓下來，開演的時候不用等網路
  prepScene(id) { grab(() => import('../scene-play/index.js').then((m) => m.loadScene(id)), { tries: 8 }).catch(() => {}); }

  // 對手戲裡站在櫃檯內的新進行員
  #newStaff(look) {
    const p = prepPerson(createPerson({ seed: 41, role: 'teller', look })); p.voiceId = 'm';
    this.scene.add(p.group); this.trainee = new Walker(p); this.refreshTargets();
    return this.trainee;
  }
  dropStaff() { if (!this.trainee) return; this.scene.remove(this.trainee.person.group); this.trainee = null; this.refreshTargets(); }

  get inScene() { return !!this.police?.chasing || !!this.sceneplay?.rig && !this.sceneplay.over; } // 包括被打斷、他還在喊的那幾秒：鏡頭不要自己轉去下一步
  get step() { return this.svc?.arrived && !this.inScene ? this.svc.steps[this.svc.stepIndex] : null; }

  #advance(msg) {
    const svc = this.svc; if (!svc) return;
    svc.stepIndex++;
    svc.patience = Math.min(1, svc.patience + 0.18);
    if (msg) this.#pop('✓ ' + msg);
    // 有在動，客人就先不催（已經拍桌的不會消氣）
    if ((svc.warned ?? 0) > 0 && svc.warned < 4 && !svc.scamPhone) svc.customer.person.setAction('idle');
    this.stepIdle = 0;
    this.hud.task(svc);
    if (svc.stepIndex >= svc.steps.length) this.#finishProfessional();
  }

  #finishProfessional() {
    const svc = this.svc, c = svc.customer, e = svc.event;
    if (svc.flaw) this.#missed(svc);
    if (!svc.waitPolice && e.cat === '關懷提問與阻詐' && this.police.waitingFor(svc)) { // 派出所的人在路上：錢留住了，陪他等一下
      svc.waitPolice = true; svc.stepIndex = svc.steps.length; this.hud.task(svc); if (!this.react.stall?.start(svc)) this.police.hurry(svc); // 用幾句話留住他（stall.js），講完人就到了
      c.person.setExpression('nervous'); this.#pop('✓ 錢留住了，先陪他等派出所的人', 'good'); return;
    }
    {
      const fx = e.choices.professional?.fx;
      this.#applyFx(fx && {
        ...fx,
        accuracy: fx.accuracy > 0 ? fx.accuracy * 0.5 : fx.accuracy, // 一班辦二十位上下，加太快的話人人滿分、抓帳永遠不會發生
      });
    }
    this.s.served++;
    const who = whoIs(c);
    this.ledger.log('served', `${who} ${bizOf(e)}辦完`, { who });
    // 辦完的聲音就是櫃檯真的會有的聲音：補摺機或收傳票
    this.audio.play(svc.steps.includes('passbook') ? 'passbook_printer' : 'paper');
    if (e.cat === '關懷提問與阻詐') {
      this.s.scamsStopped++;
      this.ledger.log('scam_stopped', `${who} 那筆${e.amount ? ' ' + e.amount : '錢'}${scamSet(e).kept}`, { who });
    } else if (svc.verdict) this.#badOk(svc);
    this.#farewell(svc, who);
    this.#endService({});
  }

  // 辦完怎麼走看他現在的心情（mood.js），不是看他進來的時候：在氣的人不會突然揮手說辛苦了；被你安慰到的人不會酸你；怕你的人拿了就走
  #farewell(svc, who) {
    const c = svc.customer, e = svc.event, p = c.person, snack = c.voice === 'grandma' && e.cat !== '關懷提問與阻詐';
    const now = p.heart.mood, mood = e.cat === '關懷提問與阻詐' ? 'care' : now === 'fear' ? 'fear' : now === 'cross' || now === 'mad' ? 'hot' : now === 'sad' ? 'sad' : '';
    p.setExpression({ care: 'nervous', hot: 'bored', sad: 'sad', fear: 'nervous' }[mood] ?? 'happy'); p.setAction({ care: 'bow', hot: 'shrug', sad: 'idle', fear: 'idle' }[mood] ?? 'wave');
    if (mood === 'fear') return;
    if (this.react.daily?.done(svc)) return;
    if (c.roasted || (c.hits ?? 0) > 0) { p.setExpression('angry'); p.setAction('arms_crossed'); return; } // 被你廣播唸過、丟過的人，走的時候不會說「下次還找你」
    if (mood === 'care') feel(this, p, 'saved'); // 錢留住了，他也想通了
    const say = { tier: snack || mood === 'care' ? 'A' : 'B', speaker: c.voice, person: p, name: who, at: this.#head(c) }, first = mood === 'hot' && !this.director.heard.has(this.voice.textOf('cust_thanks', 1)), line = mood && this.director.fresh(mood === 'care' ? endOf(e, c.voice) : FAREWELL[mood])[0];
    if (first) this.voice.say({ ...say, group: 'cust_thanks', index: 1 });
    else if (mood) { if (line) this.voice.say({ ...say, text: line }); } // 都講過了就點個頭走
    else { const food = snack ? this.react.daily?.granny(c, who) ?? null : null; this.voice.say({ ...say, group: food === null ? 'cust_thanks' : 'grandma_snack', index: food ?? (this.s.served % 2 ? 0 : 2) }); } // 1 是「好啦，算你厲害」，留給在氣的人
  }

  #endService({ angry = false, dazed = false, stay = false } = {}) { // stay：人不走，由叫的人安排（回去坐著等）
    const svc = this.svc; if (!svc) return;
    if (angry) { this.combo = 0; this.hud.combo(0); }
    this.svc = null;
    if (this.held && !OWN.test(this.held.kind)) this.#drop(); // 客人走了，手上的印章／存摺放回桌上
    const old = this.dynamic; this.dynamic = [];
    this.#clearLater(old, 600); // 只清這位客人的東西，不會誤刪下一位的單據
    if (!stay) this.crowd.leave(svc.customer, { angry, dazed });
    this.hud.task(null);
    this.hud.stats(this.s);
    this.#monitor(['等候客人……', `今日已服務：${this.s.served} 位`, '']);
    if (svc.customer.event === RUSHER_EVENT || this.phase === 'closing') this.closingT = 2.5;
  }

  // 等得不耐煩不用條顯示：看錶 → 敲櫃檯 → 嘆氣探頭 → 拍桌 → 走人。看人就知道。
  #tickWaiting(svc) {
    const c = svc.customer, p = c.person, who = whoIs(c);
    const stage = svc.patience <= 0 ? 5 : svc.patience < 0.2 ? 4 : svc.patience < 0.4 ? 3 : svc.patience < 0.6 ? 2 : svc.patience < 0.8 ? 1 : 0;
    if (stage <= (svc.warned ?? 0) || c.rage) return;
    svc.warned = stage; if (stage <= 2) svc.stuckAt = svc.stepIndex;
    const soft = !/cross|mad/.test(p.heart.mood), own = svc.event.wait; // own：日常的客人自己的那一句
    if (!soft) feel(this, p, 'wait');
    const act = (a, fb) => { if (svc.scamPhone && !svc.phoneSmashed) return; p.setAction(fb); p.setAction(a); };
    const say = (o) => this.voice.say({ speaker: c.voice, person: p, name: who, at: this.#head(c), interrupt: false, ...o });
    const one = (arr) => arr[Math.floor(Math.random() * arr.length)];
    if (svc.event.calm && stage < 5) { act(stage > 2 ? 'sigh' : 'peek', 'idle'); if (stage === 1 && c.voice !== 'grandma') say({ group: 'cust_calm', index: 1 }); return; } // 他自己說不急的，不會等一下又來催
    if (stage === 1) {
      act('check_watch', 'idle');
      say({ text: own ?? one(soft ? ['不好意思，請問還要多久？', '請問……這樣資料夠嗎？'] : ['請問還要多久？', '我後面還有事欸。', '這個要弄很久嗎？']) });
    } else if (stage === 2) {
      act(own ? 'peek' : 'tap_counter', own ? 'idle' : 'arms_crossed');
      if (own) return; // 他才剛說不急
      if (soft) say({ text: one(['是不是我哪裡寫錯了？', '我可以先坐著等嗎？']) });
      else say({ group: 'cust_angry', spice: 1 });
    } else if (stage === 3) {
      act(Math.random() < 0.5 ? 'lean_in' : 'sigh', 'arms_crossed');
      if (!soft) p.setExpression('angry');
      say({ spice: soft ? 0 : 1, text: one(soft ? ['我、我真的有點趕……', '還是我明天再來？'] : ['你們電腦是不是又當了？', '是卡在哪裡？我看一下。', '唉……每次來都這樣。', '前面那個也沒辦這麼久。']) });
    } else if (stage === 4) {
      if (soft) { act('sigh', 'beg'); p.setExpression('sad'); say({ text: one(['我真的不能再等了……', '拜託，可以快一點嗎？']) }); }
      else {
        act('slam_counter', 'slam_counter'); p.setExpression('furious');
        this.audio.play('slap', { at: this.#head(c) });
        say({ group: 'cust_slam', spice: 2, mood: 'furious', interrupt: true });
      }
    } else {
      if (svc.stuckAt === svc.stepIndex) this.react.daily?.snap(c, 'idle'); // 從他開始催到現在，你一步都沒動：正常的客人也會翻臉
      if (this.react.rage?.add(c, 2, { by: 'idle' })) return; // 奧客等到沒耐心：不走，開始鬧（rage.js）
      // 等到走人。會不會客訴看人：有人摸摸鼻子走了，有人出門就打 0800
      this.#applyFx(svc.event.choices.lazy_or_risky?.fx);
      if (soft) {
        say({ text: one(['那我明天再來好了……', '沒關係，我改天再來。']), interrupt: true });
        this.ledger.log('left_waiting', `${who} 等不到，自己走了`, { who });
      } else {
        say({ group: 'cust_leave_angry', spice: 2, mood: 'furious', interrupt: true });
        this.ledger.complaint('等太久沒人理', { who });
        if (Math.random() < 0.5) this.ledger.later(4 + Math.random() * 5, () => this.ledger.complaint('在櫃檯等了半天沒人理，最後沒辦成', { who, via: '0800' }), 'wait_0800');
      }
      this.#endService({ angry: true });
    }
  }

  #tickService(dt) {
    const svc = this.svc;
    if (svc && !svc.arrived) {
      // 保險：叫到的人卡住（被鐵門擋、被壓扁）太久就當他放棄。平常 20 秒；剛進門就被叫到的人路比較遠，多給一點
      svc.walkT = (svc.walkT ?? 0) + dt;
      svc.walkMax ??= 20 + Math.max(0, -10 - svc.customer.pos.z);
      if (svc.walkT > svc.walkMax) {
        this.svc = null;
        this.hud.task(null);
        this.hud.toast(`${whoIs(svc.customer)} 過號了`);
        if (svc.customer.state !== 'leaving_out') this.crowd.leave(svc.customer);
        if (this.phase === 'closing') this.closingT = 2.5;
      }
      return;
    }
    if (!svc || this.sceneplay?.on || this.react.notice?.frozen) return; // 對手戲、被你拿武器指著：先不催、不扣耐心
    const c = svc.customer;
    if (svc.scamPhone && !svc.phoneSmashed) {
      svc.scamTimer -= dt;
      if (svc.scamTimer <= 0 && !this.voice.busy) { svc.scamTimer = 11; this.voice.say({ group: 'scammer_phone', index: scamSet(svc.event).hung[Math.floor(Math.random() * scamSet(svc.event).hung.length)], name: '（客人手機傳來）', at: this.#head(c), interrupt: false }); }
    }
    if (svc.waitPolice) { if (!this.police.waitingFor(svc) && !svc.walked) this.#finishProfessional(); return; } // 警察來不了（被別的事叫走）就照平常道別
    if (!this.react.greet?.on && !this.react.greet?.held && !this.react.halt?.on) { svc.patience -= dt / svc.patienceMax; this.#tickWaiting(svc); } // 在等你選第一句話：不耐煩歸 greet.js 管
    // 珮珮姐被丟中後幫忙
    if (this.helpTimer > 0) {
      this.helpTimer -= dt; this.helpTick -= dt;
      const st = this.step;
      if (this.helpTick <= 0 && st && !['ask', 'give', 'passbook'].includes(st)) {
        this.helpTick = 3;
        this.audio.play(st === 'count' ? 'counting_machine' : st === 'stamp' ? 'stamp' : 'keyboard', { at: { x: -3, y: 1.1, z: 0.5 } });
        this.#advance(`珮珮姐幫你「${STEP_DEFS[st].label}」`);
      }
      if (this.helpTimer <= 0) this.peipei.helpDone();
    }
  }

  // ---------- 互動 ----------
  // 數字鍵同時是「選哪一句」和櫃檯按鍵：客人快到窗口、選項開著、剛選完那一下，數字只管選項，不會變成廣播或立牌子
  get talkKeys() { const v = this.svc, g = this.react.greet; return !!g?.ui || !!this.react.rage?.talk?.on || (!!v && !g?.off && (!v.arrived ? v.customer.pos.distanceTo(this.branch.anchors.custSpot) < 4 : (v.hereT ?? 0) < 1.2)); }

  #onAction(a, key = false) {
    if (this.phase === 'ended') return;
    if (key && !this.away && this.talkKeys) return;
    if ((this.react.greet?.on || this.react.halt?.on || this.react.rage?.talk?.on) && a.startsWith('quick:')) { if (!/^quick:(call|mic)$/.test(a) && !(this.waitCd > performance.now())) { this.waitCd = performance.now() + 2500; this.audio.play('number_beep', { volume: 0.4 }); this.hud.toast('他在等你開口，先選一句', '', 2200); } return; } // 等你開口的時候，櫃檯那幾顆是灰的（scene.css）
    if (a === 'pause' || a === 'unlocked') { this.onPause?.(); return; }
    if (a === 'primary') a = this.hand.fires ? 'throw' : 'use'; // 滑鼠左鍵：拿著武器是開火，其他時候是拿、用
    if (this.bail) return a === 'useRelease' || this.bail.tap();
    if (this.sceneplay?.blocks(a)) return;
    if (this.react.mayhem.act?.(a)) return; // 手上拿著防身用品：F／紅色大鍵是用它；東西正飛回來的時候一樣是接（mayhem/weapons.js）
    if (a === 'throw') return this.react.mayhem.catches?.parry() || this.#throw(); // 有人正把東西丟回來：這一下是接（mayhem/catch.js）
    if (a === 'quick:call' && this.phase === 'audit') { // 不想找了：不用乾等時間跑完
      if (!this.coin || this.react.pranks.deal?.on) return; // 襄理正蹲著撿：等他一下
      if (this.skipT > performance.now()) { this.auditT = 0; return; }
      this.skipT = performance.now() + 5000; this.hud.toast(`不找了就要留下來翻傳票。${this.isTouch ? '再按一次「不找了」' : '再按一次 1'}就算了`, '', 4600); return;
    }
    if (a === 'quick:call') {
      if (this.phase === 'shift' && this.away) { this.hud.toast(this.isTouch ? '先走回 3 號座位再叫號…' : '回 3 號座位才按得到叫號（按住 Q 走回去）'); if (this.isTouch) this.player.guide(30); return; }
      return this.#callNext();
    }
    if (a === 'quick:mic') return this.#useMic();
    if (a === 'quick:shove') return this.#shoveToCoworker();
    if (a === 'quick:alarm') return this.react.rage?.hot && this.police.alarm(); // 手機：有人衝進來才有這顆，跟按櫃檯下面的警鈴一樣
    if (a === 'quick:pause') return this.lunch.pauseKey();
    if (a === 'quick:drawer') return this.lunch.useDrawer();
    if (a === 'quick:bento') return this.lunch.step(); // 舊鍵名：午餐的下一步
    if (a === 'quick:dm') return this.#pushDm();
    if (a === 'useRelease') return this.#release();
    if (a === 'use') { if (!this.hover || this.hover.c) this.#hover(null, false, true); if (!this.hover && this.missT < 0.2 && this.lastHover?.obj.parent) this.hover = this.lastHover; this.react.greet?.quick(this.hover?.id); return this.#use(); } // 準星剛滑開一點點（0.2 秒內）：還是算對準的那個
  }

  #hover(ndc, fat = false, exact = fat) {
    const h = pickAt(this, ndc?.x, ndc?.y, fat, exact); // someone：指著別人，擋在前面的就是他，不算點到後面那位
    this.hover = h?.id === 'someone' ? null : h ?? (ndc ? null : this.choose?.near() ?? null); // 選章的時候：靠近哪一顆就對到哪一顆（choose.js）
    if (this.hover?.id === 'call' && this.away) this.hover = null; // 人不在位子上：隔著櫃檯按不到叫號
    const man = this.hover?.obj?.getHeadPosition ? this.hover.obj : null; // 對著人：「E 說話」放到下巴下面
    this.hintY = man && !this.isTouch ? Math.min(innerHeight - 190, Math.max(innerHeight / 2 + 20, belowFace(this.camera, man).chin + 8)) : 0;
    if (this.look && !this.look.mark && !this.isTouch) { this.hintY = 0; this.hud.hint('放回去', 'E'); } // 拿著單子看：標籤放到最下面，不壓在紙上
    else this.hud.hint(this.hover ? this.#labelFor(this.hover) : null, 'E', this.hintY);
  }

  // 不在 3 號座位（伸手按不到桌上的東西）
  get away() { const d = this.branch.anchors.playerSpot; return Math.hypot(this.player.pos.x - d.x, this.player.pos.z - d.z) > 1.5 || this.#outside(); }

  #labelFor(h) {
    const st = this.step, held = this.held?.kind, prank = this.react.pranks?.label(h); if (prank || prank === '') return prank || null; // 章蓋同事、假髮、分東西、金庫門（pranks.js）
    switch (h.id) {
      case 'customer': {
        if (held === 'stamp' || held === 'reject_stamp') return `往他額頭蓋【${held === 'stamp' ? '核准' : '退件'}】！`;
        if (st === 'ask') return '問用途';
        if (st === 'give') return '交還';
        return '說話';
      }
      case 'heckler': return held === 'stamp' || held === 'reject_stamp' ? `往他額頭蓋【${held === 'stamp' ? '核准' : '退件'}】！` : '跟他講';
      case 'coworker': return this.phase === 'audit' && this.coin?.follow ? '抓珮珮姐討回 100 元！' : this.peipei.label();
      case 'boss': return '跟襄理報告';
      case 'form':
        if (held === 'reject_stamp') return '蓋【退件章】退回！';
        if (held === 'stamp') return '蓋核准章';
        return this.look ? '放回去' : '單子（拿起來看）';
      case 'stamp': return held === 'stamp' ? '放回核准章' : '拿核准章';
      case 'reject_stamp': return held === 'reject_stamp' ? '放回退件章' : '拿【退件章】';
      case 'mic': return this.svc?.arrived ? '🎤 全大廳廣播公開處刑！' : '🎤 全行廣播（催客人去ATM／虧珮珮姐）';
      case 'shove_sign': return '請客人去 2 號櫃檯';
      case 'pause_sign': case 'microwave': case 'lunch_bento': case 'snack_drawer': case 'tea_cup': case 'lunch_bill': return this.lunch.label(h.id) ?? h.label;
      case 'dm_rack': return this.svc?.arrived ? '💳 硬塞信用卡／基金 DM（衝業績）' : '💳 拿協銷傳單（可丟人）';
      case 'call': return this.note ? '撕掉紙條' : '叫號';
      case 'gate_switch': return this.branch.anchors.gate.state.open > 0.5 ? '拉下鐵捲門' : '升起鐵捲門';
      case 'coin': return this.coin?.follow ? '抓珮珮姐討回 100 元！' : '撿起 1 元';
      case 'errand': return '處理外場狀況';
      default: return h.label;
    }
  }

  #use() {
    const h = this.hover;
    const look = this.look && !this.look.mark; if (this.look && this.deck.paper.drop(this) && look && ['form', 'idcard', 'nhi', 'customer', undefined].includes(h?.id) && !this.held) return this.audio.play('paper'); // 看完放回去
    if (this.absurd?.use(h)) return;
    if (this.react.pranks?.use(h)) return;
    if (!h && this.react.daily?.use()) return; // 客人請的飲料：喝掉
    if (!h && this.choose?.ask()) return; // 準星停在兩顆章中間
    if (!h) { if (this.held) this.hud.toast(this.isTouch ? '按紅色大鍵把手上的東西丟出去' : '右鍵／F 把手上的東西丟出去'); return; }
    if (this.desk.busy) return; // 章還沒落下去、點鈔機還在跑
    this.desk.hurry();
    const st = this.step, held = this.held?.kind, svc = this.svc;
    if (this.react.mayhem.use?.(h)) return; // 防身用品抽屜、地上的人（mayhem/weapons.js）
    { const g = this.react.mayhem.take(h.id); if (g) return this.#pick(g.kind, g.mesh, g.name); } // 計算機、原子筆、傳票、文件夾、立牌……
    if (h.id === 'loose') { const g = this.react.mayhem.takeLoose?.(h.obj); if (g) this.#pick(g.kind, g.mesh, g.name); return; } // 客人丟回來掉在桌上地上的：撿起來再丟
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
      case 'shove_sign': return this.#shoveToCoworker();
      case 'microwave': return this.lunch.useMicrowave();
      case 'lunch_bento': return this.lunch.useBento();
      case 'snack_drawer': return this.lunch.useDrawer();
      case 'tea_cup': return this.lunch.sip();
      case 'lunch_bill': return this.lunch.useIntruder();
      case 'dm_rack': return this.#pushDm();
      case 'ticket_roll': return this.#pick('ticket', makeTicket(), '號碼牌');
      case 'form':
        if (held !== 'stamp' && held !== 'reject_stamp') {
          return this.#look(svc);
        }
        { const spot = (svc?.items.form?.position ?? this.branch.anchors.docSpot).clone().add(new THREE.Vector3(held === 'reject_stamp' ? 0.02 : 0.04 + Math.random() * 0.02, 0.005, 0.045));
          this.desk.stamp(held, spot, () => this.#stampMark(held, svc, spot), () => this.#stamped(held, svc), () => { if (svc?.again) svc.again = false; else if (this.held?.kind === held) this.#drop(); }); } // 蓋完自動放回，免得下一步按 E 變成蓋客人臉；還有好幾張要蓋的留在手上
        return;
      case 'idcard': case 'nhi':
        this.player.playHands('grab');
        this.#look(svc);
        if (st !== 'id') return;
        this.#monitor([`身分核對：${whoIs(svc.customer)}`, ...this.#owner(svc), ...(svc.who ? [`證號：${svc.who.no}`] : []), `存款餘額：${svc.acct.balance}`, svc.acct.tag]);
        return this.#advance('看過證件了');
      case 'passbook':
        this.scene.remove(h.obj); this.dynamic = this.dynamic.filter((m) => m !== h.obj);
        return this.#pick('passbook', this.#book(svc), '存摺');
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
            `${whoIs(svc.customer)}　${bizOf(e)}${amountOf(e) ? '・' + amountOf(e) : ''}`,
            ...this.#owner(svc),
            `可用餘額：${svc.acct.balance}`,
            svc.acct.tag,
            ...(svc.verdict?.screen ?? this.deck.paper?.facts({ ...e, biz: bizOf(e) }) ?? ['帳戶狀態：正常']), // 只有資料，辦不辦你決定
          ]);
        }
        this.eyes.peek('monitor', 3.2); // 手機螢幕字太小：查到什麼拉近給你看。每一位都停一樣久，不會從停多久看出有問題
        return this.#advance('查詢完成');
      case 'phone':
        this.player.playHands('press');
        {
          const called = this.police.phone(svc), at = svc?.arrived ? svc.steps.indexOf('phone', svc.stepIndex) : -1; // 阻詐請派出所以護鈔名義到場；或櫃檯有人咆哮
          if (!called) this.audio.play('phone_notify');
          if (at >= 0) { // 還沒輪到這一步就先打了也算，同一通不用打兩次
            const msg = svc.event.kind === 'invest' ? '理專說他等一下就過來' : '已通報 165，主管也知道了';
            if (at === svc.stepIndex) return this.#advance(msg);
            svc.steps.splice(at, 1); this.#pop('✓ ' + msg); this.hud.task(svc); return;
          }
          if (called) return;
        }
        if (this.police.helping?.(svc)) return this.hud.toast('派出所：「人已經過去了，你先陪客人聊。」'); // 不要變成團購專線
        if (svc?.scamPhone && !svc.phoneSmashed) return this.hud.toast('派出所：「線上的同仁都出去了，你先陪客人聊，等一下再打。」');
        if (svc?.arrived || this.police.job || this.police.calls.length || this.react.rage?.busy) return this.hud.toast('總行總機：「目前線路忙線中，請稍後再撥。」'); // 正事進行中，不是開玩笑的時候
        this.hud.toast('電話那頭：「您撥的號碼是珮珮姐的團購專線。」');
        return;
      case 'drawer':
        this.audio.play('cash_drawer'); this.react.mayhem.weapons?.cash();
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
        this.react.notice?.more.fake(svc);
        if (this.step === 'count') this.#advance('點鈔完成');
        return;
      case 'errand': return this.#doErrand();
      case 'alarm_btn': return this.police.alarm(); // 警民連線按鈕
      case 'patrol_box': return this.police.box(); // 巡邏箱
      case 'coinbag': {
        const m = svc?.items.coinbag; if (!m) return;
        this.scene.remove(m); this.dynamic = this.dynamic.filter((x) => x !== m); svc.items.coinbag = null;
        return this.#pick('coinbag', makeCoinBag(), '客人的零錢袋');
      }
      case 'orange': {
        const g = this.gift?.userData.gift; if (!g) return;
        this.#clearGift(); this.react.daily?.took();
        if (g.hint) this.hud.toast(g.hint, '', 2600);
        return this.#pick(g.kind, g.make(), g.label);
      }
      case 'customer': return this.#useCustomer();
      case 'heckler': if (held === 'stamp' || held === 'reject_stamp') return h.dist < 2.9 ? this.#stampFace(h.c, held) : this.hud.toast('太遠了，蓋不到他'); return void this.react.rage?.speak(h.c); // 站在旁邊鬧的
      case 'coworker':
        if (this.phase === 'audit' && this.coin?.follow) return this.#foundCoin();
        this.peipei.onPoke();
        return;
      case 'boss':
        if (this.react.notice?.more.report()) return; // 看今天出了什麼事回你（moments.js）
        this.#pokeBoss();
        return;
      case 'boss_bell': return this.#summonBoss();
      case 'pause_sign': return this.lunch.togglePause();
      case 'gate_switch': return this.#gate();
      case 'trash':
        this.audio.play('paper');
        if (this.phase === 'audit' && this.coin?.spot.where === '垃圾桶裡') return this.#foundCoin();
        this.hud.toast('只有珮珮姐的團購單和三張發票');
        return;
      case 'coin': return this.#foundCoin();
      case 'back_door':
        if (this.police.chase?.backDoor()) return; // 被追的時候：後門外面也有人
        if (this.quitArmed > 0) { this.react.walkedOut(); return this.#end('quit'); }
        this.quitArmed = 3;
        this.hud.toast('真的要推開後門直接走？再按一次就下班了。', 'bad');
        return;
    }
  }

  // 點襄理：看過來，講一句還沒講過的；都講過了就剩動作
  #pokeBoss() {
    const p = this.boss; if (this.bossBusy || (this.pokeT ?? 0) > this.minutes) return; this.pokeT = this.minutes + 0.25;
    const n = this.bossPokes = (this.bossPokes ?? 0) + 1, act = ['arms_crossed', 'check_watch', 'sigh'][(n - 1) % 3];
    p.lookAt(this.camera.position.clone()); this.afterTimers.push({ t: 2.6, fn: () => { p.lookAt(null); if (p.action === act) p.setAction('idle'); } });
    if (!this.bossWalker?.path?.length && this.bossState !== 'returning') { p.setAction('idle'); p.setAction(act); }
    this.voice.say({ tier: 'A', group: 'boss_patrol', person: p, name: '林襄理' });
  }

  #useCustomer() {
    const svc = this.svc; if (!svc) return; // 手指按下去時他還在，放開時剛好走了；或準星剛滑開 0.2 秒內
    const c = svc.customer, e = svc.event, st = this.step, held = this.held?.kind;
    if (svc.waitPolice && !held) { c.person.setAction('idle'); c.person.setAction('nice_nod'); this.hud.toast('他在等派出所的人。先陪他一下'); return; }
    if (st !== 'give' && this.react.notice?.talk(c)) return; // 你剛剛拿武器指著他，他還在緩；最後把東西還他就讓他拿了走，不要按了沒反應
    if (held === 'stamp' || held === 'reject_stamp') {
      return this.#stampFace(c, held);
    }
    if (st === 'ask') {
      this.voice.say({ name: whoIs(c), text: askReplyFor(e, c.voice), flow: 'ask', gone: () => this.svc?.customer !== c, person: c.person, at: this.#head(c) });
      return this.#advance('問完了');
    }
    if (st === 'give') {
      this.player.playHands('grab');
      this.audio.play('paper');
      if (this.held?.kind === 'passbook') this.#clearHeld();
      return this.#advance('交還完成');
    }
    this.react.onPoke(c);
  }

  // 把章蓋在客人額頭上：蓋到誰就是誰，他怎麼反應看他是誰、第幾次（反應表）
  #stampFace(c, held) {
    this.player.playHands('stamp', 0.4);
    this.audio.play('stamp_face', { at: this.#head(c) });
    if (held === 'stamp') c.person.stampFace('核准', '#0b7a45'); else c.person.stampFace('退件'); // 手上拿哪一顆就蓋哪一顆
    c.person.hit(new THREE.Vector3(0, 0, -1), 0.5);
    this.#drop();
    return this.react.hitCustomer(c, { atWindow: this.svc?.customer === c, kind: held, stampFace: true });
  }

  // ---------- 退件章、全行廣播、塞 DM：結果都看對方是誰（反應表）----------
  // 章落到紙上那一格：聲音和印記同時出來（時間點由 desk-feel.js 決定）
  #stampMark(held, svc, spot) {
    this.audio.play('stamp');
    if (this.svc !== svc || !svc?.items.form) return;
    const mark = svc.mark = makeStampMark(held === 'reject_stamp' ? '退件' : this.step === 'stamp' ? '已核章' : '桂圓');
    mark.position.copy(spot); this.scene.add(mark); this.dynamic.push(mark);
  }

  // 手抬起來：算蓋好
  #stamped(held, svc) {
    if (this.svc !== svc) return; // 手還沒抬起來客人就走了
    const st = this.step; if (svc) svc.again = false; // 上一張蓋到一半章被丟出去：記號不要留到最後一張
    if (held === 'reject_stamp') return this.#handleRejectForm();
    if (svc?.verdict?.id === 'scam') return this.#paidScam(svc); // 正在被騙的那筆，你蓋了核准
    if (st === 'stamp' && svc.sheets > 1) { svc.sheets--; svc.again = true; this.#pop(`還有 ${svc.sheets} 張`, 'good'); return; } // 一次帶好幾張的：一張一張蓋
    if (st === 'stamp' && svc.flaw) this.#outcome(svc, false, `沒看出來：${svc.fault.wrong}。等一下會被退回來`);
    else if (st === 'stamp' && svc.verdict) this.#outcome(svc, false, `這筆不該辦：${svc.verdict.why}`);
    if (st === 'stamp') this.#advance('蓋好了');
    else { this.s.accuracy -= 2; this.hud.toast('蓋了一個不用蓋的章', 'bad'); }
  }

  #handleRejectForm() {
    const svc = this.svc;
    if (!svc?.arrived) return;
    const c = svc.customer;
    if (svc.verdict) return this.#decline(svc);
    if (svc.flaw) {
      // 真的有問題：退件，他回去重寫／回家拿證件
      this.s.flawsCaught++;
      this.react.caught(c, svc.fault); this.peipei.saw?.(); this.#pop('✓ 看得真仔細', 'good'); this.#outcome(svc, true, `退得對：${svc.fault.wrong}`);
      svc.flaw = null; svc.flawState = 'done'; this.#sentBack(svc);
      this.afterTimers.push({ t: 2.6, fn: () => { if (this.svc === svc) this.#endService({}); } });
      return;
    }
    // 單子沒問題卻蓋退件
    const how = this.react.rejectSpite(c), stamp = this.step === 'stamp', mark = svc.mark;
    if (['leave', 'ignore', 'tidy', 'pocket'].includes(how)) this.ledger.later(6 + Math.random() * 4, () => { const who = whoIs(c), t = `意見表：${who} 寫「單子退了我一次，沒有跟我說錯在哪裡」`; this.ledger.log('reject_note', t, { who }); if (this.phase === 'shift') this.hud.toast(t, 'bad', 5000); }, 'reject_note'); // 不會當場兇你的人，後來才寫
    if (how === 'leave') return;
    svc.redo = stamp; this.#outcome(svc, false, stamp ? '單子沒有問題，是你蓋錯了' : '單子沒有問題，是你蓋錯了。照原來的步驟辦下去就好');
    this.afterTimers.push({ t: 1.6, fn: () => { if (this.svc !== svc || !mark) return; this.scene.remove(mark); this.dynamic = this.dynamic.filter((m) => m !== mark); this.audio.play('paper'); } }); // 他重寫了一張
  }

  // 退件也是辦了一位
  #sentBack(svc) { const who = whoIs(svc.customer); this.s.served++; this.ledger.log('served', `${who} ${bizOf(svc.event)}：說明原因後退件`, { who }); }

  // 不能辦的退件（verdict.js）：講清楚、請他找對的人
  #decline(svc) {
    if (svc.judged) return; svc.judged = true; this.#outcome(svc, true, `擋對了：${svc.verdict.why}`);
    const c = svc.customer, v = svc.verdict, who = whoIs(c), p = c.person, e = svc.event;
    this.ledger.log('declined', v.log.replace('{n}', who), { who, verdict: v.id });
    this.#applyFx({ conscience: 4, accuracy: 2 });
    if (v.id === 'scam') return this.#finishProfessional();
    this.#sentBack(svc); svc.stepIndex = svc.steps.length; this.hud.task(svc);
    p.setExpression('neutral'); p.setAction('shrug');
    this.voice.say({ name: who, text: VERDICTS[v.id].say[c.voice] ?? VERDICTS[v.id].say.m, flow: true, person: p, at: this.#head(c) });
    this.afterTimers.push({ t: 4.6, fn: () => { if (this.svc === svc) this.#endService({}); } });
    if (v.back) this.#comeBack(c, 3 + Math.random() * 2, () => { // 他拿了證件回來，號碼還是原來那張，先叫到他
      if (this.phase !== 'shift' || this.minutes > CLOSE - 5) return;
      const b = this.crowd.arrive({ ...e, back: true, emo: '客氣', open: v.again[c.voice] ?? v.again.m, steps: ['id', 'computer', 'stamp'], look: { ...e.look, female: c.voice === 'f' }, seed: c.born.seed });
      b.number = c.number; this.ledger.log('back_with_id', `${who} 拿著證件回來了`, { who });
    }, 'back_with_id');
  }

  // 不能辦的你核准了：當下沒事，過一陣子後果找上門
  #badOk(svc) {
    const who = whoIs(svc.customer), v = svc.verdict, amt = amountOf(svc.event), text = (t) => t.replace('{n}', who).replace('{amt}', amt ? ` ${amt}` : '錢').replace('{gone}', scamSet(svc.event).gone);
    this.ledger.log('bad_ok', text(v.bad), { who, verdict: v.id }); this.#applyFx({ accuracy: -14, conscience: -10 });
    const [a, b] = v.late[0], hit = () => { if (svc.sued) return; svc.sued = true; this.audio.play('phone_notify'); this.ledger.log('bad_ok_late', text(v.late[1]), { who, boss: 2 }); if (this.phase === 'shift') this.hud.toast(text(v.late[1]), 'bad', 6000); };
    this.ledger.later(a + Math.random() * (b - a), hit, 'bad_ok_late'); this.ledger.atAudit(() => { hit(); }); // 太晚核准的，抓帳的時候才接到電話
    if (v.id === 'scam') this.react.halt?.back(svc); // 錢出去了：十幾分鐘後他（或家裡的人）回來找你
  }
  // 「這筆要讓他辦嗎？」選好了（halt.js）：跟自己拿章蓋下去、拿話機打出去是同一件事
  settle(svc, pay) {
    if (!svc || this.svc !== svc || this.step !== 'phone') return;
    if (this.held && this.held.kind !== 'ticket') this.#drop();
    if (!pay) { this.hover = { id: 'phone', obj: this.branch.anchors.phone }; return void this.#use(); }
    this.player.playHands('press'); this.audio.play('stamp'); this.#paidScam(svc);
  }
  #paidScam(svc) {
    const c = svc.customer; this.#outcome(svc, false, `不該讓他辦：${svc.verdict.why}`); this.#badOk(svc); c.person.setExpression('nervous'); c.person.setAction('idle'); // 他急著走，電話那頭還在催：不會跟你說謝謝
    this.#endService({});
  }

  #useMic() {
    if (this.micCd > 0 || this.director.hold) { this.audio.play('number_beep', { volume: 0.4 }); return; } // 對手戲演到一半：麥克風被佔著
    this.micCd = 8;
    this.player.playHands('press');
    this.audio.play('dingdong');
    const svc = this.svc, picked = this.react.notice?.more.mic(svc) ?? null; // 看狀況挑一句，馬上播（moments.js）
    if (picked && !['water', 'bully', 'noid', 'rush', 'late'].includes(picked.id)) return this.react.micIdle(picked);
    if (svc?.arrived) {
      const c = svc.customer, who = whoIs(c);
      if (this.react.isFragileCust(c)) {
        if (!picked) this.voice.say({ name: '3 號櫃檯廣播', text: '警衛阿龍請到 3 號窗口，幫這位來賓倒杯溫開水。' });
        svc.patience = Math.min(1, svc.patience + 0.25);
        this.ledger.log('mic_kind', `用廣播請警衛幫 ${who} 倒杯水`, { who });
        this.witness('kind', c.pos, { loud: true, except: c });
        return;
      }
      this.s.roasts++;
      if (!picked) this.voice.say({ name: '3 號櫃檯廣播', text: roastLineFor(svc.event, c.number, svc.acct, c.voice), gone: () => c.dead || c.state === 'leaving_out' || !this.crowd.list.includes(c) });
      c.person.setExpression('shocked'); c.person.setAction('stunned');
      return this.react.roast(c);
    }
    // 窗口沒人：對著大廳亂廣播
    this.react.micIdle();
  }

  // 請洽 2 號：客人真的走去 2 號，結果看珮珮姐在做什麼、她怎麼看你
  #shoveToCoworker() {
    const svc = this.svc;
    if (!svc?.arrived) { this.audio.play('number_beep', { volume: 0.4 }); this.player.playHands('press'); this.hud.toast(svc ? '他還沒走到窗口，等他站好' : '窗口現在沒有人。有客人站在這裡，才能請他去 2 號', '', 2600); return; }
    if (svc.event === RUSHER_EVENT) { this.talk.say(svc.customer, '我不要去 2 號！我就要在這裡辦！', { urgent: true }); return; }
    this.player.playHands('press');
    if (!this.peipei.tryShove(svc)) return;
    this.s.shoves++;
    const c = this.#handOff();
    if (c) this.peipei.receive(c);
  }

  // 把正在辦的客人交出去（不算辦完、也不算趕走）；回傳那位客人
  #handOff() {
    const svc = this.svc;
    if (!svc?.arrived) return null;
    if (this.held && !OWN.test(this.held.kind)) this.#drop();
    const old = this.dynamic; this.dynamic = [];
    this.#clearLater(old, 500);
    this.svc = null;
    this.hud.task(null);
    return svc.customer;
  }

  #pushDm() {
    const svc = this.svc;
    if (!svc?.arrived) return this.#pick('dm', makeDmFlyer(), '協銷 DM');
    const c = svc.customer;
    if (svc.dmPushed) return this.react.onPoke(c); // 同一位再塞一次：他只會更煩
    svc.dmPushed = true;
    this.player.playHands('grab');
    this.audio.play('paper');
    const sold = this.react.dm(c, svc.acct?.vip); this.react.pranks?.dmShow(c, sold);
    if (sold > 0) {
      this.s.perf += sold; this.s.dmSold += sold; this.#pop(`協銷 +${sold}　${whoIs(c)} 填了單子`, 'good');
      this.hud.deckBadges?.(this.bentoBites, this.s.perf);
      if (this.branch.anchors.memoTex) drawMemo(this.branch.anchors.memoTex, this.s.perf);
    }
  }

  #tickHold() {
    const h = this.holding;
    if (!h || h.done) return;
    const held = performance.now() / 1000 - h.t0;
    if (held > 1.1) { h.done = true; this.#overdrive(); }
  }

  #release() {
    if (this.absurd?.release()) return;
    const h = this.holding; this.holding = null;
    if (!h || h.done) return;
    if (this.desk.busy) return; // 還在跑
    const svc = this.svc, amount = svc?.event.amount || '';
    // 14:20 以後：點鈔機偶爾抓到疑似偽鈔，要先把那張挑出來
    if (this.step === 'count' && svc && svc.fake === undefined) svc.fake = this.minutes >= 14 * 60 + 20 && /存款|繳|換/.test(bizOf(svc.event)) && !/硬幣/.test(bizOf(svc.event)) && Math.random() < 0.35 ? 'pending' : 'none'; // 只有客人拿鈔票進來的業務：領錢的鈔票是銀行自己的
    const wan = parseFloat(String(amount).replace(/[^\d.]/g, '')) * (/萬/.test(amount) ? 10000 : 1); 
    const v = svc?.paper?.sum || wan || 1e5, pcs = Math.floor(v / 1000) + Math.floor(v % 1000 / 500) + Math.floor(v % 500 / 100); // 幾張鈔票：千元、五百、一百湊出來，最多一百張一把（領 2,000 就是 2 張）
    this.desk.count(Math.min(100, Math.max(1, pcs)), this.step === 'count' && svc?.fake === 'pending', () => this.#counted(svc, amount));
  }

  // 點鈔機停下來那一格（desk-feel.js 叫）
  #counted(svc, amount) {
    if (this.svc !== svc) return; // 機器還在跑客人就走了
    if (this.step !== 'count') { this.hud.toast('點鈔機空轉了一下'); return; }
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
    this.#advance(`點鈔完成 ${amount}`);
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
    this.#after(() => this.audio.play('paper_flutter', { at: origin }), 900);
    this.money.burst(origin, 2.4);
    this.player.playHands('count', 1.2);
    this.#scheduleSnap('點鈔機超頻狂噴千鈔下錢雨', 0.45);
    for (const c of this.crowd.list) if (c.state === 'waiting') { c.person.setAction('cheer'); c.person.setExpression('happy'); this.#after(() => c.person.setAction(c.idleAction), 4000); }
    this.#after(() => this.audio.play('crowd_cheer'), 700);
    const svc = this.svc;
    if (svc?.arrived) {
      const c = svc.customer;
      this.voice.say({ group: 'cust_money_rain', speaker: c.voice, person: c.person, name: whoIs(c), at: this.#head(c) });
      c.person.setAction('dance');
      this.#fantasy('點鈔機超頻：今天大家都有錢', { san: 10, complaint_risk: 6, accuracy: -18, boss: -6, fun: 22 }, () => {
        if (this.svc === svc && this.step === 'count') this.#advance('呃……也算點完了吧');
      });
    } else {
      this.#fantasy('點鈔機超頻：錢雨', { san: 8, accuracy: -14, fun: 18 });
    }
  }

  // 手上的東西（印章、計算機、存摺…）。跟武器共用一隻右手，拿、放、丟都走 hand.to()
  get held() { return this.hand.item; }
  set held(v) { this.hand.to(v ? { item: v } : null, { gone: true }); }

  #pick(kind, mesh, name) {
    mesh.scale.setScalar(kind === 'ticket' ? 1.2 : kind === 'snack' ? 0.62 : 1); // 一包吃的拿到眼前很大：縮小，不要擋住客人和單子
    mesh.rotation.set(kind === 'ticket' ? 0.3 : 0, 0, 0);
    this.hand.to({ item: { kind, mesh, name } });
    this.player.playHands('grab');
    if (kind === 'stamp') this.branch.anchors.stamp.visible = false;
    if (kind === 'reject_stamp') this.branch.anchors.rejectStamp.visible = false;
  }

  #drop() { if (this.hand.item) this.hand.to(null); } // 只放下桌上拿來的東西；手上是武器就不動（別的事件叫你放手，槍不會無聲不見）

  // 放回原位：hand.js 在東西離手時叫
  #putBack({ kind }) {
    this.react.mayhem.putBack(kind);
    if (kind === 'stamp') this.branch.anchors.stamp.visible = true;
    if (kind === 'reject_stamp') this.branch.anchors.rejectStamp.visible = true;
    if (kind === 'bento' && this.branch.anchors.bento) this.branch.anchors.bento.visible = true;
    if (kind === 'passbook' && this.svc?.items.passbook) {
      // 放回櫃檯
      if (!this.#oneBook(true)) return;
      const m = this.#book(this.svc, true); const b = this.branch.anchors.docSpot;
      m.position.set(b.x + 0.22, b.y + 0.006, b.z - 0.05);
      m.traverse((o) => { o.userData.interact = { id: 'passbook', label: '拿存摺' }; });
      this.scene.add(m); this.dynamic.push(m); this.svc.items.passbook = m;
    }
  }

  // 已經離手了（丟出去、交給客人、下班）：不放回原位
  #clearHeld() { this.hand.to(null, { gone: true }); }

  // 剛丟出去的東西：畫面上從手的位置出發，飛 0.6 公尺內併進真正的路線，同時從七成大小長回原本大小。
  // 撞到東西、停下來或被收掉就直接歸位。只動模型，不動 proj.mesh（真正的位置）
  #thrownFx() {
    for (let i = this.thrownFx.length - 1; i >= 0; i--) {
      const f = this.thrownFx[i], m = f.proj.mesh;
      const k = f.proj.dead || f.proj.hit || f.proj.resting || f.proj.bounces > 0 ? 1 : Math.min(1, m.position.distanceTo(f.from) / 0.6);
      const e = (1 - k) ** 2;
      // 偏移是世界座標的；holder 會轉、可能被縮放，換回它自己的座標
      f.inner.position.copy(f.off).multiplyScalar(e).applyQuaternion(m.quaternion.clone().invert()).divide(m.scale);
      f.inner.scale.setScalar(1 - 0.3 * e);
      if (k >= 1) this.thrownFx.splice(i, 1);
    }
  }

  // 現在丟出去會打到誰（準星的圈和真的丟共用）。at 是他的頭
  throwTarget(dir = this.player.forward(), exact = false) {
    const eye = this.camera.position;
    const cands = [this.svc?.customer.person, this.errand?.npc?.person, this.coworker, this.bossAway ? null : this.boss, this.guard, ...this.police.officers, ...this.crowd.list.filter((c) => c.state !== 'outside' && !c.flattened).map((c) => c.person)];
    const aim = this.ray.ray; aim.origin.copy(eye); aim.direction.copy(dir).normalize(); const on = manOn(aim, cands.map((p) => ({ p })), { loose: 0.08, exact }); // 準星就在某個人身上（頭、胸口、腿、伸出來的手）：就是他
    if (on) return { person: on.p, at: on.p.getHeadPosition(new THREE.Vector3()) };
    let near = null, bestA = 0.25;
    for (const person of cands) {
      if (!person?.group.visible) continue;
      const at = person.getHeadPosition(new THREE.Vector3()), dx = at.x - eye.x, dy = at.y - eye.y, dz = at.z - eye.z, d = Math.hypot(dx, dy, dz);
      if (d > 14) continue;
      // 準星附近（約 14 度內）有人就朝他的頭丟，手機上比較丟得中
      const ang = Math.acos(Math.min(1, (dx * dir.x + dy * dir.y + dz * dir.z) / d));
      if (ang < bestA) { bestA = ang; near = { person, at }; }
    }
    return near;
  }

  #throw() {
    const kind = this.held?.kind ?? 'ticket', from0 = this.player.holdSlot.getWorldPosition(new THREE.Vector3());
    const mkMesh = () => {
      const own = this.react.mayhem.meshFor(kind) ?? this.react.pranks?.meshFor(kind); if (own) return own;
      if (kind === 'stamp') return makeStampProp();
      if (kind === 'reject_stamp') return makeStampProp({ reject: true });
      if (kind === 'passbook') return this.#book(this.svc);
      if (kind === 'dm') return makeDmFlyer();
      if (kind === 'bento' || kind === 'lunch') return makeBentoBox({ empty: true });
      if (kind === 'coinbag') return makeCoinBag();
      if (kind === 'orange') return makeOrangeBag();
      const t = makeTicket(); t.scale.setScalar(1.6); return t;
    };
    if (kind === 'bento') this.#after(() => { if (this.branch.anchors.bento) this.branch.anchors.bento.visible = true; }, 3500);
    if (kind !== 'ticket' || this.hand.slung) this.#clearHeld(); // 號碼牌整捲丟不完；武器插在腰間的話，丟一張就拔回來
    const dir = this.player.forward(); let tg = this.throwTarget(dir, true);
    const foe = this.player.turnT > 0.8 && !this.police.chasing && !this.sceneplay ? this.react.rage?.foe() : null; // 你照著提示按，沒有自己在瞄誰：丟給鬧事的那位；不在畫面裡就順便轉過去
    if (foe && !tg?.person?.dead && !this.react.rage.list.some((r) => r.p === tg?.person && r.mode === 'war')) { tg = foe; if (foe.off) this.eyes.glance(foe.person, 1.4); }
    const aim = tg?.at ?? null;
    if (tg) dir.copy(tg.at).sub(this.camera.position).normalize().add(new THREE.Vector3(0, 0.04, 0)).normalize();
    const from = this.camera.position.clone().addScaledVector(dir, 0.35).add(new THREE.Vector3(0, -0.12, 0));
    // 東西真正的起點在鏡頭正前方 35 公分，照實畫的話丟出去第一格會把畫面中間整個蓋住。
    // 飛行和碰撞照舊（外層 holder 才是真正的位置，準星打到哪裡不變）；只有裡面的模型在頭 0.6 公尺從右手的位置滑進飛行路線
    const holder = new THREE.Group(), inner = mkMesh(); holder.add(inner);
    // 物理會讀、會改 proj.mesh 的旋轉和縮放：模型原本帶的都搬到外層，內層歸零，飛起來才跟沒包這一層時一模一樣
    holder.rotation.copy(inner.rotation); holder.scale.copy(inner.scale); inner.rotation.set(0, 0, 0); inner.scale.set(1, 1, 1);
    const proj = this.projectiles.throw(holder, from, dir, { kind, aim, mark: tg?.person ?? null }); // mark：瞄的是誰。 速度、重量、聲音看東西（mayhem/kinds.js）；撞到什麼由真的碰撞決定
    const home = { stamp: 'stamp', reject_stamp: 'rejectStamp' }[kind]; // 丟出去的章自己回桌上：地上那顆同時收走，不會變兩顆；人已經又拿在手上就等放回去
    if (home) this.#after(() => { this.projectiles.remove(proj); if (this.held?.kind !== kind) this.branch.anchors[home].visible = true; }, 2500);
    this.thrownFx.push({ proj, inner, from: from.clone(), off: from0.sub(from) });
    this.#thrownFx();
    // 把客人自己的東西（存摺、零錢袋）丟出去：他會急著去撿，撿回來放回櫃檯
    if ((kind === 'passbook' || kind === 'coinbag') && this.svc?.arrived) {
      const svc = this.svc;
      this.react.onOwnedThrown(svc.customer, proj, kind, () => this.#returnOwned(svc, kind));
    }
    this.player.playHands('throw', 0.32);
  }

  // 櫃檯上永遠只有一本存摺：丟出去、被接住丟回來、撿回來的都算同一本。回傳 false：還在你手上，不用再放
  #oneBook(back = false) {
    if (!back && this.held?.kind === 'passbook') return false;
    this.dynamic = this.dynamic.filter((m) => { if (m.userData.interact?.id !== 'passbook') return true; this.scene.remove(m); return false; });
    for (const p of this.projectiles.list.filter((q) => q.kind === 'passbook')) this.projectiles.remove(p);
    return true;
  }
  // 被丟出去的存摺／零錢袋撿回來了，放回櫃檯
  #returnOwned(svc, kind) {
    if (this.svc !== svc) return;
    if (kind === 'coinbag') { svc.items.coinbag = this.#placeOwned('coinbag'); return; }
    if (!this.#oneBook()) return;
    const m = this.#book(svc, true); const b = this.branch.anchors.docSpot;
    m.position.set(b.x + 0.22, b.y + 0.006, b.z - 0.05);
    m.traverse((o) => { o.userData.interact = { id: 'passbook', label: '拿存摺' }; });
    this.scene.add(m); this.dynamic.push(m); svc.items.passbook = m;
  }

  #onHit(p, target, dir) {
    if (p.kind === 'back') return; // 別人丟回來的，不算你丟的
    if (p.back) { // 客人丟回來的東西打到別人：被打到的人照樣有反應，但不記在你頭上（不進事件簿、不算對人動手）
      target.person.hit?.(dir, 1);
      if (target.kind === 'coworker') this.voice.say({ group: 'coworker_hit', person: this.coworker, name: '珮珮姐', interrupt: false });
      return;
    }
    if (p.direct !== false) this.police.struckPerson(); // 直接丟中人（不是彈開波及的）：警察才會一路處理到帶走
    const who = target.kind, kind = p.kind;
    const at = target.person.getHeadPosition(new THREE.Vector3());
    if (who === 'coworker') {
      this.coworker.hit(dir, 1);
      if (this.phase === 'audit' && this.coin?.follow) return this.#foundCoin();
      return this.react.hitCoworker(kind); // 她怎麼回應歸珮珮姐那邊（看 ledger 的 throw_hit／who: 'coworker'）
    }
    if (who === 'boss') { this.boss.hit(dir, 1.2); return this.react.hitBoss(kind, p); }
    if (who === 'trainee') return target.person.hit(dir, 1);
    if (who === 'errand') return this.#hitErrand(dir);
    if (who === 'guard') { this.guard.hit(dir, 0.6); return this.react.hitGuard(kind); }
    if (who === 'police') return this.police.hit(target.person, kind, dir, p.direct !== false);
    // 客人
    const c = target.customer;
    const svc = this.svc;
    const atWindow = svc?.customer === c && svc.arrived;
    if (atWindow && svc.scamPhone && !svc.phoneSmashed) {
      // 他正在跟詐團講電話：把那通電話打掉
      svc.phoneSmashed = true;
      c.person.setAction('stunned'); c.person.setExpression('shocked');
      this.voice.say({ group: 'scammer_lost', name: '（手機飛出去前）', at });
      this.ledger.log('phone_smash', `把 ${whoIs(c)} 手上那通電話打掉了`, { who: whoIs(c) });
      this.afterTimers.push({ t: 1.6, fn: () => { if (this.svc === svc) { c.person.setAction('idle'); c.person.setExpression('sad'); } } });
      return;
    }
    c.person.hit(dir, 1);
    if (!atWindow) this.react.notice?.more.stray(c); // 窗口前面那位會回頭看
    this.react.hitCustomer(c, { atWindow, kind, proj: p });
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
    this.ledger.complaint('單子被推回來，不幫我辦', { who: whoIs(c) });
    this.voice.say({ group: 'cust_leave_angry', spice: 2, mood: 'furious', speaker: c.voice, person: c.person, name: whoIs(c), at: this.#head(c) });
    this.#endService({ angry: true });
  }

  #summonBoss() {
    this.audio.play('cash_drawer', { volume: 0.4 });
    this.audio.play('number_beep');
    if (this.react.mayhem.catches?.onBell()) return; // 剛有客人接住東西丟回來、吵著要找主管：那一段接手（mayhem/catch.js）
    if (this.bossAway) { this.hud.toast('襄理今天請假，鈴按了沒有人出來', '', 2600); return; }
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
        this.#after(() => { if (this.svc === svc) this.#finishProfessional(); this.#bossReturn(1500); }, 4200);
        return;
      }
      this.ledger.log('boss_summon', `${whoIs(c)} 要找主管，按鈴把襄理叫出來擋`, { who: whoIs(c), boss: 1 });
      this.#after(() => { if (this.svc === svc) this.#endService({ angry: true }); this.#bossReturn(2000); }, 4200);
    }, 'idle');
  }

  #bossReturn(delay) {
    this.afterTimers.push({ t: delay / 1000, fn: () => {
      this.boss.setAction('walk'); this.boss.setExpression('bored');
      this.bossWalker.speed = 1.2;
      this.bossWalker.go([new THREE.Vector3(-1, 0, 1.9), this.branch.anchors.bossDoor, this.branch.anchors.bossOffice], () => { this.bossState = 'office'; this.bossWalker.yaw = Math.PI; this.boss.setExpression('forced_smile'); }, 'arms_crossed');
    } });
  }

  // auto：三點半系統自己放的門。等要離開的人走出去才降，降到一半門口有人就停住，不會壓到人；玩家自己按的才會壓到
  #gate(auto = false) {
    const g = this.branch.anchors.gate;
    if (this.gateAnim && (auto || !this.gateAnim.auto)) return;
    const down = g.state.open > 0.5;
    if (auto) { if (down) this.gateAnim = { from: g.state.open, to: 0, t: 0, dur: 1.8, down, auto, wait: 0 }; return; }
    this.audio.play(down ? 'gate_down' : 'gate_up', { at: { x: 0, y: 2.5, z: -13.8 } });
    this.player.playHands('press');
    const from = g.state.open, to = down ? 0 : 1, dur = down ? 1.8 : 2.0;
    this.gateAnim = { from, to, t: 0, dur };
    this.gateAnim.down = down; // 由 #tickGate 跟著遊戲時間推進
    if (down && this.phase === 'shift') {
      const rusherNear = this.rusher && !this.rusher.flattened && this.rusher.state !== 'waiting' && this.rusher.pos.z < -12.5;
      if (this.minutes >= 15 * 60 + 25 && rusherNear) return; // 交給壓到人的判定
      if (this.minutes < 15 * 60 + 28) {
        // 還沒三點半就拉鐵門：大廳的人怎麼反應、襄理和警衛怎麼說，都在反應那邊；第二次更糟
        const repeat = (this.earlyGates = (this.earlyGates ?? 0) + 1) > 1;
        this.react.onGateEarly(repeat);
        this.#after(() => { if (this.phase === 'shift' && g.state.open < 0.5) this.#gate(); }, repeat ? 4000 : 6500);
      }
    }
  }

  #tickGate(dt) {
    const a = this.gateAnim; if (!a) return;
    const g = this.branch.anchors.gate;
    if (a.auto) {
      const near = (c) => !c.dead && !c.flattened && Math.abs(c.pos.x) < 2.6 && Math.abs(c.pos.z + 14) < 1.6, out = (c) => !c.dead && !c.flattened && /^leaving/.test(c.state) && c.pos.z > -15.6;
      if (this.crowd.list.some(a.t ? near : (c) => near(c) || out(c)) && (a.wait += dt) < 30) return;
      if (!a.t) this.audio.play('gate_down', { at: { x: 0, y: 2.5, z: -13.8 } });
    }
    a.t += dt;
    g.set(THREE.MathUtils.lerp(a.from, a.to, Math.min(1, a.t / a.dur)));
    this.onStaticChange?.();
    // 鐵門壓到人
    if (a.down && !a.auto) for (const c of this.crowd.list) {
      if (c.flattened) continue;
      // 判定放寬：門降到頭的高度、人在門口前後 1.4 公尺內就算（衝刺哥跑很快，太嚴格根本壓不到）
      if (Math.abs(c.pos.z + 14) < 1.4 && Math.abs(c.pos.x) < 2.4 && g.state.open < 0.75) this.#flatten(c);
    }
    if (a.t >= a.dur) this.gateAnim = null;
  }

  #flatten(c) {
    c.flattened = true;
    c.path = []; c.person.setAction('flattened'); c.person.setExpression('dizzy');
    this.audio.play('thud_body', { at: c.pos });
    const rusher = c === this.rusher;
    const who = rusher ? '15:29 衝進來的那位' : whoIs(c);
    this.voice.say({ group: 'cust_flat', speaker: c.voice, person: c.person, name: who });
    this.#scheduleSnap(`鐵捲門放下來壓到${who}`, 0.15);
    this.ledger.log('gate_flatten', `鐵捲門放下來的時候壓到${who}`, { who, boss: rusher ? 1 : 2 });
    this.witness('hurt', c.pos, { radius: 10, except: c });
    if (!rusher) {
      this.ledger.complaint('被鐵捲門壓到', { who, via: '當場', gate: true });
      this.police.struckPerson();
      this.police.call('report', { who, text: '有人報案說銀行鐵捲門壓到人' });
    }
    this.#after(() => this.crowd.remove(c), 5000);
  }

  // ---------- 同事與主管 ----------
  #tickStaff(dt) {
    if (this.phase !== 'shift' && this.phase !== 'closing') return;
    // 珮珮姐自己的行程在 peipei.js
    if (this.bossAway) return; // 請假：不走階梯、不巡櫃
    if (this.#tickBossLadder(dt)) return;
    this.bossTimer -= dt;
    if (this.bossTimer <= 0 && this.bossState === 'office' && !this.inScene) { // 對手戲演到一半不出來巡，免得從鏡頭前面穿過去
      const go = this.ok('patrol_boss'); if (!go) return;
      this.bossTimer = 60 + Math.random() * 30;
      if (go < 0) return;
      this.bossState = 'patrol';
      this.bossWalker.speed = 1.2;
      const behind = this.#behindPlayer();
      this.bossWalker.go([this.branch.anchors.bossDoor, new THREE.Vector3(-2, 0, 2.6), behind], () => {
        this.bossState = 'patrol_wait';
        this.bossWalker.yaw = Math.atan2(this.player.pos.x - behind.x, this.player.pos.z - behind.z);
        this.boss.lookAt(this.camera.position);
        this.voice.say({ tier: 'B', group: 'boss_patrol', person: this.boss, name: '林襄理' });
        this.afterTimers.push({ t: 5, fn: () => { if (this.bossState === 'patrol_wait') { this.boss.lookAt(null); this.#bossReturn(0); } } }); // 跟著遊戲時間走
      }, 'arms_crossed');
    }
  }

  #behindPlayer() {
    if (this.lunch.nearPantry) return new THREE.Vector3(-1.15, 0, 2.35); // 你在茶水間：站遠一步，不要擋在便當和微波爐前面
    return new THREE.Vector3(THREE.MathUtils.clamp(this.player.pos.x, -2, 2), 0, Math.min(Math.max(this.player.pos.z, 1.05) + 1.4, 3.6));
  }

  // ---------- 襄理階梯：今天的事會傳到他耳朵裡 ----------
  // 客訴一件算 1，別的紀錄可以帶 boss: 1~3（例如當著他的面吃便當、誤觸警鈴）。
  #bossHears(e) {
    if (this.phase === 'ended' || this.bossAway) return;
    const w = e.kind === 'complaint' ? 1 : Math.max(0, Math.min(3, +e.boss || 0));
    if (!w) return;
    this.bossHeat += w;
    this.bossWhy = e;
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
    // 一次只升一級，而且兩次走出來之間要隔一陣子：再怎麼亂玩，也是一階一階被盯上，不會一下就被請回家
    if (this.bossCd > 0) this.bossCd -= dt;
    const h = this.bossHeat;
    const target = h >= BOSS_HEAT[3] ? 4 : h >= BOSS_HEAT[2] ? 3 : h >= BOSS_HEAT[1] ? 2 : h >= BOSS_HEAT[0] ? 1 : 0;
    if (target <= this.bossLevel || this.bossCd > 0 || this.bossState !== 'office' || this.phase !== 'shift') return false;
    const due = { level: Math.min(target, this.bossLevel + 1), why: this.bossWhy };
    if (this.s.chill && due.level > 3) return false;
    if (this.ok('ladder') < 1) return false;
    const level = due.level;
    this.bossBusy = true; this.bossCd = BOSS_STEP_GAP[level - 1] ?? 0;
    this.bossLevel = level;
    // 先是辦公室的電話響（0800 轉進來、或有人跑去敲他的門）
    const office = this.branch.anchors.bossOffice;
    const ring = SOUND_NAMES.includes('desk_phone_ring') ? 'desk_phone_ring' : 'phone_buzz';
    this.audio.play(ring, { at: { x: office.x, y: 1.1, z: office.z }, volume: 1 });
    this.afterTimers.push({ t: 1.4, fn: () => this.audio.play(ring, { at: { x: office.x, y: 1.1, z: office.z }, volume: 1 }) });
    this.afterTimers.push({ t: 3.2, fn: () => this.#bossWalksOut(level, due.why) });
    return true;
  }

  #bossWalksOut(level, why) {
    if (this.phase === 'ended' || this.bossState !== 'office') { this.bossBusy = false; this.bossLevel = level - 1; this.bossCd = BOSS_RETRY; return; }
    this.bossState = 'ladder';
    this.bossWalker.speed = level >= 3 ? 2.0 : 1.5;
    this.boss.setExpression(level >= 3 ? 'angry' : 'forced_smile');
    const behind = this.#behindPlayer();
    // 每一句都有錄音：照客訴是哪一種挑一句，不要把客訴的字組進去
    const text = why?.kind === 'complaint' ? why.text?.split('：').pop() ?? '' : '';
    const sort = /丟|弄髒|監視器|壓到/.test(text) ? 'throw' : /沒人理|不見人影|皮球/.test(text) ? 'wait' : /退件|推回來|沒講清楚/.test(text) ? 'refuse' : why?.via === '0800' ? 'phone' : why?.via === '當場' && text ? 'told' : 'heard';
    const guns = sort === 'throw' && this.react.mayhem.weapons?.after.count.shots > 0; // 今天開過槍：不要還在唸丟東西
    const line = level === 4 ? '你東西收一收，先回家。剩下的我請珮珮接。' : guns && level < 3 ? ['（小聲）你到底想怎樣？', '又是 3 號。我站這裡看你辦完這一位。'][level - 1] : BOSS_LINES[sort][level - 1];
    this.bossWalker.go([this.branch.anchors.bossDoor, new THREE.Vector3(-2, 0, 2.6), behind], () => {
      this.bossBusy = false;
      if (this.phase === 'ended') return;
      this.bossWalker.yaw = Math.atan2(this.player.pos.x - behind.x, this.player.pos.z - behind.z);
      this.boss.setAction(level >= 3 ? 'angry_point' : 'arms_crossed');
      this.boss.lookAt(this.camera.position);
      this.voice.say({ name: '林襄理', text: line, person: this.boss });
      this.ledger.log('boss_talk', ['', '襄理走到背後唸了一句', '襄理站在背後盯著辦完一位', '襄理：「下班來我辦公室一趟」', '襄理：「東西收一收，先回家」'][level]);
      if (level === 4) { this.afterTimers.push({ t: 4.2, fn: () => this.endNow('fired') }); return; }
      this.bossWatch = BOSS_WATCH[level - 1];
      this.bossWatchServed = level === 2 ? this.s.served : Infinity;
    }, 'arms_crossed');
  }

  // ---------- 15:29 與打烊 ----------
  #spawnRusher() {
    const c = this.crowd.arrive(RUSHER_EVENT, { run: true });
    this.rusher = c; this.deck.angry++;
    c.speed = 1.2;
    c.pos.set(-6, 0, -21);
    c.path = [new THREE.Vector3(-1, 0, -17.5), new THREE.Vector3(0, 0, -14), new THREE.Vector3(0, 0, -11)];
    c.person.setAction('run');
    c.onArrive = () => { c.state = 'waiting'; c.person.setAction('idle'); };
    this.voice.say({ group: 'rusher', speaker: 'young', person: c.person, name: '15:29 衝刺哥', at: c.pos });
    this.#after(() => this.voice.say({ name: '警衛阿龍', text: '欸欸欸，對面有人衝過來了！', person: this.guard, interrupt: false }), 2600);
  }

  #closeShop() {
    this.phase = 'closing';
    this.hud.clock(CLOSE, true);
    this.voice.say({ group: 'guard_gate', person: this.guard, name: '警衛阿龍' });
    if (this.branch.anchors.gate.state.open > 0.5) this.#after(() => this.#gate(true), 1500);
    this.s.unserved = this.crowd.list.filter((c) => c !== this.rusher && c !== this.svc?.customer && !c.dead && c.state === 'waiting').length; // 沒輪到的：日報寫一行
    // 還在等的人：衝刺哥進來了就讓他當最後一位，其他人散場
    for (const c of [...this.crowd.list]) {
      if (c === this.rusher && !c.flattened && c.pos.z > -13) continue;
      if (this.svc?.customer === c) continue;
      if (c.state === 'waiting' || c.state === 'entering') { c.person.setExpression('angry'); this.crowd.leave(c, { angry: true }); }
    }
    if (this.rusher && !this.rusher.flattened && this.rusher.pos.z > -13 && !this.svc) {
      this.#after(() => { if (!this.svc) this.#callNext(); }, 2500);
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
      this.#after(() => this.#end(), 2500);
      return;
    }
    this.auditT = 75;
    const deal = this.coinRuns === undefined && this.react.pranks?.coinReady(), chasePeipei = !deal && !this.coinRuns && Math.random() < 0.42; // coinRuns：測試用，true 一定會跑、false 一定不跑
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
      loopWalk(); // 要等 this.coin 有了才跑（以前先叫，第一步就跳掉，整段都坐在位子上）
      this.hud.task(null);
      return;
    }
    this.hud.toast('帳差 1 元', 'bad', 3000);
    this.voice.say({ name: '珮珮姐', text: '帳差一塊喔，你慢慢找，我先下班囉～', person: this.coworker, key: null });
    // 珮珮姐下班
    const w = new Walker(this.coworker); this.coworkerWalker = w;
    this.#after(() => w.go([new THREE.Vector3(-3, 0, 2.2), new THREE.Vector3(6, 0, 2.6), new THREE.Vector3(8.6, 0, 2.6)], () => { this.coworker.group.visible = false; }), 2500);
    if (deal) { this.coin = this.react.pranks.coinDeal(() => this.#foundCoin()); this.scene.add(this.coin.mesh); this.dynamic.push(this.coin.mesh); this.hud.task(null); return; } // 珮珮姐講過的那一塊錢（pranks.js）
    // 一半機率：那 1 元長腳在大廳亂跑（mayhem/coinrun.js）
    if (this.coinRuns ?? Math.random() < 0.5) {
      this.coin = this.react.mayhem.runCoin?.(() => this.#foundCoin());
      if (this.coin) { this.scene.add(this.coin.mesh); this.dynamic.push(this.coin.mesh); this.hud.task(null); return; }
    }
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
    this.coin.flash = Math.max(0, (this.coin.flash ?? 0) - dt); this.coin.glint.scale.setScalar(1 + Math.sin(t * 8) * 0.6 + this.coin.flash * 5); // 叮一聲就閃一下：手機關靜音也看得到
    if (Math.ceil(this.auditT) !== this.auditShown) {
      this.auditShown = Math.ceil(this.auditT);
      const hint = this.coin.follow ? '快攔住正在櫃檯後面繞圈拿包包的珮珮姐！' : this.coin.hint ?? (this.auditT < 60 ? `珮珮姐傳訊息：「好像在${this.coin.spot.where}？」` : '');
      this.hud.audit(this.auditT, hint);
    }
    this.coin.ping -= dt;
    if (this.coin.ping <= 0) { this.coin.ping = 3.2; this.coin.flash = 1.1; this.audio.play('coin_single', { at: this.coin.mesh.position, volume: 1 }); }
    if (Math.floor(this.auditT) % 15 === 0 && Math.floor(this.auditT) !== this.lastAuditToast && this.auditT > 1) {
      this.lastAuditToast = Math.floor(this.auditT);
      this.hud.toast(`還剩 ${Math.floor(this.auditT)} 秒`);
    }
    if (this.auditT <= 0) { this.s.cashNote = '沒找到'; this.ledger.log('cash_lost', `差的 ${this.s.cashDiff} 元到下班都沒找到`); this.#end(); }
  }

  #foundCoin() {
    if (!this.coin) return;
    const fromPeipei = !!this.coin.follow;
    const where = this.coin.spot.where;
    this.audio.play('coin_single');
    this.s.cashNote = fromPeipei ? '珮珮姐早上借的，討回來了' : this.coin.note ?? `在${where}找到了`;
    if (this.coin.deal) this.s.cashDiff = 0; // 襄理給你的那一塊補上了：帳是平的
    this.ledger.log('cash_found', fromPeipei ? '帳差的 100 元是珮珮姐早上借去買便當的' : this.coin.log ?? `差的 1 元在${where}`);
    if (fromPeipei) {
      this.coworkerWalker.path = [];
      this.coworker.setAction('beg'); this.coworker.setExpression('shocked');
      this.voice.say({ name: '珮珮姐', text: '哎唷好啦好啦！早上找零錢跟你借一百塊買排骨便當忘了還嘛，兇什麼兇！', person: this.coworker });
    }
    this.hud.toast(`帳平了，在${where}`, '', 2400);
    this.scene.remove(this.coin.mesh);
    this.coin = null;
    this.hud.task(null);
    this.#after(() => this.#end(), 2200);
  }

  // 給別的系統直接收班：endNow('arrested')、endNow('fired')
  endNow(key) { this.#end(key); }
  clearErrand() { this.#clearErrand(); }

  // ---------- 內部記帳（不顯示） ----------
  // 只留襄理火氣、帳務正確度、良心、協銷業績。san／fun／complaint_risk 已經不存在，傳進來會被忽略。
  #applyFx(fx) {
    if (!fx) return;
    const s = this.s;
    const add = (k, v) => { s[k] = THREE.MathUtils.clamp(s[k] + (v || 0), 0, 100); };
    add('boss', fx.boss); add('accuracy', fx.accuracy); add('conscience', fx.conscience);
    // 協銷不從這裡加：只有你自己塞 DM 塞成了才算（#pushDm）。以前客人等不下去走人、被趕走，也會莫名其妙 +2
  }

  // 沒有記在事件簿、但值得拍的（點鈔機噴鈔票、拉鐵門、全行廣播）。丟到人、開槍、上銬這些 cctv.js 自己會聽
  #scheduleSnap(caption, delay = 0.22) { if (!/丟中|額頭|壓到/.test(caption)) this.cctv?.ask({ group: 'odd', score: 50, caption, who: this.svc ? this.react.nameOf(this.svc.customer) : null, delay, pose: 'talk' }); }

  // 畫面畫完之後：該拍監視器照片就拍一張（cctv.js）
  afterRender(renderer) { this.cctv?.after(renderer); }

  // 收班：整理今天的事實，選結局（endings.js）。key 只有半路收班才給：arrested、fired、quit
  #end(forced) {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.player.enabled = false;
    document.exitPointerLock?.();
    this.ambience?.stop?.(1); this.street?.stop?.(1);
    this.audio.play('stamp'); // 日報蓋章
    const L = this.ledger, s = this.s;
    s.facts = collect(L, s, { bossLevel: this.bossLevel, bossAway: this.bossAway, minutes: this.minutes, weapons: this.react.mayhem.facts?.() ?? null }); // weapons：服務提前終止幾位、警衛代為保管幾位（mayhem/cleanup.js）
    const key = judge(s.facts, forced); s.story = tell(key, s.facts, key === forced);
    this.cctv?.last();
    setTimeout(() => { Object.assign(s, this.cctv?.pick(key)); this.cctv?.dispose(); this.onEnd?.(key, s); }, 1200);
  }

  // ---------- 小工具 ----------
  // 誰看到了：在場客人記下 saw[act]，輪到他時態度會不一樣
  witness(act, pos, opts) { (this.seenAt ??= {})[act] = this.minutes; const seen = witness(this.crowd, act, pos ?? this.player.pos, opts); if (!/kind|help|yelled/.test(act)) for (const c of seen) feel(this, c.person, 'saw'); return seen; }

  #head(c) { return c.person.getHeadPosition(new THREE.Vector3()); }
  #chest(c) { const v = this.#head(c); v.y -= CHEST; v.man = c; return v; } // 指引的圈：指著人的時候放在胸口，不蓋住臉

  #monitor(lines) { drawMonitor(this.branch.anchors.monitor.tex, lines.filter((l) => l !== undefined)); }

  #leds() {
    const n = this.crowd.calledNumber;
    const w = this.crowd.waiting.length;
    this.branch.leds.lobby.draw(n > 100 ? `A${n}` : '----', n > 100 ? '請至 3 號櫃檯' : '');
    this.branch.leds.teller.draw(n > 100 ? `A${n}` : '----', `等候 ${w} 人`);
    const m = Math.min(this.minutes, CLOSE);
    this.branch.leds.clock.draw(`${TODAY.roc} ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`);
  }

  // 每一格：決定「現在要做什麼」、下一個要點的東西、自動走的目標，並更新提示
  #autoTarget(dt = 0) {
    const a = this.branch.anchors, p = this.player;
    const desk = a.playerSpot;
    let want = null; // 現在這一步要點的東西：疊在一起時優先（aim.js）
    const at = (obj) => { want = obj; return obj?.getWorldPosition ? obj.getWorldPosition(new THREE.Vector3()) : obj ?? null; };
    const kb = () => this.branch.interact.find((m) => m.userData.interact.id === 'keyboard');
    let tgt = null, goal = null, icon = '👆', kind = '', mark = null;
    const st = this.step, held = this.held?.kind, svc = this.svc;
    this.want = null;
    if (this.phase === 'audit') {
      this.#auditTarget(); return;
    }
    if (this.phase === 'ended') { this.hud.goal(null); this.#mark(null); return; }
    this.quietT = (this.quietT ?? 0) - dt; if (!svc && this.quietT > 0 && this.phase === 'shift') { this.hud.goal(null); this.#mark(null); return; } // 對手戲剛講完：留三秒安靜，再請你叫下一位
    if (!svc) {
      if (this.crowd.waiting.length) { goal = this.note ? '撕掉「本櫃暫停」再叫號' : (this.isTouch ? '按綠色「叫號」' : '按 1 叫號') + (this.s.called ? '，請下一位過來' : '，請第一位客人過來'); mark = at(a.callButton); if (this.isTouch && !this.note) mark = 'kCall'; }
      else { goal = '大廳暫時沒人，喘口氣'; icon = '☕'; kind = 'wait'; }
      tgt = { pos: desk, look: this.isTouch && !(this.note && this.crowd.waiting.length) ? LOBBY_VIEW : at(a.callButton) }; // 手機按畫面下面的「叫號」：鏡頭看著大廳就好，不要低頭找按鈕。要撕「本櫃暫停」的時候就要看著那張紙條
    } else if (!svc.arrived) {
      goal = `${whoIs(svc.customer)} 走過來了…`; icon = '🚶'; kind = 'wait';
      tgt = { pos: desk, look: this.#head(svc.customer) };
    } else if (svc.waitPolice) {
      goal = this.police.helping(svc) === 'here' ? '員警到了，在跟他說，等一下就好' : this.react.stall?.on ? '錢留住了。跟他說說話，不要讓他走' : this.police.present ? '錢留住了，陪他等一下' : '錢留住了。派出所的人快到了，陪他等一下'; icon = '🚓'; kind = 'wait'; mark = this.#chest(svc.customer); tgt = { pos: desk, look: this.#head(svc.customer) };
    } else if (this.police.helping?.(svc)) { // 話機打過了：等人來，不要再叫玩家打一次
      goal = this.police.helping(svc) === 'here' ? '員警在跟他說，先等一下' : this.police.present ? '員警等一下就過來，先陪客人聊' : '警察在路上，先陪客人聊'; icon = '🚓'; kind = 'wait'; want = null;
      mark = this.police.helping(svc) === 'here' ? null : this.#chest(svc.customer); tgt = { pos: desk, look: this.#head(svc.customer) };
    } else if (st === 'phone' && svc.verdict?.id === 'scam' && !held) { // 不指哪一個：兩個選項在他旁邊（halt.js），自己去拿話機、拿章也可以
      goal = svc.scamPhone && !svc.phoneSmashed ? '電話那頭一直在催他。這筆要讓他辦嗎？' : '這筆要讓他辦嗎？選一個'; icon = '🤔'; tgt = { pos: desk, look: this.#head(svc.customer), pick: [at(a.stamp), at(a.phone ?? a.rejectStamp)] };
    } else if (st === 'phone' && svc.verdict?.id === 'scam' && (held === 'stamp' || held === 'reject_stamp')) { // 拿起章也不講答案（以前會跳紅字叫你打電話）：你要蓋就蓋
      goal = '點單據，蓋章'; mark = at(svc.items.form); tgt = { pos: desk, look: mark };
    } else if (svc.fake === 'shown' && this.fakeBill) {
      goal = '嗶！點紅色偽鈔挑出來'; icon = '🚨'; kind = 'alert';
      mark = at(this.fakeBill); tgt = { pos: desk, look: mark };
    } else if (st === 'stamp') { // 前兩位手把手帶到底。第三位起只帶到單子前面，辦不辦自己決定：字條每一位都一樣，不會從字條看出這位有沒有問題
      if (held === 'stamp' || held === 'reject_stamp') { goal = held === 'stamp' && svc.sheets > 1 ? `點單據，蓋章（還有 ${svc.sheets} 張）` : '點單據，蓋章'; mark = at(svc.items.form); tgt = { pos: desk, look: mark }; }
      else if (svc.redo) { goal = '單子沒問題，拿【核准章】再蓋一次'; mark = at(a.stamp); tgt = { pos: desk, look: mark }; } // 剛剛蓋錯了：告訴他怎麼補救
      else if (!this.s.served && !svc.verdict) { goal = '先拿起印章'; mark = at(a.stamp); tgt = { pos: desk, look: mark }; }
      else if (svc.paper && !svc.looked) { goal = '點單子，跟證件、螢幕對一對'; icon = '🔍'; mark = at(svc.items.form); tgt = { pos: desk, look: mark }; }
      else if (this.s.served < 2 && !svc.verdict && !svc.flaw) { goal = '都對得起來，拿【核准章】'; mark = at(a.stamp); tgt = { pos: desk, look: mark }; }
      else { goal = '這筆可以辦嗎？蓋核准或退件' /* 短到小手機一行放得下，廣播才有位子 */; icon = '🤔'; tgt = { pos: desk, look: at(a.stamp).lerp(at(a.rejectStamp), 0.5), pick: [at(a.stamp), at(a.rejectStamp)] }; } // pick：[辦, 不辦]，試玩機器人選的時候用
    } else if (st === 'passbook') {
      if (held === 'passbook') { goal = '拿去後面的補登機'; mark = new THREE.Vector3(2.6, 0.95, 4.1); tgt = { pos: new THREE.Vector3(2.6, 0, 3.45), look: mark }; }
      else { goal = '拿起客人的存摺'; mark = at(svc.items.passbook ?? a.docSpot); tgt = { pos: desk, look: mark }; }
    } else if (st === 'ask') { goal = '點客人，問清楚錢要做什麼'; icon = '💬'; mark = this.#chest(svc.customer); tgt = { pos: desk, look: this.#head(svc.customer) }; }
    else if (st === 'give') { goal = '點客人，把東西交還'; icon = '🤝'; mark = this.#chest(svc.customer); tgt = { pos: desk, look: this.#head(svc.customer) }; }
    else if (st === 'id') { goal = '點證件，拿起來看'; icon = '🪪'; mark = at(svc.items.idcard); tgt = { pos: desk, look: mark }; }
    else if (st === 'count') { goal = '按點鈔機數錢'; icon = '💵'; mark = at(a.countingMachine).add(new THREE.Vector3(0, 0.12, 0)); tgt = { pos: desk, look: mark }; }
    else if (st === 'computer') { goal = '點鍵盤，電腦查詢'; icon = '⌨️'; mark = at(kb()); tgt = { pos: desk, look: mark }; }
    else if (st === 'phone') { goal = '點電話，通報 165、請派出所來'; icon = '☎️'; mark = at(a.phone); tgt = { pos: desk, look: mark }; }
    else if (st === 'drawer') { goal = '點抽屜拿現金'; icon = '🗄️'; mark = at(a.drawer); tgt = { pos: desk, look: mark }; }
    const step = mark; if (st === 'ask' || st === 'give') want = null;
    const er = this.errand;
    if (er && (!svc || this.#outside())) {
      const ep = er.spot.clone().setY(er.npc ? 1.25 : 1.0);
      const out = this.#outside();
      goal = out ? er.def.goal + (er.npc ? '，點他' : '，點它') : '外場：' + er.def.goal; icon = er.def.icon; kind = 'alert';
      mark = out || this.camera.position.distanceTo(ep) < 6 ? ep : new THREE.Vector3(STAFF_PASS.minX + 0.5, 1.0, 0.2);
      tgt = { pos: er.stop, look: ep };
    } else if (this.#outside() || (p.guideT > 5 && p.pos.distanceTo(desk) > 0.3 && !(tgt && tgt.pos !== desk))) { // 正要去補登機的不算：不然走一步就被叫回來
      goal = this.#outside() ? '回 3 號櫃檯（對著櫃檯一直走就翻過去）' : '走回 3 號座位'; icon = '↩️'; kind = 'wait';
      mark = this.#outside() ? new THREE.Vector3(STAFF_PASS.minX + 0.2, 1.0, 0.2) : null; tgt = { pos: desk, look: a.callButton ? at(a.callButton) : null };
    }
    if (!er && !this.#outside()) { const lg = this.lunch.goal(svc); if (lg) ({ goal, icon, kind, mark, tgt } = lg); const ag = svc?.arrived && !svc.waitPolice && this.absurd?.goal(svc); if (ag) ({ goal, icon, kind, mark, tgt } = ag); } // 午餐流程的指路（WP-C）；惡搞事件的（土地公擲筊）
    if (this.phase === 'closing' && !svc) { goal = '鐵門拉下了，等抓帳…'; icon = '🔒'; kind = 'wait'; mark = null; }
    if (st === 'ask' && svc.arrived && this.react.notice?.frozen && !er && !this.#outside()) { const W = this.react.mayhem.weapons?.cur; goal = W ? (this.isTouch ? '他嚇到了，先按「收起來」' : '他嚇到了，先按 H 收起來') : '他還在抖，等他緩一下'; icon = W ? '✋' : '⏳'; kind = 'wait'; mark = null; } // 拿武器指著他：點他只會求饒，不會往下辦
    { const rg = !this.police.chasing && this.react.rage?.goal(); if (rg) ({ goal, icon, kind, mark, tgt } = rg); if (this.react.greet?.on) { mark = null; if (!rg) { goal = '跟他打個招呼，或直接開始辦'; icon = '💬'; kind = 'wait'; } } if (this.look) mark = null; } // 有人衝進來了（rage.js）；拿單子起來看的時候不畫圈
    this.both = false; // 他的臉和要點的東西，一個畫面看得到
    const see = tgt?.pick ?? (mark && mark === step && st !== 'ask' && st !== 'give' ? mark : null); // pick：[位置, 位置]，幾樣東西要一起看、不指是哪一個
    if (this.look && this.isTouch) { if (tgt) tgt = { pos: tgt.pos, look: tgt.look, pick: tgt.pick }; } // 手機拿著證件：鏡頭歸 eyes.js 管
    else if (tgt && this.isTouch && svc?.arrived && (mark || tgt.pick)) {
      tgt.face = this.#head(svc.customer);
      if (see && tgt.pos === desk) { tgt.frame = this.eyes.frame(see, tgt.face, `${svc.customer.number}:${st}:${held ?? ''}:${svc.fake ?? ''}:${svc.flawState ?? ''}:${tgt.pick ? 'pick' : ''}`); this.both = !!tgt.frame; }
    }
    let wg = this.react.mayhem.goal?.(); const side = wg?.corner ? wg : null; if (side) wg = null; // 警察快到了、還有幾具：放旁邊的小條，便利貼永遠留給下一步（mayhem/cleanup.js）
    this.hud.aside(side && `${side.goal}${side.onTap ? (this.isTouch ? '，點這裡叫警衛' : '（按 G 叫警衛）') : ''}`, side?.onTap);
    if (wg) ({ goal, icon, kind } = wg); // 警察在追你（chase.js）
    const last = tgt?.pos; // 真正要去的地方；中間怎麼繞交給 scene/nav.js
    if (tgt) tgt.pos = this.#routeTo(last);
    p.autoTarget = tgt;
    this.want = mark && mark === step ? (want ? idOf(want) : 'customer') : null;
    if (this.want === 'customer' && /^(dm|stamp|reject_stamp)$/.test(this.held?.kind)) this.want = null; // 手上拿著章、DM：對準什麼就是什麼，不幫你改成後面的客人（不然單子蓋退件會蓋到他額頭上，山羊也餵不到）
    // 自動走到了就停（免得一直鎖住視角）
    if (tgt && p.guideT > 1 && !er?.walkUse && !tgt.pos.via && Math.hypot(p.pos.x - tgt.pos.x, p.pos.z - tgt.pos.z) < 0.25) p.guideT = tgt.frame ? 0.9 : 0.4; // 繞路的中途點（via）不算到；frame：臉和東西都在邊邊，0.4 秒轉不到底會差一點點
    // 外場任務／回櫃檯：點提示條就自動走過去（手機不用自己找路）
    let onTap = null;
    if (er && (!svc || this.#outside())) onTap = () => { er.walkUse = true; p.guide(30); };
    else if (this.#outside()) onTap = () => p.guide(30);
    else if (tgt && this.away) onTap = () => p.guide(30); // 櫃檯後面離座位遠：不管現在寫什麼，點了就走回去
    else if ((mark || tgt?.pick) && tgt && (!this.markScreen?.onScreen || p.pos.distanceTo(desk) > 0.6)) onTap = () => p.guide(12);
    if (wg) onTap = wg.onTap ?? null;
    if (svc?.event.goals?.[st] && !er && kind !== 'alert') goal = svc.event.goals[st]; // 理財諮詢：同一個步驟，做的事不一樣
    this.hud.goal(goal, icon, kind, onTap);
    // 換到新的一步：手機自動把視線轉過去（玩家不用自己找）
    if (er?.walkUse && this.camera.position.distanceTo(er.spot.clone().setY(1.6)) < 2.3) { er.walkUse = false; this.player.guideT = 0; this.#doErrand(); }
    const key = `${er?.def.id ?? ''}:${svc?.customer.number ?? '-'}:${st ?? (svc ? 'walk' : 'idle')}:${held ?? ''}:${svc?.fake ?? ''}:${svc?.flawState ?? ''}:${svc && this.police.helping?.(svc) || ''}:${tgt?.pick ? 'pick' : ''}`; // 報案之後也算換一步：鏡頭從電話回到他臉上
    const hearing = this.#hearing(dt, key);
    if (this.introT > 0) this.introT -= dt;
    else if (key !== this.lastGoalKey && !hearing && !(this.away && svc) && !this.eyes.busy && !this.react.greet?.on && !(tgt?.pick && this.look)) { // 正在看人、他話還沒講完：等看完、聽完再帶去下一步
      this.lastGoalKey = key; this.stepIdle = 0;
      // 叫了號、客人還在走過來：手機也把視線轉向他，不要一直盯著叫號鈕
      if (this.isTouch && tgt && (mark || !svc || tgt.pick)) p.guide(2.5); // pick：兩顆章選一個，轉到兩顆中間，不指是哪一顆
    }
    this.stepIdle += dt;
    this.#mark(mark, this.s.served < 1 || this.stepIdle > 6);
  }

  // 手機：窗口這位正在講話，要點的東西又離他的臉太遠（點鈔機、電話）：先看他把這一句講完再轉，接著講的不等
  #hearing(dt, key) {
    const c = this.svc?.customer, cur = this.director.cur, on = this.isTouch && !!c && cur?.person === c.person && !this.both;
    if (key !== this.hearKey) { this.hearKey = key; this.hearLine = null; this.hearT = 0; }
    this.hearT = on ? (this.hearT ?? 0) + dt : 0;
    if (on) this.hearLine ??= cur;
    if (!on || this.hearT > 6 || cur !== this.hearLine) return false;
    const p = this.player; if (p.guideT > 0 && p.guideT < 5) { p.guideT = 0; this.lastGoalKey = null; } // 轉到一半他開口了：先停，講完再帶
    return true;
  }

  // ---------- 外場任務 ----------
  #outside() { return this.player.pos.z < 0.7; }

  // 抓帳：跑掉的珮珮姐、長腳的 1 元一直跟得上；躺在地上的 1 元先讓你聽聲音找一下，找不到再帶路
  #auditTarget() {
    const p = this.player, c = this.coin; this.hud.aside(null);
    if (!c) { p.autoTarget = null; this.want = null; this.#mark(null); this.hud.goal(null); return; }
    const who = c.follow, at = who ? who.group.position : c.run?.pos ?? c.mesh.position, known = who || c.run || c.deal || this.auditT < 60, gap = who ? 1.1 : c.deal ? 1.5 : c.run ? 0.5 : 0.9;
    this.want = who ? 'coworker' : c.deal ? 'boss' : 'coin';
    p.autoTarget = known ? { pos: this.#routeTo(this.#closeTo(at, gap)), look: who || c.deal ? this.tmp2.copy(at).setY(1.35) : c.mesh.position } : null;
    if (this.grab && !(p.guideT > 0)) this.grab = false;
    if (this.grab && Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < gap + 0.45 && this.#outside() === at.z < 0.7) { this.grab = false; p.guideT = 0; if (c.deal) return void this.react.pranks.use({ id: 'boss' }); p.playHands('grab'); this.#foundCoin(); return; }
    this.hud.goal(who ? '快攔住落跑的珮珮姐討回 100 元！' : c.goal ?? (known ? `叮的一聲，好像在${c.spot.where}` : '跟著「叮」聲和閃光，找出 1 元'), who ? '🏃‍♀️' : '👂', 'alert', known ? () => { this.grab = true; p.guide(75); } : null);
    this.#mark(who ? c.mesh.position : c.run?.mark ?? (known || c.flash > 0 ? c.mesh.position : null)); // 還沒找到：叮的那一下箭頭指一下方向
  }
  // 已經在他旁邊了（同一邊、伸手搆得到）就站著，不要往人身上擠
  #closeTo(at, gap) { const p = this.player.pos; return this.#outside() === at.z < 0.7 && Math.hypot(p.x - at.x, p.z - at.z) < gap ? p : at; }

  // 走路的下一個點：櫃員區和大廳之間要經過 5 號旁邊的員工通道，其他地方繞過家具和紅龍（scene/nav.js）
  #routeTo(dest) { return routeTo(this.branch.colliders, STAFF_PASS, this.player.pos, dest); }

  #tickErrand(dt) {
    if (this.phase !== 'shift') { if (this.errand) this.#clearErrand(); return; }
    if (!this.errand) {
      this.errandCd -= dt;
      if (this.errandCd <= 0 && !this.svc && this.s.served >= 1 && this.minutes < 15 * 60 + 20 && !this.police.busy && this.ok('errand') > 0) this.#startErrand();
      return;
    }
    const er = this.errand;
    if (!this.pace?.quiet) er.t -= dt; // 有大事的時候他先等著
    er.npc?.update(dt, performance.now() / 1000);
    if (er.npc) er.npc.person.lookAt(er.def.police ? null : this.camera.position);
    if (er.t <= 0) {
      // 沒人去處理：事情自己有了結果
      if (er.def.miss) this.ledger.log('errand_missed', er.def.miss);
      this.errandCd = 40 + Math.random() * 30;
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
    // 沒有提示音效也沒有跳字：聽到的就是那個人講的話（警衛用對講機）
    if (def.line[0] === '警衛阿龍') { this.audio.play('walkie_talkie', { at: this.guard.group.position, volume: 0.7 }); this.voice.say({ name: def.line[0], text: def.line[1], person: this.guard }); }
    else this.voice.say({ name: def.line[0], text: def.line[1], at: stand.clone().setY(1.5) });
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

  // viaHit：不是走過去處理，是拿東西丟
  #doErrand(viaHit = false) {
    const er = this.errand; if (!er) return;
    const d = er.def;
    this.errandsDone.add(d.id); this.s.errands++;
    this.errandCd = 55 + Math.random() * 35;
    if (d.police) {
      // 車手：接下來交給警察那邊（你過去關心 → 警衛通報 → 員警攔人；用丟的他就跑了）
      this.errand = null; this.refreshTargets();
      for (const h of er.hits) this.scene.remove(h);
      er.hits = [];
      const done = () => this.#clearErrand(er);
      if (viaHit) this.police.muleFled(er, done); else { this.player.playHands('grab'); this.police.muleReport(er, done); }
      return;
    }
    if (!viaHit) {
      this.voice.say({ name: d.done[0], text: d.done[1], at: er.spot.clone().setY(1.5) });
      this.player.playHands(d.npc ? 'grab' : 'press');
      this.audio.play(d.npc ? 'paper' : 'hit_soft', { at: er.spot.clone().setY(1.1) });
      if (!d.npc) this.audio.play('ticket_print', { at: er.spot.clone().setY(1.1) });
      if (er.npc) { er.npc.person.setAction(d.id === 'line_cutter' ? 'shrug' : 'wave'); er.npc.person.setExpression(d.id === 'line_cutter' ? 'bored' : 'happy'); }
      if (d.kind) { this.witness('kind', er.spot, { radius: 9 }); this.witness('help', er.spot, { radius: 9 }); } // 大廳的人看到你出來幫忙
      if (d.thanks) this.react.thanksLater(() => this.#placeGift()); // 幫過的人會回頭
    }
    const text = viaHit ? d.hitLog ?? d.log : d.log;
    if (d.scam) { this.s.scamsStopped++; this.ledger.log('scam_stopped', text); }
    else this.ledger.log(viaHit ? 'errand_hit' : 'errand', text);
    const old = er;
    this.errand = null;
    this.refreshTargets();
    for (const o of [...old.hits, old.npc?.person.group]) if (o) this.leaving.add(o);
    this.#after(() => { this.#clearErrand(old); for (const o of [...old.hits, old.npc?.person.group]) this.leaving.delete(o); }, 2600);
  }

  #hitErrand(dir) {
    const er = this.errand; if (!er?.npc) return;
    const d = er.def, p = er.npc.person;
    if (!d.canHit) { p.hit?.(dir, 0.4); return this.react.hurtPerson(p, d.line[0], er.spot); }
    p.hit?.(dir, 1);
    if (d.canHit === 'phone') this.voice.say({ group: 'scammer_lost', name: '（手機飛出去前）', at: er.spot.clone().setY(1.5) });
    else if (d.canHit !== 'flee') { p.setAction('stunned'); p.setExpression('dizzy'); this.witness('throw_hit', er.spot, { radius: 9 }); }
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
    if (!pos) { this.ring.visible = false; this.hud.pointer(null); this.markScreen = null; document.getElementById('kCall').classList.remove('next'); return; }
    const key = document.getElementById('kCall'); key.classList.toggle('next', pos === 'kCall');
    if (pos === 'kCall') { // 手機叫號按畫面下面那顆：黃圈和手指指著它
      const r = key.getBoundingClientRect(); this.ring.visible = false;
      this.markScreen = { x: r.left + r.width / 2, y: r.top + r.height / 2, onScreen: r.width > 0 };
      this.hud.pointer(this.markScreen, hand && r.width > 0); return;
    }
    const t = performance.now() / 1000;
    const man = pos.man; // 指著人：他正在發作、已經有「E 說話」、或丟東西的圈已經套在他身上，就不要再圈一次
    this.ring.visible = !man || !man.rage && this.desk.at !== man.person && (this.isTouch || this.hover?.obj !== man.person); hand &&= this.ring.visible;
    this.ring.position.copy(pos);
    const d = this.camera.position.distanceTo(pos);
    this.ring.scale.setScalar(Math.max(0.16, d * 0.12) * (1 + Math.sin(t * 6) * 0.15));
    const v = pos.clone().project(this.camera);
    const behind = v.z > 1;
    let x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
    const m = 40;
    // 上下各留一段給 HUD。矮螢幕（手機橫式）按比例縮，不然中間只剩一條縫、黃圈永遠算「畫面外」
    const top = m + Math.min(120, innerHeight * 0.2), bottom = Math.min(170, innerHeight * 0.3);
    const onScreen = !behind && x > m && x < innerWidth - m && y > top && y < innerHeight - bottom;
    this.markScreen = { x, y, onScreen };
    if (onScreen) { this.hud.pointer({ x, y, onScreen: true }, hand); return; }
    // 畫面外：在邊緣畫箭頭指過去
    let dx = x - innerWidth / 2, dy = y - innerHeight / 2;
    if (behind) { dx = -dx; dy = -dy; }
    const ang = Math.atan2(dy, dx);
    const rx = innerWidth / 2 - 50, ry = innerHeight / 2 - Math.min(150, innerHeight * 0.3);
    const k = Math.min(rx / Math.abs(Math.cos(ang) || 1e-6), ry / Math.abs(Math.sin(ang) || 1e-6));
    this.hud.pointer({ x: innerWidth / 2 + Math.cos(ang) * k, y: innerHeight / 2 + Math.sin(ang) * k, onScreen: false, angle: ang }, false);
  }

  // 截圖／測試用：直接叫號並讓客人瞬間到櫃檯
  debugCall({ safe = true } = {}) {
    this.#callNext();
    const c = this.svc?.customer; if (!c) return;
    if (safe && c.event.protected) { let e; do { e = this.deck.draw({ book: true }); } while (e.protected); c.event = e; this.svc.event = e; this.svc.steps = this.deck.stepsFor(e); this.svc.scamPhone = false; this.hud.task(this.svc); }
    c.path = []; c.pos.copy(this.branch.anchors.custSpot); c.person.group.rotation.y = 0; c.targetYaw = 0;
    c.state = 'at_window'; this.#customerArrived();
  }
  // 測試用：把窗口這位換成有某一種瑕疵的（id 空的就是沒問題），桌上的東西照著重擺
  debugFault(kind, id) {
    const svc = this.svc, F = this.deck.paper; if (!svc) return null;
    svc.fault = id ? F.fault(kind, id) : null; svc.flaw = svc.fault?.kind ?? null; svc.flawState = svc.fault ? 'hidden' : 'none';
    this.#clearItems(); svc.items = {}; this.#papers(svc); this.#placeItems(); return svc;
  }
  debugFantasy() { const c = this.svc?.customer; if (c) this.#onHit({ kind: 'ticket' }, { kind: 'customer', person: c.person, customer: c }, new THREE.Vector3(0, 0, -1)); }
  debugOverdrive() { this.#overdrive(); }
  debugFake() { const svc = this.svc; if (!svc) return; const i = svc.steps.indexOf('count'); if (i < 0) svc.steps.splice(svc.stepIndex, 0, 'count'); else svc.stepIndex = i; svc.fake = 'shown'; this.#spawnFakeBill(); this.hud.task(svc); }
  debugErrand(id) { if (this.errand) this.#clearErrand(); const keep = ERRANDS.filter((e) => e.id !== id).map((e) => e.id); this.errandsDone = new Set(keep); this.#startErrand(); this.errandsDone = new Set(); }
  get errandInfo() { const e = this.errand; return e ? { id: e.def.id, x: e.spot.x, z: e.spot.z } : null; }
  // 測試用：叫一位指定類型的客人到窗口。arch：客人類型；cat：業務類別；fragile：要不要脆弱的人（預設不要）；id：指定哪一位（日常的客人或事件庫的編號）
  debugArch(arch, { cat = null, fragile = arch === 'grandma', who = null, id = null } = {}) {
    if (this.svc) this.#endService({});
    let e = null;
    const recast = arch === 'delivery' && !fragile; // 不脆弱的 delivery ＝ 外送員（由學生類事件改扮）；脆弱的 ＝ 事件庫裡原本的移工
    const want = recast ? 'student' : arch;
    // 直接從事件庫挑，不經過 deck.draw（那會把「用過的原型」記下來，連續呼叫幾次就抽乾）
    const pool = id ? [...this.deck.people, ...this.deck.events].filter((x) => x.id === id) : this.deck.events.filter((x) => (!cat || x.cat === cat) && (!want || x.arch === want) && (!who || x.who === who)
      && (fragile === !!(x.protected || x.arch === 'grandma' || /眼眶|快哭/.test(x.emo ?? ''))) && (cat || fragile || x.cat !== '關懷提問與阻詐'));
    if (pool.length) { const x = pool[Math.floor(Math.random() * pool.length)]; e = recast ? recastDelivery(x, true) : x; }
    if (!e) return null;
    e = this.deck.book?.regular(e, this.deck.met) ?? e;
    const c = this.crowd.arrive(e); c.path = []; c.onArrive = null; c.state = 'waiting';
    const keep = c.number; c.number = -1;
    this.tutorialPicked = true; this.react.presses = [];
    this.#callNext();
    c.number = keep; this.crowd.calledNumber = keep; this.#leds(); if (this.svc?.who) this.ledger.names[whoIs(c)] = this.svc.who.name;
    if (this.svc?.customer !== c) return null;
    this.svc.fault = this.svc.flaw = this.svc.docs = null; this.svc.flawState = 'none'; // 測試叫來的先當沒問題，要有問題用 debugFault
    c.path = []; c.pos.copy(this.branch.anchors.custSpot); c.person.group.rotation.y = 0; c.targetYaw = 0;
    c.state = 'at_window'; this.#customerArrived();
    return c;
  }
  // 測試用：對某個人丟一樣東西（target 不給就是窗口那位）。kind：ticket、stamp、bento、coinbag…；'face' = 把章蓋在額頭
  debugHit(kind = 'ticket', c = this.svc?.customer) {
    if (!c) return;
    if (kind === 'face') return this.react.hitCustomer(c, { atWindow: this.svc?.customer === c, kind: 'reject_stamp', stampFace: true });
    const mesh = kind === 'stamp' ? makeStampProp() : makeTicket();
    const from = c.person.getHeadPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.1, 0.5));
    const proj = this.projectiles.throw(mesh, from, new THREE.Vector3(0, 0, -1), { kind, speed: 0.5 });
    proj.hit = true;
    this.#onHit(proj, { kind: 'customer', person: c.person, customer: c }, new THREE.Vector3(0, 0, -1));
  }
  debugGate() { this.#gate(); } // 測試用：玩家按鐵捲門開關
  debugAudit() { this.minutes = CLOSE; this.#closeShop(); this.#startAudit(); }
  // 測試用：真的從你手上朝某個人丟一樣東西（會飛、會被接住、會彈開）。kind 同 debugHit
  debugThrow(kind = 'ticket', c = this.svc?.customer) {
    if (!c) return null;
    const h = c.person.getHeadPosition(new THREE.Vector3()), P = this.player, dx = h.x - P.pos.x, dz = h.z - P.pos.z;
    P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(h.y - this.camera.position.y, Math.hypot(dx, dz));
    this.player.turnT = 0; // 算你自己瞄的
    this.held = kind === 'ticket' ? null : { kind, mesh: new THREE.Group() };
    const n = this.projectiles.list.length;
    this.#throw();
    return this.projectiles.list[n] ?? null;
  }

  // 給 main 用：丟東西目標清單
  refreshTargets() {
    const t = this.crowd.list.filter((c) => !c.flattened && c.state !== 'outside').map((c) => ({ person: c.person, kind: 'customer', customer: c }));
    t.push({ person: this.coworker, kind: 'coworker' });
    if (!this.bossAway) t.push({ person: this.boss, kind: 'boss' });
    t.push({ person: this.guard, kind: 'guard' });
    if (this.trainee) t.push({ person: this.trainee.person, kind: 'trainee' });
    if (this.errand?.npc) t.push({ person: this.errand.npc.person, kind: 'errand' });
    for (const o of this.police?.officers ?? []) t.push({ person: o, kind: 'police' });
    this.projectiles.targets = t;
    // 客人走路要繞開的人：行員之外，在場的員警、荒唐事件的人也算
    this.crowd.extras = [this.guard, this.boss, this.coworker, ...(this.police?.officers ?? []), ...(this.absurd?.actors ?? [])].map((p) => ({ pos: p.group.position, person: p }));
  }
}
