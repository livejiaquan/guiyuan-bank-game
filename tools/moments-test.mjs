// 冷場、廣播、一次一件事、辦公椅、開槍後的警察（src/game/moments.js）的檢查。遊戲時間自己推；四頁同時跑，約一分鐘。
// node tools/moments-test.mjs [url]　ONLY=lines,cold,hits,tour,mic,stage,law,show,guide
import { readFileSync } from 'node:fs';
import { SAY, MIC } from '../src/game/moment-lines.js';
import { textKey } from '../src/audio/voice-id.js';
import { check, done, launch } from './notice-lib.mjs';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', only = (process.env.ONLY ?? 'lines,cold,hits,tour,mic,stage,law,show,guide').split(',');

if (only.includes('lines')) {
  const man = JSON.parse(readFileSync(new URL('../public/voices/manifest.json', import.meta.url))), has = (v, t) => !!(t[0] === '@' ? man[t.slice(1)] ?? man[`${t.slice(1)}_${v}`] : man[textKey(v, t)]);
  const who = (k) => (/^(hit)/.test(k) ? ['m_mad', 'f_mad'] : /^(ride|enough|pelt|tour|shotRide|backPeipei)/.test(k) ? ['coworker'] : /^(rep|boss)/.test(k) ? ['boss'] : ['m', 'f']), none = [], thin = [];
  for (const [k, L] of Object.entries(SAY)) { const V = who(k); for (const t of L) if (!V.some((v) => has(v, t))) none.push(`${k}：${t}`); for (const v of V) if (!L.some((t) => has(v, t))) thin.push(`${k}/${v}`); }
  for (const m of MIC) if (m.text && !has('announcer', m.text)) none.push(`廣播：${m.text}`);
  check('台詞表每一句都有錄音', !none.length, none); check('每種聲音每一組至少有一句', !thin.length, thin);
}
const { open, close } = await launch(url);
const G = {
  // 換 6 種客人各丟 4 下：第 2 下起，他自己 2 秒內要出聲（曾經要等叫號廣播唸完，或整下都沒聲音）
  async hits() {
    const page = await open(), rows = await page.evaluate(async () => { const out = [];
      for (const arch of ['uncle', 'auntie', 'office', 'rich', 'student', 'delivery']) {
        const s = await T.fresh(), c = s.debugArch(arch); if (!c) continue; await T.go(1.5); const row = [], play = s.voice.play; let t = 0, at = null; s.voice.play = (o) => { if (o.person === c.person) at ??= t; return play.call(s.voice, o); };
        for (let i = 1; i <= 4 && s.crowd.list.includes(c); i++) { t = 0; at = null; s.debugHit('stamp', c); await T.go(3.2, () => { t += 0.1; }); row.push(at === null ? null : +at.toFixed(1)); }
        s.voice.play = play; out.push([arch, ...row]);
      } return out; });
    const L = rows.flatMap((r) => r.slice(2)); check('換 6 種客人各丟 4 下：第 2 下起他自己 2 秒內出聲', L.length >= 12 && L.every((x) => x !== null && x <= 2), rows);
    check('連續丟：沒有錯誤', !page.errs.length, page.errs); await page.close();
  },
  async cold() {
    const page = await open(), run = (f) => page.evaluate(f); let r;
    r = await run(async () => {
      const s = await T.fresh(); for (let i = 0; i < 50 && s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length).length < 5; i++) await T.go(1);
      const c = s.debugArch('uncle'), M = T.N.more, rows = []; await T.go(1);
      for (let i = 1; i <= 5; i++) { T.said.length = 0; const f = M.force(c); s.debugHit('stamp', c); let moved = 0, look = 0, max = 0; await T.go(3.2, () => { const L = s.crowd.list.filter((x) => x !== c && x.state === 'waiting'); moved = Math.max(moved, L.filter((x) => x.path.length).length); max = Math.max(max, L.filter((x) => /peek|film|hands_up|cower|whisper|hit_react/.test(x.person.action)).length); }); rows.push({ n: c.hits, f: +f.toFixed(2), look: max, moved, said: T.said.length }); if (!s.crowd.list.includes(c)) break; }
      return rows;
    });
    check('連續丟同一個人：力道一次比一次大、第二下起每次都有人出聲', r.length >= 4 && r.every((x, i) => !i || x.f > r[i - 1].f) && r.slice(1).every((x) => x.said > 0) && r[3].look > 1, r);
    r = await run(async () => { const s = await T.fresh(); for (let i = 0; i < 50 && s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length).length < 4; i++) await T.go(1); const f = s.debugArch('office'); await T.go(1); const c = s.crowd.list.find((x) => x.state === 'waiting' && !x.path.length && x.pos.z < -2 && !s.react.isFragileCust(x)); T.said.length = 0; const acts = new Set(); s.debugHit('ticket', c); await T.go(4, () => acts.add(f.person.action)); return { acts: [...acts], stray: T.N.more.stats.stray, said: T.said.map((x) => x.join('：')), back: f.person.action }; });
    check('丟歪砸到後面的人：窗口這位蹲一下、回頭看、講一句', r.stray === 1 && r.acts.includes('cower') && r.acts.includes('peek') && r.said.length >= 1, r);
    r = await run(async () => { const s = await T.fresh(), out = []; const M = T.N.more; for (const set of ['idle', 'perf', 'throw', 'shot', 'armed', 'again', 'again2']) { T.said.length = 0; if (set === 'throw') { s.ledger.log('throw_hit', 'x', { who: 'x' }); s.ledger.log('throw_hit', 'y', { who: 'y' }); } if (set === 'shot') M.shotT = M.t; if (set === 'armed') T.hold('pistol'); if (set === 'again') { T.hold(null); M.shotT = -99; } await T.go(0.3); M.report(); await T.go(4.5); out.push([set, M.stats.report, T.said.map((x) => x[1]).join('｜'), !!s.director.heard.size]); } return out; });
    check('跟襄理報告：每次都有回話，看狀況', r.every((x) => x[2] && !/^…+$/.test(x[2])) && r[3][1] === 'repShot' && r[4][1] === 'repArmed' && r[2][1] === 'repThrow', r);
    r = await run(async () => { const s = await T.fresh(); s.debugArch('office'); await T.go(1); s.svc.fake = 'pending'; T.said.length = 0; const acts = new Set(); T.N.more.fake(s.svc); await T.go(7, () => acts.add(s.svc?.customer.person.action)); return { acts: [...acts], said: T.said.map((x) => x.join('：')) }; });
    check('抓到偽鈔：客人有反應', r.said.length >= 1 && r.acts.length >= 3, r);
    r = await run(async () => { const s = await T.fresh(); for (let i = 0; i < 50 && s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length).length < 4; i++) await T.go(1); T.said.length = 0; T.N.more.back(); await T.go(7); return { n: T.N.more.stats.back, said: T.said.map((x) => x.join('：')) }; });
    check('保釋回來：大廳的人看你、有人講話', r.n >= 3 && r.said.length >= 1, r);
    r = await run(async () => {
      const s = await T.fresh(), k = s.absurd.rocket, M = T.N.more; await T.go(1); k.riding = true; T.said.length = 0; const run = async (x, z, vx) => { k.pos.set(x, 0, z); await T.go(1.2, () => { k.vel.set(vx, 0, 0); s.player.pos.set(k.pos.x, 0, k.pos.z); }); };
      await run(-1.5, 2.3, 2.2); const a = { ...M.stats }; await run(-4, 2.3, 2); const b = { ...M.stats }; M.lookCd = {}; k.pos.set(-2, 0, 2.4); M.shot(); await T.go(2); return { a, b, c: { ...M.stats }, said: T.said.map((x) => x.join('：')) };
    });
    check('滑椅子、滑椅子開槍：珮珮姐和襄理有人看、有人講', r.a.coworker && r.b.bossRide && r.c.ooh && r.said.length >= 3, r);
    check('冷場：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  // 自己一頁：上一班珮珮姐講過看你滑椅子的那兩句，這一班就不帶你參觀（遊戲故意的），跟 cold 放同一頁會被前一項影響
  async tour() {
    const page = await open(), run = (f) => page.evaluate(f); let r;
    r = await run(async () => {
      const s = await T.fresh(), k = s.absurd.rocket, M = T.N.more; s.player.pos.set(0, 0, 1.05); const from = k.pos.clone(); let min = 9, sat = 0, t0 = 0; s.react.rage.off = true; await T.go(110, (t) => { s.nextArrival = 9; if (s.pace) s.pace.item = null; if (!M.tour && !M.stats.tour && /serve|calling/.test(s.peipei.state)) s.peipei.debug('idle'); /* 「沒事的時候」：她現在會自己叫客人來辦，手上有人就不會去滑椅子 */ if (M.stats.tour && !t0) t0 = t; min = Math.min(min, k.pos.distanceTo(s.player.pos)); if (s.coworker.sitHeight > 0.4) sat++; });
      return { tour: M.stats.tour, t0: +t0.toFixed(0), min: +min.toFixed(1), moved: +k.pos.distanceTo(from).toFixed(1), at: k.pos.toArray().map((x) => +x.toFixed(1)), sat: +(sat / 10).toFixed(1), state: s.peipei.state, x: +s.coworker.group.position.x.toFixed(1), left: !!M.tour };
    });
    check('沒事的時候珮珮姐自己滑一下辦公椅，停在你旁邊，然後回座位', r.tour === 1 && r.min < 2.4 && !r.left && r.x < -2, r);
    await page.close();
  },
  async mic() {
    const page = await open(), run = (f) => page.evaluate(f); let r;
    r = await run(async () => {
      const s = await T.fresh(), out = [], gray = window.__gray = []; for (let i = 0; i < 10; i++) {
        if (i === 3) s.debugArch('office'); if (i === 6) s.debugArch('grandma'); if (i === 7) s.debugArch('uncle');
        // 對手戲演到一半、客人在等你選哪一句（他要發作了、剛到窗口）：那排鍵是灰的，按了本來就不算。跟玩家一樣等鍵亮了再按，次數不變
        const wait = () => s.director.hold || s.sceneplay || s.react.greet?.on || s.react.rage?.talk?.on, asking = () => s.react.greet?.on || s.react.rage?.talk?.on;
        for (let k = 0; k < 6; k++) { for (let q = 0; q < 120 && wait(); q++) { await T.go(1); if (asking()) gray.push(+getComputedStyle(document.querySelector('.deck-keys')).opacity); } s.micCd = 0; s.voice.say({ name: '林襄理', person: s.boss, text: '大家記得，服務熱忱！微笑！', key: 'boss_patrol_0', tier: 'A', flow: true }); await T.go(1); if (!wait()) break; }
        const why = `cd ${s.micCd.toFixed(1)} hold ${!!s.director.hold} 對手戲 ${!!s.sceneplay} 等你開口 ${!!asking()} 階段 ${s.phase}`; T.said.length = 0; let at = null; 
        const c = s.svc?.arrived ? (s.react.isFragileCust(s.svc.customer) ? 'soft' : 'cust') : 'none'; window.__game.player.onAction('quick:mic');
        await T.go(1.2, (t) => { if (at === null && s.director.cur?.name === '3 號櫃檯廣播') at = t; }); out.push([c, T.N.more.mics.at(-1), at, s.director.cur?.text?.slice(0, 16), ...(at === null ? [why] : [])]); await T.go(8);
      } return out;
    });
    const ids = r.map((x) => x[1]);
    check('廣播：按下去 1 秒內一定開始播，別人在講也插隊', r.every((x) => x[2] !== null && x[2] <= 1), r);
    check('廣播：同一句隔三次以上才會再用；長輩在窗口就請警衛倒水', ids.every((x, i) => x === 'water' || (x !== ids[i - 1] && x !== ids[i - 2])) && r.filter((x) => x[0] === 'soft').every((x) => x[1] === 'water'), ids);
    const gray = await run(() => window.__gray); check(`廣播：客人在等你選哪一句的時候，那排鍵是灰的（看了 ${gray.length} 次）`, gray.every((o) => o < 0.6), gray);
    check('廣播：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  // 手機：剛換步驟、鏡頭正要帶你去看下一步，這時候珮珮姐插話把鏡頭帶走。看完她要再帶回來，不然要點的東西留在畫面外
  async guide() {
    const page = await open('&rage=off', { width: 390, height: 844 }), rows = await page.evaluate(async () => {
      const s = await T.fresh(), P = s.player, out = []; delete P.guide; const go = (n) => T.go(n, () => { s.minutes = 14 * 60 + 5; s.nextArrival = 99; const H = s.react.daily?.help; if (H) for (const k of ['queue', 'shoo', 'step', 'treat', 'boss', 'tip', 'rescue']) H.n[k] = 9; }); // 不讓她自己再來插話
      for (const step of ['phone', 'computer', 'count', 'stamp']) for (const at of [0.1, 0.3, 0.5]) {
        s.debugArch('office') ?? s.debugCall({ safe: true }); const v = s.svc; v.steps = ['id', step, 'give']; v.stepIndex = 0; v.flaw = null; v.flawState = 'none'; s.s.served = 0; await go(4);
        v.stepIndex = 1; await go(at); const cut = T.N.more.show(s.coworker, 2); await go(9); const m = s.markScreen; out.push([step, at, cut, !!m?.onScreen, m && [Math.round(m.x), Math.round(m.y)]]); s.react.k.endService({}); await go(1);
      } return out; });
    check('換步驟時珮珮姐插話：看完她，要點的東西回到畫面上', rows.length === 12 && rows.every((r) => r[3]) && rows.filter((r) => r[2]).length >= 8, rows); check('插話：沒有錯誤', !page.errs.length, page.errs); await page.close();
  },
  async show() {
    const page = await open(), run = (f) => page.evaluate(f); let r;
    r = await run(async () => {
      const s = await T.fresh(), P = s.player, M = T.N.more, out = {}; P.pos.set(0, 0, 1.05); P.yaw = 0; P.pitch = -0.1; await T.go(0.5);
      const off = (v) => { const a = Math.atan2(-(v.x - P.pos.x), -(v.z - P.pos.z)) - P.yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
      const watch = async (pos, start) => { P.guideT = 0; P.yaw = 0; const y0 = P.yaw; let see = 0; start(); await T.go(7, () => { if (off(pos()) < 0.3) see += 0.1; }); return [+see.toFixed(1), +Math.abs(P.yaw - y0).toFixed(2), !!M.eye]; };
      const find = s.absurd.find; s.absurd.find = (n) => (n === 'clock' ? { state: 'pull' } : null); s.boss.group.position.set(-3, 0, 4); out.clock = await watch(() => s.boss.group.position, () => {}); s.absurd.find = find; s.boss.group.position.copy(s.branch.anchors.bossOffice);
      const c = s.crowd.list.find((x) => x.state === 'waiting' && !x.path.length); P.yaw = 1.5; out.gate = await (async () => { let see = 0; c.flattened = true; await T.go(5, () => { if (off(c.pos) < 0.3) see += 0.1; }); return [+see.toFixed(1), +Math.abs(P.yaw - 1.5).toFixed(2), !!M.eye]; })(); c.flattened = false;
      P.yaw = 0; M.show(s.coworker, 2); await T.go(0.4); P.yaw += 0.2; const mine = P.yaw; await T.go(0.6); out.mine = [!!M.eye, +(P.yaw - mine).toFixed(3)]; return out;
    });
    check('襄理撥鐘、鐵捲門壓到人：鏡頭帶過去約 2 秒再轉回來', r.clock[0] >= 1.8 && r.clock[1] < 0.05 && !r.clock[2] && r.gate[0] >= 1.5 && r.gate[1] < 0.05 && !r.gate[2], r);
    check('玩家自己轉視角：馬上放手', !r.mine[0] && Math.abs(r.mine[1]) < 0.01, r.mine);
    r = await run(async () => { // 真的走一遍：開一槍、收起來、你在看電腦，員警進門問，阿龍說「剛剛是氣球」
      const s = await T.fresh(), P = s.player, M = T.N.more; T.at(0, 1.05); T.hold('pistol'); T.W.after.shot('pistol', P.pos.clone()); T.hold(null); await T.go(1); P.yaw = -1.2; P.pitch = -0.3; T.said.length = 0;
      const off = () => { const g = s.guard.group.position, a = Math.atan2(-(g.x - P.pos.x), -(g.z - P.pos.z)) - P.yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
      let t0 = 0, first = 0, see = 0, early = 0, before = off(); await T.go(75, (t) => { if (!t0 && T.said.some((x) => /氣球/.test(x[1] ?? ''))) t0 = t; if (off() < 0.3) { if (!t0 && !M.eye) early++; first ||= t; see += 0.1; } });
      return { before: +before.toFixed(2), said: +t0.toFixed(1), first: +first.toFixed(1), see: +see.toFixed(1), yaw: +P.yaw.toFixed(2), pitch: +P.pitch.toFixed(2), early, eye: !!M.eye, talk: T.said.slice(-6).map((x) => x.join('：').slice(0, 40)), q: s.director.q.map((o) => o.text?.slice(0, 20)) };
    });
    check('阿龍跟員警說「剛剛是氣球」：鏡頭帶過去看他約 2 秒，再轉回你原本看的地方', r.before > 0.5 && r.said > 0 && Math.abs(r.first - r.said) < 1.5 && r.see >= 1.8 && r.see <= 4 && !r.early && Math.abs(Math.atan2(Math.sin(r.yaw + 1.2), Math.cos(r.yaw + 1.2))) < 0.05 /* 阿龍繞到你背後時會轉滿一圈才回來，方向一樣就算 */ && Math.abs(r.pitch + 0.3) < 0.05 && !r.eye, r);
    check('帶鏡頭：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async stage() {
    const page = await open(), run = (f) => page.evaluate(f); let r;
    r = await run(async () => {
      let s, R, M; for (let i = 0; i < 12; i++) { s = await T.fresh(); R = s.react.rage; M = T.N.more; if (s.crowd.list.some((c) => c.state === 'waiting' && R.can(c))) break; } // 四班裡有一班開場沒有會發作的人：換一班
      const a = s.crowd.list.find((c) => c.state === 'waiting' && R.can(c)), c = s.debugArch(null, { cat: '關懷提問與阻詐', fragile: true }); R.only = 'bomb'; R.add(a, 2); a.rage.lvl = 3; a.rage.cap = 'war'; a.rage.next = 0; let war = 0;
      const st = M.stage; await T.go(12, () => { s.svc && (s.svc.patience = 1); if (a.rage?.mode === 'war') war = 1; }); const still = s.svc?.customer === c; s.react.k.endService({}); s.svc = null; let t1 = 0; await T.go(20, (t) => { if (!t1 && a.rage?.mode === 'war') t1 = t; }); return { cat: c?.event?.cat, st, still, war, t1: +t1.toFixed(1), mode: a.rage?.mode ?? a.rageEnd };
    });
    check('窗口在擋詐騙：奧客先在外面瞪，辦完才翻櫃檯', r.st && !r.war && r.t1 > 0, r);
    r = await run(async () => { const s = await T.fresh(); const c = s.debugArch('uncle'); await T.go(1); const a = T.N.hush; T.W.after.hit({ kind: 'customer', customer: c, person: c.person }, { weapon: 'whip', zone: 'body', power: 0.7, dir: new c.pos.constructor(0, 0, -1), at: c.pos.clone() }); const b = T.N.hush; await T.go(3); return { a, b, c: T.N.hush }; });
    check('武器打中之後安靜 2.5 秒', !r.a && r.b && !r.c, r);
    check('一次一件事：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async law() {
    const page = await open(), run = (f) => page.evaluate(f); let r;
    const shoot = async (busy) => run(`(async () => {
      const s = await T.fresh(), A = T.W.after, pol = s.police; for (let i = 0; i < 40 && s.crowd.waiting.length < 5; i++) await T.go(1);
      const n0 = s.crowd.waiting.length; if (${busy}) { pol.job = { type: 'patrol', cleanup() {} }; pol.present = false; }
      const snd = []; const pl = s.audio.play.bind(s.audio); s.audio.play = (n, o) => { if (/siren/.test(n)) snd.push(n + (o?.volume ?? 1)); return pl(n, o); };
      T.hold('pistol'); A.shot('pistol', s.player.pos.clone()); T.hold(null); let goal = 0, tCome = 0, tIn = 0; const acts = new Set();
      await T.go(75, (t) => { if (t < 3) for (const c of s.crowd.waiting) acts.add(c.person.action); if (A.goal()?.goal.includes('快到了')) goal += 0.1; if (!tCome && A.cops.state === 'coming') tCome = t; if (!tIn && (pol.present || pol.chasing)) tIn = t; });
      return { n0, n1: s.crowd.waiting.length, acts: [...acts], snd, goal: +goal.toFixed(1), tCome: +tCome.toFixed(0), tIn: +tIn.toFixed(0), state: A.cops.state }; })()`);
    r = await shoot(false); check('開一槍、收起來：50 秒內員警真的到，提示最多掛 13 秒，警笛分次', r.tIn > 0 && r.tIn <= 52 && r.goal <= 13 && r.snd.length >= 3, r);
    r = await shoot(true); check('員警正在巡簽時開槍：照樣來處理', r.tIn > 0 && r.tIn <= 52 && r.goal <= 13, r);
    r = await run(async () => { // 員警被別的工作卡住（一直沒結束）、或客人正在跟你講心事：橫幅不能掛著空等，人最後一定要到、走了橫幅就收
      const out = {}; for (const kind of ['stuck', 'talk']) {
        const s = await T.fresh(), A = T.W.after, pol = s.police; T.hold('pistol'); A.shot('pistol', s.player.pos.clone()); T.hold(null); await T.go(kind === 'talk' ? 12 : 1);
        if (kind === 'stuck') pol.job = { type: 'other', cleanup() {} };
        else { s.nextArrival = 99; s.playScene('nurse_sleep', { place: true }); for (let i = 0; i < 400 && !s.sceneplay; i++) await new Promise((r) => setTimeout(r, 10)); } // 護理師那段：先不選，拖過警察本來要到的時間
        const played = !!s.sceneplay; let goal = 0, tIn = 0, during = 0, after = 0, gone = 0, over = 0, open = 0; await T.go(170, (t) => {
          const P = s.sceneplay, on = !!P && !P.over; if (on && pol.present) during++; if (played && !on && !over) over = t;
          if (on && P.choices?.open && t > 45 && (open += 0.1) > 1.5) { open = 0; P.pick(0); }
          const g = A.goal()?.goal ?? ''; if (/快到了/.test(g)) goal += 0.1; if (!tIn && (pol.present || pol.chasing)) tIn = t; if (tIn && pol.job?.leaving) { gone = 1; if (/員警/.test(g)) after++; } return gone && !pol.present; });
        out[kind] = { played, over: +over.toFixed(0), goal: +goal.toFixed(1), tIn: +tIn.toFixed(0), during, gone, after }; }
      return out; });
    check('員警被別的事卡住：最多再等 40 秒就直接進來；人走了橫幅馬上收', r.stuck.tIn > 0 && r.stuck.tIn <= 95 && r.stuck.goal <= 13 && r.stuck.gone && !r.stuck.after, r.stuck);
    // 開槍後約 43 秒員警會到，這裡從開槍後 12 秒開始算，也就是第 31 秒；戲要拖過這個時間才算有測到
    check('客人在跟你講心事：警察在外面等，講完 15 秒內進來', r.talk.played && r.talk.over > 36 && r.talk.tIn > r.talk.over && r.talk.tIn <= r.talk.over + 15 && !r.talk.during && r.talk.goal <= 13, r.talk);
    r = await run(async () => { const s = await T.fresh(), pol = s.police; T.W.after.count.shots = 2; pol.call('report', { delay: 0 }); T.said.length = 0; await T.go(45); return T.said.filter((x) => /員/.test(x[0])).map((x) => x[1]); });
    check('開過槍：員警勸導講槍聲，不講「東西不能丟」', r.some((x) => /槍聲/.test(x)) && !r.some((x) => /東西不能丟/.test(x)), r);
    r = await run(async () => { const s = await T.fresh(), pol = s.police; const c = s.debugArch(null, { cat: '關懷提問與阻詐', fragile: true }); const t = []; const h = s.hud.toast.bind(s.hud); s.hud.toast = (x, ...a) => { t.push(x); return h(x, ...a); }; const use = () => { s.hover = { id: 'phone' }; window.__game.player.onAction('use'); }; use(); await T.go(0.5); use(); await T.go(0.5); s.svc && use(); return { cat: c?.event?.cat, asked: s.svc?.policeAsked, t, calls: pol.calls.map((x) => x.type), job: pol.job?.type }; });
    check('報案電話打第二次：不會變成團購專線', r.t.length > 0 && !r.t.some((x) => /團購/.test(x)) && r.asked, r);
    r = await run(async () => { const s = await T.fresh(); T.at(-1.6, 1.4); const w = s.coworker; let far = 0; const y0 = w.getHeadPosition(new w.group.position.constructor()).y; let low = 9; T.W.after.hit({ kind: 'coworker', person: w }, { weapon: 'shotgun', zone: 'body', power: 2.4, dir: new w.group.position.constructor(-1, 0, 0), at: w.group.position.clone() }); await T.go(4, () => { low = Math.min(low, w.getHeadPosition(new w.group.position.constructor()).y); }); T.said.length = 0; await T.go(8); return { y0: +y0.toFixed(2), low: +low.toFixed(2), after: +w.getHeadPosition(new w.group.position.constructor()).y.toFixed(2) }; });
    check('珮珮姐吃霰彈：真的倒下，過一下爬起來', r.low < r.y0 - 0.5 && r.after > r.y0 - 0.25, r);
    r = await run(async () => { const s = await T.fresh(); s.ledger.log('police_arrest', '你被員警開槍打中，倒地後上銬，架出大廳，回派出所做筆錄'); s.s.perf = 0; s.s.boss = 10; T.W.after.count.ended = 2; T.W.after.count.names.push('A101 高先生', 'A102 陳小姐'); s.endNow(); await T.go(1); return { names: s.s.facts.gone, key: window.__game.ending }; });
    check('日報：列出被打倒的是誰', r?.names?.length === 2, r); check('上過一次銬、保釋回來下班：結局是派出所那個', !r?.key || r.key === 'arrested', r);
    check('警察：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
};
const queue = Object.keys(G).filter((k) => only.includes(k)); await Promise.all([1, 2, 3, 4].map(async () => { for (let k; (k = queue.shift());) await G[k](); }));
await close(); done();
