// 三條線接在一起的檢查：防身用品 × 荒唐事件 × 來回對打 × 會跑的 1 元。
// 事件的人被打死要正常收場（不卡班次、不留下羊／零錢／神像）；羊和土地公打不死；搶匪看到你拿槍；東西飛回來時紅鍵不會開槍；
// 員警、推車不踩過地上的人；時鐘撥回去不會重複巡簽。每組自己一頁、同時跑。
// node tools/combo-test.mjs [url]    ONLY=robber,robwait,officers,goat,aim,coins,temple,boba,rocket,rally,clock,path,coinrun
import { chromium } from 'playwright-core';
import { fromSrc } from './from-src.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/', only = process.env.ONLY?.split(',');
const t0 = Date.now(), checks = [], errors = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const HELPERS = () => {
  const g = window.__game, V = g.player.pos.constructor;
  const T = window.T = {
    g, V,
    // 重開一班，指定出哪個事件
    async fresh(ev) {
      globalThis.__absurdForce = ev; g.startShift();
      for (let i = 0; i < 400; i++) { const s = g.shift; if (s.phase === 'shift' && s.absurd?.s === s && s.react.mayhem.weapons && s.react.mayhem.world?.ready) break; await new Promise((r) => setTimeout(r, 25)); }
      const s = this.s = g.shift; this.P = g.player; this.W = s.react.mayhem.weapons; this.A = this.W.after; this.C = s.react.mayhem.catches;
      this.said = []; const say = s.voice.say.bind(s.voice); s.voice.say = (o) => { this.said.push(`${o.name}：${o.text ?? o.group}`); return say(o); };
      s.errandCd = 1e9; s.introT = 0; this.P.guide = () => {}; this.P.pos.set(0, 0, 1.05); this.W.unlocked = true;
      s.police.patrols = []; g.advance(0.3);
    },
    E(n) { return this.s.absurd.find(n); },
    // 推時間到條件成立。客人離場有一段用真的計時器，每兩秒遊戲時間讓一點真的時間
    async until(f, max = 60) { for (let t = 0; t < max; t += 0.5) { if (f()) return true; if (this.s.phase === 'ended') return !!f(); g.advance(0.5, 0.05); if (t % 2 === 0) await new Promise((r) => setTimeout(r, 15)); } return !!f(); },
    async adv(sec) { for (let t = 0; t < sec; t += 1) { g.advance(Math.min(1, sec - t), 0.05); await new Promise((r) => setTimeout(r, 5)); } },
    look(q) { const P = this.P; const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); },
    fire(q, w) { this.W.debug('equip', w); this.look(q); g.advance(0.03, 0.03); this.look(q); this.W.debug('ready'); this.P.onAction('throw'); },
    // 站到打得到的地方：把旁邊每個方向試一遍，挑沒有家具、中間沒有人擋著的（貼在目標旁邊的不算擋）。找不到就等一下再找（有人正走過去）
    async stand(q, self, r, turn = 0) { // turn：從哪個方向開始找，剛才那個位置被人擋到就換一邊
      for (let n = 0; n < 20; n++) {
        const at = q(), L = [...g.shift.projectiles.targets.map((t) => t.person), ...this.s.absurd.extras().map((t) => t.person)].filter((p) => p !== self && p.group.visible).map((p) => p.group.position);
        for (const d of [r, r + 0.2, r + 0.4, r + 0.7]) for (let k = 0; k < 32; k++) {
          const a = 0.7 + (k + turn * 7) * Math.PI / 16, x = at.x + Math.sin(a) * d, z = at.z + Math.cos(a) * d;
          if (z > -1.4 || Math.abs(x) > 8 || g.branch.colliders.some((b) => x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3)) continue;
          const clear = L.every((p) => { const u = Math.max(0, Math.min((d - 0.4) / d, ((p.x - x) * (at.x - x) + (p.z - z) * (at.z - z)) / (d * d))); return Math.hypot(x + (at.x - x) * u - p.x, z + (at.z - z) * u - p.z) > 0.36; });
          if (clear) { this.P.pos.set(x, 0, z); return true; }
        }
        await this.adv(0.5);
      }
      const at = q(); this.noStand = { at: at.toArray().map((v) => +v.toFixed(2)), near: g.shift.crowd.list.filter((c) => c.pos.distanceTo(at) < 2).map((c) => [c.event?.who, c.state, +c.pos.x.toFixed(2), +c.pos.z.toFixed(2)]), blocks: g.branch.colliders.filter((b) => b.minX < at.x + 1.5 && b.maxX > at.x - 1.5 && b.minZ < at.z + 1.5 && b.maxZ > at.z - 1.5).map((b) => [b.minX, b.maxX, b.minZ, b.maxZ].map((v) => +v.toFixed(2))) };
      return false;
    },
    // 記下每一槍打到誰、為什麼打不出去（失敗時跟結果一起印出來）
    shot() { const W = this.W, L = this.W.last; return L ? `${L.at}${L.why ? '（' + L.why + '）' : ''}` : W.cur ? '沒開槍' : '手上沒武器'; },
    // 走到旁邊、對著頭開槍，打到倒
    async kill(c, ready = null) { // ready：站好、要開第一槍之前做什麼
      const log = [];
      for (let i = 0; i < 8 && !c.dead; i++) {
        const head = () => c.person.getHeadPosition(new V());
        if (c.state === 'at_window') this.P.pos.set(0, 0, 1.05); else if (!await this.stand(head, c.person, 1.1, i)) { log.push('四周都站不下'); continue; }
        ready?.(); ready = null; this.fire(head(), 'pistol'); log.push(this.shot()); g.advance(0.05, 0.05);
      }
      this.killLog = log; this.W.debug('equip', null); this.P.pos.set(0, 0, 1.05); return !!c.dead;
    },
    logs(re) { return this.s.ledger.timeline.filter((e) => re.test(e.kind)).map((e) => e.text); },
    out(n) { return this.s.absurd.history.filter((h) => h.name === n).map((h) => h.outcome).join(); },
    // 叫得到下一位嗎。叫到的那位可能剛好被槍聲嚇跑：再叫下一位。叫不到就把當時的樣子一起回報
    async callNext(not = null) {
      const s = this.s, p = s.police, ok = () => !!s.svc?.arrived && s.svc.customer !== not; let next = false; const log = [];
      for (let i = 0; i < 4 && !next; i++) {
        if (s.away) this.P.pos.set(0, 0, 1.05); // 奧客翻進櫃檯會把你推離座位（rage.js）：跟玩家一樣先走回來，不在座位按不到叫號
        if (!s.svc) this.P.onAction('quick:call'); next = await this.until(() => ok() || !s.svc, 30) && ok(); if (next) break;
        log.push({ 窗口: s.svc && [s.svc.customer.number, s.svc.customer.state, s.svc.customer.path.length], 階段: s.phase, 離開座位: s.away && [this.P.pos.x, this.P.pos.z].map((v) => +v.toFixed(2)), 奧客: s.ledger.timeline.filter((e) => /^rage/.test(e.kind)).map((e) => e.text).slice(-3), 字條: !!s.note?.name, 警察: [p.chasing, p.job?.type, p.officers.length, !!s.bail], 戲: s.sceneplay?.def?.id, 大廳: s.crowd.list.map((c) => c.number + c.state).join(' ') }); await this.adv(3);
      }
      return [next, next ? null : log];
    },
    // 事件清乾淨了、還能叫下一位
    async after(n) {
      const s = this.s; this.A.cops.state = 'idle'; this.A.cops.t = 1e9; // 這裡只看事件收場，不讓報警的員警來打斷
      const gone = await this.until(() => { this.A.cops.state = 'idle'; return !this.E(n); }, 90);
      const [next, stuck] = await this.callNext();
      return { out: this.out(n), gone, next, ...(stuck && { stuck }), phase: s.phase, ...(this.killLog?.length > 1 && { shots: this.killLog }) };
    },
    good(r) { return r.out === 'dead' && r.gone && r.next && r.phase === 'shift'; },
    // 大廳裡的人換成一般客人、站到指定的位置
    plain(c, x, z) { c.event = { ...c.event, arch: 'uncle', who: '大叔', emo: '不耐煩', protected: false }; this.s.react.traits.delete(c.person); Object.assign(c.person._look, { feature: null, kind: 'uncle' }); if (c.seat) { c.seat.taken = null; c.seat = null; } c.sit = 0; c.path = []; c.state = 'waiting'; c.pos.set(x, 0, z); return c; },
    layBodies(spots) { const L = this.s.crowd.list.filter((c) => c.state === 'waiting' && !c.abOwner).slice(0, spots.length); L.forEach((c, i) => { this.plain(c, ...spots[i]); this.A.hit({ kind: 'customer', customer: c, person: c.person }, { weapon: 'pistol', zone: 'head', dir: new V(1, 0, 0), at: c.pos.clone().setY(1.5), dmg: 2, power: 1.3 }); }); this.A.cops.state = 'idle'; g.advance(2, 0.05); return this.A.corpses.length; },
    // 一個點踩進地上哪個人的身體多深（公尺，沒踩到是 0）。身體當成從腳到頭的一條線、半寬 0.2
    into(p) { let d = 0; for (const c of this.A.corpses) { if (c.state !== 'floor') continue; const a = c.p.group.position, m = this.A.boxes && c.proxy.position, dx = (m.x - a.x) * 2, dz = (m.z - a.z) * 2, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))); d = Math.max(d, 0.2 - Math.hypot(a.x + dx * k - p.x, a.z + dz * k - p.z)); } return +Math.max(0, d).toFixed(2); },
  };
};
const jobs = [];
const group = (name, title, fn) => {
  if (only && !only.includes(name)) return;
  jobs.push((async () => {
    const page = await (await browser.newContext({ viewport: { width: 420, height: 260 } })).newPage(), rows = [];
    page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(`${name}: ${e.message} ${(e.stack ?? '').split('\n')[1] ?? ''}`); });
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load|AudioContext/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
    await fromSrc(page, base); await page.goto(base + '?shot=play&quality=low&absurd=none&new=1', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.absurd, null, { timeout: 90000 });
    await page.evaluate(HELPERS);
    try { await fn(page, (n, ok, info) => rows.push([n, !!ok, info])); } catch (e) { rows.push(['跑完', false, e.message.slice(0, 300)]); }
    await page.context().close();
    console.log(`\n[${title}]`);
    for (const [n, ok, info] of rows) { checks.push({ n, ok }); console.log(`${ok ? '  ✓' : '  ✗'} ${n}${info === undefined ? '' : '　' + (typeof info === 'string' ? info : JSON.stringify(info))}`); }
  })());
};

