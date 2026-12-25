// 對話量測：照正常玩法和亂玩各跑幾局，數一班裡面誰講了幾句、多吵、多常被打斷。
//   每分鐘幾句（真實時間的分鐘）、誰講幾句、被打斷幾句、重複幾句、
//   「插嘴」＝窗口客人正在講、或講完 3 秒內，換別人開口。叫號廣播不算重複也不算插嘴。
// 做法：把 rAF 和 setTimeout 換成虛擬時鐘，遊戲用 advance 一格一格推，所以跟機器快慢無關；亂數有固定種子。
//   台詞從 voice.subtitle（真的講出口的那一刻）攔，改版前後都是同一個地方，數字可以直接比。
// node tools/talk-report.mjs [url] [每種玩法幾局=3] [--json 存檔路徑] [--dump 印出每一句]
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; };
const jsonPath = opt('--json'), dump = args.includes('--dump');
const pos = args.filter((a) => !a.startsWith('--'));
const base = pos[0] ?? 'http://localhost:5173/', N = Number(pos[1] ?? 3);

async function run(mode, seed) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 200, height: 120 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((seed) => {
    let a = seed * 7919 + 17;
    Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }, seed);
  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.phase === 'shift' && window.__game.shift.react.mayhem.throwFx !== undefined || window.__game?.shift?.absurd, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const g = window.__game;
    // 虛擬時鐘
    const T = window.__talk = { now: 0, timers: [], lines: [], id: 1e6 };
    window.requestAnimationFrame = () => 0;
    const realClear = window.clearTimeout.bind(window);
    window.setTimeout = (fn, ms = 0, ...a) => { const id = T.id++; T.timers.push({ id, at: T.now + ms / 1000, fn: () => fn(...a) }); return id; };
    window.clearTimeout = (id) => { if (id >= 1e6) T.timers = T.timers.filter((t) => t.id !== id); else realClear(id); };
    // 瀏覽器語音換成假的：照字幕給的秒數「講完」，打斷時收得掉
    let speaking = 0;
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [], pause() {}, resume() {}, cancel() { window.clearTimeout(speaking); }, speak(u) { speaking = window.setTimeout(() => u.onend?.(), (T.lines.at(-1)?.sec ?? 2) * 1000); } } });
    const adv = g.advance;
    T.step = (sec) => {
      for (let k = 0; k < Math.round(sec * 20); k++) {
        if (g.state() !== 'play') return;
        T.now += 1 / 20; adv(1 / 20, 1 / 20);
        const due = T.timers.filter((t) => t.at <= T.now);
        if (due.length) { T.timers = T.timers.filter((t) => t.at > T.now); due.forEach((t) => t.fn()); }
      }
    };
    g.startShift();
    const s = g.shift, sub = s.voice.subtitle;
    s.voice.subtitle = (who, text, sec, ...a) => {
      const c = s.svc?.arrived ? s.svc.customer : null;
      T.lines.push({ t: +T.now.toFixed(2), who: who || '（旁白）', text, sec, cust: !!c && (who === `A${c.number}` || who === c.label), at: s.minutes });
      return sub(who, text, sec, ...a);
    };
  });
  await page.waitForTimeout(500);
  for (let i = 0; i < 1500; i++) {
    const done = await page.evaluate(async (mode) => {
      const g = window.__game, s = g.shift, P = g.player, T = window.__talk, V = P.pos.constructor;
      const look = (q) => { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); };
      const use = () => { T.step(0.07); const id = s.hover?.id; P.onAction('use'); if (id === 'counter_machine' || id === 'cash') P.onAction('useRelease'); };
      for (let k = 0; k < 4; k++) {
        if (g.state() !== 'play' || s.phase === 'ended' || s.phase === 'audit') return true;
        const svc = s.svc, r = mode === 'wild' ? Math.random() : 1;
        if (r < 0.14) { // 丟人
          const ppl = [s.coworker, s.guard, ...s.crowd.list.filter((c) => c.state !== 'outside').map((c) => c.person)], who = svc?.arrived && Math.random() < 0.35 ? svc.customer.person : ppl[Math.floor(Math.random() * ppl.length)];
          const h = who.getHeadPosition(new V()); P.pos.set(Math.max(-7, Math.min(7, h.x)) + 0.4, 0, h.z > 0 ? 1.2 : Math.min(-1, h.z + 2.5));
          look(h); T.step(0.07); P.onAction('throw'); T.step(3); P.pos.set(0, 0, 1.05); continue;
        }
        if (r < 0.17 && svc?.arrived) { P.pos.set(0, 0, 2.8); T.step(9); continue; }
        if (r < 0.2) { P.onAction('mic'); T.step(4); continue; }
        if (r < 0.24) { const w = s.crowd.waiting[0]; if (w) { P.pos.set(w.pos.x + 1.2, 0, Math.min(-1.2, w.pos.z + 0.6)); look(w.pos.clone().setY(1.5)); T.step(3); P.pos.set(0, 0, 1.05); } continue; }
        const t = P.autoTarget;
        if (!t || (svc && !svc.arrived) || (!svc && !s.crowd.waiting.length && !s.errand)) { T.step(0.5); continue; }
        for (let h = 0, q = t; h < 16 && q; h++, q = P.autoTarget) { const d = Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z); P.pos.x = q.pos.x; P.pos.z = q.pos.z; if (d < 0.3) break; T.step(Math.min(8, d / 2.6)); }
        if (t.pick) t.look = t.pick[+(!!(s.svc?.flaw || s.svc?.verdict) === Math.random() < 0.8)]; /* 要自己決定的那一步：八成選對 */ if (t.look) look(t.look);
        use(); T.step(2.5);
      }
      await null;
      return false;
    }, mode);
    if (done) break;
  }
  const out = await page.evaluate(() => { const T = window.__talk, s = window.__game.shift; return { lines: T.lines, now: T.now, end: s.minutes, ending: window.__game.ending, stats: s.voice.director?.stats ?? null }; });
  await browser.close();
  return { mode, seed, errors, ...out };
}

