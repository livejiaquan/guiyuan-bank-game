// 奧客衝進櫃檯（rage.js、talkdown.js）、警鈴按對按錯（police.js）、收班資料「幫了誰」（endings.js 的 collect）的檢查。
// node tools/rush-test.mjs [url]　ONLY=lines,talk,alarm,help,report
import { existsSync, readFileSync } from 'node:fs';
import { TALK, SOFTEN } from '../src/game/talk-lines.js';
import { textKey } from '../src/audio/voice-id.js';
import { check, done, launch } from './notice-lib.mjs';
const url = process.argv[2] ?? 'http://127.0.0.1:5391/', only = (process.env.ONLY ?? 'lines,talk,alarm,help,report').split(',');
if (only.includes('lines')) {
  const man = JSON.parse(readFileSync(new URL('../public/voices/manifest.json', import.meta.url)));
  const none = Object.values(TALK).flat().filter(([, , k]) => !existsSync(new URL(`../public/voices/${k}.mp3`, import.meta.url))).map((x) => x[1]);
  for (const t of Object.values(SOFTEN).flat()) for (const v of ['m', 'f']) if (!man[textKey(v, t)]) none.push(`${v}：${t}`);
  check('勸他的話、他的回話都有錄音', !none.length, none);
}
const { open, close } = await launch(url);
const setup = () => {
  // 窗口來一位會發火的，直接推到「要衝進來」那一刻；type 指定個性但不走測試捷徑（only 會跳過警告）
  T.mad = async (type = 'bomb') => { const s = window.__game.shift, R = s.react.rage, c = await T.guest(true), r = c.rage; r.type = type; r.cap = 'war'; r.lvl = 3; r.did = 0; r.next = 0; r.hits = 0; R.selfR = R.selfR ?? null; s.player.pos.set(0, 0, 1.05); return c; };
  T.logs = (re) => window.__game.shift.ledger.timeline.filter((e) => re.test(e.kind)).map((e) => `${e.kind}：${e.text}`);
};
const G = {
  async talk() {
    const page = await open(), run = (f, a) => page.evaluate(f, a); await run(setup); let r;
    for (const [i, what] of [[0, '好好講'], [1, '請襄理']]) {
      r = await run(async (i) => { const s = await T.fresh(), R = s.react.rage, c = await T.mad(); await T.go(0.6); const mode = c.rage?.mode, say = document.querySelectorAll('#sceneSay button').length, goal = R.goal()?.goal; await T.go(1); const act = c.person.action; T.said.length = 0; R.talk.pick(i); await T.go(8); return { mode, say, goal, act, in: R.inside, calm: R.stats.calm, still: s.svc?.customer === c, rage: !!c.rage, said: T.said.map((x) => x.join('：')), log: T.logs(/calm_down/), ui: !!document.querySelector('#sceneSay button') }; }, i);
      check(`要衝進來之前會先警告，選「${what}」他就坐回去、繼續辦`, r.mode === 'warn' && r.say >= 2 && /要衝進來/.test(r.goal ?? '') && !r.in && r.calm === 1 && r.still && !r.rage && r.said.length >= 2 && r.log.length === 1 && !r.ui, r);
    }
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage, c = await T.mad(); await T.go(1); let t = 0; await T.go(14, (x) => { if (!t && c.rage?.mode === 'war') t = x; }); return { t, in: R.inside, ui: !!document.querySelector('#sceneSay button') }; });
    check('不講話：約 7 秒後他就進來', r.t > 4 && r.t < 9.5 && !r.ui, r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage, c = await T.mad(); await T.go(1.4); R.talk.pick(R.talk.kind.indexOf('rude')); let t = 0; await T.go(7, (x) => { if (!t && c.rage?.mode === 'war') t = x; }); return { t, log: T.logs(/talk_rude/) }; });
    check('嗆他：馬上進來', r.t > 0 && r.t < 6 && r.log.length === 1, r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage, a = await T.mad(); await T.go(14); const first = a.rage?.mode; for (const r of [...R.list]) R.take(r.c); await T.go(12); const b = await T.mad(); let war = 0; await T.go(16, () => { if (R.list.some((x) => x.mode === 'war')) war = 1; }); const mode = b.rage?.mode; s.react.hit?.(b); R.hit(b, { hard: true }); R.hit(b); R.hit(b); let war2 = 0; await T.go(16, () => { if (b.rage?.mode === 'war') war2 = 1; }); return { first, war, mode, war2 }; });
    check('一班最多一位自己衝進來，第二位留在外面叫囂；你先丟他的另外算', r.first === 'war' && !r.war && r.mode === 'out' && r.war2 === 1, r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage, c = await T.mad(); c.rage.warned = true; let n = 0; await T.go(5); const mode = c.rage?.mode; while (n < 20 && c.rage && c.rage.mode !== 'exit') { R.hit(c); n++; await T.go(1.5); } return { mode, n, how: c.rageEnd ?? c.rage?.how }; });
    check('衝進來之後丟中 8 下以內一定退', r.mode === 'war' && r.n <= 8 && !!r.how, r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage, c = await T.guest(false); R.add(c, 1, { mild: true }); const cap = c.rage?.cap; let war = 0; await T.go(30, () => { if (/war|warn/.test(c.rage?.mode ?? '')) war = 1; }); return { cap, war, mode: c.rage?.mode ?? c.rageEnd }; });
    check('只問一句「這麼多現金？」不會爬櫃檯', r.cap !== 'war' && !r.war, r);
    check('衝進來：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async alarm() {
    const page = await open(), run = (f, a) => page.evaluate(f, a); await run(setup); let r;
    const press = async (kind) => {
      const s = await T.fresh(), R = s.react.rage, L = s.ledger; let c = null; T.said.length = 0; const cp0 = L.complaints.length;
      if (kind !== 'none') { c = await T.mad(); c.rage.warned = true; await T.go(5); }
      const mode = c?.rage?.mode; if (kind === 'after') { R.take(c); R.wild = { c, name: s.react.nameOf(c), t: R.time, in: true }; await T.go(8); } if (kind === 'late') { R.take(c); await T.go(26); }
      T.said.length = 0; const boss0 = L.count('boss_talk'); s.police.alarm(); let job = s.police.job?.right ?? false, tin = 0;
      const out = () => !c || !s.crowd.list.includes(c) || /leaving/.test(c.state); let goneT = 0, leftT = 0; // 他要真的走掉、員警也要真的離開
      await T.go(60, (t) => { if (s.police.present && !tin) tin = t; if (!goneT && out()) goneT = +t.toFixed(0); if (tin && !leftT && !s.police.officers.length) leftT = +t.toFixed(0); return !!(goneT && leftT); });
      return { mode, job, tin: +tin.toFixed(0), goneT, leftT, said: T.said.map((x) => x.join('：')), logs: T.logs(/alarm|police_visit/), falseN: L.count('alarm_false'), boss: L.count('boss_talk') - boss0, cp: L.complaints.slice(cp0).filter((x) => !c || x.who === s.react.nameOf(c) || /警鈴|警察/.test(x.text)).length /* 別的客人剛好在這一分鐘為了別的事客訴，不算這一鈴的 */, why: L.complaints.slice(cp0).map((x) => `${x.who}：${x.text}`), gone: !c || !s.crowd.list.includes(c) || /leaving/.test(c.state), left: s.police.officers.length, end: c?.rageEnd };
    };
    for (const [k, name] of [['in', '有人在櫃檯裡打你'], ['after', '剛鬧完 8 秒']]) {
      r = await run(press, k);
      check(`按警鈴（${name}）＝按對了：警察進來處理，不算誤觸、不算客訴、襄理不罵`, r.job && r.falseN === 0 && r.boss === 0 && r.cp === 0 && r.logs.some((x) => /按了警鈴/.test(x)) && r.logs.some((x) => /police_visit/.test(x)) && !r.said.some((x) => /誤觸|搶匪|警鈴/.test(x)) && r.gone && !r.left && !r.said.some((x) => /阿龍，你記住|連你一起告/.test(x)), r);
    }
    r = await run(press, 'late'); check('鬧完超過 20 秒才按：算誤觸', !r.job && r.falseN === 1, r);
    r = await run(press, 'none'); check('真的沒事按警鈴：照舊是誤觸，「搶匪呢？」保留', !r.job && r.falseN === 1 && r.said.some((x) => /搶匪呢/.test(x)), r);
    check('警鈴：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async help() {
    const page = await open(), run = (f, a) => page.evaluate(f, a); await run(setup); let r;
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage, c = await T.mad(); c.rage.warned = true; R.force = 'shove'; const g = s.guard.group.position, z0 = g.z; let hit = 0, move = 0, out = 0; await T.go(45, (t) => { if (!hit && c.rage?.landed) hit = t; if (hit && !move && g.z > z0 + 0.6) move = t; if (!out && (!c.rage || c.rage.mode === 'exit')) out = t; }); R.force = null; return { hit: +hit.toFixed(1), move: +move.toFixed(1), out: +out.toFixed(1), rescue: R.stats.rescue, how: c.rageEnd }; });
    check('你挨打之後 6 秒內阿龍動身過來拉人', r.hit > 0 && r.move > r.hit && r.move - r.hit < 6 && r.out > 0, r);
    r = await run(async () => { const s = await T.fresh(), R = s.react.rage, c = await T.mad(); c.rage.warned = true; await T.go(5); const none = R.need; c.rage.landed = 1; c.rage.landT = R.time; c.rage.close = R.time; const need = R.need === c, ok = R.aid(c, 2), daze = c.rage.daze; return { none: !!none && none !== c, need, ok, daze }; });
    check('珮珮姐出手的接口：need 找得到人、aid 讓他愣住', r.need && r.ok && r.daze >= 2, r);
    check('幫手：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
  async report() {
    const page = await open(), run = (f, a) => page.evaluate(f, a); await run(setup); let r;
    r = await run(async () => {
      const s = await T.fresh(), L = s.ledger; L.log('scam_stopped', 'A101 那筆 30 萬沒有匯出去', { who: 'A101' }); L.log('calm_down', '一長句', { who: 'A102', help: '把要衝進櫃檯的 A102 勸下來' }); L.log('scene', '來賓未辦理任何變更。離去前向承辦行員致謝，事由為「聽這個」。', { outcome: 'left_soft' }); L.log('scene', '來賓邀請承辦行員徒手接壺鈴一顆', { outcome: 'war_kettle' });
      for (const n of [103, 104, 105]) L.log('served', 'x', { who: `A${n}` }); L.log('police_visit', '員警到場時客人已經離開', { about: 'care' }); /* 這一趟為了誰，由寫紀錄的人標（endings.js） */ L.log('police_visit', '派出所員警到櫃檯前：有人報案', { level: 1 }); s.endNow('normal'); const f = s.s.facts; return { timeline: f.timeline.map((x) => x.help ?? x.text), scams: f.scams, warm: f.warm, served: L.count('served'), cops: f.cops.care, police: f.police };
    });
    check('收班的資料：幫了誰（攔下、勸住、劇情段、辦好的人），警察哪幾趟是來幫忙的', r.timeline.includes('把要衝進櫃檯的 A102 勸下來') && r.scams === 1 && r.warm === 1 && r.served === 3 && r.cops === 1 && r.police === 2, r);
    check('收班資料：沒有錯誤', !page.errs.length, page.errs.slice(0, 3)); await page.close();
  },
};
await Promise.all(Object.entries(G).filter(([k]) => only.includes(k)).map(async ([k, f]) => { try { await f(); } catch (e) { check(`${k}：跑完`, false, e.message.slice(0, 500)); } }));
await close(); done();
