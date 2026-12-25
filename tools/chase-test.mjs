// 追捕：警察真的追、玩家真的跑得掉一陣子。會跑的機器人（真的按 W、轉頭，碰撞和速度都照遊戲）跑 20 場，再把每種躲法各試幾次。
//   run    一直跑：不翻櫃檯／翻櫃檯／跑一跑去躲，拿槍和空手各一半。量「員警進門 → 抓到你」幾秒、有沒有卡住
//   其他   desk pantry vault seat（低頭看雜誌）stare（坐著盯著員警看）posts（紅龍倒在路上）climb（來回翻櫃檯）gate（鐵門關著）
//          holster（收槍逃跑）bolt（舉手到一半又跑）front back（從門口跑掉）face（舉槍時的臉）eta（開 6 槍幾秒有人進門）
// node tools/chase-test.mjs [baseUrl] --runs=20 --each=5 --only=run,seat --json=檔案
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const argv = process.argv.slice(2), base = argv.find((a) => !a.startsWith('--')) ?? 'http://localhost:5173/', opt = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const RUNS = +(opt.runs ?? 20), FROM = +(opt.from ?? 0), EACH = +(opt.each ?? 5), only = opt.only?.split(',');
const KINDS = ['desk', 'pantry', 'vault', 'seat', 'stare', 'posts', 'climb', 'gate', 'holster', 'bolt', 'front', 'back', 'face', 'eta', 'full', 'twice'];
const jobs = [...Array.from({ length: RUNS }, (_, i) => ({ kind: 'run', i, style: ['laps', 'climb', 'mix'][i % 3], gun: i % 2 === 1 })), ...KINDS.flatMap((kind) => Array.from({ length: ['front', 'back', 'full'].includes(kind) ? EACH * 2 : EACH }, (_, i) => ({ kind, i })))].filter((j) => (!only || only.includes(j.kind)) && (j.kind !== 'run' || j.i >= FROM));

