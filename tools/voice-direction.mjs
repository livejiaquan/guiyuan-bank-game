// 配音指示：每個音檔是誰講的、什麼情緒、多強、怎麼唸 → tools/voice-direction.json。換語音模型時照這份重錄。
// node tools/voice-direction.mjs     台詞有改就先跑 extract_lines.mjs 再跑這支
//
// 情緒和對話總管用同一組字（furious angry complain plead smug polite scared whisper cheerful neutral），強度 1～3。
// basis 是情緒怎麼來的：swears＝罵人表寫的、table＝那句在哪張表、mood＝事件庫寫的客人情緒、text＝看字面猜的、default＝看不出來先當平常講話。
// text 和 default 是猜的，重錄前先聽過或看過再用。
import fs from 'node:fs';
import { textKey } from '../src/audio/voice-id.js';
import { SWEARS, spoken, plain } from '../src/talk/swears.js';
import * as T from '../src/game/reaction-tables.js';
import { openingLineFor, askReplyFor } from '../src/game/events.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const LINES = read('src/data/lines.json'), SPOKEN = read('src/data/spoken.json'), MANIFEST = read('public/voices/manifest.json'), EVENTS = read('public/data/events.json').events;

const voices = {
  announcer: '銀行廣播，女聲，標準國語，平穩清楚、公事公辦', coworker: '珮珮姐，2 號櫃檯資深行員，女，懶洋洋、愛酸人，很少真的大聲',
  boss: '林襄理，中年男主管，標準國語，表面客氣、常在碎念，遇到事情就慌', guard: '警衛阿龍，中年男，老實、慢半拍',
  police: '派出所員警，男，沉穩、見怪不怪', m: '一般男客人', f: '一般女客人', grandma: '阿嬤，慢、溫和', young: '年輕男外送員，語速快',
  scammer: '電話那頭的詐騙，男，急、一直催', self: '玩家自己，女行員，累但有禮貌', m_mad: '男客人罵人，跟 m 是同一個人', f_mad: '女客人罵人，跟 f 是同一個人',
};
const personas = {
  uncle: '大哥：直來直往，聲音粗、放得開', auntie: '市場阿姨：嗓門大，句尾拉長，像在跟整個大廳講', student: '學生：網路口氣，快、平，帶一點笑',
  office: '上班族：標準國語，咬字清楚，越氣越有禮貌', rich: '有錢的客人：慢，篤定，不用大聲', delivery: '外送員：趕時間，一句趕一句',
  accountant: '會計：平、慢、精準，沒有情緒起伏', rusher: '一直趕的客人：快，講個不停，沒在聽別人說', grandma: '阿嬤：慢、溫和，不兇', by: '旁邊看熱鬧的人：半驚訝半好笑',
};
const HOW = {
  furious: ['壓著火，一字一字', '大聲，字咬重', '整句用吼的，第一個字就爆出來'], angry: ['不耐煩，尾音往下掉', '提高音量，語速加快', '氣到聲音發抖'],
  complain: ['碎碎唸，不大聲', '抱怨給旁邊的人聽', '拉高聲音抱怨'], plead: ['小聲拜託', '著急，快哭出來', '哽咽'], smug: ['淡淡的，帶一點酸', '得意、挖苦', '很囂張'],
  polite: ['客氣，語氣放軟', '很有禮貌，字字清楚', '非常慎重'], scared: ['愣一下，吸一口氣', '嚇到，聲音往上飄', '尖叫'], whisper: ['壓低聲音，用氣音', '很小聲但很急', '幾乎只剩氣音'],
  cheerful: ['輕鬆，帶笑', '開心，音調上揚', '很興奮'], neutral: ['平常講話', '平常講話，稍微認真', '清楚有力'],
};

// 哪張表 → 哪種情緒。路徑像 HIT.uncle.light.0
const ARCH = Object.keys(personas).join('|');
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
  if (typeof v === 'string') { if (!table.has(v)) table.set(v, []); table.get(v).push({ path, arch: path.match(new RegExp(`\\.(${ARCH})(\\.|$)`))?.[1] }); }
  else if (v && typeof v === 'object') for (const k in v) if (!['log', 'text', 'police', 'via', 'v', 'id'].includes(k) && !(k === 'face' && typeof v[k] === 'string')) walk(v[k], path ? `${path}.${k}` : k);
})({ HIT: T.HIT, HURT: T.HURT, ROAST: T.ROAST, REJECT: T.REJECT, CAUGHT: T.CAUGHT, CATCH: T.CATCH, DM: T.DM, STAFF: T.STAFF, ARRIVAL: T.ARRIVAL, LINES: T.LINES }, '');
const EMO = { 聲音越來越大: ['angry', 2], 小聲但很急: ['whisper', 2], 一臉不耐煩: ['complain', 2], 裝沒事: ['neutral', 1], 笑得很客氣但很堅持: ['polite', 2], 快哭出來: ['plead', 3], 眼眶紅紅的: ['plead', 2], 理直氣壯: ['smug', 2] };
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

