// 預生成台詞播放：mp3 → AudioBuffer，經 voiceBus 輸出；用 AnalyserNode 算音量給嘴型。
// 檔案缺了就退回瀏覽器 TTS（嘴型用假的開合）。
import LINES from '../data/lines.json';
import { grab } from '../load.js';
import { voiceIdByName, textKey, VOICE_ALT } from './voice-id.js';

const BASE = import.meta.env.BASE_URL + 'voices/';

// 沒有音檔時抓這句要幾秒：括號裡的（小聲）（叮咚）不唸，只有括號的（肚子叫）照看字的時間；結尾被叮咚蓋掉的多留一聲鈴
export const speakable = (t = '') => /[\p{L}\p{N}]/u.test(t.replace(/（[^）]*）/g, '')); // 「……」這種沒有字可以唸
export const aloud = (t) => t.replace(/（[^）]*）/g, '').trim();
export const guessSeconds = (t) => Math.max(1.2, (aloud(t) || t).length * 0.2) + (/（叮咚）$/.test(t) ? 0.8 : 0);

export class VoicePlayer {
  constructor(audio) {
    this.audio = audio; // GameAudio
    this.manifest = {};
    this.cache = new Map();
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

  get busy() { return this.director ? this.director.busy : !!this.current; }

  stop() {
    this.turn = null;
    for (const b of this.bells) clearTimeout(b);
    this.bells = [];
    const c = this.current;
    if (!c) return;
    try { c.src?.stop(); } catch { /* already stopped */ }
    if (c.fake) window.speechSynthesis?.cancel();
    c.person?.setMouth?.(0);
    c.person?.hush?.(); // 聲音停了，手也收回來
    this.current = null;
  }

  // 時間到了還沒出聲的那句，不播了
  late() { this.turn = null; }

  // 說一句。有總管（game/director.js）就交給它排隊，輪到了才真的出聲；回傳那一筆（state：wait／said／dropped）。
  // person 可為 null（廣播）。interrupt: false＝不急，別人在講就等一下、等不到就算了。
  say(o) { return this.director ? this.director.add(o) : this.play(o); }

  count(group) { return LINES.lines[group]?.items.length ?? 0; }

  // 真的出聲＋上字幕，回傳這句幾秒。mutes：[[起, 迄]…] 這幾段消音，改放叫號叮咚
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
    this.subtitle?.(name, o.display ?? text, seconds, o);
    const turn = this.turn = {}; // 音檔還在抓的時候換人講了：這句就不播
    const tts = () => { if (this.turn === turn) this.#fallback(mutes ? o.display.replace(/（叮咚）$/, '').replace(/（叮咚）/g, '，') : text, person, seconds, mutes, o.started, o.gain); };
    if (this.audio.ctx && this.manifest[key]) this.buffer(key).then((buf) => { if (this.turn === turn) this.#playBuffer(buf, person, at, mutes, o.started, o); }).catch(tts);
    else tts();
    return seconds;
  }

  #playBuffer(buf, person, at, mutes, started, { gain = 1, phone } = {}) {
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
    const cur = { src, analyser, person, data: new Float32Array(analyser.fftSize) };
    this.current = cur;
    src.onended = () => { if (this.current === cur) { person?.setMouth?.(0); this.current = null; } };
    src.start();
    started?.(); // 總管：動作和對話框從這一刻開始
    person?.hear?.(buf); // 手勢的重音對準這段錄音
  }

  // 蓋住髒話的叫號聲
  #ring(mutes = []) { for (const [a] of mutes) this.bells.push(setTimeout(() => this.audio.play('dingdong', { volume: 0.8 }), a * 1000)); }

  #fallback(text, person, seconds, mutes, started, gain = 1) {
    const cur = { person, fake: true, t: 0, seconds };
    this.current = cur;
    started?.();
    const done = () => { if (this.current === cur) { person?.setMouth?.(0); this.current = null; } };
    this.#ring(mutes);
    text = aloud(text);
    if (!window.speechSynthesis || !speakable(text)) { setTimeout(done, seconds * 1000); return; }
    const u = new SpeechSynthesisUtterance(text);
    const v = speechSynthesis.getVoices().find((x) => /zh[-_]TW/i.test(x.lang));
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'zh-TW';
    u.volume = Math.min(1, gain * 0.8);
    u.onstart = () => { cur.live = true; };
    u.onend = done; u.onerror = () => setTimeout(done, seconds * 1000); // 唸不出來就只有字幕，嘴巴照動
    speechSynthesis.speak(u);
    setTimeout(done, seconds * 1000 + 4000); // 保險
  }

  // 每幀呼叫：嘴型
  update(dt) {
    const c = this.current;
    if (!c?.person) return;
    if (c.fake) {
      c.t += dt;
      if (!c.live && c.t > c.seconds) { c.person.setMouth(0); return; } // 這台沒有語音可以唸：嘴巴跟對話框一起停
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
