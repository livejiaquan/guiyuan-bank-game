// 幾條線碰在一起：對手戲（道具、襄理奉上、滿地鈔票）、荒唐事件、奧客發作的當下被警察抓走，看完保釋過場回來要乾乾淨淨；快打烊時被抓要直接接到抓帳。
// 每組一頁，遊戲時間自己推。node tools/mix-test.mjs [vite 網址]　ONLY=line,choose,gift,cash,mess,closing,skip,drag
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', only = process.env.ONLY?.split(','), t0 = Date.now();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let ok = 0, bad = 0;
const check = (name, pass, info) => { pass ? ok++ : bad++; console.log(`${pass ? '✓' : '✗'} ${name}${pass && !process.env.VERBOSE ? '' : '　' + JSON.stringify(info)}`); };
async function open({ start = {}, q = '&absurd=none' } = {}) {
  const page = await (await browser.newContext({ viewport: { width: 195, height: 422 }, hasTouch: true, isMobile: true })).newPage(); page.errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) page.errs.push(e.stack.slice(0, 400)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) page.errs.push(m.text().slice(0, 300)); });
  // 戲直接從某一段開始演：開發伺服器是 scenes/名字.json，打包版是 assets/名字-雜湊.js（裡面寫 start:變數）
  page.want = Object.keys(start); page.cut = new Set();
  for (const [id, node] of Object.entries(start)) await page.route(new RegExp(`/scenes/${id}\\.json|/assets/${id}-[\\w-]+\\.js`), async (r) => {
    const a = await r.fetch(), was = await a.text(); let body = was.replace(/(start\\?"?\s*[:=]\s*\\?")\w+/, `$1${node}`); if (body === was) body = was.replace(/\bstart:[\w$]+(?=[,}])/, `start:"${node}"`);
    if (body !== was) page.cut.add(id); await r.fulfill({ response: a, body });
  });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 23; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${url}?shot=play&quality=low&greet=off${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => { const s = window.__game?.shift; return s?.react?.mayhem?.world?.ready && s.react.rage && s.police.chase && s.pace; }, null, { timeout: 60000, polling: 200 });
  await page.evaluate(() => {
    const g = window.__game; g.renderer.render = () => {}; g.player.pos.set(0, 0, 1.05);
    const T = window.T = {
      get s() { return g.shift; }, sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      async go(sec, until) { let t = 0; while (t < sec) { g.advance(0.1, 0.05); t += 0.1; if (until?.(t)) break; if (Math.round(t * 10) % 10 === 0) await T.sleep(2); } return +t.toFixed(1); },
      async scene(id) { const s = T.s; T.out = null; s.nextArrival = 99; s.police.patrols = []; s.playScene(id, { place: true }).then((o) => { T.out = o; }); for (let i = 0; i < 400 && !s.sceneplay; i++) await T.sleep(10); T.P = s.sceneplay; await T.go(15, () => T.P.on); return T.P; },
      // 員警已經衝到你旁邊：不用等他從門口跑過來，抓到的那一刻就是我們要的那一刻
      async nab() { const s = T.s, C = s.police.chase; s.police.pursue(2, '測試'); let near = 0; await T.go(40, () => { const u = C.units?.find((x) => !['come', 'down'].includes(x.st)) ?? C.units?.[0]; if (u && !C.act) { u.g.x = g.player.pos.x + 0.7; u.g.z = g.player.pos.z + 0.3; near++; } return !!C.act; }); return { act: !!C.act, near }; },
      async jail() { const s = T.s; await T.go(40, () => s.bail || s.phase === 'ended'); return !!s.bail; },
      async home(tap) { const s = T.s; return T.go(40, () => { if (tap && s.bail?.t > 0.65) g.player.onAction('interact'); return !s.bail; }); },
      dirt() {
        const s = T.s, d = [], P = g.player, m = s.react.mayhem, no = (n, bad, v) => { if (bad) d.push(`${n}：${v ?? ''}`); };
        const stray = []; g.scene.traverse((o) => { if (o.userData?.gear || o.userData?.litter) stray.push(o.name || o.type); });
        const staff = { 珮珮姐: s.coworker, 襄理: s.boss, 阿龍: s.guard };
        no('散落物', (m.litter ?? []).some((p) => !p.dead), (m.litter ?? []).filter((p) => !p.dead).length); no('飛行物', m.projectiles.list?.some((p) => !p.dead && p.mesh?.parent && !p.coin), m.projectiles.list?.length);
        no('可以接的東西', m.catches.looseList?.some((p) => !p.dead), m.catches.looseList?.length);
        for (const [n, p] of Object.entries(staff)) { no(`${n}手上還有東西`, !!p.gear, p.gear?.id); no(`${n}還停在動作裡`, /^(stage_|bow|slide)/.test(p.action ?? ''), p.action); no(`${n}身體歪掉`, Math.abs(p.group.rotation.x) > 0.05 || Math.abs(p.group.rotation.z) > 0.05 || p.group.position.y > 0.05, [p.group.rotation.x, p.group.rotation.z, p.group.position.y]); }
        no('禮盒還飄在半空', g.scene.children.some((o) => o === T.gift), 1); no('襄理站在外面', s.boss.group.position.z < 1, s.boss.group.position.toArray()); no('襄理的走路速度沒還', s.bossWalker.speed > 2, s.bossWalker.speed);
        no('對手戲', !!s.sceneplay || !!document.getElementById('sceneSay') || document.body.classList.contains('in-scene') || !!s.director.hold, [!!s.sceneplay, !!s.director.hold]);
        no('對話框', s.director.pack.view.list.some((b) => b.person && !b.person.group.parent), s.director.pack.view.list.map((b) => b.text));
        no('荒唐事件', s.absurd?.active.length, s.absurd?.active.map((e) => e.id)); no('奧客還在發作', s.react.rage.list.length || s.react.rage.busy, s.react.rage.list.length);
        no('追捕', s.police.chasing || s.police.officers.length || s.police.holding, s.police.officers.length); no('窗口還有人', !!s.svc);
        no('視野', g.camera.userData.fovOverride !== undefined, g.camera.userData.fovOverride); no('不能動', !P.enabled || P.pace !== 1, [P.enabled, P.pace]); no('音量', (s.audio.sceneMix ?? [1, 1]).some((x) => x !== 1), s.audio.sceneMix);
        no('數字壞掉', ![P.pos.x, P.yaw, s.minutes, ...g.camera.position.toArray()].every(Number.isFinite));
        return d;
      },
      // 回來之後還玩得下去：撕紙條、叫號、窗口有人
      async again() { const s = T.s; await T.go(0.5); g.player.onAction('quick:call'); await T.go(0.4); g.player.onAction('quick:call'); await T.go(12, () => s.svc?.arrived); return !!s.svc?.arrived; },
      async audit() { const s = T.s; await T.go(60, () => s.phase === 'audit' || s.phase === 'ended'); return s.phase; },
    };
  });
  return page;
}
const kids = `T.kids = () => { let n = 0; window.__game.scene.traverse(() => n++); return n; };`;
const run = (page, f, a) => page.evaluate(`(async (a) => { const g = window.__game, T = window.T; ${kids} return (${f})(g, T, a); })(${JSON.stringify(a ?? null)})`);
// 一般流程：before 演到要的那一刻，抓、坐車、回來、檢查、再叫號
const flow = `async (g, T, a) => {
  const s = T.s, o = {}; const P = await T.scene(a.id); await T.go(40, () => (0, eval)('(' + a.when + ')')(P, s)); o.at = [P.at, P.phase, s.react.mayhem.litter?.length ?? 0, s.sceneplay?.craft.offer?.k ?? null, +s.boss.group.position.z.toFixed(1)];
  if (a.minutes) s.minutes = a.minutes; T.gift = s.sceneplay?.craft.offer?.mesh; o.nab = await T.nab(); o.open = !!s.sceneplay?.on; o.jail = await T.jail(); o.scene = T.out; o.sec = await T.home(a.tap); o.dirt = T.dirt(); o.min = +s.minutes.toFixed(1);
  if (a.minutes) { o.end = await T.audit(); } else o.again = await T.again(); return o; }`;
