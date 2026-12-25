// 現場跟日報對帳：讓機器人玩一整班，另外獨立記一份「現場真的發生了什麼」，下班再跟事件簿、日報一筆一筆比。
// 現場這一份只看人的身體和狀態（誰被打到、誰倒下、誰走掉、誰在哭、員警進門幾次、開過槍沒有），名字在發生的那一刻就記下來，不看事件簿。
// node tools/order-test.mjs [網址] --only=shift [--seeds=calm:1,calm:3,calm:5,wild:2,wild:4,wild:6]（這支是給它用的，也可以自己跑：node tools/shift-audit.mjs [網址] [種子們]）
import { run, launch } from './pacing-report.mjs';
import { sections, factRows } from '../src/ui/report-text.js';

// 在遊戲頁面裡跑，掛在 pacing-report 的取樣點上（每 0.27 秒）
const setup = () => {
  const F = { hits: [], falls: [], dead: [], left: [], cry: [], cops: [], shots: [], nums: [], dup: [], served: 0, aim: [] }, seen = new Map(), gone = new Map(); let sh = null, was = null, cops = 0, job = null, mad = 40, step = 0;
  const label = (s, c) => s.react.nameOf(c), min = (s) => +s.minutes.toFixed(2);
  const watch = (s, c) => { // 這個人身體上發生的事，當下就記
    const p = c.person, q = { dead: false, state: c.state }; seen.set(c, q);
    const hit = p.hit.bind(p); p.hit = (...a) => { F.hits.push({ t: min(s), who: label(s, c) }); return hit(...a); };
    const act = p.setAction.bind(p); p.setAction = (n, ...a) => { if (/^(cry|sob|weep)/.test(n ?? '') && q.act !== n) F.cry.push({ t: min(s), who: label(s, c), born: /眼眶|快哭/.test(c.event?.emo ?? '') }); q.act = n; return act(n, ...a); };
  };
  const staff = (s) => [['guard', s.guard], ['coworker', s.coworker], ['boss', s.boss]].filter(([, p]) => p?.hit); // 行裡自己人：事件簿記的是代號
  const look = (T) => {
    const g = window.__game, s = g?.shift; if (!s?.crowd) return;
    if (sh !== s) { sh = s;
      const M = s.react.mayhem?.bodies; if (M && !M.audited) { M.audited = true; const re = M.react.bind(M); M.react = (p, ...a) => { const now = window.__game.shift, c = now.crowd.list.find((x) => x.person === p), st = staff(now).find(([, x]) => x === p); if (c || st) F.hits.push({ t: min(now), who: c ? label(now, c) : st[0], by: 'body' }); return re(p, ...a); }; }
      for (const [k, p] of staff(s)) if (!p.audited) { p.audited = true; const h = p.hit.bind(p); p.hit = (...a) => { F.hits.push({ t: min(window.__game.shift), who: k }); return h(...a); }; } const play = s.audio.play.bind(s.audio); s.audio.play = (n, ...a) => { if (/gun|pistol|shot(?!ter)/.test(n)) F.shots.push({ t: min(s), n }); return play(n, ...a); }; }
    if (s.phase === 'ended') { if (!F.end) { const f = s.s.facts; F.end = { facts: f ? JSON.parse(JSON.stringify(f)) : null, served: s.s.served, book: s.ledger.timeline.map((e) => ({ min: e.min, kind: e.kind, text: e.text, who: e.who, about: e.about, cop: e.cop, cry: e.cry, verb: e.verb, bad: e.bad })) }; localStorage.setItem('__audit', JSON.stringify(F)); } return; }
    const live = s.crowd.list.filter((c) => c.number > 0);
    for (const c of s.crowd.list) if (!seen.has(c)) watch(s, c);
    for (const c of live) { // 號碼：同一時間不能兩個人同一號；走掉、倒下的人的號碼不能再發給別人
      const same = live.find((x) => x !== c && x.number === c.number), old = gone.get(c.number); if (same || (old && old !== c && !(c.event?.back && c.born.seed === old.born.seed))) { /* 同一個人回來找你（拿證件回來、錢被騙走了）：號碼照舊 */ const o = same ?? old, k = `A${c.number}（${o.event?.who} ${o.state}${o.event?.back ? ' 回來的' : ''} → ${c.event?.who} ${c.state}${c.event?.back ? ' 回來的' : ''}${same ? '，同時在場' : ''}）`; if (!F.dup.some((x) => x.startsWith(`A${c.number}（`))) F.dup.push(k); }
    }
    for (const [c, q] of seen) {
      if (!q.dead && c.dead) { q.dead = true; F.dead.push({ t: min(s), who: label(s, c), at: s.ledger.timeline.length }); gone.set(c.number, c); }
      const p = c.person, down = !!p._fall; if (down && !q.down) F.falls.push({ t: min(s), who: label(s, c), dead: c.dead }); q.down = down;
      if (!q.out && (/leaving|gone|outside/.test(c.state) || !s.crowd.list.includes(c))) { q.out = true; if (c.number > 0) gone.set(c.number, c); }
    }
    for (const [k, p] of staff(s)) { const down = !!p._fall || !!s.react.mayhem?.bodies?.busy(p); if (down && !p.wasDown) F.falls.push({ t: min(s), who: k }); p.wasDown = down; } // 行裡的人也會滑倒
    { const v = s.svc; // 辦到一半走掉的：這一格窗口換人了、上一位的步驟沒做完
      if (was && was.v !== v && was.arrived && was.left > 0 && !was.c.dead) F.left.push({ t: min(s), who: was.who, step: was.step, away: was.away, state: was.c.state, taken: !!was.v.taken, rage: !!was.c.rage, scene: was.scene, odd: !!was.c.abOwner });
      was = v ? { v, c: v.customer, who: label(s, v.customer), arrived: v.arrived, left: v.steps.length - v.stepIndex, step: s.step, away: Math.hypot(g.player.pos.x, g.player.pos.z - 1.05) > 2.6, scene: !!s.sceneplay && !s.sceneplay.over } : null; }
    { const P = s.police, inside = P.officers.some((o) => o.group.position.z > -13), j = P.job; if (inside && !cops) F.cops.push({ t: min(s), job: j?.type ?? (P.chasing ? 'chase' : '?'), text: j?.call?.text ?? j?.call?.reason ?? '' }); else if (inside && j && j !== job && !j.leaving) F.cops.push({ t: min(s), job: j.type, text: j.call?.text ?? j.call?.reason ?? '', more: true }); cops = inside; job = j; }
    // 亂來的那幾局：除了 pacing-report 本來就會丟東西，再加開槍、鞭子、刀、蓋額頭、廣播唸人
    if (window.__auditWild && T.now > mad && s.phase === 'shift' && !s.sceneplay && !s.police.chasing && !s.bail) {
      mad = T.now + 38; const P = g.player, W = s.react.mayhem.weapons, L = s.crowd.list.filter((c) => !c.dead && c.state === 'waiting' && !c.path.length && !s.react.isFragileCust(c)), c = L[Math.floor(Math.random() * L.length)], k = window.__auditWild[step++ % window.__auditWild.length]; if (!c) return;
      const h = c.person.getHeadPosition(new P.pos.constructor()), far = k === 'pistol' ? 3 : 1.1; P.pos.set(Math.max(-6, Math.min(6, h.x + 0.2)), 0, Math.min(-1.3, h.z + far)); P.yaw = Math.atan2(-(h.x - P.pos.x), -(h.z - P.pos.z)); P.pitch = Math.atan2(h.y - 0.25 - 1.62, far); P.guideT = 0; F.aim.push({ t: min(s), k, who: label(s, c) });
      if (k === 'mic') { P.pos.set(0, 0, 1.05); P.onAction('quick:mic'); } else { W.debug('equip', k); W.debug('ready'); for (let n = 0; n < (k === 'pistol' ? 2 : 3); n++) window.setTimeout(() => { if (g.shift === s && s.phase === 'shift') P.onAction('throw'); }, 500 + n * 900); window.setTimeout(() => { if (g.shift === s) { W.stow?.(); P.pos.set(0, 0, 1.05); } }, 3600); }
    }
    if (T.n % 40 === 0) localStorage.setItem('__audit', JSON.stringify(F));
  };
  let pace; Object.defineProperty(window, '__pace', { configurable: true, get: () => pace, set: (T) => { pace = T; let mark; Object.defineProperty(T, 'mark', { get: () => () => { try { look(T); } catch (e) { console.error('[對帳] ' + e.stack); } mark(); }, set: (f) => { mark = f; } }); } });
};

