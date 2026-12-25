// 可以撞倒、碰掉的東西：排隊紅龍柱（會整排被帶子拉倒）、桌面和大廳的小物。
//
// 場景有給就用場景的（bank 線，說明在 src/scene/stanchions.js、src/scene/dressing.js 開頭）：
//   branch.stanchions = { posts: [{ group, pos, r, h, standing, belts }], belts: [{ a, b, attached, release(), attach() }], setStanding(post, bool) }
//       柱子我們直接轉 group；帶子它自己會跟著重拉；倒了／扶起來要叫 setStanding，擋路的框才會跟著變
//   branch.breakables = [{ id, kind, material, pos, size, ry, taken, take() }]
//       全部合在一個 mesh 裡，take() 才拆成獨立的 Mesh。種類對照表是下面的 BANK
// 場景沒給的才用這個檔自己做的替身（standInStanchions／standInExisting／standInAdded）。
import * as THREE from 'three';
import { LOW } from '../quality.js';
import { KINDS, kindOf } from './kinds.js';
import { makePen, makeFolder, makeVouchers } from './items.js';

// bank 線的小東西 → 我們這邊的種類（kinds.js）、叫什麼、多重（公斤）。grab: false 是太重不能拿來丟，只能撞倒
const BANK = {
  sanitizer: ['sanitizer', '乾洗手', 0.3], mug: ['mug', '馬克杯', 0.35], tray: ['tray', '文件盤', 0.25], vouchers: ['vouchers', '整疊傳票', 0.28],
  penCup: ['pen', '原子筆', 0.12, { spill: 'pens', keep: true }], tissue: ['tissue', '面紙盒', 0.15], stapler: ['stapler', '釘書機', 0.3], inkpad: ['inkpad', '印泥', 0.15],
  cactus: ['cactus', '仙人掌', 0.4], deskCal: ['deskcal', '桌曆', 0.15], plush: ['plush', '娃娃', 0.1], invoiceBox: ['invoicebox', '發票箱', 0.4],
  flyers: ['flyers', '一疊傳單', 0.2], snack: ['snack', '餅乾', 0.1], glasses: ['glasses', '老花眼鏡', 0.03], wetSign: ['sign', '「小心地滑」立牌', 0.6],
  extinguisher: ['extinguisher', '滅火器', 4, { grab: false }], suggestion: ['suggestion', '意見箱', 1.5, { grab: false }],
  clipboard: ['clipboard', '板夾', 0.2], binder: ['folder', '文件夾', 0.5], coinRoll: ['coinroll', '硬幣捲', 0.25],
};
const BANK_SND = { 紙: 'book', 塑膠: 'plastic', 金屬: 'wood', 玻璃: 'click', 布: 'soft', 木: 'wood' };
const PROXY = new THREE.MeshBasicMaterial({ visible: false }); // 看不到、不會畫，只給準星點

const rnd = (a, b) => a + Math.random() * (b - a);
const FALL = 1.46; // 倒到底的角度（柱頭靠在底座邊緣上，不是完全貼地）
const WALK = 2.6; // 玩家走路的速度（player.js）
const BELT_REACH = 0.41; // 人貼在帶子的擋路框上時離帶子 0.38（框比帶子寬 0.1，人的半徑 0.28）
const BELT_PULL = 0.65; // 正對著帶子頂這麼多秒就扯倒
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
export function wetFloorSign() {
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
  if (calc) out.push({ object: calc, kind: 'calculator', material: 'plastic', mass: 0.2, grab: true, label: '拿計算機' }); // 不給 make：拿起來、飛出去的都照抄桌上這一台，不會變成另一款
  if (penCup) out.push({ object: penCup, kind: 'pen', material: 'plastic', mass: 0.12, grab: true, label: '拿原子筆', make: () => makePen([0xd7141a, 0x1f6fd6, 0x1c1c1c][Math.floor(Math.random() * 3)]), keep: true, spill: 'pens' });
  return out;
}

