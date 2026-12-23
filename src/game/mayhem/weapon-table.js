// 防身用品的資料表：要加新武器，在 WEAPONS 多寫一筆就好（抽屜、R 切換、紅鍵的字、準星、日報名稱都會自己跟上）。
// 抽屜和 R 切換的順序就是這張表的順序。
//
// 必填
//   name 名稱、verb 紅鍵上的字、mode 怎麼用：'lash' 甩出去／'stab' 近身捅／'gun' 射出去（對應 weapons.js 的 #lash／#stab／#shoot，
//        全新的玩法就在那裡多寫一個方法，fire() 多一行）
//   cd 兩下之間最短間隔（秒）、reach 打得到多遠（公尺）、dmg 一下扣幾格（客人 2 格）、power 交給倒地系統的力道
//   snd [聲音, 音量]、shake [秒, 幅度]、punch 鏡頭推一下、spray 噴幾張鈔票紙屑、jam 對著弱勢客人時的提示
//   tray 抽屜裡的大小和前後位置、build() 模型（-Z 是槍口／刀尖，原點在握把；userData.muzzle = 前端的位置）
// 選填
//   melee 近戰（隔著櫃檯也打得到，不看場景）、tame 不會死人（只會跳起來、站好）、loud 很大聲（全大廳都嚇到）
//   head 打頭扣幾格、stop 頓格秒數、kick 後座力、mag 一個彈匣幾發、reload 換彈幾秒、reloadText 第一次換彈的提示、reloadDrop 換彈掉什麼、
//   shell 每發退一枚硬幣、pellets／spread 一次幾發和散開多少、near 這個距離內一槍倒並打飛（再遠只算一格）、flash 槍口火光大小、both 兩隻手拿、settle 後座力多快回來、tilt 後座力槍口揚多高
import * as THREE from 'three';

export const mat = (color, rough = 0.5, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
export const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
const cyl = (r1, r2, len, m, x = 0, y = 0, z = 0, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); return o; };
let mats = null;
const M = () => mats ??= { steel: mat(0x3a3f45, 0.35, 0.7), green: mat(0x1f7a55, 0.55), white: mat(0xf2f0e8, 0.5), brass: mat(0xd4af37, 0.3, 0.8), wood: mat(0x8a5a33, 0.6), red: mat(0xc22a22, 0.5), dark: mat(0x23262a, 0.6) };

export const WEAPONS = {
  whip: {
    name: '小皮鞭', verb: '抽', mode: 'lash', melee: true, tame: true, cd: 0.24, reach: 3.6, dmg: 0, power: 0.7,
    snd: ['wp_whip', 1], shake: [0.06, 0.006], jam: '皮鞭打結了，解開中…', tray: { scale: 0.45, z: 0.1 }, build: buildWhip,
  },
  knife: {
    name: '拆信刀', verb: '捅', mode: 'stab', melee: true, cd: 0.5, reach: 2.8, dmg: 1, power: 1,
    snd: ['wp_stab', 1], shake: [0.12, 0.02], punch: 1.4, stop: 0.09, spray: 4, jam: '拆信刀彎掉了，扳回來中…', tray: { scale: 0.85, z: 0.06 }, build: buildKnife,
  },
  pistol: {
    name: '手槍', verb: '開槍', mode: 'gun', loud: true, cd: 0.3, reach: 40, dmg: 1, head: 2, power: 1.3, mag: 8, reload: 1.5, kick: 0.05,
    snd: ['wp_shot', 1], shake: [0.09, 0.0175], punch: 1.1, stop: 0.07, spray: 6, flash: 0.26, hitFlash: 0.34, shell: true, settle: 7, tilt: 0.35, aim: 0.5,
    reloadText: '換彈：塞一捲 50 元硬幣進去', reloadSnd: 'coin_spill', reloadDrop: [1, 'sheet', { pool: 'sheet', color: 0xe9dcc0 }],
    jam: '卡彈了。（槍口不肯對著他）', tray: { scale: 0.85, z: 0.06 }, build: buildPistol,
  },
  shotgun: {
    name: '霰彈槍', verb: '開槍', mode: 'gun', loud: true, cd: 1.1, reach: 20, dmg: 2, head: 2, power: 2.4, mag: 2, reload: 1.9, kick: 0.13, pellets: 8, spread: 0.075, near: 9,
    snd: ['wp_boom', 1.2], shake: [0.22, 0.0455], punch: 3.2, stop: 0.11, spray: 12, flash: 0.5, hitFlash: 0.5, both: true, settle: 3.2, tilt: 0.5, aim: 0.9,
    reloadText: '換彈：塞兩顆桂圓乾進去', reloadSnd: 'o_soft', reloadDrop: [2, 'bit', { pool: 'bit', color: 0x6b3f22, scale: 0.016, ttl: 6 }],
    jam: '卡彈了。（槍口不肯對著他）', tray: { scale: 0.42, z: 0.11 }, build: buildShotgun,
  },
};
export const ORDER = Object.keys(WEAPONS);

