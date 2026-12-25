// 鏡頭不搶、手感小毛病、開槍後大廳會怕。node tools/turn-test.mjs [baseUrl] [--shots=資料夾] [--only=camera,keys,lunch,skirt,door,cash,hint,fear]
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2), base = argv.find((a) => !a.startsWith('--')) ?? 'http://localhost:5173/', opt = (k) => argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1], shots = opt('shots'), only = opt('only')?.split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: process.env.CHROME ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0, page; const errs = [], check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${typeof info === 'string' ? info : JSON.stringify(info)}`); };
const open = async (phone = false) => {
  await page?.context().close(); page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: shots ? { width: 1120, height: 630 } : { width: 640, height: 360 } })).newPage(); page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errs.push(e.message); });
  await page.goto(`${base}?shot=play&quality=${shots ? 'high' : 'low'}&absurd=none&greet=${phone ? 'off' : 'on'}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.police.chase && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 60000 });
  await page.evaluate(() => {
    const T = window.T = { get g() { return window.__game; }, get s() { return T.g.shift; }, get P() { return T.g.player; }, get W() { return T.s.react.mayhem.weapons; } };
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => T.g.renderer.domElement });
    T.go = (sec, stop = () => false) => { for (let t = 0; t < sec; t += 1 / 30) { T.g.advance(1 / 30, 1 / 30); if (stop(t)) return t; } return null; };
    T.key = (k, up) => dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { key: k, bubbles: true })); T.tap = (k) => { T.key(k); T.key(k, true); };
    T.toasts = []; const h = T.s.hud, old = h.toast.bind(h); h.toast = (t, ...a) => { T.toasts.push(t); return old(t, ...a); };
    T.quiet = () => { T.s.introT = 0; T.s.police.patrols = []; T.W.after.cops.state = 'off'; Object.defineProperty(T.W.after, 'expecting', { configurable: true, get: () => false }); };
    T.quiet(); T.go(0.6);
  });
};
const run = (f, a) => page.evaluate(f, a), want = (k) => !only || only.includes(k);
const snap = async (n) => { if (shots) { await run(() => T.g.renderer.render(T.g.scene, T.g.camera)); await page.screenshot({ path: `${shots}/${n}.png` }); } };

