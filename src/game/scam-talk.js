// 正在被騙的客人：來領現金的、來匯款的、來解定存的、被「檢察官」交代不能講的，各講各的（stall.js、police.js、shift.js 用）。
// 只用錄好的句子。沒有剛好對得上的就用誰都能講的那幾句，不要拿領現金的台詞去配匯款的人。
// call／hello：錄音裡講的是「領比較大筆的現金」，只有真的來領現金的才用；其他的只聽到撥號聲，便利貼寫你跟派出所講了什麼。
const LATER = { m: ['沒關係，我改天再來。', '那我明天再來好了……', '……我下次再來。'], f: ['沒關係，我改天再來。', '那我明天再來好了……', '……我下次再來。'], grandma: ['我回去問我兒子。'] };
const NO_CASH = { ...LATER, m: ['那我不領了。……差一點。謝謝你們。', ...LATER.m], f: ['那我不領了。……差一點。謝謝你們。', ...LATER.f] };
const SETS = {
  cash: { cash: true, why: '要領一大筆現金', kept: '沒有領走', gone: '錢領走了', hung: [0, 1], back: [['cust_sad', 0], ['cust_polite', 1]], end: NO_CASH },
  fund: { why: '要把定存解掉', kept: '沒有解約', gone: '定存解掉了，錢也出去了', hung: [1], back: [['cust_sad', 0], ['cust_polite', 1]], end: LATER },
  law: { secret: true, home: true, why: '說有人叫他不能跟銀行講', kept: '沒有匯出去', gone: '錢匯出去了', hung: [1], back: [['cust_sad', 1], ['cust_sad', 0]], end: LATER }, // 假檢警、假綁架：對方拿家人嚇他，所以打回家先問人在不在
  wire: { why: '要匯一大筆錢', kept: '沒有匯出去', gone: '錢匯出去了', hung: [1], back: [['cust_sad', 1], ['cust_sad', 0]], end: LATER },
};
const BY_CASE = { reno: 'cash', fund: 'fund', hush: 'law', teacher: 'wire', friend: 'wire', tax: 'wire', parcel: 'wire', love: 'wire' };
export const scamKind = (e) => BY_CASE[e?.cas] ?? (/綁架|檢察官|警官|偵查/.test(`${e?.title ?? ''}${e?.open ?? ''}`) ? 'law' : /解約|定存/.test(e?.biz ?? '') ? 'fund' : /提款|領/.test(e?.biz ?? '') ? 'cash' : 'wire');
export const scamSet = (e) => SETS[scamKind(e)];
export const endOf = (e, voice) => { const l = scamSet(e).end; return l[voice] ?? l.f; };
