// 提示和按鍵有沒有講清楚：真的按鍵盤、真的用手指點。
//   Esc 關得掉「怎麼玩」；窗口有人時按一下叫號只提醒，再按才算；詐騙案的便利貼、黃圈、Q 跟工作單指同一步；
//   有選項可以選的時候，拿著武器也不會有按鍵壓在上面；有人要衝進來、讓你用說的勸他時，數字鍵只管選項；找 1 元看得到線索
// node tools/prompt-test.mjs [vite 網址]
import { chromium } from 'playwright-core';
const base = process.argv.slice(2).find((a) => /^http/.test(a)) ?? 'http://127.0.0.1:5173/', t0 = Date.now();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0, n = 0; const errors = [];
const check = (name, ok, info = '') => { n++; if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, PC = { viewport: { width: 1280, height: 720 } };
async function open(opt, q) {
  const ctx = await browser.newContext(opt), page = await ctx.newPage(); page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await page.goto(`${base}${q}`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
  if (/shot/.test(q)) { await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.greet, null, { timeout: 90000, polling: 200 });
    await page.evaluate(() => { const g = window.__game, s = g.shift, P = g.player; s.endNow = () => {}; s.introT = 0;
      const toast = s.hud.toast.bind(s.hud); window.T = { toasts: [], go(sec, f) { for (let i = 0; i < sec / 0.05; i++) { if (s.phase === 'shift') s.minutes = Math.min(s.minutes, 14 * 60 + 12); s.errandCd = 9999; g.advance(0.05, 0.05); if (f?.()) return +(i * 0.05).toFixed(1); } return null; },
        note: () => document.getElementById('goalText').textContent,
        serve(steps, cat = null) { const of = s.deck.stepsFor; s.deck.stepsFor = () => [...steps]; try { s.debugArch('office', { cat }) ?? s.debugCall({ safe: true }); } finally { s.deck.stepsFor = of; } const v = s.svc; v.steps = [...steps]; v.stepIndex = 0; v.flaw = null; v.flawState = 'none'; T.go(0.3); s.react.greet?.end?.(); T.go(3); return v; },
        over() { const box = (e) => e.getBoundingClientRect(), S = [...document.querySelectorAll('#sceneSay button.say')].map(box), out = []; for (const e of document.querySelectorAll('#hud button:not(.say), #goal, #aside')) { const r = box(e), c = getComputedStyle(e); if (!r.width || c.visibility === 'hidden' || c.display === 'none') continue; for (const b of S) if (Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 2) out.push(e.id || e.className); } return { n: S.length, out: [...new Set(out)] }; } };
      s.hud.toast = (...a) => { T.toasts.push(a[0]); return toast(...a); }; T.go(0.5); }); }
  return { ctx, page, ev: (f, a) => page.evaluate(f, a) };
}
async function pc() {
  { // 主選單和暫停選單的「怎麼玩」
    const t = await open(PC, ''); await t.page.click('#howto'); const a = await t.page.isVisible('#closePanel'); await t.page.keyboard.press('Escape'); const b = await t.page.isVisible('#closePanel');
    check('主選單：「怎麼玩」按 Esc 關得掉', a && !b, `打開 ${a}、按完還在 ${b}`); await t.ctx.close();
  }
  const t = await open(PC, '?shot=play&absurd=none&quality=low&greet=off'), { ev, page } = t;
  await ev(() => window.__game.player.onAction('pause')); const p0 = await page.isVisible('#howto2'); if (p0) await page.click('#howto2'); const p1 = /怎麼玩/.test(await page.textContent('h1:visible').catch(() => '')); await page.keyboard.press('Escape');
  const p2 = await page.isVisible('#resume'), st = await ev(() => window.__game.state()); // 這一頁只有一顆「繼續上班」：Esc 就是按它
  check('暫停中的「怎麼玩」按 Esc 直接回去上班', p0 && p1 && !p2 && st === 'play', JSON.stringify([p0, p1, p2, st]));
  // 窗口有人，按叫號
  const no = await ev(() => { const v = T.serve(['id', 'give']); T.toasts.length = 0; return v.customer.number; });
  await page.keyboard.press('1'); const c1 = await ev(() => { T.go(0.4); const s = window.__game.shift; return { no: s.svc?.customer.number, mad: !!s.svc?.customer.rage, toasts: [...T.toasts] }; });
  check('窗口有人時按一下叫號：只提醒，他還在、沒生氣', c1.no === no && !c1.mad && c1.toasts.some((x) => /還沒辦完/.test(x)), JSON.stringify(c1));
  const c2 = await ev(() => { T.toasts.length = 0; T.go(4); return window.__game.shift.svc?.customer.number; }); check('　過一下還是他，沒有被趕走', c2 === no, `${c2}`);
  // 詐騙案：便利貼、要點的東西（黃圈、Q）、工作單同一步
  const want = { ask: 'customer', computer: 'keyboard', phone: 'phone' }, rows = [];
  await ev(() => { const v = T.serve(['ask', 'computer', 'phone', 'give'], '關懷提問與阻詐'); v.scamPhone = true; });
  for (const [i, st] of ['ask', 'computer', 'phone'].entries()) rows.push(await ev(([i, st]) => { const s = window.__game.shift, v = s.svc, P = window.__game.player; if (!v) return { st, gone: true }; v.stepIndex = i; T.go(0.3); const l = P.autoTarget?.look, at = s.ring.position, now = document.querySelector('#hud .on, #hud .now, #hud .cur'); return { st, step: s.step, want: s.want, note: T.note(), look: !l || Math.hypot(l.x - at.x, l.z - at.z) < 0.35, slip: now?.textContent ?? null }; }, [i, st]));
  check('詐騙案：便利貼、黃圈、Q、工作單指同一步', rows.every((r) => r.want === want[r.st] && r.step === r.st && r.look), rows.map((r) => `${r.st}→${r.want}「${r.note}」`).join('；'));
  await t.ctx.close(); await talkdown();
}
// 他要衝進來了，讓你用說的：4、5 不會變成抽屜、請洽 2 號，2 是選第二句、不是廣播
async function talkdown() {
  const t = await open(PC, '?shot=play&absurd=none&quality=low&greet=off'), { ev, page } = t;
  await ev(() => { const s = window.__game.shift, say = s.voice.say.bind(s.voice); window.D = { drawer: 0, pause: 0, own: [], mic: 0 }; const L = s.lunch; L.useDrawer = () => { D.drawer++; }; L.pauseKey = () => { D.pause++; };
    s.voice.say = (o) => { if (o.own) D.own.push(o.text); if (/廣播/.test(o.name ?? '')) D.mic++; return say(o); }; s.debugArch('uncle'); T.go(3); });
  await page.keyboard.press('4'); const before = await ev(() => D.drawer); // 對照：平常按 4 是開抽屜
  const on = await ev(() => { const s = window.__game.shift, R = s.react.rage, c = s.svc.customer; R.only = 'bomb'; R.add(c, 2); R.only = null; Object.assign(c.rage, { cap: 'war', lvl: 3, next: 0, prov: false, hits: 0 }); /* 他自己要衝、你沒先動手，才會先撂話 */ const sec = T.go(30, () => R.talk.on); D.drawer = D.pause = D.mic = 0; D.own.length = 0; return { sec, on: R.talk.on, list: R.talk.list?.map((x) => x[1]), mode: c.rage?.mode }; });
  for (const k of ['4', '5']) await page.keyboard.press(k); const a = await ev(() => { window.__game.player.onAction('quick:drawer'); T.go(0.2); const s = window.__game.shift; return { ...D, on: s.react.rage.talk.on, svc: !!s.svc }; });
  await page.keyboard.press('2'); const b = await ev(() => { T.go(0.3); return { ...D, on: window.__game.shift.react.rage.talk.on }; });
  check('對照：平常按 4 會開抽屜', before === 1, `${before} 次`);
  check('用說的勸他時按 4、5：抽屜不開、不會推給 2 號，選項還在', on.on && !a.drawer && a.on && a.svc && !a.own.length, JSON.stringify({ on, a }));
  check('　按 2 說出第二句，不是廣播', on.on && !b.on && !!on.list?.[1] && b.own[0] === on.list[1] && !b.mic && !b.pause, JSON.stringify(b));
  await t.ctx.close();
}
async function phone() {
  const t = await open(PHONE, '?shot=play&absurd=none&quality=low'), { ev } = t;
  // 拿著武器，選項出現
  const over = await ev(() => { const s = window.__game.shift; s.react.mayhem.weapons.debug('equip', 'pistol'); T.go(0.6); s.debugCall({ safe: true }); T.go(12, () => s.react.greet?.on && document.querySelectorAll('#sceneSay button.say').length > 1); T.go(0.3); return { ...T.over(), cur: s.react.mayhem.weapons.cur, reload: getComputedStyle(document.getElementById('kReload')).visibility }; });
  check('手機：拿著手槍，選項上沒有壓到任何按鍵', over.n > 1 && !over.out.length && over.cur === 'pistol', JSON.stringify(over));
  // 躺在地上的 1 元：叮一聲會閃、會指方向
  const coin = await ev(() => { const s = window.__game.shift, rnd = Math.random; s.react.mayhem.weapons.debug('equip', null); s.coinRuns = false; Math.random = () => 0.9; s.debugAudit(); Math.random = rnd; T.go(0.3); let flash = 0, arrow = 0, big = 0; const base = 1.6; T.go(9, () => { if (!s.coin) return true; if (s.coin.flash > 0) { flash++; if (s.markScreen) arrow++; } big = Math.max(big, s.coin.glint?.scale.x ?? 0); }); return { note: T.note(), flash, arrow, big: +big.toFixed(1), base }; });
  check('手機：找 1 元看得到線索（會閃、箭頭指方向）', coin.flash > 20 && coin.arrow >= coin.flash * 0.9 && coin.big > 3 && /1 元|叮/.test(coin.note), JSON.stringify(coin));
  await t.ctx.close();
}
for (const r of await Promise.allSettled([pc(), phone()])) if (r.status === 'rejected') check('跑到一半壞了', false, String(r.reason?.stack ?? r.reason).slice(0, 500));
check('沒有錯誤', !errors.length, [...new Set(errors)].slice(0, 3).join(' | '));
console.log(`${n - bad}/${n} 通過，${((Date.now() - t0) / 1000).toFixed(0)} 秒`); await browser.close(); process.exit(bad ? 1 : 0);
