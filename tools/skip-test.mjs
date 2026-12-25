// 對手戲「跳過這句」：第一下用真的按鍵／手指，之後一路跳到演完。四種螢幕都要按得到、不會卡住、不會把選項跳掉、演完按鈕收掉。
// CHROME=… node tools/skip-test.mjs [網址]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/'; let bad = 0;
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const run = async (id, n, width, height, touch) => {
  const p = await (await b.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch })).newPage(), err = []; p.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) err.push(e.message); });
  try {
    await p.goto(`${base}?shot=play&quality=low&absurd=none&rage=off&greet=off&scene=${id}`, { waitUntil: 'load', timeout: 40000 });
    await p.waitForFunction(() => { const P = window.__P = window.__game?.shift?.sceneplay; if (P?.phase === 'choose' && P.choices.open) P.pick(0); return P?.skippable && P.lineT > 0.6; }, null, { timeout: 40000, polling: 50 });
    const at = await p.evaluate(() => { const r = document.getElementById('sceneSkip').getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, h: r.height, 點得到: document.elementFromPoint(x, y)?.closest('#sceneSkip') !== null }; });
    if (touch) await p.touchscreen.tap(at.x, at.y); else await p.keyboard.press('Space');
    await p.waitForTimeout(200); const real = await p.evaluate(() => window.__P.skips ?? 0);
    const r = await p.evaluate(() => new Promise((ok) => { const P = window.__P, t0 = performance.now(), iv = setInterval(() => {
      if (P.over || performance.now() - t0 > 25000) { clearInterval(iv); return ok({ 演完: P.over, 秒: +((performance.now() - t0) / 1000).toFixed(1), 路: P.path.join(' '), 沒講話: P.path.includes('…'), 按鈕還在: !!document.getElementById('sceneSkip') }); }
      if (P.phase === 'choose' && P.choices.open) P.pick(0); else if (P.lineT > 0.5) P.skip(); }, 40); }));
    const ok = real === 1 && at.點得到 && (!touch || at.h >= 44) && r.演完 && !r.沒講話 && !r.按鈕還在 && !err.length; if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${id} ${n}　`, JSON.stringify({ 真的按一下: real, 高: Math.round(at.h), ...r }), err.slice(0, 2).join(' '));
  } catch (e) { bad++; console.log(`✗ ${id} ${n}　`, e.message.slice(0, 200)); }
  await p.context().close();
};
await Promise.all([run('wanghong', '電腦', 1280, 720, false), run('wanghong', '手機', 390, 844, true), run('taxi', '小手機', 360, 640, true), run('taxi', '手機橫式', 844, 390, true)]);
await b.close(); console.log(bad ? `${bad} 項沒過` : '全部通過'); process.exitCode = bad ? 1 : 0;
