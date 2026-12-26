// 現場秩序：窗口一次一位、點誰丟誰就中誰、字條和選項講同一個人、賴著的人有個了斷。
// 時間由測試推，按鍵是真的鍵盤、手指（tools/play-kit.mjs）。同一個種子每次走一樣的路。
//
//   node tools/order-test.mjs [網址] [--only=stack,aim,story,stay,scam,hints,keys,arrest,shift] [--seeds=calm:1,wild:2] [--jobs=1] [--device=pc,phone] [--calls=10] [--n=10] [--acts=throw,tap,stamp,gun] [--shot=資料夾] [--json=檔案] [--script=詐騙整段台詞存檔.md]
//
// stack  窗口有 1、2、3 個鬧事的時候各叫號 10 次：每一格量每個人離多遠
// aim    窗口一位正常的＋兩位鬧事的，點、丟、開槍各 10 次：中的人＝畫面上那一點看到的人，事件簿寫的也是同一個人
// story  翻臉到衝進來：字條第一秒就寫怎麼辦；字條、選項、大聲的是同一個人；同一時間最多一位在大聲鬧
// stay   賴在窗口的：按 E 有得講、不理他最多 3 分鐘（遊戲時間）就走
// scam   每一種詐騙從頭走到尾：講的話、事件簿都對得上他是來領錢、匯款還是解定存
// hints  被追、上銬、派出所、回銀行、軋帳、換班：上一場的提示不能還掛著
// keys   手機三種直式和橫式：武器鍵不壓到別的鍵和桌上要點的東西
// arrest 被抓：上銬那段看得到員警整張臉，泡泡不壓到臉（櫃檯後面、大廳各幾個位置，舉手和被撲倒都量）
// shift  機器人玩一整班（好人、亂來各三個種子），現場另外記一份，跟事件簿、日報比
import { mkdirSync, writeFileSync } from 'node:fs';
import { args, launch, openGame, reporter } from './play-kit.mjs';
import { audit } from './shift-audit.mjs';

const { opt, base } = args(), only = (opt.only ?? 'stack,aim,story,stay,scam,hints,keys,arrest,shift').split(','), devices = (opt.device ?? 'pc,phone').split(','), CALLS = +(opt.calls ?? 10), N = +(opt.n ?? 10);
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
      if (!hit) return null; for (const q of P) for (let n = hit.object; n; n = n.parent) if (n === q.p.group) return { ...q, d: hit.distance }; const at = []; for (let n = hit.object; n && at.length < 5; n = n.parent) at.push(n.name || n.userData?.interact?.id || n.type); return { who: null, d: hit.distance, what: `${hit.object.geometry?.type} ${at.join('<')} 距離${hit.distance.toFixed(2)} 在 ${hit.point.toArray().map((x) => x.toFixed(2))} ${JSON.stringify({ g: hit.object.geometry?.parameters, mat: (({ type, opacity, transparent, side, colorWrite }) => ({ type, opacity, transparent, side, colorWrite }))([hit.object.material].flat()[0]), kids: hit.object.parent?.children.length, scale: hit.object.getWorldScale(new V()).toArray().map((x) => +x.toFixed(2)), ro: hit.object.renderOrder })}` };
    },
    // 臉露出幾成：頭的正中間和周圍 6 個點，看得到 4 個以上就算看得到臉（一支筆飛過去不算擋住）
    face(c) { const h = K.head(c.person), o = new V().setFromMatrixPosition(g.camera.matrixWorld), r = new V(1, 0, 0).applyQuaternion(g.camera.quaternion); return [[0, 0], [-0.07, 0], [0.07, 0], [-0.05, 0.07], [0.05, 0.07], [-0.04, -0.08], [0.04, -0.08]].filter(([x, y]) => this.sight(h.clone().addScaledVector(r, x).setY(h.y + y).sub(o).normalize())?.c === c).length; },
    // 先只跟這個人的模型比（快），比中了才看整個場景有沒有東西擋著
    on(c, o, dir) { const rc = this.rc2 ??= new K.s.ray.constructor(); rc.ray.origin.copy(o); rc.ray.direction.copy(dir); rc.near = 0.12; rc.far = 14; rc.camera = g.camera; return rc.intersectObject(c.person.group, true).some((h) => h.object.isMesh && !h.object.isSprite && K.shown(h.object)); },
    // 這個人在畫面上看得到的點（方向），隨機挑 n 個；only 臉以下也算
    spots(c, n, seed = 1) {
      const cam = g.camera, o = new V().setFromMatrixPosition(cam.matrixWorld), h = c.person.getHeadPosition(new V()), L = []; let a = seed * 7919; const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
      for (let i = 0; i < 900 && L.length < n && L.length < 5; i++) { const q = new V(h.x + (rnd() - 0.5) * 0.62, h.y + 0.16 - rnd() * 1.0, h.z + (rnd() - 0.5) * 0.3), dir = q.clone().sub(o).normalize(), p = q.clone().project(cam); if (Math.abs(p.x) > 0.96 || Math.abs(p.y) > 0.96 || !this.on(c, o, dir)) continue; if (this.sight(dir)?.c === c) L.push({ dir, x: (p.x * 0.5 + 0.5) * innerWidth, y: (0.5 - p.y * 0.5) * innerHeight }); }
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
        K.P.pos.set(0, 0, 1.05); const men = () => [s.svc?.customer, ...Rg.list.filter((r) => Math.abs(r.side) === 1 && !r.c.path.length).map((r) => r.c)]; const up = await K.until(() => { sample(); return men().every((c) => !c || K.head(c.person).y > 1.2); }, 2.5); if (!up) (o.hid ??= []).push('一直沒站直'); /* 偷拿你桌上的東西時會彎腰一秒，等他站直 */ K.look(new K.V(0, 1.5, -1.05)); await K.run(K.DT, sample); K.draw();
        for (const c of [s.svc?.customer, ...Rg.list.filter((r) => Math.abs(r.side) === 1 && !r.c.path.length).map((r) => r.c)]) { if (!c) continue; o.seen++; const h = K.head(c.person), q = h.clone().project(K.g.camera), dir = h.clone().sub(new K.V().setFromMatrixPosition(K.g.camera.matrixWorld)).normalize(); if (Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && O.face(c) >= 4) o.both++; else { (o.hid ??= []).push(`${O.name(c)} (${c.pos.x.toFixed(2)},${c.pos.z.toFixed(2)}) x=${q.x.toFixed(2)} 擋住的是 ${O.sight(dir)?.who ?? O.sight(dir)?.what ?? '沒有東西（頭不在那裡）'} 動作 ${c.person.action ?? ''} 頭高 ${h.y.toFixed(2)} 鏡頭 ${K.g.camera.getWorldPosition(new K.V()).toArray().map((x) => x.toFixed(2))} 第 ${o.calls} 次`); K.draw(); o.pic ??= K.g.renderer.domElement.toDataURL('image/jpeg'); } }
      }
      return { ...o, close: +o.close.toFixed(2), slow: +o.slow.toFixed(1), err: K.errors.slice(0, 3) };
    }, [n, CALLS]);
    if (r.pic) { if (typeof opt.shot === 'string') writeFileSync(`${opt.shot}/hidden-${touch ? 'phone' : 'pc'}-${n}.jpg`, Buffer.from(r.pic.split(',')[1], 'base64')); delete r.pic; }
    out[`stack-${dev}-${n}`] = r;
    R.check(`${dev}　窗口有 ${n} 位鬧事的，叫號 ${r.calls} 次、走到 ${r.arrived} 次：身體重疊 ${r.over.length} 次`, r.over.length === 0 && r.mid === 0 && r.arrived === r.calls, `最近 ${r.close} m（${r.worst}）、被擠開 ${r.shoves} 次、最慢 ${r.slow} 秒走到${r.over.length ? '　' + r.over.slice(0, 4).join('；') : ''}`);
    R.check(`${dev}　${n} 位鬧事的：臉都看得到`, r.both >= r.seen * 0.95, `${r.both}/${r.seen}${r.hid ? '　' + r.hid.slice(0, 3).join('；') : ''}`);
    if (r.err.length) R.fail(`${dev} 錯誤`, r.err.join('；'));
    if (typeof opt.shot === 'string') await G.shot(`${opt.shot}/window-${touch ? 'phone' : 'pc'}-${n}.png`);
  }
  if (G.page.jsErrors.length) R.fail(`${dev} 頁面錯誤`, G.page.jsErrors.slice(0, 3).join('；'));
  await G.ctx.close();
}

