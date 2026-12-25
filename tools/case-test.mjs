// 一位客人一份資料：台詞、單子、金額、餘額、步驟、脾氣對不對得起來。每一位可能上場的人都查。不開瀏覽器。
// node tools/case-test.mjs
import fs from 'node:fs';
import { openingLineFor, askReplyFor, accountInfoFor, amountOf, bizOf, deskItemsFor } from '../src/game/events.js';
import { dressAll, dollars, isHot, words, paperOf } from '../src/game/casebook.js';
import { FORM, CARD, deal, facts } from '../src/game/faults.js';
import { makeIdentity } from '../src/game/identity.js';
import { PEOPLE, warmUp } from '../src/game/daily-people.js';
import { castings } from './castings.mjs';
import { tune } from '../src/game/mood.js';
import { grown, guarded } from '../src/game/guarded.js';
const book = dressAll(warmUp(JSON.parse(fs.readFileSync(new URL('../public/data/events.json', import.meta.url), 'utf8')).events)), all = [...book, ...dressAll(PEOPLE)];
let bad = 0; const row = all.map((e) => ({ e, say: openingLineFor(e), biz: bizOf(e), amt: amountOf(e), n: dollars(amountOf(e)), acct: accountInfoFor(e, 101), steps: e.steps ?? ['ask', 'computer', 'phone'] }));
const check = (name, wrong) => { const l = row.filter(wrong); if (l.length) bad++; console.log(`${l.length ? '✗' : '✓'} ${name}${l.length ? `　${l.length} 筆：${l.slice(0, 3).map((x) => `${x.e.id} ${x.biz} ${x.amt} 餘額 ${x.acct.balance}「${x.say.slice(0, 24)}」`).join('；')}` : ''}`); };
const bal = (x) => dollars(x.acct.balance.replace('NT$ ', '')), has = (s) => (x) => x.steps.includes(s);
check('每一位都有自己的案件', (x) => !x.e.cas);
check('領錢、匯款、解約：戶頭裡的錢夠', (x) => /提款|匯款|解約/.test(x.biz) && x.n && bal(x) < x.n);
check('台詞裡講的金額就是單子上的金額', (x) => { const m = /(\d[\d,.]*) ?萬/.exec(x.say); return m && dollars(m[0]) !== x.n; });
check('開戶、掛失、變更、繼承、刷本子不寫金額', (x) => /開戶|解鎖|變更|繼承|存摺|帳戶/.test(x.biz) && x.amt);
check('還沒開戶的人沒有餘額', (x) => x.biz === '開戶' && /\d/.test(x.acct.balance));
check('餘額只剩幾百塊的只來吵手續費，不會來領錢', (x) => x.acct.brokeBully && (x.n || !/手續費|跨行/.test(x.biz)));
check('說要刷本子的，拿出來的是存摺，不用點鈔', (x) => /刷一下本子|補摺/.test(x.say) && !/抽號/.test(x.say) && (!has('passbook')(x) || deskItemsFor(x.steps).includes('cash')));
check('沒帶證件的人，桌上沒有證件', (x) => /不用帶證件/.test(x.say) && x.e.core !== 'back' && has('id')(x));
check('長輩、移工、帶小孩的不會來罵人', (x) => x.e.protected && isHot(x.e.emo));
check('講難過的事的人不是一臉得意', (x) => /過世/.test(x.say) && /理直氣壯|客氣/.test(x.e.emo));
{ const live = (x) => { const e = grown(x.e); return tune(e, openingLineFor(e)); }, sad = /眼眶|快哭/; // 走進來的時候的樣子（crowd.js：先換人、再照第一句話調臉色）
  check('快哭出來的人，走進來還是快哭出來（不會變成一臉不耐煩）', (x) => sad.test(x.e.emo) && !sad.test(live(x).emo));
  check('辦過世家人繼承、在難過的人都受保護：打不死、警察不找、不會發作', (x) => /過世/.test(x.say) && !guarded({ event: live(x) }, sad.test(live(x).emo) ? 0.7 : 0.15)); } // 0.7、0.15：reactions.js 照臉色給的脆弱程度，取最低和中間
