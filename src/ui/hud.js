// HTML 疊層：時鐘、號碼單、字幕、提示、面板、開場群組訊息、下班日報。沒有量表、沒有分數。
import { FONT } from '../scene/textures.js';
import { TODAY } from '../game/today.js';
import { STEP_DEFS, bizOf, amountOf } from '../game/events.js';
import { fmtClock } from '../game/ledger.js';

const $ = (id) => document.getElementById(id);

const STEP_SVGS = {
  ask: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  id: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2.2"/><line x1="13" y1="10" x2="19" y2="10"/><line x1="13" y1="14" x2="17" y2="14"/></svg>',
  computer: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
  count: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
  stamp: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 20h14"/><path d="M7 16h10l-1-4H8l-1 4z"/><path d="M12 12V6a2 2 0 1 0-4 0h8a2 2 0 1 0-4 0"/></svg>',
  passbook: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  drawer: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="10" y1="16" x2="14" y2="16"/></svg>',
  give: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="20 6 9 17 4 12"/></svg>',
};

const GOAL_ARROW_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 8 16 12 12 16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>';
const GOAL_ALERT_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';

export const ENDINGS = {
  legend: { title: '考績甲等', desc: '辦完的客人沒有一位客訴，帳也對。襄理在群組貼了你的照片，配字「大家學起來」。你只想回家睡覺。' },
  normal: { title: '準時下班', desc: '鐵門拉下來，帳對完，打卡。今天沒有奇蹟，也沒出大事。' },
  fund: { title: '自己買基金', desc: '協銷沒到，襄理「建議」你先從自己開始。這個月的薪水有一部分變成基金對帳單。' },
  guardian: { title: '派出所送來感謝狀', desc: '今天有幾筆錢差點被騙走，卡在你這個窗口沒匯出去。客人只覺得你很囉嗦。派出所說下禮拜來頒感謝狀，要拍照。' },
  overnight: { title: '抓帳抓到半夜', desc: '差的那筆錢一直沒找到。整間分行陪你翻傳票、翻垃圾桶，警衛大哥出去買了宵夜。' },
  viral: { title: '上了爆料社團', desc: '有人把影片貼上網，標題是「這家銀行的行員」。晚上總行公關打電話來，問影片裡那個人是不是你。' },
  fired: { title: '襄理叫你先回家', desc: '還沒三點半，你的抽屜已經清空了。襄理說明天人資會打給你。珮珮姐多了一個窗口要顧。' },
  arrested: { title: '去派出所做筆錄', desc: '今天第二次了，員警連名字都不用問。筆錄做到晚上八點，這次襄理沒有來。' },
  bailed: { title: '保釋回來把班上完', desc: '今天上過一次銬。襄理去派出所把你領回來，你坐回 3 號，把剩下的客人辦完。筆錄影本在你抽屜裡，跟「帳不平自己賠」那張放在一起。' },
  quit: { title: '不幹了', desc: '你推開後門走出去，外面太陽很大。手機一直震，你把它調成飛航模式。' },
};

// 考績：甲乙丙丁，只看今天的事實
export function grade(key, f) {
  if (key === 'arrested' || key === 'fired' || key === 'quit') return '丁';
  const c = f.complaints.length;
  if (c >= 2 || f.hurt > 0 || key === 'viral' || key === 'overnight' || key === 'bailed') return '丙';
  if (key === 'legend' || (c === 0 && f.hits === 0 && f.served >= 14)) return '甲';
  return '乙';
}

const EMPTY_FACTS = { served: 0, complaints: [], cashDiff: null, cashNote: '', auditNotes: [], perf: 0, bossTalks: 0, bossLevel: 0, police: 0, alarms: 0, hits: 0, hurt: 0, filmed: 0, scams: 0, bento: 0, microwave: 0, cracker: 0, timeline: [] };
const factsOf = (s) => ({ ...EMPTY_FACTS, served: s.served ?? 0, perf: s.perf ?? 0, ...(s.facts ?? {}) });
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

