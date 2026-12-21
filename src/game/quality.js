// 畫質：手機（觸控）預設省電模式。網址加 ?quality=high 或 ?quality=low 可以強制切換。
import * as THREE from 'three';

const q = new URLSearchParams(location.search).get('quality');
export const LOW = q ? q === 'low' : matchMedia('(pointer: coarse)').matches;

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
