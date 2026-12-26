// 提示和按鍵有沒有講清楚：真的按鍵盤、真的用手指點。
//   Esc 關得掉「怎麼玩」；窗口有人時按一下叫號只提醒，再按才算；詐騙案的便利貼、黃圈、Q 跟工作單指同一步；
//   有選項可以選的時候，拿著武器也不會有按鍵壓在上面；有人要衝進來、讓你用說的勸他時，數字鍵只管選項；找 1 元看得到線索；
//   手機直式：廣播那一條不蓋到點得到的東西、便利貼和別人的泡泡，唸完就收
// node tools/prompt-test.mjs [vite 網址]　ONLY=pc,phone,廣播,零錢袋360（名字開頭）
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
  await page.evaluate(() => { D.own.length = 0; }); await page.keyboard.press('2'); const early = await ev(() => { const R = window.__game.shift.react.rage, n = D.own.length, on = R.talk.on; T.go(0.7); return { n, on, after: D.own.length, still: R.talk.on }; }); // 選項剛跳出來 0.6 秒內按的先記著，時間到再算（choices.js 的 FRESH）
  const b = await ev(() => { T.go(0.3); return { ...D, on: window.__game.shift.react.rage.talk.on }; });
  check('對照：平常按 4 會開抽屜', before === 1, `${before} 次`);
  check('用說的勸他時按 4、5：抽屜不開、不會推給 2 號，選項還在', on.on && !a.drawer && a.on && a.svc && !a.own.length, JSON.stringify({ on, a }));
  check('　選項剛跳出來就按 2：先記著，不到一秒就算數', early.on && !early.still, JSON.stringify(early));
  check('　過了 0.6 秒按 2 說出第二句，不是廣播', on.on && !b.on && !!on.list?.[1] && b.own[0] === on.list[1] && !b.mic && !b.pause, JSON.stringify(b));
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
// 手機直式：他一邊辦、廣播一邊響（叫號、珮珮姐叫 2 號、你自己按廣播）。每一步遊戲自己帶的角度，加上你自己低頭看桌面
const COINS = 'N03'; // 換零錢的飲料店店員
// bag：客人拎一袋硬幣來換零錢，袋子由好幾個零件組成，要算整袋的大小
async function announce(width, height, bag = false) {
  const t = await open({ ...PHONE, viewport: { width, height } }, '?shot=play&absurd=none&quality=low&greet=off'), { ev } = t, rows = [];
  await ev((id) => { const s = window.__game.shift; let v; if (id) { s.debugArch(null, { id }); T.go(3.3); s.react.greet?.end?.(); v = s.svc; v.steps = ['id', 'computer', 'stamp', 'give']; v.stepIndex = 0; v.flaw = null; v.flawState = 'none'; } else v = T.serve(['id', 'computer', 'stamp', 'give']); v.patienceMax = 1e6; T.go(3); }, bag ? COINS : null);
  if (bag && !(await ev(() => !!window.__game.shift.svc?.items.coinbag))) check(`${width}×${height}：客人有帶零錢袋來`, false, COINS);
  const CALL = '來賓 A112 號，請到 3 號櫃檯', LONG = '各位來賓，領一千塊跟補摺不用抽號碼牌，左手邊的自動櫃員機不用等。';
  for (const [name, step, text, down] of [['證件', 0, CALL], ['鍵盤', 1, CALL], ['印章', 2, CALL], ['交還', 3, CALL], ['鍵盤長句', 1, LONG], ['印章長句', 2, LONG], ['低頭', 2, CALL, -0.6], ['低頭長句', 2, LONG, -0.6], ['很低頭', 2, CALL, -0.85]].filter(([n]) => !bag || /鍵盤|低頭長句|印章長句/.test(n))) {
    rows.push({ name, down, ...await ev(([step, text, down, name]) => {
      const g = window.__game, s = g.shift, P = g.player, v = s.svc, V = s.director.pack.view, R = { shown: 0, frames: 0, things: 0, over: 0, eats: 0, late: 0, id: [] };
      const look = () => { if (down) { P.guideT = P.gazeT = 0; P.yaw = 0; P.pitch = down; } };
      v.stepIndex = step; s.director.clear?.(); T.go(8, () => !s.director.cur && !V.list.length); T.go(2.5, () => { look(); });
      s.voice.say({ tier: 'A', name: '客人', text: `${name}，這樣就可以了嗎？`, person: v.customer.person }); s.voice.say({ tier: 'A', name: '叫號廣播', text, key: /A112/.test(text) ? 'call_112' : undefined }); /* 跟真的叫號一樣帶錄音檔：沒錄音的句子不會講出口 */
      let began = false, end = null, open = 0;
      T.go(20, () => {
        look(); const c = s.director.cur, b = V.list.find((x) => x.call), on = /廣播/.test(c?.name ?? ''); began ||= on; if (began && !on) end ??= 0; if (on && s.director.open(c)) open++; const up = !!b && b.el.style.visibility !== 'hidden', cnt = on && open > 6; // 前 0.3 秒等位子不算
        if (cnt) R.frames++; if (!up) return began && !on; if (cnt) R.shown++; if (end != null) R.late = +(end += 0.05).toFixed(2);
        const q = b.el.getBoundingClientRect(); /* 不量 box：它有彈出動畫，會縮小 */ R.at = [q.left, q.top, q.right, q.bottom].map(Math.round);
        g.scene.updateMatrixWorld(); const far = s.ray.far; s.ray.far = 2.5; // 真的從框裡面每一格射出去，看點不點得到東西
        for (let x = q.left + 2; x < q.right; x += 12) for (let y = q.top + 2; y < q.bottom; y += 8) { s.ray.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, g.camera);
          const h = s.ray.intersectObjects([...s.branch.interact, ...s.dynamic], true)[0]; let o = h?.object; while (o && !o.userData.interact) o = o.parent; for (let p = o; p; p = p.parent) if (!p.visible) o = null; // 被拿走、收起來的看不見，射線還是會打到
          if (o) { s.ray.far = h.distance - 0.02; const shut = s.ray.intersectObjects(g.scene.children, true).some((q) => { if (q.object.material?.transparent) return false; for (let p = q.object; p; p = p.parent) if (!p.visible || p === o) return false; return true; }); s.ray.far = 2.5; if (shut) o = null; } // 被電腦螢幕之類的擋住，本來就看不到
          if (o) { R.things++; if (!R.id.includes(o.userData.interact.id)) R.id.push(o.userData.interact.id); } }
        s.ray.far = far; if (document.elementFromPoint((q.left + q.right) / 2, (q.top + q.bottom) / 2)?.closest('#bubbles')) R.eats++;
        let lap = 0; for (const e of [document.getElementById('goal'), ...V.list.filter((x) => x !== b && x.el.style.visibility !== 'hidden').map((x) => x.el)]) { const p = e.getBoundingClientRect(); if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3) lap++; }
        if (lap && R.lap) R.over++; R.lap = lap; // 便利貼突然變兩行，廣播條下一格才讓開：只疊一格看不出來，連兩格才算
      }); return R; }, [step, text, down, name]) });
  }
  const at = `${width}×${height}${bag ? '（櫃檯上有零錢袋）' : ''}`, say = (f, L = rows) => L.map((r) => `${r.name} ${f(r)}`).join('；'), sit = rows.filter((r) => !(r.down < -0.8));
  check(`${at}：廣播唸的時候看得到那一條`, sit.every((r) => r.frames > 10 && r.shown >= r.frames * 0.9), say((r) => `${r.shown}/${r.frames} 格 ${JSON.stringify(r.at)}`)); // 「很低頭」整個畫面都是桌面，沒位子就不寫
  check(`${at}：　不蓋到點得到的東西，也不擋點擊`, rows.every((r) => !r.things && !r.eats), say((r) => (r.things ? `蓋到 ${r.id}` : '沒有')));
  check(`${at}：　不疊到便利貼和別人的泡泡，唸完 0.5 秒內收掉`, rows.every((r) => !r.over && r.late <= 0.5), say((r) => `疊到 ${r.over} 格、${r.late} 秒`));
  await t.ctx.close();
}
const V3 = [[360, 640], [390, 844], [412, 915]], JOBS = Object.entries({ pc, phone, ...Object.fromEntries(V3.flatMap(([w, h]) => [[`廣播${w}`, () => announce(w, h)], [`零錢袋${w}`, () => announce(w, h, true)]])) }).filter(([k]) => !process.env.ONLY || process.env.ONLY.split(',').some((x) => k.startsWith(x)));
await Promise.all([0, 1].map(async () => { while (JOBS.length) { const [k, f] = JOBS.shift(); await f().catch((e) => check(`${k} 跑到一半壞了`, false, String(e?.stack ?? e).slice(0, 500))); } })); // 同時最多兩頁
check('沒有錯誤', !errors.length, [...new Set(errors)].slice(0, 3).join(' | '));
console.log(`${n - bad}/${n} 通過，${((Date.now() - t0) / 1000).toFixed(0)} 秒`); await browser.close(); process.exit(bad ? 1 : 0);