// ---------- 點誰、丟誰、開槍打誰 ----------
// 窗口一位正常的，左右各一位鬧事的。對準畫面上真的看得到的一點（用模型判斷那一點是誰），按真的鍵，再看：誰當下有反應、事件簿寫誰
async function aim(browser, touch) {
  const dev = touch ? '手機' : '電腦', G = await lab(browser, touch), sum = {};
  await G.page.evaluate(async () => { await K.fresh(); K.s.minutes = 600; });
  const set = (who, k, act) => G.page.evaluate(async ([who, k, act, touch]) => {
    K.empty(); const s = K.s, Rg = O.rage; Rg.clear(); s.police.calls = []; s.react.time += 30; s.react.spamCd = 0; for (const p of [...s.projectiles.list]) p.dead = true;
    s.debugArch('uncle'); s.react.greet?.end?.(); const now = s.svc.customer, L = []; s.svc.scamPhone = false;
    for (const side of [-1, 1]) { const c = await O.rager(2); if (!c) return null; const r = c.rage; c.path = []; c.onArrive = null; c.state = 'visitor'; c.label = `A${c.number}`; r.type = 'bomb'; r.limit = 999; r.next = 99; r.idle = 99; r.side = side; const a = Rg.front.place(c, { mid: false }); c.pos.copy(a); c.person.group.position.copy(a); c.person.setAction('arms_crossed'); L.push(c); }
    s.refreshTargets(); const W = K.W; s.held = null; W.debug('equip', act === 'gun' ? 'pistol' : null); K.M.catches.clear(); K.M.catches.force = false; /* 接住再丟回來是另一支測試 */ K.P.pos.set(0, 0, 1.05); K.look(new K.V(0, 1.42, -1.05)); await K.run(0.4, () => { for (const c of L) if (c.rage) { c.rage.next = 99; c.rage.idle = 99; } });
    const c = { now, left: L[0], right: L[1] }[who]; K.draw(); const turn = act !== 'tap' || !touch, yaw = K.P.yaw, pitch = K.P.pitch; let spot = null; // 手機點的是畫面上那一點，不轉頭；其他的把準星轉過去，轉完再確認準星底下真的是他
    for (let again = 0; again < 5 && !spot; again++) for (const q of O.spots(c, 14, k * 37 + 11 + again * 101)) { /* 看到槍會躲、會晃：重新取點 */ if (!turn) { spot = q; break; } O.turn(q.dir); await K.run(act === 'gun' ? 0.14 : K.DT); /* 準星的顏色 0.1 秒更新一次 */ K.draw(); if (O.sight(K.P.forward())?.c === c) { if (act !== 'stamp') { spot = q; break; } await K.run(K.DT); K.draw(); if (O.sight(K.P.forward())?.c === c) { spot = q; break; } } /* 蓋章：他站著會晃，剛好點在身體邊緣的話下一格就滑開了，連兩格都指著他才蓋 */ K.P.yaw = yaw; K.P.pitch = pitch; await K.run(K.DT); K.draw(); }
    if (!spot) return { no: `${who} 沒有看得到的點` };
    if (act === 'stamp') { s.held = { kind: 'reject_stamp', mesh: s.held?.mesh ?? new (g_group())() }; }
    const fwd = K.P.forward(), see = turn ? O.sight(fwd) : O.sight(spot.dir); O.see = see?.c ?? null; O.seeWho = see?.who ?? null; O.seeName = see?.c ? s.react.nameOf(see.c) : null; if (act === 'gun') W.debug('ready'); W.last = null; O.shots0 = W.shots; W.after.cops.state = 'idle'; O.from = s.ledger.timeline.length; O.talk = null; O.hitList = []; O.watchHits();
    O.want = c; O.hits0 = new Map(s.crowd.list.map((x) => [x, x.hits ?? 0])); O.said = []; if (!O.sayWrap) { O.sayWrap = true; }
    const sp = Rg.speak.bind(Rg); if (!Rg.__o) { Rg.__o = true; Rg.speak = (x) => { O.talk = x; return sp(x); }; }
    O.step0 = s.svc.stepIndex; O.toast0 = K.toasts.length; O.red = null; if (act === 'gun') { const el = document.getElementById('wpCross'), fire = W.fire; W.fire = function (...a) { O.red ??= el.classList.contains('hot'); W.fire = fire; return fire.apply(this, a); }; }
    return { x: spot.x, y: spot.y, see: O.seeWho };
    function g_group() { let n = c.person.group; while (n && n.type !== 'Group') n = n.parent; return n.constructor; }
  }, [who, k, act, touch]);
  const get = (act) => G.page.evaluate(async (act) => {
    const s = K.s, near = K.run(act === 'throw' ? 1.2 : 0.7); await near;
    const nm = (c) => (c ? s.react.nameOf(c) : null), L = s.ledger.timeline.slice(O.from), wrote = [...new Set(L.filter((e) => /^(throw_hit|hurt|wp_kill|wp_wound|nice_hurt)$/.test(e.kind)).map((e) => e.who))];
    const felt = [...new Set(O.people().filter((q) => O.hitList.includes(q.p)).map((q) => (q.c ? nm(q.c) : q.who)))], hits = s.crowd.list.filter((x) => (x.hits ?? 0) > (O.hits0.get(x) ?? 0)).map(nm);
    return { red: O.red, want: O.seeName, who: O.seeWho, felt, hits, wrote, gun: K.W.last?.person ? O.people().find((q) => q.p === K.W.last.person)?.c : null, gunWho: K.W.last?.person ? (K.W.last.person === O.see?.person ? O.seeName : K.W.last.person.voiceId ?? '別人') : null, shots: K.W.shots - O.shots0, gunSt: [K.W.last?.at, K.W.last?.why, K.W.cur, K.W.raise, K.W.cd, K.W.jamT, K.W.reloading, K.W.ammo?.pistol, K.P.enabled, K.ch?.on, s.phase, document.pointerLockElement?.id].join(), talk: nm(O.talk), hov: s.hover?.id, asked: (s.svc?.stepIndex ?? 0) > O.step0 || !!s.director?.cur?.own, far: K.toasts.slice(O.toast0).some((q) => /太遠/.test(q.text)), err: K.errors.slice(0, 2) };
  }, act).then((r) => ({ ...r, gun: undefined }));
  const acts = opt.acts?.split?.(',') ?? ['throw', 'tap', 'stamp', 'gun'];
  for (const act of acts.filter((x) => !touch || x !== 'stamp')) for (const who of ['now', 'left', 'right']) {
    const o = { n: 0, right: 0, books: 0, red: 0, shot: 0, bad: [] };
    for (let k = 0; k < N; k++) {
      let a = await set(who, k, act); for (let i = 1; i < 3 && (!a || a.no); i++) a = await set(who, k + i * 50, act); /* 他剛好躲到看不見：重擺 */ if (!a || a.no) { o.bad.push(a?.no ?? '擺不出來'); continue; }
      if (act === 'throw' || act === 'gun') await G.I.fire(); else if (touch) await G.I.tap(a.x, a.y); else await G.I.use();
      const r = await get(act); o.n++; if (r.err.length) R.fail(`${dev} 錯誤`, r.err.join('；'));
      if (r.red) o.red++; if (act === 'gun' && r.gunWho === r.want) o.shot++; const okWho = act === 'gun' && !r.red ? true /* 準星沒變紅：可以打到後面的東西 */ : act === 'throw' ? r.hits.length === 1 && r.hits[0] === r.want : act === 'gun' ? r.gunWho === r.want : act === 'stamp' ? (r.hits.length === 1 && r.hits[0] === r.want) || (r.far && !r.hits.length) : who === 'now' ? !r.talk : r.talk === r.want;
      const okBook = act === 'tap' || (r.wrote.every((w) => r.hits.includes(w) || w === r.gunWho) && r.hits.every((h) => r.wrote.includes(h) || act === 'gun') && (act === 'gun' || r.hits.every((h) => r.felt.includes(h))));
      if (okWho) o.right++; if (okBook) o.books++; if (!okWho || !okBook) o.bad.push(`看到 ${r.want}　打到 ${r.hits}／${r.gunWho}　有反應 ${r.felt}　寫 ${r.wrote}　講話 ${r.talk}${act === 'gun' ? `　準星${r.red ? '紅' : '沒紅'}　開了 ${r.shots} 槍 ${r.gunSt}` : ''}`);
    }
    sum[`${act}-${who}`] = o; const name = { throw: '丟', tap: '點', stamp: '蓋額頭', gun: '開槍' }[act], w = { now: '正在辦的', left: '左邊鬧的', right: '右邊鬧的' }[who];
    R.check(`${dev}　${name}${w} ${o.n} 次：${act === 'gun' ? `打中 ${o.shot} 次；準星變紅 ${o.red} 次，紅的${o.right === o.n ? '全中' : `有 ${o.n - o.right} 次沒中`}` : `中 ${o.right} 次`}，事件簿對得上 ${o.books} 次`, o.n === N && o.right === N && o.books === N, o.bad.slice(0, 3).join('；'));
  }
  // 準星指著桌面、旁邊的空位：遠處剛好有人，子彈也不能自己拐過去（輔助瞄準跟準星要一致）
  if (acts.includes('gun')) {
    const r = await G.page.evaluate(async () => {
      const s = K.s, W = K.W, bad = []; let n = 0, red = 0, miss = 0, edge = 0; K.empty(); O.rage.clear(); const L = s.crowd.list.filter((c) => c !== s.svc?.customer && !s.react.isFragileCust(c)); let c = L[0]; if (!c) { s.debugArch('uncle'); c = s.svc.customer; s.react.k.endService({ stay: true }); }
      for (const far of [-6, -10, -12.7]) for (const dx of [0, 1.2]) for (const off of [[0, -4], [0, -6], [0, -8], [5, -2], [-7, 0], [8, -3]]) {
        if (c.dead || !s.crowd.list.includes(c)) { s.debugArch('uncle'); c = s.svc.customer; s.react.k.endService({ stay: true }); }
        c.path = []; c.onArrive = null; c.state = 'visitor'; c.label = `A${c.number}`; c.pos.set(dx, 0, far); c.person.group.position.copy(c.pos); c.person.setAction('idle'); W.debug('equip', 'pistol'); K.P.pos.set(0, 0, 1.05);
        W.after.cops.state = 'idle'; s.police.calls = []; c.pos.set(dx, 0, far); c.person.group.position.copy(c.pos); K.look(K.head(c.person)); K.P.yaw += off[0] * Math.PI / 180; K.P.pitch += off[1] * Math.PI / 180; await K.run(0.14); W.debug('ready'); W.last = null;
        // 準星每 0.1 秒看一次：剛好壓在他身體邊緣，他一晃顏色就變。連看三次都一樣才開槍，一直在變的這個角度不算
        const X = document.getElementById('wpCross').classList, hot = X.contains('hot'); let same = true; for (let i = 0; i < 3; i++) { await K.run(0.1); if (X.contains('hot') !== hot) same = false; } if (!same) { edge++; continue; } W.crossT = 0; await K.run(0.02); if (X.contains('hot') !== hot) { edge++; continue; } /* 開槍那一格的準星：平常 0.1 秒才更新一次，人剛好晃進來會差一格 */ if (hot) red++; W.fire(); n++; if (!W.last) { miss++; continue; } if (!hot && W.last.person) bad.push(`${far} 公尺、偏 ${off} 度：打到 ${W.last.at}`); if (hot && !W.last.person) bad.push(`${far}、${off}：準星紅了卻打到 ${W.last.at}`); await K.run(0.1);
      }
      return { n, red, miss, bad, edge };
    });
    R.check(`${dev}　準星沒指著人，遠處有人也不會自己拐過去：開 ${r.n - r.miss} 槍（其中準星紅 ${r.red} 次）`, !r.bad.length && r.n - r.miss >= 30 && r.n - r.red - r.miss >= 15, `${r.edge} 個角度壓在邊緣不算；${r.miss} 槍沒開出去；${r.bad.length} 槍不對：${r.bad.slice(0, 5).join('；')}`);
  }
  out[`aim-${dev}`] = sum; if (G.page.jsErrors.length) R.fail(`${dev} 頁面錯誤`, G.page.jsErrors.slice(0, 3).join('；')); await G.ctx.close();
}

