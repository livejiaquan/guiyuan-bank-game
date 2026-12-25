// 手上的東西：拿、換、收、丟、開槍、換彈，加上暫停、對手戲、奧客衝進來、警察、躲、保釋、沒收、午休、打烊、換班。
// 每一步都檢查四個地方講的是不是同一件事：①畫面上手裡的模型 ②右下角的字 ③紅鍵的字 ④按下去真的發生的事。
// 按鍵是真的鍵盤、滑鼠、手指（tools/play-kit.mjs），時間由測試推，同一個種子每次走一樣的路。
//
//   node tools/hand-test.mjs [網址]              全部：固定情境＋窮舉＋隨機，電腦和手機各一輪，每一局玩三班
//   --only=known,world,all,random   只跑哪幾部分（known＝已經回報過的問題，一定要抓得到；world＝暫停、警察、換班……；all＝窮舉；random＝隨機）
//   --device=pc,phone               只跑哪一種裝置
//   --seed=7  --seeds=1,2,3         隨機那部分的種子；--steps=120 每一班幾步
//   --case=pistol+take:stamp        只跑窮舉裡的某一格（狀態+動作，印在失敗的那一行）；world 用 --case=打烊 這種名字
//   --shot=資料夾                   失敗當下的截圖（預設 /tmp 底下，路徑印在最後）；--trace 印出每一步；--jobs=2 同時開幾頁（機器小，別調太高）
//   --part=1/4 只跑 world 和窮舉的四分之一（分開平行跑用）；--times 列出最花時間的
//   --json=檔案                     完整結果
//
// 要靠遊戲這幾個名字讀狀態，改名要跟測試講：weapons.cur／ammo／reloading／cd／raise／jamT／shots／models／debug('equip'|'ready')、
// shift.held.kind／mesh、player.holdSlot／handR、#held、#tThrow span。手上的模型也可以自己寫 userData.hand = 'pistol' 這種代號，測試會優先看它。
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { args, launch, openGame } from './play-kit.mjs';

const { opt, base } = args(), [PART, PARTS_N] = String(opt.part ?? '1/1').split('/').map(Number);
const PARTS = (opt.only ?? 'known,world,all,random').split(','), DEVICES = (opt.device ?? 'pc,phone').split(',');
const SEEDS = String(opt.seeds ?? opt.seed ?? 1).split(',').map(Number), STEPS = +(opt.steps ?? 90), JOBS = +(opt.jobs ?? 2), SHIFTS = +(opt.shifts ?? 3);
const OUT = typeof opt.shot === 'string' ? opt.shot : mkdtempSync(join(tmpdir(), 'hand-test-')); mkdirSync(OUT, { recursive: true });

