// 對手戲拍照、錄影。遊戲時間自己推，跟電腦快慢無關；整頁截圖，泡泡和按鈕都拍得到。
// node tools/shoot-scene.mjs <輸出資料夾> [baseUrl]
//   ID=know_who_i_am 哪一段、PICK=1,0,2 每次選第幾個（0＝不講話，-1＝插嘴選第 1 個）、SIZE=390x844（寬不到 741 就當手機）
//   NODE=floor 直接從這一段開始（看某一句的畫面，不用從頭演）
//   EVERY=0.5 每幾秒一張（EVERY=0.04 VIDEO=out.mp4 錄影）、SEC=60 最多幾秒、DO='{"at":6,"act":"throw"}' 中途做一件事（throw、gun、walk、kill）
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
const out = process.argv[2] ?? 'scene-shots', base = process.argv[3] ?? 'http://127.0.0.1:5391/', E = process.env;
const id = E.ID ?? 'demo_ticket', picks = (E.PICK ?? '1,1,1,1,1').split(',').map(Number), [W, H] = (E.SIZE ?? '390x844').split('x').map(Number), every = +(E.EVERY ?? 0.5), sec = +(E.SEC ?? 70), what = E.DO ? JSON.parse(E.DO) : null;
mkdirSync(out, { recursive: true });
const touch = W < 741, browser = await chromium.launch({ executablePath: E.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: touch, deviceScaleFactor: +(E.DPR ?? 1) });
page.on('pageerror', (e) => console.log('pageerror', e.message)); page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log('console', m.text()));
await page.addInitScript(() => { window.__actSeed = 5; window.requestAnimationFrame = () => 0; let s = 20261224; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), s | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; });
if (E.NODE) await page.route(new RegExp(`/scenes/${id}\\.json`), async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(/(start\\?"?\s*[:=]\s*\\?")\w+/, `$1${E.NODE}`) }); });
await page.goto(base + '?shot=play&absurd=none', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready, null, { timeout: 60000, polling: 200 });
await page.evaluate(async (id) => { const g = window.__game; g.advance(2); const go = () => g.shift.playScene(id, { place: true }).then((r) => { if (r === 'busy') { g.advance(2); setTimeout(go, 20); } else window.__out = r; }); go(); }, id);
await page.waitForFunction(() => window.__game.shift.sceneplay, null, { polling: 50 });
await page.waitForTimeout(1100); await page.evaluate(() => window.__game.advance(0.05)); // 叫號廣播是真的時間 0.9 秒後才講
let n = 0, t = 0, window_end; writeFileSync(`${out}/log.txt`, '');
for (; t < sec; t += every) {
  const st = await page.evaluate(({ dt, picks, what, t }) => {
    const g = window.__game, s = g.shift, P = s.sceneplay; g.advance(dt, Math.min(dt, 1 / 30)); window.__k ??= 0;
    if (P && P.choices?.open) { const w = picks[window.__k] ?? 1; if (w < 0) { P.pick(-w - 1); window.__k++; } else if (w === 0) { if (window.__open !== P.at) { window.__open = P.at; window.__k++; } } else if (window.__open !== P.at && P.phase === 'choose' && P.think > 1.2) { P.pick(w - 1); window.__k++; } }
    if (what && !window.__did && t >= what.at) { window.__did = 1; if (what.act === 'throw') { s.debugThrow('stamp', P.c); } if (what.act === 'walk') g.player.keys.d = true; if (what.act === 'gun') s.react.mayhem.weapons.debugEquip?.('pistol'); }
    g.renderer.render(g.scene, g.camera);
    return { at: P?.at, phase: P?.phase, on: P?.on, line: P?.line?.text, who: P?.line?.name, fov: +g.camera.fov.toFixed(1), lean: P?.rig ? +P.rig.lean.toFixed(2) : null, mix: s.audio.sceneMix, out: window.__out };
  }, { dt: every, picks, what, t });
  await page.screenshot({ path: `${out}/${String(n).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 86 }); n++;
  appendFileSync(`${out}/log.txt`, `${n - 1} ${t.toFixed(2)} ${JSON.stringify(st)}\n`);
  if (st.out && (window_end ??= t + 1.2) < t) break;
}
console.log(id, n, '張', await page.evaluate(() => window.__out)); await browser.close();
if (E.VIDEO) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(1 / every), '-i', `${out}/%04d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', E.VIDEO]);
