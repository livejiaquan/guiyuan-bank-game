// 日常的客人、天使、珮珮姐幫忙的檢查。遊戲時間自己推；兩頁同時跑。
// node tools/nice-test.mjs [url]　ONLY=people,after,cast,lobby,staff 只跑哪幾組　SHOTS=資料夾 順便拍照（手機直式）
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', only = (process.env.ONLY ?? 'people,after,cast,lobby,staff').split(','), shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let ok = 0, bad = 0;
const check = (name, pass, info = '') => { pass ? ok++ : bad++; console.log(`${pass ? '✓' : '✗'} ${name}${info !== '' ? '　' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
async function open() {
  const page = await browser.newPage({ viewport: shots ? { width: 420, height: 746 } : { width: 200, height: 120 } }); page.errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) page.errs.push(e.stack.slice(0, 300)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) page.errs.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 99; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${url}?shot=play&quality=${shots ? 'high' : 'low'}&absurd=none&greet=off`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.daily && window.__game.shift.pace, null, { timeout: 90000, polling: 200 });
  await page.evaluate((draw) => {
    const g = window.__game; window.realRender = g.renderer.render.bind(g.renderer); if (!draw) g.renderer.render = () => {};
    window.T = {
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      async fresh() { g.startShift(); for (let i = 0; i < 300 && !(g.shift.react.daily && g.shift.react.rage && g.shift.pace && g.shift.react.mayhem.world?.ready); i++) await T.sleep(20); await T.go(1); g.player.keys = {}; const s = g.shift, H = s.react.daily.help; H.next = 1e9; H.aceOff = true; H.bossAt = H.guardAt = null; s.react.daily.next = 1e9; s.react.rage.itched = 99; return s; },
      alone: (s) => { s.nextArrival = 1e9; for (const c of [...s.crowd.list]) if (c.state === 'entering') s.crowd.remove(c); }, // 沒有新的人進門
      async go(sec, each) { let t = 0; while (t < sec) { g.advance(0.1, 1 / 20); t += 0.1; if (each?.(t)) break; if (Math.round(t * 10) % 10 === 0) await T.sleep(12); } return +t.toFixed(1); },
      led: (re) => g.shift.ledger.timeline.filter((e) => re.test(e.kind)).map((e) => `${e.kind}｜${e.text}`),
      look: (x, y, z) => { const P = g.player, c = g.camera.position; P.yaw = Math.atan2(-(x - c.x), -(z - c.z)); P.pitch = Math.atan2(y - c.y, Math.hypot(x - c.x, z - c.z)); },
      lobby: (id, x, z) => { const s = g.shift, e = s.deck.people.find((q) => q.id === id), c = s.crowd.arrive(e); c.path = []; c.onArrive = null; if (c.seat) { c.seat.taken = null; c.seat = null; } c.state = 'waiting'; c.standing = true; c.pos.set(x, 0, z); c.person.setAction('idle'); return c; },
    };
  }, !!shots);
  page.shot = async (name) => { if (shots) { await page.evaluate(() => window.__game.renderer.render(window.__game.scene, window.__game.camera)); await page.screenshot({ path: `${shots}/${name}.jpg`, type: 'jpeg', quality: 88 }); } };
  return page;
}