// 另外補上的（放在碰撞建好之後，用它找桌面高度）：一疊傳票、一本日結文件夾、大廳的「小心地滑」立牌
function standInAdded(branch, world, has = () => false) {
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
  if (!has('vouchers', deskX - 1.3, 0.44) && place(vouchers, deskX - 1.3, 0.44, 0.22)) out.push({ object: vouchers, kind: 'vouchers', material: 'paper', mass: 0.28, grab: true, label: '拿整疊傳票', make: makeVouchers });
  const folder = makeFolder();
  if (!has('binder', deskX + 1.42, 0.3) && place(folder, deskX + 1.42, 0.3, -0.2)) out.push({ object: folder, kind: 'folder', material: 'paper', mass: 0.32, grab: true, label: '拿文件夾', make: makeFolder });
  if (has('wetSign')) return out; // 場景自己有立牌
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
    const st = branch.stanchions;
    this.st = st?.posts?.length ? st : null; // 場景給的紅龍
    this.standIn = !this.st;
    this.ownBelts = []; // 替身的帶子要自己拉；場景給的帶子自己會跟
    let list;
    if (this.st) {
      const at = new Map(this.st.posts.map((p, i) => [p, i]));
      list = this.st.posts.map((p) => ({ post: p.group, height: p.h, radius: p.r, beltY: 0.925, ref: p,
        links: (p.belts ?? []).map((b) => ({ to: at.get(b.a === p ? b.b : b.a), ref: b })) }));
      for (const b of this.st.belts ?? []) if (b.mesh) this.skip.add(b.mesh);
    } else {
      list = standInStanchions(branch).map((x) => ({ ...x, links: [] }));
      list.forEach((x, i) => { for (const b of x.belts) if (list[b.to]) {
        x.links.push({ to: b.to, ref: null }); list[b.to].links.push({ to: i, ref: null });
        this.ownBelts.push({ a: i, b: b.to, mesh: b.mesh, len0: b.mesh.geometry?.parameters?.width ?? 1 }); this.skip.add(b.mesh);
      } });
    }
    this.posts = list.filter((x) => x?.post).map((x, i) => {
      this.skip.add(x.post);
      return { i, obj: x.post, ref: x.ref ?? null, home: x.post.position.clone(), homeQ: x.post.quaternion.clone(), h: x.height ?? 0.95, r: x.radius ?? 0.18,
        beltY: x.beltY ?? (x.height ?? 0.95) - 0.1, links: x.links, a: 0, w: 0, dir: new THREE.Vector3(1, 0, 0), state: 'up', rest: 0, wob: 0, cool: 0 };
    });
    this.#belts();
    this.bank = Array.isArray(branch.breakables) && branch.breakables.length ? branch.breakables : null; // 場景給的小東西
    if (this.bank) branch.root.traverse((o) => { if (o.isMesh && o.name === '小東西') this.skip.add(o); }); // 整包不算靜態碰撞，一件一件另外算
    this.pending = standInExisting(branch);
    for (const b of this.pending) if (b?.object) this.skip.add(b.object);
  }

  // 第二步（碰撞建好之後）：登記小物
  after(branch, world) {
    this.root = branch.root;
    const bank = this.bank ?? [];
    const has = (kind, x, z) => bank.some((b) => b.kind === kind && (x === undefined || Math.hypot(b.pos.x - x, b.pos.z - z) < 0.5));
    const add = (it, grab) => {
      it.i = this.items.length; it.state = 'home'; it.back = 0;
      this.items.push(it);
      if (grab) it.id = `mh:${it.i}`;
      return it;
    };
    // 替身：桌上本來就有的、另外補的
    for (const b of [...this.pending, ...standInAdded(branch, world, has)]) {
      if (!b?.object) continue;
      const o = b.object;
      let kind = b.kind;
      if (!KINDS[kind]) { kind = `bk${this.items.length}`; KINDS[kind] = { ...kindOf('sign'), m: b.mass ?? 0.3, snd: SND[b.material] ?? 'plastic', r: b.radius ?? 0.08 }; }
      const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3());
      const it = add({ obj: o, kind, mass: b.mass ?? kindOf(kind).m, r: b.radius ?? Math.max(0.05, Math.min(0.3, Math.max(size.x, size.z) * 0.5)), top: size.y,
        pos: new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2),
        make: b.make ?? null, keep: !!b.keep, spill: b.spill ?? null, floor: !!b.floor || box.min.y < 0.1, label: b.label ?? '拿起來' }, b.grab !== false);
      if (it.id) o.traverse((ch) => { if (ch.isMesh) { ch.userData.interact = { id: it.id, label: it.label }; branch.interact.push(ch); } });
    }
    // 場景給的
    for (const b of bank) {
      const [kind, name, mass, opt = {}] = BANK[b.kind] ?? [null, '東西', 0.3];
      let k = kind;
      if (!KINDS[k]) { k = `bk_${b.kind}`; KINDS[k] ??= { ...kindOf('sign'), m: mass, snd: BANK_SND[b.material] ?? 'plastic', r: Math.max(0.04, Math.min(0.12, Math.max(b.size.x, b.size.z) * 0.5)) }; }
      const it = add({ src: b, kind: k, mass, r: Math.max(0.05, Math.min(0.3, Math.max(b.size.x, b.size.z) * 0.5)), top: b.size.y, pos: b.pos,
        make: opt.spill ? () => makePen([0xd7141a, 0x1f6fd6, 0x1c1c1c][Math.floor(Math.random() * 3)]) : null, keep: !!opt.keep, spill: opt.spill ?? null,
        floor: b.pos.y < 0.1, label: `拿${name}` }, opt.grab !== false);
      if (!it.id) continue;
      // 準星點得到的框（合併的 mesh 分不出哪一件）
      const px = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.07, b.size.x), Math.max(0.05, b.size.y), Math.max(0.07, b.size.z)), PROXY);
      px.position.set(b.pos.x, b.pos.y + b.size.y / 2, b.pos.z); px.rotation.y = b.ry ?? 0;
      px.userData.interact = { id: it.id, label: it.label };
      branch.root.add(px); branch.interact.push(px); it.proxy = px;
    }
  }

  reset() {
    for (const s of this.posts) { s.state = 'up'; s.a = 0; s.w = 0; s.wob = 0; s.pulled = s.bounced = false; this.#pose(s); this.#stood(s, true); }
    for (const it of this.items) { it.state = 'home'; this.#show(it, true); }
    this.timers.length = 0; this.tidy = null; this.#belts();
  }

  // 原位那一個要不要看得到。場景給的東西第一次被動到才從合併的 mesh 拆出來
  #show(it, on) {
    if (it.src) {
      if (on && !it.src.taken) { /* 還在原本那包裡 */ } else {
        const m = it.src.take();
        if (m.parent !== this.root) this.root.add(m);
        m.position.copy(it.pos); m.rotation.set(0, it.src.ry ?? 0, 0); m.visible = on;
        this.dirty = true;
      }
      if (it.proxy) it.proxy.visible = on;
    } else it.obj.visible = on;
  }

  // ---------- 拿起來（shift.js 的 #use 會問） ----------
  take(id) {
    const it = this.items.find((x) => x.id === id && x.state === 'home');
    if (!it) return null;
    let mesh = this.#copy(it);
    if (it.floor) { const inner = mesh; inner.scale.setScalar(0.4); mesh = new THREE.Group(); mesh.add(inner); } // 大的東西拿在手上縮小，不然擋住整個畫面
    if (!it.keep) { this.#show(it, false); it.state = 'held'; }
    return { kind: it.kind, mesh, name: it.label.replace(/^拿/, '') };
  }
  // 丟出去或換手之後：原位過一陣子再補一個（跟印章一樣）
  release(kind, thrown, p = null) {
    const it = this.items.find((x) => x.kind === kind && x.state === 'held');
    if (!it) return;
    if (!thrown) { this.#show(it, true); it.state = 'home'; return; }
    it.state = 'gone'; it.back = this.m.clock + (it.src ? 25 : 5); it.flown = p;
  }
  // 丟出去的時候用哪個模型
  meshFor(kind) {
    const it = this.items.find((x) => x.kind === kind && x.state === 'held') ?? this.items.find((x) => x.kind === kind);
    if (!it) return null;
    return this.#copy(it);
  }
  // 一個可以拿在手上、丟出去的模型（原點在正中央）
  #copy(it) {
    if (it.make) return it.make();
    if (it.src) {
      const was = it.src.taken, m = it.src.take();
      if (!was) { m.visible = true; if (it.proxy) it.proxy.visible = true; this.dirty = true; }
      const c = new THREE.Mesh(m.geometry, m.material); c.castShadow = true; c.position.y = -it.top / 2;
      const g = new THREE.Group(); g.add(c);
      return g;
    }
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
    for (const s of this.posts) for (const b of s.links) {
      const o = this.posts[b.to]; if (!o || o.i < s.i || s.state !== 'up' || o.state !== 'up' || b.ref?.attached === false) continue;
      const ty = s.beltY; if (Math.abs(y - ty) > 0.04 + p.r) continue;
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
      if (it.state !== 'home') continue;
      const c = it.pos;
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
      if (Math.hypot(at.x - it.pos.x, at.z - it.pos.z) < radius + it.r) this.#knock(it, dir.clone(), strength);
    }
  }

  // 有人把檯面上的東西掃掉、拍桌震起來（rage-acts.js）：box 裡最多 n 件飛出去，回傳動了幾件
  sweep({ x0, x1, z0, z1 }, dir, speed, n = 4) {
    const L = this.items.filter((it) => it.state === 'home' && !it.floor && it.pos.y > 0.9 && it.pos.x > x0 && it.pos.x < x1 && it.pos.z > z0 && it.pos.z < z1).sort((a, b) => a.mass - b.mass).slice(0, n);
    for (const it of L) this.#knock(it, dir.clone(), speed / (0.7 + it.mass * 0.6));
    return L.length;
  }

  // 玩家用走的頂到帶子（兩根站著的柱子中間那一段；柱子旁邊那一小段是上面「撞到柱子」在管）。
  // 碰到的那一下：兩端的柱子晃一下、帶子繃一聲。一直往裡頂：越晃越大，頂超過半秒多就把近的那根扯倒，
  // 隔壁照原本的規則被帶子拖倒。斜斜擦過去只算一點點，貼著帶子平行走不算。
  // 自動走路不算；客人走路本來就不經過這裡。
  #lean(P, auto, vx, vz, sp, dt) {
    const pl = P.pos, go = P.moving && !auto;
    for (const s of this.posts) for (const b of s.links) {
      const o = this.posts[b.to]; if (!o || o.i < s.i) continue;
      let d = 0, k = 0, nx = 0, nz = 0;
      if (go && s.state === 'up' && o.state === 'up' && b.ref?.attached !== false) {
        const ex = o.home.x - s.home.x, ez = o.home.z - s.home.z;
        k = ((pl.x - s.home.x) * ex + (pl.z - s.home.z) * ez) / (ex * ex + ez * ez);
        nx = s.home.x + ex * k - pl.x; nz = s.home.z + ez * k - pl.z; // 從人指向帶子
        d = k > 0.02 && k < 0.98 ? Math.hypot(nx, nz) : 0;
      }
      // 沒貼著帶子，或是正在離開：頂的力道慢慢放掉
      if (d < 0.05 || d > BELT_REACH || (vx * nx + vz * nz) / d < -0.05) {
        b.press = Math.max(0, (b.press ?? 0) - dt * 1.5);
        if (!b.press) b.stage = 0;
        continue;
      }
      const near = k < 0.5 ? s : o, far = k < 0.5 ? o : s;
      const at = { x: pl.x + nx, y: s.beltY, z: pl.z + nz };
      tmp.set(nx / d, 0, nz / d);
      const shake = (J, volume, rate) => {
        this.#push(near, tmp, J, near.home); this.#push(far, tmp, J * 0.6, far.home);
        this.m.sound.one('撞到帶子', 'belt_whip', at, { volume, rate, gap: 0.25 });
      };
      if (!b.stage) { b.stage = 1; shake(0.5, 0.3, 0.75); } // 剛碰到
      b.press = (b.press ?? 0) + dt * Math.max(0, 1 - sp / WALK); // 被擋住多少就算頂多少
      if (b.stage === 1 && b.press > BELT_PULL * 0.5) { b.stage = 2; shake(0.85, 0.45, 0.9); } // 還在頂：繃得更緊
      if (b.press > BELT_PULL) { // 扯倒
        b.press = 0; b.stage = 0;
        this.m.sound.one('帶子被扯下來', 'belt_whip', at, { volume: 0.7 });
        this.#push(near, tmp, 1.3, near.home); near.cool = 0.5;
      }
    }
  }

  // 推一根柱子。J 夠大就倒，不夠就晃兩下
  #push(s, dir, J, at) {
    if (s.state === 'down') return;
    s.dir.copy(dir).setY(0).normalize();
    if (J > 0.9) {
      if (s.state !== 'falling') { s.state = 'falling'; s.w = Math.min(5, 1.2 + J * 0.9); s.cool = 0.4; this.#stood(s, false); }
    } else if (J > 0.08) {
      s.wob = Math.min(0.22, J * 0.3); s.wobT = 0;
      this.m.sound.one('紅龍柱晃', 's_metal_2', s.home, { volume: Math.min(0.5, J * 0.6), rate: 1.6, gap: 0.2 });
    }
  }

  // 把小物撞飛：原本那個藏起來，換一個會動的（跟丟出去的東西用同一套物理）
  #knock(it, dir, speed) {
    if (speed < 0.6) return; // 太輕，只有聲音
    const P = this.m.projectiles;
    const from = it.pos.clone(); from.y += Math.max(0.02, it.top * 0.5);
    const v = dir.multiplyScalar(Math.min(4.5, speed * 0.5)); v.y = Math.min(3, 0.8 + speed * 0.25);
    if (it.spill === 'pens') {
      for (let i = 0; i < 3; i++) P.spawn('pen', from, new THREE.Vector3(v.x + rnd(-1, 1), v.y + rnd(0, 1), v.z + rnd(-1, 1)), { mesh: makePen([0xd7141a, 0x1f6fd6, 0xf0c419][i]) });
      this.m.sound.one('筆筒翻倒', 'clatter_small', from, { volume: 0.7 });
      it.state = 'gone'; it.back = this.m.clock + 20; this.#show(it, false);
      return;
    }
    const mesh = this.#copy(it);
    if (it.obj) it.obj.getWorldQuaternion(mesh.quaternion); else mesh.rotation.y = it.src?.ry ?? 0;
    const p = P.spawn(it.kind, from, v, { mesh, spin: it.floor ? 3 : 9 });
    p.hit = true; it.flown = p;
    if (it.floor) {
      p.K = { ...p.K, e: 0.15, f: 0.9 };
      if (it.mass > 1) this.m.sound.one('重的東西倒了', 'post_fall', from, { volume: 0.8, rate: 0.8 });
      else this.m.sound.one('立牌倒了', 'sign_flop', from, { volume: 0.9 });
    }
    this.#show(it, false); it.state = 'gone'; it.back = this.m.clock + (it.floor ? 30 : 20);
  }

  update(dt) {
    const m = this.m, now = m.clock;
    for (let i = this.timers.length - 1; i >= 0; i--) { const q = this.timers[i]; q.t -= dt; if (q.t <= 0) { this.timers.splice(i, 1); q.fn(); } }
    // 玩家走過去撞到
    const pl = m.player?.pos;
    if (pl) {
      const vx = (pl.x - this.prev.x) / Math.max(dt, 1e-3), vz = (pl.z - this.prev.z) / Math.max(dt, 1e-3), sp = Math.hypot(vx, vz);
      this.prev.copy(pl);
      // 自動走路（按住 Q、提示條帶路）不是玩家自己去撞的：不弄倒紅龍
      const P = m.player, auto = !!((P.keys?.q || P.autoHeld || P.guideT > 0) && P.autoTarget);
      if (sp > 0.6 && sp < 12) {
        tmp.set(vx / sp, 0, vz / sp);
        // 場景的紅龍有擋路的框（柱子外面再多 0.1），玩家貼上去就算撞到
        const near = this.st ? 0.45 : 0.36;
        if (!auto) for (const s of this.posts) if (s.state === 'up' && s.cool <= 0 && Math.hypot(pl.x - s.home.x, pl.z - s.home.z) < near && (pl.x - s.home.x) * vx + (pl.z - s.home.z) * vz < 0) { this.#push(s, tmp, 0.5 + sp * 0.45, s.home); s.cool = 0.5; m.sound.one('撞到紅龍柱', 's_body_1', s.home, { volume: 0.5 }); }
        for (const it of this.items) if (it.floor && it.state === 'home' && Math.hypot(pl.x - it.pos.x, pl.z - it.pos.z) < it.r + 0.3) this.#knock(it, tmp.clone(), (2 + sp) / Math.max(1, it.mass));
      }
      this.#lean(P, auto, vx, vz, sp, dt);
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
          } else { s.w = 0; s.state = 'down'; s.rest = now + 14; this.dirty = true; }
        }
        this.#pose(s);
      } else if (s.wob > 0.002) {
        s.wobT = (s.wobT ?? 0) + dt; s.wob *= Math.exp(-dt * 3.2);
        s.a = Math.sin(s.wobT * 13) * s.wob;
        this.#pose(s);
      } else if (s.state === 'down' && now > s.rest + 80 && pl && Math.hypot(pl.x - s.home.x, pl.z - s.home.z) > 5) {
        this.raise(s); // 警衛一直沒空（被叫去別的地方），沒人在旁邊的時候自己站回去
      } else if (s.state === 'up' && s.a !== 0) { s.a = 0; this.#pose(s); }
    }
    this.#belts();
    for (const it of this.items) if (it.state === 'gone' && now > it.back) {
      const p = it.flown; it.flown = null; // 飛出去的那個還躺在旁邊：同一個東西，收掉再放回原位
      if (p && !p.dead && Math.hypot(p.mesh.position.x - it.pos.x, p.mesh.position.z - it.pos.z) < 2.5) m.projectiles.remove(p);
      it.state = 'home'; this.#show(it, true);
    }
    // 倒了一陣子、沒有再倒新的：請警衛過來一根一根扶（reactions.js 的 guardTidy；他在忙就晚點再問）
    if (!this.tidy && now > (this.askAt ?? 0)) {
      const down = this.posts.filter((s) => s.state === 'down');
      if (down.length && down.every((s) => now > s.rest) && !this.posts.some((s) => s.state === 'falling')) {
        this.askAt = now + 4;
        const spots = down.map((s) => ({ at: s.home, fix: () => this.raise(s) }));
        if (m.react?.guardTidy?.(spots, () => { this.tidy = null; })) this.tidy = spots;
      }
    }
    // 省電模式的影子只算一次，東西搬動過要請場景重算（一次搬很多只叫一次）
    if (this.dirty && now > (this.dirtyAt ?? 0)) { this.dirty = false; this.dirtyAt = now + 0.5; m.s?.onStaticChange?.(); }
  }

  // 把一根倒掉的柱子扶起來（晃兩下站好），帶子接回去
  raise(s) {
    if (s.state !== 'down') return;
    s.state = 'up'; s.a = 0; s.w = 0; s.pulled = s.bounced = false; s.wob = 0.2; s.wobT = 0;
    this.#pose(s); this.#stood(s, true);
    this.m.sound.one('紅龍柱扶起來', 's_metal_1', s.home, { volume: 0.5, rate: 1.3 });
  }

  // 告訴場景這根站著還是倒了（擋路的框跟著變），站回去的時候把鬆掉的帶子接回去
  #stood(s, up) {
    if (!s.ref) return;
    if (s.ref.standing !== up) this.st.setStanding?.(s.ref, up);
    if (up) for (const l of s.links) if (l.ref && !l.ref.attached && this.posts[l.to]?.state === 'up') l.ref.attach?.();
    this.dirty = true;
  }

  // 倒下去的那根把帶子拉緊，隔壁被拖倒（延遲一點點，看得出是一根接一根）
  #tug(s) {
    const pull = (o) => {
      if (!o || o.state !== 'up') return;
      const ox = o.home.x, oz = o.home.z;
      const slack = Math.hypot(s.home.x - ox, s.home.z - oz) + 0.1;
      // 倒到底時柱頭的位置
      const ex = s.home.x + s.dir.x * s.h * 0.98, ez = s.home.z + s.dir.z * s.h * 0.98;
      if (Math.hypot(ex - ox, ez - oz) < slack) return; // 往隔壁倒，帶子是鬆的
      const dir = new THREE.Vector3(ex - ox, 0, ez - oz).normalize();
      this.timers.push({ t: 0.16, fn: () => { this.m.sound.one('帶子拉緊', 'belt_whip', o.home, { volume: 0.7 }); this.#push(o, dir, 2.2, o.home); } });
    };
    for (const l of s.links) if (l.ref?.attached !== false) pull(this.posts[l.to]);
  }

  #pose(s) {
    // 繞底座邊緣倒下去
    tmp.set(s.dir.z, 0, -s.dir.x);
    tmpQ.setFromAxisAngle(tmp, s.a);
    s.obj.quaternion.copy(tmpQ).multiply(s.homeQ);
    const edge = Math.min(1, Math.abs(s.a) / 0.3) * s.r * 0.9;
    s.obj.position.set(s.home.x + s.dir.x * edge * (1 - Math.cos(s.a)), s.home.y + Math.sin(Math.abs(s.a)) * s.r * 0.9, s.home.z + s.dir.z * edge * (1 - Math.cos(s.a)));
  }

  #top(s, out) { return out.set(0, s.beltY, 0).applyQuaternion(s.obj.quaternion).add(s.obj.position); }

  // 替身的帶子：兩根柱頭之間拉一條（場景給的帶子自己會跟著柱頭重拉）
  #belts() {
    for (const belt of this.ownBelts ?? []) {
      this.#top(this.posts[belt.a], bA); this.#top(this.posts[belt.b], bB);
      belt.mesh.position.copy(bA).add(bB).multiplyScalar(0.5);
      belt.mesh.scale.set(bA.distanceTo(bB) / (belt.len0 || 1), 1, 1);
      belt.mesh.quaternion.setFromUnitVectors(X_AXIS, tmp.subVectors(bB, bA).normalize());
    }
  }
}