// ---------- 網頁裡：看手上是什麼、比對、記問題 ----------
const HAND = () => {
  const { g, V } = K, $ = (id) => document.getElementById(id);
  const GUN = { whip: ['小皮鞭', '抽'], knife: ['拆信刀', '捅'], pistol: ['手槍', '開槍'], shotgun: ['霰彈槍', '開槍'] };
  // 右下角寫的字 → 是什麼東西
  const NAME = { 核准章: 'stamp', 退件章: 'reject_stamp', 印章: 'stamp', 存摺: 'passbook', 客人的存摺: 'passbook', '協銷 DM': 'dm', DM: 'dm', 便當空盒: 'bento', 便當盒: 'bento', 便當: 'lunch', 珍珠奶茶: 'drink', 飲料: 'drink',
    客人的零錢袋: 'coinbag', 零錢袋: 'coinbag', 阿嬤送的橘子: 'orange', 橘子: 'orange', 團購的蛋捲: 'snack', 餅乾: 'snack', 滅火器: 'extinguisher', 計算機: 'calculator', 原子筆: 'pen', 文件夾: 'folder', 整疊傳票: 'vouchers', 一整疊傳票: 'vouchers',
    '「小心地滑」立牌': 'sign', 乾洗手: 'sanitizer', 馬克杯: 'mug', 文件盤: 'tray', 面紙盒: 'tissue', 釘書機: 'stapler', 印泥: 'inkpad', 仙人掌: 'cactus', 仙人掌盆栽: 'cactus', 桌曆: 'deskcal', 娃娃: 'plush', 發票箱: 'invoicebox', 一疊傳單: 'flyers', 老花眼鏡: 'glasses', 板夾: 'clipboard', 硬幣捲: 'coinroll' };
  const zh = (k) => (k === 'none' ? '空手' : GUN[k]?.[0] ?? { eat: '正在吃的東西' }[k] ?? Object.entries(NAME).find(([, v]) => v === k)?.[0] ?? (k === 'ticket' ? '號碼牌' : k));
  const HINT = /槍|刀|鞭|武器|防身|收起|收走|沒收|保管|插回|腰|手上的/;
  const kinds = new WeakMap(), throws = [];
  const pt = g.shift.projectiles, th = pt.throw.bind(pt);
  pt.throw = (mesh, from, dir, o = {}) => { if (!o.back && from.distanceTo(g.camera.position) < 1 && !o.skip) throws.push(o.kind); return th(mesh, from, dir, o); };

  const H = window.H = {
    fails: [], ops: [], shift: 1, name: '', mute: 0, zh, GUN, throws, healed: 0,
    // ---------- 四個地方各看一次 ----------
    models() {
      const W = K.W, cam = g.camera, P = K.P, out = new Map(); let top = cam; while (top.parent) top = top.parent; if (top !== g.scene) return out;
      const root = new Map(Object.entries(W.models ?? {}).map(([k, m]) => [m, k])), h = K.s.held; if (h?.mesh) kinds.set(h.mesh, h.kind);
      cam.traverseVisible((o) => {
        if (!o.isMesh && !o.isSprite) return;
        let tag = null; for (let n = o; n && n !== cam && !tag; n = n.parent) { if (n.userData.hand) tag = n.userData.hand; else if (root.has(n)) tag = root.get(n); else if (n.parent === P.holdSlot) tag = kinds.get(n) ?? (K.s.lunch.handT > 0 ? 'eat' : '不知道是什麼'); }
        if (tag) (out.get(tag) ?? out.set(tag, []).get(tag)).push(o);
      });
      return out;
    },
    // 模型在畫面上露出多少（0～1）：外框投影到螢幕，有幾成在畫面裡
    onScreen(list) {
      const cam = g.camera, v = new V(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; g.scene.updateMatrixWorld(); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      for (const o of list) { if (!o.geometry) continue; o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld).project(cam); if (v.z > 1) continue; x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } }
      const area = Math.max(1e-6, (x1 - x0) * (y1 - y0)), ix = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)), iy = Math.max(0, Math.min(1, y1) - Math.max(-1, y0)); this.area = ix * iy / 4; return ix * iy / area;
    },
    text() { const raw = $('held').textContent.trim(), w = Object.keys(GUN).find((k) => raw.startsWith(GUN[k][0])); if (w) return { raw, what: w, n: /換彈/.test(raw) ? '換彈' : /(-?\d+)\D*$/.test(raw) ? +raw.match(/(-?\d+)\D*$/)[1] : null }; if ($('held').classList.contains('empty')) return { raw, what: 'none' }; if (raw === '號碼牌') return { raw, what: 'ticket' }; return { raw, what: NAME[raw] ?? `？${raw}` }; },
    verb() { return document.querySelector('#tThrow span').textContent.trim(); },
    see() { const m = this.models(); return { models: m, model: [...m.keys()].filter((k) => k !== 'eat'), eat: m.has('eat'), text: this.text(), verb: this.verb() }; },
    state() { const W = K.W; return { cur: W.cur, held: K.s.held?.kind ?? null, text: $('held').textContent, verb: this.verb(), ammo: { ...W.ammo }, reload: +(W.reloading ?? 0).toFixed(2), raise: +(W.raise ?? 0).toFixed(2), anim: K.P.anim.name, lock: +(W.lockT ?? 0).toFixed(1), phase: K.s.phase, st: g.state(), scene: !!K.s.sceneplay?.on, bail: !!K.s.bail, chase: K.ch?.state ?? null, hidden: !!K.ch?.hidden }; },
    // 現在能不能要求四個一致：演過場、上銬、結局、暫停時畫面不歸手上的東西管
    live() { return g.state() === 'play' && !K.s.bail && !K.ch?.act && !K.ch?.jailed && K.s.phase !== 'ended' && K.P.enabled && !document.body.classList.contains('cuffed'); },
    want: (what) => GUN[what]?.[1] ?? '丟',
    // 不一致的話回一句話
    wrong(o = this.see(), deep = false) {
      const m = o.model, t = o.text.what, gun = GUN[t];
      if (m.length > 1) return ['同時拿兩樣', `畫面上手裡同時有 ${m.map(zh).join('、')}`];
      const x = m[0] ?? 'none';
      if (gun && x === 'none') return ['只剩手', `右下角寫「${o.text.raw}」，畫面上手裡沒有東西`];
      if (o.eat && t === 'none') { /* 吃餅乾的那一下 */ } else if (x !== t) return ['看到和寫的不同', `畫面上是${zh(x)}，右下角寫「${o.text.raw}」`];
      if (o.verb !== '接！' && o.verb !== this.want(t)) return ['紅鍵的字不對', `右下角寫「${o.text.raw}」，紅鍵寫「${o.verb}」（應該是「${this.want(t)}」）`];
      if (x === 'none' && !o.eat && !K.P.anim.name && !K.ch?.hands && !K.ch?.hidden && !K.s.sceneplay?.on && this.rest) { const h = K.P.handR, d = Math.hypot(h.position.x - this.rest.x, h.position.y - this.rest.y, h.position.z - this.rest.z), r = Math.abs(h.rotation.z - this.rest.rz) + Math.abs(h.rotation.x - this.rest.rx); if (d > 0.08 || r > 0.5) return ['空的手浮著', `手上沒有東西，右手卻擺著握東西的姿勢（離平常 ${(d * 100).toFixed(0)} 公分、轉 ${(r * 57).toFixed(0)} 度）`]; }
      if (deep && x !== 'none') { const s = this.onScreen(o.models.get(x)); if (s < 0.25 && this.area < 0.02) return ['畫面外', // 露出不到四分之一、而且畫面上不到 2% 的面積（1280×720 約 135 點見方）
         `手上拿著${zh(x)}，但在畫面上幾乎看不到（露出不到四分之一）`]; }
      return null;
    },
    // ---------- 記問題 ----------
    fail(code, detail, text, key = `${code}｜${detail}`) {
      const o = this.fails.find((f) => f.key === key); if (o) { o.n++; return; }
      this.fails.push({ key, code, detail, text, n: 1, shift: this.shift, case: this.name, t: +K.t.toFixed(1), ops: this.ops.slice(-8), state: this.state(), fresh: true });
    },
    op(what) { this.last = { what, t: K.t }; this.ops.push(what); if (this.ops.length > 60) this.ops.shift(); if (window.__trace) console.log(`TRACE ${this.shift} ${K.t.toFixed(1)} ${what}　${JSON.stringify(this.state())}`); },
    // ---------- 每一格 ----------
    step() {
      const W = K.W, live = this.live();
      if (this.mute) { this.forget(); return; }
      if (live && !K.s.sceneplay?.on || live) { const w = this.wrong(), k = w?.join() ?? null; if (k !== this.badK) { this.badK = k; this.badT = K.t; } else if (w && K.t - this.badT > 0.6 && !this.badTold) { this.badTold = true; this.fail(w[0], w[1], `${w[1]}，超過 0.6 秒`); } if (!w) this.badTold = false; } else this.badK = null;
      // 子彈
      for (const [k, n] of Object.entries(W.ammo)) {
        const was = this.ammo?.[k];
        if (!Number.isInteger(n)) this.fail('彈數壞掉', zh(k), `${zh(k)}的彈數變成 ${n}`);
        else if (n < 0) this.fail('彈數變負', zh(k), `${zh(k)}的彈數變成 ${n}`);
        if (was !== undefined && n > was) { const need = K.s.bail ? 0 : k === 'pistol' ? 0.6 : 0.35 * (n - was); /* 手槍整個彈匣裝上去是第 0.65 秒，霰彈槍一顆約 0.4 秒（weapon-table.js 的 plan）；保釋是重新來過，跟換班一樣補滿 */ if ((this.loadT ?? 0) < need) this.fail('白白補滿', zh(k), `${zh(k)}從 ${was} 發變成 ${n} 發，前面只換彈了 ${(this.loadT ?? 0).toFixed(2)} 秒`); this.loadT = 0; }
      }
      this.ammo = { ...W.ammo };
      const re = GUN[W.cur] && W.reloading > 0 && g.state() === 'play';
      if (re) { if (!this.reOn) { this.loadT = 0; this.peak = W.reloading; this.reT = 0; } this.loadT += K.DT; this.reT += K.DT; if (this.reT > this.peak + 1.2) this.fail('卡在換彈', zh(W.cur), `${zh(W.cur)}換彈換了 ${this.reT.toFixed(1)} 秒還沒好（原本要 ${this.peak.toFixed(1)} 秒）`); }
      this.reOn = re;
      // 武器不能在沒有提示的情況下消失。看的是右下角的字和手裡的模型，兩個都算
      const t = this.text().what, gun = GUN[t] ? t : null;
      if (live && this.gun && gun !== this.gun) this.lost = { from: this.gun, to: t, t: K.t, op: this.last, why: this.why() };
      if (live) this.gun = gun;
      if (this.lost && live && K.t - this.lost.t > 1.5) this.settleLost();
      if (this.lent && live && t === 'none' && !K.s.held && !K.s.sceneplay?.on) { this.lent.free = (this.lent.free ?? 0) + K.DT; if (this.lent.free > 2.2) { const q = this.lent; this.lent = null; if (!this.hinted(q.t - 1)) this.fail('武器不見了', `拿${zh(q.to)}之後沒有拔回來`, `拿著${zh(q.from)}去拿${zh(q.to)}，東西用完 2 秒了，${zh(q.from)}沒有回到手上，也沒有提示`); } } else if (GUN[t]) this.lent = null;
    },
    why() { const s = K.s; return K.ch?.hidden ? '躲起來' : K.ch?.hands ? '舉手投降' : s.phase === 'audit' ? '打烊軋帳' : s.phase === 'closing' ? '打烊' : s.sceneplay?.on ? '對手戲' : K.ch?.on ? '被警察追' : null; },
    hinted(from) { return K.toasts.some((q) => q.t >= from && HINT.test(q.text) && !/^(F／右鍵使用|紅色大鍵使用)/.test(q.text)); },
    settleLost() {
      const q = this.lost; this.lost = null; const recent = q.op && q.t - q.op.t < 1.3 ? q.op.what : '';
      if (/^收武器/.test(recent) || this.hinted(q.t - 1)) return;
      if (GUN[q.to] && /^(換武器|從抽屜拿)/.test(recent)) return;
      if (!GUN[q.to] && q.to !== 'none') { if (/^(拿|用)/.test(recent)) { this.lent = { ...q }; return; } }
      const by = q.why ?? (recent.replace(/（.*$/, '') || '沒有按任何鍵');
      this.fail('武器不見了', `${by}→${GUN[q.to] ? '變成別把' : zh(q.to)}`, `${zh(q.from)}變成${zh(q.to)}，前一個動作「${recent || '無'}」${q.why ? `（${q.why}）` : ''}，前後 1.5 秒沒有任何提示`);
    },
    forget() { this.badK = null; this.badTold = false; this.ammo = { ...K.W.ammo }; this.reOn = false; this.loadT = 0; const t = this.text().what; this.gun = GUN[t] ? t : null; this.lost = null; this.lent = null; },
    // ---------- 按下去：前後各看一次 ----------
    async settle(sec = 0.7) { await K.run(sec); if (!this.live()) return; const w = this.wrong(this.see(), true); if (w) this.fail(w[0], w[1], w[1]); },
    before(how) { const W = K.W; const o = this.see(); this.pre = { how, live: this.live(), text: o.text, verb: o.verb, model: o.model[0] ?? 'none', shots: W.shots, ammo: { ...W.ammo }, n: throws.length, refused: W.after.refused, held: K.s.held?.kind ?? null, cur: W.cur, hover: K.s.hover?.id ?? null, lock: K.M.catches.gunLock, busy: W.cd > 0 || W.jamT > 0 || W.reloading > 0 || W.raise < 0.6, scene: !!K.s.sceneplay?.on, parry: K.M.catches.acts.filter((q) => q.parry).length }; this.op({ f: '按 F', right: '按右鍵', left: '按左鍵', touch: '按紅鍵' }[how]); },
    async after() {
      const W = K.W, a = this.pre; await K.run(0.1); if (!a.live) return null;
      const shot = W.shots > a.shots, jam = W.after.refused > a.refused, thrown = throws.slice(a.n), t = a.text.what, gun = GUN[t];
      const did = shot ? a.cur : jam ? 'jam' : thrown.length ? `丟${thrown[0]}` : K.M.catches.acts.some((q) => q.parry || q.stage === 'returned') || a.verb === '接！' ? 'catch' : 'nothing';
      const say = did === 'nothing' ? '什麼都沒發生' : did === 'jam' ? '卡彈' : did === 'catch' ? '去接東西' : did.startsWith('丟') ? `丟出${zh(did.slice(1))}` : `${zh(did)}${GUN[did]?.[1] ?? ''}`;
      this.did = did; const where = { f: 'F', right: '右鍵', left: '左鍵', touch: '紅鍵' }[a.how];
      if (shot && a.ammo[a.cur] === 0) this.fail('沒子彈還打得出去', zh(a.cur), `${zh(a.cur)}剩 0 發，按${where}照樣開槍，彈數變成 ${W.ammo[a.cur]}`);
      if (a.verb === '接！') return did;
      if (a.how === 'left') { if (!gun) return did; if ((K.s.held?.kind ?? null) !== a.held) this.fail('左鍵誤拿', '拿著武器時', `拿著${zh(t)}按左鍵，結果拿起了${zh(K.s.held?.kind ?? 'none')}`); if (did === 'nothing' && !a.busy && !a.lock && a.text.n !== 0) this.fail('左鍵沒開火', '拿著武器時', `拿著${zh(t)}按左鍵${a.hover ? `（準星在 ${a.hover}）` : '（準星前面沒有東西）'}，沒有開火`); return did; }
      if (a.how === 'right' && gun && t !== 'whip' && t !== 'knife') { if (did !== 'nothing') this.fail('右鍵不是瞄準', '拿著槍時', `拿著${zh(t)}按右鍵，結果${say}`); return did; } // 拿槍的右鍵是瞄準，不開火
      const right = gun ? [t, 'jam'] : [`丟${t === 'none' ? 'ticket' : t}`];
      if (did === 'nothing' && gun && (a.busy || a.text.n === 0 || a.text.n === '換彈')) return did;
      if (did === 'nothing' && a.lock) { this.fail('按了沒反應', '東西正飛過來', `有東西正飛過來，紅鍵寫「${a.verb}」，按${where}什麼都沒發生`); return did; }
      if (!right.includes(did)) this.fail('寫的和做的不同', `寫${zh(t)}、${say}`, `畫面上是${zh(a.model)}，右下角寫「${a.text.raw}」，紅鍵寫「${a.verb}」，按${where}卻是${say}`);
      return did;
    },
    // ---------- 擺好一個狀態（只是佈置，不算測試） ----------
    clean() {
      const s = K.s, W = K.W, P = K.P; this.mute++;
      try { if (s.held) s.react.k.drop(); W.lockT = 0; for (const k of ['pistol', 'shotgun']) { W.debug('equip', k); W.debug('ready'); } W.debug('equip', null); if (W.drawerOpen) { W.debug('open'); } P.anim.name = null; s.quitArmed = 0; s.lunch.handT = 0; if (!s.held) P.setHeld(null); if (s.holding) s.holding = null; W.trigger = false; P.stunT = 0; K.M.catches.clear(); P.pos.set(0, 0, 1.05); } finally { this.mute--; this.forget(); }
    },
    // 換班後武器沒掛回鏡頭：這是一個問題，只報一次；報完先幫它掛回去，不然後面每一格都是同一個錯，看不到別的
    heal() { const v = K.W.view; if (!v) return false; let top = v; while (top.parent) top = top.parent; if (top === g.scene) return false; g.camera.add(v); this.healed++; return true; },
  };
  { const h = K.P.handR; H.rest = { x: h.userData.base?.x ?? h.position.x, y: h.userData.base?.y ?? h.position.y, z: h.userData.base?.z ?? h.position.z, rx: h.rotation.x, rz: h.rotation.z }; }
  K.step = () => H.step();
};

