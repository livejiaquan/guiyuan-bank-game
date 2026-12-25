// 客人接住東西丟回來（src/game/mayhem/catch.js）的檢查，約一分鐘。亂數固定種子。
// 1. 一般模式，一段一段演：弱勢和阿嬤不接、接住的是同一個東西、站著會被打中、走開躲得掉、掉在桌上可以再撿、
//    坐著的也會接、反應表的 throwBack 走同一套；四種後續都走得到（按鈴、繼續做事、又丟他、20 秒不理）。
// 2. 襄理請假模式：按鈴由珮珮姐代答、他改口說要報警、沒有襄理出場；再照平常那樣亂丟 6 分鐘（十班合起來算，一次開五班），量接住的比例、
//    不連續接兩次、連七次沒人接下一個合格的一定接。
// node tools/catch-test.mjs [baseUrl=http://localhost:5173/]　（SEED=2 換一組亂數；ONLY=chill 只跑請假模式和接住比例；ONLY=normal 只跑一般模式）
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5173/';
const RATE = [0.12, 0.3]; // 每次丟到客人身上，被接住的比例要落在這裡（目標大約五次一次）
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const checks = [], errors = [];
const check = (name, ok, detail = '') => checks.push([name, !!ok, detail]);

async function open(chill, extra = 0) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  await ctx.addInitScript((seed) => { // 固定亂數
    let a = (0x2f6e2b1 + seed * 7919) | 0;
    Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }, +(process.env.SEED ?? 0) + extra * 100);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(`${chill ? '請假' : '一般'}：${e.message}`); });
  await page.goto(base + '?shot=play&quality=low&greet=off&rage=off' + (chill ? '' : '&absurd=none'), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.phase === 'shift', null, { timeout: 90000 });
  if (chill) await page.evaluate(() => { document.getElementById('chill').checked = true; window.__game.startShift(); });
  await page.waitForFunction((c) => { const s = window.__game.shift; return s.phase === 'shift' && !!s.s.chill === c && s.react.mayhem.world?.ready && s.react.mayhem.catches; }, chill, { timeout: 120000 });
  // 共用的小工具
  await page.evaluate(() => {
    const g = window.__game, V = g.player.pos.constructor;
    const T = window.__t = {
      get s() { return g.shift; }, get C() { return g.shift.react.mayhem.catches; },
      said: [], subs: [], calls: [],
      // 一格一格往前直到條件成立
      until(cond, sec = 10) { for (let t = 0; t < sec; t += 1 / 30) { g.advance(1 / 30); if (cond()) return true; } return false; },
      kinds(re) { return g.ledger.timeline.filter((e) => re.test(e.kind)).map((e) => `${e.kind}:${e.text}`); },
      // 叫一位指定的人到窗口（debugArch 會先送走上一位），你站在位子上
      // 上一位還站在窗口前面慢慢走會擋到，直接請走；要測接住的（catcher）就換到一位手上沒拿東西、接得了的
      call(arch, opts = {}, catcher = !opts.fragile && arch !== 'grandma') {
        const s = T.s;
        for (let i = 0; i < 10; i++) {
          const c = s.debugArch(arch, opts); if (!c) return null;
          if (opts.fragile && !c.event.protected && !/眼眶|快哭/.test(c.event.emo ?? '')) continue; // 有些案件的台詞會把脾氣換成不耐煩，那就不是要保護的人，換一位
          for (const o of [...s.crowd.list]) if (o !== c && o.state === 'leaving') s.crowd.remove(o);
          g.player.pos.set(0, 0, 1.05); g.advance(0.3); c.person.setAction('idle');
          if (!catcher || T.C.eligible({ kind: 'ticket', v: new V(0, 0, -1) }, c)) return c;
        }
        return null;
      },
      // 站到看得到某個點的地方、準星對準它
      aim(w) {
        const P = g.player;
        for (const [ox, oz] of [[0, 0.9], [0.9, 0], [-0.9, 0], [0, -0.9], [0.6, 0.6], [-0.6, 0.6]]) {
          P.pos.set(w.x + ox, 0, w.z + oz); const dx = w.x - P.pos.x, dz = w.z - P.pos.z;
          P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(w.y - 1.62, Math.hypot(dx, dz)); g.advance(0.1);
          if (T.s.hover?.id === 'loose') return true;
        }
        return false;
      },
      // 清掉上一段留下的狀態，下一段才不會互相影響
      clean() { const s = T.s, C = T.C; C.clear(); C.force = null; C.lastCaught = false; s.projectiles.clear(); C.looseList.length = 0; s.react.informer = null; },
      // 這個人自己講了哪些含某個字的話（只看台詞內容：說話的人叫「警衛阿龍」、號碼牌剛好 A110 的不算）
      saidBy(c, n0, re) { const who = `${T.s.react.nameOf(c)}:`; return T.said.slice(n0).filter((x) => x.startsWith(who) && re.test(x.slice(who.length))); },
      // 大廳裡找一位現在接得了的人，你站到他正前方 dist 公尺：站得下、中間和旁邊沒有人擋、他面向你、手上沒東西。現在沒有就等一下再找
      find(ok, dist, each) {
        for (let n = 0; n < 60; n++) {
          for (const c of T.s.crowd.list) {
            if (c.state !== 'waiting' || c.path.length || c.pos.z > -3 || !ok(c)) continue;
            const y = c.person.group.rotation.y, x = c.pos.x + Math.sin(y) * dist, z = c.pos.z + Math.cos(y) * dist;
            if (z > -1.4 || g.branch.colliders.some((b) => x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3)) continue;
            if (T.s.projectiles.targets.some((t) => { if (t.person === c.person || !t.person.group.visible) return false; const q = t.person.group.position, u = Math.max(0, Math.min(1, ((q.x - x) * (c.pos.x - x) + (q.z - z) * (c.pos.z - z)) / dist ** 2)); return Math.hypot(x + (c.pos.x - x) * u - q.x, z + (c.pos.z - z) * u - q.z) < 0.5 + (t.customer?.path.length ? 0.6 : 0); })) continue;
            T.still(c); if (!T.C.eligible({ kind: 'ticket', v: new V(-Math.sin(y), 0, -Math.cos(y)) }, c)) continue;
            g.player.pos.set(x, 0, z); g.advance(0.02); return c;
          }
          each?.(); g.advance(0.5);
        }
        return null;
      },
      // 等候的人會自己低頭滑手機、看錶（那時候照設計接不到）：東西還沒到之前先不要換動作
      still(c) { if (!T.C.acts.some((q) => q.c === c)) { const a = c.sit > 0.5 ? 'sit' : 'idle'; if (c.person.action !== a) c.person.setAction(a); } },
      // 強制接住，演到丟回來罵完、開始看你做什麼
      toWait(kind, c) { const C = T.C; C.force = true; const p = T.s.debugThrow(kind, c); const ok = T.until(() => C.seq?.stage === 'wait', 12); C.force = null; return ok && p; },
    };
    const hook = () => { const s = g.shift, say = s.voice.say.bind(s.voice), sub = s.voice.subtitle.bind(s.voice);
      s.voice.say = (o) => { T.said.push(`${o.name}:${o.text ?? o.group}`); return say(o); };
      s.voice.subtitle = (who, text, ...a) => { T.subs.push(`${who}:${text}`); return sub(who, text, ...a); };
      const call = s.police.call.bind(s.police); s.police.call = (reason, o) => { T.calls.push(`${reason}:${o?.text ?? ''}`); return call(reason, o); }; };
    hook();
    T.V = V;
  });
  return page;
}

