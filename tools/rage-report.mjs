// 奧客被惹到之後會鬧到哪裡：同一個機器人對每位客人做一樣的事，統計鬧到第幾級、多少人摸摸鼻子走、玩家被控住幾秒。
// 只看畫面上發生的事（人站在哪、做什麼動作、有沒有東西飛過來），不看遊戲內部的怒氣，所以改版前後量的是同一件事。
//   1 只動嘴　2 拍桌、往你這邊丟東西　3 闖：進櫃檯、爬上櫃檯、貼到你面前、躺在地上　4 動手：打到你人
// 機器人：等他走到窗口 → 丟他一張號碼牌 → 5 秒後（他還在附近）再丟一次印章 → 站著不動 50 秒。
// node tools/rage-report.mjs [url] [--n 48] [--json 檔案]
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:5391/', N = +arg('n', 48), JOBS = 3, BOT = arg('bot', 'stand'); // stand 站著不動｜fight 他一靠近就一直丟他｜run 一直往沒人的地方跑
const ARCH = ['uncle', 'auntie', 'student', 'office', 'rich', 'delivery', 'accountant', 'uncle'];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function job(k) {
  const page = await browser.newPage({ viewport: { width: 200, height: 120 } }), out = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.stack.slice(0, 300)); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.addInitScript((k) => { window.requestAnimationFrame = () => 0; let a = k * 7919 + 17; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, k + 1);
  await page.goto(`${url}?shot=play&quality=low&absurd=none`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready, null, { timeout: 90000, polling: 200 });
  for (let i = k; i < N; i += JOBS) out.push(await page.evaluate(async ([arch, BOT]) => {
    const g = window.__game; g.renderer.render = () => {}; g.startShift(); const s = g.shift, P = g.player;
    // 計時器跟真的時間走，快轉的時候要讓它有機會跑
    const go = async (sec, each) => { for (let t = 0; t < sec; t += 0.2) { g.advance(0.2, 1 / 20); each?.(0.2); if ((t * 5 | 0) % 5 === 0) await new Promise((r) => setTimeout(r, 25)); } };
    await go(1); for (let i = 0; i < 100 && !s.pace; i++) await new Promise((r) => setTimeout(r, 30));
    const c = s.debugArch(arch), r = { arch, who: c?.event.who, max: 1, held: 0, gone: null, how: '', t3: null, t4: null, inside: 0 }; if (!c) return r;
    let t = 0; const st = s.react.mayhem.catches.stats;
    const up = (n) => { if (n > r.max) { r.max = n; r['t' + n] ??= +t.toFixed(1); } };
    const look = (dt) => {
      t += dt; const p = c.person, a = p.action ?? '', L = s.crowd.list;
      const d = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z);
      if (/slam_counter|rage_sweep/.test(a) || s.projectiles.list.some((q) => q.back && q.skip === p)) up(2);
      if (c.pos.z > 0.68 || c.pos.y > 0.4 || /rage_lie|rage_perch/.test(a) || (d < 1 && c.state !== 'at_window')) up(3);
      if (P.stunT > 0) { r.held += dt; up(4); }
      r.inside = Math.max(r.inside, L.filter((o) => o.pos.z > 0.68).length);
      if (r.gone === null && (!L.includes(c) || c.state === 'leaving_out' || c.state === 'leaving')) r.gone = +t.toFixed(1);
    };
    await go(3, look); s.debugThrow('ticket', c); await go(5, look);
    if (s.crowd.list.includes(c) && !/leaving/.test(c.state) && c.pos.distanceTo(P.pos) < 7) s.debugThrow('stamp', c);
    let wait = 0; P.keys = {};
    const play = (dt) => {
      look(dt); if (BOT === 'stand') return;
      const foe = s.crowd.list.filter((o) => o.rage?.lvl >= 3 && o.rage.mode === 'war').sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)), near = foe[0]; wait -= dt;
      if (BOT === 'fight') { if (near && near.pos.distanceTo(P.pos) < 5 && wait <= 0) { wait = 1.4; s.debugThrow('stamp', near); r.threw = (r.threw ?? 0) + 1; } return; }
      P.keys = {}; if (!near || near.pos.distanceTo(P.pos) > 4) return;
      let best = 0, top = -1; for (let i = 0; i < 12; i++) { const a = i / 6 * Math.PI, x = P.pos.x - Math.sin(a) * 1.6, z = P.pos.z - Math.cos(a) * 1.6; if (P.pos.z > 0.68 && (z < 1 || z > 4 || Math.abs(x) > 8)) continue; const v = Math.min(...foe.map((o) => Math.hypot(o.pos.x - x, o.pos.z - z))); if (v > top) { top = v; best = a; } }
      P.yaw = best; P.keys = { w: true };
    };
    await go(50, play); P.keys = {};
    r.back = st.backHit; r.held = +r.held.toFixed(1); r.how = c.rageEnd ?? ''; return r;
  }, [ARCH[i % ARCH.length], BOT]));
  return out;
}
const R = (await Promise.all(Array.from({ length: JOBS }, (_, k) => job(k)))).flat().filter((r) => r.who); await browser.close();
const pct = (f) => `${Math.round(R.filter(f).length / R.length * 100)}%`, avg = (L) => (L.length ? (L.reduce((a, b) => a + b, 0) / L.length).toFixed(1) : '–');
console.log(`【${{ stand: '站著不動', fight: '會還手', run: '會跑' }[BOT]}】${R.length} 位　只動嘴 ${pct((r) => r.max === 1)}　拍桌丟東西 ${pct((r) => r.max === 2)}　闖 ${pct((r) => r.max === 3)}　動手 ${pct((r) => r.max === 4)}　→ 到③以上 ${pct((r) => r.max >= 3)}`);
console.log(`摸摸鼻子走（沒到③就離開）${pct((r) => r.max < 3 && r.gone !== null)}　55 秒後還在 ${pct((r) => r.gone === null)}`);
console.log(`玩家被控住：平均每位 ${avg(R.map((r) => r.held))} 秒、最多 ${Math.max(...R.map((r) => r.held))} 秒　到③平均 ${avg(R.filter((r) => r.t3 != null).map((r) => r.t3))} 秒　櫃檯裡同時最多 ${Math.max(...R.map((r) => r.inside))} 位`);
const how = {}; for (const r of R) if (r.how) how[r.how] = (how[r.how] ?? 0) + 1; if (Object.keys(how).length) console.log('怎麼走的', JSON.stringify(how));
console.log('錯誤', errors.length, [...new Set(errors)].slice(0, 4).join('\n'));
if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(R));