const good = (r) => r.nab.act && r.jail && r.scene && !r.dirt.length && (r.end ? r.end === 'audit' : r.again);
const LITTER = `(P, s) => (s.react.mayhem.litter?.length ?? 0) >= 12 && P.craft.live.size + P.craft.timers.length < 9`;
const GIFT = `(P, s) => P.craft?.offer?.p === s.boss && s.boss.action === 'stage_offer'`;
const G = {
  async line(p) { const r = await run(p, flow, { id: 'baby', when: `(P) => P.path.length > 1 && P.line && P.lineT > 0.3` }); check('他講到一半你被抓：回來乾淨、叫得到下一位', good(r), r); },
  async choose(p) { const r = await run(p, flow, { id: 'mule_1', when: `(P) => P.phase === 'choose'` }); check('選項開著時被抓', good(r), r); },
  async gift(p) { const r = await run(p, flow, { id: 'know_who_i_am', when: GIFT }); check('襄理九十度奉上時被抓：他手上沒東西、回辦公室', good(r) && r.at[3], r); },
  async cash(p) { const r = await run(p, flow, { id: 'know_who_i_am', when: LITTER }); check('滿地鈔票時被抓：回來地上乾淨', good(r) && r.at[2] >= 12, r); },
  async skip(p) { const r = await run(p, flow, { id: 'foreigner', when: LITTER, tap: true }); check('整包倒出來時被抓、過場一路略過：一樣乾淨', good(r) && r.at[2] >= 8, r); },
  async closing(p) { const o = []; for (const [id, when, min] of [['know_who_i_am', GIFT, 922], ['know_who_i_am', `(P) => P.phase === 'choose' || P.path.length > 1`, 929.6]]) { o.push(await run(p, flow, { id, when, minutes: min })); await run(p, `async (g, T) => { g.startShift(); await T.go(1); for (let i = 0; i < 300 && !(T.s.react.rage && T.s.pace && T.s.police.chase); i++) await T.sleep(20); g.player.pos.set(0, 0, 1.05); }`); }
    check('快打烊被抓（襄理奉上時 15:22、對手戲中 15:29）：直接接到抓帳，不會卡住', o.every(good), o); },
  async mess(p) { // 荒唐事件、奧客發作、對手戲的鈔票全部一起
    const r = await run(p, `async (g, T) => { const s = T.s, o = {}; s.absurd.begin('goat'); await T.go(5); o.ab = s.absurd.active.length; const c = s.debugArch('uncle'); await T.go(1); s.react.rage.add(c, 3); await T.go(3); o.rage = s.react.rage.list.length;
      const all = s.react.mayhem; o.nab = await T.nab(); o.jail = await T.jail(); await T.home(); o.dirt = T.dirt(); o.again = await T.again(); await T.go(10); o.later = T.s.phase; return o; }`);
    check('羊在大廳、奧客在鬧、同時被抓', r.ab && r.rage && r.nab.act && r.jail && !r.dirt.length && r.again && r.later === 'shift', r); },
  async drag(p) { // 第二次被抓：對手戲中，直接進結局；重開一班是乾淨的；場景裡的東西沒有越積越多
    const r = await run(p, `async (g, T) => { let s = T.s; const o = {}; s.police.chase.arrests = 1; await T.scene('know_who_i_am'); await T.go(6); o.nab = await T.nab(); await T.go(60, () => s.phase === 'ended'); o.end = s.phase; o.scene = T.out;
      const fresh = async () => { g.startShift(); s = T.s; for (let i = 0; i < 300 && !(s.react.rage && s.pace && s.police.chase); i++) await T.sleep(20); g.player.pos.set(0, 0, 1.05); await T.go(2); };
      await fresh(); o.dirt = T.dirt(); const k0 = T.kids();
      for (let i = 0; i < 2; i++) { await fresh(); await T.scene('know_who_i_am'); await T.go(12, () => (s.react.mayhem.litter?.length ?? 0) > 10); const nab = await T.nab(), jail = await T.jail(); await T.home(true); (o.runs ??= []).push([nab, jail, s.phase, s.police.chase.arrests, s.police.chase.on, T.P?.at, T.out]); g.player.onAction('quick:call'); await T.go(1); } o.dirt2 = T.dirt().filter((x) => !/^窗口/.test(x)); await fresh();
      o.grow = T.kids() - k0; return o; }`);
    check('第二次被抓：對手戲收掉、進結局、重開乾淨', r.nab.act && r.end === 'ended' && r.scene && !r.dirt.length, r); check('重開、被抓、回來，連續兩輪：場景裡的東西沒有越積越多', r.grow < 260 && r.runs.every((x) => x[1]) && !r.dirt2.length, [r.grow, r.dirt2, r.runs]); },
};
const START = { gift: { know_who_i_am: 'sorry' }, closing: { know_who_i_am: 'sorry' }, cash: { know_who_i_am: 'floor' }, skip: { foreigner: 'bag' }, drag: { know_who_i_am: 'floor' } };
const jobs = Object.keys(G).filter((k) => !only || only.includes(k));
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const k = jobs.shift(), page = await open({ start: START[k], q: k === 'mess' ? '' : undefined }); try { await G[k](page); const miss = page.want.filter((id) => !page.cut.has(id)); if (miss.length) check(`${k}：戲要從指定的那一段開始（沒攔到劇本檔，這組不算數）`, false, miss); } catch (e) { check(`${k} 整組`, false, e.message.slice(0, 400)); } if (page.errs.length) check(`${k} 沒有錯誤`, false, [...new Set(page.errs)].slice(0, 3)); await page.context().close(); } }));
await browser.close(); console.log(`${ok} 通過、${bad} 沒過，${Math.round((Date.now() - t0) / 1000)} 秒`); process.exit(bad ? 1 : 0);