check('說自己不急的人不會等一下又來催', (x) => /不急|慢慢來|不趕時間/.test(x.say) && !x.e.calm && !x.e.wait && !x.e.kind);
check('受害者自己不會說「交給車手」', (x) => /車手/.test(x.say) || ['m', 'f', 'grandma'].some((v) => /車手/.test(askReplyFor(x.e, v))));
const said = { 28400: '貳萬捌仟肆佰圓整', 5000: '伍仟圓整', 300000: '參拾萬圓整', 2500000: '貳佰伍拾萬圓整', 860: '捌佰陸拾圓整', 30050: '參萬零伍拾圓整', 12600: '壹萬貳仟陸佰圓整', 100000: '壹拾萬圓整' }, off = Object.entries(said).filter(([n, t]) => words(+n) !== t); if (off.length) bad++; console.log(`${off.length ? '✗' : '✓'} 單子上的國字金額寫對　${off.map(([n]) => `${n} 寫成 ${words(+n)}`).join('、')}`);
{ let ok = 0, diff = 0; const all_ = row.length * FORM.length;
  for (const { e } of row) { const who = makeIdentity({ key: e.id, who: e.who, arch: e.arch, sex: e.look?.female ? 'f' : 'm', biz: e.biz, cas: e.cas }); FORM.forEach((f, i) => { // 有問題的那種：看得出來哪裡不一樣，其他格都是對的
    const n = dollars(e.amount), a = paperOf({ biz: e.biz, amount: e.amount, who }), b = paperOf({ biz: e.biz, amount: e.amount, who, flaw: f.sum && !n ? 'name' : f.id }); ok += a.name === who.name && a.sum === n && !a.wrong && (!n || a.words === words(n));
    const off = [b.name !== a.name, b.date !== a.date, !!b.over, b.num !== a.num || b.words !== a.words].filter(Boolean).length; diff += off === 1 && !!b.wrong && !/\{/.test(b.wrong);
  }); } if (ok !== all_ || diff !== all_) bad++; console.log(`${ok === all_ && diff === all_ ? '✓' : '✗'} 單子跟案件一樣；寫錯的那種剛好只錯一個地方　${ok}／${diff}／${all_}`); }
{ const run = Array.from({ length: FORM.length * 2 }, () => deal('form', true).id), card = Array.from({ length: CARD.length * 2 }, () => deal('card').id), uniq = (l, n) => new Set(l.slice(0, n)).size === n && new Set(l.slice(n)).size === n, good = FORM.length >= 4 && CARD.length >= 4 && uniq(run, FORM.length) && uniq(card, CARD.length); if (!good) bad++; console.log(`${good ? '✓' : '✗'} 單子 ${FORM.length} 種、證件 ${CARD.length} 種問題，一輪用完才會重複`); }
{ const say = row.map(({ e }) => facts(e).join()), tell = say.filter((t) => /165|通報|異常|詐|退件|不得|不能/.test(t)); const care = new Set(row.filter(({ e }) => e.cat === '關懷提問與阻詐').map(({ e }) => facts(e).join())); if (tell.length || care.size < 4) bad++; console.log(`${tell.length || care.size < 4 ? '✗' : '✓'} 電腦只給資料、不講結論；被騙的有 ${care.size} 種紀錄　${tell.slice(0, 2)}`); }
const asks = {}; for (const { e, voice } of castings(book)) if ((e.steps ?? ['ask']).includes('ask')) (asks[askReplyFor(e, voice)] ??= new Set()).add(e.cas);
const shared = Object.entries(asks).filter(([, s]) => s.size > 1); if (shared.length) bad++; console.log(`${shared.length ? '✗' : '✓'} 問用途的回答，每一種案件都不一樣（同一班不會聽到兩次）${shared.map(([t, s]) => `　${t.slice(0, 18)}：${[...s]}`).join('')}`);
console.log(bad ? `${bad} 項沒過` : `${row.length} 位全部對得上`); process.exitCode = bad ? 1 : 0;
