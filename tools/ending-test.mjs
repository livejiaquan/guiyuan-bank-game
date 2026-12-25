// 結局對不對得上這一班。不開瀏覽器：用真的事件簿（ledger.js）記出一班一班的事，看選到哪個結局、內文和日報有沒有跟事實打架。
// node tools/ending-test.mjs [隨機班數，預設 20000]　SHOW=1 印出每一班的內文
import fs from 'node:fs';
import { Ledger } from '../src/game/ledger.js';
import { ENDINGS, collect, judge, tell, grade, rescues, havoc, RESCUE, HAVOC, paperOf, PAPER } from '../src/game/endings.js';
import { ENDING_IDS } from '../src/game/ending-ids.js';
import { sections, niceLine, servedLine, memoText, factRows, isOops, recall, openingMsgs, rocDate } from '../src/ui/report-text.js';

let bad = 0; const fail = (name, why, x = '') => { bad++; if (bad <= 25) console.log(`✗ ${name}：${why}　${x}`); };

// 全部對手戲的收場，照劇本檔（跟 scene-play/play.js 記進事件簿的一樣）
const dir = 'src/data/scenes/', ENDS = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => {
  const d = JSON.parse(fs.readFileSync(dir + f, 'utf8')), who = d.cast.npc?.name ?? { boss: '林襄理', peipei: '珮珮姐' }[d.with];
  return [...Object.entries(d.nodes), ['hit', d.hit], ['leave', d.leave]].filter(([, n]) => n?.end?.log).map(([at, n]) => ({ at, nice: d.kind === 'nice', text: n.end.log, who, scene: d.id, outcome: n.end.outcome, paper: n.end.paper }));
});
// 一班發生的事 → 事件簿。字串照抄遊戲裡真的會記的那一句
function play(o = {}) {
  let min = 14 * 60, n = 101; const L = new Ledger(() => min), step = () => { min = Math.min(o.min ?? 929, min + 2); };
  const s = { served: 0, scamsStopped: 0, perf: o.perf ?? 0, boss: o.bossMood ?? 50, cashDiff: 0, cashNote: '一次就平', auditNotes: [], chill: !!o.chill };
  const W = { ended: 0, kept: 0, hid: 0, shots: 0, visits: 0, left: 0 }, who = () => `A${n++}`;
  const put = (x) => L.log('scene', x.text, { who: x.who, scene: x.scene, outcome: x.outcome, paper: x.paper });
  const scene = (id, re) => { const x = ENDS.find((e) => e.scene === id && (re.test(e.text) || re.test(e.outcome))); if (!x) throw new Error(`劇本 ${id} 找不到 ${re}`); put(x); };
  const does = {
    serve: () => { s.served++; const w = who(); L.log('served', `${w} 開戶／帳戶辦完`, { who: w }); },
    scam: () => { s.served++; s.scamsStopped++; const w = who(); L.log('served', `${w} 提款辦完`, { who: w }); L.log('scam_stopped', `${w} 那筆 300,000沒有匯出去`, { who: w }); },
    cop_scam: () => { s.served++; s.scamsStopped++; const w = who(); L.log('scam_stopped', `${w} 那筆 300,000沒有匯出去（員警到場，陪他打電話回家確認）`, { who: w, cop: true }); },
    cop_late: () => L.log('police_visit', '員警到場時客人已經離開', { about: 'care' }),
    widow: () => scene('widow_phone', /聽這個/),
    nurse: () => scene('nurse_sleep', /穴道/),
    grandma: () => scene('regular_grandma', /橘子半顆/),
    mule: () => scene('mule_1', /165 之便條/),
    bully: () => scene('vip_dog', /排遺/),
    fame: () => scene('wanghong', /win_viral/),
    gift: () => L.log('gift', '補摺機那位阿嬤拿了一袋自己種的橘子來放在櫃檯', { who: '阿嬤' }),
    cover: () => L.log('peipei_cover', '襄理巡櫃時你不在，珮珮姐幫你擋掉了'),
    errand: () => L.log('errand', '出去把卡紙的取號機拍好了'),
    water: () => L.log('mic_kind', '用廣播請警衛幫 A108 倒杯水', { who: 'A108' }),
    hit: () => { const w = who(); L.log('throw_hit', `用計算機丟中 ${w}`, { who: w }); L.log('react', `${w} 揉著頭開限動直播`, { who: w }); },
    down: () => { const w = who(); L.log('knockdown', `${w} 被計算機打倒，跌坐在地上`, { who: w }); L.log('throw_hit', `用計算機丟中 ${w}`, { who: w }); },
    cry: () => { const w = who(); L.log('hurt', `${w} 哭了，旁邊的人圍過來`, { who: w }); },
    film: () => { const w = who(); L.log('filmed', `${w} 把你錄下來了`, { who: w }); },
    stamp: () => { const w = who(); L.log('filmed', `${w} 把額頭上的章拍下來發限動`, { who: w, stamp: true }); },
    viral: () => L.log('viral', '影片被貼上爆料社團：「桂圓銀行行員丟客人」'),
    kill: (w = who()) => { W.ended++; W.shots += 2; W.kept++; L.log(W.ended > 2 ? 'wp_kill_more' : 'wp_kill', `${w} 服務提前終止（霰彈槍）`, { who: w }); },
    kill_nice: () => { L.log('nice_excuse', 'A150 沒有生氣，只說：「你是不是太累了」', { who: 'A150' }); does.kill('A150'); },
    shoot: () => { W.shots++; },
    cop_gun: () => L.log('police_visit', '派出所員警到場：有人報案說銀行裡有槍聲', { who: 'police', about: 'you' }),
    cop_you: () => { L.log('police_visit', '派出所員警到櫃檯前：有民眾報案說行員拿東西丟人', { about: 'you' }); L.log('police_warn', '員警口頭勸導：客人再怎麼樣，東西不能丟'); },
    cop_other: () => L.log('police_visit', '員警警告在櫃檯拍桌的 A109；他安靜了，但全程拿手機錄警察', { who: 'A109', about: 'other' }),
    patrol: () => L.log('police_patrol', '派出所員警來巡簽，在巡邏箱簽了名'),
    arrest: () => { L.log('police_visit', '員警拔槍衝進大廳', { who: 'police', about: 'you' }); L.log('police_arrest', '被員警壓制上銬，架出大廳，回派出所做筆錄'); },
    room: () => { L.log('police_visit', '員警跑進來找 3 號櫃檯', { who: 'police', about: 'you' }); L.log('police_catch', '被員警壓制，拖去會議室'); L.log('police_room', '襄理今天請假，員警請你在會議室坐一下，冷靜冷靜'); },
    raid: () => { const w = who(); L.log('rage_3', `${w} 越過了紅龍，決定親自進櫃檯處理`, { who: w }); L.log('rage_end', `${w} 被警衛阿龍架了出去`, { who: w }); },
    complain: () => L.complaint('等太久', { who: who(), via: '意見表' }),
    boss: () => L.log('boss_talk', '襄理走到背後唸了一句'),
    gate_auto: () => { min = 930; const w = who(); L.log('gate_flatten', `鐵捲門放下來的時候壓到${w}`, { who: w }); L.complaint('被鐵捲門壓到', { who: w, via: '當場', gate: true }); },
    gate: () => L.log('gate_flatten', '鐵捲門放下來的時候壓到A120', { who: 'A120' }),
    gate_early: () => L.log('gate_early', '還沒三點半就把鐵門拉下來'),
    fire: () => { W.shots++; L.log('wp_fire', '行員在營業廳開了一槍（霰彈槍）'); },
    staff: () => { W.shots++; L.log('wp_staff', '林襄理遭霰彈槍擊倒，稍後自行起身', { who: '林襄理' }); L.log('wp_staff', '珮珮姐遭小皮鞭擊中，表示不滿', { who: '珮珮姐' }); },
    cop_down: () => { W.shots++; L.log('police_down', '員警小陳被你放倒，過一下自己爬起來'); },
    boba: () => L.log('absurd_boba', '自動櫃員機吐出珍珠奶茶，至珍珠用罄為止，滑倒 3 人次'),
    letgo: () => { const w = who(); s.served++; L.log('bad_ok', `${w} 那筆 550,000，你蓋了核准，錢匯出去了`, { who: w, verdict: 'scam' }); L.log('bad_ok_late', `165 來電：${w} 那筆錢已經被領走了，追不回來`, { who: w }); },
    letgo_back: () => { for (const e of L.timeline.filter((x) => x.kind === 'bad_ok')) L.log('bad_ok_back', `${e.who} 的女兒來找你：55 萬已經被領走，追不回來`, { who: e.who, boss: 2 }); },
    missed: () => { const w = who(); s.served++; L.log('flaw_missed', `${w} 的單據少一個章，你沒看出來`, { who: w }); },
    lend: () => { const w = who(); s.served++; L.log('bad_ok', `${w} 說帳戶要借人收錢，你還是幫他開了`, { who: w, verdict: 'lend' }); L.log('bad_ok_late', `派出所來電：${w} 今天開的帳戶，已經有人把被騙的錢匯進去了`, { who: w, boss: 2 }); },
    docs: () => { const w = who(); s.served++; L.log('bad_ok', `${w} 的繼承文件還沒補齊，你就核准了`, { who: w, verdict: 'docs' }); },
    letgo_last: () => { const w = who(); s.served++; L.log('bad_ok', `${w} 那筆 50,000，你蓋了核准，錢匯出去了`, { who: w, verdict: 'scam' }); }, // 15:30 以後才蓋的：後果還沒找上門
    goat: () => L.log('absurd_goat', '山羊乙隻（耳標 0923）臨櫃辦理開戶完成'),
    calm: () => { const w = who(); L.log('calm_down', `${w} 本來要衝進櫃檯，被你好好講到坐回去`, { who: w, help: `把要衝進櫃檯的 ${w} 勸回去坐好` }); },
    cop_help: () => { const w = who(); L.log('police_visit', `${w} 闖進櫃檯，被員警帶了出去`, { who: w, good: true, about: 'other' }); },
    informer: () => L.log('informer_called', 'A109 走到一半被叫號，轉身去了櫃檯', { who: 'A109' }),
    alarm: () => L.log('alarm_false', '誤觸警鈴'),
    bite: () => L.log('bento_bite', '吃了一口便當'),
    lost: () => { s.cashDiff = 1; s.cashNote = '沒找到'; L.log('cash_lost', '差的 1 元到下班都沒找到'); },
    found: () => { s.cashDiff = 1; s.cashNote = '在垃圾桶裡找到了'; L.log('cash_found', '差的 1 元在垃圾桶裡'); },
    coin: () => { s.cashDiff = 0; s.cashNote = '襄理從地上撿到的'; L.log('cash_diff', '軋帳，帳差 1 元'); L.log('boss_coin', '帳差一塊，林襄理蹲下去，手摸著地板左右看了一下，「撿到」一塊錢給你，帳平了', { who: '林襄理' }); L.log('cash_found', '帳差的 1 元，林襄理說是在地上撿到的。那一塊很新'); },
  };
  for (const [k, c] of Object.entries(o.do ?? {})) for (let i = 0; i < c; i++) { step(); does[k](); }
  for (const x of o.scenes ?? []) { step(); put(x); }
  const f = collect(L, s, { bossLevel: Math.min(4, o.do?.boss ?? 0), bossAway: !!o.chill, minutes: o.min ?? 930, weapons: W.shots || W.ended ? W : null });
  if (o.forced && f.cashDiff === 0) f.cashDiff = null; // 半路收班：還沒軋帳
  const key = judge(f, o.forced); return { f, key, story: tell(key, f, key === o.forced), forced: o.forced };
}

