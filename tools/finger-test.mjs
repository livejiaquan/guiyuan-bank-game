// 手機手指：在畫面上滑、點、選。都是瀏覽器送出的真觸控（tools/play-kit.mjs），直式和橫式各一輪，連玩三班。
//   滑：手指從客人、桌上的東西、抽屜、空的地方開始滑，視角都要跟著轉，而且不會順手把東西拿起來、把抽屜打開
//   點：輕輕點一下還是要拿得到、打得開（不能為了讓滑動能用就點不到）
//   叫：連叫 7 位客人，每次先用手指把視線轉到別的地方；他開口讓你選的時候，鏡頭要看得到他
//   選：選項出現之後完全不碰。20 秒內不能消失、不能自動替玩家選一句、最後 5 秒看得出來快沒了
//   node tools/finger-test.mjs [網址]  --only=drag,tap,mixup,call,choice  --view=直,橫  --shifts=3  --seed=1  --calls=7  --shot=資料夾  --json=檔案
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { args, launch, openGame } from './play-kit.mjs';

const { opt, base } = args();
const ONLY = (opt.only ?? 'drag,tap,mixup,call,choice').split(','), VIEWS = (opt.view ?? '直,橫').split(','), SHIFTS = +(opt.shifts ?? 3), CALLS = +(opt.calls ?? 7), SEED = +(opt.seed ?? 1);
const OUT = typeof opt.shot === 'string' ? opt.shot : mkdtempSync(join(tmpdir(), 'finger-test-')); mkdirSync(OUT, { recursive: true });
const SIZE = { 直: { width: 390, height: 844 }, 橫: { width: 844, height: 390 } };
// 選項的標準（跟操作組任務書一致）：20 秒內不能消失；消失的時候不能自動替玩家講一句；最後 5 秒要看得出來快沒了；在那之前要看得清楚（不透明度 0.6 以上）
const READ = { min: 20, last: 5, clear: 0.6, cap: 60 };

