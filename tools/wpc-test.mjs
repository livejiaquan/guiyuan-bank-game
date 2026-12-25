// WP-C 情境測試（珮珮姐、便當、2 號窗口）：手機直式，實際跑完每個情境、各截一張圖、印出 ledger。
// 引擎是 Chromium 模擬手機尺寸與觸控，不是真的 Safari；語音在無頭瀏覽器播不出來，所以把 voice.say 換成只記錄＋上字幕。
// node tools/wpc-test.mjs [url] [outDir]　（ONLY=1,5 只跑某幾個情境；SEED=34 把每個情境的亂數種子都換成這個，用來確認不是剛好過）
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const base = process.argv[2] ?? 'http://localhost:5183/';
const out = process.argv[3] ?? path.join(os.tmpdir(), 'wpC');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const check = (name, ok, info = '') => { checks.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, info); };
const allErrors = [];
const only = process.env.ONLY?.split(','); // ONLY=1,5 只跑某幾個情境
const want = (id) => !only || only.includes(id);

async function open(seed) {
  if (process.env.SEED) seed = +process.env.SEED;
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  page.on('pageerror', (e) => allErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|AudioContext/.test(m.text())) allErrors.push('console: ' + m.text()); });
  await page.addInitScript((sd) => { let a = sd; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, seed);
  await page.goto(base + '?shot=play&absurd=none', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.phase === 'shift', null, { timeout: 60000 });
  await page.evaluate(() => {
    const g = window.__game, s = g.shift;
    window.__said = [];
    s.voice.say = (o) => { const text = o.text ?? `[${o.group}]`; window.__said.push(`${o.name ?? ''}：${text}`); s.hud.subtitle(o.name ?? '', text, 3); };
    s.errandCd = 1e9; // 這支測試不測外場任務
    // 前提：手機開場那 1.6 秒「先看大廳、再把視線帶到叫號鈕」已經結束。
    // 不設的話它會在開場後 1.6 秒左右自己轉鏡頭——機器忙的時候剛好撞上測試轉鏡頭的那一格（情境 5 對著珮珮姐點一下就會點空）
    s.introT = 0;
    g.advance(0.5);
  });
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
  const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await wait(60); await touch('touchEnd', []); };
  const adv = (sec) => page.evaluate((t) => window.__game.advance(t), sec);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const goal = () => ev(() => document.getElementById('goalText').textContent);
  const counts = () => ev(() => ({ ...window.__game.shift.ledger.counts }));
  // 點現在發光的目標；不在畫面上就點上方提示條（會自動走過去／轉過去）
  const tapMark = async () => {
    const m = await ev(() => window.__game.shift.markScreen);
    if (m?.onScreen) { await tap(m.x, m.y); return 'mark'; }
    const r = await ev(() => { const e = document.getElementById('goal'); const b = e.getBoundingClientRect(); return e.classList.contains('tap') ? [b.left + b.width / 2, b.top + b.height / 2] : null; });
    if (r) { await tap(r[0], r[1]); return 'goal'; }
    return 'none';
  };
  // 把鏡頭轉向某個世界座標，回傳準星指到的東西
  const lookAt = (p) => ev((q) => { const g = window.__game, P = g.player; P.guideT = 0; const dx = q[0] - P.pos.x, dz = q[2] - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q[1] - 1.62, Math.hypot(dx, dz)); g.advance(0.06); return g.shift.hover?.id ?? null; }, p);
  const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
  // 從自己座位往 2 號看會被桌上螢幕擋住：往後站一步、側過去拍，拍完站回原位
  const shotW2 = async (name, look = [-3, 1.1, -0.9]) => {
    const keep = await ev(() => { const P = window.__game.player; return [P.pos.x, P.pos.z, P.yaw, P.pitch]; });
    await ev(() => window.__game.player.pos.set(-2.2, 0, 3.5));
    await lookAt(look);
    await page.screenshot({ path: `${out}/${name}.png` });
    await ev((k) => { const P = window.__game.player; P.pos.set(k[0], 0, k[1]); P.yaw = k[2]; P.pitch = k[3]; }, keep);
  };
  const report = async (title) => {
    const r = await ev(() => { const s = window.__game.shift; return { tl: s.ledger.report.filter((e) => e.text).map((e) => `${String(Math.floor(e.min / 60)).padStart(2, '0')}:${String(Math.floor(e.min % 60)).padStart(2, '0')} ${e.kind}${e.boss ? `(boss ${e.boss})` : ''}｜${e.text}`), said: window.__said, counts: s.ledger.counts }; });
    console.log(`\n── ${title}：ledger.report ──\n` + r.tl.join('\n'));
    console.log('── 說了什麼 ──\n' + r.said.join('\n'));
    console.log('── 次數 ── ' + JSON.stringify(r.counts) + '\n');
  };
  return { page, ctx, tap, adv, ev, goal, counts, tapMark, lookAt, shot, shotW2, report };
}