const near = (a, b, d = 0.5) => Math.abs(a - b) <= d; // 遊戲分鐘：0.5 分大約 3.3 秒
// 事件簿跟現場差在哪。回傳一句一句的不一致
export function compare(F) {
  F.excused = []; const bad = [], E = F.end; if (!E) return ['沒有玩到下班']; const B = E.book, f = E.facts, A = /^A\d+$/;
  const code = { 警衛阿龍: 'guard', 珮珮姐: 'coworker', 林襄理: 'boss' }; // 事件簿有時寫名字、有時寫代號
  const did = (who, t, list, d) => list.some((x) => x.who === (code[who] ?? who) && near(x.t, t, d));
  // 1 事件簿寫誰被打、被撞倒：那個人當下身體真的有反應
  for (const e of B) if (/^(throw_hit|knockdown|wp_hit|wp_whip)$/.test(e.kind) && e.who && !did(e.who, e.min, [...F.hits, ...F.falls, ...F.dead])) bad.push(`事件簿寫 ${e.text}，現場 ${e.who} 沒有反應`);
  // 2 誰倒下就是誰：事件簿、日報的名單跟現場一樣
  const dead = [...new Set(F.dead.map((x) => x.who))].sort(), ended = [...new Set(B.map((e) => /^(.+?) 服務提前終止/.exec(e.text)?.[1]).filter(Boolean))].sort(), onPaper = [...new Set(f?.gone ?? [])].sort();
  if (dead.join() !== ended.join()) bad.push(`倒下的：現場 ${dead}／事件簿 ${ended}`); if (dead.join() !== onPaper.join()) bad.push(`倒下的：現場 ${dead}／日報 ${onPaper}`);
  // 3 倒下的人之後不再有任何紀錄；沒來過的號碼不能出現
  // 比紀錄的先後，不比時間：荒唐事件會把鐘往回撥，早就寫好的那一筆看起來會比較晚
  for (const d of F.dead) for (const [i, e] of B.entries()) if (e.who === d.who && i >= d.at && !near(e.min, d.t, 0.3) && !/^(wp_|police|scene|obj|break|corpse)/.test(e.kind)) bad.push(`${d.who} ${d.t.toFixed(0)} 分倒下，${e.min.toFixed(0)} 分還有「${e.text}」`);
  // 4 辦到一半走掉的，事件簿一定有寫為什麼；你離開櫃檯害的，一律算客訴
  for (const x of F.left) {
    if (x.taken || x.scene) continue; const es = B.filter((e) => near(e.min, x.t, 2.5) && (e.who === x.who || e.text?.includes(x.who) || (x.odd && /^absurd_/.test(e.kind)))); /* 荒唐事件的客人（福德正神）寫的是稱號，不是號碼 */ if (es.some((e) => e.kind === 'served')) continue; // 辦完才走的
    if (!es.length) bad.push(`${x.who} 辦到「${x.step}」走掉，事件簿沒寫`); else if (x.away && !x.rage && es.some((e) => e.kind === 'away') && !es.some((e) => e.kind === 'complaint')) { const why = es.find((e) => /^left_(waiting|chase)$/.test(e.kind)); if (why) F.excused.push(why.text); /* 心軟的人自己摸摸鼻子走、被警察嚇走：有寫原因，不算客訴，筆數印出來 */ else bad.push(`${x.who} 被你晾著走掉，沒有算客訴（${x.t.toFixed(1)} 分走；${es.map((e) => `${e.min.toFixed(1)} ${e.kind} ${e.text}`).join('、')}）`); }
  }
  // 5 事件簿寫誰哭，他真的在哭
  for (const e of B) if (A.test(e.who ?? '') && /哭了|哭出來/.test(e.text) && !did(e.who, e.min, F.cry, 0.8) && !did(e.who, e.min, F.hits, 0.8)) bad.push(`事件簿寫 ${e.text}，現場沒看到`);
  // 6 警察：沒開過槍就不能寫槍聲；日報寫來幾次，現場就要真的有人進門
  for (const e of [...B, ...F.cops.map((c) => ({ min: c.t, text: c.text }))]) if (/槍聲|開槍/.test(e.text ?? '') && !F.shots.some((x) => x.t <= e.min + 0.2)) bad.push(`沒有開過槍，卻寫「${e.text}」`);
  if (f && f.police > 0 && !F.cops.length) bad.push(`日報寫警察來 ${f.police} 次，現場一次都沒有`); if (f && !f.police && F.cops.some((c) => !/patrol/.test(c.job))) bad.push(`警察進來過（${F.cops.map((c) => c.job)}），日報寫沒來`);
  if (f && f.cops.care > F.cops.filter((c) => c.job === 'assist').length) bad.push(`日報寫來幫忙攔詐騙 ${f.cops.care} 次，現場 ${F.cops.filter((c) => c.job === 'assist').length} 次`);
  // 你蓋了核准、錢被騙走的：日報上一定看得到（表格「不該放行」那一列每一筆都寫，下面「幹的好事」名額有限，不一定再寫一次）
  if (f) { const s = sections(f), shown = [...[...s.top, ...s.help, ...s.nice].map((x) => x.text), ...(factRows(f).find((r) => r[0] === '不該放行')?.[2] ?? [])].join('\n'); for (const e of B) if (e.kind === 'bad_ok' && !shown.includes(e.who)) bad.push(`日報沒提「${e.text}」`); }
  // 7 號碼一班不重複
  if (F.dup.length) bad.push(`重複的號碼 ${F.dup}`);
  // 8 客訴、襄理、辦完幾位
  const comp = B.filter((e) => e.kind === 'complaint').length; if (f && f.complaints.length !== comp) bad.push(`客訴：事件簿 ${comp}／日報 ${f.complaints.length}`); if (f && f.served !== E.served) bad.push(`辦完：${E.served}／日報 ${f.served}`);
  if (f && !f.bossOut && B.some((e) => /^boss_(out|talk|summon)$/.test(e.kind))) bad.push('襄理出來過，日報寫沒出來'); if (f && f.gone.length && f.complaints.some((c) => F.dead.some((d) => d.who === c.who && c.min > d.t))) bad.push('倒下的人來客訴');
  return [...new Set(bad)];
}
const WILD = ['pistol', 'mic', 'whip', 'pistol', 'knife'];
export async function audit(browser, base, mode, seed) {
  const arms = mode === 'wild' ? WILD.slice(seed % 3).concat(WILD.slice(0, seed % 3)) : null;
  const src = `${arms ? `window.__auditWild = ${JSON.stringify(arms)};` : ''}(${setup})();`;
  const r = await run(browser, base, mode, seed, { setup: { content: src }, query: '' }), F = JSON.parse(r.store.__audit ?? '{}');
  return { mode, seed, F, bad: F.hits ? compare(F) : ['沒有記到現場'], errors: r.errors, served: r.served, ending: r.ending };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [base = 'http://localhost:5173/', seeds = 'calm:1,wild:2'] = process.argv.slice(2), b = await launch(); let no = 0;
  await Promise.all(seeds.split(',').map(async (x) => { const [m, n] = x.split(':'), r = await audit(b, base, m, +n); no += r.bad.length + r.errors.length; console.log(`${m} #${n}　不一致 ${r.bad.length}　有寫原因不算客訴 ${r.F.excused?.length ?? 0}　${JSON.stringify(Object.fromEntries(Object.entries(r.F).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])))}\n  ${[...r.bad, ...r.errors].join('\n  ')}`); }));
  await b.close(); process.exitCode = no ? 1 : 0;
}
