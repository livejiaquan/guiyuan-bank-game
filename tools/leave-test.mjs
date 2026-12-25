// 事情做到一半就換班，上一班的東西不能留在場上（單據、外送員、阿嬤的橘子、飛出去的印章……）。
// 收尾常常是「幾秒後再收」，計時器跟著那一班走，換班就不跑了。這裡讓每一件事剛發生就下班，按「再上一班」，
// 再比對同一個物件還在不在：第一次乾淨換班會留下來的（分行、武器）不算，防身用品和特效那一組共用的也不算。
//   node tools/leave-test.mjs [網址]  --device=pc,phone  --seed=1  --only=辦完一位（情境名字）
import { args, launch, openGame, reporter } from './play-kit.mjs';

const { opt, base } = args(), t0 = Date.now(), R = reporter(), errs = [];
const S = {
  收班前最後一秒辦完一位: async (G) => { await guest(G); return () => K.s.react.k.endService({}); }, // 回傳的函式：下班之後、結局畫面出來之前才做
  請客人去2號: async (G) => { await guest(G); const id = await ev(G, () => K.aim('shove_sign')); if (!id) throw new Error('點不到「請洽 2 號」'); await G.I.use(); await G.run(0.1); },
  丟出核准章: async (G) => { await guest(G); if (!(await ev(G, () => K.aim('stamp')))) throw new Error('點不到核准章'); await G.I.use(); await G.run(0.3); await ev(G, () => K.aimAway()); await G.I.fire(); await G.run(0.3); },
  外場幫完一個人: async (G) => { await ev(G, async () => { K.s.debugErrand('line_cutter'); await K.run(0.3); const e = K.s.errand; K.P.pos.copy(e.stop); K.look(e.spot.clone().setY(1.3)); await K.run(0.2); }); await G.I.use(); await G.run(0.3); if (await ev(G, () => !!K.s.errand)) throw new Error('外場那個人沒有點到'); },
  外場的人還站在那裡: async (G) => { await ev(G, async () => { K.s.debugErrand('line_cutter'); await K.run(0.5); }); },
  阿嬤送的橘子: async (G) => { await ev(G, async () => { K.s.debugErrand('line_cutter'); const e = K.s.errand, was = e.def; e.def = { ...was, thanks: true }; await K.run(0.3); K.P.pos.copy(e.stop); K.look(e.spot.clone().setY(1.3)); await K.run(0.2); }); await G.I.use(); await ev(G, () => K.until(() => K.s.gift, 100)); if (!(await ev(G, () => !!K.s.gift))) throw new Error('橘子沒有送來'); },
  外送員走到一半: async (G) => { await ev(G, async () => { K.s.peipei.debug('delivery'); await K.run(3); }); },
  飲料剛放上櫃檯: async (G) => { await ev(G, async () => { K.s.peipei.debug('delivery'); await K.until(() => K.s.peipei.bag, 40); await K.run(1); }); if (!(await ev(G, () => !!K.s.peipei.bag))) throw new Error('飲料沒有送到'); },
  客人正在蓋自己的章: async (G) => { await ev(G, async () => { K.s.react.rage.off = false; for (let i = 0; i < 6; i++) { if (K.s.svc) K.s.react.k.endService({}); await K.run(1); await K.guest(i < 4 ? 'uncle' : 'delivery'); /* 一般人一半機率自己蓋章，外送員每次都蓋 */ await K.until(() => K.s.svc?.arrived, 14); const c = K.s.svc?.customer; if (await K.until(() => { if (K.s.svc) K.s.svc.patience = 1; /* 不讓他等不及：一催就不蓋了 */ return c?.person.action === 'stage_seal'; }, 14)) { await K.run(0.4); if (c.person.action === 'stage_seal') return; /* 蓋到一半等不及、改問還要多久的不算，換下一位 */ } } }); if (!(await ev(G, () => K.s.svc?.customer.person.action === 'stage_seal'))) throw new Error('六位客人都沒有自己蓋章'); },
  會計把東西擺回櫃檯: async (G) => { await guest(G, 'accountant'); await ev(G, async () => { K.s.debugThrow('ticket'); await K.run(3); }); },
  警察追到一半: async (G) => { await ev(G, async () => { K.s.police.pursue(2, '測試'); await K.until(() => K.ch.on, 25); await K.run(2); }); },
  對手戲演到一半: async (G) => { await ev(G, async () => { K.s.playScene('know_who_i_am', { place: true }); await K.until(() => K.s.sceneplay?.on, 40); await K.run(5); }); },
};
const ev = (G, f, x) => G.page.evaluate(f, x), guest = (G, arch) => ev(G, async (a) => { await K.guest(a); await K.until(() => K.s.svc?.arrived, 14); await K.run(1); if (!K.s.svc?.arrived) throw new Error('叫不到客人'); }, arch);

