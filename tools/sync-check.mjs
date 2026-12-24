// 一句話的對話框、動作、嘴型、聲音有沒有同時開始和結束；講到一半被打會不會停；對話框有沒有蓋到臉、跑出畫面。
// 真的按「打卡上櫃」（才有聲音），用真的時間一格一格記。node tools/sync-check.mjs [網址] [圖存哪]（給資料夾才拍連續圖）
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/', out = process.argv[3];
if (out) fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = []; let bad = 0;
const check = (n, ok, info = '') => { if (!ok) bad++; console.log(ok ? '✓' : '✗', n, typeof info === 'string' ? info : JSON.stringify(info)); };

async function open(opts) {
  const page = await (await browser.newContext(opts)).newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock|pointer lock|exit/i.test(e.message)) errors.push(e.message); });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.click('#begin');
  await page.waitForFunction(() => { const g = window.__game, s = g?.shift; return s?.phase === 'shift' && s.absurd && g.audio?.ctx && s.react?.mayhem?.weapons; }, null, { timeout: 90000 });
  await page.evaluate(async () => {
    const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor;
    s.introT = 0; s.peipei.agenda = []; P.guide = () => {}; s.errandCd = 1e9; s.absurd.plan = []; s.police.patrols = [];
    const D = s.director, add = D.add.bind(D);
    const T = window.T = { g, s, P, V, D, only: null,
      hold(v) { s.timeScale = v ? 0 : 1; if (s.react.mayhem.fx) s.react.mayhem.fx.frozen = v; },
      look(q) { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.hypot(dx, dz)); },
      face(p, y = 1.38) { P.pos.set(0, 0, 1.05); const h = p.getHeadPosition(new V()); h.y = y; this.look(h); },
      cust(arch) { s.debugArch(arch, {}); for (let i = 0; i < 60 && !s.svc?.arrived; i++) g.advance(0.5); g.advance(8); s.svc.patience = s.svc.patienceMax = 1e6; this.face(s.svc.customer.person); return s.svc.customer; },
      quiet(p) { D.q = []; D.heard.clear(); D.cool = {}; D.reeling?.clear(); this.only = p; }, // 只讓這個人講話，量的時候才不會混到別人
      px(p, r) { const q = p.clone().applyMatrix4(g.camera.matrixWorldInverse), d = -q.z; const c = p.clone().project(g.camera); return { x: (c.x / 2 + 0.5) * innerWidth, y: (0.5 - c.y / 2) * innerHeight, r: r * innerHeight / 2 / Math.tan(g.camera.fov * Math.PI / 360) / Math.max(0.1, d), d }; },
      // 這個人的對話框現在：蓋到自己的臉多少、超出畫面多少
      box(p) {
        const b = D.pack.view.list.find((x) => x.person === p && !x.dots); if (!b || b.el.style.visibility === 'hidden') return b ? { mode: b.mode } : null;
        const r = b.box.getBoundingClientRect(), f = this.px(p.getHeadPosition(new V()).add(new V(0, 0.02, 0)), 0.115);
        const cover = Math.max(0, Math.min(r.right, f.x + f.r * 0.85) - Math.max(r.left, f.x - f.r * 0.85)) * Math.max(0, Math.min(r.bottom, f.y + f.r) - Math.max(r.top, f.y - f.r)) / (f.r * f.r * 3.4);
        return { mode: b.mode, cover: +cover.toFixed(2), out: Math.round(Math.max(0, -r.left, -r.top, r.right - innerWidth, r.bottom - innerHeight)), face: +(f.r * 2 / innerHeight).toFixed(2) };
      },
      now(p) { const b = this.box(p), v = s.voice.current; return { box: !!b && (b.mode !== 'hide'), act: !!p._talk && !p._talk.over, show: p.doing, mouth: p._mouthOpen > 0.02, sound: !!v && v.person === p, live: D.cur?.person === p, reel: !!p._reel || !!p._fall, b }; },
      record(p, sec) { return new Promise((res) => { const rows = [], t0 = performance.now(); const f = () => { const t = (performance.now() - t0) / 1000; rows.push({ t, ...this.now(p) }); t < sec ? requestAnimationFrame(f) : res(rows); }; f(); }); },
      span(rows, k) { const L = rows.filter((r) => r[k]); return L.length ? [+L[0].t.toFixed(2), +L.at(-1).t.toFixed(2)] : null; },
    };
    D.add = (o) => (T.only && o.person !== T.only ? null : add(o));
  });
  return page;
}
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 }, desk = { viewport: { width: 1280, height: 800 } };

