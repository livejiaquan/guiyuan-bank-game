// 奧客發作（rage.js）和警察追捕（chase.js）碰在一起的檢查：警察優先，奧客放手、退開、看戲。遊戲時間自己推，約一分鐘。
// node tools/cross-test.mjs [url]　ONLY=arrive,nonew,cuff,war,grab,gift,rest,chill 只跑哪幾項
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5382/', only = process.env.ONLY?.split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--ignore-gpu-blocklist'] });
let ok = 0, bad = 0;
const check = (name, pass, info = '') => { pass ? ok++ : bad++; console.log(`${pass ? '✓' : '✗'} ${name}　${JSON.stringify(info)}`); };
async function open(q = '&absurd=none') {
  const page = await browser.newPage({ viewport: { width: 200, height: 120 } }); page.errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) page.errs.push(e.stack.slice(0, 300)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) page.errs.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 7; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${url}?shot=play&quality=low&greet=off${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.rage && window.__game.shift.police.chase && window.__game.shift.pace, null, { timeout: 90000, polling: 200 });
  await page.evaluate(() => {
    const g = window.__game; g.renderer.render = () => {};
    window.T = {
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      async fresh() { g.startShift(); for (let i = 0; i < 300 && !(g.shift.react.rage && g.shift.pace && g.shift.police.chase && g.shift.react.mayhem.world?.ready); i++) await T.sleep(20); await T.go(1); g.player.keys = {}; return g.shift; },
      async go(sec, each) { let t = 0; while (t < sec) { g.advance(0.1, 1 / 20); t += 0.1; if (each?.(t)) break; if (Math.round(t * 10) % 10 === 0) await T.sleep(8); } return +t.toFixed(1); },
      // 一位正在櫃檯裡追著你打的客人
      async mad(s, type = 'bomb') { const R = s.react.rage; R.only = type; const c = s.debugArch('uncle'); await T.go(1); R.add(c, 2); R.only = null; const r = c.rage; r.lvl = 3; r.vault = false; r.next = 0; r.limit = 200; await T.go(25, () => r.close); return [R, c, r]; },
      dist: (c) => Math.hypot(c.pos.x - g.player.pos.x, c.pos.z - g.player.pos.z),
    };
  });
  return page;
}
const G = {
  async arrive(run) {
    const r = await run(async () => { const s = await T.fresh(), [R, c, r] = await T.mad(s), C = s.police.chase; const before = r.mode; s.police.pursue(2, '測試'); await T.go(20, () => C.inside); const hits = R.stats.hits; await T.go(0.3); const mode = r.mode, stun = s.player.stunT; let near = 9; await T.go(2.5); await T.go(4, () => { if (r.mode === 'watch' && !c.path.length) near = Math.min(near, T.dist(c)); }); return { before, mode, stun, hits: R.stats.hits - hits, aside: s.ledger.count('police_aside'), y: c.pos.y, near: +near.toFixed(2) }; });
    check('他在櫃檯裡打你，員警進門：放手、退開，之後不再打到你', r.before === 'war' && r.mode === 'watch' && r.stun <= 0 && r.hits === 0 && r.aside === 1 && r.y === 0, r);
  },
  async nonew(run) {
    const r = await run(async () => { const s = await T.fresh(), R = s.react.rage, g = window.__game; /* 場上現在多半是不會發作的好人：自己放三位惹得起的進來 */ const hot = s.deck.events.filter((e) => !e.kind && !e.protected && e.arch === 'uncle' && e.cat !== '關懷提問與阻詐' && !/眼眶|快哭/.test(e.emo ?? '')); for (let i = 0; i < 3; i++) s.crowd.arrive({ ...hot[i] }); await T.go(12); s.police.pursue(2, '測試'); await T.go(0.5); const L = s.crowd.list.filter((c) => hot.slice(0, 3).some((e) => e.id === c.event.id) && R.can(c)); for (const c of L) { R.only = 'bomb'; R.add(c, 2); if (c.rage) { c.rage.lvl = 3; c.rage.next = 0; } } let war = 0, inn = 0; await T.go(30, (t) => { g.player.keys = t % 6 < 3 ? { d: true } : { a: true }; war = Math.max(war, R.list.filter((x) => x.mode === 'war').length); inn = Math.max(inn, L.filter((c) => c.pos.z > 0.68).length); }); g.player.keys = {}; return { n: L.length, war, inn, modes: L.map((c) => c.rage?.mode ?? c.rageEnd ?? c.state) }; });
    check('你被警察追的時候，沒有新的奧客衝進櫃檯', r.n >= 2 && r.war === 0 && r.inn === 0, r);
  },
  async cuff(run) {
    const r = await run(async () => { const s = await T.fresh(), [R, c, r] = await T.mad(s), C = s.police.chase; s.police.pursue(2, '測試'); await T.go(25, () => C.act); const hits = R.stats.hits; let swing = 0; const acts = new Set(); const sec = await T.go(40, () => { if (r.swing || r.mode === 'war') swing++; acts.add(c.person.action); return (s.phase === 'ended' || !!s.bail); }); return { sec, swing, hits: R.stats.hits - hits, stun: s.player.stunT, acts: [...acts], phase: s.bail ? 'bail' : s.phase, end: s.endKind ?? null }; });
    check('你被銬走：正在打你的人停手看戲，照樣被帶走（進保釋過場）', r.swing === 0 && r.hits === 0 && r.phase === 'bail' && r.sec < 25, r);
  },
  async war(run) {
    const r = await run(async () => { const s = await T.fresh(), R = s.react.rage; const c = s.debugArch('uncle'); await T.go(1); s.react.k.endService({ stay: true }); s.police.pursue(2, '測試'); await T.go(20, () => s.police.chase.inside); R.only = 'bomb'; R.war(c, '高先生'); R.only = null; let war = 0; await T.go(6, () => { if (c.rage?.mode === 'war') war++; }); return { war, mode: c.rage?.mode ?? c.rageEnd, z: +c.pos.z.toFixed(1) }; });
    check('對手戲 war_ 收場，警察正好在場：他不動手，退開看', r.war === 0 && /watch|police/.test(r.mode), r);
    const q = await run(async () => { const s = await T.fresh(), R = s.react.rage; const c = s.debugArch('uncle'); await T.go(1); s.react.k.endService({ stay: true }); R.only = 'bomb'; /* 不指定會抽到「打了就跑」那種：他看到警察就溜，不留下來看 */ R.war(c, '高先生'); R.only = null; await T.go(9); const was = c.rage?.mode; s.police.pursue(2, '測試'); await T.go(20, () => s.police.chase.inside); await T.go(0.4); return { was, mode: c.rage?.mode ?? c.rageEnd }; });
    check('對手戲 war_ 收場先動手，警察才到：一樣放手', q.was === 'war' && /watch|police/.test(q.mode), q);
  },
  async grab(run) {
    const r = await run(async () => { const s = await T.fresh(), [R, c, r] = await T.mad(s), C = s.police.chase; R.force = 'grab'; s.police.pursue(2, '測試'); await T.go(20, () => C.inside); r.mode = 'war'; r.swing = { kind: 'grab', t: 0.1 }; s.player.stunT = 1.1; r.acts.start(c, c.person, 'grab_tie'); R.force = null; await T.go(0.2); const tie = !!r.acts.tie; const mode = r.mode, stun = s.player.stunT; const sec = await T.go(40, () => (s.phase === 'ended' || !!s.bail)); return { tie, mode, stun, sec, phase: s.bail ? 'bail' : s.phase }; });
    check('他揪著你的領帶時警察到：領帶放掉、你站得穩，警察照樣抓人', !r.tie && r.mode === 'watch' && r.stun <= 0 && r.phase === 'bail', r);
    const v = await run(async () => { const s = await T.fresh(), R = s.react.rage; R.only = 'bomb'; const c = s.debugArch('uncle'); await T.go(1); R.add(c, 2); R.only = null; const r = c.rage; r.lvl = 3; r.vault = true; r.next = 0; await T.go(12, () => r.climb); const was = r.climb; const P = s.police; P.pursue(2, '測試'); P.chase.inside = true; await T.go(0.3); const o = { was, mode: r.mode, y: +c.pos.y.toFixed(2), z: +c.pos.z.toFixed(2) }; await T.go(8); return { ...o, y2: +c.pos.y.toFixed(2) }; });
    check('他蹲在櫃檯上時警察到：回到地上，不會卡在檯面', v.was && v.mode === 'watch' && v.y === 0 && v.y2 === 0 && (v.z <= -0.7 || v.z >= 0.9), v);
  },
  async gift(run) {
    const r = await run(async () => { const s = await T.fresh(), [R, c, r] = await T.mad(s), C = s.police.chase; r.limit = 0; const rnd = Math.random; Math.random = () => 0.1; await T.go(0.3); Math.random = rnd; const out = s.bossState, gift = r.gift; s.police.pursue(2, '測試'); C.inside = true; await T.go(8); const boss = s.bossState; const won = c.rageEnd === 'won'; await T.go(60, () => (s.phase === 'ended' || !!s.bail) || !C.on); return { gift, out, boss, won, mode: r.mode, complaint: s.ledger.timeline.filter((e) => /致贈/.test(e.text)).length, state: s.bossState, phase: s.bail ? 'bail' : s.phase }; });
    check('襄理送贈品送到一半，警察到：他不算贏，襄理有地方去', r.gift && !r.won && r.complaint === 0, r);
  },
  async chill(run) {
    const r = await run(async () => { const s = await T.fresh(); s.bossAway = true; const [R, c, r] = await T.mad(s), C = s.police.chase; s.police.pursue(2, '測試'); await T.go(30, () => C.locked); const hits = R.stats.hits; const sec = await T.go(60, () => !C.on && !C.locked && !R.list.includes(r)); await T.go(5); return { sec, hits: R.stats.hits - hits, end: c.rageEnd, left: R.list.filter((x) => x === r).length, others: R.list.filter((x) => x !== r).map((x) => [x.mode, x.lvl, +x.t.toFixed(0)]), /* 放出來以後別的客人照樣可能發作，那是新的 */ enabled: s.player.enabled, pace: s.player.pace, holding: s.police.holding, phase: s.phase, stuck: s.crowd.list.filter((x) => x.pos.z > 0.68).length }; });
    check('襄理請假：關完會議室放出來，看戲的人自己走掉，可以繼續上班', r.end === 'police' && r.hits === 0 && r.left === 0 && r.enabled && !r.holding && r.phase === 'shift' && r.stuck === 0, r);
  },
  async rest(run) {
    const r = await run(async () => { const s = await T.fresh(), p = s.pace; s.bossAway = true; const [R, c, r] = await T.mad(s), C = s.police.chase, seen = []; const note = () => { if (seen.at(-1) !== p.on) seen.push(p.on); }; note(); s.police.pursue(2, '測試'); let endAt = 0; const clear = () => !C.on && !C.locked && C.comeback === null && !R.busy && !s.police.job; await T.go(150, () => { note(); return clear() && s.police.officers.length === 0 && !p.on; }); const rest = +(p.restAt - p.now).toFixed(1); return { seen, rest, off: p.off, busy: R.busy }; });
    check('喘息從兩邊都結束那一刻才開始算（20～35 秒），中間沒有空檔', !r.seen.slice(0, -1).includes(null) && r.rest > 18 && r.rest <= 35.5, r);
  },
};
const t0 = Date.now(), jobs = Object.keys(G).filter((k) => !only || only.includes(k));
const lane = async (L) => { const errs = []; for (const k of L) { const page = await open(k === 'rest' ? '' : undefined); try { await G[k]((f) => page.evaluate(f)); } catch (e) { check(k + ' 整組', false, e.message.slice(0, 300)); } errs.push(...page.errs); await page.close(); } check('沒有錯誤：' + L, !errs.length, errs.slice(0, 3)); };
await Promise.all([0, 1, 2].map((i) => lane(jobs.filter((_, j) => j % 3 === i))).filter(Boolean)); await browser.close();
console.log(`${ok} 通過、${bad} 沒過，${((Date.now() - t0) / 1000).toFixed(0)} 秒`); process.exit(bad ? 1 : 0);
