// 重現「殺很多人員警會卡住」：放倒 1、5、10、全部客人 × 員警來之前／走進來時／講話中，再加幾種撞在一起的情況。
// 每一格記：進門到有結果幾秒、員警最久站著不動幾秒、最後走到哪裡（帶走、打烊、還是卡住）。
// node tools/police-stuck.mjs [baseUrl] [輸出.json]   ONLY=1@before,special   MODE=normal,chill   PAR=3
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173/', outFile = process.argv[3];
const only = process.env.ONLY?.split(','), modes = (process.env.MODE ?? 'normal,chill').split(','), PAR = +(process.env.PAR ?? 3), CAP = +(process.env.CAP ?? 900); // CAP：員警的事結束後最多再跑幾秒，要比打烊晚
const cases = [];
for (const mode of modes) {
  for (const when of ['before', 'enter', 'talk']) for (const n of [1, 5, 10, 'all']) cases.push({ name: `${n}@${when}`, n, when, mode });
  for (const sp of ['patrol', 'alarm', 'gate', 'keepall', 'closing', 'hitcop', 'scene', 'lunch', 'natural', 'lobby', 'pile', 'assist', 'robber', 'late', 'flee', 'hide', 'hide2', 'hide3', 'downall', 'chair']) cases.push({ name: `special:${sp}`, n: sp === 'keepall' ? 'all' : 3, when: 'special', sp, mode });
}
const jobs = cases.filter((c) => !only || only.some((o) => c.name === o || c.name.startsWith(o + ':') || c.when === o));

