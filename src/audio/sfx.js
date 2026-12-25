import { grab } from '../load.js'
import { MUSIC_PITCH, SAMPLE_RATE } from './sfx-const.js'

// 合成音不佔首屏：標題畫面出來後在背景抓，按「開始上班」時（#prepare）才等它
export const SOUND_NAMES = [] // 抓到之後填進來
const synthesis = grab(() => import('./sfx-synthesis.js')).then(m => (SOUND_NAMES.push(...m.SOUND_NAMES), m))

const MAX_VOICES = 24
const AMBIENCE = {
  amb_lobby: [0.12, 0.10],
  amb_street: [0.13, 0],
  amb_aircon: [0.07, 0],
  amb_crowd_angry: [0.06, 0.28],
  coin_counter: [0.74, 0],
  atm_card_out: [0.66, 0],
  microwave_hum: [0.22, 0],
  alarm_bell: [0.84, 0],
  crowd_murmur: [0.22, 0],
}

// 音效自己的亂數：不動到遊戲的 Math.random 順序（固定種子的測試才重現得出來）
let seed = Date.now() % 2147483646 + 1
const random = () => (seed = seed * 48271 % 2147483647) / 2147483647

const QUIET_CHORDS = [
  [[65, 69, 72, 76], 38, 45], // Dm9
  [[65, 69, 71, 76], 43, 50], // G13
  [[64, 67, 71, 74], 36, 43], // Cmaj9
  [[64, 67, 69, 74], 36, 43], // C6/9
]
const TENSE_CHORDS = [
  [[65, 68, 72, 74], 38, 44], // Dm7b5
  [[65, 68, 71, 75], 43, 50], // G7b13
  [[63, 67, 71, 74], 36, 43], // Cm(maj9)
  [[63, 67, 69, 74], 36, 43], // Cm6/9
]

export const STAND_IN = {} // 沒有自己聲音的名字由誰代打，內容在 stand-in.js（跟武器一起延後載入）

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback

function gainNode(ctx, output, value = 1) {
  const node = ctx.createGain()
  node.gain.value = value
  node.connect(output)
  return node
}

function hold(param, time) {
  if (typeof param.cancelAndHoldAtTime === 'function') {
    param.cancelAndHoldAtTime(time)
  } else {
    const value = param.value
    param.cancelScheduledValues(time)
    param.setValueAtTime(value, time)
  }
}

function smooth(param, value, time, timeConstant = 0.024) {
  param.cancelScheduledValues(time)
  param.setTargetAtTime(value, time, timeConstant)
}

function position(node, x, y, z) {
  if (node.positionX) {
    node.positionX.value = x
    node.positionY.value = y
    node.positionZ.value = z
  } else {
    node.setPosition(x, y, z)
  }
}

const silentHandle = Object.freeze({ active: false, stop() {}, setVolume() {}, setRate() {} })

const NOISY = /^(snicker|laugh|claps|ooh|gasp|crowd_|mutter|cracker|chew|slurp|rimshot|sting_|boing)/; // 大廳的笑聲、吃東西、起鬨
export class GameAudio {
  #frozen = false
  #waking = false
  #ctx = null
  #preparing = null
  #buffers = new Map()
  #samples = new Map() // 真實錄音（samples/index.js 在背景填進來）
  #musicBuffers = new Map()
  #buses = null
  #volumes = { master: 0.85, sfx: 1, music: 0.65, voice: 1 }
  #voices = new Set()
  #listener = null
  #tension = 0
  #voiceSamples = new Float32Array(512)
  #voiceUntil = 0
  #voiceDucking = false
  #musicWanted = false
  #music = null
  musicEnabled = false

  get ctx() {
    return this.#ctx
  }