// 等珮珮姐人在位子上（她可能正好去倒水）
// 讓珮珮姐繼續滑手機（這幾秒她不會自己叫號）。她不在位子上或手上有客人就不動她
const peipeiHold = (T) => T.ev(() => { const p = window.__game.shift.peipei; if (p.present && !p.cust && p.line2.length === 0) { p.debug('idle'); return true; } return false; });
// 等珮珮姐人在位子上、而且手上沒有客人，然後讓她滑手機。
// 用在「請洽 2 號，她直接收下」的情境：她手上有人的話，請過去的那位只會排在後面，是另一種狀況
async function peipeiFree(T) {
  for (let i = 0; i < 160; i++) { if (await peipeiHold(T)) return true; await T.adv(0.5); }
  return false;
}
// 等襄理回到辦公室（上一趟巡櫃走完）
async function bossHome(T) { for (let i = 0; i < 160; i++) { if (await T.ev(() => window.__game.shift.bossState === 'office')) return true; await T.adv(0.5); } return false; }
async function peipeiHere(T) { for (let i = 0; i < 120; i++) { if (await T.ev(() => window.__game.shift.peipei.present)) return true; await T.adv(0.5); } return false; }
// 叫一位客人到 3 號（不是衝刺哥），等他走到
// tick：客人走過來的每一步要順便做的事（例如讓珮珮姐繼續滑手機）
async function callOne(T, tick) {
  await T.ev(() => window.__game.player.onAction('quick:call'));
  for (let i = 0; i < 60; i++) { await T.adv(0.5); if (tick) await tick(); if (await T.ev(() => window.__game.shift.svc?.arrived)) break; }
  // 客人一到先等你開口：選之前「洽 2 號」那幾顆是灰的，按了沒有用。照玩家的做法點第一句
  for (let i = 0; i < 40; i++) {
    const b = await T.ev(() => { const s = window.__game.shift, e = document.querySelector('#sceneSay.open .say:not(:disabled):not(.mine):not(.gone)'); if (!s.svc) return null; const q = e?.getBoundingClientRect(); return { on: !!s.react.greet?.on, at: q && q.width ? [q.left + q.width / 2, q.top + q.height / 2] : null }; });
    if (!b?.on) break;
    if (b.at) await T.tap(b.at[0], b.at[1]);
    await T.adv(0.3); if (tick) await tick();
  }
  return T.ev(() => { const s = window.__game.shift; return s.svc?.arrived ? s.svc.customer.number : null; });
}
// 叫號前先講好下一位是哪一種客人，再走真的叫號流程（不瞬移）。
// 不設的話，第一位是誰要看亂數抽到哪——而 three.js 每畫到一個新角色就會用掉幾次亂數，
// 所以只要開場鏡頭、場景或角色數量一改，固定種子抽到的人就跟著換。
// kind：'ordinary' 一般客人（不是衝刺型、不是要保護的、不是眼眶紅的那種）；'rusher' 衝刺型（設計上就是不肯去 2 號）
async function nextIs(T, kind) {
  return T.ev((k) => {
    const s = window.__game.shift;
    const c = s.crowd.list.filter((x) => x.state === 'waiting' || x.state === 'entering').sort((x, y) => x.number - y.number)[0];
    if (!c) return null;
    const soft = (e) => !!e.protected || !!e.kind /* 日常的好人：被推去 2 號也不客訴，不是這裡要測的 */ || e.arch === 'grandma' || /眼眶紅紅的|快哭出來/.test(e.emo ?? '') || e.cat === '關懷提問與阻詐';
    const ok = k === 'rusher' ? (e) => e.arch === 'rusher' && !soft(e) : (e) => e.arch !== 'rusher' && !soft(e);
    if (!ok(c.event)) c.event = s.deck.events.find(ok); // 原本就符合的不動；不符合才換成事件庫裡第一筆符合的
    s.tutorialPicked = true; // 不要「第一位當教學」那次重抽，不然上面設好的又被換掉
    return { number: c.number, id: c.event.id, arch: c.event.arch, protected: !!c.event.protected };
  }, kind);
}

