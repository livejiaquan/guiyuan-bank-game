// 不能辦的那幾種（verdict.js）在真的遊戲裡走一次：退件＝算對、算辦完一位；照樣核准＝之後有後果；沒帶證件的會拿著證件回來。
// 三頁同時跑，大約一分鐘。node tools/decide-test.mjs [url]　ONLY=lend,frozen,noid,docs,scam,assist,again,desk,queue,number 只跑哪幾樣
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let ok = 0, bad = 0; const errs = [];
const check = (name, pass, info = '') => { pass ? ok++ : bad++; console.log(`${pass ? '✓' : '✗'} ${name}${pass || info === '' ? '' : '　' + JSON.stringify(info)}`); };
async function open() {
const page = await browser.newPage({ viewport: { width: 200, height: 120 } });
page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errs.push(e.stack.slice(0, 300)); });
await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 5; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
await page.goto(`${url}?shot=play&quality=low&absurd=none&greet=off&rage=off`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift?.react?.daily, null, { timeout: 90000, polling: 200 });
await page.evaluate(() => {
  const g = window.__game; g.renderer.render = () => {};
  window.T = {
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    async go(sec, each) { let t = 0; while (t < sec) { g.advance(0.1, 1 / 20); t += 0.1; if (each?.()) break; if (Math.round(t * 10) % 10 === 0) await T.sleep(8); } return t; },
    async fresh() { g.startShift(); for (let i = 0; i < 300 && !(g.shift.react.daily && g.shift.pace); i++) await T.sleep(20); await T.go(1); g.shift.pace.off = true; const s = g.shift; s.bossTimer = 1e9; s.nextArrival = 1e9; for (const c of [...s.crowd.list]) s.crowd.remove(c); return s; }, // 只留這一位，別的事都先不要來
    stamp(s, kind) { if (s.held?.kind !== kind) { s.hover = { id: kind }; g.player.onAction('use'); } s.hover = { id: 'form' }; g.player.onAction('use'); s.hover = null; },
    flaw(s, kind, id) { const v = s.svc; v.fault = s.deck.paper.fault(kind, id); v.flaw = kind; v.flawState = 'hidden'; if (kind === 'form') { v.paper = s.deck.book.paperOf({ biz: v.event.biz, amount: v.event.amount, flaw: id, who: v.who }); v.fault.wrong = v.paper.wrong; } },
    goal: () => document.getElementById('goal').textContent.trim(),
    use(s, id) { s.hover = id ? { id } : null; g.player.onAction('use'); s.hover = null; },
    led: (s, re) => s.ledger.timeline.filter((e) => re.test(e.kind)).map((e) => `${e.kind}｜${e.text}`),
  };
});
return page;
}
const PICK = { lend: /借他收網拍/, frozen: /變警示凍結/, noid: /不用帶證件/, docs: /訃聞就可以領/, scam: /裝潢啦/ };
const first = await open(), ids = await first.evaluate(async () => { const m = {}; for (const e of window.__game.shift.deck.events) if (!e.protected || e.cat === '關懷提問與阻詐') (m[e.cat] ??= []).push(e.id); return m; });
const { openingLineFor } = await import('../src/game/events.js'); const fs = await import('node:fs');
const { dressAll } = await import('../src/game/casebook.js'), { warmUp } = await import('../src/game/daily-people.js');
const raw = dressAll(warmUp(JSON.parse(fs.readFileSync(new URL('../public/data/events.json', import.meta.url), 'utf8')).events)), all = new Set(Object.values(ids).flat());
const idFor = (k) => raw.find((e) => all.has(e.id) && e.arch !== 'grandma' && !/眼眶|快哭/.test(e.emo) && PICK[k].test(e.open ?? openingLineFor(e)))?.id;

