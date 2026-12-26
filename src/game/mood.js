// 每位客人現在的心情，和「這句話是什麼口氣」。他只能講跟現在心情合的話；要換心情，中間一定要發生過一件事。
// 做法參考 Hades（每個角色記得剛發生過什麼，挑最貼近的那句）、Left 4 Dead 的 response rules（講話前先查現在的狀況，條件不成立就不講）。
// 心情五種：calm 客氣　glad 感激　cross 不耐　mad 生氣　fear 害怕　sad 難過。口氣多一種 null（公事公辦，什麼心情都能講）。
// 只管客人；對手戲（sc_）有自己的劇本，不經過這裡。純資料加判斷，不 import 任何東西，tools/mood-test.mjs、mood-swaps.mjs 直接讀。

// ---------- 這句話是什麼口氣 ----------
const TONES = {
  // 一定是罵人、要告你的
  mad: /^(我要去別家|我要上網罵|我要打給金管會|叫你們(主管|經理)|叫你主管|主管(呢|不在)|我要(找|叫)你(們)?主管|你什麼意思|蛤？你現在是怎樣|你(、你)?丟我？|欸不是，你丟我|請問你剛剛是在丟|這是什麼服務|你蓋我臉上|打人喔|大家都有看到|我站不起來|欸你很過分|你看！你們行員|警衛！|你還丟|什麼爛服務|我來辦正事，你塞|我寫三遍了|就是他！|你過來！我等|我看到你剛剛怎麼|看什麼看|剛剛不是很|關你什麼事|你管我|這家銀行的人有問題|你們踢皮球|幹嘛拉鐵門|我不辦了|算了！我去別家)|報警|報案|驗傷|110|警察局|警察嗎|律師|公然侮辱|解約|存證|我們?經理出來|王經理|要客訴了|當證據|寫意見表|有小孩你還丟|這樣對老人家|還丟？|還這樣？|丟他幹嘛|被這樣丟|被便當|嚇到小孩|他丟我捏|我要告|滷汁[！啦]|會死人|不是這樣用的|廣播(我？|我捏|了我)|是他不對|匯錢回家的|了不起喔/,
  // 嫌、催、酸
  cross: /^(我等很久了|你們效率|別家|我的時間很寶貴|我跟你們經理|為什麼要|到底(好了|誰|叫誰)|喂！|喂？$|有人在嗎！|好啦，算你厲害|就說很快吧|早這樣不就|衛生紙兩包|看到沒，要這樣|繳卡費跟房租啦|買東西給家裡用的啦|上次 3 號|剛剛外面抽|小姐我趕高鐵|我不是計較|你們銀行|不可能！|密碼怎麼可能|我開個戶問|你們點鈔機|除戶謄本|你們美金|我後面還有事|這個要弄很久|你們電腦是不是|是卡在哪裡|唉……每次來|前面那個也沒|我在辦事|你們櫃檯可以吃|櫃檯可以喝|我在等|……你肚子在叫|肚子叫那麼|你嘴角有飯粒|便當好吃嗎|難道我還要|櫃臺憑什麼|我還沒辦完欸，你擺|欸欸欸，我的還沒好|欸，我還沒辦完|只是繳個費|櫃檯有人嗎？！|終於有人了|終於回來|你們是不是都在後面|你剛剛去哪|你到底要不要|你們也太嚴格|嘖|塗一下也不行|算了算了，(趕快|懶得)|哼|我趕時間|啊怎麼只有|每次就是你們|你一直點我|幹嘛？$|請你專心|我午休剩|我沒時間|退件？好好好|辦！都辦|早就跟你說|你們在踢|剛剛那個叫我來|2 號(又沒人|的人)|小姐？2 號|隔壁是空的|我辦到一半|喏，幫你撿回來|好啦好啦|……好啦好啦|算了，我(明天|去便利)|你要叫下一個|你在按什麼|我先的|我號碼比較|欸！還沒三點半|我要出去|我車停|那我在這裡辦|這樣廣播人家|傳票沾到了|這個章蓋錯|今天先放過|你等著|我是滑倒|手續費|……算了算了。你下次|超時了|再丟，|這間分行我記住|再丟一次也是|蓋我頭殼|靠……|……請問貴姓|我拍一下你的|這件(西裝|襯衫)|他說我寫錯|所以是哪裡錯|請在退件|這張沒有錯|唉唷！你這個人|這個我(沒收|會寫)|乾洗三百五|退件？我是|第二次。|我看我那幾筆|我等一下還要送|我記一下|重開傳票|蓋錯兩次|我叫我兒子|我去(對面|車上換)|不用了。我換|麻煩請襄理|我請我們老闆|請襄理|剛剛那張我還|我家人說你|你們主管在|你幹嘛敲|那是公司的存摺|你知道那本|買菜會員卡|喂？有沒有人)|問那麼多幹嘛|問東問西|不要多問|不用管，帳號|手腳快|打高爾夫|最刁難|不要擋我/,
  // 怕你
  fear: /^(你不要過來|欸你手上有沒有|……證件在這。你不要|我東西放這裡|我先講，你手|我很快，你不要丟|好好好我排好|好好好，我走|我站好了|嚇死(人|我)|我以為真的有|我心臟不好|趴下|我只是來刷存摺|我什麼都沒看到|你等一下不要廣播|你、你們都要害|我要客訴……算了我先走|好啦，我不講)/,
  // 委屈、難過、求你
  sad: /^(我爸過世留|對不起、對不起|這筆錢真的很重要|他說今天一定|……我今天已經|……算了。$|你、你為什麼|我做錯什麼|我、我哪裡寫錯|哎唷……你怎麼|我耳朵不好|不哭不哭|我們不辦了，回家|……我下次再來|不要再逼我|我只是要領我自己|那我明天再來|沒關係，我改天|我真的不能再等|拜託，可以快一點|我、我真的有點趕|還是我明天再來|那我等一下好了|好吧，我去旁邊|……我現在沒心情|我的本子|我回去問我兒子|我叫我媳婦|我明天再來好了|好，那我(改天|明天))/,
  // 客氣、溫暖、道謝
  nice: /^(謝謝|下次還找你|你慢慢來，我不趕|沒事沒事，我就|沒關係，你|我知道規定啦|今天人好多喔|不好意思，(我這個不急|請問)|我的事情很小|辛苦你們|我號碼牌捏到|你們中午有沒有|妹妹|拍謝拍謝|還沒吃(飯)?喔|餓了齁|多吃一點|喝慢一點|我包包有餅乾|我不急|慢慢吃|我單子放這邊|剛吃飽喔|你(還沒吃飯|嘴巴旁邊)|哈，肚子|看起來好好喝|剛剛那個人很誇張|你們這行也不|剛剛看你出去|少年仔|這個小姐是不是|好啊，看你年輕人|哎唷，原來|沒關係我自己撿|我可以先坐|請問……(這樣|有人)|是不是我哪裡|阿嬤|……對不起，我再|歹勢|接到了|欸，你是影片|欸你丟得|剛剛那個可以再|你還好嗎|你有沒有怎樣|有沒有怎樣|先坐下|你們 2 號最好|哇！|便當？謝啦|有啦有啦|警察先生辛苦|這個(排骨|章是要)|乖，還你)|謝謝你們/,
};
// 群組台詞（lines.json）
const GROUPS = [[/^cust_(leave_angry|hit|stamped)/, 'mad'], [/^cust_(angry|slam)|^cust_thanks_1/, 'cross'], [/^cust_(polite|calm|thanks)|^grandma_snack/, 'nice'], [/^cust_sad/, 'sad']];
export function toneOf(o) {
  const t = o.text ?? '';
  if (o.tone !== undefined) return o.tone; // 講的地方指定了：槍口下說「你慢慢來，我不趕」是在怕，不是客氣
  if (/_mad$/.test(o.speaker ?? '')) return 'mad'; // 罵人的那副嗓子
  for (const k of ['mad', 'fear', 'sad', 'nice', 'cross']) if (TONES[k].test(t)) return k;
  const g = o.group ? `${o.group}_${o.index ?? ''}` : o.key ?? '';
  return GROUPS.find(([re]) => re.test(g))?.[1] ?? null;
}