// ═══ 1. 擺牌 → 走到後面 → 微波 → 吃 → 回來 ═══
if (want('1')) {
  const T = await open(11);
  // 會不會把單子塞過來看是誰：體貼的人只說「你先吃」。等著的人全換成不耐煩的，這裡才測得到「塞單子」
  await T.ev(() => { const s = window.__game.shift, hot = s.deck.events.filter((e) => !e.kind && !e.protected && e.arch !== 'grandma' && /一臉不耐煩|理直氣壯/.test(e.emo ?? '')); s.crowd.list.forEach((c, i) => { c.event = { ...hot[i % hot.length] }; }); });
  await T.ev(() => window.__game.player.onAction('quick:pause'));
  await T.adv(0.4);
  let c = await T.counts();
  check('1 按「暫停受理」：牌子擺出去、ledger 有 pause_sign', c.pause_sign === 1 && await T.ev(() => window.__game.shift.lunch.sign.up));
  check('1 提示改成去茶水間', /茶水間/.test(await T.goal()), await T.goal());
  const how = await T.tapMark();
  for (let i = 0; i < 40; i++) { await T.adv(0.3); if (await T.ev(() => window.__game.shift.lunch.nearPantry)) break; }
  await T.adv(1.2);
  check('1 點提示條自動走到茶水間', await T.ev(() => window.__game.shift.lunch.nearPantry), `點的是 ${how}；位置 ${await T.ev(() => window.__game.player.pos.toArray().map((v) => +v.toFixed(2)))}`);
  check('1 便當是冰的，提示先微波', /冰的/.test(await T.goal()), await T.goal());
  // 沒微波就想吃：吃不到
  await T.ev(() => window.__game.shift.lunch.useBento());
  check('1 冰的吃不到', await T.ev(() => window.__game.shift.lunch.bites === 0));
  let via = await T.tapMark(); await T.adv(0.3);
  if (!(await T.ev(() => window.__game.shift.lunch.where === 'microwave'))) { via = 'key'; await T.ev(() => window.__game.player.onAction('quick:pause')); await T.adv(0.3); }
  check('1 便當進微波爐，真的在轉', await T.ev(() => { const l = window.__game.shift.lunch; return l.where === 'microwave' && l.heat > 3; }), `用 ${via}`);
  await T.adv(2);
  await T.shot('1a-microwave');
  await T.adv(6);
  check('1 叮：便當熱了，提示拿出來', await T.ev(() => window.__game.shift.lunch.temp === 'hot') && /拿出來/.test(await T.goal()), await T.goal());
  via = await T.tapMark(); await T.adv(0.5);
  if (await T.ev(() => window.__game.shift.lunch.where === 'microwave')) { via = 'key'; await T.ev(() => window.__game.player.onAction('quick:pause')); await T.adv(0.5); }
  check('1 拿出來放桌上', await T.ev(() => window.__game.shift.lunch.where === 'table'), `用 ${via}`);
  await T.adv(1.6);
  let tapped = 0;
  for (let i = 0; i < 12; i++) {
    if (await T.ev(() => window.__game.shift.lunch.done)) break;
    const r = await T.tapMark(); if (r === 'mark') tapped++; else await T.ev(() => window.__game.player.onAction('quick:pause'));
    await T.adv(1.5);
    if (await T.ev(() => window.__game.shift.lunch.bites === 2)) await T.shot('1b-eating');
  }
  c = await T.counts();
  check('1 一口一口吃完（5 口）', c.bento_bite === 5 && c.bento_done === 1, `bento_bite=${c.bento_bite}，其中用手指點便當 ${tapped} 次`);
  check('1 吃完提示回去收牌子', /牌子/.test(await T.goal()), await T.goal());
  await T.tapMark();
  for (let i = 0; i < 40; i++) { await T.adv(0.3); if (await T.ev(() => window.__game.shift.lunch.atDesk && window.__game.player.pos.distanceTo(window.__game.branch.anchors.playerSpot) < 0.3)) break; }
  check('1 自動走回 3 號座位', await T.ev(() => window.__game.shift.lunch.atDesk));
  // 塞單子的人座位有遠有近，可能你吃完他才走到：牌子還擺著，最多再等 20 秒
  for (let i = 0; i < 40; i++) { c = await T.counts(); if (c.pause_intrude || c.pause_wait) break; await T.adv(0.5); }
  check('1 牌子擺著，還是有人把繳費單塞過來', (c.pause_intrude ?? 0) + (c.pause_wait ?? 0) >= 1, `pause_intrude=${c.pause_intrude ?? 0} pause_wait=${c.pause_wait ?? 0}`);
  // 如果還有人把單子塞在牌子上：收下（手還油油的）
  let it = await T.ev(() => { const i = window.__game.shift.lunch.intruder; return i ? { stage: i.stage, kind: i.kind, bill: i.bill?.position.toArray() ?? null } : null; });
  if (!it || it.stage !== 1) { for (let i = 0; i < 160; i++) { await T.adv(0.5); it = await T.ev(() => { const i2 = window.__game.shift.lunch.intruder; return i2 ? { stage: i2.stage, kind: i2.kind, bill: i2.bill?.position.toArray() ?? null } : null; }); if (it?.stage === 1 && it.bill) break; } }
  if (it?.bill) {
    const hov = await T.lookAt([it.bill[0], it.bill[1] + 0.05, it.bill[2]]);
    await T.shot('1c-bill-over-sign');
    await T.ev(() => window.__game.player.onAction('use'));
    await T.adv(3); await wait(700); await T.adv(1);
    c = await T.counts();
    check('1 準星對到塞過來的繳費單、收下', hov === 'lunch_bill' && c.pause_served === 1, `hover=${hov}`);
    check('1 手上有油：傳票沾到滷汁，軋帳時會算', c.grease_slip >= 1 && await T.ev(() => window.__game.shift.ledger.auditHooks.length >= 1), `auditHooks → ${await T.ev(() => JSON.stringify(window.__game.shift.ledger.auditHooks.map((f) => f())))}`);
  } else check('1 等到有人把繳費單塞過來', false, JSON.stringify(it));
  await T.ev(() => window.__game.player.onAction('quick:pause'));
  check('1 收起牌子', await T.ev(() => !window.__game.shift.lunch.sign.up));
  await T.report('情境 1 午餐');
  await T.ctx.close();
}

