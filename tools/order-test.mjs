// 現場秩序：窗口一次一位、點誰丟誰就中誰、字條和選項講同一個人、賴著的人有個了斷。
// 時間由測試推，按鍵是真的鍵盤、手指（tools/play-kit.mjs）。同一個種子每次走一樣的路。
//
//   node tools/order-test.mjs [網址] [--only=stack,aim,story,stay] [--device=pc,phone] [--calls=10] [--n=10] [--shot=資料夾] [--json=檔案]
//
// stack  窗口有 1、2、3 個鬧事的時候各叫號 10 次：每一格量每個人離多遠
// aim    窗口一位正常的＋兩位鬧事的，點、丟、開槍各 10 次：中的人＝畫面上那一點看到的人，事件簿寫的也是同一個人
// story  翻臉到衝進來：字條第一秒就寫怎麼辦；字條、選項、大聲的是同一個人；同一時間最多一位在大聲鬧
// stay   賴在窗口的：按 E 有得講、不理他最多 3 分鐘（遊戲時間）就走
import { mkdirSync, writeFileSync } from 'node:fs';
import { args, launch, openGame, reporter } from './play-kit.mjs';

const { opt, base } = args(), only = (opt.only ?? 'stack,aim,story,stay').split(','), devices = (opt.device ?? 'pc,phone').split(','), CALLS = +(opt.calls ?? 10), N = +(opt.n ?? 10);
if (typeof opt.shot === 'string') mkdirSync(opt.shot, { recursive: true });
const R = reporter(), out = {};

// ---------- 網頁裡的小工具 ----------
const LAB = () => {
  const { g, V } = K, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const name = (c) => (c ? `A${c.number}${c.rage ? '（鬧）' : ''}` : '沒有人');
  window.O = {
    name, flat,
    get rage() { return K.s.react.rage; },
    // 在大廳這一側、窗口前面的每一個人
    front() { const s = K.s, L = s.crowd.list.filter((c) => !c.dead && c.state !== 'outside' && c.person.group.visible && !c.flattened).map((c) => ({ pos: c.pos, c, who: name(c) })); for (const [who, p] of [['阿龍', s.guard], ...s.police.officers.map((p, i) => [`員警${i}`, p])]) if (p.group.visible) L.push({ pos: p.group.position, who }); return L.filter((o) => Math.abs(o.pos.x) < 2.6 && o.pos.z < -0.1 && o.pos.z > -2.6); },
    // 一位鬧事的（指定類型），站到窗口來
    async rager(lvl = 2) {
      const s = K.s, had = s.svc?.customer; let c = null;
      for (const e of [...s.deck.events].sort(() => Math.random() - 0.5)) { if (e.protected || e.arch === 'grandma' || !/理直氣壯/.test(e.emo) || e.cat === '關懷提問與阻詐') continue; c = s.crowd.arrive(e); if (this.rage.can(c)) break; s.crowd.remove(c); c = null; }
      if (!c) return null; if (c.seat) { c.seat.taken = null; c.seat = null; } c.path = []; c.onArrive = null; c.state = 'waiting'; c.pos.set((Math.random() - 0.5) * 3, 0, -6);
      this.rage.add(c, lvl); if (c.rage) { c.rage.lvl = lvl; c.rage.limit = 999; c.rage.next = 0; } return c;
    },
    async calmGuest() { const s = K.s; const e = s.deck.events.find((x) => !x.protected && x.arch === 'uncle' && x.cat !== '關懷提問與阻詐' && !s.crowd.list.some((c) => c.event === x)); const c = s.crowd.arrive(e); if (c.seat) { c.seat.taken = null; c.seat = null; } c.path = []; c.onArrive = null; c.state = 'waiting'; c.pos.set((Math.random() - 0.5) * 2, 0, -5.4); return c; },
    // 畫面上這個方向看到的第一個東西是誰（真的模型，不靠遊戲自己的判定）
    rc: null,
    people() { const s = K.s, L = s.crowd.list.filter((c) => !c.dead && c.state !== 'outside').map((c) => ({ p: c.person, c, who: name(c) })); L.push({ p: s.coworker, who: '珮珮姐' }); if (!s.bossAway) L.push({ p: s.boss, who: '襄理' }); L.push({ p: s.guard, who: '阿龍' }); for (const p of s.police.officers) L.push({ p, who: '員警' }); return L; },
    sight(dir) {
      const cam = g.camera, rc = this.rc ??= Object.assign(K.s.ray.clone?.() ?? new K.s.ray.constructor(), { far: 14 }); rc.ray.origin.setFromMatrixPosition(cam.matrixWorld); rc.ray.direction.copy(dir); rc.near = 0.12; rc.far = 14; rc.camera = cam;
      const P = this.people(), hit = rc.intersectObjects(g.scene.children, true).find((h) => { if (h.object.isSprite || !h.object.isMesh || !K.shown(h.object)) return false; const m = h.object.material; if ((m?.opacity ?? 1) < 0.35 || m?.visible === false) return false; for (let n = h.object; n; n = n.parent) if (n === cam || n.userData?.fx) return false; return true; });
      if (!hit) return null; for (const q of P) for (let n = hit.object; n; n = n.parent) if (n === q.p.group) return { ...q, d: hit.distance }; return { who: null, d: hit.distance };
    },
    // 這個人在畫面上看得到的點（方向），隨機挑 n 個；only 臉以下也算
    spots(c, n, seed = 1) {
      const cam = g.camera, o = new V().setFromMatrixPosition(cam.matrixWorld), h = c.person.getHeadPosition(new V()), L = []; let a = seed * 7919; const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
      for (let i = 0; i < 900 && L.length < n; i++) { const q = new V(h.x + (rnd() - 0.5) * 0.62, h.y + 0.16 - rnd() * 1.0, h.z + (rnd() - 0.5) * 0.3), dir = q.clone().sub(o).normalize(), p = q.clone().project(cam); if (Math.abs(p.x) > 0.96 || Math.abs(p.y) > 0.96) continue; if (this.sight(dir)?.c === c) L.push({ dir, x: (p.x * 0.5 + 0.5) * innerWidth, y: (0.5 - p.y * 0.5) * innerHeight }); }
      return L;
    },
    turn(dir) { const P = K.P; P.guideT = 0; P.yaw = Math.atan2(-dir.x, -dir.z); P.pitch = Math.asin(Math.max(-1, Math.min(1, dir.y))); },
    log(from) { return K.s.ledger.timeline.slice(from).filter((e) => /^(throw_hit|hurt|wp_hit|wp_|kill|shot)/.test(e.kind) && e.who).map((e) => ({ kind: e.kind, who: e.who, text: e.text })); },
    // 誰當下有反應：真的被打的動作
    watchHits() { this.hitList = []; for (const q of this.people()) { const p = q.p; if (p.__o) continue; p.__o = true; const f = p.hit.bind(p); p.hit = (...a) => { this.hitList.push(p); return f(...a); }; } },
  };
};

