// 錄槍聲：單發、連開、霰彈槍、遠處的槍、左右、換彈一整套、打到五種材質。node tools/sfx/rec-guns.mjs <網址> <輸出資料夾>
import fs from 'node:fs'; import path from 'node:path';
import { openGame, wav } from './rec.mjs';
const [url = 'http://127.0.0.1:5391/', out = '.preview/sound'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const G = await openGame(url, { q: '&absurd=none', still: true }), { page, rec } = G;
await page.evaluate(() => { const g = __game, a = g.audio; g.player.pos.set(0, 0, 1.05); g.camera.position.set(0, 1.6, 1.05); g.camera.rotation.set(0, 0, 0); g.camera.updateMatrixWorld(true); a.update(0.016); window.P = (n, o) => a.play(n, o); window.wait = (ms) => new Promise((r) => setTimeout(r, ms)); });
const GUN = { x: 0.25, y: 1.45, z: 0.5 };
const T = {
  shot: [1.6, () => P('wp_shot', { at: { x: 0.25, y: 1.45, z: 0.5 }, volume: 0.8 })],
  boom: [2.2, () => P('wp_boom', { at: { x: 0.25, y: 1.45, z: 0.5 }, volume: 0.96 })],
  rapid: [1.4, async () => { for (let i = 0; i < 8; i++) { P('wp_shot', { at: { x: 0.25, y: 1.45, z: 0.5 }, volume: 0.8 }); await wait(300); } }],
  booms: [1.8, async () => { for (let i = 0; i < 2; i++) { P('wp_boom', { at: { x: 0.25, y: 1.45, z: 0.5 }, volume: 0.96 }); await wait(620); P('wp_pump', { volume: 0.7 }); await wait(480); } }],
  far: [1.6, () => P('wp_shot', { at: { x: 0, y: 1.4, z: -10 }, volume: 0.8 })],
  left: [1.2, () => P('wp_hit_wood', { at: { x: -4, y: 1.4, z: 0 }, volume: 0.8 })],
  right: [1.2, () => P('wp_hit_wood', { at: { x: 4, y: 1.4, z: 0 }, volume: 0.8 })],
  reload: [0.8, async () => { P('wp_dry', { volume: 0.8 }); await wait(400); P('wp_mag_out', { volume: 0.8 }); await wait(650); P('wp_mag_in', { volume: 0.8 }); await wait(750); P('wp_slide', { volume: 0.8 }); }],
  // 驗收用的一整段：開三槍、沒子彈、換彈、再各打一發木頭／金屬／玻璃／布
  show: [1.6, async () => {
    const shot = () => P('wp_shot', { at: { x: 0.25, y: 1.45, z: 0.5 }, volume: 0.8 });
    for (let i = 0; i < 3; i++) { shot(); await wait(380); } await wait(300); P('wp_dry', { volume: 0.8 }); await wait(500);
    P('wp_mag_out', { volume: 0.8 }); await wait(650); P('wp_mag_in', { volume: 0.8 }); await wait(750); P('wp_slide', { volume: 0.8 }); await wait(700);
    for (const n of ['wood', 'metal', 'glass', 'cloth']) { shot(); await wait(60); P('wp_hit_' + n, { at: { x: 0.6, y: 1.4, z: -2.5 }, volume: 0.8 }); await wait(1100); }
  }],
  longan: [0.7, async () => { for (let i = 0; i < 2; i++) { P('wp_longan', { volume: 0.8 }); await wait(520); } P('wp_pump', { volume: 0.8 }); }],
  hits: [1.2, async () => { for (const n of ['wood', 'metal', 'glass', 'cloth', 'hard']) { P('wp_shot', { at: { x: 0.25, y: 1.45, z: 0.5 }, volume: 0.8 }); await wait(60); P('wp_hit_' + n, { at: { x: 0.6, y: 1.4, z: -2.5 }, volume: 0.8 }); await wait(940); } }],
};
for (const [k, [sec, fn]] of Object.entries(T)) { const c = await rec(sec, () => page.evaluate(fn)); wav(path.join(out, k + '.wav'), c); console.log(k, (c.L.length / c.rate).toFixed(2) + 's', c.plays.map((p) => `${p.n}@${p.t}`).join(' ')); }
if (page.errs.length) console.log('錯誤', page.errs); await G.close(); process.exit(page.errs.length ? 1 : 0);
