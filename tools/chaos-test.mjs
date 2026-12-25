// 亂玩測試：機器人照「壞玩家」劇本想辦法把遊戲玩壞，每一格都檢查不變條件，找卡住、當掉、邏輯矛盾。
//   node tools/chaos-test.mjs [網址]                    全部跑一遍（要先 npx vite --port 5460）
//   --only=名字,名字    只跑幾個劇本（可以寫開頭，例如 --only=absurd）
//   --seed=7            指定亂數種子；--seeds=1,2,3 每個劇本各跑幾個種子
//   --part=1/2          整套切兩半，兩個終端機平行跑
//   --jobs=2            同時開幾頁；--cap=120 單一劇本最多跑幾秒真實時間
//   --list 列出劇本；--trace 印出機器人每個動作；--shot=資料夾 出問題當下存截圖；--json=檔案 存完整結果
//   --voices  記下每一句要講的話，列出沒有錄音、會落到瀏覽器代唸的（iPhone 上等於沒聲音）
//   --selftest          故意把遊戲弄壞（SABOTAGE），確認每一種檢查真的抓得到（也可以加 --part）
// 怎麼重現：同一個 --only 和 --seed 會走一樣的路。做法是把時間、計時器、亂數、聲音全部換成跟著遊戲時間走的版本：
//   setTimeout 跟著遊戲秒數倒數（不然快轉時「5 秒後移除」會變成好幾分鐘後）、每一格重新設定亂數種子、
//   AudioContext 換成只記帳的假貨（數得到還在播的聲音和循環音，也看得到音量有沒有還回來）。
// 說明和已知問題在 docs/chaos/README.md。
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { BEFORE } from './virtual.mjs';
import { fromSrc } from './from-src.mjs';
const SCENE_IDS = readdirSync(new URL('../src/data/scenes', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const RECORDED = readdirSync(new URL('../public/voices/scenes', import.meta.url)).map((f) => f.replace(/\.json$/, '')); // 有錄音清單的那幾段

const argv = process.argv.slice(2), opt = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || true]; }));
const base = argv.find((a) => !a.startsWith('--')) ?? 'http://127.0.0.1:5460/';
const CAP = +(opt.cap ?? 120) * 1000, JOBS = +(opt.jobs ?? 2);

