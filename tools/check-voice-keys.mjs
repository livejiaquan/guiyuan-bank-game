// 檢查遊戲（src/audio/voice-id.js 的 textKey）和產生器（tools/gen_voices.py 的 text_key）算出來的檔名一樣。
// node tools/check-voice-keys.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { textKey } from '../src/audio/voice-id.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const spoken = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'spoken.json'), 'utf8'));
// 20 句：固定幾句怪的（表情符號、全形、空字串、長句）＋ spoken.json 裡平均抽
const samples = [['m', ''], ['f', 'abc 123'], ['boss', '😀 表情符號（surrogate pair）𠮷野家'], ['police', '　全形空白　～！？……'], ['grandma', '妹'.repeat(300)]];
for (let i = 0; samples.length < 20; i++) { const it = spoken[Math.floor((i * spoken.length) / 15)]; samples.push([it.voices[i % it.voices.length], it.text]); }
const py = execFileSync(path.join(ROOT, 'tools', '.venv', 'bin', 'python'), ['-c', `
import json, sys
sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'tools'))})
from gen_voices import text_key
print(json.dumps([text_key(v, t) for v, t in json.load(sys.stdin)]))
`], { input: JSON.stringify(samples), encoding: 'utf8' });
const keys = JSON.parse(py);
let bad = 0;
samples.forEach(([v, t], i) => {
  const js = textKey(v, t), ok = js === keys[i];
  if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'BAD'} ${js.padEnd(10)} ${keys[i].padEnd(10)} ${v}|${t.slice(0, 28)}`);
});
console.log(bad ? `${bad} 個不一樣` : `${samples.length} 個全部一樣`);
process.exit(bad ? 1 : 0);
