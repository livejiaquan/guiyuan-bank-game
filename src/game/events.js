// 事件庫：載入、抽牌（同核心一局不重複）、分類 → 工作站流程。
// 大廳裡多數是正常人：日常的客人在 daily-people.js，奧客從事件庫抽，比例在下面的 MIX。
// TODO(待真櫃員校對)：各類業務的步驟順序是遊戲化簡化版，不代表實際作業規範。

import { grab } from '../load.js';
import { grown } from './guarded.js';

export const STEP_DEFS = {
  ask: { label: '問清楚用途', short: '問用途', target: 'customer', icon: '💬' },
  id: { label: '查證件', short: '證件', target: 'idcard', icon: '🪪' },
  computer: { label: '電腦查詢', short: '電腦', target: 'keyboard', icon: '⌨️' },
  count: { label: '點鈔', target: 'counter_machine', icon: '💵' },
  stamp: { label: '蓋章', target: 'form', icon: '🔴' },
  passbook: { label: '補登存摺', short: '補摺', target: 'passbook_printer', icon: '📗' },
  phone: { label: '通報／照會', short: '通報', target: 'phone', icon: '☎️' },
  drawer: { label: '出納現金', short: '拿現金', target: 'drawer', icon: '🗄️' },
  give: { label: '交還客人', short: '交還', target: 'customer', icon: '🤝' },
};

const BY_CATEGORY = {
  關懷提問與阻詐: ['ask', 'computer', 'phone'],
  奧客台詞與排隊: ['ask', 'computer', 'stamp'],
  證件印章與密碼: ['id', 'stamp', 'computer'],
  開戶與帳戶狀態: ['id', 'computer', 'stamp'],
  存提匯款與票據: ['id', 'count', 'stamp', 'give'],
  硬幣換鈔與現金: ['count', 'drawer', 'give'],
  繼承與家庭: ['id', 'computer', 'stamp'],
  外匯卡險與業績: ['id', 'computer', 'count', 'give'],
  職場主管與同事: ['computer', 'stamp'],
  常客溫暖與突發: ['passbook', 'give'],
};

// 客人放在櫃檯上的東西
export function deskItemsFor(steps) {
  const items = new Set(['form']);
  if (steps.includes('id')) items.add('idcard');
  if (steps.includes('passbook')) items.add('passbook');
  if (steps.includes('count')) items.add('cash');
  return [...items];
}

// ---------- 一班裡面誰會來 ----------
// 正常 45%、天使 15%、來理財 10%，剩下的三成是難搞、奧客和關懷提問的案件。每抽一位就看哪一種還欠最多，班班都接近這個比例。
// 節奏參考 Left 4 Dead 的 AI Director：壓力越到後面越高，但中間一定有喘的時候。
const MIX = { normal: 45, angel: 15, invest: 10 };
const CARE = 0.17; // 關懷提問：十五點前每一位的機會，之後不再出現
const CARE_MAX = 2, CARE_GAP = 5; // 一班最多兩位被騙的，中間至少隔幾位：第三位坐下來的時候，玩家已經知道每一句了
const HARD = [0.12, 0.42]; // 難搞和奧客：剛開門 12%，到打烊前 42%
const HOT = /聲音越來越大|理直氣壯|一臉不耐煩/;
const LATE_CATS = ['奧客台詞與排隊', '存提匯款與票據', '證件印章與密碼'];
const isCare = (e) => e.cat === '關懷提問與阻詐';
const oneOf = (l) => l[Math.floor(Math.random() * l.length)];

export class EventDeck {
  constructor() {
    this.events = [];
    this.people = []; // 日常的客人
    this.usedCores = new Set();
    this.times = {}; // 日常的客人各來過幾次：沒來過的先來
    this.newShift();
  }

  // 新的一班（crowd.js 開班時叫）：比例和「連續幾個在生氣」重新算
  newShift() { this.got = { normal: 0, angel: 0, invest: 0 }; this.today = new Set(); this.angry = 0; this.types = {}; this.lastType = null; this.careNext = false; this.n = 0; this.cares = 0; this.careAt = -99; this.met = new Set(); }

