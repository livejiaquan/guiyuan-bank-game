// 防身用品的資料表：要加新武器，在 WEAPONS 多寫一筆就好（抽屜、R 切換、紅鍵的字、準星、日報名稱都會自己跟上）。
// 抽屜和 R 切換的順序就是這張表的順序。
//
// 必填
//   name 名稱、verb 紅鍵上的字、mode 怎麼用：'lash' 甩出去／'stab' 近身捅／'gun' 射出去（對應 weapons.js 的 #lash／#stab／#shoot，
//        全新的玩法就在那裡多寫一個方法，fire() 多一行）
//   cd 兩下之間最短間隔（秒）、draw 拔出來要幾秒、reach 打得到多遠（公尺）、dmg 一下扣幾格（客人 2 格）、power 交給倒地系統的力道
//   snd [聲音, 音量]、shake [秒, 幅度]、punch 鏡頭推一下、spray 噴幾張鈔票紙屑、jam 對著弱勢客人時的提示
//   tray 抽屜裡的大小和前後位置、build() 模型（-Z 是槍口／刀尖，原點在握把；userData.muzzle = 前端的位置）
// 選填
//   melee 近戰（隔著櫃檯也打得到，不看場景）、tame 不會死人（只會跳起來、站好）、loud 很大聲（全大廳都嚇到）
//   head 打頭扣幾格、stop 頓格秒數、kick 後座力、mag 一個彈匣幾發、plan(缺幾發) 換彈的分段：總共幾秒、第幾秒做什麼、reloadText 第一次換彈的提示、
//   perShell 一顆一顆裝（裝到一半可以直接開火）、pumpAt 開火後幾秒拉護木、
//   shell 每發退一枚硬幣、pellets／spread 一次幾發和散開多少、near 這個距離內一槍倒並打飛（再遠只算一格）、flash 槍口火光大小、settle、tilt、aim 後座力怎麼收、槍口翹多高、視角跟著抬多少 後座力多快回來、tilt 後座力槍口揚多高
import { buildWhip, buildKnife, buildPistol, buildShotgun } from './weapon-models.js';
export { mat, box } from './weapon-models.js';

export const WEAPONS = {
  whip: {
    name: '小皮鞭', verb: '抽', mode: 'lash', melee: true, tame: true, cd: 0.24, draw: 0.18, reach: 3.6, dmg: 0, power: 0.7,
    snd: ['wp_whip', 1], shake: [0.06, 0.006], jam: '這位不能打。皮鞭自己打結了', tray: { scale: 0.45, z: 0.1 }, build: buildWhip,
  },
  knife: {
    name: '拆信刀', verb: '捅', mode: 'stab', melee: true, cd: 0.5, draw: 0.18, reach: 2.8, dmg: 1, power: 1,
    snd: ['wp_stab', 1], shake: [0.12, 0.02], punch: 1.4, stop: 0.09, spray: 4, jam: '這位不能打。拆信刀自己彎掉了', tray: { scale: 0.85, z: 0.06 }, build: buildKnife,
  },
  pistol: {
    name: '手槍', verb: '開槍', mode: 'gun', loud: true, cd: 0.3, draw: 0.24, reach: 40, dmg: 1, head: 2, power: 1.3, mag: 8, kick: 0.05,
    snd: ['wp_shot', 1], shake: [0.09, 0.0175], punch: 1.1, stop: 0.07, spray: 6, flash: 0.26, hitFlash: 0.34, shell: true, settle: 8, tilt: 0.2, aim: 0.5,
    // 換彈的時間點對音效組的檔：退彈匣 0 秒、裝上去 0.65 秒（這時候子彈才算補滿）、拉滑套 1.4 秒
    plan: () => ({ sec: 1.6, cues: [[0, 'out'], [0.65, 'in'], [1.4, 'slide']] }), reloadText: '換彈：塞一捲 50 元硬幣進去',
    jam: '這位不能打。槍自己卡彈了', tray: { scale: 0.85, z: 0.06 }, build: buildPistol,
  },
  shotgun: {
    name: '霰彈槍', verb: '開槍', mode: 'gun', loud: true, cd: 1.1, draw: 0.36, reach: 20, dmg: 2, head: 2, power: 2.4, mag: 2, kick: 0.13, pellets: 8, spread: 0.075, near: 9,
    snd: ['wp_boom', 1.2], shake: [0.22, 0.0455], punch: 3.2, stop: 0.11, spray: 12, flash: 0.4, hitFlash: 0.5, settle: 4, tilt: 0.26, aim: 0.9,
    // 一次塞一顆，塞進去那一顆就算數；最後拉一下護木。每開一槍也要拉一下（pumpAt 秒後）
    pumpAt: 0.6, perShell: true, plan: (n) => { const shells = Array.from({ length: n }, (_, i) => 0.4 + i * 0.45), pump = shells[n - 1] + 0.3; return { sec: pump + 0.6, shells, pump, cues: [...shells.map((t) => [t, 'shell']), [pump, 'pump']] }; }, reloadText: '換彈：一次塞一顆桂圓乾',
    jam: '這位不能打。槍自己卡彈了', tray: { scale: 0.42, z: 0.11 }, build: buildShotgun,
  },
};
export const ORDER = Object.keys(WEAPONS);

export function makeModels() {
  const all = Object.fromEntries(ORDER.map((k) => [k, WEAPONS[k].build()]));
  return all;
}
