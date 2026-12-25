// 頭頂對話框。一句話只出現在一個地方：
//   說話的人在畫面裡 → 框在他頭上，跟著他走
//   在畫面外或背後 → 框貼在畫面邊緣，箭頭指過去，寫名字（廣播的位置算在叫號燈那裡）
//   手機直式的廣播 → 便利貼正下方一條橫的，最後才找位子：讓開泡泡、臉和所有點得到的東西，唸完就收
//   窗口那位客人在畫面外、沒有人的聲音（你、手機那頭）、或怎麼排都會擋到按鍵 → 走下方字幕
// 同時最多 3 個（手機 2 個）：正在講的 > 窗口客人 > 罵你的 > 近的 > 遠的。還在排隊等開口的人頭上是小小的「…」。
import * as THREE from 'three';
import { PREF } from './director.js';
import { typed } from './timing.js';

const REACH = 2.6; // 幾公尺內的東西點得到（shift.js 的 REACH 再寬一點）
const strip = (b) => b.call && innerWidth < 741;
const FAR = 9; // 超過幾公尺的路人只剩「…」
const PAD = 8, TAIL = 11, HOLD = 0.3;
const SPEAKER = new THREE.Vector3(0, 2.9, -0.3); // 廣播：3 號窗口上面的叫號燈
const BLOCKS = ['sceneSay', 'consoleDeck', 'goal', 'taskNo', 'task', 'toasts', 'stick', 'keys', 'hint'];
const NS = 'http://www.w3.org/2000/svg';
const v = new THREE.Vector3(), w = new THREE.Vector3();
// 一樣東西自己的外框（照它自己的方向）。鍵盤、號碼紙捲、桌上小物是好幾個零件組成的：算整組，算一次記起來
const boxes = new WeakMap(), m4 = new THREE.Matrix4(), b3 = new THREE.Box3();
function frameOf(o) {
  if (o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); return o.geometry.boundingBox; }
  let box = boxes.get(o); if (box) return box;
  box = new THREE.Box3(); o.updateWorldMatrix(true, true); const inv = o.matrixWorld.clone().invert();
  o.traverse((q) => { if (!q.geometry) return; if (!q.geometry.boundingBox) q.geometry.computeBoundingBox(); box.union(b3.copy(q.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, q.matrixWorld))); });
  if (box.isEmpty()) box.set(new THREE.Vector3(), new THREE.Vector3()); boxes.set(o, box); return box;
}
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class Bubbles {
  constructor(shift) {
    this.s = shift; this.list = []; this.blocks = []; this.blockT = 0;
    document.getElementById('bubbles')?.remove();
    this.root = document.createElement('div'); this.root.id = 'bubbles';
    document.getElementById('hud').prepend(this.root);
  }

  get mine() { return this.s.bail?.ui ?? this.s.sceneplay?.choices ?? this.s.react.greet?.ui ?? this.s.react.rage?.talk.ui; } // 你講的話寫在哪裡：回話泡泡
  clear() { for (const b of this.list) b.el.remove(); this.list = []; }
  get max() { return innerWidth < 741 || innerHeight < 521 ? 2 : 3; }

  show(who, text, sec, line) {
    if (line.own) { const ui = this.mine; if (ui && !ui.open) return ui.speak(line, sec); /* 選項還開著、等你選：不能把它蓋掉，這句照一般的話顯示 */ } // 對手戲裡你自己講的話
    const person = line.anchor ?? line.person ?? null, call = /廣播/.test(who);
    if (PREF.sub === 'bottom' || !(person?.getHeadPosition || call)) return this.#low(who, line.gloss ? `${text}（${line.gloss}）` : text, sec, line);
    this.list = this.list.filter((b) => { if (b.person !== person || b.call !== call) return true; b.el.remove(); return false; });
    this.#add({ person, call, who, text, line, vol: line.vol, len: sec, mood: line.vol === 'shout' ? 'furious' : line.vol === 'whisper' ? 'whisper' : line.vol && line.mood === 'furious' ? 'angry' : line.mood ?? 'neutral', left: Math.max(1.8, sec + 0.9), live: sec, cust: !!line.cust, a: line.tier === 'A', angry: line.hit || /furious|angry/.test(line.mood ?? '') });
  }

  // 下方字幕：出聲了才上，跟著聲音收
  #low(who, text, sec, line) {
    const d = this.s.director, go = () => { this.s.hud.subtitle(who, text, sec); this.s.hud.subLine = line; };
    this.low = d.cur === line && d.v.step != null ? { line, go, text } : null; // 正在講的那句由 tick 上字，中途被別的字幕蓋掉也會補回來
    if (!this.low) go();
  }

  // 對話框放不下、改走下方字幕的：對手戲一樣一個字一個字出來
  #sub(b) { return b.vol && b.n < b.text.length ? b.text.slice(0, b.n) : b.line?.gloss ? `${b.text}（${b.line.gloss}）` : b.text; }

  #add(b) {
    b.el = document.createElement('div'); b.el.className = `bb ${b.dots ? 'dots' : b.mood}${b.vol ? ` v-${b.vol}` : ''}${b.line?.phone ? ' phone' : ''}`;
    b.box = document.createElement('div'); b.box.className = 'bb-in'; b.el.append(b.box);
    b.name = document.createElement('b'); b.name.textContent = b.who ?? ''; b.name.hidden = true;
    const t = document.createElement('span'); t.textContent = b.dots ? '…' : b.text;
    if (b.vol) { b.now = document.createElement('em'); b.rest = document.createElement('em'); b.rest.className = 'rest'; b.rest.textContent = b.text; t.replaceChildren(b.now, b.rest); } // 對手戲：一個字一個字出來，框先留好大小
    b.box.append(b.name, t);
    if (b.line?.gloss && !b.dots) { const g = document.createElement('small'); g.className = 'gloss'; g.textContent = b.line.gloss; b.box.append(g); } // 台語的國語意思
    b.tail = document.createElement('i'); b.el.append(b.tail);
    b.el.style.visibility = 'hidden';
    this.root.append(b.el);
    this.#measure(b);
    b.mode = null; b.want = null; b.wantT = 0;
    this.list.push(b);
  }

  // 點得到的東西在畫面哪裡（照真的外框，不是大概一圈）：廣播那一條不准蓋
  #things() {
    const s = this.s, out = [], at = this.th ??= new THREE.Vector3();
    for (const o of [...s.branch.interact, ...s.dynamic]) {
      if (!o.visible || !o.parent) continue;
      const { min, max } = frameOf(o);
      let x0 = 1e4, y0 = 1e4, x1 = -1e4, y1 = -1e4, near = 1e4;
      for (let i = 0; i < 8; i++) {
        at.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(o.matrixWorld);
        const q = this.#project(at); if (!q.front) continue;
        near = Math.min(near, q.d); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
      }
      if (near < REACH) out.push({ x: x0 - 4, y: y0 - 4, w: x1 - x0 + 8, h: y1 - y0 + 8 });
    }
    return out;
  }

  #measure(b) {
    b.w = b.el.offsetWidth; b.h = b.el.offsetHeight;
    if (b.mood !== 'furious' || b.dots) return;
    // 大罵：鋸齒框，照框的大小畫一圈尖角
    b.svg?.remove();
    const svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'), W = b.w, H = b.h, pts = [];
    const side = (x0, y0, x1, y1) => { const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 17)), nx = Math.sign(y1 - y0), ny = -Math.sign(x1 - x0);
      for (let i = 0; i < n; i++) { const a = i / n, m = (i + 0.5) / n, k = 7 + (i % 3) * 3; pts.push([x0 + (x1 - x0) * a, y0 + (y1 - y0) * a], [x0 + (x1 - x0) * m + nx * k, y0 + (y1 - y0) * m + ny * k]); } };
    side(0, 0, W, 0); side(W, 0, W, H); side(W, H, 0, H); side(0, H, 0, 0);
    p.setAttribute('d', `M${pts.map((q) => q.map((n) => n.toFixed(1)).join(' ')).join('L')}Z`);
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.append(p); b.svg = svg; b.box.prepend(svg);
  }

  // 真的出聲了：從這一刻算起
  started(line) { const b = this.list.find((x) => x.line === line); if (b) { b.live = b.len = line.seconds; b.left = Math.max(1.8, line.seconds + 0.9); b.age = 0; } }

  // 被打斷：框很快收掉
  cut(line) { const b = this.list.find((x) => x.line === line); if (!b) return;
    if (b.mode === null) { b.el.remove(); this.list = this.list.filter((x) => x !== b); return; } // 還沒開口就被打斷：框還沒出來，不要現在才閃一下
    b.left = Math.min(b.left, b.vol ? 0.7 : 0.35); b.stop = true; if (b.vol && b.n < b.text.length) b.now.textContent += '—'; }

  #blocks() {
    this.blocks = BLOCKS.map((id) => document.getElementById(id)?.getBoundingClientRect()).filter((r) => r?.width).map((r) => ({ x: r.x - 4, y: r.y - 4, w: r.width + 8, h: r.height + 8 }));
    const led = document.querySelector('.led')?.getBoundingClientRect();
    if (led?.width) this.blocks.push({ x: led.x, y: led.y, w: led.width, h: led.height + 6 });
  }

  // 世界座標 → 螢幕。front：在鏡頭前面
  #project(p) {
    const cam = this.s.camera;
    v.copy(p).applyMatrix4(cam.matrixWorldInverse);
    const front = v.z < -0.1, side = v.x, up = v.y, d = v.length();
    w.copy(v).applyMatrix4(cam.projectionMatrix);
    return { front, side, up, d, x: (w.x * 0.5 + 0.5) * innerWidth, y: (0.5 - w.y * 0.5) * innerHeight };
  }

  tick(dt) {
    const s = this.s, d = s.director, step = d.v.step ?? dt, c = d.cur;
    if (this.low) { if (c !== this.low.line) this.low = null; else if (d.open(c) && (s.hud.subLine !== c || s.hud.subTimer <= 0)) this.low.go();
      if (this.low && c.vol && s.hud.subLine === c) { const n = typed(c), full = c.display ?? c.text; document.getElementById('subText').textContent = n < full.length ? full.slice(0, n) : this.low.text; } }
    if (c && s.hud.subLine === c && s.hud.subTimer > 0) s.hud.subTimer = c.left + 1.2;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.age = (b.age ?? 0) + step;
      if (c && b.line === c) { b.live = c.left; b.left = Math.max(c.left + (strip(b) ? 0.2 : 0.9), 1.8 - b.age); } else { b.left -= step; b.live -= step; }
      if (b.vol && b.line.state === 'said') { const n = b.line === c ? typed(c) : b.text.length; if (n !== b.n && !b.stop) { b.n = n; b.now.textContent = b.text.slice(0, n); b.rest.textContent = b.text.slice(n); if (b.sub && s.hud.subLine === b.line) document.getElementById('subText').textContent = this.#sub(b); } }
      if (b.left <= 0 || (b.person?.group && !b.person.group.parent) || (b.dots && b.line.state !== 'wait')) { b.el.remove(); this.list.splice(i, 1); }
    }
    if (PREF.sub === 'head') for (const o of d.q) if (o.person && o.wait > 0.3 && o.tier !== 'A' && !this.list.some((b) => b.person === o.person)) this.#add({ person: o.person, line: o, dots: true, left: 9, live: 0, who: '', mood: 'dots' });
    if (!this.list.length) return;
    s.camera.updateMatrixWorld(); // 鏡頭這一格剛轉過：不更新的話，框會照上一格的方向擺，轉頭時會蓋到桌上要點的東西
    if ((this.blockT -= dt) <= 0) { this.blockT = 0.25; this.#blocks(); }

    const taken = [...this.blocks], W = innerWidth, H = innerHeight;
    if (!s.isTouch) taken.push({ x: W / 2 - 34, y: H / 2 - 34, w: 68, h: 68 }); // 準星
    if (s.ring?.visible) { const r = this.#project(s.ring.position); if (r.front) taken.push({ x: r.x - 42, y: r.y - 42, w: 84, h: 84 }); } // 要點的東西
    if (s.look) taken.push(...s.look.rects); // 拿在手上看的單子、證件
    const soft = taken.slice(this.blocks.length); // 廣播那一條自己算臉，不用留這麼大一圈
    const face = s.sceneplay?.face ?? (s.svc?.arrived ? s.svc.customer.person : null), zoom = 0.7 / Math.tan(s.camera.fov / 114.6); // 窗口客人的臉也不蓋
    if (face) { const r = this.#project(face.getHeadPosition(this.face ??= new THREE.Vector3())), k = Math.min(90 * Math.max(1, zoom), 0.2 * H * Math.max(1, zoom) / Math.max(0.5, r.d)); if (r.front) taken.push({ x: r.x - k, y: r.y - k, w: k * 2, h: k * 2.3 }); }
    const near = [], ch = s.police?.chase; if (ch?.act) s.camera.updateMatrixWorld(); // 上銬的鏡頭轉得快：用這一格的，不用上一格的
    for (const u of ch?.act || ch?.on ? ch.units : []) if (u.p.group.visible && u.p.group.position.distanceTo(s.camera.position) < 4.5) { // 追到你面前、正在上銬的員警，臉很大：泡泡不蓋
      const r = this.#project(u.p.getHeadPosition(this.near ??= new THREE.Vector3())), k = H / 2 / Math.tan(s.camera.fov / 114.6) / Math.max(0.3, Math.sqrt(Math.max(0, r.d * r.d - r.side * r.side - r.up * r.up))); if (r.front) near.push({ x: r.x - 0.14 * k, y: r.y - 0.19 * k, w: 0.28 * k, h: 0.36 * k }); }
    taken.push(...near); this.faces = near;
    if (s.sceneplay?.keep && !s.sceneplay.low) { const r = this.#project(this.keep = (this.keep ?? new THREE.Vector3()).copy(s.sceneplay.keep)); if (r.front) { const k = { x: r.x - 60, y: r.y - 45, w: 120, h: 100 }; taken.push(k); soft.push(k); } }
    for (const b of this.list) {
      const p = b.person ? b.person.getHeadPosition(b.at ??= new THREE.Vector3()) : SPEAKER;
      b.back = false; if (face && b.person && b.person !== face) { const q = this.#project(b.person.getHeadPosition(this.q ??= new THREE.Vector3())), f = this.#project(face.getHeadPosition(this.face ??= new THREE.Vector3())), k = 0.17 * H / 2 / Math.tan(s.camera.fov / 114.6) / Math.max(0.5, f.d); b.back = q.front && f.front && q.d > f.d + 0.3 && Math.hypot(q.x - f.x, q.y - f.y) < k; } // 他的臉整個躲在窗口客人後面：尾巴會指到別人頭上，只寫名字
      if (b.person && b.person === s.sceneplay?.low) p.copy(b.person.group.position).setY(0.86); // 彎著腰看不到臉：貼在他背上方，不擋手上捧的
      b.p = this.#project(b.person ? p.setY(p.y + 0.2) : p);
      b.rank = (strip(b) ? 99 : 0) + (b.dots ? 50 : 0) - (b.live > 0 && !b.stop ? 20 : 0) - (b.cust ? 10 : 0) - (b.angry ? 5 : 0) + b.p.d;
    }
    this.list.sort((a, b) => a.rank - b.rank);
    let n = 0; const shown = []; // 這一格已經放好的框，後面的一律不准疊上去
    for (const b of this.list) {
      if (!b.dots && b.line.state === 'said' && !d.open(b.line)) continue; // 還沒出聲：等一下聲音
      let at = null, mode = 'hide';
      if (b.call && !!b.pa !== strip(b)) { b.pa = strip(b); b.el.classList.toggle('pa', b.pa); b.name.hidden = !b.pa || !b.who; b.mode = b.spot = null; b.fit = 0; b.el.style.maxWidth = ''; b.w = b.el.offsetWidth; b.h = b.el.offsetHeight;
        if (b.pa) { b.sizes = [W - 16, W * 0.62, W * 0.39].map((m) => { b.el.style.maxWidth = `${m}px`; return { m, w: b.el.offsetWidth, h: b.el.offsetHeight }; }); b.el.classList.add('one'); for (const m of [W - 16, W * 0.62]) { b.el.style.maxWidth = `${m}px`; b.sizes.push({ m, w: b.el.offsetWidth, h: b.el.offsetHeight }); } b.el.classList.remove('one'); b.el.style.maxWidth = `${W - 16}px`; } }
      if (b.pa) { at = this.#strip(b, [...soft, ...shown, ...this.blocks], face, W, H); mode = at ? 'edge' : 'hide'; if (!at && b.live > 0) for (const o of this.list) if (o !== b && o.live <= 0) o.left = 0; } else if (n < this.max) {
        const on = !(s.look && s.isTouch && H > W) && !b.line?.aside && b.p.front && b.p.x > -10 && b.p.x < W + 10 && b.p.y > 0 && b.p.y < H;
        const small = !b.dots && !b.a && b.person && b.p.d > FAR;
        if (small !== !!b.small) { b.small = small; b.el.classList.toggle('tiny', small); b.name.nextSibling.textContent = small ? '…' : b.text; if (small) b.svg?.remove(); b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; if (!small) this.#measure(b); }
        if (on) at = this.#above(b, taken, W, H) ?? (b.cust && !b.dots ? this.#hat(b, W, H) : null);
        else if (!b.dots && !small && (!b.cust || b.line.aside)) at = this.#edge(b, taken, W, H);
        mode = at ? (on ? 'head' : 'edge') : b.live > 0 && !b.dots && (b.a || b.cust || b.line === c) ? 'bottom' : 'hide';
      }
      // 換地方要穩定一下才換，低頭抬頭的時候不會閃來閃去
      if (mode === 'head' && b.mode === 'edge') b.mode = null;
      if (b.mode && mode !== b.mode) {
        if (b.want !== mode) { b.want = mode; b.wantT = 0; }
        if ((b.wantT += dt) < HOLD) { if (b.mode !== 'bottom') { b.el.style.visibility = at ? '' : 'hidden'; if (!at) continue; } else continue; } else b.mode = null;
      }
      if (b.mode === null) {
        b.mode = mode; b.want = null; b.x = null;
        if (mode === 'bottom') { s.hud.subtitle(b.who, this.#sub(b), b.live); s.hud.subLine = b.line; b.sub = true; } else if (b.sub) { if (s.hud.subLine === b.line) s.hud.subTimer = 0.01; b.sub = false; }
        b.name.hidden = !b.who || b.dots || !!b.small; // 名字、號碼一律寫：好幾個人擠在窗口的時候，光看尾巴分不出來是誰在講
        if (!b.name.hidden || b.wide) { b.wide = mode === 'edge'; b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; if (b.mood === 'furious') this.#measure(b); }
      }
      const rim = b.mood === 'furious' ? 11 : 5, box = (x, y) => ({ x: x - rim, y: y - rim, w: b.w + rim * 2, h: b.h + rim * 2 }), clash = (x, y) => shown.some((r) => hit(box(x, y), r)), slip = (x, y) => clash(x, y) || near.some((r) => hit({ x, y, w: b.w, h: b.h }, r));
      if (at && clash(at.x, at.y)) at = b.live > 0 && !b.stop ? this.#dodge(b, at, shown, taken, box, H) : null; // 兩個人同時講話才挪位子；講完的、被打斷的直接讓
      if (!at) { b.el.style.visibility = 'hidden'; if (shown.length && (b.live <= 0 || b.stop)) b.left = 0; continue; }
      n++;
      if (b.x != null && slip(b.x + (at.x - b.x) * Math.min(1, dt * 16), b.y + (at.y - b.y) * Math.min(1, dt * 16))) b.x = null; // 滑過去的路上會疊到：直接跳到新位子
      if (b.pa) b.x = null; // 廣播那一條換位子直接跳過去：用滑的，半路會蓋到桌上要點的東西
      const k = b.x == null ? 1 : Math.min(1, dt * 16);
      b.x = b.x == null ? at.x : b.x + (at.x - b.x) * k; b.y = k === 1 ? at.y : b.y + (at.y - b.y) * k;
      b.el.style.transform = `translate3d(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px,0)`;
      b.el.style.visibility = '';
      shown.push(box(b.x, b.y)); taken.push(box(at.x, at.y), { x: b.x - 5, y: b.y - 5, w: b.w + 10, h: b.h + TAIL + 8 }); soft.push(taken.at(-1));
      b.tail.style.visibility = b.back ? 'hidden' : ''; b.tail.style.transform = `translate(${at.tx.toFixed(1)}px,${at.ty.toFixed(1)}px) rotate(${at.r.toFixed(2)}rad)`;
    }
  }

  // 兩個人同時講話、原本的位子被占了：貼著別人的框上緣或下緣找最近的空位；先找不蓋臉的，再找不蓋按鍵的
  #dodge(b, at, shown, taken, box, H) {
    const ys = shown.flatMap((r) => [r.y - b.h - TAIL - 4, r.y + r.h + TAIL + 4]).filter((y) => y >= (at.x < 125 ? 86 : PAD) && y + b.h < H * 0.72).sort((p, q) => Math.abs(p - at.y) - Math.abs(q - at.y));
    for (const no of [[...taken, ...shown], [...this.blocks, ...this.faces, ...shown]]) for (const y of ys) {
      if (no.some((r) => hit(box(at.x, y), r))) continue;
      return at.ty > 0 && at.ty < b.h ? { ...at, y } : { ...at, y, ty: y > b.p.y ? 0 : b.h, r: y > b.p.y ? Math.PI : 0 };
    }
    return null;
  }

  // 頭上：正上方放不下就往旁邊讓，尾巴一直指著他
  #above(b, taken, W, H) {
    const { x, y } = b.p, base = y - b.h - TAIL;
    if (b.line?.phone) { // 電話裡的人：從手機底下冒出來，不蓋到拿手機那個人的臉
      const bx = Math.max(PAD, Math.min(W - b.w - PAD, x - b.w * 0.6)), by = Math.min(H * 0.62, y + 0.115 * H);
      return { x: bx, y: by, tx: Math.max(16, Math.min(b.w - 16, x - bx)), ty: 0, r: Math.PI };
    }
    for (const [dx, dy] of [[0, 0], [0.32, 0], [-0.32, 0], [0, -34], [0.55, 26], [-0.55, 26], [0.62, 74], [-0.62, 74], [0, -80]]) {
      const bx = Math.max(PAD, Math.min(W - b.w - PAD, x - b.w / 2 + dx * (b.w + 40))), by = Math.max(PAD, base + dy);
      if (by + b.h > H - PAD || Math.abs(bx + b.w / 2 - x) > b.w / 2 + 90) continue;
      const beside = by + b.h > y - 4, box = { x: bx, y: by, w: b.w, h: b.h + (beside ? 0 : TAIL) };
      if (beside && bx < x + 34 && bx + b.w > x - 34) continue; // 蓋到自己的臉
      if (taken.some((r) => hit(box, r))) continue;
      if (beside) { const right = bx > x; return { x: bx, y: by, tx: right ? 0 : b.w, ty: Math.max(14, Math.min(b.h - 14, y - by + 14)), r: right ? Math.PI / 2 : -Math.PI / 2 }; }
      return { x: bx, y: by, tx: Math.max(16, Math.min(b.w - 16, x - bx)), ty: b.h, r: 0 };
    }
    if (b.vol) { const bx = Math.max(PAD, Math.min(W - b.w - PAD, x - b.w / 2)); return { x: bx, y: Math.max(bx < 125 ? 86 : PAD, base), tx: Math.max(16, Math.min(b.w - 16, x - bx)), ty: b.h, r: 0 }; } // 對手戲：一定放在頭上
    return null;
  }

  // 窗口客人的頭頂和上面那張便利貼之間差一點點放不下：貼著便利貼下緣，寧可蓋到帽子，也不要退回下面的長條字幕
  #hat(b, W, H) {
    const { x, y } = b.p, base = y - b.h - TAIL, bx = Math.max(PAD, Math.min(W - b.w - PAD, x - b.w / 2));
    let by = Math.max(PAD, base);
    for (const r of [...this.blocks].sort((p, q) => p.y - q.y)) if (r.y < y && hit({ x: bx, y: by, w: b.w, h: b.h }, r)) by = r.y + r.h;
    return by > base + 70 ? null : { x: bx, y: by, tx: Math.max(16, Math.min(b.w - 16, x - bx)), ty: b.h, r: 0 };
  }

  // 手機直式的廣播：便利貼正下方一條橫的；放不下就窄一點、多幾行，排到他臉旁邊，再不行就剩一行。真的沒位子才不寫：聽得到，號碼也在叫號燈上
  #strip(b, no, face, W, H) {
    const note = document.getElementById('goal')?.getBoundingClientRect(); const things = this.#things(); let chin = null;
    if (face) { const r = this.#project(face.getHeadPosition(this.face)), k = H / 2 / Math.tan(this.s.camera.fov / 114.6) / Math.max(0.5, r.d); if (r.front) chin = { x: r.x - 0.13 * k, y: r.y - 0.1 * k, w: 0.26 * k, h: 0.28 * k }; } // 頭髮可以蓋到一點，臉不行
    const top = note?.height ? note.bottom + 6 : 86, near = top + 44, trim = (r, n) => ({ x: r.x + n, y: r.y + n, w: r.w - n * 2, h: r.h - n * 2 });
    // tight：臉和桌上的東西中間剛好塞得下的時候，外面多留的那幾 px 不算。他一呼吸就差 1 px，字條不能跟著一閃一閃
    const put = (i, x, y, tight) => { const { m, w, h } = b.sizes[i];
      if (y + h > H * 0.45 || no.some((r) => hit({ x, y, w, h }, r)) || things.some((r) => hit({ x, y, w, h }, tight ? trim(r, 4) : r)) || (chin && hit({ x, y, w, h }, tight ? trim(chin, 8) : chin))) return null;
      if (i !== b.fit) { b.fit = i; b.el.style.maxWidth = `${m}px`; b.el.classList.toggle('one', i > 2); } b.w = w; b.h = h; b.spot = [i, x, y]; return { x, y, tx: 0, ty: 0, r: 0 }; };
    const keep = b.spot && b.spot[2] >= top - 2 && put(...b.spot, true); if (keep) return keep; // 原來的位子還空著就不動
    for (const tight of [false, true]) for (const [from, to] of [[top, near], [near, H * 0.45]]) for (const i of [0, 1, 2]) for (let y = from; y < to; y += 6) for (const x of [(W - b.sizes[i].w) / 2, W - b.sizes[i].w - PAD, PAD]) { const at = put(i, x, y, tight); if (at) return at; } // 先挑便利貼正下方，再往下
    for (const i of [3, 4]) for (let y = top; y < H * 0.45; y += 4) for (const x of [(W - b.sizes[i].w) / 2, W - b.sizes[i].w - PAD, PAD]) { const at = put(i, x, y, true); if (at) return at; } // 最小的手機低頭看桌面，兩行塞不下：剩一行，後面用「…」，全文用聽的
    return null;
  }

  // 畫面外：貼左右或上緣，箭頭朝外指向他
  #edge(b, taken, W, H) {
    const { front, side, x, y } = b.p, top = front && y <= 0 && x > 0 && x < W, right = side >= 0;
    const ys = top ? [PAD + TAIL] : [0.4, 0.3, 0.5, 0.22, 0.6, 0.17].map((k) => H * k - b.h / 2);
    if (top) for (let k = 1; k < 7; k++) ys.push(PAD + TAIL + k * 34);
    if (b.vol) ys.push(H * 0.2 - b.h / 2, Math.max(90, H * 0.13)); // 對手戲：直式手機的臉很大，往臉的上面找位子
    for (const by of ys) {
      const bx = top ? Math.max(PAD, Math.min(W - b.w - PAD, x - b.w / 2)) : right ? W - b.w - PAD - TAIL : PAD + TAIL;
      if (by < PAD || taken.some((r) => hit({ x: bx, y: by, w: b.w, h: b.h }, r))) continue;
      return top ? { x: bx, y: by, tx: Math.max(16, Math.min(b.w - 16, x - bx)), ty: 0, r: Math.PI } : { x: bx, y: by, tx: right ? b.w : 0, ty: b.h / 2, r: right ? -Math.PI / 2 : Math.PI / 2 };
    }
    if (b.vol && !top) { const by = Math.max(90, H * 0.13); return { x: right ? W - b.w - PAD - TAIL : PAD + TAIL, y: by, tx: right ? b.w : 0, ty: b.h / 2, r: right ? -Math.PI / 2 : Math.PI / 2 }; } // 都擠不下也不要退回下面的字幕，那裡是他的胸口
    return null;
  }
}