export function makeModels() {
  const all = Object.fromEntries(ORDER.map((k) => [k, WEAPONS[k].build()]));
  for (const g of Object.values(all)) g.traverse((o) => { if (o.isMesh) o.renderOrder = 10; });
  return all;
}

// ---------- 模型 ----------
// 手槍：方方的滑套、綠色握把、白色貼條（像行裡的財產標籤）
function buildPistol() {
  const { steel, green, white, dark } = M();
  const pistol = new THREE.Group();
  pistol.add(box(0.034, 0.042, 0.19, steel, 0, 0.05, -0.06), box(0.03, 0.1, 0.045, green, 0, -0.01, 0.01), box(0.036, 0.012, 0.05, white, 0, 0.05, -0.03),
    cyl(0.009, 0.009, 0.03, dark, 0, 0.052, -0.165), box(0.008, 0.03, 0.05, steel, 0, 0.018, -0.04));
  pistol.userData.muzzle = new THREE.Vector3(0, 0.052, -0.19);
  return pistol;
}
// 霰彈槍：兩根管子、木頭槍托
function buildShotgun() {
  const { steel, wood, white } = M();
  const shotgun = new THREE.Group();
  shotgun.add(cyl(0.016, 0.016, 0.5, steel, -0.017, 0.045, -0.28), cyl(0.016, 0.016, 0.5, steel, 0.017, 0.045, -0.28), box(0.06, 0.05, 0.16, wood, 0, 0.03, -0.16),
    box(0.05, 0.06, 0.12, steel, 0, 0.04, -0.03), box(0.042, 0.075, 0.2, wood, 0, 0.0, 0.11), box(0.062, 0.014, 0.06, white, 0, 0.068, -0.03));
  shotgun.userData.muzzle = new THREE.Vector3(0, 0.045, -0.54);
  return shotgun;
}
// 拆信刀：黃銅刀身、綠色刀柄
function buildKnife() {
  const { brass, green } = M();
  const knife = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.001, 0.014, 0.19, 4), brass); blade.rotation.set(-Math.PI / 2, 0, 0); blade.scale.z = 0.22; blade.position.set(0, 0.02, -0.16);
  knife.add(blade, box(0.05, 0.008, 0.012, brass, 0, 0.02, -0.06), box(0.022, 0.018, 0.1, green, 0, 0.02, 0));
  knife.userData.muzzle = new THREE.Vector3(0, 0.02, -0.26);
  knife.scale.setScalar(1.5);
  return knife;
}
// 小皮鞭：握把加一節一節的鞭子
function buildWhip() {
  const { red, brass, dark } = M();
  const whip = new THREE.Group();
  whip.add(cyl(0.014, 0.012, 0.13, red, 0, 0.02, 0.0), cyl(0.017, 0.017, 0.016, brass, 0, 0.02, -0.066));
  const lash = [];
  let parent = whip, z = -0.075;
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Group(); seg.position.set(0, i ? 0 : 0.02, z); parent.add(seg);
    const len = 0.1;
    seg.add(cyl(0.007 - i * 0.0007, 0.0065 - i * 0.0007, len, dark, 0, 0, -len / 2, 6));
    lash.push(seg); parent = seg; z = -len;
  }
  whip.userData.lash = lash; whip.userData.muzzle = new THREE.Vector3(0, 0.02, -0.6);
  whip.scale.setScalar(1.5);
  return whip;
}
