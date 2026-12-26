// 手上拿著人家請的東西：按鍵不會被名字推走、點那張紙條或空的地方就吃得掉、不會擋住畫面；拿著武器問不出話時，便利貼要講原因。約 20 秒。
// CHROME=… node tools/gift-test.mjs [網址]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/', shot = process.argv[3]; let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${JSON.stringify(info)}`); };
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: process.env.CHROME ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const [w, h] of [[390, 844], [360, 640]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }), p = await ctx.newPage(), err = []; p.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) err.push(e.message); });
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await p.goto(`${base}?shot=play&quality=low&absurd=none&rage=off&greet=off`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game?.shift?.phase === 'shift' && window.__game.shift.react.mayhem.world?.ready && window.__game.shift.react.daily, null, { timeout: 60000, polling: 200 });
  await p.evaluate(() => { const g = window.__game, s = g.shift; s.introT = 0; s.endNow = () => {}; s.nextArrival = 999; window.R = {
    run(t) { for (let i = 0; i < t * 20; i++) { s.minutes = Math.min(s.minutes, 14 * 60 + 12); s.errandCd = 9999; g.advance(0.05, 0.05); } },
    box(q) { const e = document.querySelector(q).getBoundingClientRect(); return [e.left, e.top, e.right, e.bottom].map(Math.round); },
    call() { return R.box('.deck-keys'); },
    hold(kind) { const d = s.react.daily; d.gift = null; s.react.k.clearHeld?.(); if (s.gift) s.react.k.clearGift?.(); R.run(0.2);
      if (kind === 'long') { d.place({ kind: 'drink', name: '一杯很燙的溫水', gave: '', use: '喝了', snd: 'slurp', make: R.make }, '珮珮姐', null); } else d.place({ kind: 'snack', name: '蝦餅', gave: '', use: '吃了', snd: 'chew', make: R.make }, '珮珮姐', null);
R.run(0.3); const m = s.gift; if (!m) return '桌上沒有'; s.hover = { id: 'orange', obj: m, item: m.userData.interact }; g.player.onAction('use'); R.run(0.4); return s.held?.kind ?? '沒拿到'; },
    empty() { for (let y = 0.2; y < 0.6; y += 0.04) for (const x of [0.5, 0.3, 0.7]) { const nx = x * 2 - 1, ny = 1 - y * 2; s.hover = null; if (document.elementFromPoint(x * innerWidth, y * innerHeight)?.closest('button')) continue; g.player.pitch = 0.9; R.run(0.1); return [x * innerWidth, y * innerHeight]; } } };
    let mesh; s.coworker.group.traverse((q) => { if (q.isMesh && !q.isSkinnedMesh && !mesh) mesh = q; }); R.make = () => { const G = new s.coworker.group.constructor(), box = new mesh.constructor(mesh.geometry, mesh.material); box.scale.setScalar(0.5); G.add(box); return G; }; R.run(1); });
  const before = await p.evaluate(() => R.call()), kind = await p.evaluate(() => R.hold('snack')), after = await p.evaluate(() => ({ keys: R.call(), tag: document.getElementById('held').textContent, box: R.box('#held'), btn: R.box('#tThrow') }));
  check(`${w}×${h}：拿著珮珮姐給的東西，叫號那一排不動`, kind === 'snack' && before.join() === after.keys.join(), { kind, before, ...after });
  check(`${w}×${h}：紙條寫得出是什麼、沒有超出畫面`, /吃掉蝦餅/.test(after.tag) && after.box[2] <= w && after.box[0] >= after.keys[2] - 2, after);
  if (shot) await p.evaluate(() => { const g = window.__game; g.renderer.render(g.scene, g.camera); }), await p.screenshot({ path: `${shot}/gift-${w}.png` });
  await p.touchscreen.tap((after.box[0] + after.box[2]) / 2, (after.box[1] + after.box[3]) / 2); const ate = await p.evaluate(() => { R.run(0.3); const s = window.__game.shift; return { held: s.held?.kind ?? null, gift: !!s.react.daily.gift, tag: document.getElementById('held').textContent }; });
  check(`${w}×${h}：點那張紙條就吃掉`, !ate.held && !ate.gift, ate);
  const k2 = await p.evaluate(() => R.hold('long')), keys2 = await p.evaluate(() => R.call()); check(`${w}×${h}：名字很長也不會推走`, k2 === 'drink' && keys2.join() === before.join(), { k2, keys2 });
  const tap = await p.evaluate(() => { const s = window.__game.shift; window.__game.player.pitch = 0.95; R.run(0.2); return { used: s.tapAt(0, 0.5, innerWidth / 2, innerHeight / 4), held: s.held?.kind ?? null }; });
  check(`${w}×${h}：點空的地方也喝得掉`, tap.used === true && !tap.held, tap);
  // 拿鞭子指著客人，他只會求饒：便利貼要說先收起來
  const g1 = await p.evaluate(() => { const s = window.__game.shift, G = () => document.getElementById('goalText').textContent; s.debugArch('uncle'); R.run(4); const v = s.svc; v.steps = ['ask', 'computer', 'give']; v.stepIndex = 0; R.run(0.3); const a = G(); s.react.mayhem.weapons.debug('equip', 'whip'); R.run(3.5); const f = s.react.notice.frozen, b1 = G(); s.react.mayhem.weapons.debug('equip', null); R.run(9); return { a, frozen: f, b: b1, c: G(), still: s.react.notice.frozen }; });
  check(`${w}×${h}：拿鞭子指著他時，便利貼說先收起來；收好以後變回來`, /問清楚/.test(g1.a) && g1.frozen && /收起來/.test(g1.b) && /問清楚/.test(g1.c), g1);
  // 有人衝進來：手機也叫得到警察
  const al = await p.evaluate(() => { const s = window.__game.shift, R0 = s.react.rage, out = {}; R0.off = false; const c = s.debugArch('uncle'); R.run(3); const vis = () => getComputedStyle(document.getElementById('tAlarm')).display !== 'none'; out.平常 = vis(); R0.only = 'bomb'; R0.add(c, 3); R0.only = null; Object.assign(c.rage, { cap: 'war', lvl: 3, next: 0, prov: true, hits: 3 }); for (let i = 0; i < 40 && !R0.hot; i++) R.run(0.5); R.run(0.3); out.衝進來 = vis(); out.字 = document.getElementById('goalText').textContent; out.框 = R.box('#tAlarm'); out.丟 = R.box('#tThrow'); return out; });
  if (shot) await p.evaluate(() => { const g = window.__game; g.renderer.render(g.scene, g.camera); }), await p.screenshot({ path: `${shot}/alarm-${w}.png` });
  await p.waitForTimeout(600); if (al.衝進來) await p.touchscreen.tap((al.框[0] + al.框[2]) / 2, (al.框[1] + al.框[3]) / 2);
  Object.assign(al, await p.evaluate(() => { const s = window.__game.shift; R.run(0.3); const o = { 叫了: !!s.police.job?.right, 收起來: getComputedStyle(document.getElementById('tAlarm')).display === 'none' }; for (let i = 0; i < 60 && s.react.rage.hot; i++) R.run(1); o.停了 = !s.react.rage.hot; return o; }));
  check(`${w}×${h}：有人衝進來時有「叫警察」，按了警察來、他停手；平常看不到`, !al.平常 && al.衝進來 && al.叫了 && al.收起來 && al.停了 && al.框[2] <= al.丟[0], al);
  check(`${w}×${h}：沒有錯誤`, !err.length, err.slice(0, 3)); await ctx.close();
}
{ // 後場的滅火器：椅子有一組坐上去才看得到的腿，準星不能打到它
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); await p.addInitScript(() => { window.requestAnimationFrame = () => 0; }); await p.goto(`${base}?shot=play&quality=low&absurd=none&rage=off&greet=off`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__game?.shift?.phase === 'shift' && window.__game.shift.absurd?.rocket, null, { timeout: 60000, polling: 200 });
  const r = await p.evaluate(() => { const g = window.__game, s = g.shift, P = g.player, R = s.absurd.rocket, V = P.pos.constructor, out = { 看得到: 0, 拿滅火器: 0, 坐椅子: 0, 其他: 0 }; s.introT = 0; for (let i = 0; i < 20; i++) g.advance(0.05);
    for (let k = 0; k < 48; k++) { const a = (k / 24) * Math.PI * 2, e = R.extMesh.position; if (k >= 24) { const y = a + (k % 3 - 1) * 0.5; R.yaw = y; R.pos.set(e.x + Math.cos(a) * 0.35 + Math.sin(y) * 0.7, 0, e.z + Math.sin(a) * 0.35 + Math.cos(y) * 0.7); R.chair.position.copy(R.pos); R.chair.rotation.y = y; } /* 後半：椅子推到你和滅火器中間，隱形的腿剛好擋在前面 */ P.pos.set(e.x + Math.cos(a) * 1.3, 0, e.z + Math.sin(a) * 1.3); if (P.pos.x > 7.6 || P.pos.z > 4.1 || P.pos.z < 0.9) continue; P.guideT = P.gazeT = 0; const at = new V(e.x, 0.22, e.z);
      for (let i = 0; i < 4; i++) { const c = g.camera.position; P.yaw = Math.atan2(-(at.x - c.x), -(at.z - c.z)); P.pitch = Math.atan2(at.y - c.y, Math.hypot(at.x - c.x, at.z - c.z)); g.advance(0.05); }
      s.ray.setFromCamera({ x: 0, y: 0 }, g.camera); const seen = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; }, h = s.ray.intersectObjects([R.chair, R.extMesh], true).find((x) => seen(x.object)); let o = h?.object; while (o && o !== R.extMesh) o = o.parent; if (!o) continue;
      out.看得到++; const id = s.hover?.id; if (id === 'ab:ext') out.拿滅火器++; else if (id === 'ab:chair') out.坐椅子++; else out.其他++; } return out; });
  const au = await p.evaluate(() => { const g = window.__game, s = g.shift, P = g.player, q = s.coworker, r0 = Math.random; P.pos.set(0, 0, 1.05); Math.random = () => 0.05; s.debugAudit(); Math.random = r0; const at = []; for (let k = 0; k < 14; k++) { for (let i = 0; i < 20; i++) g.advance(0.05); at.push(+q.group.position.x.toFixed(1)); }
    const out = { 差: s.s.cashDiff, 位置: at, 走了: Math.max(...at) - Math.min(...at) }; for (let i = 0; i < 400 && s.coin; i++) { const d = q.group.position.clone().sub(P.pos).setY(0); if (d.length() < 1) { P.onAction('use'); s.hover = { id: 'coworker', obj: q }; P.onAction('use'); } else P.pos.add(d.setLength(Math.min(d.length(), 2.6 * 0.05))); g.advance(0.05); } out.抓到 = !s.coin; out.寫 = s.s.cashNote; return out; });
  check('帳差 100：珮珮姐真的在櫃檯後面跑，追上去討得回來', au.差 === 100 && au.走了 > 4 && au.抓到, au);
  check('準星正中滅火器：拿到的是滅火器，不是坐上椅子', r.看得到 >= 8 && r.拿滅火器 === r.看得到, r);
}
await b.close(); process.exit(bad ? 1 : 0);
