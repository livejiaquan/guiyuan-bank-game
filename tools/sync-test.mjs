// 聲音和字有沒有對上：不快轉，照真的時間演，每一句都量「聲音幾時真的出來、字幾時出來、字幾時打完、聲音幾時講完、有沒有被切掉」。
// node tools/sync-test.mjs [vite 網址]   COND=normal,fps15,slowmo,slownet,pause,hide   ONLY=baby,shift,chase,bail,rage,mess,cut   SHARD=1/3（拆幾份平行跑）   JOBS=6   OUT=檔名.json   VERBOSE=1
//   normal 46 段對手戲全部＋上班、追捕、保釋過場、奧客發作、亂玩、開口前就被打斷（cut）；其他條件每種抽 10 段對手戲（各條件抽的不一樣）＋同樣那六種
// 標準：字開始和聲音開始差 ≤0.15 秒，字打完和聲音講完差 ≤0.3 秒；除了被打斷，沒有一句無聲、被切尾、有聲音沒有字。
// 字的時間是畫面上真的看得到的那一格；聲音的時間是那一格錄音真的播到第幾秒（音訊時鐘減輸出延遲），跟錄音裡第一個、最後一個人聲的位置比。
// 不用牆上的時鐘：機器很忙的時候，瀏覽器播聲音本身也會慢下來。
import { chromium } from 'playwright-core';
import fs from 'fs';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', E = process.env, T0 = Date.now(), JOBS = +(E.JOBS ?? 6);
const SCENES = fs.readdirSync(new URL('../src/data/scenes', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)), PLAY = ['shift', 'chase', 'bail', 'rage', 'mess', 'cut'];
const CONDS = ['normal', 'fps15', 'slowmo', 'slownet', 'pause', 'hide'], START = 0.15, DONE = 0.3;
let jobs = [];
for (const c of E.COND?.split(',') ?? CONDS) { const k = CONDS.indexOf(c); for (const id of [...PLAY, ...(k ? SCENES.filter((_, i) => i % 5 === (k - 1) % 5) : SCENES)]) jobs.push([c, id]); }
if (E.ONLY) { const L = E.ONLY.split(','); jobs = (E.COND?.split(',') ?? CONDS).flatMap((c) => L.map((id) => [c, id])); }
if (E.SHARD) { const [a, b] = E.SHARD.split('/').map(Number); jobs = jobs.filter((_, i) => i % b === a - 1); }
const browser = await chromium.launch({ executablePath: E.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const all = [], errors = [];

// 頁面裡：記每一句
function install({ cond, id }) {
  const g = window.__game, s = g.shift, v = s.voice, d = s.director, R = window.__R = [], now = () => performance.now() / 1000;
  g.renderer.render = () => {}; // 不畫 3D：這裡量時間，不量顯示卡
  window.__F = { n: 0, t0: now() }; let off = 0, offAt = 0;
  const shut = () => g.state() === 'paused' || document.hidden, live = () => now() - off - (offAt ? now() - offAt : 0); // 扣掉停住的時間
  window.__live = live;
  const play = v.play.bind(v), cut = d.pack.cut.bind(d.pack), stop = v.stop.bind(v);
  v.play = (o) => {
    const r = { who: o.name, text: o.display ?? o.text, own: !!o.own, tier: o.tier, vol: o.vol, scene: !!o.scene, t: live(), o, shot: s.bail?.shot }; R.push(r); o.__r = r;
    const st = o.started;
    o.started = () => {
      st?.(); const c = v.current, buf = c?.src?.buffer; r.sound = live(); r.fake = !!c?.fake; if (!buf) return;
      const x = buf.getChannelData(0), w = Math.round(buf.sampleRate * 0.02), e = []; let pk = 0;
      for (let i = 0; i + w < x.length; i += w) { let q = 0; for (let k = 0; k < w; k += 4) q = Math.max(q, Math.abs(x[i + k])); e.push(q); pk = Math.max(pk, q); }
      r.dur = buf.duration; r.on = e.findIndex((q) => q > pk * 0.06) * 0.02; r.off = (e.length - [...e].reverse().findIndex((q) => q > pk * 0.06)) * 0.02; r.peak = pk; r.src = c.src; r.at = c.at; r.lag = g.audio.ctx.outputLatency || 0; if (g.audio.ctx.state !== 'running') r.held = true;
      if (id === 'cut') { o.lead = r.on = 1; setTimeout(() => d.cutOff(o), 500); } // 當作錄音前面有 1 秒空白，0.5 秒就被打斷：框不能閃出來
    };
    const n = play(o); r.text ??= o.text; r.key = o.key; return n;
  };
  v.stop = () => { const c = v.current, r = c?.o?.__r; if (r && c.src) r.stopped = g.audio.ctx.currentTime - c.at; return stop(); };
  d.pack.cut = (o) => { const r = o.__r; if (r) r.cut = s.bail && !window.__skip ? 'bail' : true; return cut(o); };
  const hud = document.getElementById('subtitle'), subT = document.getElementById('subText'), nude = (t) => t.replace(/\s|（[^）]*）$/g, '');
  const seen = (r) => {
    const o = r.o, L = (r.text ?? '').length;
    if (o.own) { const c = d.pack.view.mine; if (c?.line === o) return [true, c.n ?? 0, o.text.length]; }
    const b = d.pack.view.list.find((q) => q.line === o);
    if (b) { if (b.small && b.el.style.visibility !== 'hidden') { r.small = true; return [true, L, L]; } if (b.el.style.visibility !== 'hidden') return [true, b.vol ? b.n ?? 0 : L, L]; r.mode = b.mode; }
    if (r.vol && !hud.classList.contains('hidden') && s.hud.subLine === o && r.text) { const n = subT.textContent.length; return [n > 0, Math.min(n, L), L]; }
    if (!hud.classList.contains('hidden') && r.text && nude(subT.textContent).startsWith(nude(r.text).slice(0, 12))) return [true, L, L];
    return [false, 0, L];
  };
  const look = () => {
    window.__F.n++; const t = live(), gap = t - (window.__F.last ?? t); window.__F.last = t; if (d.cur?.__r && d.cur.pos < 0.8) d.cur.__r.gap = Math.max(d.cur.__r.gap ?? 0, gap);
    for (const r of R) {
      if (r.closed) continue;
      const [vis, k, L] = seen(r), now2 = r.src ? g.audio.ctx.currentTime - r.at - r.lag : null; // 這一格聲音播到第幾秒
      if (vis && k >= 1) { r.first ??= t; if (r.sound && t >= r.sound) { r.first2 ??= t; r.firstA ??= now2; } else if (!r.sound) r.early = true; r.last = t; }
      if (L && k >= L) { if (!r.full || k < r.k0) { r.full = t; r.fullA = now2; } } else r.full = null;
      r.k0 = k;
      if (r.src && v.current?.src !== r.src && r.ended == null) r.ended = t;
      if (d.cur !== r.o && r.o.state !== 'wait') { r.end ??= t; if (t - r.end > 0.5) { r.closed = true; r.state = r.o.state; r.wait = r.o.hang; r.loose = r.o.loose; } }
    }
  };
  window.__look = look; const wait = window.__raf; const loop = () => { if (!shut()) { if (offAt) { off += now() - offAt; offAt = 0; } look(); } wait(loop); }; wait(loop);
  window.__freeze = () => { offAt ||= now(); };
  // 自動玩
  if (cond === 'slowmo') setInterval(() => { if (!shut()) s.slowmo = 3; }, 6000);
  if (cond === 'pause' || cond === 'hide') setInterval(() => {
    const o = d.cur; if (shut() || !o?.sounding || !(o.pos > 0.3 && o.left > 0.6) || Math.random() < 0.6) return;
    const r = o.__r, src = v.current?.src; window.__freeze(); if (r) r.held = true;
    if (cond === 'pause') s.onPause(); else { window.__hid = true; document.dispatchEvent(new Event('visibilitychange')); }
    const c0 = g.audio.ctx.currentTime; setTimeout(() => { const c1 = g.audio.ctx.currentTime; if (r && (c1 - c0 > 0.12 || v.current?.src !== src)) r.leak = +(c1 - c0).toFixed(2);
      if (cond === 'pause') document.getElementById('resume')?.click(); else { window.__hid = false; document.dispatchEvent(new Event('visibilitychange')); } }, 1200);
  }, 900);
  const P = g.player, any = (l) => l[Math.floor(Math.random() * l.length)];
  setInterval(() => { if (shut()) return; const T = s.react.rage?.talk, c = s.bail?.ui ?? s.sceneplay?.choices ?? T?.ui ?? s.react.greet?.ui; if (c?.open && c.list.length && Math.random() < (d.cur && !d.cur.own ? 0.04 : 0.4)) { window.__skip = true; (s.bail ?? s.sceneplay ?? (T?.ui ? T : s.react.greet)).pick(Math.floor(Math.random() * c.list.length)); window.__skip = false; } }, 600);
  if (id === 'shift' || id === 'rage' || id === 'mess') setInterval(() => {
    if (shut() || s.sceneplay?.on || s.bail) return;
    if (id === 'mess' && Math.random() < 0.5) { P.yaw += (Math.random() - 0.5) * 1.6; P.onAction(any(['use', 'throw', 'quick:call', 'quick:mic', 'use', 'drop'])); return; }
    if (id === 'rage' && s.svc?.arrived && !s.react.rage.busy && s.react.rage.can(s.svc.customer)) { if (Math.random() < 0.3) s.react.rage.war(s.svc.customer, s.react.nameOf(s.svc.customer)); return; }
    const t = P.autoTarget; if (!t || s.svc && !s.svc.arrived) return; P.pos.x = t.pos.x; P.pos.z = t.pos.z;
    if (t.pick) t.look = t.pick[+(!!(s.svc?.flaw || s.svc?.verdict) === Math.random() < 0.8)]; /* 要自己決定的那一步：八成選對 */ if (t.look) { const x = t.look.x - P.pos.x, z = t.look.z - P.pos.z; P.yaw = Math.atan2(-x, -z); P.pitch = Math.atan2(t.look.y - 1.62, Math.max(0.05, Math.hypot(x, z))); }
    setTimeout(() => { const h = s.hover?.id; P.onAction('use'); if (h === 'counter_machine' || h === 'cash') P.onAction('useRelease'); }, 120);
  }, 900);
  if (id === 'cut') { let k = 0; setInterval(() => { if (shut() || d.cur) return; d.heard.clear(); const c = s.crowd.list.filter((q) => q.state === 'waiting' && !q.dead), who = k % 3 ? c[k % Math.max(1, c.length)] : null; v.say({ group: 'cust_angry', index: k++ % 3, speaker: 'm', name: who ? '客人' : '珮珮姐', person: who?.person ?? s.coworker, tier: 'A' }); }, 700); }
  if (id === 'chase') s.police.pursue(2, '測試');
  if (id === 'bail') { s.police.pursue(2, '測試'); }
}

async function run([cond, id]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await ctx.newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(`${cond}/${id}：${e.message}`); });
  if (E.LOW) await page.addInitScript(() => localStorage.setItem('guiyuan.talk', '{"sub":"bottom"}')); // LOW=1：設定成「只用下方」字幕
  await page.addInitScript((cond) => {
    const raf = window.requestAnimationFrame.bind(window), q = cond === 'fps15' ? (f) => setTimeout(() => f(performance.now()), 66) : raf;
    window.__raf = raf; window.requestAnimationFrame = (f) => (window.__hid ? setTimeout(() => window.requestAnimationFrame(f), 50) : q(f)); // 切到背景：畫面不動
    Object.defineProperty(document, 'hidden', { get: () => !!window.__hid }); Object.defineProperty(document, 'visibilityState', { get: () => (window.__hid ? 'hidden' : 'visible') });
  }, cond);
  try {
    const scene = !PLAY.includes(id);
    await page.goto(`${url}?shot=play&quality=low&absurd=none`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.rage && window.__game.shift.police.chase && window.__game.shift.pace, null, { timeout: 90000, polling: 200 });
    await page.evaluate(() => window.__game.audio.unlock());
    if (cond === 'slownet') { const c = await ctx.newCDPSession(page); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 1e5, uploadThroughput: 1e5 }); }
    await page.evaluate(install, { cond, id });
    if (scene) await page.evaluate((id) => { const s = __game.shift, go = () => s.playScene(id, { place: true }).then((r) => { if (r === 'busy') setTimeout(go, 500); else window.__out = r; }); go(); }, id);
    const end = Date.now() + 1000 * +(E.SEC ?? (id === 'cut' ? 20 : scene ? (cond === 'slowmo' ? 150 : 110) : cond === 'normal' ? 80 : 60)); let done = 0;
    while (Date.now() < end) { await page.waitForTimeout(500); if (await page.evaluate((id) => (id === 'bail' ? !!(window.__was ||= !!__game.shift.bail) && !__game.shift.bail : window.__out !== undefined || __game.shift.phase === 'ended'), id)) { if (++done > 4) break; } }
    const r = await page.evaluate(() => ({ out: window.__out, fps: window.__F.n / (performance.now() / 1000 - window.__F.t0), lost: __game.shift.director.stats.lost, R: window.__R.filter((r) => r.closed).map(({ o, src, ...r }) => r) }));
    all.push({ cond, id, ...r }); if (scene && r.out === undefined) errors.push(`${cond}/${id}：時間到了還沒演完`);
  } catch (e) { errors.push(`${cond}/${id}：${e.message.slice(0, 160)}`); }
  await ctx.close();
}
const noRec = new Set(); // 沒有錄音、瀏覽器代唸的：另外列，不算對時不合格
// 一句的判定：回傳 [開始差, 打完差, 毛病…]
function judge(r, cond) {
  const bad = [], mute = !(r.text ?? '').replace(/（[^）]*）|[^\p{L}\p{N}]/gu, ''), short = r.cut === true; let a = null, b = null;
  if (r.leak) bad.push(`停住時聲音還在走 ${r.leak} 秒`);
  if (r.cut === 'bail' && r.stopped != null && r.stopped < r.off - 0.1) bad.push('過場換段切到尾巴');
  if (r.sound == null) { if (!short && !mute) bad.push(`整句沒聲音（等了 ${r.wait?.toFixed(1)} 秒）`); return [a, b, bad]; }
  if (r.fake) { if (!mute) noRec.add(`${r.who}「${r.text}」`); return [a, b, bad]; }
  if (r.first == null) { if (!(short && r.stopped < r.on + 0.2)) bad.push('有聲音沒有字'); return [a, b, bad]; }
  a = r.early && r.wait <= 1.5 || r.firstA == null ? r.first - (r.sound + r.on) : r.firstA - r.on; // 等超過 1.5 秒才先出字：從聲音開始重新算
  if (r.held || (r.wait > 1.5 && !r.vol)) a = null; // 停過的不算；整句一次出來的框等過 1.5 秒就已經先上字了
  else if (Math.abs(a) > START) bad.push(`開始差 ${a.toFixed(2)}（那時一格 ${r.gap?.toFixed(2)} 秒、輸出延遲 ${r.lag?.toFixed(2)}）`);
  if (!short && r.cut !== 'bail') {
    if (r.stopped != null && r.stopped < r.off - 0.05) bad.push(`切尾：${r.off.toFixed(1)} 秒只講到 ${r.stopped.toFixed(1)}`);
    if (r.vol && r.full) { b = r.fullA != null ? r.fullA - r.off : r.full - (r.sound + r.off); if (r.held) b = null; else if (Math.abs(b) > DONE) bad.push(`打完差 ${b.toFixed(2)}`); }
    if (!r.held && r.last < r.sound + r.off - 0.3 && !r.small) bad.push(`聲音還在、字先不見 ${(r.sound + r.off - r.last).toFixed(1)} 秒`);
  }
  return [a, b, bad];
}
await Promise.all(Array.from({ length: JOBS }, async () => { while (jobs.length) await run(jobs.shift()); }));
await browser.close();
if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify({ all, errors }));
let fail = 0; const max = (l) => (l.length ? Math.max(...l.map(Math.abs)).toFixed(2) : '—');
for (const c of CONDS) {
  const G = all.filter((x) => x.cond === c); if (!G.length) continue;
  const L = G.flatMap((x) => x.R.map((r) => ({ id: x.id, r, j: judge(r, c) }))), bad = L.filter((x) => x.j[2].length); fail += bad.length;
  console.log(`${bad.length ? '✗' : '✓'} ${c}　${G.length} 段 ${L.length} 句（被打斷 ${L.filter((x) => x.r.cut === true).length}、暫停過 ${L.filter((x) => x.r.held).length}）　開始最大差 ${max(L.map((x) => x.j[0]).filter((x) => x != null))}　打完最大差 ${max(L.map((x) => x.j[1]).filter((x) => x != null))}　不合格 ${bad.length}　每秒 ${(G.reduce((n, x) => n + x.fps, 0) / G.length).toFixed(0)} 格`);
  for (const x of E.VERBOSE ? bad : bad.slice(0, 12)) console.log(`    ${x.id} ${x.r.who}「${x.r.text?.slice(0, 16)}」${x.j[2].join('、')}`);
}
if (noRec.size) console.log(`沒有錄音、瀏覽器代唸 ${noRec.size} 句：\n  ` + [...noRec].join('\n  '));
if (errors.length) console.log('錯誤：\n  ' + [...new Set(errors)].join('\n  '));
console.log(`${Math.round((Date.now() - T0) / 1000)} 秒`); process.exit(fail || errors.length ? 1 : 0);