function direct(voice, text) {
  const s = swear.get(text);
  if (s && voice.endsWith('_mad')) return { persona: s.who, emotion: ['complain', 'angry', 'furious'][s.level - 1], intensity: s.level, basis: 'swears' };
  const hits = table.get(text) ?? [], evs = events.get(text) ?? [], arch = hits.find((h) => h.arch)?.arch ?? most(evs.map((e) => e.arch)), persona = STAFF.has(voice) ? undefined : voice === 'grandma' ? 'grandma' : arch;
  for (const h of hits) for (const [re, f] of PATHS) { const m = h.path.match(re); if (m) { const [emotion, intensity] = f(m, h.path); return { persona, emotion, intensity, basis: 'table' }; } }
  const emo = most(evs.map((e) => e.emo)); // 同一句由好幾種情緒的客人講時，過半才算數
  if (evs.length && evs.filter((e) => e.emo === emo).length > evs.length / 2) { const [emotion, intensity] = EMO[emo]; return { persona, emotion, intensity, basis: 'mood' }; }
  if (voice !== 'announcer') for (const [re, [emotion, intensity]] of TEXT) if (re.test(text)) return { persona, emotion, intensity, basis: 'text' };
  const [emotion, intensity] = { coworker: ['smug', 1], boss: ['complain', 1] }[voice] ?? ['neutral', 1];
  return { persona, emotion, intensity, basis: 'default' };
}
function entry(key, voice, text, d, extra) {
  const cues = [...text.matchAll(/（([^）]*)）/g)].map((m) => m[1]).filter((c) => c !== '叮咚'), bell = /（叮咚）$/.test(text), s = swear.get(text);
  const how = [d.persona && voice !== 'grandma' ? personas[d.persona].split('：')[1] : '', d.persona === 'office' && d.basis === 'swears' ? ['客氣到有點刺', '停頓變多，每個字都講得很清楚', '不提高音量，用唸公文的口氣把髒話講完'][d.intensity - 1] : HOW[d.emotion][d.intensity - 1], ...cues.map((c) => `（${c}）`), bell ? '最後一個字拖長、不要收，後面會被叫號聲蓋掉' : ''].filter(Boolean).join('；');
  // say 是要送進語音模型的字：舞台指示已經拿掉。空字串＝整句都是動作，不用錄
  return { key, voice, persona: d.persona, subtitle: s?.show ?? text, say: text.replace(/（[^）]*）/g, '').trim(), emotion: d.emotion, intensity: d.intensity, how, ...(s?.mute.length && { mute: s.mute }), ...(bell && { bell: true }), basis: d.basis, recorded: !!MANIFEST[key], ...extra };
}

const clips = [];
for (const [g, spec] of Object.entries(LINES.lines)) spec.items.forEach((text, i) => { for (const v of spec.who === 'mf' ? ['m', 'f'] : [spec.who]) clips.push(entry(`${g}_${i}${spec.who === 'mf' ? `_${v}` : ''}`, v, text, { emotion: GROUP[g]?.[0] ?? 'neutral', intensity: GROUP[g]?.[1] ?? 1, basis: GROUP[g] ? 'table' : 'default' })); });
const a = LINES.announce;
for (const [pre, w] of [['call', a.window], ['call2', 2]]) for (let n = a.from; n <= a.to; n++) clips.push(entry(`${pre}_${n}`, a.who, a.template.replace('{n}', n).replace('{w}', w), { emotion: 'neutral', intensity: 1, basis: 'table' }));
for (const it of SPOKEN) for (const v of it.voices) clips.push(entry(textKey(v, it.text), v, it.text, direct(v, it.text), { src: it.src }));

const miss = Object.keys(MANIFEST).filter((k) => !clips.some((c) => c.key === k));
fs.writeFileSync(new URL('./voice-direction.json', import.meta.url), `{"about":${JSON.stringify('每個音檔的配音指示，由 tools/voice-direction.mjs 產生，不要手改。存成 public/voices/<key>.mp3；key 由聲音和台詞算出來，不能改名。say 是要唸的字，subtitle 是畫面字幕，mute 是消音時要蓋的詞（錄完把起訖秒數寫進 manifest 的 cut）。basis 是 text 或 default 的情緒是猜的。')},\n"voices":${JSON.stringify(voices)},\n"personas":${JSON.stringify(personas)},\n"clips":[\n${clips.map((c) => JSON.stringify(c)).join(',\n')}\n]}\n`);
const count = (f) => JSON.stringify(clips.reduce((m, c) => { const k = f(c); m[k] = (m[k] ?? 0) + 1; return m; }, {}));
console.log(`${clips.length} 個音檔，已錄 ${clips.filter((c) => c.recorded).length}，新罵人台詞 ${clips.filter((c) => c.basis === 'swears').length}\n依據 ${count((c) => c.basis)}\n情緒 ${count((c) => c.emotion)}\n撞名 ${clips.length - new Set(clips.map((c) => c.key)).size}，清單外的既有音檔 ${miss.length} ${miss.slice(0, 5)}`);
