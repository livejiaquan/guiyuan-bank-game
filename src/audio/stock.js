// 猜等一下會講什麼，先把音檔抓好：對話框和聲音才會一起出來。
// 馬上要用的（這位客人的第一句、你能選的招呼）抓下來並解開；常用的只抓下來放著（voice.js 的 stock，有上限）。
import { openingLineFor, askReplyFor } from '../game/events.js';

// 開始上班：第一組叫號、同事最常講的
export function stockOpening(s) {
  const v = s.voice;
  v.stock([...s.crowd.waiting.map((c) => `call_${c.number}`), ...['boss_patrol', 'coworker_nag', 'coworker_hit', 'guard_protect', 'boss_hit', 'boss_summoned', 'guard_misc', 'coworker_done', 'guard_gate'].flatMap((g) => v.keysOf(g))]);
}

// 叫到號了，他正走過來
export function foresee(s, c, group) {
  const v = s.voice, e = c.event, by = { person: c.person, name: `A${c.number}` }, open = openingLineFor(e);
  v.prefetch([`call_${c.number}`, ...(e.arch === 'rusher' ? v.keysOf('rusher') : open ? [v.keyForText(open, by)] : v.keysOf(group, c.voice))]);
  v.stock([v.keyForText(askReplyFor(e, c.voice), by), ...['cust_thanks', 'cust_slam', 'cust_leave_angry', 'cust_hit', 'cust_stamped'].flatMap((g) => v.keysOf(g, c.voice)), ...s.crowd.waiting.map((x) => `call_${x.number}`)]);
}

// 有人報警了：員警還在路上，先抓他們的話（句子清單是配音用的那一份，這時候才載入）
export async function stockPolice(v) {
  const { default: all } = await import('../data/spoken.json');
  v.stock(all.filter((x) => x.voices.includes('police')).map((x) => v.keyForText(x.text, { speaker: 'police' })));
}
