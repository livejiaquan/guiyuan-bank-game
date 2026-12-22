// 外場任務：離開櫃檯到大廳處理狀況。位置對應 scene/branch.js 的機台與座位。
// at = 人或機器站的位置；玩家走到附近（或手機直接點）就能處理。
// log = 處理完記在事件簿上的一句；miss = 沒人理會記的一句。畫面上不跳分數。
export const ERRANDS = [
  {
    id: 'grandma_pb', at: [-7.35, -5.9], face: -Math.PI / 2 + 0.5, // 自助補摺機（左牆最靠櫃檯那台）
    npc: { archetype: 'grandma', action: 'beg', expr: 'sad' },
    goal: '阿嬤補摺卡住了', long: '阿嬤在補摺機前卡住了，出去幫她', icon: '👵',
    line: ['阿嬤', '少年仔～這台機器怎麼都不吐出來，我的存摺被吃掉了啦……'],
    done: ['阿嬤', '哎唷，原來是放反了。你人真好，阿嬤等一下拿東西來給你。'],
    log: '出去幫阿嬤把放反的存摺翻過來，補摺機吐出來了', miss: '補摺機前的阿嬤等不到人幫忙，自己走了',
    canHit: false, thanks: true, kind: true,
  },
  {
    id: 'ticket_jam', at: [-5.6, -12.2], face: 0, // 取號機
    npc: null,
    goal: '取號機卡紙了', long: '取號機卡紙，大廳開始騷動了', icon: '🎫',
    line: ['警衛阿龍', '欸，3 號的，取號機又卡紙了啦，我手離不開門口。'],
    done: ['警衛阿龍', '……拍一下就好了？你比工程師還厲害。'],
    log: '出去把卡紙的取號機拍好了', miss: '取號機卡紙沒人處理，門口的人抽不到號碼',
    canHit: true, hitLog: '用東西丟取號機，它居然吐紙了',
  },
  {
    id: 'atm_scam', at: [-7.35, -8.5], face: -Math.PI / 2 + 0.4, // ATM
    npc: { archetype: 'student', action: 'phone', expr: 'shocked' },
    goal: 'ATM 前疑似詐騙', long: 'ATM 前有人邊講電話邊按，快去關心', icon: '📵',
    line: ['電話那頭', '同學你現在照我說的，按「其他服務」，再按「英文」，我幫你解除分期……'],
    done: ['你', 'ATM 不能解除分期付款，這是詐騙。先掛電話，我們打 165 問。'],
    log: 'ATM 前那位同學掛了電話，那筆錢沒有轉出去', miss: 'ATM 前那位同學照著電話按完了，沒人過去問',
    canHit: 'phone', hitLog: '把 ATM 前那位同學的手機丟掉，電話斷了，錢沒有轉出去', scam: true, kind: true,
  },
  {
    // 車手：領很久、一直換卡、盯著手機、口罩加安全帽。你過去關心，警衛通報，員警在門口攔人。
    id: 'atm_mule', at: [-7.35, -10], face: -Math.PI / 2, // ATM（中間那台）
    npc: { archetype: 'delivery', action: 'phone', expr: 'neutral' },
    goal: 'ATM 那個人領很久', long: 'ATM 前有人戴安全帽一直換卡領錢', icon: '🏧',
    line: ['警衛阿龍', '3 號的，ATM 那個戴安全帽的領快十分鐘了，一直換卡、一直看手機。你過去問一下。'],
    done: null, police: true,
    log: '', miss: 'ATM 前那個戴安全帽的領完走了，沒人過去問',
    canHit: 'flee',
  },
  {
    id: 'line_cutter', at: [-3.9, -11.3], face: 0.5, // 取號機旁邊
    npc: { archetype: 'uncle', action: 'angry_point', expr: 'angry' },
    goal: '有人吵著插隊', long: '有人在大廳吵著要插隊', icon: '😤',
    line: ['插隊大叔', '我只是問一下而已啦！一下下就好，讓我先辦！'],
    done: ['插隊大叔', '……好啦好啦，抽就抽。'],
    log: '出去請插隊的大叔去抽號碼牌', miss: '插隊的大叔沒人管，後面排隊的人開始抱怨',
    canHit: true, hitLog: '用號碼牌丟插隊的大叔，他摸摸鼻子去抽號了',
  },
];