// ---------- 一次一件大事、第一秒就寫怎麼辦 ----------
async function story(browser, touch) {
  const dev = touch ? '手機' : '電腦', G = await lab(browser, touch);
  const r = await G.page.evaluate(async () => {
    const o = { warn: 0, first: [], who: [], loud: 0, loudT: 0, pairs: [], max: 0, sec: 0 };
    for (let k = 0; k < 6; k++) {
      await K.fresh(); K.empty(); const s = K.s, Rg = O.rage; s.minutes = 600; await O.calmGuest(); const L = []; for (let i = 0; i < 3; i++) { const c = await O.rager(2); if (c) { c.rage.cap = 'war'; c.rage.type = ['bomb', 'runner', 'leader'][i]; c.rage.prov = false; c.rage.next = i * 0.5; L.push(c); } }
      let goal0 = null, seenWarn = false;
      await K.run(38, () => {
        o.sec += K.DT; const g = Rg.goal(), txt = document.getElementById('goalText')?.textContent ?? '', star = Rg.star, act = Rg.list.filter((r) => r.mode === 'warn' || (r.mode === 'war' && r !== star && r.swing) || (r.acts.cur && !r.acts.cur.over && /slam|sweep|throw_at_you|spit_word|climb|call_crowd/.test(r.acts.cur.name)));
        if (act.some((r) => r !== star) && act.length > 1) o.loudT += K.DT; o.max = Math.max(o.max, act.length);
        const cur = s.director.cur, mad = cur && Rg.list.find((r) => r.p === cur.person); if (mad && mad !== star && /furious/.test(cur.mood ?? '') && !(Rg.time - (mad.hitT ?? -99) < 6) && Rg.time - (o.starAt ?? 0) > 2.5 && o.last !== cur) { o.last = cur; o.loud++; o.pairs.push(`${mad.mode}/${mad.lvl} ${cur.text}（主角 ${star?.mode}/${star?.lvl}）`); }
        if (star !== o.star) { o.star = star; o.starAt = Rg.time; }
        if (g && g.goal !== goal0) { if (!goal0) o.first.push(g.goal); if (!/丟|躺在地上|跟他講/.test(g.goal)) o.who.push(`沒寫怎麼辦：${g.goal}`); goal0 = g.goal; } else if (!g) goal0 = null;
        if (Rg.talk.r && Rg.talk.r !== star) o.who.push('選項是別人的'); if (Rg.talk.on && Rg.star?.mode === 'warn' && !seenWarn) { seenWarn = true; o.warn++; }
        if (Rg.talk.on && s.react.greet?.on) o.who.push('招呼的選項還開著');
      });
    }
    o.star = null; o.last = null; return { ...o, who: [...new Set(o.who)], first: [...new Set(o.first)], loudT: +o.loudT.toFixed(1), err: K.errors.slice(0, 3) };
  });
  out[`story-${dev}`] = r;
  R.check(`${dev}　字條第一次出現就寫怎麼辦`, r.first.length > 0 && r.first.every((x) => /丟|躺在地上/.test(x)) && !r.who.length, `${r.first.join('／')}${r.who.length ? '　' + r.who.join('；') : ''}`);
  R.check(`${dev}　同一時間最多一位在大聲鬧（${Math.round(r.sec)} 秒裡重疊 ${r.loudT} 秒）`, r.loudT <= 1.5 && r.loud === 0, `大聲插話 ${r.loud}　撂話 ${r.warn} 次${r.pairs.length ? '　' + r.pairs.slice(0, 5).join('；') : ''}`);
  // 招呼的選項因為旁邊的人先收起來了，這時候直接動手辦：不能出錯，他自己開口講要辦什麼
  const h = await G.page.evaluate(async () => { await K.fresh(); K.empty(); const s = K.s, gr = s.react.greet, was = gr.off; gr.off = false; s.minutes = 600; await O.calmGuest(); for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { key: '1', code: 'Digit1' })); await K.until(() => gr.on, 14); const on = gr.on, n = K.errors.length; gr.pause(); let err = null; try { gr.quick('keyboard'); } catch (e) { err = e.message; } await K.run(4); const o = { on, err, held: gr.held, still: gr.on, new: K.errors.slice(n, n + 2) }; gr.off = was; return o; });
  R.check(`${dev}　選項先收起來的時候直接辦：不出錯`, h.on && !h.err && !h.held && !h.still && !h.new.length, h);
  if (r.err.length || G.page.jsErrors.length) R.fail(`${dev} 錯誤`, [...r.err, ...G.page.jsErrors].slice(0, 3).join('；')); await G.ctx.close();
}

