// 網路不好的時候能不能玩：慢網路（Slow 4G）玩完一班、按下打卡前後斷網再恢復、上班中斷網。
// 要用打包後的版本：npx vite build && npx vite preview --port 5480 --host 127.0.0.1
// node tools/net-test.mjs [url]　ONLY=slow,press,stuck,early,mid,jail
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5480/', only = (process.env.ONLY ?? 'slow,press,stuck,early,mid,jail').split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${typeof info === 'string' ? info : JSON.stringify(info)}`); };
const SLOW = { offline: false, latency: 562.5, downloadThroughput: 1.6e6 / 8 * 0.9, uploadThroughput: 750e3 / 8 * 0.9 }; // DevTools 的 Slow 4G

async function open({ slow = false, block = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } }), page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) page.errs.push(e.message.slice(0, 200)); });
  if (block) await page.route(block, (r) => r.abort());
  if (slow) { const d = await ctx.newCDPSession(page); await d.send('Network.enable'); await d.send('Network.emulateNetworkConditions', SLOW); }
  await page.goto(url, { waitUntil: 'commit' }); await page.waitForFunction(() => window.__game, null, { timeout: 60000, polling: 50 });
  await page.evaluate(() => { document.getElementById('skipIntro').checked = true; });
  return { ctx, page };
}
const press = (page) => page.evaluate(() => document.getElementById('begin').click());
const playing = (page, timeout = 60000) => page.waitForFunction(() => window.__game.state() === 'play', null, { timeout, polling: 50 }).then(() => true, () => false);
// 上班中才抓的東西到齊沒
const parts = (page) => page.evaluate(() => { const s = window.__game.shift, r = s.react; return { 亂丟亂砸: !!r.mayhem?.weapons, 奧客: !!r.rage, 招呼: !!r.greet, 節奏: !!s.pace, 荒唐事件: !!s.absurd, 追捕: !!s.police.chase }; });
const full = (page, sec) => page.waitForFunction(() => { const s = window.__game.shift, r = s?.react; return r?.mayhem?.weapons && r.rage && r.greet && s.pace && s.absurd && s.police.chase; }, null, { timeout: sec * 1000, polling: 100 }).then(() => true, () => false);
// 快轉到結局：每推 1 秒遊戲時間讓網路跑一下
const finish = (page) => page.evaluate(async () => { const g = window.__game; for (let i = 0; i < 1500 && g.state() !== 'ending'; i++) { g.advance(1, 1 / 20); await new Promise((r) => setTimeout(r, 25)); } return { state: g.state(), ending: g.ending, played: g.shift.pace?.played ?? null }; });

