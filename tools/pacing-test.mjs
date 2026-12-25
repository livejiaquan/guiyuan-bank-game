// 節奏總管的測試：用假的對手戲跑整班，確認主舞台一次一件、有喘息、排不下就取消、玩家做的事不擋、跨班記得。
// 規則和抽節目用假的對手戲（globalThis.__playScene）才跑得快；整班用真的（src/scene-play/），FAKE=1 才用假的；量測和時間軸圖在 tools/pacing-report.mjs。
// node tools/pacing-test.mjs [url] [只跑哪幾組，逗號隔開：rules,story,shift] [--svg 時間軸圖] [--json 存檔] [--from 用存檔重算，不重玩] [--runs 10] [--jobs 3]
import fs from 'node:fs';
import { run, launch, score, table, svg, median } from './pacing-report.mjs';
const args = process.argv.slice(2), opt = (k, d = null) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
const from = opt('--from'), svgOut = opt('--svg'), json = opt('--json'), runs = +opt('--runs', 10), jobs = +opt('--jobs', 3);
const base = args[0] ?? 'http://localhost:5173/', only = args[1]?.split(','), want = (g) => !only || only.includes(g);
let fail = 0; const check = (name, ok, extra = '') => { if (!ok) fail++; console.log(`${ok ? '✓' : '✗'} ${name}${extra === '' ? '' : '　' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`); };
const SCENES = JSON.parse(fs.readFileSync(new URL('../src/data/scene-plan.json', import.meta.url)));

// 假的對手戲：站著演 sec 秒，收場時照劇本的規則設旗標、說好會再來（格式跟 src/scene-play/play.js 一樣）
const FAKE = `
  window.__played = [];
  globalThis.__playScene = (id) => new Promise((done) => {
    const s = window.__game.shift, D = ${JSON.stringify(SCENES)}, d = D.find((x) => x.id === id);
    window.__played.push({ id, t: window.__pace?.now ?? 0, svc: !!s.svc, stage: s.pace.on });
    s.sceneplay = { def: { id }, over: false, tick() {}, blocks: () => false, abort() {} };
    s.pace.s.director; const end = () => {
      s.sceneplay = null; s.scenes.done[id] = 'left_ok';
      const next = D.find((x) => x.arc && x.arc === d.arc && x.needs && D.indexOf(x) === D.indexOf(d) + 1);
      if (next) { for (const f of next.needs) s.scenes.flags.add(f); s.scenes.later.push({ after: 240, scene: next.id, from: id }); }
      done('left_ok');
    };
    setTimeout(end, d.sec * 1000);
  });`;

const browser = await launch();
const pool = async (list, fn) => { const todo = [...list], out = []; await Promise.all(Array.from({ length: jobs }, async () => { while (todo.length) { const x = todo.shift(); out.push(await fn(x)); } })); return out; };

