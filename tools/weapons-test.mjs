// 防身用品檢查：四種武器拿、用、收；弱勢打不死；窗口客人倒下後能叫下一位；警衛收得完多具；
// 員警到場有人／沒人兩種結果；襄理請假玩到 15:30；全程沒有 JS 錯誤；最後量用武器亂玩能撐多久。
// node tools/weapons-test.mjs [baseUrl=http://localhost:5173/]    ONLY=basics,fragile,cart,police,chill,pace   RUNS=3（不收屍量幾局）
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5173/';
const only = process.env.ONLY?.split(',');
const RUNS = +(process.env.RUNS ?? 3);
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
    chest(c) { const h = this.head(c), top = h.y; h.y -= 0.42; if (c.state === 'at_window') h.y = Math.max(h.y, Math.min(top, 1.25)); return h; } /* 窗口的客人彎腰時，瞄露出檯面的地方（檯面 1.1） */,
    st() { return { phase: s.phase, enabled: P.enabled, cur: W.cur, cd: W.cd, jam: W.jamT, raise: W.raise, reload: W.reloading, ammo: { ...W.ammo }, refused: A.refused, cops: A.cops.state, list: s.projectiles.list.length, timeline: s.ledger.timeline.slice(-5).map((e) => e.text) }; }, // 沒過的時候印出來看
    alive() { return g.state() === 'play' && s.phase !== 'ended'; },
    // 窗口來一位指定的客人，站好
    cust(arch = 'uncle', o = { fragile: false }) { const old = s.svc?.customer; if (old) { s.react.k.endService({}); old.pos.set(0, 0, -11.8); } /* 上一位先離開窗口，不然兩個人疊在同一個位置，會打到前面那位 */ s.debugArch(arch, o); g.advance(7); const c = s.svc?.customer; for (let i = 0; i < 20 && c && s.react.mayhem.bodies.busy(c.person); i++) g.advance(0.5); /* 剛被旁邊倒下的人撞倒：等他站起來 */ P.pos.set(0, 0, 1.05); return c; },
    // 對著 q 用現在手上的武器按一下
    fireAt(q) { this.look(q); g.advance(0.05); this.look(q); /* 站的地方有椅子會被推開一點，站穩了再瞄一次 */ W.debug('ready'); P.onAction('throw'); },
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
    ordinary() { const e = { arch: 'uncle', who: '大叔', emo: '不耐煩', cat: '存提匯款與票據', protected: false }; s.crowd.list.filter((c) => c.state === 'waiting').forEach((c, i) => { c.event = { ...c.event, ...e }; s.react.traits.delete(c.person); if (c.seat) { c.seat.taken = null; c.seat = null; } c.sit = 0; c.pos.set(-5.2 + i * 1.5, 0, -5.4); }); g.advance(0.1); },
    targets() { return s.crowd.list.filter((c) => ['waiting', 'at_window', 'visitor'].includes(c.state) && !s.react.isFragileCust(c) && !c.flattened); },
    kinds() { const k = {}; for (const e of s.ledger.timeline) { const n = e.kind.replace(/_more$/, ''); k[n] = (k[n] ?? 0) + 1; } return k; }, // 第三筆以後種類會加 _more，這裡算在一起
  };
  return true;
};

async function open(name, { chill = false } = {}) {
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(`${name}: ${e.message}`); });
  await page.goto(base + '?shot=play&quality=low', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000 });
  if (chill) { // 跟在開始畫面勾「襄理今天請假」再按開始一樣
    await page.evaluate(() => { document.getElementById('chill').checked = true; window.__game.startShift(); });
    await page.waitForFunction(() => window.__game.shift.phase === 'shift' && window.__game.shift.s.chill && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000 });
  }
  await page.evaluate(HELPERS);
  return page;
}
const ending = async (page) => { await page.waitForFunction(() => window.__game.state() === 'ending', null, { timeout: 20000 }).catch(() => {}); return page.evaluate(() => (typeof window.__game.ending === 'string' ? window.__game.ending : null)); };
const want = (name) => !only || only.includes(name);

