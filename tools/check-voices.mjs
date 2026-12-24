// 預錄語音檢查（headless Chromium）：
//   1. manifest.json 裡每一個 key 的 mp3 都抓得到、是音檔、瀏覽器解得開、不是靜音。
//   2. 真的按「開始上班」（有 AudioContext）之後，直接給文字的台詞（voice.say({ name, text })）走的是預錄檔，不是瀏覽器語音。
// node tools/check-voices.mjs [url]     （dev server 要在檔案都產生完之後才開，不然新檔案它不認得）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { textKey } from '../src/audio/voice-id.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ?? 'http://localhost:5173/';
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'voices', 'manifest.json'), 'utf8'));
const spoken = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'spoken.json'), 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
let fail = 0;
const check = (name, ok, info = '') => { if (!ok) fail++; console.log(ok ? 'PASS' : 'FAIL', name, info); };

// 1. 每個檔案
await page.goto(base, { waitUntil: 'networkidle' });
const res = await page.evaluate(async ([b, keys]) => {
  const ctx = new OfflineAudioContext(1, 24000, 24000);
  const out = [];
  for (const k of keys) {
    try {
      const r = await fetch(`${b}voices/${k}.mp3`);
      if (!r.ok || !/audio/.test(r.headers.get('content-type') ?? '')) { out.push([k, 'not served']); continue; }
      const buf = await ctx.decodeAudioData(await r.arrayBuffer());
      const d = buf.getChannelData(0); let peak = 0;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
      out.push([k, peak < 0.05 ? 'silent' : 'ok', buf.duration]);
    } catch (e) { out.push([k, String(e)]); }
  }
  return out;
}, [new URL(base).pathname, Object.keys(manifest)]);
const bad = res.filter((r) => r[1] !== 'ok');
check(`manifest 的 ${res.length} 個音檔都解得開`, bad.length === 0, bad.slice(0, 8).map((r) => r.join(':')).join(' '));
const drift = Math.max(...res.filter((r) => r[1] === 'ok').map((r) => Math.abs(r[2] - manifest[r[0]].seconds)));
check('manifest 的秒數跟實際長度差不到 0.1 秒', drift < 0.1, `最大差 ${drift.toFixed(2)}`);

// 2. 真的播一句：每種聲音挑一句有錄到的
await page.click('#begin');
await page.waitForFunction(() => window.__game?.shift?.voice && window.__game.audio?.ctx, null, { timeout: 30000 });
const NAME = { coworker: '珮珮姐', boss: '林襄理', guard: '警衛阿龍', police: '陳警員', announcer: '3 號櫃檯廣播', self: '你' };
const requested = [];
page.on('request', (r) => { const m = r.url().match(/voices\/(t_\w+)\.mp3/); if (m) requested.push(m[1]); });
for (const voice of ['coworker', 'boss', 'guard', 'police', 'announcer', 'f', 'm', 'grandma']) {
  const it = spoken.find((x) => x.voices.includes(voice) && manifest[textKey(voice, x.text)]);
  if (!it) { console.log('SKIP', voice, '（這個聲音一句都還沒錄到）'); continue; }
  const key = textKey(voice, it.text);
  const r = await page.evaluate(async ([voice, name, text]) => {
    const v = window.__game.shift.voice;
    const person = NAME_PERSON(voice);
    function NAME_PERSON(id) { const s = window.__game.shift; return { coworker: s.coworker, boss: s.boss, guard: s.guard }[id] ?? (name ? null : { voiceId: id, setMouth() {} }); }
    v.play({ name: name ?? 'A101', text, person }); // 直接播：誰能開口的排隊（src/talk/director.js）不在這支測
    // 等到真的開始播（預錄檔要先下載、解碼；機器很忙的時候會超過 0.7 秒），最多等 8 秒
    for (let i = 0; i < 160 && !v.current; i++) await new Promise((res) => setTimeout(res, 50));
    await new Promise((res) => setTimeout(res, 100));
    const c = v.current;
    return { playing: !!c?.src, fake: !!c?.fake, dur: c?.src?.buffer?.duration ?? null };
  }, [voice, NAME[voice] ?? null, it.text]);
  check(`${voice} 用預錄檔播`, r.playing && !r.fake && requested.includes(key), `${key} ${r.dur?.toFixed(2) ?? ''}s「${it.text.slice(0, 16)}」`);
}
// 沒錄到的句子還是會退回瀏覽器語音
// （headless 沒有語音引擎，utterance 馬上就結束，所以講完那一刻就要看）
const fb = await page.evaluate(() => { const v = window.__game.shift.voice; v.play({ name: 'A101', text: '這一句絕對沒有錄過，測試用。' }); const c = v.current; v.stop(); return { fake: !!c?.fake }; });
check('沒錄到的句子退回瀏覽器語音', fb.fake);
check('沒有 JS 錯誤', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
process.exit(fail ? 1 : 0);