const PAGE = (CLEAR) => {
  const { g, V } = K, cam = g.camera;
  window.F = {
    // 東西在螢幕上的位置（手指真的按得到畫布的地方）；看不到就回 null
    spot(id) {
      const s = K.s, W = innerWidth, H = innerHeight, on = (p) => { const q = p.clone().project(cam), x = (q.x * 0.5 + 0.5) * W, y = (0.5 - q.y * 0.5) * H; if (q.z > 1 || x < 12 || y < 12 || x > W - 12 || y > H - 12) return null; return document.elementFromPoint(x, y)?.id === 'world' ? [x, y] : null; };
      g.scene.updateMatrixWorld(); cam.updateMatrixWorld();
      if (id === '空的地方') { for (const p of [[0.5, 0.3], [0.3, 0.35], [0.7, 0.3], [0.5, 0.42]]) { const x = p[0] * W, y = p[1] * H; if (document.elementFromPoint(x, y)?.id === 'world' && !this.under(x, y)) return [x, y]; } return null; }
      if (id === 'customer') { const c = s.svc?.customer; if (!c) return null; const h = K.head(c.person); for (const dy of [0, -0.25, -0.4]) { const q = on(h.clone().setY(h.y + dy)); if (q && this.under(...q) === 'customer') return q; } return null; }
      const box = new V(); for (const o of K.hits()) { let r = o; while (r && !r.userData.interact) r = r.parent; if (r?.userData.interact.id !== id || !K.shown(o) || !o.geometry) continue; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; for (const t of [[0.5, 0.5, 0.5], [0.5, 1, 0.5], [0.25, 1, 0.5], [0.75, 1, 0.5], [0.5, 1, 0.9], [0.5, 0.5, 1]]) { box.set(b.min.x + (b.max.x - b.min.x) * t[0], b.min.y + (b.max.y - b.min.y) * t[1], b.min.z + (b.max.z - b.min.z) * t[2]).applyMatrix4(o.matrixWorld); const q = on(box); if (q && this.under(...q) === id) return q; } }
      return null;
    },
    // 手指點這裡，遊戲會當成點到什麼（跟遊戲同一種射線，但自己算）
    under(x, y) {
      const s = K.s, R = this.R ??= new s.ray.constructor(); R.setFromCamera({ x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, cam); R.far = 2.5; let best = null, d = 99;
      for (const h of R.intersectObjects(K.hits(), true)) { let o = h.object; while (o && !o.userData.interact) o = o.parent; if (o && K.shown(o)) { best = o.userData.interact.id; d = h.distance; break; } }
      const ball = (p, id) => { const c = new V(); for (const [q, r] of [[K.head(p), 0.34], [p.group.position.clone().setY(1), 0.38]]) { const t = R.ray.intersectSphere({ center: q, radius: r }, c); const dist = t && c.distanceTo(R.ray.origin); if (t && dist < 2.9 && dist < d) { best = id; d = dist; } } };
      if (s.svc?.customer.state === 'at_window') ball(s.svc.customer.person, 'customer'); ball(s.coworker, 'coworker'); return best;
    },
    snap() { const s = K.s, W = K.W; return { 手上: s.held?.kind ?? null, 武器: W.cur, 抽屜: W.drawerOpen, 正在辦: s.svc?.customer.number ?? null, 步驟: s.svc?.stepIndex ?? null, 叫到: s.crowd.calledNumber, 暫停: !!s.paused, 畫面: g.state() }; },
    // 視線上下左右的位置（弧度）
    eye() { return [K.P.yaw, K.P.pitch]; },
    // 客人的頭在畫面哪裡（-1～1），擋住的不算看得到
    face() { const c = K.s.svc?.customer; if (!c) return null; g.scene.updateMatrixWorld(); cam.updateMatrixWorld(); const h = K.head(c.person), q = h.clone().project(cam); const o = cam.position.clone(), d = h.clone().sub(o), L = d.length(); d.normalize(); let by = null;
      for (const p of [...K.s.crowd.list.map((k) => k.person), K.s.coworker, K.s.boss, K.s.guard, ...K.s.police.officers]) { if (p === c.person || !p.group.parent || !K.shown(p.group)) continue; const e = K.head(p).sub(o), t = e.dot(d); if (t > 0.2 && t < L - 0.15 && e.addScaledVector(d, -t).length() < 0.15) by = '別人'; }
      const el = Math.abs(q.x) < 1 && Math.abs(q.y) < 1 ? document.elementFromPoint((q.x * 0.5 + 0.5) * innerWidth, (0.5 - q.y * 0.5) * innerHeight) : null; if (el && el.id !== 'world') by ??= `畫面上的「${(el.closest('[id]')?.id ?? el.className) || el.tagName}」`;
      return { x: +q.x.toFixed(2), y: +q.y.toFixed(2), front: q.z < 1, by, dist: +h.distanceTo(cam.position).toFixed(1) }; },
    options() { const el = document.getElementById('sceneSay'), l = [...(el?.querySelectorAll('button.say') ?? [])]; if (!el || !l.length || l.some((b) => b.disabled)) return null; return { n: l.length, chars: l.reduce((n, b) => n + b.querySelector('span').textContent.length, 0), op: el.style.opacity === '' ? 1 : +el.style.opacity, el: l[0], text: l.map((b) => b.querySelector('span').textContent) }; },
    log: [], cur: null, picks: [],
    // 遊戲把這一下當成點到誰（shift.#use 第一件事就是問 absurd.use）。dry＝只記下來，不真的做
    listen(dry = false) { const A = K.s.absurd; A.__use ??= A.use.bind(A); this.got = null; const P = K.P; if (P.onTap !== P.__mine) P.__tap = P.onTap; /* 玩家整頁共用，onTap 每一班都會換成新的：不是自己包的那個就重新記，不然從第二班起會點到上一班的櫃檯 */ this.tap = '這一下沒有傳到遊戲'; const at0 = [P.yaw, P.pitch, P.pos.x, P.pos.z], toast0 = K.toasts.length; let why = ''; { const w = () => `帶路 ${(P.guideT ?? 0).toFixed(1)}、看人 ${(P.gazeT ?? 0).toFixed(1)}`; why = `按下時 ${w()}`; } P.onTap = P.__mine = (...a) => { const turn = `從按下到放開鏡頭轉了 ${(Math.hypot(P.yaw - at0[0], P.pitch - at0[1]) * 57.3).toFixed(1)} 度、走了 ${(Math.hypot(P.pos.x - at0[2], P.pos.z - at0[3]) * 100).toFixed(0)} 公分`, r = P.__tap(...a); this.tap = `遊戲收到了，準星底下是「${K.s.hover?.id ?? '沒有東西'}」${r ? '' : '，但沒有採用'}${K.s.react.greet?.on ? '（還在打招呼）' : ''}；${turn}，${why}；當成點到「${this.got ?? '沒有東西'}」，提示字「${K.toasts.slice(toast0).map((q) => q.text).join('／').slice(0, 60)}」`; return r; }; A.use = (h) => { this.got = h?.id ?? null; return dry ? true : A.__use(h); }; },
    // 每一格看一次：這組選項什麼時候出現、什麼時候淡到看不清楚、什麼時候不見
    watch() {
      const o = this.options(), c = this.cur, sig = o && `${o.el.parentElement.className}|${o.op}|${o.el.className}|${o.el.style.cssText}|${[...o.el.parentElement.attributes].map((x) => x.name + x.value).join().replace(/translate3d[^)]*\)/g, '')}`;
      if (c && (!o || o.el !== c.el)) { c.gone = +(K.t - c.t).toFixed(1); c.goneAt = K.t; this.log.push(c); this.cur = null; }
      // 有沒有人替玩家選：攔住 greet 和對手戲的 pick，也看玩家的話有沒有在講或在排隊（改寫之後 pick 換名字也抓得到）
      for (const w of [K.s.react.greet, K.s.sceneplay]) if (w?.pick && !w.__seen) { const f = w.pick, me = this; w.__seen = true; w.pick = function (i, ...r) { const L = this.list?.[i]?.[1] ?? this.node?.choices?.[i]?.say ?? `第 ${i + 1} 個選項`; me.picks.push({ t: K.t, text: L || '（不講話的那個）' }); return f.call(this, i, ...r); }; }
      for (const q of this.log) if (q.auto === undefined && K.t - q.goneAt < 3) { const d = K.s.director, own = [d.cur, ...d.q].find((l) => l?.own), hit = this.picks.find((x) => x.t > q.t && x.t < q.goneAt + 0.5); if (hit || own) q.auto = hit?.text ?? own.text; }
      if (o && !this.cur) this.cur = { el: o.el, n: o.n, chars: o.chars, text: o.text, t: K.t, dim: null, looks: [] };
      if (o) { const q = this.cur, age = K.t - q.t; if (q.dim === null && o.op < CLEAR) q.dim = +age.toFixed(1); if (q.looks.at(-1)?.[1] !== sig) q.looks.push([age, sig]); }
    },
    calmDown() { return K.until(() => { const s = K.s, b = document.getElementById('kCall')?.getBoundingClientRect(); return !s.svc && !s.sceneplay && !s.bail && !K.ch.on && !s.react.rage.list?.length && b?.width > 0 && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('#kCall'); }, 60); },
    async view(yaw, pitch) { const P = K.P; P.pos.set(0, 0, 1.05); P.guideT = 0; P.yaw = yaw; P.pitch = pitch; await K.run(0.1); },
  };
};

const rows = [], fails = new Map(), t0 = Date.now(), browser = await launch();
async function bad(G, part, key, text) { const o = fails.get(key); if (o) { o.n++; o.where.add(`${G.v}式第 ${G.n} 班`); return; } const file = join(OUT, `${G.v}-${part}-${fails.size + 1}.png`); fails.set(key, { part, text, n: 1, where: new Set([`${G.v}式第 ${G.n} 班`]), shot: file }); await G.shot(file); }
const P_ = (G, f, x) => G.page.evaluate(f, x);
// 一次滑動：按下、分 8 段移動、放開，總共約 0.25 秒；中間遊戲照常跑
async function swipe(G, [x0, y0], dx, dy = 0) { const n = 8; await G.I.send('touchStart', [[x0, y0]]); await G.run(1 / 30); for (let i = 1; i <= n; i++) { await G.I.send('touchMove', [[x0 + dx * i / n, y0 + dy * i / n]]); await G.run(1 / 30); } await G.I.send('touchEnd', []); await G.run(0.1); }
const diff = (a, b) => Object.keys(a).filter((k) => a[k] !== b[k]).map((k) => `${k} ${a[k] ?? '沒有'}→${b[k] ?? '沒有'}`);
// 每個東西找一個看得到的角度
const FROM = [['空的地方', 0, 0], ['customer', 0, -0.05, '客人'], ['stamp', 0, -0.45, '核准章'], ['reject_stamp', 0.1, -0.5, '退件章'], ['keyboard', -0.5, -0.45, '鍵盤'], ['form', 0, -0.55, '單據'], ['idcard', 0.1, -0.55, '證件'], ['call', 0.2, -0.5, '叫號鈕'], ['wp:drawer', -0.6, -0.95, '防身用品抽屜'], ['mh:0', 0, -0.5, '桌上的小東西']];
const find = async (G, id, yaw, pitch) => { for (const [dy, dp] of [[0, 0], [0.35, 0], [-0.35, 0], [0, -0.25], [0, 0.2], [0.6, -0.1], [-0.6, -0.1], [0.3, -0.3], [-0.3, -0.3]]) { await P_(G, ([y, p]) => F.view(y, p), [yaw + dy, Math.max(-1.05, pitch + dp)]); const q = await P_(G, (x) => F.spot(x), id); if (q) return q; } return null; };
const guest = (G) => P_(G, async () => { if (!K.s.svc?.arrived) { if (K.s.svc) K.s.react.k.endService({}); await K.run(1); K.s.react.greet.off = true; await K.guest('uncle', { cat: '存提匯款與票據' }); await K.until(() => K.s.svc?.arrived, 10); await K.run(1); } });
const reset = (G) => P_(G, async () => { const s = K.s, W = K.W; if (s.held) s.react.k.drop(); W.debug('equip', null); if (W.drawerOpen) W.debug('open'); W.debug('equip', null); K.P.guideT = 0; await K.run(0.3); });

const PARTS = {
  async drag(G) {
    await guest(G);
    for (const [id, yaw, pitch, zh = id] of FROM) {
      if (G.n > 1 && !['customer', 'stamp', 'wp:drawer', '空的地方'].includes(id)) continue;
      await reset(G); if (id === 'customer' || id === 'form' || id === 'idcard') await guest(G);
      let ok = 0, n = 0, took = null, turn = [];
      for (let i = 0; i < 5; i++) {
        const q = await find(G, id, yaw, pitch); if (!q) break; n++;
        const dx = (i % 2 ? 1 : -1) * Math.min(110, i % 2 ? SIZE[G.v].width - q[0] - 8 : q[0] - 8), a = await P_(G, () => [F.eye(), F.snap()]);
        await swipe(G, q, dx); const b = await P_(G, () => [F.eye(), F.snap()]), got = Math.abs(b[0][0] - a[0][0]) / Math.abs(dx), open = id === '空的地方'; if (open) G.per = Math.max(G.per ?? 0, got); const want = open ? 0.0015 : G.per || 0.0015; turn.push(got / want); if (got > want * 0.6) ok++; // 跟「從空的地方滑」比：從哪裡開始滑，轉的量都要一樣，不管靈敏度調成多少
        const d = diff(a[1], b[1]); if (d.length) took ??= d.join('、'); await reset(G);
      }
      rows.push({ view: G.v, shift: G.n, part: '滑', what: zh, ok, n, took, 每百點幾度: G.per ? +(G.per * 100 * 57.3).toFixed(0) : null }); if (!n) continue;
      if (ok < n) await bad(G, '滑', `手指從「${zh}」開始滑，視角不動`, `滑 ${n} 次有 ${n - ok} 次視角沒跟上（平均只轉了從空的地方滑的 ${(turn.reduce((x, y) => x + y, 0) / n * 100).toFixed(0)}%）`);
      if (took) await bad(G, '滑', `手指滑過「${zh}」就動到東西`, `只是滑過去，結果：${took}`);
    }
    // 從旁邊開始滑、中途經過抽屜
    await reset(G); const q = await find(G, 'wp:drawer', -0.6, -0.95); if (q) { const x0 = Math.max(14, q[0] - 90), a = await P_(G, () => F.snap()); await swipe(G, [x0, q[1] - 40], Math.min(180, SIZE[G.v].width - x0 - 10), 60); const d = diff(a, await P_(G, () => F.snap())); rows.push({ view: G.v, shift: G.n, part: '滑', what: '經過抽屜', ok: d.length ? 0 : 1, n: 1, took: d.join('、') || null }); if (d.length) await bad(G, '滑', '手指滑過抽屜就動到東西', `從抽屜旁邊滑過去，結果：${d.join('、')}`); }
    await reset(G);
  },
  async tap(G) {
    await guest(G);
    for (const [id, yaw, pitch, zh, done] of [['stamp', 0, -0.45, '核准章', () => K.s.held?.kind === 'stamp'], ['wp:drawer', -0.6, -0.95, '防身用品抽屜', () => K.W.drawerOpen], ['reject_stamp', 0.1, -0.5, '退件章', () => K.s.held?.kind === 'reject_stamp']]) {
      await reset(G); const q = await find(G, id, yaw, pitch); if (!q) continue; await P_(G, () => F.listen());
      // 手指輕點會晃一兩點，按住約 0.1 秒
      await G.I.send('touchStart', [q]); await G.run(1 / 30); await G.I.send('touchMove', [[q[0] + 2, q[1] + 1]]); await G.run(0.07); await G.I.send('touchEnd', []); await G.run(0.5);
      const ok = await P_(G, `(${done})()`); rows.push({ view: G.v, shift: G.n, part: '點', what: zh, ok: +ok, n: 1 }); if (!ok) await bad(G, '點', `輕點「${zh}」沒有反應`, `點一下（晃 2 點、0.1 秒）沒有拿到、沒有打開；${await P_(G, () => F.tap)}`);
    }
    await reset(G);
  },
  // 點桌上每樣東西看得到的地方，點到的就要是它（四位模擬玩家都遇到點印章變成廣播）。辦到哪一步都一樣
  async mixup(G) {
    if (G.n > 1) return; let n = 0, ok = 0; const wrong = {};
    for (const step of ['id', 'stamp', 'type']) {
      await guest(G); const at = await P_(G, (x) => { const v = K.s.svc, i = v ? v.steps.indexOf(x) : -1; if (i >= 0) v.stepIndex = i; F.listen(true); return i >= 0 ? x : v?.steps[v.stepIndex] ?? null; }, step); if (at !== step) continue;
      for (const [yaw, pitch] of [[0, -0.45], [0.3, -0.5], [-0.3, -0.5], [0, -0.7]]) for (const [id, zh] of [['stamp', '核准章'], ['reject_stamp', '退件章'], ['form', '單據'], ['idcard', '證件'], ['keyboard', '鍵盤'], ['ticket_roll', '號碼牌'], ['mh:0', '桌上的小東西']]) {
        await P_(G, ([y, p]) => F.view(y, p), [yaw, pitch]); const q = await P_(G, (x) => { F.got = null; return F.spot(x); }, id); if (!q) continue;
        await G.I.send('touchStart', [q]); await G.run(1 / 30); await G.I.send('touchMove', [[q[0] + 2, q[1] + 1]]); await G.run(0.07); await G.I.send('touchEnd', []); await G.run(0.1);
        const got = await P_(G, () => F.got); n++; if (got === id) ok++; else { const k = `點${zh}變成 ${got ?? '沒有反應'}`; (wrong[k] ??= []).push(`步驟 ${step}`); await bad(G, '混', k, `辦到「${step}」這一步，視角 (${yaw}, ${pitch})，手指正中「${zh}」，遊戲當成「${got ?? '沒有點到'}」`); }
      }
    }
    await P_(G, () => { K.s.absurd.use = K.s.absurd.__use; }); rows.push({ view: G.v, shift: G.n, part: '混', what: '點哪個就是哪個', ok, n, wrong }); await P_(G, () => K.fresh());
  },
  async call(G) {
    await reset(G); let n = 0, off = 0; const list = [], calls = G.n === 1 ? CALLS : 3;
    await P_(G, async () => { await K.fresh(); K.s.react.greet.off = false; });
    // 上一位辦完之後手指把視線轉到別處：左、右、低頭看桌面、抬頭……
    for (let i = 0; i < calls; i++) {
      if (!(await P_(G, () => F.calmDown()))) { rows.push({ view: G.v, shift: G.n, part: '叫', what: `第 ${i + 1} 位（場上一直有事，沒叫）`, ok: 0, n: 0 }); continue; }
      const dir = [[0, 0], [100, 0], [-100, 0], [0, -110], [0, 90], [110, -80], [-110, -80]][i % 7], q = await P_(G, () => F.spot('空的地方')); if (q && (dir[0] || dir[1])) await swipe(G, q, dir[0], dir[1]);
      if (!(await G.I.press('#kCall'))) { await bad(G, '叫', '叫號鍵按不到', '畫面上的叫號鍵被蓋住或看不見'); break; }
      const got = await P_(G, async () => { const s = K.s; await K.until(() => F.options() || (s.svc?.arrived && !s.react.greet.on && s.svc.t0 > 9), 30); if (!F.options()) return null; const now = F.face(); await K.run(0.3); return { now, later: F.face(), opt: F.options()?.text }; });
      if (!got) { await P_(G, async () => { if (K.s.svc) K.s.react.k.endService({}); await K.run(3); }); continue; } // 這一位不讓你先開口（例如趕時間的）
      n++; const see = (f) => f && f.front && Math.abs(f.x) < 0.8 && Math.abs(f.y) < 0.8 && !f.by, ok = see(got.later); if (!ok) off++; list.push(got.later); rows.push({ view: G.v, shift: G.n, part: '叫', what: `第 ${i + 1} 位（先往 ${dir} 滑）`, ok: +ok, n: 1, face: got.later, at0: got.now });
      const f = got.later, hid = f?.by && Math.abs(f.x) < 0.8 && Math.abs(f.y) < 0.8;
      if (!ok) await bad(G, '叫', hid ? '選項跳出來了，客人的臉被擋住' : '選項跳出來了，鏡頭沒有對到客人', `第 ${i + 1} 次叫號：選項出現 0.3 秒後，客人的頭在畫面 (${f?.x}, ${f?.y})（超過 ±1 就是看不到）${f?.by ? `，被${f.by}擋住` : ''}`);
      // 用手指選第一個，然後請他離開
      const b = await G.I.spot('#sceneSay button.say'); if (b?.ok) await G.I.tap(b.x, b.y); else await bad(G, '選', '選項按不到', `選項被 ${b?.over ?? '？'} 蓋住`);
      await G.run(1.5); await P_(G, async () => { if (K.s.svc) K.s.react.k.endService({}); await K.run(3); });
    }
    if (n) rows.push({ view: G.v, shift: G.n, part: '叫', what: '合計', ok: n - off, n });
  },
  async choice(G) {
    const time = async (what, open) => {
      const r = await P_(G, async ([f, cap]) => { const n0 = F.log.length; await new Function(`return (${f})()`)(); await K.until(() => F.cur || F.log.length > n0, 40); const c = F.log[n0] ?? F.cur; if (!c) return null; await K.until(() => c.gone !== undefined, cap); await K.run(3); const g = c.gone; return { n: c.n, text: c.text, dim: c.dim, gone: g ?? null, auto: c.auto ?? null, hint: g === undefined ? null : c.looks.some(([t]) => t > g - 5.5 && t < g - 1 && t > 0.6) }; }, [open.toString(), READ.cap]);
      if (!r) { rows.push({ view: G.v, shift: G.n, part: '選', what, n: 0, ok: 0, none: true }); return; }
      const bads = []; if (r.gone !== null && r.gone < READ.min) bads.push(['太快不見', `${r.n} 個選項，沒有碰畫面，${r.gone} 秒就消失（至少要 ${READ.min} 秒）`]); if (r.auto) bads.push(['自動替玩家選了', `選項消失之後，玩家自己講了「${r.auto}」`]);
      if (r.gone !== null && !r.hint) bads.push(['快消失了看不出來', `${r.gone} 秒消失，最後 ${READ.last} 秒的樣子跟前面一樣`]); if (r.dim !== null && (r.gone === null || r.dim < r.gone - READ.last - 0.5)) bads.push(['淡到像不能按', `第 ${r.dim} 秒就淡到 ${READ.clear} 以下，離消失還有 ${r.gone === null ? '很久' : `${(r.gone - r.dim).toFixed(1)} 秒`}`]);
      rows.push({ view: G.v, shift: G.n, part: '選', what, ...r, n: 1, ok: +!bads.length }); for (const [k, t] of bads) await bad(G, '選', `${what}的選項${k}`, t);
    };
    await P_(G, async () => { await K.fresh(); }); await time('客人剛到窗口', async () => { K.s.react.greet.off = false; if (K.s.svc) K.s.react.k.endService({}); await K.run(3); for (let i = 0; i < 4 && !K.s.react.greet.on; i++) { await K.guest('uncle'); await K.until(() => K.s.react.greet.on, 6); } });
    await P_(G, async () => { if (K.s.svc) K.s.react.k.endService({}); await K.run(4); });
    await time('對手戲開場', async () => { K.s.playScene('know_who_i_am', { place: true }); await K.until(() => K.s.sceneplay, 40); });
    await time('對手戲中間', async () => { await K.until(() => !F.cur, 5); });
    await P_(G, async () => { K.s.sceneplay?.abort(); await K.until(() => !K.s.sceneplay, 20); await K.run(2); });
  },
};
await Promise.all(VIEWS.map(async (v) => {
  const G = await openGame(browser, { base, seed: SEED, touch: true, vp: SIZE[v], query: 'absurd=none' }); G.v = v; await P_(G, PAGE, READ.clear); await P_(G, () => { K.s.introT = 0; K.step = () => F.watch(); });
  try { for (G.n = 1; G.n <= SHIFTS; G.n++) { if (G.n > 1) await G.nextShift(); for (const [k, f] of Object.entries(PARTS)) if (ONLY.includes(k)) await f(G); } } catch (e) { fails.set(`${v}式第 ${G.n} 班沒做完`, { part: '？', text: e.message.split('\n')[0], n: 1, where: new Set([v]), shot: '—' }); }
  for (const e of new Set([...(await P_(G, () => K.errors).catch(() => [])), ...G.page.jsErrors])) fails.set(`JS 錯誤：${e.slice(0, 80)}`, { part: '？', text: e.slice(0, 200), n: 1, where: new Set([v]), shot: '—' });
  await G.ctx.close();
}));
await browser.close();

console.log('| 做什麼 | 對象 | 直式 | 橫式 |\n|---|---|---|---|');
for (const part of ['滑', '點', '混', '叫', '選']) for (const what of new Set(rows.filter((r) => r.part === part && !/^第/.test(r.what)).map((r) => r.what))) { const cell = (v) => { const l = rows.filter((r) => r.part === part && r.what === what && r.view === v && r.n); if (!l.length) return '沒測到'; const ok = l.reduce((n, r) => n + r.ok, 0), n = l.reduce((x, r) => x + r.n, 0); return part === '選' ? l.map((r) => `${r.gone ?? `${READ.cap} 以上`} 秒${r.auto ? '，自動選' : ''}`).join('、') : `${ok}/${n}${l.some((r) => r.took) ? '，動到東西' : ''}`; }; console.log(`| ${part} | ${what} | ${cell('直')} | ${cell('橫')} |`); }
console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} 秒，${fails.size} 種問題`);
for (const [k, f] of fails) console.log(`✗ ${k}　${f.n} 次（${[...f.where].join('、')}）\n     ${f.text}\n     截圖：${f.shot}`);
if (opt.json) writeFileSync(opt.json, JSON.stringify({ rows, fails: [...fails].map(([key, f]) => ({ key, ...f, where: [...f.where] })) }, null, 1));
process.exit(fails.size ? 1 : 0);
