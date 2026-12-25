// 「只用錄好的句子」把哪一句換成哪一句、口氣有沒有換到相反的：全部列出來數。不開瀏覽器。
// node tools/mood-swaps.mjs [--list 每一筆都印] [--json]
// 原句的口氣看它在哪一格（開場、道謝、受傷……，下面 WANT），換上去的口氣看 src/game/mood.js 的 toneOf。走遊戲真的那一段（recorded.js 的 ways），講的人帶著那種心情。
// SRC_ROOT=別的工作樹：拿舊版來數。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { toneOf, clash, tune, heartOf, fits } from '../src/game/mood.js';
import { openingLineFor } from '../src/game/events.js';
import { dressAll } from '../src/game/casebook.js';
import { warmUp } from '../src/game/daily-people.js';
const ROOT = process.env.SRC_ROOT ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swaps-')), R = (f) => JSON.stringify(path.join(ROOT, 'src', f));
fs.writeFileSync(path.join(dir, 'in.js'), `export { SAME, Recorded } from ${R('game/recorded.js')}; export { VoicePlayer } from ${R('audio/voice.js')}; import ${R('game/recorded-lines.js')}; export { PEOPLE, NICE } from ${R('game/daily-people.js')}; export { FAREWELL, VERDICTS } from ${R('game/verdict.js')}; export { HELP } from ${R('game/peipei-help.js')};`);
await build({ root: ROOT, configFile: false, logLevel: 'error', publicDir: false, build: { outDir: dir, emptyOutDir: false, minify: false, lib: { entry: path.join(dir, 'in.js'), formats: ['es'], fileName: () => 'out.mjs' } } });
globalThis.location = { search: '' };
const { SAME, Recorded, VoicePlayer, PEOPLE, NICE, FAREWELL, VERDICTS, HELP } = await import(path.join(dir, 'out.mjs'));
for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f)); fs.rmdirSync(dir);
const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/voices/manifest.json'))), all = (o) => Object.values(o).flat();
// ---------- 原句是什麼口氣 ----------
const WANT = new Map(), set = (L, tone, where, voices = ['m', 'f']) => { for (const t of [L].flat()) if (t) WANT.set(t, { tone, where, voices }); };
for (const p of PEOPLE) { const v = [p.arch === 'grandma' ? 'grandma' : p.look.female ? 'f' : 'm']; set(p.open, 'nice', '好客人開場', v); set(p.mid, 'nice', '好客人辦到一半', v); set(p.done, 'nice', '好客人道謝', v); set(p.wait, 'nice', '好客人在等', v); set(p.hit[0], 'nice', '好客人第一次被亂來', v); set(p.hit[1], 'sad', '好客人受傷要走', v); set(p.dm, 'nice', '好客人被塞傳單', v); }
for (const [k, tone] of Object.entries({ excuse: 'nice', hurt: 'sad', rude: 'nice', dm: 'nice', aside: 'mad', hothead: 'mad', stand: 'mad', pick: 'nice', belt: 'nice', teach: 'nice', taught: 'nice', word: 'nice', butt: 'mad' })) for (const [v, L] of Object.entries(NICE[k])) set(L, tone, `好客人 ${k}`, [v === 'g' ? 'grandma' : v]);
for (const o of Object.values(NICE.caught)) for (const [v, L] of Object.entries(o)) set(L, 'nice', '好客人單子寫錯', [v === 'g' ? 'grandma' : v]);
set(FAREWELL.hot, 'cross', '在氣的人道別'); set(FAREWELL.sad, 'nice', '難過的人道別'); set(FAREWELL.care, 'sad', '被攔下來的人道別', ['m', 'f', 'grandma']);
const EITHER = []; for (const [id, v] of Object.entries(VERDICTS)) for (const [k, L] of [['say', `不能辦：${id}`], ['again', `不能辦回來：${id}`]]) for (const [voice, t] of Object.entries(v[k] ?? {})) EITHER.push([t, L, voice]); // 客氣的人和在氣的人都會講到
for (const [t, where] of EITHER) set(t, 'nice', where);
set(HELP.aceCust, 'nice', '珮珮姐代班的客人'); set(HELP.shoo.map((x) => x[1]), 'mad', '被珮珮姐請走的奧客');
const v = Object.create(VoicePlayer.prototype); v.manifest = M;
const fake = { voice: Object.assign(Object.create(v), { say() {} }), director: { fresh: (l) => l, heard: new Set(), now: 0 }, ledger: { count: () => 0 } }, rec = new Recorded(fake), MOOD = { nice: 'calm', sad: 'sad', cross: 'cross', mad: 'mad' };
const rows = [], add = (text, want, where, voice) => {
  const speaker = want === 'mad' ? `${voice}_mad` : voice, o = { speaker, person: { voiceId: voice, heart: { c: { voice }, mood: MOOD[want], ok: new Set(), t: 0 } } };
  if (rec.has(text, o) || !SAME.has(text)) return;
  for (const tier of SAME.get(text)) { const one = SAME.get(text); SAME.set(text, [tier]); for (const to of new Set(rec.ways(text, o))) rows.push({ where, voice, text, to, want, got: toneOf({ text: to }) }); SAME.set(text, one); }
};
for (const [text, { tone, where, voices }] of WANT) for (const voice of voices) add(text, tone, where, voice);
for (const [t, where, voice] of EITHER) add(t, 'cross', where, voice);
const bad = rows.filter((r) => clash(r.want, r.got)), lines = new Set(rows.map((r) => r.voice + r.want + r.text)), badLines = new Set(bad.map((r) => r.voice + r.want + r.text));
if (process.argv.includes('--json')) console.log(JSON.stringify({ lines: lines.size, pairs: rows.length, bad }));
else {
  for (const r of process.argv.includes('--list') ? rows : bad) console.log(`${clash(r.want, r.got) ? '✗' : '✓'} ${r.where}（${r.voice}）　「${r.text}」${r.want} → 「${r.to}」${r.got ?? '一般'}`);
  const by = {}; for (const r of bad) by[r.where] = (by[r.where] ?? 0) + 1;
  console.log(`沒錄音要換句的 ${lines.size} 句、共 ${rows.length} 種換法；口氣換到相反的 ${bad.length} 種，牽涉 ${badLines.size} 句${bad.length ? '：' + Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join('、') : ''}`);
  // 剛走進來、什麼都還沒發生的時候：每一件事件的開場白都要照原句講（他要辦什麼在裡面），不能因為跟臉色不合就換掉
  const lost = dressAll(warmUp(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/events.json'), 'utf8')).events)).filter((e0) => { const text = openingLineFor(e0); if (!text) return false; const e = tune(e0, text), person = { heart: heartOf({ event: e, voice: 'm' }) }; return !fits({ director: { now: 0 }, ledger: { count: () => 0 }, police: {} }, { person, text, flow: true, open: true }); });
  for (const e of lost.slice(0, 8)) console.log(`✗ ${e.id}（${e.emo}）的開場白會被換掉　「${openingLineFor(e)}」`);
  console.log(`${lost.length ? '✗' : '✓'} 開場白會被換掉的事件 ${lost.length} 件`);
  process.exitCode = bad.length || lost.length ? 1 : 0;
}