const G = {
  async people() {
    const page = await open(), run = (f, a) => page.evaluate(f, a);
    let r = await run(async () => { let s = await T.fresh(), R = s.react.rage; const out = { calm: [], excuse: [], gone: [], over: [], snap: [], up: [], normal: 0, n: 0 };
      for (const e of s.deck.people.filter((x) => !x.core.startsWith('C'))) {
        if (out.n && out.n % 6 === 0) { s = await T.fresh(); R = s.react.rage; } // 一直丟好人會有人站起來、警察會來：隔幾位換一班，不要量到別的事
        s.ledger.timeline.length = 0; const c = s.debugArch(null, { id: e.id }); out.n++; await T.go(0.6);
        if (e.kind === 'normal' && !e.protected && !s.react.isFragileCust(c)) { // 正常的客人：丟一次就翻臉，再丟就往上一級
          out.normal++; s.debugHit('ticket', c); await T.go(1); const lvl = c.rage?.lvl ?? 0; if (!lvl || T.led(/^nice_snap/).length !== 1 || T.led(/^nice_excuse/).length) out.snap.push(e.id);
          s.debugHit('ticket', c); await T.go(0.3); if (!((c.rage?.lvl ?? 0) > lvl || c.rage?.mode === 'out' || c.rage?.mode === 'exit')) out.up.push(e.id);
          for (const o of [...s.crowd.list]) if (o.rage) s.crowd.leave(o); await T.go(0.5); continue;
        }
        s.debugHit('ticket', c); await T.go(2);
        if (c.rage || R.list.some((x) => x.c === c)) out.calm.push(e.id); if (T.led(/^nice_excuse/).length !== 1) out.excuse.push(e.id); if (s.svc?.customer !== c) out.over.push(e.id);
        s.debugHit('ticket', c); await T.go(5); const say = T.led(/^(nice_hurt|hurt)/); if (!say.length) out.gone.push(e.id); if (!e.protected && !/leaving/.test(c.state) && s.crowd.list.includes(c)) out.gone.push(e.id + '還在');
        for (const o of [...s.crowd.list]) if (o !== c && o.rage) s.crowd.leave(o); await T.go(0.5);
      } return out; });
    check(`正常的客人 ${r.normal} 種：被你丟中就翻臉，再丟一次往上一級`, r.normal > 10 && !r.snap.length && !r.up.length, { snap: r.snap, up: r.up });
    check(`天使、來理財的、要保護的 ${r.n - r.normal} 種：丟一次都先替你找理由、不發火、不走`, r.n === 36 && !r.calm.length && !r.excuse.length && !r.over.length, r);
    check('丟第二次會受傷；不是長輩弱勢的就走了', !r.gone.length, r.gone);
    r = await run(async () => { const out = {}, N = window.__game.shift.deck.people.filter((x) => x.kind === 'normal' && !x.protected && !/grandma|scam_victim/.test(x.arch)).map((x) => x.id), one = async (id) => { const s = await T.fresh(), c = s.debugArch(null, { id }); await T.go(1); return [s, c]; };
      { const [s, c] = await one(N[0]); s.react.roast(c); await T.go(5); out.mic = !!c.rage?.prov; }
      { const [s, c] = await one(N[1]); s.svc.patience = 0.5; await T.go(0.3); s.svc.patience = 0; await T.go(0.3); out.idle = !!c.rage; out.self = !c.rage?.prov; }
      { const [s, c] = await one(N[2]); s.svc.patience = 0.5; await T.go(0.3); s.svc.stepIndex++; s.svc.patience = 0; await T.go(0.3); out.slow = !c.rage; }
      { const [s, c] = await one(N[3]), R = s.react.rage; R.selfR = {}; s.react.daily.snap(c, 'rude'); R.add(c, 2, { prov: true }); c.rage.cap = 'war'; c.rage.type = 'bomb'; await T.go(2); R.add(c, 1, { prov: true }); await T.go(14, () => c.rage?.mode === 'war'); out.war = c.rage?.mode; }
      { const s = await T.fresh(), e = s.deck.people.find((x) => x.kind === 'angel' && !x.protected), c = s.debugArch(null, { id: e.id }); await T.go(1); out.angel = !s.react.daily.snap(c, 'rude') && !s.react.rage.can(c); }
      { const [s, c] = await one(N[4]), W = s.react.mayhem.weapons, P = c.person.group.position; W.debug('equip', 'pistol'); let up = false; await T.go(3, () => { T.look(P.x, P.y + 1.15, P.z); up ||= c.person.action === 'hands_up'; }); const during = !!c.rage; W.debug('equip', null); await T.go(10, () => !!c.rage); await T.go(3); out.aim = { up, during, after: !!c.rage?.prov, others: T.led(/^nice_snap/).length - 1 }; }
      { const [s, c] = await one(N[5]), D = s.react.daily; D.sprayed(c); const a = c.rage?.lvl; D.sprayed(c); const b = c.rage?.lvl; await T.go(4.3); const m = c.rage?.lvl; D.sprayed(c); out.spray = { a, b, m, c: c.rage?.lvl, mode: c.rage?.mode }; }
      return out; });
    check('廣播唸他、催了你還晾著他：正常的客人也會翻臉；你有在辦只是慢，他不會', r.mic && r.idle && r.self && r.slow, r);
    check('拿槍指著正常的客人：指著的時候他舉手不敢動，放下來才翻臉', r.aim.up && !r.aim.during && r.aim.after, r.aim);
    check('你沒有指著的人，看到武器不會翻臉', r.aim.others === 0, r.aim);
    check('滅火器噴到：翻臉；一直噴每 4 秒才算一次，再算一次就往上一級', r.spray.a === 1 && r.spray.b === 1 && (r.spray.c > r.spray.m || r.spray.mode === 'out' || r.spray.mode === 'exit'), r.spray);
    check('你先惹他的，不受「自己衝進來一班最多一位」限制；天使怎麼罵都不會動手', r.war === 'war' && r.angel, r);
    r = await run(async () => { const s = await T.fresh(), c = s.debugArch(null, { id: 'A02' }); await T.go(4); const put = !!s.gift; s.hover = { id: 'orange' }; s.player.onAction('use'); const held = s.held?.kind; await T.go(0.5); s.hover = null; s.player.onAction('use'); await T.go(0.5); return { put, held, after: s.held?.kind ?? null, led: T.led(/^gift/) }; });
    check('客人請你喝水：放上櫃檯、拿得起來、喝得掉，事件簿有寫', r.put && r.held === 'drink' && !r.after && r.led.length === 2, r);
    r = await run(async () => { const s = await T.fresh(), c = s.debugArch(null, { id: 'A02' }); await T.go(4); s.hover = { id: 'orange' }; s.player.onAction('use'); await T.go(0.3); s.debugThrow; const n = s.held?.kind; T.look(c.pos.x, 1.45, c.pos.z); s.hover = null; s.player.onAction('throw'); await T.go(2.5); return { n, led: T.led(/^(gift|nice_)/) }; });
    check('把人家請的水丟回他身上：記「丟回」，他直接受傷，不找理由', r.led.some((x) => /^nice_giftback/.test(x)) && r.led.some((x) => /^nice_hurt/.test(x)), r);
    r = await run(async () => { let out; for (let round = 1; round <= 8; round++) { /* 旁邊的人一半機會站出來：試到有為止 */ const s = await T.fresh(); for (let i = 0; i < 6; i++) { const e = s.deck.events.find((x) => /理直氣壯/.test(x.emo) && !x.protected && x.arch === 'uncle' && x.cat !== '關懷提問與阻詐'); const o = s.crowd.arrive(e); o.path = []; o.onArrive = null; o.state = 'waiting'; o.pos.set(-3 + i, 0, -4); break; } const c = s.debugArch(null, { id: 'N04' }); await T.go(1); s.debugHit('ticket', c); await T.go(1); s.debugHit('ticket', c); await T.go(9); out = { round, led: T.led(/^hothead/), rage: s.react.rage.list.length }; if (out.led.length) break; } return out; });
    check('欺負老實人：連本來要吵架的都看不下去，過來找你', r.led.length >= 1 && r.rage >= 1, r);
    r = await run(async () => { const s = await T.fresh(), out = []; for (const id of ['V02', 'N04']) { const c = s.debugArch(null, { id }); await T.go(1); s.hover = { id: 'dm' }; s.react.dm?.(c); await T.go(1.5); out.push([id, T.led(/^dm/).at(-1), s.held?.kind ?? null]); } return out; });
    check('塞傳單給來問理財的：嚇到，不會買', /dm_pushy/.test(r[0][1]), r);
    if (shots) for (const [id, f] of [['A01', 'happy'], ['N04', 'polite'], ['N05', 'nervous'], ['A10', 'gift-cactus'], ['A07', 'gift-snack'], ['A02', 'gift-water']]) {
      await run(async (id) => { const s = await T.fresh(), g = window.__game, c = s.debugArch(null, { id }); g.player.pos.set(0, 0, 1.0); await T.go(5); const h = c.person.getHeadPosition(s.tmp.clone()); T.look(h.x, h.y - 0.32, h.z); g.advance(0.05, 1 / 20); T.look(h.x, h.y - 0.32, h.z); g.advance(0.02); }, id); await page.shot(f);
    }
    check('people：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  // 對手戲裡的好人，戲演完以後跟日常的好人同一套：第一次替你找理由，第二次難過、走人，不會變成來吵架的。戲演到一半被丟的那一下算第一次
  async after() {
    const page = await open(), run = (f, a) => page.evaluate(f, a), defs = fs.readdirSync('src/data/scenes').map((f) => JSON.parse(fs.readFileSync(`src/data/scenes/${f}`, 'utf8'))).filter((d) => d.kind === 'nice' && d.cast.npc && !d.cast.npc.staff && !d.cast.npc.rude && !d.with && d.weight !== 0), must = defs.filter((d) => /^stay/.test(d.hit?.end?.outcome ?? '') && !d.cast.npc.safe).map((d) => d.id), ids = defs.map((d) => d.id); // must：劇本寫被丟了還留在窗口、又不是弱勢的，每一段都要量到
    const rows = []; for (const [i, id] of ids.entries()) rows.push(...await run(async ([i, id]) => { const out = [];
      const see = (s, c) => ({ rage: !!c.rage || s.react.rage.list.some((x) => x.c === c), gone: !s.crowd.list.includes(c) || /leaving/.test(c.state), sorry: T.led(/^nice_excuse/).length, sad: T.led(/^(nice_hurt|hurt)/).length });
      for (const mid of i < 3 ? [true, false] : [true]) { // 每一段都在演到一半丟一下；前三段再各演一次完整的
        const s = await T.fresh(); s.nextArrival = 1e9; s.police.patrols = []; let end = null; s.playScene(id, { place: true }).then((x) => { end = x; }); for (let k = 0; k < 200 && !s.sceneplay?.on; k++) await T.sleep(20); const c = s.sceneplay?.c; if (!c) { out.push({ id, mid, none: true }); continue; }
        await T.go(4); if (mid) s.debugHit('ticket', c); await T.go(200, () => !s.sceneplay); await T.go(0.5); s.ledger.timeline.length = 0;
        await T.sleep(5); const row = { id, mid, end, left: see(s, c).gone, now: `${c.state}${s.crowd.list.includes(c) ? '' : '（已經不在大廳）'}，被弄 ${c.wronged ?? 0} 次${c.wounded ? '，難過' : ''}${c.dead ? '，死了' : ''}${s.svc?.customer === c ? '' : '，不在窗口'}` }; if (!row.left && !mid) { s.debugHit('ticket', c); await T.go(4); row.first = see(s, c); s.ledger.timeline.length = 0; }
        s.debugHit('ticket', c); await T.go(5); row.second = see(s, c); row.weak = !!c.event?.protected || s.react.isFragileCust(c); out.push(row);
      } return out; }, [i, id]));
    const show = (l) => l.map((x) => `${x.id}${x.mid ? '' : '（演完整段）'}`), stay = rows.filter((x) => !x.left && !x.none);
    check(`對手戲的好人 ${ids.length} 段都演得起來`, !rows.some((x) => x.none), show(rows.filter((x) => x.none)));
    check('對手戲演完後再丟他：不會變成來吵架的', !rows.some((x) => x.first?.rage || x.second?.rage), show(rows.filter((x) => x.first?.rage || x.second?.rage)));
    check('演完整段才丟第一次：先替你找理由，不走', stay.filter((x) => !x.mid).every((x) => x.first.sorry === 1 && !x.first.gone), stay.filter((x) => !x.mid));
    check(`演完還留在窗口的 ${stay.length} 位：第二次會難過；不是長輩弱勢的就走了`, must.length > 2 && must.every((id) => stay.some((x) => x.id === id && x.mid)) && stay.every((x) => x.second.sad >= 1 && (x.weak || x.second.gone)), { 一定要量到: must, 量到: show(stay), 沒留下的: rows.filter((x) => must.includes(x.id) && x.left).map((x) => `${x.id} ${x.end} ${x.now}`), 不對的: stay.filter((x) => !(x.second.sad >= 1 && (x.weak || x.second.gone))) });
    check('after：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async cast() {
    const page = await open(), run = (f, a) => page.evaluate(f, a);
    const cry = await run(async () => { const out = {}, D = () => window.__game.shift.deck.events; // 對手戲的人底下墊的那張單子抽到別人的「快哭」：不能因此變成弱勢（長輩、帶小孩的劇本自己有寫）
      for (const id of ['first_pay', 'couple', 'know_who_i_am']) for (let k = 0; k < 3; k++) { const s = await T.fresh(), was = D().map((e) => e.emo); D().forEach((e, i) => { if (i % 4) e.emo = '快哭出來'; }); s.nextArrival = 1e9; s.police.patrols = []; let c = null;
        try { s.playScene(id, { place: true }); for (let j = 0; j < 200 && !s.sceneplay?.on; j++) await T.sleep(20); c = s.sceneplay?.c; } finally { D().forEach((e, i) => { e.emo = was[i]; }); }
        const row = out[id] ??= { 弱勢: 0, 走了: 0, 別的反應: 0 }; if (!c || s.react.isFragileCust(c)) { row.弱勢++; continue; } if (id === 'know_who_i_am') continue;
        await T.go(4); s.debugHit('ticket', c); await T.go(60, () => !s.sceneplay); await T.go(1); if (/leaving/.test(c.state) || !s.crowd.list.includes(c)) row.走了++; if (T.led(/^react$/).length) row.別的反應++; } return out; });
    check('對手戲的人不會因為底下抽到快哭的單子變成弱勢；戲裡被丟只演自己那幾句，演完人還在', Object.values(cry).every((r) => !r.弱勢 && !r.走了 && !r.別的反應), cry);
    check('cast：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async lobby() {
    const page = await open(), run = (f, a) => page.evaluate(f, a);
    let r = await run(async () => { const s = await T.fresh(), D = s.react.daily, g = window.__game; s.pace.off = true; T.alone(s); const c = T.lobby('A05', 1.5, -4); g.player.pos.set(0, 0, 1.05); T.look(-1.5, 0.2, -5); s.player.onAction('throw'); await T.go(2.5); for (const p of s.projectiles.list) if (p.mine && p.mesh.position.z > -1.6) p.mesh.position.set(-1.5, 0.02, -5); /* 號碼牌太輕，有時候掉在櫃檯上：放到地上，要看的是他會不會撿 */ const before = s.projectiles.list.filter((p) => p.mine && p.resting).length; const why = { at: s.projectiles.list.filter((p) => p.mine).map((p) => [p.kind, ...p.mesh.position.toArray().map((x) => +x.toFixed(2)), Math.round(p.ttl - p.life)]), room: s.pace.room(14), hot: !!s.react.rage?.hot, on: s.pace.on, st: c.state }; D.next = 0; const t = await T.go(30, () => D.job === null && D.did > 0); return { why, lost: D.lost, before, left: s.projectiles.list.filter((p) => p.mine && p.resting).length, t, led: T.led(/^angel/), home: c.state }; });
    check('天使撿你丟出去的東西還你', r.before === 1 && r.left === 0 && /angel_pick/.test(r.led[0] ?? ''), r);
    r = await run(async () => { const s = await T.fresh(), D = s.react.daily; s.pace.off = true; T.lobby('A05', 1.5, -4); let done = 0; const spots = [0, 1].map((i) => ({ at: s.tmp.clone().set(-2 + i, 0, -3), fix: () => done++ })); D.next = 5; let cb = 0; const took = s.react.guardTidy(spots, () => cb++); await T.go(26, () => cb && !D.job); return { took, done, cb, led: T.led(/^angel/) }; });
    check('天使把倒掉的紅龍扶起來', r.took && r.done === 2 && r.cb === 1, r);
    r = await run(async () => { const s = await T.fresh(), D = s.react.daily; T.lobby('A05', -2, -8); D.next = 0; const e = s.deck.people.find((q) => q.id === 'N02'), k = s.crowd.arrive(e); const t = await T.go(40, () => D.did && !D.job); return { t, led: T.led(/^angel/), k: k.state, speed: k.speed, z: +k.pos.z.toFixed(1) }; });
    check('天使教剛進門的人抽號碼牌，抽完他照樣去坐', /angel_teach/.test(r.led[0] ?? '') && r.speed > 0.5, r);
    r = await run(async () => { const s = await T.fresh(), D = s.react.daily, R = s.react.rage; T.alone(s); T.lobby('A05', 1.8, -4); const c = s.debugArch('uncle'); await T.go(1); R.only = 'flop'; R.add(c, 1); D.next = 0; await T.go(25, () => D.did && !D.job); const led = T.led(/^angel/); await T.go(6); return { led, still: !!c.rage || /leaving/.test(c.state), lvl: c.rage?.lvl }; });
    check('奧客在鬧，天使幫你講一句話；他不會因此變好', /angel_word/.test(r.led[0] ?? '') && r.still, r);
    r = await run(async () => { const s = await T.fresh(), D = s.react.daily; for (let i = 0; i < 3; i++) T.lobby(['A05', 'A09', 'A04'][i], -2 + i * 2, -5); D.next = 5; let n = 0; await T.go(300, () => { n = Math.max(n, D.did); D.next = Math.min(D.next, 3); return false; }); return { n }; });
    check('一班最多 4 次', r.n <= 4, r);
    check('lobby：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async staff() {
    const page = await open(), run = (f, a) => page.evaluate(f, a);
    let r = await run(async () => { const s = await T.fresh(), H = s.react.daily.help; s.peipei.debug('idle'); const w = s.crowd.list.filter((c) => c.state === 'waiting').length; H.next = 5; await T.go(8, () => H.n.queue); const c = s.peipei.cust; await T.go(45, () => !s.peipei.cust); return { w, n: H.n, who: c?.number, state: c?.state }; });
    check('排超過 4 個人：珮珮姐自己收走一位，辦完他就走', r.w > 4 && r.n.queue === 1 && /leaving|gone/.test(r.state ?? ''), r);
    r = await run(async () => { const s = await T.fresh(), H = s.react.daily.help; s.peipei.debug('idle'); const c = s.debugArch('uncle'); c.event = { ...c.event, emo: '理直氣壯' }; await T.go(1); s.svc.warned = 1; H.n.queue = 9; H.next = 5; await T.go(9); return { n: H.n, svc: s.svc?.customer === c, state: c.state, led: T.led(/^pp_help/) }; });
    check('客人在大小聲：珮珮姐一句話把他打發掉', r.n.shoo === 1 && !r.svc && /leaving/.test(r.state), r);
    r = await run(async () => { const s = await T.fresh(), H = s.react.daily.help, P = window.__game.player; s.peipei.debug('idle'); P.pos.set(0, 0, 1.05); s.debugArch(null, { id: 'N04' }); H.n.queue = H.n.treat = H.n.tip = H.n.boss = 9; for (const c of s.crowd.list) if (c.state === 'waiting') c.standing = true; /* 她手上有自己的客人就不會管你：這一項先讓她閒著 */ H.next = 5; await T.go(45, () => H.n.step); return { n: H.n, led: T.led(/^pp_help/) }; });
    check('同一步卡住：珮珮姐提醒你', r.n.step === 1, r);
    r = await run(async () => { const s = await T.fresh(), H = s.react.daily.help, P = window.__game.player, R = s.react.rage; T.alone(s); s.peipei.debug('idle'); P.pos.set(0, 0, 1.4); const c = s.debugArch('uncle'); await T.go(1); R.only = 'bomb'; R.war(c); let daze = 0; const t = await T.go(50, () => { if (H.n.rescue) daze = Math.max(daze, c.rage?.daze ?? 0); return daze > 2; }); return { t, daze, still: !!c.rage, n: H.n, led: T.led(/^pp_help/) }; });
    check('有人衝進來追著你打：珮珮姐丟東西讓你先跑，奧客沒有因此變好', r.n.rescue === 1 && r.daze > 2 && r.still, r);
    r = await run(async () => { const s = await T.fresh(), c = s.debugArch('grandma'), P = window.__game.player; await T.go(2); if (/眼眶|快哭/.test(s.svc.event.emo)) s.svc.event.emo = '客氣'; Object.assign(s.svc, { steps: ['give'], stepIndex: 0, flaw: null, verdict: null, sheets: 1 }); s.hover = { id: 'customer' }; P.onAction('use'); s.hover = null; await T.go(1); const label = s.gift?.userData.gift?.label ?? ''; s.hover = { id: 'orange' }; P.onAction('use'); await T.go(0.3); const held = s.held?.kind; s.hover = null; P.onAction('use'); return { label, held, hungry: s.lunch.hungry, led: T.led(/^gift/) }; });
    check('常客阿嬤說帶了飯糰、芭樂：桌上真的有，吃了肚子不叫', /飯糰|芭樂/.test(r.label) && r.held === 'snack' && r.hungry === false && r.led.length === 2, r);
    r = await run(async () => { const s = await T.fresh(), H = s.react.daily.help, P = window.__game.player; s.peipei.debug('idle'); P.pos.set(0, 0, 1.05); H.n.queue = H.n.step = 9; H.next = 0; await T.go(8, () => H.n.treat); await T.go(1.5); const gift = !!s.gift; s.hover = { id: 'orange' }; P.onAction('use'); const held = s.held?.kind; await T.go(0.3); s.hover = null; P.onAction('use'); const led = T.led(/^(pp_help|gift)/); H.next = 0; s.peipei.debug('idle'); s.peipei.hold = 0; await T.go(8, () => H.n.tip); return { gift, held, led, tip: H.n.tip }; });
    check('蝦餅或溫水放到你桌上，拿得起來、吃得掉；再來是教你一招', r.gift && r.held && r.led.length === 2 && r.tip === 1, r);
    r = await run(async () => { const s = await T.fresh(), H = s.react.daily.help, P = window.__game.player; s.peipei.debug('idle'); s.peipei.debug('seated', true); P.pos.set(0, 0, 1.05); s.peipei.remember('debug', 40); s.bossTimer = 0; let near = 9; const t = await T.go(40, () => H.n.boss && s.bossState === 'office'); return { t, n: H.n, boss: s.bossState, led: T.led(/^pp_help/) }; });
    check('襄理往你這邊走：珮珮姐把他支開，他回得了辦公室', r.n.boss === 1 && r.boss === 'office', r);
    r = await run(async () => { const s = await T.fresh(), H = s.react.daily.help; s.peipei.debug('idle'); s.peipei.debug('seated', true); for (let i = 0; i < 40 && s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length && !c.event.protected).length < 5; i++) await T.go(2); s.minutes = Math.max(s.minutes, 14 * 60 + 30); const plan = s.pace.plan?.map((x) => x.id); if (s.pace.plan) s.pace.plan = s.pace.plan.filter((x) => x.id !== 'peipei_ace'); H.aceOff = false; H.aceAt = 0; H.aceOdds = 0; H.n.queue = 9; s.peipei.debug('idle'); for (let i = 0; i < 4; i++) T.lobby(['N01', 'N02', 'N03', 'N07'][i], -3 + i * 1.5, -5).standing = false; await T.go(170, () => H.ace); /* 她正在辦自己的客人就等她辦完 */ const why = { plan, free: H.free, st: s.peipei.state, hot: !!s.react.rage?.hot, wait: s.crowd.list.map((c) => `${c.state}${c.rage ? '!' : ''}${c.standing ? '站' : ''}${c.event.protected ? '護' : ''}`) }; const n0 = s.ledger.timeline.filter((e) => e.kind === 'w2_served').length; const t = await T.go(120, () => !H.ace); window.__ace = 1; return { why, pace: s.pace.log.slice(-4).map((l) => `${l.t} ${l.what}`), now: +s.pace.now.toFixed(1), off: s.pace.off, t, done: s.ledger.timeline.filter((e) => e.kind === 'w2_served').length - n0, state: s.peipei.state, again: H.aceOff, led: T.led(/^pp_ace/), left: s.crowd.list.filter((c) => c.state === 'w2').length }; });
    check('迴光返照：60～90 秒連辦三位，然後坐回去', r.done === 3 && r.t >= 57 && r.t <= 92 && !r.left && r.led.length === 1, r);
    r = await run(async () => { const s = await T.fresh(), H = s.react.daily.help, P = window.__game.player; P.pos.set(0, 0, 1.05); H.guardAt = 1; await T.go(25, () => T.led(/^guard_nice/).length); await T.go(40, () => !s.react.guardBusy); const g = { busy: s.react.guardBusy, z: +s.guard.group.position.z.toFixed(1) }; H.bossAt = 1; s.s.served = 5; s.peipei.remember('debug', -40); s.bossTimer = 0; await T.go(40, () => T.led(/^boss_nice/).length); return { ...g, led: T.led(/^(guard|boss)_nice/) }; });
    check('阿龍、襄理好的時候各一次，阿龍走得回門口', r.led.length === 2 && !r.busy && r.z < -11, r);
    if (shots) {
      await run(async () => { const s = await T.fresh(), H = s.react.daily.help, g = window.__game; s.peipei.debug('idle'); s.peipei.debug('seated', true); for (let i = 0; i < 40 && s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length && !c.event.protected).length < 5; i++) await T.go(2); H.aceOff = false; H.aceAt = 0; H.aceOdds = 0; H.n.queue = 9; s.minutes = 14 * 60 + 30; g.player.pos.set(0.6, 0, 1.6); await T.go(20, () => H.ace); await T.go(2); const h = s.coworker.getHeadPosition(s.tmp.clone()); T.look(h.x, h.y - 0.2, h.z); g.advance(0.02); }); await page.shot('ace-1');
      await run(async () => { const s = window.__game.shift; await T.go(14); const h = s.coworker.getHeadPosition(s.tmp.clone()); T.look(h.x, h.y - 0.2, h.z - 0.6); window.__game.advance(0.02); }); await page.shot('ace-2');
    }
    check('staff：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
};
const todo = only.filter((k) => G[k]);
await Promise.all([0, 1].map(async () => { while (todo.length) { const k = todo.shift(); try { await G[k](); } catch (e) { check(`${k} 跑完`, false, String(e.stack).slice(0, 500)); } } }));
await browser.close(); console.log(`${ok} 過、${bad} 沒過`); process.exitCode = bad ? 1 : 0;