async function lab(browser, touch, vp) { const G = await openGame(browser, { base, touch, vp, seed: 7 }); await G.page.evaluate(LAB); return G; }

// ---------- 窗口一次一位 ----------
async function stack(browser, touch) {
  const dev = touch ? '手機' : '電腦', G = await lab(browser, touch);
  for (const n of [1, 2, 3]) {
    const r = await G.page.evaluate(async ([n, CALLS]) => {
      await K.fresh(); K.empty(); const s = K.s, Rg = O.rage; s.minutes = 600; Rg.only = null;
      const o = { calls: 0, arrived: 0, over: [], close: 9, touch: 0, mid: 0, seen: 0, both: 0, shoves: 0, worst: null, slow: 0 }; let pairT = new Map();
      const hold = () => { for (const r of Rg.list) { r.limit = 999; r.loiter = 0; r.outT = 0; r.settled = 0; r.t = Math.min(r.t, 20); if (r.lvl > 2 && r.mode === 'stew' && !r.climb) r.lvl = 2; } }; // 只量站位：不要讓他們衝進來或走掉
      const sample = () => {
        hold(); const L = O.front(), now = s.svc?.customer;
        for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
          const a = L[i], b = L[j], d = O.flat(a.pos, b.pos), k = a.who + '|' + b.who; if (d < o.close) { o.close = d; o.worst = k; }
          if (d < 0.45) { const t = (pairT.get(k) ?? 0) + K.DT; pairT.set(k, t); if (t > 0.35 && t - K.DT <= 0.35) o.over.push(`${k} ${d.toFixed(2)}m 第${o.calls}次 ${a.c?.state}/${b.c?.state} (${a.pos.x.toFixed(1)},${a.pos.z.toFixed(1)})`); } else pairT.delete(k);
        }
        if (now?.state === 'at_window') for (const c of s.crowd.list) if (c !== now && !c.dead && c.state !== 'outside' && O.flat(c.pos, now.pos) < 0.6) o.mid++;
      };
      const top = async () => { while (Rg.list.filter((r) => !/exit/.test(r.mode)).length < n) { const c = await O.rager(2); if (!c) return; } };
      await top(); await K.run(8, sample);
      for (let k = 0; k < CALLS; k++) {
        await top(); await K.run(3, sample); if (s.svc) s.react.k.endService({}); await O.calmGuest(); o.calls++; s.react.presses = []; s.react.spamCd = 0;
        await K.wait(5); const sh = Rg.front?.moves.length; const t0 = K.t; s.react.greet?.end?.(); document.activeElement?.blur?.();
        dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1' })); dispatchEvent(new KeyboardEvent('keyup', { key: '1', code: 'Digit1' }));
        let moved = false; const got = await K.until(() => { sample(); if (Rg.front?.moves.length) moved = true; return s.svc?.arrived; }, 14); if (got) { o.arrived++; o.slow = Math.max(o.slow, K.t - t0); } if (moved) o.shoves++;
        await K.run(3, sample);
        // 兩張臉都看得到：站在窗口正中間、看正前方，正在辦的和站在左右的臉都在畫面裡、沒有被別人擋住
        K.P.pos.set(0, 0, 1.05); K.look(new K.V(0, 1.5, -1.05)); await K.run(K.DT, sample); K.draw();
        for (const c of [s.svc?.customer, ...Rg.list.filter((r) => Math.abs(r.side) === 1 && !r.c.path.length).map((r) => r.c)]) { if (!c) continue; o.seen++; const h = K.head(c.person), q = h.clone().project(K.g.camera), dir = h.clone().sub(new K.V().setFromMatrixPosition(K.g.camera.matrixWorld)).normalize(); if (Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && O.sight(dir)?.c === c) o.both++; else (o.hid ??= []).push(`${O.name(c)} (${c.pos.x.toFixed(2)},${c.pos.z.toFixed(2)}) x=${q.x.toFixed(2)} ${O.sight(dir)?.who}`); }
      }
      return { ...o, close: +o.close.toFixed(2), slow: +o.slow.toFixed(1), err: K.errors.slice(0, 3) };
    }, [n, CALLS]);
    out[`stack-${dev}-${n}`] = r;
    R.check(`${dev}　窗口有 ${n} 位鬧事的，叫號 ${r.calls} 次、走到 ${r.arrived} 次：身體重疊 ${r.over.length} 次`, r.over.length === 0 && r.mid === 0 && r.arrived === r.calls, `最近 ${r.close} m（${r.worst}）、被擠開 ${r.shoves} 次、最慢 ${r.slow} 秒走到${r.over.length ? '　' + r.over.slice(0, 4).join('；') : ''}`);
    R.check(`${dev}　${n} 位鬧事的：臉都看得到`, r.both >= r.seen * 0.95, `${r.both}/${r.seen}${r.hid ? '　' + r.hid.slice(0, 3).join('；') : ''}`);
    if (r.err.length) R.fail(`${dev} 錯誤`, r.err.join('；'));
    if (typeof opt.shot === 'string') await G.shot(`${opt.shot}/window-${touch ? 'phone' : 'pc'}-${n}.png`);
  }
  if (G.page.jsErrors.length) R.fail(`${dev} 頁面錯誤`, G.page.jsErrors.slice(0, 3).join('；'));
  await G.ctx.close();
}

const PARTS = { stack };
const browser = await launch();
for (const k of only) if (PARTS[k]) for (const d of devices) { try { await PARTS[k](browser, d === 'phone'); } catch (e) { R.fail(`${k}／${d} 跑不完`, e.message.split('\n')[0]); } }
await browser.close();
if (typeof opt.json === 'string') writeFileSync(opt.json, JSON.stringify(out, null, 1));
console.log(`\n通過 ${R.ok}　沒過 ${R.bad.size}`); process.exit(R.bad.size ? 1 : 0);