// ---------- 規則：一格一格推，直接問 ----------
if (want('rules')) {
  const page = await (await browser.newContext({ viewport: { width: 200, height: 120 } })).newPage(), errors = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.addInitScript(FAKE.replace('window.__pace?.now ?? 0', '0'));
  const fresh = async (q = '') => { await page.goto(`${base}?shot=play&quality=low${q}`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__game?.shift?.absurd && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 90000 }); await page.evaluate(() => { const g = window.__game; window.requestAnimationFrame = () => 0; g.renderer.render = () => {}; g.shift.introT = 0; g.advance(0.2, 0.1); }); };
  await fresh();
  const r = await page.evaluate(() => {
    const g = window.__game, s = g.shift, p = s.pace, o = {}, adv = (t) => g.advance(t, 0.1); p.plan = []; p.item = null; s.police.patrols = []; s.bossTimer = 1e9; s.errandCd = 1e9; s.peipei.agenda = [];
    const idle = (t) => { for (let i = 0; i < t * 10; i++) { p.plan = []; p.item = null; adv(0.1); } };
    idle(1); o.free = s.ok('errand'); idle(3);
    // 一件大事在場
    const ev = s.absurd.cue('robber') ; idle(1); o.stage = p.on;
    o.whileBig = { errand: s.ok('errand'), family: s.ok('family'), boss: s.ok('patrol_boss'), rusher: s.ok('rusher'), ladder: s.ok('ladder') };
    o.quietC = p.hush({ tier: 'C' }); o.call2 = p.hush({ tier: 'B', key: 'call2_12' }); o.police = p.hush({ tier: 'A' });
    // 排太久：一直問，問到放棄
    let gave = null; for (let i = 0; i < 60 && gave === null; i++) { idle(1); if (s.ok('family') < 0) gave = i + 1; } o.familyGaveUp = gave;
    let late = null; for (let i = 0; i < 60 && late === null; i++) { idle(1); if (s.ok('ladder') > 0) late = i + 1; } o.ladderWent = late;
    // 玩家做的事不擋：演到一半照樣丟得出去、叫得到人、廣播得了
    const n0 = s.projectiles.list.length; s.player.onAction('throw'); adv(0.1); o.threw = s.projectiles.list.length > n0 || s.held === null; const w = s.crowd.waiting.length; s.player.onAction('quick:call'); adv(0.1); o.called = !!s.svc || s.crowd.waiting.length < w;
    // 因為你鬧事來的警察不擋
    s.police.lastVisitMin = -99; s.police.call('report', { text: '測試', delay: 0 }); idle(6); o.policeCame = s.police.job?.type;
    if (s.react.rage) s.react.rage.off = true; // 接下來只量喘息：這時候有客人自己發作，就又是一件大事了
    s.police.reset(); s.police.patrols = []; if (!ev.over) s.absurd.finish(ev, 'test');
    let guard = 0; while (p.on && guard++ < 900) idle(0.1); const t0 = p.now; o.offAfter = guard / 10;
    // 喘息
    o.rest = +(p.restAt - p.now).toFixed(1); o.inRest = [s.ok('errand'), s.ok('patrol_boss'), s.ok('family')];
    let first = null; while (p.now - t0 < 60 && first === null) { idle(0.5); if (s.ok('errand') > 0) first = +(p.now - t0).toFixed(1); } o.firstSmall = first; if (first === null) o.stuck = { on: p.on, small: p.small, hold: p.hold, run: p.run?.id, item: p.item && [p.item.id, p.item.at - p.now], rest: p.restAt - p.now, left: p.left, log: p.log.slice(-5).map((l) => `${l.t} ${l.what}`) };
    return o;
  });
  // 演不了（同事在忙）：晚點再試，不算演過
  await fresh();
  const bz = await page.evaluate(async () => {
    const g = window.__game, p = g.shift.pace, tries = [], real = globalThis.__playScene; g.shift.police.patrols = []; g.shift.bossTimer = 1e9; p.bossTimes = 2; g.shift.errandCd = 1e9; // bossTimes：襄理這一班出來過 2 次了，不會再拿他墊檔
    globalThis.__playScene = async (id) => { tries.push([id, +p.now.toFixed(1)]); return 'busy'; };
    for (let i = 0; i < 1200 && tries.length < 6; i++) { g.advance(0.1, 0.1); if (p.plan?.some((x) => x.type !== 'scene')) p.plan = p.plan.filter((x) => x.type === 'scene'); /* 換到荒唐事件會占住舞台，這裡只看對手戲 */ await 0; await 0; if (g.shift.svc) { const c = g.shift.svc.customer; g.shift.react.k.endService({}); c.pos.set(0, 0, -11.8); } }
    globalThis.__playScene = real; return { tries, played: p.played ?? [], seen: Object.keys(p.story.seen), kept: tries[0] && p.plan.some((x) => x.id === tries[0][0]) };
  });
  check('對手戲回 busy：隔 5 秒左右再試，第 5 次換別段，不算演過', bz.tries.length === 6 && bz.tries.slice(1, 4).every((x, i) => x[0] === bz.tries[0][0] && x[1] - bz.tries[i][1] >= 4.9) && bz.tries[4][0] !== bz.tries[0][0] && !bz.played.length && !bz.seen.length && bz.kept, JSON.stringify(bz));
  // 快打烊才請警察來陪客人：員警還是會到，整班收得掉（以前會卡在窗口，永遠走不到軋帳）
  const late = await page.evaluate(async () => {
    const g = window.__game, s = g.shift; for (let k = 0; k < 4 && !s.svc?.arrived; k++) { s.debugArch('uncle', { who: '開計程車的大哥' }); g.advance(7); } if (!s.svc?.arrived) return { arrived: false };
    s.svc.event.cat = '關懷提問與阻詐'; s.police.job = null; s.police.calls = []; s.minutes = 15 * 60 + 29; const asked = s.police.phone(s.svc);
    for (let i = 0; i < 90 && s.phase !== 'audit'; i++) { g.advance(1, 0.05); await new Promise((r) => setTimeout(r, 20)); }
    return { asked, phase: s.phase };
  });
  check('打烊前一分鐘請警察來：會到，走得到軋帳', late.asked && late.phase === 'audit', JSON.stringify(late));
  await fresh();
  check('沒事的時候小事可以來', r.free === 1); check('荒唐事件開始，主舞台有人了', /^absurd:robber/.test(r.stage), r.stage);
  check('大事進行時，跑腿、家屬、巡視、衝刺哥、襄理唸人都先等', Object.values(r.whileBig).every((x) => x <= 0), r.whileBig);
  check('大事進行時，閒聊和 2 號叫號收聲，警察照樣講', r.quietC && r.call2 && !r.police);
  check('家屬排太久就取消', r.familyGaveUp >= 40 && r.familyGaveUp <= 50, `${r.familyGaveUp} 秒`); check('襄理因為你鬧事出來：最多等 40 秒，還是會來', r.ladderWent >= 36 && r.ladderWent <= 44, `${r.ladderWent} 秒`);
  check('大事進行時你照樣丟得了東西、叫得到號', r.threw && r.called); check('因為你鬧事來的警察不擋', r.policeCame === 'report', r.policeCame ?? '沒來');
  check('大事結束後喘息 20～35 秒', r.rest >= 19.5 && r.rest <= 35, `${r.rest} 秒`); check('喘息的時候跑腿、巡視、家屬都不來', r.inRest.every((x) => x < 1), r.inRest);
  check('喘息完小事才來', r.firstSmall !== null && r.firstSmall >= r.rest - 0.6, `${r.firstSmall} 秒${r.stuck ? JSON.stringify(r.stuck) : ''}`);
  // 你在鬧也算大事
  await fresh();
  const c = await page.evaluate(() => {
    const g = window.__game, s = g.shift, p = s.pace, adv = (t) => g.advance(t, 0.1), o = {}; s.police.patrols = []; p.plan = []; if (s.react.rage) s.react.rage.off = true; adv(1); // 這裡只量你自己鬧：客人跟著發作的話，要等他鬧完才算結束（那種喘息在下面整班的檢查裡量）
    for (let i = 0; i < 3; i++) { s.ledger.log('throw_hit', '測試', { who: 'x' }); adv(1); } o.on = p.on; o.errand = s.ok('errand');
    let n = 0; while (p.on === 'riot' && n++ < 400) { p.plan = []; adv(0.1); } o.end = n / 10; o.rest = +(p.restAt - p.now).toFixed(1); return o;
  });
  check('你連續亂丟算一件大事，不會再派事過來', c.on === 'riot' && c.errand === 0, c); check('鬧完也要喘息', c.rest >= 19.5 && c.end >= 5 && c.end < 25, c);
  // 襄理巡視是墊檔的：還沒湊到 3 段對手戲，時間剛剛好就不排，寬裕才排
  await fresh();
  const bp = await page.evaluate(() => {
    const g = window.__game, s = g.shift, p = s.pace, o = {}; if (s.react.daily?.help) s.react.daily.help.aceOff = true; g.advance(1, 0.1); s.police.patrols = []; // 珮珮姐迴光返照會訂走一分鐘，墊檔的巡視本來就要讓：這裡只量時間夠不夠
    const clock = s.absurd.names.includes('clock') ? 34 : 0, need = 17 + 35 + 60 + 45 + 60; // 巡視＋喘息＋兩段對手戲
    for (const [k, more] of [['tight', 10], ['roomy', 60]]) {
      const sc = (id, final) => ({ type: 'scene', id, sec: 60, w: 1, heat: 1, got: true, final });
      s.minutes = 15 * 60 + 30 - (need + 24 + clock + more) / s.secPerMin; p.restAt = 0; p.on = null; p.hold = null; p.played = ['演過一段']; p.item = null; p.plan = [{ type: 'boss', id: '襄理巡視', sec: 17, heat: 1.5 }, sc('甲'), sc('乙', true)];
      g.advance(0.1, 0.1); o[k] = p.plan.some((x) => x.type === 'boss'); o[k + 'Scenes'] = p.plan.filter((x) => x.type === 'scene').length; o[k + 'On'] = p.on;
    }
    if (!o.roomy) o.why = { log: p.log.map((x) => `${x.t} ${x.what}`), item: p.item?.id, rest: +(p.restAt - p.now).toFixed(1), left: +p.left.toFixed(1), clock, small: p.small, hold: p.hold?.k, rage: s.react.rage?.list.map((r) => r.mode), ace: !!s.react.daily?.help?.ace }; // 沒排到：印出是誰把它拿掉
    return o;
  });
  check('只演過 1 段、時間剛好：巡視讓給對手戲；時間寬裕：巡視照排', !bp.tight && bp.roomy && bp.tightScenes === 2 && bp.roomyScenes === 2, bp);
  // 壓軸早早演完、節目單空了：最後兩分半鐘補一段短的；已經 3 段、或離打烊還久，就不補對手戲
  await fresh();
  const fl = await page.evaluate(() => {
    const g = window.__game, s = g.shift, p = s.pace, o = {}; if (s.react.daily?.help) s.react.daily.help.aceOff = true; g.advance(1, 0.1); s.police.patrols = []; /* 珮珮姐迴光返照會訂走一分鐘，跟上面那條一樣先關掉 */ if (s.absurd.names.includes('clock')) s.absurd.names = s.absurd.names.filter((n) => n !== 'clock');
    for (const [k, left, n] of [['late', 130, 2], ['full', 130, 3], ['early', 220, 2], ['noRoom', 60, 2]]) {
      s.minutes = 15 * 60 + 30 - left / s.secPerMin; p.restAt = 0; p.on = null; p.hold = null; p.item = null; p.plan = []; p.played = ['甲', '乙', '丙', '丁'].slice(0, n);
      g.advance(0.1, 0.1); o[k] = p.plan.map((x) => [x.type, x.sec, !!x.final]);
      if (k === 'late' && !o.late.length) o.why = { on: p.on, small: p.small, run: p.run?.id, item: p.item?.id, rest: +(p.restAt - p.now).toFixed(1), left: +p.left.toFixed(1), job: s.police.job?.type, boss: s.bossState, rage: s.react.rage?.list.map((r) => r.mode), names: s.absurd.names, prev: p.prev, log: p.log.map((x) => `${x.t.toFixed(1)} ${x.what}`) }; // 沒補：印出當時場上在演什麼
    }
    return o;
  });
  check('節目演完還剩兩分鐘：補一段短的壓軸；演過 3 段（只能墊襄理巡視）、離打烊還久、時間不夠都不補對手戲', fl.late.length === 1 && fl.late[0][0] === 'scene' && fl.late[0][1] <= 106 && fl.late[0][2] && fl.full.every((x) => x[0] === 'boss') && !fl.early.length && !fl.noRoom.length, fl);
  // 指定事件的網址照舊
  await fresh('&absurd=robber');
  const f = await page.evaluate(() => { const g = window.__game, s = g.shift; g.advance(4, 0.1); return { on: s.absurd.active.map((e) => e.name), off: s.pace.off, ok: s.ok('errand') }; });
  check('?absurd=robber 照舊：3 秒後就來，節奏總管不插手', f.on.includes('robber') && f.off && f.ok === 1, f);
  check('沒有 JS 錯誤（規則）', errors.length === 0, errors.slice(0, 3)); await page.context().close();
}

