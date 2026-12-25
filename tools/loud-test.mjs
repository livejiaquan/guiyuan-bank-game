// 說話聽不聽得到：每一種說話放一句真的錄音，量說話那一路和背景那一路（環境音、音樂、音效）進到壓縮器之前各多大聲，差幾 dB。
// node tools/loud-test.mjs [vite 網址]   標準：說話比背景至少高 6 dB
import { chromium } from 'playwright-core';
import { fromSrc } from './from-src.mjs';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/';
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const KINDS = ['窗口客人', '叫號廣播', '襄理辦公室', '珮珮姐', '警衛', '大廳 5 公尺', '大廳 9 公尺', '大廳 13 公尺', '你自己', '對手戲悄悄話', '對手戲小聲', '對手戲平常', '對手戲大吼', '對手戲電話', '警車過場', '派出所', '大廳鼓譟時客人'];
const out = [];
async function one(kinds) {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await fromSrc(p, url); await p.goto(`${url}?shot=play&quality=low&absurd=none`);
  await p.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.pace, null, { timeout: 90000, polling: 200 });
  out.push(...await p.evaluate(async (kinds) => {
    const g = __game, s = g.shift, a = g.audio, v = s.voice, d = s.director, w = (ms) => new Promise((r) => setTimeout(r, ms)), res = []; g.renderer.render = () => {}; await a.unlock(); await a.samplesReady; a.setListener(g.camera);
    s.ambience?.stop?.(0); s.street?.stop?.(0); s.ambience = a.loop('amb_lobby', { volume: 0.55 }); s.street = a.loop('amb_street', { at: { x: 0, y: 1.5, z: -15 }, volume: 0.8 });
    const tap = (n) => { const q = a.ctx.createAnalyser(); q.fftSize = 2048; n.connect(q); return q; }, T = a.taps(), V = tap(T.voice), B = T.back.map(tap), buf = new Float32Array(2048), pw = (q) => { q.getFloatTimeDomainData(buf); let e = 0; for (const x of buf) e += x * x; return e / buf.length; }, db = (x) => 10 * Math.log10(Math.max(1e-12, x));
    const say = (o) => ({ ...o, tier: 'A', flow: true }), at = (z) => ({ getHeadPosition: (t) => (t ?? new g.player.pos.constructor()).set(1, 1.55, 1.05 - z), group: { parent: 1, position: new g.player.pos.constructor(1, 0, 1.05 - z) } });
    const keys = Object.keys(v.manifest), male = 'cust_angry_0_m';
    // 量的時候剛好叫號、有人走過、開抽屜，差的 dB 會忽大忽小：只留下面自己放的音效，環境音、鼓譟是 loop，不受影響
    const play = a.play.bind(a); let mine = false; a.play = (...x) => (mine ? play(...x) : null);
    for (const kind of kinds) {
      s.nextArrival = 1e9; d.reset(); d.hold = null; a.setScene(1, 1, 0.01); let o = { name: '客人', key: male }, voices = null; let scene = null, crowd = null;
      if (kind === '窗口客人') o.person = at(2.2); if (kind === '叫號廣播') o = { name: '叫號廣播', key: 'call_101' };
      if (kind === '襄理辦公室') o = { name: '林襄理', key: 'boss_patrol_0', person: s.boss }; if (kind === '珮珮姐') o = { name: '珮珮姐', key: 'coworker_nag_0', person: s.coworker }; if (kind === '警衛') o = { name: '警衛阿龍', key: 'guard_misc_0', person: s.guard };
      const m = kind.match(/大廳 (\d+)/); if (m) o.person = at(+m[1]); if (kind === '你自己') { const def = await fetch('/voices/scenes/baby.json').then((r) => r.json()); Object.assign(v.manifest, def); o = { name: '你', key: Object.keys(def).find((x) => /_c\d$/.test(x)) }; }
      if (kind.startsWith('對手戲')) { const def = await fetch('/voices/scenes/baby.json').then((r) => r.json()); Object.assign(v.manifest, def); const k = Object.keys(def), id = 'baby'; o = { name: '客人', key: k.find((x) => !/_c\d$/.test(x)), person: at(1.6) };
        const vol = { 悄悄話: 'whisper', 小聲: 'low', 平常: 'normal', 大吼: 'shout', 電話: 'normal' }[kind.slice(3)]; const { Mix } = await import('/src/scene-play/sound.js'); scene = new Mix(s, s.coworker); scene.line(vol); o.gain = { whisper: 0.7, low: 0.8, normal: 1, shout: 1.5 }[vol]; if (kind.endsWith('電話')) { o.phone = true; } if (vol === 'whisper') o.key = [...k].find((x) => /whisper/.test(def[x].mood ?? '')) ?? o.key; }
      if (kind === '警車過場') { mine = true; a.setScene(0.35, 1); a.play('door_slide', { volume: 0.9 }); a.play('police_siren_far', { volume: 0.5 }); a.play('car_pull_away', { volume: 1 }); mine = false; await w(200); a.setScene(0.35, 0.18, 0.3); await w(250); o = { name: '珮珮姐', key: 'coworker_nag_0', person: at(5) }; }
      if (kind === '派出所') { a.setScene(0, 1); o = { name: '員警', key: 'boss_patrol_0', person: at(1) }; }
      if (kind === '大廳鼓譟時客人') { a.setTension(1); crowd = a.loop('amb_crowd_angry', { volume: 0.8 }); o.person = at(2.2); }
      await w(kind === '警車過場' ? 50 : 500); const e = [], f = []; v.say(say(o)); const oo = d.cur; for (let i = 0; i < 80 && !v.current; i++) await w(25);
      const src = v.current; for (let i = 0; i < 100 && v.current === src && src; i++) { e.push(pw(V)); f.push(B.reduce((n, q) => n + pw(q), 0)); await w(40); }
      const top = Math.max(...e), on = e.map((x, i) => [x, f[i]]).filter(([x]) => x > top * 0.02), avg = (i) => on.reduce((n, x) => n + x[i], 0) / on.length;
      const dist = o.person ? o.person.getHeadPosition(new g.player.pos.constructor()).distanceTo(g.camera.position) : null; res.push([kind, dist && +dist.toFixed(1), +db(avg(0)).toFixed(1), +db(avg(1)).toFixed(1), +(db(avg(0)) - db(avg(1))).toFixed(1), d.pack.view.list.some((b) => b.small)]); scene?.dispose(); crowd?.stop(0); a.setTension(0); await w(700);
    } return res;
  }, kinds));
}
const n = 4; await Promise.all(Array.from({ length: n }, (_, i) => one(KINDS.filter((_, k) => k % n === i)).catch((e) => console.log('FAIL', e.message.slice(0, 300)))));
await b.close(); out.sort((a, b) => KINDS.indexOf(a[0]) - KINDS.indexOf(b[0]));
for (const [k, m, x, y, z, small] of out) console.log(`${z >= 6 ? '✓' : '✗'} ${k}${m ? `（${m} 公尺）` : ''}　說話 ${x} dB、背景 ${y} dB、高 ${z} dB${small ? '（畫面只有…）' : ''}`);
process.exit(out.length === KINDS.length && out.every((x) => x[4] >= 6) ? 0 : 1);