// ═══ 1b. 放太久又冷了 → 再微波一次；抽屜；肚子叫 ═══
if (want('1b')) {
  const T = await open(12);
  await T.adv(50);
  let c = await T.counts();
  check('1b 沒吃東西：肚子叫（ledger growl）', c.growl >= 1, `growl=${c.growl}`);
  await T.ev(() => { const g = window.__game, l = g.shift.lunch; l.togglePause(); g.player.pos.copy(l.P.spot); l.useMicrowave(); });
  await T.adv(7); await T.ev(() => window.__game.shift.lunch.useMicrowave()); await T.adv(0.3);
  await T.ev(() => window.__game.shift.lunch.useBento()); await T.adv(1.5);
  await T.ev(() => { const g = window.__game; g.player.pos.copy(g.branch.anchors.playerSpot); });
  await T.adv(60);
  c = await T.counts();
  check('1b 離開太久便當又冷了', c.bento_cold === 1 && await T.ev(() => window.__game.shift.lunch.temp === 'cold'));
  await T.ev(() => { const g = window.__game, l = g.shift.lunch; g.player.pos.copy(l.P.spot); l.useBento(); l.useMicrowave(); });
  c = await T.counts();
  check('1b 要再微波第二次', c.microwave === 2 && await T.ev(() => window.__game.shift.ledger.report.some((e) => /微波第 2 次/.test(e.text))));
  // 抽屜：兩片蘇打餅、果凍、胃藥
  await T.ev(() => { const g = window.__game; g.player.pos.copy(g.branch.anchors.playerSpot); if (g.shift.lunch.sign.up) g.shift.lunch.togglePause(); });
  for (let i = 0; i < 5; i++) { await T.ev(() => window.__game.player.onAction('quick:drawer')); await T.adv(1.6); }
  c = await T.counts();
  check('1b 抽屜：蘇打餅 ×2 → 果凍 → 胃藥 → 空', c.cracker === 2 && c.jelly === 1 && c.meds === 1, JSON.stringify({ cracker: c.cracker, jelly: c.jelly, meds: c.meds }));
  await T.report('情境 1b 又冷了／抽屜');
  await T.ctx.close();
}

// ═══ 2. 請洽 2 號：人情帳好 ═══
if (want('2')) {
  const T = await open(21);
  await T.ev(() => window.__game.shift.peipei.debug('mood', 30));
  const who = await nextIs(T, 'ordinary');
  const n = await callOne(T);
  check('2 前提：叫到的是一般客人（不是衝刺型、不是要保護的）', await T.ev(() => { const e = window.__game.shift.svc?.event; return !!e && e.arch !== 'rusher' && !e.protected; }), `A${n} ${who?.id} ${who?.arch}`);
  await T.adv(1.5); await peipeiHere(T);
  await T.ev(() => window.__game.player.onAction('quick:shove'));
  let ok = false; // 她手上有別人時，客人會先排在後面
  for (let i = 0; i < 30; i++) { await T.adv(0.4); if (await T.ev(() => { const p = window.__game.shift.peipei; return (p.state === 'serve' && !!p.cust?.shoved) || p.line2.some((x) => x.shoved); })) { ok = true; break; } }
  check('2 態度好：客人真的走去 2 號，她收下來辦', ok && await T.ev(() => window.__game.shift.svc === null), `A${n}；${await T.ev(() => window.__said.slice(-2).join(' / '))}`);
  await T.adv(2);
  await T.shotW2('2-shove-warm');
  for (let i = 0; i < 70; i++) { await T.adv(1); if ((await T.counts()).shove_done) break; }
  const c = await T.counts();
  check('2 客人在 2 號辦完離開（沒有客訴）', c.shove_done === 1 && !c.complaint, JSON.stringify({ shove: c.shove, shove_done: c.shove_done, complaint: c.complaint ?? 0 }));
  await T.report('情境 2 請洽 2 號（好）');
  await T.ctx.close();
}

// ═══ 3. 請洽 2 號：人情帳壞 ═══
if (want('3')) {
  const T = await open(31);
  await T.ev(() => window.__game.shift.peipei.debug('mood', -30));
  const who = await nextIs(T, 'ordinary');
  const n = await callOne(T);
  check('3 前提：叫到的是一般客人（不是衝刺型、不是要保護的）', await T.ev(() => { const e = window.__game.shift.svc?.event; return !!e && e.arch !== 'rusher' && !e.protected; }), `A${n} ${who?.id} ${who?.arch}`);
  await T.adv(1.5); await peipeiHere(T);
  await T.ev(() => window.__game.player.onAction('quick:shove'));
  for (let i = 0; i < 40; i++) { await T.adv(0.4); if ((await T.counts()).bounce) break; }
  for (let i = 0; i < 30; i++) { await T.adv(0.5); if (await T.ev(() => window.__game.shift.crowd.list.some((x) => x.bounced && x.state === 'waiting'))) break; }
  await T.adv(0.6); await T.lookAt([0.55, 1.35, -1.75]); await T.shot('3-shove-cold');
  let c = await T.counts();
  check('3 態度差：她不收，客人被趕回 3 號', c.bounce === 1, `${await T.ev(() => window.__said.slice(-3).join(' / '))}`);
  check('3 客人當場客訴被踢皮球', c.complaint === 1 && await T.ev(() => /踢皮球/.test(window.__game.shift.ledger.complaints[0]?.text ?? '')));
  const back = await callOne(T);
  check('3 再叫號，來的就是剛剛那位', await T.ev(() => window.__game.shift.svc?.customer.bounced === true), `原本 A${n}，換號後叫到 A${back}`);
  // 推到第三個：她直接跟襄理告狀
  await T.ev(() => { const s = window.__game.shift; s.peipei.debug('mood', 0); s.peipei.shoves = 2; });
  await T.adv(1); await peipeiHere(T); await T.ev(() => window.__game.player.onAction('quick:shove'));
  for (let i = 0; i < 40; i++) { await T.adv(0.4); if ((await T.counts()).peipei_tattle) break; }
  c = await T.counts();
  check('3 推到第三個：她跟襄理告狀（ledger 帶 boss）', c.peipei_tattle >= 1 && await T.ev(() => window.__game.shift.ledger.report.some((e) => e.kind === 'peipei_tattle' && e.boss === 2)));
  await T.report('情境 3 請洽 2 號（壞）');
  await T.ctx.close();
}

