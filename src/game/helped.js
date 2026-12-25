// 日報第一段「今天幫了誰」：從事件簿挑，不改寫內容。ui/hud.js 畫、shift.js 收班時算。
// 劇情段的結局代號：客人的事有辦成、講完舒服一點離開的才算；被你氣走、贏了你的不算
const SCENE_GOOD = /^(stay_(served|soft|happy)|left_(soft|plan|thinking)|good)/;
const KIND = /^(scam_stopped|informer_stopped|calm_down|cover_peipei|errand|share_snack)$/;
export function helpedList(timeline) {
  const out = [], seen = new Set(), served = [];
  for (const e of timeline) {
    if (e.kind === 'served') { if (e.who && !served.includes(e.who)) served.push(e.who); continue; }
    if (!(KIND.test(e.kind) || (e.kind === 'scene' && SCENE_GOOD.test(e.outcome ?? '')))) continue;
    const text = e.help ?? e.text; if (!text || seen.has(text)) continue;
    seen.add(text); out.push({ min: e.min, kind: e.kind, text });
  }
  const rank = (t) => (/scam|calm|scene/.test(t.kind) ? 0 : 1);
  return { list: out.map((t, i) => [t, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([t]) => t), served };
}
// 辦好的人收成一行
export const servedLine = (h) => (h.served.length ? `${h.served.slice(0, 4).join('、')}${h.served.length > 4 ? ` 等 ${h.served.length} 位` : ''}的事都辦好了` : '');
// 警察這一趟是來幫忙的（阻詐、你報案處理鬧事的、抓車手），不是來找你的
export const copForYou = (e) => e.kind === 'police_visit' && (!!e.good || /客人已經離開|鬧事的客人|ATM 前|員警警告在櫃檯拍桌的/.test(e.text ?? ''));