const PLAY = async (job) => {
  const g = window.__game; let seed = (job.i + 1) * 7919 + job.kind.length * 104729 + (job.kind.charCodeAt(0) << 4); Math.random = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  try { localStorage.removeItem('guiyuan.wanted'); } catch { /* 無痕 */ }
  g.startShift(); for (let i = 0; i < 200 && !(g.shift?.police.chase && g.shift.react.mayhem?.weapons && g.shift.react.mayhem.world?.ready && g.state() === 'play'); i++) await new Promise((r) => setTimeout(r, 25));
  const s = g.shift, P = g.player, W = s.react.mayhem.weapons, pol = s.police, C = pol.chase, B = s.react.mayhem.breakables, R = C.run, log = [], DT = 1 / 30;
  s.introT = 0; s.errandCd = 1e9; pol.patrols = []; W.unlocked = true; P.guide = () => {}; await C.preload();
  const o = { ...job, sec: null, end: null, stuck: 0 }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let T = 0, still = 0, lx = 0, lz = 0, bot = null;
  const step = () => { if (bot) bot(); g.advance(DT, DT); T += DT; if (![P.pos.x, P.pos.z, ...C.units.flatMap((u) => [u.g.x, u.g.z])].every(Number.isFinite)) throw new Error('位置壞掉（NaN）'); if (o.end) return; if (C.act) { o.end = '被抓'; o.sec = +C.T.toFixed(1); } else if (R?.escaped) { o.end = '跑掉'; o.sec = +C.T.toFixed(1); } };
  const go = (sec, stop = () => false) => { for (let t = 0; t < sec && s.phase !== 'ended'; t += DT) { step(); if (stop()) return true; } return false; };
  const key = (k) => dispatchEvent(new KeyboardEvent('keydown', { key: k, code: 'Key' + k.toUpperCase(), bubbles: true }));
  const cops = () => C.units.filter((u) => !['leave', 'post'].includes(u.st));
  // ---- 會跑的機器人：看四周十六個方向，往離員警最遠、前面又有路的那邊跑；轉頭有速度上限，每 0.35 秒才想一次 ----
  const K = s.branch.colliders, free = (x, z) => !K.some((k) => x > k.minX - 0.3 && x < k.maxX + 0.3 && z > k.minZ - 0.3 && z < k.maxZ + 0.3) && z > -13.2 && z < 4.6 && Math.abs(x) < 8.7;
  const ray = (x, z, a, max, hop) => { const dx = -Math.sin(a), dz = -Math.cos(a); let d = 0.2; for (; d < max; d += 0.2) { const X = x + dx * d, Z = z + dz * d; if (hop && Math.abs(Z) < 1.05 && Math.abs(X) < 7.6 && Math.abs(dz) > 0.85) continue; if (!free(X, Z)) break; } return [x + dx * (d - 0.2), z + dz * (d - 0.2), d]; };
  const runner = (hop) => { let want = P.yaw, think = 0, side = 0; return () => {
    if (!P.enabled || C.act) { P.keys = {}; return; }
    if (T > think) {
      think = T + 0.35; const U = cops().filter((u) => u.g.z > -13.5 && u.st !== 'down'), far = (x, z) => U.length ? Math.min(...U.map((u) => Math.hypot(u.g.x - x, u.g.z - z) + ((u.g.z > 0) !== (z > 0) ? 1.6 : 0))) : 6 - Math.hypot(x, z + 6) * 0.3;
      let best = -1e9; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, [x, z, d] = ray(P.pos.x, P.pos.z, a, 3.2, hop && !R?.climb); if (d < 0.7) continue; let deep = 0; for (let j = 0; j < 8; j++) { const [X, Z, e] = ray(x, z, j * Math.PI / 4, 3, false); deep = Math.max(deep, far(X, Z) + e * 0.2); }
        const v = far(x, z) + deep * 0.9 + d * 0.25 - Math.abs(wrap(a - want)) * 0.35 + Math.random() * 0.8; if (v > best) { best = v; want = a; } }
      if (best === -1e9) want = Math.atan2(-(0 - P.pos.x), -((P.pos.z > 0 ? 2 : -6) - P.pos.z)); // 擠在角落、四面看起來都不通：回頭往中間走（真人也會，每個角落都走得出來）
      side = 0;
    }
    P.yaw += Math.max(-0.2, Math.min(0.2, wrap(want - P.yaw))); P.pitch = 0; P.keys = { w: true };
    const m = Math.hypot(P.pos.x - lx, P.pos.z - lz); if (m > 0.35 || R?.climb || P.stunT > 0 || C.hands || C.hidden || P.shotDown) { still = 0; lx = P.pos.x; lz = P.pos.z; } else { still += DT; if (still > o.stuck && still > 1.2) o.stuckAt = `${P.pos.x.toFixed(2)},${P.pos.z.toFixed(2)} 朝${(-Math.sin(P.yaw)).toFixed(1)},${(-Math.cos(P.yaw)).toFixed(1)} 繞${P.skirt ? 1 : 0} 速${P.pace} 旁${Math.min(...C.units.map((u) => Math.hypot(u.g.x - P.pos.x, u.g.z - P.pos.z))).toFixed(1)}`; o.stuck = Math.max(o.stuck, still); if (still > 0.7) want += (Math.random() - 0.5) * 3; }
  }; };
  const walk = (x, z) => () => { P.yaw = Math.atan2(-(x - P.pos.x), -(z - P.pos.z)); P.keys = P.enabled ? { w: true } : {}; };
  const at = (x, z, yaw = 0) => { P.pos.set(x, 0, z); P.yaw = yaw; P.keys = {}; };
  // --trace=1：每件事發生時，員警和你各在哪、是誰叫的
  const chase = (lv = 2) => { const ok = pol.pursue(lv, '測試'); if (job.trace) { o.trace = []; C.log.push = function (x) { o.trace.push(`${C.T.toFixed(1)} ${x} ${C.units.map((u) => `${u.i}${u.st}@${u.g.x.toFixed(1)},${u.g.z.toFixed(1)} ${s.react.mayhem.bodies.active.get(u.p)?.type ?? ''}`).join('|')} 你${P.pos.x.toFixed(1)},${P.pos.z.toFixed(1)} ${x === 'copdown' ? new Error().stack.split('\n').slice(2, 7).map((l) => l.trim().slice(3, 34)).join('<') : ''}`); return Array.prototype.push.call(this, x); }; } return ok; };
  const result = () => { o.log = C.log?.slice(-24).join(' '); o.lines = s.ledger.timeline.filter((e) => /^police_/.test(e.kind)).map((e) => `${e.kind}:${e.text}`).slice(-6); o.T = +T.toFixed(1); return o; };
  go(1.5);
  if (job.kind === 'run') {
    if (job.gun) W.debug('equip', 'pistol'); at(...[[0, 1.4], [-5, 1.5], [5, 1.5], [6.8, 2.5], [-3, -4], [3, -5.6]][(job.i * 5 + (job.i / 6 | 0)) % 6]); if (!chase(job.gun ? 3 : 2)) return { ...o, error: '追捕沒開始' };
    bot = runner(job.style !== 'laps' && !!R); let hide = job.style === 'mix' && R ? 9 + job.i % 5 : 1e9;
    go(150, () => { if (C.T > hide && !C.hidden && !C.act) { hide = 1e9; const Q = s.branch.anchors.seats, i = Q.map((q, i) => [q.taken ? 99 : Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z), i]).sort((a, b) => a[0] - b[0])[0], near = Math.min(...cops().map((u) => Math.hypot(u.g.x - P.pos.x, u.g.z - P.pos.z))); if (P.pos.z < 0 && i[0] < 2.4 && near > 3.5) C.hide('seat:' + i[1]); else if (near > 3.5 && P.pos.z > 0) { const k = [['desk', 0, 1.05], ['pantry', 0.2, 3.1], ['vault', 6.6, 3.7]].map((q) => [Math.hypot(q[1] - P.pos.x, q[2] - P.pos.z), q[0]]).sort((a, b) => a[0] - b[0])[0]; if (k[0] < 2) C.hide(k[1]); else hide = C.T + 0.5; } else hide = C.T + 0.5; if (C.hidden) { o.hid = C.hidden.key; bot = () => { P.keys = {}; P.pitch = C.hidden?.seat ? -0.5 : 0; if (!C.hidden && !C.act) bot = runner(true); }; } } return !!o.end || (C.T > 0 && !C.on && !C.act); });
    if (!o.end && !C.on) { o.end = '沒找到，收隊'; o.sec = +C.T.toFixed(1); }
  } else if (['desk', 'pantry', 'vault', 'seat', 'stare'].includes(job.kind)) {
    const k = job.kind, seat = k === 'seat' || k === 'stare'; if (seat) at(0, -5.5); else at(...{ desk: [0, 1.6], pantry: [0.2, 2.7], vault: [6.6, 3.2] }[k]); chase(2); go(30, () => C.inside); go(0.3);
    const Q = s.branch.anchors.seats, i = Q.map((q, i) => [q.taken ? 99 : Math.hypot(q.pos.x, q.pos.z + 5.5), i]).sort((a, b) => a[0] - b[0]).map((q) => q[1])[job.i % 3]; C.hide(seat ? 'seat:' + i : k); o.hid = C.hidden?.key ?? null;
    bot = () => { P.keys = {}; if (k === 'seat') P.pitch = -0.5; if (k === 'stare' && C.hidden) { const u = [...cops()].sort((a, b) => Math.hypot(a.g.x - P.pos.x, a.g.z - P.pos.z) - Math.hypot(b.g.x - P.pos.x, b.g.z - P.pos.z))[0]; if (u) { P.yaw = Math.atan2(-(u.g.x - P.pos.x), -(u.g.z - P.pos.z)); P.pitch = 0.05; } } };
    const t0 = T; go(70, () => !C.hidden || C.act || C.log.includes('giveup')); o.held = +(T - t0).toFixed(1); o.end = C.log.includes('giveup') ? '沒找到' : C.log.includes('found') ? '被找到' : o.end ?? '出來了'; o.eyed = C.log.filter((q) => q === 'eyeing').length; o.flip = C.hid;
    if (o.end === '被找到') { bot = () => { P.keys = { s: true }; }; const T1 = T; go(20, () => C.act); o.after = +(T - T1).toFixed(1); }
  } else if (job.kind === 'posts') {
    at(0, -1.6); for (const p of B.posts) if (Math.abs(p.home.x) < 2) { p.dir.set(1, 0, 0); p.state = 'falling'; p.w = 3; } go(1.2); o.downPosts = B.posts.filter((p) => p.state === 'down').length; chase(2); go(30, () => C.inside); let d = 1; bot = () => { if (P.pos.x > 0.9) d = -1; if (P.pos.x < -0.9) d = 1; walk(P.pos.x + d * 2, -1.5)(); }; go(12, () => C.act || C.log.some((q) => q === 'trip:post')); o.end = C.log.includes('trip:post') ? '絆倒' : '沒絆倒'; const u = C.units.find((q) => q.st === 'down'); const t = T; go(8, () => !u || u.st !== 'down'); o.held = +(T - t).toFixed(1);
  } else if (job.kind === 'climb') {
    at(-2 + job.i, 1.4, 0); chase(2); go(30, () => C.inside); let n = 0; o.sweeps = 0; const seen = []; bot = () => { const near = Math.min(...cops().filter((u) => (u.g.z > 0.3) === (P.pos.z > 0.3)).map((u) => Math.hypot(u.g.x - P.pos.x, u.g.z - P.pos.z)), 9); const z = P.pos.z > 0 ? -3 : 3; if (near < 2.4 || R.climb) walk(P.pos.x, z)(); else { const x = P.pos.x > 0 ? -7 : 7, y = P.pos.z > 0 ? 1.5 : -1.6; walk(x, y)(); } };
    go(60, () => { const v = C.log.filter((q) => q === 'vault').length; if (v > n) { n = v; seen.push(+C.T.toFixed(1)); } return C.act; }); o.vaults = n; o.when = seen; o.end = n > 0 ? '翻得過去' : '翻不過去'; o.sec = +C.T.toFixed(1);
  } else if (job.kind === 'gate') {
    const G = s.branch.anchors.gate; const open = (job.open = job.i % 2); G.set(open); o.gate = open ? '開著' : '關著'; at(0, 1.4); const t = T; chase(2); go(30, () => C.inside); o.sec = +(T - t).toFixed(1); o.end = C.inside ? '進門' : '進不來';
  } else if (job.kind === 'holster') {
    W.debug('equip', 'pistol'); go(0.6); at(0, 1.6); chase(3); go(30, () => C.units.some((u) => u.st === 'aim')); o.aimed = C.units.some((u) => u.st === 'aim'); go(0.3); key('h'); const x0 = P.pos.x, z0 = P.pos.z; o.handsUp = C.hands > 0; bot = runner(true); go(1.5); o.moved = +Math.hypot(P.pos.x - x0, P.pos.z - z0).toFixed(2); o.armed = !!W.cur; go(80, () => C.act || o.end); go(2); o.end = s.ledger.timeline.some((e) => /你配合員警/.test(e.text)) ? '寫成配合' : '沒寫配合';
  } else if (job.kind === 'bolt') {
    at(0, 1.6); chase(3); go(30, () => C.units.some((u) => u.st === 'aim')); go(0.2); key('h'); o.handsUp = C.hands > 0; go(0.8); bot = runner(true); const x0 = P.pos.x, z0 = P.pos.z; go(1.6); o.moved = +Math.hypot(P.pos.x - x0, P.pos.z - z0).toFixed(2); go(80, () => C.act || o.end); go(2); o.end = s.ledger.timeline.some((e) => /你配合員警/.test(e.text)) ? '寫成配合' : '沒寫配合';
  } else if (job.kind === 'front' || job.kind === 'back') {
    if (R) R.luck = job.i % 2 ? 1 : 0; at(...(job.kind === 'front' ? [0, -11] : [7.2, 2.6])); chase(2); go(30, () => C.inside); for (const u of C.units) { u.g.set(-6 + u.i, 0, job.kind === 'front' ? 1.8 : -8); u.stun = 3; }
    const m0 = s.minutes; if (job.kind === 'front') bot = walk(0, -15); else { go(0.2); C.backDoor(); } go(4, () => R?.escaped || C.log.includes('front:blocked')); o.want = job.i % 2 ? '跑掉' : '擋住'; o.end = R?.escaped ? '跑掉' : '擋住';
    bot = null; P.keys = {}; if (R?.escaped) { go(6); o.skip = +(s.minutes - m0).toFixed(1); o.backOk = P.enabled && P.pace === 1 && P.pos.z > 0 && s.phase === 'shift' && !pol.officers.length && !C.on; o.fact = s.ledger.count('police_escape'); try { o.saved = localStorage.getItem('guiyuan.wanted'); } catch { /* 無痕 */ }
      if (job.i === 1) { g.startShift(); for (let i = 0; i < 200 && !g.shift?.police.chase; i++) await new Promise((r) => setTimeout(r, 25)); g.advance(0.5); const c2 = g.shift.police.chase; o.poster = !!c2.run?.sheet?.parent; o.knows = (g.shift.police.pursue(2, '測試'), c2.again); } }
  } else if (job.kind === 'full') { // 從頭跑到尾：抓到、跑掉、或躲到不再來。員警離得夠遠就往門口衝，每 9～14 秒想躲一次
    at(...[[0, 1.4], [-5, 1.5], [5, 1.5], [6.8, 2.5], [-3, -4], [3, -5.6]][job.i % 6]); chase(2 + job.i % 2); bot = runner(true); let hide = 9 + job.i % 6, rounds = 0; const run = bot;
    go(260, () => {
      if (C.act || R.escaped) return true; const near = Math.min(9, ...cops().map((u) => Math.hypot(u.g.x - P.pos.x, u.g.z - P.pos.z)));
      if (C.hidden) { if (C.log.at(-1) === 'giveup' && !C.on) { C.unhide(); bot = run; hide = 6; } return false; }
      if (!C.on) { P.keys = {}; bot = null; if (rounds !== C.rounds) rounds = C.rounds; return false; } bot ??= run;
      if (!R.tried.front && C.inside && P.pos.z < -8 && near > 3 && !cops().some((u) => u.g.z < P.pos.z)) bot = walk(P.pos.z < -10.5 ? 0 : -2.9, -15); else if (!R.tried.back && P.pos.z > 0.8 && P.pos.x > 6.5 && near > 3) C.backDoor(); else if (bot !== run && near < 2.4 || R.tried.front) bot = run;
      if (C.T > hide && near > 3.5) { const Q = s.branch.anchors.seats, i = Q.map((q, i) => [q.taken ? 99 : Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z), i]).sort((a, b) => a[0] - b[0])[0]; if (P.pos.z < 0 && i[0] < 2.4) C.hide('seat:' + i[1]); else if (P.pos.z > 0) { const k = [['desk', 0, 1.05], ['pantry', 0.2, 3.1], ['vault', 6.6, 3.7]].find((q) => Math.hypot(q[1] - P.pos.x, q[2] - P.pos.z) < 1.8); if (k) C.hide(k[0]); } if (C.hidden) { o.hid = (o.hid ?? '') + C.hidden.key + ' '; hide = 1e9; bot = () => { P.keys = {}; P.pitch = C.hidden?.seat ? -0.5 : 0; if (!C.hidden && !C.act) { bot = run; hide = C.T + 9; } }; } }
      return false;
    }); o.rounds = C.rounds; o.end = R.escaped ? '跑掉' : C.act ? '被抓' : '沒結果'; o.how = R.escaped ?? null; o.sec = +C.T.toFixed(1);
  } else if (job.kind === 'twice') { // 同一班跑掉一次，過一陣子又惹事：員警認得你，而且第二次一樣躲得了、跑得掉
    at(0, 1.4); chase(2); go(30, () => C.inside); R.escape('hid'); go(1); const said = []; const play = s.voice.play; s.voice.play = function (v) { if (pol.officers.includes(v.person)) said.push(v.text ?? s.voice.manifest[v.key]?.text ?? ''); return play.call(this, v); };
    o.first = R.escaped; R.escaped = null; bot = null; P.keys = {}; go(34); o.left = !pol.officers.length && !C.on; for (let k = 0; k < 2; k++) { pol.struckPerson(); go(2.2); } pol.call('report', {}); go(200, () => C.on && C.inside); o.came = C.on; o.known = !!(C.known || C.again); o.said = said.slice(0, 2); go(0.3);
    at(0, 1.6); C.hide('desk'); o.hid = C.hidden?.key ?? null; const t0 = T; go(70, () => !C.hidden || C.act || C.log.includes('giveup')); o.held = +(T - t0).toFixed(1); if (C.hidden) C.unhide(); P.keys = {};
    if (!C.on) { go(60, () => C.on && C.inside); } if (C.on && !C.act) { R.luck = 1; R.tried = {}; at(0, -11); for (const u of C.units) { u.g.set(-6 + u.i, 0, 1.8); u.stun = 3; } bot = walk(0, -15); go(4, () => R.escaped); bot = null; P.keys = {}; } o.end = o.end === '被抓' || C.act ? '被抓' : R.escaped ? '跑掉' : '沒結果'; go(6); o.back = P.enabled && s.phase === 'shift';
  } else if (job.kind === 'face') {
    W.debug('equip', 'pistol'); go(0.5); at(0, 1.4); chase(3); const seen = new Set(); go(30, () => C.units.some((u) => u.st === 'aim')); go(9, () => { for (const u of C.units) if (['aim', 'chase', 'close'].includes(u.st)) seen.add(u.p._expression ?? u.p.expression ?? '?'); return C.act; }); o.faces = [...seen]; o.end = [...seen].some((f) => ['happy', 'smug', 'polite', 'forced_smile'].includes(f)) ? '在笑' : '沒在笑';
  } else if (job.kind === 'eta') {
    W.debug('equip', 'pistol'); go(0.5); at(0, 1.4); P.pitch = 0.5; let n = 0; const t = T; while (n < 6 && T - t < 12) { W.cd = 0; P.onAction('throw'); n++; go(0.45); } if (job.i % 2) W.debug('equip', null); go(90, () => pol.officers.some((p) => p.group.position.z > -13.6)); o.sec = +(T - t).toFixed(1); o.shots = W.after.count.shots; o.end = o.sec <= 30 ? '30 秒內' : '太慢';
  }
  return result();
};

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: process.env.CHROME ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 480, height: 270 } })).newPage(), errs = [];
page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errs.push(e.message); });
await page.goto(base + '?shot=play&quality=low&absurd=none&greet=off', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.police.chase, null, { timeout: 60000 });
const rows = [];
for (const j of jobs) {
  const t = Date.now(), n = errs.length; let r; j.trace = !!opt.trace; try { r = await Promise.race([page.evaluate(PLAY, j), new Promise((_, no) => setTimeout(() => no(new Error('逾時 120 秒')), 120000))]); } catch (e) { r = { ...j, error: String(e.message).slice(0, 200) }; }
  if (errs.length > n) r.pageErrors = errs.slice(n, n + 2); r.ms = Date.now() - t; rows.push(r);
  const { kind, i, style, end, sec, log, lines, ms, T, stuck, trace, ...rest } = r; if (Array.isArray(trace)) console.log(trace.join('\n')); console.log(`${kind}${style ? ':' + style : ''} #${i}\t${end ?? '—'}\t${sec ?? '—'} 秒\t${JSON.stringify(rest)}\t${kind === 'run' ? `卡 ${stuck.toFixed(1)}\t` : ''}${opt.log ? log + '\t' + lines?.at(-1) : ''}\t(${ms}ms)`);
  if (opt.json) writeFileSync(opt.json, JSON.stringify(rows, null, 1));
}
await browser.close();
let bad = 0; const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${info}`); }, of = (k) => rows.filter((r) => r.kind === k), all = (k, f) => of(k).length === 0 || of(k).every(f), num = (l) => l.length ? (l.reduce((a, b) => a + b, 0) / l.length).toFixed(1) : '—';
console.log('');
if (of('run').length) {
  const L = of('run').filter((r) => r.sec != null), S = L.map((r) => r.sec).sort((a, b) => a - b), by = (f) => num(L.filter(f).map((r) => r.sec));
  check('會跑的平均撐 20 秒以上', +num(S) >= 20, `${L.length} 場平均 ${num(S)}、中位 ${S[S.length >> 1]}、最短 ${S[0]}、最長 ${S.at(-1)}；只繞圈 ${by((r) => r.style === 'laps')}、會翻櫃檯 ${by((r) => r.style === 'climb')}、會去躲 ${by((r) => r.style === 'mix')}；拿槍 ${by((r) => r.gun)}、空手 ${by((r) => !r.gun)}`);
  check('每一場都有結果，沒有卡住', L.length === of('run').length && L.every((r) => r.stuck < 2.5), `最久卡 ${Math.max(...of('run').map((r) => r.stuck ?? 99)).toFixed(1)} 秒`);
  console.log(`  跑掉 ${L.filter((r) => r.end === '跑掉').length}、沒找到收隊 ${L.filter((r) => r.end === '沒找到，收隊').length}、被抓 ${L.filter((r) => r.end === '被抓').length}`);
}
for (const k of ['desk', 'pantry', 'vault', 'seat']) if (of(k).length) { const h = of(k).map((r) => r.held); check(`躲 ${k}：躲得進去，而且撐得到 8 秒以上`, all(k, (r) => r.hid && r.held > 8), `沒找到 ${of(k).filter((r) => r.end === '沒找到').length}/${h.length}，平均 ${num(h)} 秒`); }
if (of('stare').length) check('坐著盯著員警看會被認出來', all('stare', (r) => r.end === '被找到'), `平均 ${num(of('stare').map((r) => r.held))} 秒`);
if (of('posts').length) check('倒在地上的紅龍會絆倒員警', all('posts', (r) => r.end === '絆倒' && r.held > 1.2), `平均倒 ${num(of('posts').map((r) => r.held))} 秒`);
if (of('climb').length) check('玩家翻得過櫃檯', all('climb', (r) => r.vaults > 0), `平均翻 ${num(of('climb').map((r) => r.vaults))} 次、撐 ${num(of('climb').map((r) => r.sec))} 秒`);
if (of('gate').length) { const o = num(of('gate').filter((r) => r.gate === '開著').map((r) => r.sec)), c = num(of('gate').filter((r) => r.gate === '關著').map((r) => r.sec)); check('拉下鐵門：員警晚 3 秒以上進門', c - o >= 3 && all('gate', (r) => r.end === '進門'), `開著 ${o}、關著 ${c}`); }
if (of('holster').length) check('收槍逃跑：跑得動，不寫配合', all('holster', (r) => r.end === '沒寫配合' && r.moved > 1.5 && !r.handsUp && !r.armed), num(of('holster').map((r) => r.moved)) + ' 公尺');
if (of('bolt').length) check('舉手到一半又跑：跑得動，不寫配合', all('bolt', (r) => r.end === '沒寫配合' && r.moved > 1.5 && r.handsUp), num(of('bolt').map((r) => r.moved)) + ' 公尺');
for (const k of ['front', 'back']) if (of(k).length) check(`${k === 'front' ? '大門' : '後門'}：外面沒人就跑得掉、回來上班，有人就被擋`, all(k, (r) => r.end === r.want && (r.end !== '跑掉' || (r.backOk && r.fact === 1 && r.saved))) && of(k).filter((r) => r.i === 1).every((r) => r.poster && r.knows), JSON.stringify(of(k)[1]?.skip ?? null) + ' 分鐘後回來');
if (of('full').length) { const L = of('full'); check('從頭跑到尾：都有結果', L.every((r) => r.end !== '沒結果'), `跑掉 ${L.filter((r) => r.end === '跑掉').length}／${L.length}（${L.filter((r) => r.how).map((r) => r.how).join('、')}）`); }
if (of('twice').length) check('同一班第二次：員警認得你、躲得進去、跑得掉、回得來上班', all('twice', (r) => r.first && r.left && r.came && r.known && r.hid === 'desk' && r.held > 8 && r.end === '跑掉' && r.back), JSON.stringify(of('twice').map((r) => [r.said?.[0], r.held, r.end])));
if (of('face').length) check('舉槍、追人的時候沒有在笑', all('face', (r) => r.end === '沒在笑'), of('face').flatMap((r) => r.faces).filter((v, i, a) => a.indexOf(v) === i).join('、'));
if (of('eta').length) check('開 6 槍：從第一槍到進門 30 秒內', all('eta', (r) => r.end === '30 秒內'), of('eta').map((r) => r.sec).join('、'));
const err = rows.filter((r) => r.error || r.pageErrors); check('沒有錯誤', !err.length, err.slice(0, 3).map((r) => `${r.kind}#${r.i} ${r.error ?? r.pageErrors}`).join('；'));
process.exit(bad ? 1 : 0);
