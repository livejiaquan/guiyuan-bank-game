// 荒唐事件的台詞：[誰的聲音, 句子]。聲音是 src/data/lines.json 的 voices；'mf' = 旁邊的客人，男女都錄。
// tools/extract_lines.mjs 會讀這張表去預錄語音，所以台詞一律寫在這裡，事件程式只拿鍵來用。
// 寫法：短、像真的臨櫃會講的話；不解釋笑點。
export const LINES = {
  robber: {
    shout: ['m', '搶劫！通通不要動！'],
    queue: ['mf', '排隊啦。'],
    queue2: ['mf', '大家都在等欸。'],
    guard: ['guard', '先生，先抽號碼牌。'],
    oh: ['m', '……喔。'],
    open: ['m', '搶劫。把錢交出來。'],
    open2: ['m', '影本我印好了。'],
    ask: ['m', '用途？就搶劫啊。'],
    paid: ['m', '……才八十七塊喔。'],
    reject: ['m', '還要影本喔？等我一下，我去印。'],
    reject2: ['m', '算了，我不搶了。'],
    bored: ['m', '等太久了啦，我去對面那家。'],
    cut: ['mf', '欸，他比我晚來欸。'],
    police1: ['police', '警察！誰是搶匪？'],
    me: ['m', '我。可是還沒到我。'],
    police2: ['police', '那你先辦，辦完跟我們走。'],
    police3: ['police', '辦好了？走。'],
    ok: ['m', '好。'],
    peipei: ['coworker', '他有抽號碼牌喔，要照順序。'],
  },
};

LINES.rocket = {
  start: ['coworker', '等一下，我計時。'],
  fast: ['coworker', '破紀錄了啦！'],
  ok: ['coworker', '還可以，襄理上次比你快。'],
  slow: ['coworker', '太慢了，我走路都比你快。'],
  fail: ['coworker', '沒到門口不算喔。'],
  guard: ['guard', '門口不能停椅子喔。'],
  boss: ['boss', '椅子用完記得推回去。'],
};

export const T = (key) => {
  const [g, k] = key.split('.');
  return LINES[g]?.[k]?.[1] ?? key;
};
