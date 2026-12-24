// 真的遊戲裡的大廳錄影：眾人排隊、坐著、走動。停掉主迴圈，時間自己推，所以跟電腦快慢無關。
// node tools/motion-lobby.mjs <out.mp4> [baseUrl]   SEC=14 秒數、WARM=50 先跑幾秒、CAM='{"p":[..],"l":[..],"fov":60}'、STILL=1 只存一張 jpg、QUIET=1 不安排人講話
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
const out = process.argv[2] ?? 'lobby.mp4', base = process.argv[3] ?? 'http://127.0.0.1:5391/', sec = +(process.env.SEC ?? 14), warm = +(process.env.WARM ?? 50);
const cam = [].concat(JSON.parse(process.env.CAM ?? '[{"p":[-2.3,1.45,-8.1],"l":[-4.5,0.72,-6.3],"fov":60},{"p":[1.6,1.5,-6.4],"l":[4.3,0.72,-8.7],"fov":60},{"p":[1.9,1.55,-6.4],"l":[0.1,0.85,-10.6],"fov":60}]')); // 幾個鏡頭平分時間
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.addInitScript(() => { window.__actSeed = 5; window.requestAnimationFrame = () => 0; // 主迴圈只跑第一格
  let s = 20261224; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), s | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; });
await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift, null, { timeout: 60000, polling: 200 });
await page.waitForTimeout(1500);
await page.evaluate((w) => { return new Promise((r) => setTimeout(() => { window.__game.advance(w); r(); }, 200)); }, warm);
await page.waitForTimeout(800); // 延後載入的動作檔載完
const dir = out.replace(/\.\w+$/, '') + '-frames'; mkdirSync(dir, { recursive: true });
const n = process.env.STILL ? 1 : Math.round(sec * 30);
for (let from = 0; from < n; from += 30) {
  const shots = await page.evaluate(({ cams, k, from, n, talk }) => {
    const g = window.__game, list = [];
    for (let i = 0; i < k; i++) {
      const at = from + i, c = cams[Math.min(cams.length - 1, Math.floor(at / n * cams.length))];
      // 每個鏡頭裡挑一個最近的人跟旁邊碎念幾句（對話線接上之前，坐著講話的樣子先這樣看）
      if (talk && at === Math.round(n / cams.length * Math.floor(at / n * cams.length)) + 45) {
        const near = g.shift.crowd.list.map((x) => x.person).filter((p) => /^sit/.test(p.action)).sort((a, b) => a.group.position.distanceTo({ x: c.l[0], y: 0, z: c.l[2] }) - b.group.position.distanceTo({ x: c.l[0], y: 0, z: c.l[2] }));
        near[0]?.speak?.({ mood: at < n / 2 ? 'complain' : 'angry', seconds: 4, text: '等這麼久，到底是在辦什麼啦！號碼都沒有在動欸。', target: near[1] });
      }
      g.advance(1 / 30);
      g.camera.position.set(...c.p); g.camera.lookAt(...c.l); g.camera.fov = c.fov; g.camera.updateProjectionMatrix();
      if (g.player.hands) g.player.hands.visible = false;
      g.renderer.render(g.scene, g.camera); list.push(g.renderer.domElement.toDataURL('image/jpeg', 0.88));
    }
    return list;
  }, { cams: cam, k: Math.min(30, n - from), from, n, talk: !process.env.QUIET });
  shots.forEach((s, i) => writeFileSync(`${dir}/${String(from + i).padStart(4, '0')}.jpg`, Buffer.from(s.split(',')[1], 'base64')));
}
if (!process.env.STILL) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', out]);
console.log(out, n, await page.evaluate(() => window.__game.shift.crowd.list.map((c) => `${c.person.action}@${c.person.group.position.x.toFixed(1)},${c.person.group.position.z.toFixed(1)}`).join(" ")));
await browser.close();
