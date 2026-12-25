// 檢查對手戲劇本 src/data/scenes/*.json。
// node tools/check-scenes.mjs [id…]          全部檢查；有錯結束碼 1，「提醒」不算錯
// node tools/check-scenes.mjs --docs         順便把劇本排成好讀的 docs/scenes/<id>.md
// node tools/check-scenes.mjs --voice        列出每段沿用幾句錄音、要新錄幾句
// 秒數是估的：國語一秒約 4.3 字，小聲講慢一點，標點和換人另外加停頓，每次選擇算 2 秒。
import { PAPER } from '../src/game/endings.js';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.join(ROOT, 'src/data/scenes'), DOCS = path.join(ROOT, 'docs/scenes');
const args = process.argv.slice(2), docs = args.includes('--docs'), only = args.filter((a) => !a.startsWith('--')), RECORDED = 'f70e59a'; // 錄音是照這一版的劇本錄的
const src = (f) => fs.readFileSync(path.join(ROOT, 'src/characters', f), 'utf8');

const WHO = ['npc', 'you', 'boss', 'peipei', 'guard', 'phone', 'crowd'], VOL = ['whisper', 'low', 'normal', 'loud', 'shout'], CAM = ['hold', 'push', 'close', 'wide', 'two'];
const TONE = ['polite', 'warm', 'deadpan', 'snarky', 'blunt'];
const TAGS = ['short pause', 'sigh', 'laugh', 'gasp', 'throat-clearing', 'whispers', 'breath'];
const perf = src('performance.js'), names = (s, re) => [...s.matchAll(re)].map((m) => m[1]);
const block = (s, start) => { const i = s.indexOf(start); if (i < 0) throw new Error(`performance.js 裡找不到「${start}」，檢查工具要跟著改`); return s.slice(i, s.indexOf('\n};', i)); };
const moods = block(perf, 'const MOODS'), MOOD = names(moods, /^ {2}(\w+): \{ set/gm);
const ACT = new Set([...names(src('moves.js'), /^ {2}(\w+)\(pose/gm), ...names(moods, /'(\w+)'/g)]);
for (const a of ['slam', 'sweep', 'climb', 'charge', 'grab_tie', 'throw_at_you', 'spit_word', 'lie_down', 'call_crowd']) ACT.add(a); // 奧客發飆的動作，對手戲引擎認得
const ARCH = new Set([...names(src('looks.js').slice(src('looks.js').indexOf('const customers')), /^ {2}(\w+): \{/gm)]);

// 道具和特效（src/scene-play/stagecraft.js 的 $xxx、gear.js 的 GEAR）
const read = (f) => fs.readFileSync(path.join(ROOT, 'src/scene-play', f), 'utf8'), craft = read('stagecraft.js'), gear = read('gear.js');
const FX = new Set(names(craft, /^ {2}\$(\w+)\(/gm)), GEAR = new Set(['belly', 'charm', 'mist', 'floor', 'desk', ...names(/const SIGN = \{.*\}/.exec(craft)[0], /(\w+): '/g), ...names(gear.slice(gear.indexOf('export const GEAR'), gear.indexOf('// 紙：撕的')), /^ {2}(\w+): \{ name/gm), ...names(gear.slice(gear.indexOf('const PAPERS'), gear.indexOf('const charm')), /(\w+): \[/g)]);
const GLOAT = ['dance', 'sniff', 'kiss', 'eyes', 'steal'];
const badFx = (l) => [l.fx ?? []].flat().flatMap((t) => { const m = /^(?:(\w+)\.)?(\w+)(?::(.*))?$/.exec(t); if (!m || !FX.has(m[2]) || m[1] && !WHO.includes(m[1])) return [`fx「${t}」不認得`]; return (m[3] ?? '').split(',').filter((x) => x && !/^\d+$/.test(x) && !GEAR.has(x) && !WHO.includes(x)).map((x) => `fx「${t}」裡的 ${x} 沒有這個道具`); }).concat(l.prop && !GEAR.has(l.prop) ? [`prop「${l.prop}」沒有這個道具`] : []);

const LIMIT = 28, LONG = 45, LABEL = 10, SEC = [25, 80], PICKS = [2, 6];
const MOST = 60, LOOSE = new Set(['know_who_i_am', 'taiwan_check', 'wanghong', 'mama_boy']); // 單段最多錄幾句；樣稿不縮
// 你先開口：start 沒有台詞、直接 2～3 個選項，或只有一句你講的話。跟同事演的、來電的可以例外，但最多一句就輪到你
const FIRST_OK = new Set(['yu_3']); // 新進行員坐隔壁，算同事
// 劇本寫 "kind": "nice" 的是正向的（好人、同事幫忙、喘息用的）：收場不算進奧客的比例，另外統計；連講幾句也只提醒
const KINDS = ['nice'];
// 不是正向、但也不是在鬧的奧客：連講幾句只提醒，收場照算
const CALM = new Set(['x_mama_house', 'ama_300k']);
const RUN = 2, SHOUTS = 3, SHORT = 15; // 客人最多連講幾句、怒吼可以幾句、一句盡量幾個字內
const HOT = new Set(['furious', 'angry', 'smug']), GOAL = { hot: 0.55, win: 0.2, soft: 0.25 };
const PREFIX = /^(stay|wait|left|win|war|back)_/;
const lastNpc = (n) => n.lines.filter((l) => !['you', 'guard'].includes(l.who)).at(-1) ?? n.lines.at(-1);
// 收場算哪一種：hot 還在火大或得意、或直接開打；grump 嘴上碎念；soft 服軟、害羞、溫馨
const kind = (n) => /^(win|war|back)_/.test(n.end.outcome) || HOT.has(lastNpc(n)?.mood) ? 'hot' : lastNpc(n)?.mood === 'complain' ? 'grump' : 'soft';
const bare = (t) => t.replace(/<[^>]*>/g, ''), count = (t) => (bare(t).match(/[\p{L}\p{N}]/gu) ?? []).length;
const same = (t) => (bare(t).replace(/（[^）]*）/g, '').match(/[\p{L}\p{N}]/gu) ?? []).join('');
// 台語句：大字 text 用國語，實際唸的台語放 say，小字 gloss 是台語原文。大字裡台文字太多，不懂台語的人會漏掉笑點。一看就懂的先拿掉再算
const TAIWANESE = /佇|咧|毋|袂|閣|欲|予|佮|啥|攏|偌|遮|遐|這馬|阮|恁|伊|矣|乎|捌|按怎|按呢|嘛(?=無|是|會|欲|按|有)|厝|頭家|逐|誠(?!懇|實)|彼|佗|摃|揣|揹|囝|印仔|敢會|啊無|看覓|頂擺|後擺|今仔日|家己|目睭|食(?!物|品|堂)|共(?=我|伊|人|你|阮)|會使|創啥|轉去|賰|爾爾|徛|頭殼|無(?=講話|人|佇|錯|公司|振動|關係)/g;
const EASY = /歹勢|水啦|恁爸|食飽未|阿母/g, MUCH = 0.2;
const taiwanese = (t) => { const s = t.replace(EASY, ''); return ((s.match(TAIWANESE) ?? []).join('').length) / Math.max(1, count(s)); };
const RATE = { whisper: 3.8, low: 3.7, normal: 4.4, loud: 4.4, shout: 4.2 };
function seconds(text, vol = 'normal') {
  const n = (re) => (text.match(re) ?? []).length;
  return count(text) / RATE[vol] + n(/[，、：]/g) * 0.22 + n(/[。！？]/g) * 0.35 + n(/……/g) * 0.6 + n(/<(short pause|sigh|laugh|gasp|throat-clearing|breath)>/g) * 0.6 + 0.35;
}
const linesSec = (n) => (n.lines ?? []).reduce((s, l) => s + seconds(l.say ?? l.text, l.vol), 0);

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort(), ids = new Set(files.map((f) => f.slice(0, -5)));
const voices = new Map(), keys = new Map(), flagsSet = new Set(), flagsNeed = [];
let errors = 0, warns = 0, chars = 0;
const blank = () => ({ hot: 0, grump: 0, soft: 0, win: 0, war: 0, back: 0, n: 0 }), all = [], tally = blank(), nice = blank(), voice = { keep: 0, redo: 0, fresh: 0, chars: 0, rows: [] }, npcLines = { n: 0, short: 0 };
// 只改了畫面上的稱呼、人和聲音都沒換的：新稱呼 → 錄音那時候叫什麼。這樣才不會被當成換了一個人要重錄
const SPOKE = { 什麼都怪政府大哥: '什麼都怪政府阿伯' };
// 跟錄音那一版比：字、演法、角色設定都沒變才能沿用；字沒變、只改演法的 id 不換，錄音工具會認出來重錄
const clips = (s) => new Map([...Object.entries(s.nodes ?? {}), ['hit', s.hit], ['leave', s.leave]].flatMap(([at, n]) => [...(n?.lines ?? []).map((l) => [`${l.id}`, l]), ...(n?.choices ?? []).map((c, i) => [`${at}_c${i + 1}`, c])])
  .map(([k, l]) => [k, { text: l.say ?? l.text, same: JSON.stringify([l.who, l.say ?? l.text, SPOKE[s.cast?.[l.who]?.name] ?? s.cast?.[l.who]?.name]), sig: JSON.stringify([l.who, l.say ?? l.text, l.how, l.vol ?? 'normal', !!l.gloss, s.cast?.[l.who]?.persona, s.cast?.[l.who]?.voice, s.cast?.[l.who]?.name]) }]));
function recorded(id) { try { return clips(JSON.parse(execFileSync('git', ['show', `${RECORDED}:src/data/scenes/${id}.json`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }))); } catch { return null; } }
for (const f of files) {
  const id = f.slice(0, -5), bad = [], warn = [];
  let s;
  try { s = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { console.log(`✗ ${f} 不是合法的 JSON：${e.message}`); errors++; continue; }
  const need = (o, ks, at) => { for (const k of ks) if (o?.[k] === undefined || o[k] === '') bad.push(`${at} 少了 ${k}`); };
  const key = (k) => { if (keys.has(k)) bad.push(`語音 key 重複：${k}（${keys.get(k)}）`); keys.set(k, id); };
  need(s, ['id', 'title', 'arc', 'needs', 'weight', 'cast', 'start', 'nodes', 'hit', 'leave'], '劇本');
  const isNice = s.kind === 'nice', calm = isNice || CALM.has(id);
  if (s.kind !== undefined && !KINDS.includes(s.kind)) bad.push(`kind「${s.kind}」不認得，現在只有 ${KINDS.join('、')}`);
  if (s.id !== id) bad.push(`id「${s.id}」跟檔名不一樣`);
  if (!Array.isArray(s.needs)) bad.push('needs 要是陣列'); else for (const n of s.needs) flagsNeed.push([id, n]);
  // with：對手是同事（襄理、珮珮姐），不是客人，就不用 cast.npc
  if (s.with ? !['boss', 'peipei', 'guard'].includes(s.with) : false) bad.push(`with「${s.with}」不認得`);
  if (s.cast?.npc?.staff !== undefined && s.cast.npc.staff !== true) bad.push('cast.npc.staff 只能是 true');
  if (!s.with) need(s.cast?.npc, ['name', 'look', 'voice', 'persona'], 'cast.npc');
  for (const [w, c] of Object.entries(s.cast ?? {})) {
    if (!WHO.includes(w)) bad.push(`cast.${w} 不是認得的角色`);
    need(c, ['name', 'voice', 'persona'], `cast.${w}`); if (c.prop && !GEAR.has(c.prop)) bad.push(`cast.${w}.prop「${c.prop}」沒有這個道具`);
    if (c.look && !ARCH.has(c.look.arch)) bad.push(`cast.${w}.look.arch「${c.look.arch}」不在 looks.js`);
    if (voices.has(c.name) && voices.get(c.name) !== c.voice) bad.push(`${c.name} 在別段用的是 ${voices.get(c.name)}，這段用 ${c.voice}`);
    voices.set(c.name, c.voice);
  }
  const nodes = s.nodes ?? {}, used = new Set();
  // starts：[["旗標", "節點"], …] 之前發生過什麼，就從哪個節點開始；都沒有就走 start
  const starts = [...new Set([s.start, ...(s.starts ?? []).map((x) => x[1])])];
  for (const [f, at] of s.starts ?? []) { flagsNeed.push([id, f]); if (!nodes[at]) bad.push(`starts 指到不存在的 ${at}`); }
  if (s.side !== undefined && (s.side !== 'left' || s.with !== 'boss')) bad.push('side 只能是 left，而且要 with boss');
  if (s.seat !== undefined && (s.seat !== true || s.with !== 'peipei')) bad.push('seat 只能是 true，而且要 with peipei');
  if (s.cast?.crowd?.under !== undefined && (s.cast.crowd.under !== true || s.cast.crowd.look)) bad.push('cast.crowd.under 只能是 true，而且不能有 look');
  if (s.cast?.npc?.safe !== undefined && s.cast.npc.safe !== true) bad.push('cast.npc.safe 只能是 true');
  const setFlags = (a, at) => { if (a !== undefined && !Array.isArray(a)) { bad.push(`${at}.set 要是陣列`); return; } for (const x of a ?? []) if (/^[a-z][a-z0-9_]*$/.test(x)) flagsSet.add(x); else bad.push(`${at}.set「${x}」不是旗標名稱（小寫英文、數字、底線）；怎麼唸要寫在 how`); };
  const checkText = (text, at, long) => {
    const n = count(text);
    if (n > LONG) bad.push(`${at} ${n} 字，超過 ${LONG}`); else if (n > LIMIT) long.push(at);
    for (const [, t] of text.matchAll(/<([^>]*)>/g)) if (!TAGS.includes(t)) bad.push(`${at} 有不認得的標籤 <${t}>`);
  };
  const checkEnd = (e, at) => {
    need(e, ['outcome', 'log'], `${at}.end`);
    if (e?.paper !== undefined && !PAPER.includes(e.paper)) bad.push(`${at}.end.paper「${e.paper}」不認得，只有 ${PAPER.join('、')}`);
    if (s.kind === 'nice' && e && e.paper === undefined) bad.push(`${at}.end 要寫 paper（日報放哪一格：${PAPER.join('、')}）`);
    if (e?.outcome && !PREFIX.test(e.outcome)) bad.push(`${at}.end.outcome「${e.outcome}」要用 stay_／wait_／left_／win_／war_／back_ 開頭`);
    if (e?.gloat && !GLOAT.includes(e.gloat)) bad.push(`${at}.end.gloat「${e.gloat}」不認得`);
    if (e?.later) { need(e.later, ['after', 'scene'], `${at}.end.later`); if (!ids.has(e.later.scene)) later.add(e.later.scene); }
    setFlags(e?.set, `${at}.end`);
  };
  const later = new Set(), long = [], total = [...Object.values(nodes), s.hit, s.leave].reduce((n, x) => n + (x?.lines?.length ?? 0) + (x?.choices?.length ?? 0), 0);
  chars += [...Object.values(nodes), s.hit, s.leave].reduce((n, x) => n + [...(x?.lines ?? []), ...(x?.choices ?? [])].reduce((m, l) => m + count(l.say ?? l.text), 0), 0);
  for (const [at, n] of [...Object.entries(nodes), ['hit', s.hit], ['leave', s.leave]]) {
    if (!n?.lines?.length && !(starts.includes(at) && n?.choices)) { bad.push(`${at} 沒有台詞`); continue; }
    // quiet：這個節點的新句子還沒錄音時改演的版本，只能用同一段戲裡已經有的句子（reuse）和 stage 寫的動作
    for (const l of n.quiet?.lines ?? []) { const o = Object.values(nodes).flatMap((x) => x.lines ?? []).find((x) => x.id === l.id); if (!l.reuse || !o || o.text !== l.text || o.who !== l.who) bad.push(`${at}.quiet/${l.id} 要寫 reuse，而且跟原本那一句的字和講的人一樣`); }
    if (n.quiet?.stage && !['pick_bill'].includes(n.quiet.stage)) bad.push(`${at}.quiet.stage「${n.quiet.stage}」不認得`);
    for (const l of n.lines ?? []) {
      const w = `${at}/${l.id}`;
      need(l, ['id', 'who', 'text', 'how', 'mood', 'vol'], w);
      if (l.reuse) bad.push(`${w} reuse 只能寫在 quiet 裡`); key(`sc_${id}_${l.id}`);
      if (!WHO.includes(l.who)) bad.push(`${w} who「${l.who}」不認得`);
      if (['npc', 'phone', 'crowd'].includes(l.who) && !s.cast?.[l.who]) bad.push(`${w} 是 ${l.who} 講的，但 cast 沒有這個人`);
      if (!VOL.includes(l.vol)) bad.push(`${w} vol「${l.vol}」不認得`);
      if (l.cam && !CAM.includes(l.cam)) bad.push(`${w} cam「${l.cam}」不認得`);
      if (!MOOD.includes(l.mood)) bad.push(`${w} mood「${l.mood}」不在 performance.js`);
      if (l.act && !ACT.has(l.act)) bad.push(`${w} act「${l.act}」不是現有的動作`);
      for (const x of badFx(l)) bad.push(`${w} ${x}`);
      if (/<[^>]*>/.test(l.text)) bad.push(`${w} 字幕裡有聲音標籤，要放 say`);
      if (l.gloss === undefined && l.say && same(l.say) !== same(l.text)) warn.push(`${w} 字幕跟唸的不一樣：「${l.text}」／「${l.say}」`);
      if (taiwanese(l.text) >= MUCH) warn.push(`${w} 大字台語太多，text 改寫國語、台語放 say 和 gloss：「${l.text}」`);
      if (l.gloss !== undefined && same(l.say ?? '') !== same(l.gloss)) bad.push(`${w} 小字 gloss 要跟實際唸的 say 一樣：「${l.gloss}」／「${l.say}」`);
      if (l.gloss !== undefined && (!l.gloss || l.gloss === l.text || count(l.gloss) > LIMIT)) bad.push(`${w} gloss 不能空白、跟台詞一樣或超過 ${LIMIT} 字`);
      checkText(l.text, w, long); if (l.say) checkText(l.say, `${w}.say`, []);
    }
    if (at === 'hit' || at === 'leave') { checkEnd(n.end, at); continue; }
    if (!!n.choices + !!n.end + !!n.to !== 1) bad.push(`${at} 要有 choices、to、end 其中一個`);
    if (n.to && !nodes[n.to]) bad.push(`${at} 指到不存在的 ${n.to}`);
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
  // 誰先開口、一次講多長
  for (const at of starts) {
    const opener = nodes[at], who1 = opener?.lines ?? [], mate = s.with || s.cast?.phone || FIRST_OK.has(id);
    if (s.weight === 0) ; // 引擎測試用的不管
    else if (who1.length > 1) bad.push(`${at} 一開場就 ${who1.length} 句，最多一句就要輪到你`);
    else if (who1.length && who1[0].who !== 'you' && !mate) bad.push(`${at} 是別人先開口，要你先講`);
    if (opener && !who1.length && !(opener.choices?.length >= 2)) bad.push(`${at} 沒有台詞的話要有 2～3 個開場選項`);
  }
  const talky = [];
  for (const [at, n] of [...Object.entries(nodes), ['hit', s.hit], ['leave', s.leave]]) {
    let run = [];
    for (const l of [...(n?.lines ?? []), null]) {
      if (l && run.length && l.who === run[0].who) { run.push(l); continue; }
      if (run.length && run[0].who !== 'you' && run.length > (run.every((x) => x.vol === 'shout' && count(x.text) <= SHORT) ? SHOUTS : RUN)) talky.push(`${at} 連講 ${run.length} 句`);
      run = l ? [l] : [];
    }
    if (id !== 'demo_ticket') for (const l of n?.lines ?? []) if (l.who === 'npc') { npcLines.n++; if (count(l.text) <= SHORT) npcLines.short++; }
  }
  if (talky.length) (calm || s.weight === 0 ? warn : bad).push(`一次講太多：${talky.join('、')}`);
  const mine = { hot: 0, n: 0 };
  const T = isNice ? nice : tally;
  if (s.weight !== 0) for (const n of Object.values(nodes)) if (n.end) { const k = kind(n), p = n.end.outcome?.split('_')[0]; T.n++; T[k]++; mine.n++; if (k === 'hot') mine.hot++; if (p in T) T[p]++; }
  if (s.weight !== 0 && !calm && mine.hot / mine.n < GOAL.hot) warn.push(`${mine.n} 種收場只有 ${mine.hot} 種還在火大或得意`);
  if (s.weight !== 0) {
    const was = recorded(id), row = { id, keep: 0, redo: 0, fresh: 0, chars: 0 };
    for (const [k, c] of clips(s)) {
      const o = was?.get(k);
      if (o?.sig === c.sig) row.keep++; else { row[o?.same === c.same ? 'redo' : 'fresh']++; row.chars += count(c.text); if (o && o.same !== c.same) bad.push(`${k} 改過了但 id 沒換，會放到舊的錄音`); }
    }
    voice.keep += row.keep; voice.redo += row.redo; voice.fresh += row.fresh; voice.chars += row.chars; voice.rows.push(row);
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
    if (n.to) walk(n.to, way, t, picks);
    for (const c of n.choices ?? []) walk(c.to, way, t + 2 + seconds(c.say ?? ''), picks + 1);
    if (n.silence) walk(n.silence, way, t + 2, picks + 1);
  };
  for (const at of starts) walk(at, [], 0, 0);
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
const pc = (a) => `${a}/${tally.n}（${(a / tally.n * 100).toFixed(0)}%）`;
const mark = (ok) => ok ? '✓' : '✗';
console.log(`\n奧客收場 ${tally.n} 種：${mark(tally.hot / tally.n >= GOAL.hot)} 火大、得意或開打 ${pc(tally.hot)}，目標 ≥55%；${mark(tally.win / tally.n >= GOAL.win)} 他贏了 win_ ${pc(tally.win)}，目標 ≥20%；${mark(tally.soft / tally.n <= GOAL.soft)} 服軟或溫馨 ${pc(tally.soft)}，目標 ≤25%；war_ ${tally.war}、back_ ${tally.back}、碎念 ${tally.grump}`);
const good = all.filter((s) => s.kind === 'nice');
console.log(`正向 ${good.length} 段、收場 ${nice.n} 種（不算進上面的比例）：開心或溫馨 ${nice.soft}、碎念 ${nice.grump}、不好的結果或在生氣 ${nice.hot}`);
if (!only.length && (tally.hot / tally.n < GOAL.hot || tally.win / tally.n < GOAL.win || tally.soft / tally.n > GOAL.soft)) errors++;
console.log(`客人的話 ${SHORT} 字以內的 ${npcLines.short}/${npcLines.n}（${(npcLines.short / npcLines.n * 100).toFixed(0)}%）`);
if (args.includes('--voice')) for (const r of voice.rows) console.log(`  ${r.id} 沿用 ${r.keep}、字沒變但演法改了要重錄 ${r.redo}、新錄 ${r.fresh}（${r.chars} 字）`);
console.log(`錄音：沿用 ${voice.keep} 句；字沒變但角色設定或演法改了，要重錄 ${voice.redo} 句；新錄 ${voice.fresh} 句；重錄加新錄 ${voice.chars} 字`);
console.log(`\n${files.length} 段，${keys.size} 個語音 key（要唸 ${chars} 字），${errors} 個錯，${warns} 個提醒`);

if (docs) {
  fs.mkdirSync(DOCS, { recursive: true });
  const YOU = '你', V = { whisper: '悄悄話', low: '小聲', normal: '', loud: '大聲', shout: '怒吼' };
  const T = { polite: '客氣', warm: '真心', deadpan: '面無表情', snarky: '嗆', blunt: '直接' };
  for (const s of all) {
    const name = (w) => s.cast[w]?.name ?? { you: YOU, guard: '警衛阿龍', peipei: '珮珮姐', boss: '林襄理' }[w] ?? w;
    const say = (n) => (n.lines ?? []).map((l) => `- **${name(l.who)}**${V[l.vol] ? `（${V[l.vol]}）` : ''}：${l.text}${l.gloss ? `（${l.gloss}）` : ''}  \n  <sub>${l.how}</sub>`).join('\n');
    const end = (e) => `\n\n> 收場 \`${e.outcome}\`　事件簿：${e.log}${e.set ? `　記住：${e.set.join('、')}` : ''}${e.later ? `　之後：${e.later.scene}` : ''}`;
    const out = [`# ${s.title}`, `\`${s.id}\`　由 \`node tools/check-scenes.mjs --docs\` 產生，要改請改 JSON。`,
      Object.values(s.cast).map((c) => `- **${c.name}**（${c.voice}${c.look ? `；${c.look.outfit}，${c.look.prop}` : ''}）：${c.persona}`).join('\n')];
    for (const [k, n] of Object.entries(s.nodes)) out.push(`## ${k}${(k === s.start || s.starts?.some((x) => x[1] === k)) && !n.lines?.length ? '（你先開口）' : ''}${(s.starts ?? []).filter((x) => x[1] === k).map((x) => `（之前記住 \`${x[0]}\` 就從這裡開始）`).join('')}\n\n${say(n)}${n.choices ? `${n.lines?.length ? '\n\n' : ''}${n.choices.map((c, i) => `${i + 1}. **${c.label}**〔${T[c.tone]}〕「${c.say}」→ [${c.to}](#${c.to})`).join('\n')}\n4. 不講話 → [${n.silence}](#${n.silence})`.replace('\n4. ', `\n${n.choices.length + 1}. `) : ''}${n.to ? `\n\n→ [${n.to}](#${n.to})` : ''}${n.end ? end(n.end) : ''}`);
    out.push(`## 被丟東西或攻擊\n\n${say(s.hit)}${end(s.hit.end)}`, `## 你走掉\n\n${say(s.leave)}${end(s.leave.end)}`);
    fs.writeFileSync(path.join(DOCS, `${s.id}.md`), out.join('\n\n') + '\n');
  }
  // README 的排程表和旗標流向：<!-- 自動 --> 兩個記號中間整段重寫
  const link = (id) => `[${id}](${id}.md)`, ends = (s) => [...Object.entries(s.nodes), ['hit', s.hit], ['leave', s.leave]].filter(([, n]) => n.end);
  const flow = new Map();
  for (const s of all) for (const [k, n] of ends(s)) for (const x of n.end.set ?? []) { const m = flow.get(x) ?? flow.set(x, new Map()).get(x); m.set(s, [...(m.get(s) ?? []), k]); }
  const wants = (x) => all.filter((s) => s.needs.includes(x) || s.starts?.some(([f]) => f === x));
  const row = (x) => `| \`${x}\` | ${[...flow.get(x)].map(([s, ks]) => `${link(s.id)}（${ks.length === ends(s).length ? '每種收場都設，含被打和你走掉' : ks.map((k) => `\`${k}\``).join('、')}）`).join('、')} | ${wants(x).map((s) => link(s.id)).join('、') || '目前沒有劇本用到'} |`;
  const names = [...flow.keys()].sort((a, b) => !wants(a).length - !wants(b).length || (a < b ? -1 : 1));
  const plan = all.filter((s) => s.arc || s.needs.length || s.slot || s.with || s.kind).sort((a, b) => ((a.arc ?? '~') < (b.arc ?? '~') ? -1 : (a.arc ?? '~') > (b.arc ?? '~') ? 1 : 0) || a.needs.length - b.needs.length || (a.id < b.id ? -1 : 1));
  const next = (s) => [...new Set(ends(s).map(([, n]) => n.end.later).filter(Boolean).map((l) => `${link(l.scene)}，${l.after} 秒後`))].join('、');
  const auto = ['### 排程要看的', '', '沒有列出來的都是單段、不用等旗標、隨時可以排。', '', '| 劇本 | 種類 | 線 | 要等的旗標 | weight | 什麼時候、跟誰 | 收場後接 |', '|---|---|---|---|---|---|---|',
    ...plan.map((s) => `| ${link(s.id)} ${s.title} | ${s.kind === 'nice' ? '正向' : ''} | ${s.arc ?? ''} | ${s.needs.map((n) => `\`${n}\``).join('、')} | ${s.weight} | ${[s.slot && `slot ${s.slot}`, s.with && `with ${s.with}`].filter(Boolean).join('、')} | ${next(s)} |`),
    '', '### 旗標流向', '', '| 旗標 | 誰設（哪種收場） | 誰用 |', '|---|---|---|', ...names.map(row)].join('\n');
  const readme = path.join(DOCS, 'README.md'), old = fs.readFileSync(readme, 'utf8'), cut = old.split('<!-- 自動 -->');
  if (cut.length !== 3) throw new Error('README.md 要有兩個 <!-- 自動 --> 記號');
  fs.writeFileSync(readme, `${cut[0]}<!-- 自動 -->\n${auto}\n<!-- 自動 -->${cut[2]}`);
  console.log(`已寫出 docs/scenes/ 的 ${all.length} 份劇本`);
}
process.exit(errors ? 1 : 0);
