// 該不該辦：客人講的話、事件庫寫的正確做法、遊戲怎麼判，三個要一致。不開瀏覽器。
// node tools/verdict-test.mjs [--list 印出整張對照表]
// 底線：借帳戶、警示帳戶、沒帶證件、繼承缺件、正在被騙的，蓋核准一定有後果、蓋退件一定算對。
import fs from 'node:fs';
import { openingLineFor, amountOf, bizOf } from '../src/game/events.js';
import { verdictOf, VERDICTS } from '../src/game/verdict.js';
import { dressAll } from '../src/game/casebook.js';
import { warmUp } from '../src/game/daily-people.js';
const raw = JSON.parse(fs.readFileSync(new URL('../public/data/events.json', import.meta.url), 'utf8')).events, shift = fs.readFileSync(new URL('../src/game/shift.js', import.meta.url), 'utf8');
let bad = 0; const check = (name, list, show = (x) => x) => { if (list.length) bad++; console.log(`${list.length ? '✗' : '✓'} ${name}${list.length ? `　${list.length} 筆：${list.slice(0, 4).map(show).join('；')}` : ''}`); };

// 事件庫寫明不能當場照辦的題目（正確做法是婉拒、請他找別的單位、請他補了再來）→ 遊戲裡的判定
const LIB = {
  scam: /^C0(0[1-9]|1[0-5])$/, lend: /^C04[68]$/, frozen: /^C0(50|59)$/, noid: /^C0(32|45)$/, docs: /^C(09[1-9]|10[0-5])$/,
};
const ev = dressAll(warmUp(raw)).map((e) => ({ e, say: openingLineFor(e), v: verdictOf(e), lib: Object.keys(LIB).find((k) => LIB[k].test(e.core)) })), id = (x) => `${x.e.id} ${x.e.title}「${x.say.slice(0, 22)}」判 ${x.v?.id ?? '照辦'}`;
check('事件庫寫「不辦」的，遊戲也判不辦', ev.filter((x) => x.lib && !x.v && x.e.arch !== 'grandma'), id); // 阿嬤講的是刷本子，單子也是刷本子（casebook.js）
// 不管題目是什麼，嘴巴講了這種話就要判不辦。規則故意自己寫一份，那邊漏了才抓得到
const TALK = [[/朋友.*借|借他|一個月給我五千/, 'lend'], [/警示|卡寄給/, 'frozen'], [/不用帶證件/, 'noid'], [/兄弟姊妹簽名|訃聞/, 'docs'], [/未婚夫|獲利稅金|飆股|還我朋友|改裝潢|不能跟銀行行員講/, 'scam']];
for (const [re, want] of TALK) check(`講到「${re.source.split('|')[0]}」就判 ${want}`, ev.filter((x) => re.test(x.say) && x.v?.id !== want), id);
check('關懷提問的全部判不能匯', ev.filter((x) => x.e.cat === '關懷提問與阻詐' && x.v?.id !== 'scam'), id);
check('每一種不辦都有：退件的紀錄、照辦的紀錄、之後的後果', Object.entries(VERDICTS).filter(([, v]) => !v.log || !v.bad || !v.late?.[1]), (x) => x[0]);
check('退件不會記成「單子沒問題」、照辦不會沒事（shift.js 的接法還在）', [[/if \(svc\.verdict\) return this\.#decline\(svc\);\s+if \(svc\.flaw\)/, '退件'], [/verdict\?\.id === 'scam'\) return this\.#paidScam\(svc\)/, '詐騙那筆蓋核准'], [/else if \(svc\.verdict\) this\.#badOk\(svc\)/, '照辦的後果'], [/#decline\(svc\) \{[\s\S]*?this\.#sentBack\(svc\)/, '退件算辦完一位']].filter(([re]) => !re.test(shift)), (x) => x[1]);
check('掛失、開戶、繼承、存摺不標金額', ev.filter((x) => /開戶|解鎖|變更|繼承|存摺|帳戶/.test(bizOf(x.e)) && amountOf(x.e)), (x) => `${x.e.id} ${amountOf(x.e)}`);
if (process.argv.includes('--list')) { const seen = new Map(); for (const x of ev) { const k = x.e.core; seen.set(k, seen.get(k) ?? { t: x.e.title, how: x.e.choices.professional.text, v: new Set() }); seen.get(k).v.add(x.v?.id ?? '照辦'); } console.log('\n| 題目 | 事件庫的正確做法 | 遊戲判 |\n|---|---|---|'); for (const [k, x] of seen) if (Object.values(LIB).some((re) => re.test(k)) || [...x.v].some((q) => q !== '照辦')) console.log(`| ${k} ${x.t} | ${x.how} | ${[...x.v].join('、')} |`); }
console.log(bad ? `${bad} 項沒過` : `${ev.length} 筆全部對得上`); process.exitCode = bad ? 1 : 0;