// ═══ 3b. 普通：她收了，但等一下把她的客人指來 3 號 ═══
if (want('3b')) {
  const T = await open(33);
  // 這個情境的前提寫清楚：一般客人；她在位子上、手上沒客人、心情普通（不好不壞）。
  // 先等她有空再叫號，客人走過來這段讓她繼續滑手機——不然客人到了才等她，等太久客人會自己走掉
  const who = await nextIs(T, 'ordinary');
  await T.ev(() => window.__game.shift.peipei.debug('mood', 0));
  await peipeiFree(T);
  const n = await callOne(T, () => peipeiHold(T));
  check('3b 前提：叫到的是一般客人（不是衝刺型、不是要保護的）', await T.ev(() => { const e = window.__game.shift.svc?.event; return !!e && e.arch !== 'rusher' && !e.protected; }), `A${n} ${who?.id} ${who?.arch}`);
  await T.adv(1.5);
  const free = await peipeiHold(T);
  check('3b 前提：珮珮姐在位子上、手上沒客人、心情普通，客人還在 3 號', free && await T.ev((num) => { const s = window.__game.shift; return s.peipei.mood === 'flat' && s.svc?.arrived === true && s.svc.customer.number === num; }, n),
    await T.ev(() => { const s = window.__game.shift, p = s.peipei; return `她：${p.state}、心情 ${p.mood}、手上 ${p.cust ? 'A' + p.cust.number : '沒人'}；3 號：${s.svc ? 'A' + s.svc.customer.number : '沒人'}`; }));
  await T.ev(() => window.__game.player.onAction('quick:shove'));
  for (let i = 0; i < 60; i++) { await T.adv(1); if ((await T.counts()).shove_done) break; }
  check('3b 普通：她碎念但收下、辦完', (await T.counts()).shove_done === 1, await T.ev(() => window.__said.filter((x) => /珮珮/.test(x)).slice(-2).join(' / ')));
  await wait(700);
  for (let i = 0; i < 120; i++) { await T.adv(1); if ((await T.counts()).peipei_dump) break; }
  check('3b 之後她還你一筆：把她的客人指來 3 號', (await T.counts()).peipei_dump === 1, await T.ev(() => window.__said.filter((x) => /3 號比較|隔壁/.test(x)).join(' / ')));
  await T.report('情境 3b 請洽 2 號（普通 → 還你一筆）');
  await T.ctx.close();
}

// ═══ 3c. 衝刺型客人：按「請洽 2 號」他不走（刻意設計） ═══
if (want('3c')) {
  const T = await open(35);
  const who = await nextIs(T, 'rusher');
  const n = await callOne(T);
  check('3c 前提：叫到的是衝刺型客人', await T.ev(() => window.__game.shift.svc?.event.arch === 'rusher'), `A${n} ${who?.id}`);
  await T.adv(1.5); await peipeiHere(T);
  const before = await T.ev(() => window.__said.length);
  await T.ev(() => window.__game.player.onAction('quick:shove'));
  await T.adv(3);
  await T.lookAt([0.55, 1.35, -1.75]); await T.shot('3c-rusher-refuses');
  const c = await T.counts();
  check('3c 衝刺型：他留在 3 號，沒有被請走', await T.ev((num) => { const s = window.__game.shift; return s.svc?.arrived === true && s.svc.customer.number === num && s.svc.customer.state === 'at_window'; }, n) && !c.shove && !c.bounce,
    `次數 ${JSON.stringify({ shove: c.shove ?? 0, bounce: c.bounce ?? 0 })}`);
  check('3c 衝刺型：他當場說不要去 2 號', await T.ev((b) => window.__said.slice(b).some((x) => /不要去 2 號/.test(x)), before), await T.ev((b) => window.__said.slice(b).join(' / '), before));
  check('3c 衝刺型：不算推給珮珮姐（她那邊沒有多記一筆）', await T.ev(() => window.__game.shift.peipei.shoves === 0 && window.__game.shift.s.shoves === 0));
  await T.report('情境 3c 請洽 2 號（衝刺型不走）');
  await T.ctx.close();
}