// ---------- 1. 一般模式 ----------
async function normal() {
  const page = await open(false);
  const r = await page.evaluate(() => {
    const g = window.__game, T = window.__t, s = T.s, C = T.C, P = g.player, out = {};
    const hits = () => s.ledger.count('throw_hit') + s.ledger.count('hurt');
    s.police.patrols = []; // 例行巡邏先不要來：員警剛好在旁邊的話，客人會當面告狀，不打 110（下面另外量）

    // 接住：是同一個東西、不算丟中；站著不動會被丟回來的打中；掉下來的可以再撿
    { const c = T.call('uncle'); const h0 = hits(); s.police.struck = false;
      C.force = true; const p = s.debugThrow('stamp', c); const mesh = p.mesh;
      const held = T.until(() => C.seq?.stage === 'hold', 3) && C.seq.mesh === mesh;
      const mid = new T.V(); let parts = 0; // 量東西的中心（印章的原點在底部）
      mesh.updateWorldMatrix(true, true); mesh.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); mid.add(o.localToWorld(o.geometry.boundingBox.getCenter(new T.V()))); parts++; } });
      const inHand = held && parts > 0 && mid.divideScalar(parts).distanceTo(c.person.getHandPosition(new T.V())) < 0.12;
      C.force = null;
      const flew = T.until(() => C.seq?.stage === 'thrown', 3) && C.seq.back.mesh === mesh && C.seq.back.kind === 'stamp';
      P.shakeT = 0; let shook = false;
      T.until(() => { shook ||= P.shakeT > 0; return !!C.seq?.result; }, 4);
      out.same = { held, inHand, flew, result: C.seq?.result, shook, hitsAdded: hits() - h0, struck: s.police.struck, back: T.kinds(/^catch_back$/).slice(-1) };
      T.until(() => C.seq?.stage === 'wait', 8);
      out.scold = T.said.slice(-2);
      // 撿起來再丟
      const lp = C.looseList[0]; if (lp) T.until(() => lp.resting || lp.grounded, 4);
      const loose = C.looseMeshes[0];
      if (loose) { out.hover = T.aim(loose.getWorldPosition(new T.V())); P.onAction('use'); P.onAction('useRelease'); g.advance(0.1); }
      out.repick = { loose: !!loose, held: s.held?.kind ?? null, same: s.held?.mesh === mesh };
      // 按鈴：襄理出來鞠躬、客人告狀、襄理念你，記一筆客訴
      P.pos.set(0, 0, 1.05); const comp0 = s.ledger.count('complaint'), n0 = T.said.length;
      s.hover = { id: 'boss_bell' }; P.onAction('use');
      const here = T.until(() => C.seq?.stage === 'bossHere', 20);
      T.until(() => !C.seq, 16);
      const said = T.said.slice(n0);
      out.bell = { here, complaints: s.ledger.count('complaint') - comp0, end: T.kinds(/^catch_end$/).slice(-1), boss: said.filter((x) => x.startsWith('林襄理')), tell: said.some((x) => /行員拿東西丟我/.test(x)) };
      T.until(() => s.bossState === 'office', 20); T.clean(); s.held = null; }

    // 走開就躲得掉
    { const c = T.call('student');
      C.force = true; s.debugThrow('ticket', c);
      T.until(() => C.seq?.stage === 'windup' && C.seq.aim, 4); C.force = null;
      P.pos.set(1.6, 0, 1.6); // 他瞄好之後才走開
      T.until(() => !!C.seq?.result, 5);
      out.dodge = { result: C.seq?.result, back: T.kinds(/^catch_back$/).slice(-1) };
      // 繼續做事：他碎念幾句氣消，沒有報警
      T.until(() => C.seq?.stage === 'wait', 8); const k0 = T.calls.length, n0 = T.said.length;
      P.pos.set(0, 0, 1.05); s.s.served++; // 你繼續辦事
      T.until(() => !C.seq, 8);
      out.cool = { end: T.kinds(/^catch_end$/).slice(-1), calls: T.calls.length - k0, said: T.said.slice(n0) };
      T.clean(); }

    // 反應表原本的 throwBack：被丟中之後撿起同一個東西丟回來（不是另外變出一張紙）
    { let got = null;
      for (let i = 0; i < 12 && !got; i++) {
        const c = T.call(['delivery', 'uncle', 'student'][i % 3]);
        C.force = false; const p = s.debugThrow('ticket', c); const mesh = p.mesh;
        if (T.until(() => !!C.seq?.simple, 2.5)) {
          const flew = T.until(() => C.seq?.stage === 'thrown', 3);
          got = { tries: i + 1, flew, same: C.seq?.back?.mesh === mesh, kind: C.seq?.back?.kind };
          T.until(() => !C.seq, 5);
        }
        C.force = null; T.clean();
      }
      out.verb = got ?? { tries: 12 }; }

    // 在窗口被晾 20 秒：喊警衛
    { const c = T.call('uncle');
      T.toWait('ticket', c); const n0 = T.said.length;
      s.svc.patience = 1e9; const t0 = C.seq.t;
      T.until(() => !C.seq || C.seq.stage === 'cool', 26);
      out.ignoreWindow = { end: T.kinds(/^catch_end$/).slice(-1), said: T.saidBy(c, n0, /警衛/), all: T.said.slice(n0) };
      T.until(() => !C.seq, 6); T.clean(); }

    // 坐著等的人：會站起來接、丟回來；晾 20 秒自己走去告狀
    { if (s.svc) T.call('auntie');
      { const H = s.react.daily?.help; if (H) for (const k of ['queue', 'shoo', 'step', 'treat', 'boss', 'tip', 'rescue']) H.n[k] = 9; } // 珮珮姐看你排隊的人多，會直接幫你帶走一位：也先不要
      const until = T.until, find = T.find; T.until = (f, sec) => until(() => { s.peipei.dur = 1e9; return f(); }, sec); T.find = (...a) => { s.peipei.dur = 1e9; return find.apply(T, a); }; // 這一整段 2 號窗口都先不要叫人：以前只擋最後 20 秒，他接到東西的時候就可能先被叫走
      T.until(() => false, 1);
      // 坐著的多半是長輩和好人，他們照設計不接：請三位離開，換三位會接的進來坐
      const hot = s.deck.events.filter((e) => !e.kind && !e.protected && e.arch === 'uncle' && e.cat !== '關懷提問與阻詐' && !/眼眶|快哭/.test(e.emo ?? ''));
      for (const o of s.crowd.list.filter((x) => x.sit > 0.9 && (s.react.isFragileCust(x) || x.event.kind)).slice(0, 3)) s.crowd.remove(o);
      for (const e of hot.slice(0, 3)) s.crowd.arrive({ ...e });
      const c = T.find((x) => x.sit > 0.9, 2.5); out.seated = { found: !!c };
      if (c) {
        C.force = true; const p = s.debugThrow('ticket', c); const mesh = p.mesh;
        const held = T.until(() => { T.still(c); return C.seq?.stage === 'hold'; }, 3) && C.seq.c === c; C.force = null;
        const thrown = T.until(() => C.seq?.stage === 'thrown', 3);
        out.seated = { found: true, held, thrown, stood: c.sit < 0.5, same: C.seq?.back?.mesh === mesh };
        T.until(() => C.seq?.stage === 'wait', 8);
        const inf0 = s.ledger.count('informer_go');
        T.until(() => !C.seq || C.seq.stage === 'cool', 26);
        out.ignoreSeated = { informer: s.ledger.count('informer_go') - inf0, end: T.kinds(/^catch_end$/).slice(-1), state: c.state };
        T.clean();
      }
      T.until = until; T.find = find; s.peipei.dur = 1; }

    // 又丟他：這次真的打 110，報案內容提到丟東西
    { const c = T.call('office');
      const ok = T.toWait('ticket', c); const k0 = T.calls.length, h0 = hits(), n0 = T.said.length;
      C.force = false; s.debugThrow('ticket', c); T.until(() => C.seq?.stage === 'police' && C.seq.t > 2, 6); C.force = null;
      out.again = { ok: !!ok, calls: T.calls.slice(k0), hitsAdded: hits() - h0, end: T.kinds(/^catch_end$/).slice(-1), said: T.saidBy(c, n0, /110/), all: T.said.slice(n0) };
      T.clean(); }
    // 員警就站在旁邊：當面告狀，紀錄也不會寫他打了 110
    { const c = T.call('uncle'); const ok = T.toWait('ticket', c), k0 = T.calls.length; Object.defineProperty(s.police, 'present', { get: () => true, configurable: true });
      C.force = false; s.debugThrow('ticket', c); T.until(() => C.seq?.stage === 'police' && C.seq.t > 2, 6); C.force = null; delete s.police.present;
      out.face = { ok: !!ok, calls: T.calls.slice(k0), end: T.kinds(/^catch_end$/).slice(-1) };
      T.clean(); }

    // 他還在等你給交代，你去丟別人：不等了，馬上喊警衛
    { const c = T.call('uncle'); T.toWait('ticket', c);
      // 要真的丟中別人才算：路上被走過的人擋掉、紙飄歪了就換一位再丟
      const others = s.crowd.list.filter((o) => o.state === 'waiting' && !o.path.length && o.pos.z < -4 && !s.react.isFragileCust(o)), hit = [];
      for (const other of others.slice(0, 4)) {
        C.force = false; P.pos.set(other.pos.x, 0, other.pos.z + 2.5); g.advance(0.05); const p = s.debugThrow('ticket', other); T.until(() => p.hits.length || p.grounded || p.resting || p.dead, 3);
        const at = s.crowd.list.find((o) => p.hits.includes(o.person)); hit.push(`丟 ${other.number} 中 ${at?.number ?? '沒有人'}`); if (at && at !== c) break;
      }
      T.until(() => !C.seq || C.seq.stage === 'cool', 1.5); C.force = null; // 「馬上」：丟中之後 1.5 秒內
      out.others = { found: others.length > 0, hit, end: T.kinds(/^catch_end$/).slice(-1) };
      T.until(() => !C.seq, 6); T.clean(); }

    // 窗口這位罵完還在等你，丟大廳的人照樣接得到；窗口這位看到了，馬上去告狀，兩邊都各自收場
    { for (const e of s.deck.events.filter((e) => !e.kind && !e.protected && e.arch === 'uncle' && e.cat !== '關懷提問與阻詐' && !/眼眶|快哭/.test(e.emo ?? '')).slice(3, 6)) s.crowd.arrive({ ...e }); // 大廳可能只剩長輩和好人，他們不接：請三位會接的進來坐
      T.until(() => false, 14); const c = T.call('uncle'); T.toWait('ticket', c); const first = C.acts[0];
      const o = T.find((x) => x !== c, 2.5, () => { first.idle = 0; });
      out.overlap = { found: !!o };
      if (o) {
        C.force = true; s.debugThrow('ticket', o);
        const held = T.until(() => { T.still(o); return C.seq?.c === o && C.seq.stage === 'hold'; }, 3), both = C.acts.length === 2 && C.acts.includes(first); C.force = null;
        const thrown = T.until(() => C.acts.some((q) => q.c === o && q.stage === 'thrown'), 3);
        T.until(() => !C.acts.includes(first), 8);
        const told = T.kinds(/^catch_end$/).some((x) => /看你還在丟別人/.test(x) && x.includes(first.name));
        out.overlap = { found: true, held, both, thrown, told, done: T.until(() => !C.acts.length, 40) };
      }
      T.clean(); }

    // 來回對打：你按「丟」接住轟回去，他再接再丟
    const rally = (c, kind, { rounds, force = true, press = true }) => { // rounds：你最多轟回去幾次就不按了；force(n)：第 n 次轟回去他接不接
      const at = (n) => (typeof force === 'function' ? force(n) : force), info = { cue: 0, lead: [], speeds: [] };
      C.force = true; s.debugThrow(kind, c); T.until(() => C.seq?.stage === 'hold', 3);
      const q = C.seq, btn = document.querySelector('#tThrow span'); if (!q) return { info };
      const mesh = q.mesh, calls0 = T.calls.length, end0 = s.ledger.count('catch_end');
      let since = 0, last = 0;
      for (let i = 0; i < 2400 && C.acts.includes(q) && q.stage !== 'wait'; i++) {
        C.force = at((q.rally ?? 0)); g.advance(1 / 60, 1 / 60);
        if ((q.rally ?? 0) > last) { last = q.rally; since = 0; info.speeds.push(+q.back.v.length().toFixed(1)); }
        if (btn.textContent === '接！') { info.cue++; since += 1 / 60;
          if (press && (q.rally ?? 0) < rounds) { const n = s.projectiles.list.length; P.onAction('throw'); if (s.projectiles.list.length !== n) info.extra = true; }
        } else if (since) { info.lead.push(+since.toFixed(2)); since = 0; }
      }
      C.force = null;
      return { info, q, rally: q.rally ?? 0, same: q.back?.mesh === mesh, result: q.result, calls: T.calls.length - calls0, ends: s.ledger.count('catch_end') - end0, log: T.kinds(/^catch_back$/).slice(-1)[0], btn: btn.textContent, busy: s.react.mayhem.bodies.busy(c.person) };
    };
    const brief = ({ q, ...x }) => x;
    { const c = T.call('uncle'); const h0 = hits(); out.rallyWin = brief(rally(c, 'stamp', { rounds: 9, force: (n) => n < 3 })); out.rallyWin.hits = hits() - h0; g.advance(3); T.clean(); }
    { const c = T.call('student'); out.rallyMax = brief(rally(c, 'ticket', { rounds: 99 })); g.advance(3); T.clean(); }
    { const c = T.call('uncle'); const h0 = hits(); out.rallyLose = brief(rally(c, 'stamp', { rounds: 2 })); out.rallyLose.hits = hits() - h0; T.clean(); }
    { const c = T.call('uncle'); out.rallyNone = brief(rally(c, 'stamp', { rounds: 0, press: false })); T.clean(); }
    // 退到櫃檯後面三公尺外：提示一樣亮這麼久
    { const c = T.call('uncle'); P.pos.set(0, 0, 2.2); g.advance(0.1); out.rallyFar = brief(rally(c, 'stamp', { rounds: 0, press: false })); P.pos.set(0, 0, 1.05); T.clean(); }

    // 弱勢、阿嬤：硬要他接也不接（放最後：丟他們會把警察引來）
    { let n = 0; const before = C.stats.caught;
      for (const [arch, opts] of [['grandma', {}], ['uncle', { fragile: true }], ['auntie', { fragile: true }]]) {
        const c = T.call(arch, opts); if (!c) continue;
        C.force = true;
        for (let i = 0; i < 3; i++) { c.person.setAction('idle'); s.debugThrow('ticket', c); g.advance(1.2); n++; }
        T.clean();
      }
      out.fragile = { throws: n, caught: C.stats.caught - before }; }
    out.stats = C.stats;
    return out;
  });
  console.log('一般模式', JSON.stringify(r, null, 1));
  check('接住的東西停在他手上', r.same.held && r.same.inHand, `同一個模型 ${r.same.held}、在手邊 12 公分內 ${r.same.inHand}`);
  check('丟回來的是同一個東西', r.same.flew, '');
  check('站著不動會被打中、鏡頭晃', r.same.result === 'hit' && r.same.shook && /正中/.test(r.same.back[0] ?? ''), r.same.back[0] ?? `結果 ${r.same.result}`);
  check('被接住不算丟中', r.same.hitsAdded === 0 && !r.same.struck, `丟中紀錄多 ${r.same.hitsAdded} 筆、算對人動手 ${r.same.struck}`);
  check('罵你兩句：第二句叫主管、說要報警', r.scold.length === 2 && /主管|經理/.test(r.scold[1]) && /報警|沒完/.test(r.scold[1]), r.scold.join('／'));
  check('掉下來的可以再撿起來，還是那一個', r.repick.loose && r.hover && r.repick.held === 'stamp' && r.repick.same, `準星對得到 ${r.hover}、手上 ${r.repick.held}`);
  check('按鈴：襄理鞠躬、客人告狀、襄理念你、記一筆客訴', r.bell.here && r.bell.complaints === 1 && r.bell.tell && r.bell.boss.length === 2 && /襄理/.test(r.bell.end[0] ?? ''), `客訴 +${r.bell.complaints}；${r.bell.end[0] ?? ''}`);
  check('走開躲得掉', r.dodge.result === 'miss' && /閃掉/.test(r.dodge.back[0] ?? ''), r.dodge.back[0] ?? `結果 ${r.dodge.result}`);
  check('繼續做事：碎念幾句氣消，沒有報警', /氣消/.test(r.cool.end[0] ?? '') && r.cool.calls === 0 && r.cool.said.length >= 1, `${r.cool.end[0] ?? ''}／${r.cool.said[0] ?? ''}`);
  check('反應表的 throwBack 丟回原本那個東西', r.verb.flew && r.verb.same && r.verb.kind === 'ticket', JSON.stringify(r.verb));
  check('窗口晾 20 秒：喊警衛', /等不到人理他.*警衛/.test(r.ignoreWindow.end[0] ?? '') && r.ignoreWindow.said.length === 1, `${r.ignoreWindow.end[0] ?? ''}　他說了 ${r.ignoreWindow.said.length} 句`);
  check('坐著的人站起來接、丟回同一個東西', r.seated.found && r.seated.held && r.seated.thrown && r.seated.stood && r.seated.same, JSON.stringify(r.seated));
  check('坐著等的晾 20 秒：自己走去告狀', r.ignoreSeated?.informer === 1 && /自己走去找/.test(r.ignoreSeated.end[0] ?? ''), r.ignoreSeated?.end?.[0] ?? '');
  check('又丟他：真的打 110，報案提到丟東西', r.again.ok && r.again.calls.length === 1 && /^report:.*丟/.test(r.again.calls[0]) && r.again.hitsAdded === 1 && r.again.said.length === 1 && /110/.test(r.again.end[0] ?? ''), `${r.again.calls[0] ?? '沒報案'}`);
  check('員警就在旁邊又丟他：當面告狀，紀錄不會寫打 110', r.face.ok && r.face.calls.some((x) => /當面/.test(x)) && /當場跟旁邊的員警告狀/.test(r.face.end[0] ?? ''), JSON.stringify(r.face));
  check('他在等你交代、你去丟別人：馬上喊警衛', r.others.found && /看你還在丟別人/.test(r.others.end[0] ?? ''), `${r.others.end[0] ?? ''}　${r.others.hit}`);
  check('一個人還在等交代，別人照樣能接，兩邊各自收場', r.overlap.held && r.overlap.both && r.overlap.thrown && r.overlap.told && r.overlap.done, JSON.stringify(r.overlap));
  check('對打：他沒接到就被打飛，日報一句話', r.rallyWin.rally === 3 && r.rallyWin.same && r.rallyWin.busy && r.rallyWin.hits === 1 && /互丟印章 3 回合，.*不敵倒地/.test(r.rallyWin.log), r.rallyWin.log);
  check('對打：最多六回合，一次比一次快', r.rallyMax.rally === 6 && /6 回合，.*不敵倒地/.test(r.rallyMax.log) && r.rallyMax.info.speeds.every((v, i, a) => !i || v > a[i - 1]), `${r.rallyMax.log}；速度 ${r.rallyMax.info.speeds.join('、')}`);
  check('對打：你沒接到就照原本的打到你', r.rallyLose.rally === 2 && r.rallyLose.result === 'hit' && r.rallyLose.hits === 0 && /2 回合，最後正中你額頭/.test(r.rallyLose.log), r.rallyLose.log);
  check('對打中不報警、不告狀，按「丟」不會多丟東西', [r.rallyWin, r.rallyMax, r.rallyLose].every((x) => x.calls === 0 && x.ends === 0 && !x.info.extra), '');
  check('不按就照原本的流程', r.rallyNone.rally === 0 && r.rallyNone.result === 'hit' && /丟回來正中你額頭/.test(r.rallyNone.log), r.rallyNone.log);
  check('紅鍵變「接！」約 0.45 秒，過了會變回來', [r.rallyNone, r.rallyFar].every((x) => x.info.lead.length === 1 && x.info.lead[0] >= 0.35 && x.info.lead[0] <= 0.5 && x.btn === '丟'), `窗口 ${r.rallyNone.info.lead}、三公尺外 ${r.rallyFar.info.lead} 秒`);
  check('弱勢、阿嬤不接', r.fragile.throws >= 6 && r.fragile.caught === 0, `硬要他接丟 ${r.fragile.throws} 次，接住 ${r.fragile.caught} 次`);
  await page.context().close();
}