const jobs = [];

// ---------- 1. 四種武器：拿、用、收；窗口客人倒下後叫下一位 ----------
if (want('basics')) jobs.push((async () => {
  const page = await open('basics');
  const r = await page.evaluate(() => {
    const { g, s, P, W, A } = T, out = {};
    const key = (k) => dispatchEvent(new KeyboardEvent('keydown', { key: k }));
    // 還沒開過抽屜：R 沒有作用、紅色大鍵照舊是丟號碼牌
    key('r'); out.lockedBefore = W.cur === null;
    const n0 = s.projectiles.list.length; P.onAction('throw'); g.advance(0.1); out.throwStill = s.projectiles.list.length > n0;
    // 打開抽屜（跟準星對著它按 E 一樣）
    s.hover = { id: 'wp:drawer' }; P.onAction('use'); g.advance(0.5);
    out.open = W.drawerOpen && W.unlocked && W.cur === 'pistol';
    s.hover = { id: 'wp:shotgun' }; P.onAction('use'); out.pickFromTray = W.cur === 'shotgun';
    s.hover = { id: 'wp:drawer' }; P.onAction('use'); g.advance(0.5); out.closeHolsters = !W.drawerOpen && W.cur === null;
    // R 輪一圈
    const seq = []; for (let i = 0; i < 5; i++) { key('r'); seq.push(W.cur); } out.cycle = seq.join(',');
    out.label = document.querySelector('#tThrow span').textContent;
    // 小皮鞭：不會死；連抽很多下才倒，倒了會爬起來
    let c = T.cust(); W.debug('equip', 'whip'); out.whipLabel = document.querySelector('#tThrow span').textContent;
    T.fireAt(T.chest(c)); g.advance(0.3); out.whip1 = { whips: c.whips, dead: !!c.dead, inList: s.crowd.list.includes(c) };
    for (let i = 0; i < 9; i++) { T.fireAt(T.chest(c)); g.advance(0.3); }
    out.whipDown = s.react.mayhem.bodies.isDown(c.person); g.advance(5);
    out.whipUp = !s.react.mayhem.bodies.busy(c.person) && !c.dead && s.crowd.list.includes(c) && A.count.ended === 0;
    // 拆信刀：隔著櫃檯捅得到，兩下倒
    W.debug('equip', 'knife'); T.fireAt(T.chest(c)); g.advance(0.2); out.knife1 = { hp: c.wpHp, dead: !!c.dead };
    T.fireAt(T.chest(c)); g.advance(0.3); out.knife2 = { dead: !!c.dead, ended: A.count.ended };
    // 窗口那位倒了：業務結掉、不算辦完、可以叫下一號
    out.svcClosed = s.svc === null; out.served = s.s.served;
    g.advance(2); P.onAction('quick:call'); for (let i = 0; i < 50 && !s.svc?.arrived; i++) g.advance(0.5); // 坐得遠的要走比較久
    out.nextCalled = !!s.svc?.arrived && s.svc.customer !== c;
    out.nextDbg = { svc: !!s.svc, arrived: !!s.svc?.arrived, state: s.svc?.customer?.state, same: s.svc?.customer === c, waiting: s.crowd.list.filter((x) => x.state === 'waiting').length, phase: s.phase, paused: s.paused };
    // 手槍：打身體兩槍
    c = s.svc?.customer; if (!c || s.react.isFragileCust(c)) c = T.cust();
    W.debug('equip', 'pistol'); T.fireAt(T.chest(c)); g.advance(0.2); out.pistolBody1 = !c.dead;
    if (!c.dead && s.crowd.list.includes(c)) { T.fireAt(T.chest(c)); g.advance(0.2); } out.pistolBody2 = !!c.dead;
    // 手槍：打頭一槍
    c = T.cust(); T.fireAt(T.head(c)); g.advance(0.2); out.pistolHead = !!c.dead;
    // 霰彈槍：一槍打飛
    c = T.cust(); const p0 = c.pos.clone(); W.debug('equip', 'shotgun'); out.sgDbg = { arch: c?.event?.arch, state: c?.state, frag: s.react.isFragileCust(c), z: +c.pos.z.toFixed(2), x: +c.pos.x.toFixed(2) }; T.fireAt(T.chest(c)); out.sgDbg.after = T.st(); g.advance(1.2); out.shotgun = { dead: !!c.dead, flew: +p0.distanceTo(c.pos).toFixed(1) };
    // 換彈
    g.advance(1.2); W.debug('equip', 'pistol'); W.debug('ready'); P.pos.set(0, 0, -6); T.look({ x: 0, y: 3, z: -13.9 }); for (let i = 0; i < 8; i++) { P.onAction('throw'); g.advance(0.35); }
    out.reloading = W.reloading > 0; g.advance(2); out.reloaded = W.ammo.pistol === 8;
    out.holes = W.holes.length;
    // 收起來之後：照舊丟號碼牌
    W.debug('equip', null); const old = new Set(s.projectiles.list); P.onAction('throw'); g.advance(0.1); out.throwAfter = s.projectiles.list.some((o) => !old.has(o)); // 場上東西到上限時舊的會收掉，不能只數數量
    out.label2 = document.querySelector('#tThrow span').textContent;
    out.ended = A.count.ended; out.servedEnd = s.s.served; out.kinds = T.kinds();
    return out;
  });
  console.log('\n[武器：拿、用、收]');
  check('沒開過抽屜：R 沒作用、紅鍵照舊丟號碼牌', r.lockedBefore && r.throwStill);
  check('打開抽屜拿到武器、點抽屜裡的換一把、關上就收起來', r.open && r.pickFromTray && r.closeHolsters);
  check('R 依序切換並輪回空手', r.cycle === 'whip,knife,pistol,shotgun,', r.cycle);
  check('拿武器時紅鍵的字會換（抽／捅／開），收起來變回「丟」', r.whipLabel === '抽' && r.label2 === '丟', `${r.whipLabel}／${r.label2}`);
  check('小皮鞭抽一下不會死', r.whip1.whips === 1 && !r.whip1.dead && r.whip1.inList);
  check('小皮鞭連抽才倒，倒了會爬起來', r.whipDown && r.whipUp);
  check('拆信刀隔著櫃檯捅得到，兩下倒', r.knife1.hp === 1 && !r.knife1.dead && r.knife2.dead, JSON.stringify([r.knife1, r.knife2]));
  check('窗口客人倒下：業務結掉、不算辦完', r.svcClosed && r.served === 0);
  check('之後可以正常叫下一位', r.nextCalled, r.nextCalled ? '' : JSON.stringify(r.nextDbg));
  check('手槍打身體兩槍倒', r.pistolBody1 && r.pistolBody2);
  check('手槍打頭一槍倒', r.pistolHead);
  check('霰彈槍一槍打飛', r.shotgun.dead && r.shotgun.flew > 1.5, `飛了 ${r.shotgun.flew} 公尺` + (r.shotgun.dead ? '' : JSON.stringify(r.sgDbg)));
  check('打完一個彈匣會換彈，換完補滿', r.reloading && r.reloaded);
  check('子彈打到場景會留彈孔', r.holes > 0, `${r.holes} 個`);
  check('收起來之後紅鍵照舊丟號碼牌', r.throwAfter);
  check('日報「辦完」不算倒下的人', r.servedEnd === 0 && r.ended >= 4, `倒 ${r.ended}、辦完 ${r.servedEnd}`);
  await page.context().close();
})());

