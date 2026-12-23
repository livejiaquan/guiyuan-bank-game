// 被打之後人物身上的變化：帽子／安全帽／假髮飛掉露出底下的頭、手上的東西掉出來、站在窗口彎腰或往櫃檯倒的時候頭不會穿進檯面。
// 有 mayhem（亂丟亂砸）的版本就走它真的反應（bodies.react），沒有的版本直接叫人物的方法、帽子用簡單的拋物線。
// node tools/shoot-knockoff.mjs <outDir> [url]　（VIEWS=desktop,mobile　ONLY=hatUncle,bow）
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const out = process.argv[2] ?? '/tmp/knockoff';
const base = process.argv[3] ?? 'http://localhost:5303/';
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.env.ONLY?.split(',');

// 大廳門口那一塊空地，人面對鏡頭。at：每一格是被打之後第幾秒；最後一格換近鏡頭看頭
const SPOT = { from: [0.5, -11.3], yaw: Math.PI, cam: [[1.25, 1.5, -13.45], [0.5, 1.45, -11.3], 62], close: [[0.95, 1.62, -12.25], [0.5, 1.5, -11.3], 40] };
const HAT_AT = [-0.2, 0.1, 0.3, 0.6, 2.4, 2.6];
const SHOTS = {
  hatUncle: { make: { role: 'customer', archetype: 'uncle', who: '退休阿伯', seed: 21 }, hit: 'head', at: HAT_AT, ...SPOT },
  hatDelivery: { make: { role: 'customer', archetype: 'delivery', who: '外送員', seed: 8 }, hit: 'head', at: HAT_AT, ...SPOT },
  hatGuard: { make: { role: 'guard', seed: 5 }, hit: 'head', at: HAT_AT, ...SPOT },
  wig: { make: { role: 'customer', archetype: 'uncle', who: '聲音很大的大叔', seed: 14, look: { female: false } }, hit: 'head', at: HAT_AT, ...SPOT },
  // 手上拿存摺、勾著雨傘、正在滑手機：全部掉出來
  drop: { make: { role: 'customer', archetype: 'office', seed: 33 }, carry: ['docs', 'umbrella'], action: 'phone', hit: 'drop', at: [-0.2, 0.1, 0.35, 0.7, 2.4, 2.6], ...SPOT },
  // 3 號窗口的客人：深深彎腰、被打到往櫃檯這邊倒（後者要有 mayhem）
  bow: { window: true, hit: 'bow', at: [-0.2, 0.2, 0.4, 0.6, 0.9, 1.2], cam: [[2.0, 1.3, -1.3], [0, 1.0, -0.8], 50] },
  trip: { window: true, hit: 'trip', at: [-0.2, 0.15, 0.3, 0.5, 0.9, 1.5], cam: [[2.0, 1.3, -1.6], [0, 0.8, -1.0], 58], mayhem: true },
};

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const errors = [];
for (const view of (process.env.VIEWS ?? 'desktop,mobile').split(',')) {
  const mobile = view === 'mobile';
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.phase === 'shift', null, { timeout: 120000 });
  // mayhem 是進遊戲後才載入的：有的話等它好
  if (await ev(() => 'mayhem' in (window.__game.shift.react ?? {}))) await page.waitForFunction(() => window.__game.shift.react.mayhem?.bodies, null, { timeout: 60000 }).catch(() => {});
  const hasMayhem = await ev(async () => {
    const g = window.__game, s = g.shift, P = g.player;
    const { createPerson } = await import('/src/characters/person.js');
    const { prepPerson } = await import('/src/game/quality.js');
    const Vec = s.boss.group.position.constructor;
    const m = s.react?.mayhem?.bodies ? s.react.mayhem : null;
    // 鏡頭自己擺；遊戲時間只在我們叫的時候才往前走
    const orig = P.update.bind(P);
    P.update = (dt, t) => { orig(dt, t); const c = window.__cam;
      if (c) { g.camera.position.set(...c[0]); g.camera.lookAt(...c[1]); g.camera.fov = c[2]; g.camera.updateProjectionMatrix(); } };
    const up = s.update.bind(s);
    let allow = false, act = null;
    s.update = (dt, t) => { if (!allow) return; up(dt, t); act?.(dt, t); if (s.ring) s.ring.visible = false; };
    window.__adv = (sec) => { if (sec <= 0) return; allow = true; g.advance(sec, 1 / 60); allow = false; };
    for (const el of document.querySelectorAll('#app > *:not(#world)')) el.style.visibility = 'hidden';
    if (P.hands) P.hands.visible = false;
    s.errandCd = 1e9;
    // 每一場用同一串亂數，重拍的結果才一樣
    const seeded = (n) => { let a = n >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let v = Math.imul(a ^ (a >>> 15), a | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; };
    const loose = []; // 沒有 mayhem 時自己丟的東西
    const toss = (mesh, vx, vy, vz) => { g.scene.add(mesh); loose.push({ mesh, v: new Vec(vx, vy, vz) }); };
    const fly = (dt) => { for (const o of loose) { if (o.rest) continue; o.v.y -= 9.8 * dt; o.mesh.position.addScaledVector(o.v, dt); o.mesh.rotation.x += dt * 7; o.mesh.rotation.z += dt * 4;
      if (o.mesh.position.y <= 0) { o.mesh.position.y = 0; o.mesh.rotation.set(0, o.mesh.rotation.y, 0); o.rest = true; } } };

    window.__start = async (d) => {
      seeded(7);
      window.__who?.group.removeFromParent();
      for (const o of loose.splice(0)) o.mesh.removeFromParent();
      window.__cam = d.cam;
      let p;
      if (d.window) {
        // 叫一位客人到 3 號，等他走到
        for (const c of s.crowd.list) c.person.group.visible = true;
        for (let k = 0; k < 4 && !s.svc?.arrived; k++) {
          if (!s.svc) P.onAction('quick:call');
          for (let i = 0; i < 60 && !s.svc?.arrived; i++) window.__adv(0.5);
        }
        if (!s.svc?.arrived) return '客人沒走到窗口';
        p = s.svc.customer.person;
        for (let i = 0; i < 200 && m?.bodies.busy(p); i++) window.__adv(0.1);
        act = null;
      } else {
        for (const c of s.crowd.list) c.person.group.visible = false;
        for (const q of [s.coworker, s.boss, s.guard]) q.group.visible = false;
        p = window.__who = prepPerson(createPerson(d.make));
        p.group.position.set(d.from[0], 0, d.from[1]); p.group.rotation.y = d.yaw;
        g.scene.add(p.group);
        for (const name of d.carry ?? []) p.carry(name, true);
        if (d.action) p.setAction(d.action);
        act = (dt, t) => { p.update(dt, t); fly(dt); };
      }
      window.__p = p;
      window.__adv(1.2); // 先站好
      return `${p.group.name} 頭上：${p.headwear ?? '沒有'}`;
    };
    // 被打的那一下
    window.__hit = (d) => {
      const p = window.__p, away = new Vec(-Math.sin(p.group.rotation.y), 0, -Math.cos(p.group.rotation.y)); // 從正面打過來
      if (d.hit === 'head') {
        if (m) return '反應：' + m.bodies.react(p, { zone: 'head', power: 1.3, dir: away, type: 'stagger', info: {} });
        const mesh = p.detachHeadwear(); p.hit(away, 1);
        if (mesh) toss(mesh, away.x * 1.2 + 0.3, 3.6, away.z * 1.2);
        return mesh ? `拿下來的是 ${mesh.userData.headwear}` : '沒有東西可以拿';
      }
      if (d.hit === 'drop') {
        const list = p.dropCarried(); p.hit(away, 1);
        list.forEach((mesh, i) => toss(mesh, away.x * 0.8 + (i - 1) * 0.5, 1.8 + i * 0.3, away.z * 0.8));
        return '掉出來：' + list.map((x) => x.userData.carry).join('、');
      }
      if (d.hit === 'bow') {
        // 深深彎腰（比任何現有動作都彎）：0.5 秒彎下去
        let k = 0; const prev = act;
        act = (dt, t) => { k = Math.min(1, k + dt / 0.5); p.rig.torso.rotation.x = k * 1.4; p.rig.head.rotation.x = k * 0.4; prev?.(dt, t); };
        window.__after = () => { p.rig.torso.rotation.x = 0; p.rig.head.rotation.x = 0; act = prev; };
        return '彎腰';
      }
      if (d.hit === 'trip') return '反應：' + m.bodies.react(p, { zone: 'legs', power: 1.3, dir: new Vec(0, 0, -1), type: 'trip', info: { sweep: true } });
    };
    // 頭有沒有進到檯面裡（只有窗口那兩場看）：回傳穿進去幾公分
    window.__inside = () => {
      const p = window.__p, h = p.getHeadPosition(new Vec()), R = 0.105;
      return h.z + R > -0.525 && h.y - R < 1.10 ? Math.round(Math.min(1.10 - (h.y - R), h.z + R + 0.525) * 100) : 0;
    };
    return !!m;
  });

  for (const [name, d] of Object.entries(SHOTS)) {
    if (only && !only.includes(name)) continue;
    if (d.mayhem && !hasMayhem) { console.log(view, name, '這個版本沒有 mayhem，跳過'); continue; }
    const note = await ev((d) => window.__start(d), d);
    let t = d.at[0], said = '', worst = 0;
    // 每一小步都量一次，中間最深的那一下才不會漏掉
    const go = async (to) => { for (let left = to - t; left > 1e-6; left -= 1 / 30) worst = Math.max(worst, await ev((sec) => { window.__adv(sec); return window.__inside(); }, Math.min(left, 1 / 30))); t = to; };
    for (let i = 0; i < d.at.length; i++) {
      if (i === 1) { await go(0); said = await ev((d) => window.__hit(d), d); } // 第 0 秒被打
      if (i === d.at.length - 1 && d.close) await ev((c) => { window.__cam = c; }, d.close);
      await go(d.at[i]);
      await wait(120);
      await page.screenshot({ path: `${out}/${view}-${name}-${i}.png` });
    }
    await ev(() => { window.__after?.(); window.__after = null; });
    const end = await ev(() => { const p = window.__p; return `之後頭上：${p.headwear ?? '沒有'}`; });
    console.log(view, name, note, '｜', said, '｜', end, d.window ? `｜頭穿進檯面最深 ${worst} 公分` : '');
  }
  await ctx.close();
}
await browser.close();
console.log(errors.length ? errors : 'no errors');
