// 評審的過關標準（全部用真的鍵盤滑鼠）：
//   guns：連玩三班，每班四把武器都看得到。看得到＝把模型藏起來再畫一次，畫面真的少掉一塊；被沒收再還回來也要看得到。
//   mash：對手戲的每一句、每一次選擇都亂按 R 和 1～5，戲不會斷：最後一定演到劇本自己的收場，中途不會拔出武器、不會打開抽屜。
//   node tools/judge-test.mjs [網址]  --only=guns,mash  --scenes=know_who_i_am,pay_4 或 --part=1/4（47 段分四份）或不給（抽 8 段）  --gun=pistol|none  --seed=1  --shot=資料夾  --json=檔案
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { args, launch, openGame } from './play-kit.mjs';

const { opt, base } = args(), ONLY = String(opt.only ?? 'guns,mash').split(','), SEED = +(opt.seed ?? 1), t0 = Date.now(), bad = [], rows = [];
const OUT = typeof opt.shot === 'string' ? opt.shot : mkdtempSync(join(tmpdir(), 'judge-test-')); mkdirSync(OUT, { recursive: true });
const rnd = (() => { let a = SEED * 7919; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
const shuffle = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const NAME = { whip: '皮鞭', knife: '刀', pistol: '手槍', shotgun: '霰彈槍' }, MIN = 0.3; // 畫面的 0.3%（1280×720 約 2,700 點）
const defs = Object.fromEntries(readdirSync('src/data/scenes').filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(`src/data/scenes/${f}`))]));
let shots = 0; const fail = async (G, what, how) => { const f = join(OUT, `${++shots}.png`); await G?.shot(f); bad.push({ what, how, shot: G ? f : null }); };

