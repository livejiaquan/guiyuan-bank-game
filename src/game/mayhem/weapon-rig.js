// 手上看起來的樣子：武器、握著它的兩隻手、會動的零件、槍口的火光。每格照狀態擺一次。
// 這裡不管規則（打到誰、剩幾發、什麼時候可以開）——那些在 weapons.js；這裡只問它「現在演到哪」。
// 手直接長在武器上，跟著後座力和換彈一起動，不會跟握把分家。玩家原本的手（player.handR／handL）在拿武器時先藏起來。
import * as THREE from 'three';
import { gunHand, fistHand, cupHand, buildShell, buildRoll } from './weapon-models.js';

const sm = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const span = (t, a, b) => sm((t - a) / (b - a));
const hump = (t, a, b, c, d) => span(t, a, b) * (1 - span(t, c, d)); // a→b 上去、c→d 下來
// 關鍵格：[[秒, x, y, z, rx, ry, rz], …]
function track(keys, t, out) {
  let i = 0; while (i < keys.length - 1 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)], k = b === a ? 0 : sm((t - a[0]) / (b[0] - a[0]));
  for (let j = 1; j < 7; j++) out[j - 1] = (a[j] ?? 0) + ((b[j] ?? 0) - (a[j] ?? 0)) * k; return out;
}

// at 電腦、tall 手機直式：握把在鏡頭前面的位置；rot 平常的角度；back 開火往後頂幾公尺；size 放大（看得清楚）；len 握把到最前端
const HOME = {
  pistol: { at: [0.132, -0.13, -0.41], tall: [0.07, -0.165, -0.47], rot: [0.015, 0.055, 0], size: 1.2, len: 0.24, back: 0.055, hand: 'gun', sight: [0.001, -0.121, -0.5, 0.02] },
  shotgun: { at: [0.13, -0.135, -0.33], tall: [0.075, -0.17, -0.4], rot: [0.02, 0.05, 0], size: 1.05, len: 0.6, back: 0.085, hand: 'gun', left: true, sight: [0.003, -0.158, -0.42, 0.045] },
  knife: { at: [0.17, -0.15, -0.36], tall: [0.085, -0.17, -0.42], rot: [0.16, 0.2, -0.25], size: 1.1, len: 0.3, hand: 'fist' },
  whip: { at: [0.17, -0.13, -0.38], tall: [0.085, -0.16, -0.44], rot: [0.3, 0.06, 0], size: 1, len: 0.2, hand: 'fist' },
};
// 離手的動作：幾秒、往哪邊去（公尺、弧度）
export const OUT = {
  holster: { sec: 0.18, x: 0.05, y: -0.34, z: 0.08, rx: -0.95 },
  lay: { sec: 0.45, x: -0.04, y: -0.5, z: -0.18, rx: -0.25 },
  taken: { sec: 0.38, x: -0.36, y: -0.02, z: -0.34, ry: 0.9 },
  drop: { sec: 0 },
};
// 手槍換彈：退掉空的硬幣捲 → 左手拿一捲新的從下面推進去 → 拉滑套。時間對音效組的檔（0／0.65／1.4 秒）
const MAG_LEFT = [[0, -0.1, -0.36, 0.12, 0.3, 0, 0], [0.22, -0.1, -0.36, 0.12, 0.3, 0, 0], [0.5, -0.01, -0.17, 0.06, 0.1, 0, 0], [0.65, 0, -0.09, 0.034, 0, 0, 0], [0.72, 0, -0.1, 0.036, 0, 0, 0], [0.9, -0.2, -0.36, 0.2, 0.2, 0.2, 0.2]];
// 拉滑套：同一隻手翻過來（上下鏡射），從左邊伸過來蓋在滑套上往後拉
const RACK_AT = 0.9, RACK_LEFT = [[RACK_AT, -0.4, -0.36, 0.06, 0, -0.45, 1.2], [1.13, -0.016, 0.05, 0.02, 0, -0.45, 1.2], [1.24, -0.016, 0.05, 0.02, 0, -0.45, 1.2], [1.4, -0.016, 0.05, 0.062, 0, -0.45, 1.2], [1.6, -0.4, -0.36, 0.08, 0, -0.45, 1.2]]; // 前臂往左下方出畫面，不能對著鏡頭，也不要橫過準星
const LOAD = [0, 0.0, -0.09], PICK = [-0.07, -0.24, 0.02]; // 桂圓乾：從哪裡拿、塞到哪裡
const PUMP = 0.026, PUMP_Z = -0.27;
// 手上的東西永遠畫在最前面：壓在最近的那一小段深度裡，貼著柱子、櫃檯也不會被切掉，自己前後還是分得出來
const FRONT = 0.05;
function front(o) { o.onBeforeRender = (r) => r.getContext().depthRange(0, FRONT); o.onAfterRender = (r) => r.getContext().depthRange(0, 1); }

