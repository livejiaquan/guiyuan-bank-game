// 人物動作的連續影格和影片：開 tools/motion-stage.html，時間一格一格推，排成一張圖或存成 mp4。
// node tools/motion-shots.mjs <outDir> [baseUrl]
//   JOBS='[{"id":"furious","who":0,"place":"counter","mood":"furious","line":0,"from":0,"to":4,"every":0.2}]'
//   每個 job：who 第幾個人、place counter｜free｜walk｜sit、mood＋line（LINES 第幾句）、hit [部位, 力道, 方向]、at 幾秒時打、
//   script [{at, mood, line} 或 {at, hit}] 照時間排的一整段（影片會混入那幾句語音）、
//   first 第一招用哪個手勢（performance.js 的 G）、act 直接設動作、cam {p,l,fov}、from/to/every 影格時間、cols、video 存 mp4（每秒 30 格）
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';

const out = process.argv[2] ?? 'shots-motion', base = process.argv[3] ?? 'http://127.0.0.1:5391/';
const jobs = JSON.parse(process.env.JOBS ?? '[]');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const W = +(process.env.W ?? 300), H = +(process.env.H ?? 420);
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text()); });
await page.addInitScript(() => { window.__actSeed = 5; let s = 20261224; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), s | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; });
for (const job of jobs) {
  await page.goto(base + 'tools/motion-stage.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__stage);
  await page.waitForTimeout(300);
  const { shots: images, heard } = await page.evaluate(async (j) => {
    const G = window.__stage; G.manual();
    G.setPerson(j.who ?? 0); G.setPlace(j.place ?? 'counter'); if (j.speed) G.S.speed = j.speed;
    G.frameAt(j.cam ?? G.CAMS[j.place ?? 'counter']);
    const heard = [], dt = 1 / 30, shots = [], n = Math.round((j.to ?? 3) / dt), every = j.video ? 1 : Math.round((j.every ?? 0.2) / dt), from = Math.round((j.from ?? 0) / dt);
    const walk = j.place === 'walk', offset = G.camera.position.clone().sub(new G.THREE.Vector3(0, 0.9, -1));
    for (let i = 0; i < 45; i++) G.step(dt); // 先站好
    G.S.t = 0;
    if (j.act) G.S.person.setAction(j.act);
    if (j.mood) await G.say(j.mood, j.line === undefined ? undefined : G.LINES[j.line], { sound: false });
    if (j.first && G.S.person._talk) G.S.person._talk.first = j.first;
    for (let i = 0; i <= n; i++) {
      if (j.hit && Math.abs(i * dt - (j.at ?? 0)) < dt / 2) G.hit(...j.hit);
      for (const e of j.script ?? []) if (Math.abs(i * dt - e.at) < dt / 2) { if (e.hit) G.hit(...e.hit); else { await G.say(e.mood, G.LINES[e.line], { sound: false }); heard.push([i * dt, G.LINES[e.line][2]]); } }
      if (j.then && Math.abs(i * dt - j.then.at) < dt / 2) await G.say(j.then.mood, G.LINES[j.then.line], { sound: false });
      G.step(dt);
      if (walk) { const g = G.S.person.group.position; G.camera.position.copy(g).add(offset).setY(1.4); G.camera.lookAt(g.x, 0.9, g.z); }
      if (i >= from && (i - from) % every === 0) { G.draw(); shots.push(G.renderer.domElement.toDataURL('image/jpeg', 0.88)); }
    }
    return { shots, heard };
  }, job);
  const dir = `${out}/${job.id}-frames`; mkdirSync(dir, { recursive: true });
  images.forEach((src, i) => writeFileSync(`${dir}/${String(i).padStart(4, '0')}.jpg`, Buffer.from(src.split(',')[1], 'base64')));
  if (job.video) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${dir}/%04d.jpg`, ...heard.flatMap(([, key]) => ['-i', `public/voices/${key}.mp3`]),
    ...(heard.length ? ['-filter_complex', heard.map(([at], i) => `[${i + 1}:a]adelay=${Math.round(at * 1000)}:all=1[a${i}]`).join(';') + ';' + heard.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${heard.length}:normalize=0,apad[a]`, '-map', '0:v', '-map', '[a]', '-shortest', '-c:a', 'aac'] : []), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', `${out}/${job.id}.mp4`]);
  else { const cols = job.cols ?? 8; execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${dir}/%04d.jpg`, '-vf', `tile=${cols}x${Math.ceil(images.length / cols)}:padding=2`, '-frames:v', '1', `${out}/${job.id}.jpg`]); }
  console.log(job.id, images.length);
}
await browser.close();