group('robber', '搶匪', async (page, check) => {
  const r = await page.evaluate(async () => {
    const out = {};
    await T.fresh('robber'); await T.until(() => T.E('robber')?.shouted, 30);
    T.W.debug('equip', 'pistol'); await T.adv(1.5); out.hands = T.E('robber').c.person.action;
    out.seated = await T.until(() => T.E('robber').c.state === 'waiting', 40);
    out.said = T.said.filter((x) => /也是來搶/.test(x)).length; out.log = T.logs(/robber_too/);
    // 看到槍之後照樣叫得到號、辦得完
    T.W.debug('equip', null); T.s.absurd.debugCall(T.E('robber').c); await T.adv(1); for (let i = 0; i < 6 && T.s.svc; i++) { T.s.absurd.k.advance(); T.g.advance(0.3); } await T.adv(2); out.served = T.out('robber');
    for (const when of ['rush', 'waiting', 'at_window']) {
      await T.fresh('robber');
      if (when === 'rush') await T.until(() => T.E('robber')?.shouted, 30); else await T.until(() => T.E('robber')?.c.state === 'waiting', 60);
      const c = T.E('robber').c; if (when === 'at_window') { T.s.absurd.debugCall(c); await T.adv(1); }
      out[when] = { dead: await T.kill(c), ...(await T.after('robber')), log: T.logs(/absurd_robber$/) }; out[when].ok = out[when].dead && T.good(out[when]);
    }
    return out;
  });
  check('看到你拿槍：舉手、問一句、自己去抽號碼牌坐好，只問一次', r.hands === 'hands_up' && r.seated && r.said === 1 && r.log.length === 1, [r.hands, r.said, r.log]);
  check('之後照樣叫號辦完', r.served === 'served', r.served);
  for (const w of ['rush', 'waiting', 'at_window']) check(`${{ rush: '喊搶劫', waiting: '等叫號', at_window: '在窗口' }[w]}的時候被打死：事件收場、叫得到下一位`, r[w].ok, r[w]);
});

