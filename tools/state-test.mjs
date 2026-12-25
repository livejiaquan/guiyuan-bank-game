// 同一件事記在兩個地方，會不會講不一樣的話。清單和理由在 docs/state/README.md，這裡測最容易出包的五個（手上的東西另外在 hand-test）：
//   ① 換班：按「再上一班」之後留用的東西（武器、抽屜、推車……）還在不在場上，舊的有沒有清掉，按一下會不會做兩次
//   ② 客人站哪：名單上寫的狀態、椅子的登記、櫃檯正在辦的是誰、人真的站在哪
//   ③ 櫃檯上的東西：清單、場景、手上、桌上原位
//   ④ 誰在講話：聲音、字幕名字、對話框、嘴巴
//   ⑤ 鏡頭歸誰管：對手戲、躲、被抓、保釋、暫停結束之後，有沒有完整還給玩家
// 真的按鍵、滑鼠、手指（tools/play-kit.mjs）。每一格都看，連著錯一段時間才算（過渡動畫不算）。每一班做一輪同樣的事，連玩三班。
//
//   node tools/state-test.mjs [網址]  --device=pc,phone  --shifts=3  --seed=1  --only=辦客人,換手（情境名字）  --shot=資料夾  --json=檔案  --trace
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { args, launch, openGame } from './play-kit.mjs';

const { opt, base } = args();
const DEVICES = (opt.device ?? 'pc,phone').split(','), SHIFTS = +(opt.shifts ?? 3), SEED = +(opt.seed ?? 1);
const OUT = typeof opt.shot === 'string' ? opt.shot : mkdtempSync(join(tmpdir(), 'state-test-')); mkdirSync(OUT, { recursive: true });

