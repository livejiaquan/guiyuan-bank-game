// 櫃檯手感：蓋章、點鈔、丟東西的準星（src/game/desk-feel.js）。遊戲時間自己推，約 20 秒。
// node tools/desk-test.mjs [網址]　PHONE=1 用手機尺寸
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5173/', phone = !!process.env.PHONE, t0 = Date.now();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--ignore-gpu-blocklist'] });
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 640, height: 360 } })).newPage(), errs = [];
page.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) errs.push(e.message); });
await page.goto(`${url}?shot=play&quality=low&greet=off&rage=off&absurd=`);
await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 90000 });
const rows = await page.evaluate(() => {
  const g = window.__game, P = g.player, V = P.pos.constructor, out = [], check = (n, ok, info) => out.push([n, !!ok, info]);
  const s = g.shift; s.police.patrols = []; s.nextArrival = 99; s.errandCd = 1e9; /* 外場任務會把你帶離櫃檯，叫不到客人 */ const snd = [], play = s.audio.play; s.audio.play = function (n, o) { snd.push(n === 'counting_machine' && o?.rate !== 1.15 ? '別處的點鈔聲' : n); /* 1.15＝你桌上那台（desk-feel.js）；後面有人在點鈔、2 號窗口也會放同一種聲音 */ return play.call(this, n, o); };
  const adv = (sec) => g.advance(sec, 1 / 60), use = (id) => { s.hover = { id }; P.onAction('use'); P.onAction('useRelease'); };
  // 叫一位客人，停在某一步
  const at = (name, last = false) => {
    for (let i = 0; i < 120 && !s.svc?.arrived; i++) { if (!s.svc) P.onAction('quick:call'); adv(0.5); }
    if (!s.svc?.arrived) throw new Error(`60 秒叫不到客人（要量「${name}」）：${JSON.stringify({ 階段: s.phase, 幾點: +s.minutes.toFixed(1), 等候: s.crowd.waiting.length, 窗口: s.svc ? { 走路: s.svc.walkT, 人: s.svc.customer.state, 在: [s.svc.customer.pos.x, s.svc.customer.pos.z].map((x) => +x.toFixed(1)) } : null, 對手戲: !!s.sceneplay?.on, 保釋: !!s.bail, 追捕: !!s.police.chasing, 鬧: s.react.rage?.hot ?? null, 紙條: !!s.note, 你離開: !!s.away, 外場: s.errand?.def.id ?? null, 手上: s.held?.kind ?? null, 章: !!s.desk.busy, 點鈔: !!s.desk.run, 人在: [P.pos.x, P.pos.z].map((x) => +x.toFixed(1)) })}`);
    const v = s.svc; v.steps = last ? ['id', name] : ['id', name, 'give']; v.stepIndex = 1; v.flaw = null; v.flawState = null; v.fake = 'none'; v.patience = 1; s.held = null; snd.length = 0; adv(0.1); return v;
  };
  const marks = () => s.dynamic.length;

  let v = at('stamp'); use('stamp'); adv(0.3); let m0 = marks(); snd.length = 0; use('form'); adv(0.1);
  const early = [v.stepIndex, marks() - m0, snd.includes('stamp')]; adv(0.1); const hit = [v.stepIndex, marks() - m0, snd.includes('stamp'), s.held?.kind]; adv(0.5);
  check('蓋章：落下那一格才有聲音和印記，抬手才進下一步，章自己放回去', !early[1] && !early[2] && hit[0] === 1 && hit[1] === 1 && hit[2] && hit[3] === 'stamp' && v.stepIndex === 2 && !s.held && s.branch.anchors.stamp.visible && !P.reach, { early, hit, end: v.stepIndex });

  v = at('stamp'); use('stamp'); adv(0.3); m0 = marks(); use('form'); use('form'); adv(0.05); use('form'); adv(1);
  check('蓋章：連按三下只蓋一個、只前進一步', marks() - m0 === 1 && v.stepIndex === 2 && !s.held, { marks: marks() - m0, step: v.stepIndex });

  v = at('stamp'); use('stamp'); adv(0.3); use('form'); adv(0.08); P.onAction('throw'); adv(1);
  check('蓋章：還沒落下就把章丟出去，不算蓋，手會收回來', v.stepIndex === 1 && !P.reach && !s.desk.press, { step: v.stepIndex });
  adv(3);

  v = at('stamp'); use('stamp'); adv(0.3); m0 = marks(); use('form'); adv(0.05); s.svc = null; adv(1); const gone = !P.reach && !s.held; s.svc = v; adv(0.05);
  check('蓋章：手還沒落下客人就走了，不扣分、不卡住', gone && v.stepIndex === 1, { gone });

  v = at('stamp', true); use('stamp'); adv(0.3); use('form'); adv(0.3); const still = s.held?.kind; adv(0.6);
  check('蓋章是最後一步：章壓在紙上停一下，抬手才辦完', still === 'stamp' && !s.held && !P.reach && (s.svc !== v || v.stepIndex === 2), { still });
  adv(6);

  v = at('stamp'); const W = s.react.mayhem.weapons; W.unlocked = true; s.hand.to({ weapon: 'pistol' }); adv(0.6); use('stamp'); adv(0.4); const slung = s.hand.slung; use('form'); adv(1.6);
  check('拿著槍去蓋章：槍插腰間，蓋完自己拔回來', slung === 'pistol' && W.cur === 'pistol' && v.stepIndex === 2 && !P.reach, { slung, cur: W.cur, step: v.stepIndex });
  s.hand.to(null); W.unlocked = false; adv(0.6);

  v = at('stamp'); v.fault = s.deck.paper.fault('form', 'name'); v.fault.wrong = '戶名寫錯'; v.flaw = 'form'; v.flawState = 'shown'; use('reject_stamp'); adv(0.3); m0 = marks(); use('form'); adv(0.2); const rm = marks() - m0; adv(1.2);
  check('退件章：印記出來、退件的規則照舊', rm === 1 && !v.flaw && v.flawState === 'done' && !P.reach, { rm, flaw: v.flaw });
  adv(8);

  v = at('count'); use('counter_machine'); adv(0.3); const mid = v.stepIndex; use('counter_machine'); adv(0.6);
  check('點鈔：跑完才算、嗶一聲；跑到一半再按不會重來也不會多跳一步', mid === 1 && v.stepIndex === 2 && snd.includes('count_done_beep') && snd.filter((x) => x === 'counting_machine').length === 1, { mid, end: v.stepIndex, snd: snd.join() });

  v = at('count'); v.fake = 'pending'; use('counter_machine'); adv(0.3); const a = v.fake; adv(0.25);
  check('點鈔有偽鈔：跑到一半卡住、叫你挑出來，不會前進', a === 'pending' && v.fake === 'shown' && v.stepIndex === 1 && !!s.fakeBill && !snd.includes('count_done_beep'), { a, b: v.fake });
  use('fakebill'); adv(0.4);

  v = at('count'); use('counter_machine'); adv(0.2); s.svc = null; adv(1); check('點鈔：機器還在跑客人就走了，不當掉', !s.desk.run, {}); s.svc = v; adv(0.05);

  v = at('id'); const ring = document.getElementById('aimRing'); adv(0.1); const empty = ring.className;
  use('ticket_roll'); adv(0.3); const face = (q) => { P.pos.set(0, 0, 1.05); adv(1 / 60); const e = g.camera.position; P.yaw = Math.atan2(-(q.x - e.x), -(q.z - e.z)); P.pitch = Math.atan2(q.y - e.y, Math.hypot(q.x - e.x, q.z - e.z)); P.guideT = 0; adv(2 / 60); /* 兩格：圈比「E 說話」先算，剛轉過去的第一格還不知道要讓開 */ };
  const c = v.customer.person, chest = c.getHeadPosition(new V()); chest.y -= 0.35; face(chest); const on = ring.className, tg = s.throwTarget()?.person === c;
  const r = ring.getBoundingClientRect(), low = (d) => { const h = c.getHeadPosition(new V()); h.y -= d; h.project(g.camera); return [(h.x * 0.5 + 0.5) * innerWidth, (-h.y * 0.5 + 0.5) * innerHeight]; }, [hx, hy] = low(0.36), hint = document.getElementById('hint'), hb = hint.classList.contains('on') && getComputedStyle(hint).display !== 'none' ? hint.getBoundingClientRect() : null;
  const ry = r.y + r.height / 2, px = Math.hypot(r.x + r.width / 2 - hx, ry - Math.max(hy, hb ? hb.bottom + r.height / 2 : 0)), chin = low(0.21)[1], clear = r.top >= chin - 1 && (!hb || hb.top >= chin - 1 && r.top >= hb.bottom - 1); // 圈在胸口（有「E 說話」就在它下面），兩樣都不蓋到臉
  P.onAction('throw'); let struck = false; for (let i = 0; i < 90 && !struck; i++) { adv(1 / 60); struck = s.projectiles.list.some((q) => q.hits.includes(c) || q.catcher?.person === c); }
  P.pitch = 0.85; P.guideT = 0; use('ticket_roll'); adv(1 / 30); P.pitch = 0.85; adv(1 / 60); const free = ring.className;
  check('準星圈：空手沒有、對到人套在胸口（不蓋臉）、沒對到只剩小點，丟出去真的打到圈起來的人', empty === '' && on === 'on' && tg && px < 6 && clear && struck && free === 'on free', { empty, on, tg, px: +px.toFixed(1), clear, chin: Math.round(chin), ring: [Math.round(r.top), Math.round(r.bottom)], hint: hb && [Math.round(hb.top), Math.round(hb.bottom)], struck, free });
  s.audio.play = play; return out;
});
// 蓋到一半收班：下一班手不能卡在桌上
await page.evaluate(() => { const g = window.__game, s = g.shift; s.held = null; s.hover = { id: 'stamp' }; g.player.onAction('use'); g.advance(0.3, 1 / 60); s.hover = { id: 'form' }; g.player.onAction('use'); g.advance(0.1, 1 / 60); s.endNow?.('fired'); g.advance(3, 1 / 30); });
const again = await page.waitForSelector('#again', { state: 'visible', timeout: 15000 }).then(() => true, () => false);
if (again) { await page.evaluate(() => document.getElementById('again').click()); await page.waitForFunction(() => window.__game.state() === 'play', null, { timeout: 30000 }).catch(() => {}); }
const next = await page.evaluate(() => { const g = window.__game; g.advance(0.5, 1 / 60); return { reach: !!g.player.reach, held: g.shift.held?.kind ?? null, ring: document.getElementById('aimRing').className, state: g.state() }; });
rows.push(['蓋到一半收班再上一班：手和準星圈都歸位', again && next.state === 'play' && !next.reach && !next.held && next.ring === '', next]);
for (const [n, ok, info] of rows) console.log(`${ok ? '✓' : '✗'} ${n}${ok ? '' : '　' + JSON.stringify(info)}`);
if (errs.length) console.log('✗ JS 錯誤：' + [...new Set(errs)].slice(0, 4).join(' | '));
const bad = rows.filter((r) => !r[1]).length + (errs.length ? 1 : 0);
console.log(`${rows.length - rows.filter((r) => !r[1]).length} 通過、${bad} 沒過，${Math.round((Date.now() - t0) / 1000)} 秒`);
await browser.close(); process.exit(bad ? 1 : 0);