// ---------- 動作：真的按鍵、滑鼠、手指 ----------
const A = {}; // 名字 → { pc, phone, run }
const act = (name, run, o = {}) => { A[name] = { name, run, pc: true, phone: true, w: 1, ...o }; };
const use = async (G, id, say) => { const got = await G.page.evaluate((x) => K.aim(x), id); if (!got) return false; await G.page.evaluate((t) => H.op(t), `${say}（${G.touch ? '點' : 'E'} ${got}）`); await G.I.use(); return true; };
const op = (G, t) => G.page.evaluate((x) => H.op(x), t);
const press = async (G, how = G.touch ? 'touch' : 'f', away = true) => { if (away) await G.page.evaluate(() => K.aimAway()); await G.page.evaluate((h) => H.before(h), how); const hit = await G.I.fire(how === 'touch' ? undefined : how); if (hit === false) { const p = await G.I.spot('#tThrow'); if (await G.page.evaluate(() => H.live() && !K.s.sceneplay?.on)) await G.page.evaluate((x) => H.fail('紅鍵按不到', x, `紅鍵被蓋住或看不見：${x}`), p?.over ?? '看不見'); return 'blocked'; } return G.page.evaluate(() => H.after()); };
// 手機上找寫著某個字的按鈕
const button = (G, re) => G.page.evaluate((r) => { const x = new RegExp(r); for (const b of document.querySelectorAll('#hud button')) { if (!x.test(b.textContent) || b.id === 'kPause') continue; const q = b.getBoundingClientRect(); if (!q.width || getComputedStyle(b).visibility === 'hidden') continue; b.id ||= `b${Math.floor(q.left)}_${Math.floor(q.top)}`; return `#${b.id}`; } return null; }, re);

