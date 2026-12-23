// 可以撞倒、碰掉的東西：排隊紅龍柱（會整排被帶子拉倒）、桌面和大廳的小物。
//
// bank 線之後會提供下面兩個清單，有就直接用：
//   branch.stanchions = [{ post: Object3D（原點在底座中心、自己獨立的 mesh）, height, radius, belts: [{ to: 另一根的索引, mesh }] }]
//   branch.breakables = [{ object: 獨立的 Object3D, kind?, material: 'plastic'|'paper'|'metal'|'wood'|'glass', mass(kg), grab?: true, label? }]
// 還沒有之前，這個檔自己從現有場景做出同樣介面的暫時版本（standInStanchions／standInBreakables）。
import * as THREE from 'three';
import { LOW } from '../quality.js';
import { KINDS, kindOf } from './kinds.js';
import { makeCalculator, makePen, makeFolder, makeVouchers } from './items.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const FALL = 1.46; // 倒到底的角度（柱頭靠在底座邊緣上，不是完全貼地）
const SND = { plastic: 'plastic', paper: 'book', metal: 'metal', wood: 'wood', glass: 'plastic' };
const tmp = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), bA = new THREE.Vector3(), bB = new THREE.Vector3(), X_AXIS = new THREE.Vector3(1, 0, 0);

// ---------- 暫時版本：紅龍 ----------
// 現在的紅龍柱跟其他鋼製家具合併成同一個 mesh，動不了。這裡把那幾根從合併的 mesh 裡挖掉，換成一樣尺寸的獨立柱子。
// 挖不到（bank 線改過位置）就不做，等 branch.stanchions。
function standInStanchions(branch) {
  const M = branch.materials ?? {};
  const posts = [0, 1, 2, 3].map((k) => ({ x: -2.2 + k * 1.4, z: -2.6 }));
  const carve = (mat, inside) => {
    let n = 0;
    branch.root.traverse((o) => {
      if (!o.isMesh || o.material !== mat) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index;
      const ok = (i) => inside(pos.getX(i), pos.getY(i), pos.getZ(i));
      const count = idx ? idx.count : pos.count;
      let got = 0;
      for (let i = 0; i < count; i += 3) {
        const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
        if (!ok(a) || !ok(b) || !ok(c)) continue;
        // 把這片三角形縮成一個點（看不到，也不會被算進碰撞）
        if (idx) { if (a === b) continue; idx.setX(i + 1, a); idx.setX(i + 2, a); }
        else { pos.setXYZ(b, pos.getX(a), pos.getY(a), pos.getZ(a)); pos.setXYZ(c, pos.getX(a), pos.getY(a), pos.getZ(a)); }
        got++;
      }
      if (got) { (idx ?? pos).needsUpdate = true; n += got; }
    });
    return n;
  };
  if (!M.steel || !M.red) return [];
  const gotPosts = carve(M.steel, (x, y, z) => y < 0.96 && y > -0.01 && Math.abs(z + 2.6) < 0.19 && posts.some((p) => Math.abs(x - p.x) < 0.19));
  const gotBelts = carve(M.red, (x, y, z) => Math.abs(y - 0.85) < 0.03 && Math.abs(z + 2.6) < 0.012 && x > -2.2 && x < 2.0);
  if (!gotPosts) return [];
  const list = posts.map((p) => {
    const post = new THREE.Group(); post.position.set(p.x, 0, p.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, LOW ? 10 : 20), M.steel); pole.position.y = 0.475;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, LOW ? 12 : 24), M.steel); base.position.y = 0.02;
    pole.castShadow = base.castShadow = true; base.receiveShadow = true;
    post.add(pole, base);
    branch.root.add(post);
    return { post, height: 0.95, radius: 0.18, belts: [] };
  });
  if (gotBelts) for (let k = 0; k < 3; k++) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.01), M.red);
    mesh.castShadow = true; branch.root.add(mesh);
    list[k].belts.push({ to: k + 1, mesh });
  }
  return list;
}