// 等叫號前後的每一段都打死一次：事件收場、事件簿只寫一種結果、叫得到下一位；最後一次玩到結局
group('robwait', '搶匪等叫號時被打死', async (page, check) => {
  const r = await page.evaluate(async () => {
    const out = {}, WAY = {
      '坐著等': async () => {},
      '叫到號、正走過來': async (e) => { for (let i = 0; i < 40 && T.s.svc?.customer !== e.c; i++) { e.c.number = -1; if (!T.s.svc) T.P.onAction('quick:call'); await T.adv(1); } },
      '說不等了、還沒走': async (e) => { e.waitT = 171; T.g.advance(0.3, 0.05); },
      '警察正跑進來': async (e) => { e.use('alarm_btn'); await T.adv(3); },
      '補件後第二次等': async (e) => { T.s.absurd.debugCall(e.c); await T.adv(1); T.s.held = { kind: 'reject_stamp', mesh: { removeFromParent() {}, parent: null, traverse() {}, position: new T.V() } }; e.use('form'); T.s.held = null; await T.until(() => e.second && e.c.state === 'waiting', 140); },
    };
    for (const [name, go] of Object.entries(WAY)) {
      await T.fresh('robber'); T.A.cops.t = 1e9;
      await T.until(() => T.E('robber')?.c.state === 'waiting', 60);
      const e = T.E('robber'); await go(e); const c = e.c, state = c.state, gone = e.gone;
      // 直接打在他身上（不靠準星），這裡只看收場
      for (let i = 0; i < 4 && !c.dead; i++) T.A.hit({ kind: 'customer', customer: c, person: c.person }, { weapon: 'pistol', zone: 'head', dir: new T.V(0, 0, -1), at: c.person.getHeadPosition(new T.V()), dmg: 3, power: 1.3 });
      T.A.cops.state = 'idle'; await T.adv(4);
      const end = c.state, a = await T.after('robber'), log = T.logs(/^absurd_robber$/);
      out[name] = { state, gone, dead: !!c.dead, end, ...a, officers: e.officers.length, second: e.second, log, ok: !!c.dead && end === 'dead' && T.good(a) && log.filter((x) => /提前終止/.test(x)).length === 1 && !log.some((x) => /自行離去|未及辦理/.test(x)) && !e.officers.length };
    }
    // 打死之後把這一班玩完
    await T.fresh('robber'); await T.until(() => T.E('robber')?.c.state === 'waiting', 60);
    const c = T.E('robber').c; T.A.hit({ kind: 'customer', customer: c, person: c.person }, { weapon: 'pistol', zone: 'head', dir: new T.V(0, 0, -1), at: c.person.getHeadPosition(new T.V()), dmg: 3, power: 1.3 });
    T.A.cops.state = 'idle'; await T.adv(3); T.s.coinRuns = false; T.s.debugAudit(); await T.adv(2);
    for (let i = 0; i < 90 && T.s.phase !== 'ended'; i++) {
      T.A.cops.state = 'idle'; const q = T.s.coin?.mesh.position; if (!q) { await T.adv(1); continue; }
      const o = [[0, 0.7], [0.6, 0.5], [-0.6, 0.5], [0, 1.1], [0.8, 0], [-0.8, 0]][i % 6]; T.P.pos.set(q.x + o[0], 0, q.z + o[1]); T.look(q); T.g.advance(0.05); T.P.onAction('use'); await T.adv(1);
    }
    for (let i = 0; i < 100 && T.g.state() !== 'ending'; i++) await new Promise((q) => setTimeout(q, 50)); // 結局畫面用真的計時器
    const text = document.body.innerText; out.end = { state: T.g.state(), ending: T.g.ending, out: T.out('robber'), phase: T.s.phase, bad: /undefined|NaN|null/.test(text) };
    return out;
  });
  for (const [n, v] of Object.entries(r)) if (n !== 'end') check(`${n}：收場一次、紀錄不矛盾、叫得到下一位`, v.ok, v);
  check('打死之後照樣結算到結局', r.end.state === 'ending' && !!r.end.ending && r.end.out === 'dead' && !r.end.bad, r.end);
});