// ═══ 3d. 她手上有客人時請人過去：那位排在後面；她把自己的客人指來 3 號之後，要接著辦排隊的那位 ═══
if (want('3d')) {
  const T = await open(37);
  // 前提：一般客人；她心情普通、留在座位上，而且正在辦她自己叫的客人
  const who = await nextIs(T, 'ordinary');
  await T.ev(() => { const p = window.__game.shift.peipei; p.debug('mood', 0); p.debug('seated', true); });
  // 客人走向 3 號這段讓她留在座位、不要自己先叫一位：不然 3 號的客人要多等她辦完一整輪，會等到走掉
  await peipeiFree(T);
  const n = await callOne(T, () => peipeiHold(T));
  check('3d 前提：叫到的是一般客人（不是衝刺型、不是要保護的）', await T.ev(() => { const e = window.__game.shift.svc?.event; return !!e && e.arch !== 'rusher' && !e.protected; }), `A${n} ${who?.id} ${who?.arch}`);
  await peipeiFree(T);
  const called = await T.ev(() => window.__game.shift.peipei.debug('call'));
  for (let i = 0; i < 60; i++) { if (await T.ev(() => { const p = window.__game.shift.peipei; return p.state === 'serve' && !!p.cust?.own2; })) break; await T.adv(0.5); }
  const own = await T.ev(() => window.__game.shift.peipei.cust?.number ?? null);
  check('3d 前提：珮珮姐正在辦她自己叫的客人、心情普通，3 號的客人還在', called === true && await T.ev((num) => { const s = window.__game.shift, p = s.peipei; return p.state === 'serve' && !!p.cust?.own2 && !p.cust.shoved && p.line2.length === 0 && p.mood === 'flat' && s.svc?.arrived === true && s.svc.customer.number === num; }, n),
    await T.ev(() => { const s = window.__game.shift, p = s.peipei; return `她：${p.state}、心情 ${p.mood}、手上 ${p.cust ? 'A' + p.cust.number : '沒人'}；3 號：${s.svc ? 'A' + s.svc.customer.number : '沒人'}`; }));
  await T.ev(() => window.__game.player.onAction('quick:shove'));
  for (let i = 0; i < 30; i++) { await T.adv(0.4); if (await T.ev(() => window.__game.shift.peipei.line2.length > 0)) break; }
  check('3d 她手上有人：請過去的那位排在後面', await T.ev((num) => { const p = window.__game.shift.peipei; return p.line2.length === 1 && p.line2[0].number === num; }, n), await T.ev(() => window.__said.filter((x) => /珮珮/.test(x)).slice(-1).join('')));
  for (let i = 0; i < 60; i++) { await T.adv(0.5); if ((await T.counts()).peipei_dump) break; }
  check('3d 她還你一筆：把自己的客人指來 3 號', (await T.counts()).peipei_dump === 1 && await T.ev((o) => window.__game.shift.ledger.report.some((e) => e.kind === 'peipei_dump' && e.who === `A${o}`), own), `她的客人 A${own}`);
  // 指走那一刻 2 號已經叫過幾次號、辦完幾位（她在這之前自己叫的不算插隊）
  const calls2 = () => T.ev(() => window.__said.filter((x) => /叫號廣播.*2號櫃檯/.test(x)).length);
  const at = { calls: await calls2(), served: (await T.counts()).w2_served ?? 0 };
  // 指走之後馬上看：她要接排隊的那位，不是回去滑手機
  await T.adv(0.5);
  check('3d 指走自己的客人後，馬上接排隊的那位（沒有先滑手機）', await T.ev((num) => { const p = window.__game.shift.peipei; return p.state === 'serve' && p.cust?.number === num; }, n),
    await T.ev(() => { const p = window.__game.shift.peipei; return `她：${p.state}、手上 ${p.cust ? 'A' + p.cust.number : '沒人'}、排隊 ${p.line2.map((c) => 'A' + c.number).join(' ') || '沒人'}`; }));
  // 請過去的客人她辦 14～20 秒；給 30 秒
  for (let i = 0; i < 30; i++) { await T.adv(1); if ((await T.counts()).shove_done) break; }
  await T.shotW2('3d-queued-served');
  check('3d 排隊的那位接著被辦完（沒有被晾在 2 號）', (await T.counts()).shove_done === 1 && await T.ev((num) => window.__game.shift.ledger.report.some((e) => e.kind === 'shove_done' && e.text.includes(`A${num} `)), n),
    await T.ev((num) => { const s = window.__game.shift, c = s.crowd.list.find((x) => x.number === num); return c ? `A${num} 還在場內：${c.state}；她：${s.peipei.state}、排隊 ${s.peipei.line2.length} 人` : `A${num} 已離開`; }, n));
  check('3d 指走之後到辦完之間沒有別的客人插到前面（2 號沒有再叫號、沒有先辦完別人）', ((await T.counts()).w2_served ?? 0) === at.served && await calls2() === at.calls,
    `指走時 2 號叫過 ${at.calls} 次號、辦完 ${at.served} 位；現在 ${await calls2()} 次、${(await T.counts()).w2_served ?? 0} 位`);
  check('3d 辦完後 2 號沒有人排著', await T.ev(() => window.__game.shift.peipei.line2.length === 0));
  await T.report('情境 3d 請洽 2 號（她手上有人 → 排隊 → 還你一筆 → 接著辦）');
  await T.ctx.close();
}

// ═══ 4. 珮珮姐辦到一半去洗手間，她的客人轉來 3 號 ═══
if (want('4')) {
  const T = await open(41);
  const called = await T.ev(() => window.__game.shift.peipei.debug('call'));
  for (let i = 0; i < 60; i++) { await T.adv(0.5); if (await T.ev(() => window.__game.shift.peipei.state === 'serve')) break; }
  check('4 她會自己叫號辦客人（客人從等候區走到 2 號）', called && await T.ev(() => window.__game.shift.peipei.state === 'serve'), await T.ev(() => window.__said.filter((x) => /2 號櫃檯/.test(x)).join(' / ')));
  await T.ev(() => window.__game.shift.peipei.debug('toilet'));
  for (let i = 0; i < 60; i++) { await T.adv(0.5); if (await T.ev(() => window.__game.shift.peipei.gone)) break; }
  check('4 她辦到一半走出員工門', await T.ev(() => window.__game.shift.peipei.gone && !window.__game.shift.coworker.group.visible));
  for (let i = 0; i < 60; i++) { await T.adv(0.5); if ((await T.counts()).orphan) break; }
  await T.adv(3.5);
  await T.lookAt([-1.2, 1.35, -1.6]);
  await T.shot('4-orphan-to-3');
  check('4 2 號的客人等不到人，走來 3 號', (await T.counts()).orphan === 1, await T.ev(() => window.__said.slice(-3).join(' / ')));
  await T.ev(() => { const g = window.__game; g.player.yaw = 0; g.player.pitch = -0.2; });
  await callOne(T);
  check('4 叫號叫到的就是他', await T.ev(() => window.__game.shift.svc?.customer.from2 === true));
  for (let i = 0; i < 80; i++) { await T.adv(0.5); if ((await T.counts()).cover_peipei) break; }
  check('4 她回來發現你幫她收了：記你一筆好的', (await T.counts()).cover_peipei === 1 && await T.ev(() => window.__game.shift.peipei.score >= 15), `人情帳 ${await T.ev(() => window.__game.shift.peipei.score)}；${await T.ev(() => window.__said.filter((x) => /謝啦/.test(x)).join(' / '))}`);
  await T.report('情境 4 洗手間');
  await T.ctx.close();
}

