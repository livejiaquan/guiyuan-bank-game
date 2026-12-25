// 劇本寫錯了在開演前就講清楚，不要演到一半卡住
const WHO = new Set(['npc', 'you', 'boss', 'peipei', 'guard', 'phone', 'crowd']);
const VOL = new Set(['whisper', 'low', 'normal', 'loud', 'shout']);
const CAM = new Set(['hold', 'push', 'close', 'wide', 'two']);

const OUT = /^(stay|wait|left|win|war|back)_|^served/; // 收場之後人怎麼辦，見 play.js 的 #finish

// 之前發生過什麼就從哪個節點開始：starts: [["旗標", "節點"], …]，前面的優先；都沒有就走 start
export const startOf = (def, flags) => def.starts?.find(([f]) => flags?.has(f))?.[1] ?? def.start;

export function check(def) {
  const bad = [], N = def.nodes ?? {}, ids = new Set();
  const goes = (at, to) => { if (!N[to]) bad.push(`${at} 接到不存在的 ${to}`); };
  const lines = (at, list) => {
    if (!Array.isArray(list)) { bad.push(`${at} 沒有 lines`); return; }
    for (const l of list) {
      if (!l.id || ids.has(l.id)) bad.push(`${at} 的台詞 id 沒寫或重複：${l.id}`);
      ids.add(l.id);
      if (!l.text) bad.push(`${l.id} 沒有字幕`);
      if (!WHO.has(l.who)) bad.push(`${l.id} 的 who 看不懂：${l.who}`);
      if (l.vol && !VOL.has(l.vol)) bad.push(`${l.id} 的 vol 看不懂：${l.vol}`);
      if (l.cam && !CAM.has(l.cam)) bad.push(`${l.id} 的 cam 看不懂：${l.cam}`);
    }
  };
  if (def.with ? !['boss', 'peipei'].includes(def.with) : !def.cast?.npc) bad.push('沒有 cast.npc，with 也不是 boss 或 peipei');
  for (const l of [...Object.values(N), def.hit, def.leave].flatMap((n) => n?.lines ?? [])) if (/^(npc|crowd|phone)$/.test(l.who) && !def.cast?.[l.who]) bad.push(`${l.id} 是 ${l.who} 講的，但是 cast 沒有這個人`);
  for (const [k, x] of [...Object.entries(N), ['hit', def.hit], ['leave', def.leave]]) for (const f of [x?.end, ...(x?.choices ?? [])].flatMap((o) => o?.set ?? [])) if (!/^[a-z][a-z0-9_]*$/.test(f)) bad.push(`${k} 的 set「${f}」不是旗標名稱`);
  goes('start', def.start); for (const [, k] of def.starts ?? []) goes('starts', k);
  for (const [k, n] of Object.entries(N)) {
    if (n.lines || !n.choices) lines(k, n.lines); // 你先開口的節點可以只有 choices
    if (n.choices) {
      if (n.choices.length < 1 || n.choices.length > 3) bad.push(`${k} 的選項要 1～3 個`);
      for (const c of n.choices) { if (!c.label || !c.say) bad.push(`${k} 有選項沒寫 label 或 say`); goes(k, c.to); }
      if (n.silence) goes(`${k} 不講話`, n.silence); else bad.push(`${k} 沒有 silence`);
    } else if (n.to) goes(k, n.to);
    else if (!n.end?.outcome) bad.push(`${k} 沒有選項也沒有收場`);
    else if (!OUT.test(n.end.outcome)) bad.push(`${k} 的 outcome 開頭看不懂：${n.end.outcome}`);
  }
  for (const k of ['hit', 'leave']) { if (!def[k]) bad.push(`沒有 ${k}`); else lines(k, def[k].lines); }
  return bad;
}
