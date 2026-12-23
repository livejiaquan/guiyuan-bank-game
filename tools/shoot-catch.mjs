// 客人接住東西丟回來：七個時刻的截圖（伸手、接住停頓、蓄力、飛回來、打到你、叫主管、襄理道歉），手機直向和桌機各一組，最後合成一張對照圖。
// node tools/shoot-catch.mjs <outDir> [baseUrl]      VIEWS=desktop,mobile  KIND=stamp
// 亂數固定種子；每張圖截之前先把遊戲時間停住。
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const out = process.argv[2] ?? 'shots-catch';
const base = process.argv[3] ?? 'http://localhost:5183/';
const onlyViews = process.env.VIEWS?.split(',');
const KIND = process.env.KIND ?? 'stamp';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const views = {
  desktop: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const MOMENTS = [['1-reach', '伸手'], ['2-hold', '接住停頓'], ['3-windup', '蓄力'], ['4-fly', '飛回來'], ['5-hit', '打到你'], ['6-scold', '叫主管'], ['7-boss', '襄理道歉']];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

for (const [view, opt] of Object.entries(views)) {
  if (onlyViews && !onlyViews.includes(view)) continue;
  const ctx = await browser.newContext(opt);
  await ctx.addInitScript(() => { // 固定亂數
    let a = 0x9e3779b9;
    Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(`${view}: ${e.message}`); });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const snap = async (id) => { await wait(350); await page.screenshot({ path: `${out}/${view}-${id}.png` }); };
  // 遊戲平常是停住的（不然兩次呼叫之間畫面自己會往前跑）；這裡一格一格往前，直到條件成立（最多 sec 秒）再停住。pre：開始前先做的事
  const until = (cond, sec = 12, pre = '') => ev(([src, max, before]) => {
    const g = window.__game, s = g.shift, C = s.react.mayhem.catches, f = new Function('g', 'C', 'q', `return (${src});`);
    const hold = (v) => { s.timeScale = v ? 0 : 1; s.react.mayhem.fx.frozen = v; };
    hold(false);
    if (before) new Function('g', 'C', before)(g, C);
    let ok = false;
    for (let t = 0; t < max && !ok; t += 1 / 60) { g.advance(1 / 60, 1 / 60); ok = !!f(g, C, C.seq); }
    hold(true);
    return ok;
  }, [cond, sec, pre]);

  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.catches, null, { timeout: 90000 });
  await wait(1500);
  const ok = await ev(() => {
    const g = window.__game, s = g.shift, P = g.player;
    g.advance(1); P.guide = () => {};
    const c = s.debugArch('uncle', {}); if (!c) return 'no customer';
    for (let i = 0; i < 60 && !s.svc?.arrived; i++) g.advance(0.5);
    P.pos.set(0, 0, 1.05); g.advance(0.3);
    s.timeScale = 0; s.react.mayhem.fx.frozen = true;
    return true;
  });
  if (ok !== true) { errors.push(`${view}: ${ok}`); continue; }
  const step = async (id, cond, sec, pre) => { if (await until(cond, sec, pre)) await snap(id); else errors.push(`${view}: 等不到 ${id}`); };
  await step('1-reach', "q?.stage === 'reach' && q.t >= 0.12", 2, `C.force = true; g.shift.debugThrow('${KIND}');`);
  await ev(() => { window.__game.shift.react.mayhem.catches.force = null; });
  await step('2-hold', "q?.stage === 'hold' && q.t >= 0.2", 2);
  await step('3-windup', "q?.stage === 'windup' && q.t >= 0.42", 2);
  await step('4-fly', "q?.stage === 'thrown' && q.back && q.back.mesh.position.distanceTo(g.camera.position) < 1.25", 2);
  await step('5-hit', "q?.back?.struck && q.t >= 0.3", 2);
  await step('6-scold', "q?.stage === 'thrown' && q.t >= 2.3", 4);
  // 按鈴叫襄理，退到看得到襄理和客人的位置
  await until("q?.stage === 'wait'", 6);
  await ev(([m]) => { { const g = window.__game; g.shift.hover = { id: 'boss_bell' }; g.player.onAction('use'); } const P = window.__game.player; P.pos.set(m ? -1.3 : -0.9, 0, m ? 3.1 : 2.3); const dx = (m ? 0.55 : 0.5) - P.pos.x, dz = -0.05 - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = -0.1; }, [view === 'mobile']);
  await step('7-boss', "q?.stage === 'bossHere' && q.t >= 0.9", 20);
  const info = await ev(() => { const g = window.__game, C = g.shift.react.mayhem.catches; return { stats: C.stats, ledger: g.ledger.timeline.filter((e) => /^catch|complaint|boss_out/.test(e.kind)).map((e) => `${e.kind}: ${e.text}`) }; });
  console.log(view, JSON.stringify(info, null, 1));
  await ctx.close();
}

// 合成一張對照圖：上排桌機、下排手機，每格標上是哪個時刻
{
  const page = await (await browser.newContext({ viewport: { width: 2200, height: 1200 } })).newPage();
  const img = (view, id) => { const f = `${out}/${view}-${id}.png`; return fs.existsSync(f) ? `data:image/png;base64,${fs.readFileSync(f).toString('base64')}` : ''; };
  const row = (view, h) => `<div class="row">${MOMENTS.map(([id, name]) => `<figure><img src="${img(view, id)}" style="height:${h}px"><figcaption>${name}</figcaption></figure>`).join('')}</div>`;
  await page.setContent(`<style>body{margin:0;background:#1b2420;font-family:"Noto Sans TC","Noto Sans CJK TC",sans-serif;color:#fff;padding:18px;width:max-content}h1{font-size:26px;margin:0 0 4px}h2{font-size:18px;margin:16px 0 8px;color:#ffd21f}.row{display:flex;gap:10px}figure{margin:0}figcaption{font-size:18px;text-align:center;padding:6px 0}img{display:block;border-radius:6px}</style>
    <h1>客人接住你丟的東西，丟回來罵你</h1><h2>桌機 1366×768</h2>${row('desktop', 300)}<h2>手機直向 390×844</h2>${row('mobile', 560)}`);
  await wait(300);
  await page.locator('body').screenshot({ path: `${out}/catch-compare.png` });
}
await browser.close();
if (errors.length) { console.log('問題：\n' + errors.join('\n')); process.exit(1); }
console.log(`OK → ${out}/catch-compare.png`);