// ═══ 5. 跟團購 → 外送員進來 ═══
if (want('5')) {
  const T = await open(51);
  await T.ev(() => window.__game.shift.peipei.debug('tea'));
  await T.adv(1);
  const hov = await T.lookAt([-3, 1.2, 1.15]);
  const label = await T.ev(() => document.getElementById('hint')?.textContent ?? '');
  await T.ev(() => window.__game.player.onAction('use'));
  await T.adv(1);
  let c = await T.counts();
  check('5 她問下午茶，準星對著她點一下＝跟一杯', hov === 'coworker' && c.tea_join === 1, `hover=${hov} 提示「${label.trim()}」；${await T.ev(() => window.__said.slice(-2).join(' / '))}`);
  await T.ev(() => { const g = window.__game; g.player.yaw = 0.5; g.player.pitch = -0.15; });
  let seen = false;
  for (let i = 0; i < 260; i++) {
    await T.adv(0.5);
    const d = await T.ev(() => { const p = window.__game.shift.peipei; return p.delivery ? { z: p.delivery.person.group.position.z, bag: !!p.bag } : null; });
    if (d && !seen && d.bag) { seen = true; await T.adv(1.2); await T.shotW2('5-delivery', [-2.7, 1.1, -1.0]); }
    if ((await T.counts()).tea_arrive && !d) break;
  }
  c = await T.counts();
  const mins = await T.ev(() => { const r = window.__game.shift.ledger.report; const a = r.find((e) => e.kind === 'tea_join'), b = r.find((e) => e.kind === 'tea_arrive'); return a && b ? +(b.min - a.min).toFixed(1) : null; });
  check('5 十幾分鐘後外送員走進來、飲料放上 2 號櫃檯', c.tea_arrive === 1 && seen, `隔了 ${mins} 分鐘（遊戲時間）；${await T.ev(() => window.__said.filter((x) => /外送|珍奶|無糖綠/.test(x)).join(' / '))}`);
  check('5 有跟：你桌上多一杯珍奶，可以喝', await T.ev(() => window.__game.branch.anchors.teaCup.visible === true));
  await T.ev(() => window.__game.shift.lunch.sip()); await T.adv(0.5);
  check('5 喝一口（ledger tea_sip）', (await T.counts()).tea_sip === 1);
  check('5 外送員送完離開、不留在場上', await T.ev(() => window.__game.shift.peipei.delivery === null));
  await T.report('情境 5 團購');
  await T.ctx.close();
}

// ═══ 6. 襄理巡櫃時你不在：她幫你擋／出賣你；整班跑完不出錯 ═══
if (want('6')) {
  const T = await open(61);
  await bossHome(T); await peipeiHere(T); // 襄理要先回辦公室、她要在座位，這個情境才成立
  await T.ev(() => { const g = window.__game, s = g.shift; s.peipei.debug('seated', true); s.peipei.debug('mood', 30); g.player.pos.copy(s.lunch.P.spot); s.bossTimer = 0.5; });
  for (let i = 0; i < 80; i++) { await T.adv(0.5); await T.ev(() => { const g = window.__game; g.player.pos.copy(g.shift.lunch.P.spot); }); if ((await T.counts()).peipei_cover) break; }
  check('6 態度好：襄理來你不在，她幫你擋', (await T.counts()).peipei_cover >= 1, await T.ev(() => window.__said.filter((x) => /補傳票/.test(x)).join(' / ')));
  await T.ctx.close();
  const U = await open(62);
  await bossHome(U); await peipeiHere(U); // 襄理要先回辦公室、她要在座位，這個情境才成立
  await U.ev(() => { const g = window.__game, s = g.shift; s.peipei.debug('seated', true); s.peipei.debug('mood', -30); g.player.pos.copy(s.lunch.P.spot); s.bossTimer = 0.5; });
  for (let i = 0; i < 80; i++) { await U.adv(0.5); await U.ev(() => { const g = window.__game; g.player.pos.copy(g.shift.lunch.P.spot); }); if ((await U.counts()).boss_empty_seat) break; }
  check('6 態度差：她說你在後面吃便當（ledger boss 3）', await U.ev(() => window.__game.shift.ledger.report.some((e) => e.kind === 'boss_empty_seat' && e.boss === 3)), await U.ev(() => window.__said.filter((x) => /吃便當/.test(x)).join(' / ')));
  // 放著跑到 15:30（不操作），確認珮珮姐自己的一天不會卡住或噴錯
  await U.ev(() => { const g = window.__game; g.shift.peipei.debug('seated', false); g.player.pos.copy(g.branch.anchors.playerSpot); });
  const states = new Set();
  for (let i = 0; i < 700; i++) { await U.adv(1); states.add(await U.ev(() => window.__game.shift.peipei.state)); if (await U.ev(() => window.__game.shift.phase !== 'shift')) break; }
  const fin = await U.ev(() => { const s = window.__game.shift; return { phase: s.phase, min: s.minutes, w2: s.ledger.counts.w2_served ?? 0, people: s.crowd.list.length, rules: [...new Set(window.__said.filter((x) => x.startsWith('珮珮姐')))].length }; });
  check('6 放著跑到 15:30：她自己辦客人、做各種事，沒有卡住', fin.phase !== 'shift' && fin.w2 >= 2 && states.size >= 5, `phase=${fin.phase}；她辦完 ${fin.w2} 位；出現過的狀態：${[...states].join('、')}；她講過 ${fin.rules} 句不同的話；場上 ${fin.people} 人`);
  await U.report('情境 6 放著跑一整班');
  await U.ctx.close();
}

