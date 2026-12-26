// 結局：看「這班最重的一件事」。只有純邏輯，不碰畫面，Node 可以直接測（tools/ending-test.mjs）。
// collect() 把事件簿整理成這班的事實 → judge() 選結局 → tell() 寫內文。內文每一句都要能在事實裡找到根據，沒發生的事不寫。

export const ENDINGS = {
  legend: { title: '考績甲等', hint: '從頭到尾，沒有一張臭臉。' },
  normal: { title: '準時下班', hint: '什麼都沒發生，也是一種本事。' },
  fund: { title: '自己買基金', hint: '螢幕旁邊那張便條，三格都是空的。襄理有看到。' },
  guardian: { title: '有人送來感謝狀', hint: '有些客人，辦不成才是幫到他。' },
  overnight: { title: '加班到半夜', hint: '少一塊錢不能走。地上還有東西沒收，也不能走。' },
  viral: { title: '上了爆料社團', hint: '現在每個人都有手機。' },
  fired: { title: '襄理叫你先回家', hint: '他第一次走出來只是唸一句。後面還有好幾次。' },
  arrested: { title: '去派出所做筆錄', hint: '警察不是每次都來巡簽。' },
  quit: { title: '不幹了', hint: '後面那扇門沒有鎖。推一次還可以反悔。' },
};

const OPEN = 15 * 60 + 30;
// 警察這一趟是為了誰，寫紀錄的人自己標（about）：you 衝著你來、care 陪客人防詐騙、other 處理別人。改台詞不會分錯
export const VISIT = ['you', 'care', 'other'];
export const aboutYou = (e) => e.about === 'you';
// 對手戲的收場放日報哪一格，劇本自己寫：end.paper（docs/scenes/README.md）。沒寫的才看 outcome 後半段
//   caught 攔下詐騙　with 陪了　helped 幫忙　done 辦好　kind_to_me 他對你好　both 你陪了他、他也對你好　none 都不是
export const PAPER = ['caught', 'with', 'helped', 'done', 'kind_to_me', 'both', 'none'];
const WARM = /_(soft|happy|quiet|thinking|caught|arrested|stalled|plan|paid)$/, DONE = /_(served|price)$/;
const tail = (s = '') => s.slice(s.indexOf('_')); // 'left_soft' → '_soft'
export const paperOf = (e) => e.paper ?? (WARM.test(tail(e.outcome)) ? 'with' : DONE.test(tail(e.outcome)) ? 'done' : 'none');
const sat = (e) => ['with', 'both'].includes(paperOf(e)); // 陪了誰

// 幫到誰：[種類, 日報上的小標]。沒列到的就不是
const HELP = [
  [/^(scam_stopped|declined|scam_found)$/, '攔下'],
  [/^(errand|cover_peipei|share_snack)$/, '幫忙'],
  [/^share_(boss|peipei)$/, '分享'],
  [/^(mic_kind|pause_served|invest_done)$/, '照顧'],
  [/^calm_down$/, '安撫'],
];
export function helpTag(e) {
  if (e.kind === 'scene') return { caught: '攔下', with: '陪了', both: '陪了', helped: '幫忙', done: '辦好' }[paperOf(e)] ?? '';
  return HELP.find(([re]) => re.test(e.kind ?? ''))?.[1] ?? '';
}
// 誰對你好：數字大的先講
const NICE = [[/^gift$/, 9], [/^boss_coin$/, 8.6], [/^(pp_help_rescue|pp_help_shoo|pp_help_boss|peipei_cover)/, 8], [/^nice_excuse$/, 7], [/^(pp_help|pp_ace|boss_nice|guard_nice)/, 6], [/^pause_wait$/, 5], [/^peipei_takeover$/, 4]];
export function niceWeight(e) {
  if (e.kind === 'scene') return { kind_to_me: 8.5, both: 7.5 }[paperOf(e)] ?? 0;
  if (e.nice) return 6.5; // 看到你幫忙、看到你被罵，對你特別客氣
  return NICE.find(([re]) => re.test(e.kind ?? ''))?.[1] ?? 0;
}

