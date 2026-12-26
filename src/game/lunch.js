// 午餐照真的來：營業廳櫃檯不能吃東西。便當是保全大哥中午幫大家訂的，你沒輪到吃，
// 到兩點還放在後面茶水間。要吃：擺「暫停受理」牌 → 走到後面 → 微波 → 吃 → 回來。
// 離開太久便當又冷了，要再微波一次。擺了牌子客人照樣把繳費單塞過來。
// 抽屜裡有兩片蘇打餅、一包果凍、一罐胃藥。沒吃東西肚子會叫。
// 這裡不顯示任何數值；做過什麼都記到 ledger，後果由別人（珮珮姐、襄理、軋帳）接。
import * as THREE from 'three';
import { whoIs } from './who.js';
import { makeLunchBento, makeMicrowave, makeCrackers, makeStomachMeds, makeBentoBox } from './props.js';
import { fmtClock } from './ledger.js';
import { bizOf } from './events.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
const HOT = /聲音越來越大|理直氣壯|一臉不耐煩/;
const SOFT = /眼眶紅紅的|快哭出來|^(開心|客氣)$/; // 心情好、客氣的人也會叫你先去吃
const BITES = 5, HEAT_SEC = 6.5, HOT_SEC = 55;

const kindOf = (c) => (c.event?.arch === 'grandma' || c.event?.protected || SOFT.test(c.event?.emo ?? '') ? 'kind' : HOT.test(c.event?.emo ?? '') ? 'hot' : 'mild');

// 客人看到的反應，依人不同（只有台詞和動作，不解釋）
const L = {
  signMid: { hot: ['我還沒辦完欸，你擺牌子？', '欸欸欸，我的還沒好，你要去哪？'], mild: ['蛤？那我呢？', '啊……我這個還沒辦完餒。'], kind: ['沒關係，你先去吃，我等你。', '還沒吃飯喔？快去快去。'] },
  intrude: {
    hot: ['難道我還要等你吃完才能辦完嗎？', '櫃臺憑什麼現在去吃飯？', '我今天請假特地來，一定要辦成。', '只是繳個費很快啦，牌子拿開。'],
    mild: ['我放這裡喔，繳費而已，很快啦。', '不好意思，我這張很急，幫我收一下就好。', '我單子放這邊，你有空再用。'],
    kind: ['我不急，你先吃完。', '還沒吃喔？慢慢吃，我坐旁邊等。'],
  },
  nag: { hot: ['櫃檯有人嗎？！', '喂？有沒有人啊？', '你們銀行都沒人在上班喔？'], mild: ['櫃檯有人嗎？', '請問……有人嗎？'] },
  served: { hot: ['早這樣不就好了。', '就說很快吧。'], mild: ['謝謝喔，不好意思打擾你吃飯。', '謝謝，這樣就好了。'] },
  giveUp: { hot: ['什麼爛服務，我要寫意見表！', '算了！我去別家繳！'], mild: ['那我等一下好了……', '好吧，我去旁邊等。'] },
  rice: { hot: ['你嘴角有飯粒。……我在趕時間。', '剛吃飽喔？嘴巴擦一下。'], mild: ['你嘴巴旁邊有飯粒喔。', '便當好吃嗎？哈。'], kind: ['我不急，你先把飯吞下去。', '慢慢吃，不要噎到。'] },
  growl: { hot: ['……你肚子在叫。可以快一點嗎。', '肚子叫那麼大聲，我也還沒吃啊。'], mild: ['你還沒吃飯喔？', '哈，肚子叫了。'], kind: ['還沒吃喔？這樣不行啦，胃會壞掉。', '我包包有餅乾，要不要？'] },
  cracker: { hot: ['我在辦事，你在吃餅乾？', '你們櫃檯可以吃東西喔？'], mild: ['還沒吃飯喔？', '……那個好吃嗎？'], kind: ['餓了齁？慢慢吃。', '多吃一點，看你瘦的。'] },
  tea: { hot: ['櫃檯可以喝飲料喔？', '我在等，你在喝珍奶？'], mild: ['那是哪一家的？', '看起來好好喝。'], kind: ['喝慢一點。'] },
  grease: ['這張怎麼油油的？', '傳票上那個是……滷汁？'],
  mouth: ['（嚼嚼）唔……您好，請問今天辦什麼？', '（含著飯）不好意思，馬上好。'],
};