// ---- 1. 同時開始、同時結束 ----
const page = await open(phone);
const lines = [['有錄音', { group: 'cust_slam', mood: 'furious' }], ['沒錄音的髒話', { text: '幹！你給我站好，不要跑！', mood: 'furious' }]];
await page.evaluate(() => { window.c0 = T.cust('uncle'); });
await page.waitForTimeout(1500); // 動作檔載完
for (const [name, o] of lines) {
  const r = await page.evaluate(async (o) => {
    const p = c0.person; T.quiet(p); await new Promise((q) => setTimeout(q, 900)); T.quiet(p);
    p.setExpression('furious'); const rec = T.record(p, 7.5); const l = T.s.voice.say({ ...o, person: p, speaker: c0.voice, name: 'A100', tier: 'A' });
    const rows = await rec; return { sec: +l.seconds.toFixed(2), text: l.text, fps: Math.round(rows.length / 7.5), ...Object.fromEntries(['live', 'sound', 'act', 'mouth', 'box'].map((k) => [k, T.span(rows, k)])) };
  }, o);
  console.log(name, JSON.stringify(r));
  const s0 = r.sound?.[0], e0 = r.sound?.[1];
  check(`${name}：框和動作跟聲音差不到 0.12 秒開始，嘴 0.35 秒內`, r.sound && r.act && r.box && Math.abs(r.act[0] - s0) < 0.12 && Math.abs(r.box[0] - s0) < 0.12 && r.mouth[0] - s0 > -0.05 && r.mouth[0] - s0 < 0.35);
  check(`${name}：動作跟聲音差不到 0.35 秒結束，嘴不會比聲音晚停（錄音尾巴沒聲音時先閉上），框多留不到 1.3 秒`, r.sound && Math.abs(r.act[1] - e0) < 0.35 && r.mouth[1] - e0 < 0.35 && r.box[1] - e0 > -0.35 && r.box[1] - e0 < 1.3);
}
// ---- 2. 講到一半被丟到 ----
for (const [name, o] of lines) {
  const r = await page.evaluate(async (o) => {
    const p = c0.person; T.quiet(p); T.g.advance(6); T.face(p); T.quiet(p);
    c0.hits = 1; const said = []; const play = T.s.voice.play.bind(T.s.voice); let t0 = performance.now(); T.s.voice.play = (x) => { said.push([+((performance.now() - t0) / 1000).toFixed(2), x.text ?? x.group]); return play(x); };
    const rec = T.record(p, 8); t0 = performance.now(); const l = T.s.voice.say({ ...o, person: p, speaker: c0.voice, name: 'A100', tier: 'A' });
    await new Promise((q) => setTimeout(q, 900)); const at = (performance.now() - t0) / 1000;
    T.s.react.mayhem.bodies.react(p, { zone: 'body', power: 0.85, dir: new T.V(0, 0, -1), type: 'stagger' }); setTimeout(() => T.s.voice.say({ person: p, name: 'A100', speaker: c0.voice, text: '你他媽的手很癢是不是！', hit: true, mood: 'furious' }), 700);
    const rows = await rec; T.s.voice.play = play;
    const second = said[1]?.[0] ?? 99, cut = rows.filter((x) => x.t > at && x.t < second), last = (k) => +Math.max(0, ...cut.filter((x) => x[k]).map((x) => x.t - at)).toFixed(2);
    return { sec: l.seconds, at: +at.toFixed(2), stop: { sound: last('sound'), act: last('act'), mouth: last('mouth'), box: last('box') }, reel: T.span(rows, 'reel'), said, again: rows.some((x) => x.t > second && x.act && x.box) };
  }, o);
  console.log('打斷', name, JSON.stringify(r));
  check(`${name}講到一半被打：聲音、動作、嘴 0.15 秒內停，框 0.6 秒內收`, r.stop.sound < 0.15 && r.stop.act < 0.15 && r.stop.mouth < 0.15 && r.stop.box < 0.6, r.stop);
  check('踉蹌過了才回嗆，回嗆時框和動作都在', r.said.length === 2 && r.said[1][0] - r.at > 1 && r.said[1][0] - r.at < 2.5 && r.again, r.said);
}
await page.context().close();

// ---- 3. 逐格看框：俯身、手伸到鏡頭前 ----
for (const [tag, opts] of [['手機', phone], ['桌機', desk]]) {
  const page = await open(opts); await page.evaluate(() => { window.c0 = T.cust('uncle'); }); await page.waitForTimeout(1500);
  for (const first of ['jab', 'thrust', 'crowd', 'slap', 'pound', 'rage']) {
    await page.evaluate((first) => { const p = c0.person; T.quiet(p); T.g.advance(6); T.face(p); T.quiet(p); p.setExpression('furious'); T.hold(false); delete p.speak; const sp = p.speak; p.speak = (o) => { sp.call(p, o); p._talk.first = first; }; T.g.advance(3); T.quiet(p);
      T.s.voice.say({ text: '林北今天沒把這間拆了，我就跟你姓！', person: p, speaker: 'm', name: 'A100', mood: 'furious', tier: 'A' }); window.rows = []; }, first);
    const shots = [];
    for (let i = 0; i < 12; i++) {
      await page.evaluate(() => { T.hold(false); for (let k = 0; k < 9; k++) { T.g.advance(1 / 30, 1 / 30); const n = T.now(c0.person); rows.push({ ...n.b, act: n.act, show: n.show }); } T.hold(true); });
      if (out) { const f = `${out}/_${tag}-${first}-${String(i).padStart(2, '0')}.jpg`; await page.screenshot({ path: f, type: 'jpeg', quality: 85 }); shots.push(f); }
    }
    const r = await page.evaluate(() => { const L = rows.filter((x) => x.cover !== undefined); return { frames: rows.length, head: L.length, other: rows.filter((x) => x.mode && x.cover === undefined).length, cover: Math.max(0, ...L.map((x) => x.cover)), out: Math.max(0, ...L.map((x) => x.out)), face: Math.max(0, ...L.map((x) => x.face)), moves: [...new Set(rows.map((x) => x.show))] }; });
    check(`${tag} ${first}：框沒蓋到臉、沒出畫面`, r.head > 60 && r.cover < 0.06 && r.out === 0, r);
    if (shots.length) { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-i', `${out}/_${tag}-${first}-%02d.jpg`, '-vf', tag === '手機' ? 'scale=260:-1,tile=6x2' : 'scale=480:-1,tile=4x3', '-frames:v', '1', '-update', '1', `${out}/${tag}-${first}.jpg`]); for (const f of shots) fs.unlinkSync(f); }
  }
  await page.context().close();
}
check('沒有 JS 錯誤', !errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
process.exit(bad ? 1 : 0);