act('開抽屜', (G) => use(G, 'wp:drawer', '開關抽屜'), { w: 2 });
for (const k of ['whip', 'knife', 'pistol', 'shotgun']) act(`拿${k}`, async (G) => { if (!(await G.page.evaluate(() => K.W.drawerOpen))) { if (!(await use(G, 'wp:drawer', '開關抽屜'))) return false; await G.run(0.5); } return use(G, `wp:${k}`, '從抽屜拿'); }, { w: 1.5 });
act('R', async (G) => { await op(G, '按 R'); const was = await G.page.evaluate(() => ({ ...H.text(), lock: K.W.lockT ?? 0 })); await G.I.key('r'); await G.run(0.5); await G.page.evaluate((a) => { const n = H.text(); if (H.GUN[a.what] && H.live() && n.what !== a.what && !((K.W.lockT ?? 0) > a.lock)) H.fail('按 R 換掉武器', H.GUN[n.what] ? '變成別把' : '變成空手', `拿著「${a.raw}」按 R（想換彈），變成「${n.raw}」`); }, was); }, { phone: false, w: 2 });
act('換武器', async (G) => { await op(G, '換武器'); if (G.touch) { const b = await button(G, '武器|皮鞭|換槍'); return b ? G.I.press(b) : false; } return G.I.key('Tab'); }, { w: 2 });
act('滾輪', async (G) => { await op(G, '換武器（滾輪）'); await G.I.wheel(100); }, { phone: false });
act('H', async (G) => { await op(G, '收武器（H）'); await G.I.key('h'); }, { phone: false, w: 1.5 });
act('收起來鍵', async (G) => { const b = await button(G, '收'); if (!b) return false; await op(G, '收武器（按鈕）'); return G.I.press(b); }, { pc: false });
act('換彈鍵', async (G) => { const b = await button(G, '換彈|裝填'); if (!b) return false; await op(G, '換彈（按鈕）'); return G.I.press(b); }, { pc: false });
act('按一下', (G) => press(G), { w: 4 });
act('按右鍵', (G) => press(G, 'right'), { phone: false });
act('按左鍵', (G) => press(G, 'left'), { phone: false, w: 1.5 });
act('對著東西按左鍵', async (G) => { if (!(await G.page.evaluate(() => K.aim('stamp')))) return false; return press(G, 'left', false); }, { phone: false });
act('連按不放', async (G) => { await G.page.evaluate(() => K.aimAway()); await op(G, '按住紅鍵 2.5 秒'); await G.I.hold(2.5); }, { w: 2 });
for (const [id, zh] of [['stamp', '核准章'], ['reject_stamp', '退件章'], ['ticket_roll', '號碼牌'], ['dm_rack', 'DM'], ['mh:*', '桌上的東西'], ['passbook', '存摺'], ['coinbag', '零錢袋']]) act(`拿${zh}`, (G) => use(G, id, `拿${zh}`), { w: id === 'stamp' ? 2 : 1 });
for (const [id, zh] of [['form', '單據'], ['idcard', '證件'], ['passbook_printer', '補登機'], ['counter_machine', '點鈔機'], ['keyboard', '鍵盤'], ['phone', '電話'], ['tea_cup', '飲料'], ['customer', '客人'], ['coworker', '珮珮姐'], ['mic', '麥克風'], ['lunch_bento', '便當'], ['microwave', '微波爐']]) act(`用${zh}`, (G) => use(G, id, `用${zh}`), { w: 0.6 });
act('抽屜鍵', async (G) => { await op(G, '用自己的抽屜（4）'); return G.touch ? G.I.press('#kDrawer') : G.I.key('4'); }, { w: 0.6 });
act('叫號', async (G) => { await op(G, '叫號（1）'); return G.touch ? G.I.press('#kCall') : G.I.key('1'); }, { w: 0.6 });
act('暫停牌', async (G) => { await op(G, '暫停受理（3）'); return G.touch ? G.I.press('#kPause') : G.I.key('3'); }, { w: 0.4 });
act('暫停', async (G) => { await op(G, '暫停'); const a = await G.page.evaluate(() => JSON.stringify([H.text().raw, H.verb(), K.W.ammo])); if (G.touch) await G.page.evaluate(() => K.s.onPause()); else await G.I.key('Escape'); if ((await G.page.evaluate(() => K.g.state())) !== 'paused') return false; await G.run(1.5); await G.I.press('#resume'); await G.page.evaluate((x) => { const b = JSON.stringify([H.text().raw, H.verb(), K.W.ammo]); if (b !== x) H.fail('暫停後變了', '', `暫停前 ${x}，繼續後 ${b}`); }, a); await op(G, '繼續'); }, { w: 0.8 });
act('等一下', (G) => G.run(1), { w: 0.6 });
act('轉手機', async (G) => { await op(G, '轉手機'); const v = G.page.viewportSize(); await G.page.setViewportSize({ width: v.height, height: v.width }); await G.run(0.6); await G.page.setViewportSize(v); }, { pc: false, w: 0.4 });

