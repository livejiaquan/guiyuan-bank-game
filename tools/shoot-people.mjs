// people 線截圖：人物排排站、窗口視角、走路、等候、手上的東西。改前改後用同一支腳本、同角度、同尺寸。
// node tools/shoot-people.mjs <outDir> [baseUrl]   VIEWS=desktop,mobile  ONLY=lineup,window,walk,wait,props
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'shots';
const base = process.argv[3] ?? 'http://localhost:5303/';
const only = process.env.VIEWS?.split(',');
const sets = process.env.ONLY?.split(',');
const want = (s) => !sets || sets.includes(s);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const views = {
  desktop: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const CUSTOMERS = ['grandma', 'auntie', 'uncle', 'office', 'rich', 'accountant', 'rusher', 'student', 'delivery', 'scam_victim'];
const STAFF = ['teller', 'coworker', 'boss', 'guard', 'police', 'delivery_drinks', 'armored'];
const ALL = [...CUSTOMERS.map((a) => ['customer', a]), ...STAFF.map((r) => [r, undefined])];

for (const [name, opt] of Object.entries(views)) {
  if (only && !only.includes(name)) continue;
  const ctx = await browser.newContext(opt);
  const page = await ctx.newPage();
  const logs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) logs.push('pageerror: ' + e.message); });
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  // 亂數固定，前後兩次抽到的客人盡量一樣
  await page.addInitScript(() => { let s = 20261223; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), s | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; });
  const snap = (id) => page.screenshot({ path: `${out}/${name}-${id}.png`, timeout: 120000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const adv = (sec) => ev((s2) => window.__game.advance(s2), sec);
  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await wait(2500);
  // 自己擺鏡頭：cam = { p:[x,y,z], l:[x,y,z], fov }，設成 null 就回到玩家視角
  await ev(() => {
    const g = window.__game, P = g.player, orig = P.update.bind(P);
    P.update = (dt, t) => { orig(dt, t); const c = window.__cam; g.camera.userData.fovOverride = c?.fov; if (c) { g.camera.position.set(...c.p); g.camera.lookAt(...c.l); g.camera.fov = c.fov ?? g.camera.fov; g.camera.updateProjectionMatrix(); } };
    window.__extra = [];
    window.__hud = (on) => { for (const el of document.querySelectorAll('#app > *:not(#world)')) el.style.visibility = on ? '' : 'hidden'; if (P.hands) P.hands.visible = on; };
    window.__crowd = (on) => { const s = g.shift; for (const c of s.crowd.list) c.person.group.visible = on; for (const p of [s.coworker, s.boss, s.guard]) p.group.visible = on; };
    window.__clear = () => { for (const p of window.__extra) { p.group.removeFromParent(); p.dispose(); } window.__extra = []; };
  });
  const cam = (p, l, fov) => ev((c) => { window.__cam = c; }, p ? { p, l, fov } : null);
  await adv(1.2); await wait(300);
  const info = async (tag) => { const r = await ev(() => { const i = window.__game.renderer.info; return [i.render.calls, i.render.triangles, i.memory.geometries, i.memory.textures]; }); console.log(name, tag, 'calls', r[0], 'tris', r[1], 'geo', r[2], 'tex', r[3]); };

  if (want('lobby')) {
    // 開場：從 3 號櫃檯看出去
    await ev(() => { const P = window.__game.player; P.yaw = 0; P.pitch = -0.05; });
    await adv(0.2); await wait(500); await snap('01-lobby'); await info('lobby');
    // 站在大廳裡回頭看等候區
    await ev(() => window.__hud(false));
    await cam([0.4, 1.55, -4.6], [-3.6, 0.9, -6.6]); await adv(0.2); await wait(500); await snap('02-waiting-sofa'); await info('waiting-sofa');
    await cam([0.2, 1.55, -6.6], [0.2, 0.8, -9.6]); await adv(0.2); await wait(500); await snap('03-waiting-bench');
    await cam(null); await ev(() => window.__hud(true));
  }

  if (want('window')) {
    // 窗口：阿北存款（單據、證件、現金）、阿嬤補摺、上班族
    const serve = async (id, arch, cat) => {
      const ok = await ev(([a, c]) => !!window.__game.shift.debugArch(a, { cat: c }), [arch, cat]);
      await ev(() => { const P = window.__game.player; P.pos.set(0, 0, 1.05); P.yaw = 0; P.pitch = -0.12; });
      await adv(1.0); await wait(500); await snap(id);
      if (!ok) console.log(name, id, 'debugArch 沒抽到');
    };
    await serve('10-window-uncle', 'uncle', '存提匯款與票據');
    await info('window');
    await ev(() => { const P = window.__game.player; P.pitch = -0.75; }); await adv(0.3); await wait(400); await snap('11-desk-items');
    await serve('12-window-grandma', 'grandma', '常客溫暖與突發');
    await serve('13-window-office', 'office', '外匯卡險與業績');
    await ev(() => { const s = window.__game.shift; if (s.svc) s.debugArch('student'); });
  }

  if (want('lineup') || want('walk') || want('wait') || want('carry')) {
    await ev(() => { window.__hud(false); window.__crowd(false); });
    const mod = base + 'src/characters/person.js';
    const place = (list, spacing, z, opts = {}) => ev(async ([url, l, sp, z2, o]) => {
      const { createPerson } = await import(/* @vite-ignore */ url);
      window.__clear();
      l.forEach(([role, archetype], i) => {
        const p = createPerson({ seed: 300 + i * 7 + (o.seed ?? 0), role, archetype });
        p.group.position.set((i - (l.length - 1) / 2) * sp, 0, z2);
        p.group.rotation.y = o.ry ?? 0;
        if (o.action) p.setAction(o.action);
        window.__game.scene.add(p.group); window.__extra.push(p);
      });
    }, [mod, list, spacing, z, opts]);
    const tick = (sec) => ev((s) => { for (let k = 0; k < s * 30; k++) { for (const p of window.__extra) { p.__move?.(1 / 30); p.update(1 / 30); } } }, sec);
    const Z = -6.2;
    if (want('lineup')) {
      const per = name === 'mobile' ? 3 : 6, sp = name === 'mobile' ? 0.62 : 0.74, d = name === 'mobile' ? 5.6 : 3.7;
      for (let i = 0, n = 1; i < ALL.length; i += per, n++) {
        await place(ALL.slice(i, i + per), sp, Z);
        await tick(1.2); await cam([0, 1.05, Z + d], [0, 0.9, Z], 40); await adv(0.1); await wait(400);
        await snap(`20-lineup-${n}`);
        if (n === 1) await info('lineup');
      }
      // 背面與臉部特寫
      await place(ALL.slice(0, per), sp, Z, { ry: Math.PI });
      await tick(1.2); await adv(0.1); await wait(400); await snap('21-lineup-back');
      await place([['customer', 'uncle'], ['customer', 'grandma']], 0.5, Z);
      await tick(1.2); await cam([0, 1.45, Z + 1.15], [0, 1.38, Z], 40); await adv(0.1); await wait(400); await snap('22-face-closeup');
    }
    if (want('walk')) {
      // 走路：側面看三個人往右走，抓兩個相位
      const walkers = [['customer', 'grandma'], ['customer', 'uncle'], ['customer', 'office']];
      await place(walkers, name === 'mobile' ? 0.75 : 1.3, Z, { ry: Math.PI / 2, action: 'walk' });
      await ev(() => { window.__extra.forEach((p, i) => { const v = [0.7, 1.0, 1.5][i]; p.__move = (dt) => { p.group.position.x += v * dt; }; }); });
      await cam([0.9, 1.0, Z + (name === 'mobile' ? 5.6 : 3.7)], [0.9, 0.85, Z], 40);
      await tick(0.8); await adv(0.05); await wait(300); await snap('30-walk-a');
      await tick(0.3); await adv(0.05); await wait(300); await snap('31-walk-b');
      // 滑步量測：腳踩在地上的那段時間，腳在世界座標移動了多少
      const slip = await ev(() => window.__extra.map((p) => {
        const feet = p._model.legs.map((l) => l.ankle); let worst = 0; const last = [null, null]; const v = new (Object.getPrototypeOf(p.group.position).constructor)();
        for (let k = 0; k < 90; k++) {
          p.__move(1 / 30); p.update(1 / 30); p.group.updateMatrixWorld(true);
          feet.forEach((f, i) => { f.getWorldPosition(v); if (v.y < 0.115 * p.height / 1.7 && last[i] && last[i].y < 0.115 * p.height / 1.7) worst = Math.max(worst, Math.abs(v.x - last[i].x)); last[i] = v.clone(); });
        }
        return +(worst * 30).toFixed(2);
      }));
      console.log(name, '腳貼地時的滑動速度 m/s（阿嬤、阿北、上班族；0 最好，等於走路速度代表整隻腳在地上拖）', slip.join(' '));
    }
    await ev(() => { window.__clear(); window.__crowd(true); });
    await cam(null); await ev(() => window.__hud(true));
  }

  if (want('queue')) {
    // 叫號後走向窗口：從上方看他經過紅龍
    await ev(() => { window.__hud(false); const s = window.__game.shift; if (s.svc) return; });
    await cam([0, 6.5, -3.4], [0, 0, -3.0], 60);
    await ev(() => { const s = window.__game.shift; window.__q = s.crowd.callNext(); });
    const track = [];
    for (let i = 0; i < 40; i++) {
      await adv(0.4);
      const st = await ev(() => { const c = window.__q; return c ? [c.pos.x, c.pos.z, c.state] : null; });
      if (!st) break; track.push(st);
      if (st[1] > -4.0 && st[1] < -1.6 && !track.shot) { track.shot = true; await wait(300); await snap('40-queue-top'); }
      if (st[2] === 'at_window') break;
    }
    const cross = track.filter((t, i) => i && (track[i - 1][1] + 2.6) * (t[1] + 2.6) < 0).map((t) => t[0].toFixed(2));
    console.log(name, '走到窗口：', track.at(-1)?.[2], '；穿過紅龍那條線（z=-2.6）時的 x：', cross.join(','), '（紅龍在 x -2.2～2.0）');
    await cam([2.6, 1.5, -1.5], [0, 0.9, -2.6]); await adv(0.1); await wait(300); await snap('41-queue-side');
    await cam(null); await ev(() => window.__hud(true));
  }
  console.log(name, logs.length ? logs.join('\n') : 'no errors');
  await ctx.close();
}
await browser.close();
