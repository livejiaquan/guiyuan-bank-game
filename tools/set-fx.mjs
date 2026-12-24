// 把道具和特效欄位加進劇本：只動 prop／fx／gloat，台詞、演法、id 一個字都不碰，每句還是一行。
// node tools/set-fx.mjs    表在下面 FX、PROPS、GLOAT；重跑會照表重寫（表裡沒有的不動）
import fs from 'node:fs';
export const FX = {
  ama_300k: { boss_1: 'enter' },
  army: { demo_3: 'gift:eggroll2', medal_1: 'bows', name2_2: 'steam' },
  baby: { shame_1: 'npc.drop:penholder,candy,candy,pen', shame_3: 'npc.drop:mouse', back_1: 'coins:15', lie_3: 'gift:candybox', war_3: 'scatter:pen,8' },
  engineer_8d: { pocket_3: 'blush', back_1: 'take:passport' },
  fake_abc: { manager_1: 'tears', manager_2: 'bows', shame_2: 'blush' },
  foreigner: { bag_1: 'dump:raincoat,hat,oil,card,wallet,cookie,candy,tape,pen,candy,card,cookie', bag_2: 'pile', tea_2: 'tears' },
  hao_1: { quiet_1: 'spit', paid_2: 'gift:bill500', mother_6: 'steam', card_3: 'steam' },
  hao_2: { point_2: 'tears', gang_2: 'blush', dock_2: 'gift:bill500' },
  hao_3: { a_2: 'give:letter' },
  know_who_i_am: { water_1: 'spit', floor_1: 'cash:18', floor_2: 'look:floor', bossin_1: 'enter', bossin_2: 'tears', bossin_3: 'bows', sorry_1: 'gift:eggroll', shame_4: 'steam' },
  last_one: { send_4: 'take:passport' },
  lin_4: { sell_5: 'tears' },
  memo_2: { a_2: 'give:passport' },
  mlm: { signed_1: 'stick:form' },
  mule_1: { paper_1: 'give:script' },
  mule_2: { a_3: 'give:script' },
  mule_3: { brawl_3: 'stick:ticket135' },
  mule_4: { paper_2: 'drop:tape', where2_4: 'enter:invoice' },
  pay_1: { no_r5: 'coins:15', lunar_7: 'spit:beans', fired_2: 'gift:tea' },
  pay_2: { hit_2: 'tear:receipt' },
  pay_4: { chase_3: 'drop:shoe' },
  regular_grandma: { a_2: 'give:passport' },
  taipei: { rate2_2: 'cash:20', spray_1: 'spit:mist', altitude_1: 'spit:mist', war_3: 'spit:mist', servant_2: 'gift:umbrella', shame_3: ['steam', 'take:sample'] },
  taiwan_check: { whistle_1: 'steam', sugar_1: 'drop:whistle', phone_3: 'drop:whistle', fine_1: 'stick:fine', reject_1: 'tear:fine', bosspay_1: 'enter:cash3', bosspay_4: 'take:cash3' },
  taxi: { deposit_3: 'cash:12' },
  temple: { exorcise_1: ['boss.enter', 'stick:charm,boss'], fee_1: 'stick:charm', fee_4: 'tear:receipt' },
  threads: { viral_2: 'enter:tablet' },
  vip_dog: { poop_2: 'gift:sticker', leave_r2: 'give:dog' },
  wanghong: { bosscam_r2: 'tears', rules_r2: 'tears', leave_1: 'tears' },
  widow_phone: { mum_3: 'take:passport' },
  x_pitch: { judge_1: 'scatter:sample,10', riot_1: 'drop:button,button' },
  x_sugar: { a_1: 'spit:mist', bitter_r3: 'spit:mist', gift_1: 'give:choco' },
  yu_1: { mum_5: 'enter', mum_8: 'tear:slip', moon_1: 'give:photo', zero2_3: 'tears' },
  yu_3: { scream_5: 'enter', calc_1: 'fume' },
};
// 一直拿在手上的寫 $npc，只有那一句才拿出來的寫句子的 id
export const PROPS = {
  baby: { $npc: 'belly' }, taiwan_check: { $npc: 'whistle', phone_3: 'whistle' }, wanghong: { $npc: 'selfie' }, vip_dog: { $npc: 'dog' }, temple: { $npc: 'idol' }, trainer: { $npc: 'whistle' },
  taipei: { $npc: 'sprayer' }, x_sugar: { $npc: 'sprayer' }, yu_2: { money_3: 'leek' }, yu_3: { calc_1: 'calc' },
};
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
