// 「你手上拿著武器，每個人都有反應」的檢查（src/game/notice.js）：每種武器 × 每種人，加上員警喝令、收起來恢復、業務停住。
// 遊戲時間自己推，不看畫面；四頁同時跑，約一分鐘。
// node tools/notice-test.mjs [url]　ONLY=lines,whip,knife,pistol,shotgun,flow　SHOTS=資料夾 另外截圖（SHOTS 時只截圖）
import { mkdirSync, readFileSync } from 'node:fs';
import { SEE } from '../src/game/notice-lines.js';
import { textKey } from '../src/audio/voice-id.js';
import { check, done, launch } from './notice-lib.mjs';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', SHOTS = process.env.SHOTS;
const only = (process.env.ONLY ?? 'lines,whip,knife,pistol,shotgun,flow').split(',');

// 台詞表：每一句都要有錄音（cust 男女都要有才不會有人啞掉；只有一邊有的列出來）
if (only.includes('lines') && !SHOTS) {
  const man = JSON.parse(readFileSync(new URL('../public/voices/manifest.json', import.meta.url))), has = (v, t) => !!man[t[0] === '@' ? `${t.slice(1)}_${v}` : textKey(v, t)], none = [], thin = [];
  for (const [k, [v, ...L]] of Object.entries(SEE)) {
    const V = v === 'cust' ? ['m', 'f'] : v === 'mad' ? ['m_mad', 'f_mad'] : v === 'soft' ? ['m', 'f', 'grandma'] : [v];
    for (const t of L) if (!V.some((x) => has(x, t))) none.push(`${k}：${t}`);
    for (const x of V) { const n = L.filter((t) => has(x, t)).length; if (!n) thin.push(`${k}/${x}`); }
  }
  check('台詞表每一句都有錄音', !none.length, none); check('每種聲音每一組至少有一句', !thin.length, thin);
}

const { open, close } = await launch(url, SHOTS);