export class Rig {
  constructor(camera, player, models) {
    const v = this.view = new THREE.Group(); v.visible = false; camera.add(v);
    this.p = player; this.models = models; this.key = null; this.t = 0;
    const k = player.look0; // 跟玩家的手同一套材質
    this.right = { gun: gunHand(k), fist: fistHand(k) }; this.left = cupHand(k); this.shell = buildShell(); this.roll = buildRoll(); this.left.add(this.shell, this.roll);
    this.shell.position.set(0, -0.005, 0); this.roll.position.set(0, 0.05, -0.026);
    for (const o of [...Object.values(models), ...Object.values(this.right), this.left]) { o.visible = false; v.add(o); o.traverse((q) => { if (q.isMesh) { q.renderOrder = 10; q.castShadow = q.receiveShadow = false; front(q); } }); }
    this.#buildFlash();
    this.lag = { x: 0, y: 0, yaw: null, pitch: 0 }; this.tw = 0; this.out6 = [0, 0, 0, 0, 0, 0];
  }

  show(key) {
    this.key = key; const H = HOME[key]; this.view.visible = !!key; if (!key) this.flash.visible = false;
    for (const [k, g] of Object.entries(this.models)) g.visible = k === key;
    for (const [k, h] of Object.entries(this.right)) h.visible = H?.hand === k;
    this.p.handR.visible = !key; if (!key) { this.left.visible = false; this.p.handL.visible = true; }
  }

  // 開火那一下：火光馬上亮（跟按下去同一格），手一起被往後推
  fire(size) {
    const m = this.models[this.key], f = this.flash; if (!m) return;
    f.position.copy(m.userData.muzzle).multiplyScalar(HOME[this.key].size); f.position.z -= 0.01; f.rotation.z = Math.random() * 6.28; f.scale.setScalar(size * (0.85 + Math.random() * 0.35)); f.visible = true; this.fresh = true;
    this.tw = (Math.random() - 0.5) * 2;
  }