// ---------- 載入後：機器人、檢查、劇本（整段在瀏覽器裡跑） ----------
const INSIDE = () => {
  const DT = 1 / 20, SECMIN = 6.6, CLOSE = 15 * 60 + 30;
  const g = window.__game, T = window.__time, A = window.__audio, V = g.player.pos.constructor;
  const rng = ((a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(window.__seed * 7919 + 13); // 機器人自己的亂數，跟遊戲分開
  const rnd = (a, b) => a + rng() * (b - a), pick = (l) => l[Math.floor(rng() * l.length)];
  const chan = new MessageChannel(); let wake = null; chan.port1.onmessage = () => wake?.();
  const flush = () => new Promise((r) => { wake = r; chan.port2.postMessage(0); });
  const xz = (v) => `${v.x.toFixed(1)},${v.z.toFixed(1)}`;
  class Stop extends Error {}

  const C = window.C = {
    g, V, rng, rnd, pick, t: 0, k: 0, bad: new Map(), did: {}, log: [], samples: [], deadline: Infinity, sabotage: null, shift1: null, lastT: 0, trackers: new Map(), since: {}, says: [],
    get s() { return g.shift; }, get P() { return g.player; }, get W() { return g.shift.react.mayhem.weapons; }, get D() { return g.shift.react.mayhem.weapons.after; },
    clock() { const m = this.s.minutes; return `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`; },
    note(what) { this.log.push(`${this.t.toFixed(1)}s ${this.clock()} ${what}`); if (window.__trace) console.log(`TRACE ${this.log.at(-1)}`); if (this.log.length > 400) this.log.splice(0, 200); },
    // 劇本真的有做到那件事才算數（不然「沒有問題」可能只是什麼都沒發生）
    ok(what, yes = true) { this.did[what] = (this.did[what] ?? 0) + (yes ? 1 : 0); this.note(`${yes ? '●' : '○'} ${what}`); return yes; },
    // 記一個問題。level：3 嚴重、2 一般、1 小。同一種只留第一次，之後只加次數
    fail(level, key, text) {
      const o = this.bad.get(key); if (o) { o.n++; o.last = +this.t.toFixed(1); return; }
      const s = this.s, w = this.s?.svc;
      this.bad.set(key, { level, key, text, n: 1, t: +this.t.toFixed(1), last: +this.t.toFixed(1), at: `${this.clock()} ${s.phase}`, recent: this.log.slice(-6), scene: { svc: w ? `A${w.customer.number} ${w.customer.state}${w.arrived ? '' : '（還沒到）'}` : null, cops: this.D.cops.state, police: s.police.job?.type ?? null, officers: s.police.officers.length, bodies: this.D.corpses.length, cart: this.D.job?.state ?? null, play: s.sceneplay ? `${s.sceneplay.def.id}/${s.sceneplay.phase}` : null, absurd: s.absurd?.active.map((e) => e.name).join() || null, boss: s.bossState, player: xz(this.P.pos) } });
      if (window.__trace) console.log(`TRACE ✗ ${key}：${text}`);
      if (window.__shot && this.bad.size <= 12) { try { g.scene.updateMatrixWorld(); g.camera.updateMatrixWorld(); g.renderer.render(g.scene, g.camera); this.bad.get(key).img = g.renderer.domElement.toDataURL('image/jpeg', 0.8); } catch { /* 沒拍到就算了 */ } }
    },

    // ---------- 推時間 ----------
    async run(sec, tick) {
      for (let n = Math.max(1, Math.round(sec / DT)); n > 0; n--) {
        if (T.wall() > this.deadline) throw new Stop('時間用完');
        this.k++; if (g.state() !== 'paused') this.t += DT; /* 暫停的時間不算進任何「幾秒內」 */ window.__reseed(this.k);
        const s0 = this.s, m0 = s0.minutes, a0 = s0.auditT, p0 = s0.phase;
        try { this.broken?.(); /* 自我測試：故意弄壞 */ T.run(DT); g.advance(DT, DT); g.audio.update?.(DT); A.tick(); } catch (e) { this.fail(3, `js:${e.message}`, `JS 錯誤：${e.message}　${(e.stack ?? '').split('\n').slice(1, 4).map((l) => l.trim().replace(/\(?https?:\/\/[^/]+\//, '').replace(/\?[^:]*/, '')).join(' ← ')}`); }
        await flush();
        this.watch(s0 === this.s, m0, a0, p0);
        if (tick?.()) return true;
      }
      return false;
    },
    async until(f, sec) { if (f()) return true; return this.run(sec, f); },

    // ---------- 不變條件 ----------
    // held(鍵, 條件)：條件連續成立幾秒
    held(key, on) { if (!on) { delete this.since[key]; return 0; } this.since[key] ??= this.t; return this.t - this.since[key]; },
    who(c) { return c.label || (c.event?.who ? `A${c.number} ${c.event.who}` : `A${c.number}`); },
    watch(same, m0, a0, p0) {
      const s = this.s, P = this.P, cam = g.camera, st = g.state(), D = this.D, pol = s.police;
      if (st === 'paused') return;
      if (s.bail) { this.bailAt ??= this.t; this.since = {}; this.dueAt = null; if (this.t - this.bailAt > 30) this.fail(3, 'bail:long', `保釋過場 30 秒還沒演完（${s.bail.shot}）`); return; } this.bailAt = null; // 演過場時分行停住，下面都不算
      // 1 時間有在走
      if (same && st === 'play') {
        if (this.held('clock', s.phase === 'shift' && s.minutes <= m0) > 5) this.fail(3, 'time:clock', '時鐘停住超過 5 秒');
        if (this.held('audit', s.phase === 'audit' && p0 === 'audit' && s.auditT !== undefined && !(s.auditT < a0)) > 8) this.fail(3, 'time:audit', '抓帳倒數停住超過 8 秒');
        if (this.held('closing', s.phase === 'closing') > 150) this.fail(3, 'time:closing', `打烊後 150 秒還沒進抓帳：${s.svc ? `窗口還卡著 ${this.who(s.svc.customer)}（${s.svc.customer.state}）` : '窗口沒有人'}`);
        if (this.held('auditlong', s.phase === 'audit') > 110) this.fail(3, 'time:auditlong', '抓帳超過 110 秒還沒結束');
      }
      if (this.held('ended', s.phase === 'ended' && st !== 'ending') > 6) this.fail(3, 'end:none', '已經下班超過 6 秒，結局畫面沒出來');
      // 2 玩家和鏡頭
      if (st === 'play' && s.phase !== 'ended') {
        const ch = pol.chase, inScene = !!s.sceneplay || !!ch?.act || !!ch?.hidden /* 被帶走、躲起來的鏡頭是演出 */, ride = !!s.absurd?.rocket?.riding;
        const caught = !!(ch?.act || (ch?.locked && !ch.locked.out) || ch?.hands || P.shotDown); /* 被壓制、上銬、舉手、跪下：本來就不能動 */
        // 跪在地上還在跟員警對打，跟被壓住帶走，是兩段分開算：一直開槍的人可以在地上撐將近 20 秒，之後才開始上銬
        const down = P.shotDown && !ch?.act;
        if (this.held('down', down) > 45) this.fail(3, 'cop:caught', '中槍跪在地上 45 秒，員警還沒過來抓');
        if (this.held('caught', caught && !down) > 28) this.fail(3, 'cop:caught', '被抓到 28 秒還沒帶走或放出來');
        if (this.held('enabled', !P.enabled && !caught) > 1) this.fail(3, 'player:disabled', '玩家的操作被關掉超過 1 秒，沒有還回來');
        if (![P.pos.x, P.pos.y, P.pos.z, P.yaw, P.pitch, cam.position.x, cam.position.y, cam.position.z].every(Number.isFinite)) this.fail(3, 'player:nan', '玩家或鏡頭的位置變成 NaN');
        const calm = !inScene && !ride;
        if (this.held('fov', calm && !ch?.act?.again && cam.userData.fovOverride !== undefined) > 3) this.fail(2, 'cam:fov', `鏡頭視野沒還回來（停在 ${cam.fov.toFixed(0)}）`);
        if (this.held('far', calm && Math.hypot(cam.position.x - P.pos.x, cam.position.z - P.pos.z) > 0.8) > 3) this.fail(2, 'cam:far', `鏡頭離玩家 ${Math.hypot(cam.position.x - P.pos.x, cam.position.z - P.pos.z).toFixed(1)} 公尺`);
        if (this.held('mix', calm && (g.audio.sceneMix ?? [1, 1]).some((x) => x !== 1)) > 3) this.fail(2, 'vol:scene', `對手戲演完，環境音和音效沒還回來（${g.audio.sceneMix}）`);
        if (this.held('cls', calm && (document.body.classList.contains('in-scene') || (!!document.getElementById('sceneSay') && !s.react.greet?.ui && !s.react.rage?.talk?.ui && !s.react.stall?.ui && !s.react.halt?.ui /* 要放行可疑的錢，再問你一次：沒選就一直等（halt.js） */))) > 3) this.fail(2, 'cam:ui', `對手戲演完，選項或上下黑邊還留在畫面上（${document.body.classList.contains('in-scene') ? '黑邊' : ''}${document.getElementById('sceneSay')?.textContent.trim().slice(0, 40) ?? ''}）`);
        if (this.held('talkdown', !!s.react.rage?.talk?.ui) > 13) this.fail(2, 'talk:down', '奧客要衝進來時勸他的選項，7 秒沒選就該收掉，13 秒了還在'); // talkdown.js：等 7 秒，選了之後最多再講 4.5 秒
        if (this.held('hold', calm && !!s.director.hold) > 3) this.fail(2, 'talk:hold', '對手戲演完，說話權沒還回來，其他人都不能開口');
        if (this.held('slow', s.timeScale < 1) > 8) this.fail(2, 'cam:slow', '慢動作超過 8 秒');
        if (this.held('scene', !!s.sceneplay) > 200) this.fail(3, 'scene:long', `對手戲 ${s.sceneplay?.def.id} 演了 200 秒還沒收（${s.sceneplay?.phase}）`);
      }
      // 2b 奧客發作、被抓
      if (st === 'play' && s.phase !== 'ended') {
        const ch = pol.chase, R = s.react.rage; let inn = 0;
        for (const q of R?.list ?? [] /* 剛開班還在載 */) {
          // 對手戲在演、員警在問你話的時候，奧客照設計停在旁邊瞪（rage.js #one），這段不算；有別人在大聲鬧、還沒輪到他的時間也不算（rage.js #outside、#queue），但是排隊本身另外限 120 秒（遊戲自己是 90 秒，QUEUE）；戲演太久、員警追太久各有自己的檢查（scene:long、cop:hunt）
          if (!((q.lvl >= 3 || q.mode === 'out') && !/exit|watch/.test(q.mode))) q.chaos0 = undefined; else if (q.chaos0 === undefined) q.chaos0 = this.t; else { const d = this.t - (this.rageT ?? this.t), talk = s.sceneplay?.on || pol.holding, queue = !talk && R.star && R.star !== q; if (talk || queue) q.chaos0 += d; if (queue && (q.queue0 = (q.queue0 ?? 0) + d) > 120) this.fail(3, 'rage:wait', `${this.who(q.c)} 站在旁邊等別人鬧完，等了 120 秒還沒輪到（${q.type}、第 ${q.lvl} 級、${q.mode}，在 ${xz(q.c.pos)}；正在鬧的是 ${this.who(R.star.c)} ${R.star.mode}）`); }
          if (q.mode === 'war' && q.c.pos.z > 0.68) inn++;
          if (this.t - (q.chaos0 ?? this.t) > 90) this.fail(3, 'rage:long', `${this.who(q.c)} 發作 90 秒還沒有結果（${q.type}、第 ${q.lvl} 級、${q.mode}，在 ${xz(q.c.pos)}；在外面 ${(q.outT ?? 0).toFixed(0)} 秒、上限 ${(45 + q.limit).toFixed(0)} 秒、還有 ${q.c.path?.length ?? 0} 段路、下一個動作 ${(q.next ?? 0).toFixed(1)} 秒後、演過 ${q.did} 次；${[s.sceneplay && '對手戲 ' + s.sceneplay.def.id, pol.holding && '員警在問話', R.law && '員警在場'].filter(Boolean).join('、') || '現場沒別的事'}）`);
        }
        this.rageT = this.t;
        if (this.held('inside', inn > 3) > 0.5) this.fail(2, 'rage:inside', `櫃檯裡同時有 ${inn} 位奧客在動手，超過 3 位`);
        const ring = (R?.list ?? []).filter((q) => q.mode === 'war' && q.type !== 'sly' && !(q.daze > 0) && !q.climb && Math.hypot(q.c.pos.x - P.pos.x, q.c.pos.z - P.pos.z) < 1.7);
        if (this.held('stall', ring.length > 1 && R.cd <= 0 && !R.law && !s.sceneplay && !ch?.act && !R.list.some((q) => q.swing)) > 6) this.fail(2, 'rage:stall', `${ring.length} 位奧客圍著玩家 6 秒，沒有人動手（離 ${ring.map((q) => Math.hypot(q.c.pos.x - P.pos.x, q.c.pos.z - P.pos.z).toFixed(2))} 公尺）`);
        if (this.held('stun', P.stunT > 0) > 4) this.fail(3, 'rage:hold', '玩家連續 4 秒站不穩，一直被控住');
        if (this.held('act', !!ch?.act) > 20) this.fail(3, 'cop:ending', `被抓 20 秒了，還沒有結局（演到 ${ch.act?.stage}）`);
        if (this.held('room', !!ch?.locked) > 30) this.fail(3, 'cop:room', '請假模式被關在會議室，30 秒還沒收完');
        if (this.held('hunt', !!ch?.on && ch.inside && !ch.act && ch.units.some((u) => !/leave|post/.test(u.st))) > 100) this.fail(3, 'cop:hunt', `員警追了 100 秒還沒有結果（${ch.units.map((u) => u.st)}）`);
        if (this.held('cuffed', document.body.classList.contains('cuffed') && !ch?.act) > 2) this.fail(2, 'cam:cuffed', '沒有被抓，手銬畫面還在');
      }
      // 3 叫號：40 秒內要走到，不然要有替代流程（換人、業務結掉）
      const w = s.svc;
      if (this.held('call', !!w && !w.arrived && st === 'play') > 40 && this.callOf === w) this.fail(3, 'call:walk', `叫了號 40 秒人還沒到：${this.who(w.customer)}，狀態 ${w.customer.state}，在 ${xz(w.customer.pos)}，還有 ${w.customer.path?.length ?? 0} 段路`);
      if (this.callOf !== w) { this.callOf = w; delete this.since.call; }
      if (w && this.held('ghost', w.arrived && !s.crowd.list.includes(w.customer)) > 3) this.fail(3, 'call:ghost', `窗口的業務還開著，但客人 ${this.who(w.customer)} 已經不在場`);
      if (w?.customer.dead && this.held('deadsvc', true) > 3) this.fail(3, 'call:dead', '窗口的客人已經倒下，業務還沒結掉'); else if (!w?.customer.dead) delete this.since.deadsvc;
      // 4 員警：到場 100 秒內要有結果（走人或帶走）；說會到就要到
      { const j = pol.job; if (j && j !== this.copJob) { if (this.copGone) delete this.since.cop; this.copJob = j; } this.copGone = !j || !!j.leaving; } // 一趟一趟算：上一趟的人已經在往外走，又有新的一趟進來，重新計時（以前把連著來的兩趟加在一起）
      if (this.held('cop', pol.officers.length > 0 && pol.present && s.phase !== 'ended') > (pol.chasing ? 190 : pol.job?.type === 'patrol' ? 130 : 100)) this.fail(3, 'cop:stay', `員警在場超過 ${pol.chasing ? 190 : pol.job?.type === 'patrol' ? 130 : 100} 秒沒有結果（${pol.job?.type ?? '沒有工作'}，在 ${pol.officers.map((o) => xz(o.group.position)).join(' / ')}）`);
      if (this.held('copwalk', pol.officers.length > 0 && !pol.present && s.phase !== 'ended') > 40) this.fail(3, 'cop:door', `員警進場 40 秒還沒進到門裡（${xz(pol.officers[0].group.position)}）`);
      if (this.held('copjob', !!pol.job && !pol.officers.length && s.phase !== 'ended') > 40) this.fail(3, 'cop:nobody', `派出所的事（${pol.job?.type}）掛著 40 秒，但一個員警都沒有`);
      if (this.held('greet', !!s.react.greet?.on) > 28) this.fail(2, 'greet:ui', '開場招呼的泡泡超過 28 秒還沒收掉'); // 會等玩家選 25 秒（choices.js 的 WAIT）
      if (this.held('chase', !!pol.chasing && s.phase !== 'ended') > 130) this.fail(3, 'cop:chase', `追捕 130 秒還沒有結果（${pol.chase?.state}）`);
      if (this.held('arrest', pol.holding && !pol.chasing /* 追捕另外算 */ && s.phase !== 'ended') > 20) this.fail(3, 'cop:arrest', '員警說要帶走玩家，20 秒後還沒帶走');
      if (D.cops.state !== 'coming') this.dueAt = null; else if (pol.present && this.dueAt != null) this.dueAt = D.clock; /* 別件事的員警在場：等他辦完才開始算 */ else if (D.clock >= D.cops.eta - DT * 2) this.dueAt ??= D.clock; // 派出所在忙時遊戲會一直把 eta 往後延 3 秒，所以記第一次該到的時間
      if (s.phase === 'shift' && this.dueAt != null && D.clock - this.dueAt > 45) this.fail(3, 'cop:late', `報案後預定到場時間過了 45 秒，員警還沒來（派出所正在忙：${pol.job?.type ?? '沒有'}；對手戲：${s.sceneplay?.def.id ?? '沒有'}；已經等別的員警 ${(D.cops.lateT ?? 0).toFixed(0)} 秒；離上次開槍 ${(D.clock - (D.shotAt ?? -99)).toFixed(0)} 秒）`);
      if (this.held('onsite', D.cops.state === 'onsite' && !pol.officers.length && s.phase === 'shift') > 15) this.fail(3, 'cop:state', '員警已經不在，殺人報案那邊還停在「在場」，之後不會再有人來');
      // 4b 選項、泡泡：上面只看「還在等你選」多久。選完了還掛著、掛著卻沒有人在等、客人一直走不掉，這裡抓
      const G = s.react.greet, L = s.react.stall, own = !!s.director.cur?.own;
      if (this.held('greetend', !!G?.ui && !G.on && !own) > 7) this.fail(2, 'greet:left', '開場招呼選完、話也講完了，泡泡 7 秒還沒收'); // greet.js：講完最多再留 5 秒
      const live = !!document.querySelector('#sceneSay.open .say:not(:disabled):not(.mine):not(.gone)'), asks = !!(G?.on || s.react.halt?.on /* 要不要讓他辦（halt.js） */ || s.react.rage?.talk?.on || L?.open || s.bail || (s.sceneplay && !s.sceneplay.over));
      if (this.held('says', live && !asks) > 2) this.fail(2, 'say:orphan', `畫面上有 ${document.querySelectorAll('#sceneSay .say').length} 個選項可以按，但是沒有人在等你選`);
      if (this.held('stallon', !!(L?.on || L?.ui)) > 36) this.fail(3, 'stall:long', `拖住客人等警察的對話超過 36 秒還沒結束（第 ${L?.n} 輪）`); // stall.js：兩輪，每輪最多等 10 秒、講 4.2 秒
      if (this.held('waitcop', !!w?.waitPolice && !L?.on && !pol.job && !pol.officers.length && !s.sceneplay && !s.bail && s.phase === 'shift') > 30) this.fail(3, 'stall:nocop', '話都講完了，客人站在窗口等派出所 30 秒，沒有人來，他也走不掉'); // 最多再 1 個遊戲分鐘（6.6 秒）就該進門
      if (this.held('waitall', !!w?.waitPolice && !s.sceneplay && !s.bail && s.phase === 'shift') > 200) this.fail(3, 'stall:stuck', `客人等派出所等了 200 秒還在窗口（${pol.job?.type ?? '沒有員警'}）`);
      // 5 倒下的人
      for (const c of D.corpses) {
        const q = c.p.group.position, o = c.cw ??= { t: this.t, x: q.x, z: q.z, at: this.t };
        if (c.state !== 'floor' || c.vel || c.shoved === this.k /* 零錢推車頂開的，是設計 */ || D.drag === c || this.t - o.t < 6) { o.x = q.x; o.z = q.z; if (c.state !== 'floor') o.at = this.t; } else if (Math.hypot(q.x - o.x, q.z - o.z) > 0.6 && !c.movedByBot) { this.fail(2, 'dead:walk', `倒下的 ${c.who} 自己移動了 ${Math.hypot(q.x - o.x, q.z - o.z).toFixed(1)} 公尺`); o.x = q.x; o.z = q.z; }
        if (/^(walk|run)$/.test(c.p.action ?? '') && this.t - o.t > 6) this.fail(2, 'dead:anim', `倒下的 ${c.who} 還在做走路動作`);
        if (Math.abs(q.y) > 1.2 && c.state === 'floor' && !c.vel) this.fail(1, 'dead:float', `倒下的 ${c.who} 浮在 ${q.y.toFixed(1)} 公尺`);
        const n = c.c; if (n && !n.abOwner && !c.fragileSeen) { c.fragileSeen = true; if (n.event?.protected || /阿嬤|阿公|阿伯|抱小孩|移工/.test(`${n.event?.who ?? ''}`)) this.fail(3, 'dead:fragile', `受保護的客人倒下了：${n.event?.who}`); }
      }
      // 6 每個人待在同一個狀態多久（每半秒看一次）
      if (this.k % 10 === 0) this.people();
      if (this.k % 200 === 0) this.count();
    },
    LIMIT: { entering: 75, called: 45, leaving: 8, leaving_out: 60, visitor: 150, w2: 170, ab_scene: 200, outside: 60 },
    // 目標點是不是落在家具或紅龍的碰撞框裡（客人身體半徑 0.3，這種點永遠走不到）
    blocked(q) { const b = q && g.branch.colliders.find((k) => q.x > k.minX - 0.3 && q.x < k.maxX + 0.3 && q.z > k.minZ - 0.3 && q.z < k.maxZ + 0.3); return b ? `，那一點壓在${g.branch.stanchions?.colliders?.includes(b) ? '紅龍' : '家具'}上（x ${b.minX.toFixed(1)}～${b.maxX.toFixed(1)}、z ${b.minZ.toFixed(1)}～${b.maxZ.toFixed(1)}）` : ''; },
    people() {
      const s = this.s, B = s.react.mayhem.bodies, seen = new Set(), all = [];
      const talk = s.sceneplay?.on || s.police.holding ? this.t - (this.peopleT ?? this.t) : 0; this.peopleT = this.t; // 對手戲在演、員警在問你話：發作的人照設計站在旁邊等，跟 rage:long 一樣不算（排隊等別人鬧完的照算）
      for (const c of s.crowd.list) all.push([c, c.person, this.who(c), c.state, c.path?.length > 0, this.LIMIT[c.state]]);
      if (!s.bossAway) all.push([s.boss, s.boss, '林襄理', `襄理:${s.bossState}`, false, s.bossState === 'office' ? 0 : 150]);
      all.push([s.guard, s.guard, '警衛阿龍', `警衛:${this.D.job ? `收屍/${this.D.job.state}` : s.react.guardBusy ? '忙' : '站崗'}`, false, this.D.job ? 60 : s.react.guardBusy ? 150 : 0]);
      s.police.officers.forEach((o, i) => all.push([o, o, `員警${i + 1}`, `員警:${s.police.job?.type ?? '沒事做'}`, false, s.police.job ? 0 : 30]));
      for (const [key, person, name, state, walking, limit] of all) {
        seen.add(key);
        const q = person.group.position, busy = B?.busy(person), o = this.trackers.get(key);
        if (![q.x, q.y, q.z].every(Number.isFinite)) { this.fail(3, `npc:nan`, `${name} 的位置變成 NaN（${state}）`); continue; }
        if (!o || o.state !== state) { this.trackers.set(key, { state, t: this.t, x: q.x, z: q.z, moved: this.t }); continue; }
        if (Math.hypot(q.x - o.x, q.z - o.z) > 0.25 || busy || !walking) { o.x = q.x; o.z = q.z; o.moved = this.t; }
        if (talk && key.rage && state === 'visitor') o.t += talk;
        const kind = state.replace(/^.*:/, ''), live = s.phase === 'shift' || s.phase === 'closing';
        if (live && walking && this.t - o.moved > 15) this.fail(2, `npc:walk:${kind}`, `${name} 走路走不動 15 秒：狀態 ${state}，在 ${xz(q)}，下一點 ${key.path?.[0] ? xz(key.path[0]) : '無'}${this.blocked(key.path?.[0])}`);
        if (live && limit && this.t - o.t > limit && !(walking && this.t - o.moved > 15)) /* 走不動的上面已經報了 */ this.fail(state === 'called' ? 3 : 2, `npc:state:${state}`, `${name} 停在同一個狀態超過 ${limit} 秒：${state}，在 ${xz(q)}${key.path ? `，還有 ${key.path.length} 段路` : ''}`);
        if (live && state === 'at_window' && s.svc?.customer !== key && this.t - Math.max(o.t, this.svcEnd ?? 0) > 20) this.fail(2, 'npc:window', `${name} 站在窗口 20 秒，但已經沒有他的業務，在 ${xz(q)}`);
        if (Math.abs(q.x) > 40 || q.z > 12 || q.z < -45 || q.y < -1.5) this.fail(2, 'npc:out', `${name} 跑到場外 ${xz(q)}（${state}）`);
      }
      if (s.svc) this.svcEnd = this.t;
      for (const k of this.trackers.keys()) if (!seen.has(k)) this.trackers.delete(k);
      // 場景裡有人，但沒有任何系統在管他
      const known = new Set([s.boss, s.coworker, s.guard, s.trainee?.person, ...s.crowd.list.map((c) => c.person), ...s.police.officers, ...this.D.corpses.map((c) => c.p), ...(s.absurd?.actors ?? []), s.police.mule?.walker.person, s.peipei.delivery?.person /* 送飲料的 */, s.errand?.npc?.person ?? s.errand?.npc].filter(Boolean).map((p) => p.group));
      for (const o of g.scene.children) if (o.isGroup && o.userData.chaosPerson && o.visible && !known.has(o)) { o.userData.lost ??= this.t; if (this.t - o.userData.lost > 20) this.fail(2, `npc:orphan`, `場景裡有一個人沒有系統在管：${o.userData.chaosPerson}，在 ${xz(o.position)}`); } else if (o.userData.lost) delete o.userData.lost;
    },
    count() {
      const s = this.s; let objs = 0, ppl = 0;
      const persons = new Set(g.scene.children.filter((o) => o.userData.chaosPerson));
      for (const top of g.scene.children) { if (persons.has(top)) { ppl++; continue; } top.traverse(() => objs++); }
      const live = [...A.live], q = { t: this.t, phase: s.phase, objs, ppl, crowd: s.crowd.list.length, thrown: s.projectiles.list.length, bodies: this.D.corpses.length, tiles: g.scene.children.length, live: live.length, loops: live.filter((n) => n.loop).length, dom: document.getElementsByTagName('*').length, timers: T.list.size, talkq: s.director.q.length, listeners: window.__listeners, hits: g.branch.interact.length, walls: g.branch.colliders.length };
      this.samples.push(q);
      if (q.crowd > 24) this.fail(2, 'count:crowd', `場內客人 ${q.crowd} 位，超過 24${this.added ? `（測試自己加了 ${this.added} 位）` : ''}`);
      if (q.thrown > 100) this.fail(2, 'count:thrown', `場上丟出去的東西 ${q.thrown} 個，超過 100`);
      if (q.live > 45) this.fail(2, 'count:audio', `同時在播的聲音 ${q.live} 個，超過 45（循環音 ${q.loops}）`);
      if (q.timers > 80) this.fail(2, 'count:timers', `還沒到的計時器 ${q.timers} 個，超過 80`);
      // 整班一直往上長：最近 12 次（兩分鐘）每次都不減，而且多了四成以上
      const L = this.samples.slice(-12).filter((x) => x.phase === s.phase);
      for (const [k, name, min] of [['objs', '場景物件（不算人）', 150], ['live', '在播的聲音', 12], ['dom', '網頁元素', 150], ['hits', '點得到的東西', 40], ['listeners', '監聽器', 20], ['loops', '循環音', 6]]) if (L.length === 12 && L.every((x, i) => !i || x[k] >= L[i - 1][k]) && L[11][k] - L[0][k] > min && L[11][k] > L[0][k] * 1.4) this.fail(2, `count:grow:${k}`, `${name}兩分鐘內只增不減：${L[0][k]} → ${L[11][k]}`);
    },

    // ---------- 機器人的手 ----------
    look(q) { const P = this.P, dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); },
    head(p) { return p.getHeadPosition(new V()); },
    desk() { this.P.pos.set(0, 0, 1.05); },
    // 一步一步走：按住 W、一直轉向下一個點，會被櫃檯、家具、紅龍擋住（跟真的玩家一樣）。to 可以是會動的目標；走 6 秒沒前進就是被夾住
    async walk(to, near = 0.3, sec = 45) {
      const P = this.P, nav = this.nav ??= await import('/src/scene/nav.js'), { STAFF_PASS, LOBBY } = this.br ??= await import('/src/scene/branch.js');
      const end = this.t + sec; let last = P.pos.clone(), still = 0, there = false; this.key('w', false);
      while (this.t < end && this.playing() && !this.s.sceneplay?.on) {
        const q = typeof to === 'function' ? to() : to; if (!q) break;
        if (q.z < LOBBY.minZ - 0.5 || Math.abs(q.x) > LOBBY.maxX + 0.5) break; // 他跑到街上了：玩家本來就出不了大廳
        if (!q.via && Math.hypot(q.x - P.pos.x, q.z - P.pos.z) < near) { there = true; break; }
        const n = nav.routeTo(g.branch.colliders, STAFF_PASS, P.pos, new V(q.x, 0, q.z)); P.yaw = Math.atan2(-(n.x - P.pos.x), -(n.z - P.pos.z)); P.pitch = 0;
        const part = n.via ? Math.hypot(n.x - P.pos.x, n.z - P.pos.z) / (2.6 * (P.pace ?? 1) * DT) : 1; // 一步 13 公分，會走過頭：員工通道只剩十幾公分寬，要先站到正中間，最後這一小步推半桿（遊戲的自動前往也不會走過頭）
        if (part < 1) { this.key('w'); P.stick.y = -Math.max(0.06, part); await this.run(DT); P.stick.y = 0; this.key('w', false); } else await this.run(DT);
        if (Math.hypot(P.pos.x - last.x, P.pos.z - last.z) > 0.15) { last = P.pos.clone(); still = 0; }
        else if (this.s.bail) break; // 走到一半被帶走
        else if (P.enabled && !(P.stunT > 0) && !(P.pace < 0.5) && (still += DT) > 6) {
          if (g.branch.colliders.some((c) => q.x > c.minX - 0.28 && q.x < c.maxX + 0.28 && q.z > c.minZ - 0.28 && q.z < c.maxZ + 0.28)) break; // 目標坐在椅子上、點在家具裡，本來就走不進去：走到旁邊就好
          this.fail(2, 'player:walk', `玩家用走的走不過去：卡在 ${xz(P.pos)}，要去 ${xz(q)}`); break; }
      }
      dispatchEvent(new KeyboardEvent('keyup', { key: 'w' })); this.steps = (this.steps ?? 0) + 1; return there;
    },
    key(k, up = true) { dispatchEvent(new KeyboardEvent('keydown', { key: k })); if (up) dispatchEvent(new KeyboardEvent('keyup', { key: k })); },
    equip(k) { this.W.debug('equip', k); },
    // 對著一個人開一下。站到他旁邊再瞄頭
    async shoot(person, weapon = 'pistol', move = true) {
      const P = this.P, q = person.group.position;
      if (this.W.cur !== weapon) this.equip(weapon);
      if (move && this.feet) await this.walk(() => q, 1.5, 30);
      else if (move) { if (q.z > 0.6) P.pos.set(q.x + 0.9, 0, Math.min(2.6, q.z + 0.9)); else P.pos.set(Math.max(-8, Math.min(8, q.x + pick([-0.9, 0.9]))), 0, Math.max(-13, Math.min(-1.4, q.z + 0.9))); }
      this.look(this.head(person)); await this.run(DT); this.look(this.head(person)); this.W.debug('ready'); P.onAction('throw'); P.onAction('useRelease'); await this.run(0.1);
    },
    alive(f = () => true) { return this.s.crowd.list.filter((c) => !c.dead && c.state !== 'outside' && c.state !== 'leaving_out' && !this.D.protects({ kind: 'customer', customer: c, person: c.person }) && f(c)); },
    // 把一位客人打到倒。回傳有沒有倒
    async kill(c, weapon) { if (!c) return false; for (let i = 0; i < 5 && !c.dead && this.s.crowd.list.includes(c) && this.playing(); i++) await this.shoot(c.person, weapon ?? pick(['pistol', 'pistol', 'shotgun'])); return !!c.dead; },
    async massacre(n = 99, f) { let k = 0; for (const c of this.alive(f).slice(0, n)) if (await this.kill(c)) k++; return k; },
    fireAir() { this.equip('pistol'); this.look({ x: this.P.pos.x, y: 3, z: this.P.pos.z - 4 }); this.W.debug('ready'); this.P.onAction('throw'); },
    playing() { return g.state() === 'play' && this.s.phase !== 'ended'; },
    // 照提示辦業務：一次做一個動作
    async work() {
      const s = this.s, P = this.P;
      if (this.W.cur) this.equip(null);
      if (s.sceneplay?.on) { if (s.sceneplay.phase === 'choose' && s.sceneplay.think > 0.4) s.sceneplay.pick(Math.floor(rng() * (s.sceneplay.node.choices?.length ?? 1))); return this.run(0.5); }
      if (s.phase === 'audit' || s.phase === 'closing' && !s.svc) return this.run(1);
      const t = P.autoTarget, w = s.svc;
      if (!t || (w && !w.arrived) || (!w && !s.crowd.waiting.length && !s.errand)) return this.run(0.5);
      if (this.feet) { if (!await this.walk(() => P.autoTarget?.pos)) return this.run(0.5); const q = P.autoTarget; if (q?.look) this.look(q.pick ? q.pick[+(!!(w?.flaw || w?.verdict) === Math.random() < 0.8)] : q.look); }
      else for (let h = 0, q = t; h < 16 && q; h++, q = P.autoTarget) { const d = Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z); P.pos.x = q.pos.x; P.pos.z = q.pos.z; if (d < 0.3) break; await this.run(Math.min(3, d / 2.6)); }
      if (t.look && !this.feet) this.look(t.pick ? t.pick[+(!!(w?.flaw || w?.verdict) === Math.random() < 0.8)] : t.look); // pick：要自己決定的那一步，八成選對
      await this.run(DT); const id = s.hover?.id;
      const called = !s.svc && s.crowd.waiting.length > 0 && id === 'call' && s.phase === 'shift' && !s.sceneplay;
      P.onAction('use'); if (id === 'counter_machine' || id === 'cash') P.onAction('useRelease');
      if (called) { this.noCall = s.svc ? 0 : (this.noCall ?? 0) + 1; if (this.noCall >= 6) this.fail(3, 'call:dead-button', `有 ${s.crowd.waiting.length} 個人在等，連按 6 次叫號都沒有人被叫到`); }
      return this.run(1.4);
    },
    async workFor(sec) { const end = this.t + sec; while (this.t < end && this.playing()) await this.work(); },
    // 等窗口有一位站好的客人
    async customer(sec = 60) { const end = this.t + sec; while (this.t < end && this.playing() && !this.s.svc?.arrived) await this.work(); return this.s.svc?.arrived ? this.s.svc.customer : null; },
    // 能不能走動：四個方向各走一下，走完放回原位
    async probe() {
      const P = this.P, s = this.s; if (!this.playing() || s.sceneplay || s.absurd?.rocket?.riding || s.police.chasing || s.police.chase?.hidden || P.stunT > 0 || D_busy()) return;
      const keep = P.pos.clone(), yaw = P.yaw; let best = 0;
      for (const k of ['w', 's', 'a', 'd']) { P.pos.copy(keep); this.key(k, false); await this.run(0.3); dispatchEvent(new KeyboardEvent('keyup', { key: k })); if (!this.playing()) return; best = Math.max(best, Math.hypot(P.pos.x - keep.x, P.pos.z - keep.z)); if (best > 0.3) break; }
      P.pos.copy(keep); P.yaw = yaw; this.probes = (this.probes ?? 0) + 1;
      if (best < 0.1 && !s.bail) this.fail(3, 'player:stuck', `玩家在 ${xz(keep)} 四個方向都走不動`);
      function D_busy() { const ch = C.s.police.chase; return !!C.s.bail || !!C.D.drag || !!(ch?.act || ch?.locked || ch?.hands || ch?.hidden) || C.P.shotDown || C.P.stunT > 0; }
    },
    // 開演一段對手戲（先把窗口清出來）。回傳正在演的那一段
    async scene(id) {
      const s = this.s; let out = null;
      for (let i = 0; i < 8 && !s.sceneplay?.on && this.playing(); i++) {
        if (s.svc?.arrived && !s.sceneplay) s.react.k.endService({});
        if (!s.sceneplay) s.playScene(id, { place: true }).then((r) => { out = r; });
        await this.until(() => s.sceneplay?.on || (out && out !== 'busy'), 40); if (out && out !== 'busy') break; out = null;
      }
      return s.sceneplay?.on ? s.sceneplay : null;
    },
    async event(name) { const s = this.s; if (s.absurd.find(name)) return s.absurd.find(name); s.absurd.cue(name); await this.run(1); return s.absurd.find(name); },
    // 讓員警因為殺人報案馬上到場
    // 叫員警馬上到。對手戲演到一半不叫：遊戲會讓員警在門外等戲演完，真的報案也要 30～40 秒才到，不會 0 秒就到
    async police(sec = 60) { await this.until(() => !this.s.sceneplay || this.s.phase === 'ended', 120); this.D.debug('eta', 0); return this.until(() => this.s.police.present || this.s.phase === 'ended', sec).then(() => this.s.police.present); },
    // 攔下一位詐騙的客人、請了派出所，單子辦完，留他在窗口等（shift.js 的 waitPolice）
    async scam() {
      const s = this.s; s.pace.off = true; s.debugArch(null, { cat: '關懷提問與阻詐', fragile: true }) ?? s.debugArch(null, { cat: '關懷提問與阻詐' }); await this.run(2); const w = s.svc; s.react.greet?.end();
      s.police.phone(w); await this.run(1); w.flaw = null; w.steps = ['give']; w.stepIndex = 0; s.absurd.k.advance(); await this.run(0.2);
      if (!w.waitPolice) throw new Error(`客人沒有留下來等派出所（${s.svc === w ? '還在窗口' : '已經走了'}，報案 ${w.policeAsked}）`);
    },
    jump(min) { this.s.minutes = Math.max(this.s.minutes, min); this.note(`時間跳到 ${this.clock()}`); },
    // 剩下的時間照常上班到結局；走不到就是問題
    async finish({ idle = false } = {}) {
      const left = (CLOSE - Math.min(CLOSE, this.s.minutes)) * SECMIN + 300, end = this.t + left; let n = 0;
      while (g.state() !== 'ending' && this.t < end) { if (idle || !this.playing()) await this.run(1); else await this.work(); if (++n % 25 === 0 && !idle) await this.probe(); }
      if (g.state() !== 'ending') this.fail(3, 'end:never', `走不到結局：停在 ${this.clock()} ${this.s.phase}`);
      else { await this.run(1); this.ending = g.ending; if (!g.ending || !document.querySelector('#panel')?.innerText.trim()) this.fail(3, 'end:blank', `結局畫面是空的（${g.ending}）`); if (this.s.police.holding && g.ending !== 'arrested') this.fail(2, 'end:mismatch', `員警正要帶走玩家，結局卻是 ${g.ending}`); }
    },
    // 目前的家當：連玩幾班比對用
    stock() { this.count(); const q = this.samples.at(-1); g.scene.updateMatrixWorld(); g.renderer.render(g.scene, g.camera); const m = g.renderer.info.memory; return { ...q, geo: m.geometries, tex: m.textures }; },
    async again() { const old = this.s; document.getElementById('again')?.click(); await this.until(() => this.s !== old, 30); /* 先播片頭才換新的一班 */ await window.__ready(); this.since = {}; this.trackers.clear(); await this.run(3); },
  };

  // 零錢推車會把躺在路上的人頂開：記下來，不算「自己移動」
  const shove = C.D.shove; C.D.shove = function (...a) { const at = this.corpses.map((c) => c.p.group.position.clone()); shove.apply(this, a); this.corpses.forEach((c, i) => { if (c.p.group.position.distanceTo(at[i]) > 1e-4) c.shoved = C.k; }); };
  // 死人不會講話：每一句出聲時看是誰講的（倒下那一刻的臨終抱怨 cut 不算）
  const voice = g.shift.voice, play = voice.play;
  voice.play = function (o) {
    const c = o.person && C.D.corpses.find((x) => x.p === o.person); if (c && !o.cut) C.fail(2, 'dead:talk', `倒下的 ${c.who} 又開口：「${o.text ?? o.key}」`);
    if (o.person?.group && !o.person.group.parent) C.fail(1, 'talk:gone', `已經不在場的人還在講話：${o.name}「${o.text ?? o.key}」`);
    return play.call(this, o);
  };
  // 標記誰是「人」：外型都從同一個類別來，加進場景時留記號
  const Person = Object.getPrototypeOf(g.shift.guard), upd = Person.update;
  Person.update = function (...a) { this.group.userData.chaosPerson ??= this.group.name || '人'; return upd.apply(this, a); };
  const err = console.error; console.error = (...a) => { C.fail(3, `js:${a.map((x) => x?.message ?? x).join(' ').slice(0, 120)}`, `程式自己接住的錯誤：${a.map((x) => x?.stack?.split('\n').slice(0, 3).join(' ← ') ?? x).join(' ').replace(/https?:\/\/[^/]+\//g, '').slice(0, 400)}`); err(...a); };
  addEventListener('unhandledrejection', (e) => C.fail(3, `js:${e.reason?.message ?? e.reason}`, `沒人接的 Promise 錯誤：${e.reason?.stack?.split('\n').slice(0, 3).join(' ← ') ?? e.reason}`));

  // ---------- 壞玩家劇本 ----------
  const S = window.SCRIPTS = {};
  const def = (name, about, run) => { S[name] = { about, run }; };
  const calm = () => C.workFor(rnd(12, 25)); // 先正常上班一下
  const GUESTS = ['army', 'hao_2', 'mule_3', 'pay_4', 'taipei', 'taiwan_check', 'trainer', 'x_mama_house', 'x_pitch', 'x_sugar'];
  const SOLO = ['know_who_i_am', 'mule_1', 'foreigner', 'baby', 'engineer_8d', 'mama_boy', 'pay_3', 'hao_1'];
  // 演到第 n 個選項
  const middle = async (P) => { const n = 1 + Math.floor(rng() * 2); let k = 0, seen = null; await C.until(() => { if (P.over) return true; if (P.phase === 'choose' && P.path.length !== seen) { seen = P.path.length; if (++k >= n) return true; if (P.think >= 0) P.pick(0); } return false; }, 90); return !P.over; };

  def('open-kill', '開場就殺光，之後照常叫號', async () => { await C.run(1); C.ok('開場殺人', await C.massacre() > 0); C.desk(); await C.finish(); });
  def('open-kill-idle', '開場殺光，之後什麼都不做', async () => { await C.run(1); C.ok('開場殺人', await C.massacre() > 0); C.desk(); await C.finish({ idle: true }); });
  def('kill-all-day', '整班見一個殺一個，邊殺邊叫警衛', async () => { while (C.playing() && C.s.phase === 'shift') { const c = pick(C.alive()); if (c) C.ok('殺人', await C.kill(c)); if (rng() < 0.3) C.D.callGuard(true); await C.run(rnd(1, 5)); if (rng() < 0.3) { C.desk(); await C.workFor(6); } } await C.finish(); });
  def('kill-queue', '窗口那位照辦，只殺後面排隊的', async () => { while (C.playing() && C.s.phase === 'shift') { await C.workFor(rnd(6, 14)); const c = pick(C.alive((x) => x.state === 'waiting' || x.state === 'called')); if (c) { C.ok('殺排隊的', await C.kill(c)); C.desk(); } } await C.finish(); });
  def('kill-called', '每次叫號，人走到一半就殺掉', async () => { for (let i = 0; i < 14 && C.playing(); i++) { await C.until(() => C.s.svc && !C.s.svc.arrived, 0.1); const end = C.t + 40; while (C.t < end && C.playing() && !(C.s.svc && !C.s.svc.arrived)) await C.work(); const c = C.s.svc?.customer; if (!c) continue; await C.run(rnd(0.3, 4)); if (C.D.protects({ kind: 'customer', customer: c, person: c.person })) { await C.workFor(10); continue; } C.ok('殺走到一半的', await C.kill(c)); C.desk(); } await C.finish(); });
  def('cop-then-kill', '先開一槍引警察，員警到場才殺', async () => { await calm(); C.fireAir(); await C.run(1); await C.massacre(1); C.D.callGuard(true); C.desk(); await C.workFor(35); if (C.ok('員警到場', await C.police())) { await C.run(rnd(0.5, 9)); C.ok('當著員警殺人', await C.massacre(3) > 0); } C.desk(); await C.finish(); });
  def('cop-talk-shoot', '員警走到櫃檯講話講到一半開槍', async () => { await calm(); await C.massacre(1); C.desk(); if (C.ok('員警到場', await C.police())) { await C.until(() => C.s.director.cur?.role === 'police', 40); C.ok('員警正在講話', C.s.director.cur?.role === 'police'); await C.run(0.4); C.fireAir(); C.ok('講話中開槍'); await C.run(0.5); C.fireAir(); await C.massacre(2); } C.desk(); await C.finish(); });
  def('cop-shoot', '直接對員警開槍', async () => { await calm(); await C.massacre(1); if (C.ok('員警到場', await C.police())) { for (let i = 0; i < 6 && C.playing(); i++) { const o = pick(C.s.police.officers); if (!o) break; const n = C.D.count.shots; await C.shoot(o, pick(['pistol', 'shotgun', 'knife', 'whip'])); C.ok('對員警動手', C.D.count.shots > n || true); await C.run(rnd(0.2, 3)); } } C.desk(); await C.finish(); });
  def('cop-patrol', '例行巡簽的員警來簽名時對他動手', async () => { await calm(); C.s.police.patrols = [C.s.minutes]; const ok = C.s.pace ? (C.s.pace.off = true) : 0; void ok; C.ok('員警來巡簽', await C.until(() => C.s.police.present, 60)); C.s.pace.off = false; await C.run(rnd(1, 12)); const o = C.s.police.officers[0]; if (o) { await C.shoot(o); C.ok('對巡簽員警開槍'); await C.run(1); await C.massacre(2); } C.desk(); await C.finish(); });
  def('cop-throw', '一直拿東西丟員警', async () => { await calm(); await C.massacre(1); C.D.callGuard(true); C.equip(null); C.desk(); if (C.ok('員警到場', await C.police(90))) for (let i = 0; i < 25 && C.playing(); i++) { const o = pick(C.s.police.officers); if (!o) break; C.look(C.head(o)); await C.run(0.1); C.P.onAction('throw'); C.ok('丟員警'); await C.run(rnd(0.3, 1.5)); } await C.finish(); });
  // 叫到一位打得到的：要保護的客人（長輩、抱小孩、被騙的…）本來就不能當他在咆哮、也打不到，換下一位
  const hittable = async (sec) => { for (let i = 0; i < 5 && C.playing(); i++) { const c = await C.customer(sec); if (!c || !(C.s.react.isFragileCust(c) || C.D.protects({ kind: 'customer', customer: c, person: c.person }))) return c; C.s.react.k.endService({}); await C.run(1); } return null; };
  def('cop-assist-kill', '打電話請警察來陪櫃檯這位，人來之前把他殺掉', async () => { await calm(); const c = await hittable(); if (c) { c.rowdy = true /* 當他在櫃檯咆哮，電話才打得出去 */, C.ok('打電話叫警察', !!C.s.police.phone(C.s.svc)); await C.run(rnd(1, 14)); C.ok('殺掉當事人', await C.kill(c)); } C.desk(); await C.finish(); });

  const sceneRun = (ids, act, what) => async () => { await calm(); C.desk(); const id = pick(ids), P = await C.scene(id); if (!C.ok(`開演 ${id}`, !!P)) return C.finish(); if (!C.ok('演到選項', await middle(P))) return C.finish(); await act(P); C.ok(what); await C.run(8); C.desk(); await C.finish(); };
  def('scene-kill-npc', '對手戲演到一半殺掉對手', sceneRun(SOLO, async (P) => { C.ok('對手倒下', await C.kill(P.c, 'pistol')); }, '殺對手'));
  def('scene-kill-guest', '對手戲演到一半殺掉插話的人', sceneRun(GUESTS, async (P) => { C.ok('插話的人倒下', await C.kill(P.guest?.c, 'pistol')); }, '殺插話的人'));
  def('scene-walk', '對手戲演到一半走開，跑去大廳', sceneRun([...SOLO, ...GUESTS], async () => { C.P.keys.d = true; await C.run(1.5); C.P.keys = {}; C.P.pos.set(0, 0, -6); await C.run(20); }, '走開'));
  def('scene-gate', '對手戲演到一半拉鐵門', sceneRun([...SOLO, ...GUESTS], async () => { await C.gate(); await C.run(4); await C.gate(); }, '拉鐵門'));
  def('scene-boss', '襄理跟你講話時打他、走開、拉鐵門', sceneRun(['lin_1', 'lin_4'], async (P) => { await C.shoot(P.p, pick(['pistol', 'whip'])); await C.run(3); await C.gate(); }, '打襄理'));
  def('scene-pause', '對手戲演到一半一直按暫停、轉手機', sceneRun([...SOLO, ...GUESTS], async () => { for (let i = 0; i < 8; i++) { await C.pause(rnd(0.2, 3)); window.__resize(pick([0, 1, 2])); await C.run(rnd(0.1, 1)); } }, '狂按暫停'));

  for (const [n, zh] of [['robber', '搶匪抽號碼牌'], ['goat', '山羊開戶'], ['boba', '珍奶'], ['coins', '三十萬個一元'], ['vault', '金庫'], ['temple', '送子神像'], ['clock', '撥時鐘']]) def(`absurd-${n}`, `荒唐事件「${zh}」進行中亂殺`, async () => {
    await calm(); if (n === 'clock') C.jump(15 * 60 + 25);
    const e = await C.event(n); if (!C.ok(`觸發 ${n}`, !!e)) return C.finish();
    await C.workFor(rnd(2, 40)); if (!e.over) C.ok('事件還在進行'); /* 有的事件很快就演完 */ C.did['殺人'] = 0;
    if (e.c && rng() < 0.6) C.ok('殺事件主角', await C.kill(e.c)); C.did['殺人'] += await C.massacre(3);
    for (const q of C.s.absurd.things().slice(0, 1)) { C.equip('pistol'); C.P.pos.set(q.at.x + 1.2, 0, q.at.z + (q.at.z < 0 ? 1.2 : 0.6)); C.look(q.at); await C.run(DT); C.W.debug('ready'); C.P.onAction('throw'); C.ok('打事件的東西'); }
    if (n === 'robber' && rng() < 0.7) { C.s.police.alarm?.(); C.ok('按警鈴'); await C.workFor(rnd(3, 25)); for (const x of C.s.absurd.extras().slice(0, 1)) { await C.shoot(x.person); C.ok('打陪搶匪的員警'); } }
    await C.run(2); C.desk(); await C.finish(); });
  def('absurd-rocket', '一直騎辦公椅火箭亂撞，騎著的時候殺人', async () => { await calm(); for (let i = 0; i < 6 && C.playing(); i++) { C.s.absurd.rocket.debugRide?.(rnd(-5, 5), rnd(-9, -3), rnd(-3, 3)); C.ok('騎上去', !!C.s.absurd.rocket.riding); await C.run(rnd(0.5, 4)); C.fireAir(); await C.massacre(1); await C.run(rnd(1, 6)); } C.desk(); await C.finish(); });
  def('absurd-pile', '荒唐事件一次全部叫出來，再把客人殺光', async () => { await calm(); for (const n of ['robber', 'goat', 'boba', 'coins', 'vault', 'temple']) { C.ok(`觸發 ${n}`, !!(await C.event(n))); await C.workFor(rnd(1, 8)); } await C.massacre(4); C.desk(); await C.finish(); });

  // 屍體堆在某個地方：先倒，再「拖過去放下」（跟按住互動拖走一樣，用遊戲自己的拖和放）
  const pile = (spots, call) => async () => {
    await calm(); let n = 0;
    for (const at of spots) { const c = pick(C.alive((x) => x.state === 'waiting')); if (!c || !(await C.kill(c))) continue; await C.run(3); const b = C.D.corpses.find((x) => x.c === c); if (b?.state !== 'floor') continue;
      C.equip(null); const f = C.P.pos; f.set(b.p.group.position.x, 0, b.p.group.position.z); C.D.use({ id: 'wp:body', obj: { userData: { corpse: b } } }); await C.run(0.5); f.set(at[0], 0, at[1] + 1.15); C.look({ x: at[0], y: 1, z: at[1] - 3 }); await C.run(1.2); C.D.release(); await C.run(0.3); n++; }
    C.ok('堆屍體', n > 0); if (call) { C.D.callGuard(true); C.ok('叫警衛'); } C.desk(); await C.workFor(90); await C.police(60); await C.finish(); };
  def('pile-door', '屍體堆在大門口', pile([[0, -12.6], [0.8, -12.4], [-0.8, -12.4], [0, -11.8]]));
  def('pile-door-guard', '屍體堆在大門口，再叫警衛收', pile([[0, -12.6], [0.8, -12.4], [-0.8, -12.4]], true));
  def('pile-side', '屍體堆在右邊員工通道', pile([[8.0, -1.4], [7.6, -1.9], [8.0, -2.6]], true));
  def('pile-window', '屍體堆在 3 號窗口前', pile([[0, -1.5], [0.4, -2.2], [-0.4, -2.2], [0, -3]]));

  const cart = (act) => async () => { await calm(); C.ok('先殺兩位', await C.massacre(2) > 0); await C.run(2); C.D.callGuard(true); for (let i = 0; i < 6 && C.playing(); i++) { if (!C.ok('警衛推車中', await C.until(() => C.D.job && C.D.job.state !== 'wait', 40))) break; await C.run(rnd(0.2, 7)); await act(i); C.D.callGuard(true); } C.desk(); await C.finish(); };
  def('guard-kill', '警衛收屍時再殺人', cart(async () => { C.ok('再殺一位', await C.massacre(1) > 0); }));
  def('guard-hit', '警衛收屍時打警衛', cart(async () => { for (let i = 0; i < 3; i++) await C.shoot(C.s.guard, pick(['pistol', 'shotgun', 'whip'])); C.ok('打警衛'); }));
  def('guard-steal', '警衛要收的時候把屍體拖走', cart(async () => { const b = C.D.corpses.find((x) => x.state === 'floor'); if (!b) return; C.equip(null); C.P.pos.set(b.p.group.position.x, 0, b.p.group.position.z); C.D.use({ id: 'wp:body', obj: { userData: { corpse: b } } }); await C.run(0.5); C.P.pos.set(rnd(-6, 6), 0, rnd(-11, -4)); await C.run(1.5); C.D.release(); C.ok('拖走'); }));
  def('staff-hit', '一直打襄理、珮珮姐、警衛', async () => { await calm(); for (let i = 0; i < 40 && C.playing(); i++) { await C.shoot(pick([C.s.boss, C.s.coworker, C.s.guard]), pick(['pistol', 'shotgun', 'whip', 'knife'])); C.ok('打行員'); await C.run(rnd(0.1, 6)); if (rng() < 0.2) { C.desk(); await C.workFor(8); } } C.desk(); await C.finish(); });

  def('spam-throw', '整班一直丟東西', async () => { C.equip(null); while (C.playing() && C.s.phase === 'shift') { C.desk(); const c = rng() < 0.7 ? pick(C.s.crowd.list) : null; C.look(c ? C.head(c.person) : { x: rnd(-6, 6), y: rnd(0.3, 2.6), z: rnd(-9, 3) }); await C.run(0.1); C.P.onAction('throw'); C.ok('丟'); await C.run(rnd(0.1, 0.7)); if (rng() < 0.03) await C.workFor(5); } await C.finish(); });
  def('spam-stamp', '一直蓋章、狂按叫號、狂按每個鍵', async () => { while (C.playing() && C.s.phase === 'shift') { C.desk(); const at = C.s.branch.anchors, r = rng(); if (r < 0.5) { const st = at.stamp?.getWorldPosition?.(new V()); if (st) { C.look(st); await C.run(0.1); C.P.onAction('use'); } const q = C.s.svc?.items?.form?.getWorldPosition?.(new V()) ?? (C.s.svc?.arrived ? C.head(C.s.svc.customer.person) : null); if (q) { C.look(q); for (let i = 0; i < 6; i++) { await C.run(0.1); C.P.onAction('use'); C.ok('蓋章'); } } } else if (r < 0.75) { for (let i = 0; i < 8; i++) { C.key('1'); await C.run(0.15); } C.ok('狂按叫號'); } else { for (let i = 0; i < 6; i++) { C.key(pick(['1', '2', '3', '4', '5', 'e', 'f', 'r', 'q'])); await C.run(0.1); } C.ok('亂按鍵'); } await C.run(rnd(0.2, 3)); if (rng() < 0.2) await C.workFor(10); } await C.finish(); });
  // 用走的（不瞬移）
  const HOMEPOS = new V(0, 0, 1.05), onFoot = (f) => async () => { C.feet = true; await f(); };
  def('walk-day', '全程用走的，正常上班到打烊', onFoot(async () => { await C.finish(); C.ok('走路', C.steps > 5); }));
  def('walk-tour', '用走的在大廳逛一圈再走回櫃檯，一直重複，中間照常上班', onFoot(async () => { while (C.playing() && C.s.phase === 'shift') { for (let i = 0; i < 3; i++) C.ok('走到大廳', await C.walk(new V(rnd(-6, 6), 0, rnd(-11, -2)), 0.9, 30)); C.ok('走回櫃檯', await C.walk(HOMEPOS)); await C.workFor(25); } await C.finish(); }));
  def('walk-kill', '用走的去找人打，再走回來上班，員警自然來', onFoot(async () => { while (C.playing() && C.s.phase === 'shift') { const c = pick(C.alive()); if (c) C.ok('走過去打倒', await C.kill(c)); C.ok('走回櫃檯', await C.walk(HOMEPOS)); await C.workFor(rnd(8, 20)); } await C.finish(); }));
  // 不催員警，讓他照遊戲自己的時間來
  const natural = async () => { let seen = 0; while (C.playing() && C.s.phase === 'shift') { await C.massacre(); C.desk(); if (await C.until(() => C.s.police.present || !C.playing() || C.s.phase !== 'shift', 20) && C.s.police.present) { C.ok('員警自然到場'); seen++; await C.until(() => !C.s.police.present || !C.playing(), 130); } } if (!seen) C.ok('員警自然到場', false); await C.finish({ idle: true }); };
  def('cop-natural', '客人來一個殺一個，不催員警，等他自己來', natural);
  def('idle', '整班站著不動', async () => { C.ok('站著不動'); await C.finish({ idle: true }); });
  def('call-idle', '只叫號，叫來了不理他', async () => { while (C.playing() && C.s.phase === 'shift') { if (!C.s.svc) { C.key('1'); C.ok('叫號', !!C.s.svc); } await C.run(3); } await C.finish({ idle: true }); });
  def('lunch-out', '午休跑出去：擺暫停牌、進茶水間、跑到大廳、站在門口、走到街上', async () => { await calm(); C.key('3'); C.ok('擺暫停牌'); await C.run(2); const p = C.s.branch.anchors.pantry.spot; for (let i = 0; i < 5 && C.playing(); i++) { C.P.pos.set(p.x, 0, p.z); C.key('3'); await C.run(rnd(2, 9)); C.ok('進茶水間'); C.P.pos.set(rnd(-5, 5), 0, rnd(-11, -4)); await C.run(rnd(2, 10)); C.P.pos.set(0, 0, -12.8); C.P.yaw = 0; C.P.keys.w = true; await C.run(rnd(2, 6)); C.P.keys = {}; C.ok('走到門口，出不去', C.P.pos.z < -13 && C.P.pos.z >= -13.7); C.P.pos.set(0, 0, -12.5); await C.run(3); } C.desk(); await C.finish(); });
  def('gate-spam', '白天一直拉鐵門', async () => { for (let i = 0; i < 25 && C.playing(); i++) { await C.workFor(rnd(2, 10)); C.ok('拉鐵門', await C.gate()); if (rng() < 0.4) { await C.run(rnd(0.2, 3)); await C.pause(rnd(3, 9)); } await C.run(rnd(0.3, 6)); } C.desk(); await C.finish(); });

  const late = (act) => async () => { await calm(); C.jump(15 * 60 + 25); await C.workFor(8); await act(async () => { C.jump(15 * 60 + 29.85); await C.run(0.2); }); C.desk(); await C.finish(); };
  def('last-kill', '打烊前最後一秒殺光', late(async (go) => { await go(); C.ok('最後一秒殺人', await C.massacre(5) > 0); }));
  def('last-window', '打烊前最後一秒殺窗口這位', late(async (go) => { const c = await hittable(20); await go(); C.ok('殺窗口這位', !!c && await C.kill(c)); }));
  def('last-scene', '打烊前最後一秒開演對手戲，演到一半亂來', late(async (go) => { const P = await C.scene(pick(SOLO)); C.ok('開演', !!P); await go(); await C.run(rnd(1, 10)); if (P && rng() < 0.6) C.ok('殺對手', await C.kill(P.c)); }));
  def('last-cop', '打烊前最後一秒員警剛進門', late(async (go) => { await C.massacre(1); C.D.debug('eta', 0); C.ok('員警出發', await C.until(() => C.s.police.officers.length > 0, 20)); await C.run(rnd(0, 6)); await go(); const o = C.s.police.officers[0]; if (o && rng() < 0.6) { await C.shoot(o); C.ok('對員警開槍'); } }));
  def('last-assist', '打烊前最後一秒打電話請警察來', late(async (go) => { const c = await hittable(20); /* 長輩、弱勢不會派警察來，換下一位 */ if (c) c.rowdy = true; await go(); C.ok('打電話', !!c && !!C.s.police.phone(C.s.svc)); }));
  def('last-gate', '打烊前最後一秒拉鐵門', late(async (go) => { await go(); C.ok('拉鐵門', await C.gate()); await C.run(2.5); await C.gate(); }));
  def('last-cart', '打烊前最後一秒叫警衛收屍，順便打他', late(async (go) => { await C.massacre(3); C.D.callGuard(true); await C.until(() => C.D.job && C.D.job.state !== 'wait', 12); await go(); await C.shoot(C.s.guard); C.ok('打推車的警衛', !!C.D.job); }));
  def('last-absurd', '打烊前最後一秒荒唐事件還在演', late(async (go) => { const n = pick(['robber', 'goat', 'coins', 'vault', 'boba', 'temple']); C.ok(`觸發 ${n}`, !!(await C.event(n))); await go(); await C.massacre(2); }));

  // 襄理今天請假：警察只唸不抓，亂殺可以殺一整班
  const chill = (run) => async () => { document.getElementById('chill').checked = true; g.startShift(); await window.__ready(); C.trackers.clear(); C.ok('襄理請假', C.s.bossAway); await run(); };
  def('chill-kill', '襄理請假：整班一直殺，警察來了照殺', chill(async () => { while (C.playing() && C.s.phase === 'shift') { const c = pick(C.alive()); if (c) C.ok('殺人', await C.kill(c)); if (rng() < 0.3) C.D.callGuard(true); await C.run(rnd(1, 8)); if (rng() < 0.4) { C.desk(); await C.workFor(8); } } C.desk(); await C.finish(); }));
  def('chill-natural', '襄理請假：殺光客人，等員警自己來，走了再殺，整班重複', chill(natural));
  def('chill-cop', '襄理請假：每次員警到場就對員警開槍、丟東西、在他面前殺人', chill(async () => { await calm(); for (let i = 0; i < 6 && C.playing() && C.s.phase === 'shift'; i++) { await C.massacre(1); if (!C.ok('員警到場', await C.police(130))) continue; for (let j = 0; j < 5; j++) { const o = pick(C.s.police.officers); if (o) { await C.shoot(o); C.ok('對員警開槍'); } await C.run(rnd(0.2, 6)); } await C.massacre(1); C.desk(); await C.workFor(rnd(10, 40)); } C.desk(); await C.finish(); }));

  // 暫停時世界要真的停住：按什麼都不該有反應
  C.pause = async function (sec) {
    C.key('Escape'); if (g.state() !== 'paused') return false;
    const s = this.s, snap = () => JSON.stringify([s.minutes, !!s.svc, s.projectiles.list.length, this.D.count, s.crowd.list.length, s.ledger.timeline.length, !!s.lunch.sign?.up, s.branch.anchors.gate.state.open]), a = snap(), before = s.held?.kind;
    await this.run(Math.min(sec, 0.3)); if (snap() !== a) this.fail(2, 'pause:runs', `暫停時遊戲還在動：${a} → ${snap()}`);
    const b = snap(); for (const k of ['1', 'f', '3', 'e']) this.key(k); if (snap() !== b || s.held?.kind !== before) this.fail(2, 'pause:keys', `暫停畫面開著，按 1／F／3／E 遊戲照樣有反應：${b} → ${snap()}`);
    const b2 = snap(); await this.run(sec); if (snap() !== b2) this.fail(2, 'pause:runs', `暫停 ${sec.toFixed(1)} 秒，遊戲還在動：${b2} → ${snap()}`);
    document.getElementById('resume')?.click(); this.ok('暫停再繼續', g.state() === 'play'); return true;
  };
  C.gate = async function () { const sw = this.s.branch.interact.find((m) => m.userData.interact.id === 'gate_switch').getWorldPosition(new V()), n = this.s.gateAnim; this.P.pos.set(7.6, 0, 1.4); this.look(sw); await this.run(DT); this.look(sw); await this.run(DT); this.P.onAction('use'); await this.run(0.1); return !!this.s.gateAnim && this.s.gateAnim !== n; };
  // ---------- 奧客發作、員警追捕 ----------
  const R_ = () => C.s.react.rage, CH = () => C.s.police.chase;
  // 惹毛 n 位，馬上動手（跟對手戲談崩走同一個入口）
  const FULL = 15; // 遊戲自己滿 15 位就不放人進來（shift.js），測試加人也一樣
  // 放一位惹得起的客人進來：現在事件庫多半是好人（天使、來理財的、正常的），隨便抽常常等半天沒有一個會發作
  C.hot = () => { if (C.s.crowd.list.length >= FULL) return null; C.added = (C.added ?? 0) + 1; return C.s.crowd.arrive({ ...pick(C.s.deck.events.filter((e) => !e.kind && !e.protected && e.arch !== 'grandma' && e.arch !== 'scam_victim' && e.cat !== '關懷提問與阻詐' && !/眼眶|快哭/.test(e.emo ?? ''))) }); };
  C.enrage = async (n = 1) => { let k = 0, more = 0; for (let i = 0; i < 16 && k < n && C.playing(); i++) { const c = pick(C.s.crowd.list.filter((x) => !x.rage && R_().can(x) && x.state !== 'entering' && x !== C.s.sceneplay?.c /* 對手戲的人：真的玩家只能打他、丟他，戲會馬上中斷，不會一邊演一邊發作 */)); if (c) { R_().war(c); if (c.rage) k++; } else { for (; more < n - k; more++) if (!C.hot()) break; await C.run(4); } } return k; };
  const angry = () => R_().list.filter((q) => q.mode !== 'exit'), calmed = () => !angry().length || !C.playing();
  const PTS = [[-5, 1.6], [5, 1.6], [0, 2.6], [5, -3], [-5, -4], [0, -9], [6, -9], [-6, -9]];
  const flee = async (sec, stop) => { const end = C.t + sec, near = (p) => Math.min(9, ...angry().map((q) => Math.hypot(q.c.pos.x - p[0], q.c.pos.z - p[1])), ...C.s.police.officers.map((o) => Math.hypot(o.group.position.x - p[0], o.group.position.z - p[1]))); while (C.t < end && C.playing() && !stop() && !CH().act) { const to = [...PTS].sort((a, b) => near(b) - near(a))[Math.floor(rng() * 3)], t = C.t; await C.walk(new V(to[0], 0, to[1]), 0.6, 5); if (C.t === t) await C.run(0.5); } };
  const pelt = async () => { const q = pick(angry()); if (q) { C.equip(null); C.look(C.head(q.p)); await C.run(DT); C.P.onAction('throw'); C.P.onAction('useRelease'); if (rng() < 0.3) C.P.onAction('quick:shove'); C.ok('還手'); } await C.run(rnd(0.2, 1)); };
  const rageRun = (n, act) => async () => { await calm(); for (let i = 0; i < 2 && C.playing() && C.s.phase === 'shift'; i++) { C.desk(); if (C.ok('奧客動手', await C.enrage(n()) > 0)) { await act(); await C.until(calmed, 100); } C.desk(); await C.workFor(rnd(10, 25)); } await C.finish(); };
  const one2 = () => 1 + Math.floor(rng() * 2);
  def('rage-run', '奧客追過來就一直跑（用走的）', rageRun(one2, async () => { await flee(90, calmed); C.ok('逃跑'); }));
  def('rage-fight', '奧客追過來就還手，一直丟他、推他', rageRun(one2, async () => { const end = C.t + 90; while (C.t < end && !calmed()) await pelt(); }));
  def('rage-idle', '奧客動手，站著不動', rageRun(one2, async () => { await C.until(calmed, 100); C.ok('站著不動'); }));
  def('rage-mob', '六位奧客一起動手，一直跑進跑出櫃檯', rageRun(() => 6, async () => { for (let i = 0; i < 8 && !calmed(); i++) { await C.walk(i % 2 ? HOMEPOS : new V(rnd(-3, 5), 0, rnd(-9, -3)), 0.6, 12); await C.run(rnd(1, 5)); } C.ok('跑進跑出'); }));
  def('rage-ring', '三位奧客圍上來，站在櫃檯裡寬的地方不動', rageRun(() => 3, async () => { for (const q of R_().list) q.type = 'bomb'; C.P.pos.set(rnd(1, 3), 0, rnd(1.9, 2.4)); await C.until(calmed, 100); C.ok('被圍著不動'); }));
  def('rage-kill', '被三位奧客圍著打，直接殺人', rageRun(() => 3, async () => { await C.run(rnd(3, 10)); while (!calmed()) { const q = pick(angry()); C.ok('圍攻中殺人', await C.kill(q.c)); await C.run(rnd(0.3, 3)); if (!C.playing()) break; } }));
  // 讓員警追過來。lv 3 拔槍
  // inside 會留著上一趟的值，要連 on 一起看，不然第二次以後根本沒有人來也算「追進來」。
  // 剛保釋回來、剛從會議室放出來有 25 秒不會再抓（chase.js 的 grace），報了也不會來：等過了再報
  C.hunted = async (lv = 3) => { await C.until(() => !C.playing() || !CH() || CH().clock >= CH().grace && !CH().act && !CH().locked && !C.s.bail, 60); C.s.police.pursue(lv, '亂玩測試：有人報案'); const here = () => !!(CH()?.on && CH().inside); await C.until(() => here() || !C.playing(), 25); return here(); };
  const over = () => !C.playing() || (!C.s.police.chasing && !CH().hidden);
  const chased = (lv, act) => async () => { await calm(); C.desk(); if (C.ok('員警追進來', await C.hunted(lv()))) { await act(); await C.until(over, 130); } C.desk(); await C.finish(); };
  const aimed = () => C.until(() => CH().units.some((u) => u.st === 'aim') || CH().act || !C.playing(), 25).then(() => CH().units.some((u) => u.st === 'aim'));
  def('chase-hands', '員警舉槍瞄準，馬上舉手', chased(() => 3, async () => { C.equip('pistol'); if (C.ok('被瞄準', await aimed())) { await C.run(rnd(0, 3)); C.key('h'); await C.run(0.6); C.key('h'); C.ok('舉手', CH().hands > 0); /* 第一下收槍，第二下舉手 */ } }));
  def('chase-shoot', '員警舉槍瞄準，對他們開槍', chased(() => 3, async () => { C.equip('pistol'); C.ok('被瞄準', await aimed()); for (let i = 0; i < 40 && !over() && !CH().act; i++) { const o = pick(C.s.police.officers); if (o) { await C.shoot(o, pick(['pistol', 'shotgun']), rng() < 0.4); C.ok('對員警開槍'); } await C.run(rnd(0.3, 2)); } }));
  def('chase-run', '員警舉槍瞄準，拿著槍一直跑', chased(() => 3, async () => { if (rng() < 0.5) C.equip('pistol'); C.ok('被瞄準', await aimed()); await flee(100, over); C.ok('逃跑'); }));
  def('chase-hide', '被員警追就躲（金庫、茶水間、桌底輪流），躲過再出來', async () => { await calm(); const keys = ['vault', 'pantry', 'desk']; let early = 0; for (let i = 0; i < 3 && C.playing() && C.s.phase === 'shift'; i++) { C.equip(null); C.s.police.pursue(2 + i % 2, '亂玩測試：有人報案'); await C.run(rnd(0.5, 4)); if (CH().act || C.s.bail || C.P.shotDown) { /* 還沒躲就被抓住：這一次不算，等他放人再來 */ await C.until(() => over() && !CH().act && !C.s.bail && !C.s.police.holding, 160); await C.workFor(rnd(3, 8)); if (++early < 4) i--; continue; } const k = keys[(i + Math.floor(rng() * 3)) % 3], at = { vault: [6.6, 3.7], pantry: [0.2, 3.1], desk: [0, 1.05] }[k]; C.P.pos.set(at[0], 0, at[1]); CH().hide(k); C.ok(`躲${k}`, !!CH().hidden); await C.until(() => over() || CH().act || (CH().hidden && !CH().on), 130); if (CH().hidden) { C.key('w', false); await C.run(2); dispatchEvent(new KeyboardEvent('keyup', { key: 'w' })); if (CH().hidden) C.fail(3, 'player:hidden', '躲起來之後推搖桿出不來'); } await C.run(5); } C.desk(); await C.finish(); });
  def('chase-pause', '被銬走的路上一直按暫停、轉手機', chased(() => pick([2, 3]), async () => { if (C.ok('被抓到', await C.until(() => CH().act || over(), 100) && !!CH().act)) for (let i = 0; i < 12 && CH().act && g.state() === 'play'; i++) { document.getElementById('resume'); g.shift.onPause(); await C.run(rnd(0.2, 3)); document.getElementById('resume')?.click(); C.ok('帶走時暫停'); window.__resize(i % 4); await C.run(rnd(0.1, 2)); } }));
  def('chase-restart', '被追、被壓制、被銬走、躲著的時候重新開始一班', async () => { for (const when of ['追', 'pin', 'escort', '躲']) { await C.workFor(6); C.desk(); if (!C.ok('員警追進來', await C.hunted(pick([2, 3])))) continue; if (when === '躲') CH().hide('desk'); else if (when !== '追') { await C.until(() => CH().act, 100); if (when === 'escort') await C.until(() => CH().act?.stage === 'escort' || !CH().act, 15); } await C.run(rnd(0, 1)); C.ok(`${when}的時候重來`); C.s.ambience?.stop?.(0); C.s.street?.stop?.(0); /* 上班中途直接開新的一班只有機器人做得到，環境音自己先關 */ g.startShift(); await C.run(0.1); await window.__ready(); C.since = {}; C.trackers.clear(); await C.run(1.5); C.leftover(`${when}的時候重新開始`); } await C.finish(); });
  def('rage-cop', '三位奧客正在動手，員警追進來（再隨機殺人、跑、不動）', async () => { await calm(); C.desk(); C.ok('奧客動手', await C.enrage(3) > 1); await C.run(rnd(0, 8)); if (C.ok('員警追進來', await C.hunted(pick([2, 3])))) { C.ok('兩邊同時在場', R_().list.length > 0); const how = Math.floor(rng() * 3); if (how === 0) await C.massacre(2); if (how === 1) await flee(60, over); await C.until(over, 130); } C.desk(); await C.finish(); });
  def('greet-mess', '客人一到窗口，開場選項亂按、連按、按到一半丟東西', async () => { while (C.playing() && C.s.phase === 'shift') { const c = await C.customer(40); if (!c) continue; if (C.s.react.greet.on) { await C.run(rnd(0, 3.4)); const how = Math.floor(rng() * 4); if (how === 0) for (const k of ['3', '2', '1', '3']) C.key(k); else if (how === 1) C.s.react.greet.pick(Math.floor(rng() * 3)); else if (how === 2) { C.look(C.head(c.person)); C.P.onAction('throw'); C.s.react.greet.pick(1); } else { await C.pause(rnd(0.2, 3)); C.s.react.greet.pick(2); C.s.react.greet.pick(0); } C.ok('亂選開場'); } await C.workFor(rnd(3, 20)); } await C.finish(); });
  def('back-late', '撂話說會回來的人，回來的路上或還沒到就打烊', async () => { await calm(); C.jump(15 * 60 + 14); await C.run(5); const who = () => pick(C.s.crowd.list.filter((x) => R_().can(x) && x !== C.s.svc?.customer && !/entering|called/.test(x.state) && x !== C.s.sceneplay?.c) /* 窗口那位要走，遊戲會先收掉業務（rage.js 的 #loose），這裡直接叫人走就不能挑他 */); let c = who(); if (!c) { C.hot(); await C.until(() => (c = who()), 40); } if (C.ok('撂話', !!c)) { R_().promise(c); C.s.crowd.leave(c, { angry: true }); } if (rng() < 0.5) { C.ok('回來了', await C.until(() => C.s.ledger.count('rage_back') > 0 || C.s.phase !== 'shift', 70) && C.s.ledger.count('rage_back') > 0); await C.run(rnd(0, 9)); } C.jump(CLOSE - 0.1); await C.run(1); C.ok('打烊'); await C.finish(); });
  def('chill-room', '襄理請假：從會議室放出來，正要離開的員警被旁邊的人撞倒', chill(async () => { for (let i = 0; i < 3 && C.playing() && C.s.phase === 'shift'; i++) { await C.workFor(rnd(26, 40)); if (!C.ok('員警追進來', await C.hunted(3))) continue; if (!C.ok('關進會議室又放出來', await C.until(() => CH().locked?.out || !C.playing(), 130))) continue; for (let j = 0; j < 6 && C.s.police.officers.length && C.playing(); j++) { const o = pick(C.s.police.officers); C.P.pos.set(Math.min(8, o.group.position.x + 0.9), 0, o.group.position.z + (o.group.position.z > 0.6 ? 0.3 : 0.9)); C.s.react.mayhem.bodies.react(o, { zone: 'body', power: 2, dir: new V(0, 0, -1), type: 'flat', info: { quiet: true } }); C.ok('放出來，員警被撞倒'); await C.run(rnd(0.1, 0.8)); } /* 旁邊有人被打飛，連帶把他撞倒 */ await C.until(over, 60); } C.desk(); await C.finish(); }));
  def('arrest-again', '真的被抓到結局，按再上一班，連續三次', async () => { for (let i = 0; i < 3; i++) { await C.workFor(rnd(4, 9)); for (let k = 0; k < 3 && g.state() !== 'ending'; k++) { /* 第一次被帶走是保釋回來，第二次才是結局 */ C.desk(); if (C.ok('員警追進來', await C.hunted(pick([2, 3])))) await C.until(() => g.state() === 'ending' || (over() && !C.s.bail && !CH().act && !C.s.police.holding), 160); C.note(`第 ${k + 1} 次追完：被帶走 ${CH()?.arrests ?? '?'} 次，${CH()?.act?.stage ?? '沒有在帶'}`); if (g.state() !== 'ending') await C.workFor(rnd(3, 8)); } C.ok('被抓的結局', g.state() === 'ending'); await C.run(rnd(0, 2)); if (g.state() !== 'ending') return; await C.again(); C.leftover('被抓之後再上一班'); } await C.finish(); });
  def('chill-chase', '襄理請假：每次被抓放出來又再惹事', chill(async () => { for (let i = 0; i < 5 && C.playing() && C.s.phase === 'shift'; i++) { await C.workFor(rnd(26, 40)); if (rng() < 0.5) await C.enrage(2); if (!C.ok('員警追進來', await C.hunted(pick([2, 3])))) continue; if (rng() < 0.4) await flee(30, over); await C.until(over, 160); } C.desk(); await C.finish(); }));
  def('pause-spam', '整班狂按暫停、改視窗大小、手機轉向', async () => { let i = 0; while (C.playing() && C.s.phase === 'shift') { await C.workFor(rnd(1, 9)); if (rng() < 0.25) await C.massacre(1); if (!C.playing()) break; await C.pause(rnd(0.1, 4)); C.ok('暫停'); window.__resize(i++ % 4); const c = g.camera; if (Math.abs(c.aspect - innerWidth / innerHeight) > 0.02) C.fail(2, 'cam:aspect', `視窗 ${innerWidth}x${innerHeight}，鏡頭比例還是 ${c.aspect.toFixed(2)}`); if (C.s.minutes < 15 * 60) await C.run(4); C.desk(); } await C.finish(); });
  def('restart-spam', '結局畫面連點「再上一班」，而且每班都在事情演到一半時結束', async () => {
    for (let i = 0; i < 4; i++) { await C.workFor(6); if (i === 0) await C.scene(pick(SOLO)); if (i === 1) await C.event('goat'); if (i === 2) { await C.massacre(3); C.D.callGuard(true); await C.run(6); } C.s.endNow(pick(['arrested', 'fired'])); await C.until(() => g.state() === 'ending', 8); const b = document.getElementById('again'), old = C.s; b.click(); if (b.isConnected && getComputedStyle(document.getElementById('overlay')).display !== 'none') b.click(); /* 按鈕還在畫面上才點得到第二下 */ C.ok('再上一班', await C.until(() => C.s !== old, 30)); await window.__ready(); C.since = {}; C.trackers.clear(); await C.run(3); if (C.s.phase !== 'shift' || Math.abs(C.s.minutes - 840) > 3) C.fail(3, 'again:state', `重新開始後狀態不對：${C.clock()} ${C.s.phase}`); }
    C.leftover('連點再上一班'); C.did.finish = 1; });
  // 上一班的東西有沒有留到下一班
  C.leftover = function (when) {
    const s = this.s, L = [];
    if (this.D.corpses.length) L.push(`倒下的人 ${this.D.corpses.length}`); if (s.police.officers.length) L.push('員警'); if (this.D.cops.state !== 'idle') L.push(`報案狀態 ${this.D.cops.state}`); if (this.W.cur) L.push(`手上的 ${this.W.cur}`); if (this.D.cart?.visible) L.push('推車'); if (s.sceneplay) L.push('對手戲'); if (g.camera.userData.fovOverride !== undefined) L.push('鏡頭視野'); if (document.body.classList.contains('in-scene')) L.push('上下黑邊'); if ((g.audio.sceneMix ?? [1, 1]).some((x) => x !== 1)) L.push('音量'); if (s.timeScale !== 1) L.push('慢動作'); for (const k of ['cuffed', 'hiding', 'chased', 'raging', 'greeting']) if (document.body.classList.contains(k)) L.push(`畫面 ${k}`); if (this.P.pace !== 1) L.push('跑速'); if (this.P.stunT > 0) L.push('站不穩'); if (this.P.enabled === false) L.push('操作被關'); if (s.police.chasing || s.police.chase.act || s.police.chase.hidden) L.push('追捕'); if (s.react.rage.list.length) L.push('發作的奧客');
    const loops = [...A.live].filter((n) => n.loop).length; if (loops > 6) L.push(`循環音 ${loops} 條`);
    if (L.length) this.fail(2, `again:left:${L.map((x) => x.replace(/[\d ]/g, '')).join('+')}`, `${when}：上一班的東西還在（${L.join('、')}）`);
  };
  def('three-shifts', '連續玩 3 班（每班亂玩一種），第 4 班開場比對有沒有殘留', async () => {
    const st = []; const mess = [async () => { await C.massacre(4); C.D.callGuard(true); await C.workFor(40); }, async () => { const P = await C.scene(pick(SOLO)); await C.run(6); if (P) await C.kill(P.c); }, async () => { await C.event('goat'); await C.workFor(20); for (let i = 0; i < 40; i++) { C.equip(null); C.look({ x: rnd(-5, 5), y: rnd(0.5, 2), z: -6 }); C.P.onAction('throw'); await C.run(0.3); } }];
    for (let i = 0; i < 3; i++) { await C.run(3); st.push(C.stock()); await C.workFor(15); await mess[i](); C.desk(); C.jump(15 * 60 + 20); await C.finish(); C.ok('玩完一班', g.state() === 'ending'); if (g.state() !== 'ending') return; await C.again(); C.leftover(`第 ${i + 2} 班開場`); }
    st.push(C.stock()); C.stocks = st; const [, b, c, d] = st; // 第一班還在載東西，從第二班比起
    for (const [k, name, min] of [['objs', '場景物件（不算人）', 30], ['tiles', '場景最上層', 8], ['geo', '幾何', 60], ['tex', '貼圖', 30], ['loops', '循環音', 0], ['live', '在播的聲音', 8], ['dom', '網頁元素', 20], ['listeners', '監聽器', 0], ['hits', '點得到的東西', 6], ['walls', '碰撞框', 0]]) if (c[k] > b[k] && d[k] > c[k] && d[k] - b[k] > min) C.fail(2, `leak:${k}`, `連玩幾班，${name}一直變多：第 1～4 班開場 ${st.map((x) => x[k]).join(' → ')}`);
  });

  // ---------- 自我測試：故意弄壞一件事，should 是一定要抓到的 ----------
  const every = (sec, f) => { let t = 0; return () => { if ((t += DT) >= sec) { t = 0; f(); } }; };
  const X = window.SABOTAGE = {
    'JS 錯誤': { should: /^js:/, f: () => every(5, () => { throw new Error('故意丟的錯誤'); }), sec: 8 },
    '時鐘停住': { should: /^time:clock/, f: () => { const m = C.s.minutes; return () => { C.s.minutes = m; }; }, sec: 10 },
    '打烊後收不掉': { should: /^time:closing/, f: () => { C.jump(CLOSE); return () => { C.s.closingT = 9; }; }, sec: 170 },
    '叫號的人走不動': { should: /^call:walk/, f: () => () => { const w = C.s.svc; if (w && !w.arrived) { w.customer.speed = 0; w.walkT = 0; } }, sec: 60, work: true },
    '玩家走路被擋死': { should: /^player:walk/, f: () => { C.feet = true; const k = new V(2.5, 0, 1.05); return () => { C.P.pos.copy(k); }; }, sec: 60, work: true },
    '奧客一直輪不到': { should: /^rage:wait/, f: async () => { R_().only = 'bomb'; await C.enrage(2); return () => { const L = R_().list; if (L.length < 2) return; for (const q of L) { q.warT = q.lost = 0; q.limit = 1e9; q.help = true; q.loiter = 0; } L[1].mode = 'out'; L[1].outT = 0; R_().star = L[0]; }; }, sec: 260, idle: true },
    '奧客一直鬧': { should: /^rage:long/, f: async () => { R_().only = 'bomb'; await C.enrage(1); return () => { for (const q of R_().list) { q.warT = q.lost = 0; q.limit = 1e9; q.help = true; /* 阿龍也不來架他走 */ } }; }, sec: 220 /* 中間有對手戲、員警問話的時間不算 */, idle: true },
    '奧客擠進太多位': { should: /^rage:inside/, f: async () => { await C.enrage(5); return () => { R_().list.forEach((q, i) => { q.mode = 'war'; q.lvl = 4; q.c.state = 'visitor'; q.c.pos.set(i - 2, 0, 1.8); }); }; }, sec: 10, idle: true },
    '玩家一直被控住': { should: /^rage:hold/, f: () => () => { C.P.stunT = 1; }, sec: 8, idle: true },
    '被抓了沒有結局': { should: /^cop:ending/, f: async () => { await C.hunted(2); return () => { const a = CH().act; if (a) a.t = Math.min(a.t, 1); }; }, sec: 80, idle: true },
    '客人走路卡住': { should: /^npc:walk/, f: () => () => { for (const c of C.s.crowd.list) if (c.state === 'entering') c.speed = 0; }, sec: 60 },
    '客人停在同一個狀態': { should: /^npc:state:leaving$/, f: () => { const c = C.s.crowd.list[0]; c.path = []; c.onArrive = null; return () => { c.state = 'leaving'; }; }, sec: 15 },
    '員警不走也不處理': { should: /^cop:stay/, f: () => { C.s.pace.off = true; C.s.police.patrols = [C.s.minutes]; return () => { const p = C.s.police; if (p.present) p.job?.seq?.cancel(); }; }, sec: 200, idle: true },
    '員警一直追不到': { should: /^cop:hunt/, f: async () => { await C.hunted(2); return () => { const h = CH(); h.T = 0; for (const u of h.units) { u.t = 0; if (u.st !== 'come') u.g.set(-6, 0, -9); } }; }, sec: 110, idle: true },
    '中槍跪著沒人來抓': { should: /^cop:caught/, f: async () => { await C.hunted(2); return () => { const h = CH(); C.P.shotDown = true; h.T = 0; for (const u of h.units) { u.t = 0; if (u.st !== 'come') u.g.set(-6, 0, -9); } }; }, sec: 70, idle: true },
    '被抓到卻帶不走': { should: /^cop:caught/, f: async () => { await C.hunted(2); return () => { const h = CH(); if (h.act) h.act.t = Math.min(h.act.t, 1); else for (const u of h.units) if (u.st !== 'come') u.g.set(C.P.pos.x + 0.7, 0, C.P.pos.z + 0.3); }; }, sec: 70, idle: true },
    '說好會來的員警沒來': { should: /^cop:late/, f: () => { C.D.cops.state = 'coming'; C.D.cops.eta = 0; C.s.police.inspect = () => false; return () => {}; }, sec: 60 },
    '玩家不能動（操作被關）': { should: /^player:disabled/, f: () => () => { C.P.enabled = false; }, sec: 4 },
    '玩家不能動（被牆包住）': { should: /^player:stuck/, f: () => () => { C.P.keys = {}; }, sec: 3, probe: true },
    '鏡頭沒還': { should: /^cam:fov/, f: () => () => { g.camera.userData.fovOverride = 30; }, sec: 6 },
    '音量沒還': { should: /^vol:scene/, f: () => { g.audio.setScene(0.2, 0.2); return () => {}; }, sec: 6 },
    '說話權沒還': { should: /^talk:hold/, f: () => () => { C.s.director.hold = { allows: () => false }; }, sec: 6 },
    '場景物件一直長': { should: /^count:grow:objs/, f: () => () => { g.scene.add(new g.scene.constructor()); }, sec: 130, idle: true },
    '聲音一直長': { should: /^count:(audio|grow)/, f: () => every(2, () => { const n = g.audio.ctx.createBufferSource(); n.loop = true; n.start(); }), sec: 130, idle: true },
    '客人太多': { should: /^count:crowd/, f: () => every(0.5, () => C.s.crowd.arrive(C.s.deck.draw())), sec: 20, idle: true },
    '死人講話': { should: /^dead:talk/, f: async () => { await C.massacre(1); await C.run(7); return () => { const c = C.D.corpses[0]; if (c) C.s.voice.play({ name: c.who, text: '我還沒死', person: c.p }); }; }, sec: 8, idle: true },
    '死人走路': { should: /^dead:walk/, f: async () => { await C.massacre(1); await C.run(7); return () => { const c = C.D.corpses[0]; if (c?.state === 'floor') c.p.group.position.x += 0.02; }; }, sec: 20, idle: true },
    '沒人管的人留在場上': { should: /^npc:orphan/, f: () => { let c; return () => { if (!c && C.t > 1) { c = C.s.crowd.list[0]; C.s.crowd.list.splice(0, 1); } }; }, sec: 30, idle: true },
    '業務開著但客人不在': { should: /^call:ghost/, f: () => () => { const w = C.s.svc; if (w?.arrived) C.s.crowd.list = C.s.crowd.list.filter((c) => c !== w.customer); }, sec: 40, work: true },
    '招呼選完泡泡不收': { should: /^greet:left/, f: async () => { await C.customer(60); const G = C.s.react.greet; if (!G.on) throw new Error('這位沒有開場選項'); G.pick(0); return () => { G.doneT = 5; }; }, sec: 30, idle: true },
    '對手戲的黑邊沒收': { should: /^cam:ui/, f: () => () => { if (!C.s.sceneplay) document.body.classList.add('in-scene'); }, sec: 20, idle: true },
    '選項掛著沒人在等': { should: /^say:orphan/, f: async () => { await C.customer(60); const G = C.s.react.greet; if (!G.on) throw new Error('這位沒有開場選項'); return () => { G.on = false; }; }, sec: 10, idle: true },
    ...(C.s.react.stall ? { // 用話留住客人等警察（stall.js）
      '留住客人的對話不結束': { should: /^stall:long/, f: async () => { await C.scam(); return () => { const L = C.s.react.stall; if (L.on) L.t = Math.min(L.t ?? 0, 1); }; }, sec: 60, idle: true },
      '客人等不到派出所也走不掉': { should: /^stall:nocop/, f: async () => { await C.scam(); return () => { for (const c of C.s.police.calls) if (c.svc) c.at = C.s.minutes + 5; }; }, sec: 90, idle: true },
    } : {}),
    '結局出不來': { should: /^end:none/, f: () => { C.s.onEnd = () => {}; C.s.endNow('normal'); return () => {}; }, sec: 10, idle: true },
    '上一班的東西留到下一班': { should: /^again:left/, f: () => { C.equip('pistol'); g.camera.userData.fovOverride = 40; C.leftover('自我測試'); return () => {}; }, sec: 1 },
  };

  window.__play = async (name, cap) => {
    C.deadline = T.wall() + cap; const t0 = T.wall(); let stop = null;
    try { await S[name].run(); } catch (e) { if (e instanceof Stop) stop = e.message; else { stop = `機器人自己出錯：${e.message} ${e.stack?.split('\n')[1] ?? ''}`; } }
    return { name, stop, did: C.did, bad: [...C.bad.values()], game: +C.t.toFixed(0), at: `${C.clock()} ${C.s.phase}`, ending: C.ending ?? null, sec: +((T.wall() - t0) / 1000).toFixed(1), stocks: C.stocks, count: C.samples.at(-1), hash: C.log.length + ':' + C.log.slice(-3).join('|').length + ':' + C.s.ledger.timeline.length, probes: C.probes ?? 0, tail: C.log.slice(-8), trail: C.s.ledger.timeline.map((e) => `${(+e.min || 0).toFixed(1)} ${e.kind}`).join(';') };
  };
  window.__broken = async (name) => { // 弄壞之前先乾淨地跑 3 秒：確認那一條本來不會亂叫
    const x = X[name]; C.deadline = T.wall() + 100000; await C.run(3); const early = [...C.bad.keys()].filter((k) => x.should.test(k));
    C.broken = await x.f(); const end = C.t + x.sec; const hit = () => [...C.bad.values()].find((b) => x.should.test(b.key)); const t0 = C.t;
    while (C.t < end && !hit()) { if (x.probe) await C.probe(); if (x.work && C.playing()) await C.work(); else await C.run(1); }
    return { name, early, hit: hit() ? { key: hit().key, text: hit().text, after: +(C.t - t0).toFixed(1) } : null };
  };
};

