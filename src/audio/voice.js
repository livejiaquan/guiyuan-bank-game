// 預生成台詞播放：mp3 → AudioBuffer，經 voiceBus 輸出；用 AnalyserNode 算音量給嘴型。
// 檔案缺了就退回瀏覽器 TTS（嘴型用假的開合）。
import LINES from '../data/lines.json';
import { grab } from '../load.js';
import { marks, speech } from '../talk/timing.js';
import { voiceIdByName, textKey, VOICE_ALT, speakable } from './voice-id.js';

const BASE = import.meta.env.BASE_URL + 'voices/';

// 沒有音檔時抓這句要幾秒：括號裡的（小聲）（叮咚）不唸，只有括號的（肚子叫）照看字的時間；結尾被叮咚蓋掉的多留一聲鈴
export { speakable };
export const aloud = (t) => t.replace(/（[^）]*）/g, '').trim();
export const guessSeconds = (t) => Math.max(1.2, (aloud(t) || t).length * 0.2) + (/（叮咚）$/.test(t) ? 0.8 : 0);

const DECODED = 24e6, RAW = 6e6; // 手機記憶體：解開的聲音最多留 24 MB（約 2 分鐘），沒解開的 mp3 最多 6 MB
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

export class VoicePlayer {
  constructor(audio) {
    this.audio = audio; // GameAudio
    this.manifest = {};
    this.cache = new Map(); // 解開的，最近用過的在後面
    this.raw = new Map(); // 抓好還沒解開的
    this.size = new Map(); // 上面兩個各佔多少：key → [解開的, mp3]
    this.shelf = []; // 等著在背景慢慢抓的
    this.step = null; // 這一格過了幾秒（真的時間，main.js 每格填）；null＝測試在快轉，不看聲音
    this.current = null; // { src, analyser, person, end, fake }
    this.director = null; // 誰能開口（game/director.js），開始上班才有
    this.bells = []; // 還沒響的消音叮咚
    this.subtitle = null; // (名字, 文字, 秒數, 那一筆) => void
  }

  async load() {
    try {
      const r = await grab(() => fetch(BASE + 'manifest.json'), { tries: 5 });
      if (r.ok) this.manifest = await r.json();
    } catch { /* 離線也能玩 */ }
  }

  // group: lines.json 的群組名；speaker: 'm'|'f'（mf 群組才需要）
  pickKey(group, speaker, index) {
    const spec = LINES.lines[group];
    if (!spec) return null;
    const i = index ?? Math.floor(Math.random() * spec.items.length);
    let key = `${group}_${i}` + (spec.who === 'mf' ? `_${speaker || 'm'}` : '');
    // 阿嬤講的另外錄（tools/extract_lines.mjs 的 GRANDMA_GROUPS）；真的沒有才借一般人的
    if (!this.manifest[key] && spec.who === 'mf') { key = textKey(speaker, spec.items[i]); if (!this.manifest[key]) key = `${group}_${i}_${VOICE_ALT[speaker] ?? 'm'}`; }
    return { key, text: spec.items[i] };
  }

  textOf(group, i) { return LINES.lines[group]?.items[i]; }

  // 直接給文字的台詞：照「誰講的」找預錄檔（t_<hash>），沒有就回傳 null。
  // 誰講的：指定的 speaker → 那個人自己的聲音（person.voiceId）→ 從名字判斷 → 一般男聲。
  keyForText(text, { speaker, person, name } = {}) {
    let id = (LINES.voices[speaker] && speaker) || person?.voiceId || voiceIdByName(name) || 'm';
    for (; id; id = VOICE_ALT[id]) {
      const k = textKey(id, text);
      if (this.manifest[k]) return k;
    }
    return null;
  }

  buffer(key) {
    let p = this.cache.get(key);
    if (p) this.cache.delete(key);
    else {
      p = this.#fetch(key).then((b) => this.audio.ctx.decodeAudioData(b.slice(0))).then((buf) => { if (this.cache.get(key) === p) { this.#weigh(key, 0, buf.length * buf.numberOfChannels * 4); this.#trim(this.cache, 0, DECODED); } return buf; });
      p.catch(() => { if (this.cache.get(key) === p) this.cache.delete(key); });
    }
    this.cache.set(key, p);
    return p;
  }

