// 每一句會講出來的話都要有錄音：掃整個 src，有缺就列出來、結束碼 1。加了新台詞忘記錄，跑這支就會抓到。
// node tools/voice-coverage.mjs [--default]
//   --default：只看遊戲預設設定（只用錄好的句子，src/game/recorded.js）會講到的。關著的新句子要 recorded-test.mjs 確認過換得到錄好的、關著的新對手戲
//   是 scene-plan.json 標 new 的那幾段。不加就是全部（?new=1 會講到的也算）。
//
// 看五件事：
//   1. 直接給文字的台詞（tools/extract_lines.mjs 追得到的全部）：每種聲音都有音檔。
//   2. 群組台詞、3 號和 2 號叫號、46 段對手戲的台詞和選項：都有音檔。
//   3. 現場組字的（`…${變數}…`）和追不到內容的說話處：一律不准，除非在下面 KNOWN 寫明已經用別的方法確認過。
//   4. 不經過 voice.say 直接上字幕的：一律不准（這種永遠沒有聲音）。
//   5. extract_lines.mjs 沒讀的檔案裡，說話的地方寫死的中文，也要有任何一種聲音的錄音。
// 真的演到的有沒有聲音，用 tools/chaos-test.mjs --voices 看。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseAst } from 'rollup/parseAst';
import { textKey } from '../src/audio/voice-id.js';

