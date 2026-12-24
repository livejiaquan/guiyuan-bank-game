// 對話框截圖（手機直式、桌機）：窗口客人大罵、三個人同時想說話、背後有人叫你、珮珮姐開口、消音、大罵近照、只用下方。
// node tools/shoot-talk.mjs [url] [輸出資料夾]
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5173/', out = process.argv[3] ?? 'docs/talk';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function device(tag, opts) {
  const page = await (await browser.newContext(opts)).newPage();
  page.on('pageerror', (e) => errors.push(`${tag} ${e.message}`));
  await page.goto(base + '?shot=play', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game?.shift?.phase === 'shift' && window.__game.shift.absurd, null, { timeout: 60000 });
  await page.evaluate(() => {
    const g = window.__game, s = g.shift, P = g.player, V = P.pos.constructor;
    window.S = { g, s, P, V,
      look(q) { const dx = q.x - P.pos.x, dz = q.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q.y - 1.62, Math.hypot(dx, dz)); },
      say(o) { s.director.cool = {}; s.director.nextC = 0; s.director.q = []; s.voice.say(o); },
      head: (p) => p.getHeadPosition(new V()),
    };
    s.introT = 0; s.peipei.agenda = []; s.peipei.debug('seated', true); g.advance(3);
    s.voice.say = s.voice.say.bind(s.voice);
    // 叫一位生氣的大哥來 3 號
    const c = s.crowd.waiting.find((c) => c.event.arch === 'uncle' && !c.event.protected) ?? s.crowd.waiting.find((c) => !c.event.protected && c.voice !== 'grandma');
    c.number = 100; const m = g.branch.interact.find((m) => m.userData.interact.id === 'call');
    P.pos.set(0, 0, 1.05); S.look(m.getWorldPosition(new V())); g.advance(0.1); P.onAction('use');
    for (let i = 0; i < 60 && !s.svc?.arrived; i++) g.advance(0.5);
    g.advance(8);
    s.svc.patience = 1; s.svc.patienceMax = 1e6;
  });
  const shot = async (name, fn, wait = 500) => { await page.evaluate(fn); await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${tag}-${name}.jpg`, type: 'jpeg', quality: 82 }); console.log(tag, name, JSON.stringify(await page.evaluate(() => S.s.director.pack.view.list.map((b) => [b.mode, b.text ?? '…', Math.round(b.x), Math.round(b.y), b.w, b.h])))); };
  const cust = () => { const c = S.s.svc.customer; S.P.pos.set(0, 0, 1.05); S.look(S.head(c.person).setY(1.32)); c.person.setExpression('furious'); c.person.setAction('angry_point'); S.say({ person: c.person, name: `A${c.number}`, text: '林北今天沒把這間拆了，我就跟你姓！', mood: 'furious', cut: true }); };
  await shot('1-窗口大罵', cust);
  await shot('2-三個人', () => {
    const s = S.s; S.g.advance(6); const l = s.crowd.list.filter((c) => c.state === 'waiting').sort((a, b) => b.pos.z - a.pos.z);
    const a = l[0].pos; S.P.pos.set(0, 0, -1.6); S.look(new S.V(a.x * 0.5, 1.45, a.z));
    s.director.cool = {}; s.director.q = [];
    [['看不下去了啦，你是在三小？', 'angry'], ['他剛剛是不是丟東西？', 'whisper'], ['輪到我了沒？', 'complain'], ['嚇死人！', 'scared']].forEach(([text, mood], i) => l[i] && s.voice.say({ person: l[i].person, name: `A${l[i].number}`, text, mood, tier: 'B', hit: i < 2 }));
  }, 700);
  await page.waitForTimeout(3600); await page.screenshot({ path: `${out}/${tag}-2b-輪到第二個.jpg`, type: 'jpeg', quality: 82 });
  await shot('3-背後襄理', () => { const s = S.s; S.g.advance(8); S.P.pos.set(0, 0, 1.05); S.look(new S.V(0, 1.35, -2)); s.boss.group.position.set(0.9, 0, 3.2); s.boss.setExpression('angry'); S.say({ person: s.boss, name: '林襄理', text: '3 號，你剛剛那個表情，客人會不舒服喔。', mood: 'angry', cut: true }); });
  await shot('4-珮珮姐', () => { const s = S.s; S.g.advance(8); S.look(S.head(s.coworker).setY(1.3)); S.say({ person: s.coworker, name: '珮珮姐', text: '欸你夠了喔，我這邊客人都在看。', mood: 'complain', force: true, tier: 'A', cut: true }); }, 700);
  await page.evaluate(() => { S.g.advance(8); S.s.director.heard.clear(); });
  await shot('5-消音', () => { S.s.director.pref.swear = 'bleep'; const c = S.s.svc.customer; S.P.pos.set(0, 0, 1.05); S.look(S.head(c.person).setY(1.32)); S.say({ person: c.person, name: `A${c.number}`, text: '幹！你給我站好，不要跑！', mood: 'furious', cut: true }); });
  await shot('6-只用下方', () => { S.g.advance(8); S.s.director.heard.clear(); S.s.director.pref.swear = 'on'; S.s.director.pref.sub = 'bottom'; const c = S.s.svc.customer; S.say({ person: c.person, name: `A${c.number}`, text: '依照民法第一百八十四條，我幹你──（叮咚）', mood: 'furious', cut: true }); });
}
await Promise.all([device('手機', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), device('桌機', { viewport: { width: 1280, height: 800 } })]);
console.log('ERRORS', errors.length ? errors : 'none');
await browser.close();
