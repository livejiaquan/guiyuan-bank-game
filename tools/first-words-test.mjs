// 客人翻臉的第一句對不對得上他在氣什麼（src/game/first-words.js）。每一類真的做一次那個動作，跑 10 次，把第一句和第二句全部列出來。
// node tools/first-words-test.mjs [url]　N=10 每類幾次　ONLY=aim,spray,throw,face,rude,cold,mic,idle
import { chromium } from 'playwright-core';
import { FIRST } from '../src/game/first-words.js';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', N = +(process.env.N ?? 10), only = (process.env.ONLY ?? 'aim,spray,throw,face,rude,cold,mic,idle').split(',');
const ZH = { aim: '被槍、刀指著', spray: '被滅火器噴', throw: '被丟中', face: '額頭被蓋退件章', rude: '開場被你兇', cold: '你頭也沒抬', mic: '被全行廣播唸', idle: '被晾著' };
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const t0 = Date.now(), errs = []; let bad = 0, all = 0;
const page = await browser.newPage({ viewport: { width: 240, height: 150 } }); page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errs.push(e.stack.slice(0, 300)); });
await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
await page.goto(`${url}?shot=play&quality=low&absurd=none`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => { const s = window.__game?.shift; return s?.react?.daily && s.react.rage && s.absurd?.rocket && s.react.greet && s.react.mayhem?.world?.ready && s.react.mayhem.weapons; }, null, { timeout: 90000, polling: 200 });
await page.evaluate(() => {
  const g = window.__game, sl = (ms) => new Promise((r) => setTimeout(r, ms)); g.renderer.render = () => {};
  const T = window.T = {
    async go(sec, f) { for (let t = 0; t < sec; t += 0.1) { if (f?.() === true) return true; g.advance(0.1, 1 / 20); if (Math.round(t * 10) % 10 === 0) await sl(8); } },
    face(h = 1.2) { const q = T.c.person.group.position, P = g.player, k = g.camera.position; P.yaw = Math.atan2(-(q.x - k.x), -(q.z - k.z)); P.pitch = Math.atan2(q.y + h - k.y, Math.hypot(q.x - k.x, q.z - k.z)); },
    async run(by, i) {
      g.startShift(); for (let k = 0; k < 300 && !(g.shift.react?.daily && g.shift.react.rage && g.shift.react.greet && g.shift.absurd?.rocket && g.shift.react.mayhem?.world?.ready); k++) await sl(20);
      const s = g.shift, R = s.react; await T.go(0.5); s.react.rage.itched = 99; R.daily.help.next = 1e9; R.daily.next = 1e9;
      const nice = by === 'aim' || by !== 'cold' && i % 2 === 0, girl = (i >> 1) % 2 === 1, P = s.deck.people.filter((x) => x.kind === 'normal' && !x.protected && !/grandma|scam_victim/.test(x.arch)); // 一半是本來好好的人，一半是本來就難搞的；男女輪流。難搞的被指著會先怕，好好的人你不能不理他
      let c = null;
      for (let k = 0; k < 40; k++) { const a = girl ? ['auntie', 'accountant', 'office', 'student'] : ['uncle', 'office', 'rich', 'student', 'delivery']; c = nice ? s.debugArch(null, { id: P[(i * 5 + k) % P.length].id }) : s.debugArch(a[(i + k) % a.length]); if ((c.voice === 'f') === girl && (R.rage.can(c) || c.event.kind === 'normal') && !R.isFragileCust(c) && !R.mayhem.weapons.after.protects({ kind: 'customer', customer: c, person: c.person })) break; } // 長輩、弱勢本來就碰不得，不會翻臉
      for (let k = 0; k < 4; k++) { const D = s.director; await T.go(0.5); D.q = D.q.filter((x) => x.role !== 'call'); if (D.cur?.role === 'call') D.cutOff(D.cur); } // 挑人的時候叫了好幾次號：平常他走到窗口，叫號早就唸完了
      T.c = c; const said = []; const play = s.voice.play; s.voice.play = function (o) { if (o.person === c.person) said.push({ text: o.text ?? s.voice.manifest[o.key]?.text ?? o.group, on: !!c.huffed && !o.flow, flow: !!o.flow, rec: !!s.voice.manifest[o.key ?? s.voice.keyForText(o.text, o)], act: null }); return play.call(this, o); };
      const G = R.greet, svc = s.svc; if (!/rude|cold/.test(by)) G.end(); await T.go(0.6);
      const two = () => { const l = said.filter((x) => x.on); if (l.length && !l[0].act) l[0].act = c.person.action; return l.length > 1; };
      if (by === 'aim') { const W = R.mayhem.weapons; W.debug('equip', i % 2 ? 'knife' : 'pistol'); await T.go(3 + (i % 3) * 1.5, () => { T.face(); }); W.debug('equip', null); }
      else if (by === 'spray') { s.absurd.use({ id: 'ab:ext' }); T.face(); s.hover = null; s.absurd.use(null); await T.go(1.5, () => { T.face(); }); s.absurd.release(); }
      else if (by === 'throw') { s.hover = { id: 'ticket_roll' }; g.player.onAction('use'); await T.go(0.3); T.face(1.3); g.advance(0.05, 0.05); T.face(1.3); g.player.onAction('throw'); await T.go(1.2); if (!c.huffed) return { again: true }; } // 被他接住、沒丟中：不算，重來
      else if (by === 'face') R.hitCustomer(c, { atWindow: true, kind: 'reject_stamp', stampFace: true });
      else if (by === 'mic') R.roast(c);
      else if (by === 'idle') { for (const x of [0.7, 0.5, 0.3, 0.1, 0]) { svc.patience = x; await T.go(x ? 3 : 0.2); } }
      else { const k = G.list.findIndex((l) => (by === 'cold' ? !l[1] : true) && G.list.indexOf(l) === G.list.length - (by === 'cold' ? 1 : nice ? 1 : 2)); T.mine = G.list[k][1]; if (by === 'rude' && /哪位/.test(T.mine)) { s.voice.play = play; return { again: true }; } G.pick(k); } // 「請問您是哪位」很客氣，不算兇，重抽
      await T.go(16, two); s.voice.play = play; const L = said.filter((x) => x.on);
      return { who: `${nice ? '普通' : '奧客'}${girl ? '女' : '男'}`, voice: c.voice, mine: /rude/.test(by) ? T.mine : null, huffed: c.huffed ?? null, first: L[0] ?? null, second: L[1]?.text ?? null, flow: said.find((x) => x.flow)?.text ?? null };
    },
  };
});
const tables = await page.evaluate((F) => { const s = window.__game.shift, M = s.voice.manifest, out = {}; for (const by in F) out[by] = Object.fromEntries(['m', 'f'].map((v) => [v, F[by].map((t) => (t[0] === '@' ? M[`${t.slice(1)}_${v}`]?.text : s.spoken.key(t, { speaker: `${v}_mad` }) && t)).filter(Boolean)])); return out; }, Object.fromEntries(Object.entries(FIRST).map(([k, x]) => [k, x.say])));
const fits = (by, t) => tables[by].m.includes(t) || tables[by].f.includes(t) || !!FIRST[by].keep?.test(t);
for (const [by, n] of Object.entries(tables)) { all++; const ok = n.m.length >= 5 && n.f.length >= 5; if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${ZH[by]}：錄好的第一句 男 ${n.m.length}、女 ${n.f.length}`); }
for (const by of only) {
  console.log(`\n【${ZH[by]}】`);
  for (let i = 0; i < N; i++) {
    let r; for (let k = 0; k < 5; k++) { r = await page.evaluate(([b, k]) => T.run(b, k), [by, i + k * 4]); if (!r.again) break; } const f = r.first; all++;
    const ok = !!f && f.rec && fits(by, f.text); if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${String(i + 1).padStart(2)} ${r.who}　${r.mine ? `你：「${r.mine}」→ ` : ''}「${f?.text ?? '（沒開口）'}」${f && !f.rec ? '（沒錄音）' : ''}　動作 ${f?.act}　｜第二句「${r.second ?? '—'}」${r.flow ? `　｜辦事「${r.flow}」` : ''}`);
  }
}
console.log(`\n${all - bad}/${all} 通過，${Math.round((Date.now() - t0) / 1000)} 秒${errs.length ? '；錯誤：' + [...new Set(errs)].join('｜') : ''}`);
await browser.close(); process.exit(bad || errs.length ? 1 : 0);
