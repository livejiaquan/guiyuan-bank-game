// 珮珮姐的句子分三類：嫌（嫌你、酸你、出賣你）、關（關心、幫你）、中（她自己的事、聊天、平常講話）。
// 沒列在下面兩張表的都算「中」。改了她的台詞，這裡跟著改。
// node tools/peipei-tone.mjs [--list]：盤點規則表裡三類各幾句（使用者要求關心加中性六成以上）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELP } from '../src/game/peipei-help.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const R = (on, when, say, extra = {}) => ({ on, when, say: [say].flat(), ...extra });
// 規則表不 export，直接從原始檔讀那一段
const src = fs.readFileSync(path.join(ROOT, 'src/game/peipei.js'), 'utf8'), body = src.slice(src.indexOf('const RULES = [') + 14, src.indexOf('export const RULE_COUNT'));
export const RULES = new Function('R', 'ge', `return ${body.trim().replace(/;$/, '')}`)(R, (k) => (n) => n >= k);
const LINES = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/lines.json'), 'utf8')).lines;

const CHIDE = new Set([
  '……你剛剛是丟客人嗎？', '你再丟，等一下 0800 就打來了。', '欸你夠了喔，我這邊客人都在看。', '被客訴銀行就先輸一半，你自己寫報告。', '我記住了喔。', '你等一下就不要求我幫你。', '襄理～3 號又在丟我啦！',
  '你用廣播講這個？全分行都聽到了啦。', '這個有錄音餒，你知道吧。', '襄理在後面，你還廣播。', '你廣播我團購？！', '誰准你講的！', '好，你很會講。等一下襄理問，你自己去講。',
  '欸！你對人家這樣？人家是老客人餒！', '你今天是怎樣？那個我從小姐辦到現在的客人。', '又一張？你今天報告要寫到幾點。', '客訴單我看襄理抽屜放不下了。', '誰按的警鈴？！……你喔？', '他剛剛唸你什麼？', '我就說你皮要繃緊一點。',
  '肚子叫那麼大聲，客人都聽到了。', '事情沒做完吃什麼飯？我們以前都是三點半以後才吃。', '現在才要吃喔？便當都放到變晚餐了。', '3 號人又不見了喔？', '欸 3 號！客人在等！', '他喔？在後面吃便當啦。',
  '蛤？又來？……好啦這邊啦。', '這個也要我？……先生你等我一下。', '欸我手上還有一個餒！……你先排後面。', '這個 3 號就可以辦，回去回去。', '我這邊不收喔，3 號自己處理。', '你今天推幾個過來了？林襄理～3 號都在推客人啦！',
  '先生，這個 3 號比較快喔，你去 3 號。', '這個業務 3 號比較熟，麻煩你到隔壁。', '幹嘛？', '你一直戳我幹嘛啦！', '有事講，不要戳。', '不要跟我講話。', '……（裝沒聽到）', '我在處理很重要的事，等一下。',
  '欸，你那個客人好像在生氣欸，加油喔。', '你抗壓性要再加強欸，我們以前都一個人顧五個窗口。', '這個我不熟欸，你比較會。', '你動作可以快一點嗎？我看了都累。', '三點半前你要把帳弄好喔，我今天要準時走。', '新人就是要多磨練啦，加油。', '你幹嘛啦！好啦我來弄。',
  '不要過來我這邊喔，我什麼都沒做！', '欸欸欸，你不要進來喔！', '帳差一百喔？哎呀我要趕去拿團購的面膜，先走囉～', '帳差一塊喔，你慢慢找，我先下班囉～',
]);
const CARE = new Set([
  '（小聲）襄理在看啦！', '（小聲）丟得好，那個我上次也想丟。', '欸！很痛餒！……算了，看在珍奶的份上。', '不要理他啦，有些客人讓他自然流失就可以了。', '不要理他，他自己一問三不知，機器嗶嗶他眼睛都不看就刷下去。', '不錯嘛，第一個沒被罵。',
  '又沒吃喔？保全大哥訂的便當還在後面茶水間啦，牌子擺一下自己去微波。', '去吃啦，牌子擺著，我幫你看一下。', '去去去，十分鐘喔，我幫你看著。', '（小聲）襄理還在外面你就擺牌子，膽子很大餒。', '蘇打餅喔？我抽屜有蝦餅，等一下分你。', '（小聲）吞下去！襄理出來了！',
  '吃完啦？十分鐘硬塞，胃藥我抽屜有。', '嘴巴擦一下，有飯粒。', '他去補傳票，馬上回來喔。', '不好意思喔，他去後面拿個章，一下下。', '（小聲）欸，襄理出來了。', '（小聲）來了來了，坐好。', '襄理，他去補傳票啦，我叫他去的。',
  '來來來，這邊，我幫妳用。', '沒關係沒關係，這邊坐，我慢慢幫你看。', '好啦，我這邊先幫你收。這邊請。', '來，這邊我幫你看。', '先生這邊我幫你看，來。', '好了好了，這邊，我幫你處理。', '怎麼了？客人又怎樣？', '要我幫你看什麼？', '謝啦，等一下蝦餅分你。',
  '欸謝啦，剛剛那個是我客人齁？我記著。', '不好意思，肚子痛。剛剛那個你幫我收了喔？謝啦。', '欸，聽說今天總行有神秘客，會偷拍流程，你自己小心。', '帳先對一對啦，差一塊你就不用下班了。差額能被九整除就是你打錯位。', '今天 10 號喔，等一下繳費的會很多，你皮繃緊一點。',
  '欸！好啦好啦，我幫你！', '痛欸！好，我幫你一下下就好。', '你先跑啦！單子我幫你看！',
  // 這一版加的
  '手滑齁？我幫你跟他說是手滑。', '來，深呼吸。丟完這張就好了喔。', '你今天是不是沒睡好？等一下你去後面，我幫你顧十分鐘。', '客訴單我幫你寫，我範本有十七種。', '沒關係啦，我當年一天七張，現在還不是坐在這。', '他唸你的，聽前三個字就好，後面都一樣。', '你今天手很順餒，我都不用加班了。',
  '肚子在叫喔？便當在後面，去啦，我幫你看著。', '我抽屜有蘇打餅，先墊一下，不要硬撐。', '去吃啦，排骨那個是你的，我有寫名字。這邊我看著。', '便當蓋子開一個角，才不會又冷掉。', '吃啦，我幫你擋著，屑屑擦掉就好。', '有吃飽嗎？沒飽我這邊還有一包蝦餅。', '怎麼了，哪裡卡住？', '好好好，我看我看，你螢幕轉過來。',
  '我客人送的茶葉，等一下泡給你喝。', '你喝水了沒？', '這個面膜買十送二，多的兩片給你。',
  ...HELP.queue, ...HELP.shoo.map((x) => x[0]), ...Object.values(HELP.step), ...HELP.shrimp, ...HELP.water, ...HELP.tip, ...HELP.boss.map((x) => x[0]), ...HELP.ace,
]);
export const ALL = [...new Set([...RULES.filter((r) => r.to !== 'ref').flatMap((r) => r.say).filter(Boolean), ...['coworker_nag', 'coworker_hit', 'coworker_done'].flatMap((g) => LINES[g].items), ...HELP.queue, ...HELP.shoo.map((x) => x[0]), ...Object.values(HELP.step), ...HELP.shrimp, ...HELP.water, ...HELP.tip, ...HELP.boss.map((x) => x[0]), ...HELP.ace, ...HELP.aceDone])];
export const toneOf = (t) => (CHIDE.has(t) ? '嫌' : CARE.has(t) ? '關' : '中');

