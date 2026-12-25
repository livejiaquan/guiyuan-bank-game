// 錄音音效測試：每個檔都載得到、解得開、不是靜音、起音夠快、不破音；斷網時全部退回合成音，不報錯。
// node tools/sfx-test.mjs [baseUrl=http://localhost:5304/]
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { SOUND_NAMES } from '../src/audio/sfx-synthesis.js';
import { STAND_IN } from '../src/audio/sfx.js';
import '../src/audio/stand-in.js';
import { BANK } from '../src/audio/samples/bank.js';
import { FUN } from '../src/audio/samples/fun.js';

const base = process.argv[2] ?? 'http://localhost:5304/';
const SAMPLES = { ...BANK, ...FUN };
const problems = [];
const files = Object.entries(SAMPLES).flatMap(([name, s]) => s.files.map((file) => ({ name, file, loop: s.loop, gain: s.gain ?? 1 })));
const NEW = ['wilhelm']; // 只有錄音、沒有合成音；載不到時 cleanup.js 會改喊一般的慘叫
const LAYER = ['wp_tail', 'wp_tail_big', 'wp_mech']; // 槍聲的回音和機件層（samples/kit.js），載不到就只剩爆聲
const SUB = Object.keys(STAND_IN); // 沒有自己的合成音，載不到時由別的音效代打：有網路、斷網都要有聲音
for (const [name, by] of Object.entries(STAND_IN)) if (!SOUND_NAMES.includes(by)) problems.push(`${name}：代打的 ${by} 沒有合成音`);
for (const name of Object.keys(SAMPLES)) if (![...SOUND_NAMES, ...NEW, ...LAYER, ...SUB].includes(name)) problems.push(`${name}：遊戲裡沒有這個音效名（沒有合成音可以退回）`);
for (const name of Object.keys(BANK)) if (FUN[name]) problems.push(`${name}：bank.js 和 fun.js 都有`);
const credits = ['CREDITS.md'].map((f) => new URL(`../public/sfx/${f}`, import.meta.url)).filter((u) => fs.existsSync(u)).map((u) => fs.readFileSync(u, 'utf8')).join('\n');
for (const { file } of files) if (!credits.includes(file)) problems.push(`${file}：CREDITS.md 沒有記`);

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
// blocked：要擋掉的網址。title：停在標題畫面，不進遊戲
async function open(blocked, title = false) {
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  const requests = [], errors = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  page.on('request', (r) => { if (/\/sfx\/.*\.mp3/.test(r.url())) requests.push(r.url()); });
  if (blocked) await page.route(blocked, (r) => r.abort());
  // 要進遊戲再測：代打的名單（stand-in.js）跟武器一起延後載入，停在標題畫面的話斷網時一定沒聲音
  await page.goto(base + (title ? '?quality=low' : '?shot=play&quality=low&absurd=none&greet=off'), { waitUntil: 'networkidle' });
  await page.waitForFunction((t) => window.__game?.audio && (t || window.__game.shift?.react?.mayhem?.weapons), title, { timeout: 60000 });
  return { page, requests, errors };
}
// 每個音效 play 一次、loop 一次；拿到靜音把手就是沒聲音
const playAll = (page, names) => page.evaluate((list) => {
  const a = window.__game.audio, silent = [];
  for (const n of list) {
    const p = a.play(n); if (p.setVolume) silent.push(n); p.stop();
    const l = a.loop(n); if (!l.active) silent.push(n + '(loop)'); l.stop(0);
  }
  return silent;
}, names);

