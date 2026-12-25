// 選章那一步：兩顆章上面各寫一張小牌子，準星停在中間也知道左右各是哪一顆；靠近哪一顆就對到哪一顆。
// 不替玩家選：剛好在正中間就兩顆都不選，按 E 會告訴他往哪邊移。
// 手機拿著單子的時候章會被擋住：牌子移到單子下面，點哪一張就是放下單子、拿那一顆。
import * as THREE from 'three';

// transition:none：按鈕共用的樣式帶了 0.08 秒的滑動，牌子會慢半拍才跟上章，鏡頭剛轉完點核准章會點到還沒讓開的「退件章」
const CSS = `#pickStamp button{position:absolute;left:0;top:0;border:2px solid #111;border-radius:4px;font:900 14px/1 var(--font);padding:6px 9px;color:#fff;background:#14703f;box-shadow:0 2px 0 #111;pointer-events:none;display:none;white-space:nowrap;z-index:4;transition:none}
#pickStamp button.no{background:#c4161c}#pickStamp.on button{display:block}body.touch #pickStamp button{pointer-events:auto}
#pickStamp.bar button{font-size:18px;padding:15px 0;width:148px;text-align:center}#pickStamp button.near{outline:3px solid #ffd21f}
body.looking #cross,body.looking #aimRing{display:none!important}body.looking #hint{top:auto!important;bottom:62px}body.picking .deck-keys{visibility:hidden}
@media (max-width:740px){body.touch.looking #goal{display:none}body.touch.looking #feed{bottom:auto;top:90px}body.touch.looking #subtitle{font-size:15px;line-height:1.35;padding:9px 10px 6px}
body.touch.marking .deck-keys{visibility:hidden}body.touch.marking #toasts{position:fixed;left:8px;right:8px;bottom:124px;max-width:none;align-self:auto}}
@media (max-height:520px){body.touch.picking #feed{bottom:70px}}
#pickStamp.bar::after{content:'點別的地方放回去';position:absolute;left:0;right:0;bottom:92px;text-align:center;font:700 13px/1 var(--font);color:#fff;text-shadow:0 1px 3px #000}`;
const v = new THREE.Vector3();

export class Choose {
  constructor(s, onPick) {
    this.s = s; this.key = '';
    if (!document.getElementById('pickStampCss')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'pickStampCss', textContent: CSS }));
    document.getElementById('pickStamp')?.remove();
    this.box = Object.assign(document.createElement('div'), { id: 'pickStamp' }); document.getElementById('cross')?.parentElement.appendChild(this.box);
    this.tags = [['stamp', '核准章', 'ok'], ['reject_stamp', '退件章', 'no']].map(([id, text, cls]) => { const b = Object.assign(document.createElement('button'), { textContent: text, className: cls }); b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); onPick(id); }); this.box.appendChild(b); return { id, text, b }; });
  }
  get on() { const s = this.s, k = s.held?.kind; return s.step === 'stamp' && k !== 'stamp' && k !== 'reject_stamp' && s.phase === 'shift' && !s.away && !s.desk.busy && !s.look?.mark && !s.react.greet?.on && !s.police?.chasing && !s.bail; }
  obj(id) { const a = this.s.branch.anchors; return id === 'stamp' ? a.stamp : a.rejectStamp; }
  // 兩顆章在畫面上的位置（px，從正中間算）
  spots() { const s = this.s; return this.tags.map((t) => { this.obj(t.id).getWorldPosition(v); v.y += 0.06; v.project(s.camera); return { t, x: v.x * innerWidth / 2, y: -v.y * innerHeight / 2, back: v.z > 1 }; }); }

  // 準星離哪一顆比較近：差不多近就是還沒選
  near() {
    if (!this.on || this.s.look || this.s.isTouch) return null;
    const [a, b] = this.spots().map((q) => ({ ...q, d: q.back ? 1e9 : Math.hypot(q.x, q.y) })).sort((p, q) => p.d - q.d);
    return a.d < Math.min(190, innerHeight * 0.26) && a.d < b.d * 0.72 ? { id: a.t.id, obj: this.obj(a.t.id), label: a.t.text } : null;
  }
  // 停在中間按了 E：告訴他左右各是哪一顆
  ask() {
    if (!this.on || this.s.isTouch) return false;
    const [a, b] = this.spots(); if (a.back || b.back || Math.min(Math.hypot(a.x, a.y), Math.hypot(b.x, b.y)) > innerHeight * 0.35) return false;
    const [l, r] = a.x < b.x ? [a, b] : [b, a]; this.s.hud.toast(`左邊是【${l.t.text}】，右邊是【${r.t.text}】：準星移過去再按 E`, '', 3200); return true;
  }
  tick() {
    const s = this.s, on = this.on, bar = on && !!s.look && s.isTouch, cls = on ? bar ? 'on bar' : 'on' : ''; document.body.classList.toggle('looking', !!s.look); document.body.classList.toggle('marking', !!s.look?.mark); // 手機：拿著看的時候，話放上面、判對判錯放叫號鍵那個位置，中間留給他的臉、證件、單子
    if (cls !== this.key) { this.box.className = this.key = cls; document.body.classList.toggle('picking', bar); } // 手機：兩張牌子先借用叫號那排按鍵的位置
    if (!on) return;
    const at = bar ? null : this.spots();
    this.tags.forEach(({ b, id }, i) => {
      if (bar) { const y = innerHeight - (innerWidth > innerHeight ? 62 : 174); b.style.visibility = ''; b.style.transform = `translate(${innerWidth / 2 + (i ? 8 : -156)}px,${y}px)`; return; }
      const q = at[i], x = innerWidth / 2 + q.x, y = innerHeight / 2 + q.y, show = !q.back && x > 30 && x < innerWidth - 30 && y > 90 && y < innerHeight - 60 && !(s.look && !s.isTouch);
      b.style.visibility = show ? '' : 'hidden'; b.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-150%)`; b.classList.toggle('near', s.hover?.id === id);
    });
  }
  dispose() { this.box.remove(); document.body.classList.remove('looking', 'picking', 'marking'); }
}
