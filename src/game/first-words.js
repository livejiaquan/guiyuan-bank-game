import { feel } from './mood.js';
// 客人翻臉後的第一句：要讓人聽得出來他在氣什麼。第一句只從「他被怎樣了」那一組抽，第二句以後才回到 rage-lines.js、talk/swears.js 的一般罵法。
// 全部是已經錄好的句子，借別的表的；講之前再查一次這個人的聲音有沒有這句（tools/first-words-test.mjs 會列出來）。
// @ 開頭的是群組裡的句子，男女各一份。keep：他本來要講的那句已經對得上，就照講（配好的動作才不會白做）。
const WHAT = ['你什麼意思啊？', '蛤？你現在是怎樣？'], BOSS = ['我要找你主管喔！我真的會報警喔！', '叫你主管出來！小心我報警喔！'];
const RUDE_M = ['恕我直言，這個動作，非常白目。', '不是，你有事嗎？北七喔。', '靠北，現在銀行都玩這麼大喔？'], RUDE_F = ['你腦袋是裝三小！我要截圖存證！', '你很機車欸，我又沒惹你！'];
// top：前幾句是專門講這件事的，先用；都講過了才輪到後面什麼情況都能講的
export const FIRST = {
  // 被槍、刀、鞭子指著
  aim: { top: 9, say: ['欸欸欸我在錄了我在錄了。', '嚇死人喔！', '麻煩請你主管出來。不然我就直接報警。', '不好意思，我想請教，現在是在演哪一齣？', '靠北，現在銀行都玩這麼大喔？', '這是貴行的標準作業流程嗎？見鬼了。', '我的媽，今天是什麼日子啦。', ...BOSS, ...WHAT, ...RUDE_M.slice(0, 2), ...RUDE_F] },
  // 被滅火器噴
  spray: { top: 4, say: ['這個我不擦了，留著當證據。', '乾洗三百五。現金，現在。', '北七喔，我頭毛剛做好的捏！', '叫你們經理出來！我今天跟你沒完！', ...WHAT, ...BOSS, ...RUDE_M, ...RUDE_F] },
  // 被東西丟中
  throw: { say: ['@cust_hit_1', '你丟我？你現在是丟我嗎？', '欸不是，你丟我幹嘛啦！', '請問你剛剛是在丟客人嗎？', '警衛！這個行員拿東西丟我，都沒有人要管嗎？', '哼，下次再丟我試試看。', '丟啊！你再丟啊！', '你他媽的手很癢是不是！', '靠北啊！真的給我打下去！'],
    keep: /丟我|被這樣丟|拿東西丟|打人|會死人|我的頭|很痛|驗傷|腫起來|報案|傷害|用便當|被便當|滷汁|乾洗|送洗|襯衫|才買的/ },
  // 額頭被蓋章
  face: { top: 2, say: ['蓋我頭殼是啥意思？我又不是支票。', '叫你們經理出來！他蓋我頭啦！', ...WHAT, ...BOSS, '恕我直言，這個動作，非常白目。', '你腦袋是裝三小！我要截圖存證！'], keep: /蓋|額頭|退件|退貨|公然侮辱|當證據/ },
  // 被你兇
  rude: { top: 5, say: ['你剛剛那個是什麼態度？', '你再講一次，剛剛那句。', '你名牌轉過來，我看一下。', '你看著我，再講一次。', '……請問貴姓？員編幾號？', ...WHAT, '我要叫你們主管了喔。', '你很機車欸，我又沒惹你！', '不是，你有事嗎？北七喔。'] },
  // 他站在窗口，你頭也沒抬
  cold: { say: [...WHAT, '你剛剛那個是什麼態度？', '有人在嗎！', '櫃檯有人嗎？', '@cust_slam_1', '我在等欸！', '你到底要不要辦？'] },
  // 被全行廣播唸
  mic: { top: 6, say: ['廣播我？我存摺借你唸啦，唸大聲一點！', '個資。……你剛剛廣播了我的交易內容。', '各位你們聽聽看，他廣播我捏！有沒有天理？', '廣播不是這樣用的。你們內規第幾條有寫？', '你剛剛很大聲嘛，再大聲一點啊！', '我要報案，公然侮辱。', '你再講一次，剛剛那句。', ...WHAT], keep: /廣播(我|了我|報我|不是)/ },
  // 被晾著
  idle: { say: ['@cust_slam_0', '@cust_slam_1', '@cust_angry_1', '你到底要不要辦？', '我在等欸！', '我就站在這裡看你能多慢。', '你是在哈囉？我站到腳都痠了。', '靠腰，是要等到民國幾年？', '我看你不是在辦事，你是在孵蛋。', '蛤，三小啦，還沒好？'] },
};
const ACT = { '欸欸欸我在錄了我在錄了。': 'film', '你腦袋是裝三小！我要截圖存證！': 'film', '我要報案，公然侮辱。': 'phone', '你名牌轉過來，我看一下。': 'lean_in' }; // 沒寫的：指著你
const STILL = /^(idle|polite|sigh|peek|check_watch|arms_crossed|hands_hips|stunned)$/; // 手上沒別的事，才換成指著你
const LATE = 20; // 過了幾秒還輪不到他開口：不要再翻舊帳

// 他剛剛被怎樣了。同一件事只記一次：一直丟他，第二句以後就越罵越重
export function huff(s, c, by) {
  feel(s, c?.person, by);
  if (!c?.person || !FIRST[by] || c.huffed === by) return;
  c.huffed = by; c.person.huff = { by, c, t: s.director.now };
}

// 這個人要開口了（talk/director.js）。還沒講第一句的話，換成對得上的那一句。回傳 false：那一組都講完了，這次不出聲、只做動作
export function firstWords(s, o) {
  const p = o.person, h = p?.huff, D = s.director;
  if (!h || o.flow || /^sc_/.test(o.key ?? '') /* 對手戲有自己的台詞 */ || (o.first && !D.heard.has(o.text))) return true;
  if (D.now - h.t > LATE) { p.huff = null; return true; }
  const v = h.c.voice === 'f' ? 'f' : 'm', speaker = `${v}_mad`, { say, keep, top = 0 } = FIRST[h.by], M = s.voice.manifest;
  if (o.text && (keep?.test(o.text) || say.includes(o.text)) && !D.heard.has(o.text)) { o.spice = 0; o.first = h.by; return true; }
  const ready = (say) => D.fresh(say.map((t) => {
    if (t[0] === '@') { const key = `${t.slice(1)}_${v}`; return M[key]?.text ? { key, text: M[key].text } : null; }
    const key = s.spoken.key(t, { speaker }); return typeof key === 'string' ? { key, text: t } : null;
  }).filter(Boolean), (l) => l.text), best = ready(say.slice(0, top)), L = best.length ? best : ready(say);
  if (!L.length) { p.huff = null; return false; }
  Object.assign(o, L[Math.floor(Math.random() * L.length)], { first: h.by, group: null, spice: 0, speaker, mood: 'furious' });
  return true;
}
// 真的講出口了：臉色和動作跟上
export function firstSaid(o) {
  const p = o.person, h = p?.huff; if (!h || !o.first) return;
  p.huff = null; p.setExpression('furious');
  if (!h.c.path.length && !(h.c.sit > 0.5) && (ACT[o.text] || STILL.test(p.action ?? ''))) p.setAction(ACT[o.text] ?? 'angry_point');
}