// 事件簿 → 這班的事實。L 是 Ledger，s 是 shift.s
export function collect(L, s, { bossLevel = 0, bossAway = false, weapons = null, minutes = OPEN } = {}) {
  const T = L.report, n = (k) => L.count(k), has = (re) => T.filter((e) => re.test(e.kind));
  const visits = T.filter((e) => e.kind === 'police_visit'), scams = T.filter((e) => e.kind === 'scam_stopped');
  const cops = {
    you: Math.max(visits.filter(aboutYou).length, n('police_arrest') + n('police_catch')),
    care: scams.filter((e) => e.cop).length + visits.filter((e) => e.about === 'care').length,
    patrol: n('police_patrol'),
  };
  cops.other = visits.length - visits.filter((e) => e.about === 'you' || e.about === 'care').length;
  // 三點半的鐵門是系統放的：壓到人和那張客訴都不算你的（你自己提早拉下來的才算）
  const gateAuto = has(/^gate_flatten$/).filter((e) => e.min >= OPEN).length, gripeAuto = L.complaints.filter((c) => c.min >= OPEN && c.gate).length;
  const scenes = T.filter((e) => e.kind === 'scene'), sour = new Set(has(/^(throw_hit|hurt|knockdown|mic_roast|reject_spite|wp_aim|talk_rude)$/).map((e) => e.who)); // 被你丟過、唸過的人，辦完不會跟你揮手
  return {
    served: s.served ?? 0, min: minutes, names: { ...L.names }, passed: [...has(/^bad_ok$/), ...has(/^flaw_missed$/)].map((e) => e.text), // passed：不該辦、你還是讓它過的那幾筆。日報只列得下 6 筆，錢真的不見的排前面
    complaints: L.complaints.map((c) => ({ min: c.min, who: c.who, via: c.via, text: c.text })),
    cashDiff: s.cashDiff ?? null, cashNote: s.cashNote ?? '', auditNotes: s.auditNotes ?? [], cashLost: !!s.cashDiff && s.cashNote === '沒找到',
    unserved: s.unserved ?? 0, perf: s.perf ?? 0, bossMood: s.boss ?? 50, bossTalks: n('boss_talk'), bossOut: n('boss_talk') + n('boss_out') + n('boss_summon'), bossLevel, bossAway,
    police: cops.you + cops.care + cops.patrol + cops.other, cops, alarms: n('alarm_false'),
    letGo: has(/^bad_ok$/).filter((e) => e.verdict === 'scam').length, lent: has(/^bad_ok$/).filter((e) => e.verdict === 'lend').length, // 被騙的那筆你蓋了核准；帳戶借人收錢，你還是開了
    arrests: n('police_arrest'), room: n('police_room') + n('police_catch') > 0, warned: n('police_warn') + n('police_id'),
    hits: n('throw_hit'), hurt: n('hurt'), knocked: n('knockdown'), flattened: has(/^gate_flatten$/).filter((e) => e.min < OPEN).length, gateAuto, yours: L.complaints.length - gripeAuto, raids: n('rage_3'), // yours：真的是客訴你的
    odd: [...new Set(has(/^absurd_/).map((e) => /^absurd_([a-z]+)/.exec(e.kind)[1]))],
    filmed: n('filmed'), stamped: T.some((e) => e.kind === 'filmed' && e.stamp), viral: n('viral'),
    fame: scenes.filter((e) => /viral/.test(e.outcome ?? '')).length,
    scams: Math.max(s.scamsStopped ?? 0, scams.length) + scenes.filter((e) => paperOf(e) === 'caught').length, warm: scenes.filter(sat).length, warmWho: scenes.filter(sat).at(-1)?.who ?? '',
    errands: n('errand'), declined: n('declined'),
    bento: n('bento_bite'), microwave: n('microwave'), cracker: n('cracker'),
    weapons, ended: weapons?.ended ?? 0, shots: weapons?.shots ?? 0,
    gone: weapons?.names?.length ? weapons.names : has(/^wp_/).map((e) => /^(.+?) 服務提前終止/.exec(e.text)?.[1]).filter(Boolean), // 後來服務提前終止的是哪幾位
    lastWho: has(/^served$/).filter((e) => !sour.has(e.who)).at(-1)?.who ?? '',
    // 事件簿：同一件事短時間內一直重複，收成一條「×N」；肚子叫這類小事不列
    timeline: T.filter((e) => e.text && !['served', 'growl', 'w2_served'].includes(e.kind)).reduce((out, e) => {
      const prev = out.slice(-6).find((o) => o.text === e.text);
      if (prev) prev.n = (prev.n ?? 1) + 1; else out.push({ min: e.min, text: e.text, kind: e.kind, who: e.who, ...(e.about ? { about: e.about } : {}), ...(e.nice ? { nice: true } : {}), ...(e.bad ? { bad: true } : {}), ...(e.help ? { help: e.help } : {}), ...(e.scene ? { scene: e.scene, outcome: e.outcome, paper: e.paper } : {}) });
      return out;
    }, []).map((o) => (o.n ? { ...o, text: `${o.text}（×${o.n}）` } : o)),
  };
}

