// 預生成台詞播放：mp3 → AudioBuffer，經 voiceBus 輸出；用 AnalyserNode 算音量給嘴型。
// 檔案缺了就退回瀏覽器 TTS（嘴型用假的開合）。
import LINES from '../data/lines.json';
import { voiceIdByName, textKey, VOICE_ALT } from './voice-id.js';

const BASE = import.meta.env.BASE_URL + 'voices/';

export class VoicePlayer {
  constructor(audio) {
    this.audio = audio; // GameAudio
    this.manifest = {};
    this.cache = new Map();
    this.current = null; // { src, analyser, person, end, fake }
    this.data = null;
    this.subtitle = null; // (speakerName, text, seconds) => void
  }

  async load() {
    try {
      const r = await fetch(BASE + 'manifest.json');
      if (r.ok) this.manifest = await r.json();
    } catch { /* 離線也能玩 */ }
  }

  // group: lines.json 的群組名；speaker: 'm'|'f'（mf 群組才需要）
  pickKey(group, speaker, index) {
    const spec = LINES.lines[group];
    if (!spec) return null;
    const i = index ?? Math.floor(Math.random() * spec.items.length);
    const key = `${group}_${i}` + (spec.who === 'mf' ? `_${speaker || 'm'}` : '');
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
    if (!this.cache.has(key)) {
      const ctx = this.audio.ctx;
      const p = fetch(BASE + key + '.mp3')
        .then((r) => { if (!r.ok) throw new Error(key); return r.arrayBuffer(); })
        .then((b) => ctx.decodeAudioData(b));
      p.catch(() => this.cache.delete(key));
      this.cache.set(key, p);
    }
    return this.cache.get(key);
  }

  prefetch(keys) {
    if (!this.audio.ctx) return;
    for (const k of keys) if (this.manifest[k]) this.buffer(k).catch(() => {});
  }

  get busy() { return !!this.current; }

  stop() {
    const c = this.current;
    if (!c) return;
    try { c.src?.stop(); } catch { /* already stopped */ }
    if (c.fake) speechSynthesis.cancel();
    c.person?.setMouth?.(0);
    this.current = null;
  }

  // 說一句：回傳 Promise（講完 resolve）。person 可為 null（廣播）。
  async say({ group, speaker, index, key, text, display, person = null, name = '', at = null, interrupt = true }) {
    if (!key && !group && text) key = this.keyForText(text, { speaker, person, name }) ?? '__tts'; // 沒預錄到的才走瀏覽器語音
    if (!key) {
      const picked = this.pickKey(group, speaker, index);
      if (!picked) return;
      key = picked.key; text = text ?? picked.text;
    }
    text = text ?? this.manifest[key]?.text ?? '';
    if (this.current && !interrupt) return;
    this.stop();
    const seconds = this.manifest[key]?.seconds ?? Math.max(1.2, text.length * 0.2);
    this.subtitle?.(name, display ?? text, seconds);
    const ctx = this.audio.ctx;
    if (ctx && this.manifest[key]) {
      try {
        const buf = await this.buffer(key);
        return this.#playBuffer(buf, person, at);
      } catch { /* 落到 TTS */ }
    }
    return this.#fallback(text, person, seconds);
  }

  #playBuffer(buf, person, at) {
    const ctx = this.audio.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    let out = analyser;
    if (at) {
      const p = ctx.createPanner();
      p.distanceModel = 'inverse'; p.refDistance = 2.5; p.panningModel = 'equalpower';
      p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z;
      analyser.connect(p); out = p;
    }
    src.connect(analyser);
    out.connect(this.audio.voiceBus);
    this.audio.duck?.(0.45, buf.duration);
    const cur = { src, analyser, person, data: new Float32Array(analyser.fftSize) };
    this.current = cur;
    return new Promise((resolve) => {
      src.onended = () => {
        if (this.current === cur) { person?.setMouth?.(0); this.current = null; }
        resolve();
      };
      src.start();
      person?.hear?.(buf); // 手勢的重音對準這段錄音
    });
  }

  #fallback(text, person, seconds) {
    const cur = { person, fake: true, t: 0 };
    this.current = cur;
    return new Promise((resolve) => {
      const done = () => {
        if (this.current === cur) { person?.setMouth?.(0); this.current = null; }
        resolve();
      };
      if (!('speechSynthesis' in window) || !text) { setTimeout(done, seconds * 1000); return; }
      const u = new SpeechSynthesisUtterance(text);
      const v = speechSynthesis.getVoices().find((x) => /zh[-_]TW/i.test(x.lang));
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'zh-TW';
      u.onend = done; u.onerror = done;
      speechSynthesis.speak(u);
      setTimeout(done, seconds * 1000 + 4000); // 保險
    });
  }

  // 每幀呼叫：嘴型
  update(dt) {
    const c = this.current;
    if (!c?.person) return;
    if (c.fake) {
      c.t += dt;
      c.person.setMouth(0.25 + 0.5 * Math.abs(Math.sin(c.t * 13)) * (0.6 + 0.4 * Math.sin(c.t * 3.1)));
      return;
    }
    c.analyser.getFloatTimeDomainData(c.data);
    let s = 0;
    for (let i = 0; i < c.data.length; i++) s += c.data[i] * c.data[i];
    const rms = Math.sqrt(s / c.data.length);
    c.person.setMouth(Math.min(1, Math.max(0, (rms - 0.012) * 7)));
  }
}
