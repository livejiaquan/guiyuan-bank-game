// 真的用鍵盤、滑鼠、手指玩的測試共用工具（hand-test、bullet-test、state-test、real-input-test）。
// 時間由測試一格一格推（tools/virtual.mjs），按鍵和手指是瀏覽器送出的真事件，會經過遊戲自己的監聽器：
//   電腦  page.keyboard／page.mouse（真的鎖定滑鼠）　手機  CDP 的 Input.dispatchTouchEvent
// 瞄準用直接設定視角的方式做（要測的是按下去之後的事，不是轉頭）；轉頭本身在 real-input-test 用真的滑鼠和手指測。
import { chromium } from 'playwright-core';
import { BEFORE } from './virtual.mjs';

export const launch = () => chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });

// ---------- 網頁裡的小工具：推時間、瞄準 ----------
const KIT = () => {
  const DT = 1 / 30, g = window.__game, T = window.__time, A = window.__audio, V = g.player.pos.constructor;
  const chan = new MessageChannel(); let wake = null; chan.port1.onmessage = () => wake?.();
  const flush = () => new Promise((r) => { wake = r; chan.port2.postMessage(0); });
  const K = window.K = {
    g, V, DT, t: 0, k: 0, errors: [], toasts: [],
    get s() { return g.shift; }, get P() { return g.player; }, get M() { return g.shift.react.mayhem; }, get W() { return g.shift.react.mayhem.weapons; }, get ch() { return g.shift.police.chase; },
    // 推 sec 秒；each 每一格叫一次，回 true 就停
    async run(sec, each) {
      for (let n = Math.max(1, Math.round(sec / DT)); n > 0; n--) {
        this.k++; if (g.state() !== 'paused') this.t += DT;
        window.__reseed(this.k);
        try { T.run(DT); g.advance(DT, DT); g.audio.update?.(DT); A.tick(); } catch (e) { this.errors.push(`${e.message}　${(e.stack ?? '').split('\n').slice(1, 3).map((l) => l.trim().replace(/https?:\/\/[^/]+\//, '')).join(' ← ')}`); }
        if (this.k % 4 === 0) await flush(); // 讓等著的 Promise 跑一下
        this.step?.();
        if (each?.()) return true;
      }
      await flush();
      return false;
    },
    async until(f, sec) { return !!f() || this.run(sec, f); },
    async wait(ms) { await new Promise((r) => T.real.set(r, ms)); },
    async ready() { for (let i = 0; i < 1500; i++) { const s = g.shift; if (s.absurd && s.pace && s.police.chase && s.react.greet && s.react.rage && s.react.mayhem?.weapons && s.react.mayhem.world?.ready) return true; await this.wait(20); } throw new Error('這一班載不完'); },
    // 直接開新的一班（跟結局畫面「再上一班」叫同一個函式）；案例之間要乾淨的一班時用
    async fresh() { this.step0 = this.step; this.step = null; try { this.s.ambience?.stop?.(0); this.s.street?.stop?.(0); } catch { /* 沒有就算了 */ } g.startShift(); await this.ready(); this.P.keys = {}; this.P.stick.x = this.P.stick.y = 0; this.calm(); await this.run(0.3); this.step = this.step0; },
    // 只測手上的東西：不要自己冒出巡簽的員警、亂入的客人
    calm() { this.s.police.patrols = []; this.s.nagTimer = 1e6; this.s.introT = 0; },
    look(q) { const P = this.P, dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.guideT = 0; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); },
    head(p) { return p.getHeadPosition(new V()); },
    shown(o) { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; },
    hits() { const s = this.s; return [...s.branch.interact, ...s.dynamic, ...(s.errand?.hits ?? []), ...(this.M.loose?.() ?? [])]; },
    idOf(o) { for (let n = o; n; n = n.parent) if (n.userData.interact) return n.userData.interact.id; return null; },
    // 站好、對準一個點得到的東西（id 可以是 'mh:*' 這種開頭）。回傳真的對到的 id，對不到回 null
    async aim(id) {
      const s = this.s, P = this.P, want = (x) => typeof x === 'string' && (id.endsWith('*') ? x.startsWith(id.slice(0, -1)) : x === id);
      if (id === 'customer' || id === 'coworker' || id === 'boss') {
        const p = id === 'customer' ? s.svc?.customer.person : s[id]; if (!p) return null;
        if (id === 'customer') P.pos.set(0, 0, 1.05); else { const q = p.group.position; P.pos.set(q.x + 1.3, 0, q.z + 0.5); }
        this.look(this.head(p)); await this.run(DT); this.look(this.head(p)); await this.run(DT); return s.hover?.id === id ? id : null;
      }
      const seen = new Set();
      for (const o of this.hits()) {
        const root = (() => { for (let n = o; n; n = n.parent) if (n.userData.interact) return n; return o; })(), x = root.userData.interact?.id;
        if (!want(x) || seen.has(o) || !this.shown(o)) continue; seen.add(o);
        o.updateWorldMatrix(true, false); if (!o.geometry) continue; o.geometry.computeBoundingBox();
        const c = o.geometry.boundingBox.getCenter(new V()).applyMatrix4(o.matrixWorld);
        for (const [dx, dz] of [[null], [0, 0.95], [0, 0.6], [0.7, 0.5], [-0.7, 0.5]]) {
          if (dx === null) { P.pos.set(0, 0, 1.05); if (Math.hypot(c.x, c.y - 1.62, c.z - 1.05) > 2.35) continue; } else P.pos.set(c.x + dx, 0, c.z + dz);
          this.look(c); await this.run(DT); this.look(c); await this.run(DT);
          if (want(s.hover?.id)) return s.hover.id;
        }
      }
      return null;
    },
    // 對著沒有東西可以點的地方（大廳上方）
    async aimAway() { const P = this.P; P.pos.set(0, 0, 1.05); for (const q of [[0, 3.2, -4], [-1.5, 3.2, -4], [1.5, 3.2, -4], [0, 3.4, -6]]) /* 抬高一點：手機的自動瞄準會往 8.6 度內的人身上帶 */ { this.look(new V(...q)); await this.run(DT * 2); if (!this.s.hover) return true; } return false; },
    // 請一位客人到窗口
    async guest(arch = 'uncle', o) { const s = this.s; if (s.note) { s.note(); await this.run(0.3); } /* 保釋回來叫號鈕上貼著「本櫃暫停」：第一下是撕紙條，再按才叫人 */ const c = s.debugArch(arch, { fragile: arch === 'grandma', ...o }); await this.run(1.2); this.P.pos.set(0, 0, 1.05); return !!c; },
    // 場上的客人請走、不再進新客人：只看手上東西的窮舉用，推時間快很多
    empty() { const s = this.s; if (s.svc) s.react.k.endService({}); for (const c of [...s.crowd.list]) { if (c.seat) c.seat.taken = null; c.seat = null; s.crowd.remove(c); } s.nextArrival = 1e6; },
    draw() { g.scene.updateMatrixWorld(); g.camera.updateMatrixWorld(); g.shift?.beforeRender?.(g.renderer); g.renderer.render(g.scene, g.camera); g.shift?.afterRender?.(g.renderer); },
  };
  const toast = g.hud.toast.bind(g.hud); g.hud.toast = (text, ...a) => { K.toasts.push({ t: K.t, text: String(text) }); return toast(text, ...a); };
  const sub = g.hud.subtitle.bind(g.hud); g.hud.subtitle = (who, text, ...a) => { K.toasts.push({ t: K.t, text: String(text), who }); return sub(who, text, ...a); };
  addEventListener('unhandledrejection', (e) => K.errors.push(`沒人接的 Promise 錯誤：${e.reason?.message ?? e.reason}`));
};