// ---------- 兩種口氣能不能接在一起 ----------
// 暖的（客氣、感激、難過）、衝的（不耐、生氣）、怕的：分在不同堆就是相反
const SIDE = { calm: 1, glad: 1, nice: 1, sad: 1, cross: 2, mad: 2, fear: 3 }, OF = { nice: 'calm', cross: 'cross', mad: 'mad', fear: 'fear', sad: 'sad' };
export const clash = (a, b) => !!a && !!b && SIDE[a] !== SIDE[b];
// 從 a 換到 b 要不要有原因。嚇完轉生氣是同一口氣，不用；其他換堆都要
export const turns = (a, b) => clash(a, b) && !(SIDE[a] === 3 && SIDE[b] === 2);

// ---------- 他心裡現在怎樣 ----------
const HOT = /聲音越來越大|理直氣壯|一臉不耐煩/, SAD = /眼眶|快哭/, CALM_DOWN = 40; // 嚇到以後，沒再出事幾秒才緩過來
const base = (e) => (!e || e.kind ? 'calm' : HOT.test(e.emo ?? '') ? 'cross' : SAD.test(e.emo ?? '') ? 'sad' : 'calm');
export const heartOf = (c) => ({ c, mood: base(c.event), ok: new Set(), t: -99, why: null, said: null });
// 第一句和臉色要是同一個人：開場白客氣的不會一臉要吵架，開場白在兇的不會笑得很客氣。被騙的人照事件寫的
export function tune(e, open) {
  if (!e || e.kind || e.scene || e.protected || !open) return e;
  const t = toneOf({ text: open }), hot = HOT.test(e.emo ?? '');
  return t === 'nice' && hot ? { ...e, emo: '客氣' } : t === 'cross' && !hot ? { ...e, emo: '一臉不耐煩' } : e;
}
// 發生了什麼 → [奧客, 日常的好人, 長輩和需要保護的人] 的心情（null 不變）, 接下來還容許哪幾堆口氣（講出一句有口氣的話就用掉了）
const HIT = [['mad', null, 'sad'], [1, 2, 3]], ANNOY = [['cross', null, null], [1, 2]], SOOTHE = [['cross', 'calm', 'calm'], [1]], SCARE = [['fear', 'fear', null], [1, 2, 3]];
const WHY = {
  throw: HIT, face: HIT, spray: HIT, rage: [['mad', 'mad', 'mad'], [2]], rude: [['mad', null, 'sad'], [1, 2]], mic: [['mad', null, 'sad'], [1, 2]], reject: [['mad', null, 'sad'], [1, 2]], snap: [['mad', 'mad', 'mad'], [2]],
  cold: ANNOY, idle: ANNOY, wait: ANNOY, away: ANNOY, call: ANNOY, poke: ANNOY, dm: [[null, null, null], [1, 2]], caught: [[null, null, null], [1, 2]], refuse: [[null, null, null], [1, 2]], hurt: [['sad', 'sad', 'sad'], [2]],
  aim: SCARE, shot: SCARE, scare: SCARE, saw: [[null, null, null], [2, 3]],
  sorry: SOOTHE, boss: SOOTHE, gift: SOOTHE, saved: SOOTHE, // 生氣以後要變客氣，只有這幾種
};
export function feel(s, person, why, mood) {
  const h = person?.heart, W = WHY[why]; if (!h) return;
  const e = h.c.event, kind = !e || e.protected || h.c.voice === 'grandma' ? 2 : e.kind ? 1 : 0, now = s.director?.now ?? 0;
  if (W) { h.mood = W[0][kind] ?? h.mood; for (const k of W[1]) h.ok.add(k); }
  if (mood) { h.mood = mood; if (!W) h.ok.clear(); }
  h.why = why; h.t = now;
}
function now(s, h) { const t = s.director.now; if (t < h.t) h.t = t; if (h.mood === 'fear' && t - h.t > CALM_DOWN) { h.mood = base(h.c.event); h.ok.clear(); } return h; } // 換班鐘會歸零

