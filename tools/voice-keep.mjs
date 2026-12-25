// 舊句子的錄音不能掉：以前（預設 v6 dea77a4）就有的句子，現在還在講卻查不到錄音，就是錯。
// 新寫的句子還沒錄不算錯，只數有幾句。查不查得到錄音由 voice-coverage 判斷，這支只分新舊。
// 對手戲跟同一段劇本的舊版比（每段各錄各的，別段講過一樣的話不算）；其他的跟舊版程式裡所有的字比。
//   node tools/voice-keep.mjs  --base=dea77a4
import { execFileSync, spawnSync } from 'node:child_process';

const base = (process.argv.find((a) => a.startsWith('--base=')) ?? '--base=dea77a4').slice(7), plain = (t) => t.replace(/[^\p{L}\p{N}]/gu, '');
const out = spawnSync('node', ['tools/voice-coverage.mjs'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stdout, miss = out.split('\n').filter((l) => l.startsWith('✗'));
if (!/有錄音：/.test(out)) { console.log('✗ voice-coverage 沒有跑完'); process.exit(1); }
const scenes = {}; let code = '';
for (const l of execFileSync('git', ['grep', '-I', '', base, '--', 'src/*.js', 'src/*.json'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n')) {
  const [, file, text] = l.match(/^[^:]+:([^:]+):(.*)$/) ?? []; if (!file) continue;
  const id = file.match(/^src\/data\/scenes\/(.+)\.json$/)?.[1]; if (id) scenes[id] = (scenes[id] ?? '') + plain(text); else code += plain(text);
}
if (Object.keys(scenes).length < 10 || code.length < 1e4) { console.log(`✗ 讀不到 ${base} 的劇本和程式`); process.exit(1); }
const nowIds = execFileSync('ls', ['src/data/scenes'], { encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort((a, b) => b.length - a.length);
const lost = [], fresh = {};
for (const l of miss) {
  const [, , kind = '', key = '', text = ''] = l.replace('　', '　　').split('　'), said = plain(text), id = kind === '對手戲' ? nowIds.find((s) => key.startsWith(`sc_${s}_`)) : null;
  if (kind === '對手戲' && !id) { lost.push(`${l}（不知道是哪一段劇本）`); continue; }
  const was = id ? scenes[id] : code; if (was?.includes(said)) { lost.push(l); continue; }
  const k = id ? (was ? `舊劇本 ${id} 新加的` : '新劇本') : kind; fresh[k] = (fresh[k] ?? 0) + 1;
}
console.log(`沒有錄音 ${miss.length} 句：新寫的 ${miss.length - lost.length} 句（${Object.entries(fresh).map(([k, n]) => `${k} ${n}`).join('、') || '無'}）、以前就有的 ${lost.length} 句`);
for (const l of lost.slice(0, 12)) console.log(`✗ 錄音掉了　${l.slice(2)}`);
console.log(lost.length ? `✗ 有 ${lost.length} 句舊錄音掉了` : `✓ 跟 ${base} 比，舊句子的錄音一句都沒掉`); process.exit(lost.length ? 1 : 0);
