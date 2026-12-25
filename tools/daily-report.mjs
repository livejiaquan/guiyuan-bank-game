// 日常量測：一班裡面來了哪些客人、連續幾位在生氣、奧客發作幾次、珮珮姐開口幾次和幫了幾次忙。
// 玩法和虛擬時鐘跟 tools/pacing-report.mjs 同一套（同一個種子、同一種玩家），只看遊戲狀態，所以改版前後可以直接比。
// node tools/daily-report.mjs [url] [--runs 12] [--jobs 2] [--json 存檔] [--from 舊的存檔（不重跑，只重算）] [--query absurd=none] [--check]
// --check：奧客要兇（邊辦邊鬧每班發作 13 次以上；發作到第 4 級 45% 上下，誤差正負 4 個百分點，41% 以上算過），不到就算沒過。站出來替好人出頭的不算奧客。
import fs from 'node:fs';
import { run, launch } from './pacing-report.mjs';
import { toneOf } from './peipei-tone.mjs';

// 在遊戲頁面裡跑：掛在 pacing-report 的取樣點上（每 0.27 秒一次），結果放進 localStorage 帶出來
const setup = () => {
  const D = { cust: [], lines: [], rage: [], t: 0, moods: [] }, ids = new Map(), raged = new Map(); let n = 0, wrapped = null;
  const look = (T) => {
    const s = window.__game?.shift; if (!s?.crowd || s.phase === 'ended') return;
    if (s.voice.subtitle !== wrapped) {
      const sub = s.voice.subtitle;
      wrapped = s.voice.subtitle = (who, text, sec, line, ...a) => { D.lines.push([+T.now.toFixed(1), who || '（旁白）', text, line?.tier ?? '', line?.key ?? '']); return sub(who, text, sec, line, ...a); };
    }
    for (const c of s.crowd.list) {
      if (!ids.has(c) && c.number > 0) { const e = c.event ?? {}; ids.set(c, D.cust.length); D.cust.push({ no: c.number, t: +T.now.toFixed(1), id: e.id, core: e.core, cat: e.cat, who: e.who, arch: e.arch, emo: e.emo, prot: !!e.protected, kind: e.kind ?? null, ab: !!c.abOwner, title: e.title }); }
      if (c.rage) { let r = raged.get(c); if (!r) { r = { no: c.number, type: c.rage.type, lvl: 0, t: +T.now.toFixed(1), kind: c.event?.kind ?? null, was: c.event?.was ?? null, emo: c.event?.emo }; raged.set(c, r); D.rage.push(r); } r.lvl = Math.max(r.lvl, c.rage.lvl); }
    }
    D.t = T.now; if (++n % 8 === 0 || s.phase !== 'shift') localStorage.setItem('__daily', JSON.stringify(D));
  };
  let pace; Object.defineProperty(window, '__pace', { configurable: true, get: () => pace, set: (T) => {
    pace = T; let mark; Object.defineProperty(T, 'mark', { get: () => () => { look(T); mark(); }, set: (f) => { mark = f; } });
  } });
};