// 日報上的事實列：[欄位, 內容, 補充小字陣列, 是不是壞事]
function factRows(f) {
  const rows = [];
  rows.push(['辦完', `${f.served} 位`, [], false]);
  rows.push(['客訴', f.complaints.length ? `${f.complaints.length} 件` : '沒有', f.complaints.map((c) => `${fmtClock(c.min)} ${c.who ? c.who + ' ' : ''}${c.via && c.via !== '當場' ? '（' + c.via + '）' : ''}${c.text}`), f.complaints.length > 0]);
  const cash = f.cashDiff == null ? '還沒軋帳' : f.cashDiff === 0 ? '帳平' : `差 ${f.cashDiff} 元`;
  rows.push(['軋帳', cash, [f.cashDiff ? f.cashNote : '', ...f.auditNotes].filter(Boolean), !!f.cashDiff && f.cashNote === '沒找到']);
  rows.push(['協銷', `${f.perf} / 3`, [], false]);
  rows.push(['襄理', f.bossAway ? '今天請假' : f.bossTalks ? `走出來 ${f.bossTalks} 次` : '沒為了你走出辦公室', [], f.bossTalks >= 3]);
  rows.push(['警察', f.police ? `來了 ${f.police} 次` : '沒來', f.alarms ? [`誤觸警鈴 ${f.alarms} 次`] : [], f.police > 0]);
  if (f.weapons) rows.push(['防身用品', `用了 ${f.weapons.shots} 下`, [`服務提前終止 ${f.weapons.ended} 位${f.weapons.names?.length ? `：${f.weapons.names.slice(0, 8).join('、')}${f.weapons.names.length > 8 ? '等' : ''}` : ''}`, `警衛代為保管 ${f.weapons.kept} 位`, f.weapons.hid ? `行員自行移置 ${f.weapons.hid} 位` : '', f.weapons.left ? `打烊時大廳還有 ${f.weapons.left} 位` : ''].filter(Boolean), f.weapons.left > 0]);
  if (f.scams) rows.push(['攔下', `${f.scams} 筆沒有匯出去`, [], false]);
  const lunch = f.bento || f.microwave ? `吃了 ${f.bento} 口・微波 ${f.microwave} 次` : '一口都沒吃到';
  rows.push(['便當', lunch, f.cracker ? [`蘇打餅 ${f.cracker} 片`] : [], false]);
  return rows;
}