  async load(url) {
    const [r, daily, book, paper] = await Promise.all([fetch(url), grab(() => import('./daily-people.js'), { tries: 6 }).catch(() => null), grab(() => import('./casebook.js'), { tries: 6 }).catch(() => null), grab(() => import('./paper.js'), { tries: 6 }).catch(() => null)]);
    if (!r.ok) throw new Error(`事件庫 ${r.status}`);
    const dress = book?.dressAll ?? ((l) => l), events = (await r.json()).events, all = dress(daily ? daily.warmUp(events) : events);
    this.book = book; this.paper = paper;
    this.events = all.filter((e) => !e.kind).map(grown); // 只留難搞的和關懷提問：對手戲、測試從這裡挑人，不會挑到好人。會吵架的一律壯年（guarded.js）
    this.people = daily ? [...dress(daily.PEOPLE), ...all.filter((e) => e.kind)] : []; // 抓不到就照以前的樣子開門
  }

  stepsFor(ev) {
    return [...(ev.steps ?? BY_CATEGORY[ev.cat] ?? ['id', 'computer', 'stamp'])];
  }

  // 抽一位客人。at 是這一班過了多少（0～1），越後面奧客越多；late 是最後那一段；book：只從事件庫抽（換掉已經長好樣子的人用）
  // spare：等一下有固定要來的人也在生氣（15:29 衝刺哥），先幫他留位子
  draw({ late = false, at = 0, cat = null, book = false, spare = 0 } = {}) {
    if (cat || book || !this.people.length) return this.#came(this.#fromBook({ late, cat, care: book && !cat ? false : null }));
    if (++this.n === 1) { this.angry = 0; return this.#came({ ...this.#nice('angel'), early: true }); } // 開門第二位一定是個溫暖的人（第一位是 first() 挑的教學客人，不經過這裡）：14:15 前就會遇到（early：珮珮姐不會把他叫走）
    const calm = this.angry >= 2 - spare; // 前面兩位都在生氣：這一位不要再生氣
    let r = Math.random(); const care = late || this.cares >= CARE_MAX ? 0 : CARE;
    if (r < care && this.n - this.careAt < CARE_GAP) { this.careNext = true; r = care + Math.random() * (1 - care); } // 被騙的不排在一起：這一位先換別人，隔夠了再補
    else if (this.careNext && care && this.n - this.careAt >= CARE_GAP) { this.careNext = false; r = 0; }
    const e = r < care ? this.#fromBook({ care: true, calm }) : r < care + HARD[0] + (HARD[1] - HARD[0]) * at ? this.#fromBook({ late, calm, care: false }) : this.#nice();
    this.angry = HOT.test(e.emo ?? '') ? this.angry + 1 : 0;
    return this.#came(e);
  }

  // 同一件事一班只來一次、同一類的不連著來也不超過上限（casebook.js 的 LIMIT）
  #came(e) { if (isCare(e)) { this.cares++; this.careAt = this.n; } if (e.cas) this.today.add(e.cas); this.lastType = e.type ?? null; if (e.type) this.types[e.type] = (this.types[e.type] ?? 0) + 1; return this.book?.regular(e, this.met) ?? e; } // regular：常客每一班同一個名字、同一張臉
  #again(e) { return this.today.has(e.cas) || !!e.type && (e.type === this.lastType || (this.types[e.type] ?? 0) >= (this.book?.LIMIT[e.type] ?? 99)) || isCare(e) && this.cares >= CARE_MAX; }

  // 開門叫的第一位當教學：三個步驟以內、要看證件、不是需要保護的人（shift.js 用）。原本那位合用就不換
  first(now) {
    const ok = (e) => { const st = this.stepsFor(e); return !e.protected && st.length <= 3 && st.includes('id'); };
    const key = (e) => e.cas ?? e.core, was = this.opened && key(this.opened);
    if (now && ok(now) && key(now) !== was) return (this.opened = now); // 上一班第一位辦的那件事，這一班不要又是第一位
    const pool = this.people.filter((e) => e.kind === 'normal' && e.done && ok(e) && !this.today.has(e.core));
    return pool.length && !now ? this.#came(this.#take(this.#fresh(pool))) : null;
  }

  // 日常的客人：看哪一種還欠最多。同一個人一班只來一次
  #nice(want = null) {
    const kinds = Object.keys(MIX), nice = kinds.reduce((a, k) => a + this.got[k], 0) + 1;
    const owe = kinds.map((k) => Math.max(0.15, MIX[k] / 70 * nice - this.got[k]));
    let r = Math.random() * owe.reduce((a, b) => a + b, 0);
    const kind = want ?? kinds[owe.findIndex((x) => (r -= x) < 0)] ?? 'normal';
    const ok = (e) => !this.today.has(e.core) && !this.#again(e);
    let pool = this.people.filter((e) => e.kind === kind && ok(e));
    if (!pool.length) pool = this.people.filter((e) => e.kind === 'normal' && ok(e));
    if (!pool.length) return this.#fromBook({ care: false, calm: true }); // 認識的人今天都來過了：換沒來過的
    return this.#take(this.#fresh(pool));
  }
  #fresh(pool) { const least = Math.min(...pool.map((e) => this.times[e.core] ?? 0)); return oneOf(pool.filter((e) => (this.times[e.core] ?? 0) === least)); }
  #take(e) { this.got[e.kind]++; this.today.add(e.core); this.times[e.core] = (this.times[e.core] ?? 0) + 1; return e; }

