// 事件庫的每一筆實際上會由誰上場：{ e, voice }。同一筆可能男可能女，也可能被換成外送員，就各列一筆。
// 規則跟 src/game/crowd.js 的 Customer（who → 男女）和 recastDelivery（換成外送員）一樣，那邊改了這裡要跟著改。
const FEMALE = /阿嬤|阿姨|老闆娘|媽媽|會計姐|護理師/, MALE = /大叔|阿伯|大哥|大戶|老闆|業務/;
const DELIVERY_CATS = ['硬幣換鈔與現金', '存提匯款與票據', '奧客台詞與排隊', '證件印章與密碼'];
export function castings(events) {
  return events.flatMap((e) => {
    const voices = e.arch === 'grandma' ? ['grandma'] : e.look?.female ? ['f'] : FEMALE.test(e.who) ? ['f'] : MALE.test(e.who) ? ['m'] : ['m', 'f'];
    const recast = !e.protected && e.cas !== 'slipper' && !e.kind && ['student', 'uncle', 'office'].includes(e.arch) && DELIVERY_CATS.includes(e.cat) && !/眼眶|快哭/.test(e.emo ?? '');
    return [...voices.map((voice) => ({ e, voice })), ...(recast ? ['m', 'f'].map((voice) => ({ e: { ...e, arch: 'delivery', who: '外送員' }, voice })) : [])];
  });
}