if (import.meta.url === `file://${process.argv[1]}`) {
  const by = { 嫌: [], 中: [], 關: [] }; for (const t of ALL) by[toneOf(t)].push(t);
  for (const k in by) console.log(`${k}：${by[k].length} 句（${(by[k].length / ALL.length * 100).toFixed(0)}%）`);
  const fresh = (r) => r.w || (r.on === 'served' && r.when.n === 6), OLD = new Set([...RULES.filter((r) => r.to !== 'ref' && !fresh(r)).flatMap((r) => r.say), ...['coworker_nag', 'coworker_hit', 'coworker_done'].flatMap((g) => LINES[g].items)]);
  const old = ALL.filter((t) => OLD.has(t)), n = (k) => old.filter((t) => toneOf(t) === k).length; console.log(`改版前：共 ${old.length} 句，嫌 ${n('嫌')}、中 ${n('中')}、關 ${n('關')}`);
  const lost = [...CHIDE, ...CARE].filter((t) => !src.includes(t) && !ALL.includes(t)); console.log(`表裡有、規則表沒有的（別的檔講的）：${lost.length} 句`); if (process.argv.includes('--list')) { for (const k in by) console.log(`\n${k}\n  ${by[k].join('\n  ')}`); console.log('\n別處\n  ' + lost.join('\n  ')); }
}