  // 事件庫的一千筆。care：true 只要關懷提問、false 不要、null 都可以；calm：不要在生氣的
  #fromBook({ late = false, cat = null, care = null, calm = false }) {
    let pool = this.events.filter((e) => !this.usedCores.has(e.core) && !this.#again(e));
    if (pool.length < 40) pool = this.events.filter((e) => !this.#again(e)); // 題目用得差不多了：可以再用，但是同一班還是不重複
    const narrow = (f) => { const l = pool.filter(f); if (l.length) pool = l; };
    if (cat) pool = pool.filter((e) => e.cat === cat);
    if (calm) pool = pool.filter((e) => !HOT.test(e.emo)); // 先挑不生氣的，再挑是哪一種：不然那一種剩下的都在氣，就會連著三位
    if (care !== null) narrow((e) => isCare(e) === care);
    if (late) narrow((e) => LATE_CATS.includes(e.cat));
    // 剩下的位子不多，難搞的就要夠難搞：八成是真的在生氣的那種
    if (!calm && care === false && Math.random() < 0.8) narrow((e) => HOT.test(e.emo) && !e.protected);
    // 事件庫有將近一半是需要保護的客人；現場抽的時候壓到四分之一左右
    if (!cat && Math.random() < 0.5) narrow((e) => !e.protected || isCare(e));
    if (!pool.length) { // 難搞的案件這一班全講過了：請還沒來過的人補位，不要重複
      const l = this.people.filter((e) => !this.today.has(e.core) && !this.#again(e)); if (l.length) return this.#take(this.#fresh(l));
      const ok = (e) => !(calm && HOT.test(e.emo)) && !(e.type && (e.type === this.lastType || (this.types[e.type] ?? 0) >= (this.book?.LIMIT[e.type] ?? 99)));
      pool = this.events.filter((e) => ok(e) && !this.today.has(e.cas)); if (!pool.length) pool = this.events.filter(ok); if (!pool.length) pool = this.events;
    }
    const e = oneOf(pool);
    this.usedCores.add(e.core);
    return e;
  }
}

// 櫃檯真的會看到的業務類別（不是客人的人設）
const BIZ_BY_CAT = { 關懷提問與阻詐: '提款', 奧客台詞與排隊: '臨櫃業務', 證件印章與密碼: '變更／掛失', 開戶與帳戶狀態: '開戶／帳戶', 存提匯款與票據: '存提匯款', 硬幣換鈔與現金: '換鈔', 繼承與家庭: '繼承', 外匯卡險與業績: '外匯／卡務', 常客溫暖與突發: '臨櫃業務', 職場主管與同事: '臨櫃業務' };
export function bizOf(e) {
  if (e?.biz) return e.biz;
  const t = e?.title ?? '';
  if (/外幣|美金|日幣|外匯|結匯/.test(t)) return '外匯';
  if (/匯款|轉帳|匯/.test(t)) return '匯款';
  if (/開戶/.test(t)) return '開戶';
  if (/換鈔|硬幣|零錢|新鈔/.test(t)) return '換鈔';
  if (/繼承|過世|遺產/.test(t)) return '繼承';
  if (/補摺|存摺/.test(t)) return '存摺';
  if (/存/.test(t)) return '存款';
  if (/領|提/.test(t)) return '提款';
  return BIZ_BY_CAT[e?.cat] ?? '臨櫃業務';
}

// 掛失、開戶、繼承、刷摺沒有「這一筆多少錢」：單子和螢幕上不寫金額
export const amountOf = (e) => (e?.cas ? e.amount : e?.amount && !/^(開戶與|證件印章|繼承與)/.test(e.cat ?? '') && !/開戶|帳戶|掛失|變更|繼承|存摺|理財/.test(bizOf(e)) ? e.amount : '');

const pickHash = (arr, seedStr = '') => {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619);
  return arr[(h >>> 0) % arr.length];
};

// 有些話只有某種人講得出來：文字對到左邊，講的人就要符合右邊（voice 是 m／f／grandma）
const ONLY = [
  [/阿嬤/, (e) => e.arch === 'grandma'],
  [/娶我/, (e, voice) => voice !== 'm'],
  [/這位先生/, (e, voice) => voice === 'm'],
  [/民國八十年|高爾夫/, (e) => !/學生|新鮮人|年輕人|移工/.test(e.who)],
  [/不能領薪水/, (e) => !/退休|老闆/.test(e.who)],
  [/房租/, (e) => e.who !== '真・大戶'],
  [/不急/, (e) => e.arch !== 'rusher'],
];
// 照原本的方式挑一句；這個人不適合講才從其他句（加上 more）重挑，其他客人講的話不受影響
function pickFor(e, voice, arr, k, more = []) {
  const fits = (t) => ONLY.every(([re, ok]) => !re.test(t) || ok({ who: '', ...e }, voice));
  const t = pickHash(arr, k);
  return fits(t) ? t : pickHash([...arr, ...more].filter(fits), k);
}

// 螢幕上只有核心系統真的會有的欄位（餘額、往來等級、警示註記），不寫這個人是什麼個性
export function accountInfoFor(e, seed = 0) {
  if (e?.acct) return e.acct; // 案件簿配好的
  const who = e?.who ?? '', emo = e?.emo ?? '', cat = e?.cat ?? '';
  const key = `${e?.id ?? ''}:${seed}`;
  if (who === '真・大戶' || (who === '穿拖鞋的大哥' && !/聲音越來越大|理直氣壯/.test(emo))) {
    const bal = pickHash(['NT$ 84,260,000', 'NT$ 128,500,000', 'NT$ 56,900,000'], key);
    return { balance: bal, tag: '往來等級：VIP', vip: true, brokeBully: false };
  }
  if (who === '帶一疊文件的老闆' && !/聲音越來越大/.test(emo)) {
    return { balance: pickHash(['NT$ 24,800,000', 'NT$ 39,120,000'], key), tag: '往來等級：企金戶', vip: true, brokeBully: false };
  }
  if (who === '餘額幾百卻氣勢很強的客人' || (!e?.protected && /聲音越來越大|理直氣壯|一臉不耐煩/.test(emo) && /奧客|證件|外匯/.test(cat))) {
    const bal = pickHash(['NT$ 368', 'NT$ 142', 'NT$ 87', 'NT$ 520'], key);
    return { balance: `${bal}（含活存息 $1）`, tag: '往來等級：一般戶', vip: false, brokeBully: true, rawBal: bal };
  }
  if (e?.arch === 'grandma' || who === '常客阿嬤') {
    return { balance: pickHash(['NT$ 3,680,000', 'NT$ 2,150,000'], key), tag: '往來等級：定存戶', vip: false, brokeBully: false };
  }
  return {
    balance: pickHash(['NT$ 186,400', 'NT$ 42,950', 'NT$ 538,000', 'NT$ 91,200', 'NT$ 1,240,000'], key),
    tag: cat === '關懷提問與阻詐' ? '!警示：近期異常大額提匯' : '往來等級：一般戶',
    vip: false,
    brokeBully: false,
  };
}

// 客人一走到窗口直接講的第一人稱台詞（直白、台灣臨櫃味）
export function openingLineFor(e) {
  if (!e || e.scene) return null; // scene：對手戲的客人，台詞在劇本裡
  if (e.open) return e.open; // 日常的客人、荒唐事件的客人自己帶開場白
  if (e.id === 'R1529') return '等一下鐵門不要拉！我存錢、開戶順便換日幣，兩分鐘就好！';
  const t = e.title ?? '', cat = e.cat ?? '', amt = e.amount || '這筆錢', who = e.who ?? '';
  const k = e.id ?? t;
  // 事件庫寫明「不辦」的題目，客人講的話要對得上（判定在 verdict.js）。阿嬤另外講
  if (e.arch !== 'grandma') {
    if (/^(開戶理由說不清|非地緣開戶被拒)$/.test(t) || (/警示/.test(t) && /退休|老闆/.test(who))) return '我開個戶問那麼多幹嘛？我朋友說借他收網拍貨款一個月給我五千塊啊！';
    if (/警示/.test(t)) return '為什麼我帳戶變警示凍結不能領薪水？我只是把提款卡寄給網友抽獎而已啊！';
    if (/^(健保卡可以嗎|身分證被扣在別家)$/.test(t)) return '上次 3 號櫃檯那個男的明明說不用帶證件就可以辦，你們規定每天改喔！';
  }
  if (!/^(繼承與家庭|關懷提問與阻詐)$/.test(cat) && (who === '真・大戶' || (who === '穿拖鞋的大哥' && !/聲音越來越大|理直氣壯/.test(e.emo ?? '')))) {
    return pickHash([
      `拍謝拍謝剛去買菜穿拖鞋，幫我辦一下${amt}，慢慢來我不趕時間～`,
      '辛苦你們了今天人這麼多，單子我有先寫好，你看哪裡要補章跟我說。',
    ], k);
  }
  if (cat === '常客溫暖與突發' || (e.arch === 'grandma' && cat !== '關懷提問與阻詐')) {
    return pickFor(e, null, [
      '妹妹啊～幫阿嬤刷一下本子，看這個月老人年金進來了沒？',
      '你們中午有沒有吃飯？看你忙成這樣，阿嬤不急你慢慢弄喔。',
    ], k, [
      '辛苦你們了今天人這麼多，單子我有先寫好，你看哪裡要補章跟我說。',
      '不好意思，我這個不急，你先喝口水，等一下再幫我看就好。',
      '我的事情很小，兩分鐘就好，不會耽誤後面的人。',
      '今天人好多喔，你們有輪流去吃飯嗎？我這個簡單，慢慢來。',
      '我號碼牌捏到都皺掉了，你看得懂嗎？麻煩你了喔。',
    ]);
  }
  if (cat === '關懷提問與阻詐') {
    if (/裝潢/.test(t)) return `我要領 ${amt} 付家裡裝潢啦！問東問西幹嘛，我領自己的錢還要你管喔？`;
    if (/買車/.test(t)) return `我要領 ${amt} 買車……沒有啦改裝潢房子！你趕快給我就對了！`;
    if (/朋友/.test(t)) return `幫我匯 ${amt} 還我朋友！他叫什麼名字你不用管，帳號打進去就對了。`;
    if (/電話/.test(t)) return `（摀著手機）喂老師你等一下……小姐你就照單子幫我匯 ${amt}，不要多問！`;
    if (/感情/.test(t)) return `我要匯 ${amt} 給我國外未婚夫買機票來台灣，我們雖然沒見過面但是真愛！`;
    if (/定存|投資/.test(t)) return `幫我把 ${amt} 定存解掉！飆股群組老師帶單穩賺不賠，晚一分鐘少賺十萬！`;
    if (/稅金|出金/.test(t)) return `我要匯 ${amt} 繳海外獲利稅金，客服說繳完這筆馬上就能領五百萬出來！`;
    if (/海關/.test(t)) return `包裹卡在海關啦，不馬上匯 ${amt} 去這個私人帳戶會被沒收！`;
    return `這筆 ${amt} 很急著要匯出去，對方說不能跟銀行行員講太多！`;
  }
  if (cat === '硬幣換鈔與現金') {
    return pickHash([
      '這袋豬公零錢我存三年了，裡面混了幾根迴紋針跟鈕扣你順便幫我挑喔！',
      `我要換 ${amt || '五萬'} 全新百元鈔，連號不要有 4 也不要有 7，我現場一張張檢查！`,
      '你們點鈔機不準啦！我在家裡自己數明明就多一張一千塊！',
    ], k);
  }
  if (cat === '證件印章與密碼') {
    return pickFor(e, null, [
      '為什麼要雙證件？我就本人站在你面前啊，這裡是銀行還是派出所？！',
      '不可能！我印章從民國八十年就只有這一顆，一定是你們電腦建檔建錯！',
      '密碼怎麼可能錯三次被鎖卡？明明就是我生日啊，你們機器爛吃我卡啦！',
    ], k);
  }
  if (cat === '繼承與家庭') {
    return pickHash([
      '我爸過世留的錢為什麼要全部兄弟姊妹簽名？我弟十年沒聯絡了你幫我找他啊！',
      '除戶謄本、印鑑證明這麼多張，別家銀行看訃聞就可以領了就你們最刁難！',
    ], k);
  }
  if (cat === '外匯卡險與業績') {
    return pickFor(e, null, [
      '你們美金匯率怎麼比隔壁貴兩分？手續費都偷藏在匯率裡面騙外行人喔！',
      '我跟你們經理打高爾夫球的欸，跨行手續費十五塊也要跟我計較喔？',
    ], k);
  }
  if (cat === '開戶與帳戶狀態') {
    return pickFor(e, null, [
      '我開個戶問那麼多幹嘛？我朋友說借他收網拍貨款一個月給我五千塊啊！',
      '為什麼我帳戶變警示凍結不能領薪水？我只是把提款卡寄給網友抽獎而已啊！',
    ], k);
  }
  return pickHash([
    '小姐我趕高鐵只剩五分鐘，前面那幾個弄那麼慢，先幫我插隊辦一下會怎樣！',
    '你們銀行三點半鐵門拉下來就在裡面吹冷氣聊天，上班很涼吼？',
    '剛剛外面抽號碼牌等超久，全分行只開兩個窗口，隔壁那個還在滑手機！',
    '上次 3 號櫃檯那個男的明明說不用帶證件就可以辦，你們規定每天改喔！',
    '我不是計較這三十塊手續費啦，我是奇檬子問題，叫你們主管出來講！',
  ], k);
}

// 點客人「問清楚用途」時的直白回嘴
export function askReplyFor(e, voice) {
  if (!e) return '快點幫我辦啦！';
  const own = e.ask ?? e.mid; // 案件簿（casebook.js）配好的，跟他開頭講的是同一件事
  if (own) return typeof own === 'object' ? own[voice] ?? own.f : own;
  if (e.cat === '關懷提問與阻詐') {
    return pickFor(e, voice, [
      '唉唷就跟你說買裝潢材料了嘛，群組助理叫我絕對不能講投資兩個字……啊不是啦！',
      '對方是聯合國駐軍工程師啦，他說匯完這筆就會飛來台灣娶我了！',
      '檢察官在電話裡說偵查不公開，叫我領現金去公園交給車手監管啦！',
    ], e.id);
  }
  return pickFor(e, voice, [
    '問那麼多幹嘛？錢是我的又不是你的，金管會規定？金管會幾號你叫他跟我講！',
    '繳卡費跟房租啦，確認完了沒？手腳快一點好不好！',
    '買東西給家裡用的啦，沒問題就快點幫我蓋章！',
  ], e.id);
}

const ROASTS = [
  '全行廣播：請大廳排隊的十幾位來賓注意，3號櫃檯這位先生說他的時間最寶貴，問大家能不能讓他插隊～',
  '全行廣播：3號窗口這位客人表示本行三點半就下班很涼，歡迎他明天起留下來陪我們抓帳到晚上九點～',
  '全行廣播：3號櫃檯這位貴賓沒帶身分證但強調「我就是本人」，請大廳有認識他的人幫忙指認一下～',
];
// 公開廣播處刑奧客的直白台詞
// 廣播詞每一句都有錄音，所以不唸號碼（燈號和對話框上有）
export function roastLineFor(e, num, acct, voice) {
  if (acct?.brokeBully) {
    return `全行廣播：3號櫃檯這位帳戶餘額 ${acct.rawBal.replace('NT$ ', '')} 元的貴賓，說他跟總經理很熟要求免手續費十五元，請總經理下樓認親～`;
  }
  const i = e?.roast ?? (voice === 'm' ? 0 : 1); // 沒帶身分證那句只講真的在吵證件的人
  if (e?.cas) return ROASTS[i === 0 && voice !== 'm' ? 1 : i];
  return pickFor(e, voice, ROASTS, `${e?.id ?? ''}:${num}`);
}