const WATCH = () => {
  const { g, V } = K, $ = (id) => document.getElementById(id), rootOf = (o) => { let n = o; while (n?.parent) n = n.parent; return n; }, inScene = (o) => rootOf(o) === g.scene;
  const X = window.X = {
    fails: [], since: new Map(), shift: 1, name: '', ops: [], seen: new Set(), quiet: 0, mute: 0,
    op(t) { this.ops.push(t); if (this.ops.length > 40) this.ops.shift(); if (window.__trace) console.log(`TRACE 第 ${this.shift} 班 ${K.t.toFixed(1)} ${this.name}：${t}`); },
    fail(no, key, text) { const o = this.fails.find((f) => f.no === no && f.key === key); if (o) { o.n++; return; } this.fails.push({ no, key, text, n: 1, shift: this.shift, name: this.name, t: +K.t.toFixed(1), ops: this.ops.slice(-6), fresh: true }); },
    // 連著 sec 秒都是錯的才記；同一次只記一次
    hold(no, id, wrong, sec, key, text) { const k = `${no}|${id}`, q = this.since.get(k); if (!wrong) { this.since.delete(k); return; } if (!q) { this.since.set(k, { t: K.t, told: false }); return; } if (!q.told && K.t - q.t > sec) { q.told = true; this.fail(no, key, typeof text === 'function' ? text() : text); } },
    busy() { const s = K.s, ch = K.ch; return !!s.bail || !!ch?.act || !!ch?.jailed || !!s.sceneplay || !!s.react.greet?.on; },

    // ② 客人
    crowd() {
      const s = K.s, list = s.crowd.list, spot = s.branch.anchors.custSpot, free = !this.busy() && !K.ch?.on;
      for (const c of list) {
        if (!c.__go) { const go = c.goTo; c.__go = []; c.goTo = function (pts, ...r) { const e = [pts].flat().at(-1), by = (new Error().stack ?? '').split('\n').slice(2, 5).map((l) => l.trim().replace(/^at /, '').replace(/ ?\(?https?:.*/, '')).filter(Boolean).join(' ← '); c.__go.push(`${K.t.toFixed(0)} 秒 ${by} 要他去 (${e?.x?.toFixed(1)}, ${e?.z?.toFixed(1)})`); if (c.__go.length > 4) c.__go.shift(); return go.call(this, pts, ...r); }; }
        this.seen.add(c.person); const n = `A${c.number}`, p = c.person.group.position, rage = !!c.rage || !!s.react.rage?.list?.some((r) => r.c === c || r === c), down = K.M.bodies.busy?.(c.person) || K.M.bodies.isDown(c.person);
        this.hold('②', `${n}場`, !inScene(c.person.group), 0.6, '名單上有這個人，場上沒有', () => `${n}（${c.state}）在名單上，人不在場景裡`);
        this.hold('②', `${n}窗`, free && c.state === 'at_window' && s.svc?.customer !== c && !rage && !down, 3, '站在窗口卻沒有人在辦他', () => `${n} 的狀態是「在窗口」，櫃檯正在辦的是 ${s.svc ? `A${s.svc.customer.number}` : '沒有人'}`);
        // 你把他的存摺丟出去，他會自己跑去撿回來（reactions.js 的 owned_fetch）：走路和彎腰撿的時候不算，但 20 秒內一定要回到窗口
        const far = free && c.state === 'at_window' && s.svc?.customer === c && !rage && !down && Math.hypot(p.x - spot.x, p.z - spot.z) > 1.3, farMsg = () => `${n} 正在辦，人離窗口 ${Math.hypot(p.x - spot.x, p.z - spot.z).toFixed(1)} 公尺。動作 ${c.person.action}；最後幾次走路：${c.__go?.join('；') || '沒有'}`;
        this.hold('②', `${n}離`, far && !c.path.length && !/pick_up|beg/.test(c.person.action), 2.5, '正在辦的客人不在窗口前', farMsg); this.hold('②', `${n}離很久`, far, 20, '正在辦的客人離開窗口超過 20 秒', farMsg);
        // 去找警衛告狀、看熱鬧的人會站在那裡一下再自己走回座位（reactions.js 的 sendHome，最久排 9 秒）：超過 10 秒沒有要走才是真的忘了
        this.hold('②', `${n}椅`, free && c.state === 'waiting' && c.seat && !c.standing && !rage && !down && !(c.path?.length) && !c.onArrive && Math.hypot(p.x - c.seat.pos.x, p.z - c.seat.pos.z) > 1, 10, '登記坐在椅子上，人不在那裡', () => `${n} 登記在 (${c.seat.pos.x.toFixed(1)}, ${c.seat.pos.z.toFixed(1)}) 的椅子，人在 (${p.x.toFixed(1)}, ${p.z.toFixed(1)})。現在 ${K.t.toFixed(0)} 秒，動作 ${c.person.action}；最後幾次走路：${c.__go?.join('；') || '沒有'}`);
        if (free && c.state === 'waiting' && !c.path?.length) for (const d of list) if (d !== c && d.number > c.number && d.state === 'waiting' && !d.path?.length) { const q = d.person.group.position; this.hold('②', `${n}疊${d.number}`, Math.hypot(p.x - q.x, p.z - q.z) < 0.22, 4, '兩個客人疊在同一個位置', () => `${n} 和 A${d.number} 疊在一起`); }
      }
      for (const [i, q] of s.branch.anchors.seats.entries()) this.hold('②', `座${i}`, !!q.taken && (!list.includes(q.taken) || q.taken.seat !== q), 1.5, '椅子登記著已經不在的人', () => `第 ${i + 1} 張椅子登記給 A${q.taken.number}（${q.taken.state}），他${list.includes(q.taken) ? '沒有坐這張' : '已經不在名單上'}`);
      { const sit = s.branch.anchors.seats, real = list.filter((c) => c.seat).length, taken = sit.filter((q) => q.taken).length; this.hold('②', '沒椅子', taken >= sit.length && real < sit.length - 2, 1.5, '椅子沒人坐卻都登記有人，新客人只能站著', () => `${sit.length} 張椅子都登記有人，場上真的有位子的客人只有 ${real} 個`); }
      const now = new Set(list.map((c) => c.person)), after = K.W.after, kept = JSON.stringify; void kept;
      for (const p of this.seen) if (!now.has(p)) { const on = inScene(p.group) && K.shown(p.group), body = [...(after.list ?? []), ...(after.corpses ?? []), ...(after.dead ?? [])].some((c) => c.person === p || c.c?.person === p) || K.M.bodies.isDown(p) || K.M.bodies.busy?.(p) || (after.job?.load ?? []).some((c) => c.person === p); this.hold('②', `鬼${p.group.id}`, on && !body && !this.busy() && !K.ch?.on && !s.errand && !s.absurd?.on, 6, '名單上沒有、卻還站在場上的人', () => { const q = p.group.position; return `有個人已經不在名單上，卻還在 (${q.x.toFixed(1)}, ${q.z.toFixed(1)})`; }); if (!on) this.seen.delete(p); }
    },
    // ③ 櫃檯
    desk() {
      const s = K.s, an = s.branch.anchors, docs = ['form', 'idcard', 'passbook', 'cash', 'coinbag'], on = {}; const idOf = (o) => { let id = o.userData.interact?.id ?? null; if (!id) o.traverse((c) => { id ??= c.userData.interact?.id ?? null; }); return id; };
      for (const m of s.dynamic) { this.hold('③', `單${m.id}`, !inScene(m), 0.4, '清單上有、桌上沒有', () => `「${idOf(m) ?? m.name}」在可以點的清單上，場景裡沒有`); const id = idOf(m); if (docs.includes(id)) on[id] = (on[id] ?? 0) + 1; }
      for (const o of g.scene.children) { const id = idOf2(o); if (docs.includes(id) && !s.dynamic.includes(o)) this.hold('③', `留${o.id}`, true, 1.5, '客人走了，東西還留在桌上', () => `桌上有一份「${id}」不屬於任何人，點了也沒反應`); }
      for (const id of docs) this.hold('③', `重${id}`, (on[id] ?? 0) + (s.held?.kind === id ? 1 : 0) > 1, 0.8, '同一份東西變成兩份', () => `「${id}」桌上 ${on[id] ?? 0} 份，手上 ${s.held?.kind === id ? 1 : 0} 份`);
      this.hold('③', '沒人', !s.svc && !this.busy() && docs.some((d) => on[d]), 2.5, '沒有在辦客人，桌上卻有文件', () => `沒有客人在窗口，桌上還有 ${docs.filter((d) => on[d]).join('、')}`);
      for (const [k, o, zh] of [['stamp', an.stamp, '核准章'], ['reject_stamp', an.rejectStamp, '退件章']]) { const hand = s.held?.kind === k; this.hold('③', `${k}二`, hand && o.visible, 0.4, '印章同時在手上和桌上', `${zh}在手上，桌上也還有一顆`); this.hold('③', `${k}無`, !hand && !o.visible, 6, '印章不見了', `${zh}不在手上，桌上 6 秒了也沒有`); }
      for (const it of K.M.breakables.items) if (it.state === 'held') this.hold('③', `小${it.i}`, s.held?.kind !== it.kind, 1, '桌上的東西記成「在手上」，手上沒有', () => `${it.label} 記成在手上，手上是 ${s.held?.kind ?? '空的'}`);
      { const o = s.hover?.obj?.group ?? s.hover?.obj; if (o?.isObject3D) this.hold('③', '準星', !inScene(o), 0.5, '準星對到已經不在場上的東西', () => `準星提示「${s.hover.id}」，東西已經不在場上`); }
    },
    // ④ 說話
    talk() {
      const s = K.s, d = s.director, c = d.cur, sub = !$('subtitle').classList.contains('hidden') && $('subText').textContent.trim(), line = g.hud.subLine; this.quiet = c || s.voice.current ? 0 : this.quiet + K.DT;
      this.hold('④', '字幕', !!sub && this.quiet > 5.5 && !this.busy(), 0.5, '沒有人在講話，字幕還掛著', () => `安靜 ${this.quiet.toFixed(0)} 秒了，字幕還寫著「${$('subText').textContent.slice(0, 20)}」`);
      this.hold('④', '框', (d.pack?.list?.length ?? 0) > 0 && this.quiet > 5.5 && !this.busy(), 0.5, '沒有人在講話，對話框還在', () => `安靜 ${this.quiet.toFixed(0)} 秒了，畫面上還有 ${d.pack.list.length} 個對話框`);
      if (c) { this.hold('④', '名字', !!sub && line === c && !!c.name && $('subWho').textContent !== c.name, 0.5, '字幕的名字不是正在講話的人', () => `正在講的是「${c.name}」，字幕寫「${$('subWho').textContent}」`); this.hold('④', '人走', !!c.person?.group && !inScene(c.person.group), 1, '講話的人已經不在場上', () => `「${c.name}」還在講「${(c.text ?? '').slice(0, 16)}」，人已經不在場景裡`); } else { this.hold('④', '名字', false); this.hold('④', '人走', false); }
      const mouths = this.people().filter((p) => p !== c?.person && p._mouthOpen > 0.06); this.hold('④', '嘴', !!c?.person && c.sounding && mouths.length > 0 && c.person._mouthOpen !== undefined, 1.6, '兩個人的嘴巴同時在動', () => `「${c.name}」在講話，另外還有 ${mouths.length} 個人嘴巴也在動`);
      this.hold('④', '空嘴', this.quiet > 3 && mouths.length > 0 && !this.busy(), 1, '沒有聲音，嘴巴還在動', `${mouths.length} 個人沒有在講話，嘴巴還在動`);
    },
    people() { const s = K.s; return [...s.crowd.list.map((c) => c.person), s.coworker, s.boss, s.guard, ...s.police.officers].filter((p) => p?.group && inScene(p.group)); },
    // ⑤ 鏡頭和操作權
    camera() {
      const s = K.s, P = K.P, cam = g.camera, b = document.body.classList, idle = !this.busy() && !K.ch?.on && !K.ch?.hidden && !s.absurd?.rig && !P.shotDown && s.phase !== 'ended';
      const h = (id, bad, key, text, sec = 1.2) => this.hold('⑤', id, idle && bad, sec, key, text);
      // 拉近讓你讀電腦螢幕（eyes.js 的 peek，最多 5 秒）是正常的：拉近結束之後還沒還原才算錯；拉近本身超過時間沒有放開也算錯
      const z = s.eyes?.zoom ?? null; if (z !== this.zoom) { this.zoom = z; this.zoomT = 0; } else if (z) this.zoomT += K.DT;
      h('視野', !z && cam.userData.fovOverride != null, '視野沒有還原', () => `鏡頭視野還被鎖在 ${(+cam.userData.fovOverride).toFixed(0)} 度`);
      h('拉近', !!z && this.zoomT > 5.2, '拉近螢幕之後沒有放開', () => `拉近 ${this.zoomT.toFixed(0)} 秒了還沒放開，鏡頭視野 ${(+cam.userData.fovOverride).toFixed(0)} 度`);
      h('操作', !P.enabled, '操作沒有還給玩家', '什麼都沒在演，鍵盤滑鼠卻沒有作用');
      h('速度', P.pace !== 1, '走路速度沒有還原', () => `走路速度停在平常的 ${P.pace} 倍`, 2);
      h('位置', Math.hypot(cam.position.x - P.pos.x, cam.position.z - P.pos.z) > 0.12, '鏡頭不在玩家身上', () => `鏡頭離玩家 ${Math.hypot(cam.position.x - P.pos.x, cam.position.z - P.pos.z).toFixed(2)} 公尺`);
      h('方向', !(P.stunT > 0) && Math.abs(Math.sin((cam.rotation.y - P.yaw) / 2)) > 0.05, '鏡頭方向和玩家的不同', '轉頭的時候畫面沒有跟著轉');
      h('時間', s.timeScale !== 1 && !(s.slowmo > 0), '慢動作沒有結束', () => `時間還停在 ${s.timeScale} 倍`, 1.5);
      for (const [c, zh] of [['in-scene', '對手戲'], ['cuffed', '上銬'], ['hiding', '躲起來'], ['chased', '被追']]) h(c, b.contains(c), `畫面還留在「${zh}」的樣子`, `已經沒有${zh}了，畫面上的按鍵還是照${zh}的時候藏著`, 1.5);
    },
    // ① 換班：第一班的時候記下武器、碰撞、收屍這些會留用的東西裡，哪些在場上
    keep() {
      const out = new Map(), done = new Set(), walk = (o, path, deep) => { if (!o || typeof o !== 'object' || done.has(o)) return; done.add(o); for (const k of Object.keys(o)) { if (/^(m|s|shift|react|branch|scene|camera|root|parent|world|audio)$/.test(k)) continue; const v = o[k]; if (!v || typeof v !== 'object') continue; if (v.isObject3D) out.set(`${path}.${k}`, inScene(v)); else if (deep && !v.isBufferGeometry && !v.isMaterial && !ArrayBuffer.isView(v) && !(v instanceof Element) && !(v instanceof Map) && !(v instanceof Set) && !(Array.isArray(v) && v.length > 12)) walk(v, `${path}.${k}`, deep - 1); } };
      walk(K.M, 'mayhem', 2); return out;
    },
    // 在場的人、正在辦的那一份東西本來就有多有少，不算
    count() {
      const s = K.s, skip = new Set([...s.crowd.list.map((c) => c.person), ...s.police.officers, ...(K.ch?.units ?? []).map((u) => u.p), s.errand?.npc?.person, ...(s.errand?.hits ?? [])].filter(Boolean).map((p) => p.group ?? p)); for (const o of [...s.dynamic, ...(s.leaving ?? [])]) skip.add(o);
      const mine = (o) => { for (let q = o; q; q = q.parent) if (skip.has(q)) return true; return false; };
      return { scene: g.scene.children.filter((o) => !skip.has(o)).length, cam: g.camera.children.length, hud: $('hud').querySelectorAll('*').length, body: document.body.children.length, interact: s.branch.interact.filter((o) => !mine(o)).length, ledger: s.ledger.listeners?.length ?? 0 };
    },
  };
  const idOf2 = (o) => { let id = o.userData.interact?.id ?? null; if (!id && o.children.length && o.children.length < 30) for (const c of o.children) id ??= c.userData.interact?.id ?? null; return id; };
  K.step = () => { if (X.mute || g.state() !== 'play') return; X.camera(); X.talk(); if (K.k % 3 === 0) { X.crowd(); X.desk(); } };
};

// ---------- 每一班都做的事（真的按鍵） ----------
const S = {}, P_ = (G, f, x) => G.page.evaluate(f, x), op = (G, t) => P_(G, (x) => X.op(x), t);
const use = async (G, id, say = id) => { const got = await P_(G, (x) => K.aim(x), id); if (!got) return false; await op(G, `${G.touch ? '點' : 'E'} ${say}`); await G.I.use(); await G.run(0.4); return true; };
const fire = async (G) => { await op(G, G.touch ? '紅鍵' : 'F'); await G.I.fire(); await G.run(0.4); };
const guest = async (G, arch) => { await op(G, '叫下一位'); await P_(G, async (a) => { await K.until(() => !K.s.bail && !K.ch?.act, 70); /* 正被帶走、在演保釋：按不到叫號，等回到位子 */ if (!K.s.svc) await K.guest(a); await K.until(() => K.s.svc?.arrived, 12); }, arch); };
const settle = (G) => P_(G, async () => { await K.until(() => !X.busy() && !K.ch.on, 90); await K.run(2); });
S.辦客人 = async (G) => { for (let n = 0; n < 2; n++) { await guest(G); for (let i = 0; i < 14; i++) { const st = await P_(G, () => K.s.step); if (!st) break; const id = { ask: 'customer', id: 'idcard', computer: 'keyboard', count: 'counter_machine', phone: 'phone', drawer: 'drawer', give: 'customer', passbook: 'passbook', stamp: 'stamp' }[st]; if (!(await use(G, id))) break; if (st === 'stamp') await use(G, 'form'); if (st === 'passbook') await use(G, 'passbook_printer'); await G.run(2.2); } await G.run(2); } };
S.拿著東西時客人走掉 = async (G) => { for (const id of ['stamp', 'passbook', 'reject_stamp']) { await guest(G); await use(G, id); await op(G, '客人自己走了'); await P_(G, () => { if (K.s.svc) K.s.react.k.endService({ angry: true }); }); await G.run(3.5); } };
S.丟印章和存摺 = async (G) => { await guest(G); for (const id of ['stamp', 'reject_stamp', 'passbook', 'mh:*', 'dm_rack']) { await use(G, id); await P_(G, () => K.aimAway()); await fire(G); await G.run(1.5); } await G.run(5); };
S.兩隻手換東西 = async (G) => { await guest(G); for (const id of ['stamp', 'reject_stamp', 'mh:*', 'passbook', 'stamp', 'ticket_roll', 'dm_rack']) await use(G, id); await G.run(1); await P_(G, () => K.aimAway()); await fire(G); await G.run(4); };
S.對手戲演完 = async (G) => { await op(G, '對手戲開演'); await P_(G, async () => { let r = null; K.s.playScene('know_who_i_am', { place: true }).then((x) => { r = x ?? 'x'; }); await K.until(() => K.s.sceneplay || r, 40); await K.until(() => { const p = K.s.sceneplay; if (p?.phase === 'choose' && p.think > 0.4) p.pick(0); return !p; }, 120); }); await settle(G); };
S.對手戲走開 = async (G) => { await op(G, '對手戲開演'); await P_(G, async () => { K.s.playScene('know_who_i_am', { place: true }); await K.until(() => K.s.sceneplay?.on, 40); await K.run(4); X.op('走開'); K.P.pos.set(3.2, 0, 2.2); }); await settle(G); };
S.對手戲演到一半暫停 = async (G) => { await op(G, '對手戲開演'); await P_(G, async () => { K.s.playScene('know_who_i_am', { place: true }); await K.until(() => K.s.sceneplay?.on, 40); await K.run(2); }); await op(G, '暫停、繼續'); if (G.touch) await P_(G, () => K.s.onPause()); else await G.I.key('Escape'); await G.run(1); await G.I.press('#resume').catch(() => {}); await P_(G, () => { X.op('走開'); K.P.pos.set(3.2, 0, 2.2); }); await settle(G); };
S.奧客衝進來 = async (G) => { await P_(G, async () => { X.op('奧客衝進來'); const c = K.s.crowd.list.find((q) => K.s.react.rage.can(q) && q.state === 'waiting'); if (c) K.s.react.rage.war(c); await K.run(12); }); await settle(G); };
S.放倒一個人 = async (G) => { await guest(G); await P_(G, async () => { K.W.debug('equip', 'pistol'); K.W.debug('ready'); await K.run(0.6); const c = K.s.svc?.customer; if (c) { K.P.pos.set(0, 0, 1.05); K.look(K.head(c.person)); await K.run(0.07); K.look(K.head(c.person)); } }); for (let i = 0; i < 3; i++) await fire(G); await P_(G, () => { K.W.debug('equip', null); }); await G.run(8); };
S.躲警察 = async (G) => { await P_(G, async () => { X.op('警察衝進來'); K.s.police.pursue(2, '測試'); await K.until(() => K.ch.on, 25); X.op('躲到櫃檯底下'); K.P.pos.set(0, 0, 1.05); K.ch.hide('desk'); await K.run(3); X.op('出來'); K.P.keys.s = true; await K.run(1.5); K.P.keys = {}; }); };
S.被抓保釋 = async (G) => { await P_(G, async () => { X.op('被抓'); if (!K.ch.on) K.s.police.pursue(2, '測試'); await K.until(() => K.s.bail || g_state() !== 'play', 100); await K.until(() => !K.s.bail, 70); X.op('保釋回來'); function g_state() { return K.g.state(); } }); await settle(G); await G.run(4); };

const results = [], t0 = Date.now(), browser = await launch();
const collect = async (G) => { const l = await P_(G, () => { const q = X.fails.filter((f) => f.fresh); for (const f of q) f.fresh = false; return q; }); if (!l.length) return; const file = join(OUT, `${G.device}-${l[0].no}-${l[0].key}.png`.replace(/[\s/]+/g, '_')); await G.shot(file); for (const f of l) (G.shotOf ??= {})[f.no + f.key] ??= file; };
await Promise.all(DEVICES.map(async (device) => {
  const G = await openGame(browser, { base, seed: SEED, touch: device === 'phone' }); G.device = device; const errs = [];
  if (opt.trace) { G.page.on('console', (m) => { if (m.text().startsWith('TRACE')) console.log(device, m.text().slice(6)); }); await P_(G, () => { window.__trace = true; }); }
  try {
    await P_(G, WATCH); let kept = null, counts = [];
    for (let n = 1; n <= SHIFTS; n++) {
      if (n > 1) {
        // 換班：手上拿著印章、抽屜開著、拿著槍，直接走後門
        await P_(G, () => { X.name = '換班'; X.op('拿著印章、開著抽屜走人'); }); await use(G, 'stamp'); await P_(G, () => { if (!K.W.drawerOpen) K.W.debug('open'); });
        await P_(G, () => { X.mute = 1; }); await G.nextShift(); await P_(G, (k) => { X.shift = k; X.since.clear(); X.seen.clear(); X.mute = 0; X.op('再上一班'); }, n); await G.run(1);
        await P_(G, () => { if (!K.s.held && K.P.holdSlot.children.some((o) => o.visible)) X.fail('①', '上一班的東西還在手上', '新的一班開始，手上還看得到上一班拿著的東西，右下角寫「號碼牌」'); });
      }
      counts.push(await P_(G, () => X.count())); // 剛開新的一班、還沒有人到窗口的時候數：提示字、泡泡、在辦的東西都不會混進來
      // 留用的東西還在不在場上
      const now = await P_(G, async () => { X.mute = 1; K.W.debug('equip', 'pistol'); await K.run(0.7); const q = [...X.keep()]; const shots = K.W.shots; X.gunShots = shots; await K.aimAway(); X.mute = 0; return q; });
      if (!kept) kept = now.filter(([, on]) => on).map(([k]) => k); else { const m = new Map(now), lost = kept.filter((k) => m.has(k) && !m.get(k)); if (lost.length) await P_(G, ([l, k]) => X.fail('①', '留用的東西沒有放回場上', `第 ${k} 班：${l.slice(0, 6).join('、')}${l.length > 6 ? `……共 ${l.length} 個` : ''} 不在場景裡`), [lost, n]); await collect(G); await P_(G, () => { const v = K.W.view; let t = v; while (t.parent) t = t.parent; if (t !== K.g.scene) K.g.camera.add(v); }); }
      // 按一下只做一次
      await fire(G); await P_(G, () => { const d = K.W.shots - X.gunShots; if (d > 1) X.fail('①', '按一下做兩次', `第 ${X.shift} 班按一下開槍，打出 ${d} 發`); K.W.debug('equip', null); }); await G.run(1.5);
      await collect(G);
      for (const [name, f] of Object.entries(S)) { if (opt.only && !String(opt.only).split(',').includes(name)) continue; const t1 = Date.now(); await P_(G, (x) => { X.name = x; X.ops = []; }, name); try { await f(G); } catch (e) { errs.push(`${name}：${e.message.split('\n')[0]}`); } await P_(G, async () => { K.W.lockT = 0; if (K.s.police.calls) K.s.police.calls = []; await K.until(() => !K.ch.on, 30); await K.run(1); }); await collect(G); if (opt.trace) console.log(device, n, name, `${((Date.now() - t1) / 1000).toFixed(1)} 秒`); if ((await P_(G, () => K.g.state())) !== 'play') break; }
    }
    // 第三班開始不應該比第二班開始多（第一班到第二班會多一些第一次用到才做的東西）
    if (counts.length >= 3) for (const k of Object.keys(counts[0])) { const a = counts[1][k], b = counts[2][k]; if (b > a + Math.max(3, a * 0.08)) await P_(G, ([key, x, y]) => X.fail('①', `每換一班就多一些（${key}）`, `${key} 的數量：第二班開始 ${x}，第三班開始 ${y}`), [k, a, b]); }
    results.push({ device, counts, errs });
  } catch (e) { errs.push(e.message.split('\n')[0]); results.push({ device, errs }); }
  const r = await P_(G, () => ({ fails: X.fails, errors: [...new Set(K.errors)] })).catch(() => ({ fails: [], errors: [] })); Object.assign(results.at(-1), { device, fails: r.fails, errors: [...r.errors, ...G.page.jsErrors] }); for (const f of r.fails) f.shot = G.shotOf?.[f.no + f.key];
  await G.ctx.close();
}));
await browser.close();

const TITLE = { '①': '換班', '②': '客人站哪', '③': '櫃檯上的東西', '④': '誰在講話', '⑤': '鏡頭歸誰管' }; let bad = 0;
for (const [no, zh] of Object.entries(TITLE)) { const all = new Map(); for (const r of results) for (const f of r.fails ?? []) if (f.no === no) { const o = all.get(f.key) ?? { ...f, n: 0, where: [] }; o.n += f.n; o.where.push(`${r.device} 第 ${f.shift} 班「${f.name}」`); all.set(f.key, o); } bad += all.size; console.log(`${all.size ? '✗' : '✓'} ${no} ${zh}`); for (const o of all.values()) console.log(`   · ${o.key}　${o.n} 次：${o.text}\n     情況：${o.where.join('、')}　步驟：${o.ops.slice(-4).join(' → ') || '—'}\n     截圖：${o.shot ?? '—'}`); }
const js = [...new Set(results.flatMap((r) => r.errors ?? []))], stuck = results.flatMap((r) => (r.errs ?? []).map((e) => `${r.device} ${e}`));
for (const e of js) console.log(`✗ JS 錯誤：${e.slice(0, 220)}`); for (const e of stuck) console.log(`？ 沒做完：${e.slice(0, 200)}`);
console.log(`\n${SHIFTS} 班 × ${DEVICES.join('、')}，${((Date.now() - t0) / 1000).toFixed(0)} 秒，${bad + js.length} 種問題`);
if (opt.json) writeFileSync(opt.json, JSON.stringify(results, null, 1));
process.exit(bad + js.length + stuck.length ? 1 : 0);
