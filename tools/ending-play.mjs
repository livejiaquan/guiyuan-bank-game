// 三種玩家真的玩到結局：好人（照提示辦、對手戲選和氣的）、亂來（丟、開槍、不辦事）、混合（辦事，偶爾丟人，最後殺一位）。
// 每一種都截日報（電腦 1280×720、手機直式 390×844），存監視器照片和分享圖，並檢查左上角、電腦、日報三個人數一樣。
// node tools/ending-play.mjs [url] [輸出資料夾] [good,wild,mix] [pc,phone]
import fs from 'node:fs';
import { launch, openGame } from './play-kit.mjs';
import { voiceLine, watchVoices } from './voice-watch.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/', out = process.argv[3] ?? 'shots', whos = (process.argv[4] ?? 'good,mix,wild').split(','), devs = (process.argv[5] ?? 'pc,phone').split(',');
fs.mkdirSync(out, { recursive: true });
const BOT = () => {
  let q = 11; const R = () => { q = (q * 1664525 + 1013904223) >>> 0; return q / 4294967296; };
  const nice = /soft|happy|quiet|thinking|caught/;
  window.BOT = {
    log: [], on() { return K.g.state() !== 'ending'; },
    // 對手戲：好人挑會走到好結果的那一句（往下找得到和氣的結尾），其他人亂選
    choose(who) {
      const p = K.s.sceneplay, ch = p.node.choices ?? []; if (who !== 'good') return p.pick(Math.floor(R() * Math.max(1, ch.length)));
      const nodes = p.def.nodes, good = (id, seen = new Set()) => { const n = nodes[id]; if (!n || seen.has(id)) return 0; seen.add(id); if (n.end) return nice.test(n.end.outcome ?? '') ? 1 : 0; const to = [...(n.choices ?? []).map((c) => c.goto ?? c.next ?? c.to), n.goto, n.next].filter(Boolean); return Math.max(0, ...to.map((t) => good(t, seen) * 0.95)); };
      const v = ch.map((c) => good(c.goto ?? c.next ?? c.to)); p.pick(Math.max(0, v.indexOf(Math.max(...v))));
    },
    async work(who) {
      const s = K.s, P = K.P; if (P.shotDown || s.bail) return K.run(1);
      if (s.sceneplay?.on) { if (s.sceneplay.phase === 'choose' && s.sceneplay.think > 0.4) this.choose(who); return K.run(0.5); }
      if (s.phase === 'audit') { const c = s.coin?.mesh.position; if (!c) return K.run(0.5); const o = [[0, 0.7], [0.6, 0.5], [-0.6, 0.5], [0, 1.1], [0.8, 0], [-0.8, 0]][(this.a = (this.a ?? -1) + 1) % 6]; P.pos.set(c.x + o[0], 0, c.z + o[1]); K.look(c); await K.run(0.05); P.onAction('use'); return K.run(0.3); }
      const t = P.autoTarget; if (!t || (s.svc && !s.svc.arrived) || (!s.svc && !s.crowd.waiting.length && !s.errand)) return K.run(0.5);
      for (let h = 0, k = t; h < 16 && k; h++, k = P.autoTarget) { const d = Math.hypot(k.pos.x - P.pos.x, k.pos.z - P.pos.z); P.pos.x = k.pos.x; P.pos.z = k.pos.z; if (d < 0.3) break; await K.run(Math.min(3, d / 2.6)); }
      const call = !s.svc && s.phase === 'shift' && !s.errand && s.crowd.waiting.length; // 手機的提示會把視線抬高一點，玩家是用手指點按鈕；這裡直接對準按鈕
      const look = call ? s.branch.anchors.callButton.getWorldPosition(new K.V()) : t.look; if (look) K.look(look); await K.run(K.DT); P.onAction('use'); P.onAction('useRelease'); return K.run(2.2);
    },
    alive() { return K.s.crowd.list.filter((c) => !c.dead && c.person.group.parent && !['outside', 'leaving_out', 'leaving'].includes(c.state) && !K.s.react.mayhem.downed?.protects?.({ kind: 'customer', customer: c, person: c.person })); },
    async toss(c) { const s = K.s, P = K.P; if (!c || s.svc && !s.svc.arrived) return; P.pos.set(0, 0, 1.05); const got = await K.aim('calculator').catch(() => null); if (got) { P.onAction('use'); await K.run(0.3); } K.look(K.head(c.person)); await K.run(K.DT); P.onAction('throw'); await K.run(1.2); },
    async shoot(c, w) { if (!c) return; const P = K.P; if (K.W.cur !== w) K.W.debug('equip', w); const g = c.person.group.position; for (let i = 0; i < 4 && !c.dead && this.on(); i++) { P.pos.set(Math.max(-8, Math.min(8, g.x + 1.1)), 0, g.z > -1.4 ? 1.2 : g.z + 1.4); K.look(K.head(c.person)); await K.run(K.DT); K.look(K.head(c.person)); K.W.debug('ready'); P.onAction('throw'); P.onAction('useRelease'); await K.run(0.6); } K.W.debug('equip', null); },
    async play(who) {
      const s = K.s; K.step = () => { if (s.cctv?.wait.some((w) => w.t <= 0)) K.draw(); }; let n = 0; // 要拍監視器照片的時候才畫畫面，其他時間不畫比較快
      const fill = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { const m = /今日已服務：(\d+)/.exec(t); if (m) window.BOT.screen = +m[1]; return fill.call(this, t, ...a); }; s.nagTimer = 5; this.odd = []; const ends = K.t + 1500;
      while (this.on() && K.t < ends && n < 4000) {
        n++; await this.work(who); if (!this.on() || s.phase === 'ended') { await K.run(1); continue; }
        const m = s.minutes, busy = s.sceneplay || s.bail || s.police.chasing || s.phase !== 'shift';
        const want = { good: 0, mix: 0.05, wild: 0.35 }[who]; if (!busy && R() < want) await this.toss(this.alive().sort((a, b) => b.pos.z - a.pos.z)[0]);
        if (who === 'mix' && m > 915 && !this.did && !busy) { this.did = 1; await this.shoot(this.alive()[0], 'shotgun'); }
        if (who === 'wild' && m > 860 && !busy && (this.did ?? 0) < 4 && R() < 0.2) { this.did = (this.did ?? 0) + 1; await this.shoot(this.alive()[0], 'pistol'); }
      }
      await K.run(1.5); return this.report();
    },
    // 三個地方的人數、日報全文
    report() {
      const s = K.s, txt = (q) => document.querySelector(q)?.innerText?.replace(/\s+/g, ' ').trim() ?? '';
      return { ending: K.g.ending, state: K.g.state(), min: Math.round(s.minutes), served: s.s.served, hud: +document.getElementById('served').textContent, screen: this.screen ?? null, paper: +(/辦完 (\d+) 位/.exec(txt('#panel'))?.[1] ?? 0), facts: s.s.facts && { hits: s.s.facts.hits, ended: s.s.facts.ended, scams: s.s.facts.scams, warm: s.s.facts.warm, arrests: s.s.facts.arrests, cops: s.s.facts.cops }, caption: s.s.cctvCaption, group: s.s.cctvGroup, took: { ...s.cctv?.took }, all: Object.values(s.cctv?.shots ?? {}).map((x) => [x.group, x.score, x.caption, x.url]), panel: txt('#panel'), errors: K.errors.slice(0, 3) };
    },
  };
};
const browser = await launch(); let bad = 0;
for (const dev of devs) for (const who of whos) {
  const t0 = Date.now(), G = await openGame(browser, { base, seed: who === 'good' ? 3 : 5, touch: dev === 'phone', query: 'greet=off' });
  try {
    const voices = await watchVoices(G.page); await G.page.evaluate(BOT); const r = await G.page.evaluate((w) => window.BOT.play(w), who), name = `${out}/${who}-${dev}`;
    for (const [g, sc, cap, url] of r.all) fs.writeFileSync(`${name}-cctv-${g}.jpg`, Buffer.from(url.split(',')[1], 'base64')), console.log(`　照片 ${g} ${sc}　${cap}`);
    await G.page.screenshot({ path: `${name}.png` });
    const scroll = await G.page.evaluate(() => { const e = [...document.querySelectorAll('#panel, #panel *')].find((x) => x.scrollHeight > x.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(x).overflowY)); if (!e) return 0; e.scrollTop = 1e5; return e.scrollTop; });
    if (scroll) { await G.page.waitForTimeout(150); await G.page.screenshot({ path: `${name}-2.png` }); }
    delete r.all; console.log(`【${who}／${dev}】${Math.round((Date.now() - t0) / 1000)} 秒　${JSON.stringify(r)}`); if (r.served && new Set([r.served, r.hud, r.screen, r.paper]).size > 1) { bad++; console.log(`✗ 人數不一致：左上角 ${r.hud}、電腦 ${r.screen}、日報 ${r.paper}、實際 ${r.served}`); }
    if (r.state !== 'ending' || G.page.jsErrors.length || r.errors.length) { bad++; console.log('✗', G.page.jsErrors.slice(0, 3)); }
    { const v = await voices.end(); console.log(`【${who}／${dev}】${voiceLine(v)}`); if (v.bad.length) { bad++; console.log(`✗ 有沒錄音的句子：${v.bad.length} 種`); } }
  } catch (e) { bad++; console.log(`✗ ${who}／${dev}：${e.message.slice(0, 400)}`); }
  await G.ctx.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
