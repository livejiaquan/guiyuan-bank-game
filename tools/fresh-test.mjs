// 換班清不清得乾淨：第一班開場 對 第三班開場，場景裡的東西、手上、按鈕、鏡頭、行員身上都要一樣。
// 兩頁一起跑：一頁前兩班鬧得很兇（開槍、砸螢幕、打人、被捕三次），一頁乖乖上班；都走後門下班、按「再上一班」。
// 鬧過才不一樣＝沒清乾淨；乖乖上班也不一樣的另外列（人潮、車流、今天的公告本來就每班不同，寫在 ALLOW）。
//   node tools/fresh-test.mjs [網址]  --device=pc,phone  --seed=5  --shot=資料夾  --json=檔案  --all 連本來就會不同的也列
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { args, launch, openGame } from './play-kit.mjs';

const { opt, base } = args(), DEVICES = String(opt.device ?? 'pc').split(','), SEED = +(opt.seed ?? 5), t0 = Date.now();
const OUT = typeof opt.shot === 'string' ? opt.shot : mkdtempSync(join(tmpdir(), 'fresh-test-')); mkdirSync(OUT, { recursive: true });
// 本來就會每班不同的（考績、日期、客人、叫號、講話）；其他的不一樣都要說得出理由
const ALLOW = /^(按鈕|畫面):(#clock|#bubbles|#subtitle|#feed|#subWho|#subText|#toast|#queue|#stats|#ticket|#talk|\.bub)|^班:(第幾班|種子)/;

const SNAP = () => {
  const { g, V } = K; window.SNAP = () => {
    const s = K.s, P = K.P, W = K.W, out = {}, r = (x) => +(+x).toFixed(2), cam = g.camera, put = (k, v) => { out[k] = typeof v === 'string' ? v : JSON.stringify(v); };
    g.scene.updateMatrixWorld(); cam.updateMatrixWorld();
    const people = new Set([...s.crowd.list.map((c) => c.person), s.coworker, s.boss, s.guard, ...s.police.officers, ...(K.ch?.units ?? []).map((u) => u.p)].filter(Boolean).map((p) => p.group));
    const named = (o) => { const l = []; for (let n = o; n && n !== g.scene; n = n.parent) l.unshift(n.name || n.userData.interact?.id || `${n.type}${n.geometry ? `.${n.geometry.type.replace('Geometry', '')}` : ''}`); return l.slice(-3).join('/'); };
    const mat = (m) => { m = Array.isArray(m) ? m[0] : m; return m ? `${m.color?.getHexString?.() ?? ''} 亮${m.emissive?.getHexString?.() ?? ''} 透${r(m.opacity)}` : ''; }, q = new V();
    const walk = (o, where) => {
      if (people.has(o) || (where === '場景' && o === cam)) return;
      if (o.isMesh || o.isSprite || o.isLight) {
        const shown = K.shown(o); o.getWorldPosition(q); const local = where === '鏡頭上' ? [r(o.position.x), r(o.position.y), r(o.position.z)] : [r(q.x), r(q.y), r(q.z)];
        put(`${where}:${named(o)}#${o.uuid.slice(0, 8)}`, shown ? `看得到 ${o.isLight ? r(o.intensity) : mat(o.material)} ${local}` : '藏著'); // 藏著的不比顏色
      }
      for (const c of o.children) walk(c, where);
    };
    walk(g.scene, '場景'); for (const c of cam.children) walk(c, '鏡頭上');
    // 按鈕和畫面上的字
    // 開班時誰在講話每班不同（下面的 SUB 另外看）：有字幕的時候按鍵說明那一列會讓開，先當作沒字幕再比
    const sb = document.getElementById('subtitle'), talking = sb && !sb.classList.contains('hidden'); if (talking) sb.classList.add('hidden');
    const seen = {};
    for (const e of document.querySelectorAll('#app [id], #app button, body > [id]')) { const b = e.getBoundingClientRect(), c = getComputedStyle(e), id = e.id ? `#${e.id}` : `.${[...e.classList].join('.') || e.tagName}`, k = `${e.tagName === 'BUTTON' ? '按鈕' : '畫面'}:${id}`; seen[k] = (seen[k] ?? 0) + 1; const vis = b.width > 0 && b.height > 0 && c.visibility !== 'hidden' && +c.opacity > 0.05; put(seen[k] > 1 ? `${k}(${seen[k]})` : k, `${vis ? '看得到' : '沒有'}${vis && (e.tagName === 'BUTTON' || e.id === 'held' || e.id === 'keys' || e.id === 'hint') ? ` ${e.textContent.replace(/\s+/g, ' ').trim()}` : ''}`); }
    if (talking) sb.classList.remove('hidden');
    put('畫面:body 的樣式', [...document.body.classList].sort().join(' '));
    // 手、鏡頭、武器、警察
    put('鏡頭:位置', [r(P.pos.x), r(P.pos.z)]); put('鏡頭:方向', [r(P.yaw), r(P.pitch), r(cam.rotation.z)]); put('鏡頭:視角', [r(cam.fov), cam.userData.fovOverride ?? null]);
    put('玩家:狀態', { 能動: P.enabled, 速度: P.pace ?? 1, 帶路: P.guideT, 腿軟: P.stunT ?? 0, 中槍: !!P.shotDown, 換手: !!P.offhand, 時間: s.timeScale });
    put('手:東西', { 手上: s.held?.kind ?? null, 武器: W.cur, 腰間: s.hand?.slung ?? null, 抽屜: !!W.drawerOpen, 開過抽屜: !!W.unlocked, 保管: r(W.lockT ?? 0), 彈數: W.ammo });
    for (const [n, h] of [['左手', P.handL], ['右手', P.handR]]) { let k = 0; h.traverse((o) => { if (o.isMesh && K.shown(o)) k++; }); put(`手:${n}`, { 看得到幾個零件: k, 位置: [r(h.position.x), r(h.position.y), r(h.position.z)].map((x) => +x.toFixed(1)) }); }
    put('警察:', { 在場: s.police.officers.length, 報案: s.police.calls?.length ?? 0, 追捕: !!K.ch?.on, 上銬: !!K.ch?.act, 躲著: !!K.ch?.hidden, 銬著: !!K.ch?.cuff?.[0]?.parent });
    put('地上:', { 倒地: W.after.corpses?.length ?? 0, 飛的東西: K.M.projectiles.list.length, 彈孔: (W.fx?.holes ?? W.holes ?? []).length });
    for (const [n, p] of [['珮珮姐', s.coworker], ['襄理', s.boss], ['警衛', s.guard]]) { let k = 0; p.group.traverse((o) => { if (o.isMesh) k++; }); put(`行員:${n}`, { 位置: [r(p.group.position.x), r(p.group.position.y), r(p.group.position.z)].map((x) => +x.toFixed(1)), 看得到: p.group.visible, 零件: k, 坐: r(p.sitHeight ?? 0) }); }
    return out;
  };
};
// 鬧：開槍砸螢幕和玻璃、打人、被捕保釋
const ROW = async (n) => {
  const { W, P, V, s } = K, log = { 開槍: 0, 被捕: 0 };
  for (const [gun, list] of [['shotgun', [[-0.9, 1.35, 0.1], [1.2, 1.4, 0.15], [0, 1.5, -13.9], [-6.5, 1.5, -6]]], ['pistol', [[0.5, 1.2, 0], [3.4, 1.3, 0.2], [-3, 1.4, 0], [0, 2.4, -1]]]]) for (const q of list) { P.pos.set(0, 0, 1.05); K.W.debug('equip', gun); K.W.debug('ready'); K.look(new V(...q)); await K.run(0.1); K.look(new V(...q)); const k = K.W.shots; P.onAction('throw'); await K.run(0.4); log.開槍 += K.W.shots > k; }
  for (let i = 0; i < 2; i++) { const c = K.s.crowd.list.find((x) => x.state === 'waiting' && !x.dead && K.s.react.rage.can(x)); if (!c) break; K.W.debug('ready'); for (let k = 0; k < 4 && !c.dead; k++) { K.look(K.head(c.person)); await K.run(0.35); P.onAction('throw'); await K.run(0.35); } }
  P.onAction('quick:drawer'); await K.run(1);
  for (let i = 0; i < n; i++) { if (!K.ch.on && !K.s.bail) { P.pos.set(i ? -3 : 0, 0, i ? 2.2 : 1.05); await K.until(() => K.ch.clock >= K.ch.grace, 90); /* 保釋回來有一段時間警察不追你 */ const ok = K.s.police.pursue(2, '測試'); if (!ok) (log.沒追 ??= []).push(`第 ${i + 1} 次叫不動：${K.s.phase}`); } await K.until(() => K.ch.act || K.s.bail, 90); if (K.ch.act || K.s.bail) log.被捕++; else (log.沒抓到 ??= []).push(`第 ${i + 1} 次 90 秒：${K.s.phase}、追捕 ${!!K.ch.on}、躲著 ${!!K.ch.hidden}`); await K.until(() => !K.s.bail && !K.ch.act && !K.ch.on, 120); await K.run(3); }
  if (K.W.debug) { K.W.debug('equip', 'shotgun'); await K.run(0.5); } void s; return log;
};

const browser = await launch(), results = [];
// 開班時誰在講話每班不同，不比；但上一班最後那句還掛著就是沒清乾淨
const SUB = () => { const b = document.getElementById('subtitle'), t = document.getElementById('subText').textContent.trim(); return b && !b.classList.contains('hidden') ? t : ''; };
const play = async (device, wild) => {
  const G = await openGame(browser, { base, seed: SEED, touch: device === 'phone', query: 'absurd=none' }); await G.page.evaluate(SNAP);
  const first = await G.page.evaluate(() => { return SNAP(); }), log = [], was = []; if (wild) await G.shot(join(OUT, `${device}-第1班.png`));
  for (const n of [2, 1]) { if (wild) log.push(await G.page.evaluate(`(${ROW.toString()})(${n})`)); else await G.run(6); was.push(await G.page.evaluate(SUB)); await G.nextShift(); }
  const third = await G.page.evaluate(async () => { await K.wait(600); return SNAP(); }); // 提示字淡出走的是真的時間，等它淡完
  if (wild) await G.shot(join(OUT, `${device}-第3班.png`));
  const sub = await G.page.evaluate(SUB);
  // 每班重建的東西 uuid 會變：同一個名字、同樣的樣子和位置就算同一個，兩邊抵銷掉；藏著的多一個少一個也不算（看不到）
  const diff = {}, bare = (k) => k.replace(/#[0-9a-f]{8}$/, ''), gone = [], more = new Map();
  for (const k of Object.keys(third)) if (!(k in first) && third[k] !== '藏著' && third[k] !== '沒有') { const w = `${bare(k)}|${third[k]}`; more.set(w, [...(more.get(w) ?? []), k]); }
  for (const k of Object.keys(first)) { if (first[k] === third[k]) continue; if (k in third) { diff[k] = [first[k], third[k]]; continue; } if (first[k] !== '藏著') gone.push(k); }
  for (const k of gone) { const l = more.get(`${bare(k)}|${first[k]}`); if (l?.length) l.pop(); else diff[k] = [first[k], '沒有']; }
  for (const k of [...more.values()].flat()) diff[k] = ['沒有', third[k]];
  if (sub && was.includes(sub)) diff['字幕:上一班的'] = ['沒有', `還掛著「${sub.slice(0, 20)}」`];
  const err = [...G.page.jsErrors, ...(await G.page.evaluate(() => K.errors))]; await G.ctx.close(); return { diff, log, err, n: Object.keys(first).length };
};
let bad = 0;
for (const device of DEVICES) {
  const [wild, calm] = await Promise.all([play(device, true), play(device, false)]);
  const strip = (k) => k.replace(/#[0-9a-f]{8}$/, ''), calmKeys = new Set(Object.keys(calm.diff).map(strip)), same = {}, only = {};
  for (const [k, v] of Object.entries(wild.diff)) { if (ALLOW.test(k)) continue; const to = calmKeys.has(strip(k)) ? same : only, g = `${strip(k)}　${v[0]} → ${v[1]}`; to[g] = (to[g] ?? 0) + 1; }
  console.log(`\n${device}：比了 ${wild.n} 樣，鬧的那頁 ${JSON.stringify(wild.log)}`);
  const show = (t, o, m) => { const l = Object.entries(o); console.log(`${l.length ? '✗' : '✓'} ${t}：${l.length} 種`); for (const [k, n] of l.slice(0, m)) console.log(`   · ${k.slice(0, 230)}${n > 1 ? `　×${n}` : ''}`); if (l.length > m) console.log(`   · 還有 ${l.length - m} 種（--json）`); return l.length; };
  bad += show('鬧過才不一樣（上一班沒清乾淨）', only, 24); show('乖乖上班也不一樣', same, opt.all ? 80 : 10);
  if (wild.err.length || calm.err.length) { bad++; console.log('✗ JS 錯誤', [...new Set([...wild.err, ...calm.err])].slice(0, 3).join(' | ').slice(0, 400)); }
  if (wild.log.some((l) => l.被捕 < 1) || wild.log.reduce((n, l) => n + l.被捕, 0) < 2) { bad++; console.log('✗ 沒有鬧到被捕兩次，這一輪不算數'); }
  results.push({ device, wild, calm, only, same });
}
await browser.close(); if (opt.json) writeFileSync(opt.json, JSON.stringify(results, null, 1));
console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} 秒，截圖在 ${OUT}`); process.exit(bad ? 1 : 0);
