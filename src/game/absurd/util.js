// 事件共用的小東西：座標、材質、畫布貼圖。
import * as THREE from 'three';

export const V = (x, z) => new THREE.Vector3(x, 0, z);
export const GUARD_HOME = V(3.3, -12.7);
export const SEC_PER_MIN = 6.6; // 跟 shift.js 一樣：一個遊戲分鐘幾秒
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = THREE.MathUtils.clamp;
export const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';

const mats = new Map();
// 同樣參數的材質共用一份
export function mat(color, rough = 0.7, metal = 0, extra = null) {
  if (extra) return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  const k = `${color}|${rough}|${metal}`;
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return mats.get(k);
}
export function mesh(geo, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.castShadow = shadow;
  return m;
}
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// 平放在桌上的一張紙（字朝上，上緣朝櫃員那一邊也就是 +z 的反方向由 flip 決定）
export function flatSheet(w, d, tex) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
export function dispose(obj) {
  obj?.traverse?.((o) => { if (o.isMesh) { o.geometry?.dispose?.(); const m = o.material; if (m?.map) m.map.dispose(); } });
}
