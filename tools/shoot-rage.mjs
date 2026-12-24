// 奧客發作的錄影、拍照（手機直式）。遊戲時間自己推，跟電腦快慢無關。
// node tools/shoot-rage.mjs <輸出資料夾> [baseUrl]
//   ID=charge 衝進櫃檯貼臉｜vault 翻櫃檯追你｜tie 揪領帶｜mob 群起圍攻｜greet 你先開口　SEC=16　EVERY=0.5（EVERY=0.04 VIDEO=out.mp4 錄影）　FROM=0 從第幾秒開始存
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
const E = process.env, out = process.argv[2] ?? 'rage-shots', base = process.argv[3] ?? 'http://127.0.0.1:5391/', id = E.ID ?? 'charge', every = +(E.EVERY ?? 0.5), sec = +(E.SEC ?? 16), from = +(E.FROM ?? 0), [W, H] = (E.SIZE ?? '390x844').split('x').map(Number);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: E.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, hasTouch: W < 741, isMobile: W < 741 });
page.on('pageerror', (e) => console.log('pageerror', e.stack.slice(0, 400)));
await page.addInitScript((seed) => { window.requestAnimationFrame = () => 0; let s = seed; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), s | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; }, +(E.SEED ?? 20261224));
await page.goto(base + '?shot=play&absurd=none' + (id === 'greet' ? '' : '&greet=off'), { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.rage, null, { timeout: 90000, polling: 200 });
await page.evaluate(async (id) => {
  const g = window.__game, s = g.shift, R = s.react.rage; g.advance(4);
  R.only = id === 'mob' ? 'leader' : 'bomb'; if (id === 'tie') R.force = 'grab';
  if (id === 'greet') { for (let i = 0; i < 60 && (s.director.cur || i < 4); i++) g.advance(0.25); g.player.onAction('quick:call'); window.__c = s.svc.customer; return; } // 真的按叫號，看他走過來
  const c = window.__c = s.debugArch(id === 'tie' ? 'auntie' : 'uncle'); g.player.pitch = -0.05; g.player.yaw = 0;
  if (id !== 'greet') { g.advance(1); await new Promise((r) => setTimeout(r, 1100)); for (let i = 0; i < 40 && (i < 4 || s.director.cur || s.director.q.length); i++) g.advance(0.5); g.player.pitch = -0.05; g.player.yaw = 0; R.add(c, 2); c.rage.vault = id === 'vault' || id === 'tie'; c.rage.next = 0.3; }
}, id);
let n = 0; const log = [];
for (let t = 0; t < sec; t += every) {
  const st = await page.evaluate(({ dt, id }) => {
    const g = window.__game, s = g.shift, P = g.player, c = window.__c, r = c.rage; g.advance(dt, Math.min(dt, 1 / 30));
    if (id !== 'greet') { // 你盯著他看；翻櫃檯那段：他一落地你就往後、往旁邊跑
      const run = id === 'vault' && r?.mode === 'war' && !r.climb && !r.jump, k = P.keys; window.__run = run ? (window.__run ?? 0) + dt : 0;
      const to = Math.atan2(-(c.pos.x - P.pos.x), -(c.pos.z - P.pos.z)), near = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z);
      P.yaw += Math.atan2(Math.sin(to - P.yaw), Math.cos(to - P.yaw)) * Math.min(1, dt * 7); P.pitch += (Math.max(-0.4, Math.min(r?.jump ? 0 : 0.35, Math.atan2(c.person.getHeadPosition(s.tmp).y - 1.68, near))) - P.pitch) * Math.min(1, dt * 5);
      k.s = run && window.__run < 7; k.d = run && window.__run > 0.9 && window.__run < 7;
    }
    if (id === 'greet') { // 先看三個泡泡 → 選第一個 → 他接話 → 問清楚、看證件、打電腦
      const T = window.__g ??= { t: 0, next: 7 }; if (s.react.greet.on || T.said) T.t += dt; P.guide(1);
      if (T.t > 1.8 && !T.said) { T.said = true; s.react.greet.pick(0); }
      if (T.t > T.next && T.said && !s.voice.busy) { T.next = T.t + 1.8; const st = s.step; s.hover = { id: st === 'ask' ? 'customer' : st === 'id' ? 'idcard' : 'keyboard' }; P.onAction('use'); }
    }
    g.renderer.render(g.scene, g.camera);
    return [r?.lvl, r?.mode, r?.swing?.kind, c.person.action, +c.pos.x.toFixed(1), +c.pos.z.toFixed(1), +P.pos.x.toFixed(1), +P.pos.z.toFixed(1), s.react.rage.inside, 'd' + Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z).toFixed(2), 'head' + c.person.getHeadPosition(s.tmp).distanceTo(g.camera.position).toFixed(2), 'pitch' + P.pitch.toFixed(2), 'stun' + (P.stunT ?? 0).toFixed(1), s.director.cur?.text].join(' ');
  }, { dt: every, id });
  if (t < from) continue;
  await page.screenshot({ path: `${out}/${String(n).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 86 }); n++; log.push(`${t.toFixed(2)} ${st}`);
}
console.log(id, n, '張'); if (every >= 0.2) console.log(log.join('\n')); await browser.close();
if (E.VIDEO) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(1 / every), '-i', `${out}/%04d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '25', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', E.VIDEO]);