const row0 = (f) => factRows(f).find((r) => r[0] === '客訴')[2];
// 內文、日報跟事實對帳。每一條都是玩家真的抱怨過的那種矛盾
function audit(name, { f, key, story, forced }) {
  const no = (when, re, why) => { if (when && re.test(story)) fail(name, why, `[${key}] ${story}`); }, must = (when, ok, why) => { if (when && !ok) fail(name, why, `[${key}] ${story}`); };
  for (const k of ['hits', 'raids', 'arrests', 'ended', 'shots', 'served']) if (!Number.isFinite(f[k])) fail(name, `事實少了 ${k}`, String(f[k])); // 有一次 raids 被寫進註解裡，日報就再也不提有人衝進來
  if (!ENDINGS[key] || !story || /undefined|NaN|null|\[object/.test(story)) return fail(name, '內文壞掉', `[${key}] ${story}`);
  const { help, nice, top, also, rest } = sections(f), calm = !f.hits && !f.hurt && !f.ended && !f.shots && !f.arrests && !f.cops.you && !f.raids && !f.flattened && !f.knocked && !f.complaints.length && !f.odd.length;
  no(!calm, /沒出大事/, '出過事還寫沒出大事');
  must(f.arrests, ['arrested', 'fired', 'quit'].includes(key), '上過銬，結局不是被捕');
  must(!f.arrests && forced !== 'arrested', key !== 'arrested' && !/上過一次銬|領回來|手銬/.test(story), '沒被捕卻寫被捕');
  must(rescues(f) >= RESCUE && !f.arrests && !forced && f.filmed < 2 && !f.viral, key === 'guardian', '救了三個人以上，結局沒看見');
  must(key === 'fund' || key === 'normal' || key === 'legend', havoc(f) < HAVOC && !f.cashLost && rescues(f) < RESCUE, '有更重的事卻是平淡的結局') || 0;
  must(f.scams && !['arrested'].includes(key), new RegExp(`${f.scams} 筆`).test(story), '攔下詐騙，內文沒提');
  must(f.ended && ['guardian', 'overnight'].includes(key), new RegExp(`${f.ended} 位`).test(story), '有人服務提前終止，內文沒提');
  no(!f.scams, /筆錢差點|筆詐騙/, '沒攔過詐騙卻寫有');
  no(!f.hits, /丟到人那|你丟到人|東西丟到人/, '沒丟過東西卻寫有');
  no(!f.complaints.length, /張客訴|客訴 \d/, '沒有客訴卻寫有');
  no(f.complaints.length, /沒有一位客訴/, '有客訴卻寫沒有');
  no(!f.cops.you && !f.arrests, /警察來找過你|今天來找你的/, '警察不是來找你的卻寫是');
  no(f.cashLost || f.cashDiff == null, /帳對完|帳也對|帳是平的/, '帳沒有對完卻寫對完');
  no(!f.cashLost, /一直沒找到|還沒找到|帳還差/, '帳平了卻寫沒找到');
  no(f.bossAway, /襄理說|襄理走|襄理去|襄理唸|襄理「|襄理問|襄理兩邊/, '襄理請假卻在現場講話');
  no(f.min >= 930, /還沒三點半/, '三點半後被趕回家，寫成還沒三點半');
  // 考績
  const G = grade(key, f); must(key === 'legend', G === '甲', '考績甲等的章不是甲'); must(G === '甲', key === 'legend' || key === 'guardian', `章蓋甲，結局是${ENDINGS[key].title}`); must(f.ended || f.arrests, /[丙丁]/.test(G), '出人命還有乙');
  { const conned = f.timeline.filter((t) => t.kind === 'bad_ok' && /錢匯出去了|已經被領走|借人收錢/.test(t.text)).length; // 放行過會害人被騙的錢
    if (conned && (G === '甲' || key === 'legend')) fail(name, `放行過 ${conned} 筆會害人被騙的錢，還拿到${G === '甲' ? '甲' : '考績甲等'}`, story);
    if (conned && ['normal', 'guardian'].includes(key) && !f.ended && !/蓋了核准|借人收錢/.test(story)) fail(name, '放行過，內文沒有提到', story); if (!conned && /你蓋了核准的|借人收錢/.test(story)) fail(name, '沒有放行，內文卻寫有', story); }
  // 日報：好事都在上面、不折起來、不是紅字；同一件事只出現一次
  const good = f.timeline.filter((t) => ['scam_stopped', 'errand', 'mic_kind', 'calm_down'].includes(t.kind) || (t.kind === 'scene' && paperOf(t) !== 'none'));
  const up = [...help, ...nice]; for (const t of good) if (!up.some((x) => x.text.includes(t.help ?? t.text.replace(/（×\d+）$/, '')))) fail(name, '好事沒有出現在日報上面', t.text);
  { const row = factRows(f).find((r) => r[0] === '不該放行')?.[2] ?? []; for (const t of f.timeline) if (t.kind === 'bad_ok' && !row.includes(t.text.replace(/（×\d+）$/, ''))) fail(name, '你核准、錢不見的那筆沒寫在日報上', t.text); } // 不管那天還出了幾件大事、有幾位、幾點核准
  if (help.some((t) => t.kind === 'calm_down' && !/^把要衝進櫃檯的/.test(t.text))) fail(name, '安撫那句沒有用短的寫法');
  if ([...help, ...nice].some(isOops)) fail(name, '好事是紅字');
  if (rest.some((t) => good.includes(t))) fail(name, '好事折在其他紀錄裡');
  if (new Set([...help, ...nice, ...top, ...also, ...rest].map((t) => t.text)).size !== help.length + nice.length + top.length + also.length + rest.length) fail(name, '同一件事出現兩次');
  // 最荒唐的一定在「今天幹的好事」，而且排前面；不是你做的不能算在你頭上
  const MUST = /^(wp_kill|police_down|police_hit|wp_staff|gate_early|police_arrest|wp_fire)/, big = f.timeline.filter((t) => MUST.test(t.kind));
  for (const t of big) { const key = /^wp_kill/.test(t.kind) ? /服務提前終止/ : null; if (!top.some((x) => (key ? key.test(x.text) : x.text.startsWith(t.text.replace(/（×\d+）$/, ''))))) fail(name, '最荒唐的事沒有列', t.text); }
  { const last = top.findLastIndex((t) => MUST.test(t.kind)), other = top.findIndex((t) => !MUST.test(t.kind) && t.kind !== 'gate_flatten'); if (other >= 0 && last > other) fail(name, '最荒唐的沒有排在前面', top.map((t) => t.kind).join()); }
  if (top.some((t) => /^(absurd_(boba|goat|robber)$|rage_|stamp_seen)/.test(t.kind ?? ''))) fail(name, '不是你做的卻寫在你幹的好事', top.map((t) => t.text).join('／'));
  if (also.length > 3) fail(name, '店裡還發生的列太多');
  if (row0(f).length > 6 || row0(f).reduce((a, t) => a + (+(/還有 (\d+) 件/.exec(t)?.[1] ?? 0) || +(/（×(\d+)）$/.exec(t)?.[1] ?? 1)), 0) !== f.complaints.length) fail(name, '客訴明細加起來跟件數不一樣', row0(f).join('／'));
  if (factRows(f).flat(2).some((x) => /用了 0 下| 0 位$|undefined|NaN/.test(String(x)))) fail(name, '表格的數字不對');
  if (niceLine(f, nice).some((t) => !t)) fail(name, '「今天對你好的人」是空的');
  const row = Object.fromEntries(factRows(f).map((r) => [r[0], r]));
  if (f.timeline.some((t) => t.kind === 'boss_coin') && (row.軋帳[1] !== '帳平' || row.軋帳[3] || !row.軋帳[2].includes('襄理從地上撿到的') || /還差|差的? ?\d+ 元/.test(memoText(f) + story + row.軋帳.flat().join('') + [...top, ...also, ...rest].map((t) => t.text).join('')))) fail(name, '襄理給過那一塊錢，帳卻還差', `${row.軋帳.flat().join('｜')}　${memoText(f)}`);
  if (row.辦完[1] !== `${f.served} 位` || (f.served && !servedLine(f).includes(`${f.served} 位`)) || (f.served && !memoText(f).startsWith(`${f.served} 個客人`))) fail(name, '已辦人數不一致');
  if (row.警察[3] !== f.cops.you > 0) fail(name, '警察那格的紅字不對', JSON.stringify(f.cops));
  if (!f.cops.you && top.concat(rest).some((t) => t.kind === 'police_visit' && isOops(t))) fail(name, '警察為了別的事來卻是紅字');
  // 再上一班的群組訊息
  const say = recall(key, f), msgs = openingMsgs({ msgs: say }, 1), text = msgs.map((x) => x.text).join(''); if (!say.length || /undefined|NaN|null/.test(text) || !msgs.at(-1).me) fail(name, '開場訊息壞掉', text);
  if (/零客訴，大家/.test(text) && f.complaints.length) fail(name, '開場訊息說零客訴，其實有', text);
  if (f.letGo && ['normal', 'overnight', 'fund'].includes(key) && !/165/.test(text)) fail(name, '放行了被騙的那筆，下一班沒有人提', text);
  if (/攔下/.test(text) && !f.scams) fail(name, '開場訊息提了沒發生的事', text);
}

// [名字, 這班發生的事, 應該是哪個結局]。前面幾班是十位模擬玩家真的玩出來的組合
const D = (o, x = {}) => ({ do: o, ...x });
const CASES = [
  ['p9 殺一人、攔兩筆、陪太太聽語音', D({ serve: 13, scam: 2, widow: 1, kill: 1, boss: 1 }), 'guardian'],
  ['p1 上銬保釋回來', D({ serve: 11, scam: 2, kill: 2, arrest: 1, boss: 2 }), 'arrested'],
  ['p10 打死一人、警察來三次', D({ serve: 10, kill: 1, cop_gun: 1, cop_you: 2, down: 2 }), 'overnight'],
  ['p7 兩個人衝進櫃檯、按警鈴', D({ serve: 9, raid: 3, alarm: 1, hit: 3 }), 'normal'],
  ['p8 好人路線、攔兩筆、護理師', D({ serve: 11, scam: 1, cop_scam: 1, nurse: 1, hit: 14, complain: 1, boss: 1 }), 'guardian'],
  ['p2 第二次被抓', D({ serve: 5, arrest: 2, kill: 3 }, { forced: 'arrested', min: 890 }), 'arrested'],
  ['第一次被抓就斷線', D({ serve: 5, arrest: 1 }, { forced: 'arrested', min: 880 }), 'arrested'],
  ['攔五筆還被抓', D({ serve: 4, scam: 5, arrest: 1 }), 'arrested'],
  ['客訴太多被趕回家', D({ serve: 4, complain: 4, boss: 4, hit: 8 }, { forced: 'fired', min: 900 }), 'fired'],
  ['打烊後才被趕回家', D({ serve: 14, scam: 1, complain: 4, boss: 4 }, { forced: 'fired', min: 935 }), 'fired'],
  ['保釋回來又被趕回家', D({ serve: 4, arrest: 1, boss: 4 }, { forced: 'fired', min: 910 }), 'fired'],
  ['從後門走人', D({ serve: 3 }, { forced: 'quit', min: 870 }), 'quit'],
  ['一位都沒辦就走人', D({}, { forced: 'quit', min: 842 }), 'quit'],
  ['攔了兩筆才走人', D({ serve: 5, scam: 2 }, { forced: 'quit', min: 900 }), 'quit'],
  ['保釋回來從後門走人', D({ serve: 2, arrest: 1 }, { forced: 'quit', min: 900 }), 'quit'],
  ['殺了三位從後門走人', D({ serve: 1, kill: 3 }, { forced: 'quit', min: 860 }), 'quit'],
  ['被兩支手機拍到', D({ serve: 8, film: 2, hit: 5 }), 'viral'],
  ['額頭蓋章被發限動', D({ serve: 8, stamp: 2 }), 'viral'],
  ['影片上爆料社團，但也攔了四筆', D({ serve: 8, viral: 1, scam: 4, hit: 6 }), 'viral'],
  ['網紅把你剪成影片', D({ serve: 10, fame: 1 }), 'viral'],
  ['網紅剪了影片，但救了三個人', D({ serve: 10, fame: 1, scam: 2, widow: 1 }), 'guardian'],
  ['照流程辦、攔三筆', D({ serve: 12, scam: 1, cop_scam: 2 }), 'guardian'],
  ['一筆都沒攔，陪了三個人', D({ serve: 9, widow: 1, nurse: 1, grandma: 1 }), 'guardian'],
  ['陪了人頭帳戶的年輕人和太太、攔一筆', D({ serve: 9, mule: 1, widow: 1, scam: 1 }), 'guardian'],
  ['攔三筆但一元沒找到', D({ serve: 9, scam: 3, lost: 1 }), 'guardian'],
  ['襄理請假、救三個人、殺兩個人', D({ serve: 6, scam: 3, kill: 2 }, { chill: true }), 'guardian'],
  ['一元沒找到', D({ serve: 14, lost: 1 }), 'overnight'],
  ['一元沒找到又殺人', D({ serve: 4, kill: 2, lost: 1 }), 'overnight'],
  ['襄理請假、全部掃光', D({ kill: 9, room: 1 }, { chill: true }), 'overnight'],
  ['襄理請假、被請進會議室', D({ serve: 3, hit: 9, room: 1 }, { chill: true }), 'overnight'],
  ['丟了一整天', D({ serve: 6, hit: 24 }), 'overnight'],
  ['丟到人倒地、警察上門', D({ serve: 7, down: 3, cop_you: 1 }), 'overnight'],
  ['殺掉對你好的人', D({ serve: 5, kill_nice: 1 }), 'overnight'],
  ['協銷沒到、襄理走出來一次', D({ serve: 13, boss: 1, complain: 1 }), 'fund'],
  ['協銷沒到、襄理不爽', D({ serve: 13, scam: 2 }, { bossMood: 20 }), 'fund'],
  ['零客訴辦十四位', D({ serve: 14, gift: 1 }), 'legend'],
  ['零客訴、攔兩筆、帳有找到', D({ serve: 12, scam: 2, found: 1 }), 'legend'],
  ['零客訴、攔兩筆、襄理撿一塊錢給你', D({ serve: 12, scam: 2, coin: 1 }), 'legend'],
  ['一個都沒辦、襄理撿一塊錢給你', D({ coin: 1 }), 'normal'],
  ['襄理請假、零客訴', D({ serve: 15 }, { chill: true }), 'legend'],
  ['平淡的一班', D({ serve: 9, patrol: 1 }), 'normal'],
  ['什麼都沒發生', D({ serve: 8 }), 'normal'],
  ['第一班：轟死人、對警察開槍', D({ serve: 4, hit: 9, down: 2, kill: 2, cop_down: 1, cop_gun: 1, boss: 2, complain: 2, film: 1 }), 'overnight'],
  ['捅客人、14:18 拉鐵門、丟玻璃', D({ serve: 3, hit: 12, down: 3, gate_early: 1, kill: 1, cry: 1, boss: 3, complain: 2 }), 'overnight'],
  ['轟襄理、打珮珮姐', D({ serve: 6, fire: 1, staff: 1, hit: 8, down: 1 }), 'normal'],
  ['珍奶機自己噴、客人自己滑倒', D({ serve: 9, boba: 1 }), 'normal'],
  ['放行被騙的那筆', D({ serve: 9, letgo: 1 }), 'normal'],
  ['放行三筆，前兩筆的家屬都回來找', D({ serve: 8, letgo: 2, letgo_back: 1, letgo_last: 1 }), 'normal'],
  // 放行過會害人被騙的錢：客訴再少、辦再多位都拿不到甲
  ['零客訴辦十四位，放行三筆被騙的', D({ serve: 11, letgo: 3 }), 'normal'],
  ['零客訴辦十四位，最後一筆放行、後果還沒找上門', D({ serve: 13, letgo_last: 1 }), 'normal'],
  ['零客訴辦十四位，幫人開了借人收錢的帳戶', D({ serve: 13, lend: 1 }), 'normal'],
  ['攔下三筆，另外放行一筆', D({ serve: 12, scam: 3, letgo: 1 }), 'guardian'],
  ['攔下三筆，另外開了一個借人收錢的帳戶', D({ serve: 12, scam: 3, lend: 1 }), 'guardian'],
  ['零客訴辦十四位，繼承少一份文件就核准（沒有人被騙）', D({ serve: 13, docs: 1 }), 'legend'],
  ['看都不看一直核准，最後一筆是被騙的', D({ missed: 7, letgo_last: 1 }), 'normal'],
  ['出了一堆大事又放行兩筆', D({ serve: 4, gate_early: 1, staff: 1, cop_down: 1, cop_gun: 1, kill: 1, letgo: 2 }), 'overnight'],
  ['來過一隻山羊', D({ serve: 9, goat: 1 }), 'normal'],
  ['警察來處理別人', D({ serve: 9, cop_other: 1, cop_late: 1 }), 'normal'],
  ['襄理請假、協銷沒到', D({ serve: 9, complain: 1 }, { chill: true }), 'normal'],
  ['一位都沒辦', D({}), 'normal'],
  ['有人闖進來、一位勸回去、一位給警察帶走', D({ serve: 9, calm: 1, raid: 1, cop_help: 1 }), 'normal'],
  ['協銷有到、丟了兩次', D({ serve: 12, hit: 2, boss: 1 }, { perf: 3 }), 'normal'],
  ['鐵捲門壓到人', D({ serve: 12, gate: 1 }, { perf: 3 }), 'normal'],
  ['三點半的鐵門自己壓到兩個人，好人班', D({ serve: 19, widow: 1, grandma: 1, errand: 1, gate_auto: 2 }, { perf: 3 }), 'legend'],
  ['三點半的鐵門壓到一個人，辦得少', D({ serve: 8, gate_auto: 1 }, { perf: 3 }), 'normal'],
  ['貴婦的狗、請警衛倒水、珮珮姐擋掉', D({ serve: 9, bully: 1, water: 1, cover: 1, errand: 2 }), 'normal'],
];
// 每一種好收場單獨演一次：日報一定列得出來，而且放對格。之後加劇本忘了寫 paper，這裡會擋
for (const x of ENDS) {
  const at = `${x.scene}.${x.at}`, p = paperOf(x); if (!PAPER.includes(p)) { fail(at, `paper「${p}」不認得`); continue; }
  if (x.nice && !x.paper) fail(at, '正向劇情的收場要寫 paper');
  if (x.nice && p === 'none' && /_(soft|happy|served|done|thinking|plan|quiet|caught)$/.test(x.outcome) && !['hit', 'leave'].includes(x.at)) fail(at, `收場是 ${x.outcome}，日報卻列不出來`, x.text);
  const r = play({ do: { serve: 1 }, scenes: [x] }), { help, nice } = sections(r.f), inHelp = help.some((t) => t.text.includes(x.text)), inNice = nice.some((t) => t.text.includes(x.text)); audit(at, r);
  if (inHelp !== ['caught', 'with', 'helped', 'done'].includes(p) || inNice !== ['kind_to_me', 'both'].includes(p)) fail(at, `paper 是 ${p}，日報放錯格`, x.text);
}
console.log(`對手戲收場 ${ENDS.length} 種（正向 ${ENDS.filter((x) => x.nice).length} 種）：日報列得出來 ${ENDS.filter((x) => paperOf(x) !== 'none').length} 種`);
const tally = (list) => ENDING_IDS.map((k) => { const n = list.filter((x) => x === k).length; return `${ENDINGS[k].title} ${n}（${(n / list.length * 100).toFixed(1)}%）`; }).join('　');
const got = [];
for (const [name, o, want] of CASES) {
  const r = play(o); got.push(r.key); if (r.key !== want) fail(name, `應該是 ${want}，選到 ${r.key}`, r.story); audit(name, r);
  if (process.env.SHOW) console.log(`【${ENDINGS[r.key].title}｜${grade(r.key, r.f)}】${name}\n　${r.story}\n　幫到：${sections(r.f).help.map((t) => `<${t.tag}>${t.text}`).join('；') || '—'}　對你好：${niceLine(r.f, sections(r.f).nice).join('；')}\n　下一班：${recall(r.key, r.f).map((x) => `${x.who}：${x.text}`).join(' / ')}`);
}
console.log(`指定班次 ${CASES.length} 種：${tally(got)}`);
for (const k of ENDING_IDS) if (!got.includes(k)) fail('比例', `拿不到「${ENDINGS[k].title}」`);

// 隨機班次：三種玩法各三分之一，次數範圍照十位模擬玩家和 shift-sim 的數字抓
let seed = 7; const R = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const r = (a, b) => a + Math.floor(R() * (b - a + 1)), p = (q) => (R() < q ? 1 : 0), N = +(process.argv[2] ?? 20000), runs = { 好人: [], 混合: [], 亂來: [] };
for (let i = 0; i < N; i++) {
  const how = ['好人', '混合', '亂來'][i % 3], wild = i % 3 === 2, mid = i % 3 === 1, chill = R() < 0.1;
  const x = { serve: wild ? r(0, 6) : r(7, 13), scam: wild ? p(0.4) : r(0, 2), cop_scam: p(wild ? 0.1 : 0.4), widow: p(0.15), nurse: p(0.15), grandma: p(0.15), mule: p(0.1), bully: p(0.3), fame: p(0.04), gift: p(0.3), cover: p(0.3), errand: wild ? 0 : r(0, 2), water: p(0.2),
    hit: wild ? r(4, 25) : mid ? r(0, 9) : 0, down: wild ? r(0, 5) : mid ? p(0.4) : 0, cry: wild ? p(0.3) : 0, film: wild ? p(0.35) + p(0.2) : mid ? p(0.2) : 0, viral: wild ? p(0.08) : 0, stamp: mid ? p(0.1) : 0,
    kill: wild ? r(0, 6) : mid ? p(0.12) : 0, shoot: wild ? r(0, 4) : 0, cop_gun: wild ? p(0.4) : 0, cop_you: wild ? r(0, 2) : mid ? p(0.2) : 0, cop_other: p(0.15), cop_late: p(0.1), patrol: p(0.3), raid: wild ? r(0, 3) : p(0.3),
    complain: wild ? r(0, 4) : mid ? p(0.5) : p(0.2), gate: p(0.08), gate_early: wild ? p(0.3) : 0, staff: wild ? p(0.2) : 0, cop_down: wild ? p(0.2) : 0, boba: p(0.1), letgo: p(0.1) + p(0.2) + (wild ? p(0.3) : 0), missed: mid ? r(0, 8) : r(0, 2), letgo_last: p(0.1), goat: p(0.15), alarm: p(0.1), gate_auto: p(0.3) + p(0.2), bite: r(0, 3), lost: p(0.08), found: p(0.4) };
  if (x.lost) x.found = 0; const luck = !x.lost && !x.found && p(0.3), j = chill ? 0 : wild ? p(0.45) + p(0.15) : mid ? p(0.05) : 0; if (chill) x.room = wild ? p(0.4) : 0; else x.arrest = j;
  x.boss = chill ? 0 : Math.min(4, x.complain + (wild ? 1 : 0));
  const forced = j >= 2 ? 'arrested' : R() < 0.03 ? 'quit' : x.boss >= 4 && R() < 0.7 ? 'fired' : undefined;
  if (luck && !forced) x.coin = 1;
  const q = play({ do: x, scenes: Array.from({ length: r(0, 3) }, () => ENDS[r(0, ENDS.length - 1)]), chill, forced, perf: r(0, 3), bossMood: r(15, 70), min: forced ? r(850, 935) : 930 }); runs[how].push(q.key); audit(`隨機 ${i}（${how}）`, q);
}
for (const [k, l] of Object.entries(runs)) console.log(`隨機 ${l.length} 班（${k}）：${tally(l)}`);
const all = Object.values(runs).flat(); for (const k of ENDING_IDS) if (!all.includes(k)) fail('隨機比例', `拿不到「${ENDINGS[k].title}」`);

// 日期和代號：全部以 115/12/10 為準
if (rocDate() !== '115.12.10') fail('日期', rocDate()); if (ENDING_IDS.join() !== Object.keys(ENDINGS).join()) fail('代號', 'ending-ids.js 和 endings.js 不一樣');
for (const f of fs.readdirSync('src', { recursive: true }).filter((x) => x.endsWith('.js'))) if (/115\/12\/21|12\/21/.test(fs.readFileSync(`src/${f}`, 'utf8'))) fail('日期', `${f} 還有寫死的 12/21`);
for (const [k, e] of Object.entries(ENDINGS)) if (!e.hint || e.hint.includes(e.title)) fail('提示', k);
console.log(bad ? `沒過：${bad} 個矛盾` : `通過：${CASES.length} 種指定班次、${N} 班隨機班次，內文和日報沒有矛盾`); process.exitCode = bad ? 1 : 0;