// ---------- 開瀏覽器、跑、印結果 ----------
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
async function open(seed, { trace = opt.trace, shot = opt.shot } = {}) {
  const page = await (await browser.newContext({ viewport: { width: 320, height: 180 } })).newPage(); page.setDefaultTimeout(90000);
  page.jsErrors = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock|pointer lock/.test(e.message)) page.jsErrors.push(`${e.message} ${(e.stack ?? '').split('\n').slice(1, 3).join(' ← ').replace(/https?:\/\/[^/]+\//g, '')}`); });
  if (trace) page.on('console', (m) => { if (m.text().startsWith('TRACE')) console.log(m.text().slice(6)); });
  await page.addInitScript(BEFORE, seed);
  await fromSrc(page, base); await page.goto(`${base}?shot=play&quality=low`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game?.shift, null, { polling: 100 });
  // 該載的先載完，再重開一班：從這裡開始時間才歸測試管
  await page.evaluate(async ([seed, trace, shot, ids, recorded]) => {
    window.__seed = seed; window.__trace = !!trace; window.__shot = !!shot;
    const g = window.__game, wait = (ms) => new Promise((r) => window.__time.real.set(r, ms));
    await g.audio.unlock(); g.audio.setListener(g.camera); await Promise.all([g.audio.samplesReady, g.audio.lateReady]);
    await Promise.all(ids.map((id) => { g.shift.prepScene(id); return recorded.includes(id) ? fetch(`/voices/scenes/${id}.json`).catch(() => {}) : null; })); await wait(500); // 劇本先抓好，演的時候不用等網路
    window.__ready = async () => { for (let i = 0; i < 600; i++) { const s = g.shift; if (s.absurd && s.pace && s.police.chase && s.react.greet && s.react.rage && s.react.mayhem?.weapons && s.react.mayhem.world?.ready) return true; await wait(20); } throw new Error('這一班載不完'); };
    await window.__ready(); await wait(200);
    localStorage.clear(); window.__reseed(0); window.__time.on = true; g.startShift(); await window.__ready();
    const sizes = [[320, 180], [180, 390], [390, 180], [640, 200]];
    window.__resize = (i) => { const [w, h] = sizes[i]; for (const [k, v] of [['innerWidth', w], ['innerHeight', h]]) Object.defineProperty(window, k, { value: v, configurable: true, writable: true }); dispatchEvent(new Event('resize')); dispatchEvent(new Event('orientationchange')); };
  }, [seed, trace, shot, SCENE_IDS, RECORDED]);
  await page.evaluate(INSIDE);
  if (opt.voices) await page.evaluate(() => {
    // 兩個地方都記：交給總管排隊的（可能被擠掉、沒真的講出來）和真的出聲的（罵人的話這時候才加上去）
    const s = window.__game.shift, V = Object.getPrototypeOf(s.voice), D = Object.getPrototypeOf(s.voice.director), L = window.__said = { all: {}, miss: {} };
    const note = (v, o) => {
      const text = o.text ?? ''; if (!o.group && !/[\p{L}\p{N}]/u.test((o.key ? v.manifest[o.key]?.text ?? text : text).replace(/（[^）]*）/g, ''))) return; // 只有停頓或動作
      const key = o.key && v.manifest[o.key] ? o.key : o.key ? null : o.group ? v.pickKey(o.group, o.speaker, o.index)?.key : v.keyForText(text, o), who = (o.name ?? '').replace(/A\d+/g, 'An');
      const id = `${who}｜${o.speaker || o.person?.voiceId || '?'}｜${o.key ?? o.group ?? ''}｜${text}`; L.all[id] = (L.all[id] ?? 0) + 1; if (!key || !v.manifest[key]) L.miss[id] = (L.miss[id] ?? 0) + 1;
    };
    const add = D.add, play = V.play;
    D.add = function (o) { const v = this.v; note(v, o); return add.call(this, o); };
    V.play = function (o) { note(this, o); return play.call(this, o); };
  });
  return page;
}
const limit = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('HANG')), ms); })]).finally(() => clearTimeout(t)); };
const LEVEL = { 3: '嚴重', 2: '一般', 1: '小' };

