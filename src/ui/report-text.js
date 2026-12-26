// 下班日報上的字：哪些事放哪一段、怎麼合併成一句。純邏輯，不碰畫面，Node 可以直接測（tools/ending-test.mjs）。
// 做法參考 Papers, Please 的一天結算畫面（數字、當天的事、家人的狀況放在同一張）：我們把「家人」換成「今天對你好的人」，每班固定一格。
import { fmtClock } from '../game/ledger.js';
import { helpTag, niceWeight, aboutYou } from '../game/endings.js';
import { TODAY } from '../game/today.js';

export const rocDate = () => TODAY.roc.replaceAll('/', '.'); // 考績章：遊戲裡的今天，不是玩家電腦上的日期

// 客訴明細：同一位、同一句收成一行「×2」，最多六行
function gripes(list) {
  const by = new Map(); for (const q of list) { const k = `${q.who}|${q.via}|${q.text}`; if (by.has(k)) by.get(k).n++; else by.set(k, { ...q, n: 1 }); }
  const all = [...by.values()], show = all.slice(0, all.length > 6 ? 5 : 6), left = list.length - show.reduce((a, q) => a + q.n, 0);
  return [...show.map((q) => `${fmtClock(q.min)} ${q.who ? q.who + ' ' : ''}${q.via && q.via !== '當場' ? '（' + q.via + '）' : ''}${q.text}${q.n > 1 ? `（×${q.n}）` : ''}`), left ? `還有 ${left} 件，夾在公文裡` : ''].filter(Boolean);
}
// 表格：[欄位, 內容, 補充小字陣列, 是不是壞事]
export function factRows(f) {
  const rows = [], w = f.weapons, c = f.cops;
  rows.push(['辦完', `${f.served} 位`, f.unserved ? [`鐵門拉下時還有 ${f.unserved} 位沒輪到`] : [], false]);
  if (f.scams) rows.push(['攔下', `${f.scams} 筆沒有被騙走`, [], false]);
  if (f.passed?.length) rows.push(['不該放行', `${f.passed.length} 筆`, f.passed.slice(0, 6), true]); // 哪一筆出去了：別的事再多也擠不掉
  rows.push(['客訴', f.complaints.length ? `${f.complaints.length} 件` : '沒有', gripes(f.complaints), f.complaints.length > 0]);
  const cash = f.cashDiff == null ? '還沒軋帳' : f.cashDiff === 0 ? '帳平' : `差 ${f.cashDiff} 元`;
  rows.push(['軋帳', cash, [f.cashDiff || /襄理/.test(f.cashNote) ? f.cashNote : '', ...f.auditNotes].filter(Boolean), f.cashLost]);
  rows.push(['協銷', `${f.perf} / 3`, [], false]);
  rows.push(['襄理', f.bossAway ? '今天請假' : (f.bossOut ?? f.bossTalks) ? `走出來 ${f.bossOut ?? f.bossTalks} 次` : f.arrests ? '去派出所領你回來' : '沒為了你走出辦公室', [], f.bossTalks >= 3]);
  // 紅字只留給「來找你」的那幾次：陪客人防詐騙、巡簽、處理別人都不是你的錯
  rows.push(['警察', f.police ? `來了 ${f.police} 次` : '沒來', f.police || f.alarms ? [c.care ? `來幫忙攔詐騙 ${c.care} 次` : '', c.you ? `來找你 ${c.you} 次` : '', c.other ? `處理別的客人 ${c.other} 次` : '', c.patrol ? `巡簽 ${c.patrol} 次` : '', f.alarms ? `誤觸警鈴 ${f.alarms} 次` : ''].filter(Boolean) : [], c.you > 0]);
  if (w) rows.push(['防身用品', f.arrests || f.room || !w.shots ? '用過，次數以警方筆錄為準' : `用了 ${w.shots} 下`, // 被帶走過的班次，槍的計數會歸零
    [w.ended && `服務提前終止 ${w.ended} 位${f.gone.length ? `：${f.gone.slice(0, 8).join('、')}${f.gone.length > 8 ? '等' : ''}` : ''}`, w.kept && `警衛代為保管 ${w.kept} 位`, w.hid ? `行員自行移置 ${w.hid} 位` : '', w.left ? `打烊時大廳還有 ${w.left} 位` : ''].filter(Boolean), w.left > 0]);
  rows.push(['便當', f.bento || f.microwave ? `吃了 ${f.bento} 口・微波 ${f.microwave} 次` : '一口都沒吃到', f.cracker ? [`蘇打餅 ${f.cracker} 片`] : [], false]);
  return rows;
}

