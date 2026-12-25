// 保釋過場（bail.js）的檢查：回來乾不乾淨、略過、暫停、切分頁、轉向、重新開始、太晚被抓、撞上別的事、第二次被抓、襄理請假。
// node tools/bail-test.mjs [url]　ONLY=clean,skip,pause,restart,late,busy,again,phone,chill,rest 只跑哪幾項。遊戲時間自己推，約一分鐘。
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5382/', only = process.env.ONLY?.split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--ignore-gpu-blocklist'] });
let ok = 0, bad = 0;
const check = (name, pass, info = '') => { pass ? ok++ : bad++; console.log(`${pass ? '✓' : '✗'} ${name}${pass && !process.env.VERBOSE ? '' : '　' + JSON.stringify(info)}`); };
async function open(q = '&absurd=none', view = { viewport: { width: 200, height: 360 } }) {
  const page = await browser.newPage(view); page.errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) page.errs.push(e.stack.slice(0, 400)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) page.errs.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 11; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${url}?shot=play&quality=low&greet=off${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.rage && window.__game.shift.police.chase && window.__game.shift.pace, null, { timeout: 60000, polling: 200 });
  await page.evaluate(() => {
    const g = window.__game; g.renderer.render = () => {}; const at0 = g.scene.children.length;
    const T = window.T = {
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      async fresh() { g.startShift(); for (let i = 0; i < 300 && !(g.shift.react.rage && g.shift.pace && g.shift.police.chase && g.shift.react.mayhem.world?.ready); i++) await T.sleep(20); await T.go(1); g.player.keys = {}; g.shift.police.patrols = []; return g.shift; },
      async go(sec, each) { let t = 0; while (t < sec) { g.advance(0.1, 1 / 20); t += 0.1; if (each?.(t)) break; if (Math.round(t * 10) % 10 === 0) await T.sleep(3); } return +t.toFixed(1); },
      kill(n = 1) { const s = g.shift, A = s.react.mayhem.weapons.after, V = g.player.pos.constructor; let k = 0; for (const c of [...s.crowd.list]) { if (k >= n || c.state !== 'waiting' || A.protects({ kind: 'customer', customer: c, person: c.person })) continue; A.hit({ kind: 'customer', customer: c, person: c.person }, { weapon: 'pistol', dmg: 9, zone: 'body', power: 1.5, dir: new V(0, 0, -1), at: c.person.getHeadPosition(new V()) }); if (c.dead) k++; } return k; },
      // 被抓，一路到坐進警車；shot：停在哪一段
      async jail(shot = 'car') { const s = g.shift; s.police.pursue(2, '測試'); await T.go(70, () => s.bail || s.phase === 'ended'); for (let i = 0; i < 3000 && s.bail && s.bail.shot !== shot; i++) { g.advance(0.1, 0.05); } if (s.bail) g.advance(0.7, 0.05); return s.bail?.shot ?? null; },
      async home() { const s = g.shift; return T.go(30, () => !s.bail); },
      // 回來之後，什麼東西沒收乾淨
      dirt() {
        const s = g.shift, P = g.player, pol = s.police, C = pol.chase, A = s.react.mayhem.weapons.after, W = s.react.mayhem.weapons, cam = g.camera, d = [];
        const no = (name, bad, v) => { if (bad) d.push(`${name}：${v ?? ''}`); };
        no('追捕還開著', C.on || C.act || C.locked || C.jailed || pol.chasing, [C.on, !!C.act, !!C.locked]); no('員警', pol.officers.length || pol.present || pol.holding || pol.job, pol.officers.length); no('派出所要來', pol.calls.length || A.cops.state === 'coming' || A.cops.state === 'onsite', A.cops.state);
        no('手銬', document.body.classList.contains('cuffed') || C.cuff?.some((o) => o.parent)); no('不能動', !P.enabled || P.pace !== 1 || P.shotDown || P.stunT > 0, [P.enabled, P.pace, P.stunT]); no('不在位子上', Math.hypot(P.pos.x, P.pos.z - 1.05) > 0.05, [P.pos.x, P.pos.z]);
        no('鏡頭視野', cam.userData.fovOverride !== undefined, cam.userData.fovOverride); no('鏡頭歪', Math.abs(cam.rotation.z) > 0.02 || Math.hypot(cam.position.x - P.pos.x, cam.position.z - P.pos.z) > 0.3 || Math.abs(cam.position.y - 1.62) > 0.1, cam.position.toArray()); no('音量', (g.audio.sceneMix ?? [1, 1]).some((x) => x !== 1), g.audio.sceneMix); no('慢動作', s.timeScale !== 1 || s.slowmo > 0);
        no('對手戲', !!s.sceneplay || !!document.getElementById('sceneSay') || document.body.classList.contains('in-scene') || !!s.director.hold); no('荒唐事件', s.absurd?.active.length, s.absurd?.active.map((e) => e.id)); no('奧客還在發作', s.react.rage.list.length || s.react.rage.busy, s.react.rage.list.length);
        no('窗口還有業務', !!s.svc); no('地上有人', A.corpses.length || A.visible() || s.crowd.list.some((c) => c.dead), A.corpses.length); no('手上有東西', s.held || s.errand); no('武器沒收走', W.cur || !(W.lockT > 0), W.lockT);
        no('同一個位子兩個人', new Set(s.crowd.waiting.map((c) => c.seat)).size !== s.crowd.waiting.length); no('排隊人數', s.crowd.waiting.length < 5, s.crowd.waiting.length); no('襄理', !s.boss.group.visible || s.boss.group.position.z < 1, s.boss.group.position.toArray()); no('珮珮姐', !s.coworker.group.visible);
        no('數字壞掉', ![P.pos.x, P.yaw, P.pitch, s.minutes, ...cam.position.toArray()].every(Number.isFinite));
        return d;
      },
      async close() { const s = g.shift; let stuck = 0, last = s.minutes, call = 0; await T.go(700, (t) => { if (t > call && s.phase === 'shift') { call = t + 4; if (!s.svc || s.svc.arrived) { if (s.svc) s.react.k.endService({}); g.player.onAction('quick:call'); } } if (s.phase === 'shift' && s.minutes <= last) stuck += 0.1; last = s.minutes; return s.phase === 'audit' || s.phase === 'ended'; }); return { phase: s.phase, stuck: +stuck.toFixed(1), kinds: s.ledger.timeline.filter((e) => /police/.test(e.kind)).map((e) => e.kind) }; },
      children: () => g.scene.children.length - at0,
    };
  });
  return page;
}
const clean = (r) => r.dirt.length === 0;
const G = {
  async clean(run) {
    // 窗口還有人的時候被帶走：回到櫃檯那一鏡，上一位的單據、證件、現金不能還擺在桌上
    const d = await run(async () => {
      const g = window.__game, s = await T.fresh(), put = new Set(), all = () => [...put].filter((m) => { let q = m; while (q.parent) q = q.parent; return q === g.scene && m.visible; }).length;
      s.police.pursue(2, '測試'); await T.go(70, () => { if (s.police.chase.act && !s.svc) s.debugArch('uncle'); for (const m of s.dynamic) put.add(m); return s.bail || s.phase === 'ended'; }); const had = all(), svc = !!s.svc; // 被抓的那幾秒還有人站在窗口
      for (let i = 0; i < 3000 && s.bail && s.bail.shot !== 'desk'; i++) g.advance(0.1, 0.05); g.advance(1.5, 0.05); return { had, svc, shot: s.bail?.shot, left: all() };
    });
    check('被帶走時窗口有人：回到櫃檯那一鏡，桌上沒有上一位的東西', d.had > 0 && d.shot === 'desk' && !d.left, d);
    const r = await run(async () => { const s = await T.fresh(), A = s.react.mayhem.weapons.after; const n = T.kill(3); await T.jail(); const m0 = s.minutes, lvl = s.bossHeat, B = s.bail, hurt = () => B.hurt?.dead; const sec = 0.7 + await T.home(); const o = { n, sec, jump: +(s.minutes - m0).toFixed(1), hurt: hurt(), dirt: T.dirt(), note: !!s.note, call: s.svc, boss: [lvl, s.bossHeat], led: s.ledger.timeline.filter((e) => /police_bail|police_arrest/.test(e.kind)).map((e) => `${e.kind}:${e.text}`) };
      const g = window.__game, goal = () => document.getElementById('goalText').textContent; await T.go(0.3); o.goal = goal(); g.player.onAction('quick:call'); o.torn = !s.note && !s.svc; await T.go(0.3); g.player.onAction('quick:call'); await T.go(1); o.called = !!s.svc; o.next = s.phase; return o; });
    check('放倒三位被抓：過場 12～26 秒（每句話講完才換鏡頭）、時鐘往後跳 20 分鐘', r.n === 3 && r.sec >= 12 && r.sec <= 26 && r.jump >= 19.5 && r.jump <= 20.5, r);
    check('旁邊坐的是被你放倒的那位', r.hurt === true, r.hurt); check('回來之後全部乾淨', clean(r), r.dirt);
    check('事件簿記「由襄理具保領回」，襄理火氣上升', r.led.some((x) => /police_bail:.*由襄理具保領回/.test(x)) && r.boss[1] > r.boss[0], [r.led, r.boss]);
    check('先撕「本櫃暫停」，再按一次才叫號', /撕掉/.test(r.goal) && r.torn && r.called, r);
  },
  async skip(run) {
    const r = await run(async () => { const g = window.__game, s = await T.fresh(); T.kill(1); await T.jail(); const B = s.bail; s.tapAt?.(50, 50); g.player.onAction('interact'); let n = 0; const sec = await T.go(20, () => { if (s.bail && B.t > 0.62) { g.player.onAction('throw'); n++; } return !s.bail; }); return { sec, n, log: B.log.join(' '), dirt: T.dirt(), minutes: s.minutes, kids: T.children() }; });
    check('一路點略過：每段只跳一段，回來一樣乾淨', r.sec < 6 && clean(r), r);
  },
  async pick(run) {
    const r = await run(async () => { const g = window.__game, o = []; for (const i of [0, 1, null]) { const s = await T.fresh(); s.police.pursue(2, 'x'); await T.jail('station'); const B = s.bail; await T.go(1.2); const open = !!B.ui?.open; if (i !== null) B.pick(i); await T.home(); o.push([open, B.picked ?? false, T.dirt().length]); } return o; });
    check('員警問話：選第一句、選第二句、不選都走得下去', r.every((x, i) => x[0] && !!x[1] === i < 2 && x[2] === 0), r);
  },
  async pause(run, page) {
    const r = await run(async () => { const g = window.__game, o = []; for (const shot of ['car', 'station', 'boss', 'door', 'desk']) { const s = await T.fresh(); T.kill(1); await T.jail(shot); const B = s.bail, t = B?.t; s.onPause(); g.advance(3, 0.05); const held = g.state() === 'paused' && s.bail === B && Math.abs(B.t - t) < 0.01; document.getElementById('resume').click(); await T.home(); o.push([shot, held, g.state(), T.dirt()]); } return o; });
    check('每一段暫停再繼續：停得住、接得回來、乾淨', r.length === 5 && r.every((x) => x[1] && x[2] === 'play' && !x[3].length), r);
    await run(async () => { await T.fresh(); T.kill(1); await T.jail('station'); });
    await page.setViewportSize({ width: 360, height: 200 }); await page.waitForTimeout(120); const a = await run(() => { const g = window.__game; g.advance(0.2, 0.05); return [g.camera.aspect, g.shift.bail?.shot]; });
    await run(() => T.go(20, () => window.__game.shift.bail?.shot === 'boss')); await page.setViewportSize({ width: 200, height: 360 }); await page.waitForTimeout(120);
    const b = await run(async () => { const g = window.__game; g.advance(0.2, 0.05); const asp = g.camera.aspect; await T.home(); return [asp, T.dirt()]; });
    check('過場中手機轉橫、再轉直：畫面比例跟著變，回來乾淨', a[0] > 1.5 && b[0] < 0.7 && !b[1].length, [a, b]);
    const v = await run(async () => { const g = window.__game, s = await T.fresh(); T.kill(1); await T.jail('station'); Object.defineProperty(document, 'hidden', { value: true, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('blur')); g.advance(1, 0.05); const st = g.state(); delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); document.getElementById('resume')?.click(); await T.home(); return [st, g.state(), T.dirt()]; });
    check('過場中切到別的分頁再回來', v[1] === 'play' && !v[2].length, v);
  },
  async restart(run) {
    const r = await run(async () => { const g = window.__game, o = []; await T.fresh(); const kids = g.scene.children.length; for (const shot of ['car', 'station', 'boss', 'door', 'desk']) { let s = await T.fresh(); T.kill(1); const at = await T.jail(shot); s = await T.fresh(); await T.go(2); o.push([at, !!s.bail, s.phase, !!s.note, s.boss.group.visible, g.player.enabled, g.player.pace, g.camera.userData.fovOverride ?? null, g.audio.sceneMix?.join(), document.body.classList.contains('cuffed'), document.querySelectorAll('#hud > div[style*="inset:0"]').length, s.police.chase.arrests ?? 0]); }
      const s = await T.fresh(); T.kill(1); await T.jail(); await T.home(); await T.go(1); const had = !!s.note; const s2 = await T.fresh(); return { o, had, note: !!s2.note, kids: g.scene.children.length - kids, paper: g.branch.interact.filter((x) => x.userData.interact?.label === '撕掉紙條').length }; });
    check('每一段演到一半重新開始：新的一班是乾淨的', r.o.every((x, i) => x[0] === ['car', 'station', 'boss', 'door', 'desk'][i] && !x[1] && x[2] === 'shift' && !x[3] && x[4] && x[5] && x[6] === 1 && x[7] === null && (!x[8] || x[8] === '1,1') && !x[9] && !x[10] && !x[11]), r.o);
    check('紙條還沒撕就重新開始：紙條不會留到下一班', r.had && !r.note && !r.paper, [r.had, r.note, r.paper]); check('重開六次，場景裡的東西沒有越積越多', r.kids < 40, r.kids);
  },
  async late(run) {
    const r = await run(async () => { const o = {}; for (const [name, m, wait] of [['1455', 895], ['1510', 910], ['1529', 929.2], ['closing', 929.95]]) { const s = await T.fresh(); s.minutes = m - 1.5; if (name === 'closing') { s.minutes = m; } T.kill(1); await T.jail(); const at = +s.minutes.toFixed(1), ph = s.phase; await T.home(); const back = +s.minutes.toFixed(1), dirt = T.dirt().filter((x) => !/^排隊人數/.test(x)), note = !!s.note; await T.go(200, () => s.phase === 'audit' || (name === '1455')); o[name] = { at, ph, back, dirt, note, end: s.phase }; } return o; });
    check('14:55 被抓：扣 20 分鐘，回來繼續上班', Math.abs(r[1455].back - r[1455].at - 20) < 0.6 && r[1455].note && !r[1455].dirt.length, r[1455]);
    check('15:10 被抓：至少留 10 分鐘，回來繼續上班，之後走得到抓帳', r[1510].back > r[1510].at && r[1510].back <= 920.2 && r[1510].note && r[1510].end === 'audit' && !r[1510].dirt.length, r[1510]);
    for (const k of ['1529', 'closing']) check(`${k} 被抓：直接接到打烊，走得到抓帳`, r[k].back >= 930 && !r[k].note && r[k].end === 'audit' && !r[k].dirt.length, r[k]);
  },
  async busy(run) {
    const r = await run(async () => { const g = window.__game, o = {};
      { const s = await T.fresh(), R = s.react.rage; R.only = 'bomb'; const c = s.debugArch('uncle'); await T.go(1); R.add(c, 2); R.only = null; if (c.rage) { c.rage.lvl = 3; c.rage.next = 0; c.rage.limit = 200; } await T.go(8); o.rage0 = R.list.length; await T.jail(); await T.home(); o.rage = T.dirt(); }
      { const s = await T.fresh(); s.absurd.begin('goat'); await T.go(6); o.ab0 = s.absurd.active.length; await T.jail(); await T.home(); o.absurd = T.dirt(); await T.go(3); }
      { const s = await T.fresh(); s.playScene('engineer_8d', { place: true }).catch(() => {}); for (let i = 0; i < 100 && !s.sceneplay?.on; i++) await T.sleep(30); await T.go(3); o.sc0 = !!s.sceneplay?.on; T.kill(2); await T.jail(); await T.home(); o.scene = T.dirt(); }
      { const s = await T.fresh(); s.debugArch('uncle'); await T.go(4); o.svc0 = !!s.svc; await T.jail(); await T.home(); o.svc = T.dirt(); }
      { const s = await T.fresh(); await T.jail(); await T.home(); await T.go(2); const had = !!s.note; s.playScene('engineer_8d', { place: true }).catch(() => {}); for (let i = 0; i < 100 && !s.sceneplay?.on; i++) await T.sleep(30); await T.go(6); o.play = [had, !s.note, !!s.svc]; }
      return o; });
    check('奧客追著你打的時候被抓：回來乾淨', r.rage0 > 0 && !r.rage.length, [r.rage0, r.rage]); check('荒唐事件（山羊）進行中被抓：回來乾淨', r.ab0 > 0 && !r.absurd.length, [r.ab0, r.absurd]);
    check('對手戲進行中被抓：回來乾淨', r.sc0 && !r.scene.length, [r.sc0, r.scene]); check('紙條還沒撕，對手戲的客人就來了：紙條先收掉，業務照開', r.play?.[0] && r.play[1] && r.play[2], r.play); check('窗口正在辦業務被抓：回來乾淨', r.svc0 && !r.svc.length, [r.svc0, r.svc]);
  },
  async guard(run) {
    const r = await run(async () => { const g = window.__game, out = []; const A = () => g.shift.react.mayhem.weapons.after, prot = (c) => A().protects({ kind: 'customer', customer: c, person: c.person });
      const set = [['長輩外表', (c) => { c.person._look = { ...c.person._look, feature: 'elder' }; }], ['抱小孩', (c) => { c.event = { ...c.event, who: '抱小孩的媽媽' }; }], ['移工', (c) => { c.event = { ...c.event, who: '移工' }; }], ['詐騙受害者', (c) => { c.event = { ...c.event, arch: 'scam_victim' }; }], ['一般客人', () => {}]];
      for (const [name, f] of set) { const s = await T.fresh(); const c = s.crowd.list.find((x) => x.state === 'waiting' && !prot(x)); f(c); for (const x of s.crowd.list) x.hits = 0; c.hits = 3; const p = prot(c); await T.jail('station'); out.push([name, p, s.bail?.hurt === c, !!s.bail?.hurt]); await T.home(); }
      { const s = await T.fresh(); const c = s.crowd.list.find((x) => x.state === 'waiting' && !prot(x)); for (const x of s.crowd.list) x.hits = 0; c.hits = 3; c.flattened = true; const B = s.police.chase; await T.jail('station'); out.push(['被丟到躺下的一般客人', false, s.bail?.hurt === c, !!s.bail?.hurt]); await T.home(); }
      return out; });
    check('包紗布的角色不會是長輩、抱小孩、移工、詐騙受害者，改坐路人；一般客人照演', r.slice(0, 4).every((x) => x[1] && !x[3]) && r[4][2] && r[5][2], r);
  },
  async rest(run) {
    const r = await run(async () => { const g = window.__game, s = await T.fresh(), W = s.react.mayhem.weapons, A = W.after; T.kill(3); await T.jail(); await T.home(); let cop = null, lock = null; await T.go(75, (t) => { if (s.police.officers.length) cop ??= t; if (!(W.lockT > 0)) lock ??= t; return false; }); const o = { cop, lock, keeper: A.keeper }; o.close = await T.close(); return o; });
    check('回來 45 秒內員警不會為了舊事上門', r.cop === null || r.cop >= 45, r); check('防身用品被收走，一分鐘上下拿得回來', r.lock > 40 && r.lock < 70, r.lock);
    check('回來之後一路做到打烊，時鐘沒停過', r.close.phase === 'audit' && r.close.stuck < 1, r.close);
  },
  async again(run) {
    const r = await run(async () => { const g = window.__game, s = await T.fresh(); T.kill(1); await T.jail(); await T.home(); await T.go(46); T.kill(1); const said = []; const say = s.voice.say.bind(s.voice); s.voice.say = (l) => { said.push(l.text); return say(l); }; s.police.pursue(2, '又來'); let blind = false, bail = false; const sec = await T.go(80, () => { blind ||= !!s.police.chase.blinds; bail ||= !!s.bail; return s.phase === 'ended'; }); for (let i = 0; i < 100 && g.state() !== 'ending'; i++) await T.sleep(50); return { sec, blind, bail, phase: s.phase, ending: g.ending, text: document.getElementById('panel').innerText.slice(0, 120), said: said.slice(0, 12), arr: s.police.chase.arrests }; });
    check('第二次被抓：員警認得你、襄理關百葉窗、直接進結局', r.phase === 'ended' && r.ending === 'arrested' && r.blind && !r.bail && r.said.some((x) => /又是你/.test(x)), r);
    check('結局文字寫的是第二次', /第二次/.test(r.text), r.text);
  },
  // 手機：回來要撕「本櫃暫停」，紙條和黃圈要在畫面上，手指點黃圈就撕得掉（曾經便利貼叫你撕，鏡頭卻轉去看大廳）
  async phone() {
    const page = await open('&absurd=none', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), run = (f) => page.evaluate(f);
    const a = await run(async () => { const g = window.__game, s = await T.fresh(); T.kill(1); await T.jail(); await T.home(); await T.go(6); const m = s.markScreen; return { note: !!s.note, wait: s.crowd.waiting.length, goal: document.getElementById('goalText').textContent, on: !!m?.onScreen, x: m?.x, y: m?.y, top: m ? document.elementFromPoint(m.x, m.y)?.id : null, yaw: +g.player.yaw.toFixed(2), pitch: +g.player.pitch.toFixed(2) }; });
    check('手機保釋回來 6 秒後，「本櫃暫停」的黃圈在畫面上、沒被介面蓋住', a.note && a.wait && a.on && a.top === 'world', a);
    if (a.on) await page.touchscreen.tap(a.x, a.y); const b = await run(async () => { await T.go(1); return { note: !!window.__game.shift.note, goal: document.getElementById('goalText').textContent }; });
    check('手機：手指點一下黃圈，紙條就撕掉，接著叫你按叫號', !b.note && /叫號/.test(b.goal) && !/暫停/.test(b.goal), b);
    check('手機保釋：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async chill(run) {
    const r = await run(async () => { const s = await T.fresh(); s.bossAway = true; T.kill(1); let bail = false, room = false; for (let i = 0; i < 2; i++) { s.police.pursue(2, '測試'); await T.go(90, () => { bail ||= !!s.bail; room ||= !!s.police.chase.locked; return room && !s.police.chase.locked && !s.police.chase.on; }); await T.go(30); } return { bail, room, phase: s.phase, arr: s.police.chase.arrests ?? 0 }; });
    check('襄理請假：照舊關會議室，不進保釋也不進結局', !r.bail && r.room && r.phase === 'shift' && !r.arr, r);
    // 放你出來、員警正要走的時候被倒在地上的紅龍絆一跤：爬起來要繼續走。以前會回頭又撲倒你一次，可是追捕已經結束，沒有人往下演，手銬和「被抓」一直掛著，整班卡住（chaos-test chill-kill 種子 1）
    const u = await run(async () => { const s = await T.fresh(), C = s.police.chase; s.bossAway = true; T.kill(1); s.police.pursue(2, '測試'); await T.go(90, () => C.locked?.out); const out = !!C.locked?.out, n0 = C.log.length; await T.go(1); const who = C.units.filter((q) => q.st === 'leave'); for (const q of who) C.trip(q, 'trip', 0, 0.6); const down = who.filter((q) => q.st === 'down').length; let again = false; const sec = await T.go(40, () => { again ||= !!C.act; return !C.locked && !C.on && !C.act; }); await T.go(2);
      return { out, down, again, sec, log: C.log.slice(n0), act: C.act?.stage ?? null, on: C.on, left: s.police.officers.length, cuffed: document.body.classList.contains('cuffed'), move: window.__game.player.enabled && window.__game.player.pace === 1 }; });
    check('襄理請假：放你出來之後員警被紅龍絆倒，爬起來繼續走，不會又抓你一次、卡住整班', u.out && u.down > 0 && !u.again && !u.act && !u.on && !u.left && !u.cuffed && u.move, u);
  },
};
const t0 = Date.now(), jobs = Object.keys(G).filter((k) => !only || only.includes(k)), queue = [...jobs];
const lane = async () => { for (let k; (k = queue.shift());) { const page = await open(), run = (f) => page.evaluate(f); try { await G[k](run, page); } catch (e) { check(k + ' 整組', false, e.message.slice(0, 400)); } check(k + '：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close(); } };
await Promise.all(Array.from({ length: +(process.env.JOBS ?? 3) }, lane)); await browser.close();
console.log(`${ok} 通過、${bad} 沒過，${((Date.now() - t0) / 1000).toFixed(0)} 秒`); process.exit(bad ? 1 : 0);
