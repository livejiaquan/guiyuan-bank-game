// 櫃員的防身用品：小皮鞭、拆信刀、手槍、霰彈槍。櫃檯底下多一個抽屜，打開拿；之後按 R（手機按小鍵）隨時切換、收起來。
// 這個檔只管「拿在手上、按下去、打到什麼」：模型、手上的動作、準星、命中判定、子彈打到場景。
// 打到人之後怎麼辦（倒地、收屍、警察）在 cleanup.js。
// 造型都是自己捏的虛構款，子彈是硬幣和桂圓乾。不流血：噴出來的是鈔票、號碼牌、紙屑。
// 做法參考：Postal 2（可以好好辦事，也可以動手，世界照常運轉）、Vlambeer 的打擊感（頓格、後座力、彈殼、鏡頭震動）。
import * as THREE from 'three';
import { LOW } from '../quality.js';
import { Aftermath } from './cleanup.js';

// ---------- 數字都在這裡 ----------
// cd 兩下之間最短間隔（秒）、reach 打得到多遠（公尺）、dmg 一下扣幾格（客人 2 格）、head 打頭扣幾格、
// mag 一個彈匣幾發、reload 換彈幾秒、kick 後座力、power 交給倒地系統的力道
export const WEAPONS = {
  whip: { name: '小皮鞭', verb: '抽', cd: 0.24, reach: 3.6, melee: true, dmg: 0, power: 0.7 },
  knife: { name: '拆信刀', verb: '捅', cd: 0.5, reach: 2.8, melee: true, dmg: 1, power: 1 },
  pistol: { name: '手槍', verb: '開槍', cd: 0.3, reach: 40, dmg: 1, head: 2, mag: 8, reload: 1.5, kick: 0.05, power: 1.3, loud: true },
  shotgun: { name: '霰彈槍', verb: '開槍', cd: 1.1, reach: 20, dmg: 2, head: 2, mag: 2, reload: 1.9, kick: 0.13, power: 2.4, pellets: 8, spread: 0.075, loud: true },
};
export const ORDER = ['whip', 'knife', 'pistol', 'shotgun'];
const SHOTGUN_FULL = 9; // 霰彈槍這個距離以內一槍倒，再遠只算一格
const AIM_ASSIST = { touch: 0.15, mouse: 0.03 }; // 準星離人多近（弧度）會自動帶過去
const SWITCH_KEY = 'r'; // 切換武器（輪一圈回到空手）
const GUARD_KEY = 'g'; // 叫警衛處理
const MAX_HOLES = LOW ? 10 : 28; // 場景上最多留幾個彈孔
const DRAWER = { x: 0.82, y: 1.05 - 0.11, z: 0.61, w: 0.46, open: 0.24 }; // 抽屜在 3 號櫃檯底下、現金抽屜右邊

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const DUST = { hard: [0xe9e6de, 0xcfcac0], glass: [0xdff3f7, 0xffffff], metal: [0xffe9a8, 0xffffff], wood: [0xc79a62, 0xa77a45], soft: [0xf0ebe2, 0xd9d3c3], tile: [0xf3f1ec, 0xdad6cd], screen: [0x2c3138, 0x7fd0ff] };

const mat = (color, rough = 0.5, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
const cyl = (r1, r2, len, m, x = 0, y = 0, z = 0, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); return o; };

// ---------- 模型（-Z 是槍口／刀尖的方向，原點在握把） ----------
function makeModels() {
  const steel = mat(0x3a3f45, 0.35, 0.7), green = mat(0x1f7a55, 0.55), white = mat(0xf2f0e8, 0.5), brass = mat(0xd4af37, 0.3, 0.8), wood = mat(0x8a5a33, 0.6), red = mat(0xc22a22, 0.5), dark = mat(0x23262a, 0.6);
  // 手槍：方方的滑套、綠色握把、白色貼條（像行裡的財產標籤）
  const pistol = new THREE.Group();
  pistol.add(box(0.034, 0.042, 0.19, steel, 0, 0.05, -0.06), box(0.03, 0.1, 0.045, green, 0, -0.01, 0.01), box(0.036, 0.012, 0.05, white, 0, 0.05, -0.03),
    cyl(0.009, 0.009, 0.03, dark, 0, 0.052, -0.165), box(0.008, 0.03, 0.05, steel, 0, 0.018, -0.04));
  pistol.userData.muzzle = new THREE.Vector3(0, 0.052, -0.19);
  // 霰彈槍：兩根管子、木頭槍托
  const shotgun = new THREE.Group();
  shotgun.add(cyl(0.016, 0.016, 0.5, steel, -0.017, 0.045, -0.28), cyl(0.016, 0.016, 0.5, steel, 0.017, 0.045, -0.28), box(0.06, 0.05, 0.16, wood, 0, 0.03, -0.16),
    box(0.05, 0.06, 0.12, steel, 0, 0.04, -0.03), box(0.042, 0.075, 0.2, wood, 0, 0.0, 0.11), box(0.062, 0.014, 0.06, white, 0, 0.068, -0.03));
  shotgun.userData.muzzle = new THREE.Vector3(0, 0.045, -0.54);
  // 拆信刀：黃銅刀身、綠色刀柄
  const knife = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.001, 0.014, 0.19, 4), brass); blade.rotation.set(-Math.PI / 2, 0, 0); blade.scale.z = 0.22; blade.position.set(0, 0.02, -0.16);
  knife.add(blade, box(0.05, 0.008, 0.012, brass, 0, 0.02, -0.06), box(0.022, 0.018, 0.1, green, 0, 0.02, 0));
  knife.userData.muzzle = new THREE.Vector3(0, 0.02, -0.26);
  // 小皮鞭：握把加一節一節的鞭子
  const whip = new THREE.Group();
  whip.add(cyl(0.014, 0.012, 0.13, red, 0, 0.02, 0.0), cyl(0.017, 0.017, 0.016, brass, 0, 0.02, -0.066));
  const lash = [];
  let parent = whip, z = -0.075;
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Group(); seg.position.set(0, i ? 0 : 0.02, z); parent.add(seg);
    const len = 0.1;
    seg.add(cyl(0.007 - i * 0.0007, 0.0065 - i * 0.0007, len, dark, 0, 0, -len / 2, 6));
    lash.push(seg); parent = seg; z = -len;
  }
  whip.userData.lash = lash; whip.userData.muzzle = new THREE.Vector3(0, 0.02, -0.6);
  whip.scale.setScalar(1.5); knife.scale.setScalar(1.5);
  const all = { whip, knife, pistol, shotgun };
  for (const g of Object.values(all)) g.traverse((o) => { if (o.isMesh) o.renderOrder = 10; });
  return all;
}

