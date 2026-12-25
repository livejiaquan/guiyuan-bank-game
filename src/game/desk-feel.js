// 櫃檯上三個動作的手感：蓋章、點鈔、丟東西的準星。
// 規則（算不算對、扣多少）都在 shift.js；這裡只管「什麼時候算蓋下去、點完」，和手、聲音、震動怎麼配。
import * as THREE from 'three';
import { belowFace } from './aim.js';

const DOWN = 0.17, LIFT = 0.42, UP = 0.62;   // 蓋章：第幾秒落到紙上、開始抬起來、收回來
const RUN = 0.75, JAM = 0.42;                // 點鈔：跑幾秒停、抓到偽鈔的話跑到一半就卡住
const REV = 0.25, BLOW = 1.1;                // 按住點鈔機：第幾秒開始越轉越快、第幾秒爆開（shift 的 #tickHold）
const NOTES = 6;
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const v = new THREE.Vector3();

// 手機震一下。iPhone 的 Safari 沒有這個功能，會自動略過；設定關掉晃動的人也不震
export function buzz(ms, calm = false) { if (!calm) try { navigator.vibrate?.(ms); } catch { /* 有的瀏覽器沒碰過畫面不給震 */ } }

const CSS = `#aimRing{position:absolute;left:0;top:0;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;border:3px solid #ffd21f;box-shadow:0 0 0 2px #111,inset 0 0 0 1.5px #111;pointer-events:none;display:none;z-index:3}
#aimRing.on{display:block}#aimRing.free{width:10px;height:10px;margin:-5px 0 0 -5px;border-width:0;background:rgba(255,255,255,.9)}#aimRing.free.mad{background:#ffd21f}
body:not(.touch) #aimRing.free{display:none}`;

export class DeskFeel {
  constructor(shift) {
    this.s = shift; this.press = null; this.run = null; this.rev = 0;
    shift.player.reach = null; // 上一班蓋到一半收班：手不要卡在桌上
    if (!document.getElementById('deskFeel')) { const st = document.createElement('style'); st.id = 'deskFeel'; st.textContent = CSS; document.head.appendChild(st); }
    this.ring = document.getElementById('aimRing') ?? document.getElementById('cross')?.parentElement.appendChild(Object.assign(document.createElement('div'), { id: 'aimRing' }));
    this.ring?.classList.remove('on');
    const cm = this.cm = shift.branch.anchors.countingMachine;
    this.home = cm.userData.home ??= cm.position.clone(); cm.position.copy(this.home);
    // 鈔票：模型和數字板整頁共用一份，換班不重做
    this.notes = cm.userData.notes ??= this.#makeNotes(cm);
    for (const n of this.notes) n.visible = false;
    if (cm.userData.ledCanvas) this.#led('0'); // 上一班抓到的「偽鈔?」不要留到這一班
  }

  get calm() { return !!this.s.player.calm?.(); }
  // 手正忙：章還沒落下去、點鈔機還在跑。這時候再按一次不算
  get acting() { return !!this.run || !!this.press; } // 動作還在演：黃圈先收起來，不要擋住
  get busy() { return !!this.run || (!!this.press && !this.press.hit); }

  // ---------- 蓋章 ----------
  // at 蓋在哪裡；onHit 落到紙上那一格（印記、聲音）；onRule 手抬起來（算蓋好、進下一步）；onDone 手收回來（章放回去）
  // 規則不能在落下那一格就算：蓋章是最後一步的話，辦完會馬上清空右手，就沒有「停一下」
  stamp(kind, at, onHit, onRule, onDone) {
    this.press = { t: 0, kind, at: at.clone(), onHit, onRule, onDone, hit: false, ruled: false };
    this.s.player.gaze(1); // 蓋完先讓人看到印記，鏡頭再去下一步
  }

