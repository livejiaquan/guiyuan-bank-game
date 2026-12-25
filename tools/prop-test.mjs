// 穿幫：東西浮在半空、客人走了東西還在、同一樣東西變成兩個或換了長相、人和人或櫃檯疊在一起。連玩三班。
//   蓋章：三位客人在窗口自己拿印章蓋單子。印子要在單子上，客人走了要一起收掉
//   桌上：桌上每一樣拿得起來的東西被掃出去、被你丟出去。飛出去的要跟桌上那個長得一樣；桌上補回來的時候旁邊不能還躺著一個
//   大廳：放倒三個人、員警來、追捕（三班分別在窗口、櫃檯裡走道、大廳中間被捕）。站著的人不能踩在倒地的人身上，兩個人不能站在同一點，誰都不能站進櫃檯裡
//   node tools/prop-test.mjs [網址]  --only=蓋章,桌上,大廳  --shifts=3  --seed=1  --shot=資料夾  --json=檔案
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { args, launch, openGame } from './play-kit.mjs';

const { opt, base } = args(), ONLY = String(opt.only ?? '蓋章,桌上,大廳').split(','), SHIFTS = +(opt.shifts ?? 3), SEED = +(opt.seed ?? 1);
const OUT = typeof opt.shot === 'string' ? opt.shot : mkdtempSync(join(tmpdir(), 'prop-test-')); mkdirSync(OUT, { recursive: true });

