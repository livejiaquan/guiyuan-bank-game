// 整班流量測試：照畫面提示辦業務，每個動作之間停「真人的反應時間」，跑完 14:00～結局。
// 檢查：叫到的人都走得到窗口（沒有人過號，含從大廳各處走過來）、2 號叫的人也走得到、沒有 JS 錯誤；
// 玩家每次外場任務和走回櫃檯都不超過 4 分鐘遊戲時間。順便印出調平衡要看的數字。
// 辦幾位（速度 2.5＝正常玩）：每一班至少 8 位，不到就列出那班的時間花在哪；DAYS=10 連上 10 班（分兩頁，各上 5 班），平均要 12 位以上。
//   被帶去派出所的班另外列，不算進「至少 8 位」；平均兩種都印，合不合格看 10 班全部。
// 真的按鍵：E 拿和用、按住 Q 走過去；手機那一頁用手指點畫面。電腦和手機各開一頁，三種速度是連著上的三班（按「再上一班」）。
// node tools/shift-sim.mjs [url] [每個動作停幾秒，逗號分隔，一個數字跑一班]　　DEVICE=pc 或 phone 只跑一種　　DAYS=10 只量辦幾位
import { bridge, launch } from './play-kit.mjs';
import { voiceLine, watchVoices } from './voice-watch.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const DAYS = +(process.env.DAYS ?? 0), MEAN = 12, FLOOR = 8, paces = DAYS ? Array(DAYS).fill(2.5) : (process.argv[3] ?? '1.2,2.5,4').split(',').map(Number);
const errors = [];
let walk = null;