group('officers', '陪搶匪的員警', async (page, check) => {
  const r = await page.evaluate(async () => {
    await T.fresh('robber'); await T.until(() => T.E('robber')?.c.state === 'waiting', 60);
    const e = T.E('robber'), s = T.s, seats = () => s.branch.anchors.seats.filter((q) => q.taken?.p).length;
    e.use('alarm_btn'); const sat = await T.until(() => e.officers.every((o) => ['sit', 'stand'].includes(o.state)), 60), before = s.absurd.actors.size;
    const dead = await T.kill(e.c); T.g.advance(0.2);
    const now = { officers: s.police.officers.length, actors: s.absurd.actors.size, seats: seats(), present: s.police.present };
    await T.until(() => s.bail || s.phase === 'ended', 40);
    return { sat, before, dead, now, logs: T.logs(/^police_(visit|arrest)$/), ending: s.bail ? 'bail' : s.phase, out: T.out('robber') };
  });
  check('在他們面前開槍：同兩位員警直接來處理你，不會再冒出另外兩位', r.sat && r.before === 2 && r.dead && r.now.officers === 2 && r.now.actors === 0 && r.now.seats === 0 && r.now.present, r.now);
  check('當場帶走，搶匪事件也收場', r.ending === 'bail' && r.out === 'dead' && r.logs.length === 2, [r.ending, r.logs]);
});

group('goat', '山羊', async (page, check) => {
  const r = await page.evaluate(async () => {
    const out = { hit: {} };
    for (const w of ['whip', 'knife', 'pistol', 'shotgun']) {
      await T.fresh('goat'); await T.until(() => T.E('goat')?.c.state === 'waiting', 60); await T.adv(2);
      const e = T.E('goat'); const shots = [], stood = await T.stand(() => e.thing().at.clone(), null, 1.1); T.fire(e.thing().at.clone(), w); shots.push(T.shot()); T.g.advance(0.05, 0.05); // 站好、瞄準，一下就要打到
      T.W.debug('equip', null); T.P.pos.set(0, 0, 1.05);
      const gs = e.gs, there = !!e.goat.parent; T.A.cops.state = 'idle';
      const end = await T.until(() => { T.A.cops.state = 'idle'; return !T.E('goat'); }, 120);
      out.hit[w] = { gs, stood, ...(!stood && { why: T.noStand }), shots, there, end, out: T.out('goat'), owner: !e.c.dead, log: T.logs(/goat_loose/) };
    }
    for (const when of ['waiting', 'at_window', 'walkout']) {
      await T.fresh('goat'); await T.until(() => T.E('goat')?.c.state === 'waiting', 60);
      const e = T.E('goat'), c = e.c;
      if (when !== 'waiting') { T.s.absurd.debugCall(c); await T.adv(4); }
      if (when === 'walkout') { for (let i = 0; i < 6 && T.s.svc; i++) { T.s.absurd.k.advance(); T.g.advance(0.3); } await T.until(() => c.state === 'leaving_out', 10); }
      const dead = await T.kill(c, () => T.s.talk.say(c, '測試排隊', { delay: 1.5 })), res = await T.after('goat'); out.ghost = (out.ghost ?? 0) + T.said.filter((x) => /測試排隊/.test(x)).length; out[when] = { dead, ...res, goat: !!e.goat.parent, knot: !!e.knot, log: T.logs(/absurd_goat/) };
      out[when].ok = dead && res.gone && res.next && !out[when].goat && !out[when].knot && (when === 'walkout' ? res.out === 'served' : res.out === 'dead');
    }
    return out;
  });
  check('排隊中的台詞，人倒了就不會再講', r.ghost === 0, r.ghost);
  for (const [w, x] of Object.entries(r.hit)) check(`${w} 打到羊：打不死，馬上暴衝，衝完離場`, x.gs === 'rampage' && x.there && x.end && x.out === 'angry' && x.owner, x);
  for (const w of ['waiting', 'at_window', 'walkout']) check(`${{ waiting: '牽羊的人等叫號', at_window: '牽羊的人在窗口', walkout: '辦完牽羊出門' }[w]}時被打死：羊自己離場、叫得到下一位`, r[w].ok, r[w]);
});

