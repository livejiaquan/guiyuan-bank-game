// 荒唐突發事件測試：每個事件的每種處理方式和「放著不管」都要能收場；事件中照樣能叫號辦業務；
// 同一個事件不連兩班出現；全程沒有 JS 錯誤。約一分鐘內跑完（不重新載入，每個情境重開一班）。
// node tools/absurd-test.mjs [url]　（ONLY=robber,goat 只跑某幾組）
// 玩家的操作盡量走真的那條路：轉頭對準東西、按「用」（shift.tapAt → 準星 → #use）。辦業務的一般步驟用 advance 帶過。
import { chromium } from 'playwright-core';
import { fromSrc } from './from-src.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const only = process.env.ONLY?.split(',');
const want = (n) => !only || only.includes(n);
const t0 = Date.now();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 420, height: 260 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack ?? '').split('\n').slice(1, 3).join(' ')));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|AudioContext/.test(m.text())) errors.push('console: ' + m.text()); });
const checks = [];
const check = (name, ok, info = '') => { checks.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, info === '' ? '' : typeof info === 'string' ? info : JSON.stringify(info)); if (!ok) ev(now).then((x) => console.log(`     ${name} 當時：${JSON.stringify(x)}`)).catch(() => {}); };
// 沒過的時候印出當時的狀態：是誰擋住了按鍵、準星對到什麼
const now = () => { const s = window.__game.shift, r = s.react, v = s.svc; return { 時間: s.minutes.toFixed(1), 階段: s.phase, 窗口: v && [v.customer.number, v.customer.state, v.arrived, s.step], 準星: s.hover?.id, 手上: s.held?.kind, 要點: s.want, 字鍵被選項用掉: s.talkKeys, 招呼: r.greet?.on, 讓不讓辦: r.halt?.on, 對手戲: s.sceneplay?.def.id, 襄理: s.bossState, 發作: r.rage?.list.map((q) => [q.mode, q.lvl]), 警察: s.police.chasing || s.police.holding, 事件: s.absurd?.active.map((e) => e.constructor.name), 位子: s.player.pos.toArray().map((x) => +x.toFixed(1)), 可以動: s.player.enabled, 字條: !!s.note?.(), 等候: s.crowd.waiting.length, 提示: document.querySelector('.toast')?.textContent }; };
const ev = (fn, arg) => page.evaluate(fn, arg);
const adv = (sec, step = 0.05) => ev(([t, st]) => window.__game.advance(t, st), [sec, step]);

await fromSrc(page, base); await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift?.phase === 'shift' && window.__game.shift.absurd, null, { timeout: 60000 });

// 重開一班，指定這一班出哪個事件（null = 照正常規則抽）
async function fresh(force, { boss = true } = {}) {
  await ev(([f, boss]) => {
    if (f === null) delete globalThis.__absurdForce; else globalThis.__absurdForce = f;
    document.getElementById('chill').checked = !boss;
    const g = window.__game;
    g.startShift();
  }, [force, boss]);
  await page.waitForFunction(() => { const s = window.__game.shift; return s.phase === 'shift' && s.absurd && s.absurd.s === s; }, null, { timeout: 20000 });
  await ev(() => {
    const g = window.__game, s = g.shift;
    window.__said = [];
    s.voice.say = (o) => { window.__said.push(`${o.name ?? ''}：${o.text ?? `[${o.group}]`}`); };
    s.errandCd = 1e9; s.introT = 0; // 這支測試不測外場任務、不要開場帶鏡頭
    g.player.pos.set(0, 0, 1.05); g.player.yaw = 0; g.player.pitch = -0.12;
    // 測試快轉時不一定有畫到畫面，點擊範圍的位置要自己更新
    const adv0 = g.advance; if (!g.advAb) { g.advAb = true; g.advance = (...a) => { adv0(...a); g.scene.updateMatrixWorld(); }; }
    // 小工具
    window.__t = {
      A: () => s.absurd, E: (n) => s.absurd.find(n),
      // 轉頭看某個點、按「用」
      useAt: (q) => { const P = g.player; P.guideT = 0; P.mine?.(); /* 這是玩家自己轉的頭：不然客人剛到窗口時，鏡頭會被拉去看他的臉，準星就偏掉 */ const dx = q[0] - P.pos.x, dz = q[2] - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q[1] - 1.62, Math.hypot(dx, dz)); g.advance(0.02); s.tapAt(0, 0, 0, 0); return s.hover?.id ?? null; },
      world: (o) => o.getWorldPosition(new g.camera.position.constructor()).toArray(),
      pick: (id) => { const o = g.branch.interact.find((x) => x.userData.interact?.id === id); return window.__t.useAt(window.__t.world(o)); },
      // 電腦的做法：準星對準再按一下。這支測試的畫面只有 420×260，用手指點的話，麥克風和旁邊的印章差不到 16px，會算點印章
      press: (id) => { const o = g.branch.interact.find((x) => x.userData.interact?.id === id), P = g.player, q = window.__t.world(o); P.guideT = 0; P.mine?.(); const dx = q[0] - P.pos.x, dz = q[2] - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q[1] - 1.62, Math.hypot(dx, dz)); g.advance(0.02); const hit = s.hover?.id; P.onAction('use'); return hit; },
      // 把事件帶來的客人叫到窗口（前提設定，不是玩家操作）
      call: (n) => s.absurd.debugCall(s.absurd.find(n).c),
      // 照流程把剩下的步驟辦完
      finish: () => { for (let i = 0; i < 8 && s.svc; i++) { s.absurd.k.advance(); g.advance(0.3); } },
      logs: (re) => (s.ledger.timeline ?? []).filter((e) => re.test(e.kind)).map((e) => e.text),
      form: () => s.svc.items.form.position.toArray(),
    };
  });
}
// 推時間直到條件成立（最多 max 秒遊戲時間）。客人離場那段用的是真的計時器，所以每一輪也讓出一點真的時間
async function until(fn, max = 60, arg) {
  for (let t = 0; t < max; t += 2) { if (await ev(fn, arg)) return true; await adv(2); await page.waitForTimeout(40); }
  return ev(fn, arg);
}
// 客人一到先等你開口，這時數字鍵是選項：先回他第一句，櫃檯的快捷鍵才有用
async function hello() { for (let i = 0; i < 30 && await ev(() => window.__game.shift.talkKeys); i++) { if (await ev(() => window.__game.shift.react.greet?.on)) await page.keyboard.press('1'); await adv(0.5); } }
const seated = (n) => until((n) => window.__t.E(n)?.c.state === 'waiting', 60, n);
const outcome = (n) => ev((n) => window.__t.A().history.filter((h) => h.name === n).map((h) => h.outcome), n);
const logs = (re) => ev((src) => window.__t.logs(new RegExp(src)), re.source);
const gone = (n) => ev((n) => !window.__t.E(n), n);