const browser = await launch();
async function run(touch, list) {
  const page = await (await browser.newContext(touch ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } })).newPage(), out = [];
  page.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) errors.push(e.message); });
  const voices = await watchVoices(page); // 每一句都要有錄音
  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await bridge(page, { touch });
  for (const [i, pace] of list.entries()) {
    if (i) { await page.evaluate(() => __in.press('#again')); await page.waitForFunction(() => window.__game.state() === 'play', null, { timeout: 15000 }); }
    await page.waitForFunction(() => window.__game?.shift?.phase === 'shift' && window.__game.shift.pace, null, { timeout: 60000 });
    out.push({ device: touch ? '手機' : '電腦', nth: i + 1, ...(await shift(page, pace, touch, !touch && !DAYS && i === 0)) });
  }
  { const v = await voices.end(); console.log(`${touch ? '手機' : '電腦'} ${voiceLine(v)}`); errors.push(...v.bad); }
  await page.context().close(); return out;
}
async function shift(page, pace, touch, checkWalk) {
  await page.evaluate(() => {
    // 每一段遊戲時間花在哪裡（分鐘）：辦得少的時候才知道是在等人講話、演對手戲、等派出所，還是在自己判斷
    const g0 = window.__game; if (!g0.__adv) { g0.__adv = g0.advance; g0.advance = (dt, ...a) => {
      const S = g0.shift, m = S?.minutes ?? 0, v = S?.svc, R = S?.react;
      const k = !S ? '其他' : S.phase !== 'shift' ? '打烊抓帳' : S.sceneplay?.on ? '對手戲' : S.bail ? '保釋' : S.police?.chasing || R?.rage?.hot || R?.rage?.talk?.on || R?.rage?.goal?.() ? '奧客鬧場' : R?.greet?.on ? '等你開口' : S.errand ? '外場' : !v ? '窗口沒人' : !v.arrived ? '客人走過來' : S.police?.helping?.(v) || v.waitPolice ? '等派出所' : S.step == null ? '辦完等客人走' : S.step === 'stamp' ? '看單子蓋章' : '其他步驟';
      const out = g0.__adv(dt, ...a), q = window.__sim; if (q) { (q.where ??= {})[k] = (q.where[k] ?? 0) + Math.max(0, (S?.minutes ?? 0) - m); if (k === '對手戲' && q.wk !== k) q.scenes = (q.scenes ?? 0) + 1; q.wk = k; const sec = Math.max(0, (S?.minutes ?? 0) - m) * (S?.secPerMin ?? 6.6); q.bored = /^(窗口沒人|客人走過來)$/.test(k) ? (q.bored ?? 0) + sec : 0; q.boredMax = Math.max(q.boredMax ?? 0, q.bored); } return out; }; }
    const s = window.__game.shift, toast = s.hud.toast.bind(s.hud);
    window.__sim = { dead: [], missed: [], waits: [], stuck2: 0, stuck2log: [], cut2: [], last2: null, trips: [], tk: null };
    s.hud.toast = (t, ...a) => { if (/過號/.test(t)) window.__sim.missed.push(`${Math.floor(s.minutes / 60)}:${String(Math.floor(s.minutes % 60)).padStart(2, '0')} ${t}（${window.__sim.track}）`); return toast(t, ...a); };
  });
  if (checkWalk) {
    walk = await page.evaluate(() => {
      const g = window.__game, s = g.shift, a = g.branch.anchors, c = s.crowd.list[0], V = c.pos.constructor;
      const keep = { pos: c.pos.clone(), speed: c.speed, state: c.state }, bad = []; let n = 0;
      const pts = [...a.seats.map((q) => q.pos), a.ticketMachine, a.entrance];
      for (let x = -7.2; x <= 7.2; x += 1.2) for (let z = -13; z <= -3; z += 1) pts.push(new V(x, 0, z));
      for (const x of [-3, 0, 3]) pts.push(new V(x, 0, -19.5));
      for (const k of s.crowd.colliders) for (let u = 0; u <= 1; u += 0.2) for (const q of [[k.minX + (k.maxX - k.minX) * u, k.minZ - 0.3], [k.minX + (k.maxX - k.minX) * u, k.maxZ + 0.3], [k.minX - 0.3, k.minZ + (k.maxZ - k.minZ) * u], [k.maxX + 0.3, k.minZ + (k.maxZ - k.minZ) * u]]) if (Math.abs(q[0]) < 7.6 && q[1] > -13.5 && q[1] < -2.4) pts.push(new V(q[0], 0, q[1])); // 貼著家具
      const inside = (q) => s.crowd.colliders.some((k) => q.x > k.minX - 0.15 && q.x < k.maxX + 0.15 && q.z > k.minZ - 0.15 && q.z < k.maxZ + 0.15);
      for (const from of pts) {
        if (inside(from)) continue;
        for (const [name, spot] of [['3 號', a.custSpot], ['2 號', new V(-3, 0, -1.05)]]) {
          c.state = 'called'; c.pos.copy(from); c.speed = 1.25; let ok = false, t = 0; n++;
          c.goTo(s.crowd.pathToWindow(c.pos, spot), () => { ok = true; });
          while (!ok && t < 32) { c.update(1 / 20, t); t += 1 / 20; }
          if (!ok || t > 20 + Math.max(0, -10 - from.z)) bad.push(`${from.x.toFixed(1)},${from.z.toFixed(1)}→${name} ${ok ? t.toFixed(1) + ' 秒' : '卡在 ' + c.pos.x.toFixed(1) + ',' + c.pos.z.toFixed(1)}`);
        }
      }
      c.path = []; c.onArrive = null; c.pos.copy(keep.pos); c.speed = keep.speed; c.state = keep.state;
      return { n, bad };
    });
  }
  const t0 = Date.now();
  let r;
  do {
    r = await page.evaluate(async ([pace, touch]) => {
      const g = window.__game, s = g.shift, P = g.player, sim = window.__sim;
      for (let k = 0; k < 3; k++) {
        if (g.state() === 'ending' || s.phase === 'ended') { trip(null); return { done: true }; }
        if (s.phase === 'audit') {
          trip(null);
          const c = s.coin?.mesh.position; if (!c) { g.advance(0.5); continue; }
          const o = [[0, 0.7], [0.6, 0.5], [-0.6, 0.5], [0, 1.1], [0.8, 0], [-0.8, 0]][(sim.a = (sim.a ?? -1) + 1) % 6];
          P.pos.set(c.x + o[0], 0, c.z + o[1]); aim(c); g.advance(0.05); await __in.use(); g.advance(0.3); continue;
        }
        sim.waits.push(s.crowd.waiting.length);
        // 有話可以選（對手戲、打招呼、勸說）：看一下就挑一句，不要每次都等到時間到
        { const n = document.querySelectorAll('#sceneSay.open .say').length; if (n) { g.advance(pace); const k = 1 + Math.floor(Math.random() * n); if (document.querySelector('#sceneSay.open .say')) { if (touch) await __in.press(`#sceneSay .say:nth-child(${k})`); else await __in.key(String(k)); } g.advance(0.3); continue; } }
        // 外場任務只算玩家真的在處理的時間：珮珮姐把客人指來 3 號時要先辦完那一位（遊戲也是這樣排），那段不算走路
        // 被抓、坐警車、保釋的過場：人是被帶走的，不是在走回櫃檯
        const ch = s.police.chase, held = s.bail || ch?.act || ch?.locked || ch?.jailed;
        trip(held ? null : s.errand && (!s.svc || P.pos.z < 0.7) ? 'errand' : P.pos.z < 0.7 ? 'back' : null, s.errand?.def.id);
        const p2 = s.peipei; // 2 號叫了人，等到逾時都沒走到（人還在往 2 號走才算；叫到一半鐵門拉下、人被趕走這種是叫號被打斷，另外列在 cut2）
        if (p2.state === 'calling') { if (sim.last2 !== p2.cust) { sim.from2 = `${p2.cust.pos.x.toFixed(1)},${p2.cust.pos.z.toFixed(1)}`; sim.t2 = s.minutes; } sim.last2 = p2.cust; } else { if (sim.last2 && p2.state !== 'serve' && !sim.last2.w2at) { const c = sim.last2, walking = s.crowd.list.includes(c) && c.state === 'w2'; if (walking) sim.stuck2++; (walking ? sim.stuck2log : sim.cut2).push(`A${c.number} ${s.crowd.list.includes(c) ? '狀態 ' + c.state : '已經不在場'}，在 ${c.pos.x.toFixed(1)},${c.pos.z.toFixed(1)}，還有 ${c.path?.length ?? 0} 段路，從 ${sim.from2} 出發，叫號後 ${((s.minutes - sim.t2) * 8).toFixed(0)} 秒（逾時是 22 秒），這時 ${Math.floor(s.minutes / 60)}:${String(Math.floor(s.minutes % 60)).padStart(2, '0')} ${s.phase}，珮珮姐 ${p2.state}`); } sim.last2 = null; }
        const svc = s.svc, t = P.autoTarget;
        { const w = sim.walks?.at(-1); if (w && !w.sec && svc?.customer === w.c && svc.arrived) { w.sec = +(s.pace.now - w.t).toFixed(1); w.held = +(w.c.heldT ?? 0).toFixed(1); } }
        if (svc && !svc.arrived) { const c = svc.customer, xz = (v) => `${v.x.toFixed(1)},${v.z.toFixed(1)}`; if (sim.who !== c) { sim.who = c; sim.from = xz(c.pos); sim.trail = []; (sim.walks ??= []).push({ c, from: sim.from, t: s.pace.now, z: c.pos.z }); } sim.trail.push(`${(svc.walkT ?? 0).toFixed(0)}s:${xz(c.pos)}`); sim.track = `從 ${sim.from} 走到 ${xz(c.pos)}，下一點 ${c.path[0] ? xz(c.path[0]) : '無'}，${c.state}；軌跡 ${sim.trail.join(' ')}`; }
        if (!t || (svc && !svc.arrived) || (!svc && !s.crowd.waiting.length && !s.errand)) { g.advance(0.5); continue; }
        // 走過去：真的按住 Q（手機拉搖桿走路在 touchtest 測，這裡用點提示貼紙那個自動走路），走到了才放開
        if (touch) P.guide(30); else await __in.down('q');
        for (let h = 0, still = 0; h < 120 && P.autoTarget; h++) { const q = P.autoTarget.pos, d = Math.hypot(q.x - P.pos.x, q.z - P.pos.z), x = P.pos.x, z = P.pos.z; if (d < 0.3 && !q.via) break; g.advance(0.25); still = Math.hypot(P.pos.x - x, P.pos.z - z) < 0.02 ? still + 1 : 0; if (still > 6) break; }
        if (touch) P.guideT = 0; else await __in.up('q');
        if (t.pick) t.look = t.pick[+(!!(s.svc?.flaw || s.svc?.verdict) === Math.random() < 0.8)]; /* 要自己決定的那一步：八成選對 */ // 手機：東西已經在畫面上，就跟真人一樣直接點它在畫面上的位置，不要硬把鏡頭轉到正中間（遊戲會再轉回去，那一下就點歪了）；不在畫面上才轉過去
        const see = (q) => { g.camera.updateMatrixWorld(); const v = q.clone().project(g.camera), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; return v.z < 1 && x > 10 && y > 10 && x < innerWidth - 10 && y < innerHeight - 10 && document.elementFromPoint(x, y)?.id === 'world' ? [x, y] : null; };
        const spot = () => { const m = s.markScreen; return m?.onScreen && document.elementFromPoint(m.x, m.y)?.id === 'world' ? [m.x, m.y] : t.look ? see(t.look) : null; }; // 有黃圈就點黃圈
        if (t.look && !(touch && spot())) aim(t.look);
        g.advance(0.05); const finger = touch ? spot() : null; const id = s.hover?.id;
        if (sim.tk && sim.tlog.length < 40) sim.tlog.push(`${(s.minutes - sim.tm).toFixed(1)}分 在 ${P.pos.x.toFixed(1)},${P.pos.z.toFixed(1)} 點 ${id ?? '（沒對到東西）'}${s.svc ? ' 有客人' : ''}`);
        // 便利貼叫人做的事，照做 12 次都沒有進展＝指錯了（「等一下」「他越鬧越大了」這種只是提醒，不算）
        { const el = document.getElementById('goal'), goal = document.getElementById('goalText').textContent, k = [s.svc?.customer.number, s.svc?.stepIndex, s.svc?.sheets, s.held?.kind, goal].join('|');
          if (el.classList.contains('hidden') || el.classList.contains('wait') || s.react.rage?.hot || s.react.rage?.goal?.()) sim.same = null; else if (sim.same?.k !== k) sim.same = { k, n: 1 }; else if (++sim.same.n === 12) sim.dead.push(`「${goal}」（${s.svc?.event?.title ?? ''}，準星在 ${id ?? '沒對到東西'}）`); }
        if (touch && document.getElementById('kCall').classList.contains('next')) await __in.press('#kCall'); // 手機：黃圈指著下面那顆綠色的「叫號」
        else await __in.use(finger);
        g.advance(pace);
      }
      return {};
      // 外場任務、走回櫃檯各花多久（遊戲分鐘）：狀態一換就結算上一段。半路有奧客衝過來，應付他的時間另外列（mad），不算在走路裡
      function trip(kind, id = '') {
        if (kind === sim.tk) return;
        const mad = sim.where?.奧客鬧場 ?? 0;
        if (sim.tk) sim.trips.push({ kind: sim.tk, id: sim.tid, min: +(s.minutes - sim.tm - (mad - sim.tmad)).toFixed(1), mad: +(mad - sim.tmad).toFixed(1), log: sim.tlog });
        sim.tk = kind; sim.tid = id; sim.tm = s.minutes; sim.tmad = mad; sim.tlog = [];
      }
      function aim(q) { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - g.camera.position.y, Math.max(0.05, Math.hypot(dx, dz))); } // 眼睛會隨腳步停在 1.60～1.64，差 2 公分就會瞄到證件後面
    }, [pace, touch]);
  } while (!r.done && Date.now() - t0 < 170000);
  await page.waitForTimeout(1600);
  const out = await page.evaluate(() => {
    const g = window.__game, s = g.shift, L = s.ledger, m = window.__sim, w = m.waits;
    const T = (k) => m.trips.filter((t) => t.kind === k).map((t) => t.min);
    // 兩件大事中間空幾秒（你請警察來陪客人的時候你在辦事，不算空；最後一件到打烊也算一段）
    const holes = []; { let on = 0, end = null; for (const x of s.pace?.log ?? []) { if (x.what[0] === '▶') { if (!on && end !== null) holes.push(+(x.t - end).toFixed(1)); on = 1; } else if (x.what[0] === '■') { on = 0; end = x.t; } } if (!on && end !== null) holes.push(+Math.max(0, (15.5 * 60 - 14 * 60) * s.secPerMin - end).toFixed(1)); }
    return { where: m.where, scenes: m.scenes ?? 0, walks: (m.walks ?? []).filter((w) => w.sec).map((w) => [w.from, w.sec, w.held]), bored: +(m.boredMax ?? 0).toFixed(1), holes, plan: (s.pace?.log ?? []).filter((x) => !/^(errand|patrol|toilet|tea|delivery|dump|call2|gossip)$/.test(x.what)).map((x) => `${x.t.toFixed(0)} ${x.what}`), taken: L.count('police_arrest') > 0, dead: m.dead, ended: s.phase === 'ended', ending: g.ending, served: s.s.served, errandMin: T('errand'), backMin: T('back'), slowTrips: m.trips.filter((t) => t.min > 4).map((t) => `${t.kind === 'errand' ? '外場 ' + t.id : '回櫃檯'} ${t.min} 分${t.mad ? `（另外應付奧客 ${t.mad} 分）` : ""}［${t.log.join(' → ')}］`), missed: m.missed, stuck2: m.stuck2, stuck2log: m.stuck2log, cut2: m.cut2, own2: L.count('w2_served'), complaints: L.complaints.length, scams: Math.max(s.s.scamsStopped, L.count('scam_stopped')), perf: s.s.perf, acc: s.s.accuracy, boss: s.s.boss, bossTalks: L.count('boss_talk'), queueAvg: +(w.reduce((a, b) => a + b, 0) / w.length).toFixed(1), queueMax: Math.max(...w), queueEmpty: +(w.filter((x) => !x).length / w.length).toFixed(2) };
  });
  return { pace, sec: Math.round((Date.now() - t0) / 1000), ...out };
}

