// 產生 docs/bail/voice-lines.md 和 voice-keys.txt（保釋過場的錄音清單）。改完 bail-lines.js 後跑一次。
import fs from 'node:fs';
import { BAIL_LINES } from '../src/game/bail-lines.js';
import { textKey } from '../src/audio/voice-id.js';
const WHO = { cop: [['police', '員警']], self: [['self', '你']], peipei: [['coworker', '珮珮姐']], boss: [['boss', '襄理']], crowd: [['m', '客人（男）'], ['f', '客人（女）']] };
const rows = [], keys = [];
for (const [id, part] of Object.entries(BAIL_LINES)) for (const list of Object.values(part)) for (const [text, how] of list) for (const [v, name] of WHO[id]) { const k = textKey(v, text); keys.push(k); rows.push(`| ${k} | ${name} | ${text} | ${how} |`); }
fs.writeFileSync('docs/bail/voice-keys.txt', keys.join('\n') + '\n');
fs.writeFileSync('docs/bail/voice-lines.md', `# 保釋過場台詞：錄音清單

全部錄好了，語音是 AI 合成（Gemini TTS），音檔在 \`public/voices/<key>.mp3\`。${new Set(rows.map((r) => r.split(' | ')[2])).size} 句、${keys.length} 個音檔（客人的句子男女各錄一份）。

來源是 \`src/game/bail-lines.js\`。改台詞後跑 \`node tools/extract_lines.mjs && node tools/voice-direction.mjs && node tools/bail-lines-doc.mjs\`。

| key | 角色 | text | how |
|---|---|---|---|
${rows.join('\n')}
`);
console.log(keys.length, '個音檔');