group('aim', '準星對著誰就打到誰', async (page, check) => {
  const r = await page.evaluate(async () => {
    const out = {};
    for (const [name, off, guarded] of [['旁邊站一般人', true, false], ['旁邊站弱勢的人', true, true], ['一般人真的擋在前面', false, false]]) for (const touch of [false, true]) {
      await T.fresh('none'); const L = T.s.crowd.list.filter((c) => c.state === 'waiting' && !['elder'].includes(c.person._look.build)).filter((c) => !T.A.protects({ kind: 'customer', customer: T.plain(c, c.pos.x, c.pos.z), person: c.person })), [a, b] = L, rest = T.s.crowd.list.filter((c) => c !== a && c !== b);
      T.plain(a, 0, -7.2); T.plain(b, off ? b.person.radius + 0.01 : 0, -6.6); for (const o of rest) o.pos.set(-7, 0, -12); T.P.isTouch = touch;
      if (guarded) b.event = { ...b.event, protected: true };
      // 前面那位手舉高：手垂在旁邊或拿著號碼牌的時候，手臂真的會擋在準星上
      for (let i = 0; i < 12; i++) { a.person.setAction('idle'); b.person.setAction('hands_up'); T.g.advance(0.05, 0.05); } T.P.pos.set(0, 0, -4.4); const q = a.person.getHeadPosition(new T.V()); q.x = 0; q.y -= 0.62; T.fire(q, 'pistol'); // 瞄後面那位的腰（肩膀、手臂比較寬，瞄高了真的會被擋到），前面那位站在準星旁邊，身體剛好沒碰到（判定範圍有碰到）
      out[`${name}（${touch ? '手機' : '電腦'}）`] = { want: off ? '後面那位' : '前面那位', got: a.wpHp < 2 ? '後面那位' : b.wpHp < 2 ? '前面那位' : '沒有人', shot: T.shot() };
    }
    return out;
  });
  for (const [n, x] of Object.entries(r)) check(`${n}：打到${x.want}`, x.got === x.want, x);
});

group('coins', '倒零錢的人', async (page, check) => {
  const r = await page.evaluate(async () => {
    const out = {};
    for (const when of ['in', 'tip', 'waiting', 'at_window']) {
      await T.fresh('coins'); const e = (await T.until(() => T.E('coins')?.c, 20), T.E('coins'));
      if (when === 'in') await T.until(() => e.c.pos.z > -12, 30); else if (when === 'tip') await T.until(() => e.phase === 'tip' && e.poured > 60, 40); else await T.until(() => e.c.state === 'waiting', 90);
      if (when === 'at_window') { T.s.absurd.debugCall(e.c); await T.adv(1); }
      const dead = await T.kill(e.c); let into = 0, d;
      for (let i = 0; i < 400 && T.E('coins'); i++) { T.A.cops.state = 'idle'; T.g.advance(0.05, 0.05); d = T.into(e.cart.position); if (e.phase === 'done') into = Math.max(into, d); if (i % 20 === 0) await new Promise((q) => setTimeout(q, 5)); }
      const res = await T.after('coins'); out[when] = { dead, ...res, live: e.sea.live, cart: !!e.cart.parent, slick: T.s.absurd.slick.patches.length, into, log: T.logs(/absurd_coins/) };
      out[when].ok = dead && T.good(res) && !e.sea.live && !out[when].cart && !out[when].slick;
    }
    // 推車收走的路上躺著人：頂到旁邊，不是穿過去
    await T.fresh('coins'); const e = (await T.until(() => T.E('coins')?.c.state === 'waiting', 90), T.E('coins'));
    e.waitT = 119.9; await T.until(() => e.phase === 'gather', 20); const p = e.cart.position; T.layBodies([[p.x + 0.7, p.z - 2.2], [2.4, -11.5]]);
    let into = 0; for (let i = 0; i < 900 && T.E('coins'); i++) { T.g.advance(0.05, 0.05); if (e.phase === 'done') into = Math.max(into, T.into(e.cart.position)); }
    out.push = { into, gone: !T.E('coins'), bodies: T.A.corpses.length };
    return out;
  });
  for (const w of ['in', 'tip', 'waiting', 'at_window']) check(`${{ in: '推車進門', tip: '正在倒', waiting: '等叫號', at_window: '在窗口' }[w]}時被打死：零錢和推車都收走、叫得到下一位`, r[w].ok, r[w]);
  check('推車出去的路上躺著人：頂到旁邊，不穿過去', r.push.gone && r.push.into === 0 && r.push.bodies === 2, r.push);
});