// ---------- 2. 襄理請假模式 ----------
async function chillShift(n) {
  const page = await open(true, n);
  const r = await page.evaluate(() => {
    const g = window.__game, T = window.__t, s = T.s, C = T.C, P = g.player, out = {};
    // 按鈴：珮珮姐代答，他改口說要報警；襄理沒出場
    { const c = T.call('uncle');
      const ok = T.toWait('ticket', c); const k0 = T.calls.length, n0 = T.said.length;
      T.until(() => !/叫號/.test(s.director.cur?.name ?? '') && !s.director.q.some((o) => /叫號/.test(o.name ?? '')), 8); // 測試一叫就到，叫號廣播還沒唸完：等它唸完再按鈴
      s.hover = { id: 'boss_bell' }; P.onAction('use');
      T.until(() => C.seq?.stage === 'wait' && C.seq.belled, 10);
      out.bell = { ok: !!ok, peipei: T.subs.filter((x) => x.startsWith('珮珮姐')), threat: T.said.slice(n0).filter((x) => /報警/.test(x)), calls: T.calls.length - k0, bossIn: !!s.boss.group.parent, bossSaid: T.said.filter((x) => x.startsWith('林襄理')).length, talk: T.kinds(/^catch_talk$/) };
      // 再丟他：真的報警
      C.force = false; s.debugThrow('ticket', c); T.until(() => C.seq?.stage === 'police' && C.seq.t > 2, 6); C.force = null;
      out.again = { calls: T.calls.slice(k0) };
      T.clean(); }

    return out;
  });
  // 照平常那樣亂丟六分鐘：每 3 秒丟一次，一半丟窗口那位、一半丟大廳等的人；七成號碼牌、其餘印章和 DM。
  // 分批跑，每批之間回到瀏覽器一下：離開的客人是靠真實時間的計時器起步的，一口氣快轉他們會卡在窗口前面擋住。
  await page.evaluate(() => {
    const T = window.__t, s = T.s, C = T.C, decide = C.decide.bind(C);
    const R = T.rate = { seq: [], why: {}, throws: 0 };
    C.decide = (p, t, tt) => {
      const c = t.customer, el = t.kind === 'customer' && C.eligible(p, c), since = C.since, was = C.lastCaught;
      if (t.kind === 'customer') { // 不合格是為什麼（只是印出來看，不影響判定）
        const k = (C.whyNot(p, c) ?? '合格') + (c === s.svc?.customer ? '（窗口）' : '');
        R.why[k] = (R.why[k] ?? 0) + 1;
      }
      const yes = decide(p, t, tt); if (t.kind === 'customer') R.seq.push({ el, yes, since, was }); return yes;
    };
  });
  for (let b = 0; b < 40; b++) { // 大廳的人被嚇跑、沒人可丟的那幾班，六分鐘丟不到 60 次：多玩一點補到夠（最多十分鐘）
    if (b >= 24 && await page.evaluate(() => window.__t.rate.seq.length >= 60)) break;
    await page.evaluate(() => {
      const g = window.__game, T = window.__t, s = T.s, P = g.player, R = T.rate;
      for (let i = 0; i < 5 && s.phase === 'shift'; i++) {
        if (!s.svc && s.crowd.list.some((c) => c.state === 'waiting')) s.debugCall();
        const L = s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length);
        const win = s.svc?.arrived && s.svc.customer.state === 'at_window' ? s.svc.customer : null;
        const c = win && Math.random() < 0.5 ? win : L[Math.floor(Math.random() * L.length)] ?? win;
        if (c) {
          if (c === win) P.pos.set(0, 0, 1.05); else P.pos.set(Math.max(-6, Math.min(6, c.pos.x + 1.2)), 0, Math.min(-1.4, c.pos.z + 2.6));
          g.advance(0.05);
          const k = Math.random(); s.debugThrow(k < 0.7 ? 'ticket' : k < 0.85 ? 'stamp' : 'dm', c); R.throws++;
        }
        g.advance(2.95);
      }
    });
    await new Promise((res) => setTimeout(res, 30));
  }
  Object.assign(r, await page.evaluate(() => {
    const T = window.__t, s = T.s, C = T.C, { seq, why, throws } = T.rate, out = {};
    const asked = seq.length, yes = seq.filter((x) => x.yes).length;
    out.rate = { throws, asked, eligible: seq.filter((x) => x.el).length, caught: yes, rate: asked ? +(yes / asked).toFixed(3) : 0,
      twice: seq.filter((x) => x.yes && x.was).length, // 連續接兩次
      pityMiss: seq.filter((x) => x.el && !x.was && x.since >= 7 && !x.yes).length, // 該保底卻沒接
      pityHit: seq.filter((x) => x.since >= 7 && x.yes).length,
      backHit: C.stats.backHit, backMiss: C.stats.backMiss, why };
    out.end = { station: !!s.bail || s.ledger.count('police_arrest') > 0, room: s.ledger.count('police_room'), chasing: !!(s.police.chase?.on || s.police.holding), phase: s.phase, level: s.police.level, min: Math.round(s.minutes), ends: T.kinds(/^catch_end$/).length };
    return out;
  }));
  await page.context().close();
  return r;
}

