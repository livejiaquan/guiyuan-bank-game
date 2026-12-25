// 叫號後臉在畫面裡、選項等你選：真的用手指按「叫號」、用鍵盤按 1、用手指點選項。
//   phone／pc：從各種角度叫號，選項出現那一刻客人的臉在畫面裡、沒被螢幕和別人擋住、沒被按鍵和便利貼蓋住；鏡頭不會甩；自己在轉的時候不搶；
//              人不在位子上時不帶鏡頭、也不開演；道謝的時候看得到臉；不會低頭去看叫號機。
//   look：他講話的時候，下一個要點的東西（證件、鍵盤、印章、單據、退件章）跟他的臉一起在畫面裡；三種直式、一種橫式。
//   say：選項等 20 秒以上、最後 5 秒看得出來、從頭到尾不透明；點哪一句講哪一句；從選項上滑過去是轉視角；武器鈕不蓋到選項；等的時候時鐘照走、不插別的事。
// node tools/face-test.mjs [vite 網址] [--only=look,phone,land,pc,say] [--shot=資料夾]
import { chromium } from 'playwright-core';
const base = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5461/', arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const only = arg('only')?.split(','), shot = arg('shot'), t0 = Date.now();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0, n = 0; const errors = [];
const check = (name, ok, info = '') => { n++; if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
async function open(opt, q = '&absurd=none') {
  const ctx = await browser.newContext(opt), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 41; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${base}?shot=play&quality=low&new=1${q}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.greet, null, { timeout: 90000, polling: 200 });
  await page.evaluate(() => {
    const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, log = []; s.endNow = () => {};
    const say = s.voice.say.bind(s.voice); s.voice.say = (o) => { if (o.own) log.push(o.text); return say(o); };
    let ray = null;
    window.T = {
      own: log, hold() { s.minutes = Math.min(s.minutes, 14 * 60 + 12); s.errandCd = 9999; if (s.react.rage) s.react.rage.itched = 99; const H = s.react.daily?.help; if (H) for (const k of ['queue', 'shoo', 'step', 'treat', 'boss', 'tip', 'rescue']) H.n[k] = 9; } /* 大廳有人等到自己火大衝進來、珮珮姐過來幫忙（鏡頭會帶你看她一眼）是另一件事，不要插進來 */,
      go(sec, f, step = 0.05) { for (let i = 0; i < sec / step; i++) { this.hold(); g.advance(step, step); if (f?.()) return true; } return false; },
      // 他的臉在畫面哪裡、多大、有沒有被擋住
      face(person = s.svc?.customer.person) {
        const cam = g.camera; cam.updateMatrixWorld(); g.scene.updateMatrixWorld();
        const h = person.getHeadPosition(new V()), d = h.distanceTo(cam.position), v = h.clone().project(cam), R = 0.15 / d / Math.tan(cam.fov / 114.6) * innerHeight / 2;
        const x = (v.x * 0.5 + 0.5) * innerWidth, y = (0.5 - v.y * 0.5) * innerHeight, o = { x: Math.round(x), y: Math.round(y), R: Math.round(R), in: v.z < 1 && x > R * 0.8 && x < innerWidth - R * 0.8 && y > R && y < innerHeight * 0.72 };
        ray ??= new s.ray.constructor(); ray.camera = cam; let hit = 0; const by = new Set(), all = []; g.scene.traverseVisible((m) => { if (m.isMesh && !m.material?.transparent) { let own = false; for (let q = m; q; q = q.parent) if (q === person.group || q === cam) own = true; if (!own) all.push(m); } });
        for (const [dx, dy] of [[0, 0], [0.07, 0], [-0.07, 0], [0, 0.08], [0, -0.08]]) { const to = h.clone().add(new V(dx, dy, 0)).sub(cam.position), far = to.length(); ray.set(cam.position.clone(), to.normalize()); ray.near = 0.05; ray.far = far - 0.2; const q = ray.intersectObjects(all, false)[0]; if (q) { hit++; by.add(q.object.name || q.object.parent?.name || q.object.userData.interact?.id || q.object.type); } }
        o.blocked = hit; o.by = [...by];
        const box = (e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05 && r.width > 2 ? r : null; };
        o.ui = [...document.querySelectorAll('#sceneSay .say, #goal, #task, #subtitle, #kCall, #wpSwitch, #pops > *')].filter((e) => { const r = box(e); return r && r.left < x + R * 0.7 && r.right > x - R * 0.7 && r.top < y + R * 0.7 && r.bottom > y - R * 0.7; }).map((e) => e.id || e.className);
        return o;
      },
      says: () => [...document.querySelectorAll('#sceneSay.open .say')].filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => { const r = e.getBoundingClientRect(); let o = 1; for (let q = e; q; q = q.parentElement) o *= +getComputedStyle(q).opacity; return { t: e.querySelector('span')?.textContent, x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, top: r.top, b: r.bottom, o: +o.toFixed(2) }; }),
      look(x, z, yaw, pitch) { P.pos.set(x, 0, z); P.yaw = yaw; P.pitch = pitch; P.guideT = P.gazeT = P.guideLater = 0; P.autoTarget = P.watch = null; s.eyes.held = null; },
      clear() { s.react.greet.end(); if (s.svc) s.react.k.endService({}); for (const c of [...s.crowd.list]) if (/leaving/.test(c.state)) s.crowd.remove(c); s.react.presses = []; s.introT = 0;
        const ok = s.deck.events.find((e) => e.arch === 'office' && !e.protected && e.cat !== '關懷提問與阻詐'); for (const c of s.crowd.waiting) if (c.event.protected || c.event.cat === '關懷提問與阻詐' || c.event.arch === 'rusher') c.event = ok; }, // 邊講電話的被騙客人沒有招呼選項，這裡不測他,
      deg: (r) => Math.round(r * 180 / Math.PI),
      // 從現在走到選項出現；順便量鏡頭最快轉多快
      arrive(max = 40) { let fast = 0, y = P.yaw, p = P.pitch; const ok = this.go(max, () => { const d = Math.hypot(Math.atan2(Math.sin(P.yaw - y), Math.cos(P.yaw - y)), P.pitch - p) / 0.05; fast = Math.max(fast, d); y = P.yaw; p = P.pitch; return this.says().length > 0; }); return { ok, fast: this.deg(fast) }; },
    };
    T.go(1);
  });
  return { ctx, page, ev: (fn, a) => page.evaluate(fn, a), wait: (ms) => new Promise((r) => setTimeout(r, ms)), touch: (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] }) };
}
const good = (f) => f.in && f.blocked <= 1 && !f.ui.length, tell = (f) => `臉在 (${f.x}, ${f.y})、半徑 ${f.R}px${f.blocked ? `，被 ${f.by} 擋住 ${f.blocked}/5` : ''}${f.ui.length ? `，被 ${f.ui} 蓋到` : ''}`;
const tap = async (t, x, y) => { await t.touch('touchStart', x, y); await t.wait(30); await t.touch('touchEnd'); };
const mid = (t, sel) => t.ev((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
const snap = async (t, name) => { if (!shot) return; await t.ev(() => window.__game.renderer.render(window.__game.scene, window.__game.camera)); await t.page.screenshot({ path: `${shot}/${name}.png` }); };

async function phone(W = PHONE, L = '手機') {
  const t = await open(W), { ev } = t;
  for (const [i, [name, yaw, pitch, x]] of [['看著大廳', 0, -0.05, 0], ['低頭看桌子', 0.4, -0.7, 0], ['轉去左邊', 1.3, -0.2, 0], ['站歪了（電腦螢幕後面）', 0, -0.1, 0.9], ['往後看茶水間', 3.0, -0.1, 0.2]].entries()) {
    await ev((a) => { T.clear(); T.go(0.3); T.look(a.x, 1.05, a.yaw, a.pitch); }, { x, yaw, pitch });
    await tap(t, ...(await mid(t, '#kCall')));
    const r = await ev(() => ({ svc: !!window.__game.shift.svc, ...T.arrive() })), f = r.ok ? await ev(() => T.face()) : null;
    check(`${L}：${name}的時候叫號，選項出現時看得到臉`, r.svc && r.ok && good(f), f ? `${tell(f)}；鏡頭最快每秒 ${r.fast} 度` : `叫到 ${r.svc}、選項 ${r.ok}`); check(`　鏡頭沒有甩過去`, r.fast <= 150);
    if (i < 2) await snap(t, `arrive-${W.viewport.width}-${i}`);
  }
  if (W !== PHONE) { await scenes(t, L, [['yu_3', 0, 0.6], ['know_who_i_am', 0.9, 0]]); return t.ctx.close(); }
  // 他到的時候手指還在轉：不搶
  await ev(() => { T.clear(); T.go(0.3); T.look(0, 1.05, 0.9, -0.2); }); await tap(t, ...(await mid(t, '#kCall')));
  await t.touch('touchStart', 200, 400); await t.touch('touchMove', 230, 400);
  const y0 = await ev(() => window.__game.player.yaw), a = await ev(() => { const r = T.arrive(); return { ...r, yaw: window.__game.player.yaw }; });
  await t.touch('touchEnd'); check('手機：他走過來的時候我自己在轉視角，鏡頭不搶', a.ok && Math.abs(a.yaw - y0) < 0.01, `${y0.toFixed(2)} → ${a.yaw.toFixed(2)}`);
  const y2 = await ev(() => { T.go(2); return window.__game.player.yaw; }); check('　放手 2 秒內還是不動（player.js 的 MINE 是 2.5 秒）', Math.abs(y2 - a.yaw) < 0.01, `${a.yaw.toFixed(2)} → ${y2.toFixed(2)}`);
  const f2 = await ev(() => { T.go(2.4); return T.face(); }); check('　再過一下才帶過去', good(f2), tell(f2));
  // 辦完：道謝看得到臉，之後不會低頭看叫號機
  const bye = await ev(() => {
    const g = window.__game, s = g.shift, P = g.player; T.clear(); T.go(0.3); T.look(0, 1.05, 0, -0.1); s.debugCall({ safe: true }); s.react.greet.end(); s.svc.steps = ['id', 'give']; s.svc.stepIndex = 1; T.go(3);
    const p = s.svc.customer.person; s.hover = { id: 'customer', obj: p }; g.player.onAction('use'); const done = !s.svc; let see = 0, all = 0, low = 0;
    T.go(1.6, () => { all++; if (T.face(p).in) see++; }, 0.1); const b = s.branch.anchors.callButton.getWorldPosition(new P.pos.constructor());
    T.go(4, () => { const v = b.clone().project(g.camera); if (v.z < 1 && Math.abs(v.x) < 0.5 && Math.abs(v.y) < 0.5) low++; }, 0.1);
    return { done, see, all, low, yaw: T.deg(P.yaw), pitch: T.deg(P.pitch) };
  });
  check('手機：道謝的時候看得到臉', bye.done && bye.see >= bye.all * 0.8, `${bye.see}/${bye.all} 格`); check('手機：客人走了不會低頭去看叫號機', bye.low === 0, `叫號機在畫面中間 ${bye.low} 格；最後看向 ${bye.yaw}／${bye.pitch} 度`);
  // 打倒他：鏡頭留在原地
  const hit = await ev(() => { const g = window.__game, s = g.shift, P = g.player; T.clear(); T.go(0.3); T.look(0, 1.05, 0, -0.1); s.debugCall({ safe: true }); s.react.greet.end(); T.go(3); const c = s.svc.customer; s.react.mayhem.weapons?.debug?.('kill', c); if (s.svc) { c.dead = true; s.react.k.endService({}); } T.go(0.1); const y = P.yaw, p = P.pitch; T.go(1.8); return { moved: T.deg(Math.hypot(P.yaw - y, P.pitch - p)) }; });
  check('手機：打倒客人的瞬間鏡頭不會跑掉', hit.moved < 6, `1.8 秒內轉了 ${hit.moved} 度`);
  // 有人衝進櫃檯從背後推你：看得到是誰；自己正在轉視角就不搶；他倒了提示就收
  for (const mine of [false, true]) {
    const q = mine ? await open(PHONE) : t; // 第二輪開新的一班：同一個人剛鬧過會被架走
    const r = await q.ev((mine) => { const g = window.__game, s = g.shift, P = g.player, R = s.react.rage; s.introT = 0; R.only = 'bomb'; T.clear(); T.go(3); const c = s.debugArch('uncle'); T.go(1); if (s.react.greet?.on) s.react.greet.end(); R.war(c, '高先生');
      const away = () => { P.yaw = Math.atan2(-(c.pos.x - P.pos.x), -(c.pos.z - P.pos.z)) + Math.PI; P.pitch = -0.1; P.guideT = P.guideLater = 0; P.watch = null; if (mine) P.gazeT = 1.5; };
      let k = 0; for (; k < 450 && !(P.stunT > 0); k++) { away(); T.go(0.1); } if (!(P.stunT > 0)) return { none: true, type: c.rage?.type,  mode: c.rage?.mode };
      const y0 = P.yaw; let seen = 0; for (let i = 0; i < 18; i++) { if (mine) P.gazeT = 1.5; T.go(0.1); if (T.face(c.person).in) seen++; }
      const turn = P.yaw - y0, rg = c.rage; let on = null, off = null; if (rg) { rg.mode = 'war'; rg.down = false; on = R.goal()?.goal; rg.down = true; off = R.goal(); }
      R.only = null; return { seen, turn: Math.abs(T.deg(Math.atan2(Math.sin(turn), Math.cos(turn)))), on, off, at: +(k / 10).toFixed(1) }; }, mine);
    if (mine) await q.ctx.close();
    if (mine) check('　自己正在轉視角的時候不搶', !r.none && r.at > 0 && r.turn < 6, JSON.stringify(r)); else { check('手機：從背後被推，鏡頭轉過去看得到是誰', !r.none && r.at > 0 && r.seen >= 5, JSON.stringify(r)); check('　他倒在地上，「他衝進來了」就收掉', !!r.on && !r.off, JSON.stringify(r)); }
  }
  await t.ctx.close();
}
async function scenes(t, label, starts) {
  const { ev } = t;
  for (const [id, x, yaw] of starts) {
    let r, busy = ''; for (let k = 0; k < 4; k++) { r = await ev(async ({ id, x, yaw }) => {
      const g = window.__game, s = g.shift; s.sceneplay?.abort(); T.clear(); T.go(0.5); s.nextArrival = 99; T.look(x, 1.05, yaw, -0.1); let out = null; s.playScene(id).then((o) => { out = o; });
      for (let i = 0; i < 600 && !s.sceneplay && out === null; i++) await new Promise((r) => setTimeout(r, 10));
      let k = 0; const ok = T.go(60, () => T.says().length > 0 || out !== null); return { ok, out, f: s.sceneplay && T.says().length ? T.face(s.sceneplay.p) : null, why: out === 'busy' ? `正在演 ${s.sceneplay && !s.sceneplay.over ? s.sceneplay.def?.id : '沒有'}、襄理 ${s.bossState}` : '' };
    }, { id, x, yaw }); if (r.out !== 'busy') break; busy += `（${r.why}，5 秒後再叫）`; await ev(() => T.go(5)); } // 跟節奏總管一樣：演不了就等 5 秒再叫，最多 4 次
    check(`${label}：對手戲 ${id}（${x ? '站歪了' : '站在位子上'}）選項出現時看得到臉`, !!r.f && good(r.f), (r.f ? tell(r.f) : JSON.stringify(r)) + busy); await snap(t, `scene-${label}-${id}`);
  }
  // 人不在位子上：先不演、鏡頭不動
  const w = await ev(async () => { const g = window.__game, s = g.shift, P = g.player; s.sceneplay?.abort(); T.clear(); T.go(0.5); s.nextArrival = 99; T.look(-2.3, 1.05, 0.4, -0.1); const out = await s.playScene('know_who_i_am'); T.go(3); return { out, yaw: P.yaw }; });
  check(`${label}：人在 2 號那邊，對手戲先不開演、鏡頭不動`, w.out === 'busy' && Math.abs(w.yaw - 0.4) < 0.01, `${w.out}，視角 ${w.yaw.toFixed(2)}`);
  const v = await ev(() => { const s = window.__game.shift, P = window.__game.player; T.clear(); T.look(0, 1.05, 0, 0); s.debugArch('office'); s.react.greet.end(); T.clear(); T.look(0, 1.05, 0, -0.1); P.onAction('quick:call'); T.go(0.3); const had = !!s.svc; T.look(-2.3, 1.05, 0.4, -0.1); const o = T.go(40, () => !!s.svc?.arrived); T.go(1); return { had, o, says: T.says().length, yaw: P.yaw }; });
  check(`${label}：叫了號就走開，他到了也不把鏡頭拉過去`, v.had && v.o && !v.says && Math.abs(v.yaw - 0.4) < 0.01, JSON.stringify(v));
}
async function pc() {
  const t = await open({ viewport: { width: 1280, height: 720 } }), { ev, page } = t;
  // 選項還沒跳出來就按數字：不能變成廣播、立牌子
  await ev(() => { T.clear(); T.go(0.3); T.look(0, 1.05, 0, -0.1); }); await page.keyboard.press('1'); const early = await ev(() => { const s = window.__game.shift; T.own.length = 0; T.go(40, () => s.svc.customer.pos.distanceTo(s.branch.anchors.custSpot) < 2.5); return s.lunch.sign.up; }); await page.keyboard.press('2'); await page.keyboard.press('3'); const late = await ev(() => { T.go(0.3); const s = window.__game.shift; const r = { own: T.own.length, up: s.lunch.sign.up }; T.arrive(); return r; }); check('電腦：選項快出來時按 2、3，不會變成廣播或立牌子', !early && !late.own && !late.up, JSON.stringify(late));
  for (const [name, yaw, pitch] of [['看著桌面', 0.3, -0.6], ['轉去右邊', -1.4, 0]]) {
    await ev((a) => { T.clear(); T.go(0.3); T.look(0, 1.05, a.yaw, a.pitch); }, { yaw, pitch }); await page.keyboard.press('1');
    const r = await ev(() => T.arrive()), f = r.ok ? await ev(() => T.face()) : null;
    check(`電腦：${name}的時候叫號，選項出現時看得到臉`, r.ok && good(f), f ? `${tell(f)}；最快每秒 ${r.fast} 度` : '選項沒出現');
  }
  const sub = await ev(() => { window.__game.hud.subtitle('珮珮姐', '這是一句不在畫面裡的人講的話，測試會不會被按鍵說明蓋住。', 3); const hit = (w) => { const a = document.getElementById('subtitle').getBoundingClientRect(), k = document.getElementById('keys'); return a.width > 0 && getComputedStyle(k).visibility !== 'hidden'; }; return hit(); });
  check('電腦：有字幕的時候，左下角的按鍵說明讓開', !sub);
  await snap(t, 'arrive-pc');
  await scenes(t, '電腦', [['know_who_i_am', 0.9, 0.5], ['yu_3', 0, 0]]);
  await t.ctx.close();
}
async function say() {
  const t = await open(PHONE), { ev } = t;
  const call = async () => { await ev(() => { T.clear(); T.go(0.3); T.look(0, 1.05, 0, -0.1); window.__game.shift.react.greet.end(); }); await tap(t, ...(await mid(t, '#kCall'))); return ev(() => T.arrive().ok); };
  // 點哪一句講哪一句（招呼兩顆、三顆都點過）
  for (let k = 0; k < 6; k++) {
    if (!await call()) { check('選項有出現', false, await ev(() => JSON.stringify({ who: window.__game.shift.svc?.customer.event?.who, arrived: window.__game.shift.svc?.arrived, scene: !!window.__game.shift.sceneplay }))); continue; }
    const S = await ev(() => T.says()), i = k % S.length, want = await ev((i) => { T.own.length = 0; return window.__game.shift.react.greet.list[i][1]; }, i);
    await tap(t, S[i].x, S[i].y); const got = await ev(() => { T.go(0.5); return T.own.slice(); });
    check(`點「${S[i].t}」`, want ? got.length === 1 && got[0] === want : got.length === 0, `說出「${got}」`);
  }
  // 滑過選項
  await call(); { const S = (await ev(() => T.says()))[1], y = await ev(() => { T.own.length = 0; return window.__game.player.yaw; }); await t.touch('touchStart', S.x, S.y); for (let i = 1; i <= 8; i++) await t.touch('touchMove', S.x - i * 14, S.y); await t.touch('touchEnd'); const r = await ev(() => { T.go(0.1); return { yaw: window.__game.player.yaw, own: T.own.length, open: T.says().length }; }); check('從選項上滑過去：轉視角、不算選', Math.abs(r.yaw - y) > 0.2 && !r.own && r.open > 0, JSON.stringify(r)); }
  // 等多久
  await call(); const w = await ev(() => {
    const s = window.__game.shift, o = { min: 1, lastAt: null, at19: 0, over: [], acts: new Set(), small: [] }, m0 = s.minutes; T.own.length = 0; let t = 0;
    const sw = document.getElementById('wpSwitch'); if (sw) sw.classList.remove('hidden');
    s.hold = null; T.hold = () => { s.errandCd = 9999; }; const c = s.svc.customer;
    T.go(34, () => { t += 0.1; const S = T.says(); if (S.length) { o.gone = t; for (const x of S) o.min = Math.min(o.min, x.o); } if (Math.abs(t - 19) < 0.06) o.at19 = S.length; if (S.length && o.lastAt === null && document.querySelector('#sceneSay.last')) o.lastAt = t;
      if (Math.abs(t - 5) < 0.06) { const p = s.pace, q = { off: p.off, plan: p.plan }; Object.assign(p, { off: false, plan: [], restAt: 0 }); o.ask = ['errand', 'patrol', 'ladder'].map((k) => p.ask(k)); p.queue.clear(); p.hold = null; Object.assign(p, q); window.__game.hud.subtitle('珮珮姐', '這是一句不在畫面裡的人講的話，測試字幕會不會跟選項疊在一起。', 3); for (const e of document.querySelectorAll('#hud button:not(.say), #goal, #subtitle')) { const r = e.getBoundingClientRect(), st = getComputedStyle(e); if (st.visibility === 'hidden' || !r.width) continue; for (const x of S) if (r.left < x.r - 1 && r.right > x.l + 1 && r.top < x.b - 1 && r.bottom > x.top + 1) o.over.push(e.id); } }
      if (S.length) o.acts.add(c.person.action); return !S.length && t > 1; }, 0.1);
    o.acts = [...o.acts]; o.clock = +(s.minutes - m0).toFixed(1); o.own = T.own.slice(); T.go(1.5); o.his = s.director.cur?.person === c.person || s.svc?.patience < 1; return o;
  });
  check('招呼：不選就一直等（20 秒以上）', w.at19 > 0 && w.gone > 20, `${w.gone?.toFixed(1)} 秒才收`); check('　最後 5 秒看得出來', w.lastAt > 19 && w.gone - w.lastAt > 4.5 && w.gone - w.lastAt < 5.6, `第 ${w.lastAt?.toFixed(1)} 秒開始`); check('　從頭到尾不透明', w.min >= 0.99, `最淡 ${w.min}`);
  check('　不會替我選第一句', w.own.length === 0 && w.his, `你講了 ${w.own.length} 句`); check('　他等得不耐煩', w.acts.length >= 3, w.acts.join('、')); check('　時鐘照走、不插別的事', w.clock > 0 && w.ask?.every((x) => x === 0), `走了 ${w.clock} 分鐘；跑腿、巡簽、襄理梯子 ${w.ask}`); check('　沒有按鍵壓在選項上', !w.over.length, w.over.join('、'));
  // 對手戲
  const sc = await ev(async () => {
    const g = window.__game, s = g.shift; T.clear(); T.go(0.5); s.nextArrival = 99; T.look(0, 1.05, 0, -0.1); s.playScene('know_who_i_am'); for (let i = 0; i < 600 && !s.sceneplay; i++) await new Promise((r) => setTimeout(r, 10));
    T.go(60, () => s.sceneplay?.phase === 'choose'); const P = s.sceneplay, at = P.at, o = { min: 1, acts: new Set() }; let t = 0; T.go(34, () => { t += 0.1; if (P.at !== at || P.over) return true; const S = T.says(); if (S.length) { o.gone = t; for (const x of S) o.min = Math.min(o.min, x.o); if (o.last == null && document.querySelector('#sceneSay.last')) o.last = t; } o.acts.add(P.p.action); }, 0.1);
    o.acts = [...o.acts]; o.path = P.path.slice(-2); T.go(60, () => P.phase === 'choose' || P.over); o.next = !P.over && P.node.choices.map((c) => c.say); return o;
  });
  check('對手戲：等 20 秒以上才算不講話、不透明、最後 5 秒看得出來', sc.gone > 20 && sc.min >= 0.99 && sc.gone - sc.last > 4.4 && sc.path[0] === '…', `${sc.gone?.toFixed(1)} 秒；最後 ${(sc.gone - sc.last).toFixed(1)} 秒；他 ${sc.acts.join('、')}`);
  if (sc.next) { const S = await ev(() => { T.own.length = 0; return T.says(); }), i = S.length - 1; await tap(t, S[i].x, S[i].y); const got = await ev(() => { T.go(0.6); return T.own[0]; }); check(`對手戲：點最後一句「${S[i].t}」`, got === sc.next[i], `說出「${got}」`); }
  await scenes(t, '手機', [['yu_3', 0, 0.6], ['know_who_i_am', 0.9, 0]]);
  await t.ctx.close();
}
// 手機：他一邊講話，下一個要點的東西就要跟他的臉一起在畫面裡；裝不下的（電話、長手機的點鈔機、矮手機的抽屜）先看他把這一句講完，1 秒內帶到
async function look(W, H, items = ['證件', '鍵盤', '印章', '單據', '退件章', '點鈔機', '電話', '抽屜']) {
  const t = await open({ ...PHONE, viewport: { width: W, height: H } }), { ev } = t, ALL = { 證件: ['id'], 鍵盤: ['computer'], 印章: ['stamp'], 單據: ['stamp', 'stamp'], 退件章: ['stamp', null, true], 點鈔機: ['count'], 電話: ['phone'], 抽屜: ['drawer'] };
  await ev(() => { T.clear(); T.go(0.3); T.look(0, 1.05, 0, -0.1); const c = window.__game.shift.debugCall({ safe: true }); window.__game.shift.react.greet.end(); T.go(4); return !!c; });
  const LINES = ['我跟你說，我今天一早就出門了，公車等了好久。', '這個天氣喔，早上還要穿外套，中午又熱得要命。', '我女兒叫我用手機辦，我哪裡會用那個東西啊。', '隔壁那間麵店今天沒有開，我本來想去吃的。', '你們這裡冷氣開好強，我下次要多帶一件衣服。', '我等一下還要去市場買菜，晚上孫子要回來吃飯。', '上次幫我辦的那個小姐，今天是不是沒有來上班？', '我這個包包是在夜市買的，才三百九，很好用。'];
  for (const [k, name] of items.entries()) {
    const r = await ev(([line0, step, held, pair]) => { // pair：第三位起、單子看完了，核准章和退件章自己選，不指是哪一顆：兩顆都要看得到
      const g = window.__game, s = g.shift, P = g.player, v = s.svc, p = v.customer.person, V = P.pos.constructor, seen2 = (o) => { const q = o.getWorldPosition(new V()).project(g.camera); return q.z < 1 && Math.abs(q.x) < 0.94 && Math.abs(q.y) < 0.94; }, on = () => (pair ? !s.markScreen && [s.branch.anchors.stamp, s.branch.anchors.rejectStamp].every(seen2) : !!s.markScreen?.onScreen), fin = () => { const q = p.getHeadPosition(new V()).project(g.camera); return q.z < 1 && Math.abs(q.x) < 0.9 && q.y < 0.72 && q.y > -0.45; }, cur = () => s.director.cur?.person === p; v.customer.patience = v.patience = 1;
      v.steps = ['ask', step, 'give']; v.stepIndex = 0; v.flaw = null; v.flawState = 'none'; if (!held && s.held) { s.hover = { id: s.held.kind }; P.onAction('use'); s.held = null; P.setHeld(null); } /* 放回印台：準星可能正對著他，直接按會蓋到他額頭上 */ s.eyes.zoom = null; s.director.clear?.(); T.go(6, () => !s.director.cur); T.go(1);
      P.guideT = P.gazeT = 0; P.yaw = 0; P.pitch = -0.2; if (held) { v.stepIndex = 1; T.go(1.5); const m = s.markScreen; P.onTap((m.x / innerWidth) * 2 - 1, 1 - (m.y / innerHeight) * 2, m.x, m.y); P.onAction('useRelease'); T.go(0.2); }
      v.stepIndex = 0; T.go(0.2); s.voice.say({ name: '客人', text: line0, person: p, tier: 'A' }); const said = T.go(8, () => cur() && s.director.cur.text === line0) /* 他可能正在講自己的另一句：等到要量的這一句才開始算 */, line = s.director.cur, y0 = P.yaw, p0 = P.pitch; v.stepIndex = 1; s.s.served = pair ? 2 : 0; v.looked = !!pair;
      let talk = 0, face = 0, both = 0, t = 0, late = 0, first = null, turn = 0; const o = {};
      T.go(9, () => { if (s.director.cur !== line) return true; t += 0.05; talk++; const f = fin(); if (f) face++; if (on()) { first ??= t; if (f) both++; } if (t > 1 && !(on() && f)) late++; turn = Math.max(turn, Math.hypot(P.yaw - y0, P.pitch - p0)); });
      const fit = s.both; let after = 0; const seen = T.go(3, () => { if (on()) return true; after += 0.05; return false; }); T.go(1.5);
      return { said, fit, talk: +(talk * 0.05).toFixed(1), face: +(face / talk).toFixed(2), first, late, turn: T.deg(turn), after: seen ? +after.toFixed(2) : null, stay: on(), f: T.face(p), m: s.markScreen, held: s.held?.kind ?? null, note: document.getElementById('goalText').textContent };
    }, [LINES[k], ...ALL[name]]);
    const L = `${W}×${H}：${name}`, at = r.m ? `東西在 (${Math.round(r.m.x)}, ${Math.round(r.m.y)})` : name === '退件章' ? '兩顆章都不指' : '沒有目標';
    if (r.fit) check(`${L}，他一邊講，1 秒內臉和東西都在畫面裡`, r.said && r.talk > 1.2 && r.face > 0.97 && r.first !== null && r.first <= 1 && !r.late && r.stay && r.f.in, `${r.said ? '' : '他沒開口；'}講了 ${r.talk} 秒，第 ${r.first?.toFixed(2)} 秒看得到；${at}，${tell(r.f)}；「${r.note}」`);
    else check(`${L}離他太遠，講話時看臉、這句講完 1 秒內帶到`, (/點鈔機|電話/.test(name) || name === '抽屜' && H < 700) && r.said && r.talk > 1.2 && r.face > 0.97 && r.turn < 8 && r.after !== null && r.after <= 1 && r.stay, `${r.said ? '' : '他沒開口；'}講了 ${r.talk} 秒，臉在畫面裡 ${Math.round(r.face * 100)}%；講完 ${r.after} 秒看得到；${at}；「${r.note}」`);
  }
  if (items.includes('退件章')) { // 兩樣一起看（日常組：核准章、退件章自己選一個）
    const r = await ev(() => { const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, a = s.branch.anchors, p = s.svc.customer.person; P.guideT = P.gazeT = 0; P.watch = null; P.pos.set(a.playerSpot.x, 0, a.playerSpot.z);
      const at = [a.stamp, a.rejectStamp].map((o) => o.getWorldPosition(new V())), F = s.eyes.frame(at, p.getHeadPosition(new V()), 'pair'); if (!F) return { F };
      const cam = g.camera, keep = cam.fov; cam.position.set(P.pos.x, 1.62, P.pos.z); cam.rotation.order = 'YXZ'; cam.rotation.set(F.pitch, F.yaw, 0); cam.fov = F.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const xy = [...at, p.getHeadPosition(new V())].map((v) => { v.project(cam); return [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)]; }); cam.fov = keep; cam.updateProjectionMatrix(); return { F, xy }; });
    check(`${W}×${H}：核准章、退件章和他的臉一起裝得下`, !!r.F && r.xy.every(([x, y]) => x > 30 && x < W - 30 && y > 130 && y < H - 170), r.F ? `${JSON.stringify(r.xy)}，視野 ${r.F.fov}` : '裝不下');
  }
  await t.ctx.close();
}
const looks = async () => { await Promise.all([look(390, 844), look(360, 640), look(412, 915)]); await look(844, 390, ['證件', '鍵盤', '印章', '單據']); };
const parts = { look: looks, phone, land: () => phone({ ...PHONE, viewport: { width: 844, height: 390 } }, '手機橫式'), pc, say };
await Promise.all(Object.entries(parts).filter(([k]) => !only || only.includes(k)).map(async ([k, f]) => { try { await f(); } catch (e) { check(`${k} 這組跑到一半壞了`, false, e.message.slice(0, 500)); } }));
console.log(`${n - bad}/${n} 通過，${Math.round((Date.now() - t0) / 1000)} 秒${errors.length ? '；錯誤：' + [...new Set(errors)].join('｜') : ''}`);
await browser.close(); process.exit(bad || errors.length ? 1 : 0);