// ---------- 搶匪抽號碼牌 ----------
if (want('robber')) {
  // 照流程辦
  await fresh('robber'); await adv(11);
  // 事件進行中（他還在大廳中間喊）照樣可以叫號、辦別人的業務
  await page.keyboard.press('1'); await adv(0.5);
  const other = await ev(() => { const s = window.__game.shift; return s.svc ? { mine: !!s.svc.customer.abOwner, n: s.svc.customer.number, robber: window.__t.E('robber')?.c.state } : null; });
  await ev(() => { const s = window.__game.shift, c = s.svc.customer; c.path = []; c.pos.copy(s.branch.anchors.custSpot); c.state = 'at_window'; c.onAtWindow?.(c); window.__t.finish(); });
  await adv(1);
  check('搶匪在場的時候照樣可以叫號辦別人的業務', other && !other.mine && await ev(() => window.__game.shift.s.served >= 1), other);
  check('搶匪：喊完搶劫會去抽號碼牌坐下等', await seated('robber'), await ev(() => window.__said.filter((x) => /搶劫|號碼牌/.test(x))));
  check('搶匪：排在最前面，2 號窗口不會把他叫走', await ev(() => { const s = window.__game.shift, e = window.__t.E('robber'); const q = s.crowd.list.filter((c) => c.state === 'waiting').sort((a, b) => a.number - b.number); return q[0] === e.c; }));
  check('搶匪：叫到他', await ev(() => window.__t.call('robber')));
  await adv(1);
  check('搶匪：步驟是問用途、證件、蓋章、交還，餘額 87', await ev(() => { const s = window.__game.shift.svc; return s.steps.join() === 'ask,id,stamp,give' && /87/.test(s.acct.balance); }));
  await ev(() => window.__t.finish()); await adv(3);
  check('搶匪：照流程辦完會收場', (await outcome('robber')).join() === 'served', await logs(/absurd_robber/));
  // 退件：他去印影本，再來一次
  await fresh('robber'); await seated('robber'); const note = () => ev(() => { const s = window.__game.shift, c = window.__t.E('robber').c, q = s.deck.paper.identify(c, s); (window.__robbers ??= []).push(`${q.name} ${q.birth} ${c.born.seed} ${c.voice}`); });
  await note(); await ev(() => window.__t.call('robber')); await adv(1);
  const rj = await ev(() => { const a = window.__t.pick('reject_stamp'); const b = window.__t.useAt(window.__t.form()); return [a, b, window.__game.shift.held?.kind ?? null]; });
  await adv(5);
  check('搶匪：蓋退件章會退件', (await logs(/absurd_robber/)).some((x) => /退件/.test(x)), rj);
  check('搶匪：退件後會印好影本再來抽一次號', await until(() => { const e = window.__t.E('robber'); return e?.visit === 2 && e.second && e.c.state === 'waiting'; }, 120));
  await note(); await ev(() => window.__t.call('robber')); await adv(1); await ev(() => window.__t.finish()); await adv(3);
  check('搶匪：第二次來辦完會收場', (await outcome('robber')).join() === 'served');
  const same = await ev(() => { const seen = window.__robbers ?? []; return { seen, one: new Set(seen).size === 1 && /王大明/.test(seen[0] ?? '') }; });
  check('搶匪：證件、電腦、日報都是王大明，回來第二次也是同一個人', same.one && same.seen.length >= 2, same.seen);
  // 按警鈴
  await fresh('robber'); await seated('robber');
  const al = await ev(() => window.__t.pick('alarm_btn'));
  check('搶匪：按警鈴，員警到場也抽號碼牌坐下', await until(() => window.__t.E('robber').officers.every((o) => ['sit', 'stand'].includes(o.state)), 60), al);
  check('搶匪：按警鈴不算誤觸', (await logs(/false_alarm|alarm/)).every((x) => !/誤/.test(x)), await logs(/alarm/));
  await ev(() => window.__t.call('robber')); await adv(1); await ev(() => window.__t.finish());
  check('搶匪：辦完員警一起離開，事件收場', await until(() => window.__t.A().actors.size === 0, 60) && (await outcome('robber')).join() === 'served');
  // 放著不管
  await fresh('robber'); await seated('robber');
  await ev(() => { window.__t.E('robber').waitT = 168; }); await adv(8);
  check('搶匪：放著不管會自己走', (await outcome('robber')).join() === 'bored', await logs(/absurd_robber/));
  check('搶匪：走了之後事件清乾淨', await until(() => !window.__t.E('robber'), 80));
}

