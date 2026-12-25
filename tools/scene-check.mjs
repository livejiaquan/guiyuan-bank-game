// 對話 × 動作在五個場面裡：對丟、搶匪、羊、土地公、襄理的卡拉 OK。時間一格一格自己推，所以跟電腦快慢無關。
// 看：每句話只觸發一次動作、講的人才在演、講完手有收回來、沒有人卡在講話的姿勢、事件有收場。
// node tools/scene-check.mjs [網址] [圖存哪]    ONLY=rally,robber,goat,temple,karaoke
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/', out = process.argv[3], only = process.env.ONLY?.split(',');
if (out) fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const SCENES = { rally: ['對丟', 30], robber: ['搶匪', 75], goat: ['羊', 60], temple: ['土地公', 60], karaoke: ['卡拉OK', 40] };
let bad = 0;
async function scene(id) {
  const [title, sec] = SCENES[id], rows = [], errors = [];
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load|AudioContext/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}?shot=play&absurd=none`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.catches && window.__game.shift.absurd, null, { timeout: 90000 });
  await page.evaluate(async (id) => {
    const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, D = s.director, A = s.absurd, C = s.react.mayhem.catches;
    s.introT = 0; s.errandCd = 1e9; s.police.patrols = []; s.peipei.agenda = []; P.guide = () => {}; P.pos.set(0, 0, 1.05); g.advance(1);
    const S = window.S = { t: 0, said: [], wrong: [], stuck: [], acts: 0, hush: new Map(), shot: 0 };
    const proto = Object.getPrototypeOf(s.coworker), speak = proto.speak, play = s.voice.play;
    proto.speak = function (o) { S.acts++; const l = D.cur ?? S.starting; if (!l || l.person !== this) S.wrong.push('不是輪到他卻在演：' + (o?.text ?? '')); else l.acts = (l.acts ?? 0) + 1; return speak.call(this, o); };
    s.voice.play = (o) => { S.said.push(o); o.at0 = S.t; return play.call(s.voice, o); };
    const look = (q, y) => { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2((y ?? q.y) - 1.62, Math.max(0.2, Math.hypot(dx, dz))); };
    const E = (n) => A.find(n);
    let drive = () => {}, done = () => true;
    if (id === 'rally') {
      s.debugArch('uncle', {}); for (let i = 0; i < 60 && !s.svc?.arrived; i++) g.advance(0.5); g.advance(4);
      const c = s.svc.customer; S.wait = 0; while (S.wait < 10 && !C.eligible({ kind: 'stamp', v: new V(0, 0, -1) }, c)) { g.advance(0.1); S.wait += 0.1; } // 他剛到窗口會先比手勢（拍桌、整理東西），手沒空就不會接：等他手空下來再丟，等超過 10 秒算沒過
      C.force = true; s.debugThrow('stamp'); S.rally = 0; S.stages = [];
      drive = () => { const q = C.seq; if (q) { S.rally = Math.max(S.rally, q.rally ?? 0); if (S.stages.at(-1) !== q.stage) { S.stages.push(q.stage); if (/hold|windup|thrown|returned/.test(q.stage)) S.snap = 4; } } if (q?.rally >= 3) C.force = false; if (C.prompting) P.onAction('throw'); look(c.person.getHeadPosition(new V()), 1.35); }; done = () => S.rally >= 2 && (!C.seq || C.seq.stage === 'wait' || C.seq.stage === 'cool');
    } else if (id === 'karaoke') {
      globalThis.__absurdVault = 'karaoke'; A.begin('vault'); const ev = E('vault'); S.kind = ev.kind; P.pos.set(6.6, 0, 2.6);
      drive = (t) => { look(new V(6.6, 1.3, 5.2)); if (t === 210) ev.use('ab:vault'); if (t === 390) ev.use('ab:join'); }; done = () => !E('vault') || E('vault').over || E('vault').seen;
    } else {
      A.begin(id); const ev = E(id); let called = 0, n = 0;
      drive = (t) => {
        const c = ev.c; if (!c || ev.over) return;
        if (s.svc?.customer === c && s.svc.arrived) { P.pos.set(0, 0, 1.05); look(c.person.getHeadPosition(new V()), 1.35); if (++n > 150 && n % 60 === 0 && s.svc?.customer === c) A.k.advance(); return; }
        if (c.state === 'waiting' && !called) called = t; if (called && t === called + 240) A.debugCall(c);
        const p = c.person.group.position; P.pos.set(p.x + 1.3, 0, Math.max(p.z + 1.7, -12)); look(c.person.getHeadPosition(new V()), 1.25);
      }; done = () => ev.over;
    }
    let f = 0;
    S.step = () => { // 走到要拍照的時候停下來：每句話開始後 0.5 秒
      s.timeScale = 1;
      for (let i = 0; i < 90; i++) {
        drive(f++); g.advance(1 / 30, 1 / 30); S.t += 1 / 30;
        const cur = D.cur;
        for (const p of [s.coworker, s.boss, s.guard, ...A.actors, ...s.crowd.list.map((c) => c.person)]) { // 不是他在講、手卻還在演
          if (!p?._talk || p._talk.over || cur?.person === p) { S.hush.delete(p); continue; }
          const k = (S.hush.get(p) ?? 0) + 1; S.hush.set(p, k); if (k === 15) S.stuck.push(p._talk.text);
        }
        if (S.snap && !--S.snap) { s.timeScale = 0; return { t: S.t, shot: true }; }
        if (cur && !cur.shot && S.t - cur.at0 > 0.5) { cur.shot = true; s.timeScale = 0; return { t: S.t, shot: true }; }
      }
      s.timeScale = 0; return { t: S.t };
    };
    S.end = () => ({ kind: S.kind, rally: S.rally, wait: S.wait === undefined ? undefined : +S.wait.toFixed(1), stages: S.stages?.join('>'), sec: +S.t.toFixed(0), done: done(), lines: S.said.length, people: S.said.filter((l) => l.person?.speak).length, acts: S.acts,
      twice: S.said.filter((l) => l.acts > 1).map((l) => l.text), none: S.said.filter((l) => l.person?.speak && !l.acts && l !== D.cur).map((l) => l.text), wrong: S.wrong, stuck: S.stuck, still: !!S.said.length && D.cur && D.cur.left < -0.1 });
  }, id);
  await page.waitForTimeout(500);
  const shots = [];
  for (let t = 0; t < sec;) {
    const r = await page.evaluate(() => S.step()); t = r.t;
    await page.waitForTimeout(8);
    if (out && r.shot && shots.length < 12) { const f = `${out}/_${title}-${String(shots.length).padStart(2, '0')}.jpg`; await page.waitForTimeout(80); await page.screenshot({ path: f, type: 'jpeg', quality: 85 }); shots.push(f); }
  }
  const r = await page.evaluate(() => S.end()), ok = r.done && r.people > 0 && !r.twice.length && !r.none.length && !r.wrong.length && !r.stuck.length && !r.still && !errors.length;
  if (!ok) bad++;
  console.log(ok ? '✓' : '✗', title, JSON.stringify(r), errors.slice(0, 2).join(' | '));
  if (shots.length) { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-i', `${out}/_${title}-%02d.jpg`, '-vf', 'scale=480:-1,tile=4x3', '-frames:v', '1', '-update', '1', `${out}/${title}.jpg`]); for (const f of shots) fs.unlinkSync(f); }
  await page.context().close();
}
// 珮珮姐把人插到最前面（peipei.js #makeNext 在他身上記 turn＝排第幾），剛好輪到他演對手戲：照樣要能開口。以前 turn 跟新進行員「轉身」的動作撞名，他一開口就出錯（chaos-test spam-stamp 種子 1）
async function cutIn() {
  const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage(), errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errs.push(e.message); });
  await page.goto(`${base}?shot=play&quality=low&absurd=none&rage=off&greet=off`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready, null, { timeout: 90000 });
  const r = await page.evaluate(async () => {
    const g = window.__game, s = g.shift, wait = (ms) => new Promise((r) => setTimeout(r, ms)), said = [], play = s.voice.play; let err = null, turn = null;
    s.voice.play = (o) => { if (/^sc_/.test(o.key ?? '')) said.push(o.key); return play.call(s.voice, o); };
    s.playScene('last_one', { place: true }).catch((e) => { err = String(e); });
    try { for (let i = 0; i < 600 && !said.length; i++) { if (s.sceneplay && turn === null) turn = s.sceneplay.c.turn = 3.5; g.advance(0.1, 0.05); if (i % 5 === 0) await wait(10); } for (let i = 0; i < 80; i++) { g.advance(0.1, 0.05); if (i % 5 === 0) await wait(10); } } catch (e) { err = e.message; }
    return { turn, said: said.length, err };
  });
  const ok = r.turn === 3.5 && r.said > 1 && !r.err && !errs.length; if (!ok) bad++;
  console.log(ok ? '✓' : '✗', '插到最前面的人演對手戲，照樣開口', JSON.stringify(r), errs.slice(0, 2).join(' | ')); await page.context().close();
}
// 正向的人演到一半被你惹到離開窗口、正在往門口走，戲這時候收掉：他要走出去，不能一直站在門口。以前收戲把他的發作拿掉，路也跟著斷了（chaos-test spam-stamp 種子 1，護理師站了 150 秒以上）
async function walkOut() {
  const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage(), errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errs.push(e.message); });
  await page.goto(`${base}?shot=play&quality=low&absurd=none&rage=off&greet=off`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.rage && window.__game.shift.react.mayhem?.world?.ready, null, { timeout: 90000 });
  const r = await page.evaluate(async () => {
    const g = window.__game, s = g.shift, R = s.react.rage, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const run = async (sec, until) => { for (let i = 0; i < sec * 10; i++) { if (until()) return true; g.advance(0.1, 0.05); if (i % 5 === 0) await wait(8); } return until(); };
    s.playScene('nurse_sleep', { place: true }).catch(() => {});
    if (!await run(40, () => s.sceneplay?.on && s.sceneplay.phase === 'line')) return { why: '戲沒有開演' };
    const play = s.sceneplay, c = play.c, last = () => play.node?.end && play.i >= play.node.lines.length - 1;
    await run(200, () => { if (play.phase === 'choose' || play.choices?.open) play.pick(0); else play.skip(); return last() || s.sceneplay !== play; }); // 一路跳到收場那一段的最後一句
    const at0 = play.at; R.off = false; R.war(c); R.take(c); const mode = c.rage?.mode; // 惹到離開窗口，馬上有人請他出去：人在路上，戲收掉
    const done = await run(60, () => s.sceneplay !== play), at = [c.pos.x, c.pos.z].map((v) => +v.toFixed(1)), was = c.state;
    const gone = await run(60, () => !s.crowd.list.includes(c));
    return { at0, mode, done, out: play.outcome, was, at, gone, state: c.state, end: [c.pos.x, c.pos.z].map((v) => +v.toFixed(1)) };
  });
  const ok = r.mode === 'exit' && r.done && r.gone && !errs.length; if (!ok) bad++;
  console.log(ok ? '✓' : '✗', '正向的人被惹到往外走、戲收掉：走得出去', JSON.stringify(r), errs.slice(0, 2).join(' | ')); await page.context().close();
}
const ids = Object.keys(SCENES).filter((k) => !only || only.includes(k));
await Promise.all([0, 1, 2].map(async (k) => { for (let i = k; i < ids.length; i += 3) await scene(ids[i]); }));
if (!only || only.includes('cutin')) await cutIn();
if (!only || only.includes('walkout')) await walkOut();
await browser.close();
process.exit(bad ? 1 : 0);