const LIB = () => {
  const g = K.g ?? window.__game, name = (o) => { let id = o.userData?.interact?.id ?? o.name ?? ''; if (!id) o.traverse?.((c) => { id ||= c.userData?.interact?.id ?? c.name ?? ''; }); let n = 0; o.traverse?.(() => n++); const p = o.position; return `${o.type}「${id}」（${n} 個零件，在 ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}${o.visible ? '' : '，看不見'}）`; };
  const all = () => new Set([...g.scene.children, ...g.camera.children, ...K.s.branch.interact]);
  // 整頁共用的（防身用品、特效、丟東西）：從那幾組往下找得到的都算自己人
  const shared = () => { const out = new Set(), done = new Set(), walk = (o, d) => { if (!o || typeof o !== 'object' || done.has(o) || d > 6) return; done.add(o); if (o.isObject3D) { out.add(o); return; } if (ArrayBuffer.isView(o)) return; for (const [k, v] of o instanceof Map ? o : Object.entries(o)) if (!/^(s|shift|react|branch|scene|camera|m|audio|voice|hud|player)$/.test(k)) walk(v, d + 1); if (o instanceof Set) for (const v of o) walk(v, d + 1); }; walk(K.M, 0); walk(K.s.projectiles, 0); walk(g.player, 0); return out; };
  // 場上有幾樣東西（在場的人、桌上正在辦的那一份不算；整頁共用的也要算）
  const count = () => {
    const s = K.s, skip = new Set([...s.crowd.list.map((c) => c.person), ...s.police.officers].map((p) => p.group)), by = {}; let n = 0; for (const o of [...s.dynamic, ...(s.leaving ?? [])]) skip.add(o);
    for (const [where, l] of [['場景', g.scene.children], ['鏡頭', g.camera.children], ['可以點的', s.branch.interact]]) for (const o of l) { let q = o; while (q && !skip.has(q)) q = q.parent; if (q) continue; n++; const k = `${where} ${name(o).replace(/（.*/, '')}${o.geometry?.type ?? ''} ${name(o).match(/（(\d+) 個零件/)[1]} 個零件`; by[k] = (by[k] ?? 0) + 1; }
    return { n, by };
  };
  window.L = { count, keep: null, mark() { this.was = all(); }, left() { const now = all(), sh = shared(), was = [...this.was].filter((o) => now.has(o)); if (!this.keep) { this.keep = new Set(was); return null; } const bad = was.filter((o) => !this.keep.has(o) && !sh.has(o)); for (const o of bad) this.keep.add(o); /* 只算這一次新留下的 */ return bad.map(name); } };
};
// 事情剛做完那一刻就收班（襄理開除那條路），再按畫面上的「再上一班」
async function change(G, late) {
  await ev(G, async (f) => { L.mark(); K.s.endNow('fired'); if (f) { await K.run(0.9); eval(`(${f})()`); L.mark(); } await K.until(() => K.g.state() === 'ending', 30); window.__old = K.s; document.getElementById('again')?.scrollIntoView({ block: 'center' }); }, typeof late === 'function' ? late.toString() : null);
  await G.I.press('#again'); const ok = await ev(G, async () => { for (let i = 0; i < 100 && K.s === window.__old; i++) await K.wait(50); await K.ready(); K.calm(); await K.run(0.5); return K.s !== window.__old; });
  if (!ok) throw new Error('按「再上一班」沒有開始新的一班'); return ev(G, () => L.left());
}

