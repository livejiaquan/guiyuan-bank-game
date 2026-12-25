// 「襄理今天請假」模式檢查：全程亂玩 3 種玩法各 1 局。
// 每一局都要：玩到 15:30 拉鐵門、走到結局（不是被請回家或帶走）、沒有 JS 錯誤、
// 襄理整班不在場景裡也沒講過話、事件簿沒有他出場的紀錄、警察最多到抄資料。
// node tools/chill-test.mjs [baseUrl=http://localhost:5173/]   ONLY=people,things,staff
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5173/';
const POLICIES = {
  people: { every: 3, note: '印章砸等候的客人，弱勢的優先（每 3 秒）' },
  things: { every: 2, note: '在大廳砸牆、玻璃、紅龍（每 2 秒）' },
  staff: { every: 4, note: '印章砸警衛和在場的員警，中間按三次警鈴、按一次叫襄理的鈴（每 4 秒）' },
};
const only = process.env.ONLY?.split(',');
// 襄理出場才會有的紀錄
const BOSS_KINDS = ['boss_talk', 'boss_out', 'boss_summon', 'boss_empty_seat', 'peipei_tattle', 'caught_eating', 'alarm_report'];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
for (const [name, pol] of Object.entries(POLICIES)) {
  if (only && !only.includes(name)) continue;
  const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.goto(base + '?shot=play&quality=low', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.phase === 'shift', null, { timeout: 90000 });
  // 對照：一般模式襄理要在辦公室裡（確認下面「沒出現」不是因為他本來就壞掉）
  const normal = await page.evaluate(() => { const s = window.__game.shift; return !s.bossAway && !!s.boss.group.parent && s.boss.group.visible; });
  // 跟在開始畫面勾「襄理今天請假」再按開始一樣
  await page.evaluate(() => { document.getElementById('chill').checked = true; window.__game.startShift(); });
  await page.waitForFunction(() => window.__game.shift.phase === 'shift' && window.__game.shift.s.chill && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000 });
  await page.evaluate(() => {
    const s = window.__game.shift, say = s.voice.say.bind(s.voice);
    window.__chill = { said: [], seen: [], toasts: [], maxLevel: 0, fragile: 0, closeAt: null };
    s.voice.say = (o) => { if (o?.name === '林襄理' || o?.person === s.boss) window.__chill.said.push(o.text ?? o.group); return say(o); };
    const toast = s.hud.toast.bind(s.hud);
    s.hud.toast = (t, ...a) => { window.__chill.toasts.push(t); return toast(t, ...a); };
  });

  // 上班時間：一路亂玩到鐵門拉下來
  let t = 0, throws = 0, phase = 'shift';
  while (phase === 'shift' && t < 700) {
    const r = await page.evaluate(([name, every, t]) => {
      const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, Obj = Object.getPrototypeOf(g.scene.constructor), C = window.__chill;
      let n = 0;
      for (let b = 0; b < 5; b++) {
        if (g.state() !== 'play' || s.phase !== 'shift') break;
        let target = null;
        if (name === 'people') {
          const L = s.crowd.list.filter((c) => c.state === 'waiting');
          const F = L.filter((c) => s.react.isFragileCust(c));
          const c = F[0] ?? L[Math.floor(Math.random() * L.length)];
          if (c) { if (F.length) C.fragile++; target = c.person.getHeadPosition(new V()); P.pos.set(Math.max(-6, Math.min(6, c.pos.x + 1.5)), 0, Math.min(-1.4, c.pos.z + 2.5)); }
        } else if (name === 'things') {
          const pts = [[1.5, 1.55, -0.15], [-2.2, 0.6, -2.6], [0, 2, -13.9], [8.8, 1.8, -6], [-0.8, 0.6, -2.6]];
          target = new V(...pts[Math.floor(Math.random() * pts.length)]); P.pos.set(0, 0, -5);
        } else {
          const tt = t + b * every;
          if ([60, 180, 300].some((x) => tt <= x && x < tt + every)) s.police.alarm(); // 按警鈴
          if (tt <= 120 && 120 < tt + every) { s.hover = { id: 'boss_bell' }; P.onAction('use'); } // 按叫襄理的鈴
          const p = s.police.officers[0] && (s._flip = !s._flip) ? s.police.officers[0] : s.guard;
          target = p.getHeadPosition(new V()); P.pos.set(p.group.position.x + 0.3, 0, p.group.position.z + 2.4);
        }
        if (target) {
          const dx = target.x - P.pos.x, dz = target.z - P.pos.z;
          P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(target.y - 1.62, Math.max(0.05, Math.hypot(dx, dz)));
          g.advance(0.05);
          s.held = { kind: 'stamp', mesh: new Obj() };
          P.onAction('throw'); n++;
        }
        // 每一拍都看一次：襄理有沒有被放進場景、是不是離開了辦公室、警察到第幾級
        for (let k = 0; k < 4; k++) {
          g.advance((every - 0.05) / 4, 1 / 20);
          if (s.boss.group.parent || s.boss.group.visible) C.seen.push(`場景裡有襄理 ${t + b * every}s`);
          if (s.bossState !== 'office' || s.bossLevel) C.seen.push(`襄理狀態 ${s.bossState}／第 ${s.bossLevel} 級 ${t + b * every}s`);
          C.maxLevel = Math.max(C.maxLevel, s.police.level);
        }
      }
      if (s.phase !== 'shift' && C.closeAt == null) C.closeAt = s.minutes;
      return { n, phase: s.phase, state: g.state() };
    }, [name, pol.every, t]);
    t += pol.every * 5; throws += r.n; phase = r.state === 'play' ? r.phase : 'ended';
  }

  // 打烊之後照畫面提示把班收完（做法同 tools/shift-sim.mjs），看是哪一個結局
  const t0 = Date.now();
  let done = false;
  while (!done && Date.now() - t0 < 120000) {
    done = await page.evaluate(() => {
      const g = window.__game, s = g.shift, P = g.player, sim = window.__chill;
      const aim = (q) => { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); };
      for (let k = 0; k < 3; k++) {
        if (g.state() === 'ending' || s.phase === 'ended') return true;
        if (s.boss.group.parent || s.boss.group.visible) sim.seen.push('打烊後場景裡有襄理');
        if (s.phase === 'audit') {
          const c = s.coin?.mesh.position; if (!c) { g.advance(0.5); continue; }
          const o = [[0, 0.7], [0.6, 0.5], [-0.6, 0.5], [0, 1.1], [0.8, 0], [-0.8, 0]][(sim.a = (sim.a ?? -1) + 1) % 6];
          P.pos.set(c.x + o[0], 0, c.z + o[1]); aim(c); g.advance(0.05); P.onAction('use'); g.advance(0.3); continue;
        }
        const svc = s.svc, tg = P.autoTarget;
        if (!tg || (svc && !svc.arrived)) { g.advance(0.5); continue; }
        P.pos.x = tg.pos.x; P.pos.z = tg.pos.z; if (tg.pick) tg.look = tg.pick[+(!!(s.svc?.flaw || s.svc?.verdict) === Math.random() < 0.8)]; /* 要自己決定的那一步：八成選對 */ if (tg.look) aim(tg.look);
        g.advance(0.05); const id = s.hover?.id; P.onAction('use'); if (id === 'counter_machine' || id === 'cash') P.onAction('useRelease');
        g.advance(1.2);
      }
      return false;
    });
  }
  await page.waitForFunction(() => window.__game.state() === 'ending', null, { timeout: 25000 }).catch(() => {});
  const out = await page.evaluate((BOSS_KINDS) => {
    const g = window.__game, s = g.shift, L = s.ledger, C = window.__chill;
    const kinds = {}; for (const e of L.timeline) kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
    return {
      state: g.state(), ending: typeof g.ending === 'string' ? g.ending : null, closeAt: C.closeAt, said: C.said, seen: [...new Set(C.seen)].slice(0, 5), maxLevel: C.maxLevel, fragile: C.fragile,
      bossKinds: BOSS_KINDS.filter((k) => kinds[k]), bell: C.toasts.filter((x) => /請假/.test(x)).length,
      police: kinds.police_visit ?? 0, ids: kinds.police_id ?? 0, hurt: kinds.hurt ?? 0, complaints: L.complaints.length, guard: kinds.guard_report ?? 0, alarms: kinds.alarm_press ?? 0, arrest: kinds.police_arrest ?? 0, rooms: kinds.police_room ?? 0, freed: kinds.police_room_out ?? 0,
    };
  }, BOSS_KINDS);
  const checks = [
    ['對照：不勾請假時襄理在辦公室', normal, normal ? '在' : '不在'],
    ['玩到 15:30 拉鐵門', out.closeAt != null && out.closeAt >= 15 * 60 + 30 - 0.01, `打烊時間 ${out.closeAt == null ? '沒到' : `${Math.floor(out.closeAt / 60)}:${String(Math.floor(out.closeAt % 60)).padStart(2, '0')}`}`],
    ['走到結局，不是被請回家或帶走', out.state === 'ending' && out.ending && !['fired', 'arrested'].includes(out.ending), `結局 ${out.ending}`],
    ['沒有 JS 錯誤', errors.length === 0, errors.slice(0, 3).join(' | ') || '無'],
    ['襄理整班不在場景裡、沒離開過辦公室狀態', out.seen.length === 0, out.seen.join('；') || '沒出現'],
    ['襄理沒講過話', out.said.length === 0, out.said.slice(0, 3).join('／') || '沒講'],
    ['事件簿沒有襄理出場的紀錄', out.bossKinds.length === 0, out.bossKinds.join('、') || '沒有'],
    ['警察會追會抓，但只關會議室再放出來', out.rooms >= out.freed && out.rooms - out.freed <= 1, `最高第 ${out.maxLevel} 級，到場 ${out.police} 次、抄資料 ${out.ids} 次、關 ${out.rooms} 次、放 ${out.freed} 次`],
  ];
  if (name === 'people') checks.push(['打弱勢的人照樣有紀錄', out.fragile === 0 || out.hurt > 0, `瞄準弱勢 ${out.fragile} 次，hurt 紀錄 ${out.hurt} 筆，客訴 ${out.complaints} 件，警衛出面 ${out.guard} 次`]);
  if (name === 'staff') checks.push(['按鈴叫不到襄理、警鈴照樣有員警來', out.bell >= 1 && out.alarms >= 1 && out.police >= 1, `「請假」提示 ${out.bell} 次，按警鈴 ${out.alarms} 次，員警到場 ${out.police} 次`]);
  console.log(`\n${name}：${pol.note}　丟 ${throws} 次`);
  for (const [label, ok, detail] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}　${detail}`); if (!ok) failed++; }
  await page.context().close();
}
await browser.close();
console.log(failed ? `\nFAIL ${failed} 項沒過` : '\nPASS 襄理請假模式：每一局都玩到打烊，襄理沒出現');
process.exit(failed ? 1 : 0);