// ---------- 一局 ----------
const results = [];
const collect = async (G, meta) => {
  const list = await G.page.evaluate(() => { const l = H.fails.filter((f) => f.fresh); for (const f of l) f.fresh = false; return l; });
  if (list.length && G.shots < 40) { G.shots++; const file = join(OUT, `${meta.device}-${meta.part}-${results.length + G.shots}-${list[0].code}.png`.replace(/[\s/]+/g, '_')); await G.shot(file); for (const f of list) (G.shotOf ??= {})[f.key] ??= file; }
};
const open = async (device, part, seed) => {
  const G = await openGame(await browser, { base, seed, touch: device === 'phone' }); G.shots = 0; G.device = device;
  if (opt.trace) { G.page.on('console', (m) => { if (m.text().startsWith('TRACE')) console.log(device, m.text().slice(6)); }); await G.page.evaluate(() => { window.__trace = true; }); }
  await G.page.evaluate(HAND); return G;
};
const close = async (G, meta) => { await collect(G, meta); const r = await G.page.evaluate(() => ({ fails: H.fails, errors: [...new Set(K.errors)] })); for (const e of new Set([...r.errors, ...G.page.jsErrors])) r.fails.push({ key: `JS 錯誤｜${e.slice(0, 80)}`, code: 'JS 錯誤', detail: e.slice(0, 80), text: e, n: 1, shift: 0, case: '', ops: [], state: null }); for (const f of r.fails) f.shot = G.shotOf?.[f.key]; results.push({ ...meta, ...r, times: G.times ?? [], skipped: G.skipped ?? [], ran: G.ran ?? 0 }); await G.ctx.close(); };
const name = (G, n) => G.page.evaluate((x) => { H.name = x; H.ops = []; }, n);
const doOp = async (G, k) => { const r = await A[k].run(G); return r !== false; };
const NEXT = async (G) => { await G.page.evaluate(() => { H.mute++; }); try { await G.nextShift(); } finally { await G.page.evaluate(() => { H.mute--; H.forget(); }); } const v = await G.page.evaluate(async () => { H.shift++; H.mute++; const v0 = K.W.view; let top = v0; while (top?.parent) top = top.parent; K.W.debug('equip', 'pistol'); await K.run(0.6); const seen = H.models().size; const w = seen ? null : H.wrong(); if (!seen) { H.name = `第 ${H.shift} 班`; H.op('再上一班'); H.op('拿手槍'); H.fail('換班後只剩手', '', `第 ${H.shift} 班（按「再上一班」之後）拿出武器，${w ? w[1] : '畫面上沒有武器'}`); } return seen; }); if (!v) { await collect(G, { device: G.device, part: 'shift' }); await G.page.evaluate(() => H.heal()); } await G.page.evaluate(() => { K.W.debug('equip', null); H.mute--; H.clean(); }); return v; };

// ---------- 窮舉：每一種手上的狀態 × 每一個動作 ----------
const ENTER = {
  空手: [], whip: ['拿whip'], knife: ['拿knife'], pistol: ['拿pistol'], shotgun: ['拿shotgun'],
  手槍打光: ['拿pistol', '打光'], 霰彈槍打光: ['拿shotgun', '打光'], 印章: ['拿核准章'], 退件章: ['拿退件章'], 號碼牌: ['拿號碼牌'], 桌上的東西: ['拿桌上的東西'],
  手槍再拿印章: ['拿pistol', '拿核准章'], 印章再拿手槍: ['拿核准章', '拿pistol'], 皮鞭再拿號碼牌: ['拿whip', '拿號碼牌'],
};
act('打光', async (G) => { await G.page.evaluate(() => { const W = K.W; for (const k of ['pistol', 'shotgun']) if (k === W.cur) W.ammo[k] = 1; H.forget(); }); await G.run(0.4); await press(G); }, { w: 0 }); // 剩一發，真的打出去；接下來就是換彈中
const grid = (device) => Object.keys(ENTER).flatMap((s) => Object.values(A).filter((a) => a[device] && a.w).map((a) => `${s}+${a.name}`));
// 換班；下不了班就記下來、重開一班繼續，不要整頁中斷
const nextOr = async (G, meta) => { try { await NEXT(G); } catch (e) { const t = e.message.split('\n')[0]; await G.page.evaluate((x) => H.fail('下不了班', '', x), t); await collect(G, meta); await G.page.evaluate(async () => { H.mute++; H.shift++; await K.fresh(); H.heal(); H.mute--; H.clean(); }); } };
async function runGrid(device, list, seed, part) {
  const G = await open(device, 'all', seed), meta = { device, part: 'all', seed }; G.skipped = []; G.ran = 0;
  const per = Math.ceil(list.length / SHIFTS);
  for (let i = 0; i < list.length; i++) {
    if (i && i % per === 0) await nextOr(G, meta);
    if (i % per === 0) await G.page.evaluate(async () => { H.mute++; await K.run(0.2); K.empty(); H.mute--; });
    const [st, what] = list[i].split('+'), t1 = Date.now(); if (G.lap) G.times.push(G.lap); G.times ??= []; G.lap = null;
    await G.page.evaluate(() => { H.clean(); if (K.g.state() !== 'play') document.getElementById('resume')?.click(); });
    if (/客人|單據|證件|存摺|零錢袋|補登機/.test(what)) await G.page.evaluate(async () => { H.mute++; if (!K.s.svc) await K.guest('uncle', { cat: '硬幣換鈔與現金' }) || await K.guest(); H.mute--; });
    await name(G, list[i]);
    let ok = true; for (const e of ENTER[st]) { if (!(await doOp(G, e))) { ok = false; break; } await G.run(e === '打光' ? 0.3 : 0.6); }
    const done = () => { G.lap = [list[i], Date.now() - t1]; };
    if (!ok) { G.skipped.push(`${list[i]}（擺不出狀態）`); continue; }
    if (!(await doOp(G, what))) { G.skipped.push(list[i]); continue; }
    G.ran++; done();
    await G.page.evaluate(() => H.settle(0.8)); await collect(G, meta);
    if (await G.page.evaluate(() => H.live())) { await press(G); await G.page.evaluate(() => H.settle(1.6)); await collect(G, meta); done(); }
  }
  await close(G, meta);
}

