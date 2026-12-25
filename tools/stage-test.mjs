// 對手戲的動作、道具（src/scene-play/stagecraft.js）和小動作（src/game/habits.js）檢查。遊戲時間自己推、不畫畫面；分四頁同時跑，約一分鐘。
// node tools/stage-test.mjs [url]　ONLY=fx,prop,pick,habit 只跑哪幾組。vite dev 和打包版都可以（拿的是遊戲自己載入的那一份對手戲引擎）
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', only = (process.env.ONLY ?? 'fx,prop,pick,habit').split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let ok = 0, bad = 0;
const check = (name, pass, info = '') => { pass ? ok++ : bad++; console.log(`${pass ? '✓' : '✗'} ${name}${info !== '' ? '　' + JSON.stringify(info) : ''}`); };
async function open(q = '') {
  const page = await browser.newPage({ viewport: { width: 200, height: 360 } }); page.errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) page.errs.push(e.stack.slice(0, 300)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) page.errs.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 77; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${url}?shot=play&quality=low&absurd=none&greet=off${q}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.rage && window.__game.shift.pace, null, { timeout: 90000, polling: 200 });
  await page.evaluate(async () => {
    const g = window.__game; g.shift.playScene('demo_ticket').catch(() => {}); await new Promise((r) => setTimeout(r, 1200)); // vite 會在網址後面加時間，要拿遊戲自己載入的那一份
    const mod = await import(performance.getEntriesByType('resource').map((x) => x.name).find((x) => /scene-play\/index\.js|\/scene-play-[\w-]+\.js/.test(x))); g.renderer.render = () => {}; let n = 0;
    window.T = {
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      async fresh() { g.startShift(); for (let i = 0; i < 300 && !(g.shift.react.rage && g.shift.pace && g.shift.react.mayhem.world?.ready); i++) await T.sleep(20); await T.go(1); return g.shift; },
      async go(sec, each) { let t = 0; while (t < sec) { g.advance(0.1, 1 / 20); t += 0.1; if (each?.(t)) break; if (Math.round(t * 10) % 10 === 0) await T.sleep(5); } return t; },
      // 從某一段開始演到完，每次都不講話
      async scene(id, node, each) {
        const s = await T.fresh(), def = await mod.loadScene(id), key = `${id}__${++n}`; mod.addScene({ ...def, id: key, start: node }); let out = null;
        for (let i = 0; i < 40 && !s.sceneplay; i++) { s.playScene(key, { place: true }).then((o) => { if (o !== 'busy') out = o; }); await T.sleep(60); await T.go(0.5); }
        const sec = await T.go(300, (t) => { each?.(s, s.sceneplay); return !!out; }); await T.sleep(20); return { s, out, sec: Math.round(sec) };
      },
    };
  });
  return page;
}

