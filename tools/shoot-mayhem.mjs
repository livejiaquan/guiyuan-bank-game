// 亂丟亂砸的截圖：同一組場景、同角度、同尺寸，改前改後各跑一次拿來比。
// node tools/shoot-mayhem.mjs <outDir> [baseUrl]      VIEWS=desktop,mobile  SCENES=desk,window,surfaces,lobby,stanchion,coworker,knock,mess
// 亂數固定種子，開場的人群每次都一樣；每張圖截之前先把遊戲時間停住。
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const out = process.argv[2] ?? 'shots-mayhem';
const base = process.argv[3] ?? 'http://localhost:5304/';
const onlyViews = process.env.VIEWS?.split(',');
const onlyScenes = process.env.SCENES?.split(',');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const views = {
  desktop: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [view, opt] of Object.entries(views)) {
  if (onlyViews && !onlyViews.includes(view)) continue;
  const ctx = await browser.newContext(opt);
  await ctx.addInitScript(() => { // 固定亂數
    let a = 0x9e3779b9;
    Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
  const page = await ctx.newPage();
  const logs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) logs.push('pageerror: ' + e.message); });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const adv = (sec) => ev((s) => window.__game.advance(s), sec);
  const freeze = (on) => ev((v) => { const s = window.__game.shift; s.timeScale = v ? 0 : 1; if (s.fx) s.fx.frozen = v; }, on);
  const snap = async (id) => { await freeze(true); await wait(350); await page.screenshot({ path: `${out}/${view}-${id}.png` }); await freeze(false); };
  const stand = (x, z) => ev(([x2, z2]) => { const P = window.__game.player; P.pos.set(x2, 0, z2); P.guideT = 0; }, [x, z]);
  const look = (x, y, z) => ev(([x2, y2, z2]) => { const P = window.__game.player; const dx = x2 - P.pos.x, dz = z2 - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(y2 - 1.62, Math.hypot(dx, dz)); }, [x, y, z]);
  const throwNow = () => ev(() => window.__game.player.onAction('throw'));
  // 從桌上拿一樣東西（id 是 userData.interact.id）；拿不到回傳 false
  const pick = (id) => ev((id2) => {
    const g = window.__game, P = g.player;
    const m = g.branch.interact.find((o) => o.userData.interact?.id === id2 && o.visible) ?? g.scene.getObjectsByProperty?.('isMesh', true).find((o) => o.userData.interact?.id === id2);
    if (!m) return false;
    const w = m.getWorldPosition(new P.pos.constructor());
    const dx = w.x - P.pos.x, dz = w.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(w.y - 1.62, Math.max(0.05, Math.hypot(dx, dz)));
    g.advance(0.06); P.onAction('use'); P.onAction('useRelease'); g.advance(0.06);
    return g.shift.held?.kind ?? false;
  }, id);
  const fresh = async () => {
    await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__game?.shift, null, { timeout: 90000 });
    await wait(1800); await adv(1.0);
    // 手機版換步驟時會自動轉頭走向目標，截圖要固定角度，先關掉
    await ev(() => { window.__game.player.guide = () => {}; });
  };
  const callCustomer = async () => {
    await ev(() => window.__game.shift.debugCall());
    for (let i = 0; i < 40; i++) { await adv(0.5); if (await ev(() => !!window.__game.shift.svc?.arrived)) break; }
    await stand(0, 1.05); await adv(0.3);
  };
  const headOfCustomer = () => ev(() => { const c = window.__game.shift.svc?.customer; if (!c) return null; const h = c.person.getHeadPosition(new window.__game.player.pos.constructor()); return [h.x, h.y, h.z]; });

  const scenes = {
    // 桌面：看得到哪些東西可以拿
    desk: async () => {
      await fresh(); await stand(0, 1.05); await look(-0.25, 1.0, 0.15); await adv(0.2); await snap('desk');
    },
    // 窗口客人：號碼牌打臉（打中的瞬間、之後）
    window: async () => {
      await fresh(); await callCustomer();
      const h = await headOfCustomer(); if (!h) throw new Error('沒有客人');
      await look(...h); await adv(0.1); await snap('window-0-before');
      await throwNow(); await adv(0.2); await snap('window-1-impact');
      await adv(0.7); await snap('window-2-after');
      // 印章砸客人
      const got = await pick('stamp'); console.log(view, 'pick stamp:', got);
      // 被號碼牌打到會先彎腰閃一下，等他站直再丟，不然瞄到的是桌面
      let h2 = await headOfCustomer();
      for (let i = 0; i < 20 && h2[1] < h[1] - 0.12; i++) { await adv(0.25); h2 = await headOfCustomer(); }
      await look(...h2); await adv(0.05);
      await throwNow(); await adv(0.2); await snap('window-3-stamp-impact');
      await adv(0.9); await snap('window-4-stamp-after');
      await adv(1.6); await snap('window-5-stamp-settle');
    },
    // 砸玻璃隔屏、砸牆、砸螢幕
    surfaces: async () => {
      await fresh(); await stand(0, 1.05);
      await pick('stamp'); await look(1.5, 1.55, -0.15); await adv(0.05); await throwNow(); await adv(0.22); await snap('surf-1-glass');
      await adv(0.8); await snap('surf-2-glass-after');
      await pick('reject_stamp'); await look(0.1, 1.9, 4.6); await adv(0.05); await throwNow(); await adv(0.45); await snap('surf-3-backwall');
      await look(-0.25, 1.0, 0.15); await adv(1.2); await snap('surf-4-desk-after');
    },
    // 走進大廳丟坐著的人
    lobby: async () => {
      await fresh(); await stand(0.4, -4.4);
      const t = await ev(() => { const g = window.__game, P = g.player; const L = g.shift.crowd.list.filter((c) => c.state === 'waiting').sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)); const c = L[0]; if (!c) return null; const h = c.person.getHeadPosition(new P.pos.constructor()); return [h.x, h.y, h.z]; });
      if (!t) throw new Error('大廳沒人');
      await look(...t); await adv(0.2); await snap('lobby-0-before');
      await throwNow(); await adv(0.3); await snap('lobby-1-impact');
      await adv(0.8); await snap('lobby-2-after');
      for (let i = 0; i < 4; i++) { await look(...t); await throwNow(); await adv(0.5); }
      await snap('lobby-3-barrage');
      await adv(2.5); await snap('lobby-4-settle');
    },
    // 紅龍柱：丟東西、走過去撞
    stanchion: async () => {
      await fresh(); await stand(-0.1, -4.6); await look(-0.8, 0.6, -2.6); await adv(0.2); await snap('stanchion-0-before');
      await stand(0, 1.05); await adv(0.1); await pick('stamp'); // 印章要回櫃檯拿
      await stand(-0.1, -4.6); await look(-0.8, 0.55, -2.6); await adv(0.05);
      await throwNow(); await adv(0.35); await snap('stanchion-1-hit');
      await adv(1.4); await snap('stanchion-2-after');
      // 直接走過去撞
      await ev(() => { const P = window.__game.player; P.keys.w = true; }); await look(0.6, 0.6, -2.6); await adv(1.3);
      await ev(() => { const P = window.__game.player; P.keys.w = false; }); await adv(0.8);
      await stand(-0.1, -4.9); await look(-0.1, 0.5, -2.6); await adv(0.1); await snap('stanchion-3-walked');
    },
    // 丟珮珮姐
    coworker: async () => {
      await fresh(); await stand(0, 1.05);
      const t = await ev(() => { const g = window.__game; const h = g.shift.coworker.getHeadPosition(new g.player.pos.constructor()); return [h.x, h.y, h.z]; });
      await look(...t); await adv(0.1); await snap('coworker-0-before');
      await throwNow(); await adv(0.3); await snap('coworker-1-impact');
      await adv(0.9); await snap('coworker-2-after');
      // 坐著被印章砸
      await adv(2.5); const got = await pick('stamp'); console.log(view, 'pick stamp:', got);
      await look(...t); await adv(0.05); await snap('coworker-3-stamp-before');
      await throwNow(); await adv(0.3); await snap('coworker-4-stamp-impact');
      await adv(0.5); await snap('coworker-5-stamp-spin');
      await adv(1.6); await snap('coworker-6-stamp-after');
    },
    // 桌上的小東西被打翻：印章砸桌上的計算機（旁邊是筆筒）
    knock: async () => {
      await fresh(); await stand(0, 1.05);
      const c = await ev(() => {
        const g = window.__game; let m = null;
        g.scene.traverse((o) => { const p = o.geometry?.parameters; if (!m && o.isMesh && p && Math.abs(p.width - 0.13) < 1e-3 && Math.abs(p.height - 0.022) < 1e-3 && Math.abs(p.depth - 0.17) < 1e-3) m = o; });
        if (!m) return null; const w = m.getWorldPosition(new g.player.pos.constructor()); return [w.x, w.y, w.z];
      });
      if (!c) throw new Error('桌上找不到計算機');
      const got = await pick('stamp'); console.log(view, 'pick stamp:', got, 'calc at', c.map((v) => v.toFixed(2)).join(','));
      await look(...c); await adv(0.1); await snap('knock-0-before');
      await throwNow(); await adv(0.25); await snap('knock-1-impact');
      await adv(0.5); await snap('knock-2-flying');
      await adv(1.5); await snap('knock-3-after');
    },
    // 大廳全景：亂丟一輪之後的樣子
    mess: async () => {
      await fresh(); await stand(0, -3.6);
      const targets = [[-4.2, 1.2, -6.4], [4.4, 1.2, -8.6], [0, 1.0, -9.8], [5.8, 1.1, -3.2], [-8.4, 1.3, -8.5], [0, 2.0, -13.9], [2.2, 0.6, -2.6], [-2.2, 0.6, -2.6]];
      for (const t of targets) { await look(...t); await adv(0.05); await throwNow(); await adv(0.45); }
      await adv(2.5);
      await stand(6.5, -1.6); await look(-3, 0.6, -9); await adv(0.1); await snap('mess-lobby');
    },
  };

  for (const [name, run] of Object.entries(scenes)) {
    if (onlyScenes && !onlyScenes.includes(name)) continue;
    try { await run(); console.log(view, name, 'ok'); } catch (e) { console.log(view, name, 'FAILED:', e.message); }
  }
  console.log(view, logs.length ? logs.join('\n') : 'no errors');
  await ctx.close();
}
await browser.close();
