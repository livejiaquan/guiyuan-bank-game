// 「你手上拿著武器，每個人都有反應」的檢查（src/game/notice.js）：每種武器 × 每種人，加上員警喝令、收起來恢復、業務停住。
// 遊戲時間自己推，不看畫面；四頁同時跑，約一分鐘。
// node tools/notice-test.mjs [url]　ONLY=lines,whip,knife,pistol,shotgun,flow　SHOTS=資料夾 另外截圖（SHOTS 時只截圖）
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { SEE } from '../src/game/notice-lines.js';
import { textKey } from '../src/audio/voice-id.js';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', SHOTS = process.env.SHOTS;
const only = (process.env.ONLY ?? 'lines,whip,knife,pistol,shotgun,flow').split(',');
let ok = 0, bad = 0;
const check = (name, pass, info = '') => { pass ? ok++ : bad++; console.log(`${pass ? '✓' : '✗'} ${name}${info !== '' ? '　' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };

// 台詞表：每一句都要有錄音（cust 男女都要有才不會有人啞掉；只有一邊有的列出來）
if (only.includes('lines') && !SHOTS) {
  const man = JSON.parse(readFileSync(new URL('../public/voices/manifest.json', import.meta.url))), has = (v, t) => !!man[t[0] === '@' ? `${t.slice(1)}_${v}` : textKey(v, t)], none = [], thin = [];
  for (const [k, [v, ...L]] of Object.entries(SEE)) {
    const V = v === 'cust' ? ['m', 'f'] : v === 'mad' ? ['m_mad', 'f_mad'] : v === 'soft' ? ['m', 'f', 'grandma'] : [v];
    for (const t of L) if (!V.some((x) => has(x, t))) none.push(`${k}：${t}`);
    for (const x of V) { const n = L.filter((t) => has(x, t)).length; if (!n) thin.push(`${k}/${x}`); }
  }
  check('台詞表每一句都有錄音', !none.length, none); check('每種聲音每一組至少有一句', !thin.length, thin);
}

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(q = '', view = { width: 200, height: 120 }) {
  const page = await browser.newPage({ viewport: view }); page.errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) page.errs.push(e.stack.slice(0, 400)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) page.errs.push(m.text().slice(0, 400)); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 7; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${url}?shot=play&absurd=none&greet=off${SHOTS ? '' : '&quality=low'}${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.notice && window.__game.shift.react.rage && window.__game.shift.pace, null, { timeout: 90000, polling: 200 });
  await page.evaluate((shots) => {
    const g = window.__game; if (!shots) g.renderer.render = () => {};
    const T = window.T = {
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      async fresh() {
        g.startShift(); for (let i = 0; i < 200 && !(g.shift.react.notice && g.shift.react.rage && g.shift.pace && g.shift.react.mayhem.world?.ready); i++) await T.sleep(20);
        const s = g.shift; s.introT = 0; s.errandCd = 1e9; s.bossTimer = 1e9; s.police.patrols = []; s.peipei.agenda = []; g.player.guide = () => {}; g.player.keys = {};
        T.said = []; const say = s.voice.say.bind(s.voice); s.voice.say = (o) => { T.said.push([o.name, o.text ?? o.group]); return say(o); };
        T.N = s.react.notice; T.W = s.react.mayhem.weapons; await T.go(1); return s;
      },
      async go(sec, each) { let t = 0; while (t < sec) { each?.(t); g.advance(0.1, 1 / 20); t += 0.1; if (Math.round(t * 10) % 10 === 0) await T.sleep(6); } },
      at(x, z) { g.player.pos.set(x, g.player.pos.y, z); },
      aim(p, off = 0) { const P = g.player, h = p.group.position, y = h.y + 1.15, dx = h.x - P.pos.x, dz = h.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz) + off; P.pitch = Math.atan2(y - g.camera.position.y, Math.hypot(dx, dz)); },
      hold(k) { T.W.debug('equip', k); },
      // 站好、拿出來、對著 sec 秒；收起來 after 秒。回傳過程
      async point(p, k, sec, after, off = 0) {
        T.aim(p, off); T.hold(k); T.said.length = 0; const acts = new Set(), z0 = p.group.position.clone(); let look = 0, n = 0;
        await T.go(sec, () => { T.aim(p, off); acts.add(p.action); });
        const did = T.N.people.get(p)?.did ?? null, lvl = T.N.people.get(p)?.lvl ?? 0, said = T.said.map((x) => x.join('：')), y = p.group.position.y, moved = +p.group.position.distanceTo(z0).toFixed(2);
        T.hold(null); await T.go(after, () => { n++; });
        return { did, lvl, acts: [...acts].join(' '), said, y: +y.toFixed(2), moved, back: p.action, y2: +p.group.position.y.toFixed(2), left: T.N.people.has(p) };
      },
    };
  }, !!SHOTS);
  return page;
}

// 一種武器對所有的人
async function matrix(k) {
  const page = await open(), run = (f, a) => page.evaluate(f, a), gun = k === 'pistol' || k === 'shotgun', row = {};
  const say = (name, pass, r) => { row[name] = pass ? 'ok' : 'x'; check(`${k} × ${name}`, pass, r); };
  let r = await run(async (k) => { const s = await T.fresh(); s.debugArch('office'); const c = s.svc.customer; T.N.people.clear(); await T.go(0.5); T.N.clear(); const st0 = s.react.custTraits(c).temper; const p = s.svc.patience; const x = await T.point(c.person, k, 2.5, 6); return { ...x, st0, dp: +(p - s.svc.patience).toFixed(2), bold: T.N.stats.bold }; }, k);
  say('窗口的客人', r.lvl === 2 && (r.did === 'hands_up' ? /hands_up/.test(r.acts) : r.did === 'bold') && r.said.length > 0 && !/hands_up|cower|beg/.test(r.back), r);
  r = await run(async (k) => { const s = await T.fresh(); s.debugArch('uncle'); const c = s.svc.customer; s.react.rage.add(c, 1); T.N.clear(); const x = await T.point(c.person, k, 2.5, 5); return x; }, k);
  say('奧客', r.did === 'bold' && !/hands_up|cower/.test(r.acts) && r.said.length > 0, r);
  r = await run(async (k) => { const s = await T.fresh(); const c = s.debugArch('grandma'); T.N.clear(); const x = await T.point(c.person, k, 3, 3); return { ...x, n: c.hits }; }, k);
  say('阿嬤', r.did === 'soft' && !/hands_up|cower|beg|stunned|faint/.test(r.acts) && !r.left, r);
  r = await run(async (k) => {
    const s = await T.fresh(); for (let i = 0; i < 60 && s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length).length < 5; i++) await T.go(1);
    T.N.clear(); T.N.stats = {}; const L = s.crowd.list.filter((c) => c.state === 'waiting'); T.at(0, -3.6); const near = L.slice().sort((a, b) => a.pos.distanceTo(window.__game.player.pos) - b.pos.distanceTo(window.__game.player.pos))[0];
    T.at(near.pos.x, near.pos.z + 3.2); T.hold(k); T.said.length = 0; window.__game.player.pitch = 0.5; await T.go(5, () => { window.__game.player.yaw = 0; });
    const did = L.map((c) => T.N.people.get(c.person)?.did ?? '-'), acts = L.map((c) => c.person.action); T.hold(null); await T.go(26);
    return { n: L.length, did, acts, said: T.said.map((x) => x.join('：')).slice(0, 5), stuck: L.filter((c) => s.crowd.list.includes(c) && c.state === 'waiting' && /hands_up|cower|film|stunned|beg/.test(c.person.action)).length, left: T.N.people.size };
  }, k);
  say('大廳其他人（沒對著）', r.did.filter((x) => x !== '-').length >= (gun ? Math.min(3, r.n - 1) : 1) && !r.stuck, r);
  r = await run(async (k) => { const s = await T.fresh(); T.at(-1.6, 1.4); const x = await T.point(s.coworker, k, 2.5, 7); return x; }, k);
  say('珮珮姐，對著她', r.did === 'hands_up' && r.said.some((x) => /珮珮/.test(x)) && !/hands_up/.test(r.back), r);
  r = await run(async (k) => { const s = await T.fresh(); s.peipei.timer = 99; T.at(-0.6, 1.4); const x = await T.point(s.coworker, k, 4, 9, 0.9); return x; }, k);
  say('珮珮姐，沒對著她', gun ? r.did === 'slide' && r.moved > 0.4 && !r.left : r.lvl >= 1 || r.did === 'slide', r);
  r = await run(async (k) => { const s = await T.fresh(); T.at(-4.2, 3); const x = await T.point(s.boss, k, 3.4, 4); return x; }, k);
  say('襄理，在辦公室', r.did === 'duck' && r.y < -0.7 && r.y2 === 0, r);
  r = await run(async (k) => { const s = await T.fresh(); s.bossTimer = 0; for (let i = 0; i < 40 && s.bossState !== 'patrol_wait'; i++) { s.bossTimer = Math.min(s.bossTimer, 0); await T.go(0.5); } const st = s.bossState; T.N.clear(); const x = await T.point(s.boss, k, 1.5, 5); return { ...x, st, state: s.bossState }; }, k);
  say('襄理，出來巡櫃', r.st === 'patrol_wait' && r.did === 'retreat' && /returning|office/.test(r.state), r);
  r = await run(async (k) => { const s = await T.fresh(); T.at(1.5, -8.8); const x = await T.point(s.guard, k, 2.5, 6); return x; }, k);
  say('阿龍，對著他', r.did === 'hands_up' && r.said.some((x) => /阿龍/.test(x)) && !r.left, r);
  if (gun) { r = await run(async (k) => { const s = await T.fresh(); T.at(1.5, -6); const x = await T.point(s.guard, k, 3, 6, 0.8); return x; }, k); say('阿龍，沒對著他', r.did === 'wall' && !r.left, r); }
  const cop = async (keep) => run(async ([k, keep]) => {
    const s = await T.fresh(), pol = s.police; T.at(0, 1.05); pol.inspect({ why: 'test' }, { force: true }); for (let i = 0; i < 60 && !(pol.present && pol.officers[0]?.group.position.z > -8); i++) await T.go(0.5);
    const p = pol.officers[0]; if (!p) return { none: true, job: pol.job?.type }; T.said.length = 0; T.hold(k); const log = []; let chase = 0, tc = 0;
    await T.go(keep ? 9 : 1.6, (t) => { T.aim(p); if (pol.chasing && !chase) { chase = 1; tc = t; } log.push(p.action); });
    const st = pol.standoff; if (!keep) { T.hold(null); await T.go(4); }
    return { st, chase, tc: +tc.toFixed(1), said: T.said.map((x) => x.join('：')), acts: [...new Set(log)].join(' '), after: pol.standoff, on: pol.chasing };
  }, [k, keep]);
  r = await cop(true); say('員警，不放下', r.chase === 1 && r.said.length >= 2 && !r.said.some((x) => /搶匪/.test(x)), r);
  r = await cop(false); say('員警，喝令後放下', r.st && !r.after && !r.on && r.said.length >= 2, r);
  check(`${k}：沒有錯誤`, !page.errs.length, page.errs.slice(0, 3)); await page.close();
  return row;
}

async function flow() {
  const page = await open(), run = (f) => page.evaluate(f);
  let r = await run(async () => { const s = await T.fresh(); const c = s.debugArch('office'); T.N.clear(); s.svc.patience = 50; T.aim(c.person); T.hold('pistol'); await T.go(1, () => T.aim(c.person)); const a = s.svc.patience, i = s.svc.stepIndex, f1 = T.N.frozen; await T.go(4, () => T.aim(c.person)); const b = s.svc.patience; T.hold(null); await T.go(1); const f2 = T.N.frozen; await T.go(5); const f3 = T.N.frozen; const d = s.svc?.patience; await T.go(3); return { f1, f2, f3, a, b, same: i === s.svc?.stepIndex, d, e: s.svc?.patience }; });
  check('指著他：業務和耐心停住；收起來幾秒後才恢復', r.f1 && r.f2 && !r.f3 && Math.abs(r.a - r.b) < 0.01 && r.e < r.d, r);
  r = await run(async () => { const s = await T.fresh(); const c = s.debugArch('office'); T.N.clear(); T.aim(c.person); T.hold('pistol'); await T.go(2, () => T.aim(c.person)); T.hold(null); let n = 0, last = null; const la = c.person.lookAt.bind(c.person); c.person.lookAt = (t) => { const v = !!t; if (last !== null && v !== last) n++; last = v; return la(t); }; await T.go(14); return { n, left: T.N.people.has(c.person) }; });
  check('收起來之後會偷瞄你', r.n >= 4, r);
  r = await run(async () => { const s = await T.fresh(); T.at(0, 1.05); await T.go(1); T.N.shot(); await T.go(2); const a = s.guard.action; await T.go(4); const b = s.guard.action; await T.go(8); return { a, b, c: s.guard.action, said: T.said.filter((x) => /阿龍/.test(x[0])) }; });
  check('開槍：阿龍喊大家蹲下、自己蹲、用對講機報案', r.a === 'cower' && r.b === 'phone' && r.c === 'arms_crossed' && r.said.length === 2, r);
  r = await run(async () => { const s = await T.fresh(); const N = T.N; for (let i = 0; i < 20; i++) await T.go(1); T.hold('shotgun'); T.at(0, -4); await T.go(2); const t0 = performance.now(); for (let i = 0; i < 6000; i++) N.tick(1 / 60); const on = (performance.now() - t0) / 6000; T.hold(null); await T.go(40); const t1 = performance.now(); for (let i = 0; i < 6000; i++) N.tick(1 / 60); return { on: +on.toFixed(4), off: +((performance.now() - t1) / 6000).toFixed(4), n: s.crowd.list.length }; });
  check('每格成本：拿著 <0.15 毫秒、沒拿 <0.02 毫秒', r.on < 0.15 && r.off < 0.02, r);
  check('流程：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
}

if (SHOTS) await (await import('./notice-shots.mjs')).default({ open, dir: SHOTS, mkdirSync });
else {
  const W = ['whip', 'knife', 'pistol', 'shotgun'].filter((k) => only.includes(k));
  const rows = await Promise.all([...W.map((k) => matrix(k)), ...(only.includes('flow') ? [flow()] : [])]);
  if (W.length) { const names = [...new Set(rows.filter(Boolean).flatMap((x) => Object.keys(x)))]; console.log('\n| 對誰 | ' + W.join(' | ') + ' |\n|---|' + W.map(() => '---|').join('')); for (const n of names) console.log(`| ${n} | ${W.map((_, i) => rows[i][n] ?? '－').join(' | ')} |`); }
}
await browser.close();
console.log(`\n${bad ? 'FAIL' : 'PASS'}　${ok} 過、${bad} 沒過`); process.exit(bad ? 1 : 0);