// ---------- 辦公椅火箭 ----------
if (want('rocket')) {
  await fresh('none');
  const thrust = (on) => ev((on) => { const s = window.__game.shift; s.hover = null; if (on) s.absurd.use(null); else s.absurd.release(); }, on);
  const look = (x, z) => ev(([x, z]) => { const P = window.__game.player; P.yaw = Math.atan2(-(x - P.pos.x), -(z - P.pos.z)); P.pitch = -0.1; }, [x, z]);
  const got = await ev(() => { const g = window.__game, t = window.__t; g.player.pos.set(5.6, 0, 1.6); const a = t.useAt([5.95, 0.25, 3.1]); const b = t.useAt([5.3, 0.6, 2.6]); return [a, b, g.shift.held?.kind, g.shift.absurd.rocket.riding]; });
  check('火箭椅：拿得到滅火器、坐得上椅子', got[2] === 'extinguisher' && got[3] === true, got);
  // 從後場衝出員工通道，一路到大門
  // 沿著路點開：後場 → 員工通道 → 大廳右邊走道 → 大門（每 0.1 秒重新對準下一個點，像人在開）
  await thrust(true);
  for (const [x, z] of [[8.38, 0.9], [8.38, -1.3], [7.0, -1.4], [7.0, -11.6], [1.0, -13.2]]) {
    for (let i = 0; i < 80; i++) {
      await look(x, z); await adv(0.1, 1 / 60);
      if (await ev(([x, z]) => { const r = window.__game.shift.absurd.rocket; return Math.hypot(r.pos.x - x, r.pos.z - z) < 0.9 || r.finished > 0; }, [x, z])) break;
    }
  }
  await thrust(false);
  const r1 = await ev(() => { const r = window.__game.shift.absurd.rocket; return { z: +r.pos.z.toFixed(1), fin: r.finished, best: r.best }; });
  check('火箭椅：衝得出員工通道、到得了大門，珮珮姐有計時', r1.fin > 0 && r1.best > 0, r1);
  await adv(4, 1 / 60);
  check('火箭椅：這一趟記進事件簿', (await logs(/absurd_rocket/)).length === 1, await logs(/absurd_rocket/));
  // 撞人：一般客人會倒。前提由測試自己擺：把一位客人請到右邊空走道站著，椅子從 3.5 公尺外正對著衝
  const stand = (prot) => ev((prot) => {
    const g = window.__game, s = g.shift, r = s.absurd.rocket;
    const c = s.crowd.list.find((x) => x.state === 'waiting' && x !== window.__c && !x.event.protected && !s.react.mayhem.weapons.after.protects({ kind: 'customer', customer: x, person: x.person }) && !s.react.mayhem.bodies.busy(x.person));
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.sit = 0; c.path = []; c.pos.set(6.9, 0, -7.2); if (prot) c.event = { ...c.event, protected: true };
    window.__c = c; r.pos.set(6.9, 0, -3.6); r.vel.set(0, 0, 0); g.player.yaw = 0; g.player.pitch = -0.1; g.advance(0.05);
    return !!c;
  }, prot);
  const hit = await stand(false);
  await thrust(true); await adv(1.4, 1 / 60); await thrust(false);
  check('火箭椅：撞到一般客人，人會被撞開', hit && await ev(() => window.__game.shift.react.mayhem.bodies.busy(window.__c.person)), await ev(() => { const r = window.__game.shift.absurd.rocket, c = window.__c; return { d: +Math.hypot(r.pos.x - c.pos.x, r.pos.z - c.pos.z).toFixed(2) }; }));
  // 受保護的客人：椅子自己煞住，人沒事
  await adv(5, 1 / 60);
  await stand(true);
  await thrust(true); await adv(2.2, 1 / 60); await thrust(false);
  check('火箭椅：前面是受保護的客人會自己煞住，不會撞到', await ev(() => { const r = window.__game.shift.absurd.rocket, c = window.__c; return !window.__game.shift.react.mayhem.bodies.busy(c.person) && Math.hypot(r.pos.x - c.pos.x, r.pos.z - c.pos.z) > 0.6; }), await ev(() => { const r = window.__game.shift.absurd.rocket, c = window.__c; return { d: +Math.hypot(r.pos.x - c.pos.x, r.pos.z - c.pos.z).toFixed(2) }; }));
  // 下車：空白鍵
  await page.keyboard.down(' '); await adv(0.1, 1 / 60); await page.keyboard.up(' ');
  check('火箭椅：空白鍵下車，人站在椅子旁邊', await ev(() => { const g = window.__game, r = g.shift.absurd.rocket; return !r.riding && g.player.pos.distanceTo(r.pos) < 0.9 && !g.camera.userData.fovOverride; }));
  // 滅火器丟出去、撿回來（對著空地板丟，免得自動瞄準帶去打人）
  await ev(() => { const g = window.__game; g.player.pos.set(6.9, 0, -4.2); g.player.yaw = Math.PI; g.player.pitch = -0.7; g.advance(0.05); });
  await page.keyboard.press('f');
  const landed = await until(() => window.__game.shift.absurd.rocket.ext === 'floor', 10);
  const ext = await ev(() => { const g = window.__game, r = g.shift.absurd.rocket; if (r.extP) { const p = r.extP.mesh.position; g.player.pos.set(p.x + 0.7, 0, p.z - 0.7); window.__t.useAt([p.x, p.y, p.z]); } return [r.ext, g.shift.held?.kind ?? null]; });
  check('火箭椅：滅火器丟出去會躺在地上，可以撿回來', landed && ext[1] === 'extinguisher', ext);
}

