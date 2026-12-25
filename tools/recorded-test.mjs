// 「只用錄好的句子」：每一句沒錄音的新台詞，換上去的都要是那個人聲真的錄過的；對照表沒漏句。?new=1 要照原句講。
// 要查哪些句子：extract_lines.mjs 從 src 追得到的全部。預設設定下沒有例外：查不到對照的也不會講出來（recorded.js），但會列成沒過，免得劇情少一句沒人發現。
// 不開瀏覽器。node tools/recorded-test.mjs [--list 把每一句換成什麼印出來] [--json 給 voice-coverage.mjs --default 用]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { textKey, speakable } from '../src/audio/voice-id.js';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recorded-')), R = (f) => JSON.stringify(path.join(ROOT, 'src', f));
fs.writeFileSync(path.join(dir, 'in.js'), `export { Recorded, SAME, NEEDS } from ${R('game/recorded.js')}; import ${R('game/recorded-lines.js')}; export { VoicePlayer } from ${R('audio/voice.js')};`);
await build({ root: ROOT, configFile: false, logLevel: 'error', publicDir: false, build: { outDir: dir, emptyOutDir: false, minify: false, lib: { entry: path.join(dir, 'in.js'), formats: ['es'], fileName: () => 'out.mjs' } } });
const load = async (search) => { globalThis.location = { search }; return import(path.join(dir, 'out.mjs') + '?' + search.slice(1)); };
const X = JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/extract_lines.mjs'), '--check'], { encoding: 'utf8', maxBuffer: 1e8 })), clips = X.list.filter((x) => speakable(x.text)).flatMap((x) => x.voices.map((voice) => ({ voice, src: x.src, subtitle: x.text, key: textKey(voice, x.text) }))), M = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/voices/manifest.json')));
const make = ({ Recorded, VoicePlayer }) => { const v = Object.create(VoicePlayer.prototype); v.manifest = M; v.out = []; v.director = { heard: new Set(), fresh(l) { return l.filter((t) => !this.heard.has(t)); }, add: (o) => (v.out.push(o), o) }; return { v, r: new Recorded({ voice: v, director: v.director }) }; };
const json = process.argv.includes('--json'), handled = []; let bad = 0; const fail = (t) => { bad++; if (!json) console.log('✗ ' + t); }, list = process.argv.includes('--list');
const A = await load(''), one = make(A); let swapped = 0, quiet = 0, rules = 0, n = 0; const few = [];
for (const c of clips) {
  if (M[c.key]) continue; // 已經錄好了：自己上場
  const was = bad, done = () => { if (bad === was) handled.push(`${c.voice}|${c.subtitle}`); }; n++;
  if (c.src === 'peipei.js') { rules++; done(); continue; } // 她的反應表自己會跳過沒錄音的那一條（peipei.js 的 #match）
  if (!A.SAME.has(c.subtitle)) { fail(`對照表漏了：${c.voice}　${c.subtitle}`); continue; }
  const o = { speaker: c.voice, person: { voiceId: c.voice } }, all = [...new Set(A.SAME.get(c.subtitle).flat())].filter((t) => one.r.key(t, o));
  for (let i = 0; i < 6; i++) { one.v.out = []; const x = one.v.say({ ...o, text: c.subtitle }), y = one.v.out[0]; if (!y) { if (all.length) fail(`有得換卻沒講：${c.subtitle}`); quiet += !i; break; } swapped += !i; if (!M[y.key ?? one.v.keyForText(y.text, y)]) fail(`換成沒錄音的：${c.voice}　${c.subtitle} → ${y.text}`); if (!x) fail('沒有回傳'); }
  done(); if (all.length < 3) few.push([c, all]); if (list) console.log(`${c.voice}　${c.subtitle}\n    → ${all.join('／') || '（不開口，只做動作）'}`);
}
{ const { v } = make(A), D = v.director, said = [], src = [1, 2, 3, 4, 5]; for (const _ of src) { v.out = []; v.say({ speaker: 'f', text: '你慢慢來，我不趕。', flow: true, person: { voiceId: 'f' } }); if (v.out[0]) { said.push(v.out[0].text); D.heard.add(v.out[0].text); } } if (new Set(said).size !== said.length) fail(`同一句開場白講了兩次：${said}`); }
// 「剛剛…」：事件簿沒有那件事就不能講，剛發生過才講，過太久也不講
for (const [t, [acts, min]] of Object.entries(A.NEEDS)) { const { v, r } = make(A), tr = (seen) => { r.s.minutes = 900; r.s.seenAt = seen; return r.happened(t); }, a = acts.split(' ')[0];
  if (tr({}) || !tr({ [a]: 899 }) || tr({ [a]: 900 - min - 1 })) fail(`沒核對過就講：${t}`); r.s.seenAt = {}; v.out = []; v.say({ speaker: 'f', text: t, person: { voiceId: 'f' } }); if (v.out[0]?.text === t) fail(`沒發生過卻講了：${t}`); }
const B = await load('?new=1'), two = make(B); for (const c of clips.filter((x) => !M[x.key]).slice(0, 40)) { two.v.out = []; two.v.say({ speaker: c.voice, text: c.subtitle }); if (two.v.out[0]?.text !== c.subtitle) fail(`?new=1 沒有照原句：${c.subtitle}`); }
for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f)); fs.rmdirSync(dir);
if (json) console.log(JSON.stringify(handled)); else console.log(`${n} 個還沒錄的：${swapped} 個換成錄好的句子、${quiet} 個改成只做動作、珮珮姐反應表 ${rules} 個改挑同一格錄好的；可換的不到 3 句的有 ${few.filter(([, a]) => a.length).length} 個`);
if (!json) console.log(bad ? `${bad} 項沒過` : '全部通過'); process.exitCode = bad ? 1 : 0;
