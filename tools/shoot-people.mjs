// people 線截圖：人物排排站、窗口視角、走路、等候、手上的東西。改前改後用同一支腳本、同角度、同尺寸。
// node tools/shoot-people.mjs <outDir> [baseUrl]   VIEWS=desktop,mobile  ONLY=lineup,window,walk,wait,props
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'shots';
const base = process.argv[3] ?? 'http://localhost:5303/';
const only = process.env.VIEWS?.split(',');
const sets = process.env.ONLY?.split(',');
const want = (s) => !sets || sets.includes(s);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const views = {
  desktop: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const CUSTOMERS = ['grandma', 'auntie', 'uncle', 'office', 'rich', 'accountant', 'rusher', 'student', 'delivery', 'scam_victim'];
const STAFF = ['teller', 'coworker', 'boss', 'guard', 'police', 'delivery_drinks', 'armored'];
const ALL = [...CUSTOMERS.map((a) => ['customer', a]), ...STAFF.map((r) => [r, undefined])];

for (const [name, opt] of Object.entries(views)) {
  if (only && !only.includes(name)) continue;
  const ctx = await browser.newContext(opt);
  const page = await ctx.newPage();
  const logs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) logs.push('pageerror: ' + e.message); });
  page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
  // 亂數固定，前後兩次抽到的客人盡量一樣
  await page.addInitScript(() => { let s = 20261223; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), s | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61); return ((v ^ (v >>> 14)) >>> 0) / 4294967296; }; });
  const snap = (id) => page.screenshot({ path: `${out}/${name}-${id}.png`, timeout: 120000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const adv = (sec) => ev((s2) => window.__game.advance(s2), sec);
  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await wait(2500);
  // 自己擺鏡頭：cam = { p:[x,y,z], l:[x,y,z], fov }，設成 null 就回到玩家視角
  await ev(() => {
    const g = window.__game, P = g.player, orig = P.update.bind(P);
    P.update = (dt, t) => { orig(dt, t); const c = window.__cam; g.camera.userData.fovOverride = c?.fov; if (c) { g.camera.position.set(...c.p); g.camera.lookAt(...c.l); g.camera.fov = c.fov ?? g.camera.fov; g.camera.updateProjectionMatrix(); } };
    window.__extra = [];
    window.__hud = (on) => { for (const el of document.querySelectorAll('#app > *:not(#world)')) el.style.visibility = on ? '' : 'hidden'; if (P.hands) P.hands.visible = on; };
    window.__crowd = (on) => { const s = g.shift; for (const c of s.crowd.list) c.person.group.visible = on; for (const p of [s.coworker, s.boss, s.guard]) p.group.visible = on; };
    window.__clear = () => { for (const p of window.__extra) { p.group.removeFromParent(); p.dispose(); } window.__extra = []; };
  });
  const cam = (p, l, fov) => ev((c) => { window.__cam = c; }, p ? { p, l, fov } : null);
  await adv(1.2); await wait(300);
  const info = async (tag) => { const r = await ev(() => { const i = window.__game.renderer.info; return [i.render.calls, i.render.triangles, i.memory.geometries, i.memory.textures]; }); console.log(name, tag, 'calls', r[0], 'tris', r[1], 'geo', r[2], 'tex', r[3]); };

  if (want('lobby')) {
    // 開場：從 3 號櫃檯看出去
    await ev(() => { const P = window.__game.player; P.yaw = 0; P.pitch = -0.05; });
    await adv(0.2); await wait(500); await snap('01-lobby'); await info('lobby');
    // 站在大廳裡回頭看等候區
    await ev(() => window.__hud(false));
    await cam([0.4, 1.55, -4.6], [-3.6, 0.9, -6.6]); await adv(0.2); await wait(500); await snap('02-waiting-sofa'); await info('waiting-sofa');
    await cam([0.2, 1.55, -6.6], [0.2, 0.8, -9.6]); await adv(0.2); await wait(500); await snap('03-waiting-bench');
    await cam(null); await ev(() => window.__hud(true));
  }

  if (want('window')) {
    // 窗口：阿北存款（單據、證件、現金）、阿嬤補摺、上班族
    const serve = async (id, arch, cat) => {
      const ok = await ev(([a, c]) => !!window.__game.shift.debugArch(a, { cat: c }), [arch, cat]);
      await ev(() => { const P = window.__game.player; P.pos.set(0, 0, 1.05); P.yaw = 0; P.pitch = -0.12; });
      await adv(1.0); await wait(500); await snap(id);
      if (!ok) console.log(name, id, 'debugArch 沒抽到');
    };
    await serve('10-window-uncle', 'uncle', '存提匯款與票據');
    await info('window');
    await ev(() => { const P = window.__game.player; P.pitch = -0.75; }); await adv(0.3); await wait(400); await snap('11-desk-items');
    await serve('12-window-grandma', 'grandma', '常客溫暖與突發');
    await serve('13-window-office', 'office', '外匯卡險與業績');
    await ev(() => { const s = window.__game.shift; if (s.svc) s.debugArch('student'); });
  }

  if (want('lineup') || want('walk') || want('wait') || want('carry')) {
    await ev(() => { window.__hud(false); window.__crowd(false); });
    const mod = base + 'src/characters/person.js';
    const place = (list, spacing, z, opts = {}) => ev(async ([url, l, sp, z2, o]) => {
      const { createPerson } = await import(/* @vite-ignore */ url);
      window.__clear();
      l.forEach(([role, archetype], i) => {
        const p = createPerson({ seed: 300 + i * 7 + (o.seed ?? 0), role, archetype });
        p.group.position.set((i - (l.length - 1) / 2) * sp, 0, z2);
        p.group.rotation.y = o.ry ?? 0;
        if (o.action) p.setAction(o.action);
        window.__game.scene.add(p.group); window.__extra.push(p);
      });
    }, [mod, list, spacing, z, opts]);
    const tick = (sec) => ev((s) => { for (let k = 0; k < s * 30; k++) { for (const p of window.__extra) { p.__move?.(1 / 30); p.update(1 / 30); } } }, sec);
    const Z = -6.2;
    if (want('lineup')) {
      const per = name === 'mobile' ? 3 : 6, sp = name === 'mobile' ? 0.62 : 0.74, d = name === 'mobile' ? 3.3 : 3.7, fov = name === 'mobile' ? 62 : 40;
      for (let i = 0, n = 1; i < ALL.length; i += per, n++) {
        await place(ALL.slice(i, i + per), sp, Z);
        await tick(1.2); await cam([0, 1.05, Z + d], [0, 0.9, Z], fov); await adv(0.1); await wait(400);
        await snap(`20-lineup-${n}`);
        if (n === 1) await info('lineup');
      }
      // 背面與臉部特寫
      await place(ALL.slice(0, per), sp, Z, { ry: Math.PI });
      await tick(1.2); await adv(0.1); await wait(400); await snap('21-lineup-back');
      await place([['customer', 'uncle'], ['customer', 'grandma']], 0.5, Z);
      await tick(1.2); await cam([0, 1.45, Z + 1.15], [0, 1.38, Z], 40); await adv(0.1); await wait(400); await snap('22-face-closeup');
    }
    if (want('walk')) {
      // 走路：側面看三個人往右走，抓兩個相位
      const walkers = [['customer', 'grandma'], ['customer', 'uncle'], ['customer', 'office']];
      await place(walkers, name === 'mobile' ? 0.75 : 1.3, Z, { ry: Math.PI / 2, action: 'walk' });
      await ev(() => { window.__extra.forEach((p, i) => { const v = [0.7, 1.0, 1.5][i]; p.__move = (dt) => { p.group.position.x += v * dt; }; }); });
      await cam([0.9, 1.0, Z + (name === 'mobile' ? 3.3 : 3.7)], [0.9, 0.85, Z], name === 'mobile' ? 62 : 40);
      await tick(0.8); await adv(0.05); await wait(300); await snap('30-walk-a');
      await tick(0.3); await adv(0.05); await wait(300); await snap('31-walk-b');
      // 滑步量測：腳踩在地上的那幾格（腳踝離最低點不到 4mm），腳在世界座標裡移動多快
      const slip = await ev(() => window.__extra.map((p) => {
        const feet = p._model.legs.map((l) => l.ankle); const v = new (Object.getPrototypeOf(p.group.position).constructor)();
        const rows = [[], []];
        for (let k = 0; k < 150; k++) {
          p.__move(1 / 30); p.update(1 / 30); p.group.updateMatrixWorld(true);
          feet.forEach((f, i) => { f.getWorldPosition(v); rows[i].push([v.x, v.y]); });
        }
        let worst = 0, sum = 0, n = 0;
        for (const row of rows) {
          const floor = Math.min(...row.map((r) => r[1]));
          for (let k = 1; k < row.length; k++) {
            if (row[k][1] > floor + 0.004 || row[k - 1][1] > floor + 0.004) continue;
            const d = Math.abs(row[k][0] - row[k - 1][0]) * 30; worst = Math.max(worst, d); sum += d; n++;
          }
        }
        return `${(sum / Math.max(1, n)).toFixed(2)}/${worst.toFixed(2)}(${Math.round(n / 3)}%)`;
      }));
      console.log(name, '腳踩地時的滑動速度 m/s，平均/最差(踩地格數比例)（阿嬤 0.7、阿北 1.0、上班族 1.5 m/s；0 最好，等於走路速度代表整隻腳在地上拖）', slip.join('  '));
    }
    if (want('carry')) {
      // 手上拿的東西：存摺夾憑條、公文袋、雨傘、環保袋、零錢袋、手搖飲
      const items = ['docs', 'envelope', 'umbrella', 'bag', 'sack', 'drink'], who = ['office', 'auntie', 'uncle', 'student', 'uncle', 'student'];
      const per = name === 'mobile' ? 3 : 6, sp = name === 'mobile' ? 0.62 : 0.74, d = name === 'mobile' ? 3.3 : 3.7, fov = name === 'mobile' ? 62 : 40;
      for (let i = 0, n = 1; i < items.length; i += per, n++) {
        await place(who.slice(i, i + per).map((a) => ['customer', a]), sp, Z, { ry: 0.5 });
        await ev((l) => window.__extra.forEach((p, k) => p.carry?.(l[k])), items.slice(i, i + per));
        await tick(1.2); await cam([0, 1.05, Z + d], [0, 0.9, Z], fov); await adv(0.1); await tick(0.1); await adv(0.1); await wait(400);
        await snap(`23-carry-${n}`);
        if (n === 1) await info('carry');
      }
    }
    if (want('wait')) {
      // 等候的小動作（坐著的版本；改前沒有這些動作，會站著不動）
      const acts = ['sit_scroll', 'sit_ticket', 'sit_peek', 'sit_rummage', 'sit_check_watch', 'ticket'], who = ['office', 'uncle', 'student', 'grandma', 'uncle', 'auntie'];
      const per = name === 'mobile' ? 3 : 6, sp = name === 'mobile' ? 0.62 : 0.74, d = name === 'mobile' ? 3.3 : 3.7, fov = name === 'mobile' ? 62 : 40;
      for (let i = 0, n = 1; i < acts.length; i += per, n++) {
        await place(who.slice(i, i + per).map((a) => ['customer', a]), sp, Z, { ry: 0.45 });
        await ev((l) => window.__extra.forEach((p, k) => p.setAction(l[k])), acts.slice(i, i + per));
        await tick(2.6); await cam([0, 0.95, Z + d], [0, 0.75, Z], fov); await adv(0.1); await wait(400);
        await snap(`24-wait-${n}`);
      }
    }
    await ev(() => { window.__clear(); window.__crowd(true); });
    await cam(null); await ev(() => window.__hud(true));
  }

  if (want('props')) {
    // 道具一字排開：存摺（合、開）、身分證、健保卡、取款單、存款單、鈔票（紙帶、橡皮筋）、號碼牌、印章、印泥、公文袋、零錢袋、雨傘、環保袋
    await ev(() => { window.__hud(false); window.__crowd(false); });
    const cols = name === 'mobile' ? 3 : 5;
    await ev(async ([url, n]) => {
      const P = await import(/* @vite-ignore */ url);
      const list = [['makePassbook'], ['makePassbook', { open: true }], ['makeIdCard'], ['makeNhiCard'], ['makeForm'], ['makeForm', { kind: 'deposit' }],
        ['makeCash'], ['makeCash', { rubber: true }], ['makeTicket'], ['makeSeal'], ['makeInkPad'], ['makeEnvelope'], ['makeCoinBag'], ['makeUmbrella'], ['makeEcoBag']];
      window.__props = [];
      list.forEach(([fn, arg], i) => {
        if (!P[fn]) return;
        const m = P[fn](arg);
        m.position.set((i % n - (n - 1) / 2) * 0.36, 0.01, -5.2 - Math.floor(i / n) * 0.36);
        if (fn === 'makeUmbrella') { m.rotation.z = Math.PI / 2; m.position.x += 0.1; m.position.z -= 0.3; m.position.y = 0.04; }
        if (fn === 'makeEcoBag') m.position.x += 0.1;
        window.__game.scene.add(m); window.__props.push(m);
      });
    }, [base + 'src/game/props.js', cols]);
    await cam(name === 'mobile' ? [0, 2.3, -5.0] : [0, 1.15, -4.55], name === 'mobile' ? [0, 0, -5.9] : [0, 0, -5.5], name === 'mobile' ? 70 : 45);
    await adv(0.1); await wait(500); await snap('50-props'); await info('props');
    await ev(() => { for (const m of window.__props) window.__game.scene.remove(m); window.__crowd(true); window.__hud(true); });
    await cam(null);
  }

  if (want('queue')) {
    // 叫號後走向窗口：從上方看他經過紅龍
    await ev(() => { window.__hud(false); const s = window.__game.shift; if (s.svc) return; });
    await cam([0, 3.05, -0.4], [0, 0, -3.4], 75);
    await ev(() => { const s = window.__game.shift; window.__q = s.crowd.callNext(); });
    const track = [];
    for (let i = 0; i < 40; i++) {
      await adv(0.4);
      const st = await ev(() => { const c = window.__q; return c ? [c.pos.x, c.pos.z, c.state] : null; });
      if (!st) break; track.push(st);
      if (st[1] > -4.0 && st[1] < -1.6 && !track.shot) { track.shot = true; await wait(300); await snap('40-queue-top'); }
      if (st[2] === 'at_window') break;
    }
    const cross = track.filter((t, i) => i && (track[i - 1][1] + 2.6) * (t[1] + 2.6) < 0).map((t) => t[0].toFixed(2));
    console.log(name, '走到窗口：', track.at(-1)?.[2], '；穿過紅龍那條線（z=-2.6）時的 x：', cross.join(','), '（紅龍在 x -2.2～2.0）');
    await cam([2.6, 1.5, -1.5], [0, 0.9, -2.6]); await adv(0.1); await wait(300); await snap('41-queue-side');
    // 紅龍如果有碰撞框（bank 線會加）：人會不會繞過去而不是穿過帶子。這裡臨時塞一條跟帶子一樣長的框來試
    const belt = await ev(async () => {
      const s = window.__game.shift, c0 = window.__q;
      if (c0) s.crowd.leave(c0);
      const box = { minX: -2.2, maxX: 2.0, minZ: -2.62, maxZ: -2.58 };
      s.crowd.colliders.push(box);
      const c = s.crowd.callNext(); window.__q = c; window.__belt = box;
      return !!c;
    });
    if (belt) {
      await cam([0, 3.05, -0.4], [0, 0, -3.4], 75);
      const t2 = [];
      for (let i = 0; i < 60; i++) {
        await adv(0.4);
        const st = await ev(() => { const c = window.__q; return [c.pos.x, c.pos.z, c.state]; });
        t2.push(st);
        if (st[1] > -3.4 && !t2.shot) { t2.shot = true; await wait(300); await snap('42-queue-belt'); }
        if (st[2] === 'at_window') break;
      }
      const through = t2.filter((t, i) => i && (t2[i - 1][1] + 2.6) * (t[1] + 2.6) < 0).map((t) => t[0].toFixed(2));
      console.log(name, '紅龍有碰撞框時：', t2.at(-1)?.[2], `（${(t2.length * 0.4).toFixed(0)} 秒）；穿過 z=-2.6 時的 x：`, through.join(','), '（帶子在 x -2.2～2.0，要在這範圍外才算繞過去）');
      await ev(() => { const s = window.__game.shift; s.crowd.colliders.splice(s.crowd.colliders.indexOf(window.__belt), 1); });
    }
    await cam(null); await ev(() => window.__hud(true));
  }
  console.log(name, logs.length ? logs.join('\n') : 'no errors');
  await ctx.close();
}
await browser.close();
