// 手指：左下搖桿走路；其他任何地方（客人、桌上的東西、泡泡、按鍵）按住滑都是轉視角，放開手指前沒滑才算點。
// 參考：Android 的「按住可以抖 8dp」、決勝時刻 Mobile 的固定速度轉頭（滑多遠就轉多遠，不看快慢）和「按著開火鍵滑也能瞄準」、
// Minecraft 基岩版的「點一下互動、按住滑轉頭」。
const TURN = 0.0036;   // 每滑 1px 轉幾弧度：滑 170px 約 35 度，滑過整個手機寬度約 80 度。畫面拉近時等比例變慢
const UP = 0.42, DOWN = -1.1; // 抬頭 24 度為止：看得到牆上的叫號螢幕，不會整個畫面都是天花板
const SLIP = 10, SLIP_BTN = 14; // 手指抖多少以內還算點（按鍵大一點）
const HOLD = 90, HOLD_ARMED = 260; // 要按著不放的東西（數鈔票、拖人）：壓住不動幾毫秒就開始

export class Touch {
  constructor(p, dom) {
    this.p = p; this.dom = dom;
    this.fingers = new Map(); // pointerId → { x, y 按下的位置, lx, ly, slid, ui, press }
    this.last = null; // 剛放開的那根手指：按鍵用來判斷剛剛是不是滑走了
    const on = (type, fn) => addEventListener(type, fn, { capture: true });
    on('pointerdown', (e) => this.#down(e)); on('pointermove', (e) => this.#move(e));
    on('pointerup', (e) => this.#up(e)); on('pointercancel', (e) => this.#up(e, true));
    addEventListener('blur', () => { for (const f of this.fingers.values()) if (f.press) p.onAction?.('useRelease'); this.fingers.clear(); });
    this.#stick();
    this.button('kCall', 'quick:call'); this.button('kMic', 'quick:mic'); this.button('kPause', 'quick:pause'); this.button('kDrawer', 'quick:drawer'); this.button('kShove', 'quick:shove'); this.button('tAlarm', 'quick:alarm');
    // 「丟」按下去就出手（要快），按著滑還是可以瞄
    document.getElementById('tThrow')?.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); p.onAction?.('throw'); });
  }

  // 手指剛按著、還沒滑：鏡頭先不要自己轉、人也不要自己挪，不然放開的時候東西已經不在手指底下。壓著不放超過 0.7 秒就不等了（數鈔票的除外）
  still(dt) { let on = false; for (const f of this.fingers.values()) if (!f.ui && !f.slid && ((f.age = (f.age ?? 0) + dt) < 0.7 || f.press)) on = true; return on; }

  get sliding() { for (const f of this.fingers.values()) if (f.slid) return true; return false; }
  // 這根手指按下之後有沒有滑走（按鍵、選項放開的時候問）
  slid(id) { return !!(this.fingers.get(id) ?? (this.last?.id === id ? this.last : null))?.slid; }

  // 放開才算按到；手指從按鍵上滑走就是在轉頭
  button(el, act) {
    if (typeof el === 'string') el = document.getElementById(el);
    if (!el) return;
    let id = null;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); id = e.pointerId; });
    el.addEventListener('pointercancel', () => { id = null; });
    el.addEventListener('pointerup', (e) => { if (e.pointerId !== id) return; id = null; if (!this.slid(e.pointerId)) typeof act === 'string' ? this.p.onAction?.(act) : act(); });
  }

  #down(e) {
    const p = this.p, ui = e.target !== this.dom;
    if (!p.isTouch || !p.enabled || (ui && (!e.target.closest?.('#hud, #touch') || e.target.closest('#stick')))) return;
    const f = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, at: performance.now(), ui, slid: false };
    this.fingers.set(f.id, f); this.last = null;
    if (ui) return;
    const r = this.dom.getBoundingClientRect();
    f.nx = ((f.x - r.left) / r.width) * 2 - 1; f.ny = 1 - ((f.y - r.top) / r.height) * 2;
    if (p.holdable?.(f.nx, f.ny)) setTimeout(() => { if (this.fingers.get(f.id) === f && !f.slid && p.enabled) f.press = !!p.onTap?.(f.nx, f.ny, f.x, f.y); }, p.offhand ? HOLD_ARMED : HOLD);
  }

  #move(e) {
    const f = this.fingers.get(e.pointerId), p = this.p; if (!f) return;
    if (!f.slid) {
      const d = Math.hypot(e.clientX - f.x, e.clientY - f.y), slip = f.ui ? SLIP_BTN : p.offhand ? 6 : SLIP;
      if (d < slip) return; // 還分不出是點還是滑：先不要轉
      f.slid = true; f.lx += (e.clientX - f.x) * slip / d; f.ly += (e.clientY - f.y) * slip / d; // 從這裡才開始算，不會突然跳一下
    }
    if (p.enabled) this.turn(e.clientX - f.lx, e.clientY - f.ly);
    f.lx = e.clientX; f.ly = e.clientY;
  }

  turn(dx, dy) {
    const p = this.p, k = TURN * Math.min(1.15, p.camera.fov / (innerWidth < innerHeight ? 78 : 70)), was = p.pitch;
    p.mine(); p.look(dx * k, dy * k * 0.85);
    p.pitch = Math.max(Math.min(DOWN, was), Math.min(Math.max(UP, was), p.pitch)); // 本來就被帶到更高的地方：不要一碰就跳下來
  }

  #up(e, cancel = false) {
    const f = this.fingers.get(e.pointerId), p = this.p; if (!f) return;
    this.fingers.delete(f.id); this.last = f;
    if (f.press) return void p.onAction?.('useRelease');
    if (cancel || f.ui || f.slid || !p.enabled || (p.offhand && performance.now() - f.at > 400)) return;
    if (p.onTap?.(f.nx, f.ny, f.x, f.y)) p.onAction?.('useRelease');
  }

  #stick() {
    const p = this.p, stick = document.getElementById('stick'), knob = stick.querySelector('i');
    let id = null;
    const set = (e) => {
      const r = stick.getBoundingClientRect();
      let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      p.stick.x = dx; p.stick.y = dy;
      knob.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
    };
    stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); set(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    const end = (e) => { if (e.pointerId === id) { id = null; p.stick.x = p.stick.y = 0; knob.style.transform = ''; } };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  }
}
