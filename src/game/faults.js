// 單子和證件會出的問題。電腦只給資料、不講結論：拿起來看、跟螢幕對一對，自己決定核准或退件（參考 Papers, Please）。
// 第一次遇到會教一遍（taught），之後不圈答案。看不出來照樣辦得完，過幾分鐘他會回來找你。
// 證件上的字都是編的。TODO(待真櫃員校對)：哪一種塗改可以請客人蓋章更正、哪一種要整張重寫；這裡一律請他重寫。
import { TODAY } from './today.js';

// sum：單子上要有金額才出得來　wrong 記在事件簿的那句（{x} 是單子上寫的東西）
export const FORM = [
  { id: 'name', wrong: '單子的戶名寫成「{x}」' },
  { id: 'over', sum: true, wrong: '單子的金額塗掉，改成 {x}' },
  { id: 'digits', sum: true, wrong: '單子的國字和數字對不起來，數字寫 {x}' },
  { id: 'white', sum: true, wrong: '單子的金額貼了修正帶，改成 {x}' },
  { id: 'sum', sum: true, wrong: '單子的金額寫成 {x}，跟他要辦的不一樣' },
  { id: 'date', wrong: '單子的日期寫成 {x}' },
];
// own：上面寫的是他自己的名字，只是那張東西不能當證件
export const CARD = [
  { id: 'market', wrong: '拿超市會員卡當證件', own: true },
  { id: 'other', wrong: '拿別人的身分證來辦，上面是「陳阿財」' },
  { id: 'pet', wrong: '拿寵物登記證當證件，照片是一隻狗' },
  { id: 'drawn', wrong: '拿原子筆畫的身分證來辦', own: true },
  { id: 'gym', wrong: '拿健身房會員卡當證件', own: true },
  { id: 'school', wrong: '拿民國 78 年的學生證當證件', own: true },
];

// 一種用完才會再出現，再上一班接著排，所以連玩幾班都不一樣。seen：這一班出過的，不再出
const bag = { form: [], card: [] }, LIST = { form: FORM, card: CARD };
export function deal(kind, sum = false, seen = new Set()) {
  const fits = (f) => (sum || !f.sum) && !seen.has(f.id);
  if (!bag[kind].some(fits)) bag[kind].push(...LIST[kind].filter((f) => !bag[kind].includes(f)).sort(() => Math.random() - 0.5));
  const i = bag[kind].findIndex(fits); if (i < 0) return null; // 這一班都出過了
  const [f] = bag[kind].splice(i, 1); seen.add(f.id);
  return { kind, ...f };
}
export const fault = (kind, id) => ({ kind, ...LIST[kind].find((f) => f.id === id) });

// 這位要不要有問題。run.dull：連著幾位都沒什麼事；連兩位，下一位就會有。
// 哭著來的、有喪事的、需要保護的案件、已經有事要判斷的（verdict）不再加；心情好的長輩可以寫錯單子，不會拿假證件
export function trouble(run, { e, steps, verdict, vip = false, served = 1, sum = false }) {
  const plain = !verdict && !e.scene && e.kind !== 'angel', sad = /眼眶|快哭/.test(e.emo ?? '') || e.type === 'estate';
  const ok = plain && served >= 1 && !e.back && !sad && !e.sheets && (!e.protected || !!e.kind);
  const card = ok && !vip && !e.protected && steps.includes('id'), form = ok && steps.includes('stamp');
  let f = null;
  if ((card || form) && Math.random() < (run.dull >= 2 ? 1 : 0.35)) {
    const seen = (run.troubles ??= new Set()), first = card && (!form || Math.random() < 0.45) ? 'card' : 'form';
    f = deal(first, sum, seen) ?? (card && form ? deal(first === 'card' ? 'form' : 'card', sum, seen) : null);
  }
  run.dull = plain && !f ? (run.dull ?? 0) + 1 : 0;
  return f;
}

const roc = TODAY.roc.split('/'), OLD = `${roc[0] - 10}/${roc[1]}/${roc[2]}`;
export const oldDate = OLD;

// 教過了沒：form、card、scam 各教一次
const KEY = 'guiyuan.taught', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
let known = null;
export const taught = (kind) => !!(known ??= read())[kind];
export function teach(kind) { (known ??= read())[kind] = 1; try { localStorage.setItem(KEY, JSON.stringify(known)); } catch { /* 無痕視窗存不了：下次再教一遍 */ } }

// 電腦查得到的：只有資料。正常的客人也有這幾行，所以不會「有字就是有問題」
const CARE = {
  reno: ['備註：裝潢', '近 30 天：第 4 次領大額現金'], friend: ['收款人：第一次匯', '備註：還朋友'],
  teacher: ['收款人：個人帳戶，第一次匯', '備註：學費'], fund: ['定存：還有 4 個月到期', '解約後：全部轉出，收款人第一次匯'],
  tax: ['收款人：個人帳戶，上個月匯過 2 次', '備註：稅金'], parcel: ['收款人：個人帳戶，第一次匯', '備註：關稅'],
  love: ['收款人：國外帳戶，第一次匯', '備註：無'], hush: ['近 7 天：解掉 2 筆定存', '備註：客戶不願說明'],
};
const n = (e, k) => { let h = 7; for (const ch of `${e.id}${k}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
export function facts(e) {
  if (e.cat === '關懷提問與阻詐') return CARE[e.cas] ?? ['收款人：第一次匯', '備註：無'];
  const biz = e.biz ?? '';
  if (/匯/.test(biz)) return [`收款人：匯過 ${4 + n(e, 'a') % 20} 次`, `備註：${['房租', '貨款', '給家裡', '會錢'][n(e, 'b') % 4]}`];
  if (/提款/.test(biz)) return [`近 30 天：領過 ${1 + n(e, 'a') % 2} 次`, '備註：無'];
  return ['帳戶狀態：正常', '備註：無'];
}