// 一種武器對所有的人
async function matrix(k) {
  const page = await open(), run = (f, a) => page.evaluate(f, a), gun = k === 'pistol' || k === 'shotgun', row = {};
  const say = (name, pass, r) => { row[name] = pass ? 'ok' : 'x'; check(`${k} × ${name}`, pass, r); };
  let r = await run(async (k) => { await T.fresh(); const c = await T.guest(), s = window.__game.shift, p = s.svc.patience, me = s.react.nameOf(c); const x = await T.point(c.person, k, 2.5, 6); return { ...x, me: x.said.some((t) => t.startsWith(me)), dp: +(p - (s.svc?.patience ?? 0)).toFixed(2) }; }, k);
  say('窗口的客人', r.lvl === 2 && r.did === 'hands_up' && /hands_up/.test(r.acts) && r.me && !/hands_up|cower|beg/.test(r.back), r);
  r = await run(async (k) => { await T.fresh(); const c = await T.guest(true), me = window.__game.shift.react.nameOf(c); const x = await T.point(c.person, k, 2.5, 5); return { ...x, me: x.said.some((t) => t.startsWith(me)) }; }, k);
  say('奧客', r.did === 'bold' && !/hands_up|cower/.test(r.acts) && r.me, r);
  r = await run(async (k) => { const s = await T.fresh(); const c = s.debugArch('grandma'); T.N.clear(); const x = await T.point(c.person, k, 3, 3); return { ...x, n: c.hits }; }, k);
  say('阿嬤', r.did === 'soft' && !/hands_up|cower|beg|stunned|faint/.test(r.acts) && !r.left, r);
  r = await run(async (k) => {
    const s = await T.fresh(); for (let i = 0; i < 60 && s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length).length < 5; i++) await T.go(1);
    T.N.clear(); T.N.stats = {}; const L = s.crowd.list.filter((c) => c.state === 'waiting'); T.at(0, -3.6); const open = L.filter((c) => !T.W.after.protects({ kind: 'customer', customer: c, person: c.person })), near = open.slice().sort((a, b) => a.pos.distanceTo(window.__game.player.pos) - b.pos.distanceTo(window.__game.player.pos))[0];
    { const a = near.person.group.rotation.y; T.at(near.pos.x + Math.sin(a) * 3.2, near.pos.z + Math.cos(a) * 3.2); } T.hold(k); T.said.length = 0; window.__game.player.pitch = 0.5; // 站到一位不受保護的人正前方，每把武器都看得到
    const P = window.__game.player, seen = L.map(() => 0), far = { whip: 5, knife: 7, pistol: 15, shotgun: 17 }[k]; let ticks = 0;
    await T.go(5, () => { P.yaw = 0; ticks++; L.forEach((c, i) => { const g = c.person.group, dx = P.pos.x - g.position.x, dz = P.pos.z - g.position.z, d = Math.hypot(dx, dz); let a = Math.abs(g.rotation.y - Math.atan2(dx, dz)) % (2 * Math.PI); if (a > Math.PI) a = 2 * Math.PI - a; if (d < far - 0.5 && (a < 1.8 || d < 2.5)) seen[i]++; }); });
    // 有反應＝照個性做了什麼（did），或是遠遠地轉頭看（act，鞭子和刀離 4.5 公尺以上只會這樣）
    const got = (c) => { const st = T.N.people.get(c.person); return !!st && ((st.did ?? '-') !== '-' || !!st.act); };
    const must = L.filter((c, i) => seen[i] / ticks > 0.8 && !T.N.people.get(c.person)?.soft && !T.W.after.protects({ kind: 'customer', customer: c, person: c.person })), miss = must.filter((c) => !got(c)).map((c) => `A${c.number}`), acted = L.filter(got).length;
    const did = L.map((c) => T.N.people.get(c.person)?.did ?? '-'), acts = L.map((c) => c.person.action); T.hold(null); await T.go(26);
    return { n: L.length, must: must.length, miss, acted, did, acts, said: T.said.map((x) => x.join('：')).slice(0, 5), stuck: L.filter((c) => s.crowd.list.includes(c) && c.state === 'waiting' && /hands_up|cower|film|stunned|beg/.test(c.person.action)).length, left: T.N.people.size };
  }, k);
  say('大廳其他人（沒對著）', (r.must > 0 || r.acted > 0) /* 看到就走去躲的人，後來離你遠了不算 must，但他有反應 */ && !r.miss.length && !r.stuck, r); // miss：看得到、不是長輩弱勢、卻沒反應的人
  r = await run(async (k) => { const s = await T.fresh(); T.at(-1.6, 1.4); const x = await T.point(s.coworker, k, 2.5, 7); return x; }, k);
  say('珮珮姐，對著她', r.did === 'hands_up' && r.said.some((x) => /珮珮/.test(x)) && !/hands_up/.test(r.back), r);
  r = await run(async (k) => { const s = await T.fresh(); s.peipei.timer = 99; T.at(-0.6, 1.4); const x = await T.point(s.coworker, k, 4, 9, 0.9); return x; }, k);
  say('珮珮姐，沒對著她', gun ? r.did === 'slide' && r.moved > 0.4 && !r.left : r.lvl >= 1 || r.did === 'slide', r);
  r = await run(async (k) => { const s = await T.fresh(); T.at(-4.2, 3); const x = await T.point(s.boss, k, 3.4, 4); return x; }, k);
  say('襄理，在辦公室', r.did === 'duck' && r.y < -0.7 && r.y2 === 0, r);
  r = await run(async (k) => { const s = await T.fresh(); if (s.react.daily?.help) s.react.daily.help.n.boss = 9; /* 珮珮姐有時候會在半路把他支開：這裡要他真的走到你背後 */ s.bossTimer = 0; for (let i = 0; i < 40 && s.bossState !== 'patrol_wait'; i++) { s.bossTimer = Math.min(s.bossTimer, 0); await T.go(0.5); } const st = s.bossState; T.N.clear(); s.bossTimer = 1e9; T.N.stats = {}; const x = await T.point(s.boss, k, 1.5, 5); return { ...x, st, state: s.bossState, ran: T.N.stats.boss?.retreat }; }, k);
  say('襄理，出來巡櫃', r.st === 'patrol_wait' && r.ran && /returning|office/.test(r.state), r);
  r = await run(async (k) => { // 他正站在你旁邊講你：槍口轉過去，嘴上可以繼續、手要舉起來
    const s = await T.fresh(); T.at(0, 1.05); s.react.bossComes('測試', '不好意思，他是新人，我會處理……'); for (let i = 0; i < 80 && !(s.bossState === 'summoned' && !s.bossWalker.moving); i++) await T.go(0.3); await T.go(0.6); const st = s.bossState; T.hold(k); const acts = new Set(); await T.go(1.2, () => { T.aim(s.boss); acts.add(s.boss.action); }); return { st, did: T.N.people.get(s.boss)?.did, acts: [...acts].join(' ') }; }, k);
  say('襄理，正在講你', r.st === 'summoned' && (gun || r.did === 'aim' ? /hands_up/.test(r.acts) : true), r);
  r = await run(async (k) => { const s = await T.fresh(); for (const c of [...s.crowd.list]) s.crowd.remove(c); s.nextArrival = 99; /* 清空大廳：有人走到中間，槍口對著的就是那個人，阿龍放下手是對的 */ T.at(1.5, -8.8); const x = await T.point(s.guard, k, 2.5, 6); return x; }, k);
  say('阿龍，對著他', r.did === 'hands_up' && !/客人|同事/.test(r.on) && r.said.some((x) => /阿龍/.test(x)) && !r.left, r);
  if (gun) { r = await run(async (k) => { const s = await T.fresh(); T.at(1.5, -6); const x = await T.point(s.guard, k, 3, 6, 0.8); return x; }, k); say('阿龍，沒對著他', r.did === 'wall' && !r.left, r); }
  const cop = async (keep) => run(async ([k, keep]) => {
    const s = await T.fresh(), pol = s.police; T.at(0, 1.05); pol.inspect({ why: 'test' }, { force: true }); for (let i = 0; i < 60 && !(pol.present && pol.officers[0]?.group.position.z > -8); i++) await T.go(0.5);
    const p = pol.officers[0]; if (!p) return { none: true, job: pol.job?.type }; T.N.sayCd = 9; T.said.length = 0; T.hold(k); const log = []; let chase = 0, tc = 0;
    await T.go(keep ? 9 : 1.6, (t) => { T.aim(p); if (pol.chasing && !chase) { chase = 1; tc = t; } log.push(p.action); });
    const st = pol.standoff; if (!keep) { T.hold(null); await T.go(4); }
    return { st, chase, tc: +tc.toFixed(1), said: T.said.map((x) => x.join('：')), acts: [...new Set(log)].join(' '), after: pol.standoff, on: pol.chasing };
  }, [k, keep]);
  const crowdLines = new Set(Object.values(SEE).filter((L) => L[0] !== 'police').flatMap((L) => L.slice(1))), butt = (r) => r.said.some((x) => !/員：/.test(x) && crowdLines.has(x.split('：').slice(1).join('：')));
  r = await cop(true); say('員警，不放下', r.chase === 1 && !butt(r) && r.said.length >= 2 && !r.said.some((x) => /搶匪/.test(x)), r);
  r = await cop(false); say('員警，喝令後放下', r.st && !r.after && !r.on && r.said.length >= 2, r);
  check(`${k}：沒有錯誤`, !page.errs.length, page.errs.slice(0, 3)); await page.close();
  return row;
}

