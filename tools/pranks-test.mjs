// 對同事惡搞、把東西分給同事（src/game/pranks.js）的檢查：章蓋額頭、隔玻璃、假髮、橘子、金庫門、差一塊錢。
// 遊戲時間自己推；預設同時一頁，約一分鐘。準星真的對到人、對到東西才按（跟玩家按 E 同一條路）。
// node tools/pranks-test.mjs [url]　ONLY=lines,stamp,glass,wig,give,vault,coin　PAR=2　SHOTS=資料夾 另外截圖（只截圖）
import { mkdirSync, readFileSync } from 'node:fs';
import { check, done, launch } from './notice-lib.mjs';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', SHOTS = process.env.SHOTS, all = ['lines', 'stamp', 'glass', 'wig', 'give', 'vault', 'coin'], only = (process.env.ONLY ?? all.join(',')).split(',');
const { open, close } = await launch(url, SHOTS); if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const setup = () => {
  const g = window.__game, T = window.T;
  T.look = (x, y, z) => { const P = g.player, c = g.camera.position, dx = x - P.pos.x, dz = z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(y - c.y, Math.hypot(dx, dz)); };
  T.face = (p) => { const h = p.getHeadPosition(g.camera.position.clone()); T.look(h.x, h.y - 0.02, h.z); };
  // 對準、看準星寫什麼、按 E。man：人；否則是場景裡的東西
  T.press = async (target) => { const aim = () => { if (target.getHeadPosition) T.face(target); else { const v = target.getWorldPosition(g.camera.position.clone()); T.look(v.x, v.y + (target.userData.up ?? 0), v.z); } }; for (let i = 0; i < 4; i++) { aim(); await T.go(0.1); } const l = document.querySelector('#hint')?.innerText?.replace(/\s+/g, ' ') ?? '', id = g.shift.hover?.id ?? null; g.player.onAction('use'); await T.go(0.1); return { id, l }; };
  T.empty = async () => { T.look(g.player.pos.x + 0.2, 3.4, g.player.pos.z - 1); for (let i = 0; i < 4; i++) await T.go(0.1); const id = g.shift.hover?.id ?? null; g.player.onAction('use'); await T.go(0.1); return id; };
  T.take = async (kind, o) => { const s = g.shift, a = s.branch.anchors; s.hover = null; const m = { stamp: a.stamp, reject_stamp: a.rejectStamp }[kind]; return T.press(m); };
  T.logs = (re) => g.shift.ledger.timeline.filter((e) => re.test(e.kind)).map((e) => `${e.kind}：${e.text}`);
  T.saidAll = () => T.said.map((x) => x.join('：'));
  T.near = (p, d = 0.9) => { const q = p.group.position, y = p.group.rotation.y; T.at(q.x + Math.sin(y) * d, q.z + Math.cos(y) * d); };
  T.hold2 = (k) => { const s = g.shift, a = s.branch.anchors; s.hover = { id: k, obj: k === 'stamp' ? a.stamp : a.rejectStamp }; g.player.onAction('use'); };
  T.bossOut = async () => { const s = g.shift, b = s.boss; s.bossWalker.path = []; s.bossState = 'patrol_wait'; b.group.position.set(-3.4, 0, 1.9); s.bossWalker.yaw = 0; await T.go(0.3); };
};
const start = async (q = '', view) => { const page = await open(q, view); await page.evaluate(setup); return page; };
const shot = async (page, name) => { if (!SHOTS) return; await page.evaluate(() => { const g = window.__game; g.shift.afterRender?.(g.renderer); g.renderer.render(g.scene, g.camera); }); await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: 'jpeg', quality: 86 }); };
const view = SHOTS ? { width: 1280, height: 720 } : undefined;

