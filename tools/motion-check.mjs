// 量人物動作：站著和走路時腳滑多遠、關節最快轉多快、左右手是不是一起動、有沒有突然跳、有沒有穿到地板下。
// 手腳量的是「指向」轉多快，繞自己軸的自轉不算（看不出來）
// node tools/motion-check.mjs [baseUrl]   開著 dev server 跑；時間一格 1/60 秒自己推，不看畫面
import { chromium } from 'playwright-core';
const detail = !!process.env.DETAIL; // DETAIL=1 列出每一次突跳的時間和當時在做什麼
const base = process.argv[2] ?? 'http://127.0.0.1:5391/';
const jobs = [
  { id: '走路', place: 'walk', sec: 8 }, { id: '站著沒事', place: 'free', sec: 12 }, { id: '坐著沒事', place: 'sit', sec: 10 },
  { id: '窗口暴怒', place: 'counter', mood: 'furious', line: 2, sec: 4 }, { id: '站著生氣', place: 'free', who: 3, mood: 'angry', line: 4, sec: 4 },
  { id: '邊走邊罵', place: 'walk', mood: 'angry', line: 4, sec: 4 }, { id: '踉蹌', place: 'free', hit: ['body', 0.75], sec: 3.2 },
  { id: '倒地', place: 'free', hit: ['head', 1.9], sec: 6 }, { id: '往前撲', place: 'free', hit: ['body', 1.2, -1], sec: 6 },
];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const one = async (job) => {
  const page = await browser.newPage({ viewport: { width: 200, height: 260 } });
  page.on('pageerror', (e) => console.log('pageerror', job.id, e.message));
  await page.addInitScript(() => { window.__actSeed = 5; let s = 7; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), s | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; });
  await page.goto(base + 'tools/motion-stage.html'); await page.waitForFunction(() => window.__stage); await page.waitForTimeout(400);
  const row = await page.evaluate(async (j) => {
    const G = window.__stage, V = G.THREE.Vector3; G.manual(); G.setPerson(j.who ?? 0); G.setPlace(j.place);
    const dt = 1 / 60; for (let i = 0; i < 90; i++) G.step(dt);
    if (j.mood) await G.say(j.mood, G.LINES[j.line], { sound: false });
    if (j.hit) G.hit(...j.hit);
    const m = G.S.person._model, joints = { 上臂左: m.arms[0].upper, 上臂右: m.arms[1].upper, 前臂左: m.arms[0].lower, 前臂右: m.arms[1].lower, 身體: m.torso, 頭: m.head, 大腿左: m.legs[0].leg, 大腿右: m.legs[1].leg, 小腿左: m.legs[0].knee, 小腿右: m.legs[1].knee };
    const jumps = []; let last = null, slide = 0, down = 0, worst = [0, ''], jerk = 0, low = 9, lastV = null; const speed = [[], []];
    for (let i = 0; i < j.sec * 60; i++) {
      G.step(dt); G.S.person.group.updateMatrixWorld(true);
      const q = Object.fromEntries(Object.entries(joints).map(([k, o]) => [k, o.quaternion.clone()]));
      const feet = m.legs.map((l) => l.knee.localToWorld(new V(0, -0.40, 0))), hands = m.arms.map((a) => a.hand.getWorldPosition(new V()));
      const local = m.arms.map((a) => a.hand.getWorldPosition(new V()).sub(m.torso.getWorldPosition(new V()))), head = m.head.getWorldPosition(new V());
      low = Math.min(low, head.y - 0.05, ...hands.map((h) => h.y), ...feet.map((f) => f.y));
      if (last) {
        feet.forEach((f, k) => { if (f.y < last.floor + 0.012 && last.feet[k].y < last.floor + 0.012) { slide += Math.hypot(f.x - last.feet[k].x, f.z - last.feet[k].z); down += dt; } });
        for (const k in q) { const w = (/臂|腿/.test(k) ? new V(0, -1, 0).applyQuaternion(q[k]).angleTo(new V(0, -1, 0).applyQuaternion(last.q[k])) : q[k].angleTo(last.q[k])) / dt; if (w > 30) jumps.push(`${(i * dt).toFixed(2)}s ${k} ${Math.round(w * 57.3)} ${G.S.person.doing}`); if (w > worst[0]) worst = [w, k]; }
        local.forEach((p, k) => speed[k].push(p.distanceTo(last.local[k]) / dt));
        const v = hands.map((h, k) => h.clone().sub(last.hands[k]).divideScalar(dt)); if (lastV) v.forEach((a, k) => { const J = a.distanceTo(lastV[k]); jerk = Math.max(jerk, J); if (J > 2.5) jumps.push(`${(i * dt).toFixed(2)}s 手${k} ${J.toFixed(1)} ${G.S.person.doing}`); }); lastV = v;
      }
      last = { q, feet, hands, local, floor: last?.floor ?? Math.min(...feet.map((f) => f.y)) };
    }
    const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length, [a, b] = speed, A = mean(a), B = mean(b);
    const cov = mean(a.map((x, i) => (x - A) * (b[i] - B))), sd = Math.sqrt(mean(a.map((x) => (x - A) ** 2)) * mean(b.map((x) => (x - B) ** 2)));
    return { 項目: j.id, '腳滑 cm/秒': +(slide / Math.max(down, dt) * 100).toFixed(2), '最快關節 度/秒': Math.round(worst[0] * 57.3), 哪個: worst[1], '手速突變 m/s': +jerk.toFixed(2), 左右手同步: +(sd ? cov / sd : 0).toFixed(2), '最低點 m': +low.toFixed(3), jumps };
  }, job);
  await page.close(); return row;
};
const rows = await Promise.all(jobs.map(one));
if (detail) for (const r of rows) console.log(r.項目, r.jumps.slice(0, 24));
console.table(rows.map(({ jumps, ...r }) => r));
await browser.close();