// 「今天幹的好事」：你做的事照荒唐程度排，最荒唐的寫第一行。數字越大越前面；MUST 以上的一定列，不會被擠掉
const MUST = 110;
const SPICY = [
  [130, /^wp_kill/], // 服務提前終止（好幾位併成一行）
  [126, /^police_(down|hit)$/], // 打員警
  [122, /^wp_staff/], // 轟襄理、打珮珮姐
  [118, /^gate_early$/], // 還沒三點半就拉鐵門
  [116, /^police_(arrest|escape)$/], [114, /^wp_fire$/], [112, /^gate_flatten$/],
  [108, /^(wp_hide|wp_whip_down|absurd_rocket|absurd_temple_turn)/],
  [106, /^(stamp_boss|stamp_coworker|wig_shred|wig_on|wig_gone)$/], [104, /^(viral|hurt|knockdown|rice_face|phone_smash|police_slip|police_hide)$/],
  [102, /^(wig_wear|wig_take|absurd_goat_dm|wp_whip|wp_property)/], [100, /^(boss_glass|stamp_glass|vault_push|dm_shred)$/],
  [98, /^catch_back$/], // 客人接住你丟的東西丟回來（有沒有打中你）
  [92, /^(obj_monitor|obj_glass|obj_atm|obj_kiosk|obj_water|guard_tidy)$/], // 砸到東西、紅龍被撞倒由警衛扶起來
  [90, /^(throw_hit|throw_owned|poke|reject_spite|mic_roast|mic_peipei|jelly|grease_slip|alarm_false|patrol_forged)$/],
  [88, /^scene$/], // 對手戲怎麼收場（幫到人的那種在上面「今天幫到的人」）
  [86, /^(nice_hurt|nice_giftback|nice_snap)$/],
  [109, /^bad_ok(_late|_back)?$/], // 你蓋了核准的那一筆出事：錢真的不見了。打了再多人也不能把這筆擠掉
  [85, /^(flaw_back|scam_walkout|reject_note|dm_pushy|invest_lost)/], // 不能辦的你核准了、沒看出來的，後來找上門
  [80, /^(complaint|filmed|police_visit|police_called|boss_talk|boss_summon|caught_eating|peipei_tattle|catch_end|catch_stray)$/], // catch_end：接住丟回來那一段最後怎麼收場
  [75, /^react$/], // 被丟的人、旁邊的人怎麼反應
  [70, /^(reject|informer_stopped|patrol_forged_found|mule_fled|comeback)$/],
  [60, /^(shove|shove_done|shove_fail|peipei_takeover|peipei_dump|cover_peipei|share_snack|left_waiting|left_chase|flaw_missed|errand_missed|cash_lost|cash_found|cash_diff)$/],
  [10, /^(pause_|microwave|bento|tea_|cracker|mic_test|cash_ok)/],
];
// 不是你做的，是店裡自己發生的（珍奶機、山羊、搶匪、客人衝進來、警衛收屍）：另外一段，不算在你頭上
const HAPPENED = /^(absurd_(?!rocket|temple_turn|goat_dm)|rage_|hothead|stamp_seen|wp_(cart|confiscate|police_clean|boss|report)|orphan)/;
const happened = (t) => HAPPENED.test(t.kind ?? '') || (t.kind === 'police_visit' && !aboutYou(t));
const spice = (kind = '') => (SPICY.find(([, re]) => re.test(kind)) ?? [40])[0];
// 同一下的紀錄接成一行：丟中某人＋他被打倒＋他的反應 →「用印章丟中 A101，跌坐在地上：說要驗傷，打了 110」。
// 每一段都是事件簿裡真的有的，只是日報上讀成一句、不重複列；找不到對應的照原樣列。
export function pairReactions(timeline) {
  // 交到日報的紀錄只有時間、種類、文字（結算時已經把連續重複的收成「（×N）」），所以人名、東西、次數都從文字認
  const P = timeline.map((t) => { const m = /^(.*)（×(\d+)）$/.exec(t.text ?? ''); return { text: m ? m[1] : t.text ?? '', n: m ? +m[2] : 1 }; });
  const isHit = (t) => t.kind === 'throw_hit' || t.kind === 'hurt';
  const hitOf = (k) => (timeline[k] && isHit(timeline[k]) ? /^用(.+?)丟中\s*(.+)$/.exec(P[k].text) : null); // →[, 東西, 誰]
  const downOf = (k) => (timeline[k]?.kind === 'knockdown' ? /^\s*(.+?)\s*被(?!倒下來的)(.+?)打倒，(.+)$/.exec(P[k].text) : null); // →[, 誰, 東西, 怎麼倒]；被倒下來的人撞倒的不算
  const used = new Set(), merged = new Map();
  timeline.forEach((t, i) => {
    const hit = hitOf(i);
    if (!hit) return;
    const [, obj, name] = hit, n = P[i].n;
    const sameHit = (k) => hitOf(k)?.[2] === name;
    const isDown = (k) => { const d = downOf(k); return !!d && !used.has(k) && !merged.has(k) && d[1] === name && (obj === '東西' || d[2] === obj) && P[k].n === n; };
    let down = -1;
    // 遊戲是先記倒地、再記丟中，所以先往前找；中間隔著同一個人的另一次丟中就不是這一下的
    for (let k = i - 1; k >= Math.max(0, i - 2) && down < 0; k--) { if (sameHit(k)) break; if (isDown(k)) down = k; }
    for (let k = i + 1; k < Math.min(timeline.length, i + 5) && down < 0; k++) {
      if (sameHit(k)) break;
      if (isDown(k) && !(sameHit(k + 1) || sameHit(k + 2))) down = k; // 後面緊接著同一個人的丟中：那筆倒地是下一次的
    }
    let text = P[i].text;
    if (down >= 0) { used.add(down); text += `，${downOf(down)[3]}`; }
    // 反應：之後 4 筆內、同一個名字開頭、次數一樣的那一筆
    let paired = down >= 0;
    for (let j = i + 1; j < Math.min(timeline.length, i + 5 + (down > i ? 1 : 0)); j++) {
      if (sameHit(j)) break; // 同一個人又被丟一次：後面的反應算那一次的
      if (used.has(j) || timeline[j].kind !== 'react' || !P[j].text.startsWith(name) || P[j].n !== n) continue;
      const rest = P[j].text.slice(name.length).replace(/^[\s，]+/, '');
      if (!rest) continue;
      used.add(j); text += `：${rest}`; paired = true;
      break;
    }
    if (!paired) return;
    // 放在這一下最早那筆的位置（倒地先記的話就是倒地那一格），後面「被倒下來的他撞倒」才會排在他後面
    const at = down >= 0 && down < i ? down : i;
    if (at !== i) { used.delete(at); used.add(i); }
    merged.set(at, { ...t, text: n > 1 ? `${text}（×${n}）` : text, paired: true, down: down >= 0 });
  });
  return timeline.flatMap((t, i) => (used.has(i) ? [] : [merged.get(i) ?? t]));
}
// 同一種大事併成一行：「A101、A105、A108 服務提前終止（霰彈槍、手槍）」
function fold(list) {
  const kills = list.filter((t) => /^wp_kill/.test(t.kind ?? '')), cut = kills.map((t) => /^(.+?) 服務提前終止（(.+?)）/.exec(t.text ?? ''));
  if (kills.length < 2 || cut.some((m) => !m)) return list;
  const who = cut.map((m) => m[1]), how = [...new Set(cut.map((m) => m[2]))], one = { ...kills[0], who: '', text: `${who.slice(0, 5).join('、')}${who.length > 5 ? ` 等 ${who.length} 位` : ''} 服務提前終止（${how.join('、')}）` };
  return list.flatMap((t) => (t === kills[0] ? [one] : kills.includes(t) ? [] : [t]));
}
// 日報上的字色只有一條規則，面板和分享圖共用：出包（後果找上門、漏接、帳不對）紅字，其他——你做的事和好事——黑字。
const OOPS_KINDS = new RegExp('^(' + [
  'complaint', 'boss_talk', 'boss_out', 'boss_empty_seat', 'caught_eating', // 客訴、被襄理唸
  'peipei_tattle', 'peipei_callout', 'guard_report', 'informer_told', 'comeback', // 被告狀、被找上門
  'police_warn', 'police_id', 'police_arrest', 'patrol_forged_found', 'alarm_false', 'alarm_report', // 驚動警察
  'hurt', 'filmed', 'viral', 'gate_flatten', // 有人受傷、被拍、被壓到
  'bounce', 'shove_fail', 'left_waiting', 'left_chase', 'away', 'away_cut_in', 'pause_ignored', // 客人被晾著、被踢皮球
  'flaw_missed', 'flaw_back', 'bad_ok', 'bad_ok_late', 'bad_ok_back', 'reject_note', 'scam_walkout', 'nice_hurt', 'dm_pushy', 'cash_diff', 'cash_lost', // 沒看出問題、帳不平
].join('|') + ')$');
export function isOops(t) {
  if (t.kind === 'gate_flatten' && t.min >= 930) return false; // 三點半系統放的鐵門
  if (OOPS_KINDS.test(t.kind ?? '')) return true;
  // 同一個種類裡有好有壞的，看內容：警察是來抓車手還是來找你；旁人的反應是不是鬧大了
  if (t.kind === 'police_visit') return aboutYou(t);
  if (t.kind === 'react') return !!t.bad;
  return false;
}
// 同一件事出現好幾次（例如襄理一天出來三趟）收成一行：留第一次的時間，後面標次數。
// 只整理顯示，不動事件簿。shift 那邊已經把「連著發生」的收成「（×N）」，這裡把隔開的也併進去。
export function mergeDeeds(timeline) {
  const out = [], seen = new Map();
  for (const t of timeline) {
    const m = /^(.*)（×(\d+)）$/.exec(t.text ?? ''), text = m ? m[1] : t.text, n = m ? +m[2] : 1;
    const key = `${t.kind}|${text}`, prev = seen.get(key);
    if (prev) prev.n += n; else { const o = { ...t, text, n }; seen.set(key, o); out.push(o); }
  }
  return out.map((o) => ({ ...o, text: o.n > 1 ? `${o.text}（×${o.n}）` : o.text }));
}
// 日報四段：幫到誰、誰對你好、你幹的好事、店裡還發生什麼。同一件事只出現在一段裡。
export function sections(f, n = 6) {
  const all = fold(mergeDeeds(pairReactions(f.timeline))), late = (t) => (t.who && f.gone.includes(t.who) && !/服務提前終止/.test(t.text) ? '（後來服務提前終止）' : '');
  const nice = all.map((t) => ({ t, w: niceWeight(t) })).filter((x) => x.w).sort((a, b) => (!!helpTag(a.t) - !!helpTag(b.t)) || b.w - a.w || a.t.min - b.t.min).filter((x, i) => i < 2 || x.w >= 7).map((x) => x.t); // 小事最多兩件；劇情、送東西、幫你擋的全部列
  const say = (t) => (t.help ? t.help : t.kind === 'scene' && t.who && !t.text.includes(t.who) ? `${t.who}：${t.text}` : t.text) + late(t); // 對手戲的紀錄是公文腔，前面補上是誰
  const help = all.filter((t) => helpTag(t) && !nice.includes(t)).map((t) => ({ ...t, tag: helpTag(t), text: say(t) }));
  const paid = all.some((t) => t.kind === 'boss_coin'); // 襄理撿給你了：那一句已經講完，不再列「帳差 1 元」
  const left = all.filter((t) => !nice.includes(t) && !helpTag(t) && !(paid && /^cash_(diff|found)$/.test(t.kind)));
  const rank = (list, w) => list.map((t, i) => ({ t, i, w: w(t) })).filter((x) => x.w > 10).sort((a, b) => b.w - a.w || a.i - b.i);
  // 你做的：一定要列的先放，其他同一種最多兩筆，照荒唐程度由上往下
  const mine = rank(left.filter((t) => !happened(t)), (t) => Math.max(t.down ? 105 : t.paired ? 95 : 0, t.kind === 'act' ? (/額頭|臉上/.test(t.text) ? 109 : 107) : 0 /* 蓋額頭、點鈔機下錢雨：最會被講出去的事，不要埋在「其他紀錄」 */, spice(t.kind))), must = mine.filter((x) => x.w >= MUST), kinds = {};
  const some = mine.filter((x) => x.w < MUST && (kinds[x.t.kind] = (kinds[x.t.kind] ?? 0) + 1) <= 2).slice(0, Math.max(2, n - must.length)), fill = mine.filter((x) => x.w < MUST && !some.includes(x)).slice(0, Math.max(0, n - must.length - some.length));
  const top = [...must, ...[...some, ...fill].sort((a, b) => b.w - a.w || a.i - b.i)].map((x) => x.t);
  // 店裡發生的：最多三件，荒唐事件每件先保證一筆（用種類的頭兩段認是哪一件），不會被一長串「誰被山羊打倒」擠掉
  const met = new Set(), lead = (t) => { const k = /^absurd_[a-z]+/.exec(t.kind ?? '')?.[0]; return !!k && !met.has(k) && !!met.add(k); };
  const also = rank(left.filter(happened), (t) => (lead(t) ? 101 : /^absurd_/.test(t.kind) ? 95 : /^(rage_3|rage_hit|rage_screen|rage_steal|rage_back|rage_gate|hothead)$/.test(t.kind) ? 90 : 60)).slice(0, 3).sort((a, b) => a.i - b.i).map((x) => x.t);
  return { help, nice: nice.map((t) => ({ ...t, text: say(t) })), top, also, rest: left.filter((t) => !top.includes(t) && !also.includes(t)) };
}
// 「今天對你好的人」一定有字：沒有特別的，就寫最後一位辦完跟你揮手的客人（沒被你丟過、唸過的，辦完都會揮手）
export function niceLine(f, nice) {
  if (nice.length) return nice.map((t) => t.text);
  if (f.lastWho && !f.gone.includes(f.lastWho)) return [`${f.lastWho}，辦完跟你揮了一下手。`];
  return ['今天沒有。這一格先空著，明天再填。'];
}
// 幫到誰最後一行：照流程辦好的人數，跟左上角、電腦上的是同一個數字
export const servedLine = (f) => (f.served ? `照流程辦好 ${f.served} 位` : f.ended ? `一位都沒辦完。有 ${f.ended} 位不用再等了` : '一位都沒辦完');