// ---------- 山羊來開戶 ----------
if (want('goat')) {
  const head = () => ev(() => window.__t.world(window.__t.E('goat').goat.userData.head));
  // 照流程辦完
  await fresh('goat'); await seated('goat');
  check('山羊：進門抽號碼牌（第一張被吃掉），跟阿伯一起等', await until(() => { const e = window.__t.E('goat'); return e.tickets === 1 && e.c.state === 'waiting' && e.gp.distanceTo(e.c.pos) < 2; }, 12), await ev(() => { const e = window.__t.E('goat'); return { tickets: e.tickets, st: e.c.state, d: +e.gp.distanceTo(e.c.pos).toFixed(2), gp: e.gp.toArray(), cp: e.c.pos.toArray() }; }));
  await ev(() => window.__t.call('goat'));
  check('山羊：到窗口前腳搭上櫃檯', await until(() => { const e = window.__t.E('goat'); return e.gs === 'window' && e.rear > 0.9; }, 20));
  await adv(9);
  check('山羊：會把桌上的申請書吃掉，阿伯再寫一張', await ev(() => window.__t.E('goat').eaten === 1), await ev(() => window.__said.filter((x) => /吃紙/.test(x))));
  await adv(5);
  check('山羊：新的申請書會放回桌上', await ev(() => !!window.__game.shift.svc.items.form?.parent));
  await ev(() => window.__t.finish()); await adv(3);
  check('山羊：照流程辦完會收場', (await outcome('goat')).join() === 'served', await logs(/absurd_goat$/));
  check('山羊：跟阿伯一起出門，事件清乾淨', await until(() => !window.__t.E('goat'), 90));
  // 餵 DM、蓋退件章
  await fresh('goat'); await seated('goat'); await ev(() => window.__t.call('goat')); await until(() => window.__t.E('goat').rear > 0.9, 20);
  const fed = await ev(() => { const a = window.__t.pick('dm_rack'); const h = window.__t.world(window.__t.E('goat').goat.userData.head); const b = window.__t.useAt([h[0], h[1] + 0.15, h[2]]); return [a, b, window.__t.E('goat').dm]; });
  check('山羊：拿 DM 餵牠，牠會吃', fed[2] === 1, fed);
  await adv(9);
  check('山羊：嘴裡有 DM 的時候不吃單據', await ev(() => window.__t.E('goat').eaten === 0));
  await ev(() => { window.__t.pick('reject_stamp'); window.__t.useAt(window.__t.form()); }); await adv(6);
  check('山羊：蓋退件章會退件收場', (await outcome('goat')).join() === 'rejected', await logs(/absurd_goat$/));
  // 把繩子放掉
  await fresh('goat'); await seated('goat'); await ev(() => window.__t.call('goat')); await until(() => window.__t.E('goat').rear > 0.9, 20);
  const kn = await ev(() => window.__t.useAt([-0.2, 1.1, -0.4]));
  await adv(8);
  const ram = await ev(() => { const e = window.__t.E('goat'); return { gs: e.gs, butts: e.butts }; });
  check('山羊：解開繩子就衝撞大廳', kn === 'ab:rope' && ram.gs === 'rampage' && ram.butts >= 2, ram);
  check('山羊：受保護的客人不會被頂', await ev(() => { const s = window.__game.shift; return s.crowd.list.filter((c) => c.event?.protected || s.react.isFragileCust(c)).every((c) => !s.react.mayhem.bodies.busy(c.person)); }));
  // 逐格看：人真的被頂飛（離地、往前移動），長輩和弱勢客人不會
  const fly = await ev(() => { const g = window.__game, s = g.shift, e = window.__t.E('goat'), seen = new Set(); let len = 0, high = 0, frail = 0; for (let i = 0; i < 700 && e.gs === 'rampage'; i++) { g.advance(1 / 60, 1 / 60); for (const f of e.flying) { if (!seen.has(f.p) && f.st.t > 0.1) continue; /* 開始看的時候已經在飛或躺著的不算 */ seen.add(f.p); high = Math.max(high, f.p._offset.position.y); len = Math.max(len, f.st.anchor.distanceTo(f.from)); const o = s.crowd.list.find((x) => x.person === f.p); if (o && (o.event?.protected || s.react.isFragileCust(o) || o.person._look?.feature === 'elder')) frail++; } } return { n: seen.size, len: +len.toFixed(2), high: +high.toFixed(2), frail }; });
  check('山羊：頂到人會飛出去，長輩和弱勢客人不會', fly.frail === 0 && (fly.n === 0 || fly.high > 0.4), fly);
  check('山羊：衝撞完由阿伯帶走，事件收場', await until(() => window.__t.A().history.length > 0, 60) && (await outcome('goat')).join() === 'loose', await logs(/absurd_goat_loose/));
  // 拿東西丟牠：牠不會受傷，只會生氣
  await fresh('goat'); await seated('goat'); await adv(2);
  for (let i = 0; i < 5 && await ev(() => window.__t.E('goat').angry < 2); i++) { // 旁邊剛好有人會先砸到那個人，補丟。直接朝牠丟一顆印章（不經過「自動瞄準人」那一段）。從正上方丟：旁邊坐著的客人才不會擋到
    await ev(() => { const g = window.__game, s = g.shift, e = window.__t.E('goat'); const V = g.camera.position.constructor; const to = new V(e.gp.x + Math.sin(e.heading) * 0.2, 0.55, e.gp.z + Math.cos(e.heading) * 0.2), from = new V(to.x + 0.05, 2.3, to.z + 0.05); const m = s.branch.anchors.stamp.clone(); m.visible = true; s.projectiles.throw(m, from, to.clone().sub(from).normalize(), { kind: 'stamp', aim: to }); });
    await adv(1.2, 1 / 60);
  }
  const mad = await ev(() => { const e = window.__t.E('goat'); return { angry: e.angry, gs: e.gs, there: !!e.goat.parent }; });
  check('山羊：被丟兩次會生氣衝撞，羊還在（不會受傷）', mad.angry >= 2 && mad.gs === 'rampage' && mad.there, mad);
  check('山羊：生氣衝撞完也會收場', await until(() => window.__t.A().history.length > 0, 60) && (await outcome('goat')).join() === 'angry', await ev(() => { const e = window.__t.E('goat'); return { hist: window.__t.A().history, gs: e?.gs, rampT: e?.rampT, butts: e?.butts, caught: e?.caught, c: e?.c.state }; }));
  // 放著不管
  await fresh('goat'); await seated('goat');
  await ev(() => { window.__t.E('goat').waitT = 163; }); await adv(8);
  check('山羊：放著不管，阿伯等到羊餓了就走', (await outcome('goat')).join() === 'bored', await logs(/absurd_goat$/));
}