// ---------- 暫時版本：桌面和大廳的小物 ----------
function wetFloorSign() {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#f6c915'; x.fillRect(0, 0, 128, 256);
  x.fillStyle = '#1c1c1c'; x.textAlign = 'center';
  x.beginPath(); x.moveTo(64, 26); x.lineTo(104, 96); x.lineTo(24, 96); x.closePath(); x.fill();
  x.fillStyle = '#f6c915'; x.font = '900 52px sans-serif'; x.fillText('!', 64, 90);
  x.fillStyle = '#1c1c1c'; x.font = '900 40px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  x.fillText('小心', 64, 150); x.fillText('地滑', 64, 196);
  x.font = '700 15px sans-serif'; x.fillText('CAUTION WET FLOOR', 64, 228);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  const edge = new THREE.MeshStandardMaterial({ color: 0xe0b70f, roughness: 0.55 });
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.62, 0.012), [edge, edge, edge, edge, s > 0 ? face : edge, s > 0 ? edge : face]);
    panel.position.set(0, 0.3, s * 0.085); panel.rotation.x = -s * 0.27; panel.castShadow = true;
    g.add(panel);
  }
  return g;
}

// 已經在場景裡的（要在建碰撞之前找出來，才不會留下看不見的碰撞）
function standInExisting(branch) {
  const out = [];
  let calc = null, penCup = null;
  branch.root.traverse((o) => {
    const p = o.geometry?.parameters;
    // 桌上那台裝飾用的計算機：0.13×0.022×0.17 的方塊
    if (o.isMesh && p && Math.abs(p.width - 0.13) < 1e-3 && Math.abs(p.height - 0.022) < 1e-3 && Math.abs(p.depth - 0.17) < 1e-3) calc ??= o;
    // 筆筒：一個桶身加三支筆的小群組
    if (o.isGroup && o.children.length === 4 && o.children.every((ch) => ch.geometry?.type === 'CylinderGeometry') && Math.abs((o.children[0].geometry.parameters.height ?? 0) - 0.105) < 1e-3) penCup ??= o;
  });
  if (calc) out.push({ object: calc, kind: 'calculator', material: 'plastic', mass: 0.2, grab: true, label: '拿計算機', make: makeCalculator });
  if (penCup) out.push({ object: penCup, kind: 'pen', material: 'plastic', mass: 0.12, grab: true, label: '拿原子筆', make: () => makePen([0xd7141a, 0x1f6fd6, 0x1c1c1c][Math.floor(Math.random() * 3)]), keep: true, spill: 'pens' });
  return out;
}

// 另外補上的（放在碰撞建好之後，用它找桌面高度）：一疊傳票、一本日結文件夾、大廳的「小心地滑」立牌
function standInAdded(branch, world) {
  const out = [];
  const A = branch.anchors ?? {};
  const deskX = A.playerSpot?.x ?? 0;
  const place = (mesh, x, z, ry) => {
    const y = world?.ready ? world.groundY(x, 1.6, z, 1.2) : -Infinity;
    if (y === -Infinity || y < 0.5) return false;
    mesh.position.set(x, y + 0.002, z); mesh.rotation.y = ry; branch.root.add(mesh);
    return true;
  };
  const vouchers = makeVouchers();
  if (place(vouchers, deskX - 1.3, 0.44, 0.22)) out.push({ object: vouchers, kind: 'vouchers', material: 'paper', mass: 0.28, grab: true, label: '拿整疊傳票', make: makeVouchers });
  const folder = makeFolder();
  if (place(folder, deskX + 1.42, 0.3, -0.2)) out.push({ object: folder, kind: 'folder', material: 'paper', mass: 0.32, grab: true, label: '拿文件夾', make: makeFolder });
  const sign = wetFloorSign();
  sign.position.set(2.9, 0, (A.entrance?.z ?? -13.2) + 1.6); sign.rotation.y = 0.5;
  branch.root.add(sign);
  out.push({ object: sign, kind: 'sign', material: 'plastic', mass: 0.6, grab: true, label: '拿「小心地滑」立牌', floor: true, radius: 0.3 });
  return out;
}