// 這句話說的那件事，今天真的發生過嗎
const ABOUT = [[/報警|110|報案/, (s) => !s.police?.present], [/不要丟我|剛剛那張我還|剛剛那個可以再|丟得很準|丟號碼牌|下次再丟/, (s, c) => c.hits > 0 || c.saw?.throw_hit || s.ledger.count('throw_hit') + s.ledger.count('hurt') > 0], [/剛剛那個人很誇張/, (s, c) => c.saw?.yelled], [/剛剛看你出去/, (s, c) => c.saw?.help]];
const about = (s, h, text) => ABOUT.every(([re, ok]) => !re.test(text) || ok(s, h.c));
export function fits(s, o, text = o.text) {
  const h = o.person?.heart; if (!h || o.scene || /^sc_/.test(o.key ?? '')) return true;
  now(s, h); const t = toneOf(text === o.text ? o : { ...o, text, group: null });
  if (o.flow === 'ask' && /關懷提問/.test(h.c.event?.cat ?? '') && h.mood !== 'fear') return true; // 「問用途」他怎麼答就是線索，不能換成「你再幫我看一下就好」
  if (o.open && h.c.event?.protected && h.mood !== 'fear') return true; // 被騙的、需要保護的人，開場那句照事件寫的講：他要辦什麼、哪裡怪都在裡面，換掉就判斷不出來
  return about(s, h, text ?? '') && (!turns(h.mood, t) || h.ok.has(SIDE[t]));
}
// 一定要講的（要辦什麼、你問了他要答）口氣不對：換成同樣意思、他現在講得出口的
const BUSY = ['算了算了，趕快幫我辦一辦啦。', '我後面還有事欸。', '這個要弄很久嗎？', '你到底要不要辦？', '我趕時間欸大哥。', '前面那個也沒辦這麼久。'], SHY = ['那個……可以先幫我嗎？很快的。', '拜託快一點，我真的趕時間。', '請問……這樣資料夠嗎？'];
const STEAD = { open: { 1: ['你慢慢來，我不趕。', '沒事沒事，我就領一下。', '我的事情很小，兩分鐘就好，不會耽誤後面的人。', '我號碼牌捏到都皺掉了，你看得懂嗎？麻煩你了喔。'], 2: BUSY, 3: SHY }, ask: { 1: ['啊我不知道啊，你幫我看。', '沒關係，你再幫我看一下就好。'], 2: ['買東西給家裡用的啦，沒問題就快點幫我蓋章！', '繳卡費跟房租啦，確認完了沒？手腳快一點好不好！', '問那麼多幹嘛？錢是我的又不是你的，金管會規定？金管會幾號你叫他跟我講！'], 3: ['啊我不知道啊，你幫我看。'] } };
export function stead(s, o) {
  const h = o.person?.heart, L = h && STEAD[o.flow === 'ask' ? 'ask' : 'open'][SIDE[h.mood]].filter((t) => s.spoken?.key(t, o) && (!/我就領一下/.test(t) || /提款|領/.test((s.svc?.customer === h.c && s.svc.paper?.biz) || (h.c.event?.biz ?? h.c.event?.title) || ''))); if (!L?.length) return null; // 來存錢的不會說「我就領一下」
  const l = s.director.fresh(L); return (l.length ? l : L)[Math.floor(Math.random() * (l.length || L.length))];
}
// 開場只是客套、沒講要辦什麼的那幾句：這一班已經有人講過了，就換一句還沒聽過的（兩位客人一字不差很怪）。講了要辦什麼的不換
const SMALL = ['辛苦你們了今天人這麼多，單子我有先寫好，你看哪裡要補章跟我說。', '不好意思，我這個不急，你先喝口水，等一下再幫我看就好。', '我的事情很小，兩分鐘就好，不會耽誤後面的人。', '今天人好多喔，你們有輪流去吃飯嗎？我這個簡單，慢慢來。', '我號碼牌捏到都皺掉了，你看得懂嗎？麻煩你了喔。', '你慢慢來，我不趕。'];
export function another(s, o) {
  if (!SMALL.includes(o.text) || !s.director?.heard.has(o.text)) return o.text;
  const l = SMALL.filter((t) => !s.director.heard.has(t) && s.spoken?.key(t, o)); return l.length ? l[Math.floor(Math.random() * l.length)] : o.text;
}
// 講出口以前的最後一關（talk/director.js）。回傳 false：這次不出聲，只做動作
export function gate(s, o) {
  if (fits(s, o)) return true;
  (s.hushed ??= []).push([o.person.heart.mood, o.text ?? o.group, o.person.heart.why]); // 測試看的
  const t = o.flow && stead(s, o); if (!t) return false;
  Object.assign(o, { text: t, group: null, key: undefined, mood: undefined }); const k = s.spoken.key(t, o); if (typeof k === 'string') o.key = k;
  return true;
}
// 真的講出口了：心情跟著那句話走，換口氣的機會用掉
export function spoke(s, o) {
  const h = o.person?.heart; if (!h || o.scene || /^sc_/.test(o.key ?? '')) return;
  const t = toneOf(o); if (!t) return;
  if (clash(h.mood, t) || t === 'mad') h.mood = OF[t];
  if (t === 'fear') h.t = Math.max(h.t, s.director.now);
  h.said = t; h.ok.clear();
}
// 對話框：怒吼的框只給怒吼的句子
const FRAME = { nice: 'polite', sad: 'plead', fear: 'scared', cross: 'angry' };
export function frame(o) {
  if (!o.person?.heart || o.scene) return o.mood;
  const t = toneOf(o); if (!/^(furious|angry|smug)$/.test(o.mood)) return t === 'cross' && /^(polite|cheerful)$/.test(o.mood) ? 'complain' : o.mood; // 酸你的話不要配客氣的臉
  return t === 'mad' ? o.mood : o.mood === 'smug' && t !== 'nice' ? 'smug' : FRAME[t] ?? 'angry';
}

// 對手戲（scene-play/play.js）演完，他是什麼心情。out 是劇本的結局代號
export const nice = (kind, out) => (/^(war|back)|angry|loud|chase/.test(out) ? 'mad' : /soft|happy|family|mother|hired/.test(out) ? 'glad' : /hurt|ashamed|lost/.test(out) ? 'sad' : kind !== 'nice' && /^win|ignored|shamed|hit|caught|ticket|grounded|fail/.test(out) ? 'cross' : 'calm');
