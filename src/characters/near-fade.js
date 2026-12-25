// 人貼到鏡頭前面的時候：
//   手臂、衣服離鏡頭 14 公分開始用網點淡掉，6 公分內不畫。低面數的三角形離鏡頭只有幾公分會被拉成一根一根的尖刺。
//   頭的中心進到鏡頭 26 公分內，整個人那一格不畫，不會看到頭的裡面。
// 一般第三人稱遊戲鏡頭撞到角色也是這樣做（dither fade）；用網點不用半透明，不會有前後順序的問題。
import * as THREE from 'three';

const NEAR = 0.06, FAR = 0.14, HEAD = 0.26; // 拍照比過：臉離 30 公分、手離 14 公分都還好看，貼臉對罵不能動到；再近才會破
const CODE = /* glsl */`#include <clipping_planes_fragment>
  if (vViewPosition.z < ${FAR.toFixed(2)}) {
    ivec2 nf = ivec2(gl_FragCoord.xy) & 1, nq = (ivec2(gl_FragCoord.xy) >> 1) & 1;
    float bayer = (float(4 * ((nf.x ^ nf.y) * 2 + nf.y) + (nq.x ^ nq.y) * 2 + nq.y) + 0.5) / 16.0;
    if ((vViewPosition.z - ${NEAR.toFixed(2)}) / ${(FAR - NEAR).toFixed(2)} < bayer) discard;
  }`;

export function nearFade(material) {
  material.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', CODE); };
  material.customProgramCacheKey = () => 'near-fade';
  return material;
}

// 掛在場景上：每次畫之前把貼到鏡頭上的人藏起來，畫完馬上放回去，遊戲邏輯看到的 visible 不變
export function hideClose(scene, people) {
  const eye = new THREE.Vector3(), h = new THREE.Vector3(); let hidden = [];
  scene.onBeforeRender = (_r, _s, camera) => {
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (const p of people()) {
      const g = p?.group; if (!g?.visible || Math.abs(g.position.x - eye.x) > 2 || Math.abs(g.position.z - eye.z) > 2) continue; // 躺著的人頭離腳快兩公尺
      if (p.getHeadPosition(h).distanceTo(eye) < HEAD) { g.visible = false; hidden.push(g); }
    }
  };
  scene.onAfterRender = () => { for (const g of hidden) g.visible = true; hidden = []; };
}
