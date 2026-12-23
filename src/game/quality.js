// 畫質分三檔。網址加 ?quality=high、?quality=mid、?quality=low 可以強制指定；沒指定就照裝置判斷：
//   high  電腦（主要輸入是滑鼠或觸控板，也就是 pointer 不是 coarse）：全開，包含地板倒影。
//   mid   平板（觸控，螢幕短邊 600 CSS px 以上）：即時陰影、貼圖都跟 high 一樣，只關掉地板倒影。
//         倒影要把整個場景多畫一次，是 high 裡最貴的一項；關掉後同一個鏡位 draw call 少約兩成、三角形少約三分之一。
//   low   手機（觸控，螢幕短邊不到 600）：省電模式。沒有倒影、人物不投即時陰影（腳下放圓影）、
//         陰影不每格更新、貼圖和烘焙的解析度減半。
// 電腦一律預設 high，不看核心數或顯示卡；跑不動的人自己加 ?quality=mid。
import * as THREE from 'three';

const q = new URLSearchParams(location.search).get('quality');
const touch = matchMedia('(pointer: coarse)').matches;
export const QUALITY = ['high', 'mid', 'low'].includes(q) ? q : !touch ? 'high' : Math.min(screen.width, screen.height) >= 600 ? 'mid' : 'low';
export const LOW = QUALITY === 'low';
export const REFLECT = QUALITY === 'high'; // 要不要畫地板倒影

// 省電模式下人物不投射即時陰影，改在腳下放一個圓形影子（幾乎不花效能）
const blobGeo = new THREE.CircleGeometry(0.34, 20).rotateX(-Math.PI / 2);
const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });
export function prepPerson(person) {
  if (!LOW) return person;
  person.setShadow?.(false);
  if (!person.setShadow) person.group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  const blob = new THREE.Mesh(blobGeo, blobMat);
  blob.position.y = 0.012; blob.renderOrder = -1;
  person.group.add(blob);
  return person;
}