// 接不接是抽籤：只丟 120 次的話，同樣的遊戲量出來會在 0.10～0.24 之間跳（標準差約 0.034），所以開十班（一次五班）合起來算。好人不接、要扣掉，實際算進去的約 620 次，標準差約 0.014；只開五班的話是 0.02，真的比例是 0.14 時，光靠運氣就有 16% 會低於 0.12，十班降到 8%
const [shifts] = await Promise.all([process.env.ONLY === 'normal' ? [] : Promise.all([0, 1, 2, 3, 4].map(async (i) => [await chillShift(i), await chillShift(i + 5)])).then((l) => l.flat()), process.env.ONLY !== 'chill' && normal()]);
if (shifts.length) {
  const all = (f) => shifts.every(f), sum = (k) => shifts.reduce((a, r) => a + r.rate[k], 0), r = shifts[0], asked = sum('asked'), caught = sum('caught'), good = shifts.reduce((a, r) => a + (r.rate.why['好人'] ?? 0) + (r.rate.why['好人（窗口）'] ?? 0), 0), rate = +(caught / (asked - good)).toFixed(3); // 日常的好人照設計不接，分開算
  console.log('襄理請假', JSON.stringify(shifts, null, 1));
  check('請假：按鈴由珮珮姐代答、他改口說要報警', all((r) => r.bell.ok && r.bell.peipei.length === 1 && r.bell.threat.length === 1 && r.bell.calls === 0 && r.bell.talk.length === 1), `${r.bell.peipei[0] ?? ''}／${r.bell.threat[0] ?? ''}`);
  check('請假：襄理沒有出場', all((r) => !r.bell.bossIn && r.bell.bossSaid === 0), '');
  check('請假：再丟他才真的報警', all((r) => r.again.calls.length === 1 && /丟/.test(r.again.calls[0])), r.again.calls[0] ?? '沒報案');
  check(`接住的比例在 ${RATE[0]}～${RATE[1]}`, all((r) => r.rate.asked >= 60) && rate >= RATE[0] && rate <= RATE[1], `十班共丟 ${sum('throws')} 次、飛到客人身上 ${asked} 次，扣掉好人 ${good} 次、接住 ${caught} 次＝${rate}（連好人一起算 ${(caught / asked).toFixed(3)}；各班 ${shifts.map((r) => r.rate.rate).join('、')}）`);
  check('不連續接兩次', sum('twice') === 0, `${sum('twice')} 次`);
  check('連七次沒人接，下一個合格的一定接', sum('pityMiss') === 0, `保底接住 ${sum('pityHit')} 次、漏掉 ${sum('pityMiss')} 次`);
  // 一直丟中人，員警會來追；請假時被抓到只是去會議室坐一下，級數回到 1。所以第 3 級只會在正在追、坐在會議室的那一刻看到
  check('請假：亂丟六分鐘還在上班，沒有被帶回派出所', all((r) => r.end.phase === 'shift' && !r.end.station && (r.end.level <= 2 || r.end.chasing)), shifts.map((r) => `${r.end.phase}、員警第 ${r.end.level} 級${r.end.chasing ? '（正在追）' : ''}、會議室 ${r.end.room} 次${r.end.station ? '、去了派出所' : ''}`).join('；'));
}

await browser.close();
check('沒有 JS 錯誤', errors.length === 0, errors.slice(0, 3).join('｜'));
let failed = 0;
for (const [name, ok, detail] of checks) { if (!ok) failed++; console.log(`${ok ? '✓' : '✗'} ${name}${detail ? `　${detail}` : ''}`); }
console.log(failed ? `\n${failed} 項沒過` : `\n${checks.length} 項全過`);
process.exit(failed ? 1 : 0);
