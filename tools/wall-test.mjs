// 人不能跑到牆外、卡在櫃子裡：坐辦公椅噴滅火器往四面八方亂衝（含掉格的大步）、走路亂撞；真的被放到牆外，按著走會自己回來。
// node tools/wall-test.mjs [網址]
import { args, launch, openGame } from './play-kit.mjs';
const { base } = args(), b = await launch(); let bad = 0;
const check = (n, ok, more) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${n}　${more === undefined ? '' : JSON.stringify(more)}`); };
const one = async (lane) => {
  const G = await openGame(b, { base, seed: 5 + lane }), page = G.page;
  await page.evaluate(async () => {
    await K.fresh(); K.calm(); const s = K.s; s.nextArrival = 1e6;
    const Z = [{ x: [-8.6, 8.6], z: [-13.6, -0.9] }, { x: [-8.5, 8.5], z: [0.75, 4.3] }, { x: [8.24, 8.52], z: [-1.2, 1.0] }], C = s.branch.colliders, E = 1e-3;
    window.legal = (p) => Z.some((r) => p.x >= r.x[0] - E && p.x <= r.x[1] + E && p.z >= r.z[0] - E && p.z <= r.z[1] + E) && !C.some((c) => p.x > c.minX + E && p.x < c.maxX - E && p.z > c.minZ + E && p.z < c.maxZ - E);
    let q = 7; window.rnd = () => (q = (q * 48271) % 2147483647) / 2147483647;
  });
  if (lane === 0) { // 椅子：每 0.5 秒換一個方向、最快 9 公尺；一格有時 1/30 秒、有時 1/8 秒（手機掉格）
    const r = await page.evaluate(async () => {
      const s = K.s, k = s.absurd.rocket, out = []; let n = 0, max = 0; k.debugRide(5.3, 2.6, 2.5);
      for (let i = 0; i < 1600; i++) {
        if (!k.riding) k.debugRide(5.3, 2.6, 2.5);
        if (i % 12 === 0) { const a = rnd() * 6.283, v = 5 + rnd() * 4; k.vel.set(Math.sin(a) * v, 0, Math.cos(a) * v); }
        const dt = i % 5 ? 1 / 30 : 1 / 8; g(dt); n++; max = Math.max(max, k.vel.length());
        if (!legal(k.pos)) { out.push([+k.pos.x.toFixed(2), +k.pos.z.toFixed(2)]); k.debugRide(5.3, 2.6, 2.5); }
      }
      function g(dt) { K.g.advance(dt, dt); }
      return { 步數: n, 最快: +max.toFixed(1), 跑出去: out.length, 位置: out.slice(0, 5), 錯: K.errors };
    });
    check('椅子亂衝：每一步都在能站的地方', r.跑出去 === 0 && r.步數 === 1600 && r.最快 > 4 && !r.錯.length, r);
  } else { // 走路
    const r = await page.evaluate(async () => {
      const P = K.P, out = [], stuck = []; let q = 0; P.pos.set(3, 0, 2.2);
      for (let i = 0; i < 900; i++) { if (i % 25 === 0) { P.yaw = rnd() * 6.283; P.keys.w = true; } K.g.advance(i % 5 ? 1 / 30 : 1 / 8, 1 / 30); if (!legal(P.pos) && !K.ch.run.climb) out.push([+P.pos.x.toFixed(2), +P.pos.z.toFixed(2)]); }
      P.keys.w = false; await K.run(1.5);
      const spots = [[5.2, 4.7], [-3, 5.2], [8.95, 2.4], [-9.1, 1.8], [0, -14.4], [9.2, -5], [2.6, 4.9], [6.8, 4.75]];
      for (const [x, z] of spots) for (const yaw of [0, 1.57, 3.14, 4.71]) { q++; P.pos.set(x, 0, z); P.yaw = yaw; P.keys.w = true; await K.run(1.2); P.keys.w = false; if (!legal(P.pos)) stuck.push([x, z, yaw]); }
      return { 走出去: out.length, 位置: out.slice(0, 5), 放到牆外: q, 回不來: stuck };
    });
    check('走路亂撞：每一步都在能站的地方', r.走出去 === 0, r); check('被放到牆外：往任何方向按著走，1.2 秒內回得來', !r.回不來.length && r.放到牆外 === 32, r.回不來);
  }
};
await Promise.all([one(0), one(1)]); console.log(bad ? `${bad} 項沒過` : '全部通過'); await b.close(); process.exit(bad ? 1 : 0);
