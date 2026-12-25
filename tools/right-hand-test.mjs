// 右手檢查：看到的、寫的、按下去真的發生的，三個永遠是同一件事。
//   click  拿著槍，把畫面上每一種可以點的東西各點一次：槍不會不見（要嘛還在手上、要嘛插腰間會自己拔回來、要嘛有說被誰收走）
//   keys   真的滑鼠鍵盤事件：左鍵、右鍵、F、E、R、滾輪、Tab、H，抽屜開兩次
//   lose   每一種武器被收走的情況：有沒有說、時間到拿不拿得回來
//   phone  手機：按鈕看得到、按得到、按錯救得回來，拖著瞄準不會誤拿
// node tools/right-hand-test.mjs [baseUrl] [截圖資料夾]    ONLY=click,keys,lose,hold,phone
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5173/', outDir = process.argv[3], only = process.env.ONLY?.split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const fails = [], errors = [], t0 = Date.now();
const check = (name, ok, detail = '') => { console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? '　' + detail : ''}`); if (!ok) fails.push(name); };

const HELPERS = () => {
  const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, W = s.react.mayhem.weapons, H = s.hand;
  const NAME = { whip: '小皮鞭', knife: '拆信刀', pistol: '手槍', shotgun: '霰彈槍' }, VERB = { whip: '抽', knife: '捅', pistol: '開槍', shotgun: '開槍' };
  const canvas = document.querySelector('canvas'), toasts = [], toast = s.hud.toast.bind(s.hud);
  s.hud.toast = (t, ...a) => { toasts.push(t); return toast(t, ...a); };
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => canvas });
  const text = (id) => document.getElementById(id)?.textContent ?? '';
  window.T = {
    g, s, P, V, W, H, toasts, NAME,
    key(k, up = true) { dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); if (up) dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true })); },
    mouse(button, up = true) { canvas.dispatchEvent(new MouseEvent('mousedown', { button, bubbles: true })); if (up) dispatchEvent(new MouseEvent('mouseup', { button, bubbles: true })); },
    wheel(d) { canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: d, bubbles: true })); },
    look(q) { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); },
    gun(k = 'pistol') { W.lockT = 0; W.debug('equip', k); W.debug('ready'); g.advance(0.05); },
    // 三個對不對得起來。回傳對不上的地方（空字串＝都對）
    agree() {
      const shown = Object.entries(W.models).filter(([, m]) => m.visible && W.view.visible && W.view.parent).map(([k]) => k), bad = [], held = text('held'), verb = document.querySelector('#tThrow span').textContent, keys = text('keys');
      if (H.item && H.weapon) bad.push('同時拿著兩樣');
      if (H.weapon) {
        if (shown.join() !== H.weapon) bad.push(`拿${NAME[H.weapon]}，畫面上是${shown.map((k) => NAME[k]).join() || '沒有'}`);
        if (!held.startsWith(NAME[H.weapon])) bad.push(`拿${NAME[H.weapon]}，寫「${held}」`);
        if (verb !== VERB[H.weapon]) bad.push(`紅鍵寫「${verb}」`); if (!keys.includes('收起來')) bad.push('按鍵說明沒換');
        if (P.holdSlot.visible && P.holdSlot.children.length) bad.push('手上還疊著別的東西');
      } else {
        if (shown.length) bad.push(`沒拿武器，畫面上有${shown.map((k) => NAME[k]).join()}`);
        if (H.item ? held !== (H.item.name ?? '手上的東西') : held !== '號碼牌') bad.push(`拿${H.item?.name ?? '空手'}，寫「${held}」`);
        if (H.item && (!P.holdSlot.visible || !P.holdSlot.children.includes(H.item.mesh))) bad.push(`${H.item.name}沒有在手上`);
        if (!H.item && P.holdSlot.children.length) bad.push('空手卻看得到東西');
        if (verb !== '丟' && verb !== '接！') bad.push(`紅鍵寫「${verb}」`); if (keys.includes('收起來')) bad.push('按鍵說明沒換');
      }
      return bad.join('、');
    },
    // 按一下 F：真的發生什麼（開火／丟出什麼）
    press() { P.yaw = Math.PI; P.pitch = 0.7; s.react.mayhem.catches.clear?.(); const n = W.shots, // 對著後面的牆按：丟到客人他會接住丟回來，紅鍵就變成「接！」
       L = s.projectiles, old = new Set(L.list), want = H.weapon ? '開火' : H.item?.kind ?? 'ticket'; if (H.weapon) { W.cd = 0; W.jamT = 0; } P.onAction('throw'); const p = L.list.find((x) => !old.has(x) && x.kind === want); return { want, got: W.shots > n ? '開火' : p ? p.kind : W.lockT > 0 || W.jamT > 0 ? '開火' : `沒反應（${JSON.stringify({ 舉起: +(W.raise ?? 0).toFixed(2), 正在收: W.out?.how ?? null, 換彈: +(W.reloading ?? 0).toFixed(1), 彈: W.ammo[W.cur], 冷卻: +W.cd.toFixed(2), 能動: P.enabled, 對手戲: !!s.sceneplay?.on, 追捕: s.police.chase?.state ?? null, 員警: W.after.cops.state, 接: s.react.mayhem.catches.acts?.length ?? 0, 階段: s.phase })}）` }; },
  };
  s.police.inspect = () => false; if (s.react.rage) s.react.rage.off = true; // 測手的時候不要有人闖進來
};
async function open({ vp = { width: 640, height: 360 }, touch = false } = {}) {
  const page = await (await browser.newContext({ viewport: vp, isMobile: touch, hasTouch: touch })).newPage();
  await page.addInitScript(() => { window.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 200); }); // 時間都是自己推的，畫面一秒畫 5 次就好
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.goto(base + '?shot=play&quality=low&absurd=&greet=off', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => { const s = window.__game?.shift; return s?.react.mayhem?.weapons && s.react.mayhem.world?.ready && s.police.chase && s.react.rage && s.absurd; }, null, { timeout: 60000, polling: 250 });
  await page.evaluate(HELPERS); return page;
}

// 每一種拿在手上的東西，外框有幾成在畫面裡
const SEEN = () => { const { g, s, P, H, V } = T, out = []; for (const id of ['stamp', 'reject_stamp', 'ticket_roll', 'mh:0', 'mh:1', 'dm_rack']) { if (H.item) { s.held = null; g.advance(0.3); } T.W.debug('equip', null); P.pos.set(0, 0, 1.05); P.pitch = 0; s.hover = { id }; P.onAction('use'); P.onAction('useRelease'); g.advance(0.6); if (!H.item) { out.push([id, -1]); continue; } g.scene.updateMatrixWorld(true); let a = 9, b = -9, c = 9, d = -9; const v = new V(); H.item.mesh.traverse((o) => { if (!o.geometry) return; o.geometry.computeBoundingBox(); const q = o.geometry.boundingBox; for (let i = 0; i < 8; i++) { v.set(i & 1 ? q.max.x : q.min.x, i & 2 ? q.max.y : q.min.y, i & 4 ? q.max.z : q.min.z).applyMatrix4(o.matrixWorld).project(g.camera); a = Math.min(a, v.x); b = Math.max(b, v.x); c = Math.min(c, v.y); d = Math.max(d, v.y); } }); const w = Math.max(0, Math.min(1, b) - Math.max(-1, a)) * Math.max(0, Math.min(1, d) - Math.max(-1, c)); out.push([H.item.name, Math.round(w / ((b - a) * (d - c)) * 100)]); } s.held = null; T.gun(); return out; };
const GROUPS = {
  // 電腦上看不看得到手上的東西；別的事件叫你放手時槍不能不見；丟出去的章不會變兩顆
  async hold(page) {
    await page.setViewportSize({ width: 1280, height: 720 }); await page.evaluate(() => T.g.advance(0.3));
    const seen = await page.evaluate(SEEN); check('電腦上拿著的東西看得到（外框八成以上在畫面裡）', seen.every(([, n]) => n >= 80), seen.map(([n, k]) => `${n} ${k}%`).join('、'));
    const r = await page.evaluate(() => {
      const { g, s, P, W, H } = T, out = {}, D = s.branch.anchors.stamp, k = s.react.rage?.r?.k ?? s.absurd?.k ?? s.react.k; s.held = null; g.advance(0.3);
      T.gun(); out.k = !!k?.drop; k?.drop?.(); g.advance(1); out.gun = H.weapon;
      s.hover = { id: 'stamp' }; P.onAction('use'); P.onAction('useRelease'); g.advance(0.4); out.item = H.item?.kind; k?.drop?.(); g.advance(1); out.back = `${H.weapon} ${D.visible}`;
      s.hover = { id: 'stamp' }; P.onAction('use'); P.onAction('useRelease'); g.advance(0.4); T.press(); g.advance(1); const n = () => s.projectiles.list.filter((q) => q.kind === 'stamp' && q.mesh.parent).length + D.visible;
      out.one = n(); return new Promise((ok) => setTimeout(() => { g.advance(2.5); setTimeout(() => { g.advance(0.2); out.two = n(); out.desk = D.visible; ok(out); }, 300); }, 2600));
    });
    check('別的事件叫你放手：手上是槍就不動', r.k && r.gun === 'pistol', `${r.gun}`); check('　手上是章就放回桌上，槍拔回來', r.item === 'stamp' && r.back === 'pistol true', `${r.item} → ${r.back}`);
    check('章丟出去：先在地上，之後回到桌上，從頭到尾只有一顆', r.one === 1 && r.two === 1 && r.desk, `${r.one} ${r.two} ${r.desk}`);
  },
  async click(page) {
    const r = await page.evaluate(() => {
      const { g, s, P, W, H } = T, rows = [];
      let why = ''; const now0 = s.endNow.bind(s); s.endNow = (k) => { why = k; T.fired = (T.fired ?? 0) + (k === 'fired'); if (k !== 'fired') now0(k); }; // 開了四十幾槍，襄理會叫你回家：這裡只看手，先不讓他開除
      const fresh = () => { if (!s.svc?.arrived) { s.debugArch('uncle', { who: '開計程車的大哥' }); for (let i = 0; i < 30 && !s.svc?.arrived; i++) g.advance(0.5); } P.pos.set(0, 0, 1.05); };
      fresh();
      const seen = new Map(), all = () => [...s.branch.interact, ...s.dynamic, ...(s.react.mayhem.loose?.() ?? [])];
      const scan = () => { for (const o of all()) { let q = o; while (q && !q.userData.interact) q = q.parent; const id = q?.userData.interact.id; if (id && !seen.has(id)) seen.set(id, q); } for (const [id, p] of [['customer', s.svc?.customer.person], ['coworker', s.coworker], ['boss', s.boss]]) if (p) seen.set(id, p); };
      scan();
      const LAST = ['gate_switch'], ids = [...seen.keys()].sort((a, b) => LAST.includes(a) - LAST.includes(b));
      for (const id of ids) {
        s.minutes = 14 * 60 + 10; s.quitArmed = 0; const C = s.police.chase; s.police.calls = []; if (C?.on || C?.act) C.reset(); if (C) C.arrests = 0; // 這裡開了四十幾槍：警察不要來抓（第二次被捕本來就會收班）
        fresh(); scan(); if (s.held) { s.held = null; } T.gun(); T.toasts.length = 0;
        const obj = all().find((o) => o.userData.interact?.id === id) ?? seen.get(id);
        s.hover = { id, obj, label: '' }; P.onAction('use'); const now = [H.item?.name, H.weapon && T.NAME[H.weapon]].filter(Boolean).join('＋') || '空手';
        P.onAction('useRelease');
        const row = { id, now, text: document.getElementById('held').textContent, said: '' }; // 當下那一格，寫的就要對
        const T1 = H.item ? H.item.name === row.text : H.weapon ? row.text.startsWith(T.NAME[H.weapon]) : row.text === '號碼牌';
        g.advance(0.7); row.bad = (T1 ? '' : `當下寫「${row.text}」`) + T.agree();
        if (H.item || (H.mode === 'empty' && H.slung)) { const p = T.press(); if (p.want !== p.got) row.bad += `按下去：該丟${p.want}，結果${p.got}`; g.advance(1.2); }
        if (C?.hidden) { row.bad += H.slung ? '' : '躲著卻沒有插在腰間'; C.unhide(); g.advance(1); }
        const locked = W.lockT > 0;
        row.end = H.weapon ? T.NAME[H.weapon] : locked ? '被收走' : H.slung ? '還在腰間' : '沒了'; row.ok = !!H.weapon || (locked && T.toasts.some((t) => /收走|沒收|保管/.test(t)));
        const tail = T.agree(); if (tail) row.bad += `（最後）${tail}`;
        if (H.weapon && W.raise < 1) g.advance(0.3); // 員警剛好衝進來：手上的東西放下、槍自己拔回來，等它舉好（0.24 秒）
        if (H.weapon) { const p = T.press(); if (p.want !== p.got) row.bad += `最後按下去：${p.got}`; }
        W.lockT = 0; P.enabled = true; g.advance(0.2); rows.push(row);
        if (g.state() !== 'play' || s.phase === 'ended') { rows.push({ id, now: '', end: `這一班結束了（${g.state()} ${s.phase} ${why || '不是 endNow'}：${s.ledger.timeline.slice(-3).map((e) => e.text).join('／')}）`, ok: false, bad: '' }); break; }
      }
      return rows;
    });
    for (const x of r.filter((x) => !x.ok || x.bad)) check(`點「${x.id}」`, false, `當下 ${x.now}、最後 ${x.end}　${x.bad}`);
    check(`拿著手槍把 ${r.length} 種可以點的東西各點一次：槍都沒有不見`, r.every((x) => x.ok), `會先插回腰間的 ${r.filter((x) => x.now !== '手槍').map((x) => `${x.id}→${x.now}`).join('、')}`);
    check('每一次看到的、寫的、按下去發生的都一樣', r.every((x) => !x.bad));
  },
  async keys(page) {
    const r = await page.evaluate(() => {
      const { g, s, P, W, H } = T, out = {}, wall = () => { P.pos.set(0, 0, 1.05); P.yaw = 0.9; P.pitch = 0.35; s.hover = null; };
      const cur = () => H.weapon ?? H.item?.kind ?? '空';
      s.police.pursue = () => false; // 開了幾十槍，員警 30 秒內就到、會把人壓在地上收走武器：這一段只測手
      // 沒開過抽屜
      wall(); for (const k of ['r', 'Tab', 'h']) T.key(k); T.wheel(100); out.before = cur();
      // 抽屜開兩次
      s.hover = { id: 'wp:drawer' }; T.key('e'); g.advance(0.6); out.open = cur(); s.hover = { id: 'wp:pistol' }; T.key('e'); g.advance(0.6); out.pick = cur(); s.hover = { id: 'wp:drawer' }; T.key('e'); g.advance(0.6); out.close = cur() + (W.drawerOpen ? '（沒關）' : ''); out.agree0 = T.agree();
      // 左鍵、F 是開火，放開就停；右鍵是瞄準，不開火；E 還是拿
      for (const [n, f] of [['左鍵', () => T.mouse(0)], ['F', () => T.key('f')]]) { wall(); W.debug('ready'); const a = W.shots, flash = s.react.mayhem; f(); out[n] = W.shots - a; g.advance(1); out[n + '停'] = W.shots - a; }
      { wall(); W.debug('ready'); const a = W.shots; T.mouse(2, false); g.advance(0.5); out.aimOn = `${W.shots - a}${W.aiming ? '瞄準' : ''}`; dispatchEvent(new MouseEvent('mouseup', { button: 2, bubbles: true })); g.advance(0.5); out.aimOff = W.aiming || W.sight > 0 ? '沒放開' : '放開'; }
      W.debug('ready'); let a = W.shots; T.mouse(0, false); g.advance(1); out.hold = W.shots - a; T.mouse(0); g.advance(0.5);
      W.debug('ready'); g.advance(0.05); wall(); a = W.shots; s.hover = { id: 'stamp', obj: s.branch.anchors.stamp }; T.mouse(0); out.leftNear = cur() + (W.shots - a); // 準星正對印章按左鍵：開火，不誤拿
      s.hover = { id: 'stamp', obj: s.branch.anchors.stamp }; T.key('e'); out.eNow = cur() + document.getElementById('held').textContent; g.advance(0.5); out.eAgree = T.agree(); out.slung = H.slung;
      // 拿著印章：左鍵是用（不會開火），F 是丟，丟完槍回來、不會自己連發
      a = W.shots; wall(); T.mouse(0); out.itemLeft = cur() + (W.shots - a); T.key('f', false); out.thrown = s.projectiles.list.at(-1)?.kind; out.after = cur(); g.advance(1.5); out.noAuto = W.shots - a; T.key('f'); out.back = cur(); out.backAgree = T.agree();
      // 核准章換退件章：槍還是記得
      s.hover = { id: 'stamp', obj: s.branch.anchors.stamp }; T.key('e'); g.advance(0.3); s.hover = { id: 'reject_stamp', obj: s.branch.anchors.rejectStamp }; T.key('e'); g.advance(0.3); out.swap = cur() + (s.branch.anchors.stamp.visible ? '' : '（核准章沒放回去）') + T.agree();
      s.hover = { id: 'reject_stamp', obj: s.branch.anchors.rejectStamp }; T.key('e'); g.advance(1); out.put = cur() + (s.branch.anchors.rejectStamp.visible ? '' : '（沒放回去）');
      // 拿著印章按 H：放回去、拔槍
      s.hover = { id: 'stamp', obj: s.branch.anchors.stamp }; T.key('e'); g.advance(0.3); T.wheel(100); out.wheelItem = cur(); T.key('h'); g.advance(0.5); out.hItem = cur() + (s.branch.anchors.stamp.visible ? '' : '（沒放回去）');
      // R 換彈：打掉三發、補滿；滿的時候按沒事；換到一半收起來不會白補
      W.debug('ready'); for (let i = 0; i < 3; i++) { wall(); W.cd = 0; T.key('f'); } out.ammo = W.ammo.pistol; T.key('r'); out.r = cur() + (W.reloading > 0 ? '換彈中' : '沒換'); out.rText = document.getElementById('held').textContent; g.advance(3); out.full = W.ammo.pistol;
      T.key('r'); out.rFull = cur() + (W.reloading > 0 ? '又換一次' : '');
      for (let i = 0; i < 3; i++) { wall(); W.cd = 0; T.key('f'); } T.key('r'); g.advance(0.3); T.key('h'); g.advance(0.5); out.cut = cur() + W.ammo.pistol; T.key('h'); g.advance(0.4); out.cutBack = cur() + W.ammo.pistol + (W.reloading > 0 ? '接著換' : ''); g.advance(2); out.cutFull = W.ammo.pistol;
      // 測試工程的步驟：剩 1 發開掉，自動換彈中拿皮鞭、再拿回手槍、馬上按 F
      out.neg = []; for (const k of ['pistol', 'shotgun']) { W.debug('equip', k); W.debug('ready'); W.ammo[k] = 1; wall(); T.key('f'); g.advance(0.7); s.hover = { id: 'wp:whip' }; T.key('e'); g.advance(0.3); s.hover = { id: 'wp:' + k }; T.key('e'); g.advance(0.35); const n = W.shots, a0 = W.ammo[k]; T.key('f'); g.advance(0.1); out.neg.push(`${a0}→${W.ammo[k]} 開了${W.shots - n}`); g.advance(3); out.neg.push(W.ammo[k]); } W.debug('equip', 'pistol'); W.debug('ready');
      // 彈數：剩 1 發的霰彈槍換走再換回來還是 1 發；空的繼續按不會變負的；拿著退件章連打也不會動到彈數
      W.debug('equip', 'shotgun'); W.debug('ready'); wall(); T.key('f'); g.advance(0.2); T.key('Tab'); g.advance(0.5); T.wheel(-100); g.advance(0.5); out.keep1 = cur() + W.ammo.shotgun;
      W.debug('equip', 'pistol'); W.debug('ready'); W.ammo.pistol = 1; let low = 9; for (let i = 0; i < 12; i++) { wall(); W.cd = 0; T.key('f'); low = Math.min(low, W.ammo.pistol); g.advance(0.05); } out.low = low; g.advance(2.2); out.auto = W.ammo.pistol;
      s.hover = { id: 'reject_stamp', obj: s.branch.anchors.rejectStamp }; T.key('e'); g.advance(0.3); T.key('f', false); for (let i = 0; i < 12; i++) { T.key('f'); g.advance(0.05); low = Math.min(low, W.ammo.pistol); } T.key('f'); out.lowItem = low; g.advance(3); W.debug('ready');
      // 滾輪、Tab 只在武器間輪；H 收起來再拿出來是同一把
      const seq = []; for (let i = 0; i < 5; i++) { T.wheel(100); g.advance(0.4); seq.push(cur()); } out.wheel = seq.join(); T.wheel(-100); g.advance(0.4); out.wheelBack = cur(); T.key('Tab'); g.advance(0.4); out.tab = cur(); const e = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }); dispatchEvent(e); out.tabStop = e.defaultPrevented; g.advance(0.4);
      W.debug('equip', 'shotgun'); T.key('h'); g.advance(0.5); out.h1 = cur() + T.agree(); T.wheel(100); out.h1w = cur(); T.key('h'); g.advance(0.5); out.h2 = cur() + T.agree(); T.key('h'); g.advance(0.4); T.key('r'); g.advance(0.4); out.rEmpty = cur();
      // 狂按亂按：最後還是三個對得起來
      const F = [() => T.key('r'), () => T.key('Tab'), () => T.key('h'), () => T.key('f'), () => T.mouse(0), () => T.mouse(2), () => T.wheel(100), () => { s.hover = { id: 'stamp', obj: s.branch.anchors.stamp }; T.key('e'); }, () => { s.hover = { id: 'wp:drawer' }; T.key('e'); }, () => { s.hover = { id: 'ticket_roll' }; T.key('e'); }, () => { s.hover = { id: 'wp:knife' }; T.key('e'); }];
      let x = 7, n = 0; out.mash = []; for (let i = 0; i < 260; i++) { x = (x * 1103515245 + 12345) % 2147483648; F[Math.floor(x / 65536) % F.length](); g.advance([0.01, 0.05, 0.3][x % 3]); if (i % 13 === 12) { T.key('f'); g.advance(0.8); W.lockT = 0; const b = T.agree(); n++; if (b) out.mash.push(b); } } out.mashN = n;
      return out;
    });
    const eq = (name, got, want) => check(name, got === want, got === want ? '' : `是「${got}」，要「${want}」`);
    eq('沒開過抽屜：R、Tab、H、滾輪都沒反應', r.before, '空'); eq('第一次打開抽屜：不會自己塞槍到手上', r.open, '空'); eq('點手槍才拿起來', r.pick, 'pistol'); eq('再點一次抽屜只是關抽屜，槍還在手上', r.close + r.agree0, 'pistol');
    eq('右鍵＝瞄準，不開火，放開還原', `${r.aimOn}→${r.aimOff}`, '0瞄準→放開');
    for (const n of ['左鍵', 'F']) eq(`${n}＝開火，放開就停`, `${r[n]}→${r[n + '停']}`, '1→1');
    check('左鍵按住會連發', r.hold >= 3, `1 秒 ${r.hold} 發`); eq('準星正對印章按左鍵：開火，不會誤拿', r.leftNear, 'pistol1');
    eq('按 E 拿印章：手上、字馬上變核准章', r.eNow, 'stamp核准章'); eq('　模型、字、紅鍵、說明都對', r.eAgree, ''); eq('　槍插在腰間', r.slung, 'pistol');
    eq('拿著印章按左鍵不會開槍', r.itemLeft, 'stamp0'); eq('按 F 丟出去的是印章', r.thrown, 'stamp'); eq('丟完手槍自己回來', r.after + r.back, 'pistolpistol'); eq('　按著 F 不放也不會接著開槍', r.noAuto, 0); eq('　三個都對', r.backAgree, '');
    eq('核准章換退件章：核准章放回去、手上是退件章', r.swap, 'reject_stamp'); eq('放回退件章，槍回來', r.put, 'pistol'); eq('拿著東西時滾輪不會弄掉它', r.wheelItem, 'stamp'); eq('拿著東西按 H：放回去、拔槍', r.hItem, 'pistol');
    eq('按 R 是換彈，不會換掉槍', `${r.ammo} ${r.r} ${r.rText}`, '5 pistol換彈中 手槍 換彈'); eq('換完補滿', r.full, 8); eq('滿的時候按 R 沒事', r.rFull, 'pistol'); eq('換到一半收起來：沒有白補，拿回來接著換', `${r.cut} ${r.cutBack}`, '空5 pistol5接著換'); eq('　換得完，不會卡住', r.cutFull, 8); eq('自動換彈中換成皮鞭再換回來：0 發不能開，會接著換滿', r.neg.join(), '0→0 開了0,8,0→0 開了0,2');
    eq('霰彈槍剩 1 發，換走再換回來還是 1 發', r.keep1, 'shotgun1'); eq('空了繼續按：彈數最低是 0', `${r.low} ${r.lowItem}`, '0 0'); eq('打空自己換彈補滿', r.auto, 8);
    eq('滾輪只在武器間輪，不會輪到空手', r.wheel, 'shotgun,whip,knife,pistol,shotgun'); eq('反方向滾回上一把', r.wheelBack, 'pistol'); check('Tab 換一把，焦點不會跑掉', r.tab === 'shotgun' && r.tabStop, r.tab);
    eq('H 收起來', r.h1, '空'); eq('空手時滾輪不會拔槍', r.h1w, '空'); eq('再按 H 是同一把', r.h2, 'shotgun'); eq('空手按 R 也拔得出來', r.rEmpty, 'shotgun');
    check(`亂按 260 下，抽查 ${r.mashN} 次都對得起來`, !r.mash.length, [...new Set(r.mash)].slice(0, 4).join('｜'));
  },
  async lose(page) {
    const r = await page.evaluate(() => {
      const { g, s, P, W, H } = T, C = s.police.chase, out = [];
      const run = (name, setup, act, back) => {
        T.gun('pistol'); W.owe = null; T.toasts.length = 0; setup?.(); act(); g.advance(0.7);
        const row = { name, hand: H.weapon ?? '空', said: T.toasts.find((t) => /手槍|防身/.test(t)) ?? '', lock: Math.ceil(W.lockT), bad: T.agree(), button: document.querySelector('#wpSwitch span').textContent };
        T.toasts.length = 0; back?.(row); row.bad += T.agree(); out.push(row);
      };
      const wait = (row) => { C.reset?.(); P.pace = 1; P.shotDown = false; P.enabled = true; const sec = W.lockT; g.advance(sec + 0.5); row.backSaid = T.toasts.find((t) => /放回抽屜/.test(t)) ?? ''; T.key('h'); g.advance(0.5); row.back = H.weapon; };
      run('阿嬤沒收', null, () => W.after.refuse({ kind: 'customer', customer: Object.create(s.crowd.list[0], { event: { value: { arch: 'grandma', who: '常客阿嬤' } }, pos: { value: P.pos.clone() } }), person: s.crowd.list[0].person }, 'pistol'), wait);
      run('舉手', () => { C.on = true; C.hands = 0; }, () => C.surrender(), wait);
      run('中槍', null, () => W.lose('shot'), wait);
      run('被捕', null, () => W.lose('caught'), wait);
      run('躲進櫃子（沒有警察）', null, () => C.hide(Object.keys({ under: 1, cabinet: 1, plant: 1, desk: 1 }).find((k) => { try { C.hide(k); return !!C.hidden; } catch { return false; } }) ?? 'desk'), (row) => { row.hid = !!C.hidden; C.unhide(); g.advance(0.8); row.back = H.weapon; });
      run('保釋回來', null, () => { s.react.mayhem.rebind(s, s.react); /* 跟 bail.js 一樣走真的重綁：同一班回來，抽屜開過就是開過 */ W.after.keeper = '警衛阿龍'; W.confiscate(60); g.advance(0.1); }, wait);
      run('打烊軋帳', null, () => { s.coinRuns = false; /* 1 元長腳逃跑時准你拿槍打它，那是 aim-test 在驗的 */ s.debugAudit(); }, (row) => { T.key('h'); g.advance(0.3); row.told = T.toasts.find((t) => /軋帳/.test(t)) ?? ''; row.back = H.weapon ?? '收著'; });
      return out;
    });
    for (const x of r) check(`${x.name}：手上收走、有一句話、三個對得起來`, x.hand === '空' && !!x.said && !x.bad, `「${x.said}」 鎖 ${x.lock} 秒，鍵上寫「${x.button}」${x.bad}`);
    for (const x of r.filter((x) => x.lock > 0)) check(`${x.name}：時間到有說、按 H 拿得回來`, !!x.backSaid && x.back === 'pistol', `「${x.backSaid}」→ ${x.back}`);
    const h = r.find((x) => /躲/.test(x.name)); check('躲完出來自己拔回來', h.hid && h.back === 'pistol', `躲了 ${h.hid} → ${h.back}`);
    const a = r.at(-1); check('軋帳時按 H：說收在抽屜裡，不會閃一下', !!a.told && a.back === '收著', a.told);
  },
};
const PHONES = { 直式: { width: 390, height: 844 }, 橫式: { width: 844, height: 390 } };
async function phone() {
  const res = [];
  for (const [name, vp] of Object.entries(PHONES)) {
    const page = await open({ vp, touch: true }), box = (id) => page.evaluate((id) => { const b = document.getElementById(id), r = b.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { w: Math.round(r.width), h: Math.round(r.height), x: r.x + r.width / 2, y: r.y + r.height / 2, hit: !!t && (t === b || b.contains(t)) && getComputedStyle(b).visibility === 'visible', in: r.x >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, text: b.textContent }; }, id);
    const tap = async (id) => { const b = await box(id); await page.touchscreen.tap(b.x, b.y); await page.evaluate(() => T.g.advance(0.6)); }, cur = () => page.evaluate(() => T.H.weapon ?? T.H.item?.kind ?? '空');
    await page.evaluate(() => { T.gun('pistol'); T.g.advance(0.5); });
    const ids = ['tThrow', 'wpSwitch', 'kReload', 'kSwap', 'kCall'], boxes = {}; for (const id of ids) boxes[id] = await box(id);
    if (outDir) await page.screenshot({ path: `${outDir}/phone-${name}.png` });
    const seq = []; await tap('wpSwitch'); seq.push(await cur()); await tap('wpSwitch'); seq.push(await cur()); await tap('kSwap'); seq.push(await cur()); for (let i = 0; i < 3; i++) await tap('kSwap'); seq.push(await cur());
    const shots = await page.evaluate(() => T.W.shots); await tap('tThrow'); const fired = await page.evaluate((n) => T.W.shots - n, shots); await tap('kReload'); const rl = await page.evaluate(() => { const x = T.W.reloading > 0; T.g.advance(3); return x && T.W.ammo.pistol === 8; });
    // 手指：短點印章＝拿；壓著印章拖＝瞄準，不拿
    const at = await page.evaluate(() => { const { s, P, V } = T; P.pos.set(0, 0, 1.05); P.guideT = 0; const q = s.branch.anchors.stamp.getWorldPosition(new V()); q.y += 0.03; T.look(q); T.g.advance(0.05); const n = q.project(s.camera); return [(n.x + 1) / 2 * innerWidth, (1 - n.y) / 2 * innerHeight]; });
    const drag = await page.evaluate(([x, y]) => { const c = document.querySelector('canvas'), ev = (t, x, o = c) => o.dispatchEvent(new PointerEvent(t, { pointerId: 5, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' })); ev('pointerdown', x); for (let i = 1; i < 6; i++) ev('pointermove', x + i * 9); ev('pointerup', x + 45); const r = T.H.weapon ?? T.H.item?.kind; T.P.guideT = 0; T.look(T.s.branch.anchors.stamp.getWorldPosition(new T.V()).add(new T.V(0, 0.03, 0))); T.g.advance(0.05); return r; }, at);
    await page.touchscreen.tap(...at); await page.evaluate(() => T.g.advance(0.5)); const got = await cur(), ag = await page.evaluate(() => T.agree()); if (outDir) await page.screenshot({ path: `${outDir}/phone-${name}-stamp.png` });
    await tap('tThrow'); await page.evaluate(() => T.g.advance(0.6)); const back = await cur();
    // 每一種拿在手上的東西，外框有幾成在畫面裡
    const seen = await page.evaluate(SEEN);
    const chase = await page.evaluate(() => { document.body.classList.add('chased'); return true; }) && [await box('kReload'), await box('kSwap'), await box('wpSwitch'), await box('tThrow')]; await page.evaluate(() => document.body.classList.remove('chased'));
    await page.context().close();
    res.push(() => {
      console.log(`（${name}）`);
      for (const id of ids) { const b = boxes[id]; check(`${b.text}：看得到、按得到`, b.hit && b.in && b.w >= 44 && b.h >= 36, `${b.w}×${b.h}`); }
      check('收起來→同一顆再按就拿回來；換武器輪一圈回到手槍', seq.join() === '空,pistol,shotgun,pistol', seq.join()); check('紅鍵開火、換彈鍵補滿', fired === 1 && rl, `${fired} ${rl}`);
      check('壓著印章拖＝瞄準，不會誤拿', drag === 'pistol', drag); check('短短點一下印章＝拿起來', got === 'stamp' && !ag, got + ag); check('丟掉之後槍自己回來', back === 'pistol', back);
      check('拿著的東西看得到（外框六成以上在畫面裡）', seen.every(([, n]) => n >= 60), seen.map(([n, k]) => `${n} ${k}%`).join('、'));
      check('被警察追的時候，四顆武器鍵都還按得到', chase.every((b) => b.hit && b.in), chase.map((b) => +b.hit).join());
    });
  }
  return () => res.forEach((f) => f());
}

const want = (k) => !only || only.includes(k), show = {};
const jobs = Object.entries(GROUPS).filter(([k]) => want(k)).map(([k, fn]) => async () => { const page = await open(), log = []; const orig = console.log; await fn(page).catch((e) => { show[k] = e; check(k, false, e.message.split('\n')[0]); }); await page.context().close(); });
if (want('phone')) jobs.push(async () => (await phone())());
for (const j of jobs) { await j().catch((e) => check('跑不完', false, e.message.split('\n')[0])); console.log(`（第 ${((Date.now() - t0) / 1000).toFixed(0)} 秒）\n`); }
check('全程沒有 JS 錯誤', !errors.length, [...new Set(errors)].slice(0, 4).join(' | '));
await browser.close();
console.log(fails.length ? `\n${fails.length} 項沒過` : '\n全部通過'); process.exit(fails.length ? 1 : 0);
