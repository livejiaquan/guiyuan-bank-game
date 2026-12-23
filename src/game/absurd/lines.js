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
    too: ['m', '……你也是來搶的？'],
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

LINES.goat = {
  guard: ['guard', '先生，羊也要抽號碼牌。'],
  kiosk: ['m', '這張不要吃。'],
  open: ['m', '牠要開戶。'],
  ask: ['m', '牠自己的錢啦，賣羊奶賺的。'],
  peipei: ['coworker', '牠有帶印章嗎？'],
  hoof: ['m', '蓋蹄印可以嗎？'],
  eat1: ['m', '啊，牠吃紙。'],
  eat2: ['m', '歹勢，我再寫一張。'],
  dm: ['boss', '有發出去就算一件。'],
  neighbor: ['mf', '欸！我的單子！'],
  loose: ['m', '小白！回來！'],
  sorry: ['m', '歹勢歹勢，牠平常很乖。'],
  done: ['m', '存摺給牠自己拿。'],
  reject: ['m', '牠只有耳標啦。好啦，回去補。'],
  bored: ['m', '等太久了，牠會餓。走了。'],
};

LINES.coins = {
  in: ['m', '我要存錢，三十萬。都一塊的。'],
  guard: ['guard', '先生，先抽號碼牌。'],
  oh: ['m', '……沒關係，都是一塊的，很好數。'],
  peipei: ['coworker', '這個算 3 號的喔。'],
  slip: ['guard', '小心地滑喔。'],
  open: ['m', '在地上那些，你幫我數一下。'],
  ask: ['m', '存小豬存的，存了三十年。'],
  time: ['mf', '請問現在幾點？'],
  lost: ['m', '你剛剛數到哪？'],
  done: ['m', '少一塊。沒關係，我找一下。'],
  w2: ['coworker', '一塊的喔？我手痛。'],
  reject: ['m', '換成大鈔再來喔？也是要先數啊。'],
  blow1: ['m', '欸欸欸！那是錢欸！'],
  blow2: ['m', '我的一塊！'],
  bored: ['m', '我自己撿比較快。……少三塊。'],
};

LINES.boba = {
  first: ['mf', '我是要領錢欸。'],
  sip: ['mf', '……微糖。'],
  free: ['mf', '那台有珍奶喔？'],
  guard: ['guard', '珍奶請排隊，領錢的走旁邊。'],
  slip: ['guard', '小心地滑喔。'],
  more: ['mf', '可以少冰嗎？'],
  next: ['mf', '換這台了，來來來。'],
  me: ['coworker', '幫我拿一杯，去冰。'],
  hotline: ['m', '珍奶的話，工程師馬上到。'],
  eng1: ['m', '甜度跑掉了。'],
  eng2: ['m', '好了，半糖。'],
  out: ['mf', '蛤，賣完了喔。'],
};

LINES.vault = {
  hear: ['coworker', '金庫怎麼有人在唱歌？'],
  hear2: ['coworker', '金庫怎麼有人在打呼？'],
  hear3: ['coworker', '那個金庫你先不要開喔。'],
  caught: ['boss', '我在盤點。'],
  sleep: ['boss', '業績……再五件……'],
  boxes: ['coworker', '那個是大家團購的啦！'],
  jam: ['coworker', '卡到蛋捲了，再推一下。'],
  shut: ['boss', '門帶上，謝謝。'],
  shut2: ['boss', '燈也關一下。'],
  thanks: ['coworker', '你什麼都沒看到喔。'],
  chorus: ['boss', '來，副歌你的。'],
  score: ['boss', '這台機器不準。'],
  five: ['boss', '再五分鐘就好。'],
  pay: ['coworker', '一箱三百五，記你帳上。'],
  count: ['boss', '剛剛在盤點。'],
  fan: ['mf', '唱得不錯欸。'],
  shh: ['mf', '噓，有人在睡覺。'],
  sale: ['announcer', '團購到貨，請到金庫領取。'],
  unpaid: ['coworker', '那個都還沒收錢啦！'],
  mine: ['coworker', '那些我下班就搬走。'],
};

LINES.temple = {
  open: ['m', '土地公要開戶。'],
  ask: ['m', '香油錢啦，放廟裡會被老鼠咬。'],
  neighbor: ['mf', '土地公好。'],
  peipei: ['coworker', '本人有到，可以辦啊。'],
  need: ['m', '祂不方便親簽，用擲筊可以嗎？'],
  one: ['m', '一個了，還要兩個。'],
  yes: ['m', '三個聖筊，祂同意了。'],
  laugh: ['m', '你條款唸太快，祂聽不懂。'],
  no: ['m', '祂說利息太低。'],
  card: ['m', '信用卡喔？我問祂。'],
  cardno: ['m', '祂說不用。'],
  turn: ['m', '你看，祂有在保佑。'],
  done: ['m', '存摺祂說放我這裡就好。'],
  reject: ['m', '生日喔？我回去問祂。'],
  bored: ['m', '祂說改天再來。'],
};

LINES.clock = {
  pull: ['boss', '還沒三點半，大家繼續。'],
  peipei: ['coworker', '剛剛不是已經二十九分了？'],
  cust: ['mf', '我的手錶是不是快了？'],
  dark: ['guard', '襄理，外面天快黑了。'],
  fine: ['boss', '好啦，差兩件算了。'],
  hey: ['boss', '欸，你動到鐘了。'],
  team: ['boss', '你也差兩件喔？'],
  broken: ['guard', '鐘壞了，那就下班了喔。'],
  no: ['boss', '我還差兩件啊。'],
};

export const T = (key) => {
  const [g, k] = key.split('.');
  return LINES[g]?.[k]?.[1] ?? key;
};
