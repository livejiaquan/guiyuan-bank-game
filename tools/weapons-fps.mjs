// 5 具屍體、武器連發、零錢倒滿地時的每秒畫格數，跟同一個視角平常的樣子對照（各量 6 秒）。
// CHROME=<用內顯的瀏覽器> node tools/weapons-fps.mjs [baseUrl]    數字只能拿來跟同一台、同一次的「平常」比。
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const views = { '桌機 1366×768': { viewport: { width: 1366, height: 768 } }, '手機 390×844': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
console.log('| 畫面 | 平常 | 5 具屍體 | 5 具屍體＋手槍連發 | 零錢倒滿地 | 繪圖晶片 |\n|---|---|---|---|---|---|');
for (const [name, opt] of Object.entries(views)) {
  const page = await (await browser.newContext(opt)).newPage();
  await page.goto(base + '?shot=play&absurd=none', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  const ready = () => page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.react.mayhem.world?.ready && window.__game.shift.absurd, null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    const g = window.__game, s = g.shift, P = g.player, W = s.react.mayhem.weapons, A = W.after;
    P.enabled = true; P.pos.set(0, 0, -2.2); P.yaw = 0; P.pitch = -0.12;
    const measure = (sec, each) => new Promise((res) => { const f = []; let t0, last; const tick = (t) => { t0 ??= t; if (last) f.push(t - last); last = t; P.pos.set(0, 0, -2.2); P.yaw = 0; P.pitch = -0.12; each?.(); if (t - t0 < sec * 1000) requestAnimationFrame(tick); else { f.sort((a, b) => a - b); res(`${(f.length / (t - t0) * 1000).toFixed(0)}（最慢 5%：${(1000 / f[Math.floor(f.length * 0.95)]).toFixed(0)}）`); } }; requestAnimationFrame(tick); });
    const normal = await measure(6);
    const L = s.crowd.list.filter((c) => c.state === 'waiting').slice(0, 5);
    L.forEach((c, i) => { c.event = { ...c.event, arch: 'uncle', emo: '不耐煩', protected: false }; s.react.traits.delete(c.person); if (c.seat) { c.seat.taken = null; c.seat = null; } c.sit = 0; c.pos.set(-2.4 + i * 1.2, 0, -5.5); });
    W.debug('equip', 'pistol');
    for (const c of L) A.hit({ kind: 'customer', customer: c, person: c.person }, { weapon: 'pistol', zone: 'head', dir: new P.pos.constructor(0, 0, -1), at: c.pos.clone().setY(1.5), dmg: 2, power: 1.3 });
    await measure(4);
    const bodies = A.corpses.length, still = await measure(6);
    const n0 = W.shots, firing = await measure(6, () => { if (W.reloading > 0) W.debug('ready'); P.onAction('throw'); });
    const gl = document.createElement('canvas').getContext('webgl'), e = gl.getExtension('WEBGL_debug_renderer_info');
    return { normal, still, firing, bodies, shots: W.shots - n0, gpu: gl.getParameter(e.UNMASKED_RENDERER_WEBGL) };
  });
  // 零錢另外開一班量，不跟屍體疊在一起
  await page.goto(base + '?shot=play&absurd=none', { waitUntil: 'networkidle' }); await ready(); await page.waitForTimeout(3000);
  const c = await page.evaluate(async () => {
    const g = window.__game, s = g.shift, P = g.player; P.enabled = true; s.absurd.begin('coins'); const e = () => s.absurd.find('coins');
    for (let i = 0; i < 400 && e()?.phase !== 'spilled'; i++) g.advance(0.1, 0.05);
    await new Promise((q) => setTimeout(q, 2000));
    const fps = await new Promise((res) => { const f = []; let t0, last; const tick = (t) => { t0 ??= t; if (last) f.push(t - last); last = t; P.pos.set(0, 0, -2.2); P.yaw = 0; P.pitch = -0.12; if (t - t0 < 6000) requestAnimationFrame(tick); else { f.sort((a, b) => a - b); res(`${(f.length / (t - t0) * 1000).toFixed(0)}（最慢 5%：${(1000 / f[Math.floor(f.length * 0.95)]).toFixed(0)}）`); } }; requestAnimationFrame(tick); });
    return { fps, live: e()?.sea.live, phase: e()?.phase };
  });
  console.log(`| ${name} | ${r.normal} | ${r.still} | ${r.firing} | ${c.fps} | ${r.gpu.replace(/\|/g, '/').slice(0, 60)} |  屍體 ${r.bodies}、開 ${r.shots} 槍、零錢 ${c.live} 枚（${c.phase}）`);
  await page.context().close();
}
await browser.close();