const empty = (g) => { for (const o of [...g.children]) { g.remove(o); o.traverse((m) => m.geometry?.dispose()); } }; // 換一個新的：舊的形狀還給顯示卡

export class Lunch {
  constructor(shift, kit) {
    this.s = shift;
    this.k = kit; // { pick }：把東西拿到手上
    const P = shift.branch.anchors.pantry;
    this.P = P;
    empty(P.microwave); // 重新開一班時場景是共用的
    this.mw = makeMicrowave();
    P.microwave.add(this.mw);
    // 熱氣：三顆半透明小球往上飄
    P.steam?.forEach((m) => m.parent?.remove(m));
    this.steam = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
      m.visible = false; P.bento.parent.add(m); this.steam.push(m);
    }
    P.steam = this.steam;
    this.reset();
  }

  reset() {
    const a = this.s.branch.anchors;
    this.sign = { up: false, t: 0 };
    a.pauseSign.position.copy(a.pauseHome.pos); a.pauseSign.rotation.y = a.pauseHome.ry;
    this.bites = 0; this.temp = 'cold'; this.where = 'table'; this.heat = 0; this.hotT = 0; this.readyT = 0;
    this.microwaves = 0; this.opened = false; this.done = false; this.boxTaken = false; this.biteCd = 0; this.forgot = false;
    this.hum?.stop?.(0.2); this.hum = null;
    this.#glow(false);
    this.hungry = true; this.growlT = rnd(34, 46); this.growls = 0;
    this.crackers = 2; this.jelly = 1; this.meds = 1; this.drawerCd = 0; this.drawerOpens = 0;
    this.sips = 5; if (a.teaCup) a.teaCup.visible = false;
    this.greasy = 0; this.rice = 0; this.mouth = 0; this.stained = false;
    this.#clearIntruder(); this.intrudeCd = 9;
    this.lastSvc = null; this.lastStep = 0; this.heading = 0; this.wasNear = false; this.handT = 0;
    this.#rebuild();
  }

  full() { this.hungry = false; } // 吃過東西了：這一班肚子不再叫（便當吃兩口、客人給的飯糰芭樂、珮珮姐的蝦餅）

  // ---------- 位置 ----------
  get nearPantry() { const p = this.s.player.pos, q = this.P.spot; return Math.hypot(p.x - q.x, p.z - q.z) < 1.5 && p.z > 2.3; }
  get inPantry() { return this.nearPantry && (this.opened || this.where === 'microwave'); }
  get atDesk() { const p = this.s.player.pos, q = this.s.branch.anchors.playerSpot; return Math.hypot(p.x - q.x, p.z - q.z) < 1.3; }
  // 你在弄便當，襄理站到你面前：他自己讓開一步，還是在旁邊看著你
  #makeRoom() {
    const s = this.s, b = s.boss, W = s.bossWalker, g = b.group.position, P = s.player.pos;
    if (!this.nearPantry || this.done || s.bossAway || W.moving || W.path.length || !/^(patrol_wait|ladder|summoned)$/.test(s.bossState) || Math.hypot(g.x - P.x, g.z - P.z) > 1.35) return;
    W.go([new THREE.Vector3(-1.15, 0, 2.35)], () => { W.yaw = Math.atan2(P.x - g.x, P.z - g.z); b.lookAt(s.camera.position); }, 'arms_crossed');
  }
  #bossNear() { const s = this.s; return (s.bossState ?? 'office') !== 'office' && s.boss.group.position.distanceTo(s.player.pos) < 4.5; }
  #cust() { const svc = this.s.svc; return svc?.arrived ? svc.customer : null; }
  #custSay(table, { delay = 1.2, chance = 1, c = this.#cust() } = {}) {
    if (!c || Math.random() > chance) return;
    const arr = Array.isArray(table) ? table : table[kindOf(c)] ?? table.mild;
    if (arr?.length) this.s.talk.say(c, pickOne(arr), { delay, ttl: 6 });
  }

  #rebuild() {
    const g = this.P.bento;
    empty(g);
    g.visible = this.where === 'table' && !this.boxTaken;
    g.add(this.opened ? makeLunchBento({ open: true, bites: this.bites >= 3 ? 2 : this.bites >= 1 ? 1 : 0 }) : makeLunchBento({ open: false }));
  }

  #glow(on) {
    const w = this.mw?.userData.window;
    if (w?.material?.emissive) { w.material.emissive.setHex(on ? 0xffa030 : 0x000000); w.material.emissiveIntensity = on ? 1.1 : 0; }
  }

  label(id) {
    switch (id) {
      case 'pause_sign': return this.sign.up ? '收起「暫停受理」牌' : '擺出「暫停受理」牌';
      case 'microwave': return this.where === 'microwave' ? (this.heat > 0 ? '微波中……' : '把便當拿出來') : this.done || this.boxTaken ? '微波爐' : '微波便當';
      case 'lunch_bento': return this.done ? '拿走空便當盒' : this.temp === 'cold' ? (this.microwaves ? '便當（又冷了）' : '便當（冰的）') : '吃一口';
      case 'snack_drawer': return this.crackers > 0 ? '自己的抽屜（蘇打餅）' : this.jelly > 0 ? '自己的抽屜（果凍）' : this.meds > 0 ? '自己的抽屜（胃藥）' : '自己的抽屜（空的）';
      case 'tea_cup': return '喝一口珍奶';
      case 'lunch_bill': return '收下繳費單';
    }
    return null;
  }

  // ---------- 暫停受理牌 ----------
  togglePause() {
    const s = this.s, a = s.branch.anchors, sg = this.sign;
    if (s.phase !== 'shift') return;
    sg.up = !sg.up; sg.t = 0;
    const to = sg.up ? a.pauseOut : a.pauseHome;
    a.pauseSign.position.copy(to.pos); a.pauseSign.rotation.y = to.ry;
    s.player.playHands('grab');
    s.audio.play('paper');
    s.ledger.log('pause_sign', sg.up ? '擺出「暫停受理」牌' : '', { up: sg.up });
    s.onStaticChange?.();
    if (sg.up) {
      this.intrudeCd = rnd(12, 17);
      if (this.#cust()) this.#custSay(L.signMid, { delay: 0.6 });
    } else this.heading = 0;
  }

  // 「暫停受理」快捷鍵：在座位＝擺／收牌子；人在茶水間＝做午餐的下一步
  pauseKey() {
    if (this.nearPantry && !this.done && !this.boxTaken) return this.step();
    this.togglePause();
  }

  // 午餐的下一步（一顆鍵走完：擺牌 → 走過去 → 微波 → 拿出來 → 吃）
  step() {
    const s = this.s;
    if (s.phase !== 'shift') return;
    if (this.done || this.boxTaken) { if (this.sign.up && this.atDesk) return this.togglePause(); return; }
    if (this.nearPantry) return this.where === 'microwave' || this.temp === 'cold' ? this.useMicrowave() : this.useBento();
    if (!this.sign.up) this.togglePause();
    if (s.svc) return; // 窗口還有客人：先辦完這位，便利貼才會叫你去吃（goal），不把你帶離櫃檯
    this.heading = 14; s.player.guide(12);
  }

  // ---------- 微波爐 ----------
  useMicrowave() {
    const s = this.s, at = this.P.microwave.position;
    if (this.where === 'microwave') {
      if (this.heat > 0) { s.hud.toast('還在轉……'); return; }
      // 拿出來
      this.where = 'table'; this.readyT = 0;
      s.player.playHands('grab'); s.audio.play('drawer_open', { at });
      if (this.temp === 'hot') this.hotT = HOT_SEC;
      this.#rebuild();
      if (this.temp === 'cold') s.hud.toast('放太久，又冷了');
      if (s.isTouch) s.player.guide(2);
      return;
    }
    if (this.done || this.boxTaken) { s.hud.toast('微波爐是空的'); return; }
    if (this.temp === 'hot') { s.hud.toast('還是熱的'); return; }
    this.where = 'microwave'; this.heat = HEAT_SEC; this.microwaves++;
    this.#rebuild(); this.#glow(true);
    s.player.playHands('press');
    s.audio.play('number_beep', { at, volume: 0.6 });
    this.hum = s.audio.loop?.('microwave_hum', { at, volume: 0.8 });
    s.ledger.log('microwave', this.microwaves === 1 ? '把中午的便當拿去微波' : `便當又冷了，微波第 ${this.microwaves} 次`, { n: this.microwaves });
  }

  // ---------- 便當 ----------
  useBento() {
    const s = this.s;
    if (this.where === 'microwave') return this.useMicrowave();
    if (this.done) {
      // 吃完的空盒可以拿走（要丟哪裡是你的事）
      if (this.boxTaken || s.held) return;
      this.boxTaken = true; this.#rebuild();
      this.k.pick?.('bento', makeBentoBox({ empty: true }), '便當空盒');
      return;
    }
    if (this.temp === 'cold') { s.hud.toast(this.microwaves ? '又冷了……要再微波一次' : '便當是冰的，先拿去微波'); return; }
    if (this.biteCd > 0) return;
    this.biteCd = 1.3;
    this.bites++; this.opened = true;
    this.#rebuild();
    s.player.playHands('grab', 0.45);
    s.audio.play('chew');
    this.greasy = 80; this.rice = 70; this.mouth = 7;
    if (this.bites >= 2) this.full();
    s.witness('eat', s.player.pos, { radius: 9 });
    s.ledger.log('bento_bite', this.bites === 1 ? `${fmtClock(s.minutes)} 才吃到中午的便當` : '', { n: this.bites });
    if (this.bites >= BITES) {
      this.done = true; this.hotT = 0; this.temp = 'cold';
      s.ledger.log('bento_done', `便當吃完了（微波了 ${this.microwaves} 次），三色豆沒動`, { microwaves: this.microwaves });
    }
  }

  // ---------- 抽屜：蘇打餅、果凍、胃藥 ----------
  useDrawer() {
    const s = this.s;
    if (this.drawerCd > 0 || (s.phase !== 'shift' && s.phase !== 'closing')) return;
    this.drawerCd = 1.3; this.drawerOpens++;
    s.player.playHands('grab');
    s.audio.play('drawer_open'); s.audio.play('paper', { volume: 0.5 });
    const show = (mesh) => { if (s.held) return; mesh.scale.setScalar(0.9); mesh.rotation.set(0.4, 0.3, 0); s.player.setHeld(mesh); this.handT = 1.4; };
    if (this.crackers > 0) {
      this.crackers--;
      show(makeCrackers());
      s.audio.play('cracker_crunch');
      s.hud.toast(this.crackers ? '低頭塞了一片蘇打餅，還剩一片' : '最後一片蘇打餅，吃掉了', '', 2400); this.growlT += 35; this.mouth = 3;
      s.witness('eat', s.player.pos, { radius: 5 });
      s.ledger.log('cracker', this.crackers === 1 ? '在櫃檯偷塞一片蘇打餅' : '又塞了一片蘇打餅', { n: 2 - this.crackers });
      if (this.#bossNear()) {
        s.boss.setExpression('angry');
        s.talk.say('boss', pickOne(['櫃檯不能吃東西，規定你是不是沒在看？', '營業廳吃餅乾？客人都在看。']), { urgent: true });
        s.ledger.log('caught_eating', '在櫃檯吃餅乾被襄理看到', { boss: 2 });
      } else if (this.#cust()) this.#custSay(L.cracker, { delay: 0.9, chance: 0.8 });
      else if (this.crackers > 0) s.peipei?.askShare();
      return;
    }
    if (this.jelly > 0) {
      this.jelly--; this.growlT += 25;
      s.ledger.log('jelly', '吸了一包能量果凍當午餐');
      s.hud.toast('能量果凍，吸完了');
      if (this.#cust()) this.#custSay(L.cracker, { delay: 0.9, chance: 0.5 });
      return;
    }
    if (this.meds > 0) {
      this.meds--;
      show(makeStomachMeds());
      s.ledger.log('meds', '抽屜只剩胃藥，吞了一顆');
      s.hud.toast('只剩胃藥了');
      return;
    }
    s.hud.toast('抽屜空了');
  }

  // 分一片給珮珮姐
  giveCracker() { if (this.crackers <= 0) return false; this.crackers--; return true; }

  // ---------- 珍奶 ----------
  sip() {
    const s = this.s, cup = s.branch.anchors.teaCup;
    if (!cup?.visible || this.sips <= 0) return;
    this.sips--;
    s.player.playHands('grab');
    s.audio.play(this.sips === 4 ? 'cup_seal_pop' : 'drink');
    s.witness('eat', s.player.pos, { radius: 5 });
    s.ledger.log('tea_sip', this.sips === 4 ? '在櫃檯喝團購的珍奶' : '');
    this.growlT += 20;
    if (this.#cust()) this.#custSay(L.tea, { delay: 0.8, chance: 0.6 });
    if (this.sips <= 0) cup.visible = false;
  }

  // ---------- 擺了牌子還是硬要辦的人 ----------
  #spawnIntruder() {
    const s = this.s, a = s.branch.anchors;
    const c = s.crowd.list.filter((o) => o.state === 'waiting' && o !== s.rusher && !o.standing).sort((x, y) => x.number - y.number)[0];
    if (!c) { this.intrudeCd = 8; return; }
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.standing = true; c.state = 'intrude'; // 走過來這段不讓別的系統把他叫走
    const kind = kindOf(c);
    const it = { c, kind, t: 0, stage: 0, bill: null, hit: null };
    this.intruder = it;
    s.hud.toast(`你沒有叫號，是 ${whoIs(c)} 自己走過來的`);
    c.goTo(s.crowd.pathToWindow(c.pos, a.custSpot), () => {
      if (this.intruder !== it) return;
      c.state = 'waiting'; // 站在窗口前：你按叫號，叫到的就是他
      c.face(0); it.stage = 1; it.t = 0;
      c.person.lookAt(s.camera.position);
      s.talk.say(c, kind === 'hot' && !this.intruded ? L.intrude.hot[3] : pickOne(L.intrude[kind]), { urgent: !s.voice.busy, ttl: 5 }); this.intruded = true; // 第一個先講到牌子：他看到了，還是要辦
      if (kind === 'kind') {
        // 體貼的人：講完就退到旁邊等
        s.ledger.log('pause_wait', `${whoIs(c)} 看到牌子，說不急、要你先吃`);
        it.stage = 9; it.t = 0;
        return;
      }
      c.person.setAction('idle');
      if (kind === 'hot') { c.person.setAction('slam_counter'); c.person.setExpression('angry'); s.audio.play('slap', { at: c.person.getHeadPosition(new THREE.Vector3()) }); }
      // 繳費單塞過牌子
      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.004, 0.09), new THREE.MeshStandardMaterial({ color: 0xfdf6e3, roughness: 0.8 }));
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.0045, 0.02), new THREE.MeshStandardMaterial({ color: 0x2f7d5b, roughness: 0.8 })); strip.position.z = -0.03; bill.add(strip);
      bill.position.set(a.pauseOut.pos.x - 0.05, a.docSpot.y + 0.003, a.pauseOut.pos.z + 0.17); /* 從位子上看，再右邊一點就被退件章擋住 */ bill.rotation.y = rnd(-0.4, 0.4);
      bill.userData.interact = { id: 'lunch_bill', label: '收下繳費單' };
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.3), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      hit.position.copy(bill.position).setY(bill.position.y + 0.08); hit.userData.interact = bill.userData.interact;
      s.scene.add(bill, hit); s.dynamic.push(bill, hit);
      it.bill = bill; it.hit = hit;
      s.audio.play('paper', { at: bill.position });
      s.ledger.log('pause_intrude', `牌子擺著，${whoIs(c)} 還是把繳費單塞過來`, { who: whoIs(c) });
    });
  }

  #clearIntruder() {
    const it = this.intruder, s = this.s;
    this.intruder = null;
    if (!it) return;
    for (const m of [it.bill, it.hit]) if (m) { s.scene.remove(m); s.dynamic = s.dynamic.filter((x) => x !== m); }
    it.c.person.lookAt(null);
  }

  // 你還是幫他收了
  // TODO（待真櫃員校對）：擺「暫停受理」時代收繳費單的實際作法，這裡簡化成收件、蓋章、還收據
  useIntruder() {
    const it = this.intruder, s = this.s;
    if (!it || it.stage !== 1 || it.kind === 'kind') return;
    it.stage = 5; it.t = 0;
    s.player.playHands('grab');
    s.audio.play('paper');
    if (this.mouth > 0) s.talk.say('you', pickOne(L.mouth), { urgent: true });
    if (it.hit) { s.scene.remove(it.hit); s.dynamic = s.dynamic.filter((x) => x !== it.hit); it.hit = null; }
    this.#stain(it.c);
  }

  // 手上有油：傳票沾到滷汁，軋帳時會被看到
  #stain(c) {
    const s = this.s;
    if (this.greasy <= 0) return;
    s.ledger.log('grease_slip', `${whoIs(c)} 的傳票沾到滷汁`, { who: whoIs(c) });
    if (!this.stained) { this.stained = true; s.ledger.atAudit(() => '有一張傳票沾到滷汁'); }
    if (Math.random() < 0.6) s.talk.say(c, pickOne(L.grease), { delay: 1.4, ttl: 5 });
    const f = s.svc?.items?.form ?? this.intruder?.bill;
    if (f) {
      const blot = new THREE.Mesh(new THREE.CircleGeometry(0.014, 10), new THREE.MeshBasicMaterial({ color: 0x7a4a1c, transparent: true, opacity: 0.75 }));
      blot.rotation.x = -Math.PI / 2; blot.position.set(f.position.x - 0.05 + Math.random() * 0.06, f.position.y + 0.006, f.position.z - 0.02 + Math.random() * 0.04);
      s.scene.add(blot); s.dynamic.push(blot);
    }
  }

  #tickIntruder(dt) {
    const s = this.s, it = this.intruder;
    if (!it) {
      if (!this.sign.up || s.svc || s.phase !== 'shift') return;
      this.intrudeCd -= dt;
      if (this.intrudeCd <= 0) { this.intrudeCd = rnd(24, 34); this.#spawnIntruder(); }
      return;
    }
    const c = it.c;
    // 你按了叫號把他叫成正式客人、或他不見了
    if (s.svc?.customer === c || !s.crowd.list.includes(c) || c.state !== (it.stage === 0 ? 'intrude' : 'waiting')) { c.standing = false; this.#clearIntruder(); return; }
    const stepAside = () => { c.state = 'waiting'; c.goTo([new THREE.Vector3(0.95, 0, -1.9)], () => { c.face(0); c.person.setAction('arms_crossed'); }); };
    if (it.stage === 0) { if (s.svc) { stepAside(); this.#clearIntruder(); } return; } // 還在走過來（你叫了別人，他就站旁邊等）
    it.t += dt;
    if (it.stage === 9) { if (it.t > 2.6) { stepAside(); this.#clearIntruder(); } return; }
    if (it.stage === 5) {
      // 收件：蓋章、還給他
      if (it.t > 0.9 && !it.stamped) { it.stamped = true; s.audio.play('stamp'); s.player.playHands('stamp', 0.4); }
      if (it.t > 1.8) {
        s.talk.say(c, pickOne(L.served[it.kind]), { ttl: 5 });
        c.person.setExpression(it.kind === 'hot' ? 'smug' : 'happy');
        s.ledger.log('pause_served', `牌子擺著，還是幫 ${whoIs(c)} 收了繳費單`, { who: whoIs(c) });
        c.standing = false;
        this.#clearIntruder();
        s.crowd.leave(c);
      }
      return;
    }
    // 牌子收起來了：他就是下一位，站旁邊等你叫
    if (!this.sign.up) { c.person.setAction('arms_crossed'); this.#clearIntruder(); return; }
    const away = !this.atDesk;
    if (!it.nagged && it.t > (away ? 6 : 9)) {
      it.nagged = true;
      s.talk.say(c, pickOne((away ? L.nag : L.intrude)[it.kind]), { ttl: 5 });
      c.person.setAction('idle'); c.person.setAction(it.kind === 'hot' ? 'slam_counter' : 'tap_counter');
    }
    if (it.t > (away ? 26 : 21)) {
      s.talk.say(c, pickOne(L.giveUp[it.kind].filter((x) => !/繳/.test(x) || /繳/.test(bizOf(c.event)))), { ttl: 5 }); // 不是來繳費的不會說「去別家繳」
      if (it.kind === 'hot') {
        const pp = s.peipei;
        if (pp?.present && !pp.busy && pp.mood === 'warm') {
          // 珮珮姐接過去
          s.ledger.log('peipei_takeover', `你在吃飯，珮珮姐幫你收了 ${whoIs(c)} 的繳費單`);
          this.#clearIntruder(); c.standing = false;
          pp.say('takeover', {}, { urgent: true }); pp.remember('took_over', -8, 30);
          pp.receive(c, { takeover: true });
        } else {
          s.ledger.complaint('擺了暫停受理就沒人理', { who: whoIs(c), via: '意見表' });
          c.person.setExpression('furious'); c.standing = false;
          this.#clearIntruder();
          s.crowd.leave(c, { angry: true });
        }
      } else {
        s.ledger.log('pause_ignored', `${whoIs(c)} 的繳費單沒人收，退到旁邊等`);
        stepAside(); this.#clearIntruder();
      }
    }
  }

  // ---------- 現在要做什麼（只有牌子擺著、或你按了午餐鍵才會指路）----------
  goal(svc) {
    const s = this.s, a = s.branch.anchors, P = this.P;
    if (s.phase !== 'shift') return null;
    const wp = (o) => o.getWorldPosition(new THREE.Vector3());
    const left = !this.done && !this.boxTaken;
    const it = this.intruder;
    if (!svc && this.atDesk && it?.stage === 1 && it.bill) {
      const m = it.bill.position.clone();
      return { goal: '牌子擺著，他還是把單子塞過來', icon: '🧾', kind: 'alert', mark: m, tgt: { pos: a.playerSpot, look: m } };
    }
    if (!(this.heading > 0 || (this.sign.up && !svc) || (this.nearPantry && left))) return null;
    if (!left) {
      if (!this.sign.up) return null;
      const m = wp(a.pauseSign);
      return { goal: '吃完了，把牌子收起來', icon: '🪧', kind: 'wait', mark: m, tgt: { pos: a.playerSpot, look: m } };
    }
    const bento = wp(P.bento).add(new THREE.Vector3(0, 0.05, 0)), mwp = wp(P.microwave).add(new THREE.Vector3(0, 0.15, -0.1));
    if (!this.nearPantry) return { goal: '便當在後面茶水間', icon: '🍱', kind: 'wait', mark: bento, tgt: { pos: P.spot, look: bento } };
    if (this.where === 'microwave') {
      if (this.heat > 0) return { goal: '微波中……', icon: '⏲️', kind: 'wait', mark: null, tgt: { pos: P.spot, look: mwp } };
      return { goal: '叮！把便當拿出來', icon: '🍱', kind: '', mark: mwp, tgt: { pos: P.spot, look: mwp } };
    }
    if (this.temp === 'cold') return { goal: this.microwaves ? '又冷了，再微波一次' : '便當是冰的，先微波', icon: '🧊', kind: '', mark: mwp, tgt: { pos: P.spot, look: mwp } };
    return { goal: '趁熱吃', icon: '🍱', kind: '', mark: bento, tgt: { pos: P.spot, look: bento } };
  }

  // ---------- 每幀 ----------
  tick(dt) {
    const s = this.s;
    if (s.phase !== 'shift' && s.phase !== 'closing') { if (this.hum) { this.hum.stop?.(0.2); this.hum = null; this.#glow(false); } return; }
    if (this.biteCd > 0) this.biteCd -= dt;
    if (this.drawerCd > 0) this.drawerCd -= dt;
    if (this.greasy > 0) this.greasy -= dt;
    if (this.rice > 0) this.rice -= dt;
    if (this.mouth > 0) this.mouth -= dt;
    if (this.heading > 0) { this.heading -= dt; if (this.nearPantry) this.heading = 0; }
    this.#makeRoom();
    if (this.handT > 0) { this.handT -= dt; if (this.handT <= 0 && !s.held) s.player.setHeld(null); }
    if (s.phase === 'closing' && this.sign.up) { this.sign.up = false; const a = s.branch.anchors; a.pauseSign.position.copy(a.pauseHome.pos); a.pauseSign.rotation.y = a.pauseHome.ry; }

    // 微波
    if (this.where === 'microwave') {
      if (this.heat > 0) {
        this.heat -= dt;
        if (this.heat <= 0) {
          this.temp = 'hot'; this.readyT = 0;
          this.hum?.stop?.(0.1); this.hum = null; this.#glow(false);
          s.audio.play('microwave_ding', { at: this.P.microwave.position });
          if (s.isTouch && this.nearPantry) s.player.guide(2);
        }
      } else {
        this.readyT += dt;
        if (this.temp === 'hot' && this.readyT > 45) {
          this.temp = 'cold';
          if (!this.forgot && s.peipei?.present) { this.forgot = true; s.talk.say('peipei', '微波爐裡面誰的便當啦？放多久了。', { ttl: 6 }); }
        }
      }
    } else if (this.temp === 'hot' && !this.done) {
      this.hotT -= dt;
      if (this.hotT <= 0) { this.temp = 'cold'; s.ledger.log('bento_cold', '便當放到又冷了', { n: this.microwaves }); }
    }
    // 熱氣
    const hot = this.temp === 'hot' && this.where === 'table' && !this.done;
    const base = this.P.bento.position, tt = performance.now() / 1000;
    this.steam.forEach((m, i) => {
      m.visible = hot;
      if (!hot) return;
      const k = (tt * 0.5 + i / 3) % 1;
      m.position.set(base.x + Math.sin(tt * 1.3 + i * 2) * 0.03, base.y + 0.06 + k * 0.2, base.z + Math.cos(tt + i) * 0.02);
      m.material.opacity = 0.32 * (1 - k); m.scale.setScalar(0.8 + k * 1.4);
    });
    // 手機：走到茶水間時自動把視線轉到該點的東西
    const near = this.nearPantry;
    if (near !== this.wasNear) { this.wasNear = near; if (near && s.isTouch && this.sign.up) s.player.guide(2.5); }

    // 肚子叫
    if (this.hungry && s.phase === 'shift' && !s.react.rage?.hot && !s.sceneplay?.on && !s.police.chasing) { // 對手戲、追捕時不叫：客人接的話會排到戲後面才冒出來
      this.growlT -= dt;
      if (this.growlT <= 0) {
        this.growlT = rnd(48, 70); this.growls++;
        s.audio.play('stomach_growl');
        if (!s.voice.busy && !s.sceneplay?.on) s.hud.subtitle('', '（肚子：咕嚕嚕嚕……）', 1.4);
        s.ledger.log('growl', this.growls === 1 ? '肚子叫了：中午的便當到現在還沒吃' : '', { n: this.growls });
        if (this.#cust() && s.svc.verdict?.id !== 'scam') this.#custSay(L.growl, { delay: 1.0, chance: 0.85 }); // 正在被騙、等派出所的人：這時候不會突然關心你吃飽沒
      }
    }

    // 新客人到窗口：嘴裡還有飯、嘴角有飯粒
    const svc = s.svc;
    if (svc?.arrived && svc !== this.lastSvc) {
      this.lastSvc = svc; this.lastStep = svc.stepIndex;
      if (this.mouth > 0) s.talk.say('you', pickOne(L.mouth), { delay: 2.4, ttl: 6 });
      if (this.rice > 0) { this.rice = 0; this.#custSay(L.rice, { delay: 4.2 }); s.ledger.log('rice_face', `${whoIs(svc.customer)} 看到你嘴角有飯粒`); }
    } else if (!svc) this.lastSvc = null;
    // 辦事時手上有油
    if (svc?.arrived && svc.stepIndex !== this.lastStep) {
      const did = svc.steps[this.lastStep]; this.lastStep = svc.stepIndex;
      if (this.greasy > 0 && ['stamp', 'id', 'passbook', 'count'].includes(did) && !svc.greased) { svc.greased = true; this.#stain(svc.customer); }
    }

    this.#tickIntruder(dt);
  }
}
