// 你能講的話：浮在他旁邊的回話泡泡，尾巴朝你這邊，像還沒講出口的話。
// 桌機在臉的旁邊（1／2／3、滑鼠點、滾輪選了再按左鍵）；手機在右下拇指按得到的地方，每顆至少 48px 高。
// 等你選，不催：WAIT 秒都沒選才算不講話，最後 5 秒每顆底下出現一條縮短的紅線。泡泡從頭到尾都是實心的，看起來就是可以按。
// 選了的那一顆會長大變成你真的講出口的話。
import { typed } from '../talk/timing.js';
import * as THREE from 'three';
const p = new THREE.Vector3();
const FRESH = 0.6; // 剛跳出來的 0.6 秒內按的數字鍵先記著，時間到再算（以前是直接不理，會以為選好了、白等十秒）。櫃檯上的 1 還是不收：你可能正要叫號
export const WAIT = 25, LAST = 5; // 幾秒沒選算不講話；最後幾秒看得出來快沒了

export class Choices {
  constructor(s, play) {
    this.s = s; this.play = play; this.open = false; this.list = []; this.cur = -1;
    document.getElementById('sceneSay')?.remove();
    this.el = document.createElement('div'); this.el.id = 'sceneSay';
    document.getElementById('hud').append(this.el);
    const ac = this.ac = new AbortController(), on = (type, fn) => addEventListener(type, fn, { capture: true, passive: false, signal: ac.signal });
    const live = () => this.open && s.player.enabled && document.getElementById('app').dataset.view === 'play';
    const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    on('keydown', (e) => { const i = '123'.indexOf(e.key); if (e.key.length !== 1 || i < 0) return; if (live() && i < this.list.length && !e.repeat) { if (!(this.age === undefined ? !s.sceneplay?.on : this.age < FRESH)) this.play.pick(i); else if (i || s.sceneplay?.on) this.early = i; } eat(e); }); // 演的時候 1～3 不叫號
    // 跳過這一句
    document.getElementById('sceneSkip')?.remove();
    const sk = this.sk = document.createElement('button'); sk.type = 'button'; sk.id = 'sceneSkip'; sk.innerHTML = '<kbd>空白鍵</kbd><span>跳過這句</span>'; document.getElementById('hud').append(sk);
    s.player.touch.button(sk, () => { if (s.player.enabled) play.skip?.(); });
    on('keydown', (e) => { if (e.code !== 'Space' || !play.skip || !s.player.enabled || !play.on || play.over || play.free) return; eat(e); if (!e.repeat) play.skip(); });
    on('wheel', (e) => { if (!live()) return; eat(e); const n = this.list.length; this.#mark(this.cur < 0 ? (e.deltaY > 0 ? 0 : n - 1) : (this.cur + Math.sign(e.deltaY) + n) % n); });
    on('mousedown', (e) => { if (live() && e.button === 0 && this.cur >= 0 && document.pointerLockElement) { eat(e); this.play.pick(this.cur); } });
  }

  show(list) {
    this.clear(); this.open = true; this.cur = -1; this.k = 1; this.full = this.age = this.early = undefined;
    this.list = list.map((c, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'say'; b.dataset.i = i;
      const key = document.createElement('kbd'); key.textContent = i + 1;
      const t = document.createElement('span'); t.textContent = c.label;
      b.append(key, t);
      this.s.player.touch.button(b, () => { if (this.open && this.s.player.enabled) this.play.pick(i); }); // 從選項上滑過去是轉視角，放開才算選
      this.el.append(b);
      return b;
    });
    this.el.className = 'open';
    this.place();
  }
  #mark(i) { this.cur = i; this.list.forEach((b, k) => b.classList.toggle('cur', k === i)); }

  // 還剩幾秒：最後 5 秒才看得出來
  left(sec) { if (!this.open) return; this.full ??= sec; this.age = this.full - sec; this.el.classList.toggle('fresh', this.age < FRESH); if (this.early !== undefined && this.age >= FRESH) { const i = this.early; this.early = undefined; return this.play.pick(i); } const last = sec < LAST; this.el.classList.toggle('last', last); if (last) this.el.style.setProperty('--left', Math.max(0, sec / LAST).toFixed(3)); }

  chosen(i) {
    this.open = false; this.el.classList.remove('last');
    this.list.forEach((b, k) => { b.disabled = true; b.classList.add(k === i ? 'mine' : 'gone'); });
    this.mine = this.list[i];
  }
  // 你講出口的話（talk/bubbles.js 轉過來的）：就在剛剛那顆泡泡裡一個字一個字出來
  speak(line, sec) {
    if (!this.mine) { this.clear(); this.el.append(this.mine = document.createElement('div')); } // 劇本安排你自己講的
    this.line = line; this.n = 0;
    this.mine.className = `say mine talk v-${line.vol}`; this.el.className = 'open talking';
    this.mine.replaceChildren(this.a = document.createElement('span'), this.b = document.createElement('i'));
    if (line.gloss) { const g = document.createElement('small'); g.className = 'gloss'; g.textContent = line.gloss; this.mine.append(g); }
    this.b.textContent = line.text;
    this.place();
  }
  started(line) { if (line === this.line) this.n = -1; } // 真的出聲了：從第一個字重新對

  clear() { this.open = false; this.mine = this.line = null; this.list = []; this.el.replaceChildren(); this.el.className = ''; }

  tick(dt) {
    this.sk.classList.toggle('on', !!this.play.skippable); // 打招呼、襄理唸你那種只有一兩句的沒有「跳過」（skippable 是 undefined，不轉成 false 的話每一格開開關關）
    if (this.line && !this.list.length && this.line.state !== 'wait' && this.s.director.cur !== this.line) { this.clear(); return; }
    if (this.line) { const T = this.line.text, n = this.s.director.cur === this.line ? typed(this.line) : this.line.state === 'wait' ? 0 : T.length; if (n !== this.n) { this.n = n; this.a.textContent = T.slice(0, n); this.b.textContent = T.slice(n); } }
    if (this.el.firstChild) this.place();
  }
  // 桌機：貼在臉的右邊（放不下就左邊）。手機的位置寫在 CSS
  // 對手戲以外（打招呼、留住人、襄理唸你）選完就輪到你辦事：講出口的那句移到下面，不蓋證件、螢幕上要核對的字。手機直式拿著單子時整個中間都是單子，移到最上面
  place() {
    const talk = !!this.line && !this.s.sceneplay?.on && !this.s.bail; this.el.classList.toggle('aside', talk && !!this.s.look); this.el.classList.toggle('low', talk && !this.s.isTouch);
    if (this.s.isTouch || innerWidth < 741) { this.el.style.transform = ''; return; }
    const cam = this.s.camera, r = this.play.rig;
    p.copy(r.face).project(cam);
    const x = (p.x * 0.5 + 0.5) * innerWidth, y = (0.5 - p.y * 0.5) * innerHeight, R = innerHeight * r.size * 0.5; // 半張臉寬（含耳朵、頭髮）
    const w = this.el.offsetWidth, hh = this.el.offsetHeight, gap = 18, right = x + R + gap + w < innerWidth - 16;
    if (talk) { this.el.style.transform = `translate3d(${Math.max(innerWidth / 2 - w / 2, innerWidth * 0.42).toFixed(0)}px,${(innerHeight - 112 - hh).toFixed(0)}px,0)`; return; }
    const X = Math.max(16, Math.min(innerWidth - w - 16, right ? x + R + gap : x - R - gap - w)), Y = Math.max(16, Math.min(innerHeight - hh - 90, y - R * 0.2));
    this.el.style.transform = `translate3d(${X.toFixed(0)}px,${Y.toFixed(0)}px,0)`;
  }
  dispose() { this.ac.abort(); this.clear(); this.el.remove(); this.sk.remove(); }
}