group('temple', '土地公', async (page, check) => {
  const r = await page.evaluate(async () => {
    const out = { god: {} };
    await T.fresh('temple'); await T.until(() => T.E('temple')?.c.state === 'waiting', 60); const e = T.E('temple');
    T.s.absurd.debugCall(e.c); await T.adv(2);
    for (const w of ['whip', 'knife', 'pistol', 'shotgun']) {
      await T.until(() => !T.s.react.mayhem.bodies.busy(T.s.boss) && T.s.boss.group.visible, 12);
      const n = e.turned, b = T.A.staffN?.boss ?? 0; T.P.pos.set(-0.3, 0, 1.05); T.A.cops.state = 'idle'; T.fire(e.thing().at.clone(), w); T.g.advance(0.4, 0.05);
      out.god[w] = { turned: e.turned - n, boss: (T.A.staffN?.boss ?? 0) - b, statue: !!e.statue.parent, keeper: !e.c.dead && (e.c.wpHp ?? 2) === 2 };
    }
    out.log = T.logs(/temple_turn/);
    for (const when of ['waiting', 'at_window', 'walkout']) {
      await T.fresh('temple'); await T.until(() => T.E('temple')?.c.state === 'waiting', 60); const q = T.E('temple');
      if (when !== 'waiting') { T.s.absurd.debugCall(q.c); await T.adv(2); }
      if (when === 'walkout') { for (let i = 0; i < 6 && T.s.svc; i++) { T.s.absurd.k.advance(); T.g.advance(0.3); } await T.until(() => q.c.state === 'leaving_out', 10); }
      const dead = await T.kill(q.c); T.g.advance(1); const stay = !!q.statue.parent; const res = await T.after('temple');
      out[when] = { dead, stay, ...res, statue: !!q.statue.parent, log: T.logs(/absurd_temple$/) }; out[when].ok = dead && stay && res.gone && res.next && !out[when].statue && res.out === (when === 'walkout' ? 'served' : 'dead');
    }
    return out;
  });
  for (const [w, x] of Object.entries(r.god)) check(`${w} 打土地公：轉彎打到襄理，神像和廟公沒事`, x.turned === 1 && x.boss === 1 && x.statue && x.keeper, x);
  for (const w of ['waiting', 'at_window', 'walkout']) check(`${{ waiting: '廟公等叫號', at_window: '廟公在窗口', walkout: '廟公辦完要走' }[w]}時被打死：神像自己離場、叫得到下一位`, r[w].ok, r[w]);
});

group('boba', '珍奶工程師', async (page, check) => {
  const r = await page.evaluate(async () => {
    const out = {}, call = async () => { await T.fresh('boba'); await T.until(() => T.E('boba')?.on, 40); T.E('boba').use('phone'); await T.until(() => T.E('boba').eng?.group.position.z > -11.5, 30); return T.E('boba'); };
    let e = await call(); const c = e.engC, dead = await T.kill(c), log0 = T.logs(/wp_kill/); T.g.advance(3, 0.05); const body = T.A.corpses.some((k) => k.p === c.person); T.A.callGuard(true);
    const carted = await T.until(() => { T.A.cops.state = 'idle'; return T.A.corpses.length === 0 && !T.A.job; }, 90);
    out.kill = { dead, body, carted, log0, actors: T.s.absurd.actors.size, ended: await T.until(() => { T.A.cops.state = 'idle'; return !!T.out('boba'); }, 120), out: T.out('boba'), log: T.logs(/absurd_boba/), ...(await T.after('boba')) };
    e = await call(); const h = e.engC, shots = []; for (let i = 0; i < 4 && h.wpHp === undefined; i++) { T.P.pos.set(h.pos.x + 0.8, 0, h.pos.z + 0.8); const ch = h.person.getHeadPosition(new T.V()); ch.y -= 0.4; T.fire(ch, 'pistol'); shots.push(T.shot()); if (h.wpHp === undefined) await T.adv(0.6); } /* 他在走路，路過的人可能替他擋下來：沒打到他就再瞄一次 */ T.W.debug('equip', null); T.P.pos.set(0, 0, 1.05);
    out.hurt = { hp: h.wpHp, shots, dead: !!h.dead, left: await T.until(() => !e.eng, 40), ...(await T.after('boba')) };
    return out;
  });
  check('工程師被打死：有屍體、警衛收得走、機器噴到珍珠用完就收場', r.kill.dead && r.kill.body && r.kill.carted && r.kill.actors === 0 && r.kill.ended && r.kill.out === 'dry' && r.kill.gone && r.kill.next && /工程師服務提前終止/.test(r.kill.log.join()), r.kill);
  check('工程師挨一槍沒倒：自己跑掉，事件照樣收場', r.hurt.hp === 1 && !r.hurt.dead && r.hurt.left && r.hurt.gone && r.hurt.next, r.hurt);
});

group('rocket', '辦公椅火箭', async (page, check) => {
  const r = await page.evaluate(async () => {
    const out = [];
    for (const [who, arch] of [['退休阿伯', 'uncle'], ['退休老師', 'office'], ['抱小孩的媽媽', 'auntie'], ['外籍移工', 'student'], ['大叔', 'uncle']]) {
      await T.fresh('none'); const s = T.s, K = s.absurd.rocket, c = T.plain(s.crowd.list.find((x) => x.state === 'waiting'), 6.9, -7.2);
      c.event = { ...c.event, who, arch }; for (const o of s.crowd.list) if (o !== c) o.pos.x = Math.min(o.pos.x, 3);
      K.use('ab:ext'); T.P.pos.set(6.9, 0, -3.6); K.pos.set(6.9, 0, -3.6); K.use('ab:chair'); K.vel.set(0, 0, 0); T.P.yaw = 0;
      let hit = false; K.thrust = true; for (let i = 0; i < 120; i++) { T.g.advance(1 / 60, 1 / 60); hit ||= s.react.mayhem.bodies.busy(c.person); } K.thrust = false;
      out.push({ who, hit, d: +K.pos.distanceTo(c.pos).toFixed(2) });
    }
    return out;
  });
  for (const x of r) check(x.who === '大叔' ? '一般客人照樣撞飛' : `${x.who}：椅子自己煞住`, x.who === '大叔' ? x.hit : !x.hit && x.d > 0.6, x);
});