// ---------- ATM 吐珍奶 ----------
if (want('boba')) {
  const flowing = () => until(() => window.__t.E('boba')?.on, 40);
  await fresh('boba');
  check('珍奶：有人插卡，提款機開始噴', await flowing());
  // 事件中照樣叫號
  await page.keyboard.press('1'); await adv(0.5);
  check('珍奶：噴的時候照樣可以叫號', await ev(() => !!window.__game.shift.svc && !window.__game.shift.svc.customer.abOwner));
  check('珍奶：客人拿杯子排隊，喝得到', await until(() => window.__t.E('boba')?.served >= 1, 30));
  let cup; for (let i = 0; i < 6; i++) { cup = await ev(() => { const g = window.__game; g.player.pos.set(-6.2, 0, -8.5); return [window.__t.pick('ab:cup'), g.shift.held?.kind ?? null]; }); if (cup[1]) break; await adv(1); } // 有人剛好走過去會擋一下，5 秒內要接得到。站在出口前面不走的（插卡那位以前喝了就不走）會一直擋住，那就是錯
  check('珍奶：自己也接得到一杯', cup[1] === 'drink', cup);
  check('珍奶：地上會滑，走過去的人會滑倒', await until(() => window.__t.E('boba')?.puddles.some((p) => p.patch.falls > 0), 40));
  check('珍奶：受保護的客人不會滑倒', await ev(() => { const s = window.__game.shift; return s.crowd.list.filter((c) => c.event?.protected || s.react.isFragileCust(c)).every((c) => !s.react.mayhem.bodies.busy(c.person)); }));
  const falls = await logs(/knockdown/);
  check('珍奶：事件簿寫「踩到珍珠奶茶滑倒」', falls.some((x) => /踩到地上的珍珠奶茶滑倒/.test(x)), falls.slice(0, 2));
  check('珍奶：放著不管，賣完就停', await until(() => window.__t.A().history.length > 0, 100) && (await outcome('boba')).join() === 'dry', await logs(/absurd_boba/));
  // 貼故障：換下一台噴，貼完三張一起爆再停
  await fresh('boba'); await flowing();
  const at = [];
  for (let i = 0; i < 3; i++) { at.push(await ev(() => { const g = window.__game, e = window.__t.E('boba'); g.player.pos.set(-6.3, 0, e.hitAtm.position.z + 0.1); return [window.__t.pick('ab:atm'), e.at]; })); await adv(2); }
  check('珍奶：貼「故障」，換隔壁那台噴', at.map((x) => x[1]).join() === '0,1,2', at);
  check('珍奶：三台都貼完，一起噴一陣才停', await until(() => window.__t.A().history.length > 0, 20) && (await outcome('boba')).join() === 'signed', await logs(/absurd_boba/));
  check('珍奶：地上會乾，事件清乾淨', await until(() => !window.__t.E('boba') && !window.__t.A().slick.patches.length, 60));
  // 打話機報修
  await fresh('boba'); await flowing(); const ph = await ev(() => { window.__game.player.pos.set(0, 0, 1.05); return window.__t.pick('phone'); });
  check('珍奶：報修，工程師試喝完修好', await until(() => window.__t.A().history.length > 0, 60) && (await outcome('boba')).join() === 'repaired', [ph, ...await logs(/absurd_boba/)]);
}

