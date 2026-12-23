// 金庫裡的秘密：金庫門縫透出燈光和歌聲。打開來，每一局不一樣：
//   karaoke 襄理的卡拉 OK 包廂　nap 襄理的午睡床　stock 珮珮姐的團購倉庫（一開門箱子滾出來）
// 玩家可以：把門關回去當沒看到、一起唱（吵醒他／拿一箱）、用桌上的廣播放給全大廳聽。放著不管：他自己開門走出來，說剛剛在盤點。
import * as THREE from 'three';
import { V, mat, mesh, canvasTex, rnd, pick, FONT } from './util.js';

const C = { x: 6.6, y: 1.15, z: 4.6 }; // 圓門的中心、後牆的位置
const R = 0.93;
const IN = V(6.6, 6.0);
const hole = { value: 0 };

// 後牆在圓門的位置挖一個洞（畫的時候跳過那一塊），不動場景的模型
function cut(s) {
  const ray = new THREE.Raycaster(new THREE.Vector3(C.x, C.y, 3.5), new THREE.Vector3(0, 0, 1), 0, 2); ray.camera = s.camera;
  for (const h of ray.intersectObject(s.branch.root, true)) {
    const m = h.object.material;
    if (Math.abs(h.point.z - C.z) > 0.03 || m.userData.abHole) continue;
    m.userData.abHole = true;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.abHole = hole;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAb = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAb;\nuniform float abHole;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (abHole > 0.5 && vAb.z > 4.5 && distance(vAb.xy, vec2(${C.x}, ${C.y})) < ${R}) discard;`);
    };
    m.customProgramCacheKey = () => 'abHole';
    m.needsUpdate = true;
  }
}

const board = (w, h, bg, lines) => canvasTex(w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [t, y, size, color] of lines) { g.fillStyle = color; g.font = `900 ${size}px ${FONT}`; g.fillText(t, w / 2, y); }
});
const basic = (map, extra = {}) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...extra });

export class Vault {
  constructor(a) { this.a = a; this.s = a.s; }
  actors() { return []; }

  begin() {
    const a = this.a, s = this.s;
    const force = new URLSearchParams(location.search).get('vault') ?? globalThis.__absurdVault;
    this.kind = force ?? (s.bossAway ? 'stock' : pick(['karaoke', 'nap', 'stock', 'karaoke']));
    this.t = 0; this.open = 0; this.want = 0; this.seen = false; this.tex = []; this.boxes = []; this.lights = [];
    this.room = a.add(new THREE.Group()); this.room.visible = false;
    // 門：把原本的圓門和轉盤掛到一個鉸鏈上（鉸鏈在右邊），收場時還回去
    this.vault = s.branch.root.children.find((o) => o.userData.wheel);
    this.parts = [...this.vault.children];
    this.hinge = new THREE.Group(); this.hinge.position.set(-0.98, 0, 0); this.vault.add(this.hinge);
    for (const o of this.parts) { o.position.x += 0.98; this.hinge.add(o); }
    cut(s); // 先把牆的材質換好，開門那一刻才不會頓
    this.hitDoor = a.add(a.hitBox(1.7, 1.8, 0.3, 'vault', '打開金庫')); this.hitDoor.position.set(C.x, C.y, 4.3);
    // 門縫透出來的光
    const glow = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.1, 4, 48), new THREE.MeshBasicMaterial({ color: this.kind === 'karaoke' ? 0xff4fd0 : 0xffd27a, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }));
    glow.position.set(C.x, C.y, C.z - 0.03); glow.rotation.y = Math.PI; glow.scale.z = 0.05; this.glow = a.add(glow);
    this.#box();
    if (this.kind === 'karaoke') this.#karaoke(); else if (this.kind === 'nap') this.#nap(); else this.#stock();
    if (this.kind !== 'stock') this.#bossIn();
    this.loop = this.kind === 'stock' ? null : s.audio.loop?.(this.kind === 'karaoke' ? 'karaoke' : 'snore', { at: { x: C.x, y: 1.2, z: 5 }, volume: 0.45, rate: 1 });
    a.later(2.5, () => { if (!this.seen) a.say('peipei', this.kind === 'karaoke' ? 'vault.hear' : this.kind === 'nap' ? 'vault.hear2' : 'vault.hear3'); });
    if (this.kind === 'stock') this.knock = 1;
  }

  // ---------- 裡面的房間 ----------
  put(o) { this.room.add(o); return o; }
  #box() {
    const c = { karaoke: 0x3a1650, nap: 0x33405e, stock: 0x6c6f73 }[this.kind];
    const wall = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.BackSide, emissive: c, emissiveIntensity: 0.35 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.7, 3.2), wall); b.position.set(C.x, 1.33, C.z + 1.62); this.put(b);
    // 門框：牆的厚度
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.005, R + 0.005, 0.24, 40, 1, true), mat(0x8b929a, 0.3, 0.85, { side: THREE.DoubleSide })); rim.rotation.x = Math.PI / 2; rim.position.set(C.x, C.y, C.z + 0.1); this.put(rim);
  }
  #texPlane(w, h, tex, x, y, z) { this.tex.push(tex); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(tex)); m.position.set(x, y, z); m.rotation.y = Math.PI; return this.put(m); }

  #karaoke() {
    this.#texPlane(1.5, 0.84, board(640, 360, '#10204a', [['家己的分行', 70, 44, '#ffe066'], ['作詞 林襄理　作曲 林襄理', 118, 24, '#cfd8ff'], ['業績～　就像海浪～', 220, 52, '#ffffff'], ['一去～　不回頭～', 292, 52, '#5ad1ff']]), C.x - 0.62, 1.75, 7.7);
    this.ball = this.put(new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 7), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.15, flatShading: true, emissive: 0x556677 }))); this.ball.position.set(C.x + 0.55, 1.88, 6.3);
    for (let i = 0; i < 14; i++) { // 牆上轉來轉去的光點
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), new THREE.MeshBasicMaterial({ color: [0xff5bd1, 0x5bd1ff, 0xffe45b, 0x7bff8a][i % 4], transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
      d.rotation.y = Math.PI; this.put(d); this.lights.push(d);
    }
    const sofa = mat(0x8e1f3c, 0.6); this.put(mesh(new THREE.BoxGeometry(2.6, 0.42, 0.6), sofa, C.x, 0.21, 7.3)); this.put(mesh(new THREE.BoxGeometry(2.6, 0.6, 0.16), sofa, C.x, 0.65, 7.62));
    this.put(mesh(new THREE.BoxGeometry(0.8, 0.05, 0.4), mat(0x222222, 0.2), C.x + 0.75, 0.5, 6.6));
    for (let i = 0; i < 4; i++) this.put(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 10), mat([0x2f9e58, 0xe0a030][i % 2], 0.3), C.x + 0.5 + i * 0.14, 0.6, 6.55 + (i % 2) * 0.1));
  }
  #nap() {
    this.put(mesh(new THREE.BoxGeometry(2.0, 0.34, 0.85), mat(0x6b4a2e, 0.7), C.x, 0.4, 5.75)); this.put(mesh(new THREE.BoxGeometry(1.94, 0.16, 0.8), mat(0xf3f0e6, 0.95), C.x, 0.64, 5.75));
    this.put(mesh(new THREE.BoxGeometry(0.4, 0.13, 0.6), mat(0xffffff, 0.95), C.x + 0.74, 0.78, 5.75));
    this.blanket = this.put(mesh(new THREE.BoxGeometry(1.15, 0.26, 0.84), mat(0x3f7fb5, 0.95), C.x - 0.38, 0.86, 5.75));
    this.#texPlane(0.9, 0.5, board(360, 200, '#fffdf2', [['盤點中', 80, 72, '#d7141a'], ['請勿打擾', 154, 40, '#222']]), C.x, 1.72, 7.7);
    for (let i = 0; i < 3; i++) { // 羊……不，鈔票箱疊成的床頭櫃
      this.put(mesh(new THREE.BoxGeometry(0.42, 0.26, 0.4), mat(0x4d7a5c, 0.7), C.x + 1.3, 0.13 + i * 0.27, 5.8));
    }
    this.put(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 12), mat(0xffd21f, 0.4), C.x + 1.3, 0.86, 5.8));
  }
  #stock() {
    const names = [['蛋捲', '#e8b04a'], ['衛生紙', '#6fa8dc'], ['芒果乾', '#f08a24'], ['滴雞精', '#a23b2a'], ['韓國海苔', '#3b7d4f']];
    const cards = names.map(([n, c]) => board(256, 192, '#c79a62', [['珮珮團購', 40, 30, '#6a4215'], [n, 110, 62, c], ['還沒付錢', 166, 26, '#a01616']])); this.tex.push(...cards);
    this.boxMats = cards.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.38, 0.4), this.boxMats[(x * 2 + y * 3) % 5]); m.position.set(C.x - 1.05 + x * 0.53 + rnd(-0.03, 0.03), 0.2 + y * 0.4, 5.75 + rnd(-0.06, 0.06)); m.rotation.y = rnd(-0.1, 0.1); this.put(m); }
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.36), this.boxMats[i % 5]); m.position.set(C.x + ((i % 3) - 1) * 0.47, 0.5 + Math.floor(i / 3) * 0.37, 4.98); m.castShadow = true; this.put(m); this.boxes.push({ m, v: new THREE.Vector3(), w: new THREE.Vector3(), t: -1 }); }
  }

  // 襄理本人在裡面：人在辦公室閒著的時候借過來，走掉（被叫鈴、巡櫃）就算他自己出來了
  #bossIn() {
    const s = this.s, b = s.boss;
    if (s.bossState !== 'office' || s.bossWalker.moving) { this.a.later(3, () => { if (!this.over && !this.hasBoss) this.#bossIn(); }); return; }
    this.hasBoss = true; s.bossState = 'vault'; b.lookAt(null);
    if (this.kind === 'karaoke') { b.group.position.set(IN.x + 0.1, 0, IN.z + 0.1); s.bossWalker.yaw = 2.6; b.group.rotation.y = 2.6; b.setAction('dance'); b.setExpression('happy'); this.#mic(); }
    else { b.group.position.set(C.x - 0.75, 0.8, 5.75); s.bossWalker.yaw = undefined; b.group.rotation.set(-Math.PI / 2, 0, -Math.PI / 2, 'YXZ'); b.setAction('idle'); b.setExpression('sleepy'); this.#mask(); }
  }
  #mic() { const g = new THREE.Group(); g.add(mesh(new THREE.CylinderGeometry(0.014, 0.01, 0.14, 8), mat(0x222222, 0.4), 0, 0, 0)); g.add(mesh(new THREE.SphereGeometry(0.03, 10, 8), mat(0xc9ccd0, 0.3, 0.8), 0, 0.085, 0)); g.position.set(0, -0.08, 0.05); g.rotation.x = 0.6; this.s.boss._model.arms[1].hand.add(g); this.prop = g; }
  #mask() { const m = mesh(new THREE.BoxGeometry(0.2, 0.065, 0.04), mat(0x20242c, 0.9), 0, 0.02, 0.115); this.s.boss._model.head.add(m); this.prop = m; }
  #bossOut(run = false) {
    const s = this.s, b = s.boss; if (!this.hasBoss) return;
    this.hasBoss = false; this.prop?.removeFromParent(); this.prop = null;
    const mine = s.bossState === 'vault';
    b.group.rotation.set(0, Math.PI, 0); if (mine || b.group.position.z > 4.6) b.group.position.set(6.5, 0, 3.9);
    if (!mine) return;
    s.bossState = 'returning'; b.setExpression('forced_smile'); s.bossWalker.speed = run ? 2.6 : 1.2;
    s.bossWalker.go([V(3.9, 2.9), V(1.9, 2.4), V(-2, 2.6), s.branch.anchors.bossDoor, s.branch.anchors.bossOffice], () => { s.bossState = 'office'; s.bossWalker.yaw = Math.PI; }, 'arms_crossed');
  }

  // ---------- 每幀 ----------
  tick(dt, t) {
    const s = this.s, a = this.a;
    this.t += dt;
    const was = this.open; this.open += Math.sign(this.want - this.open) * Math.min(Math.abs(this.want - this.open), dt * 1.5);
    const k = this.open * this.open * (3 - 2 * this.open);
    this.hinge.rotation.y = -k * 1.75;
    if (this.open > 0 !== was > 0) { hole.value = this.open > 0 ? 1 : 0; this.room.visible = this.open > 0; }
    this.glow.material.opacity = this.over ? 0 : 0.35 + 0.3 * Math.sin(this.t * (this.kind === 'karaoke' ? 9 : 2.5));
    this.glow.visible = !this.over && this.open < 0.2;
    if (this.room.visible) {
      const sp = this.singing ? 3 : 1;
      if (this.ball) this.ball.rotation.y += dt * 1.4 * sp;
      this.lights.forEach((d, i) => { const w = this.t * 0.7 * sp + i * 1.7; d.position.set(C.x + Math.sin(w) * 1.5, 1.35 + Math.sin(w * 1.7 + i) * 0.95, 7.66 - (i % 3) * 0.01); });
      if (this.kind === 'nap' && this.blanket) this.blanket.scale.y = 1 + Math.sin(this.t * 2.1) * 0.12;
    }
    this.#tumble(dt);
    if (this.over) return;
    if (this.hasBoss && s.bossState !== 'vault') { this.#bossOut(); this.#end('left', this.#text('left')); return; } // 被鈴叫走了
    if (this.kind === 'stock' && !this.seen && (this.knock -= dt) <= 0) { this.knock = rnd(3, 6); s.audio.play('hit_soft', { at: { x: C.x, y: 1, z: 4.8 }, volume: 0.7 }); }
    if ((this.t > (this.seen ? 60 : 85) && !this.singing) || s.phase !== 'shift') {
      if (this.kind === 'stock') { if (!this.seen) this.#swing(true); a.later(2, () => this.#swing(false)); this.#end('left', this.#text('left')); a.say('peipei', 'vault.mine'); } else {
        this.#swing(true); a.later(1.0, () => { this.#bossOut(); a.say('boss', 'vault.count'); a.later(2.6, () => this.#swing(false)); }); this.#end('left', this.#text('left'), 1.2);
      }
    }
  }
  #swing(on) { if (this.want === (on ? 1 : 0)) return; this.want = on ? 1 : 0; this.s.audio.play(on ? 'gate_up' : 'gate_down', { at: { x: C.x, y: 1, z: C.z }, volume: 0.5, rate: 1.7 }); this.loop?.setVolume?.(on ? 1 : 0.4); if (!this.over) this.a.hit(this.hitDoor, 'vault', on ? '把門關回去（沒看到）' : '打開金庫'); }

  // 箱子從門口滾出來
  #tumble(dt) {
    for (const b of this.boxes) {
      if (b.t < 0) continue;
      b.t += dt; if (b.t < 0 || b.rest) continue;
      const m = b.m, p = m.position; b.v.y -= 9.8 * dt; p.addScaledVector(b.v, dt); m.rotation.x += b.w.x * dt; m.rotation.z += b.w.z * dt;
      p.x = Math.min(8.0, Math.max(5.2, p.x)); p.z = Math.max(2.5, p.z);
      const y = 0.18 + (b.up ?? 0);
      if (p.y < y) { p.y = y; if (b.v.y < -1.2) { b.v.y *= -0.3; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(0.4); this.s.audio.play('hit_soft', { at: p, volume: 0.7 }); } else { b.rest = true; m.rotation.x = Math.round(m.rotation.x / Math.PI) * Math.PI; m.rotation.z = Math.round(m.rotation.z / Math.PI) * Math.PI; } }
    }
  }

  use(id) {
    const s = this.s, a = this.a;
    if (this.over || this.singing) return id === 'ab:vault' && !!this.singing;
    if (id === 'ab:vault') {
      s.player.playHands('press');
      if (!this.want) { this.#look(); return true; }
      if (this.kind === 'stock' && !this.jam) { this.jam = true; this.want = 0.35; a.later(0.7, () => { this.want = 1; s.audio.play('hit_soft', { at: { x: C.x, y: 1, z: 4.4 } }); }); a.say('peipei', 'vault.jam', { delay: 0.6 }); return true; } // 箱子卡住，關不起來，再推一次
      this.#swing(false);
      a.say(this.kind === 'stock' ? 'peipei' : 'boss', this.kind === 'karaoke' ? 'vault.shut' : this.kind === 'nap' ? 'vault.shut2' : 'vault.thanks', { delay: 1.2 });
      a.later(14, () => { if (this.hasBoss) { this.#swing(true); a.later(1, () => { this.#bossOut(); a.later(2.4, () => this.#swing(false)); }); } else this.free = true; });
      this.#end('ignored', this.#text('ignored'), 0, true);
      return true;
    }
    if (id === 'ab:join' && this.seen) { this.#join(); return true; }
    if (id === 'mic' && this.seen && !(s.micCd > 0)) { s.micCd = 8; s.player.playHands('press'); s.audio.play('dingdong'); this.#broadcast(); return true; }
    return false;
  }

  #look() {
    const a = this.a, s = this.s; this.#swing(true);
    if (this.seen) return; this.seen = true; this.t = 0;
    this.join = a.add(a.hitBox(1.0, 1.1, 0.2, 'join', { karaoke: '一起唱', nap: '叫他起床', stock: '拿一箱' }[this.kind])); this.join.position.set(C.x, 1.15, 4.12); this.join.updateMatrixWorld();
    a.unhit(this.hitDoor); a.later(0.9, () => { if (!this.over) { a.remove(this.hitDoor); this.hitDoor = a.add(a.hitBox(0.7, 1.8, 0.3, 'vault', '把門關回去（沒看到）')); this.hitDoor.position.set(7.65, C.y, 4.0); } });
    if (this.kind === 'stock') {
      this.boxes.forEach((b, i) => { b.t = -0.25 - i * 0.07; b.v.set(rnd(-0.9, 0.9), rnd(0.2, 1.4), -rnd(1.6, 3.6)); b.w.set(-rnd(3, 7), 0, rnd(-4, 4)); b.up = i > 6 ? 0.34 : 0; });
      for (const b of this.boxes) { const go = b.t; b.t = -1; a.later(-go, () => { b.t = 0; }); }
      a.later(1.2, () => s.player.shake(0.4, 0.05)); a.say('peipei', 'vault.boxes', { delay: 1.8 });
    } else if (this.kind === 'karaoke') a.say('boss', 'vault.caught', { delay: 1.6 });
    else a.say('boss', 'vault.sleep', { delay: 1.8 });
  }

  #join() {
    const a = this.a, s = this.s;
    s.player.playHands('grab');
    if (this.kind === 'stock') {
      const got = this.boxes.find((b) => !b.taken) ?? this.boxes[0]; got.taken = true; got.m.visible = false;
      if (!s.held) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.16), this.boxMats[0]); a.k.pick('snack', m, '團購的蛋捲'); }
      a.say('peipei', 'vault.pay'); a.later(5, () => { this.#swing(false); }); this.#end('sang', this.#text('sang'), 0, true); return;
    }
    if (this.kind === 'nap') {
      a.say('boss', 'vault.five'); s.boss.nudge?.('head', 0, 6, 0); this.#end('sang', this.#text('sang'), 0, true);
      a.later(5, () => { this.#bossOut(); a.say('boss', 'vault.count'); a.later(2.4, () => this.#swing(false)); }); return;
    }
    // 一起唱：八秒，全大廳打拍子，最後給分
    this.singing = true; a.say('boss', 'vault.chorus'); this.loop?.setRate?.(1.12); s.boss.setAction('cheer');
    const fans = a.near(V(0, -5), 14, 9); for (const c of fans) c.person.setAction('clap');
    a.later(8, () => {
      this.singing = false; this.loop?.setRate?.(1); s.audio.play('applause'); for (const c of fans) if (c.state === 'waiting') c.person.setAction(c.idleAction);
      const t = board(640, 360, '#10204a', [['得分', 90, 60, '#ffe066'], ['61', 220, 170, '#ffffff'], ['再接再厲', 326, 36, '#5ad1ff']]); this.#texPlane(1.5, 0.84, t, C.x - 0.62, 1.75, 7.68);
      a.say('boss', 'vault.score', { delay: 0.8 }); this.#end('sang', this.#text('sang'), 0, true);
      a.later(6, () => { this.#bossOut(); a.later(2.2, () => this.#swing(false)); });
    });
  }

  // 廣播：全大廳都聽到
  #broadcast() {
    const a = this.a, s = this.s, fans = a.near(V(0, -5), 14, 12);
    if (this.kind === 'stock') {
      a.say({ person: null, name: '3 號櫃檯廣播' }, 'vault.sale', { delay: 0.8 });
      for (const c of fans) c.person.setAction('cheer');
      a.say('peipei', 'vault.unpaid', { delay: 4 }); this.#end('broadcast', this.#text('broadcast'), 0, true); a.later(8, () => this.#swing(false));
    } else {
      this.loud = s.audio.loop?.(this.kind === 'karaoke' ? 'karaoke' : 'snore', { volume: 1 }); a.later(6, () => this.loud?.stop?.(0.3));
      for (const c of fans) c.person.setAction(this.kind === 'karaoke' ? 'dance' : 'whisper');
      if (fans[0]) a.say(fans[0], this.kind === 'karaoke' ? 'vault.fan' : 'vault.shh', { delay: 2 });
      s.boss.setAction('stunned'); s.boss.setExpression('shocked');
      a.later(5.5, () => { this.#bossOut(true); a.say('boss', 'vault.count'); a.later(2.4, () => this.#swing(false)); });
      this.#end('broadcast', this.#text('broadcast'), 5.5, true, { boss: 2 });
    }
    a.later(7, () => { for (const c of fans) if (c.state === 'waiting') c.person.setAction(c.idleAction); });
  }

  #text(o) {
    return {
      karaoke: { left: '襄理於金庫內盤點現金，歷時較長，經理室表示一切正常', ignored: '行員查看金庫，襄理正在盤點，未發現異狀', sang: '襄理與行員於金庫內共同盤點，得分 61 分', broadcast: '襄理盤點金庫之聲音經廣播系統播出，來賓反應熱烈' },
      nap: { left: '襄理於金庫內盤點現金，採臥姿進行', ignored: '行員查看金庫，襄理閉目盤點中，未予打擾', sang: '行員提醒襄理盤點時間已到，襄理表示再五分鐘', broadcast: '襄理盤點金庫之鼾聲經廣播系統播出，來賓自動降低音量' },
      stock: { left: '金庫盤點：現金相符，另有團購紙箱 34 件', ignored: '行員查看金庫，紙箱 9 件自行離庫，已設法關門', sang: '行員自金庫領出蛋捲 1 箱，未填領用單', broadcast: '廣播請來賓至金庫取團購商品，當日無人付款' },
    }[this.kind][o];
  }

  #end(outcome, text, quiet = 0, keep = false, extra = {}) {
    const a = this.a; if (this.over) return;
    a.log('vault', text, extra); a.finish(this, outcome);
    a.unhit(this.hitDoor); if (this.join) a.unhit(this.join);
    a.later(quiet, () => { this.loop?.stop?.(outcome === 'sang' ? 5 : 1); });
    a.later(keep ? 18 : 8, () => { this.free = true; });
  }
  lingering() { return !this.free || this.open > 0 || this.hasBoss; }
  dispose() {
    this.loop?.stop?.(0); this.loud?.stop?.(0); hole.value = 0;
    if (this.hasBoss) { const s = this.s; this.#bossOut(); s.bossWalker.path = []; s.bossState = 'office'; s.boss.group.position.copy(s.branch.anchors.bossOffice); }
    for (const o of this.parts) { o.position.x -= 0.98; this.vault.add(o); } this.hinge.removeFromParent();
    this.a.remove(this.room); this.a.remove(this.glow); this.a.remove(this.hitDoor); this.a.remove(this.join);
    for (const t of this.tex) t.dispose();
  }
}