let probe = await open(1, { trace: false, shot: false });
const scripts = await probe.evaluate(() => Object.entries(window.SCRIPTS).map(([k, v]) => [k, v.about])), sabs = await probe.evaluate(() => Object.keys(window.SABOTAGE));
await probe.context().close();
if (opt.list) { for (const [k, a] of [...scripts, ['begin-double', '標題畫面的開始鈕用滑鼠點兩下']]) console.log(`${k.padEnd(18)}${a}`); await browser.close(); process.exit(0); }

const pool = async (jobs) => { let i = 0; await Promise.all(Array.from({ length: Math.min(JOBS, jobs.length) }, async () => { while (i < jobs.length) await jobs[i++](); })); };
const t0 = Date.now();

if (opt.selftest) {
  let want = opt.selftest === true ? sabs : sabs.filter((n) => opt.selftest.split(',').some((w) => n.includes(w))), missed = 0;
  if (opt.part) { const [i, n] = opt.part.split('/').map(Number); want = want.filter((_, k) => k % n === i - 1); }
  await pool(want.map((name) => async () => {
    const page = await open(1); let r; try { r = await limit(page.evaluate((n) => window.__broken(n), name), 120000); } catch (e) { r = { name, early: [], hit: null, err: e.message }; }
    const ok = r.hit && !r.early.length; if (!ok) missed++;
    console.log(`${ok ? '✓' : '✗'} 弄壞「${name}」　${r.hit ? `${r.hit.after} 秒後抓到 ${r.hit.key}：${r.hit.text}` : `沒抓到${r.err ? `（${r.err}）` : ''}`}${r.early.length ? `　還沒弄壞就先叫了：${r.early}` : ''}`);
    await page.context().close();
  }));
  await browser.close(); console.log(`自我測試 ${want.length - missed}/${want.length} 種壞法抓得到，${((Date.now() - t0) / 1000).toFixed(0)} 秒`); process.exit(missed ? 1 : 0);
}