const isCall = (l) => /叫號廣播/.test(l.who), role = (w) => (/珮珮/.test(w) ? '珮珮姐' : /阿龍|警衛/.test(w) ? '警衛' : /襄理/.test(w) ? '襄理' : /警員|員警/.test(w) ? '警察' : /廣播/.test(w) ? '廣播' : /^A\d|衝刺哥/.test(w) ? '客人' : '其他');
function score(r) {
  const L = r.lines, seen = new Map(), by = {}; let cut = 0, dup = 0, barge = 0, quiet = 0, end = -9, custEnd = -9, custWho = '';
  L.forEach((l, i) => {
    const k = l.cust ? '窗口客人' : role(l.who); by[k] = (by[k] ?? 0) + 1;
    const n = L[i + 1]; if (n && n.t < l.t + l.sec - 0.15) { cut++; l.cut = true; }
    if (!isCall(l)) { if (seen.has(l.text)) { dup++; l.dup = true; } seen.set(l.text, 1); }
    if (!l.cust && l.who !== custWho && !isCall(l) && l.t < custEnd + 3) { barge++; l.barge = true; }
    if (l.t - end >= 6) quiet++;
    end = l.t + l.sec; if (l.cust) { custEnd = end; custWho = l.who; }
  });
  const min = r.now / 60;
  return { 玩法: r.mode === 'wild' ? '亂玩' : '正常', 局: r.seed, 分鐘: +min.toFixed(1), 句數: L.length, 每分鐘: +(L.length / min).toFixed(1), 被打斷: cut, 重複: dup, 插嘴: barge, '安靜≥6秒': quiet, 珮珮姐: by.珮珮姐 ?? 0, 珮珮姐佔比: `${(((by.珮珮姐 ?? 0) / Math.max(1, L.length)) * 100).toFixed(0)}%`, by, 結局: r.ending };
}
const jobs = [...Array(N)].flatMap((_, i) => [['normal', i + 1], ['wild', i + 1]]), res = [];
await Promise.all([0, 1, 2].map(async () => { for (let j; (j = jobs.shift());) res.push(await run(...j)); }));
res.sort((a, b) => a.mode.localeCompare(b.mode) || a.seed - b.seed);
const rows = res.map(score), keys = Object.keys(rows[0]).filter((k) => k !== 'by');
console.log(`| ${keys.join(' | ')} |\n|${keys.map(() => '---').join('|')}|`);
for (const r of rows) console.log(`| ${keys.map((k) => r[k]).join(' | ')} |`);
for (const m of ['正常', '亂玩']) {
  const g = rows.filter((r) => r.玩法 === m), S = (k) => g.reduce((a, r) => a + r[k], 0), by = {};
  g.forEach((r) => { for (const k in r.by) by[k] = (by[k] ?? 0) + r.by[k]; });
  console.log(`${m} ${g.length} 局合計：${S('句數')} 句，每分鐘 ${(S('句數') / S('分鐘')).toFixed(1)}，被打斷 ${S('被打斷')}，重複 ${S('重複')}，插嘴 ${S('插嘴')}，珮珮姐 ${(S('珮珮姐') / S('句數') * 100).toFixed(1)}%；${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join('、')}`);
}
const errs = [...new Set(res.flatMap((r) => r.errors))];
console.log('錯誤：', errs.length ? errs.slice(0, 5).join(' / ') : '無');
if (res.some((r) => r.stats)) console.log('總管：', JSON.stringify(res.map((r) => r.stats)));
if (dump) for (const r of res) { console.log(`\n== ${r.mode} ${r.seed}`); for (const l of r.lines) console.log(`${l.t.toFixed(1).padStart(6)} ${l.cut ? '✂' : ' '}${l.dup ? '重' : ' '}${l.barge ? '插' : ' '} ${l.who}：${l.text}`); }
if (jsonPath) fs.writeFileSync(jsonPath, JSON.stringify({ rows, runs: res }, null, 1));
