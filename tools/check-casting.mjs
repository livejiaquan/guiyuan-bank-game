// 客人講的話跟人對不對得上：事件庫每一筆、每一種可能上場的人，開場白、問用途的回答、被廣播的那句全部跑過。
// node tools/check-casting.mjs [別的 events.js]     有錯配就列出來，結束碼 1
// 這裡的規則故意不跟 events.js 的 ONLY 共用，那邊漏寫才抓得到。加了會透露年紀、性別、身分的台詞，這裡要補一條。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { castings } from './castings.mjs';

const { openingLineFor, askReplyFor, roastLineFor, accountInfoFor } = await import(process.argv[2] ? pathToFileURL(path.resolve(process.argv[2])) : new URL('../src/game/events.js', import.meta.url));
const { dressAll } = await import('../src/game/casebook.js'), { warmUp } = await import('../src/game/daily-people.js'); // 遊戲載入時也是這樣配好才上場
const events = dressAll(warmUp(JSON.parse(fs.readFileSync(new URL('../public/data/events.json', import.meta.url), 'utf8')).events));

// castings.mjs 是照 crowd.js 抄的，兩邊不一樣這支就白跑了
const src = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8'), crowd = src('../src/game/crowd.js'), mine = src('./castings.mjs');
for (const s of ['/阿嬤|阿姨|老闆娘|媽媽|會計姐|護理師/', '/大叔|阿伯|大哥|大戶|老闆|業務/', "['硬幣換鈔與現金', '存提匯款與票據', '奧客台詞與排隊', '證件印章與密碼']", "['student', 'uncle', 'office']", '/眼眶|快哭/']) if (!crowd.includes(s) || !mine.includes(s)) throw new Error(`castings.mjs 跟 crowd.js 對不上：${s}`);

const has = (re) => (c) => re.test(c.e.who), not = (re) => (c) => !re.test(c.e.who), YOUNG = /學生|新鮮人|年輕人/;
const RULES = [
  ['阿嬤的話', /阿嬤|阿祖|孫子|孫女/, (c) => c.voice === 'grandma'],
  ['阿公的話', /阿公/, has(/阿伯/)],
  ['老人年金', /老人年金|敬老/, has(/阿嬤|阿伯|退休/)],
  ['女生的話', /娶我|嫁給|未婚夫|我老公|我先生/, (c) => c.voice !== 'm'],
  ['男生的話', /我老婆|我太太|未婚妻|恁爸|林北/, (c) => c.voice === 'm'],
  ['叫人先生', /這位先生/, (c) => c.voice === 'm'],
  ['叫人小姐', /號小姐/, (c) => c.voice !== 'm'],
  ['很久以前的事', /民國[四五六七八]十/, (c) => !YOUNG.test(c.e.who) && !/移工/.test(c.e.who)],
  ['跟經理打高爾夫', /高爾夫/, (c) => !YOUNG.test(c.e.who) && !/移工/.test(c.e.who)],
  ['領薪水', /薪水/, not(/退休|老闆/)],
  ['繳房租', /房租/, not(/大戶/)],
  ['買菜穿拖鞋', /買菜|穿拖鞋/, has(/大戶|拖鞋|阿姨|老闆娘|媽媽|阿嬤/)],
  ['說自己不急', /不急|不趕時間/, (c) => c.e.arch !== 'rusher'],
];
const cast = castings(events), bad = new Map(RULES.map(([n]) => [n, []]));
let lines = 0;
for (const c of cast) for (const t of [openingLineFor(c.e), askReplyFor(c.e, c.voice), roastLineFor(c.e, 101, accountInfoFor(c.e, 101), c.voice)]) {
  if (!t) throw new Error(`${c.e.id} 沒有台詞`);
  lines++;
  for (const [name, re, ok] of RULES) if (re.test(t) && !ok(c)) bad.get(name).push([c, t]);
}
let fail = 0;
for (const [name, list] of bad) {
  const ids = new Set(list.map(([c]) => c.e.id)); fail += ids.size;
  console.log(ids.size ? 'FAIL' : 'PASS', name, `${ids.size} 筆`);
  for (const [c, t] of list.slice(0, 3)) console.log(`     ${c.e.id} ${c.e.who}（${c.voice}）：${t}`);
}
console.log(`${events.length} 筆事件、${cast.length} 種上場組合、${lines} 句，錯配 ${fail} 筆`);
process.exit(fail ? 1 : 0);
