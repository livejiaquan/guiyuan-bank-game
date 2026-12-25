// 還沒錄音的台詞：瀏覽器會唸（tts）、有語音功能但唸不出來（broken）、完全沒有語音功能（none），三種都要字幕和時間正常。
// node tools/check-tts.mjs [url]
import { chromium } from 'playwright-core';
import { SWEARS, plain } from '../src/talk/swears.js';
const base = process.argv[2] ?? 'http://localhost:5173/', lines = Object.values(SWEARS).flat().map((l) => ({ v: l[0], text: plain(l[2]) }));
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
await Promise.all(['tts', 'broken', 'none'].map(async (mode) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((mode) => {
    window.__spoke = [];
    const fake = { getVoices: () => [], cancel() {}, speak(u) { window.__spoke.push(u.text); if (mode === 'broken') setTimeout(() => u.onerror?.({ error: 'synthesis-failed' }), 5); } };
    Object.defineProperty(window, 'speechSynthesis', { value: mode === 'none' ? undefined : fake, configurable: true });
    if (mode === 'none') delete window.SpeechSynthesisUtterance;
  }, mode);
  await page.goto(base + '?shot=play&absurd=none&new=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.absurd && window.__game.shift.director, null, { timeout: 60000 });
  const r = await page.evaluate(async (lines) => {
    const g = window.__game, s = g.shift, D = s.director, V = D.pack.view, out = [];
    for (const bleep of [false, true]) {
      D.pref.swear = bleep ? 'bleep' : 'on';
      for (const l of lines) {
        D.reset(); window.__spoke.length = 0;
        const person = { getHeadPosition: (v) => v.copy(s.camera.position).add({ x: 0, y: 0, z: -2 }), setMouth(m) { this.m = m; } };
        const o = s.voice.say({ name: 'A101', person, text: l.text, speaker: l.v + '_mad', tier: 'A', cut: true, mood: 'furious' });
        const cur = s.voice.current, has = () => V.list.some((b) => b.person === person), t = { ...l, bleep, sec: o.seconds, show: o.display ?? o.text, spoke: window.__spoke[0] ?? null, fake: !!cur?.fake, mutes: o.mutes ?? [] };
        D.tick(o.seconds - 0.2); t.during = has() && D.cur === o; D.tick(0.4); t.freed = D.cur !== o; D.tick(3); t.gone = !has(); s.voice.stop(); out.push(t);
      }
    }
    // 真的時間跑一句，聽得到叮咚
    let ding = 0; const play = s.audio.play; s.audio.play = function (n, ...a) { if (n === 'dingdong') ding++; return play.call(this, n, ...a); };
    s.voice.play({ name: 'A101', text: '幹你──（叮咚）', display: '（叮咚）你──（叮咚）', mutes: [[0.1, 0.4], [0.8, 2]] }); await new Promise((q) => setTimeout(q, 1100)); s.audio.play = play;
    return { out, ding };
  }, lines);
  const f = r.out.filter((x) => !x.during || !x.freed || !x.gone || !x.fake || x.sec < 1.2 || x.sec > 8 || (mode !== 'none' && (!x.spoke || /叮咚|（/.test(x.spoke))) || (x.bleep && /幹|林北|三小|靠[腰北]|他媽的|恁祖媽/.test(x.show + (x.spoke ?? ''))) || x.mutes.some(([a]) => a > x.sec));
  const secs = r.out.map((x) => x.sec), ok = !f.length && r.ding === 2 && !errors.length; if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${mode}：${r.out.length - f.length}/${r.out.length} 句正常，每句 ${Math.min(...secs).toFixed(1)}～${Math.max(...secs).toFixed(1)} 秒，叮咚 ${r.ding}/2，JS 錯誤 ${errors.length} ${errors[0] ?? ''}`, f.slice(0, 3));
}));
await browser.close(); process.exit(bad ? 1 : 0);
