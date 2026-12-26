// 對手戲的檢查。先用 scene-logic.mjs 把每一段的每一條路快轉走過（1 秒），再開真的遊戲畫面：
//   SHOW 那 8 段照真的長度從頭演到尾；中途丟東西、拿槍、走開、插嘴、被打死、警察帶走、打烊、抓帳、重新開始。
// 每次演完，視野、音量、操作、誰能講話都要跟開始前一樣。
// node tools/scene-test.mjs [baseUrl]    ONLY=break 或 ONLY=show 只跑一組；ONLY=mule_1,x_pitch 在真的畫面裡把那幾段的每個選項都走過（一句只算 0.4 秒）
//   NEW=1 ONLY=new：網址加 ?new=1，把節目表裡還沒錄音、預設不排的新對手戲全部走過（沒有音檔不算錯，其他標準一樣）
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright-core';
const SHOW = ['pay_4', 'mule_3', 'foreigner', 'last_one', 'peipei_lunch', 'x_pitch', 'lin_4', 'mama_boy'];
const DEMO = ['demo_ticket', 'know_who_i_am', 'last_one', 'mama_boy', 'mule_1']; // 中斷那組輪流用這幾段
const base = process.argv[2] ?? 'http://127.0.0.1:5391/', NEW = !!process.env.NEW, LATER = JSON.parse(readFileSync('src/data/scene-plan.json')).filter((d) => d.new).map((d) => d.id), only = process.env.ONLY?.split(',').flatMap((x) => (x === 'new' ? LATER : [x])), t0 = Date.now();
const defs = Object.fromEntries(readdirSync('src/data/scenes').filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(`src/data/scenes/${f}`))]));
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const checks = [], errors = [];

// 從頭走到每一條邊：回傳一組「每次選第幾個（0＝不講話）」，合起來走過全部的選項和沉默
function routes(d, start = d.start) {
  const go = (n) => [...(n.choices ?? []).map((c, i) => [i + 1, c.to]), ...(n.choices ? [[0, n.silence]] : n.to ? [[null, n.to]] : [])];
  const to = { [start]: [] }, q = [start];
  while (q.length) { const k = q.shift(); for (const [p, t] of go(d.nodes[k])) if (!to[t]) { to[t] = p === null ? to[k] : [...to[k], p]; q.push(t); } }
  const tail = (k) => { const n = d.nodes[k]; if (n.end) return []; const [p, t] = go(n)[0]; return p === null ? tail(t) : [p, ...tail(t)]; };
  const all = Object.keys(to).flatMap((k) => go(d.nodes[k]).filter(([p]) => p !== null).map(([p, t]) => [...to[k], p, ...tail(t)]));
  return all.filter((r, i) => !all.some((o, j) => j !== i && o.length >= r.length && r.every((x, z) => x === o[z]) && (o.length > r.length || j < i)));
}

