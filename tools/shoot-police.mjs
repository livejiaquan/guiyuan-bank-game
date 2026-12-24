// 警察線的手機直式影片：warn 勸導升級、chase 追捕被撲倒、gun 槍戰投降、hide 躲起來成功。玩家由腳本操作，走路、丟、開槍、舉手都用真的輸入。
// node tools/shoot-police.mjs <baseUrl> <輸出資料夾> [warn,chase,gun,hide,shot,room]   SEED=1 FPS=15 SHEET=1（另外出一張縮圖表）
import { chromium } from 'playwright-core';
import { mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [base = 'http://localhost:5173/', out = 'docs/police', names = 'warn,chase,gun,hide'] = process.argv.slice(2);
const FPS = +(process.env.FPS ?? 15), SEED = +(process.env.SEED ?? 1);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: process.env.CHROME ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const SETUP = (name) => {
  const g = window.__game, s = g.shift, P = g.player, W = s.react.mayhem.weapons, A = W.after, pol = s.police, C = pol.chase;
  window.requestAnimationFrame = () => 0; // 時間由這支腳本推
  P.guide = () => {}; s.introT = 0; s.errandCd = 1e9; s.bossTimer = 1e9; pol.patrols = []; s.peipei.agenda = [];
  const V = P.pos.constructor, B = window.B = { t: 0, name, done: false, i: 0, wait: 0 };
  const look = (x, z, y = 1.5, k = 0.2) => { const dx = x - P.pos.x, dz = z - P.pos.z, yaw = Math.atan2(-dx, -dz); P.yaw += Math.atan2(Math.sin(yaw - P.yaw), Math.cos(yaw - P.yaw)) * k; P.pitch += (Math.atan2(y - 1.62, Math.hypot(dx, dz)) - P.pitch) * k; };
  const run = (x, z) => { const d = Math.hypot(x - P.pos.x, z - P.pos.z); if (d < 0.35) { P.keys = {}; return true; } look(x, z, 1.35, 0.3); P.keys = { w: true }; return false; };
  const stop = () => { P.keys = {}; return true; };
  const victims = () => s.crowd.list.filter((c) => ['waiting', 'at_window'].includes(c.state) && !A.protects({ kind: 'customer', customer: c, person: c.person }));
  const target = () => victims().sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0];
  const aimAt = (person, sec, then) => (dt) => { const h = person()?.getHeadPosition(new V()); if (!h) return true; look(h.x, h.z, h.y, 0.3); B.wait += dt; if (B.wait < sec) return false; B.wait = 0; look(h.x, h.z, h.y, 1); then(); return true; };
  const hold = (sec, each) => (dt) => { each?.(); B.wait += dt; if (B.wait < sec) return false; B.wait = 0; return true; };
  const until = (f, each, max = 40) => (dt) => { each?.(); B.wait += dt; if (!f() && B.wait < max) return false; B.wait = 0; return true; };
  const cop = () => [...C.units].sort((a, b) => a.g.distanceTo(P.pos) - b.g.distanceTo(P.pos))[0];
  const seeCop = () => { const u = cop(); if (u) look(u.g.x, u.g.z, 1.3 + u.g.y, 0.15); };
  const fire = () => { W.debug('ready'); P.onAction('throw'); }, shoot = () => aimAt(() => target()?.person, 0.7, fire);
  const caught = until(() => s.phase === 'ended', null, 60);
  const cust = () => { s.debugArch('uncle', { who: '開計程車的大哥' }); return true; };
  // 一直往離員警最遠的地方跑，每隔幾秒回頭丟一次
  const flee = () => { const pts = [[7.4, -3.4], [4.6, -4.2], [6.8, -9.6], [0.5, -11.4], [-6.2, -9.6], [-6.4, -4], [-0.5, -4]]; let to = null, thr = 2.2, aim = 0; return (dt) => {
    if ((thr -= dt) < 0 && cop() && !aim) aim = 0.45;
    if (aim) { P.keys = {}; const u = cop(); look(u.g.x, u.g.z, 1.5, 0.35); if ((aim -= dt) <= 0) { aim = 0; thr = 3.5; P.onAction('throw'); } return false; }
    if (!to || Math.hypot(to[0] - P.pos.x, to[1] - P.pos.z) < 0.6 || C.units.some((u) => Math.hypot(u.g.x - to[0], u.g.z - to[1]) < 1.8)) to = pts.map((p) => [p, Math.min(...C.units.map((u) => Math.hypot(u.g.x - p[0], u.g.z - p[1]) - 0.5 * Math.hypot(P.pos.x - p[0], P.pos.z - p[1])))]).sort((a, b) => b[1] - a[1])[0][0];
    run(...to); return false; }; };
  B.plan = {
    warn: [cust, hold(1), aimAt(() => s.svc?.customer.person, 0.5, () => P.onAction('throw')), hold(1.6), () => { pol.call('report', { text: '有人報案，說 3 號丟客人', delay: 0 }); return true; }, until(() => pol.present, null, 12), () => run(1.15, 1.25),
      until(() => pol.job?.leaving, () => { const o = pol.officers[0]; if (o) look(o.group.position.x, o.group.position.z, 1.45, 0.12); }, 24), hold(1.2),
      aimAt(() => target()?.person, 0.5, () => { P.onAction('throw'); pol.lastVisitMin = -99; pol.lastEsc = -99; }), hold(0.7), () => { if (!pol.chasing) { pol.struckPerson(); pol.strikes = Math.max(2, pol.strikes, pol.strikesSeen + 1); pol.incident({ who: '客人' }); } return true; }, hold(1.0, seeCop), () => run(-4.6, 1.3), hold(0.5, seeCop), () => run(1.5, 1.3), hold(60, seeCop)],
    chase: [hold(0.6), () => { pol.level = 1; pol.strikes = 2; pol.pursue(2, '又對人動手'); return true; }, hold(1.6, () => look(0, -12, 1.4, 0.15)), () => run(7.4, 1.4), () => run(8.38, 1.1), () => run(8.38, -1.15), () => run(7.2, -1.5), () => run(6.2, -4.2), aimAt(() => cop()?.p, 0.25, () => P.onAction('throw')), flee()],
    gun: [cust, () => { W.debug('equip', 'pistol'); return true; }, shoot(), hold(0.7), shoot(), hold(0.7), shoot(), hold(1.4), () => { A.debug('eta', 0.6); return true; }, until(() => C.inside, () => look(0, -12, 1.4, 0.15), 14), until(() => C.armedT > 2.4, seeCop, 14), hold(1.5, () => { const u = C.units.find((q) => q.flank) ?? cop(); look(u.g.x, u.g.z, 1.3, 0.15); }), until(() => C.warned, seeCop, 14), hold(1.6, seeCop), () => { C.btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true; }, hold(60, seeCop)],
    shot: [cust, () => { W.debug('equip', 'pistol'); return true; }, shoot(), hold(1), shoot(), hold(1), () => { A.debug('eta', 0.4); return true; }, until(() => C.warned, seeCop, 20), hold(0.6, seeCop), aimAt(() => cop()?.p, 0.4, fire), hold(60, seeCop)],
    hide: [cust, () => { W.debug('equip', 'pistol'); return true; }, shoot(), hold(0.6), shoot(), hold(1.2), () => { A.debug('eta', 0.5); return true; }, hold(0.8, () => look(0, -12, 1.4)), () => { W.debug('equip', null); return run(6.5, 3.1); }, hold(0.35, () => look(6.6, 4.4, 1.15, 0.4)), () => { const R = Math.random; Math.random = () => 0.5 + R() * 0.5; W.use({ id: 'wp:hide:vault' }); return true; }, // 錄影用：亂數固定在沒被找到、珮珮姐沒講的那一邊
     
      until(() => C.units.length && C.units.every((u) => ['leave', 'post'].includes(u.st)), () => { P.yaw = C.hidden ? C.hidden.yaw + Math.sin(B.t * 0.5) * 0.3 : P.yaw; }, 50), hold(6), () => { P.keys = { w: true }; return !C.hidden; }, hold(3.2, () => { stop(); look(1.3, -12, 1.4, 0.1); })],
    room: [() => { document.getElementById('chill').checked = true; s.bossAway = true; pol.pursue(2, '又對人動手'); return true; }, until(() => C.act, seeCop, 20), until(() => C.locked, null, 20), until(() => !C.locked, () => look(-6.2, 1.5, 1.4, 0.05), 30), hold(1)],
  }[name];
  if (name === 'room') { s.boss.group.visible = false; }
  B.step = (dt) => {
    for (let k = 0; k < 2; k++) { const f = C.act ? null : B.plan[B.i]; if (f?.(dt / 2)) { B.i++; B.wait = 0; } g.advance(dt / 2, dt / 2); B.t += dt / 2; }
    if (B.i >= B.plan.length || s.phase === 'ended') B.done = true;
    const cam = g.camera; cam.fov = cam.userData.fovOverride ?? (innerWidth < innerHeight ? 78 : 70); cam.updateProjectionMatrix();
    g.renderer.render(g.scene, cam); s.afterRender?.(g.renderer.domElement);
    return { done: B.done, t: B.t, i: B.i, st: C.state, log: C.log.join(' '), phase: s.phase };
  };
};

