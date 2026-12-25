// 亂玩測試：一半時間照流程辦，一半時間亂來（走進大廳、亂丟人跟東西、狂按叫號、白天拉鐵門、辦到一半離開、一直戳客人）。
// 檢查：沒有 JS 錯誤、能玩到結局、世界回了幾種不同的反應。
// 真的按鍵（E、F、1）；PHONE=1 用手指點。連玩三班（按「再上一班」），SHIFTS=1 只玩一班。
// node tools/monkey.mjs [url] [seed]
// VOICES=1 node tools/monkey.mjs [url]：順便統計「直接給文字」的台詞有幾句對得到預錄音檔（t_<hash>），幾句落到瀏覽器語音。
import { bridge, launch } from './play-kit.mjs';
import { voiceLine, watchVoices } from './voice-watch.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const browser = await launch(), touch = !!process.env.PHONE, SHIFTS = +(process.env.SHIFTS ?? 3);
const page = await (await browser.newContext(touch ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 640, height: 400 } })).newPage();
const errors = [];
page.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) errors.push(`${e.message}　${(e.stack ?? '').split('\n').slice(1, 6).map((l) => l.trim().replace(/https?:\/\/[^/]+\//, '')).join(' ← ')}`); }); // 附上在哪裡出錯，才查得到
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
if (process.argv[3]) await page.addInitScript((n) => { let a = n * 7919; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, +process.argv[3]);
const voices = await watchVoices(page); // 每一句都要有錄音
await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift, null, { timeout: 30000 });
await page.waitForTimeout(1500); await bridge(page, { touch });
if (process.env.VOICES) await page.evaluate(() => {
  const v = window.__game.shift.voice, say = v.say.bind(v);
  window.__voiceLog = [];
  v.say = (o) => {
    if (!o.key && !o.group && o.text) window.__voiceLog.push({ name: o.name ?? '', text: o.text, voice: o.speaker || o.person?.voiceId || '', key: v.keyForText(o.text, o) });
    return say(o);
  };
});