async function open() {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|404/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 77; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(base + '?shot=play&absurd=none&quality=low' + (NEW ? '&new=1' : ''), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready, null, { timeout: 60000, polling: 200 });
  await page.evaluate(() => {
    const g = window.__game, T = window.__t = { get s() { return g.shift; },
      tick: () => new Promise((r) => setTimeout(r, 0)),
      snap() { const s = T.s, c = g.camera, P = g.player; return { fov: +c.fov.toFixed(2), over: c.userData.fovOverride ?? null, mix: (s.audio.sceneMix ?? [1, 1]).join(), cls: document.body.className.replace(/ ?\b(raging|greeting|can-call)\b/g, ''), /* war_ 收場會接著開打 */ say: !!document.getElementById('sceneSay'), hold: !!s.director.hold, on: P.enabled, eye: +c.position.distanceTo({ x: P.pos.x, y: 1.62, z: P.pos.z }).toFixed(2) < 0.06, scene: s.sceneplay === null || s.sceneplay === undefined, block: !!s.sceneplay?.blocks('quick:call') }; },
      // 演一段。picks：每次選第幾個；act：{ when(P, s), run(P, s) } 演到一半做一件事
      async play(id, picks, { fast = true, act = null, sec = 200, flag = null, starts = [] } = {}) {
        const s = T.s; if (starts.length) { for (const f of starts) s.scenes.flags.delete(f); if (flag) s.scenes.flags.add(flag); } let out = null, k = 0, seen = null, lines = [], last = null, over = 0, dur = 0;
        for (const c of [...s.crowd.list]) if (/leaving|visitor/.test(c.state)) s.crowd.remove(c);
        g.player.pos.set(0, 0, 1.05); g.player.keys = {}; g.advance(1); s.minutes = Math.min(s.minutes, 14 * 60 + 20); s.nextArrival = 99;
        const was = T.snap(), play = s.voice.play, tts = []; s.voice.play = function (o) { if (o.key?.startsWith('sc_') && !this.manifest[o.key] && /[\u4e00-\u9fffA-Za-z0-9]/.test(o.text.replace(/（[^）]*）/g, ''))) tts.push(o.key); const sec = play.call(this, o); return fast ? 0.4 : sec; };
        const go = () => s.playScene(id, { place: true }).then((r) => { if (r === 'busy') { g.advance(2); setTimeout(go, 20); } else out = r; }); go();
        for (let i = 0; i < 400 && !s.sceneplay; i++) await new Promise((r) => setTimeout(r, 10));
        const P = s.sceneplay; if (!P) return { out: '沒載到' };
        for (let t = 0; t < sec && out === null; t += 1 / 15) {
          g.advance(1 / 15, 1 / 15);
          if (P.on) dur += 1 / 15;
          if (P.line && P.line !== last && P.line.state === 'said') { last = P.line; lines.push(`${P.line.name}：${P.line.text}`); }
          if (P.on && g.camera.position.distanceTo(P.p.getHeadPosition()) < 0.5) { over++; (window.__near ??= []).push([P.at, P.line?.text, P.p.action, P.rig?.name, +P.rig?.lean.toFixed(2)]); } // 鏡頭鑽進臉裡
          if (act && !act.did && act.when(P, s)) { act.did = true; act.run(P, s, g); }
          if (P.phase === 'choose' && seen !== P.path.length) { const w = picks[k] ?? 1; if (w === 0) { seen = P.path.length; k++; } else if (P.think > 0.2) { P.pick(w - 1); k++; } }
          if (Math.round(t * 15) % 30 === 0) await T.tick();
        }
        s.voice.play = play; await T.tick();
        for (let i = 0; i < 12; i++) g.advance(1 / 15, 1 / 15);
        if (T.s === s) act?.after?.(s); // 測試自己拿在手上的東西先收好，再比對有沒有還原
        const now = T.s === s ? T.snap() : null, diff = now ? Object.keys(was).filter((x) => was[x] !== now[x]).map((x) => `${x} ${was[x]}→${now[x]}`) : [];
        return { out, tts, path: P.path, lines, cuts: P.cuts ?? 0, over, dur: +dur.toFixed(1), diff, state: P.c.state ?? '', svc: T.s.svc?.customer === P.c, hit: Object.hasOwn(P.p, 'hit'), flags: [...(s.scenes?.flags ?? [])] };
      },
    };
  });
  return page;
}
const check = (name, ok, detail = '') => checks.push([name, !!ok, typeof detail === 'string' ? detail : JSON.stringify(detail)]);
const noVoice = new Set(); // 演到但沒有音檔的句子
const clean = (r) => (r.tts?.forEach((k) => noVoice.add(k)), !r.diff.length) && !r.hit && r.over === 0;

