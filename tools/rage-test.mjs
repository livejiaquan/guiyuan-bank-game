// 奧客發作（src/game/rage.js）和你先開口（greet.js）的檢查。遊戲時間自己推，不看畫面；分三頁同時跑，約一分鐘。
// node tools/rage-test.mjs [url]　ONLY=type,rule,aim,greet 只跑哪幾組
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', only = (process.env.ONLY ?? 'type,type2,rule,aim,greet').split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let ok = 0, bad = 0;
const check = (name, pass, info = '') => { pass ? ok++ : bad++; console.log(`${pass ? '✓' : '✗'} ${name}${info !== '' ? '　' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
async function open(q = '') {
  const page = await browser.newPage({ viewport: { width: 200, height: 120 } }); page.errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) page.errs.push(e.stack.slice(0, 300)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) page.errs.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 99; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${url}?shot=play&quality=low&absurd=none${q}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.greet && window.__game.shift.pace, null, { timeout: 90000, polling: 200 });
  await page.evaluate(() => {
    const g = window.__game; g.renderer.render = () => {};
    window.T = {
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      async fresh() { g.startShift(); for (let i = 0; i < 200 && !(g.shift.deck?.events?.length && g.shift.react.greet && g.shift.pace && g.shift.react.mayhem.world?.ready); i++) await T.sleep(20); await T.go(1); g.player.keys = {}; return g.shift; },
      // each 回傳 true 就停；計時器跟真的時間走，每秒讓它跑一下
      async go(sec, each) { let t = 0; while (t < sec) { g.advance(0.1, 1 / 20); t += 0.1; if (each?.(t)) break; if (Math.round(t * 10) % 10 === 0) await T.sleep(12); } return t; },
    };
  });
  return page;
}

async function types(list) {
  const page = await open('&greet=off');
  for (const type of list) {
    const r = await page.evaluate(async (type) => {
      const s = await T.fresh(), g = window.__game, R = s.react.rage, P = g.player; R.only = type;
      const c = s.debugArch('uncle'); await T.go(1); R.add(c, 2); const o = { max: 0, in: 0, stun: 0, long: 0, y: 0 }; let run = 0;
      o.sec = await T.go(150, (t) => {
        if (c.rage) o.max = Math.max(o.max, c.rage.lvl); o.in = Math.max(o.in, R.inside); if (P.stunT > 0) { o.stun += 0.1; run += 0.1; o.long = Math.max(o.long, run); } else run = 0;
        P.keys = t > 20 && t < 32 ? { s: t % 4 < 2, d: true } : {};
        return !s.crowd.list.includes(c);
      });
      return { ...o, sec: +o.sec.toFixed(0), stun: +o.stun.toFixed(1), end: c.rageEnd, left: R.list.length, stuck: s.crowd.list.filter((x) => x.pos.z > 0.68).length, y: c.pos.y, guard: s.react.guardBusy, kinds: [...new Set(s.ledger.timeline.map((e) => e.kind).filter((k) => /^rage/.test(k)))] };
    }, type);
    check(`${type}：鬧得起來、最後會離開`, r.max >= 3 && r.sec < 150 && !!r.end, r);
    check(`${type}：一次站不穩不超過 1.2 秒`, r.long <= 1.35, `最長 ${r.long.toFixed(1)}、合計 ${r.stun}`);
  }
  check('沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
}

const G = {
  type: () => types(['bomb', 'sly', 'victim']), type2: () => types(['leader', 'flop', 'runner']),
  async rule() {
    const page = await open('&greet=off'), run = (f) => page.evaluate(f);
    let r = await run(async () => { const s = await T.fresh(), R = s.react.rage; /* 大廳現在多半是好人：湊不到六個就從事件庫叫人來坐 */ for (const e of s.deck.events) { if (s.crowd.list.filter((c) => R.can(c)).length >= 6) break; if (e.protected || !/理直氣壯/.test(e.emo) || e.cat === '關懷提問與阻詐') continue; const c = s.crowd.arrive(e); c.path = []; c.onArrive = null; c.state = 'waiting'; c.pos.copy(c.seat.pos); } const L = s.crowd.list.filter((c) => R.can(c)).slice(0, 6); for (const c of L) { R.only = 'bomb'; c.path = []; c.state = 'waiting'; R.add(c, 2); c.rage.lvl = 3; c.rage.next = 0.2; } let m = 0; await T.go(30, () => { m = Math.max(m, R.inside, s.crowd.list.filter((c) => c.pos.z > 0.68 && c.rage?.mode !== 'exit' && !/leaving/.test(c.state)).length); return false; }); return { n: L.length, m }; });
    check('六個人一起鬧，櫃檯裡同時最多 3 位', r.n >= 5 && r.m <= 3 && r.m >= 2, r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage, out = []; const weak = (e) => !!e.protected || /grandma|scam_victim/.test(e.arch) || /眼眶|快哭/.test(e.emo ?? ''); /* 看他站到窗口時的樣子：有些案件的台詞會把脾氣換成不耐煩，那就不是要保護的人 */ for (let i = 0, n = 0; i < 24 && n < 12; i++) { const a = i % 2 ? 'uncle' : 'grandma', c = s.debugArch(a, { fragile: true }); if (!c || !weak(c.event)) continue; n++; await T.go(1); s.debugHit('ticket', c); s.debugHit('stamp', c); await T.go(4); out.push([a, R.can(c), !!c.rage]); } return out; });
    check('長輩、弱勢的人不會變成奧客', r.length >= 10 && r.every((x) => !x[1] && !x[2]), r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage; R.only = 'bomb'; const c = s.debugArch('office'); await T.go(1); R.add(c, 2); await T.go(12); const lvl = c.rage?.lvl; for (let i = 0; i < 14 && s.crowd.list.includes(c) && !/leaving/.test(c.state) && c.rageEnd === undefined; i++) { s.debugThrow('stamp', c); await T.go(2.6); } return { lvl, end: c.rageEnd, hits: c.hits }; });
    check('一直打：真的打倒或嚇跑', /scared|beaten/.test(r.end), r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage, g = window.__game, P = g.player; R.only = 'bomb'; const c = s.debugArch('uncle'); await T.go(1); R.add(c, 2); c.rage.lvl = 3; c.rage.vault = false; c.rage.next = 0; c.rage.limit = 80; c.rage.help = true; await T.go(9); P.pos.set(6, 0, -5); const t = await T.go(25, () => Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) < 1.1 && c.pos.z < 0); P.pos.set(-3, 0, 2.2); const t2 = await T.go(25, () => Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) < 1.1 && c.pos.z > 0.68); return { t, t2, mode: c.rage?.mode, end: c.rageEnd }; }); // help：這一項只看他追不追得到，先不讓阿龍來架人（rush-test 另外查）
    check('你跑到大廳、再跑回來，他都追得到', r.t < 24 && r.t2 < 24, r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage; const c = s.debugArch('uncle'); await T.go(1); s.react.k.endService({ stay: true }); R.war(c, '高先生'); await T.go(12); const lvl = c.rage?.lvl; R.promise(c, '高先生'); R.back = 2; /* 他等一下被架走時可能自己再撂一次話：這裡只看這一次 */ const n = s.ledger.queue.filter((q) => q.label === 'rage_back').length; await T.go(70, () => s.crowd.list.some((x) => x.label === '一起來的朋友' && x.rage)); return { lvl, n, back: s.crowd.list.filter((x) => /高先生/.test(x.label)).length, log: s.ledger.count('rage_back') }; });
    check('對手戲談崩 war_ 馬上動手、back_ 過幾分鐘帶人回來', r.lvl >= 3 && r.n >= 1 && r.log === 1, r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage; const c = s.debugArch('uncle'); await T.go(1); R.add(c, 2); c.rage.cap = 'war'; /* 有一種是撂狠話就閃的，打烊前自己走了就不會來門口等：這裡要的是真的鬧到打烊的那種 */ await T.go(10); s.debugAudit(); await T.go(35, () => s.ledger.count('rage_gate') > 0 && !R.list.length); return { gate: s.ledger.count('rage_gate'), left: R.list.length, phase: s.phase }; });
    check('打烊：鬧到一半的出去，在鐵門外等', r.gate === 1 && r.left === 0, r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage; s.bossAway = true; R.only = 'bomb'; const c = s.debugArch('uncle'); await T.go(1); R.add(c, 2); c.rage.lvl = 3; c.rage.next = 0; c.rage.limit = 8; await T.go(40, () => !s.crowd.list.includes(c)); await T.go(15, () => !s.react.guardBusy); return { end: c.rageEnd, busy: s.react.guardBusy, z: +s.guard.group.position.z.toFixed(1) }; });
    check('沒人處理：阿龍進來把人架走，再回門口', r.end === 'guard' && !r.busy && r.z < -11, r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage; const c = s.debugArch('uncle'); await T.go(1); R.add(c); let m = 0; for (let i = 0; i < 9; i++) { s.svc.stepIndex = i % 2; await T.go(2); m = Math.max(m, c.rage?.lvl ?? 0); } return m; });
    check('你一直在幫他辦：他忍著，不會往上鬧', r <= 1, r);
    check('沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async aim() {
    const page = await open('&greet=off'), run = (f) => page.evaluate(f);
    const r = await run(async () => { // 窗口坐著一位、旁邊有人鬧：照提示按「丟」丟的是鬧的那位，你自己瞄著誰就是誰
      const s = await T.fresh(), R = s.react.rage, g = window.__game, P = g.player, c = s.debugArch('office'); await T.go(1);
      for (const e of s.deck.events) { if (s.crowd.list.some((x) => x !== c && R.can(x))) break; if (!e.protected && /理直氣壯/.test(e.emo) && e.cat !== '關懷提問與阻詐') s.crowd.arrive(e); }
      const o = s.crowd.list.find((x) => x !== c && R.can(x)); R.only = 'bomb'; R.add(o, 2); o.rage.lvl = 3; o.rage.next = 0; o.rage.limit = 80; let goal = null; await T.go(40, () => { P.yaw = 0; if (!o.rage) return true; const q = R.star === o.rage && R.goal(); return q?.kind === 'alert' && Math.abs(o.pos.x - c.pos.x) > 0.4 && (goal = q.goal); });
      const L = s.projectiles.list, hit = (turnT) => { P.yaw = 0; P.pitch = -0.05; P.turnT = turnT; const n = L.length; P.onAction('throw'); return L[n]?.mark === o.person ? '鬧的' : L[n]?.mark === c.person ? '窗口' : '別人'; };
      return { goal, name: s.react.nameOf(o), at: [o.pos.x - c.pos.x, o.pos.z].map((v) => +v.toFixed(1)), mode: o.rage?.mode, prompt: hit(99), mine: hit(0) };
    });
    check('照提示丟：丟中鬧事的那位，不會打到窗口正在辦的人；自己瞄著誰就是誰', r.prompt === '鬧的' && r.mine === '窗口' && r.goal?.startsWith(r.name), r);
    check('沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async greet() {
    const page = await open(), run = (f, a) => page.evaluate(f, a);
    const prep = `const s = await T.fresh(), G = s.react.greet; const said = []; const say = s.voice.say.bind(s.voice); s.voice.say = (o) => { said.push(o.name + '：' + (o.text ?? o.group)); return say(o); };`;
    const go = (body) => run(`(async () => { ${prep} ${body} })()`);
    let r = await go(`const c = s.debugArch('uncle'); const n = document.querySelectorAll('#sceneSay .say').length; const before = said.filter((x) => !/叫號/.test(x)).length; await T.go(20); const mid = G.on; await T.go(8); return { n, before, mid, on: G.on, said: said.filter((x) => !/叫號/.test(x)).slice(0, 5) };`);
    check('走到窗口：先出三個開場泡泡，他還沒講話', r.n === 3 && r.before === 0, r);
    check('等 20 秒以上都還能選；一直沒選，不會替你開口，換他自己講', r.mid && !r.on && r.said.length > 0 && !r.said.some((x) => /^你：/.test(x)), r);
    r = await go(`let c; for (let i = 0; i < 20; i++) { c = s.debugArch('uncle'); await T.go(0.5); if (!/哪位/.test(G.list?.[1]?.[1])) break; } G.pick(1); /* 「請問您是哪位」很客氣，不算兇 */ await T.go(1); return { rage: c.rage?.lvl, log: s.ledger.count('greet_rude'), said: said.slice(-2) };`);
    check('兇他：他開始不爽，記一筆', r.rage >= 1 && r.log === 1, r);
    r = await go(`const c = s.debugArch('uncle'); await T.go(0.5); G.pick(2); await T.go(1); return { you: said.filter((x) => /^你：/.test(x)).length, rage: c.rage?.lvl };`);
    check('不理他：你沒出聲，他先不爽', r.you === 0 && r.rage >= 1, r);
    r = await go(`const c = s.debugArch('grandma'); const L = G.list.map((x) => x[0]); await T.go(6); return { L, rage: !!c.rage };`);
    check('長輩：只有好好講的選項', r.L.length === 2 && !r.L.some((x) => /快一點|不理|又是你|哪位|檢疫/.test(x)) && !r.rage, r.L);
    r = await go(`const c = s.debugArch('uncle'); await T.go(0.5); s.hover = { id: 'customer' }; G.quick('customer'); s.player.onAction; await T.go(0.5); return { on: G.on, you: said.filter((x) => /^你：/.test(x)).length };`);
    check('直接開始辦：選項收掉、不替你開口', !r.on && r.you === 0, r);
    r = await go(`const c = s.debugArch('uncle'); await T.go(0.5); s.react.k.endService({}); await T.go(1); return { ui: !!G.ui, cls: document.body.classList.contains('greeting'), dom: !!document.getElementById('sceneSay') };`);
    check('人走了：泡泡收乾淨', !r.ui && !r.cls && !r.dom, r);
    check('沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
};
const t0 = Date.now(); await Promise.all(only.map((k) => G[k]().catch((e) => check(k + ' 整組', false, e.message.slice(0, 300))))); await browser.close();
console.log(`${ok} 通過、${bad} 沒過，${((Date.now() - t0) / 1000).toFixed(0)} 秒`); process.exit(bad ? 1 : 0);