export class Breakables {
  constructor(mayhem) {
    this.m = mayhem;
    this.posts = [];
    this.items = [];
    this.skip = new Set(); // 不算進靜態碰撞的物件
    this.prev = new THREE.Vector3();
    this.timers = [];
  }

  // 第一步（建碰撞之前）：紅龍，還有場景裡本來就有、之後會被撞飛的小物
  before(branch) {
    const given = Array.isArray(branch.stanchions) && branch.stanchions.length ? branch.stanchions : null;
    this.standIn = !given;
    const list = given ?? standInStanchions(branch);
    this.posts = list.filter((s) => s?.post).map((s, i) => {
      this.skip.add(s.post);
      for (const b of s.belts ?? []) if (b.mesh) {
        this.skip.add(b.mesh);
        b.len0 ||= (b.mesh.geometry?.parameters?.width ?? 1);
      }
      return { i, obj: s.post, home: s.post.position.clone(), homeQ: s.post.quaternion.clone(), h: s.height ?? 0.95, r: s.radius ?? 0.18, belts: s.belts ?? [],
        a: 0, w: 0, dir: new THREE.Vector3(1, 0, 0), state: 'up', rest: 0, wob: 0, cool: 0 };
    });
    this.#belts();
    this.given = Array.isArray(branch.breakables) && branch.breakables.length ? branch.breakables : null;
    this.pending = this.given ?? standInExisting(branch);
    for (const b of this.pending) if (b?.object) this.skip.add(b.object);
  }

