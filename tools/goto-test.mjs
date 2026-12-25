// 自動前往（真的按住 Q、真的用手指點便利貼）。所有起點 × 所有目標的窮舉在 tools/route-test.mjs；這裡走真的遊戲迴圈：
//   phone：從行內八個地方點「自動前往」回座位；外場任務；追長腳的 1 元、攔珮珮姐、躺在地上的 1 元，追到就抓；警察要來時走到還沒處理的人旁邊；不想找了可以直接結束。
//   pc：同樣的事按住 Q，到了按 E；派出所打過之後提示會換、再打不會變成團購專線。
// node tools/goto-test.mjs [vite 網址] [--only=phone,pc] [--shot=資料夾]
import { chromium } from 'playwright-core';
const base = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5461/', arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const only = arg('only')?.split(','), shot = arg('shot'), t0 = Date.now();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0, n = 0; const errors = [];
const check = (name, ok, info = '') => { n++; if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
async function open(phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 7; const R = Math.random = () => { if (window.__rnd != null) return window.__rnd; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  const load = async () => {
    await page.goto(`${base}?shot=play&absurd=none&quality=low&greet=off&rage=off`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.mayhem.weapons, null, { timeout: 90000, polling: 200 });
    await page.evaluate(() => {
      const g = window.__game, s = g.shift, P = g.player; const end = s.endNow.bind(s); s.endNow = (k) => (window.__let ? end(k) : 0);
      window.T = {
        hold() { if (s.phase === 'shift') { s.minutes = Math.min(s.minutes, 14 * 60 + 12); s.errandCd = 9999; s.nextArrival = 99; } },
        go(sec, f, step = 0.05) { for (let i = 0; i < sec / step; i++) { this.hold(); g.advance(step, step); if (f?.()) return +(i * step).toFixed(1); } return null; },
        far: (x, z) => Math.hypot(P.pos.x - x, P.pos.z - z), xz: () => `${P.pos.x.toFixed(1)},${P.pos.z.toFixed(1)}`,
        put(x, z) { P.pos.set(x, 0, z); P.guideT = P.gazeT = P.guideLater = 0; P.keys = {}; T.go(0.15); },
        note: () => { const b = document.getElementById('goal').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, tap: document.getElementById('goal').classList.contains('tap'), text: document.getElementById('goalText').textContent }; },
        toasts: () => [...document.querySelectorAll('.toast')].map((e) => e.textContent),
      };
      s.introT = 0; T.go(0.5);
    });
  };
  await load();
  const ev = (fn, a) => page.evaluate(fn, a), t = { ctx, page, ev, load, tap: async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await new Promise((r) => setTimeout(r, 30)); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } };
  // 開始自動前往：手機點便利貼、電腦按住 Q
  t.start = async () => { if (!phone) { await page.keyboard.down('q'); return ''; } const b = await ev(() => T.note()); if (!b.tap) return `便利貼不能點（${b.text}）`; await t.tap(b.x, b.y); return ''; };
  t.stop = async () => { if (!phone) await page.keyboard.up('q'); };
  t.snap = async (name) => { if (!shot) return; await ev(() => window.__game.renderer.render(window.__game.scene, window.__game.camera)); await page.screenshot({ path: `${shot}/${name}.png` }); };
  return t;
}
async function all(phone) {
  const t = await open(phone), { ev, page } = t, L = phone ? '手機' : '電腦';
  // 從各處回座位
  const from = [[-8.2, -13], [7.9, -12.8], [-7.6, -1.3], [6, -1.2], [7.6, -1.1], [8.45, 0], [7.6, 3.4], [-7.8, 1.1], [5.7, 4.1], [-3.6, 3.4]], slow = [];
  for (const [x, z] of from) {
    await ev(({ x, z }) => T.put(x, z), { x, z });
    const no = await t.start(), sec = await ev(() => T.go(25, () => T.far(0, 1.05) < 0.35)); await t.stop();
    if (no && sec === null) { slow.push(`${x},${z}：${no}`); continue; } if (sec === null) slow.push(`${x},${z} 停在 ${await ev(() => { const s = window.__game.shift, P = window.__game.player, t = P.autoTarget; return JSON.stringify([T.xz(), P.guideT, t?.pos.x, t?.pos.z, t?.pos.via, T.note().text, P.enabled, !!s.svc]); })}`);
  }
  check(`${L}：從 ${from.length} 個地方回 3 號座位`, !slow.length, slow.join('；'));
  // 拿存摺去後面的補登機：心急的人會一直點便利貼，也要走得到
  await ev(() => { const s = window.__game.shift, of = s.deck.stepsFor; T.put(0, 1.05); s.deck.stepsFor = () => ['passbook', 'give']; try { s.debugArch('office', { cat: null }) ?? s.debugCall({ safe: true }); } finally { s.deck.stepsFor = of; } const v = s.svc; v.steps = ['passbook', 'give']; v.stepIndex = 0; v.flaw = null; v.flawState = 'none'; T.go(0.3); s.react.greet?.end?.(); T.go(4); s.hover = { id: 'passbook', obj: v.items.passbook }; window.__game.player.onAction('use'); T.go(0.3); });
  { const held = await ev(() => window.__game.shift.held?.kind), notes = []; let sec = null; for (let i = 0; i < 16 && sec === null; i++) { if (phone || !i) await t.start(); const r = await ev(() => ({ sec: T.go(0.6, () => T.far(2.6, 3.45) < 0.35), note: T.note().text })); notes.push(r.note); if (r.sec !== null) sec = +(i * 0.6 + r.sec).toFixed(1); } await t.stop();
    check(`${L}：拿存摺去補登機，一直點也走得到`, held === 'passbook' && sec !== null && !notes.some((x) => /走回/.test(x)), `${held}、${sec} 秒；提示 ${[...new Set(notes)].join('→')}；人在 ${await ev(() => T.xz())}`);
    await ev(() => { const s = window.__game.shift; if (s.held) s.react.k.drop(); if (s.svc) s.react.k.endService({}); T.go(0.5); }); }
  // 外場任務
  const lost = [];
  for (const id of ['grandma_pb', 'ticket_jam', 'atm_scam']) {
    await ev((id) => { T.put(0, 1.05); const s = window.__game.shift; s.debugErrand(id); T.go(0.3); }, id);
    const no = await t.start(), sec = await ev(() => { const s = window.__game.shift, e = s.errandInfo; return T.go(25, () => !s.errandInfo || T.far(e.x, e.z) < 2); }); await t.stop(); if (!phone) await page.keyboard.press('e');
    const done = await ev(() => { T.go(0.3); return !window.__game.shift.errandInfo; }); if (!done) lost.push(`${id} ${no} ${sec} 秒 停在 ${await ev(() => { const s = window.__game.shift, P = window.__game.player; return T.xz() + JSON.stringify({ 旁邊: s.crowd.list.filter((c) => c.pos.distanceTo(P.pos) < 1.2).map((c) => [c.number, c.state, +(c.pos.x - P.pos.x).toFixed(2), +(c.pos.z - P.pos.z).toFixed(2)]), 卡住: P.stuckT, 要去: P.autoTarget && [P.autoTarget.pos.x, P.autoTarget.pos.z].map((v) => +v.toFixed(1)), 便利貼: T.note().text, 按鍵: P.keys, 能動: P.enabled, 鏡頭: P.gazeT, 戲: s.sceneplay?.def?.id }); })}`);
  }
  // 站在通道口、臉已經朝著要去的地方：中途點不能當成走到了
  await ev(() => { T.put(8.44, 1.32); const s = window.__game.shift; s.debugErrand('grandma_pb'); T.go(0.3); });
  { const no = await t.start(), sec = await ev(() => { const g = window.__game, s = g.shift, P = g.player, e = s.errandInfo; return T.go(25, () => { const l = P.autoTarget?.look; if (l && P.pos.z > 1) { P.yaw = Math.atan2(-(l.x - P.pos.x), -(l.z - P.pos.z)); P.pitch = Math.atan2(l.y - 1.6, Math.hypot(l.x - P.pos.x, l.z - P.pos.z)); } return !s.errandInfo || T.far(e.x, e.z) < 2; }); }); await t.stop(); if (!phone) await page.keyboard.press('e');
    const done = await ev(() => { T.go(0.3); return !window.__game.shift.errandInfo; }); if (!done) lost.push(`通道口臉朝目的地 ${no} ${sec} 秒 停在 ${await ev(() => T.xz())}`); }
  check(`${L}：三種外場任務都走得到、也處理得了`, !lost.length, lost.join('；'));
  // 警察要來，地上還有人沒處理
  await ev(() => { const s = window.__game.shift, m = s.react.mayhem, c = s.crowd.list.find((c) => c.state === 'waiting' && !s.react.isFragileCust?.(c)); T.put(0, 1.05); c.pos.set(-2.6, 0, -4.4); m.weapons.after.hit({ kind: 'customer', customer: c, person: c.person }, { weapon: 'pistol', zone: 'head', dir: new c.pos.constructor(0, 0, -1), at: c.pos.clone().setY(1.5), dmg: 2, power: 1.3 }); T.go(4); const A = m.weapons.after; A.cops.state = 'coming'; A.cops.eta = A.clock + 10; T.go(0.2); });
  const a0 = await ev(() => ({ side: document.getElementById('aside').textContent, seen: !!document.getElementById('aside').offsetParent, note: T.note().text, n: window.__game.shift.react.mayhem.weapons.after.corpses.length }));
  check(`${L}：警察快到了寫在角落小條，便利貼留給下一步`, a0.n === 1 && a0.seen && /還有 1 具/.test(a0.side) && !/警察|具沒處理/.test(a0.note), JSON.stringify(a0));
  if (phone) { const b = await page.locator('#aside').boundingBox(); await t.tap(b.x + b.width / 2, b.y + b.height / 2); } else await page.keyboard.press('g');
  const a1 = await ev(() => { T.go(0.5); const A = window.__game.shift.react.mayhem.weapons.after; const o = { wanted: A.corpses.every((c) => c.wanted), side: document.getElementById('aside').textContent }; A.cops.late = true; T.go(0.2); o.late = document.getElementById('aside').textContent; return o; });
  check(`${L}：${phone ? '點小條' : '按 G'}就叫了警衛；警察還在門外等的時候收掉`, a1.wanted && /在搬了/.test(a1.side) && !a1.late, JSON.stringify(a1));
  // 抓帳三種
  for (const [name, runs, rnd] of [['長腳的 1 元', true, null], ['落跑的珮珮姐', false, 0.1], ['躺在地上的 1 元', false, 0.9]]) {
    await t.load(); await ev(({ runs, rnd }) => { const s = window.__game.shift; s.coinRuns = runs; window.__rnd = rnd; s.debugAudit(); window.__rnd = null; T.go(0.5); }, { runs, rnd });
    const none = await ev(() => { const s = window.__game.shift; if (!s.coin.run && !s.coin.follow) T.go(20, () => T.note().tap); return T.note().text; }); await t.start(); if (/長腳/.test(name)) { await ev(() => T.go(8)); await t.snap(`coin-${phone ? 'phone' : 'pc'}`); }
    let sec = 0; if (phone) sec = await ev(() => T.go(55, () => !window.__game.shift.coin)); else for (let i = 0; i < 120 && await ev(() => !!window.__game.shift.coin); i++) { await ev(() => T.go(0.5, () => /coin|coworker/.test(window.__game.shift.hover?.id))); await page.keyboard.press('e'); }
    await t.stop(); const r = await ev(() => ({ got: !window.__game.shift.coin, left: Math.round(window.__game.shift.auditT), at: T.xz() })); check(`${L}：${name}抓得到（${none}）`, r.got && r.left > 12, `還剩 ${r.left} 秒，人在 ${r.at}`);
  }
  // 不想找了
  await t.load(); await ev(() => { const s = window.__game.shift; s.coinRuns = true; window.__let = true; s.debugAudit(); T.go(0.6); }); const press = async () => { if (!phone) return page.keyboard.press('1'); const [x, y] = await ev(() => { const r = document.getElementById('kCall').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await t.tap(x, y); };
  const key = await ev(() => document.getElementById('kCall').textContent); await press(); const one = await ev(() => { T.go(0.3); return { phase: window.__game.shift.phase, toast: T.toasts().at(-1) }; }); await t.snap(`quit-${phone ? 'phone' : 'pc'}`); await press(); const two = await ev(() => { T.go(0.3); return window.__game.shift.phase; });
  check(`${L}：不想找了，按兩次就結束`, /不找了/.test(key) && one.phase === 'audit' && two === 'ended', `按鍵「${key}」、第一次「${one.toast}」、第二次 ${two}`);
  // 派出所
  await t.load(); const call = await ev(() => {
    const s = window.__game.shift; s.debugArch('office', { cat: '關懷提問與阻詐', fragile: true }) ?? 0; if (!s.svc) return null; s.svc.steps = ['id', 'ask', 'give']; s.svc.stepIndex = 0; T.go(1); const a = T.note().text; const use = () => { s.hover = { id: 'phone' }; const h = s.hover; Object.defineProperty(s, 'hover', { configurable: true, get: () => h, set() {} }); window.__game.player.onAction('use'); delete s.hover; s.hover = null; };
    use(); T.go(0.4); const b = T.note().text, asked = !!s.svc.policeAsked; use(); T.go(0.1); const again = T.toasts().at(-1); T.hold = () => { s.errandCd = 9999; s.nextArrival = 99; }; const sec = T.go(70, () => s.police.present && s.police.job); T.go(0.3); const soon = T.note().text, walk = T.go(15, () => s.police.helping?.(s.svc) === 'here'); T.go(0.3); return { a, asked, b, again, sec, soon, walk, here: T.note().text };
  });
  check(`${L}：請派出所來，提示跟著換`, call && !/派出所|165|詐/.test(call.a) /* 打電話以前不能把答案寫在便利貼上 */ && /在路上/.test(call.b) && /過去了/.test(call.again ?? '') && /就過來|先等/.test(call.soon) && call.sec + call.walk <= 15 /* 打電話到員警站到窗口：跟 decide-test 同一個標準 */ && /先等/.test(call.here), JSON.stringify(call));
  await t.ctx.close();
}
const parts = { phone: () => all(true), pc: () => all(false) };
await Promise.all(Object.entries(parts).filter(([k]) => !only || only.includes(k)).map(async ([k, f]) => { try { await f(); } catch (e) { check(`${k} 這組跑到一半壞了`, false, e.message.slice(0, 500)); } }));
console.log(`${n - bad}/${n} 通過，${Math.round((Date.now() - t0) / 1000)} 秒${errors.length ? '；錯誤：' + [...new Set(errors)].join('｜') : ''}`);
await browser.close(); process.exit(bad || errors.length ? 1 : 0);