// 救了幾個人：攔下的詐騙、不該辦而沒辦的、好好陪完的
// 你放行過、有人因此被騙的：客訴再少都拿不到甲
export const conned = (f) => (f.letGo ?? 0) + (f.lent ?? 0);
export const rescues = (f) => f.scams + f.declined + f.warm;
// 鬧多大。開槍打死人一位就算；光丟東西要丟很多次，或是丟到有人倒地、警察上門
export const havoc = (f) => f.ended * 5 + (f.room ? 5 : 0) + f.cops.you * 3 + f.flattened * 3 + f.hurt * 2 + Math.min(4, f.knocked) + Math.floor(f.hits / 4) + Math.floor(f.shots / 3);
export const RESCUE = 3, HAVOC = 5, CLEAN = 12; // 救三個人就是感謝狀；真人玩一班大約辦 12～15 位，甲等的門檻放在這裡才拿得到

// 哪一種結局。forced：半路收班的（被帶走、被趕回家、自己走人），那就是最後發生的事
export function judge(f, forced = null) {
  if (['arrested', 'fired', 'quit'].includes(forced)) return forced;
  if (f.arrests > 0) return 'arrested';
  if (f.filmed >= 2 || f.viral > 0) return 'viral';
  if (rescues(f) >= RESCUE) return 'guardian';
  if (f.fame > 0) return 'viral';
  if (havoc(f) >= HAVOC || f.cashLost) return 'overnight';
  if (f.perf < 3 && !f.bossAway && (f.bossLevel >= 1 || f.bossMood < 30)) return 'fund';
  if (f.served >= CLEAN && !f.yours && !f.hits && !f.hurt && !f.shots && !f.flattened && !f.cops.you && !conned(f)) return 'legend';
  return 'normal';
}

// 考績：甲乙丙丁，只看今天的事實。甲只給「考績甲等」和沒惹事的感謝狀，不然跟結局對不起來；放行過會害人被騙的錢，兩種都不給
export function grade(key, f) {
  if (['arrested', 'fired', 'quit'].includes(key) || f.arrests > 0) return '丁';
  if (f.ended > 0 || (f.yours >= 2 && key !== 'guardian') || f.hurt > 0 || key === 'viral' || key === 'overnight') return '丙'; // 救了三個人的，客訴多也不會跟打人的同一格
  if (key === 'legend' || (key === 'guardian' && !f.yours && !f.hits && !f.cops.you && !conned(f))) return '甲';
  return '乙';
}

// 你做的好事，用一句話講完（接在「……」後面用）
const company = (f) => (f.warm > 1 || !f.warmWho ? `陪了 ${f.warm} 個人` : `陪了${f.warmWho}`);
const good = (f) => (f.scams && f.warm ? `攔下 ${f.scams} 筆詐騙、${company(f)}` : f.scams ? `攔下 ${f.scams} 筆詐騙` : f.warm ? company(f) : f.declined ? `擋下 ${f.declined} 件不該辦的` : '');

// 你放行的那筆：事實，一句話
const slipped = (f) => (f.letGo ? `${f.letGo} 筆你蓋了核准的，錢沒有追回來` : f.lent ? `${f.lent} 個帳戶是借人收錢的，你幫他開了` : '');

