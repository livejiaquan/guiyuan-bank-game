// 配音指示：每個音檔是誰講的、什麼情緒、多強、怎麼唸 → tools/voice-direction.json；試錄用的 12 句 → tools/voice-audition.json。
// 逐句手寫的指示和角色描述放在 tools/voice-notes.json，這支只負責合併。
// node tools/voice-direction.mjs     台詞有改就先跑 extract_lines.mjs 再跑這支
//
// 情緒和對話總管用同一組字（furious angry complain plead smug polite scared whisper cheerful neutral），強度 1～3。
// basis 是情緒怎麼來的：reviewed＝逐句讀過手寫的、swears＝罵人表寫的、table＝那句在哪張表、mood＝事件庫寫的客人情緒、text＝看字面猜的、default＝看不出來先當平常講話。
// 出現 text 或 default 表示有新台詞還沒手寫，補進 voice-notes.json。
import fs from 'node:fs';
import { textKey } from '../src/audio/voice-id.js';
import { SWEARS, spoken, plain } from '../src/talk/swears.js';
import * as T from '../src/game/reaction-tables.js';
import { CHASE_LINES } from '../src/game/chase-lines.js';
import { BAIL_LINES } from '../src/game/bail-lines.js';
import { openingLineFor, askReplyFor } from '../src/game/events.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const LINES = read('src/data/lines.json'), SPOKEN = read('src/data/spoken.json'), MANIFEST = read('public/voices/manifest.json'), { dressAll } = await import('../src/game/casebook.js'), { warmUp } = await import('../src/game/daily-people.js'), EVENTS = dressAll(warmUp(read('public/data/events.json').events));

const NOTES = read('tools/voice-notes.json'), personas = NOTES.personas;
const HOW = {
  furious: ['壓著火，一字一字', '大聲，字咬重', '整句用吼的，第一個字就爆出來'], angry: ['不耐煩，尾音往下掉', '提高音量，語速加快', '氣到聲音發抖'],
  complain: ['碎碎唸，不大聲', '抱怨給旁邊的人聽', '拉高聲音抱怨'], plead: ['小聲拜託', '著急，快哭出來', '哽咽'], smug: ['淡淡的，帶一點酸', '得意、挖苦', '很囂張'],
  polite: ['客氣，語氣放軟', '很有禮貌，字字清楚', '非常慎重'], scared: ['愣一下，吸一口氣', '嚇到，聲音往上飄', '尖叫'], whisper: ['壓低聲音，用氣音', '很小聲但很急', '幾乎只剩氣音'],
  cheerful: ['輕鬆，帶笑', '開心，音調上揚', '很興奮'], neutral: ['平常講話', '平常講話，稍微認真', '清楚有力'],
};

