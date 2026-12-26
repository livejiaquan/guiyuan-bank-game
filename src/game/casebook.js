// 案件簿：一位客人一份資料。他講的話決定單子、金額、餘額、步驟、你問他的時候怎麼答、是什麼脾氣。
// 事件庫的人物、脾氣、金額原本是隨機配的（說刷本子、單子卻是外匯 12 萬），載入時在這裡重新配成同一件事；檔案本身不動。
// 做法參考 Papers, Please：同一個人的每一份文件講的是同一件事，對不起來的時候就是真的有問題。
// 金額的規則：領錢、匯款的，戶頭裡一定比單子多；開戶、掛失、刷本子的不寫金額；餘額只剩幾百塊的只來吵手續費。
// TODO(待真櫃員校對)：各業務的名稱和步驟順序是遊戲化簡化版。
import { FORM, oldDate } from './faults.js';
import { TODAY } from './today.js';
import { typo, stranger } from './identity.js';
export { regular, seedOf, roleSeed } from './identity.js';
import { openingLineFor, askReplyFor } from './events.js';

const LOUD = '聲音越來越大', SURE = '理直氣壯', BORED = '一臉不耐煩', RUSH = '小聲但很急', FIRM = '笑得很客氣但很堅持', COOL = '裝沒事', TEAR = '眼眶紅紅的', CRY = '快哭出來';
const HOT = [LOUD, SURE, BORED];
export const isHot = (emo) => HOT.includes(emo);

const WHY = '問那麼多幹嘛？錢是我的又不是你的，金管會規定？金管會幾號你叫他跟我講！', BILLS = '繳卡費跟房租啦，確認完了沒？手腳快一點好不好！', HOME = '買東西給家裡用的啦，沒問題就快點幫我蓋章！';
const RENO = '唉唷就跟你說買裝潢材料了嘛，群組助理叫我絕對不能講投資兩個字……啊不是啦！', LOVE = '對方是聯合國駐軍工程師啦，他說匯完這筆就會飛來台灣娶我了！';

