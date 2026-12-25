// 證件照：照窗口那位客人的樣子再生一個人，帽子、口罩、墨鏡拿掉，正面、藍底、面無表情，拍一張。
// 借主畫面的一角來畫（跟監視器截圖 cctv.js 同一招），排在主畫面之前，接著整張會重畫，所以不會多花一輪、也不會閃。
// 拍完那個人就丟掉；照片永遠畫在同一張小畫布上，玩幾班記憶體都不會長。
import * as THREE from 'three';
import { createPerson } from '../characters/person.js';

export const PW = 231, PH = 279;
const DOWN = -60; // 在地板底下很遠的地方拍：主鏡頭看不到，也沒有別的東西會入鏡
let cam = null, back = null, paper = null;

// 本人的長相 → 拍照時的樣子。hat：安全帽、鴨舌帽底下的頭髮看不到，給他一個普通的髮型
export function tidy(person, born) {
  const L = person._look, hat = (x) => x === 'helmet' || x === 'cap', keep = [...L.accessories].filter((a) => ['glasses', 'tie', 'apron', 'lanyard'].includes(a));
  return { ...born, look: { ...L, accessories: keep, hair: hat(L.hair) ? (L.female ?? L.build === 'f' ? 'ponytail' : 'short') : L.hair, wig: L.headwear === 'wig', headwear: undefined, expression: 'neutral', lean: 0 } };
}

export const film = () => { if (!paper) { paper = document.createElement('canvas'); paper.width = PW; paper.height = PH; } return paper; };

// 還沒拍到（第一格還沒畫、顯示晶片出問題）：先放一張剪影，頭髮和膚色對得上
export function sketch(look) {
  const g = film().getContext('2d'), c = PW / 2; g.fillStyle = '#5b8fc4'; g.fillRect(0, 0, PW, PH);
  const o = (x, y, a, b, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
  o(c, PH + 20, 98, 92, look.topColor ?? '#667'); if (/long|bob/.test(look.hair)) o(c, 138, 70, 92, look.hairColor); o(c, 128, 52, 64, look.skin ?? '#dfa785'); if (look.hair !== 'bald') { g.fillStyle = look.hairColor ?? '#333'; g.beginPath(); g.ellipse(c, 108, 57, 52, 0, Math.PI, 0); g.fill(); }
}

export function shoot(s, renderer, born) {
  cam ??= new THREE.PerspectiveCamera(19, PW / PH, 0.1, 6);
  back ??= new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: '#5b8fc4', toneMapped: false, fog: false }));
  const p = createPerson(born), cv = renderer.domElement, head = new THREE.Vector3(), sh = renderer.shadowMap, was = [sh.autoUpdate, sh.needsUpdate], pr = renderer.getPixelRatio(), old = renderer.getViewport(new THREE.Vector4());
  try {
    p.setShadow?.(false); p.group.position.set(0, DOWN, 0); s.scene.add(p.group, back); p.setExpression('neutral'); p.setAction('idle');
    for (let i = 0; i < 6; i++) p.update(1 / 30, i / 30);
    p.group.updateMatrixWorld(true); p.getHeadPosition(head); back.position.set(0, head.y, -1.2); back.updateMatrixWorld(true);
    cam.position.set(head.x, head.y - 0.045, head.z + 1.32); cam.lookAt(head.x, head.y - 0.045, head.z); cam.updateMatrixWorld(true);
    const k = Math.min(1, cv.width / PW, cv.height / PH), w = Math.round(PW * k), h = Math.round(PH * k);
    sh.autoUpdate = sh.needsUpdate = false;
    renderer.setViewport(0, 0, w / pr, h / pr); renderer.setScissor(0, 0, w / pr, h / pr); renderer.setScissorTest(true); renderer.render(s.scene, cam);
    film().getContext('2d').drawImage(cv, 0, cv.height - h, w, h, 0, 0, PW, PH);
    return p._look;
  } finally {
    renderer.setScissorTest(false); renderer.setViewport(old); [sh.autoUpdate, sh.needsUpdate] = was; s.scene.remove(p.group, back); p.dispose();
  }
}