  #fetch(key) {
    let p = this.raw.get(key);
    if (p) this.raw.delete(key);
    else {
      const get = () => fetch(BASE + key + '.mp3').then((r) => { if (!r.ok) throw Object.assign(new Error(key), { gone: r.status === 404 }); return r.arrayBuffer(); });
      p = get().catch((e) => { if (e.gone || !navigator.onLine) throw e; return nap(400).then(get); }).then((b) => { this.#weigh(key, 1, b.byteLength); this.#trim(this.raw, 1, RAW); return b; }); // 斷一下再試一次
      p.catch(() => this.raw.delete(key));
    }
    this.raw.set(key, p);
    return p;
  }

  #weigh(key, i, n) { const s = this.size.get(key) ?? [0, 0]; s[i] = n; this.size.set(key, s); }
  // 太多了：從最久沒用的開始丟（還在抓的不算）
  #trim(map, i, max) {
    let n = 0; for (const k of map.keys()) n += this.size.get(k)?.[i] ?? 0;
    for (const k of map.keys()) { if (n <= max) break; const x = this.size.get(k)?.[i]; if (!x) continue; map.delete(k); n -= x; this.size.get(k)[i] = 0; }
  }

  // 可能會用到的：在背景一個一個抓下來放著，不解開。省流量模式不抓；急著要用的先抓
  stock(keys) {
    if (navigator.connection?.saveData) return;
    for (const k of keys) if (k && this.manifest[k] && !this.raw.has(k) && !this.shelf.includes(k)) this.shelf.push(k);
    this.stocking ??= (async () => { while (this.shelf.length) { const k = this.shelf.shift(); await this.#fetch(k).catch(() => {}); await nap(document.hidden ? 2000 : 120); } this.stocking = null; })();
  }
  // 一句或一整組台詞可能用到的音檔
  keysOf(group, speaker) { const L = LINES.lines[group]; return L ? L.items.map((_, i) => `${group}_${i}` + (L.who === 'mf' ? `_${speaker || 'm'}` : '')) : []; }

  prefetch(keys) {
    if (!this.audio.ctx) return;
    for (const k of keys) if (k && this.manifest[k]) this.buffer(k).catch(() => {});
  }

  get busy() { return this.director ? this.director.busy : !!this.current; }

  stop() {
    this.turn = null;
    this.bells = [];
    const c = this.current;
    if (!c) return;
    try { c.src?.stop(); } catch { /* already stopped */ }
    if (c.fake) window.speechSynthesis?.cancel();
    c.person?.setMouth?.(0);
    c.person?.hush?.(); // 聲音停了，手也收回來
    this.current = null;
  }

  // 暫停：聲音那邊整個停住（GameAudio.freeze），這裡只管瀏覽器代唸的
  freeze(on) { if (this.current?.fake) on ? window.speechSynthesis?.pause() : window.speechSynthesis?.resume(); }

  // 時間到了還沒出聲的那句，不播了
  late() { this.turn = null; }

  // 說一句。有總管（game/director.js）就交給它排隊，輪到了才真的出聲；回傳那一筆（state：wait／said／dropped）。
  // person 可為 null（廣播）。interrupt: false＝不急，別人在講就等一下、等不到就算了。
  say(o) { return this.director ? this.director.add(o) : this.play(o); }

  count(group) { return LINES.lines[group]?.items.length ?? 0; }

  // 真的出聲＋上字幕，回傳這句幾秒。mutes：[[起, 迄]…] 這幾段消音，改放叫號叮咚
  // 開始的時候叫 o.started()；錄音播完在 o.over 記一筆。o.marks 是每個字第幾秒出現（talk/timing.js）
  play(o) {
    let { group, speaker, index, key, text, person = null, name = '', at = null, mutes } = o;
    if (!key && !group && text) key = this.keyForText(text, { speaker, person, name }) ?? '__tts'; // 沒預錄到的才走瀏覽器語音
    if (!key) {
      const picked = this.pickKey(group, speaker, index);
      if (!picked) return 0;
      key = picked.key; text = text ?? picked.text;
    }
    text = text ?? this.manifest[key]?.text ?? '';
    this.stop();
    const seconds = this.manifest[key]?.seconds ?? guessSeconds(text);
    o.marks = marks(o.display ?? text, seconds);
    this.subtitle?.(name, o.display ?? text, seconds, o);
    const turn = this.turn = {}; // 音檔還在抓的時候換人講了：這句就不播
    const tts = () => { if (this.turn === turn) this.#fallback(mutes ? o.display.replace(/（叮咚）$/, '').replace(/（叮咚）/g, '，') : text, person, seconds, mutes, o); };
    if (this.audio.ctx && this.manifest[key]) this.buffer(key).then((buf) => { if (this.turn === turn) this.#playBuffer(buf, person, at, mutes, o); }).catch(tts);
    else tts();
    return seconds;
  }

  #playBuffer(buf, person, at, mutes, o) {
    const { gain = 1, phone } = o;
    const ctx = this.audio.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    let out = analyser;
    if (at) {
      const p = ctx.createPanner();
      p.distanceModel = 'inverse'; p.refDistance = 2.5; p.rolloffFactor = 0.5; /* 遠的人小聲一點就好，手機喇叭也要聽得到 */ p.panningModel = 'equalpower';
      p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z;
      analyser.connect(p); out = p;
    }
    if (mutes?.length) {
      const g = ctx.createGain(), t0 = ctx.currentTime; src.connect(g); g.connect(analyser);
      for (const [a, b] of mutes) {
        g.gain.setValueAtTime(0, t0 + a); g.gain.setValueAtTime(1, t0 + b);
      }
      this.#ring(mutes);
    } else src.connect(analyser);
    for (const [type, f] of phone ? [['highpass', 480], ['lowpass', 2600]] : []) { const q = ctx.createBiquadFilter(); q.type = type; q.frequency.value = f; q.Q.value = 1.1; out.connect(q); out = q; } // 電話音質
    if (gain !== 1) { const g = ctx.createGain(); g.gain.value = gain; out.connect(g); out = g; }
    out.connect(this.audio.voiceBus);
    this.audio.duck?.(0.45, buf.duration);
    o.seconds = buf.duration; o.marks = marks(o.display ?? o.text ?? '', buf.duration, buf); o.lead = Math.max(0, speech(buf).on - 0.06); // 錄音開頭那一小段空白過了才上字
    const cur = { o, src, analyser, person, t: 0, at: ctx.currentTime, data: new Float32Array(analyser.fftSize) };
    this.current = cur;
    src.onended = () => { if (this.current === cur) { o.over = true; person?.setMouth?.(0); this.current = null; } };
    src.start();
    o.started?.(); // 總管：動作和對話框從這一刻開始
    person?.hear?.(buf); // 手勢的重音對準這段錄音
  }

  // 蓋住髒話的叫號聲
  #ring(mutes = []) { this.bells = mutes.map(([a]) => a); }

  #fallback(text, person, seconds, mutes, o) {
    const { gain = 1 } = o, cur = { o, person, fake: true, t: 0, seconds };
    this.current = cur;
    o.started?.();
    const done = cur.done = () => { if (this.current === cur) { person?.setMouth?.(0); this.current = null; } };
    this.#ring(mutes);
    text = aloud(text);
    if (!window.speechSynthesis || !speakable(text)) return; // 時間到了在 update 收
    const u = new SpeechSynthesisUtterance(text);
    const v = speechSynthesis.getVoices().find((x) => /zh[-_]TW/i.test(x.lang));
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'zh-TW';
    u.volume = Math.min(1, gain * 0.8);
    u.onstart = () => { cur.live = true; };
    u.onend = done; u.onerror = () => { cur.live = false; }; // 唸不出來就只有字幕，嘴巴照動
    speechSynthesis.speak(u);
  }

  // 這句的錄音播到第幾秒；還沒出聲、播完了、或不是錄音回 null。藍牙耳機慢半拍也算進去
  pos(o) { const c = this.current; return c?.o === o && c.src ? Math.max(0, this.audio.ctx.currentTime - c.at - Math.min(0.3, this.audio.ctx.outputLatency || 0)) : null; }
  // 瀏覽器還在代唸這句
  reading(o) { const c = this.current; return c?.o === o && !!c.live; }

  // 每幀呼叫：嘴型
  update(dt) {
    const c = this.current;
    if (!c) return;
    dt = this.step ?? dt;
    c.t = c.fake ? c.t + dt : this.audio.ctx.currentTime - c.at;
    while (this.bells.length && c.t >= this.bells[0]) { this.bells.shift(); this.audio.play('dingdong', { volume: 0.8 }); }
    if (c.fake && c.t > c.seconds + (c.live ? 4 : 0)) return c.done(); // 唸完的回報沒來也要收
    if (!c.person) return;
    if (c.fake) {
      c.person.setMouth(0.25 + 0.5 * Math.abs(Math.sin(c.t * 13)) * (0.6 + 0.4 * Math.sin(c.t * 3.1)));
      return;
    }
    if (this.step != null) c.person.sync?.(c.t); // 手勢也看聲音播到哪裡
    c.analyser.getFloatTimeDomainData(c.data);
    let s = 0;
    for (let i = 0; i < c.data.length; i++) s += c.data[i] * c.data[i];
    const rms = Math.sqrt(s / c.data.length);
    c.person.setMouth(Math.min(1, Math.max(0, (rms - 0.012) * 7)));
  }
}
