// 測試共用：網頁載入前把時間、計時器、亂數、聲音換成跟著遊戲時間走的版本，同一個種子每次走一樣的路。
// 給 page.addInitScript(BEFORE, 種子) 用。chaos-test、hand-test、bullet-test、state-test 都用這一份。
export const BEFORE = (seed) => {
  // 亂數：每一格重新設種子，這樣就算某一格多抽了幾次，後面也不會整個走樣
  let a = seed | 0;
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.__reseed = (k) => { a = Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b); Math.random(); };
  window.requestAnimationFrame = () => 0; // 畫面不自己跑，由測試一格一格推
  // 計時器：開始測試（on）之後跟著遊戲時間走
  const real = { set: window.setTimeout.bind(window), clear: window.clearTimeout.bind(window), si: window.setInterval.bind(window), ci: window.clearInterval.bind(window) };
  const T = window.__time = { on: false, now: 0, list: new Map(), id: 1e6, real,
    run(dt) { this.now += dt * 1000; for (const [id, q] of [...this.list].sort((x, y) => x[1].at - y[1].at)) { if (q.at > this.now || !this.list.has(id)) continue; if (q.every) q.at = this.now + q.every; else this.list.delete(id); q.fn(...q.args); } } };
  // 時鐘：載入時固定，開始測試之後跟著遊戲時間走（按住點鈔機、人物動作的亂數都看它）
  const now = performance.now.bind(performance), day = 1766563200000 + seed * 1000;
  T.wall = now; performance.now = () => (T.on ? 1e5 + T.now : now()); Date.now = () => day + (T.on ? T.now : 0); window.__actSeed = seed;
  window.setTimeout = (fn, ms = 0, ...args) => { if (!T.on || typeof fn !== 'function') return real.set(fn, ms, ...args); T.list.set(++T.id, { fn, args, at: T.now + ms }); return T.id; };
  window.setInterval = (fn, ms = 0, ...args) => { if (!T.on) return real.si(fn, ms, ...args); T.list.set(++T.id, { fn, args, at: T.now + ms, every: Math.max(1, ms) }); return T.id; };
  window.clearTimeout = window.clearInterval = (id) => { if (!T.list.delete(id)) { real.clear(id); real.ci(id); } };
  // 監聽器：連玩幾班不該越掛越多
  window.__listeners = 0;
  for (const o of [window, document]) { const add = o.addEventListener.bind(o), rm = o.removeEventListener.bind(o); o.addEventListener = (t, f, q) => { window.__listeners++; q?.signal?.addEventListener('abort', () => window.__listeners--); add(t, f, q); }; o.removeEventListener = (t, f, q) => { window.__listeners--; rm(t, f, q); }; }
  // 聲音：只記帳不出聲
  const A = window.__audio = { live: new Set(), gains: [], clock: () => T.now / 1000 };
  class Param { constructor(v = 0) { this._v = v; } get value() { return this._v; } set value(v) { this._v = v; } setValueAtTime(v) { this._v = v; return this; } linearRampToValueAtTime(v) { this._v = v; return this; } exponentialRampToValueAtTime(v) { this._v = v; return this; } setTargetAtTime(v) { this._v = v; return this; } cancelScheduledValues() { return this; } cancelAndHoldAtTime() { return this; } setValueCurveAtTime(c) { this._v = c[c.length - 1]; return this; } }
  class Node_ {
    constructor() { for (const k of ['gain', 'frequency', 'Q', 'detune', 'playbackRate', 'positionX', 'positionY', 'positionZ', 'threshold', 'knee', 'ratio', 'attack', 'release', 'pan', 'delayTime', 'offset']) this[k] = new Param(/gain|playbackRate/.test(k) ? 1 : 0); this.fftSize = 2048; }
    connect(n) { return n; } disconnect() {} setPosition() {} setOrientation() {} getFloatTimeDomainData(d) { d.fill(0); } getByteTimeDomainData(d) { d.fill(128); } getByteFrequencyData(d) { d.fill(0); }
    start(at = 0, off = 0) { this.end = this.loop ? Infinity : A.clock() + Math.max(0.05, (this.buffer?.duration ?? 0.3) - (off || 0)); A.live.add(this); }
    stop(at) { if (this.end === undefined) return; this.end = Math.min(this.end, at ?? A.clock()); }
  }
  class Ctx {
    constructor() { this.state = 'running'; this.sampleRate = 44100; this.destination = new Node_(); this.listener = new Node_(); for (const k of ['forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ']) this.listener[k] = new Param(); }
    get currentTime() { return A.clock(); } resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } close() { return Promise.resolve(); }
    createGain() { const n = new Node_(); if (A.gains.length < 9) A.gains.push(n); return n; } // 前 9 個是主要音軌（sfx.js 的 #connectBuses）
    createBuffer(c, n, r) { return new AudioBuffer({ numberOfChannels: c, length: Math.max(1, n), sampleRate: r }); }
    decodeAudioData(b) { return Promise.resolve(new AudioBuffer({ length: Math.max(1, Math.round(8000 * (b.seconds ?? 1))), sampleRate: 8000 })); }
  }
  for (const k of ['BufferSource', 'Analyser', 'Panner', 'StereoPanner', 'BiquadFilter', 'DynamicsCompressor', 'Oscillator', 'Delay', 'Convolver', 'ConstantSource', 'WaveShaper']) Ctx.prototype[`create${k}`] = () => new Node_();
  window.AudioContext = window.webkitAudioContext = Ctx;
  A.tick = () => { const t = A.clock(); for (const n of A.live) if (n.end <= t) { A.live.delete(n); n.onended?.(); } };
  // 音檔不真的抓；其他資料抓過一次就記著，之後馬上拿得到（不然快轉時抓一個檔要好幾遊戲秒）
  const real_ = window.fetch.bind(window), memo = new Map();
  window.fetch = async (u, o) => {
    const s = String(u?.url ?? u); if (/\.(mp3|ogg|wav|m4a)(\?|$)/.test(s)) return { ok: true, status: 200, arrayBuffer: async () => ({ seconds: 1.5 }) };
    if (!/\.json(\?|$)/.test(s)) return real_(u, o);
    if (!memo.has(s)) { const r = await real_(u, o); memo.set(s, { ok: r.ok, status: r.status, type: r.headers.get('content-type') ?? '', text: await r.text() }); }
    const m = memo.get(s); return { ok: m.ok, status: m.status, headers: { get: () => m.type }, text: async () => m.text, json: async () => JSON.parse(m.text) };
  };
  try { Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true }); } catch { /* 沒有就算了 */ }
};
