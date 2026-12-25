// 一班裡講出口的話，有幾成沒有錄音（iPhone 上等於沒聲音）。不開瀏覽器，讀 daily-report 存下來的局。
// node tools/voice-share.mjs 量測.json [--list 30 列出最常出現的沒錄音句子]
import fs from 'node:fs';
import { textKey } from '../src/audio/voice-id.js';
const LINES = JSON.parse(fs.readFileSync('src/data/lines.json'));
const args = process.argv.slice(2), li = args.indexOf('--list'), top = li < 0 ? 0 : +args.splice(li, 2)[1];
const M = JSON.parse(fs.readFileSync('public/voices/manifest.json')), rec = new Set(Object.values(M).map((v) => v.text).filter(Boolean)), keys = new Set(Object.keys(M));
for (const f of fs.readdirSync('public/voices/scenes')) if (f.endsWith('.json')) for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync('public/voices/scenes/' + f)))) { keys.add(k); if (v.text) rec.add(v.text); }
for (const [g, L] of Object.entries(LINES.lines)) L.items.forEach((t, i) => { if (['', '_m', '_f'].some((x) => keys.has(`${g}_${i}${x}`))) rec.add(t); });
const IDS = Object.keys(LINES.voices), ok = (t) => rec.has(t) || IDS.some((id) => keys.has(textKey(id, t))) || !/[\p{Script=Han}A-Za-z0-9]/u.test(t.replace(/（[^）]*）/g, ''));
const STAFF = /珮珮|襄理|警衛|阿龍|^你|旁白|員警|派出所|165|群組|廣播|主任|經理|電話/, all = {}, miss = new Map();
// 對手戲的句子另外算（整段一起開關）
const SC = new Set(); for (const f of fs.readdirSync('src/data/scenes')) if (f.endsWith('.json')) JSON.stringify(JSON.parse(fs.readFileSync('src/data/scenes/' + f)), (k, v) => { if ((k === 'say' || k === 'text') && typeof v === 'string') SC.add(v.replace(/<[^>]*>/g, '')); return v; });
const runs = args.flatMap((f) => JSON.parse(fs.readFileSync(f)));
for (const r of runs) for (const [, who, text, , key] of JSON.parse(r.store.__daily).lines) {
  const g = SC.has(text) || /^sc_/.test(key ?? '') ? '對手戲' : STAFF.test(who) ? '同事和你' : '客人', a = (all[g] ??= [0, 0]), good = keys.has(key) || ok(text); a[0]++; if (!good) { a[1]++; const k = `${g}　${text}`; miss.set(k, (miss.get(k) ?? 0) + 1); }
}
for (const [g, [n, b]] of Object.entries(all)) console.log(`${g}：每班 ${(n / runs.length).toFixed(1)} 句，沒有錄音 ${(b / runs.length).toFixed(1)} 句（${(100 * b / n).toFixed(0)}%）`);
console.log(`${runs.length} 班，沒有錄音的不同句子 ${miss.size} 句`);
for (const [k, n] of [...miss].sort((a, b) => b[1] - a[1]).slice(0, top)) console.log(`  ${n} 次　${k}`);