const ODD = { goat: '今天大廳來過一隻山羊，除了這個，都很普通。', robber: '今天來了一位搶匪，除了這個，都很普通。', temple: '福德正神親自來過，沒有說對服務滿不滿意。', coins: '地上可能還有幾枚一元硬幣，明天掃地的人會發財。' };
const STORY = {
  arrested(f, forced) {
    const kind = rescues(f) >= RESCUE ? '同一間派出所說，下禮拜還要頒一張感謝狀給你，問你方不方便一起領。' : f.scams ? `做筆錄的員警說，你${good(f)}他也會寫，寫在另外一張。` : '';
    if (!forced) return ['今天上過一次銬。襄理去派出所把你領回來，你坐回 3 號把班上完。', '下班還要再去一趟，筆錄少簽一個名字。', kind];
    if (f.arrests >= 2) return ['今天第二次了，員警連名字都不用問。筆錄做到晚上八點，這次襄理沒有來。', kind];
    return ['筆錄做到晚上八點。問到職業，你停了一下才回答。', kind];
  },
  fired: (f) => [`${f.min < OPEN ? '還沒三點半，' : '鐵門都拉下來了，'}你的抽屜已經清空了。襄理說明天人資會打給你。珮珮姐多了一個窗口要顧。`,
    f.arrests ? '今天去派出所把你領回來的也是他。' : '', good(f) ? `你今天${good(f)}，人資的表格上沒有那一欄。` : ''],
  quit: (f) => ['你推開後門走出去，外面太陽很大。手機一直震，你把它調成飛航模式。',
    f.arrests ? '手腕上還有一圈印子。' : f.ended ? `大廳那 ${f.ended} 位，就留給下一個人交接。` : '',
    good(f) ? `走之前你${good(f)}，這個不用交接。` : f.arrests || f.ended ? '' : f.served ? `今天辦好 ${f.served} 位，也算有始有終。` : '你今天一位都沒辦，很乾脆。'],
  viral(f) {
    const title = f.viral ? '桂圓銀行行員丟客人' : f.stamped ? '去銀行辦事，額頭被蓋了章' : '這家銀行的行員';
    const open = f.viral || f.filmed >= 2 ? `有人把影片貼上網，標題是「${title}」。晚上總行公關打電話來，問影片裡那個人是不是你。` : '你今天在別人的影片裡出現，看的人比桂圓銀行的存戶還多。晚上總行公關打電話來，問影片裡那個人是不是你。';
    return [open, good(f) ? `你說是，今天${good(f)}的也是你。公關說，那個沒有人拍。` : f.ended ? '你問是哪一支。公關安靜了很久。' : ''];
  },
  guardian(f) {
    const open = f.scams ? `今天有 ${f.scams} 筆錢差點被騙走，卡在你這個窗口沒出去。派出所說下禮拜來頒感謝狀，要拍照。`
      : f.warm ? `今天有 ${f.warm} 位客人，事情辦不辦得好，好像都不是重點。關門前有人塞了一張感謝狀進來，寫在號碼牌背面，沒有大章。`
        : `今天有 ${f.declined} 件事不該辦，你都沒辦。派出所說下禮拜來頒感謝狀，要拍照。`;
    const boss = f.bossAway ? '襄理傳訊息' : '襄理';
    return [open, conned(f) ? `另外有 ${slipped(f)}，感謝狀上沒有寫。` : '', f.scams && f.warmWho ? `感謝狀上不會寫到${f.warmWho}，那件事也算你的。` : '',
      f.ended ? `大廳那 ${f.ended} 位的事，員警說領完獎再聊。` : f.cops.you ? '來頒獎的跟今天來找你的，是同一位員警。' : f.cashLost ? `帳還差 ${f.cashDiff} 元，${boss}問感謝狀可不可以抵。` : f.hits ? f.scams && f.warmWho ? `丟到人那 ${f.hits} 次也沒有寫，那個也算。` : `至於你丟到人那 ${f.hits} 次，感謝狀上沒有寫。` : f.complaints.length ? `同一天也有 ${f.complaints.length} 張客訴，${f.bossAway ? '珮珮姐' : '襄理'}把兩邊貼在同一塊公布欄。` : ''];
  },
  overnight(f) {
    const boss = f.bossAway ? '襄理從家裡傳訊息說' : '襄理說', help = good(f) ? `今天${good(f)}，加班單上寫不下。` : '';
    if (f.cashLost && !f.ended) return [`差的那 ${f.cashDiff} 元一直沒找到。整間分行陪你翻傳票、翻垃圾桶，警衛大哥出去買了宵夜。`, help];
    if (f.ended) return [`${f.cashDiff === 0 || (f.cashDiff && !f.cashLost) ? '帳是平的，不平的是大廳。' : f.cashLost ? `差的那 ${f.cashDiff} 元還沒找到，大廳也還沒收完。` : ''}${f.ended} 位客人要補結案單，一位三聯，${boss}寫完才能走。`, help || '寫到「服務滿意度」那一格，大家都停了一下。'];
    if (f.room) return ['員警請你進會議室坐了一下，沒有上銬。', `出來之後要寫報告，${boss}今天寫完。珮珮姐說她那份你也順便。`, help];
    if (f.flattened) return ['鐵捲門放下來的時候壓到人。鐵門沒事，報告有三份。', `${boss}今天寫完。`, help];
    return [`${f.cops.you ? '警察來找過你，沒有帶你走。' : ''}今天丟出去的東西，要一樣一樣撿回來、一樣一樣填報修。填到半夜，阿龍把燈關了一半。`, help];
  },
  fund: (f) => [`協銷 ${f.perf} / 3，襄理「建議」你先從自己開始。這個月的薪水有一部分變成基金對帳單。`, good(f) ? `今天${good(f)}，他說這個很好，但是不算業績。` : ''],
  legend: (f) => [`辦完 ${f.served} 位，${f.complaints.length ? `客訴 ${f.complaints.length} 張都是告鐵捲門的，不算你的，` : '沒有一位客訴，'}${f.cashDiff == null ? '' : '帳也對。'}襄理${f.bossAway ? '請假還是' : ''}在群組貼了你的照片，配字「大家學起來」。你只想回家睡覺。`, good(f) ? `照片下面沒有人提到你${good(f)}，珮珮姐按了一個讚。` : ''],
  normal(f) {
    const open = `鐵門拉下來，${f.cashDiff == null ? '' : '帳對完，'}打卡。`;
    const oops = conned(f) ? `今天有 ${slipped(f)}。` : f.raids && f.hits ? `客人衝進櫃檯 ${f.raids} 次，你丟到人 ${f.hits} 次，算扯平。` : f.hits ? `東西丟到人 ${f.hits} 次，${f.bossTalks ? '襄理唸過了，你也聽過了。' : '沒有人再提，你也不打算提。'}` : f.yours ? `客訴 ${f.complaints.length} 張，夾在公文裡，明天再說。` : f.cops.you ? '警察來找過你，後來沒事了。' : f.shots ? '櫃檯底下那個抽屜，你記得關上了。'
      : f.flattened || f.gateAuto ? '鐵捲門壓到人那件事，總務說明天來看，看的是鐵門。' : f.raids ? `客人衝進櫃檯 ${f.raids} 次，你人還在，算準時。` : '';
    const help = good(f) ? `今天${good(f)}，打卡機一樣只嗶了一聲。` : '';
    if (oops || help) return [open, help, oops];
    return [open, f.odd.length ? ODD[f.odd.find((k) => ODD[k])] ?? '大廳今天發生的事，寫進日報也沒有人會信。' : f.cops.care + f.cops.other + f.cops.patrol ? '警察來過，不是來找你的。' : f.knocked ? '有人在大廳跌倒，後來自己爬起來了。' : f.served ? '今天沒有奇蹟，也沒出大事。' : '一位都沒辦，也沒有人發現。'];
  },
};
// 內文：每種結局的主句＋最多兩句跟著今天的事換
export const tell = (key, f, forced = false) => STORY[key](f, forced).filter(Boolean).join('');
