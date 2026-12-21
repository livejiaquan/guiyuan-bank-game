// 事件庫：載入、抽牌（同核心一局不重複）、分類 → 工作站流程。
// TODO(待真櫃員校對)：各類業務的步驟順序是遊戲化簡化版，不代表實際作業規範。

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

export class EventDeck {
  constructor() {
    this.events = [];
    this.usedCores = new Set();
  }

  async load(url) {
    const r = await fetch(url);
    this.events = (await r.json()).events;
  }

  stepsFor(ev) {
    return [...(BY_CATEGORY[ev.cat] ?? ['id', 'computer', 'stamp'])];
  }

  // 依時段給不同口味：前段暖身，越接近 15:30 越多奧客
  draw({ late = false, cat = null } = {}) {
    let pool = this.events.filter((e) => !this.usedCores.has(e.core));
    if (cat) pool = pool.filter((e) => e.cat === cat);
    if (late) {
      const hot = pool.filter((e) => ['奧客台詞與排隊', '存提匯款與票據', '證件印章與密碼'].includes(e.cat));
      if (hot.length) pool = hot;
    }
    if (!pool.length) pool = this.events;
    const e = pool[Math.floor(Math.random() * pool.length)];
    this.usedCores.add(e.core);
    return e;
  }
}

// 櫃檯真的會看到的業務類別（不是客人的人設）
const BIZ_BY_CAT = { 關懷提問與阻詐: '提款', 奧客台詞與排隊: '臨櫃業務', 證件印章與密碼: '變更／掛失', 開戶與帳戶狀態: '開戶／帳戶', 存提匯款與票據: '存提匯款', 硬幣換鈔與現金: '換鈔', 繼承與家庭: '繼承', 外匯卡險與業績: '外匯／卡務', 常客溫暖與突發: '臨櫃業務', 職場主管與同事: '臨櫃業務' };
export function bizOf(e) {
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
