// 「人記得剛剛發生的事」的其他檢查：塞 DM 有結果、按鍵有回應、存摺只有一本、廣播每班不同順序、長輩叫你的方式一致、感人段落安靜、老花眼鏡、珮珮姐幫忙看得到、「請問您哪位」不算兇。
// 台詞的心情和警察在 mood-test.mjs，對同事惡搞在 pranks-test.mjs，日報在 ending-test.mjs。
// node tools/memory-test.mjs [url]　ONLY=dm,keys,book,mic,calls,hush,specs,help,cold　PAR=2　SHOTS=資料夾
import { mkdirSync } from 'node:fs';
import { check, done, launch } from './notice-lib.mjs';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', SHOTS = process.env.SHOTS, all = ['dm', 'keys', 'book', 'mic', 'calls', 'hush', 'specs', 'help', 'cold'], only = (process.env.ONLY ?? all.join(',')).split(',');
const { open, close } = await launch(url, SHOTS); if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const view = SHOTS ? { width: 1280, height: 720 } : undefined;
const setup = () => {
  const g = window.__game, T = window.T; T.toasts = [];
  T.new = async () => { const s = await T.fresh(); if (!s.hud.tapped) { s.hud.tapped = true; const t = s.hud.toast.bind(s.hud); s.hud.toast = (x, ...a) => { T.toasts.push(x); return t(x, ...a); }; } T.toasts.length = 0; const d = s.branch.anchors.playerSpot; T.at(d.x, d.z); return s; };
  T.look = (x, y, z) => { const P = g.player, c = g.camera.position, dx = x - P.pos.x, dz = z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(y - c.y, Math.hypot(dx, dz)); };
  T.logs = (re) => g.shift.ledger.timeline.filter((e) => re.test(e.kind)).map((e) => `${e.kind}：${e.text}`);
  T.scene = async (id) => { const s = g.shift; s.playScene(id, { place: true }).catch(() => {}); for (let i = 0; i < 200 && !s.sceneplay; i++) await T.sleep(20); for (let i = 0; i < 80 && !s.sceneplay?.on; i++) await T.go(0.2); return !!s.sceneplay?.on; };
};
const shot = async (page, name) => { if (!SHOTS) return; await page.evaluate(() => { const g = window.__game; g.shift.afterRender?.(g.renderer); g.renderer.render(g.scene, g.camera); }); await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: 'jpeg', quality: 86 }); };
const G = {
  async dm(page) {
    const r = await page.evaluate(async () => { const o = {}; for (let i = 0; i < 14 && Object.keys(o).length < 4; i++) { const s = await T.new(); s.debugArch(['uncle', 'grandma', 'office', 'rich', 'auntie', 'student'][i % 6]); await T.go(1.5); T.toasts.length = 0; const n = s.react.pranks.gifts.length; __game.player.onAction('quick:dm'); await T.go(0.6); const m = s.react.pranks.gifts[n], z = m?.position.z; await T.go(4); const l = T.logs(/^dm/).at(-1) ?? ''; const k = /dm_sold/.test(l) ? '簽了' : /丟回來/.test(l) ? '揉掉' : /收進袋子/.test(l) ? '收下' : '退回'; o[k] ??= { moved: z < -0.2, shown: T.toasts.slice(), stay: !!m?.parent, z: +m?.position.z.toFixed(2) }; } { const s = await T.new(); s.debugArch('office'); await T.go(1.5); for (let i = 0; i < 2; i++) { s.ledger.log('dm', '塞 DM 給 A101，客客氣氣還給你'); s.react.pranks.dmShow(s.svc.customer, 0); await T.go(3); } const L = s.react.pranks.gifts.slice(-2); o.退回 = { moved: true, shown: T.toasts.slice(-2), stay: L.every((m) => m.parent), z: +L[1].position.z.toFixed(2) }; T.look(-0.5, 1.05, -0.1); await T.go(0.1); } return o; });
    await shot(page, 'DM退回來');
    check('塞 DM：紙真的推過去，而且看得到下場（至少三種）', Object.keys(r).length >= 3 && Object.entries(r).every(([k, x]) => x.moved && (x.shown.length || k === '簽了')) && (!r.退回 || r.退回.stay && r.退回.z > -0.1), r);
  },
  async keys(page) {
    const r = await page.evaluate(async () => { const s = await T.new(), P = __game.player, o = {}; for (const [k, a] of [['5', 'quick:shove'], ['4', 'quick:drawer']]) { T.toasts.length = 0; P.onAction(a); await T.go(0.3); o[k] = T.toasts.slice(); await T.go(1.5); } return o; });
    check('沒有客人按 5、按 4 偷吃餅乾：都有一句話', r[5].length === 1 && /餅/.test(r[4][0] ?? ''), r);
  },
  async book(page) {
    const r = await page.evaluate(async () => { const o = []; for (let i = 0; i < 30 && o.length < 3; i++) { const s = await T.new(), c = s.debugArch(['grandma', 'uncle', 'auntie', 'rich'][i % 4]); await T.go(1.5); if (!s.svc?.items.passbook || !c) continue; const n = () => s.dynamic.filter((m) => m.userData.interact?.id === 'passbook').length + s.projectiles.list.filter((p) => p.kind === 'passbook').length + (s.held?.kind === 'passbook' ? 1 : 0); let most = 0; for (let k = 0; k < 2; k++) { const m = s.dynamic.find((x) => x.userData.interact?.id === 'passbook'); if (!m) break; s.hover = { id: 'passbook', obj: m }; __game.player.onAction('use'); await T.go(0.2); if (s.held?.kind !== 'passbook') break; T.aim(k ? s.coworker : c.person); __game.player.onAction('throw'); await T.go(13, () => { most = Math.max(most, n()); }); } o.push({ most, end: n(), who: c.event.arch }); } return o; });
    check('存摺丟出去：櫃檯永遠只有一本', r.length >= 2 && r.every((x) => x.most <= 1), r);
  },
  async mic(page) {
    const r = await page.evaluate(async () => { const out = []; for (let k = 0; k < 3; k++) { const s = await T.new(), l = []; for (let i = 0; i < 5; i++) { for (let w = 0; w < 60 && !s.peipei.present; w++) await T.go(1); /* 珮珮姐不在座位時少兩則可選，剩三則裡兩則剛播過，第三則就只能重複：等她在才按 */ __game.player.onAction('quick:mic'); await T.go(9); } l.push(...s.react.notice.more.mics); out.push(l); } return out; });
    const same = (a, b) => a.filter((x, i) => x === b[i]).length; check('廣播：連上三班，同一個時候不會是同一則', r.every((l) => l.length >= 4) && same(r[0], r[1]) === 0 && same(r[1], r[2]) === 0, r.map((l) => l.join(' ')));
  },
  async calls(page) {
    const r = await page.evaluate(async () => { const o = {}; for (const [first, other] of [['少年仔', '妹妹'], ['妹妹', '少年仔']]) { const s = await T.new(), D = s.director; D.you = first; const L = ['少年仔，你東西掉了。', '妹妹你吃飯沒？', '你還好嗎？要不要我幫你打給家人？', '妹妹啊～幫阿嬤刷一下本子，看這個月老人年金進來了沒？', '少年仔～這台機器怎麼都不吐出來，我的存摺被吃掉了啦……'];
      o[first] = { fresh: D.fresh(L).filter((x) => x.startsWith(other)).length, said: L.map((text) => s.spoken.swap({ text, speaker: 'grandma', flow: /～/.test(text) })?.text ?? null) }; o[first].bad = o[first].said.filter((x) => x?.startsWith(other)).length; }
      const s = await T.new(); s.voice.say({ name: '阿嬤', speaker: 'grandma', text: '少年仔，你東西掉了。', person: s.crowd.list[0]?.person, tier: 'A' }); await T.go(4); o.you = s.director.you; return o; });
    check('長輩叫你：先聽到哪一種，這一班就都是那一種', r.少年仔.fresh + r.妹妹.fresh + r.少年仔.bad + r.妹妹.bad === 0 && r.you === '少年仔', r);
  },
  async hush(page) {
    const r = await page.evaluate(async () => { const o = {}; for (const id of ['widow_phone', 'engineer_8d']) { const s = await T.new(); const heard = []; const A = s.audio, was = A.play; A.play = function (n, x) { const quiet = this.hush && /^(snicker|laugh|claps|crowd_|cracker)/.test(n); if (/^(snicker|laugh|claps|crowd_|cracker)/.test(n)) heard.push([n, quiet]); return was.call(this, n, x); }; const on = await T.scene(id); await T.go(1); const hush = A.hush; const acts = new Set(); await T.go(28, () => { for (const c of s.crowd.list) if (/snicker|film/.test(c.person.action)) acts.add(c.person.action); }); A.play('snicker_1'); o[id] = { on, hush, loud: heard.filter((x) => !x[1]).length, acts: [...acts] }; delete A.play; A.play === was || (A.play = was); } const s = await T.new(); o.after = s.audio.hush;
      { const c = await T.guest(false); s.react.rage.add(c, 9, { prov: true }); await T.go(1); await T.scene('widow_phone'); await T.go(9); const yell = () => s.director.add({ name: 'A110', text: '就這樣？我還沒熱身欸！', person: c.person, speaker: `${c.voice}_mad`, tier: 'A', interrupt: false }).state; o.yell = { hush: s.audio.hush, mad: !!c.rage, quiet: yell() }; s.audio.hush = false; o.yell.usual = yell(); } return o; });
    check('感人的段落：旁邊正在發作的人也先閉嘴（平常照吼）', r.yell.hush && r.yell.quiet === 'dropped' && r.yell.usual !== 'dropped', r.yell);
    check('感人的段落：沒有竊笑、吃東西的聲音，也沒有人偷笑、錄影', r.widow_phone.on && r.widow_phone.hush && !r.widow_phone.loud && !r.widow_phone.acts.length, r);
    check('好笑的段落照樣有觀眾；換一班就恢復', !r.engineer_8d.hush && !r.after, { hush: r.engineer_8d.hush, after: r.after });
  },
  async specs(page) {
    const r = await page.evaluate(async () => { const s = await T.new(), on = await T.scene('last_one'), P = s.sceneplay; await T.go(2.5); return { on, specs: !!P?.c?.specs }; }); await shot(page, '老花眼鏡在頭上');
    const q = await page.evaluate(async () => { const s = __game.shift, P = s.sceneplay, h = P.c.person._model.head, g = h.children.at(-1), y0 = g.position.y; for (let i = 0; i <= 8; i++) P.c.specs(i / 8); return { y0, y1: g.position.y }; }); await shot(page, '老花眼鏡戴好');
    check('等到最後的先生：眼鏡真的在頭上，可以拉下來戴好', r.on && r.specs && q.y0 > 0.05 && Math.abs(q.y1) < 0.001, { ...r, ...q });
  },
  async help(page) {
    const r = await page.evaluate(async () => { const o = {}; const g = __game, C = g.camera.position;
      { const s = await T.new(), H = s.react.daily.help, D = s.react.notice.more; s.peipei.mood = 'warm'; let seen = 0, look = 0; const show = D.show.bind(D); D.show = (w, t) => { const ok = show(w, t); if (ok) seen++; return ok; }; const p = s.coworker, la = p.lookAt.bind(p); p.lookAt = (v) => { if (v === C) look++; return la(v); }; H.last = 'tip'; H.next = 0; H.n.queue = H.n.step = H.n.shoo = 9; H.aceOff = true; await T.go(40, () => { if (!H.n.treat) { H.next = 0; H.last = 'tip'; } }); o.treat = { log: T.logs(/pp_help_treat/), seen, look, n: { ...H.n }, free: H.free, st: s.peipei.state, gift: !!s.gift, away: s.peipei.playerAway }; D.show = show; p.lookAt = la; }
      { const s = await T.new(), H = s.react.daily.help, D = s.react.notice.more; let seen = 0; const show = D.show.bind(D); D.show = (w, t) => { const ok = show(w, t); if (ok) seen++; return ok; }; H.asked = null; Object.defineProperty(s.peipei, 'mood', { value: 'warm', configurable: true, writable: true }); s.boss.group.position.set(-3.6, 0, 2.2); s.bossWalker.path = []; s.bossState = 'patrol'; await T.go(9, () => { if (!H.n.boss) s.bossState = 'patrol'; }); o.boss = { log: T.logs(/pp_help_boss/), seen }; D.show = show; }
      return o; });
    check('珮珮姐給東西：鏡頭帶到她，她看你一眼', r.treat.log.length >= 1 && r.treat.seen >= 1 && r.treat.look >= 1, r.treat); check('她把襄理支開：當下看得到', r.boss.log.length === 1 && r.boss.seen >= 1, r.boss);
  },
  async cold() {
    const page = await open('&greet=on', view); await page.evaluate(setup);
    const r = await page.evaluate(async () => { const o = {}; for (const re of [/您哪位/, /快一點/]) for (let i = 0; i < 40; i++) { const s = await T.new(); s.react.greet.off = false; const c = s.debugArch(['office', 'uncle', 'auntie'][i % 3]); await T.go(0.6); const G = s.react.greet, k = G.on ? G.list.findIndex((x) => re.test(x[0])) : -1; if (k < 0) continue; G.pick(k); await T.go(3); o[re.source] = T.logs(/^(greet_|nice_snap)/); break; } return o; });
    check('「請問您哪位」說得很客氣：日報不寫「被你兇」；「快一點」才算兇', r.您哪位?.length === 1 && r.您哪位[0].startsWith('greet_cold') && r.快一點?.some((x) => x.startsWith('greet_rude')), r); await page.close();
  },
};
const list = only.filter((k) => G[k]); let i = 0;
await Promise.all(Array.from({ length: Math.min(+(process.env.PAR ?? 1), list.length) }, async () => { while (i < list.length) { const k = list[i++]; if (k === 'cold') { await G.cold(); continue; } const page = await open('', view); await page.evaluate(setup); try { await G[k](page); } catch (e) { check(`${k} 跑完`, false, e.message.slice(0, 400)); } if (page.errs.length) check(`${k}：沒有錯誤`, false, page.errs.slice(0, 2)); await page.close(); } }));
await close(); done();