if (want('camera')) { // 自己轉過頭之後 2.5 秒：客人講話、換下一步、好戲都不能把鏡頭帶走
  await open(true);
  const r = await run(() => { const { P, s } = T, o = { moved: [] }; s.nextArrival = 1e9;
    T.tap('1'); T.go(12, () => s.svc?.arrived); T.go(4); o.arrived = !!s.svc?.arrived;
    for (const what of ['guide', 'talk', 'show', 'peek']) { // 每一種搶鏡頭的都試：轉過頭之後馬上叫它帶
      P.look(0.9, 0.1); P.mine(); const y = P.yaw; let worst = 0, first = null;
      if (what === 'guide') P.guide(2.5); if (what === 'talk') s.voice.say({ name: 'A101', text: '不好意思，請問還要多久？', person: s.svc.customer.person, tier: 'A', flow: true }); if (what === 'show') s.react.pace?.show?.(s.boss, 2); if (what === 'peek') s.lastGoalKey = null;
      T.go(6, (t) => { const d = Math.abs(P.yaw - y); if (t < 2.4) worst = Math.max(worst, d); if (d > 0.02) first ??= +t.toFixed(1); return false; });
      o.moved.push([what, +worst.toFixed(3), first]); }
    const y0 = P.yaw; P.look(1.2, 0); P.mine(); P.guide(30); T.go(1.2); o.walk = +Math.abs(P.yaw - (y0 - 1.2)).toFixed(2); return o; });
  check('自己轉頭後 2.5 秒內，鏡頭都沒有自己轉走', r.arrived && r.moved.every((m) => m[1] < 0.02), r); check('過了 2.5 秒，手機還是會帶你看下一步；點「自動前往」馬上走', r.moved.some((m) => m[2] !== null && m[2] >= 2.4), r);
}
if (only ? only.some((k) => k !== 'camera') : true) await open();
if (want('keys')) { // 選項剛跳出來 0.6 秒內按數字：不算選
  const r = await run(() => { const { s } = T, o = {}, ui = () => s.react.greet?.ui; T.tap('1'); T.go(15, () => ui()?.open); o.open = !!ui()?.open; T.tap('2'); o.early = ui().open; T.go(0.3); T.tap('1'); o.mid = ui().open; T.go(0.5); T.tap('2'); T.go(0.1); o.late = ui().open; T.go(8); return o; });
  check('選項跳出來 0.6 秒內數字鍵不算選，之後照常', r.open && r.early && r.mid && !r.late, r);
}
if (want('cash')) {
  const r = await run(() => { const { s, P } = T, a = s.branch.anchors, o = {}; const z = a.drawer.position.z; T.W.cash(); T.go(0.5); o.out = +(a.drawer.position.z - z).toFixed(2); o.grip = a.drawerGrip.position.z - a.drawer.position.z; o.tray = T.W.cashTray.visible; P.pos.set(0.15, 0, 1.5); P.yaw = 0; P.pitch = -0.85; T.g.advance(0.001, 0.001); return o; });
  await snap('cash'); const q = await run(() => { T.go(3); return +(T.s.branch.anchors.drawer.position.z).toFixed(3); }); check('現金抽屜真的拉出來，過一下關回去', r.out > 0.2 && r.tray && Math.abs(q - 0.61) < 0.002, { ...r, closed: q });
}
if (want('hint')) {
  const r = await run(() => { T.W.unlocked = false; T.toasts.length = 0; T.P.pos.set(0, 0, 1.05); T.tap('h'); T.go(0.2); const near = T.toasts.slice(), glow = T.W.drawerFront.material.emissive.getHex(); T.P.pos.set(-6, 0, 1.4); T.toasts.length = 0; T.tap('h'); T.go(3); return { near, far: T.toasts, glow, off: T.W.drawerFront.material.emissive.getHex() }; });
  check('沒開過抽屜按 H：說在哪裡，抽屜會閃', /綠色抽屜/.test(r.near[0]) && /回座位/.test(r.far[0]) && r.glow > 0 && r.off === 0, r);
}
if (want('skirt')) { // 正對著椅子、桌子一直按 W：自己繞過去
  const r = await run(() => { const { P, s } = T, out = []; for (const [n, x, z, yaw, goal] of [['椅子往大門', 0, -5.2, 0, -11], ['椅子往櫃檯', 0, -12.4, Math.PI, -4.6], ['左邊椅子', -1.6, -5.2, 0, -11], ['右邊椅子', 1.6, -5.2, 0, -11]]) { P.pos.set(x, 0, z); P.yaw = yaw; P.skirt = null; P.stuckT = 0; T.key('w'); const t = T.go(12, () => (yaw ? P.pos.z > goal : P.pos.z < goal)); T.key('w', true); out.push([n, t === null ? null : +t.toFixed(1), P.yaw === yaw, +P.pos.x.toFixed(1), +P.pos.z.toFixed(1)]); }
    P.pos.set(0, 0, 1.05); P.yaw = 0; T.key('w'); T.go(3); T.key('w', true); out.push(['在座位按 W', P.pos.z > 0.7 ? 0 : null, true, +P.pos.x.toFixed(1)]); return out; });
  check('椅子擋著按 W：8 秒內繞過去，鏡頭不動；座位前不會亂走', r.every((x) => x[1] !== null && x[1] < 8 && x[2]) && Math.abs(r[4][3]) < 0.2, r);
}
if (want('door')) {
  const r = await run(() => { const { P } = T, o = []; for (const x of [0, -5, 5]) { T.toasts.length = 0; T.s.police.chase.run.edgeAt = 0; P.pos.set(x, 0, -13); P.yaw = 0; T.key('w'); T.go(1.5); T.key('w', true); o.push(T.toasts.find((t) => /不能走出去/.test(t)) ? 1 : 0); } T.toasts.length = 0; P.pos.set(0, 0, -13); T.key('w'); T.go(4); T.key('w', true); return { o, again: T.toasts.length }; });
  check('走到大門、落地窗：說為什麼出不去，不會一直洗', r.o.every(Boolean) && r.again <= 1, r); await snap('door');
}
if (want('lunch')) {
  const r = await run(() => { const { s, P } = T, L = s.lunch, o = {}; P.pos.copy(L.P.spot); P.yaw = -2.2; s.bossState = 'patrol_wait'; s.boss.group.position.set(0.1, 0, 2.6); s.bossWalker.path = []; L.temp = 'hot'; L.hotT = 60; L.opened = true; T.go(4); const g = s.boss.group.position; o.far = +Math.hypot(g.x - P.pos.x, g.z - P.pos.z).toFixed(2);
    g.set(0.55, 0, 3.55); s.bossWalker.path = [{}]; const b = L.P.bento.getWorldPosition(new P.pos.constructor()); P.yaw = Math.atan2(-(b.x - P.pos.x), -(b.z - P.pos.z)); P.pitch = Math.atan2(b.y - 1.62, Math.hypot(b.x - P.pos.x, b.z - P.pos.z)); s.bossWalker.update = () => {}; T.g.advance(0.03, 0.03); o.hover = s.hover?.id; const n = L.bites; T.tap('e'); T.go(0.5); o.bites = L.bites - n; delete s.bossWalker.update; s.bossWalker.path = []; s.bossState = 'office'; g.copy(s.branch.anchors.bossOffice); return o; });
  check('弄便當時襄理讓開一步；他擋在前面，E 還是吃', r.far > 1.35 && r.hover === 'lunch_bento' && r.bites === 1, r);
}
if (want('fear')) { // 連開三槍：20 秒內大廳和窗口的人都不會站起來講平常的話
  await open();
  const r = await run(() => { const { s, P, W } = T, o = { ok: 0, bad: {}, said: [] }; T.tap('1'); T.go(15, () => s.svc?.arrived); T.go(9); o.svc = !!s.svc?.arrived; const add = s.director.play ?? null; const start = s.voice.play.bind(s.voice); s.voice.play = (x) => { if (T.shotAt !== undefined && x.person) o.said.push([+(W.after.clock - T.shotAt).toFixed(1), x.name, x.text, !!x.fear, s.crowd.list.find((c) => c.person === x.person)?.state ?? '', !!x.speaker && !!s.crowd.list.find((c) => c.person === x.person)?.rage]); return start(x); };
    P.pos.set(0, 0, 1.05); W.debug('equip', 'pistol'); T.go(0.5); for (let i = 0; i < 3; i++) { P.yaw = 0.9; P.pitch = 0.7; W.cd = 0; P.onAction('throw'); T.go(0.6); } T.shotAt = W.after.shotAt; W.debug('equip', null); o.n0 = s.crowd.list.length;
    T.go(19, () => { for (const c of s.crowd.list) { if (!/^(waiting|at_window|visitor)$/.test(c.state) || c.path.length || c.rage || s.react.isFragileCust(c) || c.informing || W.m.bodies.busy(c.person) || W.after.clock - T.shotAt < 1.5) continue; if (/^(cower|hands_up|film|run|beg)$/.test(c.person.action)) o.ok++; else o.bad[`${c.state}:${c.person.action}`] = (o.bad[`${c.state}:${c.person.action}`] ?? 0) + 1; } return false; });
    o.win = s.svc?.customer ? [s.svc.customer.state, s.svc.customer.person.action] : null; o.normal = o.said.filter((x) => !x[3] && x[4] && !x[5]); T.go(9); o.after = {}; for (const c of s.crowd.list) o.after[c.person.action] = (o.after[c.person.action] ?? 0) + 1; o.left = o.n0 - s.crowd.list.length; return o; });
  const n = Object.values(r.bad).reduce((a, b) => a + b, 0); check('開槍後 20 秒內：大廳和窗口的人都蹲著、舉手或往外跑', r.svc && r.ok > 200 && n / (r.ok + n) < 0.02, { ok: r.ok, bad: r.bad, win: r.win, left: r.left }); check('開槍後 20 秒內：沒有人講平常的話', !r.normal.length, r.normal.length ? r.normal : r.said.map((x) => x.slice(0, 3).join(' '))); check('安靜之後會慢慢恢復', !r.after.cower || r.after.cower <= 1, r.after);
}
check('頁面沒有錯誤', !errs.length, errs.slice(0, 3).join('；'));
await browser.close(); process.exit(bad ? 1 : 0);
