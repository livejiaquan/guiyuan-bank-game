// 混音量測：開槍時別的聲音壓低多少、多久回來；有人講話時一直開槍，話比背景大幾 dB；左右、遠近對不對。
// node tools/sfx/mix-check.mjs [網址]   標準：講話比背景至少高 6 dB（跟 tools/loud-test.mjs 一樣）、離右邊 4 公尺右耳大、越遠越小聲、沒有破音
import { openGame } from './rec.mjs';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', { page, rec, close } = await openGame(url, { q: '&absurd=none' });
let bad = 0; const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${info}`); };
await page.evaluate(() => {
  const g = __game, s = g.shift, a = g.audio; s.ambience?.stop?.(0); s.street?.stop?.(0); s.nextArrival = 1e9; s.react.mayhem.ambience.update = () => {}; s.react.mayhem.ambience.stop();
  g.player.pos.set(0, 0, 1.05); const play = a.play; let mine = false; a.play = (...x) => (mine ? play(...x) : null); // 只放這裡要量的，別讓路人插進來
  window.P = (n, o) => { mine = true; const r = a.play(n, o); mine = false; return r; }; window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.GUN = (o = {}) => { const e = g.camera.position; return { at: { x: e.x + (o.x ?? 0.25), y: e.y - 0.15, z: e.z + (o.z ?? -0.55) }, volume: o.volume ?? 0.8 }; };
});
// 一、壓低和回復
if (await page.evaluate(() => !!__game.audio.hushes)) for (const [title, name, o] of [['手槍', 'wp_shot', {}], ['霰彈槍', 'wp_boom', { volume: 0.96 }], ['10 公尺外的手槍', 'wp_shot', { z: -10 }]]) {
  const c = await page.evaluate(async ([name, o]) => { const h = __game.audio.hushes[0].gain, ctx = __game.audio.ctx, t0 = ctx.currentTime, out = []; P(name, GUN(o)); while (ctx.currentTime < t0 + 1.2) { out.push([ctx.currentTime - t0, h.value]); await wait(4); } return out; }, [name, o]);
  const gap = Math.max(...c.slice(1).map((x, i) => x[0] - c[i][0])); if (gap > 0.04) { check(`${title}：機器太忙，中間 ${(gap * 1000).toFixed(0)} 毫秒沒量到`, false, '重跑一次'); continue; }
  const low = Math.min(...c.map((x) => x[1])), at = c.find((x) => x[1] < low + 0.02)[0], back = c.findLast((x) => x[1] < 0.9)?.[0] ?? 0;
  check(`${title}：別的聲音壓到 ${(20 * Math.log10(low)).toFixed(1)} dB`, low < 0.95 && back < 0.8 && c.at(-1)[1] > 0.97, `${(at * 1000).toFixed(0)} 毫秒壓到底，${(back * 1000).toFixed(0)} 毫秒後回到九成`);
}
// 二、講話時連續開槍
const talk = (gun) => page.evaluate(async (gun) => {
  const g = __game, s = g.shift, a = g.audio, v = s.voice, d = s.director; d.reset(); d.hold = null;
  const tap = (n) => { const q = a.ctx.createAnalyser(); q.fftSize = 1024; n.connect(q); return q; }, T = a.taps(), V = tap(T.voice), B = T.back.map(tap), buf = new Float32Array(1024), pw = (q) => { q.getFloatTimeDomainData(buf); let e = 0; for (const x of buf) e += x * x; return e / 1024; };
  window.amb ??= [a.loop('amb_lobby', { volume: 0.55 }), a.loop('amb_street', { at: { x: 0, y: 1.5, z: -15 }, volume: 0.8 }), a.loop('amb_aircon', { volume: 1 })]; await wait(400);
  const V3 = g.player.pos.constructor, person = { setMouth() {}, getHeadPosition: (t) => (t ?? new V3()).set(1, 1.55, -1.15), group: { parent: 1, position: new V3(1, 0, -1.15) } };
  v.say({ name: '客人', key: 'cust_angry_0_m', person, tier: 'A', flow: true }); for (let i = 0; i < 80 && !v.current; i++) await wait(25);
  const src = v.current, e = [], f = []; let next = 0; if (!src) return null; await wait(120);
  for (let i = 0; i < 260 && v.current === src; i++) { if (gun && a.ctx.currentTime >= next) { next = a.ctx.currentTime + gun[1]; P(gun[0], GUN()); } e.push(pw(V)); f.push(B.reduce((n, q) => n + pw(q), 0)); await wait(20); }
  const top = Math.max(...e), on = e.map((x, i) => [x, f[i]]).filter(([x]) => x > top * 0.02), avg = (i) => on.reduce((n, x) => n + x[i], 0) / on.length, db = (x) => 10 * Math.log10(x + 1e-12);
  return { v: db(avg(0)), b: db(avg(1)), clear: on.filter(([x, y]) => x > y).length / on.length, n: on.length };
}, gun);
for (const [title, gun] of [['沒有開槍', null], ['手槍一直開（0.3 秒一發）', ['wp_shot', 0.3]], ['霰彈槍一直開（1.1 秒一發）', ['wp_boom', 1.1]]]) { const r = await talk(gun); check(`講話時${title}`, r && r.v - r.b >= 6, r ? `講話比背景高 ${(r.v - r.b).toFixed(1)} dB，${(r.clear * 100).toFixed(0)}% 的時間話比較大聲（${r.n} 格）` : '沒有開口'); await page.waitForTimeout(500); }
// 三、左右、遠近、破音
// 剛剛有人說話，遊戲會把鏡頭轉過去：停掉遊戲迴圈，面向正前方再量，左右才有意義
await page.evaluate(() => { for (const l of window.amb) l.stop(0); const g = __game; window.requestAnimationFrame = () => 0; g.shift.voice.current?.stop?.(); g.camera.position.set(0, 1.62, 1.05); g.camera.rotation.set(0, 0, 0); g.camera.updateMatrixWorld(true); g.audio.update(0.016); }); await page.waitForTimeout(400);
const pow = (x) => { let e = 0; for (const v of x) e += (v / 32768) ** 2; return 10 * Math.log10(e / x.length + 1e-12); }, peak = (c) => { let p = 0; for (const x of [c.L, c.R]) for (const v of x) p = Math.max(p, Math.abs(v)); return 20 * Math.log10(p / 32768 + 1e-9); };
// 引擎每次會隨機挑變化版；量遠近時釘住第一次挑到的那幾個檔，不然量到的是「哪個檔比較大聲」
await page.evaluate(() => {
  const ctx = __game.audio.ctx, make = ctx.createBufferSource.bind(ctx), P0 = AudioBufferSourceNode.prototype, buffer = Object.getOwnPropertyDescriptor(P0, 'buffer'), kept = {}; let key = null, n = 0;
  ctx.createBufferSource = () => { const node = make(); if (!key) return node; const k = key + n++, start = node.start.bind(node);
    Object.defineProperty(node, 'buffer', { get: () => buffer.get.call(node), set: (b) => buffer.set.call(node, (kept[k] ??= { b }).b) }); node.start = (t = 0, o = 0) => start(t, kept[k].o ??= o); return node; };
  window.SAME = (name, o) => { key = name; n = 0; P(name, o); key = null; };
});
const one = async (name, o) => { const c = await rec(name === 'door_slide' ? 1.3 : 0.75, () => page.evaluate(([n, o]) => { SAME(n, GUN(o)); }, [name, o])); return { l: pow(c.L), r: pow(c.R) }; };
for (const name of ['wp_shot', 'wp_hit_wood', 'footstep', 'door_slide']) {
  const L = await one(name, { x: -4, z: -0.1 }), R = await one(name, { x: 4, z: -0.1 }), D = []; for (const z of [-1.5, -5, -12]) { const c = await one(name, { x: 0, z }); D.push(Math.max(c.l, c.r)); }
  check(`${name} 左右`, L.l - L.r > 6 && R.r - R.l > 6, `左邊 4 公尺：左耳大 ${(L.l - L.r).toFixed(1)} dB；右邊：右耳大 ${(R.r - R.l).toFixed(1)} dB`);
  check(`${name} 遠近`, D[0] > D[1] && D[1] > D[2], `1.5／5／12 公尺：${D.map((x) => x.toFixed(1)).join('／')} dB`);
}
const all = await rec(1.2, () => page.evaluate(async () => { for (let i = 0; i < 3; i++) { P('wp_boom', GUN({ volume: 1.2 })); P('hit_hard', GUN({})); P('s_glass_1', GUN({})); P('crowd_gasp', {}); P('alarm_bell', {}); await wait(120); } }));
check('一堆東西同時響', peak(all) < -0.5, `最高 ${peak(all).toFixed(1)} dB`);
if (page.errs.length) check('頁面沒有錯誤', false, page.errs.join('；')); await close(); process.exit(bad ? 1 : 0);