// key 同一班只會來一次　type 同一類的不連著來、一班有上限　money 單子上的金額（沒寫＝用事件的；'' ＝不寫）
// moods 講這句話的人可能的脾氣（事件配的不在裡面就換掉）　soft 需要保護的人講同一句的脾氣　calm 他自己說了不急：不會等一下又來催
// roast 用廣播講他的時候唸哪一句（events.js 的 ROASTS）　broke 餘額只剩幾百塊
const CASES = [
  // 奧客
  [/趕高鐵/, { key: 'train', biz: '繳費', money: ['3,480', '2,160', '5,200'], steps: 'ask computer stamp', ask: BILLS, moods: [SURE, BORED], roast: 0 }],
  [/三點半鐵門/, { key: 'close', biz: '提款', money: ['20,000', '35,000'], steps: 'id count stamp give', moods: HOT, roast: 1 }],
  [/抽號碼牌等超久/, { key: 'slow', biz: '匯款', money: ['8,500', '12,600'], steps: 'ask computer stamp', ask: HOME, moods: HOT, roast: 0 }],
  [/不用帶證件/, { key: 'noid', type: 'id', biz: '提款', money: ['15,000', '30,000'], steps: 'computer stamp', moods: [LOUD, SURE], soft: [FIRM], roast: 2 }],
  [/三十塊手續費/, { key: 'fee30', type: 'fee', biz: '手續費', money: '', steps: 'id computer stamp', moods: HOT, broke: true }],
  [/高爾夫/, { key: 'fee15', type: 'fee', biz: '跨行匯款', money: '', steps: 'id computer stamp', moods: [SURE, BORED], broke: true }],
  [/美金匯率/, { key: 'rate', biz: '換美金', money: ['30,000', '60,000'], steps: 'id computer count give', moods: HOT }],
  [/豬公零錢/, { key: 'pig', type: 'coin', biz: '硬幣存款', money: ['8,640', '5,370'], steps: 'count drawer give', moods: [FIRM, COOL] }],
  [/全新百元鈔/, { key: 'fresh', type: 'coin', biz: '換新鈔', money: ['3 萬', '5 萬', '8 萬', '12 萬', '30 萬'], steps: 'count drawer give', moods: [SURE, BORED] }],
  [/多一張一千塊/, { key: 'extra', type: 'coin', biz: '存款', money: ['99,000', '46,000'], steps: 'count stamp give', moods: [LOUD, SURE] }],
  [/為什麼要雙證件/, { key: 'twoid', type: 'id', biz: '變更資料', money: '', steps: 'id stamp computer', moods: HOT, roast: 2 }],
  [/民國八十年/, { key: 'seal', type: 'id', biz: '變更印鑑', money: '', steps: 'id stamp computer', moods: [LOUD, BORED] }],
  [/錯三次/, { key: 'pin', type: 'id', biz: '提款卡解鎖', money: '', steps: 'id computer stamp', moods: [LOUD, SURE] }],
  // 該不該辦看他講的話（verdict.js）
  [/借他收/, { key: 'lend', type: 'acct', biz: '開戶', money: '', steps: 'id computer stamp', moods: [SURE, BORED], soft: [COOL], fresh: true }],
  [/變警示/, { key: 'frozen', type: 'acct', biz: '帳戶查詢', money: '', steps: 'id computer stamp', moods: [LOUD, RUSH, CRY], tag: '!警示帳戶' }],
  [/兄弟姊妹簽名/, { key: 'will', type: 'estate', biz: '繼承', money: '', steps: 'id computer stamp', moods: [TEAR, CRY] }],
  [/除戶謄本/, { key: 'will2', type: 'estate', biz: '繼承', money: '', steps: 'id computer stamp', moods: [LOUD, BORED] }],
  // 好講話的
  [/買菜穿拖鞋/, { key: 'slipper', biz: '存款', steps: 'id count stamp give', moods: [FIRM, COOL], calm: true, rich: true }],
  [/單子我有先寫好/, { key: 'ready', biz: '匯款', money: ['6,300', '9,800', '15,000'], steps: 'id computer stamp', moods: [FIRM, COOL], calm: true }],
  [/先喝口水/, { key: 'water', biz: '存摺', money: '', steps: 'passbook give', moods: [FIRM, COOL], calm: true }],
  [/兩分鐘就好/, { key: 'small', biz: '繳費', money: ['860', '1,240'], steps: 'computer stamp give', moods: [FIRM, COOL, RUSH] }],
  [/輪流去吃飯/, { key: 'lunch', biz: '提款', money: ['2,000', '5,000'], steps: 'id count give', moods: [FIRM, COOL], calm: true }],
  [/皺掉了/, { key: 'crumple', biz: '存款', money: ['3,000', '7,500'], steps: 'id stamp give', moods: [COOL, FIRM, RUSH] }],
  [/老人年金/, { key: 'pension', biz: '存摺', money: '', steps: 'passbook give', moods: [COOL, FIRM], calm: true }],
  [/阿嬤不急/, { key: 'eaten', biz: '提款', money: ['3,000', '2,000'], steps: 'id count give', moods: [COOL, FIRM], calm: true }],
  // 台詞裡有金額的，只用兩種聲音都錄過的那幾個（gma：阿嬤錄過的）
  // 正在被騙的：講的話是對方教的，破綻是他自己講出來的。不笑他
  [/裝潢啦|買車……/, { key: 'reno', biz: '提款', money: ['3 萬', '5 萬', '12 萬', '49 萬', '50 萬', '55 萬', '160 萬'], gma: ['3 萬'], ask: { f: RENO, m: RENO, grandma: '師傅說要先付啊。……師傅是群組裡認識的，還沒看過人。' }, moods: [BORED, COOL, RUSH, TEAR] }],
  [/還我朋友/, { key: 'friend', biz: '匯款', money: ['3 萬', '30 萬', '49 萬', '100 萬'], ask: WHY, moods: [BORED, FIRM, COOL, RUSH] }],
  [/喂老師/, { key: 'teacher', biz: '匯款', money: ['55 萬', '200 萬'], ask: '老師說你會問，叫我說是買房子。……啊，這句他說不能講。', moods: [RUSH, COOL, BORED] }],
  [/定存解掉/, { key: 'fund', biz: '定存解約', money: ['12 萬', '30 萬', '49 萬', '55 萬', '70 萬'], gma: ['200 萬'], ask: '群組裡大家都賺到了，只有我還沒有。你不要擋我啦。', moods: [RUSH, SURE, FIRM] }],
  [/獲利稅金/, { key: 'tax', biz: '匯款', money: ['16 萬', '20 萬', '160 萬'], ask: '他說這次繳完就真的能領了。上次也是這樣說……可是這次他有發誓。', moods: [RUSH, FIRM, TEAR] }],
  [/包裹卡/, { key: 'parcel', biz: '匯款', money: ['12 萬', '16 萬', '100 萬', '160 萬'], ask: '海關自己加我好友的，大頭貼就是一艘船，還會有錯嗎？', moods: [RUSH, CRY, COOL] }],
  [/未婚夫/, { key: 'love', biz: '匯款', money: ['30 萬'], ask: LOVE, moods: [FIRM, RUSH, TEAR] }],
  [/不能跟銀行行員講/, { key: 'hush', biz: '匯款', money: ['5 萬', '16 萬', '30 萬', '49 萬', '55 萬', '160 萬'], gma: ['20 萬', '55 萬'], ask: '檢察官說偵查不公開，叫我不能告訴你。……我是不是告訴你了？', moods: [RUSH, CRY, COOL] }],
];
export const CASE = Object.fromEntries(CASES.map(([, c]) => [c.key, c]));

