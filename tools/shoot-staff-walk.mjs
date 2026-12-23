// 行員走路的連續動作截圖：襄理、珮珮姐、警衛、警察各走一段固定路線，每隔固定秒數拍一張。
// 用跟遊戲一樣的人物和走位程式（襄理用 shift 的 Walker、珮珮姐用她的 Mover、警衛和警察用 Stage.move），
// 只是另外生一個一樣的人來走，不會被劇情打斷。改前、改後的版本各跑一次，同一個鏡頭、同一個時間點。
// node tools/shoot-staff-walk.mjs <outDir> [url]　（VIEWS=desktop,mobile　ONLY=boss,peipei）
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const out = process.argv[2] ?? '/tmp/staff-walk';
const base = process.argv[3] ?? 'http://localhost:5303/';
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.env.ONLY?.split(',');

// from 起點 [x, z]、yaw 一開始面對哪裡、pts 要走的點、speed 跟遊戲裡那一段一樣、every 幾秒拍一張、cam 固定鏡頭（看路線、快慢）
// follow 跟拍鏡頭相對於人的位置 [x, z]（看姿勢）
const LINE = { from: [3.0, -11.6], yaw: -Math.PI / 2, pts: [[-3.2, -11.6]], cam: null, follow: [-0.4, -1.9] };
const SHOTS = {
  boss: { role: 'boss', by: 'walker', from: [-7.1, 3.0], yaw: Math.PI, speed: 2.2, pts: [[-5.0, 1.6], [-1, 1.9], [0.95, 0.95]], every: 0.5, cam: [[-2.2, 1.6, 4.45], [-2.2, 0.85, 1.7], 78]  },
  bossSlow: { role: 'boss', by: 'walker', from: [0.95, 0.95], yaw: Math.PI, speed: 1.2, pts: [[-1, 1.9], [-5.0, 1.6], [-7.1, 3.0]], every: 0.9, cam: [[-2.2, 1.6, 4.45], [-2.2, 0.85, 1.7], 78]  },
  peipei: { role: 'coworker', by: 'mover', from: [-3, 1.15], yaw: Math.PI - 0.9, speed: 1.35, pts: [[-3, 2.5], [4.55, 2.9], [4.55, 3.6]], every: 0.9, cam: [[0.4, 1.6, 4.5], [0.4, 0.85, 2.4], 84]  },
  guard: { role: 'guard', by: 'stage', from: [3.3, -12.7], yaw: -0.4, speed: 1.4, pts: [[3.0, -11.4], [-2.6, -11.4]], every: 0.62, cam: [[0.3, 1.55, -13.45], [0.3, 0.85, -11.4], 82]  },
  police: { role: 'police', by: 'police', from: [-0.3, -13.2], yaw: 0, speed: 2.0, pts: [[-2.95, -11.7], [-2.9, -8.9], [-1.3, -4.6]], every: 0.65, cam: [[2.6, 1.75, -10.9], [-2.9, 0.85, -9.6], 62]  },
  // 同一條直線、各自平常的速度，鏡頭跟在旁邊：看每個人走路的樣子
  gaitBoss: { role: 'boss', by: 'walker', speed: 2.2, every: 0.33, ...LINE },
  gaitBossSlow: { role: 'boss', by: 'walker', speed: 1.2, every: 0.6, ...LINE },
  gaitPeipei: { role: 'coworker', by: 'mover', speed: 1.35, every: 0.55, ...LINE },
  gaitGuard: { role: 'guard', by: 'stage', speed: 1.4, every: 0.52, ...LINE },
  gaitPolice: { role: 'police', by: 'police', speed: 1.7, every: 0.43, ...LINE },
};
const FRAMES = 8;

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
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
  await page.waitForFunction(() => window.__game?.shift?.phase === 'shift', null, { timeout: 60000 });
  await ev(async () => {
    const g = window.__game, s = g.shift, P = g.player;
    const { createPerson } = await import('/src/characters/person.js');
    const { prepPerson } = await import('/src/game/quality.js');
    const V = (x, z) => new s.boss.group.position.constructor(x, 0, z);
    // 鏡頭自己擺；遊戲時間只在我們叫的時候才往前走
    const orig = P.update.bind(P);
    P.update = (dt, t) => { orig(dt, t); let c = window.__cam; const f = window.__follow, q = window.__who?.group.position;
      if (f && q) c = [[q.x + f[0], 1.2, q.z + f[1]], [q.x, 0.92, q.z], 58];
      if (c) { g.camera.position.set(...c[0]); g.camera.lookAt(...c[1]); g.camera.fov = c[2]; g.camera.updateProjectionMatrix(); } };
    const up = s.update.bind(s);
    let allow = false, act = null;
    s.update = (dt, t) => { if (!allow) return; up(dt, t); act?.(dt, t); if (s.ring) s.ring.visible = false; };
    window.__adv = (sec) => { allow = true; g.advance(sec); allow = false; };
    for (const el of document.querySelectorAll('#app > *:not(#world)')) el.style.visibility = 'hidden';
    if (P.hands) P.hands.visible = false;
    s.errandCd = 1e9;
    window.__start = (d) => {
      for (const c of s.crowd.list) c.person.group.visible = false;
      for (const p of [s.coworker, s.boss, s.guard]) p.group.visible = false;
      window.__who?.group.removeFromParent();
      const p = window.__who = prepPerson(createPerson({ seed: { boss: 12, coworker: 77, guard: 5, police: 31 }[d.role], role: d.role, ...(d.role === 'coworker' ? { archetype: 'office', look: { hair: 'bun' } } : {}) }));
      p.group.position.copy(V(...d.from)); p.group.rotation.y = d.yaw;
      g.scene.add(p.group);
      window.__cam = d.cam; window.__follow = d.follow ?? null;
      const pts = d.pts.map((q) => V(...q));
      window.__done = false;
      const done = () => { window.__done = true; };
      act = (dt, t) => p.update(dt, t);
      window.__adv(0.4); // 先站好
      if (d.by === 'walker') { const w = new s.bossWalker.constructor(p); w.speed = d.speed; w.go(pts, done); act = (dt, t) => w.update(dt, t); }
      else if (d.by === 'mover') { const w = new s.peipei.mv.constructor(p); w.go(pts, done, 'idle', d.speed); act = (dt, t) => { w.tick(dt); p.update(dt, t); }; }
      else (d.by === 'police' ? s.police.stage : s.react.stage).move(p, pts, d.speed, done);
    };
  });
  for (const [name, d] of Object.entries(SHOTS)) {
    if (only && !only.includes(name)) continue;
    await ev((dd) => window.__start(dd), d);
    let arrived = null;
    for (let i = 0; i < FRAMES; i++) {
      // 第一張拍出發後 0.15 秒（看得到起步），之後每隔 every 秒一張
      const r = await ev(([sec, t]) => { let at = null; for (let k = 0; k < Math.round(sec * 30); k++) { window.__adv(1 / 30); if (window.__done && at === null) at = k / 30; } return at; }, [i === 0 ? 0.15 : d.every]);
      if (r !== null && arrived === null) arrived = +(0.15 + (i - 1) * d.every + r).toFixed(2);
      await wait(350);
      await page.screenshot({ path: `${out}/${view}-${name}-${i}.png`, timeout: 120000 });

    }
    // 沒拍到走完的，繼續快轉量總共走幾秒
    if (arrived === null) arrived = await ev(([t0]) => { for (let k = 0; k < 900; k++) { window.__adv(1 / 30); if (window.__done) return +(t0 + (k + 1) / 30).toFixed(2); } return null; }, [0.15 + (FRAMES - 1) * d.every]);
    let len = 0, at = d.from; for (const q of d.pts) { len += Math.hypot(q[0] - at[0], q[1] - at[1]); at = q; }
    console.log(view, name, `走完 ${arrived} 秒（路長 ${len.toFixed(1)} 公尺，照設定速度等速走是 ${(len / d.speed).toFixed(1)} 秒）`);
  }
  await ctx.close();
}
console.log(errors.length ? 'ERRORS ' + errors.slice(0, 5).join(' / ') : 'no errors');
await browser.close();