// ---------- 賴在窗口的人 ----------
async function stay(browser, touch) {
  const dev = touch ? '手機' : '電腦', G = await lab(browser, touch);
  const put = (side, mode) => G.page.evaluate(async ([side, mode]) => {
    await K.fresh(); K.empty(); const s = K.s, Rg = O.rage; s.minutes = 600; s.debugArch('uncle'); s.react.greet?.end?.(); const first = await O.rager(2), c = side > 0 ? await O.rager(2) : first; if (!c) return null; const r = c.rage; r.type = 'bomb'; r.cap = 'out'; r.limit = 30;
    c.path = []; c.onArrive = null; c.state = 'visitor'; c.label = `A${c.number}`; r.gone = true; r.mode = mode; r.outT = 0; r.side = side; if (side > 0) { const f = first.rage; first.path = []; first.state = 'visitor'; f.gone = true; f.mode = 'out'; f.outT = 0; first.pos.copy(Rg.front.place(first, { mid: false })); f.side = -1; f.limit = 30; f.cap = 'out'; }
    c.pos.copy(Rg.front.place(c, { mid: false })); c.person.group.position.copy(c.pos); O.c = c; O.r = r; O.from = s.ledger.timeline.length; K.P.pos.set(0, 0, 1.05); K.look(K.head(c.person)); await K.run(0.3); K.look(K.head(c.person)); await K.run(K.DT); K.draw(); const q = K.head(c.person).project(K.g.camera);
    return { hover: s.hover?.id, x: (q.x * 0.5 + 0.5) * innerWidth, y: (0.5 - q.y * 0.5) * innerHeight, who: s.react.nameOf(c) };
  }, [side, mode]);
  for (const side of [-1, 1]) {
    const at = side < 0 ? '左邊' : '右邊'; let a = await put(side, 'out');
    let r = await G.page.evaluate(async () => { const c = O.c, s = K.s; await K.until(() => O.rage.star === O.r || !s.crowd.list.includes(c), 60); const t0 = K.t; /* 排隊的時間不算，輪到他才開始算 */ await K.until(() => !s.crowd.list.includes(c) || c.rage?.mode === 'exit' || !c.rage || /leaving/.test(c.state), 60); return { sec: +(K.t - t0).toFixed(1), how: c.rageEnd ?? O.r.how ?? O.r.mode, log: s.ledger.timeline.slice(O.from).filter((e) => e.who === s.react.nameOf(c)).map((e) => e.text) }; });
    R.check(`${dev}　${at}那位沒人理他：輪到他之後 ${r.sec} 秒（${(r.sec / 6.6).toFixed(1)} 遊戲分鐘）就有了斷`, r.sec <= 33 && !!r.how, `${r.how}　${r.log.slice(0, 2).join('；')}`); // 阿龍從門口走過來要十幾秒
    const ends = {};
    for (const kind of ['nice', 'boss', 'rude']) {
      a = await put(side, 'out'); if (touch) await G.I.tap(a.x, a.y); else await G.I.use();
      const ui = await G.page.evaluate(async () => { await K.run(0.7); /* 剛跳出來 0.6 秒內不收數字鍵 */ const T = O.rage.talk; return { on: T.on, mine: T.r?.c === O.c, n: document.querySelectorAll('#sceneSay button').length, kind: T.kind, goal: O.rage.goal()?.goal }; });
      if (!ui.on || !ui.mine) { R.fail(`${dev}　${at}：按下去有得講`, JSON.stringify({ a, ui })); continue; }
      const i = ui.kind.indexOf(kind); if (i < 0) { ends[kind] = '沒有這個選項'; continue; }
      if (touch) await G.I.press(`#sceneSay .say:nth-child(${i + 1})`); else await G.I.key(String(i + 1));
      r = await G.page.evaluate(async (kind) => {
        const s = K.s, c = O.c, t0 = K.t; let near = 9, spoke = null, war = false, left = 0; const heard = [];
        await K.run(16, () => { const q = s.director.cur; if (q && heard.at(-1) !== q.text) heard.push(q.text); near = Math.min(near, O.flat(s.boss.group.position, c.pos)); if (s.director.cur?.person === s.boss && !spoke) spoke = s.director.cur.text; if (c.rage?.mode === 'war' || c.rage?.climb) war = true; if (!left && (c.rage?.mode === 'exit' || /leaving/.test(c.state) || !s.crowd.list.includes(c))) left = +(K.t - t0).toFixed(1); return kind === 'rude' ? war : left > 0; });
        return { how: O.r.how ?? O.r.mode, near: +near.toFixed(1), spoke, war, left, heard, log: s.ledger.timeline.slice(O.from).map((e) => e.text).slice(0, 3) };
      }, kind); ends[kind] = r;
    }
    const e = ends; out[`stay-${dev}-${at}`] = e;
    R.check(`${dev}　${at}那位：按下去有三句可以選`, e.nice && e.boss && e.rude, Object.keys(e).join('、'));
    R.check(`${dev}　${at}：好好講 → 他自己走`, e.nice?.left > 0 && !e.nice.war, JSON.stringify(e.nice)); R.check(`${dev}　${at}：請襄理 → 襄理真的走到、有講話，他才走`, e.boss?.left > 2 && e.boss.near < 3 && !!e.boss.spoke, JSON.stringify(e.boss)); R.check(`${dev}　${at}：嗆他 → 他衝進來`, e.rude?.war, JSON.stringify(e.rude));
  }
  const err = await G.page.evaluate(() => K.errors.slice(0, 3)); if (err.length || G.page.jsErrors.length) R.fail(`${dev} 錯誤`, [...err, ...G.page.jsErrors].slice(0, 3).join('；')); await G.ctx.close();
}

