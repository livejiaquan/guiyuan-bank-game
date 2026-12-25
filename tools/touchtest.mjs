// 純觸控試玩：模擬 iPhone（沒有鍵盤滑鼠），只用手指：點畫面上的東西、拖曳轉頭、搖桿、點上方提示條、丟東西鈕。
// 注意：引擎是 Chromium 模擬 iPhone 尺寸與觸控，不是真的 Safari。
// node tools/touchtest.mjs [url] [outDir] [--seed=1] [--only=serve]　seed：抽到哪些客人和事情固定下來，前後兩版的數字才能比；only=serve：只辦客人，不測外場、丟東西、結局
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3]?.startsWith('--') ? undefined : process.argv[3], arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, seed = +arg('seed', 1), serveOnly = arg('only') === 'serve';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await page.addInitScript((n) => { let a = n * 7919; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, seed);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
const tap = async (x, y, hold = 60) => { await touch('touchStart', [[x, y]]); await wait(hold); await touch('touchEnd', []); };
const center = async (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
const drag = async (x0, y0, x1, y1, steps = 8) => { await touch('touchStart', [[x0, y0]]); for (let i = 1; i <= steps; i++) { await touch('touchMove', [[x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps]]); await wait(16); } await touch('touchEnd', []); };
const state = () => page.evaluate(() => { const g = window.__game, s = g.shift; return { view: document.getElementById('app').dataset.view, phase: s?.phase, step: s?.step ?? null, served: s?.s.served, hover: s?.hover?.id ?? null, yaw: +g.player.yaw.toFixed(2), pos: g.player.pos.toArray().map((v) => +v.toFixed(2)), minutes: s?.minutes }; });
const checks = [];
const check = (name, ok, info = '') => { checks.push({ name, ok, info }); console.log(ok ? 'PASS' : 'FAIL', name, info); };

await page.goto(base + (base.includes('?') ? '&' : '?') + 'absurd=none', { /* 只測觸控：對手戲和荒唐事件不要剛好在點任務的時候開演 */ waitUntil: 'networkidle' });
await wait(2000);
check('偵測為觸控裝置', await page.evaluate(() => document.body.classList.contains('touch')));
// 開始上班 → 開場群組訊息 → 略過
await tap(...(await center('#begin')));
// 換頁為止都等（上限 5 秒）；機器忙的時候固定等 1.5 秒會不夠
const tapAt = Date.now();
while ((await state()).view !== 'opening' && Date.now() - tapAt < 5000) await wait(50);
const opened = Date.now() - tapAt;
check('點「開始上班」進入開場', (await state()).view === 'opening', `${(await state()).view}，等了 ${opened} 毫秒`);
const skipText = await page.textContent('#skip');
await tap(...(await center('#skip')));
await wait(2500);
let s = await state();
check('點「略過」進入遊戲', s.view === 'play' && s.phase === 'shift', `${s.view} ${s.phase}；略過按鈕文字：「${skipText.trim()}」`);
if (out) await page.screenshot({ path: `${out}/touch-start.png` });
// 右半邊拖曳轉頭
const y0 = s.yaw;
await drag(300, 420, 220, 420);
s = await state();
check('右半邊拖曳可以轉頭', Math.abs(s.yaw - y0) > 0.2, `yaw ${y0} → ${s.yaw}`);
// 左下搖桿往上推可以走
const st = await center('#stick');
const p0 = s.pos;
await touch('touchStart', [[st[0], st[1]]]);
for (let i = 0; i < 25; i++) { await touch('touchMove', [[st[0], st[1] + 40 + (i % 2)]]); await page.evaluate(() => window.__game.advance(0.05)); }
await touch('touchEnd', []);
s = await state();
check('左下搖桿可以走路（往後退）', Math.hypot(s.pos[0] - p0[0], s.pos[2] - p0[2]) > 0.2, `${p0} → ${s.pos}`);
// 只靠「點發光的東西」辦完客人：讀遊戲標出來的目標位置，直接用手指點下去
let served0 = s.served, taps = 0, missed = 0;
const goalLog = [], hits = [], away = {}; let walk = 0, read = 0, hear = 0; // away：畫面外的那幾次是為了什麼。走路（微波便當、外場、走回座位）、拉近給你看電腦螢幕、東西跟臉裝不進同一個畫面（點鈔機、電話）先等他講完這一句，都另外算，不是「要自己找」；等一句最多多久由 face-test 量
// hits：每一步點了幾下、點完變怎樣（卡住時才看得出卡在哪）
for (let i = 0; i < 400; i++) { // 請派出所來的那種要等警察，會久一點
  s = await state();
  if (s.phase !== 'shift') break;
  if (s.served >= served0 + 2) break;
  // 要自己決定的那一步（核准章還是退件章）不畫黃圈：跟真的玩家一樣，用手指點桌上對的那顆章；泡泡在等你選就點第一個
  const g = await page.evaluate(() => { const G = window.__game, s = G.shift, goal = document.getElementById('goalText').textContent; if (s.markScreen) return { m: s.markScreen, goal };
    const pickBar = document.querySelector('#pickStamp.bar'), bar = pickBar?.querySelectorAll('button')[+!!(s.svc?.flaw || s.svc?.verdict)], br = bar?.getBoundingClientRect(); // 拿著單子看的時候，兩顆章是畫面下方的兩顆按鈕：真的看得到、沒被蓋住才算
    if (br?.width > 60 && br.x >= 0 && br.right <= innerWidth && br.bottom <= innerHeight && document.elementFromPoint(br.x + br.width / 2, br.y + br.height / 2) === bar) return { m: { x: br.x + br.width / 2, y: br.y + br.height / 2, onScreen: true }, goal };
    if (s.react.halt?.on) { const r = document.querySelector('#sceneSay .say[data-i="1"]')?.getBoundingClientRect(); if (r) return { m: { x: r.x + r.width / 2, y: r.y + r.height / 2, onScreen: true }, goal }; } // 這筆要讓他辦嗎：先擋下來
    if (s.react.stall?.open) { const r = document.querySelector('#sceneSay .say')?.getBoundingClientRect(); if (r) return { m: { x: r.x + r.width / 2, y: r.y + r.height / 2, onScreen: true }, goal }; }
    const q = G.player.autoTarget?.pick?.[+!!(s.svc?.flaw || s.svc?.verdict)]?.clone().project(G.camera); if (!q) return { m: null, goal };
    return { m: { x: (q.x * 0.5 + 0.5) * innerWidth, y: (-q.y * 0.5 + 0.5) * innerHeight, onScreen: q.z < 1 && Math.abs(q.x) < 0.95 && Math.abs(q.y) < 0.95 }, goal }; });
  if (goalLog[goalLog.length - 1] !== g.goal) goalLog.push(g.goal);
  if (g.m?.onScreen) {
    await touch('touchStart', [[g.m.x, g.m.y]]); await wait(70); await touch('touchEnd', []); taps++;
    const q = await page.evaluate(() => { const s = window.__game.shift; return `手上 ${s.held?.kind ?? s.hand?.weapon ?? '空'}、準星 ${s.hover?.id ?? '空'}、${s.sceneplay ? '對手戲中' : s.react.greet?.on ? '打招呼中' : s.react.rage?.hot ? '有人在鬧' : '平常'}、鏡頭 ${window.__game.player.pitch.toFixed(2)}`; }); const h = hits[hits.length - 1]; if (h?.goal === g.goal) { h.n++; h.last = q; } else hits.push({ goal: g.goal, n: 1, at: `${g.m.x.toFixed(0)},${g.m.y.toFixed(0)}`, last: q });
  } else if (g.m) {
    const why = await page.evaluate(() => { const s = window.__game.shift, P = window.__game.player, c = s.svc?.customer.person, d = s.branch.anchors.playerSpot; return [Math.hypot(P.pos.x - d.x, P.pos.z - d.z) > 0.6 || !s.svc ? 'walk' : s.eyes?.zoom ? 'read' : c && s.director.cur?.person === c ? (s.both === false && s.hearLine === s.director.cur ? 'hear' : '客人在講話') : s.eyes?.busy ? '看著客人' : P.guideT > 0 ? '正在轉過去' : '沒人帶', document.getElementById('goalText').textContent]; });
    if (why[0] === 'walk') walk++; else if (why[0] === 'read') read++; else if (why[0] === 'hear') hear++; else { missed++; const k = `${why[0]}「${why[1]}」`; away[k] = (away[k] ?? 0) + 1; }
    if (await page.evaluate(() => document.getElementById('goal').classList.contains('tap'))) await tap(...(await center('#goal'))); }
  await page.evaluate(() => window.__game.advance(0.6));
  await wait(20);
}
s = await state();
check('只靠點發光目標辦完 2 位客人', s.served >= served0 + 2, `服務 ${served0} → ${s.served}，點了 ${taps} 下，目標在畫面外 ${missed + hear} 次，其中 ${hear} 次是等他講完這一句（另外：走路 ${walk} 次、拉近看電腦 ${read} 次；抽籤 ${seed}）`);
check('坐在位子上辦的時候，要點的東西不用自己找（畫面外 5 次以下）', missed <= 5, `${missed} 次，不算等他講完這一句的 ${hear} 次`);
if (missed) console.log('畫面外的原因：' + Object.entries(away).map(([k, n]) => `${k} ${n} 次`).join('、'));
console.log('目標提示順序：' + goalLog.join(' → '));
if (s.served < served0 + 2) for (const h of hits.filter((q) => q.n > 2)) console.log(`  「${h.goal}」點了 ${h.n} 下（第一下在 ${h.at}）還沒過，最後：${h.last}`);
if (out) await page.screenshot({ path: `${out}/touch-serve.png` });
if (serveOnly) { console.log('ERRORS', errors.length ? errors.join('\n') : 'none'); await browser.close(); process.exit(checks.some((c) => !c.ok) || errors.length ? 1 : 0); }
// 外場任務：點上方提示條 → 自動走出櫃檯 → 到了自動處理 → 再點提示條走回櫃檯
await page.evaluate(() => window.__game.shift.debugErrand('grandma_pb'));
await page.evaluate(() => window.__game.advance(0.3));
const e0 = await page.evaluate(() => window.__game.shift.s.errands);
// 路上誰把「自動走過去」清掉：沒走到的時候印出來
await page.evaluate(() => { const P = window.__game.player; let v = P.guideT; window.__cut = []; Object.defineProperty(P, 'guideT', { configurable: true, get: () => v, set: (x) => { if (v > 5 && x < v - 1) window.__cut.push(`x=${P.pos.x.toFixed(1)} 從 ${v.toFixed(1)} 到 ${x}，當時目標 ${P.autoTarget ? [P.autoTarget.pos.x, P.autoTarget.pos.z, P.autoTarget.pos.via ? '中途' : '終點'].map((q) => q.toFixed?.(2) ?? q).join('/') : '沒有'}、提示「${document.getElementById('goalText').textContent}」、搖桿 ${Math.hypot(P.stick.x, P.stick.y).toFixed(2)}、外場 ${window.__game.shift.errand?.def.id ?? '沒有'}：${new Error().stack.split('\n').slice(2, 4).map((l) => l.trim().slice(0, 90)).join(' ← ')}`); v = x; } }); });
await tap(...(await center('#goal')));
let outMax = 0;
// 走到一半有人要衝進來：遊戲讓你站住看他（rage.js 的 goal），自動走路就取消。等他的事過了、提示變回外場，跟玩家一樣再點一次。別的原因停下來不補點，照樣沒過
let retap = 0, cuts = 0;
for (let i = 0; i < 60; i++) {
  await page.evaluate(() => window.__game.advance(0.4)); const z = await page.evaluate(() => window.__game.player.pos.z); outMax = Math.min(outMax, z); if (await page.evaluate((e) => window.__game.shift.s.errands > e, e0)) break;
  const c = await page.evaluate(() => ({ n: window.__cut.length, last: window.__cut.at(-1) ?? '', goal: document.getElementById('goalText').textContent, on: window.__game.player.guideT > 5 }));
  if (c.n > cuts && !c.on && /衝進來|翻過來|溜進來/.test(c.last) && /補摺/.test(c.goal) && retap < 3) { cuts = c.n; retap++; i = 0; await tap(...(await center('#goal'))); }
}
s = await state();
const e1 = await page.evaluate(() => window.__game.shift.s.errands);
const why = e1 > e0 ? '' : await page.evaluate(() => { const g = window.__game, q = g.shift, P = g.player; return `；中斷 ${JSON.stringify(window.__cut)}；提示「${document.getElementById('goalText').textContent}」、${q.svc ? '窗口有客人' : '窗口沒人'}、${q.sceneplay ? '對手戲中' : q.police.chasing ? '被追' : q.react.rage?.hot ? '有人在鬧' : q.absurd?.plan?.some((x) => x.on) ? '荒唐事件中' : '平常'}、任務 ${q.errand?.def?.id ?? q.errand?.id ?? '沒有'}、帶路 ${P.guideT.toFixed(1)}、能動 ${P.enabled}、目標 ${P.autoTarget ? `${P.autoTarget.pos.x.toFixed(1)},${P.autoTarget.pos.z.toFixed(1)}` : '沒有'}`; });
check('點提示條自動走出櫃檯處理外場任務', e1 > e0, `${retap ? `路上有人要衝進來，他的事過了再點 ${retap} 次；` : ''}外場支援 ${e0} → ${e1}，走到 z=${outMax.toFixed(2)}，位置 ${s.pos}${why}`);
if (out) await page.screenshot({ path: `${out}/touch-errand.png` });
await page.evaluate(() => window.__game.advance(0.5));
await tap(...(await center('#goal')));
for (let i = 0; i < 60; i++) { await page.evaluate(() => window.__game.advance(0.4)); if (await page.evaluate(() => window.__game.player.pos.z > 0.8)) break; }
s = await state();
const backZ = await page.evaluate(() => window.__game.player.pos.z); // state() 的座標四捨五入到小數兩位，剛好停在 0.80 多一點會被誤判；這裡用原始座標，門檻一樣是 0.8
check('點提示條自動走回櫃檯', backZ > 0.8, `位置 ${s.pos}（z=${backZ.toFixed(4)}）`);
await page.evaluate(() => { const g = window.__game; g.player.guideT = 0; g.player.pos.set(0, 0, 1.05); g.player.yaw = 0; g.player.pitch = -0.2; });
// 丟東西按鈕
const thrownBefore = await page.evaluate(() => (window.__had = new Set(window.__game.shift.projectiles?.list ?? [])).size); // 只數新丟出去的：地上原本的剛好這時候收掉，總數會變少
await tap(...(await center('#tThrow')));
await page.evaluate(() => window.__game.advance(0.05));
const thrown = await page.evaluate(() => { const L = window.__game.shift.projectiles?.list ?? []; return { fresh: L.filter((q) => !window.__had.has(q)).length, all: L.length }; });
check('「丟」按鈕會丟出東西', thrown.fresh > 0, `新丟出去 ${thrown.fresh} 個（場上 ${thrownBefore} → ${thrown.all}）`);
// 長按 E 在點鈔機上 = 超頻
// 跳到 15:30 抓帳，用觸控找硬幣
await page.evaluate(() => { const s2 = window.__game.shift; s2.coinRuns = false; s2.debugAudit(); window.__game.advance(0.5); });
const found = await page.evaluate(async () => {
  const g = window.__game, s2 = g.shift, P = g.player, c = s2.coin.mesh.position;
  for (const [dx, dz] of [[0, 0.7], [0.6, 0.5], [-0.6, 0.5], [0, 1.1], [0.8, 0], [-0.8, 0]]) {
    P.pos.set(c.x + dx, 0, c.z + dz); g.advance(0.05);
    const ex = c.x - P.pos.x, ez = c.z - P.pos.z;
    P.yaw = Math.atan2(-ex, -ez); P.pitch = Math.atan2(c.y - 1.62, Math.hypot(ex, ez)); g.advance(0.05);
    if (s2.hover?.id === 'coin' || s2.hover?.id === 'trash') return s2.hover.id;
  }
  return null;
});
{ const m = await page.evaluate(() => window.__game.shift.markScreen); const r = await page.evaluate(() => { const g = window.__game, c = g.shift.coin?.mesh.position.clone(); if (!c) return null; c.project(g.camera); return [(c.x * 0.5 + 0.5) * innerWidth, (-c.y * 0.5 + 0.5) * innerHeight]; }); if (r) await tap(r[0], r[1]); }
await page.evaluate(() => window.__game.advance(0.3));
await wait(4500);
s = await state();
check('抓帳用觸控點硬幣後出現結局', s.view === 'ending' || /今日結算/.test(await page.textContent('#overlay').catch(() => '')), `對準：${found}；view=${s.view}`);
if (out) await page.screenshot({ path: `${out}/touch-ending.png` });
// 結局「再上一班」
const again = await page.$('#overlay button.primary');
if (again) { await again.scrollIntoViewIfNeeded(); // 日報比手機畫面長，要捲下去才點得到
  const r = await again.boundingBox(); await tap(r.x + r.width / 2, r.y + r.height / 2); await wait(2500); }
// 先跳群組訊息（提到上一班），再點「略過」開工
const chat = await page.evaluate(() => document.getElementById('chatBody')?.innerText.replace(/\s+/g, ' ').slice(0, 60) ?? ''), sk = (await state()).view === 'opening' ? await page.$('#skip') : null;
if (sk) { const r = await sk.boundingBox(); await tap(r.x + r.width / 2, r.y + r.height / 2); await page.waitForFunction(() => window.__game.shift.minutes < 14 * 60 + 5, null, { timeout: 20000 }).catch(() => {}); }
s = await state();
check('點「再上一班」可以重開', !!sk && s.view === 'play' && s.minutes < 14 * 60 + 5, `${s.view} ${Math.floor(s.minutes / 60)}:${String(Math.floor(s.minutes % 60)).padStart(2, '0')}　訊息：${chat}`);
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
console.log(`SUMMARY ${checks.filter((c) => c.ok).length}/${checks.length} passed`);
process.exitCode = checks.some((c) => !c.ok) || errors.length ? 1 : 0; // 有沒過的要回報失敗，不然驗收會當成過
await browser.close();
