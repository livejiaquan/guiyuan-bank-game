// notice-test.mjs、moments-test.mjs 共用：開遊戲頁、自己推時間、把準星對著某個人。
import { chromium } from 'playwright-core';
let ok = 0, bad = 0;
export const check = (name, pass, info = '') => { pass ? ok++ : bad++; console.log(`${pass ? '✓' : '✗'} ${name}${info !== '' ? '　' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
export const done = () => { console.log(`\n${bad ? 'FAIL' : 'PASS'}　${ok} 過、${bad} 沒過`); process.exit(bad ? 1 : 0); };
export async function launch(url, SHOTS = '') {
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  async function open(q = '', view = { width: 200, height: 120 }) {
    const page = await browser.newPage({ viewport: view, ...(view.height > view.width && { hasTouch: true, isMobile: true }) }); page.errs = [];
    page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) page.errs.push(e.stack.slice(0, 400)); });
    page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) page.errs.push(m.text().slice(0, 400)); });
    await page.addInitScript(() => { window.requestAnimationFrame = () => 0; let a = 7; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
    await page.goto(`${url}?shot=play&absurd=none&greet=off${SHOTS ? '' : '&quality=low'}${q}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game?.shift?.react?.mayhem?.world?.ready && window.__game.shift.react.notice && window.__game.shift.react.rage && window.__game.shift.pace, null, { timeout: 90000, polling: 200 });
    await page.evaluate((shots) => {
      const g = window.__game; if (!shots) g.renderer.render = () => {};
      const T = window.T = {
        sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
        async fresh() {
          g.startShift(); for (let i = 0; i < 200 && !(g.shift.react.notice && g.shift.react.rage && g.shift.pace && g.shift.react.mayhem.world?.ready); i++) await T.sleep(20);
          const s = g.shift; s.introT = 0; s.errandCd = 1e9; s.bossTimer = 1e9; s.police.patrols = []; s.peipei.agenda = []; g.player.guide = () => {}; g.player.keys = {};
          T.said ??= []; T.said.length = 0; if (!s.voice.tapped) { s.voice.tapped = true; const play = s.voice.play.bind(s.voice); s.voice.play = (o) => { if (o.name !== '叫號廣播') T.said.push([o.name, o.text ?? s.voice.manifest[o.key]?.text ?? o.group]); return play(o); }; } // 只記真的輪到開口的，叫號不算
          T.N = s.react.notice; T.W = s.react.mayhem.weapons; await T.go(1); return s;
        },
        // 窗口來一位脾氣普通的（mad：會發火的）。隨機挑，挑不到就換一位
        async guest(mad = false) { const s = g.shift; for (let i = 0; i < 40; i++) { const c = s.debugArch(['office', 'uncle', 'auntie', 'student', 'rich'][i % 5]); if (!c) continue; const t = s.react.custTraits(c).temper, soft = T.W.after.protects({ kind: 'customer', customer: c, person: c.person }); if (!soft && s.react.rage.can(c) && (mad ? true : t < 0.6)) { await T.go(0.6); if (mad) s.react.rage.add(c, 1); T.N.clear(); T.N.stats = {}; return c; } } throw new Error('挑不到客人'); },
        async go(sec, each) { let t = 0; while (t < sec) { each?.(t); g.advance(0.1, 1 / 20); t += 0.1; if (Math.round(t * 10) % 10 === 0) await T.sleep(6); } },
        at(x, z) { g.player.pos.set(x, g.player.pos.y, z); },
        aim(p, off = 0) { const P = g.player, h = p.group.position, y = h.y + 1.15, dx = h.x - P.pos.x, dz = h.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz) + off; P.pitch = Math.atan2(y - g.camera.position.y, Math.hypot(dx, dz)); },
        hold(k) { T.W.debug('equip', k); },
        // 站好、拿出來、對著 sec 秒；收起來 after 秒。回傳過程
        async point(p, k, sec, after, off = 0) {
          T.aim(p, off); T.hold(k); T.said.length = 0; const acts = new Set(), z0 = p.group.position.clone(); let look = 0, n = 0;
          const on = []; // 準星壓在誰身上：連續一樣的合成一段，例如「他 1.8、客人 0.7」
          await T.go(sec, () => { T.aim(p, off); acts.add(p.action); const t = T.N.target, c = t && t !== p && g.shift.crowd.list.find((x) => x.person === t), w = t === p ? '他' : c ? `客人 ${c.number}（${c.state}）` : t ? '別的同事' : '沒有人'; if (on.at(-1)?.[0] === w) on.at(-1)[1]++; else on.push([w, 1]); });
          const did = T.N.people.get(p)?.did ?? null, lvl = T.N.people.get(p)?.lvl ?? 0, said = T.said.map((x) => x.join('：')), y = p.group.position.y, moved = +p.group.position.distanceTo(z0).toFixed(2);
          T.hold(null); await T.go(after, () => { n++; });
          return { did, lvl, on: on.map(([w, n]) => `${w} ${(n / 10).toFixed(1)} 秒`).join('、'), acts: [...acts].join(' '), said, y: +y.toFixed(2), moved, back: p.action, y2: +p.group.position.y.toFixed(2), left: T.N.people.has(p) };
        },
      };
    }, !!SHOTS);
    return page;
  }
  return { open, close: () => browser.close() };
}