const pick = (arr, key) => { let h = 2166136261; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619); return arr[(h >>> 0) % arr.length]; };
export const dollars = (t) => { const m = /([\d,.]+)\s*(萬)?/.exec(t ?? ''); return m ? parseFloat(m[1].replace(/,/g, '')) * (m[2] ? 10000 : 1) : 0; };
const h32 = (key) => { let h = 2166136261; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619); return h >>> 0; };
const comma = (n) => Math.round(n).toLocaleString('en-US');

// 他嘴上講到的錢（「標會標到十萬」「基金幫我扣十萬」）：戶頭裡至少要有這麼多
const HAN = '一二三四五六七八九';
export const spoken = (e) => Math.max(e.kind === 'invest' ? 1e5 : 0, ...[e.open, e.mid, e.done].join('　').match(/十萬|[一二三四五六七八九]萬|[一二三四五六七八九]千/g)?.map((t) => (t === '十萬' ? 1e5 : (HAN.indexOf(t[0]) + 1) * (t[1] === '萬' ? 1e4 : 1e3))) ?? [0]);
// 戶頭：領錢、匯款一定夠；零頭看人，同一個人每次看都一樣
function account(c, amount, e) {
  const n = Math.max(dollars(amount), spoken(e)), k = `${e.id}:bal`;
  if (c.fresh) return { balance: '－（還沒有開戶）', tag: '往來等級：新客戶', vip: false, brokeBully: false };
  if (c.broke) { const bal = pick(['NT$ 368', 'NT$ 142', 'NT$ 87', 'NT$ 520'], k); return { balance: `${bal}（含活存息 $1）`, tag: '往來等級：一般戶', vip: false, brokeBully: true, rawBal: bal }; }
  if (c.rich || e.who === '真・大戶') return { balance: `NT$ ${pick(['84,260,000', '128,500,000', '56,900,000'], k)}`, tag: '往來等級：VIP', vip: true, brokeBully: false };
  const room = pick([1.35, 1.8, 2.6, 4.2], k), base = pick(e.arch === 'rich' ? [386450, 742950, 1286400] : [18640, 42950, 61200, 91230, 186450], `${k}2`); // 老闆也會被你勸到「基金幫我扣十萬」
  return { balance: `NT$ ${comma(Math.max(base, n * room + (base % 7919)) + (h32(k) % 9973))}`, tag: c.tag ?? (e.cat === '關懷提問與阻詐' ? `近 30 天大額提匯：${pick([2, 3, 4], `${k}3`)} 次` : e.arch === 'grandma' ? '往來等級：定存戶' : '往來等級：一般戶'), vip: false, brokeBully: false };
}