// ---------- 隨機：一班接一班，愛怎麼按就怎麼按 ----------
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
async function runRandom(device, seed) {
  const G = await open(device, 'random', seed), meta = { device, part: 'random', seed }, r = rng(seed * 7919 + (device === 'phone' ? 5 : 0)), list = Object.values(A).filter((a) => a[device] && a.w), sum = list.reduce((n, a) => n + a.w, 0); G.ran = 0; G.skipped = [];
  for (let n = 0; n < SHIFTS; n++) {
    if (n) await nextOr(G, meta);
    await name(G, `隨機 第 ${n + 1} 班`);
    for (let i = 0; i < STEPS && (await G.page.evaluate(() => K.g.state() === 'play' && K.s.phase === 'shift')); i++) {
      if (await G.page.evaluate(() => K.s.bail || K.ch?.act || K.s.sceneplay?.on)) { await G.run(2); continue; }
      let x = r() * sum, a = list[0]; for (const q of list) { if ((x -= q.w) <= 0) { a = q; break; } }
      if (r() < 0.02) await G.page.evaluate(() => { const c = K.s.crowd.list.find((q) => !q.rage && K.s.react.rage.can(q) && q.state === 'waiting'); if (c) { H.op('奧客衝進來'); K.s.react.rage.war(c); } });
      if (await a.run(G) !== false) G.ran++;
      await G.run(0.1 + r() * 0.7); if (r() < 0.5) await G.page.evaluate(() => H.settle(0.7)); await collect(G, meta);
    }
    await G.page.evaluate(async () => { await K.until(() => !K.s.bail && !K.ch?.act && !K.s.sceneplay?.on, 60); if (K.g.state() === 'paused') document.getElementById('resume').click(); });
    if ((await G.page.evaluate(() => K.g.state())) !== 'play') break;
  }
  await close(G, meta);
}