// 「今天幹的好事」：從事件簿挑最有戲的幾件放最上面（只挑，不改寫內容）
const SPICY = [
  [96, /^wp_(kill|cart|hide|police_clean|confiscate|staff)$/], // 防身用品（同一種只有前兩筆叫這個名字，見 mayhem/cleanup.js）
  [100, /^(police_arrest|viral|hurt|knockdown|rice_face|gate_flatten|phone_smash)$/], // knockdown：有人被打倒在地上
  [95, /^absurd_/], // 荒唐事件：一班最多三件，各一兩筆
  [98, /^catch_back$/], // 客人接住你丟的東西丟回來（有沒有打中你）
  [92, /^(obj_monitor|obj_glass|obj_atm|obj_kiosk|obj_water|guard_tidy)$/], // 砸到東西、紅龍被撞倒由警衛扶起來
  [90, /^(throw_hit|throw_owned|poke|reject_spite|mic_roast|mic_peipei|jelly|grease_slip|alarm_false)$/],
  [80, /^(complaint|filmed|police_visit|police_called|boss_talk|boss_summon|caught_eating|peipei_tattle|catch_end|catch_stray)$/], // catch_end：接住丟回來那一段最後怎麼收場
  [75, /^react$/], // 被丟的人、旁邊的人怎麼反應
  [85, /^(bad_ok|flaw_back|scam_walkout|scam_found)/], // 不能辦的你核准了、沒看出來的，後來找上門
  [70, /^(scam_stopped|declined|reject$|informer_stopped|patrol_forged_found|mule_fled|gift|comeback)$/],
  [60, /^(shove|shove_done|shove_fail|peipei_takeover|peipei_dump|cover_peipei|share_snack|left_waiting|gate_early|flaw_missed|errand_missed|cash_lost|cash_found|cash_diff)$/],
  [10, /^(pause_|microwave|bento|tea_|cracker|mic_test|cash_ok)/],
];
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
// 日報上的字色只有一條規則，面板和分享圖共用：出包（後果找上門、漏接、帳不對）紅字，其他——你做的事和好事——黑字。
const OOPS_KINDS = new RegExp('^(' + [
  'complaint', 'boss_talk', 'boss_out', 'boss_empty_seat', 'caught_eating', // 客訴、被襄理唸
  'peipei_tattle', 'peipei_callout', 'guard_report', 'informer_told', 'comeback', // 被告狀、被找上門
  'police_warn', 'police_id', 'police_arrest', 'patrol_forged_found', 'alarm_false', 'alarm_report', // 驚動警察
  'hurt', 'filmed', 'viral', 'gate_flatten', // 有人受傷、被拍、被壓到
  'bounce', 'shove_fail', 'left_waiting', 'away', 'away_cut_in', 'pause_ignored', // 客人被晾著、被踢皮球
  'flaw_missed', 'flaw_back', 'scam_walkout', 'bad_ok', 'bad_ok_late', 'cash_diff', 'cash_lost', // 沒看出問題、帳不平
].join('|') + ')$');
export function isOops(t) {
  if (OOPS_KINDS.test(t.kind ?? '')) return true;
  // 同一個種類裡有好有壞的，看內容：警察是來抓車手還是來找你；旁人的反應是不是鬧大了
  if (t.kind === 'police_visit') return /是你先丟|到櫃檯前/.test(t.text ?? '');
  if (t.kind === 'react') return /哭了|喊警衛/.test(t.text ?? '');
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
// 幫到誰排最前面，最多三件，其他照舊
const HELPED = /^(scam_stopped|errand|mic_kind|comeback|informer_stopped|cover_peipei|share_snack|declined)$/;
export function pickDeeds(timeline, n = 6) {
  const all = mergeDeeds(pairReactions(timeline)), kind = all.filter((t) => HELPED.test(t.kind ?? '')).sort((a, b) => /^declined/.test(a.kind) - /^declined/.test(b.kind)).slice(0, 3);
  // 荒唐事件最多三件，每件保證列一筆（用種類的頭兩段認是哪一件），不會被一長串「誰被山羊打倒」擠掉
  const met = new Set(), lead = (t) => { const k = /^absurd_[a-z]+/.exec(t.kind ?? '')?.[0]; return !!k && !met.has(k) && !!met.add(k); };
  const top = all.filter((t) => !kind.includes(t)).map((t, i) => ({ t, i, w: lead(t) ? 101 : t.down ? 100 : t.paired ? 95 : spice(t.kind) })).filter((x) => x.w > 10)
    .sort((a, b) => b.w - a.w || a.i - b.i).slice(0, n - kind.length).sort((a, b) => a.i - b.i).map((x) => x.t);
  top.unshift(...kind.sort((a, b) => a.min - b.min));
  return { top, rest: all.filter((t) => !top.includes(t)) };
}

// 隔壁櫃檯留的便條：只把日報上的數字講成一句話，不加沒發生的事
export function memoText(f) {
  const a = [f.served > 0 ? `${f.served} 個客人` : '一個客人都沒辦完'];
  if (f.complaints.length) a.push(`${f.complaints.length} 張客訴`); else if (f.served > 0) a.push('沒人客訴');
  if (f.hits) a.push(`東西丟到人 ${f.hits} 次`);
  if (f.police) a.push(`警察來 ${f.police} 趟`);
  if (f.scams) a.push(`攔下 ${f.scams} 筆`);
  if (f.bossTalks) a.push(`襄理出來 ${f.bossTalks} 次`);
  const out = [a.slice(0, 5).join('、') + '。'];
  if (f.cashDiff === 0) out.push('帳是平的。');
  else if (f.cashDiff) out.push(f.cashNote === '沒找到' ? `帳還差 ${f.cashDiff} 元。` : `差的 ${f.cashDiff} 元有找到。`);
  out.push(f.bento ? `便當吃了 ${f.bento} 口。` : '便當一口都沒吃到。');
  return out.join('');
}

// 日報上蓋的日期章（民國年）
const rocDate = () => TODAY.roc.replaceAll('/', '.'); // 遊戲裡的今天，不是玩家電腦上的日期
const SERIF = '"Songti TC","Noto Serif TC","Noto Serif CJK TC","PMingLiU",serif';

export class Hud {
  constructor() {
    this.app = $('app');
    this.toastBox = $('toasts');
    this.subTimer = 0;
      }

  view(v) { this.app.dataset.view = v; }

  // 以前的量表與分數都拿掉了。留著空函式，舊程式呼叫不會出錯。
  stats() {}
  score() {}
  combo() {}
  patience() {}
  deckBadges() {}

  clock(min, late) {
    $('clock').textContent = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
    $('clock').parentElement.classList.toggle('late', !!late);
    const left = Math.max(0, Math.ceil(15 * 60 + 30 - min));
    $('clockSub').textContent = left > 0 ? `關門前 ${left} 分` : '鐵門拉下';
  }

  queue(served, waiting) { $('served').textContent = served; $('waiting').textContent = waiting; }

  task(svc) {
    const box = $('task');
    if (!svc) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    if ($('taskSteps').dataset.audit) { delete $('taskSteps').dataset.audit; document.querySelector('#kCall span').textContent = '叫號'; }
    const e = svc.event;
    $('taskNo').textContent = 'A' + svc.customer.number;
    $('taskWho').textContent = bizOf(e);
    $('taskTitle').textContent = amountOf(e) ? `NT$ ${amountOf(e)}` : '';
    const row = $('taskSteps');
    row.innerHTML = svc.steps.map((st, i) => {
      const d = STEP_DEFS[st];
      const cls = i < svc.stepIndex ? 'done' : i === svc.stepIndex && svc.arrived ? 'now' : '';
      const svg = cls === 'done' ? '' : (STEP_SVGS[st] ?? '');
      return `<span class="step ${cls}">${svg}${svc.labels?.[st] ?? e.labels?.[st] ?? d.short ?? d.label}</span>`;
    }).join('');
    const b = $('taskBadge'); b.className = ''; b.textContent = '';
    this.#scrollSteps(row);
  }

  // 步驟固定一行：捲到現在這一步（左邊留一個剛辦完的），右邊還有沒露出來的就淡出
  #scrollSteps(box) {
    const cur = box.querySelector('.now') ?? box.querySelector('.step:not(.done)') ?? box.lastElementChild;
    const max = Math.max(0, box.scrollWidth - box.clientWidth);
    const prev = cur?.previousElementSibling;
    const x = Math.min(max, Math.max(0, (prev ?? cur)?.offsetLeft ?? 0));
    box.scrollLeft = x;
    box.classList.toggle('more', max - x > 4);
  }

  // 現在要做什麼（畫面上方導引列）。kind: '' | 'wait' | 'alert'
  goal(text, icon = '', kind = '', onTap = null) {
    const g = $('goal');
    this.goalTap = onTap;
    if (!text) { g.classList.add('hidden'); this.goalText = null; return; }
    const key = text + kind + (onTap ? 't' : '');
    if (this.goalText === key) return;
    this.goalText = key;
    $('goalText').textContent = text;
    $('goalIcon').innerHTML = kind === 'alert' ? GOAL_ALERT_SVG : GOAL_ARROW_SVG;
    g.className = kind + (kind === 'wait' ? '' : ' pulse') + (onTap ? ' tap' : '');
  }

  // 旁邊的小條：重要、但不能一直佔著「現在要做什麼」的事（警察在路上）
  aside(text, onTap = null) {
    const a = $('aside'); this.asideTap = onTap;
    if (this.asideText === text) return; this.asideText = text;
    a.classList.toggle('hidden', !text); a.textContent = text ?? '';
  }

  // 教學手指／畫面外箭頭：screen = {x, y, onScreen, angle}
  pointer(screen, showHand) {
    const gh = $('ghost'), ed = $('edge');
    if (!screen) { gh.classList.add('hidden'); ed.classList.add('hidden'); return; }
    if (screen.onScreen) {
      ed.classList.add('hidden');
      gh.classList.toggle('hidden', !showHand);
      gh.style.left = screen.x + 'px'; gh.style.top = screen.y + 'px';
    } else {
      gh.classList.add('hidden');
      ed.classList.remove('hidden');
      ed.style.left = (screen.x - 18) + 'px'; ed.style.top = (screen.y - 20) + 'px';
      ed.style.transform = `rotate(${screen.angle + Math.PI / 2}rad)`;
    }
  }

  // 流程小確認（點到的位置往上飄的一小行字）
  pop(x, y, text, kind = '') {
    const d = document.createElement('div');
    d.className = 'popnum ' + kind; d.textContent = text;
    d.style.left = x + 'px'; d.style.top = y + 'px';
    $('pops').appendChild(d);
    setTimeout(() => d.remove(), 1200);
  }

  // 15:30 抓帳：沿用感熱紙交易單顯示倒數
  audit(sec, where) {
    const box = $('task');
    box.classList.remove('hidden');
    $('taskNo').textContent = '軋帳';
    $('taskWho').textContent = `剩 ${Math.max(0, Math.ceil(sec))} 秒`;
    $('taskTitle').textContent = '帳不平';
    const steps = $('taskSteps');
    if (!steps.dataset.audit) { // 每一格都會進來，內容只放一次
      steps.dataset.audit = 1; steps.classList.remove('more'); steps.scrollLeft = 0;
      steps.innerHTML = `<span class="step now">找出差額</span><span class="step">不找了：按${document.body.classList.contains('touch') ? '「不找了」' : ' 1'}</span>`;
      document.querySelector('#kCall span').textContent = '不找了';
    }
    const b = $('taskBadge'); b.className = 'safe'; b.textContent = where ? where : '';
  }

  hint(text, key = 'E') {
    const h = $('hint');
    if (!text) { h.classList.remove('on'); $('cross').classList.remove('on'); return; }
    h.innerHTML = `<kbd>${key}</kbd>${text}`;
    h.classList.add('on'); $('cross').classList.add('on');
  }

  toast(text, kind = '', ms = 2600) {
    const d = document.createElement('div');
    d.className = 'toast ' + kind; d.textContent = text;
    this.toastBox.appendChild(d);
    while (this.toastBox.children.length > 3) this.toastBox.firstChild.remove();
    setTimeout(() => d.remove(), ms);
  }

  subtitle(who, text, seconds = 3) {
    $('subWho').textContent = who || '';
    $('subText').textContent = text;
    $('subtitle').classList.remove('hidden');
    this.subTimer = Math.max(2.2, seconds + 1.2); this.subLine = null; // 跟著哪一句收（talk/bubbles.js）
  }

  // 以前是畫面中央的大字卡，現在只是一則普通通知
  caption(text, seconds = 2.4) { this.toast(text, '', seconds * 1000 + 600); }

  // 「丟」上面那張小標籤：現在按下去會丟什麼。空手時丟的是號碼牌。
  held(text, low = false) { const h = $('held'); h.classList.toggle('empty', !text); h.classList.toggle('low', !!low); h.textContent = text || '號碼牌'; }

  update(dt) {
    if (this.subTimer > 0) { this.subTimer -= dt; if (this.subTimer <= 0) $('subtitle').classList.add('hidden'); }
  }

  // kind：'report'（日報：內容自己捲、按鈕固定在下面）、'passbook'（下班紀錄）
  panel(html, kind = '') { const p = $('panel'); p.className = 'panel' + (kind ? ' ' + kind : ''); p.innerHTML = html; p.scrollTop = 0; }

  howtoHtml() {
    return `<h1>怎麼玩</h1>
      <p>你是 3 號櫃檯。按叫號，客人走過來，照上面那張號碼牌一步一步辦：看證件、打電腦、點鈔、蓋章、把東西還給他。黃色圈圈是下一個要點的地方。</p>
      <p>桌上的東西都拿得起來，也都丟得出去。麥克風可以廣播，暫停受理的牌子可以立起來，抽屜可以開，隔壁 2 號是珮珮姐。你也可以走出櫃檯。</p>
      <p>沒有分數。你做了什麼，分行裡的人都看得到，後果自己會找上門。15:30 拉鐵門、軋帳，下班會拿到一張今天的日報。</p>
      <h3>操作</h3><p>手機：直接點畫面上的東西，左下搖桿走路，右下是櫃檯按鍵，紅色那顆是丟。<br>電腦：點一下畫面鎖定滑鼠，WASD 走路，左鍵或 E 拿和用，右鍵或 F 丟，按住 Q 自動走到下一步。<br>拿著防身用品：左鍵或 F 出手，E 還是拿和用，R 換彈，滾輪或 Tab 換一把，H 收起來、再按一次拔出來。手機用紅鍵出手，旁邊的小鍵換彈、換一把、收起來。去拿別的東西時會先插回腰間，手空了自己拔回來。</p>`;
  }

  endingHtml(key, s, unlocked) {
    const e = ENDINGS[key] ?? ENDINGS.normal;
    const f = factsOf(s);
    const cctv = s.cctvUrl
      ? `<figure class="cctv-box"><img src="${s.cctvUrl}" alt="3 號櫃檯監視器畫面" /><figcaption>CAM-03 監視器畫面</figcaption></figure>`
      : '';
    const rows = factRows(f).map(([k, v, sub, bad]) =>
      `<tr><th>${k}</th><td class="${bad ? 'bad' : ''}">${esc(v)}${sub.map((t) => `<small>${esc(t)}</small>`).join('')}</td></tr>`).join('');
    const li = (t) => `<li class="${isOops(t) ? 'bad' : ''}"><time>${fmtClock(t.min)}</time><span>${esc(t.text)}</span></li>`;
    const { top, rest } = pickDeeds(f.timeline);
    const deeds = top.length ? `<ol>${top.map(li).join('')}</ol>` : '<p class="none">今天沒有需要寫進日報的事。</p>';
    const more = rest.length ? `<details class="rp-more"><summary>其他紀錄 ${rest.length} 件</summary><ol>${rest.map(li).join('')}</ol></details>` : '';
    return `<div class="ending-card">
      <div class="rp-scroll">
        <div class="rp-head"><b>桂圓銀行 營業日報</b><span>雲朵路分行・3 號櫃檯${s.chill ? '・襄理請假' : ''}</span></div>
        <div class="rp-title">
          <div class="rp-what"><small>今天的下場</small><div class="big">${e.title}</div></div>
          <div class="rp-grade"><small>考績</small><b>${grade(key, f)}</b><i>${rocDate()}</i></div>
        </div>
        <p class="rp-desc">${e.desc}</p>
        ${cctv}
        <div class="rp-log"><h3>今天幹的好事</h3>${deeds}</div>
        <div class="rp-desk">
          <div class="rp-memo"><b>2 號櫃檯留的</b>${esc(memoText(f))}</div>
          <div class="rp-sign"><div>經辦<i>桂圓</i></div><div>覆核</div></div>
        </div>
        <table class="rp-facts">${rows}</table>
        ${more}
        <p class="rp-foot">下班紀錄 ${unlocked}/${Object.keys(ENDINGS).length}</p>
      </div>
      <div class="rp-actions"><button class="primary" id="again">再上一班</button><button class="ghost" id="share">存成圖片</button></div>
    </div>`;
  }

  // 下班紀錄：存摺內頁。上過的班印出來，還沒遇到的是空白行。
  endingsListHtml(unlocked) {
    const all = Object.entries(ENDINGS);
    const rows = all.map(([k, e], i) => {
      const on = unlocked.includes(k);
      return `<tr class="${on ? '' : 'locked'}"><td>${String(i + 1).padStart(2, '0')}</td><td>${on ? e.title : '＊＊＊＊＊＊'}</td><td>${on ? '<i>已登摺</i>' : '未登摺'}</td></tr>`;
    }).join('');
    return `<div class="pb-head"><b>下班紀錄</b><span>桂圓銀行　綜合存款存摺</span></div>
      <table class="pb"><thead><tr><th>行次</th><th>摘要</th><th>備註</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="pb-foot">已登摺 ${unlocked.length} 筆，共 ${all.length} 筆</p>
      <div class="row"><button class="ghost" id="closePanel">返回</button></div>`;
  }

  // 日報分享圖（9:16）：跟畫面上那張日報同一套樣子——米色傳票、紅色考績章、夾著的監視器照片、今天幹的好事、便條
  async shareImage(key, s) {
    const e = ENDINGS[key] ?? ENDINGS.normal;
    const f = factsOf(s);
    const W = 1080, H = 1920, GREEN = '#1d6a50', INK = '#1b2420', RED = '#c9281d';
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#f6f1e3'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(29,106,80,0.07)'; for (let y = 200; y < H - 60; y += 60) g.fillRect(60, y, W - 120, 2); // 表單橫線
    // 表頭
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = GREEN;
    g.font = `900 46px ${SERIF}`; g.fillText('桂圓銀行　營業日報', 64, 112);
    g.textAlign = 'right'; g.font = `700 28px ${FONT}`; g.fillText(`雲朵路分行・3 號櫃檯${s.chill ? '・襄理請假' : ''}`, W - 64, 110);
    g.fillRect(60, 134, W - 120, 6);
    // 下場＋考績章
    g.textAlign = 'left'; g.fillStyle = '#6b675c'; g.font = `700 32px ${FONT}`; g.fillText('今天的下場', 64, 214);
    // 章蓋在右上角，底緣到 y≈363；標題 7 個字以上縮小、說明文字從 y=412 起，都不會被章壓到
    g.fillStyle = INK; g.font = `900 ${e.title.length >= 7 ? 86 : 104}px ${SERIF}`; g.fillText(e.title, 60, 322);
    g.save(); g.translate(908, 246); g.rotate(-0.19); g.globalAlpha = 0.88;
    g.strokeStyle = RED; g.fillStyle = RED; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 112, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 98, 0, Math.PI * 2); g.stroke();
    g.textAlign = 'center'; g.font = `900 26px ${FONT}`; g.fillText('考　績', 0, -58);
    g.font = `900 104px ${SERIF}`; g.fillText(grade(key, f), 0, 44);
    g.font = `800 22px ${FONT}`; g.fillText(rocDate(), 0, 82); g.restore();
    // 一句話
    g.textAlign = 'left'; g.fillStyle = '#33403a'; g.font = `600 36px ${FONT}`;
    let y = wrap(g, e.desc, 64, 412, W - 128, 54) + 60;
    // 夾著的監視器照片
    if (s.cctvUrl) {
      try {
        const img = new Image(); img.src = s.cctvUrl; await img.decode();
        const pw = 600, ph = Math.round(pw * img.height / img.width);
        g.save(); g.translate(W / 2, y + ph / 2 + 20); g.rotate(0.022);
        g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 26; g.shadowOffsetY = 10;
        g.fillStyle = '#fff'; g.fillRect(-pw / 2 - 16, -ph / 2 - 16, pw + 32, ph + 76);
        g.shadowColor = 'transparent';
        g.drawImage(img, -pw / 2, -ph / 2, pw, ph);
        g.fillStyle = '#555'; g.textAlign = 'center'; g.font = `700 26px ${FONT}`; g.fillText('CAM-03　監視器畫面', 0, ph / 2 + 42);
        g.restore();
        y += ph + 134;
      } catch { /* 沒有截圖就不放 */ }
    } else y += 22;
    // 今天幹的好事
    g.textAlign = 'left'; g.fillStyle = GREEN; g.font = `900 40px ${SERIF}`; g.fillText('今天幹的好事', 64, y);
    g.fillRect(60, y + 16, W - 120, 3); y += 66;
    const gy = H - 490, lh = 56; // 下面的格子、便條固定貼底；中間這段有幾行放幾行
    const room = Math.max(0, Math.floor((gy - 30 - y) / lh) + 1);
    g.font = `700 34px ${FONT}`;
    // 一件事最多兩行（「丟中誰：他怎麼反應」常常超過一行）；總行數放不下就少列一件
    const two = (text) => { const ls = breakLines(g, text, W - 64 - 190); if (ls.length > 2) { let last = ls[1] + ls[2]; while (g.measureText(last + '…').width > W - 64 - 190 && last.length > 2) last = last.slice(0, -1); ls.splice(1, ls.length, last + '…'); } return ls; };
    let top = [];
    for (let n = Math.min(room, 10); n > 0; n--) {
      top = pickDeeds(f.timeline, n).top.map((t) => ({ t, lines: two(t.text) }));
      if (top.reduce((a, r) => a + r.lines.length, 0) <= room) break;
      if (n === 1) top = [];
    }
    for (const { t, lines } of top) {
      g.fillStyle = '#6b675c'; g.fillText(fmtClock(t.min), 64, y);
      g.fillStyle = isOops(t) ? '#a51d15' : INK;
      for (const ln of lines) { g.fillText(ln, 190, y); y += lh; }
    }
    if (!top.length) { g.fillStyle = '#6b675c'; g.fillText('今天沒有需要寫進日報的事。', 64, y); }
    // 表格：六格
    const cw = (W - 120) / 3, ch = 104;
    const tiles = factRows(f).filter(([k]) => ['辦完', '客訴', '軋帳', '協銷', '襄理', '警察'].includes(k));
    g.strokeStyle = GREEN; g.lineWidth = 3;
    tiles.forEach(([k, v, , bad], i) => {
      const x = 60 + (i % 3) * cw, ty = gy + Math.floor(i / 3) * ch;
      g.fillStyle = 'rgba(255,253,246,0.85)'; g.fillRect(x, ty, cw, ch); g.strokeRect(x, ty, cw, ch);
      g.fillStyle = GREEN; g.font = `700 24px ${FONT}`; g.fillText(k, x + 16, ty + 34);
      g.fillStyle = bad ? '#a51d15' : INK; g.font = `900 ${String(v).length > 7 ? 30 : 40}px ${FONT}`; g.fillText(String(v), x + 16, ty + 84);
    });
    // 便條
    g.save(); g.translate(64, H - 270); g.rotate(-0.025);
    g.shadowColor = 'rgba(0,0,0,0.28)'; g.shadowBlur = 20; g.shadowOffsetY = 8;
    g.fillStyle = '#ffe169'; g.fillRect(0, 0, 640, 198); g.shadowColor = 'transparent';
    g.fillStyle = '#6a5a12'; g.font = `700 24px ${FONT}`; g.fillText('2 號櫃檯留的', 24, 38);
    g.fillStyle = '#2a2410'; g.font = `800 31px ${FONT}`; wrap(g, memoText(f), 24, 82, 592, 42);
    g.restore();
    // 經辦章
    g.save(); g.translate(900, H - 170); g.rotate(0.14); g.globalAlpha = 0.88;
    g.strokeStyle = RED; g.fillStyle = RED; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 56, 0, Math.PI * 2); g.stroke();
    g.textAlign = 'center'; g.font = `900 36px ${SERIF}`; g.fillText('桂圓', 0, 13); g.restore();
    g.textAlign = 'center'; g.fillStyle = '#8a8678'; g.font = `600 26px ${FONT}`;
    g.fillText('15:30 鐵門後：桂圓的一天｜虛構銀行，與現實金融機構無關', W / 2, H - 34);
    const a = document.createElement('a');
    a.download = `桂圓的一天-${e.title}.png`; a.href = c.toDataURL('image/png'); a.click();
    return c;
  }

  // 開場：群組訊息一則則跳出來
  async playOpening(signal) {
    const body = $('chatBody'); body.innerHTML = '';
    const B = { who: '林襄理', av: '#3a4b5c' }, P = { who: '珮珮姐', av: '#d7141a' }, G = { who: '警衛阿龍', av: '#2f5a8a' };
    let turn = 0; try { turn = +(localStorage.getItem('guiyuan.opening') ?? 0); localStorage.setItem('guiyuan.opening', turn + 1); } catch { /* 不能存就每次都第一組 */ }
    const more = [
      [{ ...B, text: '有客人反映 3 號櫃檯的臉很臭。下午請注意笑容。' }, { ...P, text: '3 號早上沒開' }, { ...B, text: '那就當作預防性提醒' }, { ...G, text: '外面排到腳踏車架了' }, { me: true, text: '……（把笑容戴上）上工。' }],
      [{ ...P, text: '誰把我抽屜的蘇打餅吃掉' }, { ...G, text: '不是我，我牙齒不好' }, { ...B, text: '上班時間請勿討論餅乾。下午一樣開 2 號跟 3 號，我精神上與你們同在' }, { ...P, text: '你人在哪' }, { ...B, text: '辦公室' }, { me: true, text: '……（把嘴巴擦乾淨）上工。' }],
      [{ ...B, text: '總行來信，本月主題是「零客訴」' }, { ...P, text: '上個月不是也零客訴' }, { ...B, text: '上個月是目標，這個月是主題' }, { ...G, text: '大廳冷氣修好了，現在很冷' }, { me: true, text: '……（穿上外套）上工。' }],
    ][turn % 4 - 1];
    const msgs = more ?? [
      { who: '林襄理', av: '#3a4b5c', text: '午安～下午人手不夠，櫃檯只開 2 號跟 3 號。' },
      { who: '珮珮姐', av: '#d7141a', text: '收到～我腰痛，2 號我慢慢來 🙏' },
      { who: '林襄理', av: '#3a4b5c', text: '@你 3 號櫃檯交給你。15:30 鐵門拉下前，大廳的客人都要辦完！服務熱忱！我們是一家人 ❤️' },
      { who: '警衛阿龍', av: '#2f5a8a', text: '門口又來五個' },
      { me: true, text: '……（深呼吸）上工。' },
    ];
    for (const m of msgs) {
      if (signal.aborted) return;
      const d = document.createElement('div');
      d.className = 'msg' + (m.me ? ' me' : '');
      d.innerHTML = m.me
        ? `<div class="bd"><p>${m.text}</p></div>`
        : `<div class="av" style="background:${m.av}">${m.who[0]}</div><div class="bd"><b>${m.who}</b>${m.sticker ? `<div class="sticker">${m.sticker}</div>` : `<p>${m.text}</p>`}</div>`;
      body.appendChild(d);
      await sleep(m.me ? 1300 : 1150, signal);
    }
    await sleep(1200, signal);
  }
}

// 折行：一串數字、英數（100、A101、1,200,000）不拆開；句號、逗號不放行首，寧可讓這一行多一個字
function breakLines(g, text, maxW) {
  const lines = []; let line = '';
  for (const tok of String(text).match(/[0-9A-Za-z.,:]+|[\s\S]/gu) ?? []) {
    if (line && g.measureText(line + tok).width > maxW && !'。，、！？」）'.includes(tok)) { lines.push(line); line = tok; } else line += tok;
  }
  if (line) lines.push(line);
  return lines;
}
function wrap(g, text, x, y, maxW, lh) {
  const lines = breakLines(g, text, maxW);
  lines.forEach((ln, i) => g.fillText(ln, x, y + i * lh));
  return y + Math.max(0, lines.length - 1) * lh;
}

const sleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, ms); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }); });
