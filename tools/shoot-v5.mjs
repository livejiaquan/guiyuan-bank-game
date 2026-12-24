// 第五版對手戲錄影（手機直式）：自動找一條走到指定收場的路，從頭演完，再把收場之後的事也拍進去。
// war_ 多拍他衝進來動手；win_ 多拍他走掉；back_ 快轉到他帶人回來，再拍 9 秒，並檢查回來的是不是同一個人。
// node tools/shoot-v5.mjs <輸出資料夾> [baseUrl]　JOBS=baby:war,pay_4:back（預設五段全拍）　PAR=1　DRY=1 不截圖、只檢查
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';
const out = process.argv[2] ?? 'docs/v5', base = process.argv[3] ?? 'http://127.0.0.1:5382/', E = process.env, STEP = 0.08, dry = !!E.DRY;
const BIG = /^(slam|sweep|climb|charge|grab_tie|throw_at_you|spit_word|lie_down|call_crowd)$/, IDS = ['know_who_i_am', 'baby', 'wanghong', 'taiwan_check', 'pay_4'];
// 走到 kind_ 開頭收場的路：最多六步，大動作最多的那條
function route(id, kind) {
  const d = JSON.parse(readFileSync(new URL(`../src/data/scenes/${id}.json`, import.meta.url))); let best = null;
  (function go(at, path, seen, score) {
    const n = d.nodes[at]; score += (n.lines ?? []).filter((l) => BIG.test(l.act)).length;
    if (n.end) { if (n.end.outcome.startsWith(kind + '_') && (!best || score > best.score)) best = { path, score, outcome: n.end.outcome }; return; }
    if (seen.length > 5) return;
    for (const c of n.choices ?? []) if (c.to && !seen.includes(c.to)) go(c.to, { ...path, [at]: c.to }, [...seen, c.to], score);
    if (n.silence && !seen.includes(n.silence)) go(n.silence, path, [...seen, n.silence], score - 0.5); // 不講話，等他自己接下去
  })(d.start, {}, [d.start], 0);
  return best;
}
const jobs = (E.JOBS?.split(',') ?? IDS.flatMap((i) => ['war', 'win', 'back'].map((k) => `${i}:${k}`))).map((j) => j.split(':'));
const browser = await chromium.launch({ executablePath: E.CHROME ?? '/usr/bin/chromium-browser', args: ['--ignore-gpu-blocklist'] });
mkdirSync(out, { recursive: true }); let bad = 0;
async function shoot([id, kind]) {
  const r = route(id, kind); if (!r) { console.log(`－ ${id} 沒有 ${kind}_ 收場`); return; }
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), errs = [], dir = `${tmpdir()}/v5-${process.pid}-${id}-${kind}`; mkdirSync(dir);
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let s = 20261224; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), s | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${base}?shot=play&absurd=none&greet=off`, { waitUntil: 'load' });
  await page.waitForFunction(() => { const s = window.__game?.shift; return s?.react?.mayhem?.world?.ready && s.react.rage && s.police.chase; }, null, { timeout: 60000, polling: 200 });
  await page.evaluate((id) => { const g = window.__game, s = g.shift; g.advance(2); s.police.patrols = []; s.nextArrival = 1e9; const go = () => s.playScene(id, { place: true }).then((o) => { if (o === 'busy') { g.advance(1); setTimeout(go, 20); } else window.__out = o; }); go(); }, id);
  await page.waitForFunction(() => window.__game.shift.sceneplay, null, { polling: 50, timeout: 20000 }); await page.waitForTimeout(1000);
  let n = 0; const seen = new Set();
  const frame = async (dt = STEP) => {
    const st = await page.evaluate(({ dt, path, draw }) => {
      const g = window.__game, s = g.shift, P = s.sceneplay; g.advance(dt, 1 / 25);
      if (P && !P.over) window.__c = P.c;
      if (P?.choices?.open && path[P.at]) { window.__wait = window.__at === P.at ? window.__wait + dt : 0; window.__at = P.at; if (window.__wait > 1.3) { const L = P.node.choices, i = L.findIndex((c) => c.to === path[P.at]); P.pick(i); window.__wait = -99; } }
      if (draw) g.renderer.render(g.scene, g.camera);
      const c = window.__c, r = c?.rage; return { at: P?.over ? null : P?.at, act: P?.acts?.cur?.name, out: window.__out, lvl: r?.lvl ?? 0, hits: s.react.rage.stats.hits, back: s.ledger.count('rage_back'), z: c?.pos.z, on: s.crowd.list.includes(c) };
    }, { dt, path: r.path, draw: !dry });
    if (st.act) seen.add(st.act); if (!dry) await page.screenshot({ path: `${dir}/${String(n).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 80 }); n++; return st;
  };
  let st, t = 0; while (t < 110) { st = await frame(); t += STEP; if (st.out) break; if (t % 1 < STEP) await page.waitForTimeout(5); }
  const sec = +t.toFixed(1); let note = '', good = st.out === r.outcome;
  const roll = async (sec, stop) => { let x; for (let i = 0; i * STEP < sec; i++) { x = await frame(); if (stop?.(x)) break; } return x; };
  if (kind === 'war') { let hit = 0, k = 0, x; for (; k < 14; k += STEP) { x = await frame(); if (x.hits > 0 && !hit) hit = k; if (hit && k > hit + 3.5) break; } good &&= x.hits > 0; note = `收場後 ${hit ? hit.toFixed(1) + ' 秒打到你' : '14 秒內沒打到'}`; }
  if (kind === 'win') { const x = await roll(5); await page.evaluate(() => window.__game.advance(25, 0.1)); const gone = await page.evaluate(() => !window.__game.shift.crowd.list.includes(window.__c) || window.__c.pos.z < -13); good &&= gone; note = gone ? '走掉了' : `還在 z ${x.z?.toFixed(1)}`; }
  if (kind === 'back') {
    await roll(4); const look = await page.evaluate(async () => { const g = window.__game, s = g.shift; const was = JSON.stringify(window.__c.event?.look ?? null), left = !s.crowd.list.includes(window.__c) || /leaving/.test(window.__c.state); let i = 0; for (; i < 6000 && !s.ledger.count('rage_back'); i++) { g.advance(0.1, 0.1); if (i % 20 === 0) await new Promise((r) => setTimeout(r, 1)); } const me = s.crowd.list.filter((c) => c.state === 'visitor').slice(-2)[0]; const same = me && JSON.stringify(me.event?.look ?? null) === was; window.__c = me; g.player.yaw = 0; return { left, sec: i / 10, back: s.ledger.count('rage_back'), same, text: s.ledger.timeline.filter((e) => e.kind === 'rage_back').map((e) => e.text)[0] }; });
    const x = await roll(11); good &&= look.left && look.back === 1 && look.same && x.lvl >= 3; note = `離開後 ${look.sec.toFixed(0)} 秒回來「${look.text}」同一個人 ${look.same}、回來後到第 ${x.lvl} 級`;
  }
  if (errs.length) good = false; if (!good) bad++;
  console.log(`${good ? '✓' : '✗'} ${id} ${st.out}（要 ${r.outcome}）戲 ${sec} 秒；大動作 ${[...seen].join('、') || '無'}；${note}${errs.length ? '；錯誤 ' + errs[0] : ''}`);
  await page.close();
  if (!dry) spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(1 / STEP), '-i', `${dir}/%05d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', '-preset', 'veryfast', `${out}/${id}-${kind}.mp4`]);
  rmSync(dir, { recursive: true });
}
const q = [...jobs]; await Promise.all(Array.from({ length: +(E.PAR ?? 2) }, async () => { for (let j; (j = q.shift());) await shoot(j).catch((e) => { bad++; console.log(`✗ ${j.join(' ')} ${e.message.slice(0, 200)}`); }); }));
await browser.close(); process.exit(bad ? 1 : 0);