// ---------- 一卡車零錢 ----------
if (want('coins')) {
  const spilled = () => until(() => window.__t.E('coins')?.phase === 'spilled', 60);
  await fresh('coins');
  check('零錢：推車翻倒，硬幣倒在大廳', await spilled() && await ev(() => window.__t.E('coins').sea.live > 500));
  await page.keyboard.press('1'); await adv(0.5);
  check('零錢：滿地硬幣照樣可以叫號', await ev(() => !!window.__game.shift.svc && !window.__game.shift.svc.customer.abOwner));
  check('零錢：警衛來擺「小心地滑」，自己先滑倒', await until(() => window.__t.E('coins').patch.falls > 0, 30) && await until(() => window.__t.E('coins').signed, 20), await logs(/knockdown/));
  check('零錢：大叔去抽號碼牌等叫號', await seated('coins'));
  await ev(() => window.__t.call('coins')); await adv(1);
  await ev(() => { const g = window.__game, k = g.shift.absurd.k; for (let i = 0; i < 3; i++) { k.advance(); g.advance(0.3); } });
  await adv(4);
  check('零錢：數到一半被問時間，要重數', await ev(() => window.__t.E('coins').recount === 1 && window.__game.shift.svc.stepIndex === 1), await ev(() => window.__said.filter((x) => /幾點|數到哪/.test(x))));
  await ev(() => window.__t.finish()); await adv(3);
  check('零錢：數完收場', (await outcome('coins')).join() === 'served', await logs(/absurd_coins/));
  check('零錢：硬幣收回推車、推車離開', await until(() => !window.__t.E('coins'), 40));
  // 滅火器
  await fresh('coins'); await spilled();
  await ev(() => { const g = window.__game, t = window.__t; g.player.pos.set(5.6, 0, 1.6); t.useAt([5.95, 0.25, 3.1]); });
  for (let i = 0; i < 16; i++) {
    await ev((i) => { const g = window.__game, s = g.shift, e = window.__t.E('coins'); if (!e || e.over) return; const x = -1.2 + (i % 6) * 0.75, z = -2.9 - Math.floor(i / 6) * 1.5; g.player.pos.set(x, 0, z); g.player.yaw = 0; g.player.pitch = -0.5; g.advance(0.02); s.hover = null; s.absurd.use(null); }, i);
    await adv(0.9, 1 / 30); await ev(() => window.__game.shift.absurd.release());
  }
  check('零錢：滅火器吹得走硬幣', (await outcome('coins')).join() === 'blown', [await logs(/absurd_coins/), await ev(() => window.__t.E('coins')?.sea.blown)]);
  // 2 號、退件、放著不管
  await fresh('coins'); await seated('coins'); await ev(() => window.__t.call('coins')); await adv(1); await hello(); await page.keyboard.press('5'); await adv(4);
  check('零錢：請他洽 2 號也會收場', ['shoved', 'ignored'].includes((await outcome('coins')).join()), await logs(/absurd_coins/));
  await fresh('coins'); await seated('coins'); await ev(() => window.__t.call('coins')); await adv(1); await ev(() => { window.__t.pick('reject_stamp'); window.__t.useAt(window.__t.form()); }); await adv(4);
  check('零錢：蓋退件章會退件', (await outcome('coins')).join() === 'rejected');
  await fresh('coins'); await seated('coins'); await ev(() => { window.__t.E('coins').waitT = 119; }); await adv(4);
  check('零錢：放著不管，他自己撿完走人', (await outcome('coins')).join() === 'bored', await logs(/absurd_coins/));
}

// ---------- 金庫裡的秘密 ----------
if (want('vault')) {
  const boot = async (kind, opt) => { await ev((k) => { globalThis.__absurdVault = k; }, kind); await fresh('vault', opt); await until(() => !!window.__t.E('vault'), 8); await adv(3); };
  const openIt = () => ev(() => { window.__game.player.pos.set(6.5, 0, 2.6); return window.__t.pick('ab:vault'); });
  const home = () => ev(() => { const s = window.__game.shift; return s.boss.group.position.z < 4 && Math.abs(s.boss.group.rotation.x) < 0.01; });
  for (const kind of ['karaoke', 'nap', 'stock']) {
    await boot(kind);
    const id = await openIt(); await adv(2);
    check(`金庫（${kind}）：打得開`, id === 'ab:vault' && await ev(() => window.__t.E('vault').open === 1), id);
    if (kind === 'karaoke') { await ev(() => window.__game.player.pos.set(0, 0, 1.05)); await adv(0.3); /* 叫號要回 3 號座位才按得到 */ await page.keyboard.press('1'); await adv(0.3); check('金庫：開著的時候照樣可以叫號', await ev(() => !!window.__game.shift.svc)); await ev(() => window.__game.player.pos.set(6.5, 0, 2.6)); }
    await ev(() => window.__t.pick('ab:join')); await adv(10);
    check(`金庫（${kind}）：一起${{ karaoke: '唱', nap: '叫他起床', stock: '拿一箱' }[kind]}`, (await outcome('vault')).join() === 'sang', await logs(/absurd_vault/));
    check(`金庫（${kind}）：收乾淨，襄理回到外面`, await until(() => !window.__t.E('vault'), 60) && await home());
    await boot(kind); await openIt(); await adv(2);
    await ev(() => { window.__game.player.pos.set(0, 0, 1.05); window.__t.press('mic'); }); await adv(9);
    check(`金庫（${kind}）：廣播給全大廳聽`, (await outcome('vault')).join() === 'broadcast', await logs(/absurd_vault/));
    await boot(kind); await openIt(); await adv(2);
    for (let i = 0; i < 2; i++) { if (await ev(() => window.__t.A().history.length)) break; await ev(() => { window.__game.player.pos.set(7.3, 0, 2.6); return window.__t.pick('ab:vault'); }); await adv(1.5); } // 團購箱子會卡門，要推兩次
    check(`金庫（${kind}）：關回去當沒看到`, (await outcome('vault')).join() === 'ignored', await logs(/absurd_vault/));
    await boot(kind); await ev(() => { window.__t.E('vault').t = 84; }); await adv(6);
    check(`金庫（${kind}）：放著不管`, (await outcome('vault')).join() === 'left', await logs(/absurd_vault/));
    check(`金庫（${kind}）：放著不管也收得乾淨`, await until(() => !window.__t.E('vault'), 60) && await home());
  }
  await ev(() => { delete globalThis.__absurdVault; }); await fresh('vault', { boss: false }); await until(() => !!window.__t.E('vault'), 8);
  check('金庫：襄理請假那天，裡面是團購倉庫', await ev(() => window.__t.E('vault').kind === 'stock'));
}