const half = (l) => (DAYS ? [l.slice(0, Math.ceil(l.length / 2)), l.slice(Math.ceil(l.length / 2))].filter((x) => x.length) : [l]);
const res = (await Promise.all([['pc', false, paces], ['phone', true, [...paces].reverse()]].filter(([d]) => !process.env.DEVICE || process.env.DEVICE === d).flatMap(([, t, l]) => half(l).map((x) => run(t, x))))).flat(); await browser.close();
for (const r of res) console.log(JSON.stringify(r));
if (walk) console.log(`走位：${walk.n} 條路線，${walk.bad.length} 條走不到或太慢`, walk.bad.slice(0, 12).join('；'));
// 外場任務或走回櫃檯超過 4 分鐘遊戲時間（正常約 1 分鐘）＝自動走路卡住
const spent = (r) => Object.entries(r.where ?? {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(0)} 分`).join('、');
const why = (r) => [!r.ended && '沒走到結局', r.missed.length && `過號 ${r.missed.length}`, r.stuck2 && `2 號叫不到人 ${r.stuck2}（${r.stuck2log.join('；')}）`,
  r.dead.length && `照著便利貼做 12 次沒有進展：${r.dead.join('、')}`, r.slowTrips.length && `走太久：${r.slowTrips.join('、')}`, r.pace === 2.5 && !r.taken && r.served < FLOOR && `只辦完 ${r.served} 位（時間花在 ${spent(r)}）`].filter(Boolean);
for (const r of res) console.log(`${r.device} 第 ${r.nth} 班 速度 ${r.pace}：辦完 ${r.served} 位，結局 ${r.ending}，外場 ${r.errandMin.length} 次最久 ${Math.max(0, ...r.errandMin)} 分，回櫃檯 ${r.backMin.length} 次最久 ${Math.max(0, ...r.backMin)} 分${r.cut2.length ? `，2 號叫號被打斷 ${r.cut2.length} 次（${r.cut2.join('；')}）` : ''}${why(r).length ? '　✗ ' + why(r).join('；') : ''}`);
const bad = res.filter((r) => why(r).length), avg = (l, f = (r) => r.served) => (l.length ? l.reduce((a, r) => a + f(r), 0) / l.length : 0);
if (DAYS) for (const d of new Set(res.map((r) => r.device))) {
  const l = res.filter((r) => r.device === d), free = l.filter((r) => !r.taken), m = avg(l), ok = m >= MEAN; if (!ok) errors.push(`${d}平均只有 ${m.toFixed(1)} 位`);
  console.log(`${ok ? '✓' : '✗'} ${d} ${l.length} 班平均 ${m.toFixed(1)} 位（要 ${MEAN}）　沒被帶走 ${free.length} 班：${free.map((r) => r.served).join('、')}，平均 ${avg(free).toFixed(1)}　被帶走 ${l.length - free.length} 班：${l.filter((r) => r.taken).map((r) => r.served).join('、') || '沒有'}`);
  console.log(`  一班的時間花在哪（平均，遊戲分鐘）：${[...new Set(l.flatMap((r) => Object.keys(r.where)))].map((k) => [k, avg(l, (r) => r.where[k] ?? 0)]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join('、')}　對手戲 ${l.map((r) => r.scenes).join('、')} 段，平均 ${avg(l, (r) => r.scenes).toFixed(1)}`);
  console.log(`  窗口沒人最久 ${l.map((r) => r.bored.toFixed(0)).join('、')} 秒　兩件大事中間最久 ${l.map((r) => Math.max(0, ...r.holes).toFixed(0)).join('、')} 秒，平均每段 ${avg(l.flatMap((r) => r.holes), (x) => x).toFixed(0)} 秒`);
}
console.log(bad.length || walk?.bad.length || errors.length ? `FAIL ${bad.length} 局有問題；錯誤：${errors.slice(0, 5).join(' / ') || '無'}` : `PASS ${res.length} 局都走到結局，沒有人過號，外場和回櫃檯都沒有卡住`);
process.exit(bad.length || walk?.bad.length || errors.length ? 1 : 0);
