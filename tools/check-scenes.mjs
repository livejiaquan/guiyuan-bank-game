// 檢查對手戲劇本 src/data/scenes/*.json。
// node tools/check-scenes.mjs [id…]          全部檢查；有錯結束碼 1，「提醒」不算錯
// node tools/check-scenes.mjs --docs         順便把劇本排成好讀的 docs/scenes/<id>.md
// 秒數是估的：國語一秒約 4.3 字，小聲講慢一點，標點和換人另外加停頓，每次選擇算 2 秒。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.join(ROOT, 'src/data/scenes'), DOCS = path.join(ROOT, 'docs/scenes');
const args = process.argv.slice(2), docs = args.includes('--docs'), only = args.filter((a) => !a.startsWith('--'));
const src = (f) => fs.readFileSync(path.join(ROOT, 'src/characters', f), 'utf8');

const WHO = ['npc', 'you', 'boss', 'peipei', 'guard', 'phone', 'crowd'], VOL = ['whisper', 'low', 'normal', 'loud', 'shout'], CAM = ['hold', 'push', 'close', 'wide', 'two'];
const TONE = ['polite', 'warm', 'deadpan', 'snarky', 'blunt'];
const TAGS = ['short pause', 'sigh', 'laugh', 'gasp', 'throat-clearing', 'whispers', 'breath'];
const perf = src('performance.js'), names = (s, re) => [...s.matchAll(re)].map((m) => m[1]);
const block = (s, start) => { const i = s.indexOf(start); if (i < 0) throw new Error(`performance.js 裡找不到「${start}」，檢查工具要跟著改`); return s.slice(i, s.indexOf('\n};', i)); };
const moods = block(perf, 'const MOODS'), MOOD = names(moods, /^ {2}(\w+): \{ set/gm);
const ACT = new Set([...names(src('moves.js'), /^ {2}(\w+)\(pose/gm), ...names(moods, /'(\w+)'/g)]);
const ARCH = new Set([...names(src('looks.js').slice(src('looks.js').indexOf('const customers')), /^ {2}(\w+): \{/gm)]);

const LIMIT = 28, LONG = 45, LABEL = 10, SEC = [45, 90], PICKS = [2, 4];
const MOST = 50, LOOSE = new Set(['know_who_i_am', 'mama_boy']); // 單段最多錄幾句；樣稿兩段已核可，不縮
const bare = (t) => t.replace(/<[^>]*>/g, ''), count = (t) => (bare(t).match(/[\p{L}\p{N}]/gu) ?? []).length;
const same = (t) => (bare(t).replace(/（[^）]*）/g, '').match(/[\p{L}\p{N}]/gu) ?? []).join('');
// 台文字佔一句的比例太高又沒有 gloss（國語意思），不懂台語的人會漏掉笑點。一看就懂的先拿掉再算
const TAIWANESE = /佇|咧|毋|袂|閣|欲|予|佮|啥|攏|偌|遮|遐|這馬|阮|恁|伊|矣|乎|捌|按怎|按呢|嘛(?=無|是|會|欲|按|有)|厝|頭家|逐|誠(?!懇|實)|彼|佗|摃|揣|揹|囝|印仔|敢會|啊無|看覓|頂擺|後擺|今仔日|家己|目睭|食(?!物|品|堂)|共(?=我|伊|人|你|阮)|會使|創啥|轉去|賰|爾爾|徛|頭殼|無(?=講話|人|佇|錯|公司|振動|關係)/g;
const EASY = /歹勢|水啦|恁爸|食飽未|阿母/g, MUCH = 0.2;
const taiwanese = (t) => { const s = t.replace(EASY, ''); return ((s.match(TAIWANESE) ?? []).join('').length) / Math.max(1, count(s)); };
const RATE = { whisper: 3.8, low: 3.7, normal: 4.4, loud: 4.4, shout: 4.2 };
function seconds(text, vol = 'normal') {
  const n = (re) => (text.match(re) ?? []).length;
  return count(text) / RATE[vol] + n(/[，、：]/g) * 0.22 + n(/[。！？]/g) * 0.35 + n(/……/g) * 0.6 + n(/<(short pause|sigh|laugh|gasp|throat-clearing|breath)>/g) * 0.6 + 0.35;
}
const linesSec = (n) => n.lines.reduce((s, l) => s + seconds(l.say ?? l.text, l.vol), 0);

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort(), ids = new Set(files.map((f) => f.slice(0, -5)));
const voices = new Map(), keys = new Map(), flagsSet = new Set(), flagsNeed = [];
let errors = 0, warns = 0, chars = 0;
const all = [];
for (const f of files) {
  const id = f.slice(0, -5), bad = [], warn = [];
  let s;
  try { s = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { console.log(`✗ ${f} 不是合法的 JSON：${e.message}`); errors++; continue; }
  const need = (o, ks, at) => { for (const k of ks) if (o?.[k] === undefined || o[k] === '') bad.push(`${at} 少了 ${k}`); };
  const key = (k) => { if (keys.has(k)) bad.push(`語音 key 重複：${k}（${keys.get(k)}）`); keys.set(k, id); };
  need(s, ['id', 'title', 'arc', 'needs', 'weight', 'cast', 'start', 'nodes', 'hit', 'leave'], '劇本');
  if (s.id !== id) bad.push(`id「${s.id}」跟檔名不一樣`);
  if (!Array.isArray(s.needs)) bad.push('needs 要是陣列'); else for (const n of s.needs) flagsNeed.push([id, n]);
  // with：對手是同事（襄理、珮珮姐），不是客人，就不用 cast.npc
  if (s.with ? !['boss', 'peipei', 'guard'].includes(s.with) : false) bad.push(`with「${s.with}」不認得`);
  if (s.cast?.npc?.staff !== undefined && s.cast.npc.staff !== true) bad.push('cast.npc.staff 只能是 true');
  if (!s.with) need(s.cast?.npc, ['name', 'look', 'voice', 'persona'], 'cast.npc');
  for (const [w, c] of Object.entries(s.cast ?? {})) {
    if (!WHO.includes(w)) bad.push(`cast.${w} 不是認得的角色`);
    need(c, ['name', 'voice', 'persona'], `cast.${w}`);
    if (c.look && !ARCH.has(c.look.arch)) bad.push(`cast.${w}.look.arch「${c.look.arch}」不在 looks.js`);
    if (voices.has(c.name) && voices.get(c.name) !== c.voice) bad.push(`${c.name} 在別段用的是 ${voices.get(c.name)}，這段用 ${c.voice}`);
    voices.set(c.name, c.voice);
  }
  const nodes = s.nodes ?? {}, used = new Set();
  const setFlags = (a, at) => { if (a !== undefined && !Array.isArray(a)) { bad.push(`${at}.set 要是陣列`); return; } for (const x of a ?? []) if (/^[a-z][a-z0-9_]*$/.test(x)) flagsSet.add(x); else bad.push(`${at}.set「${x}」不是旗標名稱（小寫英文、數字、底線）；怎麼唸要寫在 how`); };
  const checkText = (text, at, long) => {
    const n = count(text);
    if (n > LONG) bad.push(`${at} ${n} 字，超過 ${LONG}`); else if (n > LIMIT) long.push(at);
    for (const [, t] of text.matchAll(/<([^>]*)>/g)) if (!TAGS.includes(t)) bad.push(`${at} 有不認得的標籤 <${t}>`);
  };
  const checkEnd = (e, at) => {
    need(e, ['outcome', 'log'], `${at}.end`);
    if (e?.outcome && !/^(stay|wait|left)_/.test(e.outcome)) bad.push(`${at}.end.outcome「${e.outcome}」要用 stay_／wait_／left_ 開頭`);
    if (e?.later) { need(e.later, ['after', 'scene'], `${at}.end.later`); if (!ids.has(e.later.scene)) later.add(e.later.scene); }
    setFlags(e?.set, `${at}.end`);
  };
  const later = new Set(), long = [], total = [...Object.values(nodes), s.hit, s.leave].reduce((n, x) => n + (x?.lines?.length ?? 0) + (x?.choices?.length ?? 0), 0);
  chars += [...Object.values(nodes), s.hit, s.leave].reduce((n, x) => n + [...(x?.lines ?? []), ...(x?.choices ?? [])].reduce((m, l) => m + count(l.say ?? l.text), 0), 0);
  for (const [at, n] of [...Object.entries(nodes), ['hit', s.hit], ['leave', s.leave]]) {
    if (!n?.lines?.length) { bad.push(`${at} 沒有台詞`); continue; }
    for (const l of n.lines) {
      const w = `${at}/${l.id}`;
      need(l, ['id', 'who', 'text', 'how', 'mood', 'vol'], w);
      key(`sc_${id}_${l.id}`);
      if (!WHO.includes(l.who)) bad.push(`${w} who「${l.who}」不認得`);
      if (['npc', 'phone', 'crowd'].includes(l.who) && !s.cast?.[l.who]) bad.push(`${w} 是 ${l.who} 講的，但 cast 沒有這個人`);
      if (!VOL.includes(l.vol)) bad.push(`${w} vol「${l.vol}」不認得`);
      if (l.cam && !CAM.includes(l.cam)) bad.push(`${w} cam「${l.cam}」不認得`);
      if (!MOOD.includes(l.mood)) bad.push(`${w} mood「${l.mood}」不在 performance.js`);
      if (l.act && !ACT.has(l.act)) bad.push(`${w} act「${l.act}」不是現有的動作`);
      if (/<[^>]*>/.test(l.text)) bad.push(`${w} 字幕裡有聲音標籤，要放 say`);
      if (l.say && same(l.say) !== same(l.text)) warn.push(`${w} 字幕跟唸的不一樣：「${l.text}」／「${l.say}」`);
      if (l.gloss === undefined && taiwanese(l.text) >= MUCH) warn.push(`${w} 台語比較多，要加 gloss：「${l.text}」`);
      if (l.gloss !== undefined && (!l.gloss || l.gloss === l.text || count(l.gloss) > LIMIT)) bad.push(`${w} gloss 不能空白、跟台詞一樣或超過 ${LIMIT} 字`);
      checkText(l.text, w, long); if (l.say) checkText(l.say, `${w}.say`, []);
    }
    if (at === 'hit' || at === 'leave') { checkEnd(n.end, at); continue; }
    if (!!n.choices === !!n.end) bad.push(`${at} 要嘛有 choices，要嘛有 end`);
    if (n.end) checkEnd(n.end, at);
    if (!n.choices) continue;
    if (n.choices.length < 2 || n.choices.length > 3) bad.push(`${at} 有 ${n.choices.length} 個選項，要 2～3 個`);
    if (!n.silence) bad.push(`${at} 沒有 silence`);
    const to = n.choices.map((c) => c.to);
    if (new Set(to).size < to.length) bad.push(`${at} 有兩個選項走到同一個地方`);
    if (to.includes(n.silence)) warn.push(`${at} 不講話跟某個選項走到同一個地方`);
    n.choices.forEach((c, i) => {
      const w = `${at}/選項${i + 1}`;
      need(c, ['label', 'who', 'say', 'how', 'tone', 'to'], w); key(`sc_${id}_${at}_c${i + 1}`); setFlags(c.set, w);
      if ([...c.label ?? ''].length > LABEL) bad.push(`${w}「${c.label}」${[...c.label].length} 字，超過 ${LABEL}`);
      if (!TONE.includes(c.tone)) bad.push(`${w} tone「${c.tone}」不認得`);
      checkText(c.say ?? '', w, long);
    });
    for (const t of [...to, n.silence]) if (t && !nodes[t]) bad.push(`${at} 指到不存在的 ${t}`);
  }
  const spoke = new Set([...Object.values(nodes), s.hit, s.leave].flatMap((n) => (n?.lines ?? []).map((l) => l.who)));
  for (const w of Object.keys(s.cast ?? {})) if (!spoke.has(w)) bad.push(`cast.${w} 從頭到尾沒講過話`);
  // 從頭走過每一條路
  const paths = []; let loop = false;
  const walk = (at, seen, sec, picks) => {
    const n = nodes[at]; used.add(at);
    if (!n || loop) return;
    if (seen.includes(at)) { loop = true; bad.push(`會繞圈：${[...seen, at].join(' → ')}`); return; }
    const t = sec + (n.lines ? linesSec(n) : 0), way = [...seen, at];
    if (n.end) { paths.push({ way, sec: t, picks }); return; }
    for (const c of n.choices ?? []) walk(c.to, way, t + 2 + seconds(c.say ?? ''), picks + 1);
    if (n.silence) walk(n.silence, way, t + 2, picks + 1);
  };
  walk(s.start, [], 0, 0);
  for (const k of Object.keys(nodes)) if (!used.has(k)) bad.push(`孤兒節點：${k}（從頭走不到）`);
  if (!paths.length) bad.push('沒有一條路走得到結尾');
  const ends = Object.values(nodes).filter((n) => n.end).length;
  if (ends < 2) bad.push(`只有 ${ends} 種收場`);
  const offP = paths.filter((p) => p.picks < PICKS[0] || p.picks > PICKS[1]);
  if (offP.length) bad.push(`${offP.length} 條路的選擇次數不在 ${PICKS.join('～')}，例如 ${offP[0].way.join(' → ')}（${offP[0].picks} 次）`);
  const secs = paths.map((p) => p.sec).sort((a, b) => a - b), off = paths.filter((p) => p.sec < SEC[0] || p.sec > SEC[1]);
  if (off.length) warn.push(`${off.length}/${paths.length} 條路不在 ${SEC.join('～')} 秒，最短 ${secs[0].toFixed(0)}、最長 ${secs.at(-1).toFixed(0)}；例如 ${off.sort((a, b) => a.sec - b.sec)[0].way.join(' → ')}`);
  const quiet = paths.filter((p) => !p.way.some((k) => nodes[k].lines?.some((l) => l.vol === 'whisper' || l.vol === 'low')));
  if (quiet.length) bad.push(`${quiet.length} 條路從頭到尾沒有壓低聲音，例如 ${quiet[0].way.join(' → ')}`);
  if (!s.arc && !LOOSE.has(id) && total > MOST) warn.push(`${total} 句，單段的上限是 ${MOST}`);
  if (long.length) warn.push(`${long.length} 句超過 ${LIMIT} 字：${long.join('、')}`);
  if (later.size) warn.push(`later 指到還沒寫的：${[...later].join('、')}`);
  if (s.todo?.length) warn.push(...s.todo.map((t) => `TODO ${t}`));
  all.push(s);
  if (only.length && !only.includes(id)) continue;
  const lines = Object.values(nodes).concat(s.hit ?? [], s.leave ?? []).flatMap((n) => n?.lines ?? []), picks = Object.values(nodes).flatMap((n) => n.choices ?? []);
  console.log(`${bad.length ? '✗' : '✓'} ${id}「${s.title}」 節點 ${Object.keys(nodes).length}、收場 ${ends}、路 ${paths.length}、要錄 ${lines.length + picks.length} 句；${secs[0]?.toFixed(0)}～${secs.at(-1)?.toFixed(0)} 秒（中位 ${secs[secs.length >> 1]?.toFixed(0)}）`);
  for (const b of bad) console.log(`    錯 ${b}`);
  for (const w of warn) console.log(`    提醒 ${w}`);
  errors += bad.length; warns += warn.length;
}
for (const [id, n] of flagsNeed) if (!flagsSet.has(n.replace(/^!/, ''))) { console.log(`✗ ${id} 需要旗標 ${n}，但沒有任何劇本會設`); errors++; }
console.log(`\n${files.length} 段，${keys.size} 個語音 key（要唸 ${chars} 字），${errors} 個錯，${warns} 個提醒`);

if (docs) {
  fs.mkdirSync(DOCS, { recursive: true });
  const YOU = '你', V = { whisper: '悄悄話', low: '小聲', normal: '', loud: '大聲', shout: '怒吼' };
  const T = { polite: '客氣', warm: '真心', deadpan: '面無表情', snarky: '嗆', blunt: '直接' };
  for (const s of all) {
    const name = (w) => s.cast[w]?.name ?? { you: YOU, guard: '警衛阿龍', peipei: '珮珮姐', boss: '林襄理' }[w] ?? w;
    const say = (n) => n.lines.map((l) => `- **${name(l.who)}**${V[l.vol] ? `（${V[l.vol]}）` : ''}：${l.text}${l.gloss ? `（${l.gloss}）` : ''}  \n  <sub>${l.how}</sub>`).join('\n');
    const end = (e) => `\n\n> 收場 \`${e.outcome}\`　事件簿：${e.log}${e.set ? `　記住：${e.set.join('、')}` : ''}${e.later ? `　之後：${e.later.scene}` : ''}`;
    const out = [`# ${s.title}`, `\`${s.id}\`　由 \`node tools/check-scenes.mjs --docs\` 產生，要改請改 JSON。`,
      Object.values(s.cast).map((c) => `- **${c.name}**（${c.voice}${c.look ? `；${c.look.outfit}，${c.look.prop}` : ''}）：${c.persona}`).join('\n')];
    for (const [k, n] of Object.entries(s.nodes)) out.push(`## ${k}\n\n${say(n)}${n.choices ? `\n\n${n.choices.map((c, i) => `${i + 1}. **${c.label}**〔${T[c.tone]}〕「${c.say}」→ [${c.to}](#${c.to})`).join('\n')}\n4. 不講話 → [${n.silence}](#${n.silence})`.replace('\n4. ', `\n${n.choices.length + 1}. `) : ''}${n.end ? end(n.end) : ''}`);
    out.push(`## 被丟東西或攻擊\n\n${say(s.hit)}${end(s.hit.end)}`, `## 你走掉\n\n${say(s.leave)}${end(s.leave.end)}`);
    fs.writeFileSync(path.join(DOCS, `${s.id}.md`), out.join('\n\n') + '\n');
  }
  // README 的排程表和旗標流向：<!-- 自動 --> 兩個記號中間整段重寫
  const link = (id) => `[${id}](${id}.md)`, ends = (s) => [...Object.entries(s.nodes), ['hit', s.hit], ['leave', s.leave]].filter(([, n]) => n.end);
  const flow = new Map();
  for (const s of all) for (const [k, n] of ends(s)) for (const x of n.end.set ?? []) { const m = flow.get(x) ?? flow.set(x, new Map()).get(x); m.set(s, [...(m.get(s) ?? []), k]); }
  const wants = (x) => all.filter((s) => s.needs.includes(x));
  const row = (x) => `| \`${x}\` | ${[...flow.get(x)].map(([s, ks]) => `${link(s.id)}（${ks.length === ends(s).length ? '每種收場都設，含被打和你走掉' : ks.map((k) => `\`${k}\``).join('、')}）`).join('、')} | ${wants(x).map((s) => link(s.id)).join('、') || '還沒有人用'} |`;
  const names = [...flow.keys()].sort((a, b) => !wants(a).length - !wants(b).length || (a < b ? -1 : 1));
  const plan = all.filter((s) => s.arc || s.needs.length || s.slot || s.with).sort((a, b) => ((a.arc ?? '~') < (b.arc ?? '~') ? -1 : (a.arc ?? '~') > (b.arc ?? '~') ? 1 : 0) || a.needs.length - b.needs.length || (a.id < b.id ? -1 : 1));
  const next = (s) => [...new Set(ends(s).map(([, n]) => n.end.later).filter(Boolean).map((l) => `${link(l.scene)}，${l.after} 秒後`))].join('、');
  const auto = ['### 排程要看的', '', '沒有列出來的都是單段、不用等旗標、隨時可以排。', '', '| 劇本 | 線 | 要等的旗標 | weight | 什麼時候、跟誰 | 收場後接 |', '|---|---|---|---|---|---|',
    ...plan.map((s) => `| ${link(s.id)} ${s.title} | ${s.arc ?? ''} | ${s.needs.map((n) => `\`${n}\``).join('、')} | ${s.weight} | ${[s.slot && `slot ${s.slot}`, s.with && `with ${s.with}`].filter(Boolean).join('、')} | ${next(s)} |`),
    '', '### 旗標流向', '', '| 旗標 | 誰設（哪種收場） | 誰用 |', '|---|---|---|', ...names.map(row)].join('\n');
  const readme = path.join(DOCS, 'README.md'), old = fs.readFileSync(readme, 'utf8'), cut = old.split('<!-- 自動 -->');
  if (cut.length !== 3) throw new Error('README.md 要有兩個 <!-- 自動 --> 記號');
  fs.writeFileSync(readme, `${cut[0]}<!-- 自動 -->\n${auto}\n<!-- 自動 -->${cut[2]}`);
  console.log(`已寫出 docs/scenes/ 的 ${all.length} 份劇本`);
}
process.exit(errors ? 1 : 0);
