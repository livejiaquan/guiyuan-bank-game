// 分行場景截圖：固定站位、固定視角，改前改後用同一組比。順便印每個角度的 draw call 和三角形數。
// node tools/shoot-bank.mjs <輸出資料夾> [網址] ；VIEWS=desktop,mobile　SHOTS=teller,lobby 只拍其中幾張
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'shots';
const base = process.argv[3] ?? 'http://localhost:5302/';
const onlyView = process.env.VIEWS?.split(',');
const onlyShot = process.env.SHOTS?.split(',');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const views = {
  desktop: { opt: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }, q: 'high' },
  mobile: { opt: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, q: 'low' },
};
// [名稱, 站的位置 x,z, 看的點 x,y,z, 要不要留 HUD]
const shots = [
  ['teller', [0, 1.05], [0, 1.25, -6], true],
  ['desk', [0, 1.05], [0.1, 1.0, 0.1]],
  ['counter-left', [0.4, 1.6], [-6, 1.1, 0.2]],
  ['counter-right', [-0.4, 1.6], [6, 1.1, 0.2]],
  ['back', [0, 1.4], [-2.2, 1.5, 4.6]],
  ['office', [-2.5, 2.6], [-7.5, 1.2, 4.0]],
  ['lobby', [0, -12.6], [0, 1.5, 0]],
  ['counter-front', [-2.2, -4.6], [0.6, 1.0, -0.4]],
  ['queue', [3.4, -6.2], [-1.2, 0.7, -3.2]],
  ['atm', [-3.2, -7.2], [-8.4, 1.25, -9.2]],
  ['kiosk', [-3.6, -10.6], [-5.8, 1.1, -12.6]],
  ['forms', [3.6, -5.4], [6.0, 1.0, -3.1]],
  ['east', [2.4, -8.4], [8.8, 1.6, -7.4]],
  ['seats', [1.2, -4.2], [-3.6, 0.5, -7.2]],
  ['door', [0, -8.6], [0.6, 1.5, -14]],
  ['street', [0, -12.9], [1.5, 1.5, -20]],
  ['floor', [-1.5, -5.5], [1.5, 0, -8.5]],
];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [name, { opt, q }] of Object.entries(views)) {
  if (onlyView && !onlyView.includes(name)) continue;
  const ctx = await browser.newContext(opt);
  const page = await ctx.newPage();
  page.setDefaultTimeout(240000);
  const logs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) logs.push('pageerror: ' + e.message); });
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  await page.goto(`${base}?shot=play&quality=${q}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.phase === 'shift', null, { timeout: 240000 });
  await wait(1500);
  await page.evaluate(() => window.__game.advance(1.2));
  const stats = [];
  for (const [id, [px, pz], [x, y, z], hud] of shots) {
    if (onlyShot && !onlyShot.includes(id)) continue;
    await page.evaluate(([px2, pz2, x2, y2, z2, hud2]) => {
      const P = window.__game.player; P.guideT = 0; P.pos.set(px2, 0, pz2);
      const dx = x2 - px2, dz = z2 - pz2; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(y2 - 1.62, Math.hypot(dx, dz));
      for (const el of document.querySelectorAll('#app > :not(#world)')) el.style.visibility = hud2 ? '' : 'hidden';
      window.__game.advance(0.05);
    }, [px, pz, x, y, z, !!hud]);
    await wait(700);
    // 地板倒影會在同一格裡多畫一次場景，所以自己歸零，數「主鏡頭畫一格」總共幾個 draw call
    const info = await page.evaluate(() => new Promise((done) => {
      const g = window.__game, R = g.renderer, r = R.info, orig = R.render;
      let n = 0;
      r.autoReset = false;
      R.render = function (s, c) { if (c === g.camera) { if (n === 1) { R.render = orig; r.autoReset = true; done({ calls: r.render.calls, tris: r.render.triangles }); } else { n++; r.reset(); } } return orig.call(this, s, c); };
    }));
    stats.push(`${id}: ${info.calls} calls / ${Math.round(info.tris / 1000)}k tris`);
    await page.screenshot({ path: `${out}/${name}-${id}.png`, timeout: 240000 });
  }
  const mem = await page.evaluate(() => { const r = window.__game.renderer.info; return `${r.memory.geometries} geometries, ${r.memory.textures} textures`; });
  console.log(`[${name}/${q}] ${stats.join(' | ')} | ${mem}`);
  console.log(name, logs.length ? logs.slice(0, 8).join('\n') : 'no errors');
  await ctx.close();
}
await browser.close();
