// 按下去的時候客人還在，按到一半他剛好走了：不能出錯，也不能算到下一位頭上。
//   電腦：準星剛滑開 0.2 秒內按 E 還算對準他；手機：手指按下去記住點到誰，放開才算
// 亂玩測試（手機種子 2）撞到過：Cannot read properties of null (reading 'customer')
//   node tools/gone-test.mjs [網址]
import { openGame, launch, reporter, args } from './play-kit.mjs';
const { base } = args(), browser = await launch(), R = reporter();
await Promise.all([false, true].map(async (touch) => {
  const G = await openGame(browser, { base, seed: 1, touch, query: 'absurd=none' }), { page, I } = G, name = touch ? '手機' : '電腦';
  for (const no of [1, 2]) { // 第二班也要：每班重新設的東西換班後可能指到舊的那一班
    const at = await page.evaluate(async () => {
      K.P.pos.set(0, 0, 1.05); await K.until(() => K.s.crowd.waiting.length, 30); K.aim('call'); K.P.onAction('use');
      await K.until(() => K.s.svc?.arrived && !K.s.sceneplay && !K.s.react.greet?.on, 60); const p = K.s.svc?.customer.person; if (!p) return null;
      // 找一個手指真的點得到他的地方（不是點到泡泡、字幕）
      for (const dy of [0.45, 0.3, 0.6, 0.15, 0]) { const v = K.head(p).clone(); v.y -= dy; K.look(v); await K.run(0.1); K.look(v); await K.run(K.DT); if (K.s.hover?.id === 'customer' && document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.tagName === 'CANVAS') return { x: innerWidth / 2, y: innerHeight / 2 }; }
      return null;
    });
    if (!at) { R.fail(`${name} 第 ${no} 班`, '客人在窗口，準星卻對不到他'); break; }
    const go = () => page.evaluate(() => { const s = K.s, id = s.downHit?.h?.id ?? null, served = s.s.served; s.react.k.endService({}); return { id, served, svc: !!s.svc }; });
    let d; if (touch) { await I.send('touchStart', [[at.x, at.y]]); d = await go(); await I.send('touchEnd', []); } else { d = await go(); await I.use(); }
    if (touch) R.check(`${name} 第 ${no} 班：按下去時點到的是客人`, d.id === 'customer', `點到 ${d.id}`);
    await G.run(1); const errs = page.jsErrors.splice(0);
    R.check(`${name} 第 ${no} 班：客人剛走時放開手指／按 E，不出錯`, !d.svc && !errs.length, errs[0] ?? '');
    if (no === 1) await G.nextShift();
  }
}));
await browser.close(); console.log(`通過 ${R.ok}，沒過 ${R.bad.size}`); process.exit(R.bad.size ? 1 : 0);