// 哪張表 → 哪種情緒。路徑像 HIT.uncle.light.0
const ARCH = 'uncle|auntie|student|office|rich|delivery|accountant|rusher|grandma|elder|mom|migrant|scam|teary';
const CALM = { student: 'smug', delivery: 'complain', accountant: 'neutral', rusher: 'neutral', grandma: 'plead', office: 'smug', rich: 'smug' };
const PATHS = [
  [/^HIT\.(\w+)\.(\w+)\.(\d)/, (m) => [CALM[m[1]] ?? 'angry', m[1] === 'grandma' ? 1 : Math.min(3, 1 + +m[3])]],
  [/^HURT\.\w+\.say/, () => ['plead', 2]], [/^HURT\.\w+\.by/, () => ['angry', 2]], [/^(ROAST|REJECT)\.(\w+)/, (m) => [CALM[m[2]] ?? 'angry', 2]],
  [/^CAUGHT/, () => ['complain', 1]], [/^CATCH\.scold/, () => ['angry', 2]], [/^CATCH\.(tell|guard|noBoss|call110)/, () => ['furious', 2]], [/^CATCH\.cool/, () => ['complain', 1]],
  [/^CATCH\.boss\.line/, () => ['polite', 2]], [/^CATCH\.boss\.after/, () => ['whisper', 2]], [/^DM\./, () => ['neutral', 1]], [/^STAFF/, (m, p) => ['complain', 1 + Math.min(2, +(p.match(/\d+/)?.[0] ?? 0))]],
  [/^LINES\.(bystander|informTell|informGo)/, () => ['complain', 2]], [/^LINES\.helpUp/, () => ['polite', 2]], [/^LINES\.nearShock/, () => ['scared', 2]], [/^LINES\.whisper/, () => ['whisper', 1]],
  [/^LINES\.(informRun|lobbySawThrow|gatePanic)/, () => ['scared', 2]], [/^LINES\.(lobbyGrab|spamArgue)/, () => ['angry', 2]], [/^LINES\.lobbyGrandma/, () => ['polite', 1]], [/^LINES\.(coins|owned)/, () => ['scared', 1]],
  [/^LINES\.(away|lobbyAsk|notDone|informStop)/, () => ['complain', 1]], [/^LINES\.(poke|recognise|coinPick)/, () => ['neutral', 1]],
];
const table = new Map(); // 台詞 → [{ path, arch }]
(function walk(v, path) {
  if (typeof v === 'string') { if (!table.has(v)) table.set(v, []); table.get(v).push({ path, arch: path.match(new RegExp(`\\.(${ARCH})(?=\\.|$)(?!\\.by)`))?.[1] }); }
  else if (v && typeof v === 'object') for (const k in v) if (!['log', 'text', 'police', 'via', 'v', 'id'].includes(k) && !(k === 'face' && typeof v[k] === 'string')) walk(v[k], path ? `${path}.${k}` : k);
})({ HIT: T.HIT, HURT: T.HURT, ROAST: T.ROAST, REJECT: T.REJECT, CAUGHT: T.CAUGHT, CATCH: T.CATCH, DM: T.DM, STAFF: T.STAFF, ARRIVAL: T.ARRIVAL, LINES: T.LINES }, '');
const EMO = { 開心: ['cheerful', 1], 平常: ['neutral', 1], 客氣: ['polite', 1], 有點緊張: ['whisper', 1], 聲音越來越大: ['angry', 2], 小聲但很急: ['whisper', 2], 一臉不耐煩: ['complain', 2], 裝沒事: ['neutral', 1], 笑得很客氣但很堅持: ['polite', 2], 快哭出來: ['plead', 3], 眼眶紅紅的: ['plead', 2], 理直氣壯: ['smug', 2] };
const events = new Map(); // 開場白、問用途的回答 → 講這句的客人
for (const e of EVENTS) for (const t of [openingLineFor(e), askReplyFor(e)]) if (t) { if (!events.has(t)) events.set(t, []); events.get(t).push(e); }

const TEXT = [
  [/^（(小聲|壓低)/, 'whisper', 1], [/搶劫|不要動！|救命|嚇死|夭壽/, 'scared', 3], [/110|報警|警衛！|叫你們(主管|經理)/, 'angry', 2], [/哎唷|好痛|痛欸|我的頭/, 'scared', 2],
  [/對不起|拜託|不好意思|怎麼辦/, 'plead', 1], [/謝|辛苦|麻煩|請/, 'polite', 1], [/^（.*(笑|哼)|哈哈|恭喜|太好了/, 'cheerful', 2], [/丟|什麼意思|幹嘛/, 'complain', 2], [/！/, 'neutral', 3], [/等|慢|快一點|還沒/, 'complain', 1],
].map(([re, ...x]) => [re, x]);
const GROUP = { coworker_nag: ['smug', 1], coworker_hit: ['scared', 2], coworker_done: ['smug', 1], boss_patrol: ['complain', 1], boss_hit: ['scared', 2], boss_summoned: ['plead', 2], guard_misc: ['neutral', 1], guard_protect: ['angry', 1], guard_gate: ['neutral', 2],
  cust_angry: ['angry', 2], cust_urgent: ['plead', 2], cust_polite: ['polite', 1], cust_sad: ['plead', 2], cust_calm: ['neutral', 1], cust_hit: ['scared', 2], cust_stamped: ['angry', 1], cust_flat: ['scared', 1], cust_thanks: ['polite', 1], cust_leave_angry: ['furious', 2] };

const swear = new Map();
for (const [who, a] of Object.entries(SWEARS)) for (const l of a) swear.set(spoken(l), { who, level: l[1], show: plain(l[2]), mute: [...(l[3] ?? l[2]).matchAll(/\[(.*?)\]/g)].map((m) => m[1]) });
const STAFF = new Set(['announcer', 'coworker', 'boss', 'guard', 'police', 'self', 'scammer']);
const most = (a) => [...a.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].sort((x, y) => y[1] - x[1])[0]?.[0];

