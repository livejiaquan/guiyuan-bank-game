// 不能辦的那幾種（verdict.js）在真的遊戲裡走一次：退件＝算對、算辦完一位；照樣核准＝之後有後果；沒帶證件的會拿著證件回來。
// node tools/decide-test.mjs [url]
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let ok = 0, bad = 0; const errs = [];
const check = (name, pass, info = '') => { pass ? ok++ : bad++; console.log(`${pass ? '✓' : '✗'} ${name}${pass || info === '' ? '' : '　' + JSON.stringify(info)}`); };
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
    stamp(s, kind) { s.hover = { id: kind }; g.player.onAction('use'); s.hover = { id: 'form' }; g.player.onAction('use'); s.hover = null; },
    led: (s, re) => s.ledger.timeline.filter((e) => re.test(e.kind)).map((e) => `${e.kind}｜${e.text}`),
  };
});
const PICK = { lend: /借他收網拍/, frozen: /變警示凍結/, noid: /不用帶證件/, docs: /全部兄弟姊妹簽名/, scam: /裝潢啦/ };
const ids = await page.evaluate(async () => { const m = {}; for (const e of window.__game.shift.deck.events) if (!e.protected || e.cat === '關懷提問與阻詐') (m[e.cat] ??= []).push(e.id); return m; });
const { openingLineFor } = await import('../src/game/events.js'); const fs = await import('node:fs');
const raw = JSON.parse(fs.readFileSync(new URL('../public/data/events.json', import.meta.url), 'utf8')).events, all = new Set(Object.values(ids).flat());
const idFor = (k) => raw.find((e) => all.has(e.id) && e.arch !== 'grandma' && !/眼眶|快哭/.test(e.emo) && PICK[k].test(e.open ?? openingLineFor(e)))?.id;

for (const k of Object.keys(PICK)) {
  const id = idFor(k); if (!id) { check(`${k}：找得到這種客人`, false); continue; }
  const r = await page.evaluate(async ({ id, k }) => {
    let s = await T.fresh(), c = s.debugArch(null, { id }); await T.go(2.5); const n0 = s.s.served, said = [...s.director.heard].some((t) => t === c.event.open || /借他收|警示|證件|兄弟|裝潢/.test(t)), out = { id, verdict: s.svc?.verdict?.id, said, card: !!s.svc?.items.idcard };
    T.stamp(s, 'reject_stamp'); await T.go(9); out.no = { served: s.s.served - n0, led: T.led(s, /^(declined|reject|reject_spite|scam_stopped|bad_ok)/), gone: s.svc?.customer !== c };
    if (k === 'noid') { const num = c.number; await T.go(60, () => s.crowd.list.some((x) => x.number === num && x !== c)); const b = s.crowd.list.find((x) => x.number === num && x !== c); out.back = !!b && b.voice === c.voice && b.born.seed === c.born.seed; if (b) { await T.go(25, () => b.state === 'waiting'); window.__game.player.onAction('quick:call'); out.first = s.svc?.customer === b; await T.go(25, () => s.svc?.arrived); await T.go(1); out.again = { verdict: s.svc?.verdict?.id ?? null, card: !!s.svc?.items.idcard }; } }
    s = await T.fresh(); c = s.debugArch(null, { id }); await T.go(1); if (s.svc.steps.includes('stamp')) s.svc.stepIndex = s.svc.steps.indexOf('stamp'); T.stamp(s, 'stamp'); await T.go(1);
    if (s.svc) { s.svc.stepIndex = s.svc.steps.length - 1; if (s.step !== 'stamp') { s.hover = { id: 'customer' }; window.__game.player.onAction('use'); } } await T.go(75, () => T.led(s, /^bad_ok_late/).length); out.yes = { led: T.led(s, /^(bad_ok|scam_stopped)/), gone: s.svc?.customer !== c }; return out;
  }, { id, k }).catch((e) => ({ err: String(e.message).slice(0, 400) }));
  if (r.err) { check(`${k} 跑完`, false, r.err); continue; }
  check(`${k}：他有把那句話講出來，判定是不辦`, r.verdict === k && r.said, r);
  check(`${k}：蓋退件＝做對，算辦完一位，不會記「單子沒問題」`, r.no.served === 1 && r.no.gone && r.no.led.some((x) => /^declined/.test(x)) && !r.no.led.some((x) => /^reject_spite/.test(x)), r.no);
  check(`${k}：蓋核准＝當場記下來，之後後果找上門`, r.yes.gone && r.yes.led.some((x) => /^bad_ok｜/.test(x)) && r.yes.led.some((x) => /^bad_ok_late/.test(x)) && !r.yes.led.some((x) => /^scam_stopped/.test(x)), r.yes);
  if (k === 'noid') check('沒帶證件：桌上沒有證件，回去拿了會回來，同一個人、同一張號碼、先叫到他，這次可以辦', !r.card && r.back && r.first && r.again?.card && !r.again.verdict, r);
}
check('沒有錯誤', !errs.length, errs.slice(0, 3));
await browser.close(); console.log(`${ok} 過、${bad} 沒過`); process.exitCode = bad ? 1 : 0;
