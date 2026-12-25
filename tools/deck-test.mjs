// 客人組成的檢查：抽 N 班的客人，看各類占比、有沒有連續三位在生氣、越接近打烊是不是越多。不開瀏覽器，幾秒鐘。
// node tools/deck-test.mjs [班數，預設 2000]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const N = +(process.argv[2] ?? 2000), out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'deck-')), 'deck.mjs');
await build({ entryPoints: ['src/game/events.js'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
globalThis.fetch = async () => ({ ok: true, json: async () => JSON.parse(fs.readFileSync('public/data/events.json', 'utf8')) });
const { EventDeck } = await import(pathToFileURL(out)), HOT = /聲音越來越大|理直氣壯|一臉不耐煩/, D = new EventDeck(); await D.load('x');
const mix = {}, hist = {}, part = [[0, 0], [0, 0]]; let n = 0, twice = 0, side = 0, same = 0, careMost = 0, careGap = 99; const most = {}, sames = {};
for (let k = 0; k < N; k++) {
  D.newShift(); D.usedCores.clear(); const seen = {}, kinds = {}, names = new Set(); let last = null, cares = 0, careAt = -99; let row = 0, best = 0, rush = false;
  const put = (e, x) => { if (e.reg) { if (names.has(e.reg[0])) { same++; sames[e.reg[0]] = (sames[e.reg[0]] ?? 0) + 1; } names.add(e.reg[0]); } if (e.cas) { twice += !!seen[e.cas]; seen[e.cas] = 1; } if (e.type) { side += e.type === last; kinds[e.type] = (kinds[e.type] ?? 0) + 1; most[e.type] = Math.max(most[e.type] ?? 0, kinds[e.type]); } last = e.type ?? null; const h = HOT.test(e.emo ?? ''), c = e.kind ?? (e.cat === '關懷提問與阻詐' ? 'care' : 'hard'); if (c === 'care') { careMost = Math.max(careMost, ++cares); careGap = Math.min(careGap, n - careAt); careAt = n; } mix[c] = (mix[c] ?? 0) + 1; n++; row = h ? row + 1 : 0; best = Math.max(best, row); const p = part[+(x > 0.5)]; p[1]++; if (h) p[0]++; };
  for (let i = 0; i < 8; i++) put(D.draw(), 0);
  // 來客間隔跟 shift.js 的 #tickArrivals 一樣（換算成遊戲分鐘）；15:29 衝刺哥固定會來
  for (let t = 0; t < 90; t += (34 - 16 * t / 90) * (0.7 + Math.random() * 0.6) / 6.6) { const x = t / 90; if (!rush && t >= 89) { rush = true; D.angry++; put({ emo: '理直氣壯' }, 1); } put(D.draw({ late: x > 0.6, at: x, spare: !rush && t > 82 ? 1 : 0 }), x); }
  hist[best] = (hist[best] ?? 0) + 1;
}
const pc = (k) => (mix[k] ?? 0) / n * 100, late = part.map(([a, b]) => a / b * 100); let bad = 0;
const check = (name, pass, info) => { if (!pass) bad++; console.log(`${pass ? '✓' : '✗'} ${name}　${info}`); };
check('正常 45%（±5）', Math.abs(pc('normal') - 45) <= 5, pc('normal').toFixed(1) + '%');
check('天使、開心 15%（±3）', Math.abs(pc('angel') - 15) <= 3, pc('angel').toFixed(1) + '%');
check('來理財 10%（±3）', Math.abs(pc('invest') - 10) <= 3, pc('invest').toFixed(1) + '%');
check('關懷提問一班最多兩位，中間至少隔四位；平均還有一位半以上', careMost <= 2 && careGap >= 5 && (mix.care ?? 0) / N >= 1.5, `一班最多 ${careMost} 位、最近隔 ${careGap - 1} 位、平均 ${((mix.care ?? 0) / N).toFixed(2)} 位（${pc('care').toFixed(1)}%）`);
check('不會連續三位都在生氣', Math.max(...Object.keys(hist)) <= 2, `最長連續幾位：幾班 ${JSON.stringify(hist)}`);
check('同一班沒有兩位講同一件事', !twice, `${twice} 次`);
check('名字固定的常客，同一班不會出現兩位同名的', !same, `${same} 次 ${JSON.stringify(sames)}`);
check('同一類的（開戶、被騙、證件、繼承…）不連著來', !side, `${side} 次`);
check('同一類一班有上限', Object.entries(most).every(([k, v]) => v <= D.book.LIMIT[k]), JSON.stringify(most));
check('後半場生氣的比前半場多', late[1] > late[0], late.map((x) => x.toFixed(0) + '%').join(' → '));
fs.rmSync(path.dirname(out), { recursive: true }); console.log(bad ? `${bad} 項沒過` : `${N} 班，全部通過`); process.exitCode = bad ? 1 : 0;