// 聲音 → 角色：員工和阿嬤固定；大哥和阿姨看男女聲換；看不出人設的是一般客人
const who = (voice, p) => (!/^[mf](_mad)?$/.test(voice) ? voice : p === 'uncle' && voice[0] === 'f' ? 'auntie' : p === 'auntie' && voice[0] === 'm' ? 'uncle' : p === 'scam' ? 'victim' : p ?? 'guest');
// 追捕的台詞：演法直接用 chase-lines.js 寫的，情緒看是哪一組
const CHASE_EMO = { stop: ['angry', 3], enter3: ['angry', 3], grab: ['scared', 2], climb: ['neutral', 3], warn: ['angry', 3], shoot: ['scared', 3], hurt: ['angry', 2], down: ['scared', 3], up: ['furious', 1], backup: ['neutral', 3], aside: ['angry', 3], lost: ['complain', 2], search: ['neutral', 2],
  askPeipei: ['polite', 2], found: ['angry', 2], giveup: ['complain', 1], again: ['complain', 2], back: ['neutral', 1], pin: ['angry', 3], cuff: ['neutral', 2], polite: ['polite', 1], walk: ['neutral', 1], room: ['complain', 1], sell: ['smug', 1], cover: ['scared', 1], boss: ['scared', 3], bye: ['polite', 1],
  victim: ['furious', 2], nosy: ['smug', 2], crowd_walk: ['smug', 2], scream: ['scared', 3] };
const chase = new Map();
for (const [id, part] of Object.entries(CHASE_LINES)) for (const [g, rows] of Object.entries(Array.isArray(part) ? { [id]: part } : part)) for (const [text, how] of rows) { const [emotion, intensity] = CHASE_EMO[`${id}_${g}`] ?? CHASE_EMO[g]; chase.set(text, { emotion, intensity, how }); }
// 保釋過場：同一種寫法
const BAIL_EMO = { ask: ['neutral', 1], noted: ['complain', 1], out: ['neutral', 1], again: ['complain', 1], againWalk: ['neutral', 1], ask0: ['complain', 1], ask1: ['complain', 1], wave: ['neutral', 3], water: ['complain', 1], sorry: ['polite', 3], nag: ['complain', 2], bandage: ['angry', 1], back: ['smug', 2] };
for (const part of Object.values(BAIL_LINES)) for (const [g, rows] of Object.entries(part)) for (const [text, how] of rows) { const [emotion, intensity] = BAIL_EMO[g]; chase.set(text, { emotion, intensity, how }); }
function direct(voice, text) {
  if (chase.has(text) && !NOTES.lines[text]) { const c = chase.get(text); return { persona: who(voice), ...c, how: voice === 'police' && c.intensity === 3 && c.emotion !== 'neutral' ? `現場失控，這句要真的吼出來，又急又硬，不要平穩；${c.how}` : c.how, basis: 'reviewed' }; }
  const g = guess(voice, text), note = NOTES.lines[text];
  if (!note) return g;
  const persona = who(voice, note.persona ?? g.persona), { emotion, intensity, how } = note[persona] ?? note;
  return { persona, emotion, intensity, how, basis: 'reviewed' };
}
function guess(voice, text) {
  const s = swear.get(text);
  if (s && voice.endsWith('_mad')) return { persona: s.who, emotion: ['complain', 'angry', 'furious'][s.level - 1], intensity: s.level, basis: 'swears' };
  const hits = table.get(text) ?? [], evs = (events.get(text) ?? []).filter((e) => (e.arch === 'grandma') === (voice === 'grandma')), arch = hits.find((h) => h.arch)?.arch ?? most(evs.map((e) => e.arch)), persona = STAFF.has(voice) ? undefined : voice === 'grandma' ? 'grandma' : arch;
  for (const h of hits) for (const [re, f] of PATHS) { const m = h.path.match(re); if (m) { const [emotion, intensity] = f(m, h.path); return { persona, emotion, intensity, basis: 'table' }; } }
  const emo = most(evs.map((e) => e.emo)); // 同一句由好幾種情緒的客人講時，過半才算數
  if (evs.length && evs.filter((e) => e.emo === emo).length > evs.length / 2) { const [emotion, intensity] = EMO[emo]; return { persona, emotion, intensity, basis: 'mood' }; }
  if (voice !== 'announcer') for (const [re, [emotion, intensity]] of TEXT) if (re.test(text)) return { persona, emotion, intensity, basis: 'text' };
  const [emotion, intensity] = { coworker: ['smug', 1], boss: ['complain', 1] }[voice] ?? ['neutral', 1];
  return { persona, emotion, intensity, basis: 'default' };
}
function entry(key, voice, text, d, extra) {
  const cues = [...text.matchAll(/（([^）]*)）/g)].map((m) => m[1]).filter((c) => c !== '叮咚'), bell = /（叮咚）$/.test(text), s = swear.get(text);
  const how = d.how ?? [d.persona === 'office' && d.basis === 'swears' ? ['客氣到有點刺', '停頓變多，每個字都講得很清楚', '不提高音量，用唸公文的口氣把髒話講完'][d.intensity - 1] : HOW[d.emotion][d.intensity - 1], ...cues.map((c) => `（${c}）`), bell ? '最後一個字拖長、不要收，後面會被叫號聲蓋掉' : ''].filter(Boolean).join('；');
  // say 是要送進語音模型的字：舞台指示已經拿掉。空字串＝整句都是動作，不用錄
  return { key, voice, persona: who(voice, d.persona), subtitle: s?.show ?? text, say: text.replace(/（[^）]*）/g, '').trim(), emotion: d.emotion, intensity: d.intensity, how, ...(s?.mute.length && { mute: s.mute }), ...(bell && { bell: true }), basis: d.basis, recorded: !!MANIFEST[key], ...extra };
}