// ---------- 土地公來開戶 ----------
if (want('temple')) {
  const arrive = async () => { await fresh('temple'); await seated('temple'); await ev(() => window.__t.call('temple')); await adv(2); };
  await arrive();
  // 三個聖筊之前蓋不了章
  await ev(() => { const g = window.__game, k = g.shift.absurd.k; k.advance(); g.advance(0.3); k.advance(); g.advance(0.3); });
  await ev(() => { window.__t.pick('stamp'); window.__t.useAt(window.__t.form()); }); await adv(0.5);
  check('土地公：還沒擲到三個聖筊，核章核不下去', await ev(() => { const s = window.__game.shift; return s.svc?.stepIndex === 2 && window.__t.E('temple').yes === 0; }));
  const cast = [];
  for (let i = 0; i < 14 && await ev(() => window.__t.E('temple').yes < 3); i++) { cast.push(await ev(() => window.__t.pick('ab:bwa'))); await adv(1.8, 1 / 30); }
  check('土地公：擲筊擲到三個聖筊', cast.length >= 3 && await ev(() => window.__t.E('temple').yes === 3), cast.length);
  await ev(() => window.__t.finish()); await adv(3);
  check('土地公：核章開戶完成', (await outcome('temple')).join() === 'served', await logs(/absurd_temple$/));
  check('土地公：廟公抱著神像離開，事件清乾淨', await until(() => !window.__t.E('temple'), 90));
  // 什麼都不知道、只照便利貼和黃圈指的點，也要辦得完（之前一直叫人蓋章，蓋又蓋不下去）
  await arrive(); const led = []; const calm = (v) => ev((v) => { const R = window.__game.shift.react.rage; if (R) R.off = v; }, v); await calm(true); // 只量土地公這件事：剛好有別的客人發作的話，便利貼會先教你處理他（那是對的），這裡只會照著點、不會應付奧客
  for (let i = 0; i < 40 && !(await outcome('temple')).length; i++) { led.push(await ev(() => { const g = window.__game, t = g.player.autoTarget, goal = document.getElementById('goalText').textContent; if (t?.look) window.__t.useAt([t.look.x, t.look.y, t.look.z]); return goal; })); await adv(1.2, 1 / 30); }
  check('土地公：只照便利貼指的做也辦得完', (await outcome('temple')).join() === 'served' && led.some((x) => /筊/.test(x)), [...new Set(led)]); await calm(false);
  // 丟東西會轉彎打到襄理
  await arrive();
  await ev(() => { const g = window.__game, s = g.shift, e = window.__t.E('temple'), V = g.camera.position.constructor; const to = e.statue.position.clone(); to.y += 0.25; const from = new V(to.x, 1.6, 0.7); const mesh = e.pair[0].clone(); s.scene.add(mesh); s.projectiles.throw(mesh, from, to.clone().sub(from).normalize(), { kind: 'stamp', speed: 9 }); });
  await adv(3, 1 / 60);
  check('土地公：往祂那邊丟的東西會轉彎打到襄理', await ev(() => window.__t.E('temple').turned === 1) && (await logs(/throw_hit/)).some((x) => /襄理/.test(x)), [await logs(/absurd_temple_turn/), await logs(/throw_hit/)]);
  check('土地公：神像好好的，廟公也沒事', await ev(() => { const e = window.__t.E('temple'); return !!e.statue.parent && !window.__game.shift.react.mayhem.bodies.busy(e.c.person); }));
  // 問祂要不要辦卡、退件
  await ev(() => window.__t.pick('dm_rack')); await adv(4);
  check('土地公：推銷信用卡，祂說不用', (await ev(() => window.__said.join())).includes('祂說不用'));
  await ev(() => { window.__t.pick('reject_stamp'); window.__t.useAt(window.__t.form()); }); await adv(5);
  check('土地公：蓋退件章會退件', (await outcome('temple')).join() === 'rejected', await logs(/absurd_temple$/));
  await fresh('temple'); await seated('temple'); await ev(() => { window.__t.E('temple').waitT = 169; }); await adv(5);
  check('土地公：放著不管，祂說改天再來', (await outcome('temple')).join() === 'bored', await logs(/absurd_temple$/));
}