  // 第二步（碰撞建好之後）：登記小物
  after(branch, world) {
    const list = this.given ? this.pending : [...this.pending, ...standInAdded(branch, world)];
    list.forEach((b, i) => {
      if (!b?.object) return;
      const o = b.object;
      let kind = b.kind;
      if (!KINDS[kind]) { // bank 線給了不認識的種類：照材質和重量現做一個
        kind = `bk${i}`;
        KINDS[kind] = { ...kindOf('sign'), m: b.mass ?? 0.3, snd: SND[b.material] ?? 'plastic', r: b.radius ?? 0.08 };
      }
      const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3());
      const it = { i, obj: o, kind, mass: b.mass ?? kindOf(kind).m, r: b.radius ?? Math.max(0.05, Math.min(0.3, Math.max(size.x, size.z) * 0.5)), top: size.y,
        state: 'home', make: b.make ?? null, keep: !!b.keep, spill: b.spill ?? null, floor: !!b.floor || box.min.y < 0.1, label: b.label ?? '拿起來', back: 0 };
      this.items.push(it);
      if (b.grab !== false) {
        const id = `mh:${i}`;
        o.traverse((ch) => { if (ch.isMesh) { ch.userData.interact = { id, label: it.label }; branch.interact.push(ch); } });
        it.id = id;
      }
    });
  }

  reset() {
    for (const s of this.posts) { s.state = 'up'; s.a = 0; s.w = 0; s.wob = 0; s.pulled = s.bounced = false; this.#pose(s); }
    for (const it of this.items) { it.state = 'home'; it.obj.visible = true; }
    this.timers.length = 0; this.#belts();
  }

  // ---------- 拿起來（shift.js 的 #use 會問） ----------
  take(id) {
    const it = this.items.find((x) => x.id === id && x.state === 'home');
    if (!it) return null;
    let mesh = it.make ? it.make() : this.#copy(it);
    if (it.floor) { const inner = mesh; inner.scale.setScalar(0.4); mesh = new THREE.Group(); mesh.add(inner); } // 大的東西拿在手上縮小，不然擋住整個畫面
    if (!it.keep) { it.obj.visible = false; it.state = 'held'; }
    return { kind: it.kind, mesh, name: it.label.replace(/^拿/, '') };
  }
  // 丟出去或換手之後：原位過一陣子再補一個（跟印章一樣）
  release(kind, thrown) {
    const it = this.items.find((x) => x.kind === kind && x.state === 'held');
    if (!it) return;
    if (!thrown) { it.obj.visible = true; it.state = 'home'; return; }
    it.state = 'gone'; it.back = this.m.clock + 5;
  }
  // 丟出去的時候用哪個模型
  meshFor(kind) {
    const it = this.items.find((x) => x.kind === kind);
    if (!it) return null;
    return it.make ? it.make() : this.#copy(it);
  }
  #copy(it) {
    const mesh = it.obj.clone(); mesh.visible = true; mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0);
    mesh.traverse((o) => { if (o.userData.interact) o.userData = { ...o.userData, interact: undefined }; });
    return mesh;
  }

  // ---------- 被丟出去的東西打到 ----------
  hitBy(p, x, y, z, speed) {
    const J = p.K.m * speed; // 動量
    for (const s of this.posts) {
      if (s.state === 'down' || s.cool > 0) continue;
      const dx = x - s.home.x, dz = z - s.home.z, d = Math.hypot(dx, dz);
      const reach = (y < 0.07 ? s.r : 0.06) + p.r;
      if (d > reach || y > s.h + p.r) continue;
      tmp.set(p.v.x, 0, p.v.z).normalize();
      this.#push(s, tmp, J * (0.4 + 0.6 * Math.min(1, y / s.h)) * 1.6, { x, y, z });
      this.m.sound.hit(p.K.snd, 'metal', speed, { x, y, z }, { why: `紅龍柱被${p.kind}打到` });
      return true;
    }
    // 帶子
    for (const s of this.posts) for (const b of s.belts) {
      const o = this.posts[b.to]; if (!o || s.state !== 'up' || o.state !== 'up') continue;
      const ty = s.h - 0.1; if (Math.abs(y - ty) > 0.04 + p.r) continue;
      const ax = s.home.x, az = s.home.z, bx = o.home.x, bz = o.home.z;
      const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez;
      const k = ((x - ax) * ex + (z - az) * ez) / L2; if (k < 0.03 || k > 0.97) continue;
      if (Math.hypot(x - (ax + ex * k), z - (az + ez * k)) > 0.02 + p.r) continue;
      tmp.set(p.v.x, 0, p.v.z).normalize();
      this.#push(k < 0.5 ? s : o, tmp, J * 0.8, { x, y, z });
      this.#push(k < 0.5 ? o : s, tmp, J * 0.35, { x, y, z });
      this.m.sound.one('帶子被打到', 'belt_whip', { x, y, z }, { volume: Math.min(1, 0.3 + J * 0.3) });
      return true;
    }
    for (const it of this.items) {
      if (it.state !== 'home' || !it.obj.visible) continue;
      const c = it.obj.getWorldPosition(tmp);
      const dy = y - (c.y + it.top * 0.5);
      if (Math.hypot(x - c.x, z - c.z) > it.r + p.r || Math.abs(dy) > it.top * 0.5 + p.r + 0.03) continue;
      const dir = new THREE.Vector3(p.v.x, 0, p.v.z).normalize();
      this.#knock(it, dir, J / Math.max(0.05, it.mass));
      this.m.sound.hit(p.K.snd, kindOf(it.kind).snd === 'book' ? 'soft' : 'hard', speed, { x, y, z }, { why: `${it.kind}被${p.kind}打到` });
      return true;
    }
    return false;
  }

  // 人倒下來、玩家走過去撞到
  pushAt(at, dir, radius, strength) {
    for (const s of this.posts) {
      if (s.state !== 'up') continue;
      if (Math.hypot(at.x - s.home.x, at.z - s.home.z) < radius + s.r) this.#push(s, dir, strength, s.home);
    }
    for (const it of this.items) {
      if (it.state !== 'home' || !it.floor) continue;
      const c = it.obj.getWorldPosition(tmp);
      if (Math.hypot(at.x - c.x, at.z - c.z) < radius + it.r) this.#knock(it, dir.clone(), strength);
    }
  }

  // 推一根柱子。J 夠大就倒，不夠就晃兩下
  #push(s, dir, J, at) {
    if (s.state === 'down') return;
    s.dir.copy(dir).setY(0).normalize();
    if (J > 0.9) {
      if (s.state !== 'falling') { s.state = 'falling'; s.w = Math.min(5, 1.2 + J * 0.9); s.cool = 0.4; }
    } else if (J > 0.08) {
      s.wob = Math.min(0.22, J * 0.3); s.wobT = 0;
      this.m.sound.one('紅龍柱晃', 's_metal_2', s.home, { volume: Math.min(0.5, J * 0.6), rate: 1.6, gap: 0.2 });
    }
  }

  // 把小物撞飛：原本那個藏起來，換一個會動的（跟丟出去的東西用同一套物理）
  #knock(it, dir, speed) {
    if (speed < 0.6) return; // 太輕，只有聲音
    const P = this.m.projectiles;
    const from = it.obj.getWorldPosition(new THREE.Vector3()); from.y += Math.max(0.02, it.top * 0.5);
    const v = dir.multiplyScalar(Math.min(4.5, speed * 0.5)); v.y = Math.min(3, 0.8 + speed * 0.25);
    if (it.spill === 'pens') {
      for (let i = 0; i < 3; i++) P.spawn('pen', from, new THREE.Vector3(v.x + rnd(-1, 1), v.y + rnd(0, 1), v.z + rnd(-1, 1)), { mesh: makePen([0xd7141a, 0x1f6fd6, 0xf0c419][i]) });
      this.m.sound.one('筆筒翻倒', 'clatter_small', from, { volume: 0.7 });
      it.state = 'gone'; it.back = this.m.clock + 20; it.obj.visible = false;
      return;
    }
    const mesh = it.make ? it.make() : this.#copy(it);
    it.obj.getWorldQuaternion(mesh.quaternion);
    const p = P.spawn(it.kind, from, v, { mesh, spin: it.floor ? 3 : 9 });
    p.hit = true;
    if (it.floor) { p.K = { ...p.K, e: 0.15, f: 0.9 }; this.m.sound.one('立牌倒了', 'sign_flop', from, { volume: 0.9 }); }
    it.obj.visible = false; it.state = 'gone'; it.back = this.m.clock + (it.floor ? 30 : 20);
  }

  update(dt) {
    const m = this.m, now = m.clock;
    for (let i = this.timers.length - 1; i >= 0; i--) { const q = this.timers[i]; q.t -= dt; if (q.t <= 0) { this.timers.splice(i, 1); q.fn(); } }
    // 玩家走過去撞到
    const pl = m.player?.pos;
    if (pl) {
      const vx = (pl.x - this.prev.x) / Math.max(dt, 1e-3), vz = (pl.z - this.prev.z) / Math.max(dt, 1e-3), sp = Math.hypot(vx, vz);
      this.prev.copy(pl);
      if (sp > 0.6 && sp < 12) {
        tmp.set(vx / sp, 0, vz / sp);
        for (const s of this.posts) if (s.state === 'up' && s.cool <= 0 && Math.hypot(pl.x - s.home.x, pl.z - s.home.z) < 0.36) { this.#push(s, tmp, 0.5 + sp * 0.45, s.home); s.cool = 0.5; m.sound.one('撞到紅龍柱', 's_body_1', s.home, { volume: 0.5 }); }
        for (const it of this.items) if (it.floor && it.state === 'home' && Math.hypot(pl.x - it.obj.position.x, pl.z - it.obj.position.z) < 0.4) this.#knock(it, tmp.clone(), 2 + sp);
      }
    }
    for (const s of this.posts) {
      if (s.cool > 0) s.cool -= dt;
      if (s.state === 'falling') {
        s.w += (9 * Math.sin(Math.max(0.05, s.a)) + 0.5) * dt;
        s.a += s.w * dt;
        // 倒到一半，帶子拉到隔壁那根
        if (s.a > 0.55 && !s.pulled) { s.pulled = true; this.#tug(s); }
        if (s.a >= FALL) {
          s.a = FALL;
          const hitAt = tmp.copy(s.home).addScaledVector(s.dir, s.h * 0.8).setY(0.08).clone();
          if (s.w > 1.2) { // 落地：鏘一聲、彈一下
            m.sound.one('紅龍柱倒地', 'post_fall', hitAt, { volume: Math.min(1, 0.45 + s.w * 0.12), force: !s.bounced });
            if (!s.bounced) { m.puff(hitAt, 4); m.shake(0.1, 0.008, hitAt); m.onMess?.('stanchion', hitAt); }
            s.bounced = true; s.w *= -0.28;
          } else { s.w = 0; s.state = 'down'; s.rest = now + 38; }
        }
        this.#pose(s);
      } else if (s.wob > 0.002) {
        s.wobT = (s.wobT ?? 0) + dt; s.wob *= Math.exp(-dt * 3.2);
        s.a = Math.sin(s.wobT * 13) * s.wob;
        this.#pose(s);
      } else if (s.state === 'down' && now > s.rest && pl && Math.hypot(pl.x - s.home.x, pl.z - s.home.z) > 5) {
        // 沒人在旁邊的時候扶起來（晃兩下站好）
        s.state = 'up'; s.a = 0; s.w = 0; s.pulled = s.bounced = false; s.wob = 0.2; s.wobT = 0;
      } else if (s.state === 'up' && s.a !== 0) { s.a = 0; this.#pose(s); }
    }
    this.#belts();
    for (const it of this.items) if (it.state === 'gone' && now > it.back) { it.state = 'home'; it.obj.visible = true; }
  }

  // 倒下去的那根把帶子拉緊，隔壁被拖倒（延遲一點點，看得出是一根接一根）
  #tug(s) {
    const pull = (o) => {
      if (!o || o.state !== 'up') return;
      const top = this.#top(s, tmp), ox = o.home.x, oz = o.home.z;
      const slack = Math.hypot(s.home.x - ox, s.home.z - oz) + 0.1;
      // 倒到底時柱頭的位置
      const ex = s.home.x + s.dir.x * s.h * 0.98, ez = s.home.z + s.dir.z * s.h * 0.98;
      if (Math.hypot(ex - ox, ez - oz) < slack) return; // 往隔壁倒，帶子是鬆的
      const dir = new THREE.Vector3(ex - ox, 0, ez - oz).normalize();
      this.timers.push({ t: 0.16, fn: () => { this.m.sound.one('帶子拉緊', 'belt_whip', o.home, { volume: 0.7 }); this.#push(o, dir, 2.2, o.home); } });
    };
    for (const b of s.belts) pull(this.posts[b.to]);
    for (const o of this.posts) if (o.belts.some((b) => b.to === s.i)) pull(o);
  }

  #pose(s) {
    // 繞底座邊緣倒下去
    tmp.set(s.dir.z, 0, -s.dir.x);
    tmpQ.setFromAxisAngle(tmp, s.a);
    s.obj.quaternion.copy(tmpQ).multiply(s.homeQ);
    const edge = Math.min(1, Math.abs(s.a) / 0.3) * s.r * 0.9;
    s.obj.position.set(s.home.x + s.dir.x * edge * (1 - Math.cos(s.a)), s.home.y + Math.sin(Math.abs(s.a)) * s.r * 0.9, s.home.z + s.dir.z * edge * (1 - Math.cos(s.a)));
  }

  #top(s, out) { return out.set(0, s.h - 0.1, 0).applyQuaternion(s.obj.quaternion).add(s.obj.position); }

  // 帶子：兩根柱頭之間拉一條
  #belts() {
    for (const s of this.posts) for (const belt of s.belts) {
      const o = this.posts[belt.to]; if (!o || !belt.mesh) continue;
      this.#top(s, bA); this.#top(o, bB);
      belt.mesh.position.copy(bA).add(bB).multiplyScalar(0.5);
      belt.mesh.scale.set(bA.distanceTo(bB) / (belt.len0 || 1), 1, 1);
      belt.mesh.quaternion.setFromUnitVectors(X_AXIS, tmp.subVectors(bB, bA).normalize());
    }
  }
}
