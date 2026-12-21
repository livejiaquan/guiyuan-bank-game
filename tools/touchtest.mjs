// 純觸控試玩：模擬 iPhone（沒有鍵盤滑鼠），只用螢幕上的搖桿、拖曳轉頭、Q／E 按鈕玩一班。
// 注意：引擎是 Chromium 模擬 iPhone 尺寸與觸控，不是真的 Safari。
// node tools/touchtest.mjs [url] [outDir]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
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

await page.goto(base, { waitUntil: 'networkidle' });
await wait(2000);
check('偵測為觸控裝置', await page.evaluate(() => document.body.classList.contains('touch')));
// 開始上班 → 開場群組訊息 → 略過
await tap(...(await center('#begin')));
await wait(1500);
check('點「開始上班」進入開場', (await state()).view === 'opening', (await state()).view);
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
// 只用 Q（自動走＋自動瞄準）＋ E 辦完客人
const qBtn = await center('#tQ'), eBtn = await center('#tAct');
const holdQ = async (sec) => { await touch('touchStart', [qBtn]); for (let i = 0; i < sec / 0.1; i++) { await page.evaluate(() => window.__game.advance(0.1)); await wait(10); } await touch('touchEnd', []); };
let served0 = s.served, presses = 0;
for (let i = 0; i < 160; i++) {
  s = await state();
  if (s.phase !== 'shift') break;
  if (s.served >= served0 + 2) break;
  await holdQ(1.2);
  s = await state();
  if (s.hover) {
    // E：點鈔機要長按才會「超頻」，正常辦業務是短按
    await touch('touchStart', [eBtn]); await wait(80); await touch('touchEnd', []); presses++;
  }
  await page.evaluate(() => window.__game.advance(0.6));
}
s = await state();
check('只靠 Q＋E 觸控辦完 2 位客人', s.served >= served0 + 2, `服務 ${served0} → ${s.served}，按了 ${presses} 次 E`);
if (out) await page.screenshot({ path: `${out}/touch-serve.png` });
// 丟東西按鈕
const thrownBefore = await page.evaluate(() => window.__game.shift.projectiles?.list?.length ?? 0);
await tap(...(await center('#tThrow')));
await page.evaluate(() => window.__game.advance(0.05));
const thrownAfter = await page.evaluate(() => window.__game.shift.projectiles?.list?.length ?? 0);
check('「丟」按鈕會丟出東西', thrownAfter > thrownBefore, `${thrownBefore} → ${thrownAfter}`);
// 長按 E 在點鈔機上 = 超頻
// 跳到 15:30 抓帳，用觸控找硬幣
await page.evaluate(() => { const s2 = window.__game.shift; s2.debugAudit(); window.__game.advance(0.5); });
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
await tap(...eBtn);
await page.evaluate(() => window.__game.advance(0.3));
await wait(4500);
s = await state();
check('抓帳用觸控 E 撿硬幣後出現結局', s.view === 'ending' || /今日結算/.test(await page.textContent('#overlay').catch(() => '')), `對準：${found}；view=${s.view}`);
if (out) await page.screenshot({ path: `${out}/touch-ending.png` });
// 結局「再上一班」
const again = await page.$('#overlay button.primary');
if (again) { const r = await again.boundingBox(); await tap(r.x + r.width / 2, r.y + r.height / 2); await wait(2500); }
s = await state();
check('點「再上一班」可以重開', ['opening', 'play'].includes(s.view) && s.minutes < 14 * 60 + 5, `${s.view} ${Math.floor(s.minutes / 60)}:${String(Math.floor(s.minutes % 60)).padStart(2, '0')}`);
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
console.log(`SUMMARY ${checks.filter((c) => c.ok).length}/${checks.length} passed`);
await browser.close();