// ---------- 開一頁，停在第一班剛開始 ----------
export async function openGame(browser, { base, seed = 1, touch = false, vp, query = 'absurd=none&greet=off', scenes = ['know_who_i_am'] } = {}) {
  const ctx = await browser.newContext(touch
    ? { viewport: vp ?? { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' }
    : { viewport: vp ?? { width: 1280, height: 720 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(120000); page.jsErrors = [];
  page.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) page.jsErrors.push(e.message); });
  await page.addInitScript(BEFORE, seed);
  await page.goto(`${base}?shot=play&quality=low&${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game?.shift, null, { polling: 100 });
  await page.evaluate(KIT);
  await page.evaluate(async ([ids, seed_]) => {
    const g = window.__game; await g.audio.unlock(); g.audio.setListener(g.camera); await Promise.all([g.audio.samplesReady, g.audio.lateReady]);
    await K.ready(); g.shift.police.chase.preload?.(); for (const id of ids) g.shift.prepScene?.(id);
    await K.wait(1200); localStorage.clear(); window.__seed = seed_; window.__reseed(0); window.__time.on = true;
    // 第一班就是「第一班」：不要在這裡重開，不然每一局都變成第二班
    K.calm(); await K.run(0.5);
  }, [scenes, seed]);
  const I = touch ? await touchInput(ctx, page) : mouseInput(page);
  const run = (sec) => page.evaluate((s) => K.run(s).then(() => 0), sec);
  // 換下一班，全程照玩家的路：走到後門、按兩次離開 → 結局畫面 → 按「再上一班」
  const nextShift = async () => {
    const st = () => page.evaluate(() => window.__game.state()), log = [];
    for (let i = 0; i < 6 && (await st()) === 'play' && !(await page.evaluate(() => K.s.ended || K.s.phase === 'ended')); i++) {
      // 被追的時候後門外面也有員警，走不掉：等追捕、保釋、對手戲都結束
      await page.evaluate(async () => { if (K.g.state() === 'paused') document.getElementById('resume')?.click(); if (K.ch?.hidden) K.ch.unhide(); await K.until(() => !K.s.bail && !K.ch?.act && !K.ch?.locked && !K.ch?.on && !K.s.sceneplay, 160); });
      const got = await page.evaluate(() => K.aim('back_door')); if (!got) { log.push('準星對不到後門'); await run(2); continue; }
      const n = await page.evaluate(() => K.toasts.length); await I.use(); await run(0.4); log.push(await page.evaluate((k) => K.toasts.slice(k).map((q) => q.text).join('／') || '點了沒有反應', n)); await page.evaluate(() => K.aim('back_door')); await I.use(); await run(1.5);
    }
    await page.evaluate(() => K.until(() => window.__game.state() === 'ending', 30));
    if ((await st()) !== 'ending') throw new Error(`走後門沒有走到結局畫面：${await page.evaluate(() => JSON.stringify({ phase: K.s.phase, state: K.g.state(), 追捕: K.ch?.state ?? !!K.ch?.on, 能動: K.P.enabled, 準星: K.s.hover?.id ?? null, 手上: K.s.held?.kind ?? null, 武器: K.W.cur, 人在: [K.P.pos.x, K.P.pos.z].map((x) => +x.toFixed(2)), 帶路: K.P.guideT, 關起來: !!K.ch?.jailed, 荒唐事件: K.s.absurd?.cur?.id ?? K.s.absurd?.cur?.constructor?.name ?? null, 警察擋門: !!K.ch?.on }))}；${log.join(' → ')}`);
    // 手機的日報比畫面長，「再上一班」要捲下去才看得到。點不到或沒換成新的一班一定要停下來：以前沒檢查，後面量到的還是上一班
    await page.evaluate(() => { window.__old = K.s; document.getElementById('again')?.scrollIntoView({ block: 'center' }); });
    const hit = await I.press('#again'), fresh = await page.evaluate(async () => { for (let i = 0; i < 100 && K.s === window.__old; i++) await K.wait(50); return K.s !== window.__old; });
    if (!fresh) throw new Error(`按「再上一班」沒有開始新的一班（${hit ? '點到了，沒反應' : '點不到那顆鍵'}）`);
    await page.evaluate(async () => { await K.ready(); K.calm(); await K.run(0.5); });
  };
  return { ctx, page, I, run, nextShift, touch, shot: async (path) => { await page.evaluate(() => K.draw()); await page.screenshot({ path }).catch(() => {}); } };
}

// ---------- 電腦：真的鍵盤滑鼠 ----------
function mouseInput(page) {
  const lock = async () => { for (let i = 0; i < 5 && !(await page.evaluate(() => !!document.pointerLockElement)); i++) { await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.up(); await page.evaluate(() => K.wait(60)); } return page.evaluate(() => !!document.pointerLockElement); };
  return {
    lock, key: (k) => page.keyboard.press(k), down: (k) => page.keyboard.down(k), up: (k) => page.keyboard.up(k),
    use: () => page.keyboard.press('e'),
    // 開槍／丟：how 是 f、右鍵、左鍵
    async fire(how = 'f') { if (how === 'f') return page.keyboard.press('f'); if (!(await lock())) throw new Error('滑鼠鎖不住'); await page.mouse.down({ button: how }); await page.mouse.up({ button: how }); },
    async hold(sec) { await page.keyboard.down('f'); await page.evaluate((s) => K.run(s).then(() => 0), sec); await page.keyboard.up('f'); },
    async click(button = 'left') { if (!(await lock())) throw new Error('滑鼠鎖不住'); await page.mouse.down({ button }); await page.mouse.up({ button }); },
    async wheel(dy) { await lock(); await page.mouse.wheel(0, dy); await page.evaluate(() => K.wait(30)); },
    async press(sel) { await page.evaluate(() => document.exitPointerLock?.()); await page.locator(sel).click({ timeout: 5000 }); return true; },
  };
}

// ---------- 手機：真的手指 ----------
async function touchInput(ctx, page) {
  const cdp = await ctx.newCDPSession(page), send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
  const tap = async (x, y) => { await send('touchStart', [[x, y]]); await send('touchEnd', []); };
  // 手指底下真的是那顆鍵才算按得到
  const spot = (sel) => page.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).visibility === 'hidden') return null; const x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, ok: !!top && (e.contains(top) || top.contains(e)), over: top ? `${top.tagName}#${top.id}.${top.className}` : '畫面外' }; }, sel);
  const press = async (sel) => { const p = await spot(sel); if (!p?.ok) return false; await tap(p.x, p.y); return true; };
  return {
    tap, press, spot, send,
    async use() { const { width, height } = page.viewportSize(); await tap(width / 2, height / 2); }, // 對準的東西就在畫面正中間：點它
    fire: () => press('#tThrow'),
    async hold(sec) { const p = await spot('#tThrow'); if (!p?.ok) return false; await send('touchStart', [[p.x, p.y]]); await page.evaluate((s) => K.run(s).then(() => 0), sec); await send('touchEnd', []); return true; },
    async key() { return false; },
    async drag(x0, y0, x1, y1, n = 8) { await send('touchStart', [[x0, y0]]); for (let i = 1; i <= n; i++) await send('touchMove', [[x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]]); await send('touchEnd', []); },
  };
}

// 印結果用：同一種問題合在一起
export function reporter() {
  const bad = new Map(); let ok = 0;
  return {
    bad, get ok() { return ok; }, pass(name, detail = '') { ok++; if (name) console.log(`  ✓ ${name}${detail ? '　' + detail : ''}`); },
    fail(key, text, more = {}) { const o = bad.get(key); if (o) { o.n++; return false; } bad.set(key, { key, text, n: 1, ...more }); console.log(`  ✗ ${key}　${text}`); return true; },
    check(name, yes, detail = '') { if (yes) this.pass(name, detail); else this.fail(name, detail); return yes; },
  };
}
export const args = () => { const v = process.argv.slice(2), opt = Object.fromEntries(v.filter((a) => a.startsWith('--')).map((a) => { const [k, ...r] = a.slice(2).split('='); return [k, r.join('=') || true]; })); return { opt, base: v.find((a) => !a.startsWith('--')) ?? 'http://127.0.0.1:5217/' }; };

// ---------- 給原本就有的測試用：網頁裡的程式要按鍵時，由瀏覽器送出真的按鍵、滑鼠、手指 ----------
// 裝好之後在 page.evaluate 裡面：await __in.use()　__in.use([x, y])　__in.fire()　__in.key('1')　__in.down('q')　__in.up('q')　__in.press('#again')
export async function bridge(page, { touch = false } = {}) {
  const I = touch ? await touchInput(page.context(), page) : null, mid = () => { const { width, height } = page.viewportSize(); return [width / 2, height / 2]; };
  await page.exposeFunction('__inp', async (what, a) => {
    if (what === 'use') return touch ? I.tap(...(a ?? mid())) : page.keyboard.press('e'); // 手機可以給 [x, y]：點畫面上那個位置
    if (what === 'fire') return touch ? I.press('#tThrow') : page.keyboard.press('f');
    if (what === 'left' || what === 'right') { if (!(await page.evaluate(() => !!document.pointerLockElement))) { await page.mouse.move(...mid()); await page.mouse.down(); await page.mouse.up(); await page.waitForFunction(() => document.pointerLockElement, null, { timeout: 3000, polling: 30 }); } await page.mouse.down({ button: what }); await page.mouse.up({ button: what }); return true; }
    if (what === 'wheel') { await page.mouse.wheel(0, a); await page.waitForTimeout(40); return true; }
    if (what === 'key') return page.keyboard.press(a);
    if (what === 'down') return page.keyboard.down(a);
    if (what === 'up') return page.keyboard.up(a);
    if (what === 'press') return touch ? I.press(a) : (await page.evaluate(() => document.exitPointerLock?.()), await page.locator(a).click({ timeout: 5000 }), true);
    throw new Error(`沒有這種輸入：${what}`);
  });
  await page.evaluate(() => { window.__in = Object.fromEntries(['use', 'fire', 'left', 'right', 'wheel', 'key', 'down', 'up', 'press'].map((k) => [k, (a) => window.__inp(k, a)])); });
}