const jobs = [];
if (only.includes('fx')) { // 每一種 fx、道具都真的演過一次：不出錯、演完東西收乾淨
  const seen = new Set(), list = [], dir = new URL('../src/data/scenes/', import.meta.url);
  for (const f of fs.readdirSync(dir)) { const d = JSON.parse(fs.readFileSync(new URL(f, dir))); for (const n in d.nodes) { const fx = (d.nodes[n].lines ?? []).flatMap((l) => [l.fx ?? []].flat().concat(l.prop ? 'p:' + l.prop : [])); if (fx.some((x) => !seen.has(x))) { fx.forEach((x) => seen.add(x)); list.push([d.id, n, fx]); } } }
  const P = 3; for (let k = 0; k < P; k++) jobs.push((async () => {
    const page = await open();
    for (const [id, n, fx] of list.filter((_, i) => i % P === k)) {
      const r = await page.evaluate(async ([id, n]) => {
        const acts = new Set(); let litter = 0;
        const { s, out, sec } = await T.scene(id, n, (s, P) => { if (P?.p?.action?.startsWith('stage_')) acts.add(P.p.action); if (s.boss?.action?.startsWith('stage_')) acts.add('襄理:' + s.boss.action); litter = Math.max(litter, (s.react.mayhem.litter ?? []).filter((x) => !x.dead).length); });
        const c = s.sceneplay?.craft; return { out, sec, acts: [...acts], litter, live: c ? [...c.live].length : 0 };
      }, [id, n]).catch((e) => ({ err: e.message.slice(0, 200) }));
      check(`${id}/${n} ${fx.join(' ')}`, !!r.out && !r.err && !page.errs.length && !r.live && r.litter <= 22, { ...r, errs: page.errs.splice(0) });
    }
    await page.close();
  })());
}
if (only.includes('prop')) { // 每一段會拿的每一種道具：拿著被打、打起來被放倒、你走開、你被抓，都不能出錯、不能留東西在手上
  const list = [], dir = new URL('../src/data/scenes/', import.meta.url);
  for (const f of fs.readdirSync(dir)) { const d = JSON.parse(fs.readFileSync(new URL(f, dir))); if (d.cast.npc?.prop) list.push([d.id, d.start, d.cast.npc.prop]); for (const n in d.nodes) for (const l of d.nodes[n].lines ?? []) if (l.prop && l.prop !== d.cast.npc?.prop) list.push([d.id, n, l.prop]); }
  const all = list.flatMap((x) => ['被打', '開打', '走開', '被抓'].map((how) => [...x, how])), P = 3;
  for (let k = 0; k < P; k++) jobs.push((async () => {
    const page = await open();
    for (const [id, n, prop, how] of all.filter((_, i) => i % P === k)) {
      const r = await page.evaluate(async ([id, n, prop, how]) => {
        const g = window.__game, o = { saw: false }; let P = null, who = null, done = false; g.player.keys = {}; g.player.pos.set(0, 0, 1.05);
        const act = (s) => { const c = P.c;
          if (how === '被打') s.debugThrow('stamp', c); else if (how === '走開') g.player.keys.d = true; else if (how === '被抓') { s.police.chase.grace = 0; s.police.pursue(2, '測試'); }
          else { P.craft.end('war_test'); P.abort('war_test'); if (s.crowd.list.includes(c)) { const R = s.react.rage; R.force = 'strike'; R.war(c); } } };
        const { s, out } = await T.scene(id, n, (s, p) => { if (p) P = p; if (!P?.craft) return; for (const [w, it] of P.craft.held) if (it.name === prop) { who = w; o.saw = true; if (!done) { done = true; act(s); } }
          if (how === '被抓' && done) { const C = s.police.chase, u = C.units?.[0]; if (u && !C.act) { u.g.x = g.player.pos.x + 0.7; u.g.z = g.player.pos.z + 0.3; } } });
        g.player.keys = {}; o.out = out;
        if (how === '開打') { await T.go(6); const had = who?.gear?.name; who?.gear?.drop?.(); o.had = had ?? null; await T.go(1); }
        if (how === '被抓') { await T.go(30, () => s.bail); o.bail = !!s.bail; await T.go(40, () => !s.bail); }
        await T.go(1); const m = s.react.mayhem; o.litter = (m.litter ?? []).filter((x) => !x.dead).map((x) => x.kind); o.noname = m.catches.looseMeshes.map((x) => m.takeLoose(x)).filter((x) => x && !x.name).map((x) => x.kind);
        o.left = P?.craft?.held.size && how !== '開打' && !['走開'].includes(how) ? [...P.craft.held.values()].map((x) => x.name) : []; return o;
      }, [id, n, prop, how]).catch((e) => ({ err: e.message.slice(0, 200) }));
      check(`${id} 拿著 ${prop} ${how}`, r.saw && r.out && !r.err && !page.errs.length && !r.noname.length && !r.left.length && (how !== '被抓' || r.bail && !r.litter.length), { ...r, errs: page.errs.splice(0) });
    }
    await page.close();
  })());
}
if (only.includes('pick')) jobs.push((async () => { // 鈔票撿得起來、丟得出去、暫停會停、上限會收；拿著東西打人
  const page = await open();
  const r = await page.evaluate(async () => {
    const g = window.__game; let half = null, o = {};
    const { s, out, sec } = await T.scene('know_who_i_am', 'floor', () => {}); const m = s.react.mayhem; o.out = out; o.sec = sec; if (!m.litter) return o;
    await T.go(1); o.lying = m.litter.filter((x) => !x.dead).length; const L = m.catches.looseMeshes; o.can = L.length;
    s.held && s.react.k?.drop?.(); const got = m.takeLoose(L[0]); o.name = got?.name; o.after = m.catches.looseMeshes.length;
    const q = m.projectiles.spawn(got.kind, g.camera.position.clone(), g.camera.position.clone().set(0, 1, -5), { mesh: got.mesh }); await T.go(1.5); o.flew = +(g.camera.position.z - got.mesh.position.z).toFixed(1); o.dead = q.dead;
    return o;
  });
  check('甩出來的鈔票留在地上、撿得起來、丟得出去', r.lying > 10 && r.can > 5 && r.name === '鈔票' && r.after === r.can - 1 && r.flew > 0.6, r);
  const p = await page.evaluate(async () => {
    const g = window.__game, o = {}; let mid = null; const s = await T.fresh(); s.playScene('know_who_i_am', { place: true }); await T.sleep(80); await T.go(3); const c = s.sceneplay.craft; c.$tears(s.sceneplay.p); await T.go(0.6);
    const read = () => JSON.stringify([c.wet.L.map((x) => x.p.toArray()), s.boss.group.position.toArray(), s.sceneplay.p._model.arms[1].hand.getWorldPosition(g.camera.position.clone()).toArray()]);
    const a = read(); s.onPause(); await T.sleep(500); o.state = g.state(); o.same = read() === a; o.drops = c.wet.L.length; document.getElementById('resume').click(); await T.go(0.3); o.moves = read() !== a; return o;
  });
  check('暫停就停住，繼續就接著動', p.state === 'paused' && p.same && p.moves && p.drops > 5, p);
  const w = await page.evaluate(async () => {
    const o = {}, s = await T.fresh(), g = window.__game; s.playScene('wanghong', { place: true }); await T.sleep(80); await T.go(3); const P = s.sceneplay, pp = P.p, c = P.c; o.hold = pp.gear?.name; P.craft.end('war_test'); o.hand = pp.gear?.mesh.parent === pp._model.arms[1].hand; P.abort();
    s.sceneplay = null; const R = s.react.rage; R.force = 'strike'; R.war(c); await T.go(60, () => s.ledger.timeline?.some((x) => /自拍棒/.test(x.text ?? ''))); o.gear = pp.gear?.name; o.me = c.label ?? c.number; o.end = c.rageEnd; o.log = s.ledger.timeline?.filter((x) => /招呼/.test(x.text ?? '')).map((x) => x.text).slice(0, 2); return o;
  });
  check('打起來拿自拍棒打', w.hold === '自拍棒' && w.hand && w.log?.some((x) => /自拍棒/.test(x)), w);
  check('沒有錯誤', !page.errs.length, page.errs); await page.close();
})());
if (only.includes('habit')) jobs.push((async () => { // 五個小動作都會出現；對手戲時後排有戲、贏了拍手、演完放回原樣
  const page = await open('&rage=on');
  const a = await page.evaluate(async () => {
    const n = {}, g = window.__game, log = [];
    for (let k = 0; k < 4; k++) { // 兩種：真的按叫號讓人走過來（跳起來）、客人已經在窗口（簽名、蓋章）
      const s = await T.fresh(), last = new Map(); for (const c of s.crowd.list) c.patience = 0.6; const H = s.react.rage.habits; let w = k;
      const watch = (t) => { if (s.svc && !s.svc.patienceKeep) s.svc.patience = 1; for (const c of s.crowd.list) { const x = c.person.action; if (last.get(c) !== x && /stage_|write/.test(x)) n[x] = (n[x] ?? 0) + 1; last.set(c, x); } };
      s.tutorialPicked = true; s.useAction?.('quick:call'); s.act?.('quick:call'); g.player.onAction?.('quick:call'); await T.go(8, watch); log.push(s.svc?.arrived ?? null);
      for (const arch of ['student', 'office', 'auntie']) { if (!s.debugArch(arch)) continue; await T.go(1); H.at = s.svc; H.wait = 1; H.plan = w++ % 2 ? ['stage_pat', 'stage_seal'] : ['write', 'stage_dry', 'write']; await T.go(12, watch); }
    } n.log = log; return n;
  });
  for (const [k, re] of [['腳打拍子', /tap/], ['跳起來', /jump/], ['找印章', /pat/], ['蓋章', /seal/], ['甩筆', /dry/]]) check('平常：' + k, Object.keys(a).some((x) => re.test(x)), a);
  const b = await page.evaluate(async () => {
    const n = {}, last = new Map(); const { s, out } = await T.scene('baby', 'shame', (s, P) => { for (const c of s.crowd.list) { if (c.person === P?.p) continue; const x = c.person.action; if (last.get(c) !== x) n[x] = (n[x] ?? 0) + 1; last.set(c, x); } }); await T.go(9); return { out, n, stuck: s.crowd.list.filter((c) => c.state === 'waiting' && /stage_|clap|film/.test(c.person.action)).map((c) => c.person.action), busy: s.react.rage.habits.busy.size };
  });
  check('後排：偷笑或咬耳朵、錄影', /snicker|whisper/.test(Object.keys(b.n).join()), b.n); check('你贏了，後排拍手', /clap/.test(Object.keys(b.n).join()), b.out); check('演完放回原樣', b.stuck.length <= 1, b);
  check('沒有錯誤', !page.errs.length, page.errs); await page.close();
})());
await Promise.all(jobs); console.log(`\n${ok} 過、${bad} 沒過`); await browser.close(); process.exit(bad ? 1 : 0);