// 在頁面裡跑一局。玩家站在 3 號櫃檯不動（最容易看出是不是員警自己卡住）
const RUN = async (cs) => {
  const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, W = s.react.mayhem.weapons, A = W.after, pol = s.police;
  const o = { ...cs, kills: 0, errors: [] };
  P.guide = () => {}; s.introT = 0; s.errandCd = 1e9; if (cs.sp !== 'patrol') pol.patrols = [];
  W.unlocked = true;
  const TICK = 0.1, t0 = { shift: 0 };
  let free = false, spot = () => [0, 1.05], firstKill = null, dist = null; // spot：玩家這時候站哪；dist：判定被抓那一刻，最近的員警離你多遠
  let T = 0, still = 0, maxStill = 0, enter = null, result = null, resultAt = null, last = new Map(), away = 0;
  // 第一次被帶走會保釋回來：之後不再惹事，撕掉紙條、照常叫號，做到打烊
  let bailed = false, wasBail = false, callAt = 0, m1 = 0, frozen = 0; o.froze = 0;
  const after = () => {
    if (s.bail) { bailed = wasBail = true; o.bail ??= +T.toFixed(0); return; }
    if (wasBail) { wasBail = false; spot = () => [0, 1.05]; o.back = [pol.officers.length || pol.holding || pol.chasing ? '員警沒撤' : '', P.enabled && P.pace === 1 ? '' : '不能動', document.body.classList.contains('cuffed') ? '手銬還在' : '', s.camera.userData.fovOverride === undefined ? '' : '鏡頭沒還', s.sceneplay || s.svc || A.corpses.length ? '現場沒收乾淨' : ''].filter(Boolean).join('、'); m1 = s.minutes; }
    if (!bailed || s.phase !== 'shift') return;
    frozen = s.minutes > m1 ? 0 : frozen + TICK; m1 = s.minutes; o.froze = Math.max(o.froze, +frozen.toFixed(1));
    if (T > callAt) { callAt = T + 5; if (s.svc?.arrived) s.react.k.endService({}); else if (!s.svc) { const b4 = s.svc; P.onAction('quick:call'); if (s.svc !== b4) o.called = (o.called ?? 0) + 1; } }
  };
  const step = () => {
    g.advance(TICK, TICK); T += TICK; after(); { const q = spot(); if (q && !s.bail && !pol.chase?.act && !pol.chase?.locked) P.pos.set(q[0], 0, q[1]); }
    const off = pol.officers.filter((p) => p.group.parent);
    if (off.length && enter === null && off.some((p) => p.group.position.z > -13.6)) enter = T;
    // 站著不動：有員警在場、不是來簽名的，位置和動作都沒變
    let moved = !off.length || !!s.bail || pol.job?.type === 'patrol' || pol.job?.type === 'assist' || pol.chase?.state === 'post' || !!pol.chase?.locked; // 守門口、看著會議室的那位本來就站著
    for (const p of off) { const k = `${p.group.position.x.toFixed(2)},${p.group.position.z.toFixed(2)},${p.action ?? p._action}`; if (last.get(p) !== k) moved = true; last.set(p, k); }
    if (dist === null && (s.ledger.count('police_arrest') || s.ledger.count('police_catch'))) dist = Math.min(...off.map((p) => Math.hypot(p.group.position.x - P.pos.x, p.group.position.z - P.pos.z)));
    still = moved ? 0 : still + TICK; maxStill = Math.max(maxStill, still);
    if (enter !== null && result === null) {
      if (s.bail) { result = '保釋'; resultAt = T; } else
      if (s.phase === 'ended') { result = s.ledger.count('police_arrest') ? '帶走' : '結局'; resultAt = T; }
      else if (!pol.present && !off.length && (away += TICK) > 1) { result = '員警離開'; resultAt = T - 1; }
      else if (off.length) away = 0;
    }
  };
  const go = (sec, stop = () => false) => { for (let t = 0; t < sec && s.phase !== 'ended'; t += TICK) { step(); if (stop()) return true; } return false; };
  const can = (c) => ['waiting', 'entering', 'called', 'at_window', 'visitor'].includes(c.state) && !A.protects({ kind: 'customer', customer: c, person: c.person });
  const kill = (n) => {
    if (bailed) return;
    const all = n === 'all'; let k = 0;
    if (!all) for (let i = 0; s.crowd.list.filter(can).length < n && i < 40; i++) { const c = s.crowd.arrive(s.deck.draw()); c.path = []; c.onArrive = null; c.state = 'waiting'; c.pos.set(-5 + (i % 6) * 1.6, 0, -11 + Math.floor(i / 6) * 1.4); }
    for (const c of [...s.crowd.list]) {
      if (all ? !can(c) : (k >= n || !can(c))) continue;
      const at = c.person.getHeadPosition(new V());
      A.hit({ kind: 'customer', customer: c, person: c.person }, { weapon: 'pistol', dmg: 9, zone: 'body', power: 1.5, dir: new V(0, 0, -1), at });
      A.shot('pistol', at); if (c.dead) k++; g.advance(0.05, 0.05);
    }
    o.kills += k; if (k) firstKill ??= T;
  };
  go(6);
  const comeIn = () => go(60, () => pol.present), eta = () => { A.cops.state = A.cops.state === 'onsite' ? 'onsite' : 'coming'; A.cops.eta = A.clock; };
  if (cs.when === 'before') { kill(cs.n); go(3); eta(); }
  else if (cs.when === 'enter') { kill(1); go(2); eta(); comeIn(); go(0.8); kill(cs.n); }
  else if (cs.when === 'talk') { kill(1); go(2); eta(); comeIn(); go(20, () => A.cops.state === 'onsite' && pol.officers[0] && !pol.stage.moving(pol.officers[0])); go(1.2); kill(cs.n); }
  else if (cs.sp === 'patrol') { pol.patrols = [s.minutes]; go(60, () => pol.present); go(3); kill(cs.n); }
  else if (cs.sp === 'alarm') { pol.alarm(); go(2); kill(cs.n); go(3); kill(1); eta(); }
  else if (cs.sp === 'gate') { kill(cs.n); go(1); s.branch.anchors.gate.state.target = 0; s.branch.anchors.gate.state.open = 0; eta(); }
  else if (cs.sp === 'keepall') { kill('all'); eta(); let next = 0; go(200, () => { if (T > next) { next = T + 8; kill('all'); } return false; }); }
  else if (cs.sp === 'closing') { s.minutes = 15 * 60 + 27; kill(cs.n); eta(); comeIn(); s.minutes = 15 * 60 + 29.9; }
  else if (cs.sp === 'hitcop') { kill(1); eta(); comeIn(); for (let i = 0; i < 4; i++) { go(1.5); const p = pol.officers[0]; if (p) A.hit({ kind: 'police', person: p }, { weapon: 'pistol', dmg: 2, zone: 'body', power: 2, dir: new V(0, 0, -1), at: p.getHeadPosition(new V()) }); } }
  else if (cs.sp === 'scene') { s.playScene('engineer_8d', { place: true }).catch((e) => o.errors.push(String(e))); for (let i = 0; i < 100 && !s.sceneplay?.on; i++) await new Promise((r) => setTimeout(r, 50)); o.scene = !!s.sceneplay?.on; go(4); kill(cs.n); eta(); }
  else if (cs.sp === 'lunch') { s.minutes = Math.max(s.minutes, 14 * 60 + 40); s.lunch.togglePause(); go(2); kill(cs.n); eta(); }
  else if (cs.sp === 'natural') kill('all'); // 不催員警，看照原本的時間多久才有人來
  else if (cs.sp === 'lobby') { spot = () => [6 * Math.sin(T * 0.3), -8 + 3 * Math.cos(T * 0.23)]; kill(5); eta(); } // 人在大廳裡跑來跑去
  else if (cs.sp === 'pile') { kill(10); go(3); A.corpses.forEach((c, i) => { c.p.group.position.set(-1.6 + (i % 5) * 0.9, 0, -1.7 - Math.floor(i / 5) * 1.6); c.wanted = false; }); go(0.5); eta(); } // 屍體全堆在員警要站的地方
  else if (cs.sp === 'assist') { const c = s.debugArch('scam_victim', {}); if (c && s.svc) { pol.calls.push({ type: 'assist', svc: s.svc, at: s.minutes }); pol.holdSvc = s.svc; } go(12); kill(cs.n); eta(); }
  else if (cs.sp === 'robber') { s.absurd.begin('robber'); go(20, () => s.absurd.find('robber')?.officers?.length); go(6); kill(cs.n); }
  else if (cs.sp === 'flee') { // 繞著櫃檯一直跑：真的用跑的（碰撞、速度都照遊戲），沿路丟東西
    kill(2); eta(); const pts = [[-4.6, 1.5], [3.5, 1.5], [7.6, 1.5], [7, -2], [4.5, -4.2], [6.8, -9.5], [0, -11.5], [-6.5, -9.5], [-6, -4], [0, -4]]; let to = null, re = 0, thr = 0; free = true;
    spot = () => { // 每半秒挑一個離員警最遠的地方跑；櫃檯內外要走員工通道
      const cops = (pol.chase?.units ?? []).filter((u) => !['down', 'leave'].includes(u.st) && u.g.z > -13), far = ([x, z]) => Math.min(9, ...cops.map((u) => Math.hypot(u.g.x - x, u.g.z - z)));
      if (!to || T > re || Math.hypot(to[0] - P.pos.x, to[1] - P.pos.z) < 0.5) { re = T + 1.2; to = pts.map((p) => [p, far(p) - 0.25 * Math.hypot(p[0] - P.pos.x, p[1] - P.pos.z)]).sort((a, b) => b[1] - a[1])[0][0]; }
      let [x, z] = to; if ((z > 0) !== (P.pos.z > 0)) { if (Math.abs(P.pos.x - 8.38) > 0.2) { x = 8.38; z = P.pos.z > 0 ? 1.0 : -1.25; } else x = 8.38; }
      P.yaw = Math.atan2(-(x - P.pos.x), -(z - P.pos.z)); P.keys = P.enabled ? { w: true } : {}; if (T > thr && P.enabled && cops.length) { thr = T + 3; const c = cops[0].g, y = P.yaw; P.yaw = Math.atan2(-(c.x - P.pos.x), -(c.z - P.pos.z)); P.onAction('throw'); P.yaw = y; } return null; };
  } else if (cs.sp.startsWith('hide')) { // 三個地方輪流躲：每次都躲到他們撤，出來等下一趟
    kill(2); eta(); const keys = ['vault', 'pantry', 'desk']; let i = 0; free = true; W.debug('equip', null);
    spot = () => { const C = pol.chase; if (C.on && !C.inside && !C.hidden) { const k = keys[i % 3]; P.pos.set(...{ vault: [6.6, 0, 3.7], pantry: [0.2, 0, 3.1], desk: [0, 0, 1.05] }[k]); C.hide(k); i++; } else if (C.hidden && !C.on) C.unhide(); return null; };
  } else if (cs.sp === 'downall') { // 員警一靠近就打倒，倒的次數沒有上限
    kill(1); eta(); let n = 0; o.downs = 0; spot = () => { if (T > n) { n = T + 1.2; for (const u of [...(pol.chase?.units ?? [])]) if (u.g.z > -12 && !['down', 'leave'].includes(u.st) && !pol.chase.act) { o.downs++; A.hit({ kind: 'police', person: u.p }, { weapon: 'pistol', dmg: 2, zone: 'body', power: 2, dir: new V(0, 0, -1), at: u.g.clone() }); } } return [0, 1.05]; };
  } else if (cs.sp === 'chair') { kill(1); eta(); let n = 0; spot = () => { const C = pol.chase, c = C.chair.position; if (C.on && C.inside && T > n && !C.act) { n = T + 3; c.set(1.2, 0, 1.6); P.yaw = -Math.PI / 2; C.hide('chair'); } return [0, 1.05]; }; }
  else if (cs.sp === 'late') { s.minutes = 15 * 60 + 25; kill(cs.n); eta(); }
  // 之後沒有人動手，看它自己走到哪：帶走、打烊，或一直卡著
  let noOne = 0, maxNoOne = 0, closeAt = null;
  go(cs.cap, () => { // 一班約 600 秒；打烊前衝進來的那位會自己被叫到窗口，這裡沒有人幫他辦，要等他等到不耐煩（最多兩分多鐘）才軋帳
    if (s.phase === 'closing') closeAt ??= T;
    if (s.phase === 'shift' && !s.crowd.list.some((c) => ['waiting', 'entering', 'at_window', 'called'].includes(c.state))) { noOne += TICK; maxNoOne = Math.max(maxNoOne, noOne); } else noOne = 0;
    return s.phase === 'audit';
  });
  if (enter !== null && result === null && s.phase === 'ended') { result = '結局'; resultAt = T; }
  const ends = s.ledger.timeline.filter((e) => /police_arrest|police_visit|wp_police/.test(e.kind)).map((e) => e.kind);
  return { ...o, closeAt: closeAt === null ? null : +closeAt.toFixed(0), enter: enter === null ? null : +enter.toFixed(1), result, sec: resultAt && enter !== null ? +(resultAt - enter).toFixed(1) : null, still: +maxStill.toFixed(1), empty: +maxNoOne.toFixed(1), phase: s.phase, T: +T.toFixed(0),
    cops: A.cops.state, job: pol.job?.type ?? null, state: pol.chase?.state ?? null, log: pol.chase?.log?.join(' '), chaseSec: pol.chase?.total ?? null, took: pol.chase?.took ?? null, rounds: pol.chase?.rounds ?? null, officers: pol.officers.length, bodies: A.corpses.length, kept: A.count.kept, visits: ends.filter((k) => k === 'police_visit').length, arrested: ends.includes('police_arrest'), minutes: +(s.minutes - 840).toFixed(1), dist: dist === null ? null : +dist.toFixed(1), wait: enter !== null && firstKill !== null ? +(enter - firstKill).toFixed(1) : null };
};