  // 量音量用（tools/loud-test.mjs）：說話那一路、背景那幾路
  taps() { const b = this.#buses; return { voice: b.voice, back: [b.bed, b.fx] } }

  get voiceBus() {
    return this.#buses?.voice ?? null
  }

  async unlock() {
    if (!this.#ctx) {
      const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext
      if (!Context) throw new Error('Web Audio is unavailable in this browser.')
      this.#ctx = new Context()
      this.#connectBuses()
      this.#ctx.addEventListener?.('statechange', () => { if (this.#ctx.state === 'running' && this.#frozen) this.freeze(true); else if (this.#ctx.state !== 'running') this.wake() }) // 接電話、Siri、拔耳機；或是暫停前才剛叫它開
    }

    // Call resume synchronously within the click/tap before yielding to rendering.
    const resumed = this.#ctx.resume()
    this.#preparing ??= this.#prepare().catch(error => {
      this.#preparing = null
      throw error
    })
    await Promise.all([resumed, this.#preparing])
    if (this.#musicWanted) this.#startMusic()
  }

  // 暫停、切到別的 App：所有聲音停在原位（時鐘也停），放開就從同一個地方接著播
  freeze(on) {
    this.#frozen = on
    if (!this.#ctx) return
    if (on) { if (this.#ctx.state === 'running') this.#ctx.suspend().catch(() => {}) } else this.wake()
  }

  // 手機切出去、接電話、鎖螢幕，系統會把聲音停掉，回來不會自己開。回到畫面、每次點畫面都叫一次；已經在播就什麼都不做
  wake() {
    const ctx = this.#ctx
    if (!ctx || this.#frozen) return
    if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {})
    if (this.#waking) return
    this.#waking = true
    const was = ctx.currentTime
    setTimeout(() => { // iOS 有時候說 running 但時鐘沒在走：關掉再開一次；系統不肯開就通知外面（要等玩家點一下）
      this.#waking = false
      if (this.#frozen || ctx.currentTime > was) return
      if (ctx.state === 'running') ctx.suspend().then(() => { if (!this.#frozen) return ctx.resume() }).catch(() => {})
      else this.onBlocked?.()
    }, 900)
  }

  #connectBuses() {
    const ctx = this.#ctx
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -10
    compressor.ratio.value = 6
    compressor.attack.value = 0.003
    compressor.release.value = 0.14
    const master = gainNode(ctx, ctx.destination, this.#volumes.master)
    // 最後一道限幅：一堆聲音同一瞬間疊上來時，壓縮器來不及反應的那幾毫秒不要破音
    // （tools/sound-report.mjs 的壓力測試用同一組數字，改這裡要一起改）
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -3
    limiter.knee.value = 0
    limiter.ratio.value = 20
    limiter.attack.value = 0.001
    limiter.release.value = 0.08
    compressor.connect(limiter)
    limiter.connect(master)

    const bed = gainNode(ctx, compressor), fx = gainNode(ctx, compressor) // 對手戲用（setScene）
    const manualDuck = gainNode(ctx, bed)
    const voiceDuck = gainNode(ctx, manualDuck)
    const sfx = gainNode(ctx, fx, this.#volumes.sfx)
    const ambience = gainNode(ctx, voiceDuck, this.#volumes.sfx)
    const music = gainNode(ctx, voiceDuck, this.#volumes.music)

    const analyser = ctx.createAnalyser()
    analyser.fftSize = this.#voiceSamples.length
    analyser.connect(compressor)
    const voice = gainNode(ctx, analyser, this.#volumes.voice)
    this.#buses = { master, sfx, hush: sfx, loud: sfx, ambience, music, voice, manualDuck, voiceDuck, analyser, bed, fx }
  }

  async #prepare() {
    const { renderSounds, LATE_SOUNDS } = await synthesis
    let chunkStarted = performance.now()
    const store = ([library, name, samples]) => {
      const buffer = this.#ctx.createBuffer(1, samples.length, SAMPLE_RATE)
      buffer.getChannelData(0).set(samples)
      const cache = library === 'sfx' ? this.#buffers : this.#musicBuffers
      cache.set(name, buffer)
    }
    // 第一批：原本就有的聲音，算完才進遊戲
    for (const item of renderSounds(undefined, (name, library) => library !== 'sfx' || !LATE_SOUNDS.has(name))) {
      store(item)
      if (performance.now() - chunkStarted >= 10) {
        await new Promise(resolve => setTimeout(resolve, 0))
        chunkStarted = performance.now()
      }
    }
    // 真實錄音：背景下載，到一個用一個；整包拿不到就一直用合成音
    this.samplesReady = grab(() => import('./samples/index.js'), { tries: 6 })
      .then(({ loadSamples }) => loadSamples(this.#ctx, this.#samples, name => {
        for (const voice of this.#voices) if (voice.name === name) voice.swap?.()
      }, this, this.#buses))
      .catch(() => null)
    // 第二批：亂丟亂砸的撞擊聲、人聲、環境音。不擋開場，在背景一次算一點（還沒算好的先不出聲）
    this.lateReady = (async () => {
      for (const item of renderSounds(undefined, (name, library) => library === 'sfx' && LATE_SOUNDS.has(name))) {
        store(item)
        // 一格最多算一個，讓開場的語音和畫面先跑
        await new Promise(resolve => setTimeout(resolve, 16))
      }
      return true
    })()
  }

  setListener(object3D) {
    this.#listener = object3D
  }

  update(dt) {
    if (!this.#ctx || this.#ctx.state !== 'running') return
    if (this.#listener) this.#updateListener()
    this.#updateVoiceDucking()
  }

  #updateListener() {
    const camera = this.#listener
    camera.updateWorldMatrix(true, false)
    const m = camera.matrixWorld.elements
    const listener = this.#ctx.listener
    position(listener, m[12], m[13], m[14])

    const forwardLength = Math.hypot(m[8], m[9], m[10])
    if (!forwardLength) return
    const fx = -m[8] / forwardLength
    const fy = -m[9] / forwardLength
    const fz = -m[10] / forwardLength
    const projection = m[4] * fx + m[5] * fy + m[6] * fz
    const ux = m[4] - projection * fx
    const uy = m[5] - projection * fy
    const uz = m[6] - projection * fz
    const upLength = Math.hypot(ux, uy, uz)
    if (!upLength) return
    if (listener.forwardX) {
      listener.forwardX.value = fx
      listener.forwardY.value = fy
      listener.forwardZ.value = fz
      listener.upX.value = ux / upLength
      listener.upY.value = uy / upLength
      listener.upZ.value = uz / upLength
    } else {
      listener.setOrientation(fx, fy, fz, ux / upLength, uy / upLength, uz / upLength)
    }
  }

  #updateVoiceDucking() {
    const now = this.#ctx.currentTime
    this.#buses.analyser.getFloatTimeDomainData(this.#voiceSamples)
    let energy = 0
    for (const sample of this.#voiceSamples) energy += sample * sample
    if (energy > this.#voiceSamples.length * 0.006 ** 2) this.#voiceUntil = now + 0.23
    const active = now < this.#voiceUntil
    if (active === this.#voiceDucking) return
    this.#voiceDucking = active
    smooth(this.#buses.voiceDuck.gain, active ? 0.44 : 1, now, active ? 0.025 : 0.15)
  }

  play(name, opts = {}) {
    if (this.hush && NOISY.test(name)) return silentHandle; // 感人的段落（habits.js）
    return this.#play(name, opts, false)
  }

  loop(name, opts = {}) {
    return this.#play(name, opts, true)
  }

  #registerVoice(voice) {
    // 滿了擠掉最舊的一次性聲音；環境音、警鈴這種一直在響的不擠，不然吵完大廳會突然靜掉
    if (this.#voices.size >= MAX_VOICES) [...this.#voices].find(v => !v.loop)?.steal()
    this.#voices.add(voice)
  }

  // 有錄音就挑一個跟上次不一樣的，沒有就用合成音
  #clip(name) {
    const entry = this.#samples.get(name)
    if (!entry) return STAND_IN[name] && !this.#buffers.has(name) ? this.#clip(STAND_IN[name]) : { buffer: this.#buffers.get(name), gain: 1, vary: 0 }
    const count = entry.clips.length
    let index = Math.floor(random() * count)
    if (index === entry.last) index = (index + 1) % count
    entry.last = index
    return { ...entry, ...entry.clips[index], recorded: true }
  }

  #source(clip, loop) {
    const source = this.#ctx.createBufferSource()
    source.buffer = clip.buffer
    source.loop = loop
    if (loop && clip.loopEnd) {
      source.loopStart = clip.loopStart
      source.loopEnd = clip.loopEnd
    }
    return source
  }

  #play(name, { at, volume = 1, rate = 1, detune = 0 }, loop) {
    const ctx = this.#ctx
    if (!ctx || (ctx.state !== 'running' && !loop)) return silentHandle // 循環音照排：聲音一恢復就在
    let clip = this.#clip(name)
    if (!clip.buffer) return silentHandle
    const ambience = AMBIENCE[name]
    const output = this.#buses[ambience ? 'ambience' : clip.dry ? 'loud' : 'hush'] // 開槍時 hush 會壓低（samples/kit.js）
    let source = this.#source(clip, loop)
    const cents = finite(detune, 0)
    const rateFactor = source.detune ? 1 : 2 ** (cents / 1200)
    const playbackRate = value => clamp(value * rateFactor, 0.0625, 8)
    let speed = finite(rate, 1) * (1 + clip.vary * (2 * random() - 1))
    source.playbackRate.value = playbackRate(speed)
    if (source.detune) source.detune.value = cents
    const gain = ctx.createGain()
    source.connect(gain)
    let panner
    if (at) {
      panner = ctx.createPanner()
      panner.panningModel = 'equalpower'
      panner.distanceModel = 'inverse'
      panner.refDistance = 1.5
      if (clip.roll) panner.rolloffFactor = clip.roll // 槍聲遠了還是很大聲
      position(panner, at.x, at.y, at.z)
      gain.connect(panner)
      panner.connect(output)
    } else {
      gain.connect(output)
    }

    let level = Math.max(0, finite(volume, 1))
    let stopping = false
    let finished = false
    const targetLevel = () => level * clip.gain * (ambience ? ambience[0] + ambience[1] * this.#tension : 1)
    const refresh = () => {
      if (!stopping && !finished) smooth(gain.gain, targetLevel(), ctx.currentTime)
    }
    const cleanup = () => {
      if (finished) return
      finished = true
      this.#voices.delete(voice)
      source.disconnect()
      gain.disconnect()
      panner?.disconnect()
    }
    const voice = {
      name,
      loop,
      ambience,
      // 循環音先用合成的開始播，錄音到了就換過去
      swap: loop && !clip.recorded ? () => {
        if (stopping || finished) return
        voice.swap = null
        clip = this.#clip(name)
        const old = source
        old.onended = null
        old.stop()
        old.disconnect()
        source = this.#source(clip, true)
        source.playbackRate.value = playbackRate(speed)
        if (source.detune) source.detune.value = cents
        source.onended = cleanup
        source.connect(gain)
        source.start(ctx.currentTime, clip.offset)
        refresh()
      } : null,
      refresh,
      steal: () => voice.stop(0, true),
      stop: (fadeSec = loop ? 0.3 : 0.012, steal = false) => {
        if (finished || (stopping && !steal)) return
        stopping = true
        const now = ctx.currentTime
        const fade = Math.max(0, finite(fadeSec, 0.3))
        hold(gain.gain, now)
        if (fade) gain.gain.linearRampToValueAtTime(0, now + fade)
        else gain.gain.setValueAtTime(0, now)
        source.stop(now + fade)
        if (steal) cleanup()
      },
    }

    const now = ctx.currentTime
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(targetLevel(), now + (loop ? 0.035 : 0.004))
    source.onended = cleanup
    this.#registerVoice(voice)
    source.start(now, clip.offset ?? 0)
    if (!loop) return { stop: () => voice.stop() }
    return {
      get active() { return !stopping && !finished },
      stop: fade => voice.stop(fade),
      setVolume: value => {
        level = Math.max(0, finite(value, level))
        refresh()
      },
      setRate: value => {
        if (!stopping && !finished && Number.isFinite(value)) {
          speed = value
          smooth(source.playbackRate, playbackRate(value), ctx.currentTime)
        }
      },
    }
  }

  setVolumes({ master, sfx, music, voice }) {
    for (const [name, value] of Object.entries({ master, sfx, music, voice })) {
      if (!Number.isFinite(value)) continue
      this.#volumes[name] = clamp(value, 0, 1)
      if (!this.#buses) continue
      smooth(this.#buses[name].gain, this.#volumes[name], this.#ctx.currentTime)
      if (name === 'sfx') smooth(this.#buses.ambience.gain, this.#volumes.sfx, this.#ctx.currentTime)
    }
  }

  duck(amount = 0.5, seconds = 1) {
    if (!this.#buses) return
    const now = this.#ctx.currentTime
    const duration = Math.max(0, finite(seconds, 1))
    if (!duration) return
    const attack = Math.min(0.045, duration)
    const param = this.#buses.manualDuck.gain
    hold(param, now)
    param.linearRampToValueAtTime(1 - clamp(finite(amount, 0.5), 0, 1), now + attack)
    param.setTargetAtTime(1, now + duration, 0.12)
  }

  // 對手戲：環境音和音樂、其他音效各壓到幾成（1＝照平常）
  setScene(bed = 1, fx = 1, sec = 0.3) {
    this.sceneMix = [bed, fx]
    if (!this.#buses) return
    smooth(this.#buses.bed.gain, bed, this.#ctx.currentTime, sec / 2)
    smooth(this.#buses.fx.gain, fx, this.#ctx.currentTime, sec / 2)
  }

  setTension(x) {
    this.#tension = clamp(finite(x, this.#tension), 0, 1)
    for (const voice of this.#voices) {
      if (voice.ambience) voice.refresh()
    }
  }

  startMusic() {
    if (this.musicEnabled !== true) return
    this.#musicWanted = true
    this.#startMusic()
  }

  #startMusic() {
    if (this.musicEnabled !== true || this.#music || this.#ctx?.state !== 'running' || !this.#musicBuffers.has('hat')) return
    const ctx = this.#ctx
    const session = {
      gain: gainNode(ctx, this.#buses.music, 0),
      sources: new Set(),
      step: 0,
      next: ctx.currentTime + 0.04,
      timer: null,
      stopped: false,
    }
    session.gain.gain.setTargetAtTime(1, ctx.currentTime, 0.08)
    this.#music = session
    this.#schedule(session)
    session.timer = setInterval(() => this.#schedule(session), 30)
  }

  stopMusic() {
    this.#musicWanted = false
    const session = this.#music
    if (!session) return
    this.#music = null
    session.stopped = true
    clearInterval(session.timer)
    const now = this.#ctx.currentTime
    const end = now + 0.11
    hold(session.gain.gain, now)
    session.gain.gain.linearRampToValueAtTime(0, end)
    for (const source of session.sources) source.stop(end)
    if (!session.sources.size) session.gain.disconnect()
  }

  #schedule(session) {
    const now = this.#ctx.currentTime
    if (this.#ctx.state !== 'running') return
    if (session.next < now) session.next = now + 0.02
    while (session.next < now + 0.14) {
      const beat = 60 / (92 + 40 * this.#tension)
      const bar = (session.step >> 3) % QUIET_CHORDS.length
      const eighth = session.step % 8
      const [chord, root, fifth] = (this.#tension >= 0.68 ? TENSE_CHORDS : QUIET_CHORDS)[bar]
      const t = session.next
      const offbeat = eighth % 2 === 1
      if (eighth === 0 || eighth === 4 || eighth === 7) {
        const midi = eighth === 4 ? fifth : eighth === 7 ? root + 12 : root
        this.#musicNote(session, 'bass', t, eighth === 7 ? 0.058 : 0.114, midi)
      }
      if (eighth === 0 || eighth === 3 || eighth === (bar % 2 ? 5 : 6)) {
        chord.forEach((midi, index) => {
          this.#musicNote(session, 'piano', t + index * 0.009, 0.058 - index * 0.004, midi)
        })
      }
      if ((bar === 1 && eighth === 6) || (bar === 3 && eighth === 7)) {
        this.#musicNote(session, 'piano', t, 0.045, chord[bar === 1 ? 2 : 1] + 12)
      }
      this.#musicNote(session, 'brush', t, offbeat ? 0.033 : 0.019)
      if (this.#tension > 0.42) {
        this.#musicNote(session, 'hat', t, (this.#tension - 0.42) * (offbeat ? 0.076 : 0.043))
      }
      session.step = (session.step + 1) % (QUIET_CHORDS.length * 8)
      session.next += beat * (offbeat ? 0.47 : 0.53)
    }
  }

  #musicNote(session, instrument, time, volume, midi) {
    const ctx = this.#ctx
    const buffer = this.#musicBuffers.get(instrument)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const rate = midi === undefined ? 1 : 2 ** ((midi - MUSIC_PITCH[instrument]) / 12)
    source.playbackRate.value = rate
    const gain = gainNode(ctx, session.gain, volume)
    source.connect(gain)
    const cleanup = () => {
      if (!session.sources.delete(source)) return
      this.#voices.delete(voice)
      source.disconnect()
      gain.disconnect()
      if (session.stopped && !session.sources.size) session.gain.disconnect()
    }
    const voice = {
      steal: () => {
        source.stop(ctx.currentTime)
        cleanup()
      },
    }
    source.onended = cleanup
    session.sources.add(source)
    this.#registerVoice(voice)
    source.start(time)
  }
}