// 隔壁櫃檯留的便條：只把日報上的數字講成一句話，不加沒發生的事
export function memoText(f) {
  const a = [f.served > 0 ? `${f.served} 個客人` : '一個客人都沒辦完'];
  if (f.scams) a.push(`攔下 ${f.scams} 筆`);
  if (f.complaints.length) a.push(`${f.complaints.length} 張客訴`); else if (f.served > 0) a.push('沒人客訴');
  if (f.hits) a.push(`東西丟到人 ${f.hits} 次`);
  if (f.police) a.push(`警察來 ${f.police} 趟`);
  if (f.bossOut ?? f.bossTalks) a.push(`襄理出來 ${f.bossOut ?? f.bossTalks} 次`);
  const out = [a.slice(0, 5).join('、') + '。'];
  if (f.cashDiff === 0) out.push('帳是平的。');
  else if (f.cashDiff) out.push(f.cashLost ? `帳還差 ${f.cashDiff} 元。` : `差的 ${f.cashDiff} 元有找到。`);
  out.push(f.bento ? `便當吃了 ${f.bento} 口。` : '便當一口都沒吃到。');
  return out.join('');
}

// ---------- 開場的群組訊息 ----------
const B = { who: '林襄理', av: '#3a4b5c' }, P = { who: '珮珮姐', av: '#d7141a' }, G = { who: '警衛阿龍', av: '#2f5a8a' };
const m = (who, text) => ({ ...who, text }), me = (text) => ({ me: true, text });
const FIRST = [m(B, '午安～下午人手不夠，櫃檯只開 2 號跟 3 號。'), m(P, '收到～我腰痛，2 號我慢慢來 🙏'), m(B, '@你 3 號櫃檯交給你。15:30 鐵門拉下前，大廳的客人都要辦完！服務熱忱！我們是一家人 ❤️'), m(G, '門口又來五個'), me('……（深呼吸）上工。')];
const DAYS = [
  [m(B, '有客人反映 3 號櫃檯的臉很臭。下午請注意笑容。'), m(P, '3 號早上沒開'), m(B, '那就當作預防性提醒'), me('……（把笑容戴上）上工。')],
  [m(P, '誰把我抽屜的蘇打餅吃掉'), m(G, '不是我，我牙齒不好'), m(B, '上班時間請勿討論餅乾'), me('……（把嘴巴擦乾淨）上工。')],
  [m(B, '總行來信，本月主題是「零客訴」'), m(P, '上個月不是也零客訴'), m(B, '上個月是目標，這個月是主題'), me('……（穿上外套）上工。')],
];
// 上一班最重的那件事，群組裡會有人提（[誰, 說什麼] 兩三則）。只講日報上真的有的
export function recall(key, f) {
  const thanks = f.scams ? [m(B, '派出所問感謝狀要寫誰的名字'), m(B, '我先寫「全體同仁」'), m(P, '@3號 你攔的，我有跟他們講')] : null;
  if (key !== 'arrested' && f.timeline?.some((t) => t.kind === 'police_escape')) return [m(B, '@3號 派出所打來，問你上一班跑去哪裡'), m(P, '我說你去上廁所'), m(G, '他們說那間廁所在兩個路口外')];
  if (key === 'arrested') return [m(B, '@3號 上一班派出所那件事，總行知道了。今天請低調'), m(G, '警車停過的那格我有掃'), ...(f.scams ? [m(P, `他上一班也攔下 ${f.scams} 筆，這個總行知道嗎`)] : [])];
  if (key === 'fired') return [m(B, '人資說補不到人。@3號 你先回來'), m(P, '你抽屜的東西在紙箱裡，便當筷我拿走了')];
  if (key === 'quit') return [m(P, '@3號 你上一班不是從後門走了'), m(B, '我先寫「外出洽公」。人回來就好，後門記得關')];
  if (key === 'viral') return [m(G, '上一班那支影片，我媽也看到了'), m(B, '請大家不要按讚'), m(P, '我按了')];
  if (key === 'guardian') return thanks ?? [m(B, '櫃檯上那張感謝狀寫在號碼牌背面，總行說不能報獎'), m(P, '我幫你貼在螢幕旁邊了')];
  if (key === 'legend') return [m(B, `上一班 3 號辦了 ${f.served} 位，${f.complaints.length ? '客訴都是告鐵捲門的' : '零客訴'}，大家學起來`), m(P, '學不起來')];
  if (f.letGo) return [m(B, '165 上一班打來，3 號核准的那筆錢追不回來了，家屬早上在門口站很久'), m(P, '@3號 下次覺得怪怪的，先叫我一聲'), ...(f.scams ? [m(G, `他也有攔下 ${f.scams} 筆啦`)] : [])];
  if (f.cashLost) return [m(P, `上一班差的那 ${f.cashDiff} 元找到了嗎`), m(B, '沒有'), m(G, '宵夜的錢也還沒有人給我')];
  if (f.ended) return [m(G, `上一班大廳那 ${f.ended} 位，結案單我這邊有收到`), m(B, '「服務滿意度」那格不要空著')];
  if (key === 'fund') return [m(B, '@3號 上一班談的那檔基金，對帳單寄出了'), ...(f.scams ? [m(P, `他攔下 ${f.scams} 筆詐騙，你叫他買基金`)] : [m(P, '你自己怎麼不買')])];
  if (f.odd.includes('goat')) return [m(G, '上一班那隻山羊，腳印我拖了三次'), m(B, '不要寫進日報')];
  if (f.hits) return [m(G, `上一班 3 號丟出來的東西我撿好了，丟到人 ${f.hits} 次，都放你桌上`), m(P, '少一枝筆，在我這')];
  if (f.scams) return [m(B, `上一班 3 號攔下 ${f.scams} 筆，總行問有沒有順便推信用卡`), m(P, '……')];
  if (f.complaints.length) return [m(B, `上一班的 ${f.complaints.length} 張客訴我看完了，字都很漂亮`), m(P, '那就好')];
  return [m(P, f.served ? `上一班你辦 ${f.served} 位，跟我平均一下很好看` : '上一班 3 號一位都沒辦，我以為只有我會這樣')];
}
// last：上一班留下的 { msgs }（recall 的結果）；turn：第幾次開場
export function openingMsgs(last, turn = 0) {
  if (!last?.msgs?.length) return turn ? [...DAYS[(turn - 1) % DAYS.length].slice(0, -1), m(G, '外面排到腳踏車架了'), DAYS[(turn - 1) % DAYS.length].at(-1)] : FIRST;
  const day = DAYS[turn % DAYS.length];
  return [...last.msgs, ...day.slice(0, Math.max(1, 5 - last.msgs.length - 1)), day.at(-1)];
}