// ---------- 15:29 永遠關不了門 ----------
if (want('clock')) {
  const pulled = () => until(() => window.__t.E('clock')?.pulls >= 1, 30);
  await fresh('clock');
  check('時鐘：襄理把鐘往回撥', await pulled());
  // 坐在 3 號背對鐘也會發現：左上角時間往回跳、客人抬頭；過幾秒恢復正常
  await ev(() => { const e = window.__t.E('clock'); e.gazeT = 0; e.pullT = 0; window.__game.shift.minutes = 929.6; });
  const seen = await ev(() => { const g = window.__game, e = window.__t.E('clock'), hud = []; let up = 0; for (let i = 0; i < 60; i++) { g.advance(0.05, 0.05); const t = document.getElementById('clock').textContent; if (hud.at(-1) !== t) hud.push(t); if (e.gazeT > 0) up = Math.max(up, g.shift.crowd.list.filter((c) => c.person._hasTarget).length); } g.advance(1.5, 0.05); return { hud, up, left: g.shift.crowd.list.filter((c) => c.person._hasTarget && c !== g.shift.svc?.customer).length }; });
  check('時鐘：背對著鐘也會發現（左上時間倒退、客人抬頭），之後恢復', ['15:29', '15:28', '15:27'].every((x) => seen.hud.includes(x)) && seen.up >= 3 && seen.left === 0, seen);
  await page.keyboard.press('1'); await adv(0.3);
  check('時鐘：撥鐘的時候照樣可以叫號', await ev(() => !!window.__game.shift.svc));
  check('時鐘：放著不管，會撥到上限為止', await until(() => window.__t.A().history.length > 0, 70) && (await outcome('clock')).join() === 'stretched', await logs(/absurd_clock/));
  check('時鐘：整局最多多出 6 分鐘（40 秒）', await ev(() => window.__t.E('clock').used <= 6));
  check('時鐘：最後還是關得了門', await until(() => window.__game.shift.phase !== 'shift', 40));
  await fresh('clock'); await pulled();
  const f = await ev(() => { window.__game.player.pos.set(-2.6, 0, 3.0); return [window.__t.pick('ab:fwd'), +(window.__game.shift.minutes - 900).toFixed(1)]; }); await adv(4);
  check('時鐘：撥回來', (await outcome('clock')).join() === 'fixed' && f[1] > 29, [f, ...await logs(/absurd_clock/)]);
  await fresh('clock'); await pulled();
  // 派出所已經在路上：鐘往回撥，他們到的時間要跟著撥，不然窗口那位要多等好幾分鐘
  const eta = await ev(() => { const g = window.__game, s = g.shift, call = { type: 'assist', svc: {}, at: s.minutes + 1 }; let hit = 0; s.police.calls.push(call); s.ledger.later(1, () => { hit++; }, 'test'); const q = s.ledger.queue.at(-1), m = s.minutes; g.player.pos.set(-4.4, 0, 3.0); window.__t.pick('ab:back'); const o = { back: +(m - s.minutes).toFixed(1), call: +(call.at - s.minutes).toFixed(2), later: +(q.at - s.minutes).toFixed(2) }; s.police.calls = s.police.calls.filter((x) => x !== call); s.ledger.queue = s.ledger.queue.filter((x) => x !== q); return o; });
  check('時鐘：撥回去以後，已經叫來的員警和排好的後果不會跟著晚到', eta.back > 1 && eta.call <= 1 && eta.later <= 1, eta);
  await fresh('clock'); await pulled();
  for (let i = 0; i < 2; i++) { await ev(() => { window.__game.player.pos.set(-4.4, 0, 3.0); return window.__t.pick('ab:back'); }); await adv(1); }
  await adv(4);
  check('時鐘：跟著往前撥，也有上限', (await outcome('clock')).join() === 'teamed' && await ev(() => window.__t.E('clock').used === 6), await logs(/absurd_clock/));
  await fresh('clock'); await pulled();
  await ev(() => { const g = window.__game, s = g.shift, e = window.__t.E('clock'), V = g.camera.position.constructor; const from = new V(-2.6, 1.6, 1.6), to = new V(-3.1, 2.62, 4.5), m = e.fast.clone(); m.scale.setScalar(0.1); s.scene.add(m); s.projectiles.throw(m, from, to.sub(from).normalize(), { kind: 'stamp', speed: 14 }); });
  await adv(1, 1 / 60);
  check('時鐘：打下來就下班', (await outcome('clock')).join() === 'smashed' && await until(() => window.__game.shift.phase !== 'shift', 20), await logs(/absurd_clock/));
}

// ---------- 這一班抽哪幾個 ----------
if (want('plan')) {
  await ev(() => localStorage.removeItem('guiyuan.absurd.last'));
  const plans = [];
  for (let i = 0; i < 4; i++) { await fresh(null); plans.push(await ev(() => window.__t.A().plan.map((p) => ({ name: p.name, at: Math.round(p.at) })))); }
  const all = await ev(() => import('/src/game/absurd/index.js').then((m) => m.eventNames()));
  check('每班抽 2～3 個事件', plans.every((p) => p.length >= 2 && p.length <= 3), plans.map((p) => p.map((x) => x.name).join('+')));
  check('第一個事件排在前兩分鐘內', plans.every((p) => p[0].at <= 120), plans.map((p) => p[0].at));
  const repeat = plans.slice(1).some((p, i) => p.some((x) => plans[i].some((y) => y.name === x.name)));
  check(`同一個事件不連兩班出現（共 ${all.length} 個事件）`, !repeat);
  await adv(125);
  // 平常什麼時候開始由節奏總管決定：第一件可能是對手戲，荒唐事件排在它後面
  const big = await ev(() => window.__game.shift.pace.log.filter((x) => /^▶ (scene|absurd)/.test(x.what)));
  check('不指定事件：兩分鐘內真的有一件大事開始（對手戲或荒唐事件）', big.length > 0, big.map((x) => `${x.what}@${x.t}`).join());
}

check('沒有 JS 錯誤', errors.length === 0, errors.slice(0, 5));
await browser.close();
const bad = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - bad.length}/${checks.length} 通過，${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
if (bad.length) { console.log('沒過：' + bad.map((c) => c.name).join('；')); process.exit(1); }
