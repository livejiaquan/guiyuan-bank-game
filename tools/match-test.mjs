// 日報寫的跟你做的要一樣：拿核准章蓋臉寫核准章、開三槍寫三槍、襄理去派出所領你就不寫「沒走出辦公室」。約 15 秒。
// CHROME=… node tools/match-test.mjs [網址]
import { chromium } from 'playwright-core';
import { factRows } from '../src/ui/report-text.js';
const base = process.argv[2] ?? 'http://localhost:5173/'; let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${JSON.stringify(info)}`); };
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: process.env.CHROME ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(), err = []; p.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) err.push(e.message); });
await p.goto(`${base}?shot=play&quality=low&absurd=none&rage=off&greet=off`, { waitUntil: 'load' });
await p.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 60000 });
const r = await p.evaluate(() => {
  const g = window.__game, s = g.shift, P = g.player, W = s.react.mayhem.weapons, out = { 章: {}, 說: [] }; g.renderer.render = () => {}; window.requestAnimationFrame = () => 0; P.guide = () => {}; s.police.patrols = []; s.nextArrival = 1e9;
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => g.renderer.domElement });
  const go = (sec) => { for (let t = 0; t < sec; t += 1 / 60) g.advance(1 / 60, 1 / 60); }, V = P.pos.constructor;
  const look = (v) => { const e = g.camera.position; P.recoil = 0; P.yaw = Math.atan2(-(v.x - e.x), -(v.z - e.z)); P.pitch = Math.atan2(v.y - e.y, Math.hypot(v.x - e.x, v.z - e.z)); g.advance(0.001); };
  for (const [arch, id] of [['student', 'stamp'], ['student', 'reject_stamp'], ['office', 'stamp']]) {
    const c = s.debugArch(arch); P.pos.set(0, 0, 1.05); go(1.5); s.debugHold?.(id); const mesh = s.branch.anchors[id === 'stamp' ? 'stamp' : 'rejectStamp']; const n = s.ledger.timeline.length;
    look(mesh.getWorldPosition(new V())); if (s.hover?.id === id) P.onAction('use'); go(0.6); out.拿到 = s.held?.kind; look(c.person.getHeadPosition(new V())); P.onAction('use'); go(2);
    out.章[`${arch} ${id}`] = s.ledger.timeline.slice(n).filter((e) => /額頭/.test(e.text) && e.kind !== 'react').map((e) => e.text.replace(/ ?A\d+ ?/, 'X'));
  }
  W.debug('equip', 'pistol'); W.debug('ready'); go(0.5); P.pitch = 1.1; for (let i = 0; i < 3; i++) { W.cd = 0; P.pitch = 1.1; P.onAction('throw'); go(0.6); }
  out.槍 = s.ledger.timeline.filter((e) => e.kind === 'wp_fire').map((e) => e.text); out.發 = W.after.count.shots; return out; });
check('蓋臉寫的是手上那顆章', r.章['student stamp']?.[0]?.includes('核准章') && r.章['student reject_stamp']?.[0]?.includes('退件章') && r.章['office stamp']?.[0]?.includes('核准章'), r.章);
check('開三槍：日報一行，寫三槍', r.發 === 3 && r.槍.length === 1 && /3 槍/.test(r.槍[0]), [r.發, r.槍]);
const f = { served: 3, passed: [], complaints: [], cashDiff: 0, auditNotes: [], perf: 0, bossTalks: 0, bossOut: 0, arrests: 1, cops: { you: 1 }, gone: [] }, row = (o) => factRows({ ...f, ...o }).find((x) => x[0] === '襄理')[1];
check('襄理那一行', /派出所/.test(row({})) && /沒為了你/.test(row({ arrests: 0 })) && /2 次/.test(row({ bossOut: 2 })), [row({}), row({ arrests: 0 }), row({ bossOut: 2 })]);
check('沒有錯誤', !err.length, err.slice(0, 2)); await b.close(); process.exit(bad ? 1 : 0);