// ---------- 詐騙：每一種從頭走到尾，把整段台詞列出來 ----------
const SCAMS = ['reno', 'fund', 'hush', 'friend', 'teacher', 'tax', 'parcel', 'love'];
async function scam(browser, touch) {
  const dev = touch ? '手機' : '電腦', G = await lab(browser, touch), all = [];
  await G.page.evaluate(async () => { await K.fresh(); const v = K.s.voice, play = v.play.bind(v); O.said = []; v.play = (o) => { O.said.push({ name: o.name ?? '', text: String(o.display ?? o.text ?? ''), rec: !!(o.key ? v.manifest[o.key] : v.keyForText(o.text, o)) }); return play(o); }; });
  const list = await G.page.evaluate((keys) => { const L = K.s.deck.events.filter((e) => e.cat === '關懷提問與阻詐'), out = []; for (const cas of keys) { const seen = new Set(); for (const e of L.filter((x) => x.cas === cas)) { const v = e.arch === 'grandma' ? 'grandma' : e.protected ? '講電話中' : '一般'; if (seen.has(v)) continue; seen.add(v); out.push({ cas, id: e.id, v }); } } return out; }, SCAMS);
  for (const it of list) {
    const r = await G.page.evaluate(async (it) => {
      K.empty(); const s = K.s; s.minutes = 600; O.said.length = 0; K.toasts.length = 0; s.director.heard.clear(); s.police.assists = 0; s.police.calls = []; s.react.stall.times = 0; O.from = s.ledger.timeline.length;
      const c = s.debugArch(null, { id: it.id }); if (!c) return null; await K.run(6); return { phone: !!s.svc.scamPhone, e: { open: c.event.open, ask: c.event.ask, biz: c.event.biz, amount: c.event.amount, voice: c.voice }, steps: [...s.svc.steps] };
    }, it);
    if (!r) { R.fail(`${dev}　詐騙 ${it.cas}`, '請不到這位客人'); continue; }
    let done = false;
    for (let i = 0; i < 60 && !done; i++) {
      const q = await G.page.evaluate(async () => { const s = K.s, st = s.react.stall; if (!s.svc) return { done: true }; if (st.on && st.open) return { say: st.list.findIndex((x) => !x[4]) + 1 }; if (s.svc.waitPolice || s.police.helping(s.svc) === 'here') { await K.run(1.5); return {}; } const step = s.step, id = { ask: 'customer', computer: 'keyboard', phone: 'phone' }[step]; if (!id || !(await K.aim(id))) { await K.run(1); return { step }; } return { use: true, step }; });
      if (q.done) { done = true; break; }
      if (q.say) { if (touch) await G.I.press(`#sceneSay .say:nth-child(${q.say})`); else await G.I.key(String(q.say)); await G.page.evaluate(() => K.run(1)); } else if (q.use) { await G.I.use(); await G.page.evaluate(() => K.run(5)); }
    }
    const f = await G.page.evaluate(async () => { await K.run(5); const s = K.s; return { said: O.said.map((x) => ({ ...x })), toasts: K.toasts.filter((q) => !q.who).map((q) => q.text), log: s.ledger.timeline.slice(O.from).map((e) => e.text).filter(Boolean) }; });
    const cash = it.cas === 'reno', own = [r.e.open, r.e.ask].flatMap((x) => (x && typeof x === 'object' ? Object.values(x) : [x])).filter(Boolean), L = f.said.filter((x) => !/叫號|廣播|珮珮|襄理|阿龍/.test(x.name) && !own.includes(x.text)), wrong = L.filter((x) => (cash ? /匯(?!率)/ : /領(?!完)|現金/).test(x.text)), mute = L.filter((x) => !x.rec);
    const his = f.said.filter((x) => /^A\d/.test(x.name)).map((x) => x.text), twice = [...new Set(his.filter((t, i) => his.indexOf(t) !== i))], him = cash && !r.phone && f.said.some((x) => x.text === '他？他是誰？');
    const bookWrong = f.log.filter((x) => (cash ? /匯出去/ : /護鈔|領走/).test(x));
    all.push({ ...it, ...r.e, said: f.said.filter((x) => !/叫號|珮珮|襄理|阿龍/.test(x.name)), toasts: f.toasts, log: f.log });
    R.check(`${dev}　詐騙 ${it.cas}（${r.e.biz}・${it.v}）：走到攔下來，台詞都對得上他要辦的事`, done && !wrong.length && !twice.length && !him && !mute.length && !bookWrong.length && f.log.some((x) => /員警到場，陪他/.test(x)), [...wrong.map((x) => `不對的：${x.text}`), ...twice.map((x) => `同一句講兩次：${x}`), him ? '他沒提過別人，你卻問「他是誰」' : '', ...mute.map((x) => `沒錄音：${x.text}`), ...bookWrong, done ? '' : '沒走完'].filter(Boolean).join('；'));
  }
  out[`scam-${dev}`] = all;
  if (typeof opt.script === 'string') writeFileSync(opt.script, `# 詐騙客人整段台詞（${dev}）\n\n每一種從走到窗口到離開，遊戲裡真的播出來的句子。\n` + all.map((a) => `\n## ${a.cas}　${a.biz} ${a.amount ?? ''}（${a.v}）\n\n${a.said.map((x) => `- ${x.name || '（旁白）'}：${x.text}`).join('\n')}\n\n便利貼和通知：${a.toasts.join('／') || '沒有'}\n\n事件簿：${a.log.join('／')}\n`).join(''));
  if (G.page.jsErrors.length) R.fail(`${dev} 頁面錯誤`, G.page.jsErrors.slice(0, 3).join('；')); await G.ctx.close();
}