const ROOT = path.resolve(import.meta.dirname, '..'), read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const M = read('public/voices/manifest.json'), LINES = read('src/data/lines.json');
const mp3 = new Set(fs.readdirSync(path.join(ROOT, 'public/voices')).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)));
const speakable = (t = '') => /[\p{L}\p{N}]/u.test(t.replace(/（[^）]*）/g, ''));
const fail = [], ok = {}, silent = new Set(), DEF = process.argv.includes('--default');
const off = new Set(DEF ? JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/recorded-test.mjs'), '--json'], { encoding: 'utf8', maxBuffer: 1e8 })) : []), offScene = new Set(DEF ? read('src/data/scene-plan.json').filter((d) => d.new).map((d) => d.id) : []), offN = { 句子: 0 };
const need = (kind, key, text, list = M) => { if (!speakable(text)) { silent.add(text); return; } if (list[key] && mp3.has(key)) ok[kind] = (ok[kind] ?? 0) + 1; else fail.push(`沒有錄音　${kind}　${key}　${text}`); };

// 1
const X = JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/extract_lines.mjs'), '--check'], { encoding: 'utf8', maxBuffer: 1e8 }));
for (const it of X.list) for (const v of it.voices) if (!M[textKey(v, it.text)] && off.has(`${v}|${it.text}`)) offN['句子']++; else need(`直接給文字（${it.src}）`, textKey(v, it.text), it.text);
// 2
for (const [g, spec] of Object.entries(LINES.lines)) spec.items.forEach((t, i) => { for (const v of spec.who === 'mf' ? ['_m', '_f'] : ['']) need('群組', `${g}_${i}${v}`, t); });
for (let n = LINES.announce.from; n <= LINES.announce.to; n++) for (const k of ['call', 'call2']) need('叫號', `${k}_${n}`, `A${n} 號`);
for (const f of fs.readdirSync(path.join(ROOT, 'src/data/scenes')).filter((x) => x.endsWith('.json'))) {
  const d = read(`src/data/scenes/${f}`); if (d.weight === 0) continue; // 引擎測試用的，遊戲裡不會演
  if (offScene.has(d.id)) continue;
  const p = `public/voices/scenes/${d.id}.json`, list = fs.existsSync(path.join(ROOT, p)) ? read(p) : {};
  for (const [at, n] of [...Object.entries(d.nodes), ['hit', d.hit], ['leave', d.leave]]) {
    // 節點有 quiet：新句子沒錄音時演的是那一版（scene-play/play.js 的 #go）
    const now = DEF && n.quiet && !(n.lines ?? []).every((l) => list[`sc_${d.id}_${l.id}`]) ? n.quiet.lines : n.lines;
    for (const l of now ?? []) need('對手戲', `sc_${d.id}_${l.id}`, l.say ?? l.text, list);
    (n.choices ?? []).forEach((c, i) => need('對手戲', `sc_${d.id}_${at}_c${i + 1}`, c.say ?? c.text, list));
  }
}
// 3
const KNOWN = [
  // 開場白、問用途、廣播嗆人：extract_lines.mjs 把事件庫每一筆實際跑過，全部在第 1 項裡
  ['shift.js', /text: openLine/], ['shift.js', /text: askReplyFor/], ['shift.js', /text: roastLineFor/],
  // 他看過你做了什麼才走過來：整張 ARRIVAL 表都在第 1 項裡
  ['shift.js', /text: seen\.line/],
];
for (const [what, list] of [['追不到內容', X.unresolved], ['現場組字', X.dynamic]]) for (const n of list) if (!KNOWN.some(([f, re]) => f === n.file && re.test(n.code))) fail.push(`${what}　${n.file}:${n.line}　${n.code}`);
// 4、5
const said = new Set([...X.list.map((x) => x.text), ...Object.values(LINES.lines).flatMap((x) => x.items)]);
const SUBTITLE = { 'src/audio/voice.js': 1, 'src/talk/bubbles.js': 1, 'src/talk/director.js': 1, 'src/game/shift.js': 1, 'src/ui/hud.js': 1 }; // 播放器、對話框自己和接線的地方
const SAY = /^#?(say|osay|yell|line|speak|custSay|tell|boss|cop)$/, SKIP = new Set(['name', 'display', 'log', 'group', 'key', 'mood', 'voice', 'speaker', 'label']);
const zh = /[\u4e00-\u9fff]/;
const walkDir = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkDir(`${d}/${e.name}`) : e.name.endsWith('.js') ? [`${d}/${e.name}`] : []));
for (const file of walkDir('src')) {
  if (file !== 'src/audio/voice.js' && /__tts/.test(fs.readFileSync(path.join(ROOT, file), 'utf8'))) fail.push(`指定用瀏覽器代唸　${file}`);
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8'), line = (n) => src.slice(0, n.start).split('\n').length;
  const kids = (n) => Object.entries(n).flatMap(([k, v]) => (k === 'parent' ? [] : Array.isArray(v) ? v : [v])).filter((v) => v && typeof v.type === 'string');
  const texts = (n) => {
    if (n.type === 'Property' && SKIP.has(n.key.name ?? n.key.value)) return [];
    if (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression') return [];
    if (n.type === 'CallExpression') return n.callee.type === 'MemberExpression' && /^(test|match|includes|replace)$/.test(n.callee.property.name) ? [] : n.arguments.flatMap(texts);
    if (n.type === 'ConditionalExpression') return [n.consequent, n.alternate].flatMap(texts);
    if (n.type === 'Literal') return typeof n.value === 'string' && zh.test(n.value) ? [[n.value, n]] : [];
    if (n.type === 'TemplateLiteral') return n.quasis.some((q) => zh.test(q.value.cooked)) ? [[n.expressions.length ? null : n.quasis[0].value.cooked, n]] : [];
    return kids(n).flatMap(texts);
  };
  (function walk(n) {
    if (n.type === 'CallExpression') {
      const c = n.callee.type === 'ChainExpression' ? n.callee.expression : n.callee, name = c.type === 'MemberExpression' && !c.computed ? (c.property.type === 'PrivateIdentifier' ? '#' : '') + c.property.name : null;
      if (name === 'subtitle' && !SUBTITLE[file]) {
        const t = n.arguments[1]; // 只有動作的（肚子叫）是音效，不是說話
        if (!(t?.type === 'Literal' && !speakable(t.value))) fail.push(`直接上字幕，沒有聲音　${file}:${line(n)}　${src.slice(n.start, n.end).replace(/\s+/g, ' ').slice(0, 140)}`);
      }
      if (name && SAY.test(name)) {
        const keyed = n.arguments.some((a) => a.type === 'ObjectExpression' && a.properties.some((p) => p.type === 'Property' && (p.key.name === 'key' || p.key.name === 'group') && !(p.value.type === 'Literal' && p.value.value === null)));
        if (!keyed) for (const a of n.arguments.slice(name.endsWith('boss') ? 1 : 0, 3)) for (const [t, at] of texts(a)) {
          const s = src.slice(at.start, at.end);
          if (t === null) { if (!/^`[^`]*(（鐵門外）|A\$\{)[^`]*`$/.test(s)) fail.push(`現場組字　${file}:${line(at)}　${s.slice(0, 140)}`); } else if (speakable(t) && t.length > 4 && !said.has(t.trim()) && !NAMES().test(t)) fail.push(`寫死的台詞沒收進清單　${file}:${line(at)}　${t}`);
        }
      }
    }
    kids(n).forEach(walk);
  })(parseAst(src));
}
function NAMES() { return /^(你（話機）|戴安全帽的人|3 號櫃檯廣播|叫號廣播|警衛阿龍|外送小哥|[^，。！？]{1,8}[員姐理龍])$/; } // 名字不是台詞

for (const f of [...new Set(fail)]) console.log('✗', f);
console.log(`有錄音：${Object.entries(Object.entries(ok).reduce((m, [k, n]) => { const g = k.replace(/（.*/, ''); m[g] = (m[g] ?? 0) + n; return m; }, {})).map(([k, n]) => `${k} ${n}`).join('、')}；沒有字可以唸（只有動作或停頓）${silent.size} 種：${[...silent].slice(0, 8).join('、')}`);
if (DEF) console.log(`預設關著：新句子 ${offN['句子']} 個音檔、新對手戲 ${offScene.size} 段（錄好以後自己會打開）`);
console.log(fail.length ? `FAIL 有 ${new Set(fail).size} 處沒有錄音或查不到` : 'PASS 每一句都有錄音');
process.exitCode = fail.length ? 1 : 0; // 不用 process.exit：接到管線時輸出很長，會被切掉
