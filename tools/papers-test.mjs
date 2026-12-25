// 證件、單子、螢幕、存摺是不是同一個人：真的叫客人到窗口，照玩家看得到的東西一格一格比。
//   node tools/papers-test.mjs <網址> [--only=match,faults,desk,scam,weight,memory] [--seed=1] [--people=100]
//   match  一班 15 位，照遊戲自己的抽法叫人：外型和證件 0 筆矛盾、同一班 0 筆重名、沒瑕疵的 0 筆誤判、有瑕疵的剛好錯一個地方
//   faults 每一種瑕疵：蓋章以前不講、退件之後講得出是哪裡、有圈起來、他有反應；核准的話當場講沒看出來。好單子蓋退件：他當場開口、可以補救
//   desk   兩顆章中間按 E、常客每班同名、對手戲接著辦的業務、偽鈔只在客人拿現金進來的業務、換班清乾淨、台詞說的錢帳戶裡有
//   scam   「這筆要讓他辦嗎？」：兩個選項看得到、按得到；放著不選他不會走、點他本人不會替你選；選了什麼日報寫得出來；協銷不會自己跳
//   weight 判斷有重量：蓋章前字條不洩漏答案；放行詐騙之後 165 來電、本人（阿嬤是女兒）回來；錯退有後續；日報列出放行了哪一筆
//   memory 連玩五班，貼圖、幾何、JS 記憶體有沒有一直長
import { launch, openGame, reporter, args } from './play-kit.mjs';
const { opt, base } = args();
const ONLY = (typeof opt.only === 'string' ? opt.only : 'match,faults,desk,scam,weight,memory').split(','), SEED = +(opt.seed ?? 1), PEOPLE = +(opt.people ?? 100), R = reporter(), browser = await launch();
const url = base.endsWith('/') ? base : `${base}/`;

// 玩家會比的東西，寫成一張清單。回傳哪幾格對不起來（空的就是可以核准）
const CHECK = () => {
  const roc = (t) => { const [y, m, d] = String(t).split('/').map(Number); return (y > 1911 ? y - 1911 : y) * 10000 + m * 100 + d; };
  const HAN = '零壹貳參肆伍陸柒捌玖', UNIT = { 拾: 10, 佰: 100, 仟: 1000 };
  const value = (t) => { let all = 0, part = 0, d = 0; for (const ch of t.replace(/[圓元整]/g, '')) { if (HAN.includes(ch)) d = HAN.indexOf(ch); else if (UNIT[ch]) { part += d * UNIT[ch]; d = 0; } else if (ch === '萬') { all += (part + d) * 1e4; part = d = 0; } else if (ch === '億') { all += (part + d) * 1e8; part = d = 0; } } return all + part + d; };
  const num = (t) => { const s = String(t ?? '').replace(/（.*$/, ''); return Math.round((+s.replace(/[^\d.]/g, '') || 0) * (/萬/.test(s) ? 1e4 : 1)); };
  window.CK = { roc, value, num,
    // 本人看起來幾歲、是男是女
    see(c) { const L = c.person._look, elder = L.build === 'elder' || L.feature === 'elder' || c.voice === 'grandma'; return { sex: c.voice === 'm' ? 'm' : 'f', elder, young: c.born.archetype === 'student', skin: L.skin, hair: L.hair, hairColor: L.hairColor, glasses: L.accessories.has('glasses'), head: L.headwear }; },
    desk() { // 桌上的對不對
      const s = K.s, v = s.svc, p = v.who, d = v.docs, paper = v.paper, bad = [], today = roc('115/12/10'), id = !!v.items.idcard, c = d.card, amount = num(document.getElementById('taskTitle').textContent); // 右上角號碼單上的金額
      if (paper.name !== p.name) bad.push(id && paper.name[0] !== p.name[0] ? 'someone' : 'name');
      if (roc(paper.date) !== today) bad.push('date');
      if (paper.over) bad.push('over'); else if (paper.white) bad.push('white'); else if (paper.sum) { if (value(paper.words) !== num(paper.num)) bad.push('digits'); else if (num(paper.num) !== amount) bad.push('sum'); }
      if (id) {
        if (!['id', 'drive', 'arc'].includes(c.kind)) bad.push(c.kind);
        else {
          const me = CK.see(v.customer), like = me.sex === (c.photo.look.female ? 'f' : 'm') && c.photo.look.skin === v.customer.person._look.skin && c.photo.look.hairColor === v.customer.person._look.hairColor;
          if (c.name !== p.name) bad.push('other'); else if (!like) bad.push('photo');
          else if (c.birth !== p.birth) bad.push('year');
          if (c.until && roc(c.until) < today) bad.push('expired');
        }
      }
      return bad;
    },
  };
};
const open = async (o = {}) => {
  const G = await openGame(browser, { base: url, seed: SEED, ...o }); await G.page.evaluate(CHECK);
  await G.page.evaluate(() => { K.spy = () => { const s = K.s; if (s.__spy) return; s.__spy = true; const say = s.voice.say.bind(s.voice); K.said = []; s.voice.say = (x) => { const r = say(x); if (r) K.said.push({ t: K.t, who: x.person ?? null, name: x.name, text: x.text ?? x.group ?? x.key }); return r; }; }; K.spy(); });
  return G;
};
const done = async (G, name) => { const e = await G.page.evaluate(() => K.errors.slice()); R.check(`${name}：沒有程式錯誤`, !e.length && !G.page.jsErrors.length, [...e, ...G.page.jsErrors].slice(0, 3).join('｜')); await G.ctx.close(); };

