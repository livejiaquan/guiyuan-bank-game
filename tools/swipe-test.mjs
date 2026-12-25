// 滑動和點擊：真的用手指事件（CDP 觸控）和滑鼠鍵盤。
//   手機：從每一種東西上面開始滑都要轉視角、而且什麼都不能被點到；滑 170px 轉 25～45 度；上下有限制；
//         點歪 13px 照樣點得到現在這一步的東西；手指抖幾 px 還是算點；按著不放可以數鈔票。
//   電腦：按住 Q 對準印章按 E 拿得到；人在別的地方按 E、按 1 都不會隔空叫號。
// node tools/swipe-test.mjs [vite 網址] [--only=slide,tap,pc] [--shot=資料夾]
import { chromium } from 'playwright-core';
const base = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5461/', arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const only = arg('only')?.split(','), shot = arg('shot'), t0 = Date.now();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0, n = 0; const errors = [];
const check = (name, ok, info = '') => { n++; if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}${info ? '　' + info : ''}`); };
async function open(opt) {
  const ctx = await browser.newContext(opt), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.addInitScript(() => { const real = window.requestAnimationFrame.bind(window); window.__raf = real; window.requestAnimationFrame = () => 0; }); // 遊戲只在我們叫它走的時候走
  await page.goto(`${base}?shot=play&absurd=none&quality=low&greet=off&rage=off`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready, null, { timeout: 90000, polling: 200 });
  await page.evaluate(() => {
    const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, log = [];
    const act = P.onAction, tap = P.onTap;
    P.onAction = (a) => { log.push(a); return act(a); }; P.onTap = (...a) => { const r = tap(...a); log.push(`tap:${r ? s.hover?.id ?? '遠的' : '空的'}`); return r; };
    s.endNow = () => {};
    window.T = {
      log, hold() { s.minutes = 14 * 60 + 5; s.errandCd = 9999; s.nextArrival = 99; },
      go(sec) { for (let i = 0; i < sec / 0.05; i++) { this.hold(); g.advance(0.05, 0.05); } },
      deg: (r) => +(r * 180 / Math.PI).toFixed(1),
      mesh: (id) => [...g.branch.interact, ...s.dynamic, ...(s.react.mayhem.loose?.() ?? [])].find((m) => { let r = null; m.traverse((o) => { r ??= o.userData.interact?.id; }); return r === id; }),
      // 某樣東西中心在畫面哪裡
      at(o) { const v = new V(); o.updateWorldMatrix(true, true); if (o.geometry) { o.geometry.computeBoundingBox(); o.geometry.boundingBox.getCenter(v).applyMatrix4(o.matrixWorld); } else o.getWorldPosition(v); g.camera.updateMatrixWorld(); v.project(g.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight, on: v.z < 1 && Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.94 }; },
      look(yaw = 0, pitch = -0.35) { P.guideT = 0; P.gazeT = 0; P.guideLater = 0; P.pos.set(0, 0, 1.05); P.yaw = yaw; P.pitch = pitch; P.autoTarget = null; g.advance(0.0334); P.yaw = yaw; P.pitch = pitch; g.advance(0.0334); },
      serve(steps) { // 一位普通客人站在窗口，只辦這幾步
        const of = s.deck.stepsFor; s.deck.stepsFor = () => [...steps]; // 桌上的東西照步驟擺，所以一開始就要給對
        try { for (let i = 0; i < 12; i++) { // 不能辦的那幾種（verdict.js）有自己的步驟和擺法，這裡要的是普通客人，抽到就換一位
          if (s.svc) s.react.k.endService({}); for (const c of [...s.crowd.list]) if (/leaving/.test(c.state)) s.crowd.remove(c);
          s.debugArch('office', { cat: null }) ?? s.debugCall({ safe: true }); if (s.svc && !s.svc.verdict) break;
        } } finally { s.deck.stepsFor = of; } const v = s.svc; if (v.verdict) throw new Error('抽了 12 位都是不能辦的'); s.s.served = 0; // 第一位才會指著核准章；第三位起兩顆章自己選，不指（下面「沒指是哪一顆」另外測）
        v.steps = steps; v.stepIndex = 0; v.flaw = null; v.flawState = 'none'; v.scamPhone = false; v.patienceMax = 1e6; s.introT = 0; return !!v.arrived;
      },
      // 等遊戲自己把這一步要點的東西帶進畫面、鏡頭停下來（跟玩家一樣等，不催它）
      ready() { let still = 0, y = P.yaw; for (let i = 0; i < 300; i++) { this.go(0.05); still = Math.abs(P.yaw - y) < 0.002 && s.markScreen?.onScreen && !P.watch && !(P.guideT > 0) ? still + 1 : 0; y = P.yaw; if (still > 4) return i * 0.05; } return null; },
      snap: () => JSON.stringify({ held: s.held?.kind ?? null, step: s.svc?.stepIndex, call: s.svc?.customer.number ?? null, drawer: s.react.mayhem.weapons?.open ?? s.react.mayhem.weapons?.isOpen ?? null, wp: s.react.mayhem.weapons?.cur ?? null }),
    };
    T.go(1);
  });
  return { ctx, page, cdp, ev: (fn, a) => page.evaluate(fn, a), wait: (ms) => new Promise((r) => setTimeout(r, ms)) };
}
const finger = ({ cdp, wait }) => {
  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  return {
    async slide(x, y, dx, dy, steps = 12) { await send('touchStart', x, y); for (let i = 1; i <= steps; i++) await send('touchMove', x + dx * i / steps, y + dy * i / steps); await send('touchEnd'); },
    async tap(x, y, { hold = 30, jitter = 0 } = {}) { await send('touchStart', x, y); if (jitter) await send('touchMove', x + jitter, y - jitter / 2); await wait(hold); await send('touchEnd'); },
    async press(x, y, during) { await send('touchStart', x, y); await wait(150); await during(); await send('touchEnd'); },
  };
};
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

async function slides() {
  const t = await open(PHONE), F = finger(t), { ev } = t;
  await ev(() => { T.serve(['id', 'form', 'stamp', 'count', 'give'].filter((x) => x !== 'form')); T.go(0.5); });
  const from = async (name, yaw, pitch, where) => {
    const p = await ev(({ yaw, pitch, where }) => {
      T.look(yaw, pitch); const s = window.__game.shift; T.log.length = 0;
      const r = where.sel ? (() => { const b = document.querySelector(where.sel).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, on: b.width > 0 }; })()
        : where.xy ? { x: where.xy[0], y: where.xy[1], on: true }
          : where.who ? (() => { const v = s.svc.customer.person.getHeadPosition(new window.__game.player.pos.constructor()); v.y -= where.who === 'body' ? 0.35 : 0; v.project(window.__game.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight, on: true }; })()
            : T.at(T.mesh(where.id));
      return { ...r, before: T.snap(), yaw: window.__game.player.yaw };
    }, { yaw, pitch, where });
    if (!p.on) return check(`從${name}開始滑`, false, `測試沒把它放進畫面 ${JSON.stringify(p)}`);
    const dx = p.x > 195 ? -120 : 120;
    await F.slide(p.x, p.y, dx, 0);
    const r = await ev((yaw) => ({ turn: T.deg(window.__game.player.yaw - yaw), after: T.snap(), log: T.log.filter((x) => x !== 'throw') }), p.yaw);
    const want = dx < 0 ? 1 : -1; // 手指往右滑就看右邊（yaw 變小），跟一般手機射擊遊戲、原本的操作一樣
    check(`從${name}開始滑`, Math.sign(r.turn) === want && Math.abs(r.turn) > 15 && Math.abs(r.turn) < 35 && r.after === p.before && !r.log.length, `滑 120px 轉 ${Math.abs(r.turn)} 度${r.log.length ? '，卻觸發了 ' + r.log : ''}${r.after !== p.before ? `，狀態變了 ${p.before} → ${r.after}` : ''}`);
  };
  await from('客人的臉', 0, -0.1, { who: 'head' }); await from('客人的身體', 0, -0.1, { who: 'body' });
  await from('身分證', 0, -0.4, { id: 'idcard' }); await from('核准章', 0.5, -0.6, { id: 'stamp' }); await from('麥克風', 0.6, -0.5, { id: 'mic' });
  await from('叫號機', 0.8, -0.75, { id: 'call' }); await from('點鈔機', 0.8, -0.5, { id: 'counter_machine' }); await from('自己的抽屜', 0.6, -1.05, { id: 'snack_drawer' });
  const wp = await ev(() => !!T.mesh('wp:drawer')); if (wp) await from('防身用品抽屜', -1.08, -0.7, { id: 'wp:drawer' });
  await from('電話', -0.9, -0.7, { id: 'phone' }); await from('空地', 0, 0.1, { xy: [300, 420] }); await from('叫號鍵', 0, -0.1, { sel: '#kCall' }); await from('抽屜鍵', 0, -0.1, { sel: '#kDrawer' }); await from('丟的大圓鈕', 0, -0.1, { sel: '#tThrow' });
  // 靈敏度和上下限
  await ev(() => T.look(0, -0.1)); await F.slide(330, 420, -170, 0); const a = await ev(() => Math.abs(T.deg(window.__game.player.yaw)));
  check('滑 170px 轉多少', a >= 25 && a <= 45, `${a} 度`);
  await ev(() => T.look(0, -0.1)); await F.slide(330, 420, -170, 0, 3); const b = await ev(() => Math.abs(T.deg(window.__game.player.yaw)));
  check('滑很快也一樣', Math.abs(a - b) < 2, `${b} 度`);
  await ev(() => T.look(0, -0.1)); for (let i = 0; i < 3; i++) await F.slide(300, 700, 0, -500); const up = await ev(() => T.deg(window.__game.player.pitch));
  await ev(() => T.look(0, -0.1)); for (let i = 0; i < 3; i++) await F.slide(300, 200, 0, 500); const dn = await ev(() => T.deg(window.__game.player.pitch));
  check('抬頭、低頭有限制', up > 15 && up <= 26 && dn >= -64 && dn < -45, `最高 ${up} 度、最低 ${dn} 度`);
  // 自己在轉的時候，換步驟不會把鏡頭搶走；放開之後才帶
  const steal = await ev(async () => { T.look(0.9, -0.1); return window.__game.player.yaw; });
  await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 420, id: 1 }] });
  await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 270, y: 420, id: 1 }] });
  const y1 = await ev(() => { const y = window.__game.player.yaw; window.__game.player.guide(2.5); T.go(1.2); return [y, window.__game.player.yaw]; });
  await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const y2 = await ev(() => { T.go(2.5); return window.__game.player.yaw; });
  check('手指還按著轉，鏡頭不搶', Math.abs(y1[0] - y1[1]) < 0.01, `${T2(y1[0])} → ${T2(y1[1])}`); check('放開一秒後才帶去看', Math.abs(y2 - y1[1]) > 0.15, `${T2(y1[1])} → ${T2(y2)}（一開始 ${T2(steal)}）`);
  if (shot) { await ev(() => { T.look(0.35, -0.55); window.__game.renderer.render(window.__game.scene, window.__game.camera); }); await t.page.screenshot({ path: `${shot}/desk-phone.png` }); }
  await t.ctx.close();
}
const T2 = (r) => (+r).toFixed(2);

async function taps() {
  const t = await open(PHONE), F = finger(t), { ev } = t;
  // 每一步都點歪 13px（八個方向輪流）、18px，手指還抖 5px
  const STEPS = [['id', 'idcard'], ['stamp', 'stamp'], ['stamp', 'form'], ['passbook', 'passbook'], ['phone', 'phone'], ['computer', 'keyboard'], ['drawer', 'drawer'], ['ask', 'customer']];
  for (const [step, id] of STEPS) for (const off of [0, 13, 20]) { // 0 正中、13 是玩家回報點不到的偏差
    let hit = 0; const miss = []; const total = off ? 8 : 1;
    for (let k = 0; k < total; k++) {
      const p = await ev(({ step, id }) => {
        const s = window.__game.shift, P = window.__game.player; if (s.held) s.react.k.drop(); T.serve([step, 'give']); T.go(1.3); // 手指剛碰過螢幕：等那一秒過去
        const sec = T.ready(); if (id === 'form' && !s.held) return { form: true };
        T.log.length = 0; const m = s.markScreen; return { sec, x: m?.x, y: m?.y, on: m?.onScreen, want: s.want };
      }, { step, id });
      if (p.form) { // 先真的點起印章
        const m = await ev(() => window.__game.shift.markScreen); await F.tap(m.x, m.y); Object.assign(p, await ev(() => { const s = window.__game.shift; T.ready(); T.log.length = 0; const m = s.markScreen; return { x: m?.x, y: m?.y, on: m?.onScreen, want: s.want }; }));
      }
      if (!p.on) { miss.push('目標不在畫面上 ' + await ev(() => { const s = window.__game.shift, P = window.__game.player; return JSON.stringify({ hear: s.hearT, busy: s.eyes.busy, watch: !!P.watch, zoom: !!s.eyes.zoom, guide: P.guideT, yaw: P.yaw.toFixed(2), pitch: P.pitch.toFixed(2), talk: s.director.cur?.text, m: [s.markScreen?.x | 0, s.markScreen?.y | 0], note: document.getElementById('goalText').textContent }); })); continue; }
      const a = k * Math.PI / 4 + 0.2; await F.tap(p.x + Math.cos(a) * off, p.y + Math.sin(a) * off, { jitter: 5 });
      const got = await ev(() => T.log.find((x) => x.startsWith('tap:')) ?? '沒反應');
      if (got === `tap:${id}` || (id === 'idcard' && got === 'tap:nhi')) hit++; else miss.push(got); // 開戶的多帶一張健保卡擺在旁邊：點哪一張都是看證件
    }
    check(`${step} 步驟點「${id}」${off ? `偏 ${off}px` : '正中'}`, hit === total, `${hit}/${total}${miss.length ? '，點到 ' + [...new Set(miss)] : ''}`);
  }
  // 前兩位手把手帶，第三位起看完單子之後兩顆章自己選，遊戲不指是哪一顆：點歪 13px 也要拿得到點的那一顆
  for (const id of ['stamp', 'reject_stamp']) { let hit = 0; const miss = [];
    for (let k = 0; k < 8; k++) {
      const p = await ev((id) => { const s = window.__game.shift, P = window.__game.player; if (s.held) s.react.k.drop(); T.serve(['stamp', 'give']); s.s.served = 2; s.svc.looked = true; T.go(1.3); for (let i = 0, y = 9, n = 0; i < 200 && n < 6; i++) { T.go(0.05); n = Math.abs(P.yaw - y) < 0.002 && !P.watch && !(P.guideT > 0) ? n + 1 : 0; y = P.yaw; } T.log.length = 0; return { ...T.at(T.mesh(id)), want: s.want, mark: !!s.markScreen?.onScreen }; }, id);
      if (!p.on || p.mark) { miss.push(p.mark ? '還是有指' : `不在畫面上 (${p.x | 0}, ${p.y | 0})`); continue; }
      const a = k * Math.PI / 4 + 0.2; await F.tap(p.x + Math.cos(a) * 13, p.y + Math.sin(a) * 13, { jitter: 5 }); const got = await ev(() => window.__game.shift.held?.kind ?? T.log.find((x) => x.startsWith('tap:')) ?? '沒反應'); /* 看手上拿到哪一顆：點到章、點到章上面寫字的小牌子都算 */ if (got === id) hit++; else miss.push(got);
    }
    check(`沒指是哪一顆的時候，點「${id}」偏 13px`, hit === 8, `${hit}/8${miss.length ? '，點到 ' + [...new Set(miss)] : ''}`);
  }
  // 電腦螢幕擋著後面的「暫停受理」牌：點螢幕上每一處都不會把牌子立起來，牌子露出來的地方點得到
  { const r = await ev(() => { const s = window.__game.shift, P = window.__game.player; if (s.held) s.react.k.drop(); T.serve(['phone', 'give']); T.go(1.3); T.ready(); T.go(0.3); const R = new s.ray.constructor(), mon = s.branch.anchors.monitor.mesh, sign = s.branch.anchors.pauseSign; let on = 0, through = 0, open = 0, miss = 0; window.__game.scene.updateMatrixWorld(); window.__game.camera.updateMatrixWorld();
      for (let y = 4; y < innerHeight; y += 6) for (let x = 4; x < innerWidth; x += 6) { if (document.elementFromPoint(x, y)?.id !== 'world') continue; const nx = x / innerWidth * 2 - 1, ny = 1 - y / innerHeight * 2; R.setFromCamera({ x: nx, y: ny }, window.__game.camera); const a = R.intersectObject(mon, true)[0], b = R.intersectObject(sign, true)[0]; if (!b) continue; P.holdable(nx, ny); const got = s.downHit?.h?.id; if (a && a.distance < b.distance) { on++; if (got === 'pause_sign') through++; } else { open++; if (got === 'pause_sign') miss++; } }
      return { on, through, open, miss }; });
    check('點電腦螢幕不會穿過去立起後面的「暫停受理」牌', r.on > 10 && !r.through && r.miss > 0, `螢幕擋著牌子的 ${r.on} 點，有 ${r.through} 點穿過去；露出來的 ${r.open} 點，${r.miss} 點點得到`); }
  // 窗口有客人時真的點到牌子：牌子立起來，人留在櫃檯，便利貼還是這位客人的下一步；辦完才叫你去吃便當
  { const p = await ev(() => { const s = window.__game.shift, P = window.__game.player; if (s.lunch.sign.up) s.lunch.togglePause(); T.serve(['phone', 'give']); T.go(1.3); T.ready(); T.go(0.3); T.log.length = 0; window.__game.scene.updateMatrixWorld(); window.__game.camera.updateMatrixWorld();
      let x0 = 0, y0 = 0, n = 0; const L = []; for (let y = 4; y < innerHeight; y += 4) for (let x = 4; x < innerWidth; x += 4) { if (document.elementFromPoint(x, y)?.id !== 'world') continue; P.holdable(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); if (s.downHit?.h?.id === 'pause_sign') { x0 += x; y0 += y; n++; L.push([x, y]); } }
      s.downHit = null; const [bx, by] = L.sort((a, b) => Math.hypot(a[0] - x0 / n, a[1] - y0 / n) - Math.hypot(b[0] - x0 / n, b[1] - y0 / n))[0] ?? []; /* 牌子可能被站著的人擋成兩塊，正中央不一定點得到：挑離中央最近、真的點得到的那一點 */ return { n, x: bx, y: by, at: [P.pos.x, P.pos.z], goal: document.getElementById('goalText').textContent }; });
    if (p.n) await F.tap(p.x, p.y);
    const q = await ev((at) => { const s = window.__game.shift, P = window.__game.player, up = s.lunch.sign.up, far = []; for (let i = 0; i < 100; i++) { T.go(0.1); far.push(Math.hypot(P.pos.x - at[0], P.pos.z - at[1])); } const out = { tap: T.log.find((x) => x.startsWith('tap:')), up, svc: !!s.svc, far: Math.max(...far), goal: document.getElementById('goalText').textContent }; if (s.lunch.sign.up) s.lunch.togglePause(); return out; }, p.at);
    check('窗口有客人時點到「暫停受理」牌：人留在櫃檯，便利貼還是這位的事', p.n > 0 && q.tap === 'tap:pause_sign' && q.up && q.svc && q.far < 0.3 && !/便當|微波|吃/.test(q.goal), `${q.tap}，10 秒內最遠離開 ${q.far.toFixed(2)} 公尺，便利貼「${q.goal}」`); }
  // 按住數鈔票
  const m = await ev(() => { T.serve(['count', 'give']); window.__game.player.gazeT = 0; T.ready(); return window.__game.shift.markScreen; });
  await F.press(m.x, m.y, () => ev(() => { window.__h = !!window.__game.shift.holding; T.go(0.6); })); const h = await ev(() => ({ on: window.__h, end: !window.__game.shift.holding }));
  check('按住點鈔機：按著就開始、放開就停', h.on && h.end, JSON.stringify(h));
  // 電腦螢幕、上面貼的便條：點一下拉近，滑一下放掉
  for (const what of ['monitor', 'memo']) {
    const q = await ev((what) => { const s = window.__game.shift, a = s.branch.anchors; T.serve(['id', 'give']); T.go(4); T.look(-0.45, -0.25); T.go(0.1); const o = what === 'memo' ? a.memo : a.monitor.mesh, V = window.__game.player.pos.constructor, w = o.getWorldPosition(new V()); if (what !== 'memo') w.y += 0.08; w.project(window.__game.camera); return { x: (w.x * 0.5 + 0.5) * innerWidth, y: (0.5 - w.y * 0.5) * innerHeight }; }, what);
    await F.tap(q.x, q.y); const px = () => { const a = window.__game.shift.branch.anchors, o = window.__w === 'memo' ? a.memo : a.monitor.mesh, V = window.__game.player.pos.constructor, W = window.__w === 'memo' ? 0.0675 : 0.27, C = window.__game.camera; C.updateMatrixWorld(); const l = o.localToWorld(new V(-W, 0, 0)).project(C), r = o.localToWorld(new V(W, 0, 0)).project(C); return Math.round(Math.abs(l.x - r.x) * innerWidth / 2); };
    await ev((w) => { window.__w = w; }, what); const big = await ev(() => T.go(1.6)) ?? await ev(px); if (shot) { await ev(() => window.__game.renderer.render(window.__game.scene, window.__game.camera)); await t.page.screenshot({ path: `${shot}/peek-${what}.png` }); }
    await F.slide(330, 500, -60, 0); await ev(() => T.go(1)); const small = await ev(px);
    check(`點${what === 'memo' ? '便條' : '電腦螢幕'}：拉近到看得清楚，滑一下就放掉`, big > (what === 'memo' ? 230 : 480) && small < big * 0.8, `寬 ${small}px → ${big}px（畫面寬 390）`);
  }
  // 便利貼：點了才走、滑過去不走
  const g = await ev(() => { const s = window.__game.shift, P = window.__game.player; if (s.svc) s.react.k.endService({}); T.go(1); T.look(0, 0); P.pos.set(2, 0, -4); T.go(0.2); const b = document.getElementById('goal').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  await F.slide(g.x, g.y, 90, 60); const g1 = await ev(() => window.__game.player.guideT); await ev(() => { window.__game.player.gazeT = 0; }); await F.tap(g.x, g.y); const g2 = await ev(() => { T.go(0.1); return window.__game.player.guideT; });
  check('便利貼「自動前往」：滑過不算、點了才走', !(g1 > 5) && g2 > 5, `滑過 ${T2(g1)}、點了 ${T2(g2)}`);
  await t.ctx.close();
}

async function pc() {
  const t = await open({ viewport: { width: 1280, height: 720 } }), { ev, page } = t;
  for (const [step, id] of [['stamp', 'stamp'], ['id', 'idcard'], ['computer', 'keyboard'], ['phone', 'phone']]) {
    await ev(({ step }) => { const s = window.__game.shift; if (s.held) s.react.k.drop(); T.serve([step, 'give']); T.log.length = 0; }, { step });
    await page.keyboard.down('q'); await ev(() => T.go(2.5)); const h = await ev(() => window.__game.shift.hover?.id), why = await ev(() => `要 ${window.__game.shift.want}，提示「${document.getElementById('goalText').textContent}」`); await page.keyboard.up('q'); await page.keyboard.press('e');
    const r = await ev(() => ({ held: window.__game.shift.held?.kind ?? null }));
    check(`電腦：按住 Q 之後準星在「${id}」`, h === id && (id !== 'stamp' || r.held === 'stamp'), `準星 ${h}（${why}）${id === 'stamp' ? `，按 E 之後手上是 ${r.held}` : ''}`);
  }
  // 人在 2 號、大廳按 E／按 1，都不能隔空叫號
  for (const [name, x, z] of [['2 號櫃檯後面', -2.2, 1.1], ['大廳', 0, -1.6]]) {
    await ev(({ x, z }) => { const s = window.__game.shift, P = window.__game.player; if (s.svc) s.react.k.endService({}); T.go(1.5); T.look(0, 0); P.pos.set(x, 0, z); const b = s.branch.anchors.callButton.getWorldPosition(new P.pos.constructor()); P.yaw = Math.atan2(-(b.x - x), -(b.z - z)); P.pitch = Math.atan2(b.y - 1.62, Math.hypot(b.x - x, b.z - z)); T.go(0.1); P.yaw = Math.atan2(-(b.x - x), -(b.z - z)); window.__svc = s.svc; }, { x, z });
    const w = await ev(() => window.__game.shift.crowd.waiting.length); await page.keyboard.press('e'); await page.keyboard.press('1'); await ev(() => T.go(0.2));
    check(`電腦：在${name}按 E、按 1 不會叫號`, await ev(() => !window.__game.shift.svc) && w > 0, `等候 ${w} 人`);
  }
  await ev(() => { T.look(0, 0); T.go(0.2); }); await page.keyboard.press('1'); check('電腦：回到位子按 1 就叫得到', await ev(() => { T.go(0.2); return !!window.__game.shift.svc; }));
  if (shot) { await ev(() => { T.look(0.3, -0.5); window.__game.renderer.render(window.__game.scene, window.__game.camera); }); await page.screenshot({ path: `${shot}/desk-pc.png` }); }
  await t.ctx.close();
}
const parts = { slide: slides, tap: taps, pc };
await Promise.all(Object.entries(parts).filter(([k]) => !only || only.includes(k)).map(async ([k, f]) => { try { await f(); } catch (e) { check(`${k} 這組跑到一半壞了`, false, e.message.slice(0, 400)); } }));
console.log(`${n - bad}/${n} 通過，${Math.round((Date.now() - t0) / 1000)} 秒${errors.length ? '；錯誤：' + [...new Set(errors)].join('｜') : ''}`);
await browser.close(); process.exit(bad || errors.length ? 1 : 0);
