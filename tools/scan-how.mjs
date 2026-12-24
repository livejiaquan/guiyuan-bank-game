// 掃過 src/data/scenes/ 全部劇本的 how（怎麼演），把裡面寫到的動作和道具歸類，數一數各出現幾句、幾段。
// node tools/scan-how.mjs            表
// node tools/scan-how.mjs 眼淚        那一類是哪幾句
import fs from 'node:fs';
const dir = new URL('../src/data/scenes/', import.meta.url);
export const KINDS = {
  鈔票: /鈔|現金|一疊|紅包|零錢|銅板|硬幣/, 撕紙貼紙: /撕|貼(在|到|上)|貼紙|便利貼|揉成/, 掉東西: /掉出|掉下|掉了|滑出|滾出|倒出|散|撒/, 遞東西: /遞|推過來|塞給|塞到|奉上|雙手|放(在|到)(櫃|桌|檯)|推回/, 收走: /收(回|走|起|進)|搶|抽走|拿走|摸走/,
  眼淚: /哭|淚|哽|紅了眼|眼眶|啜泣|擤/, 口水: /口水|噴/, 臉紅冒煙: /臉紅|漲紅|冒煙|臉色|青筋/, 手機: /手機|螢幕|滑|截圖|相簿/, 自拍直播: /自拍|直播|鏡頭|錄影|拍照|比讚|環景/, 電話: /電話|話筒|掛斷|聽筒/, 文件: /文件|單據|合約|罰單|信封|證件|身分證|存摺|名片|傳單|資料夾|板夾|便條|本子|清單|公文/, 印章: /印章|蓋章|印泥/,
  哨子: /哨/, 計算機: /計算機/, 狗: /狗|牠/, 神像: /神像|三太子|令旗|香|擲筊|符/, 食物飲料: /便當|雞排|飲料|奶茶|咖啡|糖|水杯|保溫|吸管|啃|咬|嚼|吃/, 筆: /筆/, 眼鏡墨鏡: /墨鏡|眼鏡/, 包包: /包包|皮包|公事包|行李|袋/, 嬰兒: /嬰|寶寶|小孩|孩子|奶/, 帽子衣服: /帽|外套|領帶|袖|背心|衣|扣子|口罩/,
  鞠躬道歉: /鞠躬|彎腰|道歉|陪笑/, 跑跳: /跑|衝|跳|小碎步/, 跳舞: /舞|扭|轉圈/, 拍桌: /拍桌|拍櫃|拍了|敲|捶|搥/, 指人: /指(著|向|到|回|了|你)|食指|手指/, 舉手投降: /舉手|舉起|舉高/, 攤手聳肩: /攤手|聳肩|兩手一攤/, 湊近: /湊|貼近|靠近|探|壓低|頂到|逼近|趴/, 轉頭: /轉頭|回頭|轉身|轉向|左右看|東張西望/, 咬耳朵: /耳朵|悄悄|氣音|掩嘴|遮/, 停頓僵住: /停|愣|僵|凍/, 擦汗: /汗/, 翻白眼嘆氣: /白眼|嘆/, 點頭搖頭: /點頭|搖頭/, 笑: /笑/, 吼: /吼|大喊|扯開|破音|爆/, 抱胸叉腰: /抱胸|叉腰|環胸|翹腳/, 肌肉: /肌|伏地|深蹲|伸展|熱身|捲/, 躺坐蹲跪: /躺|跪|蹲|坐(下|到|在)/, 拍肩: /拍肩|拍拍|摸頭|摟/, 數數扳指: /扳|數|比(出|了|個|三|二|一)|手勢/,
};
export const rows = [];
for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
  const s = JSON.parse(fs.readFileSync(new URL(f, dir))), id = f.slice(0, -5); if (!s.nodes) continue;
  const add = (at, l) => l.how && rows.push({ scene: id, at, id: l.id, who: l.who, act: l.act, how: l.how, text: l.text ?? l.say });
  for (const [k, n] of [...Object.entries(s.nodes), ['hit', s.hit], ['leave', s.leave]]) { for (const l of n?.lines ?? []) add(k, l); for (const c of n?.choices ?? []) add(k, { ...c, id: c.label }); }
}
if (process.argv[1]?.endsWith('scan-how.mjs')) {
  const only = process.argv[2];
  if (only === '其他') for (const r of rows.filter((r) => !Object.values(KINDS).some((re) => re.test(r.how)))) console.log(`${r.scene}/${r.id} ${r.who}：${r.how}`);
  else if (only) for (const r of rows.filter((r) => KINDS[only].test(r.how))) console.log(`${r.scene}/${r.id} ${r.who}｜${r.how}｜「${r.text}」`);
  else { console.log(`${new Set(rows.map((r) => r.scene)).size} 段、${rows.length} 句有寫怎麼演\n\n| 類別 | 句 | 段 |\n|---|---|---|`);
    for (const [k, L] of Object.entries(KINDS).map(([k, re]) => [k, rows.filter((r) => r.who !== 'you' && re.test(r.how))]).sort((a, b) => b[1].length - a[1].length)) console.log(`| ${k} | ${L.length} | ${new Set(L.map((r) => r.scene)).size} |`); }
}
