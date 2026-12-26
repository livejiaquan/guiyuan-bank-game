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
// 15:30 鐵門拉下來之後的最後一位（衝刺哥）：證件、單子一樣拿得起來看
const late = await p.evaluate(() => {
  const g = window.__game, s = g.shift, out = []; const run = (t) => { for (let i = 0; i < t * 20; i++) g.advance(0.05); };
  s.react.k.endService({}); run(2); s.minutes = 15 * 60 + 29.2; run(3); if (s.rusher) s.rusher.speed = 3; for (let i = 0; i < 60 && !(s.phase === 'closing' && s.svc?.arrived && s.svc.customer === s.rusher); i++) { if (s.phase === 'closing' && s.svc && s.svc.customer !== s.rusher) s.react.k.endService({}); run(1); }
  const v = s.svc; if (!v || v.customer !== s.rusher) return { 沒等到: s.phase, 有衝刺哥: !!s.rusher };
  for (const st of ['id', 'stamp']) { v.stepIndex = v.steps.indexOf(st); for (const id of ['idcard', 'form']) { s.look && (s.look.t = 0); run(0.2); const m = s.dynamic.find((x) => x.userData.interact?.id === id); if (!m) { out.push([st, id, '桌上沒有']); continue; } s.hover = { id, obj: m, item: m.userData.interact }; window.__game.player.onAction('use'); run(0.6); out.push([st, id, !!s.look]); v.stepIndex = v.steps.indexOf(st); } }
  return { 階段: s.phase, out };
});
check('鐵門拉下來之後的最後一位：證件和單子點了看得到', late.out?.length === 4 && late.out.every((x) => x[2] === true), late);
await b.close(); process.exit(bad ? 1 : 0);
