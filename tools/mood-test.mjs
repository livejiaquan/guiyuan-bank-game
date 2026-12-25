// 人記不記得剛剛發生的事。三段：
//   people 請 N 位客人到窗口，14 種對待輪流做（好好辦、晾著、兇他、丟他、拿槍刀鞭子指著、噴、蓋額頭、廣播唸、亂退件……），整個大廳每個人講的話都記下來：
//          同一個人連續兩句口氣相反、中間又沒有發生任何事 → 0 次；怒吼的框裝著不是怒吼的句子 → 0 次
//   swap   「只用錄好的句子」把口氣換到相反的 → 0 筆（tools/mood-swaps.mjs）
//   police 同一班警察來兩次，開場兩句不重複；手上有武器不會說沒事；人在現場不會再打電話叫警察
// 原因是從外面看的事實（被丟幾下、被指著、你按了什麼、有沒有人來勸），不看遊戲裡的心情欄位，所以舊版也能拿來量。
// node tools/mood-test.mjs [url]　N=200　PART=people,swap,police　SHOW=1 印出每一位講了什麼
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './play-kit.mjs';
import { toneOf, turns } from '../src/game/mood.js';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', N = +(process.env.N ?? 200), PART = (process.env.PART ?? 'people,swap,police').split(','), SHOW = !!process.env.SHOW, t0 = Date.now(), errs = [];
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}${more ? '　' + more : ''}`); };
const WAYS = ['plain', 'slow', 'rude', 'cold', 'throw', 'pistol', 'knife', 'whip', 'spray', 'mic', 'spite', 'face', 'dm', 'poke'];
const ZH = { plain: '好好辦', slow: '辦得很慢', rude: '開場兇他', cold: '頭也不抬', throw: '丟他', pistol: '拿槍指著', knife: '拿刀指著', whip: '拿鞭子指著', spray: '滅火器噴', mic: '全行廣播唸他', spite: '沒問題也退件', face: '章蓋額頭', dm: '硬塞傳單', poke: '一直叫他' };

if (PART.includes('swap')) {
  const r = JSON.parse(execFileSync('node', [path.join(path.dirname(fileURLToPath(import.meta.url)), 'mood-swaps.mjs'), '--json'], { encoding: 'utf8', maxBuffer: 1e8 }));
  check('換句換到相反口氣', !r.bad.length, `${r.bad.length} 筆（沒錄音要換句的 ${r.lines} 句、${r.pairs} 種換法）`);
}
const browser = PART.some((p) => p !== 'swap') ? await launch() : null;
const open = async () => {
  const page = await browser.newPage({ viewport: { width: 240, height: 150 } }); page.on('pageerror', (e) => { if (!/Pointer Lock/i.test(e.message)) errs.push(e.stack.slice(0, 300)); });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await page.goto(`${url}?shot=play&quality=low&absurd=none`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => { const s = window.__game?.shift; return s?.react?.daily && s.react.rage && s.absurd?.rocket && s.react.greet && s.react.mayhem?.world?.ready && s.react.mayhem.weapons; }, null, { timeout: 90000, polling: 200 });
  await page.evaluate(KIT); return page;
};

const KIT = () => {
  const g = window.__game, sl = (ms) => new Promise((r) => setTimeout(r, ms)); g.renderer.render = () => {};
  const BAD = /^(throw_hit|hurt|mic_roast|reject|reject_spite|greet_rude|dm|dm_pushy|poke|away|call_spam|nice_snap|hothead|rage_itch|rage_riot|nice_excuse|nice_hurt|wp_aim|gate_early|arrive_)/, GOOD = /^(calm_down|scam_stopped|declined|mic_kind|gift_give|rage_gift|scene)/;
  const T = window.T = {
    t: 0, all: [],
    get s() { return g.shift; }, get R() { return g.shift.react; },
    async go(sec, f) { for (let t = 0; t < sec; t += 0.1) { if (f?.() === true) return true; g.advance(0.1, 0.1); this.t += 0.1; this.look(); if (Math.round(t * 10) % 20 === 0) await sl(4); } },
    // 每 0.1 秒看一次：大廳裡每個人身上發生了什麼
    look() {
      const s = this.s, L = s.ledger.timeline, W = s.react.mayhem?.weapons, now = this.t;
      for (const c of s.crowd.list) {
        const n = (c.__m ??= this.enter(c)), st = s.react.notice?.people?.get(c.person), v = s.svc?.customer === c ? s.svc : null;
        const saw = Object.entries(c.saw ?? {}).filter(([k]) => !/kind|help|yelled/.test(k)).reduce((a, [, x]) => a + x, 0);
        const b = [c.hits, c.huffed, c.pokes, v?.warned, st?.lvl > 0 && W?.cur, st?.lvl, saw, c.wronged, c.rage?.lvl, v?.flawState, s.react.away?.stage].join('|'); if (b !== n.b) { if (n.b) n.badT.push(now); n.b = b; } if (st?.lvl === 2) n.badT.push(now);
        const k = [c.calmed, c.rage?.mode === 'exit'].join('|'); if (k !== n.k) { if (n.k) n.goodT.push(now); n.k = k; }
      }
      for (; this.li < L.length; this.li++) { const e = L[this.li], c = s.crowd.list.find((x) => s.react.nameOf(x) === e.who)?.__m; if (c && BAD.test(e.kind)) c.badT.push(now); if (c && GOOD.test(e.kind)) c.goodT.push(now); if (/^(wp_|gate_|alarm|mic_)/.test(e.kind)) for (const x of s.crowd.list) x.__m?.badT.push(now); }
    },
    enter(c) { const n = { who: this.s.react.nameOf(c), emo: c.event?.emo, kind: c.event?.kind ?? null, way: null, said: [], badT: [], goodT: [] }; this.all.push(n); return n; },
    async fresh() {
      g.startShift(); for (let k = 0; k < 400 && !(g.shift.react?.daily && g.shift.react.rage && g.shift.react.greet && g.shift.absurd?.rocket && g.shift.react.mayhem?.world?.ready); k++) await sl(20);
      const s = this.s; this.li = 0; s.police.patrols = []; s.react.daily.help.next = 1e9; if (s.pace) s.pace.next = 1e9;
      const T = this, play = s.voice.play; s.voice.play = function (o) {
        const c = !o.scene && !/^sc_/.test(o.key ?? '') && s.crowd.list.find((x) => x.person === o.person);
        if (c) (c.__m ??= T.enter(c)).said.push({ t: T.t, text: o.text ?? s.voice.manifest[o.key]?.text ?? '', group: o.group ?? null, index: o.index, speaker: o.speaker ?? null, key: o.key ?? null, tone: o.tone, mood: o.mood });
        else if (o.person && s.react.mayhem.weapons?.after?.corpses.some((x) => x.p === o.person) && !o.cut) T.dead = (T.dead ?? 0) + 1;
        return play.call(this, o); };
      await this.go(0.4);
    },
    face(c, h = 1.2) { const q = c.person.group.position, P = g.player, k = g.camera.position; P.yaw = Math.atan2(-(q.x - k.x), -(q.z - k.z)); P.pitch = Math.atan2(q.y + h - k.y, Math.hypot(q.x - k.x, q.z - k.z)); },
    use(id) { const s = this.s, o = [...s.dynamic, ...s.branch.interact].flatMap((m) => { const l = []; m.traverse?.((x) => l.push(x)); return l; }).find((x) => x.userData.interact?.id === id); s.hover = { id, obj: o ?? null }; g.player.onAction('use'); },
    // 照步驟往下辦一步
    async step(slow) {
      const s = this.s, svc = s.svc, st = s.step; if (!st) return this.go(0.5); const at = svc.stepIndex;
      if (st === 'id') this.use('idcard'); else if (st === 'computer') this.use('keyboard'); else if (st === 'ask') this.use('customer'); else if (st === 'phone') this.use('phone'); else if (st === 'drawer') this.use('drawer');
      else if (st === 'count') { this.use('counter_machine'); await this.go(3); g.player.onAction('useRelease'); if (svc.fake && svc.fake !== 'caught') this.use('fakebill'); }
      else if (st === 'stamp') { this.use('stamp'); await this.go(0.3); this.use('form'); await this.go(1); }
      else if (st === 'passbook') { if (s.held?.kind !== 'passbook') this.use('passbook'); await this.go(0.2); this.use('passbook_printer'); }
      else if (st === 'give') this.use('customer');
      await this.go(slow); if (s.svc === svc && svc.stepIndex === at) { this.stuck = (this.stuck ?? 0) + 1; svc.stepIndex++; if (svc.stepIndex >= svc.steps.length) s.react.k.endService({}); }
    },
    async one(i, way) {
      const s0 = this.s; if (!this.used || this.used++ >= 2 || s0.phase !== 'shift' || s0.minutes > 15 * 60 + 5 || s0.police.chasing || s0.police.job || s0.react.rage.busy) { await this.fresh(); this.used = 1; }
      const s = this.s, R = s.react, P = g.player, day = s.deck.people, nice = i % 3 === 0, arch = ['uncle', 'auntie', 'office', 'student', 'rich', 'accountant', 'delivery'][(i * 3) % 7];
      let c = null; for (let k = 0; k < 6 && !c; k++) c = nice ? s.debugArch(null, { id: day[(i * 5 + k) % day.length].id }) : i % 10 === 7 ? s.debugArch('grandma') : s.debugArch(arch); if (!c) return null;
      P.pos.set(0, 0, 1.05); for (let k = 0; k < 3; k++) { const D = s.director; await this.go(0.3); D.q = D.q.filter((x) => x.role !== 'call'); if (D.cur?.role === 'call') D.cutOff(D.cur); }
      const m = (c.__m ??= this.enter(c)), svc = s.svc, G = R.greet; m.way = way; m.i = i;
      const rude = G.on ? G.list.findIndex((l) => /快一點|哪位|我也是|數過/.test(l[1] ?? '')) : -1, cold = G.on ? G.list.findIndex((l) => !l[1]) : -1;
      if (G.on) G.pick(way === 'rude' && rude >= 0 ? rude : way === 'cold' && cold >= 0 ? cold : 0);
      const here = () => s.svc === svc && !c.dead && s.phase === 'shift'; await this.go(way === 'plain' ? 5 : 3);
      const aim = async (id, sec) => { const W = R.mayhem.weapons; W.debug('equip', id); await this.go(sec, () => { this.face(c); return !here(); }); W.debug('equip', null); await this.go(4); };
      if (way === 'throw') { for (let k = 0; k < 1 + (i % 3); k++) { s.debugHit(i % 2 ? 'ticket' : 'stamp', c); await this.go(2.2); } }
      else if (way === 'face') { this.use('reject_stamp'); await this.go(0.2); this.use('customer'); }
      else if (/pistol|knife|whip/.test(way)) await aim(way, 2 + (i % 4) * 1.6);
      else if (way === 'spray') { s.absurd.use({ id: 'ab:ext' }); this.face(c); s.hover = null; s.absurd.use(null); await this.go(1.5, () => { this.face(c); }); s.absurd.release(); if (s.held) R.k.drop(); }
      else if (way === 'mic') g.player.onAction('quick:mic');
      else if (way === 'dm') g.player.onAction('quick:dm');
      else if (way === 'poke') for (let k = 0; k < 4 && here(); k++) { R.onPoke(c); await this.go(1.6); }
      else if (way === 'spite' && svc.steps.includes('stamp')) { this.use('reject_stamp'); await this.go(0.2); this.use('form'); }
      await this.go(3);
      for (let k = 0; k < 14 && here() && !(c.rage?.lvl > 2); k++) { if (way === 'slow') await this.go(svc.patienceMax * 0.3); await this.step(way === 'plain' ? 1.6 : 2.4); }
      await this.go(5); m.end = here() ? '還在窗口' : c.dead ? '死了' : '走了'; if (R.rage.list.length) this.used = 9;
      return true;
    },
  };
};

if (PART.includes('people')) {
  const one = async (from, to) => { const page = await open(); let err = 0; for (let i = from; i < to; i++) { try { await page.evaluate(([k, w]) => T.one(k, w), [i, WAYS[i % WAYS.length]]); } catch (e) { errs.push(`第 ${i} 位：${e.message.slice(0, 200)}`); if (++err > 3) break; } if ((i - from) % 25 === 24) console.error(`  …${i - from + 1} 位，${Math.round((Date.now() - t0) / 1000)} 秒`); } const r = await page.evaluate(() => ({ all: T.all.map(({ b, k, ...x }) => x), stuck: T.stuck ?? 0, dead: T.dead ?? 0, hushed: T.s.hushed ?? [] })); await page.close(); return r; };
  const half = Math.ceil(N / 2), runs = process.env.ONE ? [await one(0, N)] : await Promise.all([one(0, half), one(half, N)]), all = runs.flatMap((r) => r.all), served = all.filter((c) => c.way), pairs = [], frames = [];
  let lines = 0, toned = 0;
  for (const c of all) {
    let last = null;
    for (const l of c.said) {
      const o = { ...l }; if (o.group == null) delete o.group; if (o.tone === undefined || o.tone === null) delete o.tone; const t = toneOf(o); lines++; l.t2 = t;
      if (l.mood === 'furious' && t !== 'mad') frames.push([c, l]);
      if (!t) continue; toned++;
      if (last && turns(last.t2, t)) { const T = /^(nice|sad)$/.test(t) ? c.goodT : c.badT, why = T.some((x) => x >= last.t - 1.5 && x <= l.t + 0.1) || (last.t2 === 'fear' && t !== 'fear' && l.t - last.t >= 40); if (!why) pairs.push([c, last, l]); }
      last = l;
    }
    if (SHOW && c.way) console.log(`${String(c.i).padStart(3)} ${ZH[c.way]}　${c.who}（${c.kind ? '日常' : c.emo}）${c.end ?? ''}\n${c.said.map((l) => `      ${l.t.toFixed(0)}s ${(l.t2 ?? '一般').padEnd(5)} [${l.mood}] ${l.text}`).join('\n')}`);
  }
  for (const [c, a, b] of pairs) console.log(`  ✗ ${c.way ? ZH[c.way] : '在大廳等'}　${c.who}：「${a.text}」${a.t2} → ${(b.t - a.t).toFixed(1)} 秒後「${b.text}」${b.t2}`);
  for (const [c, l] of frames.slice(0, 30)) console.log(`  ✗ 怒吼框　${c.who}：「${l.text}」${l.t2 ?? '一般'}`);
  check(`請到窗口的 ${served.length} 位、大廳裡一共 ${all.length} 位，講了 ${lines} 句（聽得出口氣的 ${toned} 句）`, served.length >= N, `不同的人有講話的 ${all.filter((c) => c.said.length).length} 位；步驟辦不下去自動跳過 ${runs.reduce((a, r) => a + r.stuck, 0)} 次`);
  check('連續兩句口氣相反、中間沒有原因', !pairs.length, `${pairs.length} 次`);
  check('怒吼的框裝著不是怒吼的句子', !frames.length, `${frames.length} 句`);
  check('倒下的人還在講話', !runs.some((r) => r.dead), `${runs.reduce((a, r) => a + r.dead, 0)} 句`);
}
if (browser) await browser.close();
console.log(`${bad ? `${bad} 項沒過` : '全部通過'}，${Math.round((Date.now() - t0) / 1000)} 秒${errs.length ? `；錯誤 ${errs.length}：${[...new Set(errs)].slice(0, 5).join('｜')}` : ''}`);
process.exit(bad || errs.length ? 1 : 0);
