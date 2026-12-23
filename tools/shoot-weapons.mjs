// 防身用品的截圖：抽屜、四種武器拿在手上和打中的瞬間、躺在地上的人、警衛推車、阿嬤沒收、員警到場。
// node tools/shoot-weapons.mjs <outDir> [baseUrl=http://localhost:5173/]      VIEWS=desktop,mobile  SCENES=drawer,pistol,…
// 亂數固定種子；每張圖截之前先把遊戲時間停住。
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const out = process.argv[2] ?? 'shots-weapons';
const base = process.argv[3] ?? 'http://localhost:5173/';
const onlyViews = process.env.VIEWS?.split(',');
const onlyScenes = process.env.SCENES?.split(',');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const views = {
  desktop: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];

for (const [view, opt] of Object.entries(views)) {
  if (onlyViews && !onlyViews.includes(view)) continue;
  const ctx = await browser.newContext(opt);
  await ctx.addInitScript(() => { // 固定亂數
    let a = 0x9e3779b9;
    Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) problems.push(`${view} pageerror: ${e.message}`); });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const fresh = async () => {
    await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000 });
    await wait(1500); // 等延後算的音效和貼圖
    await ev(() => {
      const g = window.__game, s = g.shift, P = g.player;
      // 給下面每一段用的小工具
      window.T = {
        V: P.pos.constructor,
        W: s.react.mayhem.weapons, A: s.react.mayhem.weapons.after,
        stand(x, z) { P.pos.set(x, 0, z); P.guideT = 0; },
        look(q) { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.hypot(dx, dz)); },
        head(c) { return c.person.getHeadPosition(new this.V()); },
        hold(on) { s.timeScale = on ? 0 : 1; s.react.mayhem.fx.frozen = on; P.autoTarget = null; P.update0 ??= P.update; P.update = on ? () => {} : P.update0; }, // 停住時連手也不重算，武器才會留在手上
        adv(sec) { this.hold(false); g.advance(sec); this.hold(true); },
        fire() { this.W.debug('ready'); P.onAction('throw'); },
        cust(arch = 'uncle', o = { fragile: false }) { s.debugArch(arch, { who: arch === 'uncle' ? '開計程車的大哥' : null, ...o }); this.adv(7); /* uncle 裡有退休阿伯，一般客人要指定 */ return s.svc?.customer; },
        waiting() { return s.crowd.list.filter((c) => c.state === 'waiting' && !this.A.protects({ kind: 'customer', customer: c, person: c.person })); },
      };
      s.hud.toast = () => {}; // 提示泡泡不要擋到畫面（另外有一張專門拍提示）
      window.T.hold(true);
    });
  };
  const snap = async (id) => { await wait(400); await page.screenshot({ path: `${out}/${view}-${id}.png` }); console.log('  ', `${view}-${id}.png`); };
  const scene = async (name, fn) => {
    if (onlyScenes && !onlyScenes.includes(name)) return;
    await fresh();
    try { await fn(); } catch (e) { problems.push(`${view} ${name}: ${e.message.split('\n')[0]}`); }
  };

  // 抽屜：關著、打開
  await scene('drawer', async () => {
    await ev(() => { T.stand(0.45, 1.2); T.look({ x: 0.82, y: 0.86, z: 0.8 }); T.adv(0.2); });
    await snap('01-drawer-closed');
    await ev(() => { T.W.debug('open'); T.W.debug('equip', null); T.adv(0.6); });
    await snap('02-drawer-open');
  });

  // 四種武器：拿在手上、打中的瞬間
  for (const [i, key] of ['whip', 'knife', 'pistol', 'shotgun'].entries()) {
    await scene(key, async () => {
      await ev((k) => { const c = T.cust(); T.stand(0, 1.05); T.W.debug('equip', k); T.look(k === 'pistol' ? T.head(c) : { ...T.head(c), y: T.head(c).y - 0.3 }); T.adv(0.3); }, key);
      await snap(`1${i}-${key}-hand`);
      await ev((k) => { T.fire(); T.adv(k === 'whip' ? 0.09 : k === 'knife' ? 0.12 : 0.05); }, key);
      await snap(`1${i}-${key}-hit`);
      await ev((k) => { if (k === 'knife') { T.adv(0.6); T.fire(); } T.adv(k === 'whip' ? 0.5 : 1.1); }, key);
      await snap(`1${i}-${key}-after`);
    });
  }

  // 躺在地上的人（號碼牌蓋臉）
  await scene('body', async () => {
    await ev(() => { const c = T.cust(); T.stand(0, 1.05); T.W.debug('equip', 'pistol'); T.look(T.head(c)); T.adv(0.2); T.fire(); T.adv(3.2); const b = T.A.corpses[0], q = b.proxy.position; T.W.debug('equip', null); T.stand(q.x + 2.3, Math.max(-13, q.z - 2.6)); T.look({ x: q.x, y: 0.5, z: q.z }); T.adv(0.2); });
    await snap('20-body');
    await ev(() => { const b = T.A.corpses[0]; T.stand(b.proxy.position.x + 0.9, b.proxy.position.z - 0.3); T.look({ x: b.proxy.position.x, y: 0.1, z: b.proxy.position.z - 0.6 }); T.adv(0.2); });
    await snap('21-body-close');
  });

  // 警衛推車：搬上車、蓋布掛牌、拖地、小心地滑
  await scene('cart', async () => {
    await ev(() => {
      const g = window.__game, s = g.shift;
      T.W.debug('equip', 'pistol');
      for (const c of T.waiting().slice(0, 2)) { T.stand(c.pos.x + 0.4, Math.min(-1.6, c.pos.z + 3)); T.look(T.head(c)); T.adv(0.15); T.fire(); T.adv(0.6); }
      T.adv(3); T.W.debug('equip', null);
      const b = T.A.corpses[0].proxy.position; T.stand(b.x + 2.6, Math.min(-1.5, b.z + 2.2)); T.look({ x: b.x, y: 0.6, z: b.z });
      T.A.callGuard(true);
      let n = 0; while (T.A.job?.state !== 'load' && n++ < 200) T.adv(0.1);
      T.adv(0.45);
    });
    await snap('30-cart-load');
    await ev(() => { let n = 0; while (T.A.job?.state !== 'mop' && n++ < 300) T.adv(0.1); T.adv(0.5); const c = T.A.cart.position; T.look({ x: c.x, y: 0.6, z: c.z }); T.adv(0.01); });
    await snap('31-cart-cover-mop');
    await ev(() => { let n = 0; while (T.A.job?.state !== 'away' && n++ < 300) T.adv(0.1); T.adv(0.9); const c = T.A.cart.position; T.look({ x: c.x, y: 0.7, z: c.z }); T.adv(0.01); });
    await snap('32-cart-away');
  });

  // 阿嬤沒收
  await scene('grandma', async () => {
    await ev(() => { const c = T.cust('grandma', {}); T.stand(0, 1.05); T.W.debug('equip', 'pistol'); T.look(T.head(c)); T.adv(0.2); });
    await snap('40-grandma-aim');
    await ev(() => { T.fire(); T.adv(0.9); });
    await snap('41-grandma-confiscate');
  });

  // 退休老師沒收
  await scene('teacher', async () => {
    await ev(() => { const c = T.cust('office', { who: '退休老師', fragile: false }); T.stand(0, 1.05); T.W.debug('equip', 'pistol'); T.look(T.head(c)); T.adv(0.2); });
    await wait(5000); // 等叫號廣播念完，字幕才不會被蓋掉
    await ev(() => { T.fire(); T.adv(0.9); });
    await snap('42-teacher-confiscate');
  });

  // 接住丟回來、罵到一半被槍斃；日報（接住、代為保管、提前終止都看得到）
  await scene('scold', async () => {
    await ev(() => {
      const s = window.__game.shift, C = s.react.mayhem.catches, facing = { kind: 'ticket', v: new T.V(0, 0, -1) }; let c = null;
      for (let i = 0; i < 8; i++) { c = T.cust(); T.stand(0, 1.05); T.W.debug('equip', 'pistol'); c.person.setAction('idle'); if (C.eligible(facing, c)) break; }
      C.force = true; s.debugThrow('stamp', c);
      T.hold(false); for (let t = 0; t < 8 && !(C.seq?.stage === 'thrown' && C.seq.t > 2.1); t += 1 / 30) window.__game.advance(1 / 30); C.force = null; T.hold(true);
      T.look(T.head(c)); T.target = c;
    });
    await snap('50-scold');
    await ev(() => { T.fire(); T.adv(0.12); });
    await snap('51-scold-shot');
    await ev(() => { T.adv(0.75); T.stand(0, 1.05); const p = T.target.pos; T.look({ x: p.x, y: 0.9, z: p.z - 0.6 }); T.adv(0.05); });
    await snap('52-scold-down');
    await ev(() => { const c = T.cust('office', { who: '退休老師', fragile: false }); T.stand(0, 1.05); T.W.debug('equip', 'pistol'); T.look(T.head(c)); T.adv(0.2); T.fire(); T.adv(2); T.hold(false); window.__game.shift.endNow('overnight'); });
    await page.waitForFunction(() => window.__game.state() === 'ending', null, { timeout: 20000 });
    await wait(3000);
    await snap('53-report');
    console.log('   日報：', JSON.stringify(await ev(() => window.__game.ledger.timeline.filter((e) => /^(wp_|catch)/.test(e.kind)).map((e) => e.text))));
  });

  // 員警到場：地上還有人／處理乾淨
  await scene('police', async () => {
    await ev(() => {
      const c = T.cust(); T.stand(0, 1.05); T.W.debug('equip', 'pistol'); T.look(T.head(c)); T.adv(0.2); T.fire(); T.adv(3); T.W.debug('equip', null);
      T.A.debug('eta', 40); T.adv(1); T.stand(-2.5, -3.2); T.look({ x: 0, y: 0.4, z: -2.6 }); T.adv(0.1);
    });
    await snap('50-police-coming');
    await ev(() => { T.A.debug('eta', 0); let n = 0; while (!(T.A.cops.state === 'onsite' && window.__game.shift.police.present) && n++ < 300) T.adv(0.1); T.adv(5.5); T.stand(2.6, -2); T.look({ x: 0.6, y: 0.9, z: -4.6 }); T.adv(0.1); });
    await snap('51-police-found');
  });
  await scene('police-clean', async () => {
    await ev(() => {
      const c = T.cust(); T.stand(0, 1.05); T.W.debug('equip', 'pistol'); T.look(T.head(c)); T.adv(0.2); T.fire(); T.adv(3); T.W.debug('equip', null);
      T.A.callGuard(true); let n = 0; while ((T.A.job || T.A.corpses.length) && n++ < 500) T.adv(0.1);
      T.A.debug('eta', 0); n = 0; while (!(T.A.cops.state === 'onsite' && window.__game.shift.police.present) && n++ < 300) T.adv(0.1); T.adv(9); T.stand(-3.4, -3); T.look({ x: 0.8, y: 1.2, z: -5.6 }); T.adv(0.1);
    });
    await snap('52-police-clean');
  });
  await ctx.close();
}
await browser.close();
if (problems.length) { console.log('有問題：\n' + problems.join('\n')); process.exit(1); }
console.log('圖在', out);