const parts = {
  async match() {
    const G = await open(), out = { names: new Set(), nos: new Set(), bals: new Set(), n: 0, flawed: 0, shifts: 0, kinds: {}, wrong: [], look: [], dup: [], miss: [], money: [], book: [], people: {} };
    while (out.n < PEOPLE) {
      const r = await G.page.evaluate(async ([want, first]) => {
        if (!first) { await K.fresh(); K.calm(); } const s = K.s, F = s.deck.paper, rows = [], names = new Map(); s.nextArrival = 1e6;
        for (let i = 0; i < want; i++) {
          s.s.served = i; s.crowd.arrive(s.deck.draw({ late: i / want > 0.6, at: i / want })); s.debugCall({ safe: false }); const v = s.svc; if (!v) { rows.push({ none: true }); continue; }
          K.s.beforeRender(K.g.renderer); const c = v.customer, p = v.who, me = CK.see(c), row = { id: v.event.id, ev: v.event.who, arch: c.born.archetype, name: p?.name, fault: v.fault?.id ?? null };
          if (!p) { rows.push({ ...row, look: '沒有身分資料' }); continue; }
          const look = [], age = 115 - p.year, card = v.docs.card, seen = v.docs.seen, L = c.person._look;
          if (p.sex !== me.sex) look.push(`性別 ${p.sex}／${me.sex}`);
          if (me.elder && age < 60) look.push(`看起來是長輩，證件 ${age} 歲`); if (!me.elder && age > 72) look.push(`看起來不老，證件 ${age} 歲`);
          if (c.born.archetype === 'student' && !p.foreign && /學生/.test(v.event.who) && (age < 16 || age > 27)) look.push(`學生 ${age} 歲`);
          if (!v.fault && seen) { if (seen.skin !== L.skin) look.push('照片膚色不同'); if (seen.hairColor !== L.hairColor) look.push('照片髮色不同'); if (!/helmet|cap/.test(L.hair) && seen.hair !== L.hair) look.push(`照片髮型 ${seen.hair}／${L.hair}`); if (seen.accessories.has('glasses') !== L.accessories.has('glasses')) look.push('照片眼鏡不同'); if (seen.accessories.has('mask') || seen.accessories.has('sunglasses')) look.push('照片遮住臉'); if ((seen.feature ?? '') !== (L.feature ?? '')) look.push('照片臉上特徵不同'); }
          if (!v.fault && !seen && v.items.idcard) look.push('照片沒拍');
          if (c.voice === 'm' ? /long|bob|ponytail|bun/.test(L.hair) : /bald|combover|short|flat|spiky/.test(L.hair) || L.feature === 'stubble') look.push(`${c.voice === 'm' ? '男' : '女'}客人，外型是 ${L.hair}、${L.feature}`);
          const bal = v.acct.balance, has = CK.num(bal), out_ = /提|匯|繳|購/.test(v.event.biz ?? '') ? CK.num(v.event.amount) : 0, said = s.deck.book.spoken(v.event), pages = F.pagesOf(p, bal, v.event.who);
          const money = v.verdict || v.acct.brokeBully ? '' : has && has < Math.max(out_, said) ? `餘額 ${bal}，要 ${Math.max(out_, said)}` : '';
          const book = pages.at(-1).bal !== has || pages.some((q) => q.bal < 0) || pages.some((q, k) => k && pages[k - 1].bal + q.in - q.out !== q.bal) ? JSON.stringify(pages) : '';
          rows.push({ ...row, look: look.join('、'), bad: CK.desk(), dup: names.has(p.name) ? `${p.name}（${names.get(p.name)}、${v.event.who}）` : '', money, book, reg: !!v.event.reg, year: p.year, no: p.no, bal }); names.set(p.name, v.event.who);
          s.react.k.endService({}); s.crowd.remove(c); if (i % 5 === 4) await K.run(0.2);
        }
        return rows;
      }, [Math.min(15, PEOPLE - out.n), out.shifts === 0]);
      out.shifts++;
      for (const x of r) { if (x.none) continue; out.n++; out.names.add(x.name); out.nos.add(x.no); out.bals.add(x.bal); if (x.look) out.look.push(`${x.id} ${x.ev} ${x.name}：${x.look}`); if (x.dup) out.dup.push(x.dup); if (x.money) out.money.push(`${x.id} ${x.ev}：${x.money}`); if (x.book) out.book.push(`${x.id}：${x.book}`);
        if (x.reg) { const o = out.people[x.id] ??= x.name; if (o !== x.name) out.dup.push(`${x.id} 這一班叫 ${x.name}，上一班叫 ${o}`); }
        if (x.fault) { out.flawed++; out.kinds[x.fault] = (out.kinds[x.fault] ?? 0) + 1; if (x.bad?.length !== 1 || x.bad[0] !== x.fault) out.miss.push(`${x.id} ${x.name}：應該是 ${x.fault}，看到 ${x.bad}`); } else if (x.bad?.length) out.wrong.push(`${x.id} ${x.ev} ${x.name}：${x.bad}`); }
    }
    const say = (l) => `${l.length} 筆${l.length ? '　' + l.slice(0, 4).join('｜') : ''}`;
    console.log(`  ${out.n} 位、${out.shifts} 班、有瑕疵 ${out.flawed} 位 ${JSON.stringify(out.kinds)}`);
    R.check('姓名、證號、餘額都夠多種（至少 30）', PEOPLE < 60 || [out.names, out.nos, out.bals].every((x) => x.size >= 30), `姓名 ${out.names.size}、證號 ${out.nos.size}、餘額 ${out.bals.size}`); R.check('外型和證件的矛盾', !out.look.length, say(out.look)); R.check('同一班重名、常客換名字', !out.dup.length, say(out.dup)); R.check('沒瑕疵的誤判', !out.wrong.length, say(out.wrong)); R.check('有瑕疵的剛好錯那一個地方', !out.miss.length, say(out.miss));
    R.check('要領的、嘴上說的錢，帳戶裡有', !out.money.length, say(out.money)); R.check('存摺最後一筆＝螢幕餘額，而且一筆一筆加得起來', !out.book.length, say(out.book)); await done(G, '叫人');
  },
  async faults(half = null) {
    const G = await open({ touch: half === 1 }), all = await G.page.evaluate(() => { const F = K.s.deck.paper; return [...F.FORM.map((f) => ['form', f.id]), ...F.CARD.map((f) => ['card', f.id])]; });
    const list = all.filter((_, i) => half === null || i % 2 === half), bad = { early: [], wrong: [], mute: [], ok: [] };
    for (const [kind, id] of list) for (const stamp of ['reject_stamp', 'stamp']) {
      const r = await G.page.evaluate(async ([kind, id, stamp]) => {
        const s = K.s; if (s.svc) s.react.k.endService({}); K.empty(); s.s.served = 3; s.debugArch(null, { id: 'N08' }); K.spy(); await K.run(1.2); s.debugFault(kind, id); s.react.greet?.end?.(); K.s.beforeRender(K.g.renderer);
        const v = s.svc, c = v.customer; v.patience = 1; v.stepIndex = v.steps.indexOf('stamp'); s.hud.task(v); K.P.pos.set(0, 0, 1.05); const n0 = K.toasts.length; s.hover = { id: 'form', obj: v.items.form }; K.P.onAction('use'); await K.run(2);
        const leak = [...K.toasts.slice(n0).map((t) => t.text), document.getElementById('goalText').textContent, document.getElementById('pops').textContent].filter((t) => /不能收|不對的|這裡不對|退回去|塗改|過期|拿紅色/.test(t)), sees = CK.desk();
        if (s.look) s.deck.paper.drop(s); const n = K.toasts.length, m = K.said.length, a = s.branch.anchors; s.hover = { id: stamp, obj: stamp === 'stamp' ? a.stamp : a.rejectStamp }; K.P.onAction('use'); await K.run(0.4);
        s.hover = { id: 'form', obj: v.items.form }; K.P.onAction('use'); await K.run(0.9); const face = c.person._expression ?? c.person.expression; await K.run(0.6);
        const res = { leak, sees, told: K.toasts.slice(n).map((t) => t.text).filter((t) => /^[✓✗]/.test(t)), ring: !!v.docs.ring && !!s.look?.mark, state: v.flawState, step: s.step, wrong: v.fault.wrong }; await K.run(1.5);
        res.spoke = K.said.slice(m).filter((q) => q.who === c.person).map((q) => q.text); res.face = face; await K.run(1); return res;
      }, [kind, id, stamp]);
      const tag = `${id}${stamp === 'stamp' ? '（核准）' : ''}`;
      if (r.leak.length) bad.early.push(`${tag}：${r.leak[0]}`);
      if (r.sees.length !== 1 || r.sees[0] !== id) bad.wrong.push(`${tag}：看到 ${r.sees}`);
      if (!r.told.some((t) => t.includes(r.wrong)) || !r.ring || (stamp === 'reject_stamp' ? r.state !== 'done' || !/^✓/.test(r.told[0]) : !/^✗/.test(r.told[0]))) bad.ok.push(`${tag}：${JSON.stringify(r)}`);
      if (stamp === 'reject_stamp' && !r.spoke.length) bad.mute.push(tag);
    }
    const say = (l) => `${l.length} 種${l.length ? '　' + l.slice(0, 3).join('｜') : ''}`; console.log(`  ${half === 1 ? '手機' : '電腦'}：${list.map((x) => x[1]).join('、')}`);
    R.check('蓋章以前就公布答案', !bad.early.length, say(bad.early)); R.check('照玩家看得到的比，認得出是哪一種', !bad.wrong.length, say(bad.wrong)); R.check('蓋了章：講得出哪裡不對、圈起來', !bad.ok.length, say(bad.ok)); R.check('退對的時候他有開口', !bad.mute.length, say(bad.mute));
    // 好單子蓋退件：各種客人
    const calm = [], arch = half === 1 ? ['grandma', 'student', 'uncle', 'N01'] : ['auntie', 'office', 'accountant', 'rich', 'A03'];
    for (const who of arch) {
      const r = await G.page.evaluate(async (who) => {
        const s = K.s; if (s.svc) s.react.k.endService({}); K.empty(); s.s.served = 3; for (let i = 0; i < 20; i++) { /^[A-Z]/.test(who) ? s.debugArch(null, { id: who }) : s.debugArch(who); if (s.svc.customer.event.arch !== 'delivery') break; s.react.k.endService({}); K.empty(); } /* 外送員設定成被退件就走人，沒有機會補救，不拿他量 */ K.spy(); await K.run(1.2); s.react.greet?.end?.();
        const v = s.svc, c = v.customer; v.verdict = null; v.patience = 1; if (!v.steps.includes('stamp')) v.steps = ['id', 'stamp', 'give']; v.stepIndex = v.steps.indexOf('stamp'); v.scamPhone = false; s.hud.task(v); await K.run(0.4);
        let m = 0; const a = s.branch.anchors, n = K.toasts.length, go = async (id) => { s.hover = { id, obj: id === 'stamp' ? a.stamp : a.rejectStamp }; K.P.onAction('use'); await K.run(0.4); if (id !== 'stamp') m = K.said.length; /* 章蓋下去以後講的才算；拿章的時候他自己在碎念不算 */ s.hover = { id: 'form', obj: v.items.form }; K.P.onAction('use'); };
        const t0 = K.t; await go('reject_stamp'); await K.until(() => K.said.slice(m).some((q) => q.who === c.person), 3); const first = K.said.slice(m).find((q) => q.who === c.person), told = K.toasts.slice(n).map((t) => t.text), wait = first ? +(first.t - t0).toFixed(1) : null; await K.run(2.5);
        const goal = document.getElementById('goalText').textContent, step = s.step, held = s.held?.kind ?? null; if (s.svc !== v) return { who, first: first?.text, wait, told, gone: true };
        if (held) { s.hover = null; } await go('stamp'); await K.run(2); return { who, first: first?.text, wait, told, goal, step, after: s.svc === v ? s.step : '辦完' };
      }, who);
      if (!r.first || !r.told.some((t) => /單子沒有問題/.test(t)) || (!r.gone && (!/再蓋一次/.test(r.goal) || r.step !== 'stamp' || r.after === 'stamp'))) calm.push(JSON.stringify(r)); else console.log(`    ${who}：${r.wait} 秒「${r.first}」→ ${r.goal ?? '走了'}`);
    }
    R.check('好單子蓋退件：他當場開口、說得出怎麼補救、再蓋一次就過', !calm.length, calm.slice(0, 3).join('｜')); await done(G, half === 1 ? '瑕疵（手機）' : '瑕疵（電腦）');
  },
  async desk() {
    const G = await open(), r = await G.page.evaluate(async () => {
      const s = K.s, out = {}, B = s.deck.book; s.s.served = 3; s.debugArch(null, { id: 'N01' }); await K.run(1.5); s.react.greet?.end?.(); let v = s.svc; v.stepIndex = v.steps.indexOf('stamp'); s.hud.task(v); K.P.pos.set(0, 0, 1.05);
      // 兩顆章正中間
      const a = s.branch.anchors, m1 = a.stamp.getWorldPosition(new K.V()), m2 = a.rejectStamp.getWorldPosition(new K.V()), mid = m1.clone().lerp(m2, 0.5), look = async (q) => { K.look(q); await K.run(0.1); K.look(q); await K.run(0.07); };
      await look(mid.setY(mid.y + 0.06)); const n = K.toasts.length; out.midHover = s.hover?.id ?? null; K.P.onAction('use'); out.mid = K.toasts.slice(n).map((t) => t.text); out.tags = [...document.querySelectorAll('#pickStamp button')].filter((b) => getComputedStyle(b).display !== 'none' && b.style.visibility !== 'hidden').map((b) => b.textContent); out.midHeld = s.held?.kind ?? null;
      await look(m1.clone().lerp(m2, -0.12)); out.nearOk = s.hover?.id ?? null; await look(m1.clone().lerp(m2, 1.12)); out.nearNo = s.hover?.id ?? null;
      // 偽鈔：每種業務叫一次，看會不會抽到
      out.fake = {}; for (const [biz, amt] of [['提款', '30,000'], ['匯款', '12,000'], ['存款', '28,400'], ['繳費', '3,120'], ['換鈔', '6,000'], ['硬幣換鈔', '1,000'], ['外幣', '30,000']]) { s.debugArch(null, { id: 'N01' }); await K.run(0.4); v = s.svc; v.event = { ...v.event, biz, amount: amt }; v.steps = ['count', 'stamp', 'give']; v.stepIndex = 0; let n = 0; for (let k = 0; k < 14; k++) { v.fake = undefined; v.stepIndex = 0; s.minutes = 14 * 60 + 40; s.hover = { id: 'counter_machine', obj: null }; K.P.onAction('use'); K.P.onAction('useRelease'); if (/pending|shown/.test(v.fake)) n++; await K.until(() => !s.desk.busy, 6); if (v.fake === 'shown') out.jam = s.desk.cm.userData.ledText; if (s.svc !== v) break; v.patience = 1; } out.fake[biz] = n; }
      // 對手戲演完接著辦的
      out.jobs = {}; for (const [id, log] of [['ama_300k', ''], ['ama_300k', '改辦定期存款'], ['yu_2', ''], ['mule_4', ''], ['piggy', '八百三十七元'], ['hao_2', '']]) { const j = B.sceneJob(id, log); out.jobs[`${id}${log && '+'}`] = `${j.biz} ${j.amount} ${j.steps.join('>')} ${j.acct.balance}`; }
      return out;
    });
    R.check('停在兩顆章中間：寫清楚左右、不替他選', r.midHover !== 'stamp' && r.midHover !== 'reject_stamp' && r.mid.some((t) => /左邊是.*右邊是/.test(t)) && !r.midHeld && r.tags.length === 2, JSON.stringify([r.midHover, r.mid, r.tags]));
    R.check('往哪邊靠一點就對到哪一顆', r.nearOk === 'stamp' && r.nearNo === 'reject_stamp', `${r.nearOk}／${r.nearNo}`);
    R.check('偽鈔只在客人拿鈔票進來的業務', ['提款', '匯款', '硬幣換鈔', '外幣'].every((k) => r.fake[k] === 0) && ['存款', '繳費', '換鈔'].every((k) => r.fake[k] > 0), `各數 14 次，抓到幾次：${JSON.stringify(r.fake)}`);
    R.check('領三十萬的阿嬤：要點鈔、要把錢給她', /提款 300,000 id>count>stamp>give/.test(r.jobs.ama_300k) && /定期存款/.test(r.jobs['ama_300k+']), JSON.stringify(r.jobs));
    // 對手戲演完人還在窗口：單子、步驟、桌上的東西真的換掉
    const sc = await G.page.evaluate(async () => { const s = K.s; s.react.k.endService({}); K.empty(); s.debugArch(null, { id: 'N01' }); await K.run(0.5); const v = s.svc; v.event = B0(v.event); s.afterScene('ama_300k', ''); await K.run(0.3); function B0(e) { return { ...e, biz: '臨櫃業務', amount: '' }; } return { biz: v.event.biz, steps: v.steps.join('>'), sum: v.paper.num, cash: !!v.items.cash, form: !!v.items.form, screen: v.acct.balance }; });
    R.check('演完接著辦：單子、步驟、桌上的錢都換成那一件', sc.steps === 'id>count>stamp>give' && sc.sum === '300,000' && sc.form, JSON.stringify(sc));
    // 換班：常客同名、偽鈔字樣和「不找了」清掉
    await G.page.evaluate(() => { K.led = () => K.s.desk.cm.userData.ledText; document.getElementById('taskSteps').dataset.audit = '1'; document.querySelector('#kCall span').textContent = '不找了'; });
    const re = await G.page.evaluate(async () => { const names = []; for (let k = 0; k < 3; k++) { await K.fresh(); K.calm(); const s = K.s; if (!k) names.push(document.querySelector('#kCall span').textContent, K.led()); s.debugArch(null, { id: 'A03' }); names.push(s.svc.who.name, s.svc.customer.person._look.skin + s.svc.customer.person._look.hairColor); } return names; }).catch((e) => [String(e)]);
    R.check('換班：叫號鍵寫回「叫號」、點鈔機沒有留下「偽鈔?」', r.jam === '偽鈔?' && re[0] === '叫號' && re[1] === '0', `上一班最後顯示「${r.jam}」→ ${JSON.stringify(re.slice(0, 2))}`);
    R.check('常客每一班同一個名字、同一張臉', re[2] === re[4] && re[4] === re[6] && re[3] === re[5] && re[5] === re[7], JSON.stringify(re.slice(2))); await done(G, '桌上');
  },
  async scam(touch = null) {
    if (touch === null) { await parts.scam(0); await parts.scam(1); return; }
    const G = await open({ touch: !!touch }), pg = G.page, name = touch ? '手機' : '電腦';
    const begin = (id) => pg.evaluate(async (id) => { const s = K.s; if (s.svc) s.react.k.endService({}); K.empty(); s.s.served = 3; s.debugArch(null, { id }); await K.run(2); const v = s.svc; v.stepIndex = v.steps.indexOf('phone'); s.hud.task(v); K.P.pos.set(0, 0, 1.05); await K.until(() => s.react.halt.on, 4); window.__v = v; return { opts: [...document.querySelectorAll('#sceneSay .say')].map((b) => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { t: b.textContent, seen: r.width > 60 && r.x >= 0 && r.right <= innerWidth && r.y >= 0 && r.bottom <= innerHeight && b.contains(e) }; }), goal: document.getElementById('goalText').textContent, biz: v.event.biz }; }, id);
    const ids = await pg.evaluate(() => K.s.deck.events.filter((e) => e.cat === '關懷提問與阻詐').filter((e, i, l) => l.findIndex((x) => x.biz === e.biz) === i).slice(0, 2).map((e) => e.id));
    const a = await begin(ids[0]); if (process.env.SHOTS) await G.shot(`${process.env.SHOTS}/scam-${touch ? 'phone' : 'pc'}.png`);
    R.check(`${name}：兩個選項看得到、按得到，寫清楚各會怎樣`, a.opts.length === 2 && a.opts.every((o) => o.seen) && /讓他/.test(a.opts[0].t) && /擋下來/.test(a.opts[1].t) && /讓他辦嗎/.test(a.goal), JSON.stringify(a));
    const w = await pg.evaluate(async () => { const s = K.s, v = window.__v, n = s.ledger.timeline.length; await K.run(70); const still = s.svc === v && s.react.halt.on; s.hover = { id: 'customer', obj: v.customer.person }; K.P.onAction('use'); await K.run(1); return { still, tap: s.svc === v && s.step === 'phone', perf: s.s.perf, log: s.ledger.timeline.slice(n).filter((e) => e.who === `A${v.customer.number}`).map((e) => e.text) }; });
    R.check(`${name}：放著 70 秒不選，他還在、協銷還是 0；點他本人不會替你選`, w.still && w.tap && w.perf === 0, JSON.stringify(w));
    const go = async (i) => { await pg.evaluate(() => K.until(() => K.s.react.halt.on, 4)); if (touch) await G.I.press(`#sceneSay .say[data-i="${i}"]`); else await G.I.key(String(i + 1)); return pg.evaluate(async () => { const s = K.s, v = window.__v; await K.until(() => { const W = s.react.stall; if (W.open) W.pick(W.list.findIndex((x) => !x[4])); return s.svc !== v; }, 90); const no = `A${v.customer.number}`; return { asked: !!v.policeAsked, perf: s.s.perf, log: s.ledger.timeline.filter((e) => e.who === no && /^(scam|bad_ok)/.test(e.kind)).map((e) => `${e.kind}｜${e.text}`) }; }); };
    const no = await go(1); R.check(`${name}：選「先擋下來」：打了電話、錢留住、記在事件簿`, no.log.some((t) => /^scam_stopped/.test(t)) && !no.log.some((t) => /^bad_ok/.test(t)) && no.perf === 0, JSON.stringify(no));
    await begin(ids[1] ?? ids[0]); const yes = await go(0); R.check(`${name}：選「讓他辦」：記下來是你核准的`, yes.log.some((t) => /^bad_ok/.test(t)) && !yes.log.some((t) => /^scam_stopped/.test(t)) && yes.perf === 0, JSON.stringify(yes));
    // 等不下去走掉的人：協銷不會跳
    const left = await pg.evaluate(async () => { const s = K.s; K.empty(); s.debugArch(null, { id: 'N01' }); await K.run(1.5); s.react.greet?.end?.(); const v = s.svc; v.stepIndex = 0; v.patience = 0.02; v.warned = 4; await K.until(() => s.svc !== v, 30); return { gone: s.svc !== v, perf: s.s.perf }; });
    R.check(`${name}：等到走人，協銷不會自己跳`, left.gone && left.perf === 0, JSON.stringify(left));
    // 下班：日報寫得出兩筆各選了什麼，還有誰等不下去
    const paper = await pg.evaluate(async () => { K.s.endNow(); for (let i = 0; i < 40 && !document.querySelector('.ending-card'); i++) await K.run(0.2); return [...document.querySelectorAll('.ending-card li span')].map((x) => x.textContent); });
    const has = (l) => l.log.some((t) => paper.some((q) => q.replace(/^攔下/, '').replace(/(A\d+) \S+/, '$1').includes(t.split('｜')[1].replace(/^A\d+ /, '').slice(0, 12)))); R.check(`${name}：下班日報寫得出擋下來的、讓他辦的、等不下去的`, has(no) && has(yes) && paper.some((t) => /等不到，自己走了/.test(t)), JSON.stringify(paper));
    await done(G, `詐騙那一步（${name}）`);
  },
  async weight() {
    const G = await open({}), pg = G.page;
    const notes = await pg.evaluate(async () => { const s = K.s, note = () => document.getElementById('goalText').textContent, out = {}, E = s.deck.events;
      const at = async (id, st, served) => { if (s.look) s.deck.paper.drop(s); if (s.svc) s.react.k.endService({}); K.empty(); s.s.served = served; s.debugArch(null, { id }); await K.run(1.5); s.react.greet?.end?.(); const v = s.svc; v.fault = v.flaw = null; v.stepIndex = v.steps.indexOf(st); K.P.pos.set(0, 0, 1.05); await K.run(0.3); return v; };
      const walk = async (v) => { const l = [note()]; v.looked = true; await K.run(0.3); l.push(note()); return l; };
      out.first = await walk(await at('N01', 'stamp', 1)); out.clean = await walk(await at('N01', 'stamp', 2)); { const v = await at('N01', 'stamp', 2); s.debugFault('form', 'someone'); out.flaw = await walk(v); }
      const lend = E.find((e) => /借他收/.test(e.open ?? '') && (e.steps ?? []).includes('stamp')); out.lend = await walk(await at(lend.id, 'stamp', 2));
      const scam = E.find((e) => e.cat === '關懷提問與阻詐' && e.arch !== 'grandma'); await at(scam.id, 'phone', 2); s.hover = { id: 'stamp', obj: s.branch.anchors.stamp }; K.P.onAction('use'); await K.run(0.6); out.held = [s.held?.kind, note()]; return out; });
    R.check('第二位還是帶到底；第三位起，沒問題、有瑕疵、不該辦的，字條一字不差', /核准章/.test(notes.first[1]) && JSON.stringify(notes.clean) === JSON.stringify(notes.flaw) && notes.clean[1] === notes.lend[1] && !/拿【/.test(notes.clean[1]), JSON.stringify(notes));
    R.check('詐騙那筆拿起核准章：字條不會叫你打電話', notes.held[0] === 'stamp' && !/電話|話機|派出所|165/.test(notes.held[1]), JSON.stringify(notes.held));
    const back = (gma) => pg.evaluate(async (gma) => { await K.fresh(); K.calm(); const s = K.s; s.nextArrival = 1e6; s.minutes = 14 * 60 + 20; K.empty(); const e = s.deck.events.find((x) => x.cat === '關懷提問與阻詐' && (x.arch === 'grandma') === gma && x.amount); s.tutorialPicked = true; // 不然第一位會被換成教學的那位
      const c0 = s.crowd.arrive(e); s.debugCall({ safe: false }); await K.run(1.5); s.react.greet?.end?.(); const v = s.svc; v.stepIndex = v.steps.indexOf('phone'); await K.until(() => s.react.halt.on, 4); s.react.halt.pick(0); await K.run(1);
      const t0 = s.minutes, o = { who: v.who.name, no: c0.number, amt: e.amount, m0: K.toasts.length }; await K.until(() => s.crowd.list.some((x) => x.event.back), 200); const b = s.crowd.list.find((x) => x.event.back); o.after = +(s.minutes - t0).toFixed(1); if (!b) return o;
      o.back = { who: b.event.who, same: b.born.seed === c0.born.seed && b.number === c0.number, voice: b.voice }; o.toasts = K.toasts.slice(o.m0).map((t) => t.text ?? t); await K.until(() => b.state === 'waiting', 30); const said = s.director.heard; if (s.svc) s.react.k.endService({}); s.crowd.list.filter((x) => x !== b).forEach((x) => s.crowd.remove(x)); s.debugCall({ safe: false }); await K.until(() => s.svc?.arrived, 20); await K.run(2); s.react.greet?.end?.(); await K.run(6);
      const w = s.svc; o.call = { mine: w?.customer === b, name: w?.who?.name, biz: w?.event.biz, steps: w?.steps.join('>'), verdict: w?.verdict?.id ?? null, note: document.getElementById('goalText').textContent, said: [...said].includes(b.event.open) };
      const n = s.s.served; for (const id of ['keyboard', 'phone']) { s.hover = { id, obj: null }; K.P.onAction('use'); await K.run(1.2); o[id] = document.getElementById('goalText').textContent; } o.done = s.s.served - n; await K.run(3);
      document.querySelector('.ending-card')?.remove(); s.endNow(); for (let i = 0; i < 40 && !document.querySelector('.ending-card'); i++) await K.run(0.2); o.row = [...document.querySelectorAll('.rp-facts tr')].map((x) => x.textContent).find((t) => /不該放行/.test(t)); o.errors = K.errors.slice(); return o; }, gma);
    for (const gma of [false, true]) { const o = await back(gma); R.check(`放行詐騙（${gma ? '阿嬤' : '一般客人'}）：165 來電，十幾分鐘後${gma ? '女兒' : '本人'}回來找你，陪他查、打 165；日報寫哪一筆`, o.after >= 9.5 && o.after <= 15 && (gma ? o.back.who === '阿嬤的女兒' : o.back.same && o.call.name === o.who) && o.call.mine && o.call.verdict === null && o.done === 1 && o.toasts.some((t) => /165 來電/.test(t)) && o.row?.includes(o.who) && o.row.includes(o.amt), JSON.stringify(o)); }
    const wrong = await pg.evaluate(async () => { const out = []; for (const id of ['N01', 'office']) { await K.fresh(); K.calm(); const s = K.s; s.nextArrival = 1e6; s.s.served = 3; s.minutes = 14 * 60 + 20; K.empty(); for (let i = 0; i < 20 && (i === 0 || s.svc?.verdict); i++) s.debugArch(id === 'office' ? id : null, id === 'office' ? {} : { id }); /* 上班族有四成本來就不該辦，退件是對的：換一位沒問題的 */ await K.run(1.5); s.react.greet?.end?.(); const v = s.svc; v.fault = v.flaw = null; if (!v.steps.includes('stamp')) v.steps = ['stamp', 'give']; v.stepIndex = v.steps.indexOf('stamp'); await K.run(0.3); s.hover = { id: 'reject_stamp', obj: s.branch.anchors.rejectStamp }; K.P.onAction('use'); await K.run(0.6); s.hover = { id: 'form', obj: v.items.form }; K.P.onAction('use'); await K.run(2); const n = s.ledger.timeline.length; s.react.rage?.clear?.(); await K.until(() => s.ledger.timeline.slice(n).some((e) => /^(reject_note|complaint)$/.test(e.kind) && /單子|單據/.test(e.text)), 110); out.push([id, s.ledger.timeline.slice(n).filter((e) => /^(reject_note|complaint)$/.test(e.kind)).map((e) => e.text)]); } return out; });
    R.check('錯退好客人：之後有一句後果', wrong.every(([, l]) => l.some((t) => /單子|單據/.test(t))), JSON.stringify(wrong)); await done(G, '判斷的後果');
  },
  async memory() {
    const G = await open(), rows = [], cdp = await G.page.context().newCDPSession(G.page);
    for (let k = 0; k < 6; k++) {
      const row = await G.page.evaluate(async (first) => {
        if (!first) { await K.fresh(); K.calm(); } const s = K.s; s.nextArrival = 1e6;
        if (first) { // 表情和嘴型是全遊戲共用的一份、用到才載入：先全部載入一次，之後還會長的才是沒回收
          const A = s.debugArch('office') && s.svc.customer.person._atlas, g = new Set([...A.talkMouths, ...A.shoutMouths, ...[...A.expressions.values()].flatMap((x) => Object.values(x))].filter((x) => x?.isBufferGeometry)), old = s.svc.customer.person._model.mouth, keep = old.geometry;
          for (const x of g) { old.geometry = x; old.frustumCulled = false; K.draw(); } old.geometry = keep; window.__shared = g.size; const c = s.svc.customer; s.react.k.endService({}); s.crowd.remove(c); await K.run(0.5);
        }
        for (let i = 0; i < 10; i++) { s.crowd.arrive(s.deck.draw({ at: i / 10 })); s.debugCall({ safe: false }); await K.run(0.1); if (s.svc?.items.form) { s.hover = { id: 'form', obj: s.svc.items.form }; s.deck.paper.hold(s, s.svc); } K.draw(); const c = s.svc?.customer; s.react.k.endService({}); if (c) s.crowd.remove(c); await K.run(0.1); }
        K.empty(); await K.run(3); K.draw(); const m = K.g.renderer.info.memory; return { tex: m.textures, geo: m.geometries, shared: window.__shared, heap: 0 };
      }, k === 0);
      for (let n = 0; n < 2; n++) await cdp.send('HeapProfiler.collectGarbage'); row.heap = Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1e5) / 10; rows.push(row); // 先清掉垃圾再量，才是真的留著的
    }
    const a = rows[1], z = rows.at(-1); console.log(`  共用的表情嘴型 ${rows[0].shared} 個。每班 10 位（第 1～6 班）：貼圖 ${rows.map((x) => x.tex).join('、')}　幾何 ${rows.map((x) => x.geo).join('、')}　JS ${rows.map((x) => x.heap).join('、')} MB`);
    R.check('連玩五班記憶體不會一直長', z.tex - a.tex <= 3 && z.geo - a.geo <= 20 && z.heap - a.heap <= 6, `第 2 班到第 6 班：貼圖 ${z.tex - a.tex >= 0 ? '+' : ''}${z.tex - a.tex}、幾何 ${z.geo - a.geo >= 0 ? '+' : ''}${z.geo - a.geo}、JS ${(z.heap - a.heap).toFixed(1)} MB`); await done(G, '記憶體');
  },
};
for (const k of ONLY) { const [name, half] = k.split(':'); console.log(`【${name}${half ? ` ${half}` : ''}】`); await (name === 'faults' && !half ? (async () => { await parts.faults(0); await parts.faults(1); })() : parts[name](half === undefined ? null : +half)); }
await browser.close(); console.log(R.bad.size ? `${R.bad.size} 項沒過` : `全部通過（${R.ok} 項）`); process.exitCode = R.bad.size ? 1 : 0;