const G = {
  async lines() { // 每一句都有錄音
    const { SAY } = await import('../src/game/pranks-lines.js'), { textKey } = await import('../src/audio/voice-id.js'), man = JSON.parse(readFileSync(new URL('../public/voices/manifest.json', import.meta.url))), has = (v, t) => !!man[textKey(v, t)], none = [];
    const WHO = { see: ['f', 'm'], guard: ['guard'], vaultGuard: ['guard'], ppStamp: ['coworker'], ppWig: ['coworker'], ppGift: ['coworker'], vault: ['coworker'] }; let n = 0;
    for (const [k, L] of Object.entries(SAY)) for (const t of L) { n++; if (!(WHO[k] ?? ['boss']).some((v) => has(v, t))) none.push(`${k}：${t}`); }
    check(`惡搞的 ${n} 句都有錄音`, !none.length, none);
  },
  async stamp() {
    const page = await start('', view);
    for (const id of ['boss', 'coworker']) {
      const r = await page.evaluate(async (id) => {
        const s = await T.fresh(), p = id === 'boss' ? s.boss : s.coworker; if (id === 'boss') await T.bossOut(); T.hold2('reject_stamp'); const held = s.held?.kind; T.near(p, 0.95); T.said.length = 0; const a = await T.press(p); await T.go(0.7); return { a, held, marks: p._stamps.length };
      }, id); await shot(page, `蓋章-${id}`);
      const q = await page.evaluate(async (id) => { const s = __game.shift, p = id === 'boss' ? s.boss : s.coworker; await T.go(6); const said = T.saidAll(); await T.go(45); return { said, marks: p._stamps.length, seen: s.react.pranks.marks.get(p)?.seen.size, logs: T.logs(/stamp/), heat: s.bossHeat }; }, id);
      const n = await page.evaluate(async (id) => { const s = __game.shift, p = id === 'boss' ? s.boss : s.coworker; await T.go(110); return p._stamps.length; }, id);
      check(`退件章蓋${id === 'boss' ? '襄理' : '珮珮姐'}額頭：對得到、留得住、有人講話、有人看到`, r.a.id === id && /額頭/.test(r.a.l) && r.marks === 1 && q.marks === 1 && q.seen > 0 && q.said.some((x) => x.startsWith(id === 'boss' ? '林襄理' : '珮珮姐')), { ...r, ...q });
      check('兩分半以後他自己擦掉', n === 0, n);
    }
    check('蓋章：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async glass() {
    const page = await start('', view), r = await page.evaluate(async () => {
      const s = await T.fresh(), out = []; T.at(-6.9, 1.5); T.hold2('reject_stamp'); T.said.length = 0; const a = await T.press(s.boss); await T.go(3); out.push(a, s.boss._stamps.length);
      for (let i = 0; i < 2; i++) { T.face(s.boss); await T.go(0.2); g_throw(); await T.go(5); }
      return { out, said: T.saidAll(), logs: T.logs(/glass|throw_hit/), state: s.bossState };
      function g_throw() { __game.player.onAction('throw'); }
    }); await shot(page, '隔著玻璃');
    check('隔著玻璃蓋章、丟東西：襄理有反應，而且一次比一次兇', r.out[0].id === 'boss' && /玻璃/.test(r.out[0].l) && r.out[1] === 0 && r.said.filter((x) => x.startsWith('林襄理')).length >= 2 && r.logs.filter((x) => x.startsWith('boss_glass')).length >= 2, r);
    check('隔玻璃：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async wig() {
    const page = await start('', view);
    // 把假髮打下來、撿起來
    const get = (guest) => page.evaluate(async (guest) => {
      const s = await T.fresh(), b = s.boss; if (guest) { T.at(0.1, 1.15); await T.guest(); } await T.bossOut(); T.said.length = 0; const V = s.camera.position.clone().set(0, 0, 1); s.react.mayhem.bodies.hit?.(b, { dir: V, power: 1.4, zone: 'head' });
      let k = s.react.mayhem.bodies.pickups.find((q) => q.hat); if (!k) { const m = b.detachHeadwear(); const p = s.projectiles.spawn('hat', m.position.clone(), V.clone().set(0.4, 2, 0.8), { mesh: m, spin: 4, ttl: 45 }); k = { person: b, hat: true, back: true, p, at: s.react.mayhem.clock + 10, t: -1 }; s.react.mayhem.bodies.pickups.push(k); }
      await T.go(2.2); const m = k.p.mesh, q = m.position; T.at(q.x, q.z + 0.8); const a = await T.press(m); return { a, held: s.held?.kind, bald: b.headwear === null, floor: s.react.mayhem.bodies.pickups.length };
    }, guest);
    let r = await get(); await shot(page, '假髮-拿在手上'); check('掉在地上的假髮撿得起來', r.a.id === 'wig' && r.held === 'wig' && r.bald, r);
    let q = await page.evaluate(async () => { const s = __game.shift; await T.go(3); T.at(0.1, 1.15); const e = await T.empty(); await T.go(1); return { e, at: s.react.pranks.wig?.at, held: s.held?.kind ?? null, fringe: !!s.react.pranks.fringe?.parent, said: T.saidAll(), logs: T.logs(/wig/) }; }); if (SHOTS) await page.evaluate(() => { T.look(0, 1.3, -6); return T.go(0.2); }); await shot(page, '假髮-戴在自己頭上');
    check('戴在自己頭上', q.at === 'me' && !q.held && q.fringe && q.logs.some((x) => /wig_wear/.test(x)), q);
    q = await page.evaluate(async () => { const s = __game.shift; s.boss.group.position.copy(s.branch.anchors.bossOffice); s.bossState = 'office'; await T.go(80); return { wig: !!s.react.pranks.wig, bald: s.boss.headwear, logs: T.logs(/wig/), said: T.saidAll().filter((x) => /襄理/.test(x)), state: s.bossState, seen: s.react.pranks.seen?.size, cctv: Object.keys(s.cctv?.shots ?? {}) }; });
    check('戴太久，襄理自己走過來拿回去', !q.wig && q.bald === 'wig' && q.logs.some((x) => /wig_back/.test(x)), q);
    for (const who of ['boss', 'coworker', 'customer']) {
      r = await get(who === 'customer'); q = await page.evaluate(async (who) => { const s = __game.shift; let p = { boss: s.boss, coworker: s.coworker }[who]; if (who === 'customer') { T.at(0.1, 1.15); p = s.svc?.customer.person; } else T.near(p, 0.95); if (!p) return { none: true }; T.said.length = 0; const a = await T.press(p); await T.go(1.2); return { a, held: s.held?.kind ?? null, on: !!p._model.head.getObjectByName('borrowed_wig'), hw: s.boss.headwear, logs: T.logs(/wig/) }; }, who); await shot(page, `假髮-${who}`);
      const z = await page.evaluate(async () => { await T.go(6); return T.saidAll(); });
      check(`假髮${{ boss: '還給襄理', coworker: '戴到珮珮姐頭上', customer: '戴到客人頭上' }[who]}`, q.a?.id === who && !q.held && (who === 'boss' ? q.hw === 'wig' && z.some((x) => /先收著/.test(x)) : q.on), { ...q, z });
    }
    r = await get(); q = await page.evaluate(async () => { const s = __game.shift, b = s.react.pranks.shredBox; T.at(b.position.x + 0.1, b.position.z + 0.85); b.userData.up = 0.5; T.said.length = 0; const a = await T.press(b); await T.go(0.8); return { a }; }); await shot(page, '假髮-碎紙機');
    q = { ...q, ...(await page.evaluate(async () => { await T.go(5); const s = __game.shift; return { held: s.held?.kind ?? null, wig: !!s.react.pranks.wig, hw: s.boss.headwear, logs: T.logs(/wig/), said: T.saidAll() }; })) };
    check('假髮送進碎紙機：襄理光頭到下班', q.a.id === 'shredder' && !q.held && !q.wig && q.hw === null && q.logs.some((x) => /wig_shred/.test(x)), q);
    q = await page.evaluate(async () => { const s = await T.fresh(); return s.boss.headwear; }); check('下一班頭髮又回來了', q === 'wig', q);
    r = await get(); q = await page.evaluate(async () => { const s = __game.shift; T.at(0, 1.15); T.look(0, 1.6, -6); await T.go(0.2); __game.player.onAction('throw'); await T.go(24); return { wig: !!s.react.pranks.wig, hw: s.boss.headwear, floor: s.react.mayhem.bodies.pickups.length }; }); check('把假髮丟出去：最後還是回到他頭上', !q.wig && !q.floor && q.hw === 'wig', q);
    check('假髮：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async give() {
    const page = await start('', view); let r = await page.evaluate(async () => { const s = await T.fresh(); s.ledger.log('scene', '來賓於窗口停留十一分鐘', { who: '常客阿嬤', scene: 'regular_grandma', outcome: 'left_soft' }); await T.go(1.2); { const d = s.branch.anchors.playerSpot; T.at(d.x, d.z); T.look(0, 1.35, -1.6); await T.go(0.2); } const m = s.gift; if (!m) return { none: true }; return { at: m.position.toArray().map((x) => +x.toFixed(2)), d: +Math.hypot(m.position.x - s.player.pos.x, m.position.z - s.player.pos.z).toFixed(2) }; }); await shot(page, '橘子-在桌上');
    check('常客阿嬤那場戲之後，橘子真的在桌上', !!r.at, r);
    r = await page.evaluate(async () => { const s = __game.shift, a = await T.press(s.gift), held = s.held?.kind; T.said.length = 0; T.near(s.coworker, 0.95); const b = await T.press(s.coworker); await T.go(0.5); return { a, b, held, still: s.held?.kind ?? null }; }); await shot(page, '橘子-拿給珮珮姐');
    let q = await page.evaluate(async () => { const s = __game.shift; await T.go(3); const said = T.saidAll(), act = s.coworker.action; await T.go(4); await T.bossOut(); T.near(s.boss, 0.95); const c = await T.press(s.boss); await T.go(1); return { said, act, c, held: s.held?.kind ?? null, logs: T.logs(/share|gift/), mood: s.peipei.score }; }); await shot(page, '橘子-拿給襄理');
    check('一顆給珮珮姐、一顆給襄理，兩個人都有反應', r.a.id === 'orange' && r.held === 'orange' && r.b.id === 'coworker' && r.still === 'orange' && q.said.some((x) => x.startsWith('珮珮姐')) && q.c.id === 'boss' && !q.held && q.logs.some((x) => /share_peipei/.test(x)) && q.logs.some((x) => /share_boss/.test(x)), { ...r, ...q });
    q = await page.evaluate(async () => { const s = await T.fresh(); s.react.daily.oranges('阿嬤', 2); { const d = s.branch.anchors.playerSpot; T.at(d.x, d.z); } await T.press(s.gift); const L = [s.held?.kind ?? null]; for (let i = 0; i < 2; i++) { await T.empty(); L.push(s.held?.kind ?? null); } return { L, logs: T.logs(/gift_used/) }; });
    check('也可以自己剝來吃，兩顆吃完手才空', q.L.join() === 'orange,orange,' && q.logs.length === 2, q);
    check('橘子：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async vault() {
    const page = await start('', view), r = await page.evaluate(async () => { const s = await T.fresh(), v = s.react.pranks.vault; T.at(6.6, 3.3); v.userData.up = 1.15; T.said.length = 0; const L = []; for (let i = 0; i < 4; i++) { const a = await T.press(v); const w = v.userData.wheel.rotation.z; await T.go(3.4); L.push([a.id, a.l, +(v.userData.wheel.rotation.z - w).toFixed(2), document.querySelector('#toast,.toast')?.innerText ?? '']); } return { L, said: T.saidAll(), logs: T.logs(/vault/) }; }); await shot(page, '金庫門');
    check('金庫門推得到、轉盤會動、每一次不一樣', r.L.every((x) => x[0] === 'vault_door' && x[2] !== 0) && r.said.length >= 2 && r.logs.length === 2, r); check('金庫門：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async coin() {
    const page = await start('', view); let r = await page.evaluate(async () => { const s = await T.fresh(); s.scenes.flags.add('peipei_coin'); s.s.accuracy = 70; s.debugAudit?.(); if (s.phase !== 'audit') return { phase: s.phase, dbg: typeof s.debugAudit }; await T.go(9); const p = s.boss.group.position, at = [p.x, p.z].map((x) => +x.toFixed(2)); T.at(p.x + 1.7, p.z + 0.1); T.said.length = 0; const a = await T.press(s.boss), diff = s.s.cashDiff; await T.go(3.3); const b = s.boss, h = b.getHandPosition(s.camera.position.clone(), 1).y, low = b.getHeadPosition(s.camera.position.clone()).y; __game.player.onAction('quick:call'); __game.player.onAction('quick:call'); await T.go(0.1); return { diff, at, a, act: b.action, hand: +h.toFixed(2), head: +low.toFixed(2), still: s.phase, pp: s.coworker.group.visible }; }); await shot(page, '襄理撿一塊錢-蹲下');
    await page.evaluate(() => T.go(3.0)); await shot(page, '襄理撿一塊錢-拿給你');
    const q = await page.evaluate(async () => { await T.go(1.2); const s = __game.shift, logs = T.logs(/cash|coin/), note = s.s.cashNote; await T.go(3); for (let i = 0; i < 40 && !document.querySelector('.ending-card'); i++) { await T.go(0.5); await T.sleep(60); } const card = document.querySelector('.ending-card'), row = [...(card?.querySelectorAll('.rp-facts tr') ?? [])].map((x) => x.textContent).find((x) => x.startsWith('軋帳')) ?? '', text = ['.rp-desc', '.rp-memo', '.rp-log:not(.rp-help)', '.rp-more'].map((k) => card?.querySelector(k)?.textContent).join('｜') + row; return { logs, note, phase: s.phase, left: s.s.cashDiff, row, short: /還差.{0,6}|差的? ?\d+ ?元/.exec(text)?.[0] ?? null }; });
    if (SHOTS) { await page.evaluate(() => document.querySelector('.ending-card .rp-nice')?.scrollIntoView({ block: 'start' })); await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/日報-襄理給過一塊錢.jpg`, type: 'jpeg', quality: 88 }); }
    check('珮珮姐講過那段：差 1 元去找襄理，他蹲下去撿一塊錢給你', r.diff === 1 && r.a?.id === 'boss' && /差 1 元/.test(r.a.l) && r.act === 'stage_coin' && q.logs.some((x) => /boss_coin/.test(x)) && q.phase === 'ended', { ...r, ...q });
    check('蹲下去的時候手真的摸到地板、頭比櫃檯低；這時候按「不找了」不會讓他白撿', r.hand < 0.12 && r.head < 1.1 && r.still === 'audit', r);
    check('襄理給過那一塊錢：日報寫帳平，不會還差 1 元', q.left === 0 && /帳平/.test(q.row ?? '') && !q.short, q);
    r = await page.evaluate(async () => { const s = await T.fresh(); s.scenes.flags.delete('peipei_coin'); s.s.accuracy = 70; s.debugAudit?.(); return { deal: s.coin?.deal ?? null, diff: s.s.cashDiff, phase: s.phase }; }); check('沒聽過那段：照原本的', !r.deal && r.phase === 'audit', r);
    check('一塊錢：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
};
const queue = Object.keys(G).filter((k) => only.includes(k)); await Promise.all(Array.from({ length: +(process.env.PAR ?? 1) }, async () => { for (let k; (k = queue.shift());) await G[k]().catch((e) => check(`${k}：跑完`, false, e.message.slice(0, 400))); }));
await close(); done();
