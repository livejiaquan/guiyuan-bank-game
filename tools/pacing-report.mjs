// 節奏量測：一班裡面「同一時間有幾件事在進行」「兩件大事隔幾秒」，並畫出每一局的時間軸。
// 只看遊戲狀態、不問節奏總管（src/game/pacing.js），所以改版前後量的是同一件事，數字可以直接比。
//   大事：對手戲、荒唐事件、襄理走出來、警察處理事情、家屬上門、15:29 衝刺哥、玩家自己鬧、抓帳
//   小事：外場跑腿、巡簽、珮珮姐離座／把客人推過來、下午茶團購和外送、2 號叫號、閒聊
// 時間是虛擬的（rAF 和 setTimeout 都換掉），跟機器快慢無關；亂數有固定種子。
// node tools/pacing-report.mjs [url] [--runs 10] [--json 存檔] [--svg 時間軸圖] [--title 圖的標題] [--query absurd=none] [--jobs 2]
// 一半照正常玩（calm），一半邊辦邊亂丟（wild）。整班對帳另外有 spam：每隔十幾秒把每個鍵亂按一輪。
import fs from 'node:fs';
import { chromium } from 'playwright-core';

export const LABEL = {
  scene: '對手戲', absurd: '荒唐事件', boss: '襄理走出來', police: '警察處理', family: '家屬上門', rusher: '衝刺哥', chaos: '你在鬧', audit: '抓帳',
  errand: '跑腿', patrol: '巡簽', peipei: '珮珮姐離座或推客人', tea: '下午茶', call2: '2 號叫號', chat: '閒聊',
};
export const BIG = ['scene', 'absurd', 'boss', 'police', 'family', 'rusher', 'chaos', 'audit'];

// 25 秒沒有任何回應就印出頁面停在哪一行、關掉重來一次；連續三次都這樣就當作失敗（不要默默蓋掉遊戲真的當掉的情況）
export async function run(browser, base, mode, seed, o = {}) {
  for (let n = 1; ; n++) {
    const ctx = await browser.newContext({ viewport: { width: 200, height: 120 } }), beat = { t: Date.now() };
    let iv; const stuck = new Promise((_, no) => { iv = setInterval(async () => {
      if (Date.now() - beat.t < 25000) return;
      clearInterval(iv); let at = '（問不到）';
      try { const d = await ctx.newCDPSession(ctx.pages()[0]); await d.send('Debugger.enable'); at = await Promise.race([new Promise((r) => { d.on('Debugger.paused', (e) => r(e.callFrames.slice(0, 6).map((f) => `${f.functionName || '(anon)'}:${f.location.lineNumber}:${f.location.columnNumber}`).join(' < '))); d.send('Debugger.pause'); }), new Promise((r) => setTimeout(r, 4000, '頁面閒著，沒有程式在跑'))]); } catch { /* 頁面已經關了 */ }
      no(new Error(`${mode} #${seed} 25 秒沒回應，停在 ${at}`));
    }, 1000); });
    try { return await Promise.race([play(ctx, beat, base, mode, seed, o), stuck]); } catch (e) { console.log(`  ${e.message.split('\n')[0]}${n < 3 ? '，重跑這一局' : ''}`); if (n >= 3) throw e; } finally { clearInterval(iv); await ctx.close().catch(() => {}); }
  }
}