const TOOLS = () => { window.J = {
  // 對手戲旁邊壓暗的那塊圖要蓋滿畫面，露出邊緣就是半邊黑半邊亮
  edge: null, peek() { const e = document.getElementById('sceneDim'); if (!e?.classList.contains('on') || this.edge) return; const b = e.getBoundingClientRect(); if (b.width && (b.left > 1 || b.top > 1 || b.right < innerWidth - 1 || b.bottom < innerHeight - 1)) this.edge = `${__P?.at}：${__P?.line?.text?.slice(0, 16) ?? ''}（圖的範圍 ${[b.left, b.top, b.right, b.bottom].map(Math.round)}）`; },
  // 這把武器佔畫面幾 %：有它、沒有它各畫一次，數不一樣的點
  area(key) {
    const m = K.W.models[key], r = K.g.renderer, gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; if (!m) return 0;
    const shot = () => { r.render(K.g.scene, K.g.camera); const p = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
    const a = shot(), was = m.visible; m.visible = false; const b = shot(); m.visible = was; let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
    r.render(K.g.scene, K.g.camera); return +(n / (w * h) * 100).toFixed(2);
  },
  state: () => ({ cur: K.W.cur, raise: +(K.W.raise ?? 0).toFixed(2), text: document.getElementById('held').textContent, drawer: !!K.W.drawerOpen, lock: +(K.W.lockT ?? 0).toFixed(1) }),
}; };

async function guns(browser) {
  const G = await openGame(browser, { base, seed: SEED }), { page, I } = G; await page.evaluate(TOOLS);
  for (let n = 1; n <= 3; n++) {
    if (n > 1) await G.nextShift();
    await page.evaluate(async () => { await K.fresh(); K.empty(); K.P.pos.set(0, 0, 1.05); K.W.debug('equip', null); await K.run(0.4); });
    // 打開抽屜，準星對著手槍按 E
    await page.evaluate(() => K.aim('wp:drawer')); await I.use(); await G.run(0.8); const got = await page.evaluate(() => K.aim('wp:pistol')); await I.use(); await G.run(0.9);
    if ((await page.evaluate(() => K.W.cur)) !== 'pistol') { await fail(G, '抽屜裡拿不到手槍', `第 ${n} 班，準星對到 ${got ?? '沒有東西'}`); await page.evaluate(async () => { K.W.debug('equip', 'pistol'); await K.run(0.9); }); }
    for (let i = 0; i < 4; i++) {
      const s = await page.evaluate(async () => { K.P.pitch = -0.1; await K.until(() => K.W.raise >= 1, 3); await K.run(0.3); return { ...J.state(), area: J.area(K.W.cur) }; });
      rows.push({ part: 'guns', shift: n, gun: s.cur, area: s.area, text: s.text }); if (!(s.area >= MIN)) await fail(G, `第 ${n} 班的${NAME[s.cur] ?? s.cur}看不到`, `只佔畫面 ${s.area}%，右下角寫「${s.text}」`);
      await I.wheel(120); await G.run(1);
    }
    // 被沒收，時間到了自己按鍵拔回來
    const c = await page.evaluate(async () => { K.W.confiscate(8); await K.run(1); const a = J.state(); await K.until(() => K.W.lockT <= 0, 20); await K.run(0.5); return a; });
    for (let i = 0; i < 2 && !(await page.evaluate(() => K.W.cur)); i++) { await I.key('h'); await G.run(1.2); }
    const s = await page.evaluate(() => ({ ...J.state(), area: K.W.cur ? J.area(K.W.cur) : 0 })); rows.push({ part: 'guns', shift: n, gun: `${s.cur}（沒收後拔回來）`, area: s.area, text: s.text });
    if (c.cur) await fail(G, '沒收了還在手上', `第 ${n} 班 ${JSON.stringify(c)}`); if (!(s.area >= MIN)) await fail(G, `第 ${n} 班被沒收再拔出來看不到`, `佔 ${s.area}%，${JSON.stringify(s)}`);
  }
  if (page.jsErrors.length) await fail(G, 'JS 錯誤', page.jsErrors.slice(0, 2).join(' | ')); await G.ctx.close();
}

async function mash(browser, ids) {
  const G = await openGame(browser, { base, seed: SEED, scenes: [] }), { page, I } = G; await page.evaluate(TOOLS);
  for (const [i, id] of ids.entries()) {
    const ends = new Set(Object.values(defs[id].nodes).map((n) => n.end?.outcome).filter(Boolean)), gun = opt.gun ? (opt.gun === 'none' ? null : 'pistol') : i % 2 ? 'pistol' : null; // 一半是槍拿在手上進戲，一半是收在腰間；--gun=pistol 或 none 全部一樣
    const on = await page.evaluate(async ([id, gun]) => {
      await K.fresh(); const s = K.s; K.empty(); // fresh 會換一個新的 shift，要重開之後才拿
      for (const c of [...s.crowd.list]) if (/leaving|visitor/.test(c.state)) s.crowd.remove(c); s.minutes = Math.min(s.minutes, 860); s.nextArrival = 99; K.P.pos.set(0, 0, 1.05); K.P.yaw = 0; K.P.pitch = -0.05;
      K.W.debug('equip', 'pistol'); await K.run(1); if (!gun) { K.W.debug('equip', null); await K.run(0.6); }
      if (!s.voice.__fast) { const p = s.voice.play; s.voice.play = function (o) { const t = p.call(this, o); return o.key?.startsWith('sc_') ? Math.min(t, 0.5) : t; }; s.voice.__fast = true; } // 台詞只算半秒，句子照樣一句一句來
      let out = null; window.__P = null; const go = () => s.playScene(id, { place: true }).then((r) => { if (r === 'busy') { K.run(2).then(go); } else out = r; }); go(); for (let k = 0; k < 80 && !s.sceneplay && !out; k++) { await K.run(0.2); await K.wait(10); }
      window.__P = s.sceneplay; if (__P) await K.until(() => __P.on || __P.over, 50); return !!__P?.on;
    }, [id, gun]);
    if (!on) { rows.push({ part: 'mash', id, gun, beats: 0, out: '沒開演' }); await fail(G, '對手戲開不了', id); continue; }
    let beats = 0, keys = 0, last = null, drew = null, r;
    for (let k = 0; k < 260; k++) {
      // 等下一句開始講，或輪到玩家選
      r = await page.evaluate(async () => { const P = __P, a = P.line, w = P.phase; await K.until(() => J.peek() || P.over || P.line !== a || P.phase !== w || P.phase === 'choose' && P.think > 0.3, 12); await K.run(0.12); return { over: P.over, out: P.outcome, at: P.at, phase: P.phase, line: P.line?.text?.slice(0, 24) ?? '', ...J.state() }; });
      if (r.over) break; beats++;
      for (const key of shuffle(['r', '1', '2', '3', '4', '5'])) {
        await I.key(key); keys++; const q = await page.evaluate(async () => { await K.run(1 / 30); return { over: __P.over, out: __P.outcome, ...J.state() }; }); last = { key: key.toUpperCase(), at: r.at, line: r.line };
        if (!gun && q.cur && !drew && !q.over) { drew = last; await fail(G, '對手戲演到一半按鍵拔出武器', `${id}：在「${r.line}」按 ${last.key}，手上變成${NAME[q.cur]}`); }
        if (q.drawer && !q.over) { await fail(G, '對手戲演到一半按鍵打開抽屜', `${id}：在「${r.line}」按 ${last.key}`); await page.evaluate(() => { K.W.drawerOpen = false; }); }
        if (q.over) { r = { ...r, ...q }; break; }
      }
      if (r.over) break;
    }
    const ok = r.over && ends.has(r.out); rows.push({ part: 'mash', id, gun, beats, keys, out: r.out ?? '沒演完' });
    if (!ok) await fail(G, r.over ? '對手戲斷了' : '對手戲演不完', `${id}（${gun ? '槍拿在手上' : '槍收著'}）：收場是「${r.out}」，劇本的收場是 ${[...ends].join('、')}；最後在「${last?.line}」按 ${last?.key}`);
    const edge = await page.evaluate(() => { const e = J.edge; J.edge = null; return e; }); if (edge) await fail(G, '壓暗的圖露出邊緣，畫面半邊黑', `${id}，${edge}`);
    await page.evaluate(async () => { __P.over || __P.abort(); K.W.debug('equip', null); await K.run(1); });
  }
  if (page.jsErrors.length) await fail(G, 'JS 錯誤', page.jsErrors.slice(0, 2).join(' | ')); await G.ctx.close();
}

const browser = await launch(), all = Object.keys(defs).sort(); let ids = [];
if (ONLY.includes('mash')) { const [a, b] = String(opt.part ?? '').split('/').map(Number); ids = typeof opt.scenes === 'string' ? opt.scenes.split(',') : b ? all.filter((_, i) => i % b === a - 1) : shuffle(all).slice(0, 8); }
const JOBS = 3;
await Promise.all([...(ONLY.includes('guns') ? [guns(browser)] : []), ...Array.from({ length: Math.min(JOBS, ids.length) }, (_, j) => mash(browser, ids.filter((_, i) => i % JOBS === j)))].map((p) => p.catch((e) => { bad.push({ what: '測試自己停掉', how: e.message.split('\n')[0].slice(0, 300) }); })));
await browser.close();
const g = rows.filter((r) => r.part === 'guns'), m = rows.filter((r) => r.part === 'mash');
if (g.length) { console.log('| 班 | 武器 | 佔畫面 | 右下角 |\n|---|---|---|---|'); for (const r of g) console.log(`| ${r.shift} | ${NAME[r.gun] ?? r.gun} | ${r.area}% | ${r.text} |`); }
if (m.length) console.log(`\n對手戲 ${m.length} 段、${m.reduce((n, r) => n + r.beats, 0)} 句（和選擇）都亂按過，共 ${m.reduce((n, r) => n + (r.keys ?? 0), 0)} 下；收場：${m.map((r) => `${r.id}=${r.out}`).join('、')}`);
const by = {}; for (const b of bad) (by[b.what] ??= []).push(b);
for (const [w, l] of Object.entries(by)) { console.log(`✗ ${w}　${l.length} 次`); for (const b of l.slice(0, 4)) console.log(`     ${b.how}${b.shot ? `\n     截圖 ${b.shot}` : ''}`); }
if (opt.json) writeFileSync(opt.json, JSON.stringify({ rows, bad }, null, 1));
console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} 秒，${Object.keys(by).length} 種問題`); process.exit(bad.length ? 1 : 0);
