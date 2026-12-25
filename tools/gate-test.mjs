// 三點半的鐵門：系統自己放的不會壓到要離開的人，最後還是會關上；玩家自己亂按照樣壓得到人。
// node tools/gate-test.mjs [網址]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/'; let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${JSON.stringify(info)}`); };
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const open = async () => {
  const page = await b.newPage({ viewport: { width: 200, height: 120 } }); page.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) check('沒有錯誤', false, e.message); });
  await page.goto(`${base}?shot=play&quality=low&absurd=none&rage=off&greet=off`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.absurd && window.__game.shift.react.daily, null, { timeout: 90000 });
  await page.evaluate(() => { const g = window.__game; window.requestAnimationFrame = () => 0; g.renderer.render = () => {}; g.shift.pace.off = true; g.shift.coinRuns = false; });
  return page;
};
const jobs = [0, 1, 2].map((k) => async () => {
  const page = await open(), r = await page.evaluate((k) => {
    const g = window.__game, s = g.shift, gate = s.branch.anchors.gate.state; g.advance(k * 3 + 1, 0.05); const n = s.crowd.list.length; s.minutes = 15 * 60 + 29.8;
    let shut = null, low = 0; for (let t = 0; t < 45; t += 0.05) { g.advance(0.05, 0.05); if (gate.open < 0.75 && s.crowd.list.some((c) => !c.dead && Math.abs(c.pos.z + 14) < 0.5 && Math.abs(c.pos.x) < 2.4)) low++; if (gate.open < 0.02 && shut === null) shut = +t.toFixed(1); }
    return { 客人: n, 幾秒後關上: shut, 壓到: s.ledger.count('gate_flatten'), 門低的時候有人在門下: low, 鐵門客訴: s.ledger.complaints.filter((c) => /鐵捲門/.test(c.text)).length };
  }, k);
  check('三點半系統放的門：會關上、沒有壓到人', r.壓到 === 0 && r.鐵門客訴 === 0 && r.幾秒後關上 !== null && r.幾秒後關上 < 40, r); await page.close();
});
jobs.push(async () => {
  const page = await open(), r = await page.evaluate(() => {
    const g = window.__game, s = g.shift; g.advance(1, 0.05); const c = s.crowd.list.find((x) => x.state === 'waiting'); s.crowd.leave(c);
    for (let t = 0; t < 40 && c.pos.z > -12.8; t += 0.05) g.advance(0.05, 0.05);
    const z = +c.pos.z.toFixed(1); s.debugGate(); for (let t = 0; t < 3; t += 0.05) g.advance(0.05, 0.05); return { 按的時候他在: z, 壓到: s.ledger.count('gate_flatten') };
  });
  check('玩家自己亂按：照樣壓得到人', r.壓到 >= 1, r); await page.close();
});
for (const j of jobs) await j();
await b.close(); console.log(bad ? `${bad} 項沒過` : '全部通過'); process.exitCode = bad ? 1 : 0;