// ---------- 畫面上的提示過期就收 ----------
// 被追、上銬、警車、派出所、回銀行、軋帳、換班：每一格看便利貼、角落小條、辦理單、選項、叫號鍵上的字是不是這一場的
async function hints(browser, touch) {
  const dev = touch ? '手機' : '電腦', G = await lab(browser, touch);
  await G.page.evaluate(() => {
    const vis = (id) => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'; }, txt = (id) => document.getElementById(id)?.textContent?.trim() ?? '';
    O.stale = {}; O.places = {}; let was = null, since = 0;
    O.watch = () => { const s = K.s, p = s.place; if (p !== was) { was = p; since = K.t; } O.places[p] = (O.places[p] ?? 0) + 1; if (K.t - since < 0.15) return; const bad = (k, t) => { O.stale[`${p}：${k}「${t}」`] = (O.stale[`${p}：${k}「${t}」`] ?? 0) + 1; };
      if (p !== 'shift' && vis('aside')) bad('角落小條', txt('aside'));
      if (/taken|bail|ended/.test(p) && vis('task')) bad('辦理單', txt('taskNo') + txt('taskWho'));
      if (/taken|bail|ended/.test(p) && vis('goal') && /叫號|鍵盤|印章|辦|丟他|警察快到|地上/.test(txt('goalText'))) bad('便利貼', txt('goalText'));
      if (p !== 'shift' && document.querySelector('#sceneSay.open .say') && (s.react.greet?.on || s.react.stall?.on)) bad('選項', '招呼');
      if (p !== 'audit' && /不找了/.test(document.querySelector('#kCall span').textContent)) bad('叫號鍵', '不找了');
      if (p === 'audit' && vis('wpSwitch')) bad('武器鍵', txt('wpSwitch'));
      if (p === 'shift' && s.police.present && /派出所的人(在路上|快到)|警察(在路上|快到)/.test(txt('goalText') + txt('aside')) && s.police.officers.some((o) => o.group.position.z > -9)) bad('便利貼', txt('goalText') + txt('aside'));
      if (p === 'shift' && !s.svc && vis('task')) bad('辦理單', txt('taskNo')); };
  });
  const r = await G.page.evaluate(async () => {
    const s0 = K.s; await K.fresh(); const s = K.s, W = K.W; s.minutes = 850; const o = {};
    // 地上乾淨、警察快到：小條掛著的時候被抓
    s.debugArch('uncle'); await K.run(0.5, O.watch); W.debug('equip', 'pistol'); W.after.cops.state = 'coming'; W.after.cops.eta = W.after.clock + 6; await K.run(1, O.watch); o.aside = document.getElementById('aside').textContent;
    s.police.pursue(2, '測試'); await K.until(() => { O.watch(); return !!s.bail || s.phase === 'ended'; }, 80); o.bail = !!s.bail; await K.until(() => { O.watch(); return !s.bail; }, 90); o.back = !s.bail; await K.run(6, O.watch); o.place = s.place;
    // 派出所的人在路上、員警剛好也在行裡
    return o;
  });
  await G.page.evaluate(async () => { const s = K.s; K.calm(); s.minutes = 929.5; await K.until(() => { O.watch(); return s.phase === 'audit' || s.phase === 'ended'; }, 60); await K.run(3, O.watch); });
  const auditLabel = await G.page.evaluate(() => [K.s.phase, document.querySelector('#kCall span').textContent]);
  await G.page.evaluate(() => K.until(() => { O.watch(); return window.__game.state() === 'ending'; }, 260));
  await G.page.evaluate(async () => { document.getElementById('again')?.click(); for (let i = 0; i < 60 && window.__game.state() !== 'play'; i++) await K.wait(100); await K.ready(); K.calm(); await K.run(2, O.watch); });
  const f = await G.page.evaluate(() => ({ stale: O.stale, places: O.places, label: document.querySelector('#kCall span').textContent, phase: K.s.phase, err: K.errors.slice(0, 3) }));
  out[`hints-${dev}`] = { ...f, r, auditLabel };
  R.check(`${dev}　走過 ${Object.keys(f.places).join('、')}：過期的提示 ${Object.keys(f.stale).length} 種`, !Object.keys(f.stale).length && ['taken', 'bail', 'audit', 'shift'].every((p) => f.places[p]), Object.entries(f.stale).map(([k, n]) => `${k}×${n}`).join('；'));
  R.check(`${dev}　換到下一班，叫號鍵寫回「叫號」`, f.label === '叫號' && f.phase === 'shift', JSON.stringify([auditLabel, f.label, f.phase]));
  if (f.err.length || G.page.jsErrors.length) R.fail(`${dev} 錯誤`, [...f.err, ...G.page.jsErrors].slice(0, 3).join('；')); await G.ctx.close();
}

