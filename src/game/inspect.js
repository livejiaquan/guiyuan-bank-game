// 把桌上的單子和證件拿起來看。中間空出來，抬頭就能跟本人比（參考 Papers, Please、Contraband Police：文件拿在手上，跟站在面前的人對）。
// 再點一下、拿了別的東西、過幾秒就放回去。蓋完章的時候也用這個舉起來，圈出不對的地方（mark）。
import * as THREE from 'three';

// 擺法：[單子 x, y, 證件 x, y, 健保卡 x, y, 大小（單子、證件、健保卡）, 離鏡頭多遠]
const WIDE = { form: [-0.215, 0.012, 1], idcard: [0.205, 0.081, 1.12], nhi: [0.2, -0.15, 0.85], z: -0.36 }; // 橫式：證件壓在螢幕上緣，螢幕上的戶名、生日要露出來
const TALL = { idcard: [0, 0.055, 1.08], form: [0, -0.102, 0.96], nhi: [-0.03, -0.137, 0.6], z: -0.4 }; // 直式：證件在上面，緊接在他的臉下面

export function hold(s, svc, { mark = false, t = 10 } = {}) {
  drop(s);
  const g = new THREE.Group(), L = s.camera.aspect > 1 ? WIDE : TALL, f = innerHeight / 2 / Math.tan(s.camera.fov / 114.6) / -L.z, rects = [];
  for (const k of ['form', 'idcard', 'nhi']) {
    const m = svc.items[k]; if (!m) continue;
    const [x, y, size] = L[k], c = m.clone(); c.position.set(x, y, k === 'nhi' ? 0.004 : 0); c.rotation.set(Math.PI / 2, k === 'form' ? 0.02 : -0.02, 0); c.scale.multiplyScalar(size);
    c.traverse((o) => { o.userData = {}; o.castShadow = false; }); g.add(c);
    const [w, h] = k === 'form' ? [0.16 * size, 0.22 * size] : [0.164 * size, 0.103 * size]; rects.push({ x: innerWidth / 2 + (x - w / 2) * f, y: innerHeight / 2 - (y + h / 2) * f, w: w * f, h: h * f }); // 在畫面上占哪一塊（px）：對話框不要蓋上來（talk/bubbles.js）
  }
  g.position.set(0, 0, L.z);
  s.camera.add(g); s.look = { g, svc, t, held: s.held, mark, rects };
}
export function drop(s) { const l = s.look; if (!l) return false; s.camera.remove(l.g); l.g.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); }); s.look = null; if (s.isTouch && !l.mark) s.lastGoalKey = null; return true; }
export function tickHold(s, dt) { const l = s.look; if (l && ((l.t -= dt) <= 0 || (!l.mark && (s.svc !== l.svc || s.held !== l.held)) || !/^(shift|closing)$/.test(s.phase) || s.sceneplay || s.police?.chasing)) drop(s); }