const PAGE = () => {
  const { g, V } = K, a = new V(), b = new V(), Box = () => new (K.box ??= g.scene.children.find((o) => o.isMesh && o.geometry?.boundingBox)?.geometry.boundingBox.constructor ?? K.s.branch.interact.find((o) => { o.geometry?.computeBoundingBox(); return o.geometry?.boundingBox; }).geometry.boundingBox.constructor)();
  window.R = {
    fails: [], since: new Map(), name: '', shift: 1, watch: '',
    fail(key, text) { const o = this.fails.find((f) => f.key === key); if (o) { o.n++; return; } this.fails.push({ key, text, n: 1, shift: this.shift, name: this.name, t: +K.t.toFixed(1), fresh: true }); },
    hold(id, bad, sec, key, text) { const q = this.since.get(id); if (!bad) { this.since.delete(id); return; } if (!q) { this.since.set(id, { t: K.t }); return; } if (!q.told && K.t - q.t > sec) { q.told = true; this.fail(key, text()); } },
    // 場景最上層、一直不動的小東西：底下 6 公分內要有東西托著（人、影子、光圈、飛行中的不算）
    float() {
      const people = new Set(this.people().map((p) => p.group)), W = K.M.world, form = K.s.dynamic, list = K.M.projectiles.list, down = this.down ??= new (K.s.ray.constructor)();
      for (const o of g.scene.children) {
        if (!o.isMesh || people.has(o) || o === K.s.ring || !K.shown(o) || list.some((p) => p.mesh === o)) continue;
        const box = Box().setFromObject(o), size = box.getSize(a), at = box.getCenter(b).clone(); if (Math.max(size.x, size.y, size.z) > 0.35 || size.x === 0 || at.y < -5) continue; /* 藏在地底下備用的不算 */
        const q = this.at.get(o.uuid); if (!q || q.p.distanceTo(at) > 0.002) { this.at.set(o.uuid, { p: at, t: K.t }); continue; } if (K.t - q.t < 1.5 || q.told) continue;
        // 底下的桌子、地板，或是同樣放在桌上的紙
        let y = W.groundY(at.x, box.min.y + 0.02, at.z, 3); down.ray.origin.set(at.x, box.min.y + 0.02, at.z); down.ray.direction.set(0, -1, 0); down.far = 3; for (const h of down.intersectObjects(form.filter((m) => m !== o), true)) y = Math.max(y, h.point.y);
        if (box.min.y - y > 0.06) { q.told = true; const c = o.material?.color?.getHexString?.(); this.fail(`浮在半空的東西（${o.geometry.type}${c ? ` #${c}` : ''}）`, `(${at.x.toFixed(2)}, ${at.y.toFixed(2)}, ${at.z.toFixed(2)}) 有一個 ${(Math.max(size.x, size.z) * 100).toFixed(1)} 公分的東西停在半空，底下 ${((box.min.y - y) * 100).toFixed(0)} 公分才有東西`); }
      }
    },
    at: new Map(),
    people() { const s = K.s; return [...s.crowd.list.map((c) => c.person), s.coworker, s.boss, s.guard, ...s.police.officers, ...(K.W.after.corpses ?? []).map((c) => c.person ?? c.c?.person)].filter((p, i, L) => p?.group && L.indexOf(p) === i && K.shown(p.group) && p.group.parent); },
    who(p) { const s = K.s, c = s.crowd.list.find((q) => q.person === p); return c ? `A${c.number}（${c.state}）` : p === s.coworker ? '珮珮姐' : p === s.boss ? '襄理' : p === s.guard ? '警衛' : s.police.officers.includes(p) ? '員警' : '倒地的人'; },
    max: {}, near: { d: 9 },
    overlap() {
      const M = this.max, n0 = K.s.police.officers.length, dn = (K.W.after.corpses ?? []).length; M.員警 = Math.max(M.員警 ?? 0, n0); M.倒地 = Math.max(M.倒地 ?? 0, dn); if (K.ch.act) M.上銬 = 1; if (K.ch.on) M.追捕 = 1;
      const s = K.s, L = this.people(), lying = (p) => (K.W.after.corpses ?? []).some((c) => (c.person ?? c.c?.person) === p) || K.M.bodies.isDown(p), counter = s.crowd.counter && s.branch.colliders.find((c) => c.minZ > -0.8 && c.minZ < -0.4 && c.maxZ > 0.4 && c.maxX - c.minX > 8);
      for (const p of L) {
        const q = p.group.position, n = this.who(p), id = p.group.uuid; if (!lying(p) && !p.sitHeight && counter && q.y < 0.3) { const d = Math.min(q.z - counter.minZ, counter.maxZ - q.z, q.x - counter.minX, counter.maxX - q.x); this.hold(`櫃${id}`, d > 0.1, 1, '人站進櫃檯裡', () => `${n} 站在 (${q.x.toFixed(2)}, ${q.z.toFixed(2)})，在櫃檯裡面 ${(d * 100).toFixed(0)} 公分`); }
        if (lying(p) || p.sitHeight || K.M.bodies.busy(p)) continue;
        for (const o of L) if (o !== p) {
          const r = o.group.position, key = [id, o.group.uuid];
          if (lying(o)) { const h = K.head(o), dx = h.x - r.x, dz = h.z - r.z, k = Math.max(0, Math.min(1, ((q.x - r.x) * dx + (q.z - r.z) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(q.x - r.x - dx * k, q.z - r.z - dz * k); this.hold(`踩${key}`, d < 0.16, 1.5, '站在倒地的人身上', () => `${n} 站在倒地的人身上 ${(K.t - this.since.get(`踩${key}`).t).toFixed(1)} 秒，離他身體中線 ${(d * 100).toFixed(0)} 公分（${this.what(p)}）`); }
          else if (!o.sitHeight && !K.M.bodies.busy(o) && key[0] < key[1]) { const d = Math.hypot(q.x - r.x, q.z - r.z); if (d < this.near.d) this.near = { d: +d.toFixed(2), who: `${n}和${this.who(o)}`, t: +K.t.toFixed(0) }; this.hold(`疊${key}`, d < 0.4, 1.5, '兩個人站在同一點', () => `${n} 和 ${this.who(o)} 只隔 ${(d * 100).toFixed(0)} 公分，超過 1.5 秒（${this.what(p)}／${this.what(o)}）`); }
        }
      }
    },
    what(p) { const u = K.ch.units?.find((x) => x.p === p); return `${p.action}${u ? `，追捕 ${u.st}` : ''}`; },
    looks(o) { const L = []; o.traverse((m) => { if (m.isMesh) for (const x of [m.material].flat()) if (x.map) L.push(x.map.uuid); }); return L.sort().join(); },
    // 桌上那個原本的樣子
    home(it) { return it.obj ?? it.src?.mesh ?? null; },
  };
  K.step = () => { if (g.state() !== 'play' || K.s.bail) return; if (R.watch.includes('浮') && K.k % 10 === 0) R.float(); if (R.watch.includes('疊') && K.k % 4 === 0) R.overlap(); };
};

const P_ = (G, f, x) => G.page.evaluate(f, x), rows = [];
const T = {
  async 蓋章(G) {
    await P_(G, async () => { R.watch = '浮'; K.empty(); K.s.react.greet.off = true; await K.run(1); });
    for (let i = 0; i < 3; i++) {
      const r = await P_(G, async () => {
        const s = K.s, H = () => s.react.rage.habits, before = new Set(K.g.scene.children); await K.guest('uncle', { cat: '存提匯款與票據' }); if (!(await K.until(() => s.svc?.arrived && H().at === s.svc, 14))) return null;
        s.svc.t0 = 0; s.svc.patienceMax = 1e6; /* 這裡站著不幫他辦：不要讓他等到不耐煩，不耐煩的人不會慢慢蓋章 */ H().plan = ['stage_seal']; H().wait = 0; const at = () => K.g.scene.children.filter((o) => !before.has(o) && o.geometry?.type === 'RingGeometry').concat(...s.dynamic.map((m) => m.children.filter((o) => o.geometry?.type === 'RingGeometry')));
        if (!(await K.until(() => at().length, 12))) return { none: true, act: s.svc?.customer.person.action };
        const k = at()[0], w = new K.V(); K.g.scene.updateMatrixWorld(); k.getWorldPosition(w); const f = s.svc.items.form, fp = f?.getWorldPosition(new K.V()), hand = s.svc.customer.person.getHandPosition(new K.V(), 1);
        return { mark: w.toArray().map((x) => +x.toFixed(3)), form: fp?.toArray().map((x) => +x.toFixed(3)) ?? null, off: fp ? +Math.hypot(w.x - fp.x, w.z - fp.z).toFixed(3) : null, hand: hand.toArray().map((x) => +x.toFixed(2)) };
      });
      rows.push({ what: '蓋章', shift: G.n, ...(r ?? { none: true }) }); if (!r || r.none) { await P_(G, (t) => R.fail('客人沒有蓋到章', t), JSON.stringify(r)); continue; }
      if (r.off === null || r.off > 0.13) await P_(G, (t) => R.fail('客人蓋的章不在單子上', t), `紅印在 ${r.mark}，單子在 ${r.form ?? '（沒有單子）'}，差 ${r.off ?? '？'} 公尺；他的手在 ${r.hand}`);
      if (i === 0) { await P_(G, () => K.look(new K.V(0, 1.05, -0.4))); await G.shot(join(OUT, `蓋章-${G.n}.png`)); }
      await P_(G, async () => { const s = K.s; if (s.svc) s.react.k.endService({}); await K.run(3); const left = K.g.scene.children.filter((o) => o.geometry?.type === 'RingGeometry').length; if (left) R.fail('客人走了，他蓋的章還留在場上', `客人走了 3 秒，還有 ${left} 個紅印在場上`); });
    }
  },
  async 桌上(G) {
    const r = await P_(G, async () => {
      R.watch = ''; K.empty(); await K.run(1); const s = K.s, M = K.M, out = [], items = M.breakables.items.filter((it) => it.id && !it.floor && !it.keep && it.pos.y > 0.9 && Math.abs(it.pos.x) < 1.9 && Math.abs(it.pos.z) < 0.9), kinds = new Set();
      const mine = (it, was) => M.projectiles.list.filter((p) => !was.has(p) && p.kind === it.kind && p.mesh.parent);
      for (const it of items) { if (kinds.has(it.kind)) continue; kinds.add(it.kind); const row = { name: it.label.replace(/^拿/, ''), look: true, both: 0 }, was = new Set(M.projectiles.list);
        await K.until(() => it.state === 'home', 40); M.breakables.sweep({ x0: it.pos.x - 0.01, x1: it.pos.x + 0.01, z0: it.pos.z - 0.01, z1: it.pos.z + 0.01 }, new K.V(0.2, 0, 0.3), 3, 1); if (it.state !== 'gone') { row.skip = true; out.push(row); continue; }
        const p = mine(it, was)[0], home = R.home(it); if (p && home && R.looks(p.mesh) !== R.looks(home)) row.look = false;
        for (let t = 0; t < 40 && (it.state !== 'home' || mine(it, was).length); t += 0.5) { await K.run(0.5); if (it.state === 'home' && mine(it, was).some((q) => q.mesh.position.distanceTo(it.pos) < 2)) row.both += 0.5; }
        out.push(row); }
      return out;
    });
    for (const q of r) { rows.push({ what: '桌上', shift: G.n, ...q }); if (!q.look) await P_(G, (t) => R.fail('飛出去的東西換了長相', t), `「${q.name}」被掃出去之後變成另一個樣子的「${q.name}」`); if (q.both) await P_(G, (t) => R.fail('同一樣東西變成兩個', t), `「${q.name}」桌上補回來的時候，剛剛飛出去的還躺在 2 公尺內，兩個同時在 ${q.both} 秒`); }
    // 真的拿起來、丟在櫃檯附近
    const id = await P_(G, () => K.M.breakables.items.find((it) => it.kind === 'calculator' && it.state === 'home')?.id); if (!id || !(await P_(G, (x) => K.aim(x), id))) return;
    await G.I.use(); await G.run(0.5); const held = await P_(G, () => { const it = K.M.breakables.items.find((q) => q.kind === 'calculator'); return { kind: K.s.held?.kind, same: K.s.held?.kind === 'calculator' ? R.looks(K.P.holdSlot).includes(R.looks(R.home(it))) : null }; });
    rows.push({ what: '拿計算機', shift: G.n, ...held }); if (held.kind !== 'calculator') await P_(G, (t) => R.fail('計算機拿不起來', t), `按 E 之後手上是 ${held.kind}`); else if (!held.same) await P_(G, () => R.fail('拿起來的東西換了長相', '桌上的計算機拿到手上變成另一台'));
    await P_(G, () => K.look(new K.V(0.9, 1.0, 0.2))); await G.I.fire(); const both = await P_(G, async () => { const it = K.M.breakables.items.find((q) => q.kind === 'calculator'); let b = 0; for (let t = 0; t < 32; t += 0.5) { await K.run(0.5); if (it.state === 'home' && K.M.projectiles.list.some((p) => p.kind === 'calculator' && p.mesh.parent && p.mesh.position.distanceTo(it.pos) < 2)) b += 0.5; } return b; });
    rows.push({ what: '丟計算機', shift: G.n, both }); if (both) await P_(G, (t) => R.fail('同一樣東西變成兩個', t), `計算機丟在櫃檯上，桌上補了一台，兩台同時在 ${both} 秒`);
  },
  async 大廳(G) {
    await P_(G, async () => {
      const s = K.s, W = K.W; R.watch = '疊'; R.since.clear(); K.calm(); W.debug('equip', 'pistol'); await K.run(0.6);
      // 坐著的人可能被螢幕、叫號燈擋住：6 槍還沒倒就換下一位，都打不到就請一位到窗口
      const tried = new Set(), n = () => tried.size; let down = 0;
      while (down < 3 && n() < 9) { let t = s.crowd.list.find((q) => q.state === 'waiting' && !q.dead && !tried.has(q) && !q.event?.protected && s.react.rage.can(q)); if (!t || (n() > 5 && !down)) { await K.guest(['uncle', 'office', 'gangster'][n() % 3]); await K.until(() => s.svc?.arrived, 12); t = s.svc?.customer; } if (!t || tried.has(t)) break; tried.add(t);
        for (let k = 0; k < 6 && !t.dead; k++) { W.debug('ready'); K.look(K.head(t.person)); await K.run(0.07); K.look(K.head(t.person)); await K.run(0.04); K.P.onAction('throw'); await K.run(0.35); } if (t.dead) down++; }
      
    });
    for (const [what, sec] of [['員警到場', 45], ['追捕', 40]]) { await P_(G, async ([w, t, at]) => { R.name = `大廳：${w}`; if (w === '追捕' && !K.ch.on && !K.s.bail) { K.P.pos.set(...at); K.s.police.pursue(2, '測試'); } for (let q = 0; q < t; q += 5) { await K.run(5); if (K.s.bail) { await K.until(() => !K.s.bail, 70); break; } } }, [what, sec, [[0, 0, 1.05], [-3, 0, 2.2], [0, 0, -7]][(G.n - 1) % 3]]); if (what === '員警到場') await G.shot(join(OUT, `大廳-${G.n}.png`)); }
    rows.push({ what: '大廳', shift: G.n, ...(await P_(G, () => { const o = { 倒地: 0, 員警: 0, ...R.max, 最近: R.near }; R.max = {}; R.near = { d: 9 }; return o; })) });
    const hall = rows.at(-1); if (!hall.倒地 || !hall.員警) await P_(G, (t) => R.fail('大廳沒測到', t), `倒地 ${hall.倒地} 人、員警 ${hall.員警} 位，站在一起的檢查等於沒做`);
    await P_(G, async () => { R.watch = ''; await K.until(() => !K.s.bail && !K.ch.act, 80); });
  },
};
const t0 = Date.now(), browser = await launch(), fails = [], errs = [];
// 三個部分各開一頁，互不相干
await Promise.all(ONLY.map(async (name) => {
  const G = await openGame(browser, { base, seed: SEED }); await P_(G, PAGE);
  try { for (G.n = 1; G.n <= SHIFTS; G.n++) { if (G.n > 1) { await P_(G, () => { R.watch = ''; }); await G.nextShift(); } await P_(G, ([n, k]) => { R.shift = n; R.name = k; R.since.clear(); }, [G.n, name]); await T[name](G); const l = await P_(G, () => { const q = R.fails.filter((f) => f.fresh); for (const f of q) f.fresh = false; return q; }); if (l.length) { const file = join(OUT, `${name}-第${G.n}班.png`); await G.shot(file); for (const f of l) (G.shotOf ??= {})[f.key] = file; } } } catch (e) { errs.push(`${name} 第 ${G.n} 班沒做完：${e.message.split('\n')[0].slice(0, 200)}`); }
  const r = await P_(G, () => ({ f: R.fails, e: [...new Set(K.errors)] })).catch(() => ({ f: [], e: [] })); for (const f of r.f) fails.push({ ...f, shot: G.shotOf?.[f.key] }); errs.push(...[...r.e, ...G.page.jsErrors].map((e) => `JS 錯誤：${e.slice(0, 200)}`)); await G.ctx.close();
}));
await browser.close();
for (const f of fails) console.log(`✗ ${f.key}　${f.n} 次　第 ${f.shift} 班「${f.name}」\n     ${f.text}\n     截圖：${f.shot ?? '—'}`);
for (const e of new Set(errs)) console.log(`✗ ${e}`);
const seal = rows.filter((r) => r.what === '蓋章'), desk = rows.filter((r) => r.what === '桌上' && !r.skip);
console.log(`\n蓋章 ${seal.filter((r) => !r.none).length}/${seal.length} 次、桌上 ${desk.length} 件（沒有掃到 ${rows.filter((r) => r.skip).length}）、大廳 ${rows.filter((r) => r.what === '大廳').map((r) => `第 ${r.shift} 班倒 ${r.倒地} 人、員警 ${r.員警} 位${r.上銬 ? '、有上銬' : ''}、兩人最近 ${r.最近?.d} 公尺（${r.最近?.who ?? '—'}）`).join('；')}`);
console.log(`${SHIFTS} 班，${((Date.now() - t0) / 1000).toFixed(0)} 秒，${fails.length + new Set(errs).size} 種問題`);
if (opt.json) writeFileSync(opt.json, JSON.stringify({ rows, fails, errs }, null, 1));
process.exit(fails.length + errs.length ? 1 : 0);
