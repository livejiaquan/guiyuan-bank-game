// 櫃員的防身用品：小皮鞭、拆信刀、手槍、霰彈槍。櫃檯底下多一個抽屜，打開拿；之後 H 收起來、拔出來，滾輪／Tab 換一把，R 換彈（手機是紅鍵旁邊的小鍵）。
// 現在拿哪一把不記在這裡，記在 game/hand.js（右手只有一隻）：cur 是從那邊讀的，換手一律走 hand.to()，換了會叫這裡的 changed() 演動作。
// 這個檔只管「拿在手上、按下去、打到什麼」：換彈和開火的時間、準星、命中判定。
// 模型在 weapon-models.js，手和槍怎麼動在 weapon-rig.js，彈道、火花、彈孔在 weapon-fx.js。
// 打到人之後怎麼辦（倒地、收屍、警察）在 cleanup.js。
// 造型都是自己捏的虛構款，子彈是硬幣和桂圓乾。不流血：噴出來的是鈔票、號碼牌、紙屑。
// 做法參考：Postal 2（可以好好辦事，也可以動手，世界照常運轉）、Vlambeer 的打擊感（頓格、後座力、彈殼、鏡頭震動）。
import * as THREE from 'three';
import { LOW } from '../quality.js';
import { SAMPLES } from '../../audio/samples/index.js';
import { Aftermath } from './cleanup.js';
import { Rig, OUT } from './weapon-rig.js';
import { Panes } from './panes.js';
import { BulletFx } from './weapon-fx.js';
import { WEAPONS, ORDER, makeModels, mat, box } from './weapon-table.js';

// ---------- 數字都在這裡 ----------
// 每一把武器的數字、聲音、模型在 weapon-table.js，加新武器只要改那張表
const MELEE_NEAR = { touch: 0.24, mouse: 0.17 }; // 近身武器：準星沒對到人，離身體這麼近（弧度，約 14 度、10 度）也算打到
const AIM_ASSIST = { touch: 0.15, mouse: 0.03 }; // 準星離人多近（弧度）會自動帶過去
const GUARD_KEY = 'g'; // 叫警衛處理
const SURE = 0.6; // 準星在打不下去的人身上停多久（秒）才當作真的要打他
const WHEEL_GAP = 0.13; // 滾輪一格換一把，最快多久一次（秒）
// 武器不是自己收的時候：怎麼離手（OUT 裡的動作）、跟玩家說去哪了、多久才拿得回來（秒）、誰在保管。sling＝只是插在腰間，等一下自己拔回來
const COPS = { sec: 40, keeper: '警察先生' };
const LOSE = {
  hide: { how: 'holster', sling: true, say: (n) => `${n}先插回腰間，出來再拔` },
  hands: { how: 'lay', ...COPS, say: (n) => `你把${n}放在地上，警察先生收走了` },
  shot: { how: 'drop', ...COPS, say: (n) => `中槍了，${n}掉在地上，警察先生收走了` },
  caught: { how: 'taken', ...COPS, say: (n) => `${n}被警察先生收走了` },
  audit: { how: 'holster', say: (n) => `打烊軋帳，${n}收進抽屜了` },
};
const DRAWER = { x: 0.82, y: 1.05 - 0.11, z: 0.61, w: 0.46, open: 0.24 }; // 抽屜在 3 號櫃檯底下、現金抽屜右邊