const HOT = /聲音越來越大|理直氣壯|一臉不耐煩/, CRY = /眼眶|快哭/, WARM_CORE = /投餵|送花|記得你生日|客氣等候|最後的溫暖|刷摺聊天/;
const SWEET = /謝謝|辛苦|人不錯|先喝口水|下次還找你|不急|不趕|慢慢來|吃飯|不好做|好準|很棒|五顆星|沒關係/;
const NICE_SCENE = new Set([...JSON.parse(fs.readFileSync(new URL('../src/data/scene-plan.json', import.meta.url))).filter((d) => d.kind === 'nice').map((d) => d.id), 'regular_grandma', 'nurse_sleep', 'peipei_lunch', 'last_one', 'memo_2', 'widow_phone']); // 後面六段跟 pacing.js 的 CALM 一樣
export const classOf = (c) => (c.kind ? { normal: '正常', angel: '天使、開心', invest: '來理財' }[c.kind] : c.cat === '關懷提問與阻詐' ? '關懷提問' : HOT.test(c.emo ?? '') ? '難搞：在生氣' : CRY.test(c.emo ?? '') ? '難搞：在哭' : '難搞：其他');
export function daily(r) {
  const d = JSON.parse(r.store.__daily), on = r.log.filter((l) => l.what.startsWith('▶ scene:')).map((l) => l.t), cast = new Set(on.map((t) => d.cust.filter((c) => !c.ab && !c.kind && c.t >= t - 1 && c.t <= t + 6).sort((a, b) => a.t - b.t)[0])), actor = (c) => cast.has(c), cust = d.cust.filter((c) => !c.ab && !actor(c)).sort((a, b) => a.no - b.no), mix = {}; // 對手戲的人直接上窗口，不算排隊的客人
  for (const c of cust) { const k = classOf(c); mix[k] = (mix[k] ?? 0) + 1; }
  let row = 0, streak = 0; for (const c of cust) { row = HOT.test(c.emo ?? '') ? row + 1 : 0; streak = Math.max(streak, row); }
  const shows = r.spans.filter((x) => String(x.k).startsWith('scene')), pp = d.lines.filter((l) => /珮珮/.test(l[1]) && !shows.some((x) => l[0] >= x.a - 1 && l[0] <= x.b + 1)), tone = {}, unknown = [];
  for (const l of pp) { const t = toneOf(l[2]); tone[t ?? '沒分類'] = (tone[t ?? '沒分類'] ?? 0) + 1; if (!t) unknown.push(l[2]); }
  const L = (re) => r.ledger.filter(([k]) => re.test(k));
  // 正向互動：溫暖的客人在窗口（跟你打招呼、講一句好話算一次）、送你東西、天使在大廳做事、同事幫忙或稱讚、幫人把理財問清楚、溫暖的對手戲
  const kindOf = new Map(d.cust.map((c) => [`A${c.no}`, c.kind])), sweet = new Set(d.lines.filter((l) => /^(normal|angel|invest)$/.test(kindOf.get(l[1]) ?? '') && SWEET.test(l[2])).map((l) => l[1])), first = d.lines.find((l) => { const m = /(A\d+) 號，請到 3 號/.exec(l[2]); return m && kindOf.get(m[1]) === 'angel'; });
  const good = { '客人講一句好話': sweet.size, '送你東西': L(/^(gift|grandma_snack|snack)/).length, '天使在大廳幫忙': L(/^angel_/).length, '珮珮姐幫忙': L(/^pp_(help|ace)/).length, '襄理、阿龍': L(/^(boss|guard)_nice/).length, '理財問清楚': L(/^invest_done/).length, '溫暖的對手戲': shows.filter((x) => NICE_SCENE.has(x.k.slice(6))).length };
  const bad = d.rage.filter((x) => !x.kind); // 奧客：本來就難搞的，加上被你直接弄到翻臉的（was）。旁邊看不下去站起來的好人另外算（kind）
  return { good, warmAt: first ? first[0] / 6.6 : null, mode: r.mode, seed: r.seed, n: cust.length, mix, streak, rage: bad.length, rage3: bad.filter((x) => x.lvl >= 3).length, rage4: bad.filter((x) => x.lvl >= 4).length, snapped: bad.filter((x) => x.was).length, niceRage: d.rage.length - bad.length, hits: L(/^rage_hit/).length, inside: L(/^rage_3$/).length, called: L(/^boss_out/).length,
    lines: d.lines.length, peipei: pp.length, tone, unknown, help: L(/^pp_help|^peipei_(cover|takeover|gift|warn)|^coworker_help/).map(([k, t]) => `${k}　${t}`), ace: L(/^pp_ace/).length, angel: L(/^angel_/).map(([k, t]) => `${k}　${t}`), hurt: L(/^nice_/).length,
    boss: d.lines.filter((l) => /襄理/.test(l[1])).length, guard: d.lines.filter((l) => /阿龍/.test(l[1])).length, served: r.served, scenes: r.spans.filter((x) => /^scene:/.test(x.k)).map((x) => x.k.slice(6)), min: d.t / 60, errors: r.errors };
}
const avg = (a) => a.reduce((n, x) => n + x, 0) / Math.max(1, a.length), f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
export function summary(D) {
  const all = D.reduce((n, d) => n + d.n, 0), pct = (k) => `${(D.reduce((n, d) => n + (d.mix[k] ?? 0), 0) / all * 100).toFixed(0)}%`, S = (f) => D.reduce((n, d) => n + f(d), 0), sum = (k) => S((d) => d.tone[k] ?? 0), pp = S((d) => d.peipei);
  return { 局數: D.length, '每局來幾位客人': f1(all / D.length), ...Object.fromEntries(['正常', '天使、開心', '來理財', '關懷提問', '難搞：在生氣', '難搞：在哭', '難搞：其他'].map((k) => [k, pct(k)])),
    '最長連續生氣幾位（最大／平均）': `${Math.max(...D.map((d) => d.streak))}／${f1(avg(D.map((d) => d.streak)))}`, '奧客發作（每局幾位）': f1(avg(D.map((d) => d.rage))), '　其中本來正常、被你弄到翻臉': f1(avg(D.map((d) => d.snapped))), '　真的衝進櫃檯': f1(avg(D.map((d) => d.inside))), '　想衝進來（第 3 級以上，含被擋在外面的）': `${f1(avg(D.map((d) => d.rage3)))}（${(S((d) => d.rage3) / Math.max(1, S((d) => d.rage)) * 100).toFixed(0)}%）`, '　到你面前動手（第 4 級）': `${f1(avg(D.map((d) => d.rage4)))}（${(S((d) => d.rage4) / Math.max(1, S((d) => d.rage)) * 100).toFixed(0)}%）`, '好人看不下去站出來': f1(avg(D.map((d) => d.niceRage))), '你被打到幾次': f1(avg(D.map((d) => d.hits))), '襄理被叫出來': f1(avg(D.map((d) => d.called))),
    '天使在大廳做事（每局）': f1(avg(D.map((d) => d.angel.length))), '珮珮姐幫忙（每局平均／最少）': `${f1(avg(D.map((d) => d.help.length)))}／${Math.min(...D.map((d) => d.help.length))}`, '小型迴光返照（局）': D.filter((d) => d.ace).length,
    '珮珮姐開口（每局，不含對手戲）': f1(pp / D.length), '珮珮姐：嫌你／中性／關心': ['嫌', '中', '關'].map((k) => `${sum(k)}（${(sum(k) / Math.max(1, pp) * 100).toFixed(0)}%）`).join('／') + (sum('沒分類') ? `，沒分類 ${sum('沒分類')}` : ''), '全場開口（每局）': f1(S((d) => d.lines) / D.length), '每分鐘幾句': f1(S((d) => d.lines) / S((d) => d.min)),
    '正向互動（每局）': f1(avg(D.map((d) => Object.values(d.good).reduce((a, b) => a + b, 0)))), ...Object.fromEntries(Object.keys(D[0].good).map((k) => [`　${k}`, f1(avg(D.map((d) => d.good[k])))])), '第一位溫暖的客人幾點到窗口（最晚）': ((m) => `14:${String(Math.floor(m)).padStart(2, '0')}`)(Math.max(...D.map((d) => d.warmAt ?? 99))), '14:15 前沒遇到的局數': D.filter((d) => !(d.warmAt <= 15)).length,
    '每局辦幾位': f1(avg(D.map((d) => d.served))), '頁面錯誤': S((d) => d.errors.length) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2).filter((a) => a !== '--check'), check = process.argv.includes('--check'), opt = (k, d = null) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
  const runs = +opt('--runs', 12), first = +opt('--first', 1), jobs = +opt('--jobs', 2), json = opt('--json'), from = opt('--from'), query = opt('--query', ''), base = args[0] ?? 'http://localhost:5173/';
  let rs = [];
  if (from) rs = from.split(',').flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
  else {
    const todo = Array.from({ length: runs }, (_, i) => [(first + i) % 2 ? 'calm' : 'wild', first + i]), browser = await launch();
    await Promise.all(Array.from({ length: jobs }, async () => { while (todo.length) { const [m, n] = todo.shift(), r = await run(browser, base, m, n, { query, setup }); rs.push(r); const d = daily(r); console.log(`${m} #${n}：${d.n} 位，${Object.entries(d.mix).map(([k, v]) => `${k} ${v}`).join('、')}；連續生氣 ${d.streak}；發作 ${d.rage}（拍桌 ${d.rage2}、闖 ${d.rage3}）；珮珮姐 ${d.peipei} 句、幫忙 ${d.help.length}；天使 ${d.angel.length}；對手戲 ${d.scenes.join(' ')}${d.errors.length ? '　錯誤：' + d.errors.slice(0, 3).join('｜') : ''}`); } }));
    await browser.close();
    rs.sort((a, b) => (a.mode > b.mode ? 1 : a.mode < b.mode ? -1 : a.seed - b.seed));
    if (json) fs.writeFileSync(json, JSON.stringify(rs));
  }
  const D = rs.map(daily), T = { 全部: summary(D), 正常辦: summary(D.filter((d) => d.mode === 'calm')), 邊辦邊鬧: summary(D.filter((d) => d.mode === 'wild')) }, cols = Object.keys(T);
  console.log(`\n| 項目 | ${cols.join(' | ')} |\n|---|${cols.map(() => '---').join('|')}|`); for (const k of Object.keys(T.全部)) console.log(`| ${k} | ${cols.map((c) => T[c][k]).join(' | ')} |`);
  if (check) {
    const wild = D.filter((d) => d.mode === 'wild'), per = avg(wild.map((d) => d.rage)), all = D.reduce((n, d) => n + d.rage, 0), four = D.reduce((n, d) => n + d.rage4, 0), nice = D.reduce((n, d) => n + d.niceRage, 0), errs = D.reduce((n, d) => n + d.errors.length, 0);
    for (const [ok, text] of [[per >= 13, `奧客：邊辦邊鬧每班發作 ${per.toFixed(1)} 次（要 13）`], [four / all >= 0.41, `奧客：發作到第 4 級 ${(four / all * 100).toFixed(1)}%（${four}/${all}，要 41% 以上）`], [!errs, `頁面錯誤 ${errs}`]]) { console.log(`${ok ? '✓' : '✗'} ${text}`); if (!ok) process.exitCode = 1; }
    console.log(`另外算：站出來替好人出頭的 ${nice} 次，${D.length} 局`);
  }
  const un = [...new Set(D.flatMap((d) => d.unknown))]; if (un.length) console.log(`珮珮姐沒分類的句子 ${un.length} 句：\n  ${un.join('\n  ')}`);
}
