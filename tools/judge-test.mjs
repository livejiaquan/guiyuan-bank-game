// 要自己判斷的客人一班有幾位、會不會重複、會不會連著好幾位都沒事。不開瀏覽器，幾秒鐘。
// 用遊戲抽客人的程式（events.js）和同一條規則（faults.js 的 trouble）。node tools/judge-test.mjs [班數，預設 1000] [一班辦幾位，預設 14]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { build } from 'esbuild';
const N = +(process.argv[2] ?? 1000), M = +(process.argv[3] ?? 14), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'judge-'));
await build({ stdin: { contents: "export * from './events.js'; export * from './faults.js'; export * from './verdict.js'; export { paperOf } from './casebook.js';", resolveDir: 'src/game', loader: 'js' }, bundle: true, format: 'esm', platform: 'node', outfile: `${dir}/m.mjs`, logLevel: 'error' });
globalThis.fetch = async () => ({ ok: true, json: async () => JSON.parse(fs.readFileSync('public/data/events.json', 'utf8')) });
const { EventDeck, trouble, verdictOf, accountInfoFor, amountOf } = await import(pathToFileURL(`${dir}/m.mjs`)), D = new EventDeck(); await D.load('x');
const sum = { form: 0, card: 0, scam: 0, other: 0 }, per = {}, dullest = {}, warm = []; let twice = 0, none = 0;
for (let k = 0; k < N; k++) {
  D.newShift(); D.usedCores.clear(); const run = {}, seen = new Set(); let n = 0, row = 0, best = 0, nice = 0;
  for (let i = 0; i < M; i++) {
    const e = D.draw({ late: i / M > 0.6, at: i / M }), v = verdictOf(e), steps = v?.steps ? [...v.steps] : D.stepsFor(e);
    const f = trouble(run, { e, steps, verdict: v, vip: accountInfoFor(e, 100 + i).vip, served: i, sum: !!amountOf(e) });
    if (f) { twice += seen.has(f.kind + f.id); seen.add(f.kind + f.id); sum[f.kind]++; } if (v) sum[v.id === 'scam' ? 'scam' : 'other']++;
    n += !!(f || v); row = f || v || e.kind === 'angel' || e.kind === 'invest' ? 0 : row + 1; // 來問理財的步驟和話都不一樣，算有事
    best = Math.max(best, row); if (!nice && e.kind === 'angel') nice = i + 1;
  }
  per[n] = (per[n] ?? 0) + 1; dullest[best] = (dullest[best] ?? 0) + 1; warm.push(nice); none += !n;
}
let bad = 0; const check = (name, pass, info) => { if (!pass) bad++; console.log(`${pass ? '✓' : '✗'} ${name}　${info}`); };
const avg = (x) => (x / N).toFixed(1);
check('整班都沒有判斷題的不到 0.5%', none / N < 0.005, `${none} 班；一班辦 ${M} 位：單子 ${avg(sum.form)}、證件 ${avg(sum.card)}、詐騙 ${avg(sum.scam)}、其他不該辦的 ${avg(sum.other)}；幾位：幾班 ${JSON.stringify(per)}`);
check('同一班不會看到一樣的問題', twice === 0, `重複 ${twice} 次`);
const dry = Object.entries(dullest).reduce((a, [x, c]) => a + (+x >= 5 ? c : 0), 0) / N * 100;
check('連著五位都沒什麼事的班不到 3%', dry < 3, `${dry.toFixed(1)}%；最長連續幾位：幾班 ${JSON.stringify(dullest)}`);
check('前三位一定有一位溫暖的客人', warm.every((x) => x && x <= 3), `第幾位遇到 ${JSON.stringify(warm.reduce((a, x) => ((a[x] = (a[x] ?? 0) + 1), a), {}))}`);
console.log(bad ? `${bad} 項沒過` : `${N} 班，全部通過`); process.exitCode = bad ? 1 : 0;