async function play(ctx, beat, base, mode, seed, { query = '', store = null, setup = null } = {}) {
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(({ seed, store }) => {
    let a = seed * 7919 + 17;
    Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (const [k, v] of Object.entries(store ?? {})) localStorage.setItem(k, v);
  }, { seed, store });
  if (setup) await page.addInitScript(setup);
  await page.goto(`${base}?shot=play&quality=low${query ? '&' + query : ''}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.absurd && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.__game;
    const T = window.__pace = { now: 0, timers: [], id: 1e6, spans: [], open: new Map(), heat: [], chaosT: -99, call2: 0, chat: 0, last: 0, n: 0 };
    window.requestAnimationFrame = () => 0; g.renderer.render = () => {}; // 不用畫，快很多
    const realClear = window.clearTimeout.bind(window);
    window.setTimeout = (fn, ms = 0, ...a) => { const id = T.id++; T.timers.push({ id, at: T.now + ms / 1000, fn: () => fn(...a) }); return id; };
    window.clearTimeout = (id) => { if (id >= 1e6) T.timers = T.timers.filter((t) => t.id !== id); else realClear(id); };
    let speaking = 0, sec = 2;
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [], pause() {}, resume() {}, cancel() { window.clearTimeout(speaking); }, speak(u) { speaking = window.setTimeout(() => u.onend?.(), sec * 1000); } } });
    // 現在有哪些事在進行（只看狀態）
    T.look = () => {
      const s = g.shift, on = new Set(); if (s.phase === 'ended') return on;
      if (s.phase === 'audit') { on.add('audit'); return on; }
      if (s.sceneplay && !s.sceneplay.over) on.add('scene:' + (s.sceneplay.def?.id ?? ''));
      for (const e of s.absurd?.active ?? []) if (!e.over && !e.away && e.state !== 'wait') on.add('absurd:' + e.name);
      if (s.bossState !== 'office' && !['clock', 'scene', 'vault', 'returning'].includes(s.bossState)) on.add('boss');
      const job = s.police.job; if (job && !job.leaving) on.add(job.type === 'patrol' ? 'patrol' : 'police:' + job.type);
      if (s.crowd.list.some((c) => c.state === 'visitor' && /家人/.test(c.label ?? c.who ?? '') )) on.add('family');
      const r = s.rusher; if (r && s.crowd.list.includes(r) && r.state === 'entering') on.add('rusher');
      while (T.last < s.ledger.timeline.length) { const e = s.ledger.timeline[T.last++]; if (/^(throw_hit|hurt|knockdown|stamp|wp_|shot|gun|break|glass|alarm|obj_)/.test(e.kind)) T.heat.push(T.now); }
      T.heat = T.heat.filter((t) => T.now - t < 10);
      if (T.heat.length >= 2) T.chaosT = T.now;
      if (T.now - T.chaosT < 6 || s.react.mayhem.catches?.acts.length || (s.react.rage?.busy && !(s.sceneplay && !s.sceneplay.over))) on.add('chaos'); // rage.busy：奧客發作。對手戲演出中他只在旁邊瞪、不動手（rage.js），所以不算，跟 src/game/pacing.js 的先後順序一樣
      if (s.errand) on.add('errand:' + s.errand.def.id);
      const p = s.peipei; if (['toilet', 'return', 'dumping'].includes(p.state) || p.orphan) on.add('peipei');
      if (p.offer || p.delivery) on.add('tea');
      if (T.now < T.call2) on.add('call2');
      if (T.now < T.chat) on.add('chat');
      return on;
    };
    T.mark = () => {
      const on = T.look();
      for (const [k, t0] of T.open) if (!on.has(k)) { T.spans.push({ k, a: +t0.toFixed(2), b: +T.now.toFixed(2) }); T.open.delete(k); }
      for (const k of on) if (!T.open.has(k)) T.open.set(k, T.now);
    };
    const adv = g.advance;
    T.step = (sec) => {
      for (let k = 0; k < Math.round(sec * 15); k++) {
        if (g.state() !== 'play') return;
        T.now += 1 / 15; adv(1 / 15, 1 / 15);
        const due = T.timers.filter((t) => t.at <= T.now);
        if (due.length) { T.timers = T.timers.filter((t) => t.at > T.now); due.forEach((t) => t.fn()); }
        if (++T.n % 4 === 0) T.mark();
      }
    };
    g.startShift();
    const s = g.shift, sub = s.voice.subtitle;
    s.voice.subtitle = (who, text, n, line, ...a) => {
      sec = n;
      if (/^call2_/.test(line?.key ?? '')) T.call2 = T.now + n; else if (line?.tier === 'C') T.chat = T.now + n;
      return sub(who, text, n, line, ...a);
    };
  });
  // rAF 已經換成假的，waitForFunction 會等不到，自己一次一次問
  for (let i = 0; i < 300 && !await page.evaluate(() => !!(window.__game.shift.absurd && window.__game.shift.react.mayhem.world?.ready)); i++) await new Promise((r) => setTimeout(r, 100));
  for (let i = 0; i < 3000; i++) {
    const done = await page.evaluate((mode) => {
      const g = window.__game, s = g.shift, P = g.player, T = window.__pace, V = P.pos.constructor;
      const look = (q) => { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); };
      const use = () => { T.step(0.07); const id = s.hover?.id; if (id === 'customer' && /stamp/.test(s.held?.kind ?? '')) return; /* 手上拿著章、準星剛好對到客人額頭：正常辦的人不會蓋下去 */ P.onAction('use'); if (id === 'counter_machine' || id === 'cash') P.onAction('useRelease'); };
      for (let k = 0; k < 4; k++) {
        if (g.state() !== 'play' || s.phase === 'ended') { for (let n = 0; n < 40 && g.state() === 'play'; n++) T.step(0.2); return true; }
        const pl = s.sceneplay; // 對手戲：想 2 秒，隨便選一個（十次有一次不講話）。假的那種沒有 phase，站著等它演完
        { const C = s.police?.chase; if (C?.arrests === 1 && !C.bail && !C.pol?.gone && !s.bail && (T.bailWait = (T.bailWait ?? 0) + 1) < 400) { T.step(0.02); return false; } } // 第一次被帶走，交保過場正在下載：一樣等它，不然快轉會直接跳進「被逮捕」的結局
        if (s.pace?.run && !(pl && !pl.over)) { T.step(0.07); return false; } // 劇本正在下載：讓瀏覽器喘口氣，不要讓遊戲時間空跑
        if (pl && !pl.over) { if (pl.phase === 'choose' && pl.think > 2 && T.shy !== pl.path.length) { if (Math.random() < 0.1) T.shy = pl.path.length; else pl.pick(Math.floor(Math.random() * pl.node.choices.length)); } T.step(0.5); continue; }
        // 亂玩的人：每隔一陣子連丟三、四樣，其他時間正常辦
        if (mode === 'wild' && T.now > (T.next ??= 25) && s.phase === 'shift') {
          T.next = T.now + 45 + Math.random() * 30;
          for (let n = 0; n < 4; n++) {
            const L = s.crowd.list.filter((c) => c.state === 'waiting' && !s.react.isFragileCust(c)), c = L[Math.floor(Math.random() * L.length)]; if (!c) break;
            const h = c.person.getHeadPosition(new V()); P.pos.set(Math.max(-6, Math.min(6, h.x + 1)), 0, Math.min(-1.3, h.z + 2.5)); look(h); T.step(0.07); P.onAction('throw'); T.step(2);
          }
          P.pos.set(0, 0, 1.05); continue;
        }
        // 狂按的人：每隔十幾秒把叫號、廣播、暫停、抽屜、2 號、拿、丟全部亂按一輪，其他時間正常辦
        if (mode === 'spam' && T.now > (T.next ??= 12) && s.phase === 'shift') {
          T.next = T.now + 10 + Math.random() * 14;
          for (let n = 0; n < 14; n++) { const k = ['quick:call', 'quick:call', 'quick:call', 'quick:mic', 'quick:pause', 'quick:drawer', 'quick:shove', 'use', 'throw'][Math.floor(Math.random() * 9)]; P.onAction(k); if (k === 'use') P.onAction('useRelease'); T.step(0.12); }
          if (s.paused) P.onAction('quick:pause'); P.pos.set(0, 0, 1.05); continue;
        }
        const svc = s.svc, t = P.autoTarget;
        if (!t || (svc && !svc.arrived) || (!svc && !s.crowd.waiting.length && !s.errand)) { T.step(0.5); continue; }
        for (let h = 0, q = t; h < 16 && q; h++, q = P.autoTarget) { const d = Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z); P.pos.x = q.pos.x; P.pos.z = q.pos.z; if (d < 0.3) break; T.step(Math.min(8, d / 2.6)); }
        if (t.pick) t.look = t.pick[+(!!(s.svc?.flaw || s.svc?.verdict) === Math.random() < 0.8)]; /* 要自己決定的那一步：八成選對 */ if (t.look) look(t.look);
        use(); T.step(2.5);
      }
      return false;
    }, mode);
    beat.t = Date.now();
    if (done) break;
  }
  const out = await page.evaluate(() => {
    const T = window.__pace, s = window.__game.shift; for (const [k, a] of T.open) T.spans.push({ k, a, b: T.now });
    return { spans: T.spans, len: +T.now.toFixed(1), served: s.s.served, ending: window.__game.ending, ledger: s.ledger.timeline.map((e) => [e.kind, e.text]), log: s.pace?.log ?? null, store: { ...localStorage } };
  });
  return { mode, seed, errors, ...out };
}

const kind = (k) => k.split(':')[0], isBig = (k) => BIG.includes(kind(k));
// 同一種大事中間斷不到 1.5 秒算同一件
export function score(r) {
  const big = [];
  for (const x of r.spans.filter((x) => isBig(x.k) && x.b - x.a >= 0.5).sort((a, b) => a.a - b.a)) {
    const same = big.findLast((y) => y.k === x.k); if (same && x.a - same.b < 1.5) same.b = Math.max(same.b, x.b); else big.push({ ...x });
  }
  const small = r.spans.filter((x) => !isBig(x.k));
  let nb = [0, 0, 0, 0], maxB = 0, maxAll = 0, smallIn = 0, small2 = 0, N = 0; const pairs = {};
  for (let t = 0.125; t < r.len; t += 0.25) {
    const b = big.filter((x) => x.a <= t && t < x.b), s = small.filter((x) => x.a <= t && t < x.b); N++;
    nb[Math.min(3, b.length)]++; maxB = Math.max(maxB, b.length); maxAll = Math.max(maxAll, b.length + s.length);
    if (b.length && s.length) smallIn++; if (s.length > 1) small2++;
    if (b.length > 1) { const p = [...new Set(b.map((x) => kind(x.k)))].sort().join('+'); pairs[p] = (pairs[p] ?? 0) + 0.25; }
  }
  // 喘息：從場上最後一件大事結束，到下一件大事開始。疊在一起的算 0 秒；抓帳不算（打烊本來就接著抓帳）
  const gaps = []; let end = null;
  for (const x of big) { if (x.k === 'audit') continue; if (end !== null) gaps.push(+Math.max(0, x.a - end).toFixed(1)); end = Math.max(end ?? 0, x.b); }
  return { big, small, gaps, maxB, maxAll, over: nb[2] + nb[3] ? (nb[2] + nb[3]) / 4 : 0, idle: nb[0] / N, smallIn: smallIn / 4, small2: small2 / 4, pairs };
}
export const median = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
export function table(rs) {
  const S = rs.map(score), sum = (f) => S.reduce((n, x) => n + f(x), 0), avg = (f) => sum(f) / S.length, gaps = S.flatMap((x) => x.gaps), pairs = {};
  for (const x of S) for (const [k, v] of Object.entries(x.pairs)) pairs[k] = (pairs[k] ?? 0) + v;
  return {
    '一局幾秒（平均）': avg((x) => rs[S.indexOf(x)].len).toFixed(0), '一局幾件大事（平均）': avg((x) => x.big.filter((b) => b.k !== 'audit').length).toFixed(1),
    '同時最多幾件大事': Math.max(...S.map((x) => x.maxB)), '兩件以上大事疊在一起（每局秒數）': avg((x) => x.over).toFixed(1),
    '同時最多幾件事（大＋小）': Math.max(...S.map((x) => x.maxAll)), '大事進行時還有小事（每局秒數）': avg((x) => x.smallIn).toFixed(1), '兩件以上小事同時（每局秒數）': avg((x) => x.small2).toFixed(1),
    '兩件大事間隔中位數（秒）': median(gaps), '間隔不到 5 秒的次數': `${gaps.filter((g) => g < 5).length}/${gaps.length}`, '間隔不到 20 秒的次數': `${gaps.filter((g) => g < 20).length}/${gaps.length}`,
    '場上沒有大事的時間': (avg((x) => x.idle) * 100).toFixed(0) + '%', '每局辦幾位（平均）': (rs.reduce((n, r) => n + r.served, 0) / rs.length).toFixed(1),
    '最常疊在一起的': Object.entries(pairs).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k.split('+').map((q) => LABEL[q]).join('＋')} ${v.toFixed(0)}s`).join('、') || '沒有',
  };
}