const clips = [];
for (const [g, spec] of Object.entries(LINES.lines)) spec.items.forEach((text, i) => { for (const v of spec.who === 'mf' ? ['m', 'f'] : [spec.who]) clips.push(entry(`${g}_${i}${spec.who === 'mf' ? `_${v}` : ''}`, v, text, { emotion: GROUP[g]?.[0] ?? 'neutral', intensity: GROUP[g]?.[1] ?? 1, basis: GROUP[g] ? 'table' : 'default', ...(NOTES.lines[text] && direct(v, text)) })); });
const a = LINES.announce;
for (const [pre, w] of [['call', a.window], ['call2', 2]]) for (let n = a.from; n <= a.to; n++) clips.push(entry(`${pre}_${n}`, a.who, a.template.replace('{n}', n).replace('{w}', w), direct(a.who, a.template.replace('{w}', w))));
for (const it of SPOKEN) for (const v of it.voices) clips.push(entry(textKey(v, it.text), v, it.text, direct(v, it.text), { src: it.src }));

const bad = clips.filter((c) => !personas[c.persona]), unused = Object.keys(NOTES.lines).filter((t) => !t.includes('{n}') && !clips.some((c) => c.subtitle === t));
if (bad.length || unused.length) throw new Error(`沒有角色描述 ${bad.map((c) => c.persona)}；指示對不到台詞 ${unused}`);
const audition = NOTES.audition.map((a) => { const c = clips.find((x) => x.voice === a.voice && x.subtitle === a.text); if (!c) throw new Error('試錄句對不到台詞：' + a.text); return { key: c.key, test: a.test, voice: c.voice, persona: c.persona, persona_text: personas[c.persona], subtitle: c.subtitle, say: c.say, emotion: c.emotion, intensity: c.intensity, how: a.how, listen: a.listen }; });
fs.writeFileSync(new URL('./voice-audition.json', import.meta.url), JSON.stringify({ about: '選語音模型時試錄的 12 句。persona_text 加 how 一起給模型，say 是要唸的字，listen 是聽的時候比什麼。', clips: audition }, null, 1) + '\n');
const miss = Object.keys(MANIFEST).filter((k) => !clips.some((c) => c.key === k));
fs.writeFileSync(new URL('./voice-direction.json', import.meta.url), `{"about":${JSON.stringify('每個音檔的配音指示，由 tools/voice-direction.mjs 產生，不要手改。存成 public/voices/<key>.mp3；key 由聲音和台詞算出來，不能改名。say 是要唸的字，subtitle 是畫面字幕，mute 是消音時要蓋的詞（錄完把起訖秒數寫進 manifest 的 cut）。persona 對到 personas 的角色描述，how 是這一句的表演指示，兩段一起給模型。mute 裡的詞前後要留一點空隙，消音才切得乾淨。basis 是 reviewed 的都逐句寫過；出現別的值表示有新台詞還沒寫，補進 tools/voice-notes.json。')},\n"personas":${JSON.stringify(personas)},\n"clips":[\n${clips.map((c) => JSON.stringify(c)).join(',\n')}\n]}\n`);
const count = (f) => JSON.stringify(clips.reduce((m, c) => { const k = f(c); m[k] = (m[k] ?? 0) + 1; return m; }, {}));
console.log(`${clips.length} 個音檔，已錄 ${clips.filter((c) => c.recorded).length}，新罵人台詞 ${clips.filter((c) => c.basis === 'swears').length}\n依據 ${count((c) => c.basis)}\n情緒 ${count((c) => c.emotion)}\n撞名 ${clips.length - new Set(clips.map((c) => c.key)).size}，清單外的既有音檔 ${miss.length} ${miss.slice(0, 5)}`);
