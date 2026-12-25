// 自動試玩：用跟玩家一樣的操作路徑（瞄準 → E）從 14:00 玩到結局。
// node tools/playtest.mjs [strategy] [url]
// strategy: pro（照流程辦）/ mix（混著反擊、擺爛）/ chaos（狂丟）
import { chromium } from 'playwright-core';
const strategy = process.argv[2] ?? 'mix';
const base = process.argv[3] ?? 'http://localhost:5173/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);

const result = await (async () => {
  let last = '';
  for (let i = 0; i < 4000; i++) {
    const r = await page.evaluate((strategy) => {
      const g = window.__game, s = g.shift, p = g.player;
      if (!s) return { done: false, note: 'no shift' };
      if (g.state() === 'ending' || s.phase === 'ended') return { done: true };
      const look = (t) => {
        const dx = t.x - p.pos.x, dz = t.z - p.pos.z;
        p.yaw = Math.atan2(-dx, -dz);
        p.pitch = Math.atan2(t.y - 1.62, Math.max(0.05, Math.hypot(dx, dz)));
      };
      const act = () => { g.advance(0.05); const id = s.hover?.id; p.onAction('use'); if (id === 'counter_machine' || id === 'cash') p.onAction('useRelease'); return id; };
      // 抓帳：走到硬幣旁邊撿
      if (s.phase === 'audit') {
        const c = s.coin?.mesh.position;
        if (!c) { g.advance(0.5); return { note: 'audit-wait' }; }
        // 照玩家會做的：聽聲音走過去，換幾個角度低頭找
        const offs = [[0, 0.7], [0.6, 0.5], [-0.6, 0.5], [0, 1.1], [0.8, 0], [-0.8, 0]];
        const o = offs[(s._auditTry = ((s._auditTry ?? -1) + 1)) % offs.length];
        p.pos.set(c.x + o[0], 0, c.z + o[1]); g.advance(0.05);
        look(c); g.advance(0.05);
        const id = act();
        g.advance(0.3);
        return { note: 'audit ' + id };
      }
      const svc = s.svc;
      // 混合策略：某些客人直接反擊或擺爛
      if (svc?.arrived && !svc.decided) {
        svc.decided = true;
        const r = Math.random();
        const prot = svc.event.protected;
        if (strategy === 'chaos' || (strategy === 'mix' && r < 0.25)) {
          if (!prot || svc.scamPhone) {
            const h = svc.customer.person.getHeadPosition(new (p.pos.constructor)());
            p.pos.set(0, 0, 1.05); look(h); g.advance(0.05); p.onAction('throw'); g.advance(1.2);
            return { note: 'throw at customer ' + (svc.scamPhone ? '(scam phone)' : '') };
          }
        }
        if (strategy === 'mix' && r > 0.9) { svc.lazyPlan = true; }
        if (strategy === 'mix' && r > 0.8 && r <= 0.9 && !prot) { svc.bellPlan = true; }
      }
      if (svc?.lazyPlan && svc.arrived) {
        const sign = g.branch.anchors.pauseSign.getWorldPosition(new (p.pos.constructor)());
        p.pos.set(0, 0, 1.05); look(sign); const id = act(); g.advance(0.5); return { note: 'lazy ' + id };
      }
      if (svc?.bellPlan && svc.arrived) {
        svc.bellPlan = false;
        const b = g.branch.anchors.bell.getWorldPosition(new (p.pos.constructor)());
        p.pos.set(0, 0, 1.05); look(b); const id = act(); g.advance(0.5); return { note: 'bell ' + id };
      }
      // 偶爾丟珮珮姐
      if (strategy !== 'pro' && Math.random() < 0.01) {
        const h = s.coworker.getHeadPosition(new (p.pos.constructor)());
        p.pos.set(-1.2, 0, 1.2); look(h); g.advance(0.05); p.onAction('throw'); g.advance(0.8);
        return { note: 'throw coworker' };
      }
      // 15:29 衝刺哥：mix 策略拉鐵門
      if (strategy !== 'pro' && s.rusher && !s.rusher.flattened && s.rusher.pos.z < -13.3 && s.rusher.pos.z > -14.8 && !s.gateAnim && s.branch.anchors.gate.state.open > 0.5) {
        const sw = g.branch.interact.find((m) => m.userData.interact.id === 'gate_switch').getWorldPosition(new (p.pos.constructor)());
        p.pos.set(7.6, 0, 1.4); look(sw); const id = act(); return { note: 'gate! ' + id };
      }
      const t = p.autoTarget;
      if (!t) { g.advance(0.5); return { note: 'no target ' + s.phase }; }
      if (svc && !svc.arrived) { g.advance(0.5); return { note: 'walking' }; }
      if (!svc && s.crowd.waiting.length === 0) { g.advance(1); return { note: 'empty lobby' }; }
      p.pos.x = t.pos.x; p.pos.z = t.pos.z;
      if (t.pick) t.look = t.pick[+(!!(s.svc?.flaw || s.svc?.verdict) === Math.random() < 0.8)]; /* 要自己決定的那一步：八成選對 */ if (t.look) look(t.look);
      const id = act();
      g.advance(0.35);
      return { note: `${s.step ?? '-'} use:${id ?? 'none'}` };
    }, strategy);
    if (r.done) break;
    if (r.note !== last && !/walking|empty/.test(r.note)) { last = r.note; }
    if (i % 40 === 0) {
      const st = await page.evaluate(() => { const s = window.__game.shift; return `${Math.floor(s.minutes / 60)}:${String(Math.floor(s.minutes % 60)).padStart(2, '0')} phase=${s.phase} served=${s.s.served} complaints=${s.ledger.complaints.length} bossLevel=${s.bossLevel} log=${s.ledger.timeline.length}`; });
      console.log(`[${i}] ${st} | ${r.note}`);
    }
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(2500);
  return page.evaluate(() => {
    const s = window.__game.shift;
    const f = s.s.facts ?? {};
    return { state: window.__game.state(), phase: s.phase, ending: window.__game.ending, served: s.s.served, complaints: s.ledger.complaints.map((c) => `${c.via}:${c.text}`), bossTalks: f.bossTalks, cashDiff: f.cashDiff, cashNote: f.cashNote, perf: s.s.perf, counts: s.ledger.counts, report: (document.querySelector('#overlay')?.innerText || '').replace(/\s+/g, ' ').slice(0, 160) };
  });
})();
console.log('RESULT', JSON.stringify(result));
console.log('ERRORS', errors.length ? errors.slice(0, 15).join('\n') : 'none');
await browser.close();
