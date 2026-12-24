// 保釋過場錄影（手機直式）。node tools/shoot-bail.mjs <輸出資料夾> [baseUrl]
// JOBS=first,second　first：打人、被抓、保釋、回來撕紙條叫號；second：第二次被抓到結局　STEP=0.05 每格幾秒　SNAP=1 只看縮圖（每 0.5 秒一張，半分鐘跑完）　PICK=0 派出所那句不選　HIT=0 沒打過人（旁邊是路人）
import { mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';
const out = process.argv[2] ?? 'docs/bail', base = process.argv[3] ?? 'http://127.0.0.1:5382/', E = process.env, snap = !!E.SNAP, STEP = snap ? 0.5 : +(E.STEP ?? 0.05);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: E.CHROME ?? '/usr/bin/chromium-browser', args: ['--ignore-gpu-blocklist'] });
let bad = 0;
async function shoot(job) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), errs = [], dir = `${tmpdir()}/bail-${process.pid}-${job}`; mkdirSync(dir);
  page.on('console', (m) => { if (/^被打的/.test(m.text())) console.log(m.text()); }); page.on('pageerror', (e) => errs.push(e.stack ?? e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let s = 20261224; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), s | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(`${base}?shot=play&absurd=none&greet=off`, { waitUntil: 'load' });
  await page.waitForFunction(() => { const s = window.__game?.shift; return s?.react?.mayhem?.world?.ready && s.react.rage && s.police.chase; }, null, { timeout: 60000, polling: 200 });
  await page.evaluate(() => { const g = window.__game, s = g.shift; g.advance(20); s.police.patrols = []; s.nextArrival = 1e9; });
  await page.evaluate((v) => { window.__pick = v; }, E.PICK !== '0');
  let n = 0, t = 0; const log = [];
  const frame = async () => {
    const st = await page.evaluate((dt) => {
      const g = window.__game, s = g.shift, k = Math.ceil(dt / 0.05); for (let i = 0; i < k; i++) { g.advance(dt / k, dt / k); const b = s.bail; if (window.__pick !== false && b?.ui?.open && b.t > b.h + 1.7) b.pick(b.q ? 1 : 0); } g.renderer.render(g.scene, g.camera);
      return { shot: s.bail?.shot ?? null, act: s.police.chase.act?.stage ?? null, phase: s.phase, min: s.minutes, view: document.getElementById('app').dataset.view, sub: s.director.cur ? `${s.director.cur.name}：${s.director.cur.text}` : '' };
    }, STEP);
    await page.screenshot({ path: `${dir}/${String(n).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 82 });
    n++; t += STEP; const l = log.at(-1); if (l?.shot !== st.shot || l?.act !== st.act || l?.sub !== st.sub) log.push({ t: +t.toFixed(1), ...st }); if (snap || n % 25 === 0) await page.waitForTimeout(4); if (errs.length) throw new Error(errs[0]); return st;
  };
  const roll = async (sec, stop) => { let st; for (let i = 0; i * STEP < sec; i++) { st = await frame(); if (stop?.(st)) break; } return st; };
  const hit = () => page.evaluate(() => { const s = window.__game.shift, c = s.crowd.list.find((x) => x.state === 'waiting' && !s.react.mayhem.weapons.after.protects({ kind: 'customer', customer: x, person: x.person })); if (c) { c.hits = 2; console.log(`被打的：${c.event?.who} ${c.event?.arch} ${JSON.stringify([c.person._look?.feature, c.person._look?.build])}`); } });
  const pursue = () => page.evaluate(() => { const s = window.__game.shift; s.police.chase.grace = -99; s.police.pursue(2, '員警跑進來找 3 號櫃檯'); });
  const until = (stage) => page.evaluate((stage) => { const g = window.__game, s = g.shift; for (let i = 0; i < 2400 && !(stage === 'act' ? s.police.chase.act : stage === 'back' ? !s.bail && !s.police.chase.act : false); i++) g.advance(1 / 20, 1 / 20); }, stage);
  if (E.HIT !== '0') await hit(); await pursue();
  if (job === 'first') {
    for (let i = 0; i < 400; i++) { if (await page.evaluate(() => { const g = window.__game; g.advance(0.05, 0.05); const c = g.shift.police.chase; return !!c.act || c.units.some((u) => Math.hypot(u.g.x - g.player.pos.x, u.g.z - g.player.pos.z) < 3.4); })) break; }
    await roll(70, (st) => st.phase !== 'shift' || (st.shot === null && log.some((l) => l.shot === 'desk')));
    await roll(1.2); await page.evaluate(() => { const g = window.__game; g.shift.tapAt(...(() => { const p = g.shift.bail ? null : g.shift.police.chase.bail.paper; const v = p.position.clone().project(g.camera); return [v.x, v.y, (v.x + 1) * 195, (1 - v.y) * 422]; })()); });
    await roll(1.2); await page.evaluate(() => window.__game.player.onAction('quick:call')); await roll(5);
  } else {
    await until('act'); await page.waitForTimeout(400); await until('nope'.length ? 'back' : ''); await page.evaluate(() => { const g = window.__game, c = g.shift.police.chase; if (g.shift.note) g.shift.note(); g.advance(3); }); await pursue();
    for (let i = 0; i < 600; i++) { if (await page.evaluate(() => { const g = window.__game; g.advance(0.05, 0.05); return !!g.shift.police.chase.act; })) break; }
    await roll(30, (st) => st.phase === 'ended'); await page.waitForTimeout(1600); await roll(2.5);
  }
  for (const l of log) console.log(`  ${l.t}s ${l.act ?? '-'} / ${l.shot ?? '-'} ${Math.floor(l.min / 60)}:${String(Math.floor(l.min % 60)).padStart(2, '0')} ${l.sub}`);
  if (errs.length) { bad++; console.log('✗ 錯誤', errs.slice(0, 3).join('\n')); }
  await page.close();
  if (snap) spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${dir}/%05d.jpg`, '-vf', 'scale=195:-1,tile=9x4', `${out}/${job}-%d.png`]);
  else spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(1 / STEP), '-i', `${dir}/%05d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '27', '-preset', 'veryfast', '-movflags', '+faststart', `${out}/${job}.mp4`]);
  if (!snap) { const d = +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `${out}/${job}.mp4`]).stdout; if (Math.abs(d - t) > 1) { bad++; console.log(`✗ ${job}.mp4 只有 ${d} 秒，應該 ${t.toFixed(1)} 秒`); } }
  rmSync(dir, { recursive: true }); console.log(`${job} ${t.toFixed(1)} 秒`);
}
await Promise.all((E.JOBS ?? 'first,second').split(',').map((j) => shoot(j).catch((e) => { bad++; console.log(`✗ ${j} ${e.message.slice(0, 400)}`); })));
await browser.close(); process.exit(bad ? 1 : 0);