const film = async (name) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage(), errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errs.push(e.message); });
  await page.addInitScript((seed) => { let a = seed * 7919; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, SEED);
  await page.goto(base + '?shot=play&quality=mid&absurd=none', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.police.chase, null, { timeout: 60000 });
  await page.evaluate(() => window.__game.advance(9, 1 / 20));
  await page.evaluate(SETUP, name);
  const dir = mkdtempSync(join(tmpdir(), 'police-')); let n = 0, r, after = 0, last = '';
  for (; n < FPS * 75; n++) {
    r = await page.evaluate((dt) => window.B.step(dt), 1 / FPS);
    if (r.st !== last) { last = r.st; process.stdout.write(`${name} ${r.t.toFixed(1)}s ${r.st}\n`); }
    await page.screenshot({ path: `${dir}/${String(n).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 80 });
    if (r.done && ++after > FPS * 0.8) break;
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '25', '-movflags', '+faststart', `${out}/${name}.mp4`]);
  if (process.env.SHEET) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${out}/${name}.mp4`, '-vf', `fps=1/${(n / FPS / 27).toFixed(3)},scale=200:-1,tile=9x3`, '-frames:v', '1', '-update', '1', `${process.env.SHEET}/${name}.jpg`]);
  rmSync(dir, { recursive: true }); console.log(`${name}: ${(n / FPS).toFixed(1)} 秒 ${r.phase} ${r.log}${errs.length ? ' 錯誤：' + errs.join('；') : ''}`);
  await page.context().close();
};
await Promise.all(names.split(',').map(film));
await browser.close();