const tally = {}, done = [];
for (let nth = 1; nth <= SHIFTS; nth++) {
if (nth > 1) { await page.evaluate(() => __in.press('#again')); await page.waitForFunction(() => window.__game.state() === 'play' && window.__game.shift.pace, null, { timeout: 30000 }); }
for (let i = 0; i < 5000; i++) {
  const r = await page.evaluate(async () => {
    const g = window.__game, s = g.shift, p = g.player, V = p.pos.constructor;
    if (g.state() === 'ending' || s.phase === 'ended') return { done: true };
    const look = (t) => {
      const dx = t.x - p.pos.x, dz = t.z - p.pos.z;
      p.yaw = Math.atan2(-dx, -dz);
      p.pitch = Math.atan2(t.y - 1.62, Math.max(0.05, Math.hypot(dx, dz)));
    };
    const act = async () => { g.advance(0.05); const id = s.hover?.id; await __in.use(); return id; };
    const mesh = (id) => g.branch.interact.find((m) => m.userData.interact.id === id);
    const desk = () => { p.pos.set(0, 0, 1.05); };
    const throwAt = async (pt) => { look(pt); g.advance(0.05); await __in.fire(); g.advance(0.9); };
    if (s.phase === 'audit') {
      const c = s.coin?.mesh.position;
      if (!c) { g.advance(0.5); return { note: 'audit-wait' }; }
      const offs = [[0, 0.7], [0.6, 0.5], [-0.6, 0.5], [0, 1.1]];
      const o = offs[(s._t = ((s._t ?? -1) + 1)) % offs.length];
      p.pos.set(c.x + o[0], 0, c.z + o[1]); g.advance(0.05); look(c); g.advance(0.05); await act(); g.advance(0.3);
      return { note: 'audit' };
    }
    const svc = s.svc;
    const roll = Math.random();
    const waiting = s.crowd.list.filter((c) => c.state === 'waiting');
    if (roll < 0.05 && waiting.length) {
      // 走進大廳晃到某個客人旁邊
      const c = waiting[Math.floor(Math.random() * waiting.length)];
      p.pos.set(c.pos.x + 1.2, 0, Math.min(-1.2, c.pos.z + 0.6)); look(c.pos.clone().setY(1.5)); g.advance(2);
      return { note: 'lobby' };
    }
    if (roll < 0.1) {
      // 隨便亂丟（人或東西）
      const ppl = [s.coworker, s.boss, s.guard, ...s.crowd.list.filter((c) => c.state !== 'outside').map((c) => c.person)];
      if (Math.random() < 0.5 && ppl.length) {
        const who = ppl[Math.floor(Math.random() * ppl.length)];
        const h = who.getHeadPosition(new V());
        p.pos.set(Math.max(-7, Math.min(7, h.x)) + 0.4, 0, h.z > 0 ? 1.2 : Math.min(-1, h.z + 2.5));
        await throwAt(h); return { note: 'throw person' };
      }
      desk(); const a = Math.random() * Math.PI * 2;
      await throwAt(new V(p.pos.x + Math.sin(a) * 5, 0.6 + Math.random() * 2, p.pos.z - Math.abs(Math.cos(a)) * 6));
      return { note: 'throw thing' };
    }
    if (roll < 0.13) {
      // 狂按叫號
      const b = mesh('call')?.getWorldPosition(new V());
      if (b) { desk(); look(b); for (let k = 0; k < 4; k++) { await act(); g.advance(0.3); } }
      return { note: 'spam call' };
    }
    if (roll < 0.14 && s.minutes < 15 * 60 + 20 && !s.gateAnim) {
      const sw = mesh('gate_switch').getWorldPosition(new V());
      p.pos.set(7.6, 0, 1.4); look(sw); await act(); g.advance(1); return { note: 'gate' };
    }
    if (roll < 0.17 && svc?.arrived) {
      // 辦到一半跑去後面晃
      p.pos.set(-2 + Math.random() * 4, 0, 2.8); g.advance(6 + Math.random() * 14); return { note: 'walk away' };
    }
    if (roll < 0.2 && svc?.arrived) {
      desk(); const h = svc.customer.person.getHeadPosition(new V());
      look(h.clone().setY(h.y - 0.3)); for (let k = 0; k < 3; k++) { await act(); g.advance(0.5); }
      return { note: 'poke' };
    }
    // 其他時間：照流程辦
    const t = p.autoTarget;
    if (!t) { g.advance(0.5); return { note: 'no target' }; }
    if (svc && !svc.arrived) { g.advance(0.5); return { note: 'walking' }; }
    p.pos.x = t.pos.x; p.pos.z = t.pos.z;
    if (t.pick) t.look = t.pick[+(!!(s.svc?.flaw || s.svc?.verdict) === Math.random() < 0.8)]; /* 要自己決定的那一步：八成選對 */ if (t.look) look(t.look);
    await act(); g.advance(0.35);
    return { note: 'work' };
  });
  if (r.done) break;
  tally[r.note] = (tally[r.note] ?? 0) + 1;
  if (i % 60 === 0) {
    const st = await page.evaluate(() => { const s = window.__game.shift; return `${Math.floor(s.minutes / 60)}:${String(Math.floor(s.minutes % 60)).padStart(2, '0')} ${s.phase} served=${s.s.served} complaints=${s.ledger.complaints.length} bossLevel=${s.bossLevel} reactions=${s.reactionLog.length}`; });
    console.log(`[${i}] ${st}`);
  }
  await page.waitForTimeout(20);
}
await page.waitForFunction(() => window.__game.state() === 'ending', null, { timeout: 20000 }).catch(() => errors.push(`第 ${nth} 班沒有走到結局畫面`));
const res = await page.evaluate(() => {
  const s = window.__game.shift, log = s.reactionLog;
  const kinds = {}; for (const r of log) kinds[r.type] = (kinds[r.type] ?? 0) + 1;
  return { state: window.__game.state(), ending: window.__game.ending, endedAt: Math.floor(s.minutes / 60) + ':' + String(Math.floor(s.minutes % 60)).padStart(2, '0'), served: s.s.served, complaints: s.ledger.complaints.length, bossTalks: s.ledger.count('boss_talk'), ledger: s.ledger.counts, report: (document.querySelector('#overlay')?.innerText || '').replace(/\s+/g, ' ').slice(0, 80), reactions: log.length, distinct: Object.keys(kinds).length, kinds };
});
console.log('ACTIONS', JSON.stringify(tally));
console.log(`RESULT 第 ${nth} 班`, JSON.stringify(res)); done.push(res);
}
if (process.env.VOICES) {
  const log = await page.evaluate(() => window.__voiceLog);
  const hits = log.filter((l) => l.key);
  // 對到的檔案真的抓得到嗎
  const keys = [...new Set(hits.map((l) => l.key))];
  const missing = await page.evaluate(async ([b, ks]) => { const bad = []; for (const k of ks) { const r = await fetch(`${b}voices/${k}.mp3`, { method: 'HEAD' }); if (!r.ok || !/audio/.test(r.headers.get('content-type') ?? '')) bad.push(k); } return bad; }, [base, keys]);
  const miss = {};
  for (const l of log) if (!l.key) { const k = `${l.voice || '?'}｜${l.name.replace(/\d+/g, 'n')}｜${l.text.replace(/A\d+/g, 'An')}`; miss[k] = (miss[k] ?? 0) + 1; }
  console.log('VOICE', JSON.stringify({ textLines: log.length, hits: hits.length, rate: log.length ? +(hits.length / log.length).toFixed(3) : null, distinctHitFiles: keys.length, filesMissing: missing.length }));
  console.log('VOICE_MISS', Object.entries(miss).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n}× ${k}`).join('\n'));
}
{ const v = await voices.end(); console.log('VOICED', voiceLine(v)); errors.push(...v.bad); }
console.log('ERRORS', errors.length ? [...new Set(errors)].slice(0, 15).join('\n') : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