const gpu = !!process.env.CHROME;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: gpu ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const rows = [];
// 等多久才算太久：只倒一位時，派出所本來就排 55～72 秒才到（cleanup.js 的 policeEta），加上走進門的時間
const verdict = (r) => r.error ? '錯誤 ' + r.error : r.back ? '保釋回來：' + r.back : r.froze > 5 ? '保釋後時鐘停住' : r.bail && r.phase === 'ended' && r.result === '保釋' ? '保釋後沒惹事又被帶走' : r.dist > 1.3 ? '隔空抓人' : r.wait > 78 ? '太久沒人來' : r.enter === null ? '員警沒來' : !['ended', 'audit'].includes(r.phase) ? '整班卡住' : r.officers && r.phase !== 'ended' ? '員警留在場內' : r.still > 20 ? '員警罰站' : r.sec > 112 || r.chaseSec > 91 ? '拖太久' : '正常';
const worker = async () => {
  for (;;) {
    const cs = jobs.shift(); if (!cs) return;
    const page = await (await browser.newContext({ viewport: { width: 320, height: 180 } })).newPage(), errs = [];
    page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errs.push(e.message); });
    let r;
    try {
      await page.goto(base + '?shot=play&quality=low&absurd=none', { waitUntil: 'networkidle' });
      const ready = () => page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.react.mayhem.world?.ready && window.__game.shift.police.chase /* 追捕是另外載的，沒等到就快轉會變成員警沒來 */, null, { timeout: 60000 });
      await ready();
      if (cs.mode === 'chill') { await page.evaluate(() => { document.getElementById('chill').checked = true; window.__game.startShift(); }); await ready(); }
      await page.waitForFunction(() => window.__game.shift.police.chase); await page.evaluate(() => window.__game.shift.police.chase.preload());
      r = await Promise.race([page.evaluate(RUN, { ...cs, cap: CAP }), new Promise((_, no) => setTimeout(() => no(new Error('逾時 240 秒')), 240000))]);
    } catch (e) { r = { ...cs, error: String(e.message).slice(0, 160) }; }
    r.pageErrors = errs.slice(0, 3); r.verdict = verdict(r); rows.push(r);
    console.log(`${cs.mode}\t${cs.name}\t${r.verdict}\t進門→結果 ${r.sec ?? '—'} 秒（${r.result ?? '—'}）\t最久不動 ${r.still}\t離你 ${r.dist ?? '—'} 公尺\t動手→進門 ${r.wait ?? '—'}\t沒客人 ${r.empty}\t${r.phase}/${r.T}s（打烊 ${r.closeAt ?? '—'}）\t放倒 ${r.kills}\t留 ${r.officers}\t追 ${r.chaseSec ?? '—'}＋演 ${r.took ?? '—'} 秒、${r.rounds} 趟\t${r.log ?? ''}${errs.length ? '\t' + errs[0] : ''}`);
    await page.context().close();
  }
};
await Promise.all(Array.from({ length: PAR }, worker));
await browser.close();
rows.sort((a, b) => cases.findIndex((c) => c.name === a.name && c.mode === a.mode) - cases.findIndex((c) => c.name === b.name && c.mode === b.mode));
if (outFile) writeFileSync(outFile, JSON.stringify(rows, null, 1));
const bad = rows.filter((r) => r.verdict !== '正常' || r.pageErrors.length);
console.log(`\n${rows.length - bad.length}/${rows.length} 正常`);
process.exit(bad.length ? 1 : 0);
