// 對手戲有沒有哪一句掉回瀏覽器代唸：真的開遊戲，用 playScene 載入那一段（清單跟著進來），再把每一句台詞和選項用 voice.play 真的播一次。
// node tools/scene-voice-test.mjs [網址]     ONLY=pay_4,baby 只測幾段；JOBS=4 開幾頁
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/', only = process.env.ONLY?.split(','), t0 = Date.now();
const LATER = process.env.NEW ? [] : JSON.parse(readFileSync('src/data/scene-plan.json')).filter((d) => d.new).map((d) => d.id); // 還沒錄音的新對手戲預設不排，不檢查；NEW=1 連它們一起
const defs = readdirSync('src/data/scenes').filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`src/data/scenes/${f}`))).filter((d) => d.weight !== 0 && !LATER.includes(d.id) && (!only || only.includes(d.id)));
const spoken = (t) => /[\u4e00-\u9fffA-Za-z0-9]/.test(t.replace(/（[^）]*）/g, '')); // 只有動作的句子本來就沒有聲音
const heard = (d) => { const f = `public/voices/scenes/${d.id}.json`, list = existsSync(f) ? JSON.parse(readFileSync(f)) : {}; return Object.entries(d.nodes).map(([at, n]) => [at, !process.env.NEW && n.quiet && !(n.lines ?? []).every((l) => list[`sc_${d.id}_${l.id}`]) ? { ...n, ...n.quiet } : n]); }; // 節點有 quiet：新句子沒錄音時演的是那一版（scene-play/play.js 的 #go），那幾句新的不會出現
const lines = (d) => [...heard(d), ['hit', d.hit], ['leave', d.leave]].flatMap(([at, n]) => [...(n.lines ?? []).map((l) => [`sc_${d.id}_${l.id}`, l.say ?? l.text]), ...(n.choices ?? []).map((c, i) => [`sc_${d.id}_${at}_c${i + 1}`, c.say ?? c.text])]);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
let at = 0, n = 0, mute = 0; const fake = [], errors = [];
await Promise.all(Array.from({ length: +(process.env.JOBS ?? 4) }, async () => {
  const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.goto(base + '?quality=low', { waitUntil: 'networkidle' });
  await page.click('#begin');
  await page.waitForFunction(() => window.__game?.shift?.voice && window.__game.audio?.ctx, null, { timeout: 60000 });
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); // 不用畫面，省電腦
  while (at < defs.length) {
    const d = defs[at++], list = lines(d).filter(([, t]) => spoken(t) || !++mute);
    const bad = await page.evaluate(async ([id, list]) => {
      const s = window.__game.shift, v = s.voice, out = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));
      s.playScene(id).catch((e) => out.push([id, String(e)]));
      for (let i = 0; i < 200 && !v.manifest[list[0][0]]; i++) await wait(25); // 等引擎把這段的清單抓進來
      v.director = null;
      for (const [key, text] of list) {
        v.play({ key, text });
        for (let i = 0; i < 800 && !v.current; i++) await wait(10);
        if (!v.current?.src || v.current.fake) out.push([key, text]);
        v.stop(); v.cache.delete(key);
      }
      return out;
    }, [d.id, list]);
    n += list.length; fake.push(...bad);
  }
}));
// 還沒錄音的：照樣演得起來，而且不去抓那份不存在的清單（打包版的預覽伺服器對不存在的檔案也回 200，所以看有沒有去抓，不看 404）
const bare = readdirSync('src/data/scenes').map((f) => f.slice(0, -5)).filter((id) => !existsSync(`public/voices/scenes/${id}.json`)).slice(0, 3);
if (bare.length && !only) {
  const page = await (await browser.newContext({ viewport: { width: 320, height: 200 } })).newPage(), asked = []; page.on('request', (r) => { const m = /voices\/scenes\/(.+)\.json/.exec(r.url()); if (m) asked.push(m[1]); });
  await page.goto(base + '?shot=play&quality=low&absurd=none&greet=off', { waitUntil: 'load' }); await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready, null, { timeout: 90000 });
  for (const id of bare) {
    const on = await page.evaluate(async (id) => { const g = window.__game, wait = (ms) => new Promise((r) => setTimeout(r, ms)); g.startShift(); await wait(1200); const s = g.shift; s.playScene(id, { place: true }).catch(() => {}); for (let i = 0; i < 80 && !s.sceneplay?.on; i++) { g.advance(0.2, 0.05); await wait(50); } return !!s.sceneplay?.on; }, id);
    if (!on) errors.push(`沒錄音的「${id}」演不起來`); if (asked.includes(id)) errors.push(`沒錄音的「${id}」還是去抓了 voices/scenes/${id}.json`);
  }
}
await browser.close();
for (const [k, t] of fake.slice(0, 30)) console.log('代唸', k, t);
console.log(`${fake.length || errors.length ? 'FAIL' : 'PASS'} ${defs.length} 段 ${n} 句，代唸 ${fake.length} 句（另有 ${mute} 句只有動作，沒有聲音）${errors.length ? '；JS 錯誤 ' + errors.slice(0, 2) : ''}，${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
process.exit(fake.length || errors.length ? 1 : 0);
