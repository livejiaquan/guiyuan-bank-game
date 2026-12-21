// 外場任務：叫號之間，大廳偶爾出狀況，要走出櫃檯（右邊員工通道）去處理。
// at：人站的位置或機器的位置 [x, z]（座標對照 src/scene/branch.js）。npc：要生出來的人，null 表示是機器出狀況。
// canHit：可不可以拿東西丟（只限奧客行為與詐團電話；阿嬤不行）。
export const ERRANDS = [
  {
    id: 'grandma_pb', at: [-7.35, -5.9], face: -Math.PI / 2 + 0.5, // 自助補摺機（左牆最靠櫃檯那台）
    npc: { archetype: 'grandma', action: 'beg', expr: 'sad' },
    goal: '阿嬤補摺卡住了', long: '阿嬤在補摺機前卡住了，出去幫她', icon: '👵',
    line: ['阿嬤', '少年仔～這台機器怎麼都不吐出來，我的存摺被吃掉了啦……'],
    done: ['阿嬤', '哎唷你人真好！這顆糖給你吃，不要跟別人說喔。'],
    toast: '存摺放反了，翻過來就好（理智 +8）', fx: { san: 8, conscience: 4 }, score: 150, canHit: false,
  },
  {
    id: 'ticket_jam', at: [-5.6, -12.2], face: 0, // 取號機
    npc: null,
    goal: '叫號機卡紙了', long: '叫號機卡紙，大廳開始騷動了', icon: '🎫',
    line: ['警衛阿龍', '欸，3 號的，叫號機又卡紙了啦，我手離不開門口。'],
    done: ['警衛阿龍', '……拍一下就好了？你比工程師還厲害。'],
    toast: '台式維修：側面拍兩下（理智 +3）', fx: { san: 3, boss: 2 }, score: 100, canHit: true,
  },
  {
    id: 'atm_scam', at: [-7.35, -8.5], face: -Math.PI / 2 + 0.4, // ATM
    npc: { archetype: 'student', action: 'phone', expr: 'shocked' },
    goal: 'ATM 前疑似詐騙', long: 'ATM 前有人邊講電話邊按，快去關心', icon: '📵',
    line: ['電話那頭', '同學你現在照我說的，按「其他服務」，再按「英文」，我幫你解除分期……'],
    done: ['你', 'ATM 不能解除分期付款，這是詐騙。先掛電話，我們打 165 問。'],
    toast: '一聽、二掛、三查證：攔下一筆 ATM 詐騙', fx: { conscience: 10, san: 4 }, score: 300, canHit: 'phone', scam: true,
  },
  {
    id: 'line_cutter', at: [-3.9, -11.3], face: 0.5, // 取號機旁邊
    npc: { archetype: 'uncle', action: 'angry_point', expr: 'angry' },
    goal: '有人吵著插隊', long: '有人在大廳吵著要插隊', icon: '😤',
    line: ['插隊大叔', '我只是問一下而已啦！一下下就好，讓我先辦！'],
    done: ['插隊大叔', '……好啦好啦，抽就抽。'],
    toast: '請他抽號碼牌，大廳鼓掌（客訴 -3）', fx: { complaint_risk: -3, boss: 3 }, score: 120, canHit: true,
    fantasy: '號碼牌，請收下：後面排隊', fantasyFx: { san: 8, fun: 14, complaint_risk: 3 },
  },
];