function holeTexture(glass) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.translate(32, 32);
  if (glass) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + rnd(-0.2, 0.2), r = rnd(14, 30); g.beginPath(); g.moveTo(Math.cos(a) * 4, Math.sin(a) * 4); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); } }
  g.fillStyle = glass ? 'rgba(20,24,28,.85)' : 'rgba(24,22,20,.9)'; g.beginPath(); g.arc(0, 0, glass ? 4 : 7, 0, 6.3); g.fill();
  if (!glass) { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 10, 0, 6.3); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function labelTexture(text, { w = 256, h = 64, bg = '#f2f0e8', fg = '#1f6f54', size = 34 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = `900 ${size}px "PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const CSS = `
#wpSwitch,#wpGuard{position:relative;pointer-events:auto;border-radius:4px;padding:5px 9px 6px;font:800 12.5px/1.15 var(--font);white-space:nowrap;border:1px solid #8f897a;background:linear-gradient(180deg,#f6f2e7,#d9d3c3);color:#26251f;box-shadow:0 3px 0 #7d776a,inset 0 1px 0 #fff}
#wpSwitch.on{background:linear-gradient(180deg,#3b3f44,#1f2225);color:#fff;border-color:#111;box-shadow:0 3px 0 #0b0c0d,inset 0 1px 0 rgba(255,255,255,.25)}
#wpSwitch.lock{opacity:.55}
#wpGuard{position:absolute;right:max(10px,env(safe-area-inset-right));bottom:calc(var(--edge) + 128px);z-index:6;background:linear-gradient(180deg,#46a583,#1f6f54);color:#fff;border-color:#124434;box-shadow:0 3px 0 #0e3b2c,inset 0 1px 0 rgba(255,255,255,.4);padding:8px 12px 9px;font-size:14px}
body.touch #wpGuard{right:auto;left:max(10px,env(safe-area-inset-left));bottom:calc(var(--edge) + 132px)}
#wpGuard b{margin-left:6px;background:#fff;color:#1f6f54;border-radius:9px;padding:0 6px}
#wpSwitch kbd,#wpGuard kbd{font:800 9.5px/1 var(--mono);margin-right:5px;opacity:.7}
body.touch #wpSwitch kbd,body.touch #wpGuard kbd{display:none}
#wpSwitch.hidden,#wpGuard.hidden,#wpCross.hidden{display:none}
#wpCross{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;pointer-events:none;z-index:4;transition:transform .08s}
#wpCross i{position:absolute;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.55)}
#wpCross i:nth-child(1),#wpCross i:nth-child(2){left:16px;width:2px;height:9px}#wpCross i:nth-child(2){bottom:0}
#wpCross i:nth-child(3),#wpCross i:nth-child(4){top:16px;height:2px;width:9px}#wpCross i:nth-child(4){right:0}
#wpCross.hot i{background:#ffd21f}#wpCross.no i{background:#9aa}#wpCross.kick{transform:scale(1.5)}
`;

export class Weapons {
  constructor(mayhem) {
    this.m = mayhem;
    this.after = new Aftermath(mayhem, this);
    this.models = makeModels();
    this.view = new THREE.Group(); this.view.visible = false;
    for (const g of Object.values(this.models)) { g.visible = false; this.view.add(g); }
    mayhem.s.camera.add(this.view);
    this.cur = null; this.unlocked = false; this.hinted = false;
    this.ammo = { pistol: WEAPONS.pistol.mag, shotgun: WEAPONS.shotgun.mag };
    this.holes = []; this.tracers = [];
    this.holeMat = { hard: new THREE.MeshBasicMaterial({ map: holeTexture(false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), glass: new THREE.MeshBasicMaterial({ map: holeTexture(true), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }) };
    this.holeGeo = new THREE.PlaneGeometry(0.09, 0.09);
    const tm = new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.85, depthWrite: false });
    for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 1), tm); t.visible = false; t.userData.t = 0; mayhem.s.scene.add(t); this.tracers.push(t); }
    this.#buildDrawer();
    this.#buildHud();
    this.#bindKeys();
    this.rebind();
  }

  get s() { return this.m.s; }

  // 每一班重新來：收起來、彈匣補滿、彈孔清掉。抽屜開過一次之後就一直可以用 R 拿（不用每班再開）。
  rebind() {
    this.#equip(null, true);
    this.cd = 0; this.reloading = 0; this.lockT = 0; this.jamT = 0; this.kick = 0; this.swing = 0; this.raise = 0; this.trigger = false; this.shots = 0;
    this.ammo.pistol = WEAPONS.pistol.mag; this.ammo.shotgun = WEAPONS.shotgun.mag;
    for (const h of this.holes) h.parent?.remove(h); this.holes.length = 0;
    this.#setDrawer(false, true);
    this.after.rebind();
    this.#hud();
  }

  // ---------- 抽屜 ----------
  #buildDrawer() {
    const s = this.s, g = this.drawer = new THREE.Group();
    g.position.set(DRAWER.x, DRAWER.y, DRAWER.z);
    const front = box(DRAWER.w, 0.13, 0.045, mat(0x2b5f4a, 0.55));
    front.add(box(0.14, 0.022, 0.025, mat(0xc8cdd4, 0.25, 0.9), 0, -0.035, 0.03));
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.06), new THREE.MeshStandardMaterial({ map: labelTexture('防身用品'), roughness: 0.5 }));
    plate.position.set(0, 0.022, 0.0235); front.add(plate);
    const tray = box(DRAWER.w - 0.03, 0.012, 0.3, mat(0xd8d4c6, 0.9), 0, -0.055, -0.17);
    g.add(front, tray);
    front.traverse((o) => { if (o.isMesh) o.userData.interact = { id: 'wp:drawer', label: '防身用品（打開）' }; });
    this.drawerFront = front;
    // 盤子裡擺四樣：點哪一樣拿哪一樣
    this.inTray = {};
    ORDER.forEach((k, i) => {
      const o = this.models[k].clone(true);
      o.traverse((q) => { if (q.isMesh) { q.renderOrder = 0; q.userData.interact = { id: 'wp:' + k, label: `拿${WEAPONS[k].name}` }; } });
      o.scale.setScalar(k === 'shotgun' ? 0.42 : k === 'whip' ? 0.45 : 0.85);
      o.rotation.set(0, 0, Math.PI / 2); // 側躺在盤子裡
      o.position.set(-0.165 + i * 0.105, 0.035, k === 'shotgun' ? 0.11 : k === 'whip' ? 0.1 : 0.06);
      o.visible = false; tray.add(o);
      this.inTray[k] = o;
    });
    s.scene.add(g);
    g.traverse((o) => { if (o.isMesh && o.userData.interact) s.branch.interact.push(o); });
    this.drawerOpen = false; this.drawerK = 0;
  }
  #setDrawer(open, instant = false) {
    this.drawerOpen = open;
    if (instant) { this.drawerK = open ? 1 : 0; this.drawer.position.z = DRAWER.z + this.drawerK * DRAWER.open; }
    for (const [k, o] of Object.entries(this.inTray)) o.visible = open && this.cur !== k && this.lockT <= 0;
    const label = this.lockT > 0 ? '防身用品（阿嬤保管中）' : open ? '防身用品（關上＝收起來）' : '防身用品（打開）';
    this.drawerFront.traverse((o) => { if (o.userData.interact) o.userData.interact.label = label; });
  }

  // ---------- HUD：切換鍵、叫警衛鍵、準星、紅色大鍵的字 ----------
  #buildHud() {
    if (!document.getElementById('wpStyle')) { const st = document.createElement('style'); st.id = 'wpStyle'; st.textContent = CSS; document.head.appendChild(st); }
    const mk = (id, html, parent, before) => {
      let b = document.getElementById(id);
      if (!b) { b = document.createElement(id === 'wpCross' ? 'div' : 'button'); b.id = id; if (b.type !== undefined) b.type = 'button'; b.className = 'hidden'; b.innerHTML = html; parent?.insertBefore(b, before ?? null); }
      return b;
    };
    const deck = document.querySelector('.deck-throw'), hud = document.getElementById('hud') ?? document.body;
    this.elSwitch = mk('wpSwitch', '<kbd>R</kbd><span>武器</span>', deck, deck?.firstChild);
    this.elGuard = mk('wpGuard', '<kbd>G</kbd><span>叫警衛處理</span><b>0</b>', hud);
    this.elCross = mk('wpCross', '<i></i><i></i><i></i><i></i>', hud);
    const press = (el, fn) => el?.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); if (this.#live()) fn(); });
    press(this.elSwitch, () => this.cycle());
    press(this.elGuard, () => this.after.callGuard(true));
    // 紅色大鍵按住＝連發
    const t = this.elThrow = document.getElementById('tThrow');
    if (t) { t.addEventListener('pointerdown', () => { this.trigger = true; }); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) t.addEventListener(ev, () => { this.trigger = false; }); }
  }
  #bindKeys() {
    addEventListener('keydown', (e) => {
      if (e.repeat || !this.#live()) return;
      const k = e.key.toLowerCase();
      if (k === SWITCH_KEY) this.cycle();
      else if (k === GUARD_KEY) this.after.callGuard(true);
      else if (k === 'f') this.trigger = true;
    });
    addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'f') this.trigger = false; });
    addEventListener('mousedown', (e) => { if (e.button === 2) this.trigger = true; });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.trigger = false; });
    addEventListener('blur', () => { this.trigger = false; });
  }
  #live() { const s = this.s; return s.player.enabled && s.phase !== 'ended' && s.react?.mayhem === this.m; }

  #hud() {
    const W = WEAPONS[this.cur], sw = this.elSwitch;
    if (sw) {
      sw.classList.toggle('hidden', !this.unlocked);
      sw.classList.toggle('on', !!W); sw.classList.toggle('lock', this.lockT > 0);
      sw.lastElementChild.textContent = this.lockT > 0 ? `保管中 ${Math.ceil(this.lockT)}` : W ? W.name : '武器';
    }
    const span = this.elThrow?.querySelector('span');
    if (span) { span.textContent = W ? (W.verb.length > 1 ? '開' : W.verb) : '丟'; this.elThrow.setAttribute('aria-label', W ? W.verb : '丟出手上的東西'); }
    const held = document.getElementById('held');
    if (held) {
      if (W) { if (!held.dataset.wp) { held.dataset.wp = '1'; held.dataset.was = held.textContent; held.dataset.wasEmpty = held.classList.contains('empty') ? '1' : ''; } held.classList.remove('empty'); held.textContent = W.mag ? `${W.name} ${this.reloading > 0 ? '換彈' : this.ammo[this.cur]}` : W.name; }
      else if (held.dataset.wp) { delete held.dataset.wp; this.s.hud.held(this.s.held ? held.dataset.was : null); }
    }
    this.elCross?.classList.toggle('hidden', !W);
    const n = this.after.pending();
    if (this.elGuard) { this.elGuard.classList.toggle('hidden', n === 0); this.elGuard.lastElementChild.textContent = n; }
  }

  // ---------- 拿、換、收 ----------
  cycle() {
    if (!this.unlocked) return;
    if (this.lockT > 0) { this.s.hud.toast(`阿嬤還在保管，再等 ${Math.ceil(this.lockT)} 秒`); this.m.sound.one('武器:沒收中', 'o_click', undefined, { volume: 0.6 }); return; }
    const i = ORDER.indexOf(this.cur);
    this.#equip(i === ORDER.length - 1 ? null : ORDER[i + 1]);
  }
  #equip(key, quiet = false) {
    const was = this.cur;
    this.cur = key;
    for (const [k, g] of Object.entries(this.models)) g.visible = k === key;
    this.view.visible = !!key; this.raise = 0; this.reloading = 0; this.swing = 0;
    const p = this.s.player;
    if (p?.holdSlot) p.holdSlot.visible = !key;
    if (this.drawer) this.#setDrawer(this.drawerOpen);
    if (!quiet && key !== was) this.m.sound.one('武器:拿', key ? 'o_click' : 'cloth_rustle', undefined, { volume: 0.7, rate: key ? 0.8 : 1.2, force: true });
    if (key && !this.hinted) { this.hinted = true; this.s.hud.toast(p.isTouch ? '紅色大鍵使用，上面小鍵切換武器、收起來' : 'F／右鍵使用，R 切換武器（輪到最後是收起來）', '', 5200); }
    this.#hud();
  }
  // 阿嬤沒收：手上的東西不見，過一陣子才放回抽屜
  confiscate(sec) {
    this.#equip(null, true); this.lockT = sec; this.#setDrawer(this.drawerOpen); this.#hud();
  }

  // shift.js 的 #use 先問這裡：點到抽屜、抽屜裡的武器、地上的人
  use(h) {
    const id = h?.id;
    if (typeof id !== 'string' || !id.startsWith('wp:')) return false;
    if (id === 'wp:body') return this.after.use(h);
    const s = this.s;
    if (id === 'wp:drawer') {
      if (this.lockT > 0) { s.hud.toast(`裡面是空的，阿嬤還在保管（${Math.ceil(this.lockT)} 秒）`); return true; }
      const open = !this.drawerOpen;
      this.#setDrawer(open);
      s.audio.play?.('drawer', { volume: 0.7 }); s.player.playHands('grab', 0.3);
      if (open) { if (!this.unlocked) { this.unlocked = true; s.ledger.log('wp_drawer', '行員打開櫃檯底下的「防身用品」抽屜'); } if (!this.cur) this.#equip('pistol'); }
      else this.#equip(null);
      this.#hud();
      return true;
    }
    const key = id.slice(3);
    if (WEAPONS[key]) { s.player.playHands('grab', 0.3); this.unlocked = true; this.#equip(key); }
    return true;
  }

  // shift.js 的 #onAction 先問這裡。回 true = 這一下我處理掉了
  act(a) {
    if (a === 'throw' && this.cur) { this.fire(); return true; }
    if (a === 'useRelease') return this.after.release();
    return false;
  }

  // ---------- 開火 ----------
  fire() {
    const W = WEAPONS[this.cur], s = this.s;
    if (!W || this.cd > 0 || this.reloading > 0 || this.jamT > 0 || this.raise < 0.6) return;
    const cam = s.camera, o = cam.getWorldPosition(new THREE.Vector3()), d = s.player.forward(new THREE.Vector3()).normalize();
    this.#assist(o, d, W);
    const hit = this.#trace(o, d, W.reach, W.melee);
    // 弱勢的人：這一下打不出去（卡彈、打結、被阿嬤沒收）
    if (hit?.target && this.after.protects(hit.target)) { this.cd = 0.5; this.jamT = this.after.refuse(hit.target, this.cur, hit) ?? 0; this.#hud(); return; }
    this.cd = W.cd; this.shots++;
    if (this.cur === 'whip') return this.#whip(W, o, d, hit);
    if (this.cur === 'knife') return this.#stab(W, o, d, hit);
    this.#shoot(W, o, d, hit);
  }

  #whip(W, o, d, hit) {
    const m = this.m;
    this.swing = 1;
    const at = hit?.target ? hit.at : o.clone().addScaledVector(d, Math.min(W.reach, 2.6));
    m.sound.one('皮鞭', 'wp_whip', at, { volume: hit?.target ? 1 : 0.7, vary: 0.12, gap: 0.05, prio: 2, force: true });
    m.shake(0.06, 0.006);
    if (!hit?.target) { m.breakables.pushAt(at, d.clone().setY(0).normalize(), 0.35, 2.5); return; }
    m.flash(at, 0.3); m.sparks(at, d, 4, [0xffffff, 0xffe788], 2.2);
    this.after.hit(hit.target, { weapon: 'whip', zone: hit.zone, dir: d, at, dmg: 0, power: W.power });
  }

  #stab(W, o, d, hit) {
    const m = this.m;
    this.swing = 1;
    m.sound.whoosh(0.05, o);
    if (!hit?.target) return;
    m.sound.one('拆信刀', 'wp_stab', hit.at, { volume: 1, prio: 2, force: true });
    m.hitStop(0.09); m.shake(0.12, 0.02); m.punch(1.4);
    this.#spray(hit.at, d, 'knife');
    this.after.hit(hit.target, { weapon: 'knife', zone: hit.zone, dir: d, at: hit.at, dmg: W.dmg, power: W.power });
  }

  #shoot(W, o, d, hit) {
    const m = this.m, s = this.s, shotgun = this.cur === 'shotgun';
    this.ammo[this.cur]--;
    this.kick = 1;
    const muzzle = this.models[this.cur].localToWorld(this.models[this.cur].userData.muzzle.clone());
    m.sound.one(shotgun ? '霰彈槍' : '手槍', shotgun ? 'wp_boom' : 'wp_shot', muzzle, { volume: shotgun ? 1.2 : 1, vary: 0.06, gap: 0.04, prio: 2, force: true });
    m.flash(muzzle, (shotgun ? 0.5 : 0.26) * (s.camera.aspect < 1 ? 0.6 : 1)); // 直式畫面窄，火光小一點才不會蓋住半個畫面
    m.shake(shotgun ? 0.22 : 0.09, W.kick * 0.35); m.punch(shotgun ? 3.2 : 1.1);
    s.player.pitch = Math.min(0.9, s.player.pitch + W.kick * (shotgun ? 0.9 : 0.5)); // 後座力：槍口上揚
    this.elCross?.classList.add('kick'); setTimeout(() => this.elCross?.classList.remove('kick'), 90);
    // 彈殼：手槍退一枚硬幣；霰彈槍等換彈再掉
    if (!shotgun) { v2.set(1.6, 2.2, 0.2).applyQuaternion(s.camera.quaternion); m.projectiles.spawn('coin', muzzle.clone().addScaledVector(d, -0.12), v2, { pool: 'coin', color: 0xd9b44a }); }
    // 打到誰：中間那一發加上散開的幾發，同一個人只算一次
    const rays = [{ d, hit }];
    if (W.pellets) for (let i = 1; i < W.pellets; i++) {
      const q = d.clone().add(v1.set(rnd(-1, 1), rnd(-0.6, 0.6), rnd(-1, 1)).multiplyScalar(W.spread)).normalize();
      rays.push({ d: q, hit: this.#trace(o, q, W.reach, false) });
    }
    const done = new Set(); let walls = 0;
    for (const r of rays) {
      const h = r.hit;
      this.#tracer(muzzle, h ? h.at : o.clone().addScaledVector(r.d, W.reach));
      if (!h) continue;
      if (h.target) {
        if (done.has(h.target.person)) continue; done.add(h.target.person);
        if (this.after.protects(h.target)) continue; // 流彈碰不到弱勢的人
        const close = !shotgun || h.dist <= SHOTGUN_FULL;
        const dmg = h.zone === 'head' ? W.head : close ? W.dmg : 1;
        m.flash(h.at, shotgun ? 0.5 : 0.34);
        this.#spray(h.at, r.d, this.cur);
        this.after.hit(h.target, { weapon: this.cur, zone: h.zone, dir: r.d, at: h.at, dmg, power: W.power, fling: shotgun && close });
      } else this.#wall(h, r.d, walls++ < 3);
    }
    if (done.size) m.hitStop(shotgun ? 0.11 : 0.07);
    this.after.shot(this.cur, muzzle);
    if (this.ammo[this.cur] <= 0) this.#reload(W);
    this.#hud();
  }

  // 換彈：手槍塞一捲硬幣進去、霰彈槍塞兩顆桂圓乾。子彈不限，只是要等一下
  #reload(W) {
    const s = this.s, m = this.m;
    this.reloading = W.reload;
    if (!this.reloadHint) { this.reloadHint = true; s.hud.toast(this.cur === 'pistol' ? '換彈：塞一捲 50 元硬幣進去' : '換彈：塞兩顆桂圓乾進去'); }
    const at = this.view.getWorldPosition(new THREE.Vector3());
    m.sound.one('換彈:退', 'o_click', at, { volume: 0.8, rate: 0.7, force: true });
    // 空的硬幣紙捲（或兩個空殼）掉在地上
    for (let i = 0; i < (this.cur === 'pistol' ? 1 : 2); i++) m.projectiles.spawn(this.cur === 'pistol' ? 'sheet' : 'bit', at, v2.set(rnd(-0.6, 0.6), 0.8, rnd(-0.6, 0.6)), this.cur === 'pistol' ? { pool: 'sheet', color: 0xe9dcc0 } : { pool: 'bit', color: 0x6b3f22, scale: 0.016, ttl: 6 });
    this.reloadCue = W.reload * 0.55;
  }

  // 準星附近有人：把方向帶過去（手機帶得多一點）
  #assist(o, d, W) {
    const lim = this.s.player.isTouch ? AIM_ASSIST.touch : AIM_ASSIST.mouse;
    let best = null, bestA = lim;
    for (const t of this.m.projectiles.targets) {
      const p = t.person; if (!p.group.visible) continue;
      const down = this.m.bodies.isDown(p);
      const q = down ? v1.copy(this.m.bodies.at(p, v3) ?? p.group.position).setY(0.25) : p.getHeadPosition(v1).setY(p.getHeadPosition(v3).y - (W.melee ? 0.25 : 0.02));
      const to = v2.copy(q).sub(o), dist = to.length(); if (dist > W.reach + 0.5 || dist < 0.2) continue;
      const a = Math.acos(Math.min(1, to.normalize().dot(d)));
      if (a < bestA) { bestA = a; best = to.clone(); }
    }
    if (best) d.copy(best);
  }

  // 從 o 往 d 打出去，回最近打到的：{ target, zone, at, dist } 或 { name, nx…, at, dist }（場景）或 null
  #trace(o, d, reach, melee) {
    const m = this.m;
    let wall = null, wd = reach;
    if (!melee) { // 近戰隔著櫃檯也捅得到，不看場景
      const h = m.world.segment(o.x, o.y, o.z, o.x + d.x * reach, o.y + d.y * reach, o.z + d.z * reach);
      if (h) { wd = h.t * reach; wall = { name: h.name, nx: h.nx, ny: h.ny, nz: h.nz, at: new THREE.Vector3(h.x, h.y, h.z), dist: wd }; }
    }
    let best = null, bd = wd;
    for (const t of m.projectiles.targets) {
      const p = t.person; if (!p.group.visible) continue;
      const g = m.bodies.at(p, v3) ?? p.group.position, H = p.height ?? 1.65, r = (p.radius ?? 0.3) + 0.04;
      if (m.bodies.isDown(p)) { // 躺在地上的：一顆貼地的球
        const td = this.#sphere(o, d, v1.set(g.x, g.y + 0.2, g.z), 0.42);
        if (td !== null && td < bd) { bd = td; best = { target: t, zone: 'body' }; }
        continue;
      }
      const head = p.getHeadPosition(v1);
      const th = this.#sphere(o, d, head, 0.17);
      if (th !== null && th < bd) { bd = th; best = { target: t, zone: 'head' }; }
      // 身體：直立的圓柱（頭頂以下）
      const top = Math.min(g.y + H, head.y - 0.1);
      const ox = o.x - g.x, oz = o.z - g.z, a = d.x * d.x + d.z * d.z;
      if (a < 1e-8) continue;
      const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r, disc = b * b - a * c;
      if (disc < 0) continue;
      let tb = (-b - Math.sqrt(disc)) / a; if (tb < 0) tb = 0;
      const y = o.y + d.y * tb;
      if (tb < bd && y > g.y - 0.02 && y < top) { bd = tb; best = { target: t, zone: y < g.y + H * 0.45 ? 'legs' : 'body' }; }
    }
    if (best) { best.dist = bd; best.at = o.clone().addScaledVector(d, bd); return best; }
    return wall;
  }
  #sphere(o, d, c, r) {
    const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
    const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r, h = b * b - cc;
    if (h < 0) return null;
    const t = -b - Math.sqrt(h);
    return t > 0 ? t : cc < 0 ? 0 : null;
  }

  // 打到人噴出來的東西：鈔票、號碼牌、紙屑、硬幣（沒有血）
  #spray(at, d, weapon) {
    const P = this.m.projectiles, n = (weapon === 'shotgun' ? 12 : weapon === 'pistol' ? 6 : 4) * (LOW ? 0.5 : 1);
    const bills = [0x8fc7a4, 0x9db7e0, 0xf1d9a0, 0xfdf6f4];
    for (let i = 0; i < n; i++) {
      v2.set(d.x * rnd(0.5, 2.5) + rnd(-1.4, 1.4), rnd(1.2, 3.6), d.z * rnd(0.5, 2.5) + rnd(-1.4, 1.4));
      if (i % 3 === 2) P.spawn('coin', at, v2, { pool: 'coin', color: [0xd9b44a, 0xc9c9c2][i % 2] });
      else P.spawn('sheet', at, v2, { pool: 'sheet', color: bills[i % bills.length] }).mesh.rotation.set(rnd(-1, 1), rnd(0, 6), rnd(-1, 1));
    }
    this.m.sparks(at, d, 5, [0xffffff, 0xf3efe2, 0xffe788], 2.4);
  }

  // 子彈打到場景：彈孔、碎屑、那個面的聲音；紅龍柱、桌上和地上的東西照原本的規則被打倒
  #wall(h, d, loud) {
    const m = this.m, s = this.s, at = h.at;
    const fake = { K: { m: 0.5, snd: 'coin' }, r: 0.04, v: v2.copy(d).multiplyScalar(26).clone(), kind: '子彈' };
    // 紅龍柱不在碰撞資料裡：沿路每 12 公分問一次
    const o = s.camera.position, steps = Math.min(140, Math.ceil(h.dist / 0.12));
    for (let i = 3; i < steps; i++) { const k = i * 0.12; if (m.breakables.hitBy(fake, o.x + d.x * k, o.y + d.y * k, o.z + d.z * k, 14)) return; }
    if (m.breakables.hitBy(fake, at.x - h.nx * 0.03, at.y - h.ny * 0.03, at.z - h.nz * 0.03, 14)) return;
    if (loud) m.sound.hit('coin', h.name, 13, at, { why: `子彈打到${h.name}`, prio: 2 });
    m.sparks(at, v1.set(h.nx, h.ny, h.nz), loud ? 6 : 3, DUST[h.name] ?? DUST.hard, 2);
    if (h.name === 'soft') return;
    const hole = new THREE.Mesh(this.holeGeo, this.holeMat[h.name === 'glass' || h.name === 'screen' ? 'glass' : 'hard']);
    hole.position.set(at.x + h.nx * 0.004, at.y + h.ny * 0.004, at.z + h.nz * 0.004);
    hole.quaternion.setFromUnitVectors(v3.set(0, 0, 1), v1.set(h.nx, h.ny, h.nz)); hole.rotateZ(rnd(0, 6));
    if (h.name === 'glass' || h.name === 'screen') hole.scale.setScalar(rnd(1.6, 2.4));
    hole.userData.noCollide = true;
    s.scene.add(hole); this.holes.push(hole);
    if (this.holes.length > MAX_HOLES) s.scene.remove(this.holes.shift());
    this.after.property(h.name, at);
  }

  #tracer(from, to) {
    const t = this.tracers.reduce((a, b) => (b.userData.t < a.userData.t ? b : a));
    const len = from.distanceTo(to); if (len < 0.3) return;
    t.position.copy(from).lerp(to, 0.5); t.lookAt(to); t.scale.set(1, 1, len); t.visible = true; t.userData.t = 0.06;
  }

  // ---------- 每幀 ----------
  update(dt, raw) {
    const s = this.s, p = s.player;
    this.after.update(dt);
    for (const t of this.tracers) if (t.visible) { t.userData.t -= raw; if (t.userData.t <= 0) t.visible = false; }
    if (this.cd > 0) this.cd -= dt;
    if (this.jamT > 0) this.jamT -= dt;
    if (this.lockT > 0) {
      const was = Math.ceil(this.lockT); this.lockT -= dt;
      if (this.lockT <= 0) { this.after.returned(); this.#setDrawer(this.drawerOpen); this.#hud(); } else if (Math.ceil(this.lockT) !== was) this.#hud();
    }
    // 抽屜滑出來
    const want = this.drawerOpen ? 1 : 0;
    if (this.drawerK !== want) { this.drawerK = THREE.MathUtils.clamp(this.drawerK + Math.sign(want - this.drawerK) * raw * 6, 0, 1); this.drawer.position.z = DRAWER.z + this.drawerK * DRAWER.open; }
    const n = this.after.pending();
    if (n !== this.shownN) { this.shownN = n; this.#hud(); }
    if (!this.cur) return;
    if (s.phase === 'ended' || s.phase === 'audit') { this.#equip(null, true); return; }
    const W = WEAPONS[this.cur];
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloadCue > 0 && this.reloading <= this.reloadCue) { this.reloadCue = 0; this.m.sound.one('換彈:塞', this.cur === 'pistol' ? 'coin_spill' : 'o_soft', undefined, { volume: 0.5, rate: 1.3, force: true }); }
      if (this.reloading <= 0) { this.ammo[this.cur] = W.mag; this.m.sound.one('換彈:好', 'o_click', undefined, { volume: 0.9, rate: 1.1, force: true }); this.#hud(); }
    }
    if (this.trigger && p.enabled && this.cd <= 0) this.fire();
    // 手上的樣子：拿出來、後座力、揮／刺、換彈
    this.raise = Math.min(1, this.raise + raw * 6);
    this.kick = Math.max(0, this.kick - raw * (this.cur === 'shotgun' ? 3.2 : 7));
    this.swing = Math.max(0, this.swing - raw / (this.cur === 'whip' ? 0.22 : 0.3));
    const narrow = s.camera.aspect < 1, v = this.view;
    const k = this.kick * this.kick, sw = Math.sin((1 - this.swing) * Math.PI) * (this.swing > 0 ? 1 : 0);
    const rl = this.reloading > 0 ? Math.sin(Math.min(1, (W.reload - this.reloading) / W.reload) * Math.PI) : 0;
    const jam = this.jamT > 0 ? Math.sin(this.jamT * 30) * 0.02 : 0;
    v.position.set((narrow ? 0.085 : 0.17) + jam, (narrow ? -0.2 : -0.15) - (1 - this.raise) * 0.3 - rl * 0.1 + (p.moving ? Math.sin(p.bob) * 0.006 : 0), (narrow ? -0.5 : -0.46) + k * (W.kick ?? 0) * 2.2);
    v.rotation.set(k * (this.cur === 'shotgun' ? 0.5 : 0.35) + rl * 0.9, 0.06, rl * 0.5);
    if (W.melee) { v.position.x -= 0.03; v.position.y += 0.02; }
    if (this.cur === 'knife') { v.position.z -= sw * 0.28; v.position.x -= sw * 0.1; v.rotation.y += sw * 0.25; v.rotation.x += 0.12; }
    if (this.cur === 'whip') {
      // 先往上舉、再往前甩出去：甩出去那一瞬間鞭子是直的，其他時候垂著
      const u = this.swing > 0 ? 1 - this.swing : 1, up = u < 0.3 ? u / 0.3 : u < 0.55 ? 1 - (u - 0.3) / 0.25 * 1.25 : -0.25 * (1 - (u - 0.55) / 0.45);
      const out = this.swing > 0 ? Math.max(0, 1 - Math.abs(u - 0.5) / 0.3) : 0;
      v.rotation.x += 0.25 + up * 0.85; v.position.y += Math.max(0, up) * 0.08; v.position.z -= out * 0.12;
      const lash = this.models.whip.userData.lash, curl = 0.42 * (1 - out), wave = this.swing > 0 ? Math.sin(this.swing * 9) * 0.12 : Math.sin(performance.now() / 400) * 0.03;
      lash.forEach((seg, i) => { seg.rotation.x = -curl * (i ? 1 : 0.4) + wave * (i / lash.length); });
    }
    // 右手握著（電腦看得到手；手機直式手本來就在畫面外）
    const hr = p.handR;
    if (hr) { hr.position.set(v.position.x + 0.028, v.position.y - 0.03, v.position.z + 0.075); hr.rotation.set(0.15 + v.rotation.x, -0.1, -1.25); }
    if (this.cur === 'shotgun' && p.handL) { p.handL.position.set(v.position.x - 0.06, v.position.y - 0.01, v.position.z - 0.2); p.handL.rotation.set(0.1 + v.rotation.x, 0.5, 1.2); }
    else if (p.handL) p.handL.rotation.set(-0.15, 0.12, 0);
    // 準星：對到人變黃，對到打不下去的人變灰
    if ((this.crossT = (this.crossT ?? 0) - raw) <= 0) {
      this.crossT = 0.1;
      const o = s.camera.getWorldPosition(v1.clone()), d = p.forward(new THREE.Vector3());
      const h = this.#trace(o, d, W.reach, W.melee);
      this.elCross?.classList.toggle('hot', !!h?.target && !this.after.protects(h.target));
      this.elCross?.classList.toggle('no', !!h?.target && this.after.protects(h.target));
    }
  }

  // ---------- 測試、截圖工具用 ----------
  debug(cmd, arg) {
    if (cmd === 'open') return this.use({ id: 'wp:drawer' });
    if (cmd === 'equip') { this.unlocked = true; this.lockT = 0; this.#equip(arg ?? null); this.raise = 1; return this.cur; }
    if (cmd === 'ready') { this.cd = 0; this.jamT = 0; this.reloading = 0; this.raise = 1; if (WEAPONS[this.cur]?.mag) this.ammo[this.cur] = WEAPONS[this.cur].mag; return true; }
  }
}