  // q：{ W, raise, out: { how, k }, since（離上一槍幾秒）, swing, shots, reload（換彈演到第幾秒，沒有是 null）, plan, empty, jam, dry, near（貼著牆多近 0～1）, pump（開槍後幾秒拉護木，0＝不拉） }
  frame(dt, q) {
    const H = HOME[this.key]; if (!H) return;
    this.t += dt;
    const { W } = q, p = this.p, cam = p.camera, tall = cam.aspect < 1, v = this.view, at = tall ? H.tall : H.at, P = this.models[this.key].userData.parts ?? {};
    let [x, y, z] = at, [rx, ry, rz] = H.rot;
    if (this.fresh) this.fresh = false; else if (this.flash.visible && q.since > 0.045) this.flash.visible = false;

    // 轉頭時武器慢半拍跟上、走路晃、站著呼吸
    const L = this.lag; if (L.yaw === null) { L.yaw = p.yaw; L.pitch = p.pitch; }
    const dy = Math.atan2(Math.sin(p.yaw - L.yaw), Math.cos(p.yaw - L.yaw)), dp = p.pitch - L.pitch; L.yaw = p.yaw; L.pitch = p.pitch;
    // 右鍵瞄準：槍移到準星正下方。霰彈槍粗，再往下、往前一點，不擋人
    const S = H.sight, ads = sm(q.sight ?? 0); if (S && ads > 0) { x += (S[0] - x) * ads; y += (S[1] - y) * ads; z += (S[2] - z) * ads; rx += (S[3] - rx) * ads; ry += (0 - ry) * ads; }
    const ease = Math.exp(-dt * 11), lim = (n) => Math.max(-0.035, Math.min(0.035, n)); L.x = lim(L.x * ease + dy * 0.16); L.y = lim(L.y * ease - dp * 0.16);
    x += L.x; y += L.y; ry += L.x * 1.6; rx -= L.y * 1.6; rz += L.x * 1.2;
    if (p.moving) { x += Math.sin(p.bob * 0.5) * 0.007; y -= Math.abs(Math.cos(p.bob * 0.5)) * 0.009; rz += Math.sin(p.bob * 0.5) * 0.015; } else y += Math.sin(this.t * 1.7) * 0.0016;

    // 拔出來：槍口從下面翻上來，到位時多一點點再停
    const lo = 1 - Math.max(0, q.raise), e = lo * lo; y -= 0.34 * e; z += 0.08 * e; rx -= 0.95 * e; rx += Math.sin(Math.max(0, q.raise) * Math.PI) * 0.09;
    if (q.out) { const O = OUT[q.out.how], k = q.out.k * q.out.k; x += (O.x ?? 0) * k; y += (O.y ?? 0) * k; z += (O.z ?? 0) * k; rx += (O.rx ?? 0) * k; ry += (O.ry ?? 0) * k; }

    // 後座力：第一格就在最後面，再彈回來
    if (W.kick && q.since < 1.2) { const k = Math.exp(-q.since * W.settle), h = Math.sin(Math.min(1, q.since * 5) * Math.PI) * 0.25 * k; z += k * H.back; y += k * H.back * 0.16; rx += k * W.tilt - h * 0.12; rz += k * this.tw * 0.07; ry += k * this.tw * 0.03; }
    if (q.near > 0) { z += q.near * Math.min(0.3, H.len * H.size * 0.55); y -= q.near * 0.03; rx += q.near * 0.1; } // 貼著牆：收回來，不插進牆裡
    if (q.jam > 0) { x += Math.sin(q.jam * 30) * 0.016; rz += Math.sin(q.jam * 24) * 0.05; }
    if (q.dry > 0) rx -= Math.sin(q.dry / 0.1 * Math.PI) * 0.025;

    // 左手、零件
    let left = null, hold = null, over = false; const r = q.reload;
    if (this.key === 'pistol') {
      let back = q.since < 0.05 ? 0.036 : q.empty ? 0.036 : q.since < 0.11 ? 0.036 * (1 - (q.since - 0.05) / 0.06) : 0; P.mag.visible = true; P.mag.position.set(0, 0, 0);
      if (r !== null) {
        const k = hump(r, 0, 0.2, 1.36, 1.58), top = hump(r, 0.85, 1.05, 1.36, 1.58);
        rx += 0.42 * k - 0.2 * top; rz -= 0.5 * k - 0.32 * top; ry += 0.3 * k; x -= (tall ? 0.01 : 0.045) * k; y += 0.055 * k;
        if (r < 0.65) { const f = Math.min(1, r / 0.22); P.mag.position.set(0, -0.28 * f * f, 0.08 * f * f); P.mag.visible = r < 0.22; hold = r > 0.22 ? this.roll : null; }
        else if (r < 0.78) y += Math.sin((r - 0.65) / 0.13 * Math.PI) * 0.016; // 推到底，槍被往上頂一下
        if (r > 1.24) back = r < 1.4 ? 0.036 + 0.01 * span(r, 1.24, 1.38) : Math.max(0, 0.046 * (1 - (r - 1.4) / 0.04));
        if (r > 1.4) z -= Math.sin(Math.min(1, (r - 1.4) / 0.14) * Math.PI) * 0.012;
        left = track(r < RACK_AT ? MAG_LEFT : RACK_LEFT, r, this.out6); over = r >= RACK_AT;
      }
      P.slide.position.z = back;
      P.trigger.rotation.x = -0.35 * Math.max(0, 1 - q.since * 9);
    }
    if (this.key === 'shotgun') {
      const at0 = r !== null ? r - q.plan.pump : q.pump ? q.since - q.pump : -1, pull = at0 > 0 ? hump(at0, 0, 0.15, 0.2, 0.38) : 0; // 拉護木：往後、往前
      P.pump.position.z = 0.078 * pull; rx += 0.1 * pull; rz -= 0.09 * pull; z += 0.015 * pull;
      left = track([[0, 0, PUMP, PUMP_Z + 0.078 * pull]], 0, this.out6);
      if (r !== null) {
        const n = q.plan.shells, end = n[n.length - 1], k = hump(r, 0, 0.18, end + 0.05, q.plan.pump); rx += 0.2 * k; rz -= 0.42 * k; ry += 0.16 * k; y += 0.045 * k; x -= (tall ? 0 : 0.03) * k;
        const keys = [[0, 0, PUMP, PUMP_Z]]; for (const t of n) keys.push([t - 0.24, ...PICK, 0.2], [t - 0.06, LOAD[0], LOAD[1] - 0.045, LOAD[2]], [t, ...LOAD], [t + 0.05, LOAD[0], LOAD[1] - 0.03, LOAD[2]]); keys.push([end + 0.22, 0, PUMP, PUMP_Z]);
        if (r < end + 0.22) { left = track(keys, r, this.out6); hold = n.some((t) => r > t - 0.24 && r < t) ? this.shell : null; }
        for (const t of n) if (r > t && r < t + 0.1) y += Math.sin((r - t) / 0.1 * Math.PI) * 0.008;
      }
    }
    if (this.key === 'knife' && q.swing > 0) { // 往前送出去：一下直的、一下從旁邊劃，兩種輪流
      const u = 1 - q.swing, k = u < 0.22 ? sm(u / 0.22) : 1 - sm((u - 0.22) / 0.78), side = q.shots % 2 ? 1 : -1;
      z -= 0.27 * k; x -= (0.09 + 0.05 * side) * k; y += 0.045 * k; rx -= 0.1 * k; ry += (0.12 + 0.3 * side) * k; rz += 0.7 * side * k;
    }
    if (this.key === 'whip') {
      // 先往上舉、再往前甩出去：甩出去那一瞬間鞭子是直的，其他時候垂著
      const u = q.swing > 0 ? 1 - q.swing : 1, up = u < 0.3 ? u / 0.3 : u < 0.55 ? 1 - (u - 0.3) / 0.25 * 1.25 : -0.25 * (1 - (u - 0.55) / 0.45), go = q.swing > 0 ? Math.max(0, 1 - Math.abs(u - 0.5) / 0.3) : 0;
      rx += up * 0.85; y += Math.max(0, up) * 0.08; z -= go * 0.12;
      const lash = this.models.whip.userData.lash, curl = 0.42 * (1 - go), wave = q.swing > 0 ? Math.sin(q.swing * 9) * 0.12 : Math.sin(this.t * 2.5) * 0.03; lash.forEach((s, i) => { s.rotation.x = -curl * (i ? 1 : 0.4) + wave * (i / lash.length); });
    }
    const idx = this.right.gun.userData.index; idx.rotation.y = -0.22 * Math.max(0, 1 - Math.min(q.since, q.dry > 0 ? 0.1 - q.dry : 9) * 8); // 扣扳機

    // 鏡頭拉近（對手戲）時把武器推遠一點，看起來一樣大，不會塞滿畫面
    const zoom = Math.tan((tall ? 78 : 70) * Math.PI / 360) / Math.tan(cam.fov * Math.PI / 360);
    v.position.set(x, y, z * Math.max(1, zoom)); v.rotation.set(rx, ry, rz); this.models[this.key].scale.setScalar(H.size); this.right[H.hand].scale.setScalar(H.size);

    // 左手：右手有武器時，按東西是左手去按（player.js 演），那時候先離開武器
    const busy = p.leftBusy, on = !!left && !busy && !(q.out && !H.left); this.left.visible = on; p.handL.visible = !on;
    if (on) { const s = H.size; this.left.scale.set(s, over ? -s : s, s); this.left.position.set(left[0] * s, left[1] * s, left[2] * s); this.left.rotation.set(left[3], left[4], left[5], over ? 'ZYX' : 'XYZ'); this.shell.visible = hold === this.shell; this.roll.visible = hold === this.roll; }
  }