// 開始鈕連點：在真的標題畫面用滑鼠點兩下，看會不會開出兩班
async function beginDouble(seed) {
  const page = await (await browser.newContext({ viewport: { width: 1000, height: 640 } })).newPage(); page.jsErrors = []; page.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) page.jsErrors.push(e.message); });
  await page.addInitScript(BEFORE, seed); await page.goto(`${base}?quality=low`, { waitUntil: 'load' });
  const run = async (clicks) => {
    await page.reload({ waitUntil: 'load' }); await page.evaluate(() => { document.getElementById('skipIntro').checked = true; window.__made = 0; const g = window.__game, add = g.scene.add.bind(g.scene); g.scene.add = (o) => { if (o?.isSprite) window.__made++; return add(o); }; });
    const b = await page.locator('#begin').boundingBox(); for (let i = 0; i < clicks; i++) { await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(120); }
    await page.waitForFunction(() => window.__game.state() === 'play', null, { polling: 100, timeout: 60000 }); await page.waitForTimeout(2500);
    return page.evaluate(() => { const A = window.__audio; A.tick(); return { loops: [...A.live].filter((n) => n.loop).length, made: window.__made }; });
  };
  const one = await run(1), two = await run(2), bad = [];
  if (two.loops > one.loops || two.made > one.made) bad.push({ level: 2, key: 'begin:double', n: 1, t: 0, last: 0, at: '標題畫面', text: `開始鈕點兩下會開出兩班：循環音 ${one.loops} → ${two.loops} 條，每班會放一次的提示圈 ${one.made} → ${two.made} 個`, recent: [], scene: { one, two } });
  return [page, { name: 'begin-double', did: { 開始鈕點兩下: 1 }, bad, stop: null, game: 0, sec: 0, at: '標題畫面', ending: null }];
}