// ---------- 手機：武器鍵不壓到桌上要點的東西 ----------
const PHONES = [[360, 640], [390, 844], [430, 932], [844, 390]];
async function keys(browser, touch) {
  if (!touch) return;
  for (const [w, h] of PHONES) {
    const G = await lab(browser, true, { width: w, height: h });
    const r = await G.page.evaluate(async () => {
      await K.fresh(); K.empty(); const s = K.s, bad = [], seen = []; s.minutes = 600; K.W.debug('equip', 'pistol'); await K.run(0.3); K.W.stow(); await K.run(1);
      const sw = document.getElementById('wpSwitch'), box = (e) => e.getBoundingClientRect(), a = box(sw), label = sw.textContent;
      for (const e of document.querySelectorAll('#hud button, #stick, #held, #goal, #task, #aside')) { if (e === sw || e.contains(sw)) continue; const b = box(e), c = getComputedStyle(e); if (!b.width || c.visibility === 'hidden' || c.display === 'none') continue; const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (x > 1 && y > 1) bad.push(`跟 #${e.id} 疊 ${Math.round(x)}×${Math.round(y)}`); }
      const of = s.deck.stepsFor, steps = ['id', 'computer', 'count', 'stamp', 'phone', 'give']; s.deck.stepsFor = () => [...steps]; try { s.debugArch('uncle'); } finally { s.deck.stepsFor = of; }
      s.svc.steps = [...steps]; s.svc.flaw = null;
      for (let i = 0; i < steps.length; i++) { s.svc.stepIndex = i; s.svc.patience = 1; await K.run(1.6); K.draw(); const m = s.markScreen, e = m?.onScreen ? document.elementFromPoint(m.x, m.y) : null; seen.push(`${steps[i]}:${m?.onScreen ? e?.id ?? '?' : '不在畫面'}`); if (e && (e === sw || sw.contains(e))) bad.push(`壓在「${steps[i]}」要點的地方`); }
      return { bad, seen, label, shown: a.width > 0 && getComputedStyle(sw).visibility !== 'hidden', at: [a.left, a.top, a.right, a.bottom].map(Math.round) };
    });
    await G.I.press('#wpSwitch'); const cur = await G.page.evaluate(async () => { await K.run(0.6); return K.W.cur; });
    if (typeof opt.shot === 'string') await G.shot(`${opt.shot}/keys-${w}x${h}.png`);
    out[`keys-${w}`] = r; R.check(`手機 ${w}×${h}　「${r.label}」不壓到別的鍵和桌上要點的東西，按得到`, r.shown && !r.bad.length && cur === 'pistol', `${r.bad.join('；')}　位置 ${r.at}　${r.seen.join(' ')}　按完拿著 ${cur}`);
    if (G.page.jsErrors.length) R.fail(`手機 ${w} 錯誤`, G.page.jsErrors.slice(0, 3).join('；')); await G.ctx.close();
  }
}

