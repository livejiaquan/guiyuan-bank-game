// 燈光、環境反射、地板倒影。main.js 只呼叫這裡，不自己擺燈。
// 室內主要是天花板平板燈的漫射光：半球光當底，一盞幾乎從正上方打下來的平行光負責陰影，
// 亮暗的層次靠 surfaces.js 烘焙在地板和牆上的明暗圖。
import * as THREE from 'three';

// 給金屬、玻璃、亮面磚反射用的假環境：一間有平板燈、落地窗、綠牆的房間
function bankEnvironment() {
  const s = new THREE.Scene();
  const flat = (hex, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide });
  const put = (w, h, x, y, z, rx, ry, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  put(18, 19, 0, 0, -4.7, -Math.PI / 2, 0, flat(0xc8c6bf, 0.8));      // 地板
  put(18, 19, 0, 3.4, -4.7, Math.PI / 2, 0, flat(0xe2e1dc, 0.7));      // 天花板
  put(19, 3.4, -9, 1.7, -4.7, 0, Math.PI / 2, flat(0xecebe6, 0.75));   // 左右牆
  put(19, 3.4, 9, 1.7, -4.7, 0, -Math.PI / 2, flat(0xecebe6, 0.75));
  put(18, 3.4, 0, 1.7, 4.7, 0, Math.PI, flat(0x1d4a3c, 0.5));          // 綠牆
  put(18, 3.4, 0, 1.7, -14, 0, 0, flat(0xcfe6f5, 1.8));                // 落地窗外的天光
  const lamp = flat(0xfbfbff, 6);
  for (const x of [-6, -3, 0, 3, 6]) for (const z of [-11.7, -9.3, -6.9, -4.5, -2.1, 1.5, 3.3]) put(0.6, 0.6, x, 3.38, z, Math.PI / 2, 0, lamp);
  return s;
}

export function setupLighting(renderer, scene, { low = false, touch = false } = {}) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // 顏色比較不會被洗白：品牌的紅和綠才站得住
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  // 省電模式：場景陰影只在開場和鐵門移動時重算，不是每一格都算
  if (low) renderer.shadowMap.autoUpdate = false;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = bankEnvironment();
  scene.environment = pmrem.fromScene(env, 0.02, 0.1, 40).texture;
  env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  pmrem.dispose();
  scene.environmentIntensity = 0.8;

  // 分行是整片天花板日光燈：光偏白、很平均。牆和天花板的明暗是烘焙的（不吃這裡的燈），
  // 所以這幾盞主要是在照人、家具和地板：人要從背景跳出來，臉在櫃檯裡看過去要清楚。
  const hemi = new THREE.HemisphereLight(0xf6f9ff, 0xdedbd2, 1.65);
  // 主光：從大門那一側斜斜往櫃檯照（落地窗的天光加天花板燈），負責陰影；行員的臉靠它
  const key = new THREE.DirectionalLight(0xfffaf0, 1.25);
  key.target.position.set(0, 0, -4.6);
  key.position.set(1.5, 9.5, -10.1);
  key.castShadow = true;
  const res = touch || low ? 1024 : 2048;
  key.shadow.mapSize.set(res, res);
  Object.assign(key.shadow.camera, { left: -10.5, right: 10.5, top: 10.5, bottom: -10.5, near: 1, far: 24 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  // 正面補光：從櫃檯這一側往大廳照，不投影。客人面向櫃檯走過來時，臉和表情是亮的
  const fill = new THREE.DirectionalLight(0xfdfcff, 2.2);
  fill.position.set(-1.2, 5.2, 7); fill.target.position.set(0, 1.2, -6);
  // 櫃檯桌面的暖光
  const desk = new THREE.PointLight(0xffedd0, 1.1, 6.5, 1.6);
  desk.position.set(0, 2.85, 0.55);
  scene.add(hemi, key, key.target, fill, fill.target, desk);
  return { hemi, key, fill, desk, refreshShadows: () => { renderer.shadowMap.needsUpdate = true; } };
}

// 拋光地磚的倒影：把場景上下顛倒再畫一次到小貼圖，掠射角越大倒影越明顯。只在高畫質開。
// skip：倒影裡不用畫的小東西（桌上的文具、小標示）。倒影本來就糊，少畫這些看不出來，draw call 少很多
export function addFloorReflection(floor, { size = 512, skip = [] } = {}) {
  const rt = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace });
  // 讓倒影那一輪跟主畫面用同一批 shader（同樣的色調對應和輸出色彩空間），不然每種材質都要多編一份。
  // three 只拿這個旗標決定這兩件事；代價是貼圖裡存的是已經轉成螢幕色的值，取樣時自己轉回線性。
  rt.isXRRenderTarget = true;
  const cam = new THREE.PerspectiveCamera();
  const texMat = new THREE.Matrix4();
  const mat = floor.material, base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    base?.(sh, r);
    sh.uniforms.uRefl = { value: rt.texture };
    sh.uniforms.uReflMat = { value: texMat };
    sh.vertexShader = 'uniform mat4 uReflMat;\nvarying vec4 vRefl;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvRefl = uReflMat * modelMatrix * vec4( transformed, 1.0 );');
    sh.fragmentShader = 'uniform sampler2D uRefl;\nvarying vec4 vRefl;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      if ( vRefl.w > 0.0 ) {
        float fres = 0.05 + 0.8 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 4.0 );
        float gloss = 1.0 - smoothstep( 0.3, 0.75, roughnessFactor );
        vec2 ruv = vRefl.xy / vRefl.w;
        vec3 mirror = texture2D( uRefl, ruv, 1.0 ).rgb * 0.55 + texture2D( uRefl, ruv, 3.0 ).rgb * 0.45;
        mirror = pow( mirror, vec3( 2.2 ) );
        outgoingLight = mix( outgoingLight, mirror, fres * gloss );
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'floor-mirror';
  mat.envMapIntensity = 0.2; // 有真的倒影就不用再疊環境反射
  mat.needsUpdate = true;

  const pos = new THREE.Vector3(), dir = new THREE.Vector3(), up = new THREE.Vector3(), tgt = new THREE.Vector3();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  let busy = false;
  floor.onBeforeRender = (renderer, scene, camera) => {
    if (busy || !camera.isPerspectiveCamera) return;
    busy = true;
    camera.getWorldPosition(pos); camera.getWorldDirection(dir);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion); up.y = -up.y;
    cam.position.set(pos.x, -pos.y, pos.z); cam.up.copy(up);
    cam.lookAt(tgt.set(pos.x + dir.x, -(pos.y + dir.y), pos.z + dir.z));
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.updateMatrixWorld();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // 把近裁切面換成地板平面，地板以下的東西（人行道的底面之類）就不會畫進倒影
    plane.set(up.set(0, 1, 0), 0).applyMatrix4(cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1 - 0.003; p[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    const target = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate;
    floor.visible = false;
    const hidden = skip.filter((o) => o.visible);
    // 提示圈、對話框這類貼在畫面上的標記（Sprite）不是場景裡的東西，不該出現在地板倒影裡
    for (const o of scene.children) if (o.isSprite && o.visible) hidden.push(o);
    for (const o of hidden) o.visible = false;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(target);
    renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = need;
    floor.visible = true;
    for (const o of hidden) o.visible = true;
    busy = false;
  };
  return rt;
}