const rnd = (a, b) => a + Math.random() * (b - a);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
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
#wpSwitch.hw-key{border-radius:4px;padding:0 2px;font-size:13px}#wpSwitch.hw-key.hidden{display:none}
body[data-place=audit] #wpSwitch{display:none} /* 軋帳中武器收在抽屜裡：不要還寫「H 拿小皮鞭」 */
#kReload,#kSwap{display:none;background:linear-gradient(180deg,#4a4f55,#24272b);color:#fff;border-color:#111;box-shadow:0 3px 0 #0b0c0d,inset 0 1px 0 rgba(255,255,255,.25)}
#kReload.off{opacity:.45}
body.touch.armed #kReload,body.touch.armed #kSwap{display:grid}
body.touch.armed #kDrawer,body.touch.armed #kShove{display:none}
body.touch:is(.chased,.raging).armed:not(.hiding):not(.cuffed) #consoleDeck .deck-keys :is(#kReload,#kSwap,#kReload *,#kSwap *){visibility:visible!important;pointer-events:auto}
body.touch:is(.chased,.raging):not(.hiding):not(.cuffed) #consoleDeck .deck-keys :is(#wpSwitch,#wpSwitch *){visibility:visible!important;pointer-events:auto}
@media (max-width:740px){.deck-keys:has(#wpSwitch.hw-key:not(.hidden)) #kCall{grid-column:auto}.deck-keys:has(#wpSwitch.hw-key:not(.hidden)) #kCall span{letter-spacing:.01em;text-indent:0}#wpSwitch.hw-key{grid-area:1/2}} /* 直式：跟「叫號」並排，不多一排 */
@media (min-width:741px) and (min-height:521px){.deck-keys:has(#wpSwitch.hw-key:not(.hidden)){grid-template-columns:repeat(6,62px)}}
body.touch:has(#sceneSay.open:not(.talking)) :is(#wpSwitch,#kReload,#kSwap){visibility:hidden!important} /* 有話可以選的時候，不要蓋到選項的字 */
#wpSwitch.hidden,#wpGuard.hidden,#wpCross.hidden{display:none}
body #tThrow span.two{font-size:22px}
#wpCross{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;pointer-events:none;z-index:4;transition:transform .08s}
#wpCross i{position:absolute;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.55)}
#wpCross i:nth-child(1),#wpCross i:nth-child(2){left:16px;width:2px;height:9px}#wpCross i:nth-child(2){bottom:0}
#wpCross i:nth-child(3),#wpCross i:nth-child(4){top:16px;height:2px;width:9px}#wpCross i:nth-child(4){right:0}
#wpCross.hot i{background:#ffd21f}#wpCross.no i{background:#ff6b5e}#wpCross.no{transform:rotate(45deg)}#wpCross.ads{transform:scale(.55)}#wpCross.kick{transform:scale(1.5)}#wpCross.ads.kick{transform:scale(.8)}
#wpCross::before,#wpCross::after{content:"";position:absolute;left:3px;top:15.5px;width:28px;height:3px;border-radius:2px;background:linear-gradient(90deg,#fff 0 32%,transparent 32% 68%,#fff 68%);opacity:0;filter:drop-shadow(0 0 1px #000)}
#wpCross::before{transform:rotate(45deg)}#wpCross::after{transform:rotate(-45deg)}
#wpCross.hit::before,#wpCross.hit::after{animation:wpHit .28s ease-out}@keyframes wpHit{0%{opacity:1;scale:1.35}60%{opacity:1;scale:1}100%{opacity:0}}
`;

const FLY = 40; // 子彈飛多遠（公尺）：霰彈槍打人只到 20，沒打到人還是會飛到後面的牆
export class Weapons {
  constructor(mayhem) {
    this.m = mayhem;
    this.after = new Aftermath(mayhem, this);
    this.models = makeModels();
    this.rig = new Rig(mayhem.s.camera, mayhem.s.player, this.models); this.view = this.rig.view;
    this.fx = new BulletFx(mayhem); this.panes = new Panes(mayhem);
    this.sight = 0; mayhem.s.player.sights = (on) => this.aim(on);
    this.prev = 'pistol'; this.unlocked = false; this.hinted = false; this.fallen = []; this.soon = []; this.since = 9;
    this.ammo = {}; this.lastShot = null; // lastShot：上一槍從哪裡出去、每一發落在哪（測試讀）
    this.#buildDrawer();
    this.#buildHud();
    this.#bindKeys();
    this.rebind();
  }

  get s() { return this.m.s; }
  get holes() { return this.fx.holes; }
  get tracers() { return this.fx.tracers; }

  // 每一班重新來：收起來、彈匣補滿、彈孔清掉。抽屜要再開一次，畫面上的按鍵才跟第一班開場一樣。
  rebind() {
    if (this.view.parent !== this.s.camera) this.s.camera.add(this.view); // 總管整場只有一份：鏡頭上的武器被誰拿掉了，開班一定掛回來
    this.s.hand.gear = this; this.s.hand.slung = null;
    if (this.cur) this.s.hand.to(null, { instant: true, quiet: true });
    this.out = null; this.owe = null; this.#show(null); this.#sweep();
    const same = this.bound === this.s; // 同一班從派出所回來：牆上、匯率板上的彈孔還在
    if (!same) { this.panes.reset(); /* 玻璃有人來換好了 */ this.bound = this.s; this.unlocked = this.hinted = false; this.prev = 'pistol'; } // 新的一班從頭來；同一班保釋回來，抽屜開過就是開過（不然不會說槍在警衛那邊）
    this.aiming = false; this.sight = this.s.player.sight = 0;
    this.cd = 0; this.reloading = 0; this.lockT = 0; this.jamT = 0; this.swing = 0; this.raise = 0; this.trigger = false; this.shots = 0; this.half = null; this.#calm();
    for (const k of ORDER) if (WEAPONS[k].mag) this.ammo[k] = WEAPONS[k].mag;
    this.fx.clear(same);
    this.#setDrawer(false, true);
    this.after.rebind();
    this.#hud();
  }

  // 右手拿著哪一把（null＝沒有）。測試會直接寫，寫了一樣走 hand.to()
  get cur() { return this.s.hand.weapon; }
  set cur(key) { this.s.hand.to(key ? { weapon: key } : null); }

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
  // 還沒打開過抽屜就按 H：告訴你在哪裡，抽屜閃幾下
  #where() {
    const s = this.s; if (s.phase !== 'shift' || s.bail || s.police.chase?.act) return;
    s.hud.toast(Math.hypot(s.player.pos.x - DRAWER.x, s.player.pos.z - 1.05) < 1.6 ? '還沒拿防身用品：在你右手邊、櫃檯底下的綠色抽屜，按 E 打開' : '防身用品在 3 號櫃檯底下的綠色抽屜，回座位打開就拿得到'); this.hintT = 2.4;
  }
  // 出納現金抽屜：真的拉出來給你看（一格一格的鈔票和零錢），過一下自己關
  cash() {
    const a = this.s.branch.anchors, f = a.drawer; this.cashT = 2.2; if (this.cashTray?.parent === f) return;
    const tray = this.cashTray = new THREE.Group(), cream = mat(0xd8d4c6, 0.9); tray.position.z = -0.17;
    tray.add(box(0.49, 0.012, 0.3, cream, 0, -0.055, 0), box(0.008, 0.07, 0.3, cream, 0.24, -0.02, 0), box(0.008, 0.07, 0.3, cream, -0.24, -0.02, 0));
    [0x9db7e0, 0xe0a7a0, 0x8fc7a4, 0xf1d9a0].forEach((c, i) => { const x = -0.18 + i * 0.105; tray.add(box(0.085, 0.03 + (i % 3) * 0.012, 0.17, mat(c, 0.85), x, -0.03, 0.04), box(0.087, 0.004, 0.03, mat(0xffffff, 0.8), x, -0.006 + (i % 3) * 0.006, 0.04), box(0.006, 0.05, 0.28, cream, x + 0.052, -0.028, 0)); });
    for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02 + (i % 3) * 0.01, 10), mat(i % 2 ? 0xc9c9c2 : 0xd9b44a, 0.35, 0.7)); o.position.set(0.2, -0.035, -0.11 + i * 0.045); tray.add(o); }
    f.add(tray); this.cashZ = f.position.z; this.gripZ = a.drawerGrip.position.z; this.cashK = 0;
  }
  #cashTick(dt) {
    if (!this.cashTray || (this.cashT <= 0 && !this.cashK)) return;
    this.cashT -= dt; const a = this.s.branch.anchors, k = this.cashK = THREE.MathUtils.clamp(this.cashK + (this.cashT > 0 ? dt * 6 : -dt * 4), 0, 1), e = k * k * (3 - 2 * k) * 0.24;
    a.drawer.position.z = this.cashZ + e; a.drawerGrip.position.z = this.gripZ + e; this.cashTray.visible = k > 0;
  }
  #setDrawer(open, instant = false) {
    this.drawerOpen = open;
    if (instant) { this.drawerK = open ? 1 : 0; this.drawer.position.z = DRAWER.z + this.drawerK * DRAWER.open; }
    for (const [k, o] of Object.entries(this.inTray)) o.visible = open && this.cur !== k && this.s.hand.slung !== k && this.lockT <= 0;
    const label = this.lockT > 0 ? `防身用品（${this.after.keeper}保管中）` : open ? '防身用品（關上）' : '防身用品（打開）';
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
    const keys = document.querySelector('.deck-keys');
    const touch = this.s.player.isTouch; // 手機：放進按鍵盤空著的第六格。以前疊在「丟」上面，剛好壓在桌上鍵盤的位置
    this.elSwitch = mk('wpSwitch', '<kbd>H</kbd><span>武器</span>', touch ? keys : deck, touch ? null : deck?.firstChild); this.elSwitch.classList.toggle('hw-key', touch);
    this.elReload = mk('kReload', '<span>換彈</span>', keys); this.elSwap = mk('kSwap', '<span>換武器</span>', keys); // 手機：拿著武器時換掉「抽屜」「請洽 2 號」兩格
    for (const el of [this.elReload, this.elSwap]) el.className = 'hw-key';
    this.elGuard = mk('wpGuard', '<kbd>G</kbd><span>叫警衛處理</span><b>0</b>', hud);
    this.elCross = mk('wpCross', '<i></i><i></i><i></i><i></i>', hud);
    const press = (el, fn) => el?.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); if (this.#live()) fn(); });
    press(this.elSwitch, () => this.stow()); press(this.elReload, () => this.reload()); press(this.elSwap, () => this.next());
    press(this.elGuard, () => this.after.callGuard(true));
    // 紅色大鍵按住＝連發
    const t = this.elThrow = document.getElementById('tThrow');
    if (t) { t.addEventListener('pointerdown', () => this.#hold()); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) t.addEventListener(ev, () => { this.trigger = false; }); }
  }
  #bindKeys() {
    addEventListener('keydown', (e) => {
      if (!this.#live()) return;
      const k = e.key.toLowerCase();
      if (k === 'tab') e.preventDefault(); // 不要讓瀏覽器把焦點跳到按鈕上
      if (e.repeat) return;
      if (k === 'r') this.reload();
      else if (k === 'tab') this.next(e.shiftKey ? -1 : 1);
      else if (k === 'h') this.stow();
      else if (k === GUARD_KEY) this.after.callGuard(true);
      else if (k === 'f') this.#hold();
    });
    // 滾輪只在「手上已經是武器」時換一把，不會滾一下就把槍拔出來或收掉（演對手戲、開場泡泡時滾輪是選話，那邊先攔走了）
    addEventListener('wheel', (e) => { if (!this.#live() || !this.cur || !e.deltaY || this.wheelT > 0) return; this.wheelT = WHEEL_GAP; this.next(Math.sign(e.deltaY)); }, { passive: true });
    addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'f') this.trigger = false; });
    addEventListener('mousedown', (e) => { if (e.button === 0 || (e.button === 2 && !this.aiming)) this.#hold(); }); // 右鍵瞄準時，左鍵按著的連發不要停
    addEventListener('mouseup', (e) => { if (e.button !== 2 || !this.cur || WEAPONS[this.cur].melee) this.trigger = false; });
    addEventListener('blur', () => { this.trigger = false; this.aiming = false; });
  }
  // 按著不放＝連發。只有「這一下真的是在開火」才算，丟東西、接東西、點按鈕的那一下按著不算
  #hold() { this.trigger = !!this.fresh; this.fresh = false; }
  // 右鍵按著＝瞄準：鏡頭拉近、準星縮小、槍收到準星下面；放開還原。回 false＝手上不是槍，右鍵照原本的
  aim(on) {
    if (!on) { this.aiming = false; return true; }
    if (!this.cur || WEAPONS[this.cur].mode !== 'gun') return false;
    this.aiming = true; return true;
  }
  #live() { const s = this.s; return s.player.enabled && s.phase !== 'ended' && !s.bail && s.react?.mayhem === this.m; }

  #hud() {
    this.s.hand.render();
    const n = this.after.pending();
    if (this.elGuard) { this.elGuard.classList.toggle('hidden', n === 0); this.elGuard.lastElementChild.textContent = n; }
  }
  label() { this.s.hand.render(); } // 有東西飛回來、接完了（catch.js 叫）：紅鍵的字要換

  // ---------- hand.js 來問的 ----------
  // 手上這一把：紙條上的字、紅鍵的字、剩不多要變紅
  face() {
    const k = this.cur, W = WEAPONS[k];
    return { verb: W.verb, gun: !!W.mag, text: !W.mag ? W.name : `${W.name} ${this.reloading > 0 && !W.perShell ? '換彈' : `${this.ammo[k]}/${W.mag}`}`, low: !!W.mag && this.ammo[k] <= Math.min(2, W.mag - 1) };
  }
  get catching() { return !!this.m.catches?.prompting; }
  // 沒拿在手上、按 H 會拔出來的那一把（還沒開過抽屜、被人保管時沒有）
  spare() { return this.unlocked && this.lockT <= 0 ? WEAPONS[this.s.hand.slung ?? this.prev].name : null; }
  buttons() {
    const W = WEAPONS[this.cur], sw = this.elSwitch;
    if (sw) {
      sw.classList.toggle('hidden', !this.unlocked); sw.classList.toggle('on', !!W); sw.classList.toggle('lock', this.lockT > 0);
      sw.lastElementChild.textContent = this.lockT > 0 ? `保管中 ${Math.ceil(this.lockT)}` : W ? '收起來' : `拿${this.spare() ?? '武器'}`;
    }
    this.elReload?.classList.toggle('off', !W?.mag);
    this.elCross?.classList.toggle('hidden', !W);
  }
  // 手空出來了，現在可以自己拔回來嗎（對手戲演到一半拔槍會把戲打斷；躲著的時候不拔）
  mayDraw() { const s = this.s; return this.lockT <= 0 && (s.phase !== 'audit' || this.coinRunning) && s.phase !== 'ended' && !s.bail && !s.sceneplay?.on && !s.police.chase?.hidden; }

  // ---------- 拿、換、收 ----------
  // 換一把：只在武器之間輪，不會輪到空手。手上沒有武器就拔出上一把
  next(dir = 1) {
    if (!this.cur) return this.stow();
    this.s.hand.to({ weapon: ORDER[(ORDER.indexOf(this.cur) + dir + ORDER.length) % ORDER.length] });
  }
  // 收起來⇄拔出來，同一顆鍵。手上拿著別的東西時按：東西放回去、拔武器
  stow() {
    const s = this.s, h = s.hand; if (!this.unlocked) { if (this.raise !== undefined) this.#where(); return; }
    if (this.lockT > 0) { s.hud.toast(`${this.after.keeper}還在保管，再等 ${Math.ceil(this.lockT)} 秒`); this.m.sound.one('武器:沒收中', 'o_click', undefined, { volume: 0.6 }); return; }
    if (s.phase === 'audit' && !this.coinRunning) { s.hud.toast('軋帳中，防身用品收在抽屜裡'); return; }
    if (!this.cur && s.police.chase?.btn && !s.police.chase.btn.classList.contains('hidden') && !s.player.isTouch) return; // 空手被瞄準：H 是舉手（chase.js）。手上有武器就是收起來，收起來跑不算配合
    h.to(this.cur ? null : { weapon: h.slung ?? this.prev });
  }
  // R：換彈。空手的話是拔出來
  reload() {
    if (!this.cur && this.s.sceneplay?.on) return; // 對手戲中空手按 R 不拔槍：拔槍會嚇到人、戲就斷了（真的要拔按 H）
    if (!this.cur) { if (!this.s.held) this.stow(); else if (this.unlocked) this.s.hud.toast(`手上拿著${this.s.held.name ?? '東西'}，先放下再拔`); return; }
    const W = WEAPONS[this.cur]; if (!W.mag || this.reloading > 0 || this.out || this.raise < 0.6 || this.jamT > 0) return;
    if (this.ammo[this.cur] >= W.mag) { this.m.sound.one('換彈:滿的', 'o_click', undefined, { volume: 0.4, rate: 1.3, gap: 0.3 }); this.s.hud.toast(`${W.name}是滿的，不用換`); return; }
    this.#reload(W); this.#hud();
  }

  // hand.js：右手的武器換了。from 收掉、to 拔出來；auto＝放下東西之後自己拔回來
  changed(from, to, { how = 'holster', instant = false, quiet = false, auto = false } = {}) {
    const s = this.s, p = s.player, A = p.anim;
    if (this.rl && this.reloading > 0 && this.ammo[this.rl.key] < this.rl.W.mag) this.half = this.rl.key; // 換彈換到一半收起來：還沒裝上去的不算，下次拔出來接著換
    this.trigger = this.fresh = false; this.swing = 0; this.#calm();
    if (from) this.prev = from;
    if (to) this.prev = to;
    const was = this.out?.key ?? from, sec = OUT[how].sec;
    this.out = !instant && was && sec && (this.raise > 0 || this.out) ? this.out ?? { key: was, how, t: 0 } : null;
    if (from && how === 'drop') this.#fall(from);
    // 自己拔回來的：等丟、蓋章、放下的動作做完才上來
    this.raise = instant ? 1 : auto && A.name ? -6 * Math.max(0.1, A.dur - A.t) : 0;
    this.#show(this.out?.key ?? (this.raise >= 0 ? to : null));
    this.#setDrawer(this.drawerOpen);
    if (!quiet) this.#snd(to ? '武器:拿' : '武器:收', to ? 'wp_draw' : 'wp_holster', to ? 'o_click' : 'cloth_rustle', { volume: 0.7, rate: to ? 0.8 : 1.2 });
    if (to && !this.hinted) { this.hinted = true; s.hud.toast(p.isTouch ? '紅鍵出手。旁邊的小鍵：換彈、換一把、收起來' : '左鍵出手，R 換彈，滾輪換一把，H 收起來（E 照樣拿東西）', '', 5200); }
  }
  // 畫面上顯示哪一把（收的動作演完之前是舊的那把）
  #show(key) {
    this.shown = key; this.rig.show(key);
    const slot = this.s.player.holdSlot; if (slot) slot.visible = !this.cur && !this.out;
  }
  // 正在做的事全部停下來：換彈、等一下要拉的護木、後座力
  #calm() { this.reloading = 0; this.rl = null; this.autoT = 0; this.dry = 0; this.pumpT = 0; this.since = 9; this.soon = this.soon.filter((q) => !q.hand); }
  // 幾秒後做一件事（遊戲時間）。hand：手上的動作，換手就取消
  #later(t, fn, hand = false) { this.soon.push({ t, fn, hand }); }
  // 音效組的檔還沒到就用現有的聲音
  #snd(why, name, old, o = {}, at) { this.m.sound.one(why, name in SAMPLES ? name : old, at, { force: true, ...o }); }

  // 武器不是自己收的（躲、舉手、中槍、被捕、打烊）：有動作、有一句話、記得誰在保管
  lose(why) {
    const h = this.s.hand, R = LOSE[why], key = this.cur ?? h.slung; if (!key) return;
    if (this.cur) h.to(null, { how: R.how, sling: R.sling }); else if (!R.sling) h.slung = null;
    this.prev = key; this.hid = why === 'hide';
    if (R.how === 'lay') this.#fall(key, true);
    if (R.sec) { this.lockT = R.sec; this.after.keeper = R.keeper; this.#setDrawer(this.drawerOpen); }
    this.s.hud.toast(R.say(WEAPONS[key].name), '', 3400);
    this.#hud();
  }
  // 被人保管：阿嬤沒收、保釋回來警衛先收著。手上的不見，時間到才放回抽屜
  confiscate(sec) {
    const h = this.s.hand; h.slung = null;
    if (this.cur) h.to(null, { how: 'taken' });
    this.lockT = sec; this.owe = sec; this.#setDrawer(this.drawerOpen); this.#hud();
  }

  // 掉在地上、放在地上的那一把：躺在腳前面，警察收走（或換班）就不見
  #fall(key, laid = false) {
    const s = this.s, o = this.models[key].clone(true); this.view.updateWorldMatrix(true, true); this.models[key].matrixWorld.decompose(o.position, o.quaternion, o.scale);
    o.visible = true; o.traverse((q) => { if (q.isMesh) q.renderOrder = 0; });
    const f = s.player.forward(new THREE.Vector3()).setY(0).normalize();
    this.fallen.push({ o, t: laid ? -0.45 : 0, v: f.multiplyScalar(laid ? 0.5 : 1.5).add(v1.set(Math.cos(s.player.yaw), 0, -Math.sin(s.player.yaw)).multiplyScalar(laid ? 0 : -0.35)).setY(laid ? 0 : 2.1), spin: laid ? 0 : 9 }); o.visible = !laid; s.scene.add(o);
    if (!laid) s.player.playHands('hurt', 0.75); // 手被震開
  }
  #sweep() { for (const q of this.fallen) q.o.removeFromParent(); this.fallen.length = 0; }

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
      if (open) { // 關上只是關抽屜，手上的不會不見（要收起來按 H）
        // 打開也只是打開，不會自己塞一把到你手上：要哪一把自己點
        if (!this.unlocked) { this.unlocked = true; s.ledger.log('wp_drawer', '行員打開櫃檯底下的「防身用品」抽屜'); s.hud.toast(s.player.isTouch ? '點哪一把就拿哪一把' : '對準哪一把，按 E 拿', '', 3600); }
      }
      this.#hud();
      return true;
    }
    const key = id.slice(3);
    if (WEAPONS[key]) { s.player.playHands('grab', 0.3); this.unlocked = true; s.hand.to({ weapon: key }); }
    return true;
  }

  // shift.js 的 #onAction 先問這裡。回 true = 這一下我處理掉了
  act(a) {
    if (a === 'throw' && this.cur) {
      if (this.m.catches.gunLock) { this.m.catches.parry(); this.trigger = this.fresh = false; } else { this.fresh = true; this.fire(); } // 有東西飛回來：整段時間這顆鍵只管接，按早了也不會開槍
      return true;
    }
    if (a === 'useRelease') return this.after.release();
    return false;
  }

  // ---------- 開火 ----------
  fire() {
    const W = WEAPONS[this.cur], s = this.s;
    if (!W || this.jamT > 0 || this.raise < 0.6 || this.out) return;
    if (this.reloading > 0) { if (W.perShell && this.ammo[this.cur] > 0) this.#calm(); else return this.#dry(); } // 一顆一顆裝的：裝到一半可以直接開
    if (this.cd > 0) return;
    if (W.mag && this.ammo[this.cur] <= 0) return this.#dry(W);
    const cam = s.camera, o = cam.getWorldPosition(new THREE.Vector3()), d = s.player.aim(new THREE.Vector3()).normalize();
    this.solids = null; // 這一槍重新看一次場上有什麼
    this.#assist(o, d, W);
    let hit = this.#aim(o, d, W);
    // 打不下去的人剛好走過準星：這一發自己偏開，從他旁邊過去。一直對著他、或是他就站在窗口讓你指著，才是真的要打他：打不出去
    if (hit?.target && !W.melee && this.after.protects(hit.target) && !this.#meant(hit)) {
      this.#around(o, d, hit.target.person); hit = this.#trace(o, d, W.reach, false, true, true);
    }
    if (W.melee && hit?.target) { this.chase = hit.target.person; this.chaseT = 1.5; }
    const name = hit?.target?.customer?.event?.who ?? hit?.target?.kind;
    this.last = { at: hit?.thing ? hit.thing.name : name ?? hit?.name ?? '沒打到', person: hit?.target?.person ?? null, why: hit?.target && this.after.protects(hit.target) ? '弱勢，打不出去' : '' }; // 測試用：這一槍打到誰
    if (hit?.target && s.phase === 'audit') { this.trigger = false; this.cd = 0.5; this.jamT = 0.4; s.hud.toast('軋帳的槍只打 1 元，不打同事'); return; }
    if (hit?.thing) { this.#strike(W, o, d, hit); return; }
    // 弱勢的人：這一下打不出去（卡彈、打結、被阿嬤沒收）
    if (hit?.target && this.after.protects(hit.target)) { this.trigger = false; this.cd = 0.5; this.jamT = this.after.refuse(hit.target, this.cur, hit) ?? 0; this.#hud(); return; }
    this.cd = W.cd; this.shots++;
    if (W.mode === 'lash') this.#lash(W, o, d, hit);
    else if (W.mode === 'stab') this.#stab(W, o, d, hit);
    else this.#shoot(W, o, d, hit);
  }
  // 沒子彈還按：喀一聲，馬上換彈（W 沒給＝已經在換了，只有喀）
  #dry(W) {
    if (this.dry > 0) return; this.dry = 0.1; this.trigger = false;
    this.#snd('武器:沒子彈', 'wp_dry', 'o_click', { volume: 0.8, gap: 0.12, force: false });
    if (!W) return;
    this.s.hud.toast('沒子彈了，換彈中'); this.#reload(W); this.#hud();
  }
  // 是不是真的要打這個打不下去的人：準星在他身上停超過 0.6 秒，或是（沒有在槍戰）他就在你窗口前面
  #meant(hit) {
    const p = hit.target.person; if (this.safe?.person === p && this.safe.t >= SURE) return true;
    return !this.s.police.chasing && hit.target.customer?.state === 'at_window' && hit.dist < 3.6;
  }
  // 把方向撥到這個人的旁邊（準星偏哪一邊就從哪一邊過去）
  #around(o, d, p) {
    const g = this.m.bodies.at(p, v3) ?? p.group.position, dx = g.x - o.x, dz = g.z - o.z, L = Math.hypot(dx, dz) || 1, side = d.x * dz - d.z * dx > 0 ? 1 : -1, r = (p.radius ?? 0.3) + 0.24;
    const y = d.y / (Math.hypot(d.x, d.z) || 1); // 上下不變
    d.set(dx + dz / L * r * side, 0, dz - dx / L * r * side).normalize(); d.y = y; d.normalize();
  }

  // 打到羊、神像：打不死，怎麼反應由那個事件決定（absurd/goat.js、temple.js 的 struck）
  #strike(W, o, d, hit) {
    const m = this.m;
    this.cd = W.cd; this.shots++;
    if (W.melee) { this.swing = 1; m.sound.one(W.name, W.snd[0], hit.at, { volume: W.snd[1], vary: 0.12, gap: 0.05, prio: 2, force: true }); m.shake(...W.shake); m.sparks(hit.at, d, 4, [0xffffff, 0xffe788], 2.2); }
    else this.#shoot(W, o, d, hit);
    hit.thing.struck({ weapon: this.cur, name: W.name, W, at: hit.at, dir: d, tracer: (a, b) => this.fx.tracer(a, b, 1.6) });
  }

  // 打中人：接下來幾秒不要有別的東西搶鏡頭（手機的自動轉頭會等一下）
  #land(target, o) { this.s.player.gaze(2.8); this.#mark(); this.after.hit(target, o); }
  // 準星閃一個叉：這一下有打到人
  #mark() { const c = this.elCross; if (!c) return; c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); }

  #lash(W, o, d, hit) {
    const m = this.m;
    this.swing = 1;
    const at = hit?.target ? hit.at : o.clone().addScaledVector(d, Math.min(W.reach, 2.6));
    m.sound.one(W.name, W.snd[0], at, { volume: W.snd[1] * (hit?.target ? 1 : 0.7), vary: 0.12, gap: 0.05, prio: 2, force: true });
    m.shake(...W.shake);
    if (!hit?.target) { m.breakables.pushAt(at, d.clone().setY(0).normalize(), 0.35, 2.5); return; }
    m.flash(at, 0.3); m.sparks(at, d, 4, [0xffffff, 0xffe788], 2.2);
    this.#land(hit.target, { weapon: this.cur, zone: hit.zone, dir: d, at, dmg: W.dmg, power: W.power });
  }

  #stab(W, o, d, hit) {
    const m = this.m;
    this.swing = 1;
    m.sound.whoosh(0.05, o);
    if (!hit?.target) return;
    m.sound.one(W.name, W.snd[0], hit.at, { volume: W.snd[1], prio: 2, force: true });
    m.hitStop(W.stop); m.shake(...W.shake); m.punch(W.punch);
    this.#spray(hit.at, d, W.spray);
    this.#land(hit.target, { weapon: this.cur, zone: hit.zone, dir: d, at: hit.at, dmg: W.dmg, power: W.power });
  }

  #shoot(W, o, d, hit) {
    const m = this.m, s = this.s, key = this.cur, model = this.models[key], low = s.camera.aspect < 1 ? 0.6 : 1; // 直式畫面窄，火光小一點才不會蓋住半個畫面
    const left = --this.ammo[key];
    model.updateWorldMatrix(true, false); const muzzle = model.localToWorld(model.userData.muzzle.clone());
    this.since = 0; this.now = true; this.rig.fire(W.flash * low);
    m.sound.one(W.name, W.snd[0], muzzle, { volume: W.snd[1], vary: 0.06, gap: 0.04, prio: 2, force: true });
    this.fx.puff(muzzle, d, 0xdedad0, W.flash * 0.5);
    m.shake(...W.shake); m.punch(W.punch);
    { const up = Math.min(0.9, s.player.pitch + W.kick * W.aim * (1 - 0.45 * this.sight)) - s.player.pitch; s.player.pitch += up; s.player.recoil = Math.min(0.2, (s.player.recoil ?? 0) + up * 0.7); } // 後座力：槍口上揚，七成會自己壓回來
    this.elCross?.classList.add('kick'); setTimeout(() => this.elCross?.classList.remove('kick'), 90);
    if (W.shell) { // 退出來的 50 元：從退殼口往右邊彈，掉在地上才響
      const at = model.localToWorld(model.userData.port.clone()); v2.set(rnd(1.2, 1.9), rnd(1.6, 2.3), rnd(0.1, 0.5)).applyQuaternion(s.camera.quaternion);
      m.projectiles.spawn('coin', at, v2, { pool: 'coin', color: 0xd9b44a, simple: true, ttl: 5 });
      const x = at.x + v2.x * 0.3, z = at.z + v2.z * 0.3; this.#later(0.3, () => this.#snd('武器:退殼', 'wp_shell', 'o_coin_1', { volume: 0.55 }, new THREE.Vector3(x, 0.02, z)));
    }
    this.pumpT = 0;
    if (W.pumpAt && left > 0) { this.pumpT = W.pumpAt; this.#later(W.pumpAt, () => this.#snd('武器:拉護木', 'wp_pump', 'drawer_open', { volume: 0.8 }), true); } // 打空的那一發併到裝填最後才拉
    // 打到誰：中間那一發加上散開的幾發，同一個人只算一次
    const rays = [{ d, hit }], shot = this.lastShot = { from: muzzle.clone(), to: [] };
    if (W.pellets && !hit?.thing) for (let i = 1; i < W.pellets; i++) {
      const q = d.clone().add(v1.set(rnd(-1, 1), rnd(-0.6, 0.6), rnd(-1, 1)).multiplyScalar(W.spread * (1 - 0.4 * this.sight))).normalize(); // 瞄準時散得小一點
      rays.push({ d: q, hit: this.#trace(o, q, W.reach, false) });
    }
    const done = new Set(); let walls = 0;
    { const seen = new Set(); for (const r of rays) for (const q of [...(r.hit?.through ?? []), ...(r.hit?.name === 'glass' ? [r.hit] : [])]) { const p = this.panes.at(q.at); if (p && !seen.has(p)) { seen.add(p); if (this.panes.hit(q.at, r.d, W.pellets ? 2 : 1)) { q.gone = true; this.after.property('glass'); s.ledger.log('obj_glass', `第三槍，${this.#paneName(q.at)}的玻璃整片碎掉`); } } if (p?.broken) q.gone = true; } } // 同一片第三槍就碎（panes.js）
    for (const r of rays) {
      const h = r.hit, end = h ? h.at : o.clone().addScaledVector(r.d, Math.max(W.reach, FLY));
      if (h?.target && this.after.protects(h.target)) continue; // 流彈碰不到弱勢的人
      shot.to.push(end.clone()); this.#fly(o, r.d, muzzle, end, W.pellets ? 0.8 : 1.3);
      for (const q of h?.through ?? []) if (!q.gone) this.fx.wall({ ...q, again: !!this.fx.cracked(q.at) }, false); // 已經裂開的玻璃：穿過去。打在還沒破的地方多一個洞，打在洞上只掉一點碎片
      if (!h || h.thing || h.gone) continue;
      if (h.target) {
        if (done.has(h.target.person)) continue; done.add(h.target.person);
        const close = !W.near || h.dist <= W.near;
        const dmg = h.zone === 'head' ? W.head : close ? W.dmg : 1;
        m.flash(h.at, W.hitFlash);
        this.#spray(h.at, r.d, W.spray);
        this.#land(h.target, { weapon: key, zone: h.zone, dir: r.d, at: h.at, dmg, power: W.power, fling: !!W.near && close });
      } else this.#wall(h, r.d, walls++ < 3);
    }
    if (done.size) m.hitStop(W.stop);
    this.after.shot(key, muzzle);
    if (left <= 0 && this.cur === key) this.autoT = W.pellets ? 0.55 : 0.38; // 打空了：等後座力收回來就自己換彈
    this.#hud();
  }
  #paneName(at) { return at.z < -13 ? (Math.abs(at.x) < 4.3 ? '大門' : '落地窗') : at.x < -5 && at.z > 2 ? '襄理室' : '櫃檯'; }
  // 彈道線：從槍口出去。槍口比眼睛低，中間可能卡著櫃檯邊緣：先彎到視線上、過了那個東西再直直過去
  #fly(o, d, muzzle, end, w) {
    let k = this.#block(muzzle, end); if (k === null) return this.fx.tracer(muzzle, end, w);
    let far = v1.copy(muzzle).lerp(end, k).sub(o).dot(d);
    for (let i = 0; i < 4; i++) { const via = o.clone().addScaledVector(d, Math.max(0.35, far - 0.04)); if (this.#block(muzzle, via) === null || i === 3) { this.fx.tracer(muzzle, via, w); this.fx.tracer(via, end, w); return; } far *= 0.65; }
  }
  // a→b 中間有沒有實心的東西（最後 3% 是目標自己，不算）。回傳在幾成的地方
  #block(a, b) { const h = this.m.world.segment(a.x, a.y, a.z, b.x, b.y, b.z); return h && h.t < 0.97 && a.distanceTo(b) * (1 - h.t) > 0.06 ? h.t : null; }

  // 換彈。每個步驟第幾秒寫在資料表的 plan；子彈在「裝上去」那一刻才算數，被打斷就只有裝好的算。子彈不限，只是要等一下
  #reload(W) {
    const n = W.mag - this.ammo[this.cur]; if (n <= 0) return;
    this.#calm(); this.half = null;
    const plan = W.plan(n); this.rl = { W, key: this.cur, plan, t: 0, i: 0 }; this.reloading = plan.sec;
    if (!(this.reloadHint ??= {})[this.cur]) { this.reloadHint[this.cur] = true; this.s.hud.toast(W.reloadText); }
    this.#cue();
  }
  #cue() {
    const r = this.rl, m = this.m;
    while (r && r.i < r.plan.cues.length && r.t >= r.plan.cues[r.i][0]) {
      const what = r.plan.cues[r.i++][1], at = this.view.getWorldPosition(new THREE.Vector3());
      if (what === 'out') { this.#snd('換彈:退', 'wp_mag_out', 'o_click', { volume: 0.8 }); m.projectiles.spawn('sheet', at, v2.set(rnd(-0.4, 0.4), 0.2, rnd(-0.4, 0.4)), { pool: 'sheet', color: 0xe9dcc0 }); } // 空的硬幣紙捲掉在地上
      else if (what === 'in') { this.ammo[r.key] = r.W.mag; this.#snd('換彈:裝', 'wp_mag_in', 'coins', { volume: 0.85 }); }
      else if (what === 'slide') this.#snd('換彈:上膛', 'wp_slide', 'o_click', { volume: 0.85 });
      else if (what === 'shell') { this.ammo[r.key] = Math.min(r.W.mag, this.ammo[r.key] + 1); this.#snd('換彈:塞一顆', 'wp_longan', 'o_soft', { volume: 0.8 }); }
      else if (what === 'pump') this.#snd('武器:拉護木', 'wp_pump', 'drawer_open', { volume: 0.8 });
      this.#hud();
    }
  }

  // 打不死但會有反應的東西：羊、神像、軋帳時長腳的 1 元
  get coinRunning() { const r = this.m.coinRun; return !!r && this.s.phase === 'audit' && this.s.coin === r.coin; }
  #things() { const L = this.m.s.absurd?.things() ?? [], r = this.coinRunning && this.m.coinRun; return r ? [...L, { thing: r, ...r.thing() }] : L; }
  #targets() { const x = this.m.s.absurd?.extras(); return x?.length ? [...this.m.projectiles.targets, ...x] : this.m.projectiles.targets; }
  // 準星亮著的那個人：把方向帶到他的頭（手機帶得多一點）；羊、1 元在準星附近也帶。不會被拉到隔壁的人
  #assist(o, d, W) {
    const lim = this.s.player.isTouch ? AIM_ASSIST.touch : AIM_ASSIST.mouse;
    let on = this.#trace(o, d, W.reach, W.melee, true); if (!on?.seen) on = null;
    if (on?.thing) return;
    const who = on ? on.target.person : this.red; // 只帶到準星亮著的那一位（他剛好走開一點也算）。準星沒亮就照直線打，不會拉到遠處的人身上
    let best = null, bestA = lim;
    for (const t of this.#targets()) {
      const p = t.person; if (p !== who || !p.group.visible) continue;
      const down = this.m.bodies.isDown(p);
      const q = down ? v1.copy(this.m.bodies.at(p, v3) ?? p.group.position).setY(0.25) : p.getHeadPosition(v1).setY(p.getHeadPosition(v3).y - (W.melee ? 0.25 : 0.02));
      const to = v2.copy(q).sub(o), dist = to.length(); if (dist > W.reach + 0.5 || dist < 0.2) continue;
      const a = Math.acos(Math.min(1, to.normalize().dot(d)));
      if (a < bestA) { bestA = a; best = to.clone(); }
    }
    for (const q of this.#things()) { // 羊也算（神像不算：不幫忙瞄祂）
      if (!q.aim || on) continue;
      const to = v2.copy(q.at).sub(o), dist = to.length(); if (dist > W.reach + 0.5 || dist < 0.2) continue;
      const a = Math.acos(Math.min(1, to.normalize().dot(d))); if (a < bestA) { bestA = a; best = to.clone(); }
    }
    if (!best) return;
    const h = this.#trace(o, best, W.reach, W.melee, true); if (h?.thing ? !on : h?.target && h.target.person === who) d.copy(best); // 他的頭被別人擋住、人在玻璃或櫃檯後面打不到：不帶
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

  // 會動、不在靜態碰撞裡的東西（鐵門、自動門、紅龍柱、桌上的小物、椅子…）：畫面上看得到的模型，照模型本身算，不是大概的框
  #solidList(all = false) {
    if (!all && this.solids) return this.solids;
    const s = this.s, C = s.police.chase, glass = s.branch.materials?.glass, skip = new Set([s.camera, ...(C?.units ?? []).map((u) => u.gun)]), list = [], P = this.m.projectiles, pools = new Set(Object.values(P.pools ?? {}).map((q) => q.mesh));
    for (const p of [...P.targets.map((t) => t.person), ...s.crowd.list.map((c) => c.person), s.guard, s.boss, s.coworker, ...(s.police.officers ?? []), ...(s.absurd?.actors ?? []), ...(C?.units ?? []).map((u) => u.p)]) if (p?.group) skip.add(p.group); // 人另外算
    const walk = (o) => {
      if (!o.visible || skip.has(o)) return;
      if (o.isMesh && !o.isSkinnedMesh && !o.userData.noCollide && !pools.has(o) && (all || !this.m.world.has?.has(o))) {
        const q = Array.isArray(o.material) ? o.material[0] : o.material;
        if (q && q.visible !== false && q.colorWrite !== false && q.blending !== THREE.AdditiveBlending && !(q.transparent && ((q.opacity ?? 1) < 0.05 || (!q.depthWrite && q !== glass)))) list.push(o); // 影子、光、貼紙不擋子彈
      }
      for (const c of o.children) walk(c);
    };
    walk(s.scene); if (!all) this.solids = list; return list;
  }
  // 這條線打到的第一個實心的東西。玻璃第一槍打裂，同一片第二槍就穿過去（through 記穿過了哪幾片）
  #wallAt(o, d, reach) {
    const through = []; let from = o, gone = 0, pane = -1;
    for (let i = 0; i < 6; i++) {
      const h = this.#solidHit(from, d, reach - gone); if (!h) return through.length ? { none: true, through, dist: reach } : null;
      h.dist += gone;
      const split = h.name === 'glass' && (this.fx.cracked(h.at) || this.panes.open(h.at)), same = pane >= 0 && h.dist - pane < 0.4; // 有厚度的玻璃：正面打裂了，背面是同一片
      if (h.name !== 'glass' || !(split || same)) return { ...h, through };
      if (split) pane = h.dist;
      through.push(h); gone = h.dist + 0.012; from = o.clone().addScaledVector(d, gone); if (gone >= reach) return null;
    }
    return null;
  }
  #solidHit(o, d, reach) {
    const w = this.m.world.segment(o.x, o.y, o.z, o.x + d.x * reach, o.y + d.y * reach, o.z + d.z * reach, true);
    const still = w ? { name: w.name, nx: w.nx, ny: w.ny, nz: w.nz, at: new THREE.Vector3(w.x, w.y, w.z), dist: w.t * reach } : null;
    const rc = this.ray2 ??= new THREE.Raycaster(); rc.set(o, d); rc.near = 0; rc.camera = this.s.camera; rc.far = still ? still.dist : reach;
    const near = (list) => { let best = null; for (const m of list) { const h = rc.intersectObject(m, false)[0]; if (h && h.distance < rc.far) { best = h; rc.far = h.distance; } } return best; };
    let x = near(this.#solidList());
    if (!this.m.world.inside(o.x + d.x * rc.far, o.z + d.z * rc.far)) x = near(this.m.world.out ?? []) ?? x; // 飛出碰撞範圍了：馬路對面有一部分被切掉的，照模型本身看
    x ??= still ? null : near(this.#solidList(true)); // 整個分行裡都沒打到：那就是外面的街景
    if (!x) return still;
    const n = x.face ? x.face.normal.clone().transformDirection(x.object.matrixWorld) : d.clone().negate(); if (n.dot(d) > 0) n.negate();
    return { name: this.m.world.nameOf(x.object.material), nx: n.x, ny: n.y, nz: n.z, at: x.point.clone(), dist: x.distance, obj: x.object };
  }

  // 從 o 往 d 打出去，回最近打到的：{ target, zone, at, dist } 或 { name, nx…, at, dist }（場景）或 null
  // look：看畫面上準星真的對到誰（結果的 seen），伸出去的手腳也算；霰彈散開的那幾發不用看這麼細。pass：打不下去的人當作不在
  #trace(o, d, reach, melee, look = false, pass = false) {
    const m = this.m;
    let wall = null, wd = reach;
    if (!melee) { wall = this.#wallAt(o, d, Math.max(reach, FLY)); if (wall) wd = Math.min(reach, wall.dist); } // 射程只管打不打得到人，彈孔照樣落在後面的東西上。近戰隔著櫃檯也捅得到，不看場景
    const through = wall?.through; if (wall?.none) wall = null;
    const edge = [], found = []; // 射線碰到的每個人（判定範圍比身體胖一點）
    for (const t of this.#targets()) {
      const p = t.person; if (!p.group.visible || (pass && this.after.protects(t))) continue;
      let best = null, bd = wd;
      const g = m.bodies.at(p, v3) ?? p.group.position, H = p.height ?? 1.65, r = (p.radius ?? 0.3) + 0.04;
      if (m.bodies.isDown(p)) { // 躺在地上的：一顆貼地的球
        const td = this.#sphere(o, d, v1.set(g.x, g.y + 0.2, g.z), 0.42);
        if (td !== null && td < bd) found.push({ target: t, zone: 'body', dist: td, obj: p.group });
        else if (look && this.#sphere(o, d, v1.set(g.x, g.y + 0.6, g.z), 1.2) !== null) edge.push({ target: t, base: g.y - 9, H, obj: p.group }); // 還在往下倒：身體在半空，照看得到的模型算，連開兩槍第二槍才不會穿過去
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
      if (!best && t.kind === 'boss' && g.y < -0.3) { // 襄理躲在桌子後面：桌面上露出來揮的那兩隻手也算他
        const hand = this.#sphere(o, d, v1.set(g.x, 1.05, g.z), 0.3); if (hand !== null && hand < bd) { bd = hand; best = { target: t, zone: 'body' }; }
      }
      if (best) found.push({ ...best, dist: bd, obj: p.group });
      else if (look && b < 0 && disc + a * (0.35 * (2 * r + 0.35)) >= 0) edge.push({ target: t, base: g.y, H, obj: p.group }); // 差一點點：手腳可能伸到準星上
    }
    for (const q of this.#things()) { const t = this.#sphere(o, d, q.at, q.r); if (t !== null && t < wd) found.push({ thing: q.thing, dist: t, obj: q.obj }); else if (look && this.#sphere(o, d, q.at, q.r + 0.45) !== null) edge.push({ thing: q.thing, obj: q.obj }); }
    found.sort((x, y) => x.dist - y.dist);
    const hit = found.length > 1 || look ? this.#seen(o, d, wd, found, edge) : found[0];
    if (!hit) return wall;
    const { obj, ...best } = hit;
    best.at = o.clone().addScaledVector(d, best.dist); if (through?.length) best.through = through.filter((q) => q.dist < best.dist);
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

  // 子彈打到場景：那個面的聲音、火花、碎屑、彈孔；紅龍柱、桌上和地上的東西照原本的規則被打倒
  #wall(h, d, loud) {
    if (h.ny > 0.8 && h.at.y < 0.005 && (h.name === 'soft' || h.name === 'hard')) h.name = 'tile'; // 地板的材質沒有登記在 world.js 的表裡，粗糙度 1 會被當成布：彈孔太小、聲音也不對
    const m = this.m, at = h.at;
    const fake = { K: { m: 0.5, snd: 'coin' }, r: 0.04, v: v2.copy(d).multiplyScalar(26).clone(), kind: '子彈' };
    const moved = h.obj && m.breakables.hitBy(fake, at.x - h.nx * 0.02, at.y - h.ny * 0.02, at.z - h.nz * 0.02, 14);
    if (loud) m.sound.bullet(h.name, at);
    this.fx.wall({ ...h, again: moved && !m.breakables.posts.some((q) => { for (let n = h.obj; n; n = n.parent) if (n === q.obj) return true; return false; }) }, loud); // 飛走的小東西身上不留彈孔
    this.after.property(h.name, at);
  }

  // ---------- 每幀 ----------
  update(dt, raw) {
    const s = this.s, p = s.player;
    this.after.update(dt);
    this.fx.update(raw); this.solids = null;
    for (const q of [...this.soon]) if ((q.t -= dt) <= 0) { this.soon.splice(this.soon.indexOf(q), 1); q.fn(); }
    if (this.dry > 0) this.dry -= raw;
    if (!this.now) this.since += raw; // now：剛剛才開火，這一格先停在後座力最大的地方
    if (this.chaseT > 0 && (this.chaseT -= raw) <= 0) this.chase = null;
    if (this.cd > 0) this.cd -= dt;
    if (this.jamT > 0) this.jamT -= dt;
    if (this.lockT > 0) {
      const was = Math.ceil(this.lockT); this.lockT -= dt;
      if (this.lockT <= 0) { this.after.returned(); this.#setDrawer(this.drawerOpen); this.#hud(); } else if (Math.ceil(this.lockT) !== was) this.#hud();
    }
    this.#cashTick(dt);
    if (this.hintT > 0) { this.hintT -= raw; const e = this.drawerFront.material.emissive; e.setHex(0x2fbf7a).multiplyScalar(this.hintT > 0 ? 0.5 + 0.5 * Math.sin(this.hintT * 16) : 0); }
    // 抽屜滑出來
    const want = this.drawerOpen ? 1 : 0;
    if (this.drawerK !== want) { this.drawerK = THREE.MathUtils.clamp(this.drawerK + Math.sign(want - this.drawerK) * raw * 6, 0, 1); this.drawer.position.z = DRAWER.z + this.drawerK * DRAWER.open; }
    const n = this.after.pending();
    if (n !== this.shownN) { this.shownN = n; this.#hud(); }
    this.#hand(raw);
    const up = this.aiming && this.cur && WEAPONS[this.cur].mode === 'gun' && !this.out && this.raise >= 0.9 && this.reloading <= 0 && p.enabled && !s.inScene; // 換彈時先放下來，換好自己舉回去
    this.sight = THREE.MathUtils.clamp(this.sight + (up ? raw : -raw) * 7, 0, 1); p.sight = this.sight; this.elCross?.classList.toggle('ads', !!up);
    this.#tick(dt, raw);
    this.#pose(raw); this.now = false; // 狀態都算完才擺樣子：開火、火光、後座力在同一格
  }

  // 手上這一把的每幀：換彈、連發、準星
  #tick(dt, raw) {
    const s = this.s, p = s.player;
    if (!this.cur || this.out || this.raise < 0) return;
    const W = WEAPONS[this.cur];
    if (this.reloading > 0 && this.rl) { this.rl.t += dt; this.reloading -= dt; this.#cue(); if (this.reloading <= 0) { this.rl = null; this.#hud(); } } else this.rl = null;
    // 打空了、拔出來的是空的、或上次換到一半：自己換彈
    if (W.mag && (this.ammo[this.cur] <= 0 || this.half === this.cur) && this.reloading <= 0 && this.jamT <= 0 && this.raise >= 1 && (this.autoT -= dt) <= 0) { this.#reload(W); this.#hud(); }
    if (this.m.catches.gunLock) this.trigger = false; // 按著連發的，接完要重新按
    if (this.trigger && p.enabled && this.cd <= 0) this.fire();
    this.swing = Math.max(0, this.swing - raw / (W.mode === 'lash' ? 0.22 : 0.3));
    // 準星：對到打得到的變黃，對到打不下去的人變灰
    if ((this.crossT = (this.crossT ?? 0) - raw) <= 0) {
      this.crossT = 0.1;
      const o = s.camera.getWorldPosition(v1.clone()), d = p.aim(new THREE.Vector3());
      this.red = null; this.#assist(o, d, W); const h = this.#aim(o, d, W), red = !!h?.target && !this.after.protects(h.target); // 跟開槍走同一條路：亮著就打得到，沒亮就不會自己拉過去
      if (red) this.red = h.target.person;
      this.elCross?.classList.toggle('hot', red || !!h?.thing && this.#things().some((q) => q.thing === h.thing && q.aim)); // 羊、1 元也亮；神像不亮
      const no = !!h?.target && this.after.protects(h.target); this.elCross?.classList.toggle('no', no);
      this.safe = no ? { person: h.target.person, t: this.safe?.person === h.target.person ? this.safe.t + 0.1 : 0 } : null; // 準星在同一位身上停多久
    }
  }

  // 換手：該收的收、該拔的拔、躺在地上的往下掉
  #hand(raw) {
    const s = this.s, h = s.hand, p = s.player, C = s.police.chase;
    if (this.wheelT > 0) this.wheelT -= raw;
    for (const q of this.fallen) {
      if ((q.t += raw) < 0) continue;
      q.o.visible = true;
      if (q.o.position.y > 0.03) { q.v.y -= 9.8 * raw; q.o.position.addScaledVector(q.v, raw); q.o.rotation.x += q.spin * raw; }
      if (q.o.position.y <= 0.03 && !q.down) { q.down = true; q.o.position.y = 0.03; q.o.rotation.set(0, q.o.rotation.y, Math.PI / 2); this.#snd('武器:掉地上', 'wp_hit_metal', 's_metal_1', { volume: 0.7 }, q.o.position); }
    }
    if (this.fallen.length && this.lockT <= 0) this.#sweep(); // 時間到，已經有人幫你放回抽屜
    if (((s.phase === 'audit' && !this.coinRunning) || s.phase === 'ended') && (this.cur || h.slung)) this.lose('audit');
    // 保釋回來、從會議室放出來：說一聲東西在誰那邊（阿嬤沒收的當場說過了）
    if (this.owe && !s.bail && !C?.act && !C?.jailed) { if (this.unlocked && this.after.keeper !== '阿嬤' && this.after.keeper !== '老師') s.hud.toast(`防身用品在${this.after.keeper}那邊，${Math.ceil(this.lockT)} 秒後放回抽屜`, '', 4200); this.owe = null; }
    // 插在腰間的：手空了、戲演完了、從躲的地方出來了，就自己拔回來。外面還有警察就不自己拔（拔了會被開槍）
    if (h.slung && h.mode === 'empty' && this.mayDraw()) {
      if (this.hid && C?.on) { this.prev = h.slung; h.slung = null; s.hud.toast(`${WEAPONS[this.prev].name}還插在腰間，${p.isTouch ? '按紅鍵上面那顆' : '按 H'}拔出來`); this.#hud(); }
      else h.to({ weapon: h.slung });
      this.hid = false;
    }
    const O = this.out;
    if (O) { if ((O.t += raw) >= OUT[O.how].sec) { this.out = null; this.#show(this.cur); }
    } else if (this.cur) {
      const up = this.raise; this.raise = Math.min(1, up + raw * (up < 0 ? 6 : 1 / WEAPONS[this.cur].draw));
      if (up < 0 && this.raise >= 0) this.#show(this.cur);
    }
  }
  // 把現在的狀態交給 weapon-rig.js 擺樣子
  #pose(raw) {
    const key = this.shown; if (!key) return;
    const W = WEAPONS[key], O = this.out, on = key === this.cur && !O;
    let near = 0;
    if (!W.melee) { const o = this.s.camera.position, d = this.s.player.forward(v1), need = W.pellets ? 0.95 : 0.65, h = this.m.world.segment(o.x, o.y, o.z, o.x + d.x * need, o.y + d.y * need, o.z + d.z * need); if (h) near = Math.min(1, (1 - h.t) * 1.6); }
    this.near = (this.near ?? 0) + (near - (this.near ?? 0)) * (1 - Math.exp(-raw * 14));
    this.rig.frame(raw, { W, sight: this.sight, raise: O ? 1 : this.raise, out: O && { how: O.how, k: Math.min(1, O.t / OUT[O.how].sec) }, since: this.since, swing: on ? this.swing : 0, shots: this.shots, reload: on && this.rl ? this.rl.t : null, plan: this.rl?.plan, empty: !!W.mag && this.ammo[key] <= 0, jam: this.jamT, dry: this.dry, near: this.near, pump: this.pumpT });
  }

  // ---------- 測試、截圖工具用 ----------
  debug(cmd, arg) {
    if (cmd === 'open') return this.use({ id: 'wp:drawer' });
    if (cmd === 'equip') { const h = this.s.hand; this.unlocked = true; this.lockT = 0; this.owe = null; h.slung = null; h.to(arg ? { weapon: arg } : null, { instant: true }); this.out = null; this.raise = 1; this.#show(this.cur); return this.cur; }
    if (cmd === 'ready') { this.out = null; this.#show(this.cur); this.cd = 0; this.jamT = 0; this.half = null; this.#calm(); this.raise = 1; if (WEAPONS[this.cur]?.mag) this.ammo[this.cur] = WEAPONS[this.cur].mag; return true; }
  }
}
