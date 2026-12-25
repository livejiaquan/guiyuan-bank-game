// 防身用品檢查：四種武器拿、用、收；弱勢打不死；窗口客人倒下後能叫下一位；警衛收得完多具；
// 員警到場有人／沒人兩種結果；襄理請假玩到 15:30；全程沒有 JS 錯誤；最後量用武器亂玩能撐多久。
// node tools/weapons-test.mjs [baseUrl=http://localhost:5173/]    ONLY=basics,fragile,who,catch,cart,police,door,chill,pace   RUNS=3（不收屍量幾局）　TIDY=1（會收屍量幾局）　KIND=dirty,tidy,rude,chill（pace 只跑哪幾種）
import { chromium } from 'playwright-core';
import { bridge } from './play-kit.mjs';

const base = process.argv[2] ?? 'http://localhost:5173/';
const only = process.env.ONLY?.split(',');
const RUNS = +(process.env.RUNS ?? 3), TIDY = +(process.env.TIDY ?? 1);
const t0 = Date.now();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const fails = [], errors = [], notes = [];
const check = (name, ok, detail = '') => { console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? '　' + detail : ''}`); if (!ok) fails.push(name + (detail ? '：' + detail : '')); };

// 每一頁開場先放進去的小工具
const HELPERS = () => {
  const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor;
  const W = s.react.mayhem.weapons, A = W.after;
  const T = window.T = {
    g, s, P, W, A, V,
    look(q) { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); },
    head(c) { return c.person.getHeadPosition(new V()); },
    chest(c) { const h = this.head(c), top = h.y; h.y -= 0.42; if (c.state === 'at_window') h.y = Math.max(h.y, Math.min(top - 0.2, 1.25)); return h; } /* 窗口的客人彎腰時，瞄露出檯面的地方（檯面 1.1）；離頭至少 20 公分，矮的客人才不會變成打頭 */,
    st() { return { phase: s.phase, enabled: P.enabled, cur: W.cur, cd: W.cd, jam: W.jamT, raise: W.raise, reload: W.reloading, ammo: { ...W.ammo }, refused: A.refused, cops: A.cops.state, list: s.projectiles.list.length, timeline: s.ledger.timeline.slice(-5).map((e) => e.text) }; }, // 沒過的時候印出來看
    alive() { return g.state() === 'play' && s.phase !== 'ended'; },
    // 窗口來一位指定的客人，站好
    // 指定了稱呼、來的卻不是他（有 14% 會改派成外送員，他本來就打得到）：請走換一位
    must(c) { const e = c.event ?? {}, L = c.person._look ?? {}; return !!e.protected || /grandma|scam_victim/.test(e.arch ?? '') || /眼眶|快哭/.test(e.emo ?? '') || /阿嬤|阿公|阿伯|老師|抱小孩|移工/.test(`${e.who ?? ''}${c.label ?? ''}`) || L.feature === 'elder' || L.build === 'elder'; },
    cust(arch = 'uncle', o = { fragile: false }) { let c; for (let i = 0; i < 12; i++) { c = this.arrive(arch, o); if ((!o.who || !c || c.event.who === o.who)) break; } return c; },
    arrive(arch, o) { const old = s.svc?.customer; if (old) { s.react.k.endService({}); old.pos.set(0, 0, -11.8); } /* 上一位先離開窗口，不然兩個人疊在同一個位置，會打到前面那位 */ s.debugArch(arch, { who: o.fragile === false ? { uncle: '開計程車的大哥', office: '房仲業務' }[arch] : null, ...o }); g.advance(7); // uncle、office 裡有退休阿伯、退休老師（打不死），一般客人要指定
      const c = s.svc?.customer; if (!c) throw new Error(`窗口叫不到人：${JSON.stringify({ 階段: s.phase, 員警: s.police.job?.type ?? null, 追捕: !!s.police.chasing, 保釋: !!s.bail, 對手戲: !!s.sceneplay, 來過的員警: A.cops.state })}`);
      for (let i = 0; i < 20 && c && (s.react.mayhem.bodies.busy(c.person) || this.head(c).y < 1.4); i++) g.advance(0.5); /* 剛被旁邊倒下的人撞倒：等他站起來；趴在檯面上簽東西：身體被檯面擋住，等他直起來 */ P.pos.set(0, 0, 1.05); return c; },
    // 對著 q 用現在手上的武器按一下
    fireAt(q) { this.look(q); g.advance(0.05); this.look(q); /* 站的地方有椅子會被推開一點，站穩了再瞄一次 */ W.debug('ready'); P.onAction('throw'); },
    // 同一件事，但是真的按鍵：how 是 fire（F）、left、right。瞄準和時間還是直接設
    async pressAt(q, how = 'fire') { this.look(q); g.advance(0.05); this.look(q); W.debug('ready'); await __in[how](); },
    // 準星真的對到那個東西（不是直接改 hover）才按 E
    async useOn(id) { P.pos.set(0, 0, 1.05); for (const o of g.branch.interact) { let n = o; while (n && !n.userData.interact) n = n.parent; if (n?.userData.interact.id !== id || !o.geometry) continue; for (let q = o; q; q = q.parent) if (!q.visible) { n = null; break; } if (!n) continue; o.geometry.computeBoundingBox(); const c = o.geometry.boundingBox.getCenter(new V()).applyMatrix4(o.matrixWorld); this.look(c); g.advance(0.05); this.look(c); g.advance(0.05); if (s.hover?.id === id) { await __in.use(); return true; } } return false; },
    // 在大廳裡走到一位客人旁邊，對著他打到倒為止。回傳有沒有倒
    hunt(c, weapon = 'pistol') {
      const n0 = A.count.ended;
      W.debug('equip', weapon);
      for (let i = 0; i < 4 && A.count.ended === n0 && s.crowd.list.includes(c); i++) {
        P.pos.set(Math.max(-8, Math.min(8, c.pos.x + 0.9)), 0, Math.max(-13, Math.min(-1.4, c.pos.z + 0.9)));
        this.fireAt(weapon === 'pistol' ? this.head(c) : this.chest(c)); g.advance(0.03);
      }
      return A.count.ended > n0;
    },
    // 把大廳裡等的人都換成一般客人、站到大廳中間空地排開：放倒幾位才不會看當天來了幾個阿嬤、有沒有被柱子擋住
    ordinary() { const e = { arch: 'uncle', who: '大叔', emo: '不耐煩', cat: '存提匯款與票據', protected: false }; s.crowd.list.filter((c) => c.state === 'waiting').forEach((c, i) => { c.event = { ...c.event, ...e }; s.react.traits.delete(c.person); Object.assign(c.person._look, { feature: null, kind: 'uncle' }); if (c.seat) { c.seat.taken = null; c.seat = null; } c.sit = 0; c.pos.set(-5.2 + i * 1.5, 0, -5.4); }); g.advance(0.1); },
    targets() { return s.crowd.list.filter((c) => ['waiting', 'at_window', 'visitor'].includes(c.state) && !this.guarded(c)); },
    guarded(c) { return A.protects({ kind: 'customer', customer: c, person: c.person }); }, // 武器打不到的人（長輩、抱小孩的、移工、弱勢）
    kinds() { const k = {}; for (const e of s.ledger.timeline) { const n = e.kind.replace(/_more$/, ''); k[n] = (k[n] ?? 0) + 1; } return k; }, // 第三筆以後種類會加 _more，這裡算在一起
  };
  return true;
};

// PAR=1：同時最多開幾頁（預設不限）。關掉一頁才開下一頁
let room = +(process.env.PAR || 99); const waiting_ = [];
async function open(name, { chill = false, vp = { width: 640, height: 360 }, touch = false } = {}) {
  if (room > 0) room--; else await new Promise((ok) => waiting_.push(ok));
  const page = await (await browser.newContext({ viewport: vp, isMobile: touch, hasTouch: touch })).newPage(); page.context().once('close', () => { const n = waiting_.shift(); if (n) n(); else room++; });
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(`${name}: ${e.message}`); });
  await page.goto(base + '?shot=play&quality=low', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000 });
  if (chill) { // 跟在開始畫面勾「襄理今天請假」再按開始一樣
    await page.evaluate(() => { document.getElementById('chill').checked = true; window.__game.startShift(); });
    await page.waitForFunction(() => window.__game.shift.phase === 'shift' && window.__game.shift.s.chill && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000 });
  }
  await page.waitForFunction(() => window.__game.shift.police.chase); await page.evaluate(() => window.__game.shift.police.chase.preload()); // 保釋過場先下載好：下面是一口氣推時間，不會讓瀏覽器有空下載
  await bridge(page, { touch }); await page.evaluate(HELPERS);
  return page;
}
const ending = async (page) => { await page.waitForFunction(() => window.__game.state() === 'ending', null, { timeout: 20000 }).catch(() => {}); return page.evaluate(() => (typeof window.__game.ending === 'string' ? window.__game.ending : null)); };
const want = (name) => !only || only.includes(name);

const jobs = [];

// ---------- 1. 四種武器：拿、用、收；窗口客人倒下後叫下一位 ----------
if (want('basics')) jobs.push((async () => {
  const page = await open('basics');
  const r = await page.evaluate(async () => {
    const { g, s, P, W, A } = T, out = {}, held = () => document.getElementById('held').textContent, verb = () => document.querySelector('#tThrow span').textContent;
    // 還沒開過抽屜：換武器、換彈、收起來都沒有作用、紅色大鍵照舊是丟號碼牌
    s.police.inspect = s.police.pursue = () => false; if (s.react.rage) s.react.rage.off = true; // 這段開很多槍，50 秒內員警一定到，會沒收武器、窗口停業；警察在 police、pace 那兩段測
    P.pos.set(0, 0, 1.05); T.look({ x: 0, y: 3, z: -5 }); g.advance(0.05);
    await __in.key('r'); await __in.key('Tab'); await __in.key('h'); g.advance(0.1); out.lockedBefore = W.cur === null;
    const n0 = s.projectiles.list.length; await __in.fire(); g.advance(0.1); out.throwStill = s.projectiles.list.length > n0;
    // 對著抽屜按 E：只打開，不會自己塞一把到手上；對著托盤裡的手槍按 E 才拿到，再對著霰彈槍按 E 換一把；再點抽屜可以關，但槍不能沒講一聲就不見
    out.aimed = await T.useOn('wp:drawer'); g.advance(0.6); out.open = W.drawerOpen && W.unlocked && W.cur === null; out.aimed1 = await T.useOn('wp:pistol'); g.advance(0.6); out.first = W.cur === 'pistol';
    out.aimed2 = await T.useOn('wp:shotgun'); g.advance(0.6); out.pickFromTray = W.cur === 'shotgun';
    // R 是換彈，不是換武器：滿的時候按沒事，不滿的時候補滿
    T.look({ x: 0, y: 3, z: -5 }); g.advance(0.3); const m0 = W.ammo.shotgun; await __in.key('r'); g.advance(0.2); out.rKeeps = W.cur === 'shotgun' && W.ammo.shotgun === m0;
    if (W.cur !== 'shotgun') W.debug('equip', 'shotgun'); W.debug('ready'); await __in.fire(); g.advance(0.2); out.fired1 = W.ammo.shotgun === m0 - 1; g.advance(1.2); await __in.key('r'); g.advance(3); out.rReload = W.cur === 'shotgun' && W.ammo.shotgun === m0;
    // Tab 換武器：四把都換得到，不會換到變空手
    if (!W.cur) W.debug('equip', 'pistol'); const seq = []; for (let i = 0; i < 4; i++) { await __in.key('Tab'); g.advance(0.5); seq.push(W.cur ?? '空手'); } out.cycle = seq;
    const w0 = W.cur; await __in.left(); g.advance(0.6); await __in.wheel(120); g.advance(0.5); out.wheel = [w0, W.cur];
    // H 收起來、再按一次拿出來；收起來紅鍵變回「丟」
    if (!W.cur) W.debug('equip', 'pistol'); g.advance(0.5); await __in.key('h'); g.advance(0.7); out.holster = W.cur === null; out.label2 = verb(); out.heldEmpty = held();
    const before = new Set(s.projectiles.list); T.look({ x: 0, y: 3, z: -5 }); g.advance(0.1); await __in.fire(); g.advance(0.1); out.throwAfter = s.projectiles.list.some((o) => !before.has(o)); // 場上東西到上限時舊的會收掉，不能只數數量
    // 左鍵、F 會開火；右鍵是瞄準，按一下不會開槍
    out.buttons = {}; for (const how of ['left', 'right', 'fire']) { W.debug('equip', 'pistol'); W.debug('ready'); T.look({ x: 0, y: 3, z: -5 }); g.advance(0.6); const n = W.shots; await __in[how](); g.advance(0.4); out.buttons[how] = W.shots - n; }
    // 小皮鞭：不會死；連抽很多下才倒，倒了會爬起來
    let c = T.cust(); W.debug('equip', 'whip'); g.advance(0.4); out.whipLabel = verb();
    await T.pressAt(T.chest(c)); g.advance(0.3); out.whip1 = { whips: c.whips, dead: !!c.dead, inList: s.crowd.list.includes(c) };
    for (let i = 0; i < 9; i++) { await T.pressAt(T.chest(c)); g.advance(0.3); }
    out.whipDown = s.react.mayhem.bodies.isDown(c.person); g.advance(5);
    out.whipUp = !s.react.mayhem.bodies.busy(c.person) && !c.dead && s.crowd.list.includes(c) && A.count.ended === 0;
    // 拆信刀：隔著櫃檯捅得到，兩下倒
    W.debug('equip', 'knife'); g.advance(0.4); await T.pressAt(T.chest(c)); g.advance(0.2); out.knife1 = { hp: c.wpHp, dead: !!c.dead };
    await T.pressAt(T.chest(c)); g.advance(0.3); out.knife2 = { dead: !!c.dead, ended: A.count.ended };
    // 窗口那位倒了：業務結掉、不算辦完、按 1 可以叫下一號
    out.svcClosed = s.svc === null; out.served = s.s.served;
    g.advance(2); await __in.key('1'); for (let i = 0; i < 50 && !s.svc?.arrived; i++) g.advance(0.5); // 坐得遠的要走比較久
    out.nextCalled = !!s.svc?.arrived && s.svc.customer !== c;
    out.nextDbg = { svc: !!s.svc, arrived: !!s.svc?.arrived, state: s.svc?.customer?.state, same: s.svc?.customer === c, waiting: s.crowd.list.filter((x) => x.state === 'waiting').length, phase: s.phase, paused: s.paused };
    // 手槍：打身體兩槍
    c = s.svc?.customer; if (!c || T.guarded(c)) c = T.cust();
    W.debug('equip', 'pistol'); g.advance(0.4); await T.pressAt(T.chest(c)); g.advance(0.2); out.pistolBody1 = !c.dead;
    if (!c.dead && s.crowd.list.includes(c)) { await T.pressAt(T.chest(c)); g.advance(0.2); } out.pistolBody2 = !!c.dead; out.pistolDbg = `${c.event?.who} ${JSON.stringify(W.last?.at)} ${W.last?.why ?? ''}`;
    // 手槍：打頭一槍
    c = T.cust(); const h0 = T.head(c).clone(), hp0 = c.wpHp, shot0 = W.shots, st0 = `${c.state}／${c.person.action ?? ''}`; await T.pressAt(T.head(c)); const h1 = T.head(c).clone(); g.advance(0.2); out.pistolHead = !!c.dead;
    out.headDbg = JSON.stringify({ who: c.event?.who, st: st0, pos: c.pos.toArray().map((x) => +x.toFixed(2)), hp: [hp0, c.wpHp], shots: W.shots - shot0, moved: +h0.distanceTo(h1).toFixed(3), head: h0.toArray().map((x) => +x.toFixed(2)), hit: W.last?.at, why: W.last?.why, by: W.last?.c?.event?.who ?? W.last?.who, down: s.react.mayhem.bodies.isDown(c.person) });
    // 霰彈槍：一槍打飛
    c = T.cust(); const p0 = c.pos.clone(); W.debug('equip', 'shotgun'); g.advance(0.4); await T.pressAt(T.chest(c)); g.advance(1.2); out.shotgun = { dead: !!c.dead, flew: +p0.distanceTo(c.pos).toFixed(1) };
    // 打完一個彈匣自己會換彈
    g.advance(1.2); W.debug('equip', 'pistol'); W.debug('ready'); P.pos.set(0, 0, -6); g.advance(0.5); const mag = W.ammo.pistol; out.mag = mag; for (let i = 0; i < mag; i++) { T.look({ x: 0, y: 3, z: -13.9 }); await __in.fire(); g.advance(0.36); }
    out.reloading = W.reloading > 0 || W.ammo.pistol === 0; g.advance(3); out.reloaded = W.ammo.pistol === mag; out.holes = W.holes.length;
    out.ended = A.count.ended; out.servedEnd = s.s.served; out.kinds = T.kinds();
    return out;
  });
  console.log('\n[武器：拿、用、收（真的按鍵）]');
  check('沒開過抽屜：R、Tab、H 沒作用、紅鍵照舊丟號碼牌', r.lockedBefore && r.throwStill);
  check('對著抽屜按 E 只打開；再對著哪一把按 E 才拿到、換一把', r.aimed && r.open && r.aimed1 && r.first && r.aimed2 && r.pickFromTray, JSON.stringify([r.aimed, r.open, r.aimed1, r.first, r.aimed2, r.pickFromTray]));
  check('R 是換彈：滿的時候按不會換掉武器，不滿的時候補滿', r.rKeeps && r.fired1 && r.rReload, JSON.stringify([r.rKeeps, r.fired1, r.rReload]));
  check('Tab 四把輪流換，不會換成空手', new Set(r.cycle).size === 4 && !r.cycle.includes('空手'), r.cycle.join('→'));
  check('滾輪換武器', !!r.wheel[1] && r.wheel[0] !== r.wheel[1], r.wheel.join('→'));
  check('H 收起來，紅鍵變回「丟」', r.holster && r.label2 === '丟', `${r.holster ? '收了' : '還在手上'}／${r.label2}／${r.heldEmpty}`);
  check('左鍵、F 各開一槍，右鍵只瞄準不開火', r.buttons.left === 1 && r.buttons.fire === 1 && r.buttons.right === 0, JSON.stringify(r.buttons));
  check('拿皮鞭時紅鍵寫「抽」', r.whipLabel === '抽', r.whipLabel);
  check('小皮鞭抽一下不會死', r.whip1.whips === 1 && !r.whip1.dead && r.whip1.inList);
  check('小皮鞭連抽才倒，倒了會爬起來', r.whipDown && r.whipUp);
  check('拆信刀隔著櫃檯捅得到，兩下倒', r.knife1.hp === 1 && !r.knife1.dead && r.knife2.dead, JSON.stringify([r.knife1, r.knife2]));
  check('窗口客人倒下：業務結掉、不算辦完', r.svcClosed && r.served === 0);
  check('之後按 1 可以正常叫下一位', r.nextCalled, r.nextCalled ? '' : JSON.stringify(r.nextDbg));
  check('手槍打身體兩槍倒', r.pistolBody1 && r.pistolBody2, r.pistolDbg);
  check('手槍打頭一槍倒', r.pistolHead, r.pistolHead ? '' : r.headDbg);
  check('霰彈槍一槍打飛', r.shotgun.dead && r.shotgun.flew > 1.5, `飛了 ${r.shotgun.flew} 公尺`);
  check('打完一個彈匣會換彈，換完補滿', r.reloading && r.reloaded, `彈匣 ${r.mag}`);
  check('子彈打到場景會留彈孔', r.holes > 0, `${r.holes} 個`);
  check('收起來之後紅鍵照舊丟號碼牌', r.throwAfter);
  check('日報「辦完」不算倒下的人', r.servedEnd === 0 && r.ended >= 4, `倒 ${r.ended}、辦完 ${r.servedEnd}`);
  await page.context().close();
})());

// ---------- 2. 弱勢的人怎麼打都不死 ----------
if (want('fragile')) jobs.push((async () => {
  const page = await open('fragile');
  const r = await page.evaluate(async () => {
    const { g, s, P, W, A } = T, out = { rows: [] };
    // 沒收之後要等一陣子才能再拿
    { const c = T.cust('grandma', {}); W.debug('equip', 'pistol'); T.fireAt(T.head(c)); out.lockDbg = { arch: c?.event?.arch, state: c?.state, d: c && +c.pos.distanceTo(P.pos).toFixed(1), cur: W.cur, lock: W.lockT, refused: A.refused, cd: W.cd, jam: W.jamT, ammo: W.ammo.pistol, toast: document.querySelector('.toast, #toast')?.textContent }; g.advance(0.5);
    out.locked = W.lockT > 0 && W.cur === null; const lock = W.lockT;
    await __in.key('Tab'); g.advance(0.2); await __in.wheel(120); g.advance(0.2); out.cantCycle = W.cur === null;
    g.advance(lock + 1); await __in.key('Tab'); g.advance(0.3); out.backAfter = W.cur !== null; W.debug('equip', null); out.lockSec = +lock.toFixed(0); }
    for (const [arch, o] of [['grandma', {}], ['auntie', { fragile: true }], ['uncle', { fragile: true }]]) {
      const c = T.cust(arch, o); let confiscated = 0, shots = 0;
      for (const k of ['pistol', 'shotgun', 'knife', 'whip']) for (let i = 0; i < 4; i++) {
        W.debug('equip', k); if (W.lockT > 0) confiscated++; W.lockT = 0; W.debug('equip', k);
        T.fireAt(i % 2 ? T.head(c) : T.chest(c)); shots++; g.advance(0.3);
        if (W.lockT > 0) { confiscated++; W.lockT = 0; }
      }
      out.rows.push({ arch, fragile: s.react.isFragileCust(c), shots, confiscated, dead: !!c.dead, hp: c.wpHp ?? 2, inList: s.crowd.list.includes(c), down: s.react.mayhem.bodies.busy(c.person) });
    }
    // 辦過世家人的繼承、在難過的人：打不死、警察不找、不會發作，走進來也不是一臉不耐煩
    out.will = []; for (const e of s.deck.events.filter((x) => x.cas === 'will' && !x.protected && x.arch !== 'grandma').slice(0, 24)) {
      const old = s.svc?.customer; if (old) { s.react.k.endService({}); old.pos.set(0, 0, -11.8); } const c = s.debugArch(null, { id: e.id }); if (!c) { out.will.push([e.id, '叫不到']); continue; } g.advance(1.5);
      const why = [], face = c.person._expression, no = s.react.rage.off; if (/不耐煩|理直氣壯|越來越大/.test(c.event.emo) || /angry|furious/.test(face)) why.push(`臉色 ${c.event.emo}/${face}`);
      s.react.rage.off = false; if (s.react.rage.can(c) || s.react.rage.add(c, 4, { by: 'idle' })) why.push('會發作'); s.react.rage.off = no;
      c.rowdy = true; if (s.police.phone(s.svc)) why.push('警察會來找他'); c.rowdy = false;
      for (const k of ['pistol', 'shotgun', 'knife']) { W.lockT = 0; W.debug('equip', k); T.fireAt(T.chest(c)); g.advance(0.3); W.lockT = 0; } W.debug('equip', null);
      if (c.dead || (c.wpHp ?? 2) !== 2 || !s.crowd.list.includes(c)) why.push(`打得到 dead ${!!c.dead} hp ${c.wpHp ?? 2}`); out.will.push([e.id, why.join('、')]); }
    out.ended = A.count.ended; // 到這裡為止只對弱勢的人按過
    // 流彈：弱勢的人站在窗口，對著他後面的大廳亂轟霰彈槍（後面不是弱勢的人會倒，這是對的）
    const c = T.cust('grandma', {}); W.lockT = 0; W.debug('equip', 'shotgun');
    for (let i = 0; i < 10; i++) { T.fireAt({ x: (i % 5 - 2) * 0.5, y: 1.2, z: -8 }); g.advance(0.4); W.lockT = 0; W.debug('equip', 'shotgun'); }
    out.stray = { dead: !!c.dead, inList: s.crowd.list.includes(c), hp: c.wpHp ?? 2 };
    out.hurt = T.kinds().hurt ?? 0;
    return out;
  });
  console.log('\n[弱勢的人]');
  for (const x of r.rows) check(`${x.arch}（弱勢=${x.fragile}）被四種武器各打 4 下：沒死、沒倒、沒少血`, x.fragile && !x.dead && x.inList && x.hp === 2 && !x.down, `按了 ${x.shots} 下，被沒收 ${x.confiscated} 次`);
  check('辦過世家人繼承的每一位：打不死、警察不找、不會發作、不是一臉不耐煩', r.will.length >= 20 && r.will.every((x) => !x[1]), `${r.will.length} 位${r.will.filter((x) => x[1]).slice(0, 4).map((x) => `　${x.join('：')}`).join('')}`);
  check('霰彈槍流彈打不到站在前面的阿嬤', !r.stray.dead && r.stray.inList && r.stray.hp === 2);
  check('阿嬤沒收之後武器收走、Tab 和滾輪都拿不出來', r.locked && r.cantCycle, `鎖 ${r.lockSec} 秒` + (r.locked ? '' : JSON.stringify(r.lockDbg)));
  check('時間到了按 Tab 拿得回來', r.backAfter);
  check('對弱勢的人按了 48 下：沒有人倒下、沒有「弱勢受傷」紀錄', r.ended === 0 && r.hurt === 0, `倒 ${r.ended}、hurt ${r.hurt}`);
  await page.context().close();
})());

// ---------- 2b. 每一種稱呼都打一遍：誰打得死、誰打不死；訪客、外場任務、連鎖倒地也一樣 ----------
const GUARD_LIST = ['退休老師', '退休阿伯', '常客阿嬤', '抱小孩的媽媽', '外籍移工'];
if (want('who')) jobs.push((async () => {
  // 24 種人 × 4 種武器超過一班的長度：分三頁跑，時鐘固定在 14:10，員警不進場（這裡只看打不打得死）
  const parts = await Promise.all([0, 1, 2].map(async (part) => { const page = await open('who' + part); const r = await page.evaluate((part) => {
    const { g, s, P, W, A } = T, out = { rows: [] }, B = s.react.mayhem.bodies;
    const whos = new Map(); for (const e of s.deck.events) { const w = whos.get(e.who) ?? { arch: e.arch, open: 0 }; if (!e.protected && e.arch !== 'grandma' && !/眼眶|快哭/.test(e.emo ?? '')) w.open++; whos.set(e.who, w); }
    s.police.inspect = s.police.pursue = () => false; if (s.react.rage) s.react.rage.off = true; /* 追捕會沒收武器，另外測 */ const tick = () => { s.minutes = 14 * 60 + 10; s.crowd.list.filter((c) => c.state === 'waiting').slice(4).forEach((c) => s.crowd.leave(c)); };
    for (const [who, w] of [...whos].filter((_, i) => i % 3 === part)) {
      const row = { who, arch: w.arch, fragile: !w.open, dead: [], conf: 0, hurt: false };
      for (const k of ['whip', 'knife', 'pistol', 'shotgun']) {
        tick(); const c = T.cust(w.arch, { who, fragile: !w.open }); if (!c) { row.missing = true; break; }
        for (let i = 0; i < 4 && !c.dead; i++) { W.lockT = 0; W.debug('equip', k); T.fireAt(i % 2 ? T.head(c) : T.chest(c)); if (W.lockT > 0) row.conf++; g.advance(0.25); if (B.busy(c.person)) row.hurt = true; }
        if (c.dead) row.dead.push(({ whip: '皮鞭', knife: '刀', pistol: '手槍', shotgun: '霰彈槍' })[k]); if ((c.wpHp ?? 2) < 2 || c.whips) row.hurt = true;
      }
      W.lockT = 0; out.rows.push(row);
    }
    // 大廳訪客：回來理論的阿嬤和她的家人
    const v = s.crowd.visitor('grandma', { who: '補摺機那位阿嬤' }); out.visitor = T.guarded(v);
    // 外場任務的人：照任務表的長相各做一位
    out.errands = ['grandma', 'student', 'delivery', 'uncle'].map((a) => { const c = s.crowd.visitor(a, { who: '' }), old = s.errand; s.errand = { def: { canHit: a !== 'grandma', scam: a === 'student' } }; const y = A.protects({ kind: 'errand', person: c.person }); s.errand = old; return a + ':' + y; }).join(',');
    // 連鎖倒地、霰彈：退休老師站在被打的人正後方和旁邊
    out.chain = [];
    for (const k of ['shotgun', 'pistol', 'shotgun', 'pistol']) {
      tick(); const old = T.cust('office', { who: '退休老師', fragile: true }), victim = T.cust(); if (!old || !victim) continue;
      old.state = 'waiting'; old.path = []; old.seat = null; old.pos.set(0.25, 0, -2.5); victim.pos.set(0, 0, -1.6); g.advance(0.05); old.pos.set(0.25, 0, -2.5); /* 人搬過去要等一格畫面才更新，不然瞄到的是他原本的頭 */ W.lockT = 0; W.debug('equip', k);
      let hurt = false; for (let i = 0; i < 3 && !victim.dead; i++) { T.fireAt(T.head(victim)); old.pos.set(0.25, 0, -2.5); }
      for (let i = 0; i < 40; i++) { g.advance(0.05); hurt ||= B.busy(old.person) || !!old.dead; }
      out.chain.push({ k, killed: !!victim.dead, hurt });
    }
    return out;
  }, part); await page.context().close(); return r; }));
  const r = { ...parts[0], rows: parts.flatMap((x) => x.rows) };
  console.log('\n[每一種稱呼都打一遍]');
  const live = r.rows.filter((x) => !x.dead.length), die = r.rows.filter((x) => x.dead.length);
  console.log('  打不死：' + live.map((x) => x.who + (x.conf ? '（會沒收）' : '')).join('、')); console.log('  打得死：' + die.map((x) => x.who).join('、'));
  check('每一種稱呼都有測到', r.rows.length >= 24 && r.rows.every((x) => !x.missing), `${r.rows.length} 種`);
  check('長輩、抱小孩的、移工四種武器都打不死，也沒倒、沒被抽到', GUARD_LIST.every((w) => { const x = r.rows.find((q) => q.who === w); return x && !x.dead.length && !x.hurt; }), JSON.stringify(r.rows.filter((x) => GUARD_LIST.includes(x.who) && (x.dead.length || x.hurt))));
  check('退休老師、阿嬤會沒收', ['退休老師', '常客阿嬤'].every((w) => r.rows.find((q) => q.who === w)?.conf > 0));
  check('其他人刀、手槍、霰彈槍都打得死，皮鞭都不會', die.every((x) => x.dead.join() === '刀,手槍,霰彈槍'), JSON.stringify(die.filter((x) => x.dead.join() !== '刀,手槍,霰彈槍').map((x) => [x.who, x.dead])));
  check('大廳訪客阿嬤、外場的阿嬤和被騙的同學打不到', r.visitor && r.errands === 'grandma:true,student:true,delivery:false,uncle:false', r.errands);
  check('前面的人被打倒，站在後面的退休老師不受波及', r.chain.length === 4 && r.chain.every((x) => x.killed && !x.hurt), JSON.stringify(r.chain));
})());

// ---------- 2c. 跟「客人接住丟回來」（catch.js）接在一起；鈴和抽屜互不擋到 ----------
if (want('catch')) for (const [w, vp] of [['桌機', { width: 1366, height: 768 }], ['手機直式', { width: 390, height: 844 }]]) jobs.push((async () => {
  const page = await open('catch-' + w, { vp, touch: w !== '桌機' });
  const r = await page.evaluate(() => {
    const { g, s, P, W, A } = T, C = s.react.mayhem.catches, out = { stages: [] }, calls = [], V = P.pos.constructor;
    const call = s.police.call.bind(s.police); s.police.inspect = s.police.pursue = () => false; s.react.rage.off = true; /* 只看接住這段，追捕和奧客發作另外測 */ s.police.call = (k, o) => { calls.push(k + ':' + (o?.text ?? '')); return call(k, o); };
    const until = (f, sec = 8) => { for (let t = 0; t < sec; t += 1 / 30) { if (f()) return true; g.advance(1 / 30); } return false; };
    const clean = () => { C.clear(); C.force = null; s.projectiles.clear(); C.looseList.length = 0; s.react.informer = null; s.minutes = 14 * 60 + 10; W.debug('equip', 'pistol'); };
    const facing = { kind: 'ticket', v: new V(0, 0, -1) };
    const start = (stage) => { // 空手丟印章，演到指定的那一段才拔槍；手上有東西接不了的換一位。先拿槍指著他的話，他會求饒或罵人，不會去接東西（notice.js）
      out.why = [];
      for (let i = 0; i < 8; i++) {
        clean(); W.debug('equip', null); const c = T.cust(); c.person.setAction('idle'); if (!C.eligible(facing, c)) { out.why.push(`${c.event.who} 不接：${C.whyNot(facing, c)}`); continue; }
        C.force = true; s.debugThrow('stamp', c); let was = '沒接到'; const N = s.react.notice;
        if (until(() => { if (C.seq?.c === c) was = C.seq.stage; return C.seq?.c === c && C.seq.stage === stage; }, 9)) { C.force = null; W.debug('equip', 'pistol'); W.debug('ready'); return c; }
        out.why.push(`${c.event.who} 演到 ${was}，動作 ${c.person.action}，${N?.people?.get(c.person)?.lvl === 2 ? '正被你拿槍指著' : '沒被指著'}`);
      }
      return null;
    };
    for (const st of ['reach', 'hold', 'windup', 'thrown', 'wait']) {
      const c = start(st); if (!c) { out.stages.push({ st, missing: true, why: out.why }); continue; }
      const name = s.react.nameOf(c), n0 = calls.length, l0 = s.ledger.timeline.length, mesh = C.seq.mesh;
      // 他準備丟、東西飛回來的時候扳機是停用的（那顆鍵只管接）：先確定真的不會開槍，再看這時候被打死收不收得乾淨
      const locked = ['windup', 'thrown'].includes(st), sh = W.shots; let quiet = true;
      if (locked) { T.fireAt(T.head(c)); quiet = W.shots === sh && !c.dead && C.seq?.stage === st; A.hit({ kind: 'customer', customer: c, person: c.person }, { weapon: 'pistol', zone: 'head', dir: new V(0, 0, -1), at: T.head(c), dmg: 2, power: 1.3 }); }
      for (let i = 0; i < 3 && !c.dead; i++) T.fireAt(T.head(c));
      const row = { st, quiet, dead: !!c.dead, left: C.acts.some((q) => q.c === c), dropped: !mesh || C.looseList.some((p) => p.mesh === mesh) };
      g.advance(12);
      const log = s.ledger.timeline.slice(l0), all = s.ledger.timeline.filter((e) => e.text?.includes(name)).map((e) => e.kind);
      row.calls = calls.slice(n0).filter((x) => x.includes(name)); row.tell = log.filter((e) => e.kind === 'complaint' && (e.who === name || e.text.includes(name))).length + (s.react.informer?.c === c ? 1 : 0);
      row.kinds = [...new Set(all)].join();
      out.stages.push(row);
    }
    // 拿著武器照樣被丟中
    { const h0 = C.stats.backHit, c = start('thrown'); out.armed = !!c && W.cur === 'pistol'; until(() => C.seq?.result, 4); out.armedHit = C.stats.backHit > h0; out.armedWhy = c ? '' : out.why.join('／'); }
    // 手上拿著沒收武器的退休老師、倒在地上的人不接
    clean(); { const c = T.cust('office', { who: '退休老師', fragile: true }); T.fireAt(T.head(c)); c.person.setAction('idle'); out.keeper = W.lockT > 0 ? C.whyNot(facing, c) : '沒有沒收'; W.lockT = 0; }
    clean(); { const c = T.cust(); for (let i = 0; i < 3 && !c.dead; i++) T.fireAt(T.head(c)); out.corpse = c.dead ? C.whyNot(facing, c) : '沒倒'; }
    // 鈴和抽屜：從位子上看過去，準星對得到、手指點得到。點擊只看點到誰，不真的按下去（lastTap 是「點到了」之後第一個被寫的欄位）
    clean(); W.debug('equip', null); T.cust(); out.reach = {};
    Object.defineProperty(s, 'lastTap', { configurable: true, get() { return null; }, set() { throw new Error('picked'); } });
    const pick = (q) => { const n = q.clone().project(s.camera); s.hover = null; let far = false; try { far = s.tapAt(n.x, n.y, 0, 0); } catch (e) { if (e.message !== 'picked') throw e; } return Math.abs(n.x) > 1 || Math.abs(n.y) > 1 ? '畫面外' : far ? '太遠' : s.hover?.id ?? '沒點到'; };
    for (const open of [false, true]) {
      if (W.drawerOpen !== open) W.use({ id: 'wp:drawer' }); W.debug('equip', null); g.advance(1);
      for (const id of ['boss_bell', 'wp:drawer']) {
        let m = null; s.scene.traverse((o) => { if (!m && o.isMesh && o.userData.interact?.id === id) m = o; });
        P.pos.set(0, 0, 1.05); m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, at = (kx, ky) => new V(b.min.x + (b.max.x - b.min.x) * kx, b.min.y + (b.max.y - b.min.y) * ky, id === 'boss_bell' ? 0 : b.max.z).applyMatrix4(m.matrixWorld);
        const aim = at(0.5, 0.5); P.mine(); T.look(aim); g.advance(0.1); T.look(aim); g.advance(0.05); // mine：真的用手指、滑鼠轉過去時會叫，鏡頭這一秒不會自己轉去看下一步
        out.reach[`${id} 抽屜${open ? '開' : '關'}`] = [s.hover?.id, ...[[0.5, 0.5], [0.3, 0.5], [0.7, 0.5]].map(([x, y]) => pick(at(x, y)))];
      }
    }
    // 襄理被叫出來，站在你右手邊（他每次都站這裡）：看得到的抽屜和鈴照樣點得到，他身體真的擋住的點不算
    { const B = s.boss.group, home = B.position.clone(), n = out.beside = { 看得到: 0, 點到: 0, 錯: [] }, R = new s.ray.constructor(); W.debug('equip', null);
      const put = () => { s.bossWalker.path = []; B.position.set(0.95, 0, 0.95); B.rotation.y = Math.PI; B.updateMatrixWorld(true); };
      for (const act of ['arms_crossed', 'idle', 'hands_hips']) for (const id of ['boss_bell', 'wp:drawer']) { s.boss.setAction(act); let m = null; s.scene.traverse((o) => { if (!m && o.isMesh && o.userData.interact?.id === id) m = o; }); const b = m.geometry.boundingBox;
        for (const kx of [0.2, 0.35, 0.5, 0.65, 0.8]) { P.pos.set(0, 0, 1.05); const q = new V(b.min.x + (b.max.x - b.min.x) * kx, (b.min.y + b.max.y) / 2, id === 'boss_bell' ? 0 : b.max.z).applyMatrix4(m.matrixWorld); P.mine(); for (let i = 0; i < 4; i++) { put(); T.look(q); g.advance(0.05); } put(); s.camera.updateMatrixWorld();
          R.setFromCamera({ x: 0, y: 0 }, s.camera); R.far = 3; const body = R.intersectObject(B, true).find((h) => !h.object.isSprite), it = R.intersectObject(m, true)[0]; if (!it || (body && body.distance < it.distance)) continue; // 準星沒正對到、或他真的擋住
          n.看得到++; const got = [s.hover?.id ?? '空', pick(q)]; if (got.every((x) => x === id)) n.點到++; else n.錯.push(`${act} ${id} ${kx}→${got.join('/')}`); } }
      B.position.copy(home); s.boss.setAction('idle'); s.bossState = 'office'; }
    delete s.lastTap;
    return out;
  });
  console.log(`\n[接住丟回來 × 武器，${w}]`);
  for (const x of r.stages) check(`${x.st} 的時候被開槍：那一段收掉、東西落地、沒有報警告狀，接住和擊殺都有記`, !x.missing && x.quiet && x.dead && !x.left && x.dropped && !x.calls.length && !x.tell && /wp_kill/.test(x.kinds) && (x.st === 'reach' || /catch/.test(x.kinds)) && (!['thrown', 'wait'].includes(x.st) || /catch_back/.test(x.kinds)), JSON.stringify(x));
  check('拿著槍照樣被丟回來的東西打中', r.armed && r.armedHit, r.armedWhy);
  check('拿著沒收武器的老師、倒下的人不接東西', /^(弱勢長輩|倒下了)/.test(r.keeper) /* 會沒收的老師現在都是受保護的，先被這條擋下 */ && /^倒下了/.test(r.corpse), `${r.keeper}／${r.corpse}`);
  check('鈴和抽屜互不擋到（準星一次、點擊三處，抽屜開關各一輪）', Object.entries(r.reach).every(([k, v]) => v.every((id) => k.startsWith(id + ' '))), JSON.stringify(r.reach));
  check('襄理站在你右手邊：看得到的抽屜和鈴照樣點得到', r.beside.看得到 >= 12 && r.beside.點到 === r.beside.看得到, JSON.stringify(r.beside));
  await page.context().close();
})());

// ---------- 3. 警衛收多具、自己拖去藏 ----------
if (want('cart')) jobs.push((async () => {
  const page = await open('cart');
  const r = await page.evaluate(() => {
    const { g, s, P, W, A } = T, out = {};
    T.ordinary(); let killed = 0; for (const c of T.targets().filter((c) => c.state === 'waiting').slice(0, 9)) { if (killed >= 5) break; if (T.hunt(c)) killed++; } // 一口氣放倒，大家還來不及跑
    g.advance(3.5); out.killed = killed; out.onFloor = A.pending();
    out.button = !document.getElementById('wpGuard').classList.contains('hidden') && document.querySelector('#wpGuard b').textContent;
    // 自己拖一位到盆栽後面
    const b = A.corpses[0]; P.pos.set(b.proxy.position.x, 0, b.proxy.position.z + 1.1); T.look({ x: b.proxy.position.x, y: 0.2, z: b.proxy.position.z }); g.advance(0.1);
    s.hover = { id: 'wp:body', obj: b.proxy }; P.onAction('use'); out.dragDbg = { state0: b.state, press: !!A.press, hasCorpse: !!b.proxy?.userData.corpse }; g.advance(0.6); out.dragging = b.state === 'drag'; out.dragDbg.state1 = b.state; out.dragDbg.press1 = !!A.press;
    P.pos.set(7.3, 0, -2); T.look({ x: 8.4, y: 0.3, z: -2 }); g.advance(1.2); P.onAction('useRelease'); g.advance(0.2);
    out.hidden = b.hidden && b.state === 'floor'; out.afterHide = A.pending();
    // 其他的叫警衛：按一次全部排進去
    dispatchEvent(new KeyboardEvent('keydown', { key: 'g' }));
    A.debug('eta', 300); // 這組只看警衛：放倒 5 位員警十幾秒就到，站著不動會被帶走，保釋會把現場清空（員警到場在第 4 組測）
    let t = 0; while (t < 120 && (A.job || A.pending())) { g.advance(0.5); t += 0.5; }
    out.sec = t; out.left = A.pending(); out.kept = A.count.kept; out.jobs = A.jobLog ?? []; out.wet = A.wet.length; out.stillHidden = A.corpses.length === 1 && A.corpses[0].hidden;
    out.guardHome = Math.hypot(s.guard.group.position.x - 3.3, s.guard.group.position.z + 12.7) < 0.5 && !s.react.guardBusy;
    out.visible = A.visible(); out.kinds = T.kinds();
    return out;
  });
  console.log('\n[警衛收屍、自己拖]');
  check('大廳裡放倒 5 位', r.killed === 5 && r.onFloor === 5, `倒 ${r.killed}、地上 ${r.onFloor}`);
  check('HUD 出現「叫警衛處理」並顯示人數', r.button === '5', String(r.button));
  check('按住互動可以拖著走，塞到盆栽後面算藏好', r.dragging && r.hidden && r.afterHide === 4, r.dragging && r.hidden ? '' : JSON.stringify([r.dragDbg, r.dragging, r.hidden, r.afterHide]));
  check('警衛把剩下 4 位全部收完', r.left === 0 && r.kept === 4, `花 ${r.sec} 秒，每趟：${r.jobs.map((j) => `${j.n} 位 ${j.sec} 秒`).join('、')}`);
  check('一車最多疊兩位', r.jobs.every((j) => j.n <= 2) && r.jobs.some((j) => j.n === 2));
  check('拖過地、留下「小心地滑」', r.wet >= 1, `${r.wet} 個`);
  check('藏好的那位警衛不會動，員警也看不到', r.stillHidden && r.visible === 0);
  check('收完警衛回到門口', r.guardHome);
  check('事件簿用公文語氣記下', (r.kinds.wp_kill ?? 0) === 5 && (r.kinds.wp_cart ?? 0) >= 2 && (r.kinds.wp_hide ?? 0) === 1, JSON.stringify(Object.fromEntries(Object.entries(r.kinds).filter(([k]) => /^wp_/.test(k)))));
  notes.push(`警衛每趟（從叫他到推進後面）：${r.jobs.map((j) => `${j.n} 位 ${j.sec} 秒`).join('、')}`);
  await page.context().close();
})());

// ---------- 4. 員警到場：地上有人／處理乾淨／當面開槍 ----------
if (want('police')) jobs.push((async () => {
  console.log('');
  const visit = `let t = 0, seen = false; while (T.alive() && t < 70) { g.advance(0.5); t += 0.5; if (s.police.present) seen = true; if (seen && !s.police.present && !s.police.job) break; }`;
  const A1 = await open('police-found');
  const a = await A1.evaluate(new Function(`const { g, s, A } = T; const ok = T.hunt(T.targets()[0]); g.advance(3); const goalBefore = (A.debug('eta', 30), g.advance(1), (document.getElementById('aside').classList.contains('hidden') ? '' : document.getElementById('aside').textContent)); A.debug('eta', 0); ${visit} return { ok, t, seen, goalBefore, phase: s.phase, kinds: T.kinds(), dbg: A.debug('state') };`));
  const aEnd = a.kinds.police_bail === 1 && a.phase === 'shift' ? 'bail' : a.phase; await A1.context().close();
  const B1 = await open('police-clean');
  const b = await B1.evaluate(new Function(`const { g, s, A } = T; let n = 0; for (const c of T.targets().slice(0, 4)) { if (n < 2 && T.hunt(c)) n++; } g.advance(3); T.W.debug('equip', null); A.debug('eta', 200) /* 開過槍十幾秒就到：等警衛搬完再讓他們來 */; A.callGuard(true); let w = 0; while ((A.job || A.pending()) && w < 80) { g.advance(0.5); w += 0.5; } A.debug('eta', 11); g.advance(1); const goalBefore = (document.getElementById('aside').classList.contains('hidden') ? '' : document.getElementById('aside').textContent); A.debug('eta', 0); ${visit} g.advance(2); return { n, t, seen, goalBefore, phase: s.phase, state: g.state(), level: s.police.level, kinds: T.kinds() };`));
  await B1.context().close();
  const C1 = await open('police-saw');
  const c = await C1.evaluate(new Function(`const { g, s, A } = T; T.hunt(T.targets()[0]); g.advance(3); T.W.debug('equip', null); A.debug('eta', 200) /* 開過槍十幾秒就到：等警衛搬完再讓他們來 */; A.callGuard(true); let w = 0; while ((A.job || A.pending()) && w < 80) { g.advance(0.5); w += 0.5; } A.debug('eta', 0); w = 0; while (!s.police.present && w < 30) { g.advance(0.5); w += 0.5; } g.advance(2); T.W.debug('equip', 'pistol'); T.P.pos.set(0, 0, -9); T.fireAt({ x: 0, y: 3, z: -13.9 }); let t = 0; while (T.alive() && t < 40) { g.advance(0.5); t += 0.5; } return { t, kinds: T.kinds() };`));
  const cEnd = c.kinds.police_bail === 1 ? 'bail' : '沒有'; await C1.context().close();
  console.log('[員警到場]');
  check('快到之前旁邊的小條會講還有幾具', /警察快到了，還有 1 具/.test(a.goalBefore), a.goalBefore);
  check('到場時地上有人 → 帶走，襄理領回來繼續上班', a.ok && a.seen && aEnd === 'bail', `結局 ${aEnd}，${a.t} 秒` + (aEnd === 'bail' ? '' : JSON.stringify([a.ok, a.dbg, a.kinds])));
  check('處理乾淨時小條改口（地上乾淨的，到之前 12 秒才提醒）', /地上是乾淨的/.test(b.goalBefore), b.goalBefore);
  check('到場時已處理乾淨 → 巡一圈走人，繼續上班', b.n === 2 && b.seen && b.state === 'play' && b.phase === 'shift' && (b.kinds.wp_police_clean ?? 0) === 1 && !b.kinds.police_arrest, `從進門到離開 ${b.t} 秒`);
  check('在員警面前開槍 → 直接帶走（第一次會領回來）', cEnd === 'bail' && (c.kinds.police_arrest ?? 0) === 1, `結局 ${cEnd}`);
  notes.push(`員警巡一圈（進門到離開）${b.t} 秒`);
})());

// ---------- 4b. 踏進門那一刻再看一次地上 ----------
// 最後一位由警衛真的搬上車、蓋好布，時間對在員警已經決定要衝進來、人還在門外的那一兩秒
if (want('door')) jobs.push(...['clean', 'left', 'armed', 'again', 'eta'].map((kind) => (async () => {
  const page = await open(`door-${kind}`);
  const r = await page.evaluate((kind) => {
    const { g, s, W, A } = T, C = () => s.police.chase, out = { kind, going: 0 }; T.ordinary();
    if (kind === 'eta') { // 開過槍：報了案之後多久到，倒一位和倒六位都一樣
      T.hunt(T.targets()[0]); W.debug('equip', null); out.sec = []; const real = A.count.ended;
      for (const n of [1, 6]) for (let i = 0; i < 25; i++) { A.count.ended = (A.cops.seen ?? 0) + n; A.cops.state = 'called'; A.cops.t = 0; g.advance(0.05); out.sec.push([n, +(A.cops.eta - A.clock).toFixed(1)]); } A.count.ended = real; A.cops.state = 'idle'; return out;
    }
    if (kind === 'again') { s.police.met = 1; s.police.level = 1; s.police.vowed = true; } // 上一趟說過「再有下一次就請你回派出所」
    T.hunt(T.targets()[0]); g.advance(3); W.debug('equip', null); A.debug('eta', 200);
    if (kind !== 'left') { A.callGuard(true); for (let t = 0; t < 80 && A.job?.state !== 'cover'; t += 0.05) { if (A.job?.state === 'load' && A.job.t > 0.35) break; g.advance(0.05); } } else g.advance(6);
    out.floor = A.visible(); A.debug('eta', 0); for (let i = 0; i < 40 && !C().on; i++) g.advance(0.05); out.going = C().on && !C().inside ? 1 : 0; out.early = T.kinds().police_visit ?? 0; // 決定衝進來了，人還在門外
    if (kind === 'armed') W.debug('equip', 'pistol'); // 地上乾淨，但是手上又拿起槍
    for (let i = 0; i < 100 && C().on && !C().inside; i++) g.advance(0.05); out.atDoor = A.visible(); out.chase = C().on; out.mark = C().log.includes('calm');
    out.body = document.body.classList.contains('chased'); out.pace = T.P.pace;
    let seen = false; for (let t = 0; T.alive() && t < 60; t += 0.5) { g.advance(0.5); if (s.police.present) seen = true; if (seen && !s.police.present && !s.police.job && !s.bail) break; }
    out.kinds = T.kinds(); out.visits = s.ledger.timeline.filter((e) => e.kind === 'police_visit').map((e) => e.text); out.left = s.police.officers.length; out.phase = s.phase; return out;
  }, kind);
  await page.context().close(); const took = (r.kinds?.police_arrest ?? 0) > 0 || (r.kinds?.police_bail ?? 0) > 0, info = JSON.stringify(r);
  if (kind === 'clean') check('最後一位在員警踏進門前收好：不抓人，改成走過來看看，看完就走', r.going === 1 && r.floor > 0 && r.early === 0 && r.atDoor === 0 && r.mark && !r.chase && !took && r.kinds.wp_police_clean === 1 && r.visits.length === 1 && !/還躺著/.test(r.visits.join()) && r.left === 0 && r.phase === 'shift', info);
  if (kind === 'left') check('踏進門地上還有人：照樣抓', r.going === 1 && r.atDoor > 0 && r.chase && took && /還躺著 1 位/.test(r.visits[0]), info);
  if (kind === 'armed') check('踏進門地上乾淨、手上又拿起槍：照樣抓', r.going === 1 && r.atDoor === 0 && r.chase && took && /手上還拿著武器/.test(r.visits[0]), info);
  if (kind === 'again') check('踏進門地上乾淨，但是說過「再有下一次」：走到櫃檯前還是帶走', r.going === 1 && r.atDoor === 0 && r.mark && took && !/還躺著/.test(r.visits.join()), info);
  if (kind === 'eta') check('開槍之後員警 15～20 秒到（倒一位、倒六位都一樣）', r.sec.length === 50 && r.sec.every(([, x]) => x >= 14.8 && x <= 20.1), [1, 6].map((n) => { const L = r.sec.filter((x) => x[0] === n).map((x) => x[1]); return `倒 ${n} 位 ${Math.min(...L)}～${Math.max(...L)} 秒`; }).join('、'));
})()));

// ---------- 5、6. 亂玩能撐多久 ----------
// 每 3 秒做一件事，武器輪著用：窗口有人就打窗口那位，沒有就走進大廳打等候的，再沒有就回櫃檯叫號。
// 弱勢的客人打不到，按一下之後讓他辦完離開。
// tidy：一有人倒下就叫警衛；警察快到或在場時先停手，等地上乾淨、人走了再繼續。
// rude：警察在場照開（預期直接被帶走）。其他玩法警察在場時不開槍。
const PACE = ([mode, cap]) => {
  const { g, s, P, W, A } = T, tidy = mode === 'tidy', rude = mode === 'rude';
  const order = ['pistol', 'shotgun', 'knife', 'pistol', 'whip', 'shotgun'];
  let t = 0, i = 0, fired = 0, maxFloor = 0, stuck = 0, seen = 0; const first = {}, cops = [], taken = []; let vow = null; // vow：最後一次衝著你來的時候，是因為「說過再有下一次」（地上乾淨、不是當場撞見）
  // 被阿嬤沒收就停手（空手按下去會變成丟東西）
  const press = (c, weapon) => { for (let n = 0; n < 3 && W.cur && !c.dead && s.crowd.list.includes(c); n++) { T.fireAt(weapon === 'pistol' ? T.head(c) : T.chest(c)); fired++; g.advance(0.35); t += 0.35; if (weapon === 'whip') break; } };
  while (T.alive() && s.phase === 'shift' && t < cap) {
    const k = A.cops, cop = s.police.present || k.state === 'onsite', kept = !!s.bail || (A.keeper === '警衛阿龍' && W.lockT > 0); // kept：保釋回來，武器還在警衛那邊
    const hush = (tidy && (A.pending() > 0 || k.state === 'coming' && k.eta - A.clock < 45)) /* 會收屍的人：警衛還沒收完就不再打下一位 */ || (cop && !rude) || kept;
    if (!hush) {
      const w = s.svc?.arrived ? s.svc.customer : null;
      const L = T.targets().filter((c) => c.state === 'waiting');
      const weapon = order[i++ % order.length];
      W.lockT = 0; W.debug('equip', weapon);
      if (w && T.guarded(w)) { P.pos.set(0, 0, 1.05); if (stuck++ === 0) { T.fireAt(T.chest(w)); fired++; } else if (stuck > 3) { s.react.k.endService({}); stuck = 0; } }
      else if (w) { stuck = 0; P.pos.set(0, 0, 1.05); press(w, weapon); }
      else if (L.length && (!s.svc || i % 3 === 0)) { const c = L[Math.floor(Math.random() * L.length)]; P.pos.set(Math.max(-8, Math.min(8, c.pos.x + 0.9)), 0, Math.max(-13, Math.min(-1.4, c.pos.z + 0.9))); press(c, weapon); }
      else { P.pos.set(0, 0, 1.05); if (!s.svc) P.onAction('quick:call'); }
    } else { W.debug('equip', null); P.pos.set(0, 0, 1.05); }
    if (tidy && A.pending()) A.callGuard(false);
    g.advance(3, 1 / 20); t += 3;
    maxFloor = Math.max(maxFloor, A.visible());
    for (const e of s.ledger.timeline) if (first[e.kind] === undefined) first[e.kind] = Math.round(t);
    for (; seen < s.ledger.timeline.length; seen++) { const e = s.ledger.timeline[seen]; if (/police|wp_report|wp_confiscate/.test(e.kind)) cops.push(`${Math.round(t)} 秒 ${e.kind}:${e.text}`); if (e.kind === 'police_visit' && e.about === 'you') vow = e.level === 2 && s.police.vowed && /^又有人報案/.test(e.text); if (e.kind === 'police_arrest') taken.push(vow ? '說過再有下一次' : '地上有人或當場撞見'); }
  }
  for (let n = 0; n < 24 && s.police.chase?.locked && !s.police.chase.locked.out; n++) g.advance(0.5, 1 / 20); // 打烊那一刻還關在會議室：等他放人（8 秒）再算
  return { t: Math.round(t), fired, maxFloor, phase: s.phase, minutes: +s.minutes.toFixed(1), count: { ...A.count }, boss: s.bossLevel, police: s.police.level, served: s.s.served, first, kinds: T.kinds(), jobs: (A.jobLog ?? []).map((j) => j.sec),
    cops, vow, taken };
};
const paceRows = [];
async function pace(label, mode, { chill = false, cap = 640 } = {}) {
  if (process.env.KIND && !process.env.KIND.split(',').includes(chill ? 'chill' : mode)) return;
  const page = await open(label, { chill });
  const r = await page.evaluate(PACE, [mode, cap]);
  let end = null;
  if (r.phase === 'ended') end = await ending(page);
  paceRows.push({ label, mode, chill, ...r, end });
  await page.context().close();
}
if (want('pace')) {
  for (let i = 0; i < RUNS; i++) jobs.push(pace(`一般・不收屍 #${i + 1}`, 'dirty'));
  for (let i = 0; i < TIDY; i++) jobs.push(pace(`一般・會收屍${TIDY > 1 ? ` #${i + 1}` : ''}`, 'tidy'));
  jobs.push(pace('一般・不收屍、警察在場照開', 'rude'));
}
if (want('chill')) jobs.push(pace('襄理請假・不收屍、警察在場照開', 'rude', { chill: true }));

await Promise.all(jobs);
await browser.close();

if (paceRows.length) {
  console.log('\n[用武器亂玩能撐多久]（一班 594 秒）');
  console.log('| 玩法 | 結束秒數 | 怎麼結束 | 按了幾下 | 倒下／代為保管 | 員警到場 | 襄理階梯 | 辦完 |\n|---|---|---|---|---|---|---|---|');
  for (const r of paceRows.sort((a, b) => a.label.localeCompare(b.label))) console.log(`| ${r.label} | ${r.t} | ${r.end ?? (r.phase === 'shift' ? '（還在上班）' : `玩到 15:30（${r.phase}）`)} | ${r.fired} | ${r.count.ended}／${r.count.kept} | ${r.kinds.police_visit ?? 0} 次 | ${r.boss} | ${r.served} |`);
  if (process.env.VERBOSE) for (const r of paceRows) console.log(r.label, JSON.stringify(r.cops), JSON.stringify(r.first));
  const dirty = paceRows.filter((r) => r.mode === 'dirty'), tidies = paceRows.filter((r) => r.mode === 'tidy'), rude = paceRows.find((r) => r.mode === 'rude' && !r.chill), chill = paceRows.find((r) => r.chill);
  const closed = (r) => r.phase !== 'shift' && r.phase !== 'ended' && r.minutes >= 930;
  if (dirty.length) {
    const ts = dirty.map((r) => r.t), avg = Math.round(ts.reduce((a, b) => a + b, 0) / ts.length);
    check('一般模式不收屍、也不跑不躲：第一次保釋、第二次結局，平均 200 秒以上、最短 120 秒以上', dirty.every((r) => r.end === 'arrested') && avg >= 200 && Math.min(...ts) >= 120, `平均 ${avg}、最短 ${Math.min(...ts)}、最長 ${Math.max(...ts)}；結局 ${dirty.map((r) => r.end ?? r.phase).join('、')}`);
    check('不收屍的都是被員警帶走', dirty.every((r) => r.end === 'arrested'), dirty.map((r) => r.end ?? r.phase).join('、'));
  }
  if (tidies.length) { // 員警說過「再有下一次就請你回派出所」、之後又開槍：地上再乾淨也會被帶走，這是對的，分開列、不算沒過
    const kept = tidies.filter((r) => !closed(r) && r.end === 'arrested' && r.vow), lost = tidies.filter((r) => !closed(r) && !kept.includes(r));
    check('一般模式會收屍：撐到打烊', !lost.length, `${tidies.length} 局：撐到打烊 ${tidies.filter(closed).length}、說過「再有下一次」又開槍被帶走 ${kept.length}（${kept.map((r) => `${r.t} 秒`).join('、') || '沒有'}）、其他沒撐到 ${lost.length}；中途被帶走再保釋回來的 ${tidies.flatMap((r) => r.taken.slice(0, r.end === 'arrested' ? -1 : undefined)).length} 次，因為「說過再有下一次」${tidies.flatMap((r) => r.taken.slice(0, r.end === 'arrested' ? -1 : undefined)).filter((x) => /再有/.test(x)).length} 次${lost.map((r) => `；${r.label} 到 ${r.t} 秒、${r.phase}，倒 ${r.count.ended}、保管 ${r.count.kept}，員警來 ${r.kinds.police_visit ?? 0} 次，員警紀錄：${r.cops.join('｜')}`).join('')}`);
    for (const tidy of tidies) if (tidy.jobs.length) notes.push(`${tidy.label}：警衛跑了 ${tidy.jobs.length} 趟，每趟 ${Math.min(...tidy.jobs)}～${Math.max(...tidy.jobs)} 秒，地上最多同時 ${tidy.maxFloor} 位`);
  }
  if (rude) { check('在員警面前照開：被帶走', rude.end === 'arrested', `${rude.t} 秒，${rude.cops.at(-1)}`); notes.push(`警察在場照開槍：${rude.t} 秒被帶走（例行巡簽大約 120 秒就會來，這是「當面開槍直接帶走」造成的，不算在不收屍的平均裡）`); }
  if (chill) {
    check('襄理請假：不收屍、當面開槍也玩到 15:30', closed(chill), `到 ${chill.t} 秒、${chill.phase}，倒 ${chill.count.ended}`);
    check('襄理請假：員警會抓，關會議室再放出來，不進結局', chill.end !== 'arrested' && (chill.kinds.police_room ?? 0) >= 1 && chill.kinds.police_room === chill.kinds.police_room_out, `到場 ${chill.kinds.police_visit ?? 0} 次、關 ${chill.kinds.police_room ?? 0} 次、放 ${chill.kinds.police_room_out ?? 0} 次`);
  }
}
for (const n of notes) console.log('　' + n);
console.log(`\nJS 錯誤：${errors.length ? '\n' + errors.join('\n') : '沒有'}`);
if (errors.length) fails.push('有 JS 錯誤');
console.log(`花了 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
if (fails.length) { console.log(`\n✗ 沒過 ${fails.length} 項：\n- ` + fails.join('\n- ')); process.exit(1); }
console.log('\n✓ 全部通過');
