// 讓原本就有的測試從第二班、第三班開始跑（很多東西整個網頁只建一次，第一班沒事、第二班才壞）。測試本身不用改：
//   NTH=3 node --import ./tools/nth-shift.mjs tools/weapons-test.mjs http://127.0.0.1:5218/
// 做法：網頁開好之後先弄亂（開抽屜、拿槍、開一槍、叫人、手上拿著印章）再叫「再上一班」那個函式，做 NTH-1 次，才把頁面交給測試。
import { chromium } from 'playwright-core';

const N = +(process.env.NTH ?? 2), launch = chromium.launch.bind(chromium);
async function replay(page) {
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000, polling: 50 });
  for (let i = 1; i < N; i++) {
    await page.evaluate(() => {
      const g = window.__game, s = g.shift, W = s.react.mayhem.weapons, P = g.player;
      try { if (!s.svc) P.onAction('quick:call'); g.advance(2); s.hover = { id: 'stamp', obj: g.branch.anchors.stamp }; P.onAction('use'); if (!W.drawerOpen) W.use({ id: 'wp:drawer' }); g.advance(0.6); P.yaw = 0; P.pitch = 0.5; P.onAction('throw'); g.advance(0.5); } catch (e) { console.warn('弄亂上一班的時候', e.message); }
      g.startShift();
    });
    await page.waitForFunction(() => { const s = window.__game.shift; return s.phase === 'shift' && s.react.mayhem?.weapons && s.react.mayhem.world?.ready && s.absurd && s.pace && s.police.chase && s.react.rage && s.react.greet; }, null, { timeout: 60000, polling: 50 });
  }
}
chromium.launch = async (...a) => {
  const b = await launch(...a), ctx0 = b.newContext.bind(b);
  const wrapPage = (p) => { const go = p.goto.bind(p); p.goto = async (url, o) => { const r = await go(url, o); if (/[?&]shot=play/.test(url) && N > 1) await replay(p); return r; }; return p; };
  const wrapCtx = (c) => { const np = c.newPage.bind(c); c.newPage = async () => wrapPage(await np()); return c; };
  b.newContext = async (...x) => wrapCtx(await ctx0(...x));
  b.newPage = async (o) => (await b.newContext(o)).newPage();
  return b;
};
console.log(`（從第 ${N} 班開始測）`);
