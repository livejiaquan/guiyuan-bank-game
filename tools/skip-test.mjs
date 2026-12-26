// 對手戲「跳過這句」：第一下用真的按鍵／手指，之後一路跳到演完。四種螢幕都要按得到、不會卡住、不會把選項跳掉、演完按鈕收掉。
// 平常打招呼的選項：沒有「跳過這句」，每一句的正中央都點得到（不會被叫號那幾顆鍵吃掉）。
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
      if (P.over || performance.now() - t0 > 40000) { clearInterval(iv); return ok({ 演完: P.over, 秒: +((performance.now() - t0) / 1000).toFixed(1), 路: P.path.join(' '), 沒講話: P.path.includes('…'), 按鈕還在: !!document.getElementById('sceneSkip') }); }
      if (P.phase === 'choose' && P.choices.open) P.pick(0); else if (P.lineT > 0.5) P.skip(); }, 40); }));
    const ok = real === 1 && at.點得到 && (!touch || at.h >= 44) && r.演完 && !r.沒講話 && !r.按鈕還在 && !err.length; if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${id} ${n}　`, JSON.stringify({ 真的按一下: real, 高: Math.round(at.h), ...r }), err.slice(0, 2).join(' '));
  } catch (e) { bad++; console.log(`✗ ${id} ${n}　`, e.message.slice(0, 200)); }
  await p.context().close();
};
const greet = async (n, width, height, touch) => {
  const p = await (await b.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch })).newPage(), err = []; p.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) err.push(e.message); });
  try {
    await p.goto(`${base}?shot=play&quality=low&absurd=none&rage=off`, { waitUntil: 'load', timeout: 40000 });
    await p.waitForFunction(() => window.__game?.shift?.phase === 'shift' && window.__game.shift.react.greet, null, { timeout: 40000 });
    await p.evaluate(() => window.__game.shift.debugArch('uncle')); await p.waitForFunction(() => document.querySelectorAll('#sceneSay.open .say').length >= 2, null, { timeout: 20000 }); await p.waitForTimeout(500);
    const r = await p.evaluate(async () => { document.body.classList.remove('greeting'); let shown = 0; for (let i = 0; i < 30; i++) { await new Promise((ok) => requestAnimationFrame(ok)); if (getComputedStyle(document.getElementById('sceneSkip')).visibility === 'visible') shown++; } // greeting 這個字別人也會拿掉，位置不能靠它
      return { 跳過出現: shown, 選項: [...document.querySelectorAll('#sceneSay .say')].map((e) => { const q = e.getBoundingClientRect(); return document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)?.closest('.say') === e && document.elementFromPoint(q.x + 12, q.bottom - 6)?.closest('.say') === e; }) }; });
    if (!touch) await p.keyboard.press('Space'); await p.waitForTimeout(150);
    if (!touch) { // 選項剛跳出來就按：第二句要算數，不能當作沒按；第一句（1 也是叫號）那 0.6 秒內不收
      const early = async (key) => { await p.evaluate(() => { window.__game.shift.react.greet.end(); window.__game.shift.debugArch('office'); }); await p.waitForFunction(() => window.__game.shift.react.greet.ui?.open && window.__game.shift.react.greet.ui.age !== undefined, null, { timeout: 20000, polling: 'raf' }); await p.keyboard.press(key); const at = await p.evaluate(() => window.__game.shift.react.greet.ui?.age ?? 0); await p.waitForTimeout(900); return { at: +at.toFixed(2), 選了: await p.evaluate(() => !window.__game.shift.react.greet.ui?.open) }; };
      r.按2 = await early('2'); r.按1 = await early('1'); r.早按 = r.按2.選了 && (!r.按1.選了 || r.按1.at >= 0.6);
    }
    const ok = !r.跳過出現 && r.早按 !== false && r.選項.length >= 2 && (!touch || r.選項.every(Boolean)) && !err.length; if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} 打招呼 ${n}　`, JSON.stringify(r), err.slice(0, 2).join(' '));
  } catch (e) { bad++; console.log(`✗ 打招呼 ${n}　`, e.message.slice(0, 200)); }
  await p.context().close();
};
await Promise.all([greet('電腦', 1280, 720, false), greet('手機', 390, 844, true), greet('小手機', 360, 640, true), greet('手機橫式', 844, 390, true)]);
await Promise.all([run('wanghong', '電腦', 1280, 720, false), run('wanghong', '手機', 390, 844, true), run('taxi', '小手機', 360, 640, true), run('taxi', '手機橫式', 844, 390, true)]);
await b.close(); console.log(bad ? `${bad} 項沒過` : '全部通過'); process.exitCode = bad ? 1 : 0;