// ---------- 上銬：看得到員警整張臉，泡泡不壓臉 ----------
const SPOTS = [[0, 1.05], [2.4, 1.05], [-5, 1.05], [7.2, 1.05], [0, -3], [4, -6]];
async function arrest(browser, touch) {
  const L = [], errs = [];
  for (const vp of touch ? [{ width: 390, height: 844 }, { width: 844, height: 390 }] : [undefined]) {
    const dev = touch ? `手機 ${vp.width}×${vp.height}` : '電腦', G = await lab(browser, touch, vp);
    for (const polite of [true, false]) for (const spot of SPOTS) {
      const id = `${polite ? '舉手' : '撲倒'} ${spot}`; await G.page.evaluate(async ([spot, polite]) => {
        await K.fresh(); const s = K.s, ch = K.ch; s.minutes = 850; const put = () => { if (!ch.act) K.P.pos.set(spot[0], 0, spot[1]); }; put(); K.look(new K.V(spot[0], 1.6, spot[1] > 0 ? -6 : -12)); s.police.pursue(2, '測試');
        const near = () => ch.units.find((u) => O.flat(u.g, K.P.pos) < 2.4 && !u.climb && u.g.y < 0.1 && (u.g.z > 0.35) === (K.P.pos.z > 0.35) /* 跟你在櫃檯同一側才抓得到，遊戲也是這樣算（chase.js 的 back） */); await K.until(() => { put(); if (polite && ch.inside && !ch.hands) ch.surrender(); if (!polite) { ch.fought = true; ch.stillT = 0; } /* 還手過：不算配合，會被撲倒 */ return !!ch.act || !!near(); }, 60); if (!ch.act) ch.touched(near() ?? ch.units[0], true);
        // 臉：額頭、下巴、左右臉頰四個點；泡泡：真的框
        const cam = K.g.camera, pt = new K.V(), R = new K.V(), U = new K.V(), W = innerWidth, H = innerHeight; O.a = { n: 0, out: 0, press: 0, worst: '', seen: 0, min: 9 };
        O.face = (p) => { cam.updateMatrixWorld(); R.setFromMatrixColumn(cam.matrixWorld, 0); U.setFromMatrixColumn(cam.matrixWorld, 1); const h = K.head(p), q = []; for (const [x, y] of [[0, 0.17], [0, -0.15], [0.11, 0], [-0.11, 0]]) { pt.copy(h).addScaledVector(R, x).addScaledVector(U, y); pt.project(cam); if (pt.z > 1 || pt.z < -1) return null; q.push([(pt.x * 0.5 + 0.5) * W, (0.5 - pt.y * 0.5) * H]); } const X = q.map((v) => v[0]), Y = q.map((v) => v[1]); return { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y), d: h.distanceTo(cam.position) }; };
        O.step = () => { const a = ch.act; if (!a || a.t > a.D + 1.5) return true; const f = O.face(a.u.p), all = f && f.x0 >= 0 && f.x1 <= W && f.y0 >= 0 && f.y1 <= H; if (a.t >= a.B + 0.7 && a.t <= a.C) { O.a.n++; O.a.min = Math.min(O.a.min, f?.d ?? 9); if (all) O.a.seen++; else O.a.worst ||= f ? `${a.t.toFixed(1)} 秒臉在 ${[f.x0, f.y0, f.x1, f.y1].map(Math.round)}` : `${a.t.toFixed(1)} 秒臉在背後`; }
          for (const u of [a.u, a.mate]) { const g = u && O.face(u.p); if (!g || g.x1 < 0 || g.x0 > W || g.y1 < 0 || g.y0 > H) continue; for (const e of document.querySelectorAll('#bubbles .bb')) { if (getComputedStyle(e).visibility === 'hidden') continue; const b = e.getBoundingClientRect(), x = Math.min(b.right, g.x1) - Math.max(b.left, g.x0), y = Math.min(b.bottom, g.y1) - Math.max(b.top, g.y0); if (x > 3 && y > 3) { O.a.press++; O.a.bad ||= `${a.t.toFixed(1)} 秒「${e.textContent}」壓到臉 ${Math.round(x)}×${Math.round(y)}`; } } }
          return false; };
      }, [spot, polite]);
      await G.page.evaluate(() => K.until(() => O.step() || K.ch.act.t > K.ch.act.B + 1.25, 20).then(() => 0)); // 圖：第二個手銬扣上那一下
      const r = await G.page.evaluate(() => { const a = K.ch.act; return { t: a?.t, polite: a?.polite, over: a?.over, side: a?.side, behind: a?.behind }; });
      if (typeof opt.shot === 'string') await G.shot(`${opt.shot}/arrest-${touch ? vp.width : 'pc'}-${polite ? 'hands' : 'down'}-${spot}.png`);
      L.push({ dev, id, ...r, ...(await G.page.evaluate(async () => { await K.until(O.step, 12); const o = { ...O.a, err: K.errors.slice(0, 2) }; return o; })) });
    }
    errs.push(...G.page.jsErrors); await G.ctx.close();
    for (const polite of [true, false]) { const M = L.filter((r) => r.dev === dev && r.polite === polite), bad = M.filter((r) => r.seen < r.n || !r.n), cover = M.filter((r) => r.press > 1), blink = M.filter((r) => r.press === 1).length; /* 鏡頭甩過去的時候擦到一格（1/30 秒）看不出來，另外列 */ R.check(`${dev}　${polite ? '舉手投降' : '被撲倒'} ${M.length} 個位置：上銬那段整張臉都看得到 ${M.length - bad.length} 個，泡泡壓到臉 ${cover.length} 個，擦到一格的 ${blink} 個`, M.length > 3 && !bad.length && !cover.length, [...bad.map((r) => `${r.id}：${r.seen}/${r.n} 格，${r.worst}`), ...cover.map((r) => `${r.id}：${r.bad}`)].join('；')); }
  }
  if (errs.length || L.some((r) => r.err.length)) R.fail('上銬頁面錯誤', [...errs, ...L.flatMap((r) => r.err)].slice(0, 3).join('；')); out[`arrest-${touch ? 'phone' : 'pc'}`] = L;
}

// ---------- 整班對帳：現場發生的跟事件簿、日報一筆一筆比（shift-audit.mjs） ----------
async function shift(browser, touch) {
  if (touch) return; const seeds = (opt.seeds ?? 'calm:1,calm:3,calm:5,wild:2,wild:4,wild:6,spam:1,spam:3').split(','), todo = [...seeds], L = [];
  await Promise.all(Array.from({ length: Math.min(+(opt.jobs ?? 1), 3) }, async () => { while (todo.length) { const [m, n] = todo.shift().split(':'), r = await audit(browser, base, m, +n); L.push(r); const F = r.F;
    R.check(`整班 ${m} #${n}：現場跟事件簿、日報不一致 ${r.bad.length} 筆，被晾著走掉但有寫原因、不算客訴 ${F.excused?.length ?? 0} 筆${F.excused?.length ? `（${F.excused.join('；')}）` : ''}`, !r.bad.length && !r.errors.length, [`打到 ${F.hits?.length} 倒下 ${F.dead?.length} 走掉 ${F.left?.length} 哭 ${F.cry?.length} 警察 ${F.cops?.length} 槍 ${F.shots?.length} 客人 ${r.served} 位`, ...r.bad, ...r.errors.slice(0, 3)].join('；')); } }));
  console.log(`  整班對帳 ${L.length} 局合計：不一致 ${L.reduce((n, r) => n + r.bad.length, 0)} 筆，有寫原因、不算客訴 ${L.reduce((n, r) => n + (r.F.excused?.length ?? 0), 0)} 筆`); out.shift = L;
}

const PARTS = { stack, aim, story, stay, scam, hints, keys, arrest, shift };
const browser = await launch();
for (const k of only) if (PARTS[k]) for (const d of devices) { try { await PARTS[k](browser, d === 'phone'); } catch (e) { R.fail(`${k}／${d} 跑不完`, e.message.split('\n')[0]); } }
await browser.close();
if (typeof opt.json === 'string') writeFileSync(opt.json, JSON.stringify(out, null, 1));
console.log(`\n通過 ${R.ok}　沒過 ${R.bad.size}`); process.exit(R.bad.size ? 1 : 0);
