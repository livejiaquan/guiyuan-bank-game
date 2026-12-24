// 把道具和特效欄位加進劇本：只動 prop／fx／gloat，台詞、演法、id 一個字都不碰，每句還是一行。
// node tools/set-fx.mjs    表在下面 FX、PROPS、GLOAT；重跑會照表重寫（表裡沒有的不動）
import fs from 'node:fs';
export const FX = {
  know_who_i_am: { floor_1: 'cash:18', bossin_1: 'enter', bossin_2: 'tears', bossin_3: 'bows', sorry_1: 'gift:eggroll' },
  baby: { shame_1: 'npc.drop:penholder,candy,candy,pen', shame_3: 'npc.drop:mouse', back_1: 'coins:15', lie_3: 'gift:candybox' },
};
export const PROPS = { baby: { $npc: 'belly' } };
export const GLOAT = {};
const dir = new URL('../src/data/scenes/', import.meta.url);
for (const id of new Set([...Object.keys(FX), ...Object.keys(PROPS), ...Object.keys(GLOAT)])) {
  const url = new URL(id + '.json', dir); let s = fs.readFileSync(url, 'utf8'); const before = JSON.parse(s);
  const put = (key, val) => { // 在那一句的物件最後加一個欄位
    const field = key[0], line = key[1], re = new RegExp(`(\\{[^{}\\n]*"id": ?"${line}"[^{}\\n]*?)(, "${field}": ?(?:"[^"]*"|\\[[^\\]]*\\]))?(, "(?:fx|prop)": ?(?:"[^"]*"|\\[[^\\]]*\\]))?\\s*\\}`);
    if (!re.test(s)) throw new Error(`${id} 找不到 ${line}`);
    s = s.replace(re, (_, a, b, c) => `${a}${c ?? ''}, "${field}": ${JSON.stringify(val)}}`);
  };
  for (const [k, val] of Object.entries(FX[id] ?? {})) put(['fx', k], val);
  for (const [k, val] of Object.entries(PROPS[id] ?? {})) if (k !== '$npc') put(['prop', k], val); else s = s.replace(/("npc": ?\{)( ?)("prop": ?"[^"]*", ?)?/, (_, a, b) => `${a}${b}"prop": ${JSON.stringify(val)}, `);
  for (const [k, val] of Object.entries(GLOAT[id] ?? {})) s = s.replace(new RegExp(`("outcome": ?"${k}")(, "gloat": ?"[^"]*")?`), `$1, "gloat": ${JSON.stringify(val)}`);
  const clean = (x) => JSON.stringify(x, (k, y) => (['fx', 'prop', 'gloat'].includes(k) ? undefined : y));
  if (clean(JSON.parse(s)) !== clean(before)) throw new Error(`${id}：動到別的欄位了`);
  fs.writeFileSync(url, s);
}