async function flow() {
  const page = await open(), run = (f) => page.evaluate(f);
  let r = await run(async () => { const s = await T.fresh(); const c = await T.guest(); s.svc.patience = 50; T.aim(c.person); T.hold('pistol'); await T.go(1, () => T.aim(c.person)); const a = s.svc.patience, i = s.svc.stepIndex, f1 = T.N.frozen; await T.go(4, () => T.aim(c.person)); const b = s.svc.patience; T.hold(null); await T.go(1); const f2 = T.N.frozen; await T.go(5); const f3 = T.N.frozen; const d = s.svc?.patience; await T.go(3); return { f1, f2, f3, a, b, same: i === s.svc?.stepIndex, d, e: s.svc?.patience }; });
  check('指著他：業務和耐心停住；收起來幾秒後才恢復', r.f1 && r.f2 && !r.f3 && Math.abs(r.a - r.b) < 0.01 && r.e < r.d, r);
  r = await run(async () => { const s = await T.fresh(); const c = await T.guest(), v = s.svc; v.steps = ['id', 'give']; v.stepIndex = 1; T.aim(c.person); T.hold('pistol'); await T.go(2, () => T.aim(c.person)); const frozen = T.N.frozen, over = s.hover?.id, step = s.step; window.__game.player.onAction('use'); await T.go(0.5); return { frozen, over, step, done: s.svc !== v }; });
  check('拿槍指著他，最後一步按 E：東西照樣交還', r.frozen && r.step === 'give' && r.done, r);
  r = await run(async () => { const s = await T.fresh(); const c = await T.guest(); T.aim(c.person); T.hold('pistol'); await T.go(2, () => T.aim(c.person)); T.hold(null); let n = 0, last = null, now = null; const la = c.person.lookAt.bind(c.person); c.person.lookAt = (t) => { now = !!t; return la(t); }; await T.go(14, () => { if (last !== null && now !== last) n++; last = now; }); return { n, left: T.N.people.has(c.person) }; });
  check('收起來之後會偷瞄你', r.n >= 4 && r.n < 30, r);
  r = await run(async () => { const s = await T.fresh(); T.at(0, 1.05); await T.go(1); T.N.shot(); await T.go(2); const a = s.guard.action; await T.go(4); const b = s.guard.action; await T.go(8); return { a, b, c: s.guard.action, said: T.said.filter((x) => /阿龍/.test(x[0])) }; });
  check('開槍：阿龍喊大家蹲下、自己蹲、用對講機報案', r.a === 'cower' && r.b === 'phone' && r.c === 'arms_crossed' && r.said.length === 2, r);
  r = await run(async () => { const s = await T.fresh(); const N = T.N; for (let i = 0; i < 20; i++) await T.go(1); T.hold('shotgun'); T.at(0, -4); await T.go(2); const t0 = performance.now(); for (let i = 0; i < 6000; i++) N.tick(1 / 60); const on = (performance.now() - t0) / 6000; T.hold(null); await T.go(40); const t1 = performance.now(); for (let i = 0; i < 6000; i++) N.tick(1 / 60); return { on: +on.toFixed(4), off: +((performance.now() - t1) / 6000).toFixed(4), n: s.crowd.list.length }; });
  check('每格成本：拿著 <0.15 毫秒、沒拿 <0.02 毫秒', r.on < 0.15 && r.off < 0.02, r);
  // 打烊後還拿著武器指著窗口那位、什麼都不做：他要走得掉，才軋得了帳（以前會永遠停在打烊）
  for (const kind of ['怕', '兇', '指過一次，槍還拿著', '阿嬤']) {
    r = await page.evaluate(async (kind) => {
      const s = await T.fresh(); let c; if (kind === '阿嬤') { c = s.debugArch('grandma'); await T.go(0.6); T.N.clear(); } else c = await T.guest(); T.at(0, 1.05); T.aim(c.person); T.hold('pistol'); await T.go(0.6, () => T.aim(c.person));
      const st = T.N.people.get(c.person); if (!st) return { none: true }; if (kind === '阿嬤' ? !st.soft : st.soft) return { wrong: st.soft }; if (kind !== '阿嬤') st.bold = kind === '兇'; if (kind[0] === '指') await T.go(3, () => T.aim(c.person)); const no = s.react.rage?.add; if (s.react.rage) s.react.rage.add = () => false; // 不發作的那種
      s.minutes = 15 * 60 + 30; let t = 0, gone = null, closing = null, audit = null; const n0 = s.ledger.timeline.length, acts = new Set();
      while (t < 170 && audit === null) { if (kind[0] === '指') { const P = window.__game.player; P.yaw = 1.4; P.pitch = -0.5; } else if (s.svc?.customer === c) T.aim(c.person); await T.go(0.5); t += 0.5; acts.add(c.person.action); if (closing === null && s.phase === 'closing') closing = t; if (gone === null && s.svc?.customer !== c) gone = t; if (s.phase === 'audit') audit = t; }
      if (s.react.rage) s.react.rage.add = no; return { closing, gone, audit, phase: s.phase, acts: [...acts].slice(-4).join(' '), log: s.ledger.timeline.slice(n0).map((e) => e.kind).filter((k) => /left|complaint|kill/.test(k)) };
    }, kind);
    check(`打烊後武器一直不放（${kind}）：窗口那位走得掉，接著軋帳`, r.closing !== null && r.gone !== null && r.audit !== null, r);
  }
  check('流程：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
}

if (SHOTS) await (await import('./notice-shots.mjs')).default({ open, dir: SHOTS, mkdirSync });
else {
  const W = ['whip', 'knife', 'pistol', 'shotgun'].filter((k) => only.includes(k));
  const rows = await Promise.all([...W.map((k) => matrix(k)), ...(only.includes('flow') ? [flow()] : [])]);
  if (W.length) { const names = [...new Set(rows.filter(Boolean).flatMap((x) => Object.keys(x)))]; console.log('\n| 對誰 | ' + W.join(' | ') + ' |\n|---|' + W.map(() => '---|').join('')); for (const n of names) console.log(`| ${n} | ${W.map((_, i) => rows[i][n] ?? '－').join(' | ')} |`); }
}
await close();
done();
