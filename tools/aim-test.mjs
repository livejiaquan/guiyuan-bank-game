// 射擊習慣：拿槍按住右鍵是瞄準（拉近、準星縮小、放開還原，不會開火），空手右鍵還是丟；玻璃第三槍碎、第二槍打得到後面的人、下一班換新；
// 軋帳時可以拔槍打長腳的 1 元：打不死，跳起來、掉鞋子。node tools/aim-test.mjs [baseUrl] [--shots=資料夾]
import { chromium } from 'playwright-core';
const argv = process.argv.slice(2), base = argv.find((a) => !a.startsWith('--')) ?? 'http://localhost:5173/', shots = argv.find((a) => a.startsWith('--shots='))?.slice(8);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: process.env.CHROME ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: shots ? { width: 1120, height: 630 } : { width: 640, height: 360 } })).newPage(), errs = []; page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errs.push(e.message); });
await page.goto(base + '?shot=play&quality=' + (shots ? 'high' : 'low') + '&absurd=none&greet=off', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.police.chase && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 60000 });
let bad = 0; const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${typeof info === 'string' ? info : JSON.stringify(info)}`); };
await page.evaluate(() => {
  const T = window.T = { get g() { return window.__game; }, get s() { return T.g.shift; }, get P() { return T.g.player; }, get W() { return T.s.react.mayhem.weapons; } };
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => T.g.renderer.domElement });
  T.go = (sec, stop = () => false) => { for (let t = 0; t < sec; t += 1 / 60) { T.g.advance(1 / 60, 1 / 60); if (stop()) return true; } return false; };
  T.mouse = (type, button) => T.g.renderer.domElement.dispatchEvent(new MouseEvent(type, { button, bubbles: true })); T.key = (k) => dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  T.look = (x, y, z) => { const e = T.g.camera.position, h = Math.hypot(x - T.P.pos.x, z - T.P.pos.z); T.P.yaw = Math.atan2(-(x - T.P.pos.x), -(z - T.P.pos.z)); T.P.pitch = Math.atan2(y - 1.62, h); T.P.recoil = 0; T.go(0.05); T.P.yaw = Math.atan2(-(x - T.P.pos.x), -(z - T.P.pos.z)); T.P.pitch = Math.atan2(y - 1.62, h); T.g.advance(0.001, 0.001); };
  T.aim = (x, y, z) => { T.P.recoil = 0; T.P.yaw = Math.atan2(-(x - T.P.pos.x), -(z - T.P.pos.z)); T.P.pitch = Math.atan2(y - 1.62, Math.hypot(x - T.P.pos.x, z - T.P.pos.z)); T.g.advance(0.0005, 0.0005); };
  T.prep = () => { T.P.guide = () => {}; T.s.introT = 0; T.s.police.patrols = []; T.s.nextArrival = 1e9; T.W.after.cops.state = 'off'; Object.defineProperty(T.W.after, 'expecting', { configurable: true, get: () => false }); // 警察不來，也不要跳出「坐」「躲」的牌子
    T.go(0.6); };
  T.shoot = () => { T.W.cd = 0; T.P.onAction('throw'); T.go(0.12); };
  T.prep();
});
const snap = async (n) => { if (shots) { await page.evaluate(() => { T.g.renderer.render(T.g.scene, T.g.camera); }); await page.screenshot({ path: `${shots}/${n}.png` }); } };
const run = (f, a) => page.evaluate(f, a);

for (const gun of ['pistol', 'shotgun']) {
  const r = await run((gun) => { const { W, P, g } = T, o = {}; P.pos.set(0, 0, 1.4); W.debug('equip', gun); T.look(0, 1.5, -8); T.go(0.5); o.fov0 = g.camera.fov; const n = W.after.count.shots, am = W.ammo[gun]; T.mouse('mousedown', 2); T.go(0.6); o.fov1 = g.camera.fov; o.shots = W.after.count.shots - n; o.ammo = am - W.ammo[gun]; o.cross = document.getElementById('wpCross').classList.contains('ads'); o.keys = document.getElementById('keys').textContent; return o; }, gun);
  await snap('aim-' + gun);
  const q = await run((gun) => { const { W, g } = T, o = {}; const n = W.after.count.shots; T.mouse('mousedown', 0); T.go(0.05); T.mouse('mouseup', 0); o.fired = W.after.count.shots - n; T.go(0.2); o.still = W.aiming; T.mouse('mouseup', 2); T.go(1); o.fov2 = g.camera.fov; o.cross = document.getElementById('wpCross').classList.contains('ads'); return o; }, gun);
  check(`${gun}：按住右鍵是瞄準，沒有開火`, r.fov1 < r.fov0 * 0.75 && r.shots === 0 && r.ammo === 0 && r.cross && /右鍵瞄準/.test(r.keys), `視角 ${r.fov0.toFixed(0)} → ${r.fov1.toFixed(0)}`);
  check(`${gun}：瞄準時左鍵開火，放開右鍵還原`, q.fired === 1 && q.still && Math.abs(q.fov2 - r.fov0) < 1.5 && !q.cross, `還原到 ${q.fov2.toFixed(0)}`);
}
{ const r = await run(() => { const { W, P, s } = T, o = {}; W.debug('equip', null); T.go(0.4); const L = s.react.mayhem.projectiles, had = new Set(L.list), n = had.size; T.mouse('mousedown', 2); T.go(0.1); o.thrown = L.list.filter((q) => !had.has(q)).length; /* 只數新丟出去的：地上原本的剛好這時候收掉，用總數相減會變成負的 */ o.總數 = `${n}→${L.list.length}`; o.aim = W.aiming; T.mouse('mouseup', 2); W.debug('equip', 'knife'); T.go(0.4); T.mouse('mousedown', 2); o.knife = W.swing > 0; T.mouse('mouseup', 2); W.debug('equip', null); T.go(0.6); return o; }); check('空手右鍵還是丟、近身武器右鍵照舊', r.thrown > 0 && !r.aim && r.knife, r); }

await run(() => window.__game.startShift()); await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons?.s === window.__game.shift && window.__game.shift.police.chase, null, { timeout: 30000 }); await run(() => T.prep());
{ // 襄理室：站在外面隔著玻璃打
  const r = await run(() => { const { W, P, s } = T, o = { at: [] }; P.pos.set(-7.1, 0, 1.1); W.debug('equip', 'pistol'); T.look(-6.0, 1.5, 3.6); T.shoot(); o.one = W.last?.at; o.hits1 = W.panes.list?.find((p) => p.hits)?.hits; return o; });
  await snap('glass-1');
  const q = await run(() => { const { W, s, P } = T, o = {}; const p = W.panes.list.find((x) => x.hits); const from = T.g.camera.position.clone(); T.go(0.4); T.look(-6.1, 1.3, 3.6); T.shoot(); o.two = p.hits; o.second = W.last?.at; T.go(0.4); T.look(-6.0, 1.6, 3.6); T.shoot(); o.three = p.hits; o.broken = p.broken; o.rim = !!p.rim?.parent; T.go(0.5); o.log = s.ledger.timeline.filter((e) => e.kind === 'obj_glass').map((e) => e.text); const w = T.s.react.mayhem.world, c = p.box.getCenter(from.clone()); o.seg = !!w.segment(c.x - 0.3, c.y + 0.4, c.z - 0.3, c.x + 0.3, c.y + 0.4, c.z + 0.3); return o; });
  await snap('glass-3');
  check('襄理室玻璃：第一槍裂、第三槍碎', r.hits1 === 1 && q.two === 2 && q.three === 3 && q.broken && q.rim && !q.seg && q.log.length === 1, { ...r, ...q });
}
{ // 隔著玻璃打襄理：站著的時候打得到；躲到桌子後面揮手，打露出來的手也算
  const r = await run(() => { const { W, P, s } = T, o = { stand: [], duck: [] }; const V = P.pos.constructor, H = new V(), hit = [], old = W.after.hit.bind(W.after); W.after.hit = (t, k) => { hit.push(t.kind); return old(t, k); };
    const go = (list, y) => { for (let i = 0; i < 3; i++) { hit.length = 0; T.go(0.02); s.boss.getHeadPosition(H); T.aim(H.x, y ?? H.y - 0.25, H.z); T.shoot(); list.push(hit[0] ?? W.last?.at); T.go(0.25); } };
    P.pos.set(-7, 0, 1.1); T.go(3); W.panes.reset(); W.debug('ready'); go(o.duck, 1.05); o.y = s.boss.group.position.y; W.debug('equip', null); T.go(6); W.panes.reset(); o.y2 = s.boss.group.position.y; W.debug('equip', 'pistol'); W.debug('ready'); go(o.stand); W.after.hit = old; return o; });
  check('隔著玻璃打襄理：玻璃裂了以後打得到他', r.stand.slice(0, 2).includes('boss'), r); check('襄理躲在桌子後面揮手：第二槍打得到手', r.duck[0] === 'glass' && r.duck[1] === 'boss', r); }
{ // 大門旁的落地窗、大門
  const r = await run(() => { const { W, P } = T, o = {}; W.panes.reset(); P.pos.set(-5, 0, -9); W.debug('equip', 'shotgun'); W.debug('ready'); T.look(-5, 1.7, -14); T.shoot(); T.go(1.2); T.look(-5.3, 1.6, -14); T.shoot(); T.go(0.3); const p = W.panes.list.filter((q) => q.broken); o.n = p.length; o.w = p[0] && p[0].box.max.x - p[0].box.min.x; return o; });
  await snap('glass-window'); check('落地窗：霰彈槍兩發碎', r.n === 1 && r.w > 5, r);
  const d = await run(() => { const { W, P } = T, o = {}; P.pos.set(1.1, 0, -9); W.debug('equip', 'pistol'); W.debug('ready'); o.hit = []; o.擋住 = []; for (let i = 0; i < 3 && o.擋住.length < 6; i++) { for (let k = 0; k < 100 && T.g.branch.doors.open > 0.02; k++) T.go(0.2); /* 嚇到的人往外跑，自動門會開：等它關上，不然子彈從門縫飛出去 */ T.look(1.1 + i * 0.15, 1.5, -14); const x = +T.g.branch.doors.right.position.x.toFixed(2); T.shoot(); if (!/^(glass|soft|hard|metal|tile)$/.test(W.last?.at)) { o.擋住.push(W.last?.at); i--; T.go(1); continue; } /* 有人走過去剛好擋在門前：這槍沒打到門，補一槍 */ o.hit.push([W.last?.at, x]); T.go(0.3); } const L = W.panes.list.filter((q) => q.broken); o.n = L.length; o.door = L.some((q) => q.mesh === T.g.branch.doors.right); return o; });
  await snap('glass-door'); check('大門玻璃第三槍碎', d.door, d);
}
{ const r = await run(async () => { const P0 = T.W.panes, L = P0.list, keep = L.filter((p) => p.broken).length; T.g.startShift(); for (let i = 0; i < 200 && !(T.g.shift?.react?.mayhem?.weapons?.s === T.g.shift); i++) await new Promise((r) => setTimeout(r, 25)); T.prep(); const p = T.W.panes; return { was: keep, broken: p.list?.filter((q) => q.broken).length ?? 0, hits: p.list?.filter((q) => q.hits).length ?? 0, waste: p.waste.length, rims: p.list?.filter((q) => q.rim).length ?? 0 }; }); check('下一班玻璃都換新了', r.was >= 2 && !r.broken && !r.hits && !r.waste && !r.rims, r); }
{ const r = await run(() => { const { s, P, g } = T, o = {}; T.W.unlocked = true; s.coinRuns = true; s.s.accuracy = 0; s.debugAudit(); T.go(1); const W = T.W, R = s.react.mayhem.coinRun; o.run = !!R && s.coin === R.coin; if (!o.run) return o; T.key('h'); T.go(0.6); o.gun = W.cur; o.hint = s.coin.hint; W.debug('equip', 'pistol'); let hop = 0, y = []; for (let i = 0; i < 10 && y.length < 4; i++) { const c = R.mesh.position; P.pos.set(c.x, 0, Math.min(-1.2, c.z + 3)); T.look(c.x, c.y, c.z); W.debug('ready'); T.aim(R.mesh.position.x, R.mesh.position.y, R.mesh.position.z); const n0 = R.shots; T.shoot(); if (R.shots === n0) { (o.擋住 ??= []).push(W.last?.at); T.go(0.5); continue; } /* 椅子或客人擋在中間，子彈本來就過不去：補一槍，最多 10 槍 */ let top = 0; T.go(0.5, () => { top = Math.max(top, R.hop); return false; }); y.push(+top.toFixed(2)); } o.shots = R.shots; o.shoes = R.shoes.length; o.hop = y; o.alive = s.coin === R.coin; o.phase = s.phase; o.log = s.ledger.timeline.filter((e) => e.kind === 'coin_shot').length; return o; });
  await snap('coin'); check('軋帳：拔得出槍打 1 元，打不死、跳起來、掉兩隻鞋', r.run && r.gun && r.shots >= 3 && r.shoes === 2 && r.alive && r.phase === 'audit' && Math.max(...r.hop) > 0.25 && r.log === 2, r);
  const q = await run(() => { const { s } = T; s.auditT = 0.01; T.go(1); return { cur: T.W.cur, phase: s.phase }; }); check('軋帳結束：槍收起來', !q.cur, q); }
check('頁面沒有錯誤', !errs.length, errs.slice(0, 3).join('；'));
await browser.close(); process.exit(bad ? 1 : 0);