group('rally', '對打 × 武器', async (page, check) => {
  const r = await page.evaluate(async () => {
    const out = {}, span = () => document.querySelector('#tThrow span').textContent, step = (f, sec, each) => { for (let t = 0; t < sec; t += 1 / 60) { if (f()) return true; each?.(); T.g.advance(1 / 60, 1 / 60); } return !!f(); };
    const start = async () => { // 窗口一位會接的客人，丟印章，馬上換手槍
      for (let i = 0; i < 6; i++) { await T.fresh('none'); const s = T.s; s.police.call = () => {}; s.debugArch('uncle', { who: '開計程車的大哥' }); await T.until(() => s.svc?.arrived, 20); await T.adv(1); T.P.pos.set(0, 0, 1.05); const c = s.svc.customer; c.person.setAction('idle'); T.C.force = true; s.debugThrow('stamp', c); if (step(() => T.C.seq?.stage === 'hold', 2)) { T.W.debug('equip', 'pistol'); T.W.debug('ready'); return c; } } return null; };
    // 一路按：按得太早（蓄力就開始按）也不會開槍，字變「接！」時按才接得到
    let c = await start(); const W = T.W, C = T.C; out.verb = span(); step(() => C.seq.stage === 'windup', 2); T.g.advance(1 / 60); const sh = W.shots;
    if (span() !== '接！') { T.P.onAction('throw'); } out.early = W.shots - sh;
    let cue = 0; const press = () => { W.debug('ready'); if (span() === '接！') { cue++; T.P.onAction('throw'); } };
    step(() => (C.seq?.rally ?? 0) >= 2, 8, press); out.rounds = C.seq?.rally; out.shots = W.shots - sh; out.cue = cue;
    // 按著不放（連發）飛回來的整段都不開槍；東西落地後也要放開重按
    c = await start(); step(() => T.C.seq.stage === 'windup', 2); T.g.advance(1 / 60); const h0 = T.W.shots; T.W.trigger = true; step(() => T.C.seq?.result, 3, () => T.W.debug('ready')); T.g.advance(1, 1 / 60); out.held = T.W.shots - h0; out.hitMe = T.C.stats.backHit; T.W.debug('ready'); T.look(c.person.getHeadPosition(new T.V())); T.P.onAction('throw'); out.again = T.W.shots - h0; out.back = span();
    // 對打到一半把他打死：轟回去飛在路上、他又接住、又蓄力
    out.cut = {};
    for (const st of ['returned', 'reach', 'hold', 'windup']) {
      c = await start(); step(() => T.C.seq?.rally >= 1 && T.C.seq.stage === st, 6, () => { T.W.debug('ready'); if (span() === '接！') T.P.onAction('throw'); });
      const at = T.C.seq?.stage; T.A.hit({ kind: 'customer', customer: c, person: c.person }, { weapon: 'pistol', zone: 'head', dir: new T.V(0, 0, -1), at: c.person.getHeadPosition(new T.V()), dmg: 2, power: 1.3 });
      const left = T.C.acts.length; T.g.advance(3, 1 / 60); T.A.cops.state = 'idle'; const [next, stuck] = await T.callNext(c);
      out.cut[st] = { at, dead: !!c.dead, left, acts: T.C.acts.filter((q) => q.c === c).length, label: span(), cue: document.getElementById('catchCue')?.style.display, log: T.logs(/^catch_back$/).filter((x) => x.includes(T.s.react.nameOf(c))), next, ...(stuck && { stuck }) }; // 只看他的：轟回去的印章還在飛，後面的人可能接住、另外記一筆
    }
    return out;
  });
  check('拿著槍也能接、能對打；按太早不會開槍', r.verb !== '接！' && r.early === 0 && r.rounds >= 2 && r.shots === 0, [r.verb, r.early, r.rounds, r.shots]);
  check('按著連發：飛回來那段不開槍，之後要重新按才開', r.held === 0 && r.again === 1 && r.back === r.verb, [r.held, r.again, r.back]);
  for (const [st, x] of Object.entries(r.cut)) check(`對打到「${{ returned: '你轟回去、還在飛', reach: '他伸手要接', hold: '他又接住', windup: '他又要丟' }[st]}」時打死他：收乾淨、記一筆、叫得到下一位`, x.at === st && x.dead && !x.left && !x.acts && x.label === r.verb && x.cue === 'none' && x.log.length === 1 && x.next, x);
});

group('clock', '15:29 重複 × 巡簽', async (page, check) => {
  const r = await page.evaluate(async () => {
    await T.fresh('clock'); const s = T.s; s.bossTimer = 1e9; /* 襄理剛好出來巡視就不會撥鐘（遊戲照設計略過），這裡要他在辦公室 */ s.police.patrols = [15 * 60 + 1, 15 * 60 + 19]; s.minutes = 15 * 60 + 0.9; s.absurd.plan[0].at = 1e9; T.s.absurd.active.length = 0; s.absurd.plan[0].started = false;
    await T.until(() => s.minutes >= 15 * 60 + 27.9, 260); await T.until(() => s.bossState === 'office' && !s.bossWalker.moving, 20); const boss = s.bossState; s.absurd.plan[0].at = 0; const at = [], n0 = T.logs(/^police_patrol$/).length;
    let last = s.minutes, back = 0; await T.until(() => { if (s.minutes < last - 0.5) { back++; at.push(+(s.minutes - 900).toFixed(1)); } last = s.minutes; return s.phase !== 'shift'; }, 120);
    return { n0, n1: T.logs(/^police_patrol$/).length, back, at, boss, phase: s.phase, left: s.police.patrols.length, officers: s.police.officers.length };
  });
  check('時鐘撥回去幾次，巡簽沒有多來，最後關得了門', r.back >= 2 && r.n1 === r.n0 && r.n0 >= 1 && r.phase !== 'shift', r);
});