// ---------- 會把手上的東西拿走的事 ----------
const holding = async (G, st) => { for (const e of ENTER[st]) { await doOp(G, e); await G.run(0.6); } };
const W_ = {};
const world = (n, f, o = {}) => { W_[n] = { name: n, f, ...o }; };
const P_ = (G, f, x) => G.page.evaluate(f, x);
const check = async (G) => { await P_(G, () => H.settle(0.8)); if (await P_(G, () => H.live())) { await press(G); await P_(G, () => H.settle(1.6)); } };
for (const st of ['pistol', '印章', '手槍再拿印章', '霰彈槍打光']) {
  world(`${st}：對手戲開演、演完`, async (G) => { await holding(G, st); await op(G, '對手戲開演'); await P_(G, async () => { let out = null; K.s.playScene('know_who_i_am', { place: true }).then((r) => { out = r; }); await K.until(() => K.s.sceneplay?.on || out, 40); }); await check(G); await P_(G, async () => { H.op('對手戲演完'); await K.until(() => { const p = K.s.sceneplay; if (p?.phase === 'choose' && p.think > 0.4) p.pick(0); return !p; }, 120); await K.run(1); }); await check(G); });
  world(`${st}：對手戲演到一半走開`, async (G) => { await holding(G, st); await op(G, '對手戲開演'); await P_(G, async () => { K.s.playScene('know_who_i_am', { place: true }); await K.until(() => K.s.sceneplay?.on, 40); await K.run(3); H.op('走開，打斷對手戲'); K.P.pos.set(3, 0, 2); await K.run(4); await K.until(() => !K.s.sceneplay, 20); }); await check(G); });
  world(`${st}：奧客衝進來動手`, async (G) => { await holding(G, st); await P_(G, async () => { H.op('奧客衝進來'); for (let i = 0; i < 6 && !K.s.react.rage.list.length; i++) { const c = K.s.crowd.list.find((q) => K.s.react.rage.can(q) && q.state === 'waiting'); if (c) K.s.react.rage.war(c); else { K.s.crowd.arrive(K.s.deck.draw()); await K.run(4); } } await K.run(9); }); await check(G); await G.run(4); await check(G); });
  world(`${st}：被警察追、躲起來再出來`, async (G) => { await holding(G, st); await P_(G, async () => { H.op('警察衝進來'); K.s.police.pursue(2, '測試'); await K.until(() => K.ch.on, 20); await K.run(1); H.op('躲到櫃檯底下'); K.P.pos.set(0, 0, 1.05); K.ch.hide('desk'); await K.run(2.5); }); await collect(G, { device: G.device, part: 'world' }); await P_(G, async () => { H.op('從櫃檯底下出來'); K.P.keys.s = true; await K.run(2); K.P.keys = {}; await K.run(0.6); }); await check(G); });
  world(`${st}：被捕、保釋回來`, async (G) => { await holding(G, st); await P_(G, async () => { H.op('警察衝進來'); K.s.police.pursue(2, '測試'); await K.until(() => K.s.bail || K.g.state() !== 'play', 100); H.op('被抓、上警車'); await K.until(() => !K.s.bail, 60); H.op('保釋回來'); await K.run(2); }); await check(G); await P_(G, async () => { await K.until(() => !(K.W.lockT > 0), 60); await K.run(1); }); await doOp(G, '拿pistol'); await check(G); });
  world(`${st}：打烊`, async (G) => { await holding(G, st); await P_(G, async () => { H.op('時間到 15:30，打烊'); K.empty(); K.s.minutes = 15 * 60 + 29.95; await K.until(() => K.s.phase === 'closing', 5); await K.run(1); }); await check(G); await P_(G, async () => { H.op('等軋帳'); await K.until(() => K.s.phase === 'audit', 60); await K.run(2); }); await check(G); });
  world(`${st}：擺暫停牌去茶水間吃飯`, async (G) => { await holding(G, st); await doOp(G, '暫停牌'); await G.run(1); await check(G); await doOp(G, '用微波爐'); await check(G); await doOp(G, '用便當'); await check(G); });
}
for (const st of ['pistol', 'shotgun', 'whip', 'knife', '手槍再拿印章']) {
  world(`${st}：舉槍被警察瞄準、中槍`, async (G) => { await holding(G, st); await P_(G, async () => { H.op('警察拔槍衝進來'); K.s.police.pursue(3, '測試'); K.P.pos.set(0, 0, 1.6); await K.until(() => K.P.shotDown || K.ch.act || K.s.bail, 45); H.op('中槍'); await K.until(() => !K.s.bail && !K.ch.act && !K.P.shotDown && !K.ch.on, 90); H.op('回來上班'); await K.run(2); }); await check(G); });
  world(`${st}：對著阿嬤，被沒收再還回來`, async (G) => { await P_(G, async () => { H.mute++; await K.guest('grandma'); H.mute--; }); await holding(G, st); await P_(G, async () => { K.P.pos.set(0, 0, 1.05); K.look(K.head(K.s.svc.customer.person)); await K.run(0.1); K.look(K.head(K.s.svc.customer.person)); }); await press(G, undefined, false); await check(G); await P_(G, async () => { H.op('等阿嬤還回來'); await K.until(() => !(K.W.lockT > 0), 60); await K.run(1); }); await check(G); await doOp(G, '換武器'); await check(G); });
  world(`${st}：東西丟出去被客人接住丟回來`, async (G) => { await P_(G, async () => { H.mute++; await K.guest('uncle'); K.W.debug('equip', null); K.M.catches.force = true; H.mute--; }); await P_(G, async () => { const c = K.s.svc.customer; K.look(K.head(c.person)); await K.run(0.1); K.look(K.head(c.person)); }); await press(G, undefined, false); await P_(G, () => K.until(() => K.M.catches.acts.some((q) => q.stage === 'hold' || q.stage === 'windup'), 3)); await holding(G, st === '手槍再拿印章' ? '印章再拿手槍' : st); await P_(G, () => K.until(() => K.M.catches.prompting, 3)); await press(G, undefined, false); await P_(G, () => { K.M.catches.force = false; }); await G.run(3); await check(G); });
}
world('手機：換彈、換武器、收起來都有鍵可以按', async (G) => { await holding(G, 'pistol'); for (const [n, re] of [['換彈', '換彈|裝填'], ['換武器', '武器|換槍'], ['收起來', '收']]) { const b = await button(G, re), p = b && (await G.I.spot(b)); if (!p?.ok) await P_(G, ([x, y]) => H.fail('手機沒有這顆鍵', x, `拿著手槍，畫面上找不到按得到的「${x}」鍵${y ? `（被 ${y} 蓋住）` : ''}`), [n, p?.over ?? null]); } }, { only: 'phone' });
world('滅火器、珍奶、蛋捲：拿著槍去拿', async (G) => { await holding(G, 'pistol'); await P_(G, async () => { H.op('事件叫你放下手上的東西（硬幣、廟公退件時會這樣）'); K.s.react.k.drop(); }); await doOp(G, '拿桌上的東西'); await check(G); await doOp(G, '按一下'); await check(G); });

async function runWorld(device, list) {
  const G = await open(device, 'world', 1), meta = { device, part: 'world', seed: 1 }; G.ran = 0; G.skipped = [];
  for (let i = 0; i < list.length; i++) {
    const w = W_[list[i]];
    // 每一件事都要乾淨的一班。第一件用真的第一班，之後都是「再上一班」：正好第二班以後也測到
    if (i) await G.page.evaluate(async () => { H.mute++; H.shift++; await K.fresh(); H.heal(); H.mute--; });
    await G.page.evaluate((c) => { if (!c) K.empty(); K.toasts.length = 0; H.clean(); }, /對手戲|奧客|阿嬤|接住/.test(w.name)); await name(G, w.name);
    const t1 = Date.now(); try { await w.f(G); G.ran++; } catch (e) { G.skipped.push(`${w.name}（${e.message.split('\n')[0].slice(0, 120)}）`); }
    await collect(G, meta); (G.times ??= []).push([w.name, Date.now() - t1]); if (opt.trace || opt.times) console.log(`  … ${device} ${w.name} ${((Date.now() - t1) / 1000).toFixed(1)} 秒`);
  }
  await close(G, meta);
}