// ---------- 2. 弱勢的人怎麼打都不死 ----------
if (want('fragile')) jobs.push((async () => {
  const page = await open('fragile');
  const r = await page.evaluate(() => {
    const { g, s, P, W, A } = T, out = { rows: [] };
    // 沒收之後要等一陣子才能再拿
    { const c = T.cust('grandma', {}); W.debug('equip', 'pistol'); T.fireAt(T.head(c)); out.lockDbg = { arch: c?.event?.arch, state: c?.state, d: c && +c.pos.distanceTo(P.pos).toFixed(1), cur: W.cur, lock: W.lockT, refused: A.refused, cd: W.cd, jam: W.jamT, ammo: W.ammo.pistol, toast: document.querySelector('.toast, #toast')?.textContent }; g.advance(0.5);
    out.locked = W.lockT > 0 && W.cur === null; const lock = W.lockT;
    dispatchEvent(new KeyboardEvent('keydown', { key: 'r' })); out.cantCycle = W.cur === null;
    g.advance(lock + 1); dispatchEvent(new KeyboardEvent('keydown', { key: 'r' })); out.backAfter = W.cur === 'whip'; out.lockSec = +lock.toFixed(0); }
    for (const [arch, o] of [['grandma', {}], ['auntie', { fragile: true }], ['uncle', { fragile: true }]]) {
      const c = T.cust(arch, o); let confiscated = 0, shots = 0;
      for (const k of ['pistol', 'shotgun', 'knife', 'whip']) for (let i = 0; i < 4; i++) {
        W.debug('equip', k); if (W.lockT > 0) confiscated++; W.lockT = 0; W.debug('equip', k);
        T.fireAt(i % 2 ? T.head(c) : T.chest(c)); shots++; g.advance(0.3);
        if (W.lockT > 0) { confiscated++; W.lockT = 0; }
      }
      out.rows.push({ arch, fragile: s.react.isFragileCust(c), shots, confiscated, dead: !!c.dead, hp: c.wpHp ?? 2, inList: s.crowd.list.includes(c), down: s.react.mayhem.bodies.busy(c.person) });
    }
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
  check('霰彈槍流彈打不到站在前面的阿嬤', !r.stray.dead && r.stray.inList && r.stray.hp === 2);
  check('阿嬤沒收之後武器收走、R 拿不出來', r.locked && r.cantCycle, `鎖 ${r.lockSec} 秒` + (r.locked ? '' : JSON.stringify(r.lockDbg)));
  check('時間到了才拿得回來', r.backAfter);
  check('對弱勢的人按了 48 下：沒有人倒下、沒有「弱勢受傷」紀錄', r.ended === 0 && r.hurt === 0, `倒 ${r.ended}、hurt ${r.hurt}`);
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
  const a = await A1.evaluate(new Function(`const { g, s, A } = T; const ok = T.hunt(T.targets()[0]); g.advance(3); const goalBefore = (A.debug('eta', 30), g.advance(1), document.getElementById('goalText').textContent); A.debug('eta', 0); ${visit} return { ok, t, seen, goalBefore, phase: s.phase, kinds: T.kinds(), dbg: A.debug('state') };`));
  const aEnd = await ending(A1); await A1.context().close();
  const B1 = await open('police-clean');
  const b = await B1.evaluate(new Function(`const { g, s, A } = T; let n = 0; for (const c of T.targets().slice(0, 4)) { if (n < 2 && T.hunt(c)) n++; } g.advance(3); T.W.debug('equip', null); A.callGuard(true); let w = 0; while ((A.job || A.pending()) && w < 80) { g.advance(0.5); w += 0.5; } A.debug('eta', 30); g.advance(1); const goalBefore = document.getElementById('goalText').textContent; A.debug('eta', 0); ${visit} g.advance(2); return { n, t, seen, goalBefore, phase: s.phase, state: g.state(), level: s.police.level, kinds: T.kinds() };`));
  await B1.context().close();
  const C1 = await open('police-saw');
  const c = await C1.evaluate(new Function(`const { g, s, A } = T; T.hunt(T.targets()[0]); g.advance(3); T.W.debug('equip', null); A.callGuard(true); let w = 0; while ((A.job || A.pending()) && w < 80) { g.advance(0.5); w += 0.5; } A.debug('eta', 0); w = 0; while (!s.police.present && w < 30) { g.advance(0.5); w += 0.5; } g.advance(2); T.W.debug('equip', 'pistol'); T.P.pos.set(0, 0, -9); T.fireAt({ x: 0, y: 3, z: -13.9 }); let t = 0; while (T.alive() && t < 40) { g.advance(0.5); t += 0.5; } return { t, kinds: T.kinds() };`));
  const cEnd = await ending(C1); await C1.context().close();
  console.log('[員警到場]');
  check('快到之前提示條會講還有幾具', /警察快到了，還有 1 具/.test(a.goalBefore), a.goalBefore);
  check('到場時地上有人 → 帶走（arrested）', a.ok && a.seen && aEnd === 'arrested', `結局 ${aEnd}，${a.t} 秒` + (aEnd === 'arrested' ? '' : JSON.stringify([a.ok, a.dbg, a.kinds])));
  check('處理乾淨時提示條改口', /地上是乾淨的/.test(b.goalBefore), b.goalBefore);
  check('到場時已處理乾淨 → 巡一圈走人，繼續上班', b.n === 2 && b.seen && b.state === 'play' && b.phase === 'shift' && (b.kinds.wp_police_clean ?? 0) === 1 && !b.kinds.police_arrest, `從進門到離開 ${b.t} 秒`);
  check('在員警面前開槍 → 直接帶走', cEnd === 'arrested' && (c.kinds.police_arrest ?? 0) === 1, `結局 ${cEnd}`);
  notes.push(`員警巡一圈（進門到離開）${b.t} 秒`);
})());

// ---------- 5、6. 亂玩能撐多久 ----------
// 每 3 秒做一件事，武器輪著用：窗口有人就打窗口那位，沒有就走進大廳打等候的，再沒有就回櫃檯叫號。
// 弱勢的客人打不到，按一下之後讓他辦完離開。
// tidy：一有人倒下就叫警衛；警察快到或在場時先停手，等地上乾淨、人走了再繼續。
// rude：警察在場照開（預期直接被帶走）。其他玩法警察在場時不開槍。
const PACE = ([mode, cap]) => {
  const { g, s, P, W, A } = T, tidy = mode === 'tidy', rude = mode === 'rude';
  const order = ['pistol', 'shotgun', 'knife', 'pistol', 'whip', 'shotgun'];
  let t = 0, i = 0, fired = 0, maxFloor = 0, stuck = 0; const first = {};
  // 被阿嬤沒收就停手（空手按下去會變成丟東西）
  const press = (c, weapon) => { for (let n = 0; n < 3 && W.cur && !c.dead && s.crowd.list.includes(c); n++) { T.fireAt(weapon === 'pistol' ? T.head(c) : T.chest(c)); fired++; g.advance(0.35); t += 0.35; if (weapon === 'whip') break; } };
  while (T.alive() && s.phase === 'shift' && t < cap) {
    const k = A.cops, cop = s.police.present || k.state === 'onsite';
    const hush = (tidy && k.state === 'coming' && k.eta - A.clock < 45) || (cop && !rude);
    if (!hush) {
      const w = s.svc?.arrived ? s.svc.customer : null;
      const L = T.targets().filter((c) => c.state === 'waiting');
      const weapon = order[i++ % order.length];
      W.lockT = 0; W.debug('equip', weapon);
      if (w && s.react.isFragileCust(w)) { P.pos.set(0, 0, 1.05); if (stuck++ === 0) { T.fireAt(T.chest(w)); fired++; } else if (stuck > 3) { s.react.k.endService({}); stuck = 0; } }
      else if (w) { stuck = 0; P.pos.set(0, 0, 1.05); press(w, weapon); }
      else if (L.length && (!s.svc || i % 3 === 0)) { const c = L[Math.floor(Math.random() * L.length)]; P.pos.set(Math.max(-8, Math.min(8, c.pos.x + 0.9)), 0, Math.max(-13, Math.min(-1.4, c.pos.z + 0.9))); press(c, weapon); }
      else { P.pos.set(0, 0, 1.05); if (!s.svc) P.onAction('quick:call'); }
    } else { W.debug('equip', null); P.pos.set(0, 0, 1.05); }
    if (tidy && A.pending()) A.callGuard(false);
    g.advance(3, 1 / 20); t += 3;
    maxFloor = Math.max(maxFloor, A.visible());
    for (const e of s.ledger.timeline) if (first[e.kind] === undefined) first[e.kind] = Math.round(t);
  }
  return { t: Math.round(t), fired, maxFloor, phase: s.phase, minutes: +s.minutes.toFixed(1), count: { ...A.count }, boss: s.bossLevel, police: s.police.level, served: s.s.served, first, kinds: T.kinds(), jobs: (A.jobLog ?? []).map((j) => j.sec),
    cops: s.ledger.timeline.filter((e) => /police|wp_report/.test(e.kind)).map((e) => `${e.kind}:${e.text}`) };
};
const paceRows = [];
async function pace(label, mode, { chill = false, cap = 640 } = {}) {
  const page = await open(label, { chill });
  const r = await page.evaluate(PACE, [mode, cap]);
  let end = null;
  if (r.phase === 'ended') end = await ending(page);
  paceRows.push({ label, mode, chill, ...r, end });
  await page.context().close();
}
if (want('pace')) {
  for (let i = 0; i < RUNS; i++) jobs.push(pace(`一般・不收屍 #${i + 1}`, 'dirty'));
  jobs.push(pace('一般・會收屍', 'tidy'));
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
  const dirty = paceRows.filter((r) => r.mode === 'dirty'), tidy = paceRows.find((r) => r.mode === 'tidy'), rude = paceRows.find((r) => r.mode === 'rude' && !r.chill), chill = paceRows.find((r) => r.chill);
  const closed = (r) => r.phase !== 'shift' && r.phase !== 'ended' && r.minutes >= 930;
  if (dirty.length) {
    const ts = dirty.map((r) => r.t), avg = Math.round(ts.reduce((a, b) => a + b, 0) / ts.length);
    check('一般模式不收屍：平均 300 秒以上、最短 180 秒以上', avg >= 300 && Math.min(...ts) >= 180, `平均 ${avg}、最短 ${Math.min(...ts)}、最長 ${Math.max(...ts)}；結局 ${dirty.map((r) => r.end ?? r.phase).join('、')}`);
    check('不收屍的都是被員警帶走', dirty.every((r) => r.end === 'arrested'), dirty.map((r) => r.end ?? r.phase).join('、'));
  }
  if (tidy) {
    check('一般模式會收屍：撐到打烊', closed(tidy), `到 ${tidy.t} 秒、${tidy.phase}，倒 ${tidy.count.ended}、保管 ${tidy.count.kept}，員警來 ${tidy.kinds.police_visit ?? 0} 次`);
    if (tidy.jobs.length) notes.push(`會收屍那一局警衛跑了 ${tidy.jobs.length} 趟，每趟 ${Math.min(...tidy.jobs)}～${Math.max(...tidy.jobs)} 秒，地上最多同時 ${tidy.maxFloor} 位`);
  }
  if (rude) { check('在員警面前照開：被帶走', rude.end === 'arrested', `${rude.t} 秒，${rude.cops.at(-1)}`); notes.push(`警察在場照開槍：${rude.t} 秒被帶走（例行巡簽大約 120 秒就會來，這是「當面開槍直接帶走」造成的，不算在不收屍的平均裡）`); }
  if (chill) {
    check('襄理請假：不收屍、當面開槍也玩到 15:30', closed(chill), `到 ${chill.t} 秒、${chill.phase}，倒 ${chill.count.ended}`);
    check('襄理請假：員警只唸不抓', !chill.kinds.police_arrest && chill.police < 3, `到場 ${chill.kinds.police_visit ?? 0} 次、唸 ${chill.kinds.wp_police_scold ?? 0} 次`);
  }
}
for (const n of notes) console.log('　' + n);
console.log(`\nJS 錯誤：${errors.length ? '\n' + errors.join('\n') : '沒有'}`);
if (errors.length) fails.push('有 JS 錯誤');
console.log(`花了 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
if (fails.length) { console.log(`\n✗ 沒過 ${fails.length} 項：\n- ` + fails.join('\n- ')); process.exit(1); }
console.log('\n✓ 全部通過');