  // 章已經落下、還在抬手的時候又按了：不用等手收完，直接做下一件事
  hurry() { const p = this.press; if (p?.hit) this.#lift(p); }
  #lift(p) { this.#rule(p); this.press = null; this.s.player.reach = null; p.onDone(); }
  #rule(p) { if (!p.ruled) { p.ruled = true; p.onRule(); } }

  #tickStamp(dt) {
    const p = this.press, P = this.s.player; if (!p) return;
    if (this.s.held?.kind !== p.kind && (!p.ruled || this.s.hand.weapon)) { if (p.hit) this.#rule(p); this.press = null; P.reach = null; return; } // 章被丟出去、被收走了；槍已經拔回來了
    p.t += dt;
    const over = ease(p.t / 0.12), fall = ease((p.t - 0.12) / (DOWN - 0.12)), up = ease((p.t - LIFT) / (UP - LIFT));
    P.reach = { at: p.at, k: over * (1 - up), up: 0.1 * (1 - fall) + 0.08 * up };
    if (!p.hit && p.t >= DOWN) {
      p.hit = true; P.yank({ pitch: -0.014, y: -0.01, hold: 0.04 }); buzz(24, this.calm);
      p.onHit();
    }
    if (p.t >= LIFT) this.#rule(p);
    if (this.press === p && p.t >= UP) this.#lift(p);
  }

  // ---------- 點鈔 ----------
  // pcs 幾張；jam 這一疊有偽鈔，跑到一半卡住；onDone 停下來那一格
  count(pcs, jam, onDone) {
    const cm = this.cm, at = cm.getWorldPosition(new THREE.Vector3());
    this.run = { t: 0, end: jam ? JAM : RUN, pcs, jam, onDone, shown: -1, snd: this.s.audio.play('counting_machine', { at, rate: 1.15 }) };
    this.s.player.playHands('count', this.run.end + 0.1); this.s.player.gaze(this.run.end + 0.45);
  }

  #tickCount(dt) {
    const r = this.run, h = this.s.holding;
    this.rev = h && !h.done && !r ? Math.max(0, (performance.now() / 1000 - h.t0 - REV) / (BLOW - REV)) : 0; // 按住不放：越轉越快、越抖越兇，再不放就噴錢
    const k = r ? 0.35 : this.rev, cm = this.cm;
    if (k > 0 && !this.calm) cm.position.set(this.home.x + (Math.random() - 0.5) * 0.008 * k, this.home.y, this.home.z + (Math.random() - 0.5) * 0.008 * k);
    else if (cm.position.x !== this.home.x || cm.position.z !== this.home.z) cm.position.copy(this.home);
    if (!r && !this.rev) { if (this.notes[0].visible) for (const n of this.notes) n.visible = false; return; }
    this.spin = (this.spin ?? 0) + dt * (r ? 5 : 3 + this.rev * 9);
    this.notes.forEach((n, i) => { // 從上面的斗進去、從前面掉出來
      const u = (this.spin + i / NOTES) % 1; n.visible = true;
      if (u < 0.35) { const q = u / 0.35; n.position.set(0, 0.25 - q * 0.06, -0.07 + q * 0.05); n.rotation.x = 0.5; }
      else { const q = (u - 0.35) / 0.65; n.position.set(0, 0.13 - q * q * 0.11, 0.13 + q * 0.13); n.rotation.x = 0.4 + q * 1.1; }
    });
    if (!r) return;
    r.t += dt;
    const p = Math.min(1, r.t / RUN), num = Math.round(r.pcs * (r.jam ? p : ease(p)));
    if (num !== r.shown) { r.shown = num; this.#led(String(num)); }
    if (r.t < r.end) return;
    this.run = null; r.snd?.stop?.(0.05); buzz(r.jam ? [30, 40, 30] : 16, this.calm);
    if (r.jam) this.#led('偽鈔?', '#ff6a5a'); else this.s.audio.play('count_done_beep', { at: cm.getWorldPosition(v) });
    r.onDone();
  }

  #makeNotes(cm) {
    const geo = new THREE.BoxGeometry(0.17, 0.003, 0.08), mat = new THREE.MeshStandardMaterial({ color: 0x9db7e0, roughness: 0.8 });
    return Array.from({ length: NOTES }, () => { const n = new THREE.Mesh(geo, mat); n.raycast = () => {}; n.userData.noCollide = true; n.visible = false; cm.add(n); return n; });
  }

  #led(text, fg = '#52ffb8') {
    const led = this.cm.userData.led; if (!led) return;
    let c = this.cm.userData.ledCanvas; this.cm.userData.ledText = text;
    if (!c) {
      c = this.cm.userData.ledCanvas = Object.assign(document.createElement('canvas'), { width: 160, height: 56 });
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      led.material = led.material.clone(); if (led.material.map) led.material.map = tex; if (led.material.emissiveMap) led.material.emissiveMap = tex; led.material.needsUpdate = true; this.cm.userData.ledTex = tex;
    }
    const g = c.getContext('2d'); g.fillStyle = '#081d18'; g.fillRect(0, 0, 160, 56); g.fillStyle = fg; g.font = 'bold 36px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 80, 30);
    this.cm.userData.ledTex.needsUpdate = true;
  }

  // ---------- 丟東西的準星 ----------
  // 手上有東西時，在「現在丟出去會打到的那個人」胸口畫小圈（臉要看得到）；沒對到人只留一個小點（電腦本來就有準星）。
  // 他正在發作：不畫圈，手機在胸口留一個黃點
  #tickRing() {
    const s = this.s, el = this.ring; if (!el) return;
    const on = s.phase !== 'ended' && s.hand.mode === 'item' && !this.press && !s.inScene && s.player.enabled;
    const t = on ? s.throwTarget() : null, mad = !!t && s.crowd.list.some((c) => c.person === t.person && c.rage), cls = on ? mad ? 'on free mad' : t ? 'on' : 'on free' : '';
    if (el.className !== cls) el.className = cls;
    this.at = t?.person ?? null; // 圈在誰身上
    if (!on) return;
    let x = innerWidth / 2, y = innerHeight / 2, k = 1;
    if (t) { // 底下有「E 說話」就再往下讓一格
      const b = belowFace(s.camera, t.person); x = b.x; y = b.chest; if (!mad) k = Math.min(1.3, Math.max(0.6, 2.6 / t.at.distanceTo(s.camera.position)));
      if (s.hintY && s.hover?.obj === t.person) y = Math.max(y, s.hintY + 30 + 16 * k);
    }
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${k.toFixed(2)})`;
  }

  tick(dt) { this.#tickStamp(dt); this.#tickCount(dt); this.#tickRing(); }
}
