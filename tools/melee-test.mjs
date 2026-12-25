// 近身武器準不準：對著客人胸口捅兩下、抽到他倒下，各做很多次，數揮空幾次、打到別人幾次。
// 三種站法：只有他一個、旁邊擠一位受保護的人（阿嬤）、旁邊擠一位一般客人。再反過來瞄準阿嬤，看會不會打到旁邊的人。
// node tools/melee-test.mjs [網址]    N=30（每種站法幾位）
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/', N = +(process.env.N ?? 30);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fail = 0; const errors = [];
const one = async (side) => {
  const page = await (await browser.newContext({ viewport: { width: 320, height: 180 } })).newPage();
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
  const fresh = async () => { await page.goto(base + '?shot=play&quality=low&absurd=none', { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.weapons && window.__game.shift.react.mayhem.world?.ready, null, { timeout: 120000 }); };
  const sum = { knife1: [0, 0, 0, 0, 0], knife2: [0, 0, 0, 0, 0], whip: [0, 0, 0, 0, 0], elder: [0, 0, 0, 0, 0] }, odd = []; let n = 0;
  for (let i = 0; i < N * 6 && n < N; i++) {
    if (i % 8 === 0) await fresh(); // 倒了太多人警察會來把你帶走，每 8 位換一班
    const r = await page.evaluate(({ side, i }) => {
      const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor, W = s.react.mayhem.weapons, A = W.after, m = s.react.mayhem;
      s.minutes = Math.min(s.minutes, 14 * 60 + 20); A.cops.state = 'idle'; if (s.police.job) return null;
      const old = s.svc?.customer; if (old) { s.react.k.endService({}); old.pos.set(0, 0, -11.8); }
      s.debugArch('uncle', { who: '開計程車的大哥' }); g.advance(7); P.pos.set(0, 0, 1.05);
      const c = s.svc?.customer; if (!c || c.event.who !== '開計程車的大哥') return null;
      for (let k = 0; k < 20 && m.bodies.busy(c.person); k++) g.advance(0.5);
      if (c.state !== 'at_window' || m.bodies.busy(c.person)) return null;
      const guard = (x) => A.protects({ kind: 'customer', customer: x, person: x.person });
      let by = null;
      if (side !== 'alone') {
        const [arch, who] = side === 'elder' ? ['grandma', '阿嬤'] : ['uncle', '大叔'];
        s.crowd.list.filter((x) => x.extraBy).forEach((x) => s.crowd.remove(x)); by = s.crowd.visitor(arch, { who }); by.extraBy = true;
        by.event = { ...by.event, protected: side === 'elder', arch: side === 'elder' ? 'grandma' : 'uncle', who: side === 'elder' ? '阿嬤' : '大叔' }; s.react.traits.delete(by.person); by.person._look && Object.assign(by.person._look, { feature: null, kind: side === 'elder' ? 'grandma' : 'uncle' });
        if (guard(by) !== (side === 'elder')) return null;
      }
      const sgn = i % 2 ? 1 : -1;
      const place = () => { if (by && !m.bodies.busy(by.person)) { by.path = []; by.pos.set(c.pos.x + sgn * 0.55, 0, c.pos.z - 0.15); } };
      const look = (q) => { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.max(0.05, Math.hypot(dx, dz))); };
      const chest = (x) => { const h = x.person.getHeadPosition(new V()), top = h.y; h.y -= 0.42; if (x.state === 'at_window') h.y = Math.max(h.y, Math.min(top - 0.2, 1.25)); return h; };
      // 這一下本來就不該算到他：3＝準星上第一個碰到的是旁邊那位（他被抽到歪過去，兩個人疊在一起），4＝他已經退到搆不到的地方。照畫面上的模型自己打一條線，不問武器
      const block = (w, x) => {
        const cam = s.camera.getWorldPosition(new V()), d = P.aim(new V()).normalize(), o = x === c ? by : c, h = chest(x);
        if (Math.hypot(h.x - cam.x, h.z - cam.z) > { knife: 2.8, whip: 3.6 }[w] + 1) return 4;
        if (!o || !W.ray) return 0;
        const rc = new W.ray.constructor(cam, d, 0.02, 6); rc.camera = s.camera; const first = (q) => { q.person.group.updateWorldMatrix(true, true); return rc.intersectObject(q.person.group, true).find((k) => !k.object.isSprite && k.object.material?.opacity !== 0 && (() => { for (let n = k.object; n; n = n.parent) if (!n.visible) return false; return true; })())?.distance ?? Infinity; };
        return first(o) < first(x) ? 3 : 0;
      };
      const hit = (w, x) => { W.debug('equip', w); place(); look(chest(x)); g.advance(0.05); place(); look(chest(x)); W.debug('ready'); W.last = null; const no = block(w, x); P.onAction('throw'); const r = W.last?.person === x.person ? 0 : W.last?.person ? 2 : 1; return r && no ? no : r; };
      const out = { whip: [], knife1: [], knife2: [], elder: [] };
      for (let k = 0; k < 10 && !m.bodies.isDown(c.person); k++) { out.whip.push(hit('whip', c)); g.advance(0.3); }
      for (let k = 0; k < 20 && m.bodies.busy(c.person); k++) g.advance(0.5);
      if (side === 'elder') { out.elder.push(hit('knife', by)); g.advance(0.8); }
      if (c.dead || !s.crowd.list.includes(c)) return out;
      out.knife1.push(hit('knife', c)); g.advance(0.2); if (!c.dead) out.knife2.push(hit('knife', c)); g.advance(0.4);
      return out;
    }, { side, i });
    if (!r) continue;
    n++; for (const k in r) for (const x of r[k]) sum[k][x]++;
  }
  await page.close();
  const L = { alone: '只有他一個', elder: '旁邊是阿嬤', plain: '旁邊是一般客人' }[side], T = { knife1: '拆信刀第一下', knife2: '拆信刀第二下', whip: '小皮鞭', elder: '改瞄阿嬤（拆信刀）' };
  for (const k in sum) { const [ok, miss, wrong, hid, far] = sum[k], all = ok + miss + wrong; if (!all) continue; const good = miss <= all * 0.02 && wrong <= all * 0.02 && hid + far <= (all + hid + far) * 0.1; if (!good) fail++; console.log(`${good ? '✓' : '✗'} ${L}・${T[k]}：${all} 下，揮空 ${miss}、打到別人 ${wrong}${hid + far ? `（另外不算：被旁邊的人擋在準星上 ${hid}、退到搆不到 ${far}）` : ''}`); }
  if (n < N) { console.log(`✗ ${L}：只湊到 ${n} 位`); fail++; }
};
await Promise.all(['alone', 'elder', 'plain'].map(one));
await browser.close();
if (errors.length) { fail++; console.log('✗ JS 錯誤：' + [...new Set(errors)].join('｜')); }
process.exit(fail ? 1 : 0);
