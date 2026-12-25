// 電腦準星：黃圈圈著證件，準星就在圈裡，按 E 要拿到證件，不是跟站在後面的客人「說話」；真的指著他身上才是說話。約 15 秒。
// CHROME=… node tools/pick-test.mjs [網址]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/'; let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${JSON.stringify(info)}`); };
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: process.env.CHROME ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), err = []; p.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) err.push(e.message); });
await p.goto(`${base}?shot=play&quality=low&absurd=none&rage=off&greet=off`, { waitUntil: 'load' });
await p.waitForFunction(() => window.__game?.shift?.phase === 'shift' && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 60000 });
const r = await p.evaluate(() => {
  const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, out = { 位: 0, 圈裡: 0, 拿到: 0, 說話: 0, 其他: [], 臉: 0, 臉是他: 0 }; g.renderer.render = () => {}; window.requestAnimationFrame = () => 0; P.guide = () => {};
  const aim = (v, dy = 0) => { const e = g.camera.position, f = innerHeight / 2 / Math.tan(g.camera.fov * Math.PI / 360); P.yaw = Math.atan2(-(v.x - e.x), -(v.z - e.z)); P.pitch = Math.atan2(v.y - e.y, Math.hypot(v.x - e.x, v.z - e.z)) + dy / f; P.guideT = 0; P.gazeT = 5; g.advance(0.001); return s.hover?.id; }; // dy：準星比它高幾 px
  for (const arch of ['uncle', 'grandma', 'office', 'delivery', 'auntie', 'rich', 'student', 'uncle', 'office', 'grandma']) {
    const c = s.debugArch(arch); for (const o of [...s.crowd.list]) if (o !== c && o.state === 'leaving') s.crowd.remove(o); P.pos.set(0, 0, 1.05); for (let i = 0; i < 40; i++) g.advance(0.05);
    const want = s.want, card = s.dynamic.find((m) => m.userData.interact?.id === want); if (!card || s.sceneplay?.on) continue; out.位++;
    const at = card.getWorldPosition(new V()); for (const dy of [0, 6, 12, 17]) { out.圈裡++; const id = aim(at, dy); if (id === want) out.拿到++; else if (id === 'customer') out.說話++; else out.其他.push(id ?? '沒有'); }
    out.臉++; if (aim(c.person.getHeadPosition(new V())) === 'customer') out.臉是他++;
  } return out; });
check('準星在黃圈裡：按 E 是拿證件，不是說話', r.位 >= 5 && r.說話 === 0 && r.拿到 >= r.圈裡 * 0.9, r); check('準星指著他的臉：還是跟他說話', r.臉是他 === r.臉, [r.臉是他, r.臉]); check('沒有錯誤', !err.length, err.slice(0, 2));
await b.close(); process.exit(bad ? 1 : 0);
