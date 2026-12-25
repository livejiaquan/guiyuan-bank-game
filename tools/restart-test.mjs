// 「再上一班」檢查：真的按結局畫面那顆按鈕，連開四班。每一班都弄得一團亂再下班，
// 看下一班：四把武器在畫面上都看得到、寫的跟手上一樣、開得了火；手、準星、抽屜、道具都在；上一班的東西沒有留下來、也沒有越積越多。
// node tools/restart-test.mjs [baseUrl=http://localhost:5173/] [截圖資料夾]
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5173/', outDir = process.argv[3];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const fails = [], errors = [];
const check = (name, ok, detail = '') => { console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? '　' + detail : ''}`); if (!ok) fails.push(name); };
const only = process.env.ONLY?.split(','), t0 = Date.now();
const open = async (w = 640, h = 360) => {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  await page.addInitScript(() => { window.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 200); }); // 畫面一秒只畫 5 次：時間都是測試自己推的，不用搶顯示卡
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  await page.goto(base + '?shot=play&quality=low&absurd=&greet=off', { waitUntil: 'networkidle' });
  return page;
};
const ready = (page) => page.waitForFunction(() => { const s = window.__game?.shift; return s?.phase === 'shift' && s.react.mayhem?.weapons && s.react.mayhem.world?.ready && s.react.rage && s.police.chase && s.absurd; }, null, { timeout: 60000, polling: 250 });

// 這一班看得到什麼
const look = (page) => page.evaluate(() => {
  const g = window.__game, s = g.shift, P = g.player, W = s.react.mayhem.weapons, V = P.pos.constructor, out = { guns: {} };
  const inScene = (o) => { for (let q = o; q; q = q.parent) { if (!q.visible) return false; if (q === g.scene) return true; } return false; };
  // 真的在畫面裡：掛在場景上、看得到、投影到螢幕範圍內
  const onScreen = (o) => { if (!inScene(o)) return false; g.scene.updateMatrixWorld(true); let hit = false; o.traverse((m) => { if (hit || !m.isMesh || !inScene(m)) return; m.geometry.computeBoundingSphere(); const p = m.geometry.boundingSphere.center.clone().applyMatrix4(m.matrixWorld).project(g.camera); if (Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1) hit = true; }); return hit; };
  out.start = { held: document.getElementById('held').textContent, item: s.held?.kind ?? null, hand: P.holdSlot.children.length, slot: P.holdSlot.visible, cur: W.cur, handR: inScene(P.handR), handL: inScene(P.handL), cuffs: P.handL.children.length + P.handR.children.length + P.hands.children.length, screen: s.branch.anchors.monitor.mesh.children.length, fov: g.camera.userData.fovOverride ?? null, holes: W.holes.length, body: document.body.className };
  P.pos.set(0, 0, 1.05); P.yaw = 0; P.pitch = -0.1; g.advance(0.3);
  for (const k of ['whip', 'knife', 'pistol', 'shotgun']) {
    W.debug('equip', k); g.advance(0.3);
    const cross = document.getElementById('wpCross'), n = W.shots;
    P.pitch = 0.5; W.debug('ready'); P.onAction('throw'); const fired = W.shots > n; g.advance(0.4); P.pitch = -0.1; g.advance(0.1);
    out.guns[k] = { seen: onScreen(W.models[k]), text: document.getElementById('held').textContent, fired, cross: !!cross && !cross.classList.contains('hidden') };
  }
  W.debug('equip', 'pistol'); W.debug('ready'); g.advance(0.3);
  out.drawer = inScene(W.drawer);
  // 會不會越積越多
  let meshes = 0; g.scene.traverse((o) => { if (o.isMesh || o.isSprite) meshes++; });
  out.count = { root: g.scene.children.length, cam: g.camera.children.length, interact: s.branch.interact.length, dup: s.branch.interact.length - new Set(s.branch.interact).size, orphan: s.branch.interact.filter((o) => { let q = o; while (q.parent) q = q.parent; return q !== g.scene; }).length };
  return out;
});
// 弄亂再下班：手上拿著東西、警察拔槍追你、奧客闖進來砸螢幕或搶東西
const MESS = {
  手上拿著印章: () => { const g = window.__game, s = g.shift; s.react.mayhem.weapons.debug('equip', null); s.hover = { id: 'stamp', obj: s.branch.interact.find((o) => o.userData.interact?.id === 'stamp') }; g.player.onAction('use'); return s.held?.kind === 'stamp'; },
  員警拔槍追你: () => { const g = window.__game, s = g.shift, W = s.react.mayhem.weapons; W.debug('equip', 'shotgun'); s.police.chase.start(3, '測試'); const guns = () => s.police.chase.units.some((u) => u.gun); for (let i = 0; i < 60 && !guns(); i++) { g.player.pos.set(0, 0, 1.05); g.advance(0.25); } const ok = guns(); return ok; },
  // 前面試武器時手槍還拿在手上：被槍指著的客人不會鬧（notice.js），要先收起來。砸不砸螢幕看運氣，這位沒砸就換下一位
  奧客砸了螢幕: () => { const g = window.__game, s = g.shift, R = s.react.rage; s.react.mayhem.weapons.debug('equip', null); for (let n = 0; n < 5 && !R.crack; n++) { R.only = 'bomb'; s.debugArch('uncle', { who: '開計程車的大哥' }); g.advance(4); const c = s.svc?.customer; if (!c) continue; R.war(c, '計程車大哥'); for (let i = 0; i < 100 && !R.crack && c.rage?.mode !== 'exit'; i++) { g.player.pos.set(0, 0, 1.05); g.advance(0.25); } if (!R.crack) { R.clear(); s.crowd.remove(c); } } return !!R.crack; },
  奧客搶走東西: () => { const g = window.__game, s = g.shift, R = s.react.rage; s.react.mayhem.weapons.debug('equip', null); R.only = 'sly'; s.debugArch('uncle', { who: '開計程車的大哥' }); g.advance(4); const c = s.svc?.customer; if (!c) return false; R.add(c, 3); if (c.rage) { c.rage.cap = 'in'; c.rage.type = 'sly'; } const loot = () => R.list.some((r) => r.loot); for (let i = 0; i < 160 && !loot(); i++) { g.player.pos.set(0, 0, 1.05); g.advance(0.25); } const m = R.list.find((r) => r.loot)?.loot.mesh; if (m) m.name = 'test-loot'; return !!m; },
};
const again = async (page) => { await page.evaluate(() => { const g = window.__game; g.shift.endNow('normal'); g.advance(0.2); }); await page.waitForSelector('#again', { state: 'visible', timeout: 20000 }); await page.click('#again'); await ready(page); };

function judge(title, r, first) {
  console.log(`\n[${title}]`);
  const g = Object.entries(r.guns);
  check('四把武器在畫面上都看得到', g.every(([, x]) => x.seen), g.map(([k, x]) => `${k}:${x.seen ? '有' : '沒有'}`).join(' '));
  check('四把都用得出去、準星有出來', g.every(([, x]) => x.fired && x.cross), g.map(([, x]) => x.text).join('、'));
  check('開班時兩手空著：看到的、寫的都是空手', r.start.item === null && r.start.hand === 0 && r.start.slot && r.start.held === '號碼牌' && r.start.cur === null, `寫「${r.start.held}」、手上模型 ${r.start.hand} 個`);
  check('手、抽屜都在；手銬、追捕畫面、鏡頭拉近、壞掉的螢幕都收了', r.start.handR && r.start.handL && r.drawer && r.start.fov === null && !/cuffed|chased|hiding|raging|in-scene/.test(r.start.body) && r.start.cuffs <= first.start.cuffs && r.start.screen === first.start.screen, `手上零件 ${r.start.cuffs}、螢幕上貼的 ${r.start.screen}`);
  check('彈孔清掉、可以點的東西沒有重複也沒有指到不在場景裡的', r.start.holes === 0 && r.count.dup === 0 && r.count.orphan === 0 && r.count.interact === first.count.interact, JSON.stringify(r.count));
}

const jobs = { 連開四班: async () => { // 真的按「再上一班」連開四班
  const page = await open(1280, 720), all = [];
  for (let n = 0; n < 4; n++) { await ready(page); all.push(await look(page)); if (outDir) await page.screenshot({ path: `${outDir}/shift-${n + 1}.png` }); if (n < 3) await again(page); }
  await page.context().close();
  return () => { all.forEach((r, i) => judge(`連開四班：第 ${i + 1} 班`, r, all[0])); check('場景裡的東西沒有一班比一班多', all[3].count.root - all[1].count.root <= 3, all.map((r) => r.count.root).join('、')); };
} };
for (const [name, fn] of Object.entries(MESS)) jobs[name] = async () => {
  const page = await open(); await ready(page); const first = await look(page), did = await page.evaluate(fn); await again(page);
  const left = await page.evaluate(() => { let n = 0; window.__game.scene.traverse((o) => { if (o.name === 'test-loot') n++; }); return n; }), r = await look(page);
  await page.context().close();
  return () => { judge(`${name}，然後再上一班`, r, first); check('真的弄出這個狀況了', did); check('上一班的人搶走的東西沒有飄在半空', left === 0); };
};
// 一次開三頁：再多機器會塞住，載入反而逾時
const todo = Object.entries(jobs).filter(([k]) => !only || only.includes(k));
await Promise.all([0, 1, 2].map(async () => { for (let j; (j = todo.shift());) { try { (await j[1]())(); } catch (e) { check(j[0], false, e.message.split('\n')[0]); } console.log(`  （${j[0]} 做完，第 ${((Date.now() - t0) / 1000).toFixed(0)} 秒）`); } }));
check('全程沒有 JS 錯誤', errors.length === 0, errors.slice(0, 4).join(' | '));
await browser.close();
console.log(fails.length ? `\n${fails.length} 項沒過` : '\n全部通過');
process.exit(fails.length ? 1 : 0);