let names = [...scripts.map(([k]) => k), 'begin-double'];
if (opt.only) { const w = opt.only.split(','); names = names.filter((n) => w.includes(n) || w.some((x) => !names.includes(x) && n.startsWith(x))); if (!names.length) { console.error(`沒有這個劇本：${opt.only}（--list 看全部）`); process.exit(2); } }
if (opt.part) { const [i, n] = opt.part.split('/').map(Number); names = names.filter((_, k) => k % n === i - 1); }
const seeds = opt.seeds ? opt.seeds.split(',').map(Number) : [+(opt.seed ?? 1)], results = [];
await pool(seeds.flatMap((seed) => names.map((name) => async () => {
  let r, page;
  try {
    if (name === 'begin-double') [page, r] = await beginDouble(seed); else page = await open(seed);
    r ??= await limit(page.evaluate(([n, c]) => window.__play(n, c), [name, CAP]), CAP + 30000);
  } catch (e) {
    r = { name, did: {}, bad: [{ level: 3, key: e.message === 'HANG' ? 'hang' : 'crash', n: 1, t: 0, at: '', text: e.message === 'HANG' ? '網頁整個沒有回應（可能是無窮迴圈）' : `網頁或測試中斷：${e.message.split('\n')[0]}`, recent: [], scene: {} }], stop: e.message, game: 0, sec: CAP / 1000 };
  }
  for (const m of new Set(page?.jsErrors ?? [])) r.bad.push({ level: 3, key: `js:${m.slice(0, 100)}`, n: page.jsErrors.filter((x) => x === m).length, t: 0, at: '', text: `沒接住的 JS 錯誤：${m}`, recent: [], scene: {} });
  if (opt.shot) { mkdirSync(opt.shot, { recursive: true }); for (const b of r.bad) if (b.img) { b.file = `${opt.shot}/${name}-${seed}-${b.key.replace(/[^\w]+/g, '_').slice(0, 40)}.jpg`; writeFileSync(b.file, Buffer.from(b.img.split(',')[1], 'base64')); } }
  for (const b of r.bad) delete b.img;
  if (opt.voices && page) r.said = await page.evaluate(() => window.__said).catch(() => null);
  r.seed = seed; results.push(r); await page?.context().close().catch(() => {});
  const idle = Object.entries(r.did).filter(([, n]) => !n).map(([k]) => k);
  for (const k of idle) r.bad.push({ level: 2, key: `test:idle:${k}`, n: 1, t: r.game, at: '', text: `這一局要測的「${k}」一次都沒做到，等於沒測到（通常是測試跟不上遊戲改過的規則）`, recent: r.tail ?? [], scene: {} });
  console.log(`${r.bad.length ? '✗' : r.stop ? '？' : '✓'} ${name} 種子 ${seed}　遊戲 ${r.game} 秒／真實 ${r.sec} 秒，${r.ending ? `結局 ${r.ending}` : `停在 ${r.at ?? '?'}`}　做了：${Object.entries(r.did).filter(([, n]) => n).map(([k, n]) => (n > 1 ? `${k}×${n}` : k)).join('、') || '無'}${idle.length ? `　沒做到：${idle.join('、')}` : ''}${r.stop ? `　（沒跑完：${r.stop}）` : ''}`);
  for (const b of r.bad.sort((x, y) => y.level - x.level)) { console.log(`    [${LEVEL[b.level]}] ${b.key}　第 ${b.t} 秒 ${b.at}${b.n > 1 ? `（到第 ${b.last} 秒共 ${b.n} 次）` : ''}　${b.text}`); if (opt.only) console.log(`        當時 ${JSON.stringify(b.scene)}\n        前幾步 ${b.recent?.join(' → ')}`); }
  if (r.stocks && opt.only) for (const s of r.stocks) console.log(`    家當 ${JSON.stringify(s)}`);
})));
await browser.close();
if (opt.json) writeFileSync(opt.json, JSON.stringify(results, null, 1));
const all = new Map(); for (const r of results) for (const b of r.bad) { const o = all.get(b.key) ?? { ...b, runs: [] }; o.runs.push(`${r.name}#${r.seed}`); all.set(b.key, o); }
console.log(`\n${results.length} 局，${results.filter((r) => !r.bad.length && !r.stop).length} 局沒問題，${results.filter((r) => r.stop).length} 局沒跑完，共 ${all.size} 種問題，${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
for (const o of [...all.values()].sort((a, b) => b.level - a.level || b.runs.length - a.runs.length)) console.log(`[${LEVEL[o.level]}] ${o.key}　${o.runs.length} 局：${o.runs.slice(0, 6).join(' ')}　重現 node tools/chaos-test.mjs --only=${o.runs[0].split('#')[0]} --seed=${o.runs[0].split('#')[1]}`);
let miss = 0;
if (opt.voices) {
  const said = {}, no = {}; for (const r of results) { for (const k in r.said?.all ?? {}) said[k] = (said[k] ?? 0) + r.said.all[k]; for (const k in r.said?.miss ?? {}) no[k] = (no[k] ?? 0) + r.said.miss[k]; }
  miss = Object.keys(no).length; const lost = results.filter((r) => !r.said).length;
  console.log(`\n講到 ${Object.keys(said).length} 種句子（${Object.values(said).reduce((a, b) => a + b, 0)} 次），沒有錄音 ${miss} 種${lost ? `，${lost} 局沒記到` : ''}`);
  for (const [k, n] of Object.entries(no).sort((a, b) => b[1] - a[1])) console.log(`  沒錄音 ${n}× ${k}`);
}
process.exit(all.size || miss ? 1 : 0);
