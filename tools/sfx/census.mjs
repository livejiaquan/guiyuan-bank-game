// 一班裡每個聲音叫了幾次：用節奏測試的機器人玩整班（時間用推的，不用等），記下每一次 audio.play／loop。
// node tools/sfx/census.mjs <網址> <輸出 json> [--runs 4]   一半照正常玩、一半邊辦邊亂丟
import fs from 'node:fs';
import { run, launch } from '../pacing-report.mjs';
const [url, out, , n = '4'] = process.argv.slice(2);
const HOOK = () => {
  const L = window.__heard = []; let real;
  Object.defineProperty(window, '__game', { configurable: true, get: () => real, set: (g) => {
    real = g; const a = g.audio, dist = (o) => { const e = g.camera?.position; return o?.at && e ? +Math.hypot(o.at.x - e.x, o.at.y - e.y, o.at.z - e.z).toFixed(1) : null; };
    for (const k of ['play', 'loop']) { const f = a[k].bind(a); a[k] = (name, o) => { const p = window.__pace; if (p) L.push([+(p.now ?? 0).toFixed(2), name, +(o?.volume ?? 1).toFixed(2), dist(o), k === 'loop' ? 1 : 0]); return f(name, o); }; }
    a.freeze = () => {}; // 不出聲也要記：機器人沒有按「開始上班」
  } });
};
const b = await launch(), rows = [];
for (let i = 0; i < +n; i++) {
  const mode = i % 2 ? 'wild' : 'calm', t = Date.now(); let heard = null;
  const r = await run({ newContext: async (o) => { const c = await b.newContext(o), close = c.close.bind(c); c.close = async () => { try { heard = await c.pages()[0].evaluate(() => ({ L: window.__heard, now: window.__pace?.now })); } catch (e) { console.log(e.message.split('\n')[0]); } return close(); }; return c; } }, url, mode, 11 + i, { setup: HOOK });
  rows.push({ mode, seed: 11 + i, sec: heard?.now ?? r.sec ?? 0, plays: heard?.L ?? [] }); console.log(mode, 11 + i, Math.round(heard?.now ?? 0), '秒', heard?.L.length, '次', ((Date.now() - t) / 1000).toFixed(0) + 's'); fs.writeFileSync(out, JSON.stringify(rows));
}
await b.close();