// 需要保護的人（長輩、移工、帶小孩的……）不會來罵人：原本配到罵人的話就換成好講話的
const KIND = ['辛苦你們了今天人這麼多，單子我有先寫好，你看哪裡要補章跟我說。', '不好意思，我這個不急，你先喝口水，等一下再幫我看就好。', '我的事情很小，兩分鐘就好，不會耽誤後面的人。', '今天人好多喔，你們有輪流去吃飯嗎？我這個簡單，慢慢來。', '我號碼牌捏到都皺掉了，你看得懂嗎？麻煩你了喔。'];
const FATHER = '我爸過世留的錢為什麼要全部兄弟姊妹簽名？我弟十年沒聯絡了你幫我找他啊！';
const caseOf = (open) => CASES.find(([re]) => re.test(open ?? ''))?.[1];

export function dress(e) {
  if (e.cas || e.visitor || e.arch === 'rusher' && !e.cat) return e;
  if (PLAIN.has(e.kind) && e.open) { // 日常的客人自己有台詞：只補戶頭
    const biz = e.biz ?? '', c = { fresh: /開戶/.test(biz), rich: e.who === '真・大戶' };
    return { ...e, cas: e.id, type: c.fresh ? 'acct' : undefined, acct: account(c, e.amount, e) };
  }
  let open = openingLineFor(e), c = caseOf(open);
  if (c?.key === 'will2' && e.protected) { open = FATHER; c = caseOf(open); } // 在掉眼淚的不會講「你們最刁難」
  const moods = () => (e.protected ? c.soft ?? c.moods.filter((m) => !isHot(m)) : c.moods);
  if (c && e.protected && !moods().length) { open = pick(e.arch === 'rusher' ? KIND.slice(2, 3) : KIND, e.id); c = caseOf(open); }
  if (!c) return e;
  const l = moods(), emo = e.kind || l.includes(e.emo) ? e.emo : pick(l, `${e.id}:emo`);
  const sums = (e.arch === 'grandma' && c.gma) || c.money, money = sums === undefined ? e.amount : sums && pick(sums, `${e.id}:amt`);
  if (/\d 萬/.test(open)) open = openingLineFor({ ...e, open: undefined, amount: money });
  return { ...e, open, emo, cas: c.key, type: c.type ?? (e.cat === '關懷提問與阻詐' ? 'care' : undefined), biz: c.biz, amount: money, steps: c.steps ? c.steps.split(' ') : e.steps, ask: c.ask ?? askReplyFor(e), calm: !!c.calm, roast: c.roast, acct: account(c, money, e), ...(c.key === 'love' && { look: { ...e.look, female: true }, ...(/大叔|阿伯|大哥|大戶|老闆(?!娘)|業務/.test(e.who) && { who: '講台語的阿姨', arch: 'auntie' }) }) }; // 講「未婚夫」的不會是開計程車的大哥
}
const PLAIN = new Set(['normal', 'angel', 'invest']);
export const dressAll = (events) => events.map(dress);

// ---------- 單子上寫什麼（畫在 paper.js）----------
const DIGIT = '零壹貳參肆伍陸柒捌玖', UNIT = ['', '拾', '佰', '仟'];
// 28400 → 貳萬捌仟肆佰圓整
export function words(n) {
  if (!n) return '零圓整';
  const four = (v) => { let out = '', gap = false; for (let i = 3; i >= 0; i--) { const d = Math.floor(v / 10 ** i) % 10; if (d) { out += (gap && out ? '零' : '') + DIGIT[d] + UNIT[i]; gap = false; } else gap = true; } return out; };
  const parts = [[1e8, '億'], [1e4, '萬'], [1, '']]; let out = '', rest = Math.round(n), prev = 0;
  for (const [base, u] of parts) { const v = Math.floor(rest / base); rest %= base; if (v) { out += (prev && v < 1000 ? '零' : '') + four(v) + u; prev = 1; } }
  return `${out}圓整`;
}
const swap = (n) => { const s = String(n), i = [...s].findIndex((ch, k) => k + 1 < s.length && ch !== s[k + 1] && (k || s[k + 1] !== '0')); return i < 0 ? n * 10 : +(s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2)); }; // 28400 → 82400