const T = {
  async slow() {
    const { ctx, page } = await open({ slow: true }), t0 = Date.now(); await press(page);
    await page.waitForTimeout(500); const note = await page.textContent('#begin small');
    const on = await playing(page), sec = (Date.now() - t0) / 1000; check('慢網路：按下打卡，等一下就開始上班', on, `${sec.toFixed(1)} 秒，按鈕寫「${note}」`);
    const t1 = Date.now(), all = await full(page, 60); check('慢網路：上班中要用的都抓到', all, `開始後 ${((Date.now() - t1) / 1000).toFixed(1)} 秒`);
    await page.keyboard.press('Space'); await page.waitForTimeout(15000); // 真的時間玩一下
    const r = await finish(page); check('慢網路：玩到結局，沒有錯誤', r.state === 'ending' && !page.errs.length, { ...r, errs: page.errs }); await ctx.close();
  },
  // 上班那一包還沒抓到就斷網，按了打卡，10 秒後恢復
  async press() {
    const SHIFT = /\/shift-[^/]*\.js/, { ctx, page } = await open({ block: SHIFT }); await ctx.setOffline(true); await press(page); await page.waitForTimeout(4000);
    const note = await page.textContent('#begin small'), st = await page.evaluate(() => window.__game.state()); check('還沒抓完就斷網：留在標題、按鈕有說', st === 'menu' && /重新連線/.test(note), { st, note }); await page.unroute(SHIFT);
    await page.waitForTimeout(6000); await ctx.setOffline(false); const t = Date.now(), on = await playing(page); check('恢復連線：自己開始上班，不用重按', on, `${((Date.now() - t) / 1000).toFixed(1)} 秒`);
    check('恢復後該有的都到齊、沒有錯誤', await full(page, 60) && !page.errs.length, { ...(await parts(page)), errs: page.errs }); await ctx.close();
  },
  // 有網路但那一包一直抓不到（例如剛好換版）：請玩家再點一下重新整理
  async stuck() {
    const SHIFT = /\/shift-[^/]*\.js/, { ctx, page } = await open({ block: SHIFT }); await press(page);
    const said = await page.waitForFunction(() => /重新整理/.test(document.querySelector('#begin small').textContent), null, { timeout: 45000, polling: 200 }).then(() => true, () => false); check('一直抓不到：按鈕請你重新整理', said, await page.textContent('#begin small'));
    await page.unroute(SHIFT); await Promise.all([page.waitForEvent('load', { timeout: 20000 }), press(page)]); await page.waitForFunction(() => window.__game, null, { timeout: 30000, polling: 50 }); await press(page).catch(() => {}); await page.evaluate(() => document.getElementById('skip').click());
    check('重新整理後開得了班', await page.waitForFunction(() => { document.getElementById('skip').click(); return window.__game.state() === 'play'; }, null, { timeout: 30000, polling: 300 }).then(() => true, () => false)); await ctx.close();
  },
  // 開始上班那一刻斷網（上班中的分塊還沒抓），10 秒後恢復
  async early() {
    const { ctx, page } = await open(); await page.route(/(mayhem|rage|greet|chase|absurd|pacing|scene-play)-[^/]*\.js/, (r) => r.abort()); await press(page); const on = await playing(page);
    await page.waitForTimeout(8000); const a = await parts(page); check('上班中的分塊都抓不到：照樣開得了班，不會壞', on && !page.errs.length && !a.奧客, { ...a, errs: page.errs });
    await page.unroute(/(mayhem|rage|greet|chase|absurd|pacing|scene-play)-[^/]*\.js/); check('抓得到之後：自己補齊', await full(page, 30) && !page.errs.length, { ...(await parts(page)), errs: page.errs });
    const r = await finish(page); check('補齊後玩到結局', r.state === 'ending' && !page.errs.length, { ...r, errs: page.errs }); await ctx.close();
  },
  // 上班一陣子之後整個斷網，不恢復，玩完
  async mid() {
    const { ctx, page } = await open(); await press(page); await playing(page); await full(page, 30); await page.waitForTimeout(6000); await ctx.setOffline(true);
    const p = await page.evaluate(async () => { const s = window.__game.shift, id = s.pace.plan?.find((x) => x.type === 'scene')?.id; if (!id) return '沒排對手戲'; s.playScene(id, { place: true });
      for (let i = 0; i < 150; i++) { if (s.sceneplay) return id; await new Promise((r) => setTimeout(r, 20)); } return '等太久'; });
    check('上班中斷網：排好的對手戲照演', !/等太久|沒排/.test(p), p);
    const r = await finish(page); check('斷網玩到結局，沒有錯誤', r.state === 'ending' && !page.errs.length, { ...r, errs: page.errs }); await ctx.close();
  },
  // 斷網時被抓：過場已經先抓好就照演；從頭到尾都沒抓到，也不能卡在警車旁邊
  async jail() {
    const nab = (page) => page.evaluate(async () => { const g = window.__game, s = g.shift, C = s.police.chase; s.police.pursue(2, '測試'); let saw = false, t = 0;
      for (; t < 150 && g.state() !== 'ending'; t += 0.5) { g.advance(0.5, 1 / 20); const u = C.units?.[0]; if (u && !C.act) { u.g.x = g.player.pos.x + 0.7; u.g.z = g.player.pos.z + 0.3; } if (s.bail) saw = true; else if (saw) break; await new Promise((r) => setTimeout(r, 10)); }
      return { saw, back: saw && !s.bail && s.phase === 'shift', state: g.state(), t }; });
    { const { ctx, page } = await open(); await press(page); await playing(page); await full(page, 30); await page.waitForTimeout(6000); await ctx.setOffline(true); const r = await nab(page); check('上班中斷網被抓：保釋過場照演、回得來', r.saw && r.back && !page.errs.length, { ...r, errs: page.errs }); await ctx.close(); }
    { const { ctx, page } = await open({ block: /\/bail-(?!lines)[^/]*\.js/ }); await press(page); await playing(page); await page.waitForFunction(() => window.__game.shift.police.chase, null, { timeout: 30000, polling: 100 }); const r = await nab(page); check('過場一直抓不到：直接進結局，不會卡住', !r.saw && r.state === 'ending' && !page.errs.length, { ...r, errs: page.errs }); await ctx.close(); }
  },
};
await Promise.all(only.map((k) => T[k]().catch((e) => check(k + ' 沒跑完', false, e.message.slice(0, 300)))));
await browser.close(); console.log(bad ? `${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