const COLOR = { scene: '#d2573f', absurd: '#c98a1b', boss: '#6a4fb3', police: '#2f5fb3', family: '#a83e72', rusher: '#2f8f6b', chaos: '#8b8b8b', audit: '#444444' };
export function svg(rs, title) {
  const W = 1180, L = 120, max = Math.max(...rs.map((r) => r.len), 420), x = (t) => L + t / max * (W - L - 20), H = 40;
  const esc = (t) => t.replace(/[&<]/g, (c) => ({ '&': '&amp;', '<': '&lt;' })[c]); let y = 92, o = '';
  for (let t = 0; t <= max; t += 60) o += `<path d="M${x(t)} 84V${92 + rs.length * H}" stroke="#e3e3e0"/><text x="${x(t)}" y="78" text-anchor="middle" class="m">${t / 60} 分</text>`;
  for (const r of rs) {
    const s = score(r), lanes = [];
    o += `<text x="${L - 10}" y="${y + 17}" text-anchor="end">${r.mode === 'wild' ? '邊辦邊鬧' : '正常辦'} ${r.seed}</text><rect x="${x(0)}" y="${y}" width="${x(r.len) - x(0)}" height="${H - 10}" fill="#f4f4f1"/>`;
    for (const b of s.big) { let k = lanes.findIndex((e) => e <= b.a); if (k < 0) k = lanes.length; lanes[k] = b.b; b.lane = k; }
    const h = 22 / Math.max(1, lanes.length);
    for (const b of s.big) o += `<rect x="${x(b.a).toFixed(1)}" y="${(y + b.lane * h).toFixed(1)}" width="${Math.max(2, x(b.b) - x(b.a)).toFixed(1)}" height="${(h - 0.8).toFixed(1)}" fill="${COLOR[kind(b.k)]}"><title>${esc(b.k)} ${b.a.toFixed(0)}–${b.b.toFixed(0)} 秒</title></rect>`;
    for (const b of s.small) o += `<rect x="${x(b.a).toFixed(1)}" y="${y + 24}" width="${Math.max(1.5, x(b.b) - x(b.a)).toFixed(1)}" height="5" fill="#9bb5a5" opacity=".7"><title>${esc(b.k)}</title></rect>`;
    y += H;
  }
  let lx = L; for (const k of BIG) { o += `<rect x="${lx}" y="44" width="12" height="12" fill="${COLOR[k]}"/><text x="${lx + 17}" y="54">${LABEL[k]}</text>`; lx += 34 + LABEL[k].length * 14; }
  o += `<rect x="${lx}" y="48" width="12" height="5" fill="#9bb5a5"/><text x="${lx + 17}" y="54">小事</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y + 10}" width="${W}" height="${y + 10}"><style>text{font:13px "Noto Sans TC","Noto Sans CJK TC",sans-serif;fill:#333}.m{fill:#888}</style><rect width="100%" height="100%" fill="#fff"/><text x="${L}" y="26" style="font-size:17px;font-weight:600">${esc(title)}</text>${o}</svg>`;
}

