// 櫃員的防身用品：小皮鞭、拆信刀、手槍、霰彈槍。櫃檯底下多一個抽屜，打開拿；之後按 R（手機按小鍵）隨時切換、收起來。
// 這個檔只管「拿在手上、按下去、打到什麼」：模型、手上的動作、準星、命中判定、子彈打到場景。
// 打到人之後怎麼辦（倒地、收屍、警察）在 cleanup.js。
// 造型都是自己捏的虛構款，子彈是硬幣和桂圓乾。不流血：噴出來的是鈔票、號碼牌、紙屑。
// 做法參考：Postal 2（可以好好辦事，也可以動手，世界照常運轉）、Vlambeer 的打擊感（頓格、後座力、彈殼、鏡頭震動）。
import * as THREE from 'three';
import { LOW } from '../quality.js';
import { Aftermath } from './cleanup.js';
import { WEAPONS, ORDER, makeModels, mat, box } from './weapon-table.js';

// ---------- 數字都在這裡 ----------
// 每一把武器的數字、聲音、模型在 weapon-table.js，加新武器只要改那張表
const MELEE_NEAR = { touch: 0.24, mouse: 0.17 }; // 近身武器：準星沒對到人，離身體這麼近（弧度，約 14 度、10 度）也算打到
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
body #tThrow span.two{font-size:22px}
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
    this.ammo = {};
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
    if (this.view.parent !== this.s.camera) this.s.camera.add(this.view); // 總管整場只有一份：鏡頭上的武器被誰拿掉了，開班一定掛回來
    this.#equip(null, true);
    this.cd = 0; this.reloading = 0; this.lockT = 0; this.jamT = 0; this.kick = 0; this.swing = 0; this.raise = 0; this.trigger = false; this.shots = 0;
    for (const k of ORDER) if (WEAPONS[k].mag) this.ammo[k] = WEAPONS[k].mag;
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
      o.scale.setScalar(WEAPONS[k].tray.scale);
      o.rotation.set(0, 0, Math.PI / 2); // 側躺在盤子裡
      o.position.set(ORDER.length > 1 ? -0.165 + i * 0.315 / (ORDER.length - 1) : 0, 0.035, WEAPONS[k].tray.z); // 幾把都平均排開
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
    const label = this.lockT > 0 ? `防身用品（${this.after.keeper}保管中）` : open ? '防身用品（關上＝收起來）' : '防身用品（打開）';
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
      sw.lastElementChild.textContent = this.lockT > 0 ? `保管中 ${Math.ceil(this.lockT)}` : W ? '換武器' : '武器';
    }
    this.label();
    const held = document.getElementById('held');
    if (held) {
      if (W) { if (!held.dataset.wp) { held.dataset.wp = '1'; held.dataset.was = held.textContent; held.dataset.wasEmpty = held.classList.contains('empty') ? '1' : ''; } held.classList.remove('empty'); held.textContent = W.mag ? `${W.name} ${this.reloading > 0 ? '換彈' : this.ammo[this.cur]}` : W.name; }
      else if (held.dataset.wp) { delete held.dataset.wp; this.s.hud.held(this.s.held ? held.dataset.was : null); }
    }
    this.elCross?.classList.toggle('hidden', !W);
    const n = this.after.pending();
    if (this.elGuard) { this.elGuard.classList.toggle('hidden', n === 0); this.elGuard.lastElementChild.textContent = n; }
  }

  // 紅鍵上的字：東西正飛回來是「接！」，其他時候是手上那把的動作
  label() {
    const span = this.elThrow?.querySelector('span'), W = WEAPONS[this.cur]; if (!span) return;
    const text = this.m.catches?.prompting ? '接！' : W ? W.verb : '丟';
    span.textContent = text; span.classList.toggle('two', text.length > 1);
    this.elThrow.setAttribute('aria-label', text === '接！' ? '接住' : W ? W.verb : '丟出手上的東西');
  }

  // ---------- 拿、換、收 ----------
  cycle() {
    if (!this.unlocked) return;
    if (this.lockT > 0) { this.s.hud.toast(`${this.after.keeper}還在保管，再等 ${Math.ceil(this.lockT)} 秒`); this.m.sound.one('武器:沒收中', 'o_click', undefined, { volume: 0.6 }); return; }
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
    if (id === 'wp:body' || id.startsWith('wp:hide:')) return this.after.use(h);
    const s = this.s;
    if (id === 'wp:drawer') {
      if (this.lockT > 0) { s.hud.toast(`裡面是空的，${this.after.keeper}還在保管（${Math.ceil(this.lockT)} 秒）`); return true; }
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
    if (a === 'throw' && this.cur) {
      if (this.m.catches.gunLock) { this.m.catches.parry(); this.trigger = false; } else this.fire(); // 有東西飛回來：整段時間這顆鍵只管接，按早了也不會開槍
      return true;
    }
    if (a === 'useRelease') return this.after.release();
    return false;
  }

  // ---------- 開火 ----------
  fire() {
    const W = WEAPONS[this.cur], s = this.s;
    if (!W || this.cd > 0 || this.reloading > 0 || this.jamT > 0 || this.raise < 0.6) return;
    const cam = s.camera, o = cam.getWorldPosition(new THREE.Vector3()), d = s.player.forward(new THREE.Vector3()).normalize();
    this.#assist(o, d, W);
    const hit = this.#aim(o, d, W);
    if (W.melee && hit?.target) { this.chase = hit.target.person; this.chaseT = 1.5; }
    const name = hit?.target?.customer?.event?.who ?? hit?.target?.kind;
    this.last = { at: hit?.thing ? hit.thing.name : name ?? hit?.name ?? '沒打到', person: hit?.target?.person ?? null, why: hit?.target && this.after.protects(hit.target) ? '弱勢，打不出去' : '' }; // 測試用：這一槍打到誰
    if (hit?.thing) { this.#strike(W, o, d, hit); return; }
    // 弱勢的人：這一下打不出去（卡彈、打結、被阿嬤沒收）
    if (hit?.target && this.after.protects(hit.target)) { this.cd = 0.5; this.jamT = this.after.refuse(hit.target, this.cur, hit) ?? 0; this.#hud(); return; }
    this.cd = W.cd; this.shots++;
    if (W.mode === 'lash') this.#lash(W, o, d, hit);
    else if (W.mode === 'stab') this.#stab(W, o, d, hit);
    else this.#shoot(W, o, d, hit);
  }

  // 打到羊、神像：打不死，怎麼反應由那個事件決定（absurd/goat.js、temple.js 的 struck）
  #strike(W, o, d, hit) {
    const m = this.m;
    this.cd = W.cd; this.shots++;
    if (W.melee) { this.swing = 1; m.sound.one(W.name, W.snd[0], hit.at, { volume: W.snd[1], vary: 0.12, gap: 0.05, prio: 2, force: true }); m.shake(...W.shake); m.sparks(hit.at, d, 4, [0xffffff, 0xffe788], 2.2); }
    else this.#shoot(W, o, d, hit);
    hit.thing.struck({ weapon: this.cur, name: W.name, W, at: hit.at, dir: d, tracer: (a, b) => this.#tracer(a, b) });
  }

  #lash(W, o, d, hit) {
    const m = this.m;
    this.swing = 1;
    const at = hit?.target ? hit.at : o.clone().addScaledVector(d, Math.min(W.reach, 2.6));
    m.sound.one(W.name, W.snd[0], at, { volume: W.snd[1] * (hit?.target ? 1 : 0.7), vary: 0.12, gap: 0.05, prio: 2, force: true });
    m.shake(...W.shake);
    if (!hit?.target) { m.breakables.pushAt(at, d.clone().setY(0).normalize(), 0.35, 2.5); return; }
    m.flash(at, 0.3); m.sparks(at, d, 4, [0xffffff, 0xffe788], 2.2);
    this.after.hit(hit.target, { weapon: this.cur, zone: hit.zone, dir: d, at, dmg: W.dmg, power: W.power });
  }

  #stab(W, o, d, hit) {
    const m = this.m;
    this.swing = 1;
    m.sound.whoosh(0.05, o);
    if (!hit?.target) return;
    m.sound.one(W.name, W.snd[0], hit.at, { volume: W.snd[1], prio: 2, force: true });
    m.hitStop(W.stop); m.shake(...W.shake); m.punch(W.punch);
    this.#spray(hit.at, d, W.spray);
    this.after.hit(hit.target, { weapon: this.cur, zone: hit.zone, dir: d, at: hit.at, dmg: W.dmg, power: W.power });
  }

  #shoot(W, o, d, hit) {
    const m = this.m, s = this.s;
    this.ammo[this.cur]--;
    this.kick = 1;
    const muzzle = this.models[this.cur].localToWorld(this.models[this.cur].userData.muzzle.clone());
    m.sound.one(W.name, W.snd[0], muzzle, { volume: W.snd[1], vary: 0.06, gap: 0.04, prio: 2, force: true });
    m.flash(muzzle, W.flash * (s.camera.aspect < 1 ? 0.6 : 1)); // 直式畫面窄，火光小一點才不會蓋住半個畫面
    m.shake(...W.shake); m.punch(W.punch);
    s.player.pitch = Math.min(0.9, s.player.pitch + W.kick * W.aim); // 後座力：槍口上揚
    this.elCross?.classList.add('kick'); setTimeout(() => this.elCross?.classList.remove('kick'), 90);
    // 彈殼：手槍退一枚硬幣；霰彈槍等換彈再掉
    if (W.shell) { v2.set(1.6, 2.2, 0.2).applyQuaternion(s.camera.quaternion); m.projectiles.spawn('coin', muzzle.clone().addScaledVector(d, -0.12), v2, { pool: 'coin', color: 0xd9b44a }); }
    // 打到誰：中間那一發加上散開的幾發，同一個人只算一次
    const rays = [{ d, hit }];
    if (W.pellets && !hit?.thing) for (let i = 1; i < W.pellets; i++) {
      const q = d.clone().add(v1.set(rnd(-1, 1), rnd(-0.6, 0.6), rnd(-1, 1)).multiplyScalar(W.spread)).normalize();
      rays.push({ d: q, hit: this.#trace(o, q, W.reach, false) });
    }
    const done = new Set(); let walls = 0;
    for (const r of rays) {
      const h = r.hit;
      this.#tracer(muzzle, h ? h.at : o.clone().addScaledVector(r.d, W.reach));
      if (!h || h.thing) continue;
      if (h.target) {
        if (done.has(h.target.person)) continue; done.add(h.target.person);
        if (this.after.protects(h.target)) continue; // 流彈碰不到弱勢的人
        const close = !W.near || h.dist <= W.near;
        const dmg = h.zone === 'head' ? W.head : close ? W.dmg : 1;
        m.flash(h.at, W.hitFlash);
        this.#spray(h.at, r.d, W.spray);
        this.after.hit(h.target, { weapon: this.cur, zone: h.zone, dir: r.d, at: h.at, dmg, power: W.power, fling: !!W.near && close });
      } else this.#wall(h, r.d, walls++ < 3);
    }
    if (done.size) m.hitStop(W.stop);
    this.after.shot(this.cur, muzzle);
    if (this.ammo[this.cur] <= 0) this.#reload(W);
    this.#hud();
  }

  // 換彈（塞什麼進去寫在資料表）。子彈不限，只是要等一下
  #reload(W) {
    const s = this.s, m = this.m;
    this.reloading = W.reload;
    if (W.reloadText && !(this.reloadHint ??= {})[this.cur]) { this.reloadHint[this.cur] = true; s.hud.toast(W.reloadText); }
    const at = this.view.getWorldPosition(new THREE.Vector3());
    m.sound.one('換彈:退', 'o_click', at, { volume: 0.8, rate: 0.7, force: true });
    // 空的硬幣紙捲（或兩個空殼）掉在地上
    if (W.reloadDrop) { const [n, kind, opt] = W.reloadDrop; for (let i = 0; i < n; i++) m.projectiles.spawn(kind, at, v2.set(rnd(-0.6, 0.6), 0.8, rnd(-0.6, 0.6)), { ...opt }); }
    this.reloadCue = W.reload * 0.55;
  }

  #targets() { const x = this.m.s.absurd?.extras(); return x?.length ? [...this.m.projectiles.targets, ...x] : this.m.projectiles.targets; }
  // 準星附近有人：把方向帶過去（手機帶得多一點）。準星已經對著某個人或羊，就只會往他身上帶，不會被拉到隔壁的頭
  #assist(o, d, W) {
    const lim = this.s.player.isTouch ? AIM_ASSIST.touch : AIM_ASSIST.mouse;
    let on = this.#trace(o, d, W.reach, W.melee, true); if (!on?.seen) on = null;
    if (on?.thing) return;
    let best = null, bestA = lim;
    for (const t of this.#targets()) {
      const p = t.person; if (!p.group.visible || (on && t.person !== on.target.person)) continue;
      if (W.melee && !on && this.after.protects(t)) continue; // 近身武器：準星沒對到人的時候，不會自己帶到弱勢的人身上
      const down = this.m.bodies.isDown(p);
      const q = down ? v1.copy(this.m.bodies.at(p, v3) ?? p.group.position).setY(0.25) : p.getHeadPosition(v1).setY(p.getHeadPosition(v3).y - (W.melee ? 0.25 : 0.02));
      const to = v2.copy(q).sub(o), dist = to.length(); if (dist > W.reach + 0.5 || dist < 0.2) continue;
      const a = Math.acos(Math.min(1, to.normalize().dot(d)));
      if (a < bestA) { bestA = a; best = to.clone(); }
    }
    for (const q of this.m.s.absurd?.things() ?? []) { // 羊也算（神像不算：不幫忙瞄祂）
      if (!q.aim || on) continue;
      const to = v2.copy(q.at).sub(o), dist = to.length(); if (dist > W.reach + 0.5 || dist < 0.2) continue;
      const a = Math.acos(Math.min(1, to.normalize().dot(d))); if (a < bestA) { bestA = a; best = to.clone(); }
    }
    if (best && (!on || this.#trace(o, best, W.reach, W.melee, true)?.target?.person === on.target.person)) d.copy(best); // 他的頭被別人擋住就不帶
  }

  // 這一下算打到誰。槍：準星對到誰就是誰。近身武器：準星沒有真的對到人時（他被打得往後仰，準星從下巴和胸口中間穿過去），
  // 算離準星最近、在武器距離內的那一位（剛被你打退的那個人多給 1 公尺，1.5 秒內跟上去補一下，不然兩下倒永遠差一截）；弱勢的人不會因為站得近被算進來，準星真的對著他才算
  #aim(o, d, W) {
    const hit = this.#trace(o, d, W.reach, W.melee, true);
    if (!W.melee || hit?.seen) return hit;
    let best = null, bestA = this.s.player.isTouch ? MELEE_NEAR.touch : MELEE_NEAR.mouse;
    for (const t of this.#targets()) {
      const p = t.person; if (!p.group.visible || this.after.protects(t)) continue;
      const g = this.m.bodies.at(p, v3) ?? p.group.position, down = this.m.bodies.isDown(p), gx = g.x, gy = g.y, gz = g.z;
      const head = p.getHeadPosition(v1), n = down ? 0 : 6;
      for (let i = 0; i <= n; i++) { // 從大腿到頭頂，順著他現在歪的方向取幾個點
        const u = n ? i / n : 0, q = down ? v2.set(gx, gy + 0.2, gz) : v2.set(gx + (head.x - gx) * u, gy + 0.6 + (head.y - gy - 0.6) * u, gz + (head.z - gz) * u);
        const at = q.clone(), dist = q.sub(o).length(); if (dist > W.reach + (this.chaseT > 0 && this.chase === p ? 1 : 0.3) || dist < 0.2) continue;
        const a = Math.acos(Math.min(1, q.normalize().dot(d))) - Math.atan(0.15 / dist) + (down ? 0.06 : 0); // 躺著的讓給站著的
        if (a < bestA) { bestA = a; best = { target: t, zone: u > 0.95 ? 'head' : u < 0.2 ? 'legs' : 'body', at, dist, seen: true }; }
      }
    }
    return best ?? hit;
  }

  // 從 o 往 d 打出去，回最近打到的：{ target, zone, at, dist } 或 { name, nx…, at, dist }（場景）或 null
  // look：看畫面上準星真的對到誰（結果的 seen），伸出去的手腳也算；霰彈散開的那幾發不用看這麼細
  #trace(o, d, reach, melee, look = false) {
    const m = this.m;
    let wall = null, wd = reach;
    if (!melee) { // 近戰隔著櫃檯也捅得到，不看場景
      const h = m.world.segment(o.x, o.y, o.z, o.x + d.x * reach, o.y + d.y * reach, o.z + d.z * reach);
      if (h) { wd = h.t * reach; wall = { name: h.name, nx: h.nx, ny: h.ny, nz: h.nz, at: new THREE.Vector3(h.x, h.y, h.z), dist: wd }; }
    }
    const edge = [], found = []; // 射線碰到的每個人（判定範圍比身體胖一點）
    for (const t of this.#targets()) {
      const p = t.person; if (!p.group.visible) continue;
      let best = null, bd = wd;
      const g = m.bodies.at(p, v3) ?? p.group.position, H = p.height ?? 1.65, r = (p.radius ?? 0.3) + 0.04;
      if (m.bodies.isDown(p)) { // 躺在地上的：一顆貼地的球
        const td = this.#sphere(o, d, v1.set(g.x, g.y + 0.2, g.z), 0.42);
        if (td !== null && td < bd) found.push({ target: t, zone: 'body', dist: td, obj: p.group });
        continue;
      }
      const head = p.getHeadPosition(v1);
      const th = this.#sphere(o, d, head, 0.17);
      if (th !== null && th < bd) { bd = th; best = { target: t, zone: 'head' }; }
      // 身體：直立的圓柱（頭頂以下）
      const top = Math.min(g.y + H, head.y - 0.1);
      const ox = o.x - g.x, oz = o.z - g.z, a = d.x * d.x + d.z * d.z;
      const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r, disc = b * b - a * c;
      if (a >= 1e-8 && disc >= 0) {
        const far = (-b + Math.sqrt(disc)) / a;
        let tb = Math.max(0, (-b - Math.sqrt(disc)) / a), y = o.y + d.y * tb;
        // 他往後仰或彎腰時頭變低：從上往下打，會從圓柱的頂面進去，不是側面
        if (y >= top && d.y < 0) { const tc = (top - 0.001 - o.y) / d.y; if (tc <= far) { tb = tc; y = top - 0.001; } }
        if (tb < bd && y > g.y - 0.02 && y < top) { bd = tb; best = { target: t, zone: y < g.y + H * 0.45 ? 'legs' : 'body' }; }
      }
      if (best) found.push({ ...best, dist: bd, obj: p.group });
      else if (look && b < 0 && disc + a * (0.35 * (2 * r + 0.35)) >= 0) edge.push({ target: t, base: g.y, H, obj: p.group }); // 差一點點：手腳可能伸到準星上
    }
    for (const q of this.m.s.absurd?.things() ?? []) { const t = this.#sphere(o, d, q.at, q.r); if (t !== null && t < wd) found.push({ thing: q.thing, dist: t, obj: q.obj }); else if (look && this.#sphere(o, d, q.at, q.r + 0.45) !== null) edge.push({ thing: q.thing, obj: q.obj }); }
    found.sort((x, y) => x.dist - y.dist);
    const hit = found.length > 1 || look ? this.#seen(o, d, wd, found, edge) : found[0];
    if (!hit) return wall;
    const { obj, ...best } = hit;
    best.at = o.clone().addScaledVector(d, best.dist);
    return best;
  }
  // 好幾個人的判定範圍疊在一起：準星畫面上真的對著誰就算誰，不會被旁邊的人的隱形邊邊擋掉。都沒對到才算最近的
  #seen(o, d, reach, found, edge) {
    const rc = this.ray ??= new THREE.Raycaster(); rc.set(o, d); rc.near = 0.02; rc.far = reach + 0.4; rc.camera = this.s.camera;
    let best = null, bd = Infinity;
    for (const f of [...found, ...edge]) {
      if (!f.obj) continue;
      f.obj.updateWorldMatrix(true, true);
      const x = rc.intersectObject(f.obj, true).find((h) => {
        if (h.object.isSprite || h.object.material?.opacity === 0) return false;
        for (let n = h.object; n; n = n.parent) if (!n.visible) return false;
        return true;
      });
      if (!x || x.distance >= bd || (f.dist === undefined && x.distance >= reach)) continue;
      bd = x.distance;
      best = f.dist !== undefined ? f : f.thing ? { thing: f.thing, dist: bd } : { target: f.target, zone: x.point.y < f.base + f.H * 0.45 ? 'legs' : 'body', dist: bd };
    }
    return best ? { ...best, seen: true } : found[0];
  }
  #sphere(o, d, c, r) {
    const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
    const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r, h = b * b - cc;
    if (h < 0) return null;
    const t = -b - Math.sqrt(h);
    return t > 0 ? t : cc < 0 ? 0 : null;
  }

  // 打到人噴出來的東西：鈔票、號碼牌、紙屑、硬幣（沒有血）
  #spray(at, d, amount) {
    const P = this.m.projectiles, n = amount * (LOW ? 0.5 : 1);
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
    if (this.chaseT > 0 && (this.chaseT -= raw) <= 0) this.chase = null;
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
      if (this.reloadCue > 0 && this.reloading <= this.reloadCue) { this.reloadCue = 0; this.m.sound.one('換彈:塞', W.reloadSnd ?? 'o_soft', undefined, { volume: 0.5, rate: 1.3, force: true }); }
      if (this.reloading <= 0) { this.ammo[this.cur] = W.mag; this.m.sound.one('換彈:好', 'o_click', undefined, { volume: 0.9, rate: 1.1, force: true }); this.#hud(); }
    }
    if (this.m.catches.gunLock) this.trigger = false; // 按著連發的，接完要重新按
    if (this.trigger && p.enabled && this.cd <= 0) this.fire();
    // 手上的樣子：拿出來、後座力、揮／刺、換彈
    this.raise = Math.min(1, this.raise + raw * 6);
    this.kick = Math.max(0, this.kick - raw * (W.settle ?? 7));
    this.swing = Math.max(0, this.swing - raw / (W.mode === 'lash' ? 0.22 : 0.3));
    const narrow = s.camera.aspect < 1, v = this.view;
    const k = this.kick * this.kick, sw = Math.sin((1 - this.swing) * Math.PI) * (this.swing > 0 ? 1 : 0);
    const rl = this.reloading > 0 ? Math.sin(Math.min(1, (W.reload - this.reloading) / W.reload) * Math.PI) : 0;
    const jam = this.jamT > 0 ? Math.sin(this.jamT * 30) * 0.02 : 0;
    v.position.set((narrow ? 0.085 : 0.17) + jam, (narrow ? -0.2 : -0.15) - (1 - this.raise) * 0.3 - rl * 0.1 + (p.moving ? Math.sin(p.bob) * 0.006 : 0), (narrow ? -0.5 : -0.46) + k * (W.kick ?? 0) * 2.2);
    v.rotation.set(k * (W.tilt ?? 0.35) + rl * 0.9, 0.06, rl * 0.5);
    if (W.melee) { v.position.x -= 0.03; v.position.y += 0.02; }
    if (W.mode === 'stab') { v.position.z -= sw * 0.28; v.position.x -= sw * 0.1; v.rotation.y += sw * 0.25; v.rotation.x += 0.12; }
    if (W.mode === 'lash') {
      // 先往上舉、再往前甩出去：甩出去那一瞬間鞭子是直的，其他時候垂著
      const u = this.swing > 0 ? 1 - this.swing : 1, up = u < 0.3 ? u / 0.3 : u < 0.55 ? 1 - (u - 0.3) / 0.25 * 1.25 : -0.25 * (1 - (u - 0.55) / 0.45);
      const out = this.swing > 0 ? Math.max(0, 1 - Math.abs(u - 0.5) / 0.3) : 0;
      v.rotation.x += 0.25 + up * 0.85; v.position.y += Math.max(0, up) * 0.08; v.position.z -= out * 0.12;
      const lash = this.models[this.cur].userData.lash ?? [], curl = 0.42 * (1 - out), wave = this.swing > 0 ? Math.sin(this.swing * 9) * 0.12 : Math.sin(performance.now() / 400) * 0.03;
      lash.forEach((seg, i) => { seg.rotation.x = -curl * (i ? 1 : 0.4) + wave * (i / lash.length); });
    }
    // 右手握著（電腦看得到手；手機直式手本來就在畫面外）
    const hr = p.handR;
    if (hr) { hr.position.set(v.position.x + 0.028, v.position.y - 0.03, v.position.z + 0.075); hr.rotation.set(0.15 + v.rotation.x, -0.1, -1.25); }
    if (W.both && p.handL) { p.handL.position.set(v.position.x - 0.06, v.position.y - 0.01, v.position.z - 0.2); p.handL.rotation.set(0.1 + v.rotation.x, 0.5, 1.2); }
    else if (p.handL) p.handL.rotation.set(-0.15, 0.12, 0);
    // 準星：對到人變黃，對到打不下去的人變灰
    if ((this.crossT = (this.crossT ?? 0) - raw) <= 0) {
      this.crossT = 0.1;
      const o = s.camera.getWorldPosition(v1.clone()), d = p.forward(new THREE.Vector3());
      const h = this.#aim(o, d, W);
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
