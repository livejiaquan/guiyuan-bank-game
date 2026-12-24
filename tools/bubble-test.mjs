// 對話框會不會疊在一起：手機直式，照真的長度演對手戲、再放一群人吵架，每一格量畫面上看得到的框。
//   兩個框（含你自己的選項）重疊超過 3 px 算疊到；同一個人同時兩個框算錯；正在講的那句整句都看不到也列出來。
// node tools/bubble-test.mjs [vite 網址]    ONLY=baby,lin_4,crowd 只跑幾段；VERBOSE=1 印出每次疊到誰
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://127.0.0.1:5391/', t0 = Date.now();
const IDS = process.env.ONLY?.split(',') ?? ['baby', 'know_who_i_am', 'foreigner', 'lin_4', 'vip_dog', 'peipei_lunch', 'mama_boy', 'x_pitch', 'mule_3', 'last_one', 'demo_ticket', 'yu_3', 'crowd'];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const errors = [], q = [...IDS];
async function one(id) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 77; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${base}?shot=play&absurd=none&quality=low${id === 'crowd' ? '&rage=on' : ''}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready, null, { timeout: 60000, polling: 200 });
  const r = await page.evaluate(async (id) => {
    const g = window.__game, s = g.shift, R = { frames: 0, two: 0, over: 0, worst: 0, same: 0, lost: 0, ex: [] }, DT = 1 / 20;
    let out = null, run = 0;
    const look = () => {
      const L = s.director.pack.view.list, a = L.filter((b) => b.el.style.visibility !== 'hidden' && b.box.offsetWidth).map((b) => ({ who: b.who || '…', text: b.text ?? '…', person: b.person, r: b.box.getBoundingClientRect(), b }));
      for (const e of document.querySelectorAll('#sceneSay .say')) if (+getComputedStyle(e).opacity > 0.3 && e.offsetWidth && getComputedStyle(e.parentElement).opacity > 0.3) a.push({ who: '你', text: e.textContent, r: e.getBoundingClientRect() });
      R.frames++; if (a.length > 1) R.two++;
      let hit = 0;
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
        if (a[i].who === '你' && a[j].who === '你') continue;
        if (a[i].person && a[i].person === a[j].person) R.same++;
        const p = a[i].r, q = a[j].r, w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        if (w > 3 && h > 3) { hit = 1; R.worst = Math.max(R.worst, Math.round(w * h)); const k = `${a[i].who}「${a[i].text.slice(0, 9)}」×${a[j].who}「${a[j].text.slice(0, 9)}」`; const o = R.ex.find((x) => x.k === k); if (o) o.n++; else R.ex.push({ k, n: 1 }); }
      }
      R.over += hit;
      const P = s.sceneplay, l = P?.on && P.line; run = l && l.state === 'said' && !l.own && !a.some((x) => x.b?.line === l) && !(s.hud.subTimer > 0) ? run + 1 : 0; if (run === 10) { R.lost++; R.ex.push({ k: `看不到：${l.name}「${l.text.slice(0, 12)}」`, n: 1 }); }
    };
    if (id === 'crowd') { const T = ['號碼牌抽了沒啊', '我等了四十分鐘了，你們到底有沒有在做事！', '吵死了', '欸，那個人插隊，叫他去後面排！'], M = ['neutral', 'furious', 'angry', 'neutral'];
      for (let i = 0; i < 60 / DT; i++) { // 後面的人隨便亂講，常常兩三個人一起
        if (i % 14 === 0) { const c = s.crowd.list.filter((x) => x.person?.group?.parent), p = c[Math.floor(Math.random() * c.length)], k = i / 14 % 4; if (p) s.director.pack.show('客人', T[k], 2, { person: p.person, mood: M[k], state: 'said', sounding: true, seconds: 2, t0: 0, text: T[k] }); }
        g.advance(DT, DT); look(); if (i % 40 === 0) await new Promise((r) => setTimeout(r, 0)); } return R; }
    for (const c of [...s.crowd.list]) if (/leaving|visitor/.test(c.state)) s.crowd.remove(c);
    g.player.pos.set(0, 0, 1.05); g.advance(1); s.nextArrival = 99;
    const go = () => s.playScene(id, { place: true }).then((r) => { if (r === 'busy') { g.advance(2); setTimeout(go, 20); } else out = r; }); go();
    for (let i = 0; i < 400 && !s.sceneplay; i++) await new Promise((r) => setTimeout(r, 10));
    const P = s.sceneplay; let k = 0, seen = null;
    for (let t = 0; t < 120 && out === null; t += DT) {
      g.advance(DT, DT); look();
      if (P.phase === 'choose' && seen !== P.path.length && P.think > 0.8) { seen = P.path.length; P.pick(k++ % 3 === 2 && P.node?.choices?.length > 1 ? 1 : 0); }
      else if (P.choices?.open && P.phase === 'line' && k === 1 && P.lineT > 0.6) { P.pick(0); k++; } // 插嘴一次
      if (Math.round(t / DT) % 40 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    R.out = out; return R;
  }, id).catch((e) => ({ err: e.message.slice(0, 300) }));
  await page.context().close();
  const ok = !r.err && !r.over && !r.same && !r.lost; bad += !ok;
  console.log(`${ok ? '✓' : '✗'} ${id}　${r.err ?? `${r.frames} 格、同時兩框以上 ${r.two} 格、疊到 ${r.over} 格（最多 ${r.worst} px²）、同一人兩框 ${r.same}、看不到 ${r.lost}${r.out ? `、${r.out}` : ''}`}`);
  if (!ok || process.env.VERBOSE) r.ex?.sort((a, b) => b.n - a.n).slice(0, 5).forEach((x) => console.log(`    ${x.n} 格 ${x.k}`));
}
await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()); }));
console.log(`${IDS.length - bad}/${IDS.length} 通過，${Math.round((Date.now() - t0) / 1000)} 秒${errors.length ? '；錯誤：' + [...new Set(errors)].join('｜') : ''}`);
await browser.close(); process.exit(bad || errors.length ? 1 : 0);