group('path', '走位：屍體、收屍推車、員警', async (page, check) => {
  const r = await page.evaluate(async () => {
    const out = {}, s0 = () => T.s;
    // 員警進門到櫃檯的路上、要站的位置都躺著人
    await T.fresh('none'); out.bodies = T.layBodies([[-3.4, -10.2], [-2.2, -7.2], [-1.6, -4.6], [0.4, -5.6], [1.2, -2.2]]); let into = 0, worst = null, here = false;
    s0().police.inspect(() => { here = true; }, { spots: [new T.V(0.6, 0, -5.6), new T.V(1.7, 0, -6.3)] });
    for (let i = 0; i < 900 && !here; i++) { T.g.advance(1 / 30, 1 / 30); for (const o of s0().police.officers) { const d = T.into(o.group.position); if (d > into) { into = d; worst = o.group.position.toArray().map((v) => +v.toFixed(2)); } } }
    out.police = { here, into, worst, at: s0().police.officers.map((o) => o.group.position.toArray().map((v) => +v.toFixed(1))) };
    // 警衛推車收人：車和人不踩過還躺著的其他人，也不撞員警
    await T.fresh('none'); T.layBodies([[-3, -9.4], [-1, -4.4], [2.2, -4.6], [3.4, -7.4], [5.2, -10.6]]); T.A.callGuard(true); let g = 0, c = 0, t = 0;
    for (; t < 150 && (T.A.job || T.A.corpses.length); t += 1 / 30) { T.A.cops.state = 'idle'; T.g.advance(1 / 30, 1 / 30); const j = T.A.job, skip = j?.target; const L = T.A.corpses; T.A.corpses = L.filter((k) => k !== skip); g = Math.max(g, T.into(s0().guard.group.position)); if (T.A.cart?.visible) c = Math.max(c, T.into(T.A.cart.position)); T.A.corpses = L; }
    out.cart = { left: T.A.corpses.length, kept: T.A.count.kept, guard: g, cart: c, sec: +t.toFixed(0) };
    return out;
  });
  check('員警繞過地上的人，要站的地方躺著人就站旁邊', r.bodies === 5 && r.police.here && r.police.into === 0, r.police);
  check('警衛推車收完 5 位，沒有踩過還沒收的人', r.cart.left === 0 && r.cart.kept === 5 && r.cart.guard <= 0.05 && r.cart.cart <= 0.05, r.cart);
});

for (const seed of [1, 2]) group('coinrun', `會跑的 1 元（種子 ${seed}）：大廳有屍體、零錢、珍奶`, async (page, check) => {
  const r = await page.evaluate(async (seed) => {
    const nav = await import('/src/scene/nav.js'), pass = { minX: 8.24, maxX: 8.52 };
    await T.fresh('coins,boba'); const s = T.s, g = T.g, P = T.P; s.absurd.begin('boba'); await T.until(() => T.E('coins')?.phase === 'spilled' && T.E('boba')?.on, 60); await T.adv(12);
    let a = seed; const R = Math.random; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const bodies = T.layBodies([[-4, -4.6], [-1.6, -3.4], [1.4, -4.2], [3.8, -5], [0, -11.6]]), sea = T.E('coins').sea.live; s.coinRuns = true; s.debugAudit(); const c = s.coin?.mesh.position; let bad = 0;
    for (let i = 0; i < 74 * 30 && s.coin; i++) {
      const to = nav.routeTo(g.branch.colliders, pass, P.pos, s.coin.run.pos.clone()), dx = to.x - P.pos.x, dz = to.z - P.pos.z, d = Math.hypot(dx, dz) || 1; T.look(c); P.autoTarget = null;
      P.stick = { x: (dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) / d, y: (dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw)) / d };
      if (Math.hypot(c.x - P.pos.x, c.z - P.pos.z) < 2.4) { g.advance(1 / 60, 1 / 60); if (s.hover?.id === 'coin') { P.onAction('use'); P.onAction('useRelease'); } else if (s.hover?.id) bad++; }
      g.advance(1 / 30, 1 / 30);
    }
    P.stick = { x: 0, y: 0 }; Math.random = R; return { bodies, sea, caught: !s.coin, left: +s.auditT.toFixed(0), blocked: bad, log: T.logs(/^cash_/) };
  }, seed);
  check('用走的追得到', r.bodies === 5 && r.sea > 0 && r.caught && /長腳/.test(r.log.join()), r);
});

await Promise.all(jobs);
console.log(`\n${errors.length ? '✗' : '✓'} 沒有 JS 錯誤　${errors.slice(0, 6).join('\n')}`);
await browser.close();
const bad = checks.filter((c) => !c.ok);
console.log(`${checks.length - bad.length}/${checks.length} 通過，${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
if (bad.length || errors.length) { console.log(bad.map((c) => c.n).join('；')); process.exit(1); }