// 這位的單子寫什麼。who 是他的身分資料（identity.js）。flaw 是 faults.js 的 FORM 其中一種：國字（words）、數字（num）、戶名、日期哪一格不對
export function paperOf({ biz, amount, flaw = null, who }) {
  const n = dollars(amount), p = { biz, name: who.name, flaw, date: TODAY.roc, sum: n, words: n ? words(n) : '', num: n ? n.toLocaleString('en-US') : '', wrong: null };
  let x = '';
  if (flaw === 'name') x = p.name = typo(who.name);
  else if (flaw === 'someone') x = p.name = stranger(who).name;
  else if (flaw === 'date') x = p.date = oldDate;
  else if (flaw === 'digits') x = p.num = swap(n).toLocaleString('en-US');
  else if (flaw === 'sum') { p.sum = swap(n); p.words = words(p.sum); x = p.num = p.sum.toLocaleString('en-US'); }
  else if (flaw === 'over') { p.over = words(n * 10); x = p.over; }
  else if (flaw === 'white') { p.white = true; x = p.num = (n + 10 ** String(Math.round(n)).length).toLocaleString('en-US'); }
  // 匯款要寫匯給誰、變更地址要寫改成哪裡。TODO(待真櫃員校對)：真的匯款單還有收款行、帳號、電話，這裡只留看得清楚的一格
  if (flaw !== 'over') p.extra = /匯款|^匯/.test(biz) ? ['收款人', stranger(who).name] : /地址/.test(biz) ? ['新地址', stranger(who).addr.replace('桂圓市', '')] : null;
  if (flaw) p.wrong = FORM.find((f) => f.id === flaw).wrong.replace('{x}', x);
  return p;
}

// 對手戲演完，人還在窗口：他演的那件事已經講完了，單子上不要冒出別的金額和開場白
// 他要辦什麼照那一段戲（SCENE）：說要領三十萬的，單子就是三十萬，要點鈔、要把錢給他。沒寫的就是一般臨櫃業務。
// [業務, 金額, 步驟, 餘額]；end：收場那句紀錄（劇本的 log）對到的話改成別件事
// TODO(待真櫃員校對)：大額提領要不要先約、關懷提問單哪時候填；存兒童帳戶、改通訊地址的步驟。
const TAKE = 'id count stamp give', KEEP = 'id computer stamp';
const SCENE = {
  ama_300k: ['提款', '300,000', TAKE, '1,268,400', { 定期存款: ['定期存款', '300,000', KEEP, '1,268,400'] }], yu_2: ['提款', '300,000', TAKE, '1,268,400'], same_fiance: ['帳戶查詢', '', KEEP, '652,300'],
  hao_2: ['提款', '300', TAKE, '8,412'], mule_4: ['存款', '12,000', TAKE, '3,150'], piggy: ['存款', '637', 'count stamp give', '1,205', { 八百三十七: ['存款', '837', 'count stamp give', '1,205'] }],
  nurse_sleep: ['變更地址', '', KEEP, '86,420'], couple: ['開戶', '', KEEP, ''], dad_book: ['繼承', '', KEEP, '214,500'], first_pay: ['風險問卷', '', KEEP, '31,200'], slippers: ['風險問卷', '', KEEP, '2,105,000'], teacher_notes: ['風險問卷', '', KEEP, '1,846,000'],
};
export function sceneJob(id, log = '') {
  const own = SCENE[id] ?? ['臨櫃業務', '', KEEP, '268,400'], [biz, amount, steps, bal] = Object.entries(own[4] ?? {}).find(([k]) => log.includes(k))?.[1] ?? own;
  return { biz, amount, steps: steps.split(' '), acct: { balance: bal ? `NT$ ${bal}` : '－（還沒有開戶）', tag: bal ? '往來等級：一般戶' : '往來等級：新客戶', vip: false, brokeBully: false } };
}
export const plain = (e) => ({ ...e, scene: true, open: undefined, ask: undefined, roast: undefined, cas: undefined, type: undefined, calm: false, ...sceneJob(e.sceneId) });

// 同一班同一類最多幾位（開戶的已經含第一次開戶的學生）
export const LIMIT = { acct: 2, id: 2, fee: 1, coin: 2, estate: 1, care: 4 };