const browser = await launch();
await Promise.all(String(opt.device ?? 'pc,phone').split(',').map(async (device) => {
  const G = await openGame(browser, { base, seed: +(opt.seed ?? 1), touch: device === 'phone' }), zh = device === 'phone' ? '手機' : '電腦';
  await ev(G, LIB); await change(G); // 第一次：什麼都沒做，記下本來就會留著的
  for (const [name, f] of Object.entries(S)) {
    if (opt.only && !String(opt.only).split(',').includes(name)) continue;
    let left; try { left = await change(G, await f(G)); } catch (e) { R.fail(`${zh}　${name}`, `沒有測到：${e.message.split('\n')[0]}`); await change(G).catch(() => {}); continue; }
    R.check(`${zh}　${name}，馬上換班`, !left.length, left.length ? `上一班留下 ${left.length} 樣：${left.slice(0, 4).join('、')}` : '');
  }
  if (!opt.only || /字幕/.test(opt.only)) { // 上一班最後一句話：字幕、對話框、聲音都不能跟進新的一班
    const HOW = {
      話講到一半: () => { K.s.director.reset(); K.s.voice.say({ text: '上一班最後一句話，講得很長很長很長。', name: '你', tier: 'A' }); },
      音檔還沒抓到: () => { K.s.director.reset(); const v = K.s.voice, b = v.buffer; v.buffer = (k) => K.wait(700).then(() => b.call(v, k)); K.s.playScene('know_who_i_am', { place: true }); return K.wait(300).then(() => { K.s.voice.say({ group: 'cust_angry', index: 0, speaker: 'm', name: '客人', person: K.s.crowd.list[0]?.person, tier: 'A' }); v.buffer = b; }); },
      排隊等著講: () => { K.s.director.reset(); for (const n of ['一', '二', '三']) K.s.voice.say({ text: `上一班排隊的第${n}句。`, name: '廣播', tier: 'A' }); },
      對手戲演到一半: async () => { K.s.playScene('know_who_i_am', { place: true }); await K.until(() => K.s.sceneplay?.on, 40); await K.run(5); },
    };
    for (const [how, f] of Object.entries(HOW)) for (const end of ['走到結局再上一班', '直接重開']) {
      await ev(G, `(async () => { await (${f})(); })()`); await G.run(0.4);
      await ev(G, () => { const s = K.s, d = s.director; window.__was = [...d.q, d.cur].filter(Boolean); window.__sub = document.getElementById('subText').textContent.trim(); window.__say = []; const v = K.s.voice; v.__play ??= v.play; v.play = function (o) { __say.push([K.s, o]); return v.__play.call(v, o); }; });
      if (end === '直接重開') await ev(G, async () => { window.__old = K.s; K.g.startShift(); await K.ready(); K.calm(); }); else { await ev(G, async () => { K.s.endNow('fired'); await K.until(() => K.g.state() === 'ending', 30); window.__old = K.s; document.getElementById('again')?.scrollIntoView({ block: 'center' }); }); await G.I.press('#again'); await ev(G, async () => { for (let i = 0; i < 100 && K.s === window.__old; i++) await K.wait(50); await K.ready(); K.calm(); }); }
      const bad = await ev(G, async () => {
        const out = new Set(), old = window.__old, look = () => {
          const b = document.getElementById('subtitle'), t = document.getElementById('subText').textContent.trim(); if (!b.classList.contains('hidden') && t && t === window.__sub) out.add(`字幕還掛著「${t.slice(0, 16)}」`);
          for (const x of document.querySelectorAll('#bubbles .bb')) if (![...K.s.director.pack.view.list].some((q) => q.el === x)) out.add(`對話框還在「${x.textContent.slice(0, 16)}」`);
          const c = K.s.voice.current; if (c && (window.__was.includes(c.o) || old.director.cur === c.o)) out.add(`聲音還在放「${(c.o.text ?? '').slice(0, 16)}」`);
          for (const [s, o] of window.__say) if (s === K.s && (window.__was.includes(o) || (o.person && !o.person.group.parent) || /^sc_know/.test(o.key ?? '') || /^上一班/.test(o.text ?? ''))) out.add(`新的一班裡講出上一班的「${(o.text ?? '').slice(0, 16)}」`);
        };
        look(); for (let i = 0; i < 30; i++) { await K.wait(50); await K.run(0.1); look(); } K.s.voice.play = K.s.voice.__play; return [...out];
      });
      R.check(`${zh}　${how}，${end}：上一班的話沒有跟過來`, !bad.length, bad.slice(0, 4).join('、'));
    }
  }
  if (!opt.only || /直接重開/.test(opt.only)) { // 窗口有單據時按「請洽 2 號」，0.1 秒就開新的一班，連做三次：單據不能一份一份疊在桌上
    const n = []; for (let i = 0; i < 3; i++) { await guest(G); if (await ev(G, () => K.aim('shove_sign'))) await G.I.use(); await G.run(0.1); n.push(await ev(G, async () => { L.mark(); K.g.startShift(); await K.ready(); K.calm(); await K.run(0.5); return L.left().length; })); }
    R.check(`${zh}　請客人去2號，0.1 秒後直接重開，連三次`, n.every((x) => !x), `每次留下 ${n.join('、')} 樣`);
  }
  if (!opt.only || /連換/.test(opt.only)) { // 連上很多班的人，場上的東西不能越來越多（不然手機越玩越慢）。每一班都辦一位、丟一樣、開兩槍
    const n = [], names = []; for (let i = 0; i < 6; i++) {
      await guest(G); await ev(G, async () => { K.s.debugThrow('ticket'); await K.run(0.6); K.s.react.k.endService({}); await K.run(1); K.W.debug('equip', 'pistol'); await K.run(0.7); await K.aimAway(); }); await G.I.fire(); await G.run(0.4); await G.I.fire(); await G.run(0.4); await ev(G, async () => { K.W.debug('equip', null); await K.run(0.5); });
      await change(G); const c = await ev(G, () => L.count()); n.push(c.n); names.push(c.by);
    }
    const a = names[1], b = names.at(-1), more = Object.keys(b).filter((k) => b[k] > (a[k] ?? 0)); // 第一班會多一些第一次用到才做的東西，從第二班開始比
    R.check(`${zh}　連換 6 班，場上的東西不會越來越多`, n.at(-1) <= n[1], `每一班剛開始有 ${n.join('、')} 樣${more.length ? `；變多的：${more.map((k) => `${k} ${a[k] ?? 0} → ${b[k]}`).slice(0, 6).join('、')}` : ''}`);
  }
  errs.push(...G.page.jsErrors, ...(await ev(G, () => K.errors))); await G.ctx.close();
}));
await browser.close();
R.check('沒有 JS 錯誤', !errs.length, [...new Set(errs)].slice(0, 3).join('｜'));
console.log(`${R.ok} 項過、${R.bad.size} 項沒過，${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
process.exit(R.bad.size ? 1 : 0);