// ---------- 跨班：故事線接得起來、上一班出過的不出（只看抽籤，不演） ----------
if (want('story')) {
  const page = await (await browser.newContext({ viewport: { width: 200, height: 120 } })).newPage();
  await page.addInitScript(FAKE);
  await page.goto(`${base}?shot=play&quality=low`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.pace && window.__game.shift.absurd, null, { timeout: 90000 });
  const days = await page.evaluate(async (D) => {
    const g = window.__game, out = []; localStorage.removeItem('guiyuan.story'); window.requestAnimationFrame = () => 0; g.renderer.render = () => {};
    for (let d = 0; d < 24; d++) {
      g.startShift(); const s = g.shift; while (!s.pace || !s.absurd) await new Promise((r) => setTimeout(r, 5));
      g.advance(0.2, 0.1); const p = s.pace, plan = p.plan.map((x) => ({ type: x.type, id: x.id, arc: x.arc, final: !!x.final, slot: x.slot, w: x.w })), carry = [...p.story.carry], open = plan.filter((x) => x.type === 'scene').every((x) => (D.find((y) => y.id === x.id).needs ?? []).every((f) => s.scenes.flags.has(f)));
      // 當作全部演完：照劇本設旗標、下一段下一班再來
      p.played = []; for (const x of plan.filter((y) => y.type === 'scene')) {
        const me = D.find((y) => y.id === x.id), next = D[D.indexOf(me) + 1]; p.story.seen[x.id] = (p.story.seen[x.id] ?? 0) + 1; p.played.push(x.id); p.story.last = p.played; p.story.carry = p.story.carry.filter((c) => c !== x.id);
        if (next?.arc && next.arc === me.arc && next.needs) { for (const f of next.needs) s.scenes.flags.add(f); s.scenes.later.push({ after: 1, scene: next.id }); }
        if (/^(mama_boy|realtor|mlm|trainer|taipei|tainan)$/.test(x.id)) s.scenes.flags.add({ mama_boy: 'mama_met' }[x.id] ?? x.id + '_met');
      }
      const sp = p.story; const i = p.plan; p.plan = []; g.advance(0.1, 0.1); p.plan = i; localStorage.setItem('guiyuan.story', JSON.stringify({ ...sp, flags: [...s.scenes.flags] }));
      out.push({ plan, carry, open });
    }
    return out;
  }, SCENES);
  const ids = days.map((d) => d.plan.filter((x) => x.type === 'scene').map((x) => x.id)), ab = days.map((d) => d.plan.filter((x) => x.type === 'absurd').map((x) => x.id));
  check('每班剛好 3 段對手戲（說好會再來的也算在裡面）', ids.every((x) => x.length === 3), ids.map((x) => x.length).join(' '));
  check('每班 1～2 件荒唐事件', ab.every((x) => x.length >= 1 && x.length <= 2), ab.map((x) => x.length).join(' '));
  check('上一班出過的這一班不出', ids.slice(1).every((x, i) => !x.some((y) => ids[i].includes(y))) && ab.slice(1).every((x, i) => !x.some((y) => ab[i].includes(y))));
  check('每班組合都不同', new Set(ids.map((x) => [...x].sort().join())).size === ids.length);
  check('要等旗標的，旗標到了才出', days.every((d) => d.open));
  check('同一條故事線一班只排一段', days.every((d) => { const a = d.plan.map((x) => x.arc).filter(Boolean); return new Set(a).size === a.length; }));
  check('說好會再來的，下一班就出現', days.slice(1).every((d) => !d.carry.length || d.plan.some((x) => d.carry.includes(x.id))));
  check('壓軸排最後一個；「打烊前」的劇本一定是壓軸', days.every((d) => d.plan.at(-1).final && d.plan.every((x) => x.slot !== 'closing' || x.final)));
  const seen = new Set(ids.flat()); check('24 班看得到大部分劇本', seen.size >= 35, `${seen.size}/${SCENES.length} 段`);
  await page.context().close();
}