  // 槍口火光：前面一朵星、旁邊兩片往前噴的，貼在槍口上
  #buildFlash() {
    const paint = (fn, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }); };
    const star = paint((g, w) => {
      g.translate(w / 2, w / 2); const r = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.5); r.addColorStop(0, '#fff'); r.addColorStop(0.18, '#fff3b8'); r.addColorStop(0.5, 'rgba(255,160,40,.75)'); r.addColorStop(1, 'rgba(255,90,0,0)'); g.fillStyle = r;
      g.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, R = w * (i % 2 ? 0.14 : 0.32 + ((i * 7) % 5) * 0.035); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.closePath(); g.fill();
    }, 128, 128), tongue = paint((g, w, h) => { const r = g.createLinearGradient(0, 0, w, 0); r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,205,90,.9)'); r.addColorStop(1, 'rgba(255,90,0,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, h * 0.36); g.quadraticCurveTo(w * 0.35, 0, w, h / 2); g.quadraticCurveTo(w * 0.35, h, 0, h * 0.64); g.fill(); }, 128, 48);
    const f = this.flash = new THREE.Group(), side = new THREE.PlaneGeometry(1.1, 0.42).translate(0.5, 0, 0).rotateY(Math.PI / 2); f.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), star), new THREE.Mesh(side, tongue), new THREE.Mesh(side.clone().rotateZ(Math.PI / 2), tongue));
    f.children.forEach((o) => { o.renderOrder = 16; o.raycast = () => {}; front(o); }); f.visible = false; this.view.add(f);
  }
}