// off：錄音檔抓不到（武器的程式要用到錄音清單，那個檔不能一起擋）。bare：連錄音清單的程式檔都抓不到，標題畫面的音效要退回合成音
const [on, off, bare] = await Promise.all([open(null), open(/\/sfx\/.*\.mp3/), open(/\/sfx\/|samples/, true)]);
try {
  if (on.requests.length) problems.push(`開始畫面就下載了 ${on.requests.length} 個音效`);
  const report = await on.page.evaluate(async () => { const a = window.__game.audio; await a.unlock(); const t = performance.now(); const r = await a.samplesReady; await a.lateReady; return { ...r, ms: Math.round(performance.now() - t) }; });
  if (report.loaded !== files.length || report.failed?.length) problems.push(`應該載入 ${files.length} 個，實際 ${report.loaded}；失敗：${JSON.stringify(report.failed)}`);
  const stats = await on.page.evaluate(async (list) => {
    const ctx = window.__game.audio.ctx;
    return Promise.all(list.map(async (f) => {
      try {
        const d = (await ctx.decodeAudioData(await (await fetch(`./sfx/${f.file}.mp3`)).arrayBuffer()));
        const x = d.getChannelData(0); let peak = 0, e = 0;
        for (const v of x) { peak = Math.max(peak, Math.abs(v)); e += v * v; }
        let i = 0; while (i < x.length && Math.abs(x[i]) < peak * 0.1) i++;
        return { ...f, sec: d.duration, peak, rms: Math.sqrt(e / x.length), onset: i / d.sampleRate * 1000 };
      } catch (error) { return { ...f, error: String(error) }; }
    }));
  }, files);
  let bytes = 0;
  for (const s of stats) {
    bytes += fs.statSync(new URL(`../public/sfx/${s.file}.mp3`, import.meta.url)).size;
    if (s.error) { problems.push(`${s.file}：解不開 ${s.error}`); continue; }
    if (s.rms < 0.002) problems.push(`${s.file}：幾乎是靜音（RMS ${s.rms.toFixed(4)}）`);
    if (s.peak * s.gain > 0.892) problems.push(`${s.file}：峰值超過 -1 dBFS（${(20 * Math.log10(s.peak * s.gain)).toFixed(1)}）`);
    if (!s.loop && s.onset > 20) problems.push(`${s.file}：起音太慢 ${s.onset.toFixed(0)} ms`);
    if (typeof s.loop === 'number' && s.sec < s.loop + 0.1) problems.push(`${s.file}：比標示的一圈 ${s.loop} 秒短（${s.sec.toFixed(2)}）`);
  }
  const silent = await playAll(on.page, [...SOUND_NAMES, ...NEW, ...LAYER, ...SUB]);
  if (silent.length) problems.push(`有網路時沒聲音：${silent.join('、')}`);

  const offline = await off.page.evaluate(async () => { const a = window.__game.audio; await a.unlock(); await a.lateReady; const r = await a.samplesReady; return r && { loaded: r.loaded, failed: r.failed.length }; });
  if (offline?.loaded) problems.push(`斷網測試沒擋住：載到 ${offline.loaded} 個`);
  const offSilent = await playAll(off.page, [...SOUND_NAMES, ...SUB]);
  if (offSilent.length) problems.push(`斷網時沒聲音：${offSilent.join('、')}`);
  await bare.page.evaluate(async () => { const a = window.__game.audio; await a.unlock(); await a.lateReady; await a.samplesReady; });
  const bareSilent = await playAll(bare.page, SOUND_NAMES);
  if (bareSilent.length) problems.push(`連錄音清單都抓不到時沒聲音：${bareSilent.join('、')}`);
  for (const [k, v] of [['有網路', on], ['斷網', off], ['連錄音清單都抓不到', bare]]) if (v.errors.length) problems.push(`${k}時頁面錯誤：${v.errors.join('；')}`);
  console.log(`錄音 ${Object.keys(SAMPLES).length} 個音效、${files.length} 個檔、${(bytes / 1024).toFixed(0)} KB，背景載完 ${report.ms} ms；斷網時 ${SOUND_NAMES.length + SUB.length - offSilent.length}/${SOUND_NAMES.length + SUB.length} 個用合成音有出聲`);
} finally { await browser.close(); }
if (problems.length) { console.error('✗ 有問題：\n' + problems.map((p) => '- ' + p).join('\n')); process.exit(1); }
console.log('✓ 全部通過');