// ---------- 整班 ----------
if (want('shift')) {
  const rs = from ? JSON.parse(fs.readFileSync(from)) : await pool(Array.from({ length: runs }, (_, i) => [i % 2 ? 'wild' : 'calm', i + 1]), async ([m, n]) => { const r = await run(browser, base, m, n, { setup: process.env.FAKE ? FAKE : null }); const s = score(r); console.log(`  ${m} #${n}：${r.len} 秒，辦 ${r.served} 位　${s.big.map((b) => `${b.k}@${b.a.toFixed(0)}-${b.b.toFixed(0)}`).join(' ')}${r.errors.length ? '　錯誤：' + r.errors.slice(0, 2).join('｜') : ''}`); return r; });
  rs.sort((a, b) => (a.mode > b.mode ? 1 : a.mode < b.mode ? -1 : a.seed - b.seed));
  if (json) fs.writeFileSync(json, JSON.stringify(rs)); if (svgOut) fs.writeFileSync(svgOut, svg(rs, `改之後：10 局的時間軸${process.env.FAKE ? '（對手戲是假的）' : ''}`));
  const calm = rs.filter((r) => r.mode === 'calm'), S = calm.map(score), cause = (k) => /^(chaos|police|boss|family)/.test(k);
  // 正常辦的玩家不丟東西：荒唐事件途中的「混亂」是事件自己造成的（踩到硬幣滑倒），算同一件
  // 你在鬧的時候警察和襄理會一起來，那是同一件事；除此之外不准疊
  // 襄理走階梯（log 有 ladder）和有人報警的員警都是你惹來的，有因果的不擋
  // 奧客衝進櫃檯（rage）也會把襄理叫出來：發作前後 20 秒內出來的算同一件
  const raged = (r, y) => (r.ledger ?? []).some(([k]) => /^rage_/.test(k)) && y.k === 'boss' && !r.log.some((x) => x.what === '襄理巡視' && Math.abs(x.t - y.a) < 3);
  const caused = (r, y) => raged(r, y) || y.k === 'police:report' || (y.k === 'boss' && r.log.some((x) => x.what === 'ladder' && Math.abs(x.t - y.a) < 3));
  const bad = rs.flatMap((r) => { const b = score(r).big; return b.flatMap((x, i) => b.slice(i + 1).filter((y) => y.a < x.b - 1 && !(cause(x.k) && cause(y.k)) && !caused(r, y) && y.k !== 'police:assist' && !(r.mode === 'calm' && x.k.startsWith('absurd') && y.k === 'chaos') && !(r.mode === 'wild' && (cause(x.k) || cause(y.k)))).map((y) => `${r.mode}#${r.seed} ${x.k}＋${y.k}@${y.a.toFixed(0)}`)); });
  check('主舞台一次只有一件大事（你鬧出來的除外）', bad.length === 0, bad.slice(0, 5).join('、'));
  // 喘息：對手戲和荒唐事件開始的時候，離上一件大事收場多久。撥鐘跟著 15:29 走，不算；你自己請來處理客人的警察算辦業務，走了 5 秒就可以（pacing.js 從 8 秒改成 5 秒）
  const gaps = S.flatMap((s) => s.big.flatMap((x, i) => (i && /^(scene|absurd)/.test(x.k) && x.k !== 'absurd:clock' ? [{ k: x.k, after: s.big[i - 1].k, g: +(x.a - Math.max(...s.big.slice(0, i).map((y) => y.b))).toFixed(1) }] : [])));
  const called = gaps.filter((g) => g.after === 'police:assist'), other = gaps.filter((g) => g.after !== 'police:assist'), G = other.map((g) => g.g);
  check('正常辦：開戲前至少喘息 19 秒', G.length > 0 && G.every((g) => g >= 19), `${G.length} 次，最短 ${Math.min(...G)}、中位數 ${median(G)}、最長 ${Math.max(...G)} 秒`);
  check('正常辦：你請來的警察走了 5 秒以上才開戲', called.every((g) => g.g >= 5), called.map((g) => g.g).join(' ') || '沒遇到');
  const num = (k) => S.map((s) => s.big.filter((b) => b.k.startsWith(k)).length);
  const storm = num('chaos'); check('正常辦：一班最多 3 段對手戲（奧客發作也占舞台，抵一段；最少 2 段）', num('scene').every((n, i) => n <= 3 && n >= 2 && n + storm[i] >= 3), num('scene').map((n, i) => `${n}+${storm[i]}`).join(' ')); check('正常辦：一班 1～3 件荒唐事件（含撥鐘）；0 件只能是排不下、照規則先砍', num('absurd').every((n, i) => n <= 3 && (n >= 1 || calm[i].log.some((x) => /^(robber|goat|vault|boba|coins|temple) .*(砍掉|不夠)/.test(x.what)))), num('absurd').join(' '));
  check('打烊前 2 分鐘內有一件大事', S.every((s, i) => { const end = 594; return s.big.some((b) => /^(scene|absurd|chaos)/.test(b.k) && b.b > end - 120); }), S.map((s) => Math.max(...s.big.filter((b) => /^(scene|absurd|chaos)/.test(b.k)).map((b) => b.b)).toFixed(0)).join(' ') + '（15:30 是第 594 秒）');
  // 你自己請來的警察算辦業務，不算大事（下午茶吃到一半他剛好到，那是你叫來的）；奧客突然發作時已經在場的小事收不回去，也不算
  const during = S.map((s) => s.small.reduce((n, x) => n + s.big.filter((b) => b.k !== 'police:assist' && !(b.k === 'chaos' && x.a < b.a)).reduce((m, b) => m + Math.max(0, Math.min(x.b, b.b) - Math.max(x.a, b.a)), 0), 0));
  check('大事進行時幾乎沒有小事（每局不到 15 秒）', during.every((n) => n < 15), during.map((n) => n.toFixed(1)).join(' '));
  check('有玩到結局', rs.every((r) => r.ending), rs.filter((r) => !r.ending).length); check('沒有 JS 錯誤（整班）', rs.every((r) => !r.errors.length));
  const T = { 全部: table(rs), 正常辦: table(calm), 邊辦邊鬧: table(rs.filter((r) => r.mode === 'wild')) };
  console.log(`\n| 項目 | 全部 | 正常辦 | 邊辦邊鬧 |\n|---|---|---|---|`); for (const k of Object.keys(T.全部)) console.log(`| ${k} | ${T.全部[k]} | ${T.正常辦[k]} | ${T.邊辦邊鬧[k]} |`);
}
await browser.close();
console.log(fail ? `\n${fail} 項沒過` : '\n全部通過'); process.exit(fail ? 1 : 0);