async function decide(page, k) {
  const id = idFor(k); if (!id) return check(`${k}：找得到這種客人`, false);
  const r = await page.evaluate(async ({ id, k }) => {
    let s = await T.fresh(), c = s.debugArch(null, { id }); await T.go(2.5); const n0 = s.s.served, said = [...s.director.heard].some((t) => t === c.event.open || /借他收|警示|證件|兄弟|裝潢/.test(t)), out = { id, verdict: s.svc?.verdict?.id, said, card: !!s.svc?.items.idcard };
    T.stamp(s, 'reject_stamp'); await T.go(9); out.no = { served: s.s.served - n0, led: T.led(s, /^(declined|reject|reject_spite|scam_stopped|bad_ok)/), gone: s.svc?.customer !== c };
    if (k === 'noid') { const num = c.number; await T.go(60, () => s.crowd.list.some((x) => x.number === num && x !== c)); const b = s.crowd.list.find((x) => x.number === num && x !== c); out.back = !!b && b.voice === c.voice && b.born.seed === c.born.seed; if (b) { await T.go(25, () => b.state === 'waiting'); window.__game.player.onAction('quick:call'); out.first = s.svc?.customer === b; await T.go(25, () => s.svc?.arrived); await T.go(1); out.again = { verdict: s.svc?.verdict?.id ?? null, card: !!s.svc?.items.idcard }; } }
    s = await T.fresh(); c = s.debugArch(null, { id }); await T.go(1); if (s.svc.steps.includes('stamp')) s.svc.stepIndex = s.svc.steps.indexOf('stamp'); T.stamp(s, 'stamp'); await T.go(1);
    if (s.svc) { s.svc.stepIndex = s.svc.steps.length - 1; if (s.step !== 'stamp') { s.hover = { id: 'customer' }; window.__game.player.onAction('use'); } } await T.go(75, () => T.led(s, /^bad_ok_late/).length); out.yes = { led: T.led(s, /^(bad_ok|scam_stopped)/), gone: s.svc?.customer !== c }; return out;
  }, { id, k }).catch((e) => ({ err: String(e.message).slice(0, 400) }));
  if (r.err) return check(`${k} 跑完`, false, r.err);
  check(`${k}：他有把那句話講出來，判定是不辦`, r.verdict === k && r.said, r);
  check(`${k}：蓋退件＝做對，算辦完一位，不會記「單子沒問題」`, r.no.served === 1 && r.no.gone && r.no.led.some((x) => /^declined/.test(x)) && !r.no.led.some((x) => /^reject_spite/.test(x)), r.no);
  check(`${k}：蓋核准＝當場記下來，之後後果找上門`, r.yes.gone && r.yes.led.some((x) => /^bad_ok｜/.test(x)) && r.yes.led.some((x) => /^bad_ok_late/.test(x)) && !r.yes.led.some((x) => /^scam_stopped/.test(x)), r.yes);
  if (k === 'noid') check('沒帶證件：桌上沒有證件，回去拿了會回來，同一個人、同一張號碼、先叫到他，這次可以辦', !r.card && r.back && r.first && r.again?.card && !r.again.verdict, r);
}
// 桌上的事：一次帶好幾張、寫錯一個字、螢幕／單子／提示同一份資料、叫號的空檔、珮珮姐坐在凳子上
async function desk(page) {
  const r = await page.evaluate(async () => {
    const out = {}; let s = await T.fresh(), c = s.debugArch(null, { id: 'N14' }); await T.go(2); s.svc.stepIndex = s.svc.steps.indexOf('stamp');
    let n = 0, kept = 0; while (s.step === 'stamp' && n < 12) { T.stamp(s, 'stamp'); n++; if (n === 3) { await T.go(0.2); window.__game.player.onAction('throw'); } await T.go(0.8); if (s.step === 'stamp' && s.held?.kind === 'stamp') kept++; } out.sheets = { n, kept, held: s.held?.kind ?? null, step: s.step };
    s = await T.fresh(); c = s.debugArch(null, { id: 'N01' }); await T.go(2); const v = s.svc; T.flaw(s, 'form', 'name'); v.stepIndex = v.steps.indexOf('stamp'); const n0 = s.s.served;
    s.hover = { id: 'form' }; window.__game.player.onAction('use'); const look = !!s.look; await T.go(2.2); out.typo = { look, seen: v.flawState, wrong: v.paper.wrong }; T.stamp(s, 'reject_stamp'); await T.go(7); Object.assign(out.typo, { served: s.s.served - n0, led: T.led(s, /^(reject|flaw)/) });
    s = await T.fresh(); s.debugArch(null, { id: 'N01' }); await T.go(2); out.same = { hud: document.getElementById('taskTitle').textContent, paper: s.svc.paper.num, bal: s.svc.acct.balance, perf: s.s.perf };
    s.svc.steps = ['give']; s.svc.stepIndex = 0; s.hover = { id: 'customer' }; window.__game.player.onAction('use'); await T.go(1); out.same.perfAfter = s.s.perf;
    const P = s.coworker; s.peipei.state = 'phone'; P.setAction('phone'); await T.go(2); out.pp = { a: P.action, h: P.sitHeight, z: +P.group.position.z.toFixed(2) }; P.setAction('clap'); await T.go(1.5, () => P.action !== 'clap' || (!P.sitHeight && P.group.position.z < 0.95)); out.pp2 = { a: P.action, h: P.sitHeight, z: +P.group.position.z.toFixed(2) }; return out;
  }).catch((e) => ({ err: String(e.message).slice(0, 500) }));
  if (r.err) return check('桌上的事跑完', false, r.err);
  check('一次帶七張：蓋七下才往下一步', r.sheets.n === 7 && r.sheets.step !== 'stamp', r.sheets);
  check('一次帶七張：中間章留在手上；蓋到一半把章丟出去，最後一張蓋完還是會自己放回去', r.sheets.kept === 5 && !r.sheets.held, r.sheets);
  check('寫錯一個字：點單子看得出來，退件算對、算辦完一位', r.typo.look && r.typo.served === 1 && r.typo.led.some((x) => /戶名寫成/.test(x)), r.typo);
  check('提示、單子、戶頭是同一份資料；協銷不會辦一辦自己跳', /28,400/.test(r.same.hud) && /28,400/.test(r.same.paper) && r.same.perf === r.same.perfAfter, r.same);
  check('珮珮姐在位子上是坐著的；要站起來的動作就站在凳子前面', r.pp.a === 'sit_phone' && r.pp.h > 0.5 && Math.abs(r.pp.z - 1.25) < 0.06 && r.pp2.a === 'clap' && !r.pp2.h && r.pp2.z < 0.95, r);
}
// 攔詐騙：提早打一次電話就算數；單子先辦完他留在窗口等警察；醒過來、道謝才走。同一班第二位不重複同一套話
async function assist(page) {
  const id = idFor('scam'); const r = await page.evaluate(async (id) => {
    const s = await T.fresh(), out = [], g = window.__game;
    for (let k = 0; k < 2; k++) {
      s.debugArch(null, { id }); const c = s.svc.customer, v = s.svc; await T.go(2); const n0 = s.s.served, had = v.steps.includes('phone');
      s.hover = { id: 'phone' }; g.player.onAction('use'); s.hover = null; const o = { had, left: v.steps.includes('phone'), called: !!v.policeAsked };
      v.stepIndex = v.steps.indexOf('stamp'); T.stamp(s, 'reject_stamp'); await T.go(1); o.wait = !!v.waitPolice && s.svc === v;
      let bow = false, tt = 0; o.t = Math.round(await T.go(60, () => { tt += 0.1; if (v.phoneSmashed) o.come ??= Math.round(tt); bow ||= c.person.action === 'bow'; const W = s.react.stall; if (W.open) { const i = W.list.findIndex((x) => !x[4]); (o.said ??= []).push(W.list[i][1]); W.pick(i); } return s.svc !== v; })); o.free = !s.svc && !/leaving|gone/.test(c.state); /* 窗口先還給你，他在旁邊打電話 */ o.side = Math.round(await T.go(45, () => { bow ||= c.person.action === 'bow'; return /leaving|gone/.test(c.state) || !s.crowd.list.includes(c); })); o.bow = bow; await T.go(2);
      o.served = s.s.served - n0; o.gone = /leaving|gone/.test(c.state) || !s.crowd.list.includes(c); out.push(o); await T.go(12);
    }
    return { out, thanks: s.director.heard.has('那我不領了。……差一點。謝謝你們。'), led: T.led(s, /^(scam_stopped|police_visit)/) };
  }, id).catch((e) => ({ err: String(e.message).slice(0, 500) }));
  if (r.err) return check('攔詐騙跑完', false, r.err);
  check('提早打一次電話就算數，不用再打第二次', r.out.every((o) => o.had && !o.left && o.called), r.out);
  check('單子先辦完，他留在窗口等；警察到了帶他到旁邊打電話、窗口先空出來；他道謝、鞠躬才走', r.out.every((o) => o.wait && o.free && o.bow && o.gone && o.served === 1) && r.thanks && !r.led.some((x) => /已經離開/.test(x)) && r.led.filter((x) => /^scam_stopped/.test(x)).length === 2, r);
  check('留他的話，同一班第二位跟第一位不重複', !r.out[1].said?.some((t) => r.out[0].said?.includes(t)) && r.out[0].said?.length === 2, r.out.map((o) => o.said));
  check('掛電話 15 秒內警察站到窗口，24 秒內窗口就空出來，同一班第二位更快', r.out.every((o) => o.come <= 15 && o.t <= 24) && r.out[1].t < r.out[0].t, r.out.map((o) => [o.come, o.t, o.side]));
}
// 再上一班：第一位、珮珮姐開頭講的都要換；點珮珮姐、點襄理一定有反應
async function again(page) {
  const r = await page.evaluate(async () => {
    const g = window.__game, out = [], poke = {};
    for (let k = 0; k < 4; k++) {
      g.startShift(); for (let i = 0; i < 300 && !(g.shift.react.daily && g.shift.pace); i++) await T.sleep(20); const s = g.shift, said = [], sub = s.voice.subtitle; s.pace.off = true; s.nextArrival = 1e9;
      s.voice.subtitle = (who, text, ...a) => { if (/珮珮|襄理/.test(who ?? '')) said.push(text); return sub(who, text, ...a); };
      await T.go(3); g.player.onAction('quick:call'); await T.go(1); const e = s.svc?.event; await T.go(110); out.push({ first: e?.cas ?? e?.core, id: e?.id, said });
      if (k === 0) { for (const id of ['coworker', 'boss']) { const p = s[id], look = []; const was = p.lookAt.bind(p); p.lookAt = (v) => { if (v) look.push(1); return was(v); }; const n = said.length, a0 = p.action; s.hover = { id }; g.player.onAction('use'); s.hover = null; poke[id] = { look: look.length, was: a0, now: p.action }; await T.go(4); poke[id].said = said.length - n; } }
    }
    return { out, poke };
  }).catch((e) => ({ err: String(e.message).slice(0, 500) }));
  if (r.err) return check('再上一班跑完', false, r.err);
  const pairs = r.out.slice(1).map((o, i) => [r.out[i], o]);
  check('再上一班：第一位跟上一班不一樣', pairs.every(([a, b]) => a.first && a.first !== b.first), r.out.map((o) => `${o.first}(${o.id})`));
  check('再上一班：珮珮姐、襄理開頭講的跟上一班不重複', pairs.every(([a, b]) => !b.said.some((t) => a.said.includes(t))) && r.out.every((o) => o.said.length), r.out.map((o) => o.said));
  check('點珮珮姐、點襄理一定有反應', ['coworker', 'boss'].every((k) => r.poke[k].look && (r.poke[k].said || r.poke[k].now !== r.poke[k].was)), r.poke);
}
// 看出問題：第一次教、之後不講答案；判錯他會回來；詐騙要跟他說話拖到警察進門
async function judge(page) {
  const r = await page.evaluate(async () => {
    const out = {}, at = async (s, id) => { s.debugArch(null, { id }); await T.go(2); s.svc.stepIndex = s.svc.steps.indexOf('stamp'); }; localStorage.removeItem('guiyuan.taught'); let s = await T.fresh(); s.s.served = 2; /* 前兩位手把手帶，第三位起才放手 */ await at(s, 'N01'); T.flaw(s, 'form', 'digits');
    await T.go(0.3); const g0 = T.goal(); T.use(s, 'form'); await T.go(2.2); out.first = { goal: g0, state: s.svc.flawState, after: T.goal() };
    s = await T.fresh(); s.s.served = 2; await at(s, 'N01'); T.flaw(s, 'form', 'sum'); await T.go(0.3); const a = [T.goal()]; T.use(s, 'form'); await T.go(3); a.push(T.goal()); out.second = { state: s.svc.flawState, goals: a };
    s.deck.paper.drop(s); T.stamp(s, 'stamp'); await T.go(0.5); out.quiet = [...document.querySelectorAll('.toast, .pop')].map((x) => x.textContent).filter((t) => /沒看出來|塗改|瑕疵|異常|帳務/.test(t)); const wrong = s.svc.fault.wrong, who = s.svc.customer.number, seed = s.svc.customer.born.seed; s.svc.stepIndex = s.svc.steps.length - 1; T.use(s, 'customer'); if (s.svc) { s.svc.stepIndex = 99; s.svc.waitPolice = false; } await T.go(60, () => T.led(s, /^flaw_back/).length); const b = s.crowd.list.find((x) => x.number === who && x.event.back); out.missed = { wrong, led: T.led(s, /^flaw/), back: !!b && b.born.seed === seed, open: b?.event.open };
    s = await T.fresh(); s.s.served = 2; await at(s, 'N01'); s.svc.flaw = null; await T.go(0.3); const c = [T.goal()]; T.use(s, 'form'); await T.go(3); c.push(T.goal()); out.clean = c; return out;
  }).catch((e) => ({ err: String(e.message).slice(0, 500) }));
  if (r.err) return check('看出問題跑完', false, r.err);
  check('第一次遇到有問題的單子：拿起來看，也不會先告訴你答案', r.first.state === 'hidden' && !/退件章|寫錯|不對/.test(r.first.after), r.first);
  check('蓋章以前不講答案：有問題和沒問題的單子，提示一模一樣', r.second.state === 'hidden' && JSON.stringify(r.second.goals) === JSON.stringify(r.clean), { flawed: r.second.goals, clean: r.clean });
  check('沒看出來：蓋了核准就講清楚哪裡不對；過幾分鐘他自己回來排隊', r.quiet.length === 1 && /沒看出來/.test(r.quiet[0]) && r.quiet[0].includes(r.missed.wrong) && r.missed.led.length === 2 && r.missed.back, r);
}
async function stall(page) {
  const id = idFor('scam'), r = await page.evaluate(async (id) => {
    const play = async (good) => {
      const s = await T.fresh(); s.deck.paper.teach('scam'); const c = s.debugArch(null, { id }); await T.go(2); s.svc.stepIndex = s.svc.steps.indexOf('phone'); await T.go(0.3); const o = { goal: T.goal(), step: document.getElementById('taskSteps').textContent, said: [], picks: 0 }; T.use(s, 'phone');
      o.t = await T.go(70, () => { const W = s.react.stall; if (W.open && good !== null) { /* null：從頭到尾不講話 */ const i = W.list.findIndex((x) => !!x[4] !== good); if (i >= 0) { o.said.push(W.list[i][1]); W.pick(i); o.picks++; } } return s.svc?.customer !== c; }); await T.go(1); if (!good) await T.go(50, () => T.led(s, /^scam_found/).length); o.led = T.led(s, /^(scam|bad_ok|police)/); return o;
    }; return { good: await play(true), bad: await play(false), mute: await play(null) };
  }, id).catch((e) => ({ err: String(e.message).slice(0, 500) }));
  if (r.err) return check('拖到警察進門跑完', false, r.err);
  check('教過一次以後：提示不說要打電話，讓你自己決定', !/通報|派出所|165/.test(r.good.goal + r.good.step), r.good);
  check('打完電話跟他說兩句話，警察進門、當面收尾', r.good.picks === 2 && r.good.t < 60 && r.good.led.some((x) => /^scam_stopped/.test(x)) && !r.good.led.some((x) => /已經離開/.test(x)), r.good);
  check('從頭到尾一句話都沒講：他也會走掉，不算攔到人', r.mute.picks === 0 && r.mute.led.some((x) => /^scam_walkout/.test(x)) && !r.mute.led.some((x) => /^scam_stopped/.test(x)), r.mute);
  check('把他趕走兩次：他自己走掉，之後派出所打來', r.bad.picks === 2 && r.bad.led.some((x) => /^scam_walkout/.test(x)) && r.bad.led.some((x) => /^scam_found/.test(x)) && !r.bad.led.some((x) => /^scam_stopped/.test(x)), r.bad);
}
async function queue(page) {
  const r = await page.evaluate(async () => { const out = {}; let s;
    const g = window.__game; g.startShift(); for (let i = 0; i < 300 && !(g.shift.react.daily && g.shift.pace); i++) await T.sleep(20); s = g.shift; s.pace.off = true; s.bossTimer = 1e9; await T.go(3);
    out.wait = []; out.near = 9; out.led = true; const spot = s.branch.anchors.custSpot;
    for (let k = 0; k < 7; k++) { if (s.svc) { s.svc.patience = 1; s.svc.steps = ['give']; s.svc.stepIndex = 0; s.svc.flaw = null; s.svc.verdict = null; s.svc.scamPhone = false; s.hover = { id: 'customer' }; g.player.onAction('use'); await T.go(0.2); }
      const was = s.crowd.list.filter((x) => /leaving/.test(x.state)); g.player.onAction('quick:call'); const w = await T.go(20, () => { if (s.svc) for (const o of was) if (o.person.group.parent && Math.hypot(o.pos.x - spot.x, o.pos.z - spot.z) < 1) out.near = Math.min(out.near, Math.hypot(o.pos.x - s.svc.customer.pos.x, o.pos.z - s.svc.customer.pos.z)); out.led &&= s.ledW === undefined || s.ledW === s.crowd.waiting.length || Math.abs(s.ledW - s.crowd.waiting.length) <= 1; return s.svc?.arrived; }); out.wait.push(+w.toFixed(1)); }
    return out;
  }).catch((e) => ({ err: String(e.message).slice(0, 500) }));
  if (r.err) return check('叫號跑完', false, r.err);
  const avg = r.wait.reduce((a, b) => a + b, 0) / r.wait.length; check(`叫號到走到窗口平均 ${avg.toFixed(1)} 秒（以前 8～10 秒）`, avg <= 6.5, r.wait);
  check('前一位還沒走，下一位不會疊上來', r.near > 0.55, r.near); check('窗口的燈跟左上角的等候人數一樣', r.led, r.led);
}
// 拿證件回來的人號碼還是原來那張：這張號碼整班只能是他的，不能被插隊的、換號的換走（日報、事件簿都是用號碼認人）
async function number(page) {
  const r = await page.evaluate(async () => {
    const out = {};
    const cast = async () => {
      const s = await T.fresh(), L = [0, 1, 2, 3].map(() => s.crowd.arrive()), [old, b, x, y] = L;
      s.crowd.remove(old); b.event = { ...b.event, back: true, type: 'same' }; b.number = old.number; for (const c of [x, y]) c.event = { ...c.event, type: 'other' }; // old 辦過、走了；b 是他又回來
      for (const c of [b, x, y]) { c.path = []; c.onArrive = null; c.state = 'waiting'; c.label = undefined; } return { s, b, x, y, num: old.number };
    };
    { const { s, b, x, y, num } = await cast(), own = {}, c = s.absurd.customer({ name: 'coins' }, { title: '存款', who: '聲音很大的大叔', arch: 'uncle', amount: '30 萬元' });
      c.path = []; c.onArrive = null; c.state = 'waiting'; for (const o of [x, y, c]) own[o.number] = 1; s.absurd.jump(c);
      out.jump = { num, back: b.number, uncle: c.number, all: [b, x, y, c].map((o) => o.number) }; out.jump.next = s.crowd.callNext() === c; s.peipei.state = 'phone'; }
    { const { s, b, x, y, num } = await cast(); s.crowd.wasType = 'same'; s.crowd.callNext(); out.swap = { num, back: b.number, all: [b, x, y].map((o) => o.number) }; }
    return out;
  }).catch((e) => ({ err: String(e.message).slice(0, 500) }));
  if (r.err) return check('號碼跑完', false, r.err);
  check('荒唐事件的客人插到最前面：下一個叫到他，但不會換走「拿證件回來」那位的舊號碼', r.jump.next && r.jump.back === r.jump.num && r.jump.uncle !== r.jump.num, r.jump);
  check('連著兩位辦同一類要換號時，也不會換走那張舊號碼', r.swap.back === r.swap.num, r.swap);
}
const JOBS = { ...Object.fromEntries(Object.keys(PICK).map((k) => [k, (p) => decide(p, k)])), desk, assist, again, queue, judge, stall, number }, todo = (process.env.ONLY?.split(',') ?? ['queue', 'judge', 'stall', 'again', 'assist', 'desk', 'number', ...Object.keys(PICK)]);
await Promise.all([0, 1, 2].slice(0, +(process.env.JOBS ?? 3)).map(async (i) => { const page = i ? await open() : first; while (todo.length) await JOBS[todo.shift()](page); }));
check('沒有錯誤', !errs.length, errs.slice(0, 3));
await browser.close(); console.log(`${ok} 過、${bad} 沒過`); process.exitCode = bad ? 1 : 0;