export const launch = () => chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), opt = (k, d = null) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
  const runs = +opt('--runs', 10), json = opt('--json'), out = opt('--svg'), title = opt('--title', '一班的時間軸'), query = opt('--query', ''), jobs = +opt('--jobs', 2);
  const base = args[0] ?? 'http://localhost:5173/', todo = Array.from({ length: runs }, (_, i) => [i % 2 ? 'wild' : 'calm', i + 1]), rs = [];
  const browser = await launch();
  await Promise.all(Array.from({ length: jobs }, async () => { while (todo.length) { const [m, n] = todo.shift(); const r = await run(browser, base, m, n, { query }); rs.push(r); const s = score(r); console.log(`${m} #${n}：${r.len} 秒，辦 ${r.served} 位，大事 ${s.big.map((b) => `${b.k}@${b.a.toFixed(0)}-${b.b.toFixed(0)}`).join(' ')}，結局 ${JSON.stringify(r.ending)}${r.errors.length ? '　錯誤：' + r.errors.slice(0, 3).join('｜') : ''}`); } }));
  await browser.close();
  rs.sort((a, b) => (a.mode > b.mode ? 1 : a.mode < b.mode ? -1 : a.seed - b.seed));
  const T = Object.fromEntries([['全部', rs], ['正常辦', rs.filter((r) => r.mode === 'calm')], ['邊辦邊鬧', rs.filter((r) => r.mode === 'wild')]].filter(([, l]) => l.length).map(([k, l]) => [k, table(l)]));
  const cols = Object.keys(T); console.log(`\n| 項目 | ${cols.join(' | ')} |\n|---|${cols.map(() => '---').join('|')}|`);
  for (const k of Object.keys(T[cols[0]])) console.log(`| ${k} | ${cols.map((c) => T[c][k]).join(' | ')} |`);
  if (json) fs.writeFileSync(json, JSON.stringify(rs));
  if (out) fs.writeFileSync(out, svg(rs, title));
}
