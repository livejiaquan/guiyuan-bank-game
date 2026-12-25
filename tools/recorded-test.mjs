// 「只用錄好的句子」：每一句沒錄音的新台詞，換上去的都要是那個人聲真的錄過的；對照表沒漏句。?new=1 要照原句講。
// 不開瀏覽器。node tools/recorded-test.mjs [--list 把每一句換成什麼印出來]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recorded-')), R = (f) => JSON.stringify(path.join(ROOT, 'src', f));
fs.writeFileSync(path.join(dir, 'in.js'), `export { Recorded, SAME, NEW } from ${R('game/recorded.js')}; import ${R('game/recorded-lines.js')}; export { VoicePlayer } from ${R('audio/voice.js')};`);
await build({ root: ROOT, configFile: false, logLevel: 'error', publicDir: false, build: { outDir: dir, emptyOutDir: false, minify: false, lib: { entry: path.join(dir, 'in.js'), formats: ['es'], fileName: () => 'out.mjs' } } });
const load = async (search) => { globalThis.location = { search }; return import(path.join(dir, 'out.mjs') + '?' + search.slice(1)); };
const clips = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/nice-daily/voices/lines.json'))).clips, M = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/voices/manifest.json')));
const make = ({ Recorded, VoicePlayer }) => { const v = Object.create(VoicePlayer.prototype); v.manifest = M; v.out = []; v.director = { heard: new Set(), fresh(l) { return l.filter((t) => !this.heard.has(t)); }, add: (o) => (v.out.push(o), o) }; return { v, r: new Recorded({ voice: v, director: v.director }) }; };
let bad = 0; const fail = (t) => { bad++; console.log('✗ ' + t); }, list = process.argv.includes('--list');
const A = await load(''), one = make(A); let swapped = 0, quiet = 0, rules = 0; const few = [];
for (const c of clips) {
  if (M[c.key]) continue; // 已經錄好了：自己上場
  if (c.src === 'peipei.js') { rules++; continue; } // 她的反應表自己會跳過沒錄音的那一條（peipei.js 的 #match）
  if (!A.SAME.has(c.subtitle)) { fail(`對照表漏了：${c.voice}　${c.subtitle}`); continue; }
  const o = { speaker: c.voice, person: { voiceId: c.voice } }, all = [...new Set(A.SAME.get(c.subtitle).flat())].filter((t) => one.r.key(t, o));
  for (let i = 0; i < 6; i++) { one.v.out = []; const x = one.v.say({ ...o, text: c.subtitle }), y = one.v.out[0]; if (!y) { if (all.length) fail(`有得換卻沒講：${c.subtitle}`); quiet += !i; break; } swapped += !i; if (!M[y.key ?? one.v.keyForText(y.text, y)]) fail(`換成沒錄音的：${c.voice}　${c.subtitle} → ${y.text}`); if (!x) fail('沒有回傳'); }
  if (all.length < 3) few.push([c, all]); if (list) console.log(`${c.voice}　${c.subtitle}\n    → ${all.join('／') || '（不開口，只做動作）'}`);
}
{ const { v } = make(A), D = v.director, said = [], src = clips.filter((c) => c.src === 'daily-people.js' && c.voice === 'f').slice(0, 5); for (const c of src) { v.out = []; v.say({ speaker: 'f', text: '你慢慢來，我不趕。', flow: true, person: { voiceId: 'f' } }); if (v.out[0]) { said.push(v.out[0].text); D.heard.add(v.out[0].text); } } if (new Set(said).size !== said.length) fail(`同一句開場白講了兩次：${said}`); }
const B = await load('?new=1'), two = make(B); for (const c of clips.slice(0, 40)) { two.v.out = []; two.v.say({ speaker: c.voice, text: c.subtitle }); if (two.v.out[0]?.text !== c.subtitle) fail(`?new=1 沒有照原句：${c.subtitle}`); }
for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f)); fs.rmdirSync(dir);
console.log(`${clips.length} 個還沒錄的：${swapped} 個換成錄好的句子、${quiet} 個改成只做動作、珮珮姐反應表 ${rules} 個改挑同一格錄好的；可換的不到 3 句的有 ${few.filter(([, a]) => a.length).length} 個`);
console.log(bad ? `${bad} 項沒過` : '全部通過'); process.exitCode = bad ? 1 : 0;