const jobs = [];
for (const [id, d] of Object.entries(defs)) {
  if (!only?.includes(id)) continue;
  const R = [[null, d.start], ...(d.starts ?? [])].flatMap(([f, k]) => routes(d, k).map((r) => Object.assign(r, { flag: f }))), n = R.length > 14 ? 2 : 1; // 長的分兩頁跑
  for (let j = 0; j < n; j++) jobs.push(async () => {
    const page = await open(), mine = R.filter((_, i) => i % n === j), ends = new Set(), nodes = new Set(), bad = [];
    for (const r of mine) {
      const x = await page.evaluate(([id, r, o]) => window.__t.play(id, r, o), [id, [...r], { flag: r.flag, starts: (d.starts ?? []).map(([f]) => f) }]);
      const last = x.path?.filter((p) => d.nodes[p]).pop(), want = d.nodes[last]?.end?.outcome;
      x.path?.forEach((p) => nodes.add(p)); ends.add(last);
      const stay = !d.with && !d.cast.npc?.staff && /^stay|^served/.test(want ?? '') ? x.svc : !x.svc; // 對手是同事或新進行員：窗口本來就沒有客人
      if (x.out !== want || !clean(x) || !stay || x.lines.length < 3) bad.push({ r: r.join(), out: x.out, want, diff: x.diff, over: x.over, svc: x.svc, state: x.state, n: x.lines?.length });
    }
    await page.context().close();
    return { id, ends, nodes, bad, n: mine.length };
  });
}
if (!only || only.includes('show')) for (const id of SHOW) jobs.push(async () => {
  const page = await open(), x = await page.evaluate((id) => window.__t.play(id, id === 'mama_boy' ? [1, 0, 2] : [1, 1, 1, 1, 1], { fast: false }), id);
  const last = x.path?.filter((p) => defs[id].nodes[p]).pop();
  check(`${id} 照真的長度演完一遍`, x.out && x.out === defs[id].nodes[last]?.end?.outcome && clean(x), `${x.dur} 秒、${x.lines.length} 句、${x.out}${x.diff.length ? ' ' + x.diff : ''}${x.over ? ` 鏡頭進臉 ${x.over} 格 ${JSON.stringify(await page.evaluate(() => window.__near?.[0]))}` : ''}`); await page.context().close();
});
if (!only || only.includes('break')) {
  const BREAK = {
    '中途丟東西打中他': ['hit', `{ when: (P) => P.phase === 'choose', run: (P, s) => s.debugThrow('stamp', P.c) }`],
    '他講到一半丟他': ['hit', `{ when: (P) => P.line && P.path.length > 1 && P.lineT > 0.1, run: (P, s) => s.debugThrow('ticket', P.c) }`],
    '把章蓋在他額頭': ['hit', `{ when: (P) => P.phase === 'choose', run: (P, s) => s.debugHit('face', P.c) || P.p.hit({ x: 0, y: 0, z: -1 }, 0.5) }`],
    '空手拔出武器': ['hit', `{ when: (P) => P.phase === 'choose', run: (P, s) => { s.react.mayhem.weapons.cur = 'pistol'; }, after: (s) => { s.react.mayhem.weapons.cur = null; } }`],
    '空手按 R：不會拔槍，戲照演': ['繼續', `{ when: (P) => P.phase === 'choose', run: (P, s) => { const W = s.react.mayhem.weapons; W.unlocked = true; W.reload(); W.unlocked = false; } }`],
    '本來就拿著槍：換彈、換一把、收起來都不算動手，戲照演': ['繼續', `{ when: (P) => P.phase === 'choose', run: (P, s) => { const W = s.react.mayhem.weapons; P.gun = true; W.debug('equip', 'pistol'); W.debug('ready'); W.ammo.pistol = 3; W.reload(); W.next(1); W.stow(); W.unlocked = false; } }`],
    '走開': ['leave', `{ when: (P) => P.phase === 'choose', run: (P, s, g) => { g.player.keys.d = true; } }`],
    '被打死': ['dead', `{ when: (P) => P.phase === 'choose', run: (P, s) => { const at = P.p.getHeadPosition(); for (let i = 0; i < 12 && !P.c.dead; i++) s.react.mayhem.weapons.after.hit({ person: P.p, kind: 'customer', customer: P.c }, { weapon: 'pistol', zone: 'head', dir: at.clone().set(0, 0, -1), at, dmg: 9, power: 1.2 }); } }`],
    '警察把你帶走': ['police', `{ when: (P) => P.phase === 'choose', run: (P, s) => { s.police.holding = true; } }`],
    '打烊（鐵門拉下，他還在窗口）': [null, `{ when: (P) => P.phase === 'choose', run: (P, s) => { s.minutes = 15 * 60 + 30; } }`],
    '直接進抓帳': ['closed', `{ when: (P) => P.phase === 'choose', run: (P, s) => s.debugAudit() }`],
    '重新開始一班': ['gone', `{ when: (P) => P.phase === 'choose', run: (P, s, g) => g.startShift() }`],
  };
  const ids = DEMO;
  Object.entries(BREAK).forEach(([name, [want, act]], i) => jobs.push(async () => {
    const id = ids[i % ids.length], page = await open();
    const x = await page.evaluate(([id, act]) => window.__t.play(id, [1, 1, 1, 1], { act: (0, eval)(`(${act})`) }), [id, act]);
    const d = defs[id], broke = ['hit', 'leave'].map((k) => d[k]?.end?.outcome ?? k), out = want === '繼續' ? (broke.includes(x.out) ? '照常演完' : x.out) : want === 'hit' || want === 'leave' ? d[want].end?.outcome ?? want : want;
    const next = /走開|丟|蓋|死/.test(name) ? await page.evaluate(async () => { const g = window.__game, s = g.shift; g.player.keys = {}; g.player.pos.set(0, 0, 1.05); for (let i = 0; i < 40 && s.svc; i++) { if (i === 12) s.react.k.endService({}); g.advance(1); await window.__t.tick(); } g.player.onAction('quick:call'); g.advance(0.2); return !!s.svc; }) : true;
    check(`${name}（${id}）`, (out ? x.out === out : !!x.out) && clean(x) && next, `${x.out}${x.diff.length ? '；沒還原：' + x.diff : ''}${next ? '' : '；叫不到下一位'}`);
    await page.context().close();
  }));
  // 新進行員（yu_3）：不在客人名單裡，被打、你走開、重來、演完都要自己收乾淨
  const NEW = {
    '丟新進行員': ['stay_hit', `{ when: (P) => P.phase === 'choose', run: (P, s) => s.debugThrow('stamp', P.c) }`],
    '拿槍打新進行員': ['stay_hit', `{ when: (P) => P.phase === 'choose', run: (P, s) => { const d = P.p.getHeadPosition().set(-1, 0, 0); s.react.mayhem.weapons.after.hit({ person: P.p, kind: 'trainee' }, { weapon: 'pistol', zone: 'head', dir: d }); P.p.hit(d, 1); } }`],
    '新進行員講到一半走開': ['wait_ignored', `{ when: (P) => P.phase === 'choose', run: (P, s, g) => { g.player.keys.d = true; } }`],
    '新進行員在場時重新開始一班': ['gone', `{ when: (P) => P.phase === 'choose', run: (P, s, g) => g.startShift() }`],
    '新進行員演完離場': ['back_golf', 'null'],
  };
  for (const [name, [want, act]] of Object.entries(NEW)) jobs.push(async () => {
    const page = await open(), x = await page.evaluate(([act]) => window.__t.play('yu_3', [1, 1, 1], { act: (0, eval)(`(${act})`) }), [act]);
    const left = await page.evaluate(async () => { const g = window.__game, s = g.shift; g.player.keys = {}; let n = 0; for (; n < 40 && s.trainee; n++) { g.advance(1); await window.__t.tick(); } s.refreshTargets(); return { gone: !s.trainee && !s.projectiles.targets.some((t) => t.kind === 'trainee'), sec: n }; });
    check(name, x.out === want && clean(x) && left.gone, `${x.out}、${left.sec} 秒後離場${x.diff.length ? '；沒還原：' + x.diff : ''}`);
    await page.context().close();
  });
  jobs.push(async () => { // 插嘴、鍵盤、手機按鈕
    const page = await open();
    const x = await page.evaluate(() => window.__t.play('demo_ticket', [1, 1], { act: { when: (P) => P.choices?.open && P.phase === 'line', run: (P) => P.pick(0) } }));
    check('他還在講就能選：他的話斷掉、換你講', x.cuts === 1 && x.out === 'stay_happy' && clean(x), { cuts: x.cuts, out: x.out, diff: x.diff });
    const e = await page.evaluate(async () => { // 字跟底色的對比
      
      const lum = (c) => { const [r, h, b] = c.match(/[\d.]+/g).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * h + 0.0722 * b; };
      const d = document.createElement('div'); d.innerHTML = '<div class="bb whisper v-whisper"><div class="bb-in"><span>x</span><small class="gloss">x</small></div></div><div class="bb neutral v-low phone"><div class="bb-in"><span>x</span><small class="gloss">x</small></div></div>'; document.getElementById('bubbles').append(d);
      const cs = [...d.querySelectorAll('span,.gloss')].map((n) => { const a = lum(getComputedStyle(n).color), b = lum(getComputedStyle(n.closest('.bb-in')).backgroundColor); return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(1); }); d.remove(); return cs; });
    check('悄悄話、電話、國語小字：對比 ≥4.5', e.every((c) => c >= 4.5), e);
    const b = await page.evaluate(async () => { const g = window.__game, s = g.shift; g.player.pos.set(0, 0, 1.05); s.playScene('demo_ticket'); while (!s.sceneplay) await new Promise((r) => setTimeout(r, 10)); const P = s.sceneplay; for (let i = 0; i < 400 && P.phase !== 'choose'; i++) g.advance(1 / 15, 1 / 15);
      const face = P.p.getHeadPosition().project(g.camera), fy = (0.5 - face.y * 0.5) * innerHeight, fh = innerHeight * P.rig.size / 2; await new Promise((r) => setTimeout(r, 500));
      return { list: [...document.querySelectorAll('#sceneSay .say')].map((e) => { const r = e.getBoundingClientRect(); return { h: Math.round(r.height), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }; }), chin: Math.round(fy + fh), served: s.svc?.customer === P.c }; });
    check('手機按鈕：高度 ≥48、在畫面下半、不蓋到臉', b.list.length === 3 && b.list.every((r) => r.h >= 48 && r.top > b.chin && r.right <= 390 && r.bottom < 800), b);
    await page.evaluate(() => { document.querySelectorAll('#sceneSay .say')[0].style.animation = 'none'; });
    await page.touchscreen.tap(b.list[1].right - 40, b.list[1].top + 25);
    const k = await page.evaluate(() => { const P = window.__game.shift.sceneplay, a = P.path.at(-1); return { a, phase: P.phase }; });
    check('手指點第二顆：講的是第二句', k.a === 'a#2' && k.phase === 'you', k);
    await page.evaluate(() => { const g = window.__game, P = g.shift.sceneplay; for (let i = 0; i < 900 && P.phase !== 'choose'; i++) g.advance(1 / 15, 1 / 15); });
    await page.keyboard.press('1');
    const q = await page.evaluate(() => { const s = window.__game.shift, P = s.sceneplay; return { a: P.path.at(-1), svc: s.svc?.customer === P.c }; });
    check('鍵盤 1：選第一句，不會叫號', q.a === 'b2#1' && q.svc, q);
    await page.context().close();
  });
}
if (!only) { const l = spawnSync('node', ['tools/scene-logic.mjs'], { encoding: 'utf8' }); check('快轉：' + l.stdout.trim().split('\n').pop(), l.status === 0, l.status ? l.stdout.slice(0, 600) + l.stderr.slice(0, 300) : ''); }
const got = []; let at = 0;
await Promise.all(Array.from({ length: +(process.env.JOBS ?? 4) }, async () => { while (at < jobs.length) { const j = jobs[at++]; try { const r = await j(); if (r) got.push(r); } catch (e) { errors.push(e.message.slice(0, 300)); } } }));
await browser.close();
for (const [id, d] of Object.entries(defs)) {
  const g = got.filter((x) => x.id === id); if (!g.length) continue;
  const ends = Object.keys(d.nodes).filter((k) => d.nodes[k].end), hit = new Set(g.flatMap((x) => [...x.ends])), nodes = new Set(g.flatMap((x) => [...x.nodes])), miss = Object.keys(d.nodes).filter((k) => !nodes.has(k)), bad = g.flatMap((x) => x.bad);
  check(`${id}：${g.reduce((n, x) => n + x.n, 0)} 條路走過每個選項和沉默，${ends.length} 種收場都演到`, !miss.length && ends.every((e) => hit.has(e)) && !bad.length, bad.length || miss.length ? { miss, bad: bad.slice(0, 3) } : '');
}
const mute = [...noVoice].filter((k) => !k.startsWith('sc_demo_') && !(NEW && LATER.some((id) => k.startsWith(`sc_${id}_`)))); // ?new=1 才會演的那幾段本來就還沒錄
check('演到的句子都有音檔，0 句代唸', !mute.length, mute.slice(0, 8).join(' '));
if (process.env.ONLY === 'new') check(`?new=1 才會演的 ${LATER.length} 段都演過`, LATER.length > 0 && LATER.every((id) => got.some((x) => x.id === id)), LATER.filter((id) => !got.some((x) => x.id === id)).join(' '));
check('沒有 JS 錯誤', !errors.length, errors.slice(0, 3).join('｜'));
const fail = checks.filter((c) => !c[1]).length;
for (const [n, ok, d] of checks) console.log(`${ok ? '✓' : '✗'} ${n}${d ? '　' + d : ''}`);
console.log(`${checks.length - fail}/${checks.length} 通過，${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
process.exit(fail ? 1 : 0);