// ═══ 7. 別人記到 ledger 的事她會接；客人兇你時她接手；態度差時你擺牌她唸你 ═══
if (want('7')) {
  const T = await open(71);
  const sc0 = await T.ev(() => window.__game.shift.peipei.score);
  for (let i = 0; i < 3; i++) { await T.ev(() => window.__game.shift.ledger.log('throw_hit', '', { who: 'coworker' })); await T.adv(5); }
  let c = await T.counts();
  check('7 被你丟三次：人情帳變差、第三次跟襄理告狀', await T.ev(() => window.__game.shift.peipei.mood === 'cold') && c.peipei_tattle === 1, `人情帳 ${sc0} → ${await T.ev(() => window.__game.shift.peipei.score)}；${await T.ev(() => window.__said.filter((x) => x.startsWith('珮珮姐：') && !/\[/.test(x)).slice(-3).join(' / '))}`);
  // 告狀會把襄理叫出來，他在外面時她講的是另一句：等他回辦公室再擺牌子
  await bossHome(T); await peipeiHere(T);
  await T.ev(() => window.__game.shift.peipei.debug('mood', -54));
  await T.ev(() => window.__game.player.onAction('quick:pause')); await T.adv(9);
  check('7 態度差時你擺牌子：她唸你', await T.ev(() => window.__said.some((x) => /吃什麼飯/.test(x))) && await T.ev(() => window.__game.shift.peipei.payback === true || window.__game.shift.ledger.count('peipei_dump') > 0), '之後把她的客人指來 3 號：peipei_dump=' + ((await T.counts()).peipei_dump ?? 0));
  await T.ev(() => window.__game.player.onAction('quick:pause'));
  await T.report('情境 7a 被丟');
  await T.ctx.close();
  const U = await open(72);
  await U.ev(() => window.__game.shift.peipei.debug('mood', 30));
  // 前提：一般客人；她在座位上、手上沒有自己的客人（手上有人她不會接手），客人走過來時也讓她留著
  const who = await nextIs(U, 'ordinary');
  await peipeiFree(U);
  const n = await callOne(U, () => peipeiHold(U));
  check('7 前提：叫到的是一般客人（不是衝刺型、不是要保護的）', await U.ev(() => { const e = window.__game.shift.svc?.event; return !!e && e.arch !== 'rusher' && !e.protected; }), `A${n} ${who?.id} ${who?.arch}`);
  await peipeiHere(U);
  check('7 前提：珮珮姐在座位上、手上沒有客人、態度好，3 號的客人還在', await U.ev((num) => { const s = window.__game.shift, p = s.peipei; return p.present && !p.cust && p.line2.length === 0 && p.mood === 'warm' && s.svc?.arrived === true && s.svc.customer.number === num; }, n),
    await U.ev(() => { const s = window.__game.shift, p = s.peipei; return `她：${p.state}、心情 ${p.mood}、手上 ${p.cust ? 'A' + p.cust.number : '沒人'}；3 號：${s.svc ? 'A' + s.svc.customer.number : '沒人'}`; }));
  await U.ev(() => { const s = window.__game.shift; s.peipei.debug('idle'); s.peipei.takeCd = 0; s.svc.patience = 0.2; });
  for (let i = 0; i < 30; i++) { await U.adv(0.4); if ((await U.counts()).peipei_takeover) break; }
  await U.adv(2.5);
  await U.shotW2('7-takeover');
  check('7 態度好：客人快爆炸時她把人接過去', (await U.counts()).peipei_takeover === 1 && await U.ev(() => window.__game.shift.svc === null), `A${n}；${await U.ev(() => window.__said.slice(-2).join(' / '))}`);
  // 襄理出來時小聲提醒你
  await U.ev(() => { const s = window.__game.shift; s.bossTimer = 0.3; });
  for (let i = 0; i < 40; i++) { await U.adv(0.5); if (await U.ev(() => window.__said.some((x) => /襄理出來了|來了來了，坐好/.test(x)))) break; }
  check('7 態度好：襄理一出辦公室她先小聲提醒', await U.ev(() => window.__said.some((x) => /襄理出來了|來了來了，坐好/.test(x))));
  await U.report('情境 7b 接手');
  await U.ctx.close();
}

await browser.close();
console.log('\n頁面錯誤：' + (allErrors.length ? '\n' + [...new Set(allErrors)].join('\n') : '無'));
const bad = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - bad.length}/${checks.length} 通過` + (bad.length ? '；沒過：' + bad.map((c) => c.name).join('、') : ''));
process.exit(bad.length || allErrors.length ? 1 : 0);