// ---------- 已經回報過的：一定要抓得到，修好之後一定要全過 ----------
const KNOWN = [
  ['6 打光正在換彈時換成別把再換回來，彈數不會變負', 'pc', async (G) => { await holding(G, 'pistol'); await G.page.evaluate(() => { K.W.ammo.pistol = 1; H.forget(); }); await G.run(0.4); await press(G); await G.run(0.3); await doOp(G, '拿whip'); await G.run(0.6); await doOp(G, '拿pistol'); await G.run(0.4); await press(G); await G.run(0.5); }, ['彈數變負', '沒子彈還打得出去']],
  ['1 按 R 不會換掉武器', 'pc', async (G) => { await holding(G, 'pistol'); await doOp(G, 'R'); await doOp(G, 'R'); await G.run(1.6); }, ['按 R 換掉武器']],
  ['2 再點一次抽屜，槍不會默默收掉', 'pc', async (G) => { await holding(G, 'pistol'); await doOp(G, '開抽屜'); await G.run(2); }, ['武器不見了']],
  ['2 再點一次抽屜，槍不會默默收掉', 'phone', async (G) => { await holding(G, 'pistol'); await doOp(G, '開抽屜'); await G.run(2); }, ['武器不見了']],
  ['3 拿著槍去拿核准章，看到的、寫的、做的要一樣', 'pc', async (G) => { await holding(G, '手槍再拿印章'); await check(G); }, ['看到和寫的不同', '紅鍵的字不對', '寫的和做的不同']],
  ['3 拿著槍去拿退件章，看到的、寫的、做的要一樣', 'phone', async (G) => { await holding(G, 'pistol'); await doOp(G, '拿退件章'); await check(G); }, ['看到和寫的不同', '紅鍵的字不對', '寫的和做的不同']],
  ['4 拿著槍按左鍵會開火，不會誤拿', 'pc', async (G) => { await holding(G, 'pistol'); await doOp(G, '按左鍵'); await G.run(0.6); await doOp(G, '對著東西按左鍵'); await G.run(0.6); }, ['左鍵沒開火', '左鍵誤拿']],
  ['5 第二班、第三班拿得出武器，不會只剩手', 'pc', async (G) => { await NEXT(G); await NEXT(G); }, ['換班後只剩手']],
  ['5 第二班、第三班拿得出武器，不會只剩手', 'phone', async (G) => { await NEXT(G); await NEXT(G); }, ['換班後只剩手']],
];
async function runKnown(device) {
  const G = await open(device, 'known', 1), meta = { device, part: 'known', seed: 1 }; G.ran = 0; G.known = [];
  for (const [n, d, f, codes] of KNOWN.filter((k) => k[1] === device)) {
    const n0 = await G.page.evaluate(() => { K.toasts.length = 0; H.clean(); return H.fails.reduce((a, f) => a + f.n, 0); }); await name(G, n); const t1 = Date.now(); await f(G); await collect(G, meta); G.ran++; (G.times ??= []).push([n, Date.now() - t1]);
    const hit = await G.page.evaluate(([c]) => H.fails.filter((x) => c.includes(x.code)).map((x) => x.text), [codes]), n1 = await G.page.evaluate(() => H.fails.reduce((a, f) => a + f.n, 0));
    known.push({ name: n, device, ok: n1 === n0, hit });
  }
  await close(G, meta);
}

// ---------- 排班、跑 ----------
const known = [], t0 = Date.now(), browser = launch(), jobs = [];
const chunk = (l, n) => Array.from({ length: n }, (_, i) => l.filter((_x, k) => k % n === i)).filter((x) => x.length);
for (const d of DEVICES) {
  if (PARTS.includes('known') && !opt.case) jobs.push(() => runKnown(d));
  if (PARTS.includes('world')) { const l = Object.values(W_).filter((_w, i) => i % PARTS_N === PART - 1).filter((w) => (!w.only || w.only === d) && (!opt.case || w.name.includes(opt.case))).map((w) => w.name); for (const c of chunk(l, Math.min(4, Math.ceil(l.length / 8)))) jobs.push(() => runWorld(d, c)); }
  if (PARTS.includes('all')) { const l = grid(d).filter((_x, i) => i % PARTS_N === PART - 1).filter((x) => !opt.case || x === opt.case); for (const [i, c] of chunk(l, Math.min(6, Math.ceil(l.length / 60))).entries()) jobs.push(() => runGrid(d, c, 1 + i)); }
  if (PARTS.includes('random') && !opt.case) for (const s of SEEDS) jobs.push(() => runRandom(d, s));
}
let k = 0; await Promise.all(Array.from({ length: Math.min(JOBS, jobs.length) }, async () => { while (k < jobs.length) { const j = jobs[k++]; try { await j(); } catch (e) { results.push({ device: '?', part: '?', seed: 0, crash: e.message.split('\n')[0], fails: [], ran: 0, skipped: [] }); console.log(`？ 有一頁中斷：${e.message.split('\n')[0]}`); } } }));
await (await browser).close();

// ---------- 結果 ----------
if (known.length) { console.log('已經回報過的'); for (const r of known.sort((a, b) => a.name.localeCompare(b.name))) console.log(`  ${r.ok ? '✓' : '✗'} [${r.device}] ${r.name}${r.ok ? '' : `　${r.hit.slice(0, 2).join('；')}`}`); }
const all = new Map();
for (const r of results) for (const f of r.fails) { const key = `${f.code}｜${f.detail}`, o = all.get(key) ?? { code: f.code, detail: f.detail, text: f.text, n: 0, where: new Set(), cases: [], shot: null, ops: f.ops, first: `${r.part} 種子 ${r.seed} 第 ${f.shift} 班` }; o.n += f.n; o.shot ??= f.shot; o.where.add(r.device); if (f.case) o.cases.push(`${r.device}:${f.case}`); all.set(key, o); }
const byCode = new Map(); for (const o of all.values()) (byCode.get(o.code) ?? byCode.set(o.code, []).get(o.code)).push(o);
console.log(`\n${results.reduce((n, r) => n + r.ran, 0)} 個動作，${byCode.size} 種問題（細分 ${all.size} 項），${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
for (const [code, l] of [...byCode].sort((a, b) => b[1].reduce((n, o) => n + o.n, 0) - a[1].reduce((n, o) => n + o.n, 0))) {
  console.log(`\n✗ ${code}　${l.reduce((n, o) => n + o.n, 0)} 次`);
  for (const o of l.sort((a, b) => b.n - a.n).slice(0, 6)) console.log(`   · ${o.text}　（${[...o.where].join('、')}，${o.n} 次）\n     情況：${o.cases.slice(0, 3).join('、') || o.first}　步驟：${o.ops.slice(-5).join(' → ') || '—'}\n     截圖：${o.shot ?? '—'}`);
  if (l.length > 6) console.log(`   · 還有 ${l.length - 6} 項（--json 看全部）`);
}
const times = results.flatMap((r) => (r.times ?? []).map(([n, ms]) => [`${r.device}:${n}`, ms])).sort((a, b) => b[1] - a[1]); if (opt.times) console.log(`\n最花時間的：${times.slice(0, 15).map(([n, ms]) => `${n} ${(ms / 1000).toFixed(1)} 秒`).join('、')}`);
const skip = results.flatMap((r) => (r.skipped ?? []).map((s) => `${r.device}:${s}`)); if (skip.length) console.log(`\n沒做到的 ${skip.length} 格：${skip.slice(0, 12).join('、')}${skip.length > 12 ? '……' : ''}`);
if (opt.json) writeFileSync(opt.json, JSON.stringify({ known, results: results.map((r) => ({ ...r })) }, null, 1));
const crash = results.filter((r) => r.crash).length;
process.exit(all.size || crash ? 1 : 0);
