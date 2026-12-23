import { mayhemSounds, MAYHEM_SOFT } from './sfx-mayhem.js'

export const SAMPLE_RATE = 32000
const TAU = 2 * Math.PI
const sineTable = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(i * TAU / 4096))

function sine(cycles) {
  return sineTable[(cycles * 4096) & 4095]
}

function seededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function edge(t, duration, attack, release) {
  return Math.min(1, t / attack, (duration - t) / release)
}

class Sound {
  constructor(duration, seed, loop = false, rate = SAMPLE_RATE) {
    this.duration = duration
    this.rate = rate
    this.samples = new Float32Array(Math.round(duration * rate))
    this.random = seededRandom(seed)
    this.loop = loop
  }

  range(min, max) {
    return min + (max - min) * this.random()
  }

  layer(start, duration, sample) {
    const sampleRate = this.rate
    const data = this.samples
    const first = Math.round(start * sampleRate)
    const length = Math.round(duration * sampleRate)
    let index = (first + data.length) % data.length
    for (let i = 0; i < length; i++) {
      if (this.loop) {
        data[index] += sample(i / sampleRate, i)
        if (++index === data.length) index = 0
      } else if (first + i < data.length) {
        data[first + i] += sample(i / sampleRate, i)
      } else {
        break
      }
    }
  }

  tone(start, dur, from, to, gain, {
    attack = 0.008, release = 0.03, decay = 0, vibrato = 0, mod = 0, ratio = 2, tremolo = 0,
  } = {}) {
    const sampleRate = this.rate
    let phase = 0
    let frequency = from
    const step = (to / from) ** (1 / (dur * sampleRate))
    const damping = Math.exp(-decay / sampleRate)
    let level = gain
    const data = this.samples
    const first = Math.round(start * sampleRate)
    const length = Math.min(Math.round(dur * sampleRate), this.loop ? data.length : data.length - first)
    for (let i = 0, index = first; i < length; i++, index++) {
      if (index === data.length) index = 0
      const t = i / sampleRate
      const pitch = vibrato ? frequency * (1 + vibrato * sine(6 * t)) : frequency
      phase += pitch / sampleRate
      frequency *= step
      const carrier = mod ? phase + mod * sine(phase * ratio) : phase
      const rhythm = tremolo ? 1 - tremolo * (0.5 + 0.5 * sine(t * 28)) : 1
      data[index] += sine(carrier) * level * edge(t, dur, attack, release) * rhythm
      level *= damping
    }
  }

  noise(start, dur, gain, {
    low = 0, high = 7000, attack = 0.006, release = 0.03, decay = 0, pulse = 0, depth = 0.75,
  } = {}) {
    const sampleRate = this.rate
    let upper = 0
    let lower = 0
    let level = gain
    const hi = 1 - Math.exp(-TAU * high / sampleRate)
    const lo = 1 - Math.exp(-TAU * low / sampleRate)
    const damping = Math.exp(-decay / sampleRate)
    const data = this.samples
    const first = Math.round(start * sampleRate) % data.length
    const length = Math.min(Math.round(dur * sampleRate), this.loop ? Infinity : data.length - first)
    for (let i = 0, index = first; i < length; i++, index++) {
      if (index === data.length) index = 0
      const t = i / sampleRate
      const white = this.random() * 2 - 1
      upper += hi * (white - upper)
      lower += lo * (white - lower)
      const rhythm = pulse ? 1 - depth * (0.5 + 0.5 * sine(t * pulse)) : 1
      data[index] += (upper - lower) * level * rhythm * edge(t, dur, attack, release)
      level *= damping
    }
  }

  modes(start, duration, gain, partials, attack = 0.003) {
    for (const [frequency, weight, decay] of partials) {
      const tail = Math.min(duration, 6 / decay + 0.03)
      this.tone(start, tail, frequency, frequency, gain * weight, { attack, decay })
    }
  }

  bell(start, frequency, gain = 1, duration = 1.22) {
    this.modes(start, duration, gain, [
      [frequency, 1, 3.4], [frequency * 2.002, 0.22, 6],
      [frequency * 2.73, 0.12, 10], [frequency * 4.07, 0.06, 17],
    ], 0.009)
  }

  impact(start, gain = 1, pitch = 145) {
    this.tone(start, 0.15, pitch, pitch * 0.55, gain, { attack: 0.003, decay: 30 })
    this.noise(start, 0.12, gain * 0.65, { low: 140, high: 2600, decay: 40 })
    this.modes(start, 0.13, gain, [[284, 0.4, 39], [509, 0.24, 52], [826, 0.12, 60]])
  }

  metal(start, pitch, gain = 1, dur = 0.18) {
    this.modes(start, dur, gain, [
      [pitch, 0.38, 15], [pitch * 1.39, 0.51, 23], [pitch * 2.11, 0.26, 30],
      [pitch * 3.32, 0.18, 41],
    ])
    this.noise(start, Math.min(dur, 0.045), gain * 0.42, { low: 900, high: 7800, decay: 65 })
  }

  paper(start, dur, gain, pulse = 0) {
    this.noise(start, dur, gain, { low: 650, high: 5100, attack: dur * 0.13, release: dur * 0.65, pulse })
    this.noise(start + dur * 0.12, dur * 0.55, gain * 0.32, { low: 2100, high: 10600, decay: 14 })
  }

  vowel(start, dur, pitch, endPitch, gain, formants) {
    const sampleRate = this.rate
    // Filter a glottal pulse at half rate, then interpolate into the mix.
    const rate = sampleRate / 2
    const coefficients = formants.map(([hz, width, weight]) => {
      const radius = Math.exp(-Math.PI * width / rate)
      return [weight * (1 - radius), 2 * radius * Math.cos(TAU * hz / rate), radius * radius]
    })
    const [[g1, a1, b1], [g2, a2, b2], [g3, a3, b3]] = coefficients
    let prev1 = 0, prev2 = 0, prev3 = 0
    let older1 = 0, older2 = 0, older3 = 0
    let previous = 0
    let phase = this.random()
    const slope = (endPitch - pitch) / dur
    const data = this.samples
    let index = Math.round(start * sampleRate) % data.length
    const length = Math.min(Math.floor(dur * rate), this.loop ? data.length : Math.floor((data.length - index) / 2))
    const attack = Math.min(0.14, dur * 0.3)
    const release = dur * 0.45
    for (let i = 0; i < length; i++) {
      const t = i / rate
      phase += (pitch + slope * t + 2.8 * sine(t * 5.7)) / rate
      const cycle = phase - Math.floor(phase)
      const pulse = cycle < 0.32 ? sine(cycle / 0.64) : 0
      const excitation = pulse + (this.random() - 0.5) * 0.37
      const y1 = excitation * g1 + a1 * prev1 - b1 * older1
      const y2 = excitation * g2 + a2 * prev2 - b2 * older2
      const y3 = excitation * g3 + a3 * prev3 - b3 * older3
      const value = (y1 + y2 + y3 - older1 - older2 - older3) * gain * edge(t, dur, attack, release)
      older1 = prev1
      older2 = prev2
      older3 = prev3
      prev1 = y1
      prev2 = y2
      prev3 = y3
      data[index] += (previous + value) * 0.5
      if (++index === data.length) index = 0
      data[index] += value
      if (++index === data.length) index = 0
      previous = value
    }
  }

  roomNoise(gain, low, high) {
    const sampleRate = this.rate
    const data = this.samples
    const blend = 0.04 * sampleRate
    const hi = 1 - Math.exp(-TAU * high / (sampleRate / 4))
    const lo = 1 - Math.exp(-TAU * low / (sampleRate / 4))
    let upper = 0, lower = 0, previous = 0
    let index = data.length - blend
    // Overlap the filter's warm-up with the end of the loop.
    for (let i = 0; i < data.length + blend; i += 4) {
      const white = this.random() * 2 - 1
      upper += hi * (white - upper)
      lower += lo * (white - lower)
      const value = (upper - lower) * gain * Math.min(1, i / blend, (data.length + blend - i) / blend)
      const step = (value - previous) * 0.25
      for (let j = 0; j < 4; j++) {
        previous += step
        data[index] += previous
        if (++index === data.length) index = 0
      }
    }
  }

  finish(level = 0.8) {
    let peak = 0
    for (const sample of this.samples) peak = Math.max(peak, Math.abs(sample))
    const scale = level / (peak || 1)
    const data = this.samples
    if (this.rate === SAMPLE_RATE) {
      for (let i = 0; i < data.length; i++) data[i] *= scale
      return data
    }
    const result = new Float32Array(data.length * 2)
    for (let i = 0; i < data.length; i++) {
      const next = i + 1 < data.length ? data[i + 1] : this.loop ? data[0] : 0
      result[i * 2] = data[i] * scale
      result[i * 2 + 1] = (data[i] + next) * (scale * 0.5)
    }
    return result
  }
}

const OH = [[400, 90, 0.75], [830, 130, 0.32], [2450, 220, 0.10]]
const OO = [[300, 85, 0.9], [635, 105, 0.25], [2250, 240, 0.09]]
const AH = [[740, 110, 0.75], [1220, 160, 0.43], [2600, 250, 0.12]]
const EH = [[505, 90, 0.7], [1760, 160, 0.32], [2470, 220, 0.13]]

function note(midi) {
  return 440 * 2 ** ((midi - 69) / 12)
}

function countingOverdrive(s) {
  const run = 1.88
  s.tone(0, 0.19, 87, 172, 0.32, { mod: 0.09, ratio: 6 })
  s.tone(0.12, run - 0.09, 172, 630, 0.28, {
    attack: 0.045, mod: 0.16, ratio: 6, tremolo: 0.2,
  })
  s.noise(0.06, run, 0.2, { low: 170, high: 2000, pulse: 26 })
  for (let t = 0.11; t < run; t += 1 / (25 + 9 * t * t)) {
    s.paper(t + s.range(-0.002, 0.002), s.range(0.017, 0.028), s.range(0.48, 0.81))
    s.noise(t, 0.012, 0.19, { low: 1200, high: 8200, decay: 90 })
  }
  s.impact(1.91, 0.95, 260)
  s.tone(1.92, 0.19, 490, 115, 0.48, { mod: 0.2, decay: 15 })
  for (let i = 0; i < 16; i++) s.paper(s.range(1.97, 2.33), s.range(0.06, 0.16), s.range(0.12, 0.31), 30)
}

function shutter(s, down) {
  const run = down ? 3.24 : 3.05
  s.tone(0, 0.24, 56, 116, 0.35, { mod: 0.18, ratio: 3 })
  s.tone(0.16, run - 0.15, 115, down ? 108 : 121, 0.31, {
    attack: 0.08, release: 0.10, mod: 0.21, ratio: 3, tremolo: 0.29,
  })
  s.noise(0.08, run - 0.07, 0.34, { low: 140, high: 2600, pulse: down ? 17 : 21, attack: 0.08, release: 0.12 })
  for (let t = 0.18; t < run - 0.06; t += s.range(0.03, 0.09)) {
    s.metal(t, s.range(360, 780), s.range(0.09, 0.25), 0.09)
  }
  for (let t = 0.23; t < run - 0.05; t += s.range(0.16, 0.24)) {
    s.metal(t, s.range(235, 435), s.range(0.24, 0.42), 0.16)
    s.impact(t, 0.15, 130)
  }
  s.impact(run, down ? 1 : 0.40, down ? 111 : 180)
  s.metal(run, down ? 271 : 555, down ? 0.83 : 0.30, down ? 0.27 : 0.15)
}

function spinningCoin(s, start, pitch, gain, bounces) {
  let t = start
  let spacing = 0.19
  for (let i = 0; i < bounces; i++) {
    s.metal(t, pitch * s.range(0.94, 1.06), gain, Math.min(0.24, spacing + 0.065))
    t += spacing
    spacing *= 0.70
    gain *= 0.77
  }
}

function whistle(s, start, dur, from, to, gain) {
  s.tone(start, dur, from, to, gain, { attack: 0.035, release: 0.08, mod: 0.05, vibrato: 0.018 })
  s.noise(start, dur, gain * 0.25, { low: 1000, high: 4800, attack: 0.05, release: 0.13 })
}

function crowd(s, mood) {
  const settings = {
    gasp: [22, 0.25, 0.53, 0.96, 1.55, OO],
    cheer: [27, 0.8, 0.29, 0.82, 1.43, AH],
    boo: [20, 0.47, 0.8, 1.32, 0.66, OO],
  }
  const [count, spread, minDur, maxDur, bend, formants] = settings[mood]
  s.noise(0, s.duration, 0.15, { low: 240, high: 2000, attack: 0.16, release: 0.36 })
  for (let i = 0; i < count; i++) {
    const pitch = s.range(106, 240)
    s.vowel(s.range(0.025, spread), s.range(minDur, maxDur), pitch,
      pitch * s.range(bend * 0.86, bend * 1.12), s.range(0.15, 0.45), formants)
  }
}

function clap(s, t, gain) {
  s.noise(t, 0.078, gain, { low: 550, high: 6300, attack: 0.002, decay: 65 })
  s.noise(t + 0.012, 0.09, gain * 0.53, { low: 370, high: 4100, decay: 50 })
}

function electricPiano(s, t, dur, midi, gain) {
  const hz = note(midi)
  s.modes(t, dur, gain, [
    [hz, 1, 2.5], [hz * 2, 0.29, 4.8], [hz * 3, 0.085, 7],
    [hz * 7.02, 0.11, 22],
  ], 0.009)
}

function beep(s, start, hz = 1000, dur = 0.08, gain = 1) {
  s.tone(start, dur, hz, hz, gain, { attack: 0.004, release: 0.012 })
}

function countDone(s, start) {
  beep(s, start, 1760, 0.095, 0.72)
}

function queueNotes(s, distant = false) {
  for (const [t, midi] of [[0.025, 76], [0.425, 72]]) {
    const hz = note(midi)
    s.modes(t, 0.4, midi === 76 ? 0.88 : 1, [
      [hz, 1, 5], [hz * 2.002, 0.21, 8],
      [hz * 2.73, distant ? 0.03 : 0.13, 14],
      [hz * 4.07, distant ? 0.005 : 0.055, 20],
    ], 0.025)
  }

  // A handful of diffuse reflections with progressively less treble.
  const dry = s.samples.slice(0, Math.round(0.83 * s.rate))
  if (distant) {
    let low = 0, high = 0
    for (let i = 0; i < dry.length; i++) {
      low += 0.073 * (dry[i] - low)
      high += 0.43 * (dry[i] - high)
      dry[i] = high - low
      s.samples[i] = dry[i] * 0.72
    }
  }
  const taps = [[0.031, 0.17], [0.049, -0.12], [0.073, 0.11], [0.102, 0.08],
    [0.137, -0.08], [0.189, 0.06], [0.249, 0.045], [0.314, -0.03], [0.413, 0.02]]
  for (const [delay, gain] of taps) {
    let reflection = 0
    const damping = distant ? 0.18 : 0.31
    s.layer(delay, dry.length / s.rate, (t, i) => {
      reflection += damping * (dry[i] - reflection)
      return reflection * gain * (distant ? 2.1 : 1)
    })
  }
}

function billFeed(s, start, dur, gain, distant = false) {
  for (let t = 0; t < dur; t += s.range(1 / 20, 1 / 15)) {
    const level = gain * s.range(0.7, 1.2)
    if (distant) {
      s.noise(start + t, 0.039, level, { low: 280, high: 1300, decay: 29 })
    } else {
      s.paper(start + t, s.range(0.030, 0.046), level)
      s.noise(start + t, 0.014, level * 0.18, { low: 900, high: 4500, decay: 85 })
    }
  }
}

function billCounter(s, stop, jammed) {
  s.tone(0, 0.22, 78, 174, 0.29, { attack: 0.04, release: 0.045, mod: 0.14, ratio: 4 })
  s.tone(0.17, stop - 0.17, 174, 179, 0.25, {
    attack: 0.05, release: jammed ? 0.007 : 0.11, mod: 0.13, ratio: 5,
  })
  s.noise(0.16, stop - 0.16, 0.26, { low: 230, high: 1750, pulse: 18, release: jammed ? 0.007 : 0.08 })
  billFeed(s, 0.21, stop - 0.25, 0.86)
  s.impact(stop - 0.017, jammed ? 0.47 : 0.19, 182)
}

function printerLine(s, start, dur, speed, gain) {
  // Band-limit the sawtooth with six harmonics and vary the head speed slightly.
  let phase = 0
  s.layer(start, dur, t => {
    phase += speed * (1 + 0.026 * sine(t * 9.3)) / s.rate
    const saw = sine(phase) - sine(2 * phase) / 2 + sine(3 * phase) / 3
      - sine(4 * phase) / 4 + sine(5 * phase) / 5 - sine(6 * phase) / 6
    return gain * saw * edge(t, dur, 0.024, 0.031) * (0.8 + 0.2 * sine(t * 73))
  })
  s.noise(start, dur, gain * 1.7, { low: 970, high: 6000, pulse: 137 })
}

function keypadTap(s, t, gain, distant = false) {
  s.modes(t, 0.061, gain, [[s.range(490, 770), 0.59, 72], [distant ? 930 : 1580, 0.3, 96]])
  s.noise(t, 0.039, gain * 0.8, { low: 560, high: distant ? 1450 : 5000, decay: 81 })
  s.noise(t + 0.031, 0.03, gain * 0.28, { low: 480, high: distant ? 1300 : 3800, decay: 68 })
}

function chairCasters(s, start, dur, gain) {
  s.noise(start, dur, gain, { low: 85, high: 760, attack: 0.1, release: 0.19, pulse: 23 })
  s.noise(start + 0.035, dur - 0.08, gain * 0.38, {
    low: 440, high: 2800, attack: 0.09, release: 0.12, pulse: 12,
  })
  for (let t = 0.12; t < dur - 0.06; t += s.range(0.075, 0.18)) {
    s.modes(start + t, 0.061, s.range(0.09, 0.2) * gain, [[172, 1, 47], [387, 0.45, 55]])
  }
}

function drawerSlide(s, start, dur, gain) {
  s.noise(start, dur, gain, { low: 135, high: 3200, pulse: 27, attack: 0.039, release: 0.09 })
  s.tone(start + 0.02, dur - 0.04, 164, 109, gain * 0.28, { mod: 0.09, tremolo: 0.3 })
}

const sounds = {
  dingdong: [1.25, queueNotes],
  number_beep: [0.08, s => beep(s, 0)],
  counting_machine: [2.04, s => {
    billCounter(s, 1.85, false)
    countDone(s, 1.93)
  }],
  counting_machine_overdrive: [2.5, countingOverdrive],
  stamp: [0.29, s => {
    s.paper(0.01, 0.074, 0.18)
    s.modes(0.082, 0.14, 1, [[112, 0.83, 44], [241, 0.4, 54], [444, 0.17, 76]])
    s.noise(0.082, 0.1, 0.74, { low: 120, high: 1130, attack: 0.002, decay: 51 })
    s.paper(0.18, 0.08, 0.13)
  }],
  stamp_face: [0.27, s => {
    s.modes(0.05, 0.12, 0.55, [[104, 0.7, 43], [183, 0.22, 54]], 0.009)
    s.noise(0.047, 0.12, 0.75, { low: 115, high: 840, attack: 0.009, decay: 34 })
    s.noise(0.146, 0.064, 0.14, { low: 310, high: 1600, decay: 43 })
  }, false, 0.57],
  gate_down: [3.53, s => shutter(s, true)],
  gate_up: [3.27, s => shutter(s, false)],
  passbook_printer: [2.14, s => {
    s.paper(0.02, 0.16, 0.5)
    s.impact(0.072, 0.29, 203)
    for (const [t, dur] of [[0.15, 0.36], [0.61, 0.39], [1.10, 0.35], [1.55, 0.39]]) {
      printerLine(s, t, dur, s.range(475, 580), 0.43)
      s.impact(t + dur + 0.009, 0.44, 214)
      s.paper(t + dur + 0.016, 0.097, 0.39, 36)
    }
  }],
  keyboard: [0.85, s => {
    for (const t of [0.015, 0.093, 0.161, 0.244, 0.306, 0.389, 0.456, 0.536]) {
      keypadTap(s, t, s.range(0.65, 0.94))
    }
    keypadTap(s, 0.665, 1)
    s.impact(0.665, 0.43, 170)
  }],
  cash_drawer: [0.99, s => {
    for (const [t, pitch] of [[0.018, 1280], [0.061, 1844], [0.108, 1073], [0.135, 1490]]) {
      s.metal(t, pitch, 0.35, 0.115)
    }
    s.impact(0.18, 0.43, 168)
    drawerSlide(s, 0.24, 0.47, 0.71)
    s.impact(0.71, 0.85, 116)
    s.metal(0.72, 382, 0.26, 0.16)
  }],
  coins: [1.15, s => {
    for (let i = 0; i < 13; i++) {
      spinningCoin(s, s.range(0.015, 0.49), s.range(860, 2120), s.range(0.21, 0.60), 3)
    }
  }],
  coin_single: [1.03, s => spinningCoin(s, 0.02, 1570, 1, 9)],
  paper: [0.41, s => {
    s.paper(0, 0.25, 0.8, 15)
    s.paper(0.132, 0.25, 0.68)
    s.paper(0.27, 0.11, 0.5, 41)
  }],
  paper_flutter: [1.58, s => {
    for (let i = 0; i < 25; i++) {
      const t = s.range(0, 1.32)
      s.paper(t, s.range(0.047, 0.23), s.range(0.35, 0.77) * (1 - t / 1.65), s.range(18, 44))
    }
  }],
  phone_buzz: [0.74, s => {
    for (const t of [0, 0.38]) {
      s.tone(t, 0.29, 145, 151, 0.68, { mod: 0.12, ratio: 3, attack: 0.034, release: 0.057 })
      s.noise(t, 0.28, 0.43, { low: 115, high: 1950, pulse: 149, attack: 0.034, release: 0.056 })
    }
  }],
  phone_notify: [0.17, s => s.tone(0, 0.15, 1220, 1220, 1, {
    attack: 0.007, release: 0.07, mod: 0.06, decay: 12,
  })],
  door_chime: [1.2, s => {
    s.noise(0, 1.06, 0.63, { low: 200, high: 4800, attack: 0.13, release: 0.31 })
    s.noise(0.075, 0.83, 0.24, { low: 75, high: 820, attack: 0.1, release: 0.2, pulse: 19 })
    s.bell(0.12, 960, 0.42, 0.35)
    s.bell(0.35, 810, 0.41, 0.43)
    s.impact(0.97, 0.17, 107)
  }],
  footstep: [0.29, s => {
    s.impact(0, 0.58, 89)
    s.noise(0.008, 0.12, 0.63, { low: 76, high: 1090, decay: 22 })
    s.noise(0.074, 0.17, 0.45, { low: 650, high: 3300, attack: 0.032, release: 0.08 })
    s.tone(0.092, 0.06, 650, 817, 0.17, { attack: 0.02, release: 0.031 })
  }],
  throw_whoosh: [0.37, s => {
    s.noise(0, 0.34, 1, { low: 280, high: 4200, attack: 0.15, release: 0.17 })
    s.tone(0.098, 0.26, 620, 140, 0.22, { attack: 0.07, release: 0.13 })
  }],
  hit_soft: [0.27, s => {
    s.impact(0, 0.8, 85)
    s.paper(0.014, 0.21, 0.53)
  }],
  hit_hard: [0.43, s => {
    s.impact(0, 0.91, 145)
    s.modes(0.008, 0.40, 0.73, [[390, 1, 12], [841, 0.64, 22], [1194, 0.3, 34]])
    s.tone(0.02, 0.21, 620, 310, 0.4, { mod: 0.20, decay: 15 })
  }],
  boing: [0.88, s => s.tone(0, 0.86, 220, 128, 1, { mod: 0.22, ratio: 2.6, vibrato: 0.28, decay: 3.8 })],
  slide_whistle_down: [0.77, s => whistle(s, 0, 0.76, 1568, 295, 1)],
  slide_whistle_up: [0.72, s => whistle(s, 0, 0.71, 400, 1790, 1)],
  slap: [0.22, s => {
    clap(s, 0, 1)
    s.impact(0.01, 0.44, 185)
  }],
  squash: [0.63, s => {
    s.tone(0, 0.4, 235, 48, 0.93, { mod: 0.15, decay: 6 })
    s.noise(0, 0.55, 0.77, { low: 170, high: 1500, pulse: 23, decay: 5 })
    s.tone(0.19, 0.39, 480, 125, 0.39, { mod: 0.22, decay: 7 })
  }],
  stars: [1.5, s => {
    for (const [t, hz] of [[0.08, 1770], [0.29, 2020], [0.57, 1530], [0.94, 2320], [1.34, 1910]]) {
      whistle(s, t, 0.16, hz * 0.88, hz * 1.14, 0.68)
      s.bell(t + 0.035, hz, 0.28, 0.27)
    }
  }, true],
  fantasy_sting: [1.64, s => {
    s.noise(0, 0.49, 0.76, { low: 1450, high: 9000, attack: 0.47, release: 0.023 })
    s.noise(0.15, 0.34, 0.38, { low: 4300, high: 11300, attack: 0.32, release: 0.015 })
    s.tone(0.47, 1.16, 84, 38, 1.10, { decay: 3.5, mod: 0.15 })
    s.impact(0.47, 0.82, 105)
    for (const midi of [48, 55, 60, 63]) {
      const hz = note(midi)
      s.tone(0.47, 0.92, hz * 1.018, hz, 0.33, { attack: 0.036, release: 0.28, mod: 0.22, ratio: 1, decay: 2 })
    }
    s.noise(0.47, 1, 0.43, { low: 1600, high: 11800, decay: 5 })
  }],
  slowmo_in: [0.86, s => {
    s.noise(0, 0.8, 0.81, { low: 185, high: 3500, attack: 0.28, release: 0.43 })
    s.tone(0.13, 0.72, 560, 64, 0.61, { mod: 0.14, attack: 0.17, release: 0.27 })
  }],
  slowmo_out: [0.74, s => {
    s.noise(0, 0.71, 0.89, { low: 580, high: 6800, attack: 0.46, release: 0.18 })
    s.tone(0, 0.69, 71, 1170, 0.54, { mod: 0.14, attack: 0.25, release: 0.15 })
  }],
  crowd_gasp: [1.28, s => crowd(s, 'gasp')],
  crowd_cheer: [1.72, s => {
    crowd(s, 'cheer')
    whistle(s, 0.39, 0.41, 1290, 2200, 0.23)
    for (let i = 0; i < 20; i++) clap(s, s.range(0.19, 1.58), s.range(0.08, 0.23))
  }],
  applause: [2.18, s => {
    for (let i = 0; i < 84; i++) {
      const t = s.range(0, 2.04)
      clap(s, t, s.range(0.32, 0.87) * edge(t, 2.08, 0.23, 0.35))
    }
  }],
  crowd_boo: [1.88, s => crowd(s, 'boo')],
  cha_ching: [1.08, s => {
    s.impact(0, 0.5, 222)
    s.metal(0.06, 770, 0.44, 0.18)
    s.bell(0.16, 1568, 0.88, 0.9)
    s.bell(0.25, 2093, 0.7, 0.79)
    spinningCoin(s, 0.26, 1135, 0.35, 5)
  }],
  complaint_alarm: [1.02, s => {
    for (const t of [0, 0.49]) {
      s.tone(t, 0.47, 660, 1120, 1, { mod: 0.18, ratio: 2, attack: 0.018, release: 0.075 })
    }
  }],
  success: [1.18, s => {
    for (const [t, midi] of [[0, 72], [0.15, 76], [0.31, 79]]) s.bell(t, note(midi), 0.75, 0.85)
  }],
  fail: [1.38, s => {
    for (const [t, midi, dur] of [[0, 60, 0.22], [0.23, 58, 0.22], [0.47, 56, 0.23], [0.72, 53, 0.64]]) {
      const hz = note(midi)
      s.tone(t, dur, hz, hz * (t > 0.7 ? 0.72 : 0.97), 0.85, {
        attack: 0.034, release: dur * 0.48, mod: 0.26, ratio: 1, tremolo: 0.22, vibrato: 0.032,
      })
    }
  }],
  ending_jingle: [5.25, s => {
    const beat = 0.34
    const melody = [[0, 72], [0.5, 76], [1, 79], [2, 81], [3, 79], [4, 74], [4.5, 77],
      [5, 81], [6, 84], [7, 83], [8, 82], [8.5, 81], [9, 79], [10, 77], [11, 74], [12, 76], [12.5, 79], [13, 84]]
    for (const [b, midi] of melody) s.bell(b * beat, note(midi), 0.42, b === 13 ? 0.82 : 0.44)
    const chords = [[48, 55, 59, 64], [50, 57, 60, 65], [43, 53, 59, 64], [48, 55, 60, 64]]
    for (let i = 0; i < chords.length; i++) {
      for (const b of (i === 3 ? [0, 1] : [0, 1.5, 3])) {
        for (const midi of chords[i]) electricPiano(s, (i * 4 + b) * beat, i === 3 ? 0.82 : 0.48, midi, 0.17)
      }
    }
    for (let b = 0; b < 13; b += 0.5) {
      s.noise(b * beat, 0.095, b % 1 ? 0.16 : 0.075, { low: 4200, high: 10500, decay: 21 })
    }
  }],
  queue_chime: [1.25, s => queueNotes(s, true), false, 0.44],
  ticket_print: [0.84, s => {
    beep(s, 0.01, 1180, 0.065, 0.57)
    s.noise(0.13, 0.5, 0.98, { low: 460, high: 4500, pulse: 146, attack: 0.019, release: 0.037 })
    s.tone(0.14, 0.48, 380, 400, 0.38, { attack: 0.026, mod: 0.28, ratio: 3 })
    s.paper(0.41, 0.23, 0.38)
    s.impact(0.655, 0.67, 231)
    s.metal(0.662, 721, 0.20, 0.095)
  }],
  count_done_beep: [0.105, s => countDone(s, 0.004)],
  counter_alarm: [1.45, s => {
    billCounter(s, 0.66, true)
    for (const t of [0.75, 0.97, 1.19]) beep(s, t, 2130, 0.12, 0.83)
  }],
  coin_counter: [3, s => {
    s.roomNoise(0.56, 140, 2000)
    s.layer(0, s.duration, t => 0.11 * sine(116 * t + 0.1 * sine(72 * t)))
    for (let t = 0.007; t < s.duration; t += s.range(0.011, 0.042)) {
      s.metal(t, s.range(720, 2380), s.range(0.17, 0.59), s.range(0.038, 0.11))
    }
    for (const t of [0.29, 0.86, 1.61, 2.34, 2.91]) {
      s.noise(t, 0.21, 0.67, { low: 930, high: 6500, pulse: 63, decay: 12 })
    }
  }, true],
  dot_matrix: [1.44, s => {
    printerLine(s, 0.055, 1.2, 538, 0.54)
    s.impact(1.267, 0.4, 223)
    s.paper(1.28, 0.145, 0.43)
  }],
  rubber_band: [0.19, s => {
    s.noise(0.015, 0.063, 0.86, { low: 630, high: 4700, attack: 0.001, decay: 75 })
    s.tone(0.016, 0.12, 317, 95, 0.67, { attack: 0.002, decay: 38 })
  }],
  bill_strap: [0.60, s => {
    s.paper(0.006, 0.19, 0.37)
    s.noise(0.154, 0.218, 0.98, { low: 1400, high: 6300, pulse: 51, attack: 0.039, release: 0.07 })
    s.paper(0.328, 0.246, 0.71, 23)
  }],
  supervisor_beep: [0.98, s => {
    beep(s, 0.018, 1240, 0.061, 0.8)
    beep(s, 0.106, 1680, 0.088, 0.88)
    chairCasters(s, 0.26, 0.69, 0.69)
  }],
  atm_key: [0.08, s => beep(s, 0)],
  atm_card_out: [1.5, s => {
    for (const t of [0.09, 0.38, 0.67]) beep(s, t, 1570, 0.135)
  }, true],
  atm_cash: [1.55, s => {
    s.tone(0.016, 0.2, 83, 187, 0.38, { mod: 0.2, ratio: 4 })
    s.tone(0.163, 0.99, 183, 176, 0.33, { mod: 0.18, ratio: 5, tremolo: 0.28 })
    for (let t = 0.18; t < 1.13; t += s.range(0.045, 0.063)) {
      s.noise(t, 0.04, 0.73, { low: 370, high: 4500, decay: 43 })
      s.modes(t, 0.048, 0.27, [[370, 0.72, 61], [696, 0.39, 76]])
    }
    s.paper(1, 0.2, 0.61)
    s.impact(1.25, 0.79, 175)
    s.metal(1.261, 499, 0.43, 0.17)
  }],
  desk_phone_ring: [3.38, s => {
    for (const t of [0.03, 0.37, 2.16, 2.5]) {
      const dur = 0.27
      s.layer(t, dur, x => {
        const trill = 0.5 + 0.5 * sine(23 * x)
        return edge(x, dur, 0.012, 0.027) * (0.75 * sine(715 * x) * trill +
          0.59 * sine(928 * x) * (1 - trill) + 0.08 * sine(1856 * x))
      })
    }
  }],
  phone_dial: [1.12, s => {
    s.impact(0.01, 0.36, 238)
    s.noise(0.048, 0.158, 0.39, { low: 370, high: 3300, decay: 15 })
    for (const [t, a, b] of [[0.28, 715, 1254], [0.46, 803, 1360], [0.60, 752, 1492], [0.78, 870, 1305]]) {
      beep(s, t, a, 0.09, 0.46)
      beep(s, t, b, 0.09, 0.53)
    }
  }],
  phone_hangup: [0.29, s => {
    s.impact(0.026, 0.92, 171)
    s.modes(0.036, 0.12, 0.53, [[620, 0.75, 59], [1270, 0.36, 71]])
    s.noise(0.091, 0.053, 0.48, { low: 400, high: 3150, decay: 73 })
  }],
  microwave_hum: [2.5, s => {
    s.roomNoise(0.69, 52, 1250)
    s.layer(0, s.duration, t => {
      const motor = 0.32 * sine(60 * t) + 0.15 * sine(120 * t) + 0.068 * sine(180 * t)
      return motor * (0.92 + 0.08 * sine(24 * t))
    })
  }, true],
  microwave_ding: [1.35, s => {
    s.metal(0.016, 890, 0.42, 0.055)
    s.bell(0.019, 1668, 1, 1.29)
  }],
  chew: [1.08, s => {
    for (const [t, hz, gain] of [[0.04, 290, 0.76], [0.36, 231, 0.64], [0.71, 270, 0.51]]) {
      s.noise(t, 0.24, gain, { low: 360, high: 2250, attack: 0.019, release: 0.09, pulse: 23 })
      s.tone(t + 0.023, 0.14, hz, hz * 0.48, gain * 0.29, { mod: 0.17, decay: 18 })
      s.noise(t + 0.105, 0.07, gain * 0.47, { low: 690, high: 4200, decay: 32 })
    }
  }, false, 0.58],
  cracker_crunch: [0.51, s => {
    for (let t = 0.01; t < 0.36; t += s.range(0.013, 0.061)) {
      s.noise(t, s.range(0.02, 0.056), s.range(0.5, 1) * (1 - t * 2.3), {
        low: 730, high: 8600, attack: 0.001, decay: 70,
      })
    }
    s.noise(0.032, 0.13, 0.64, { low: 190, high: 2150, decay: 21 })
  }],
  stomach_growl: [1.04, s => {
    s.noise(0.02, 0.98, 0.79, { low: 54, high: 540, pulse: 11.7, attack: 0.15, release: 0.24 })
    for (const [t, dur, a, b] of [[0.06, 0.39, 77, 46], [0.36, 0.32, 86, 56], [0.61, 0.32, 71, 38]]) {
      s.tone(t, dur, a, b, 0.4, { attack: 0.075, release: 0.11, mod: 0.3, ratio: 2.17, tremolo: 0.47 })
    }
  }],
  drawer_open: [0.87, s => {
    s.impact(0.021, 0.33, 125)
    drawerSlide(s, 0.09, 0.50, 0.83)
    s.impact(0.57, 0.68, 108)
    for (const t of [0.18, 0.31, 0.54, 0.58, 0.64]) s.metal(t, s.range(450, 1060), 0.18, 0.105)
  }],
  water_dispenser: [1.23, s => {
    s.noise(0, 1.1, 0.51, { low: 210, high: 1800, attack: 0.09, release: 0.2, pulse: 14 })
    for (const [t, hz] of [[0.12, 142], [0.31, 205], [0.51, 162], [0.75, 229], [0.89, 188]]) {
      s.tone(t, 0.20, hz * 0.72, hz * 1.9, 0.7, { attack: 0.017, decay: 21, mod: 0.22 })
      s.noise(t + 0.034, 0.11, 0.41, { low: 370, high: 3150, decay: 27 })
    }
  }],
  newspaper: [1.18, s => {
    s.paper(0.013, 0.32, 0.58, 16)
    s.paper(0.24, 0.69, 0.83, 9)
    for (const t of [0.29, 0.36, 0.46, 0.52, 0.61, 0.75]) {
      s.paper(t, s.range(0.08, 0.19), s.range(0.31, 0.62), 31)
    }
    s.noise(0.86, 0.22, 0.48, { low: 330, high: 4400, attack: 0.025, decay: 15 })
  }],
  pen_scribble: [0.8, s => {
    for (const [t, dur] of [[0.01, 0.13], [0.14, 0.12], [0.29, 0.19], [0.48, 0.09], [0.61, 0.16]]) {
      s.noise(t, dur, s.range(0.56, 1), { low: 940, high: 4700, attack: 0.017, release: 0.031, pulse: 37 })
      s.noise(t + 0.01, dur * 0.74, 0.22, { low: 240, high: 1600, pulse: 49 })
    }
  }, false, 0.5],
  walkie_talkie: [0.55, s => {
    s.noise(0.013, 0.29, 1, { low: 460, high: 3700, attack: 0.004, release: 0.025, pulse: 41, depth: 0.24 })
    beep(s, 0.332, 1540, 0.09, 0.74)
    s.noise(0.421, 0.071, 0.54, { low: 710, high: 3400, decay: 56 })
  }],
  police_siren_far: [3.15, s => {
    const dur = 3.05
    let phase = 0
    s.layer(0, dur, t => {
      const sweep = sine(1.22 * t)
      const pitch = 655 + 166 * sweep / (0.32 + Math.abs(sweep))
      phase += pitch / s.rate
      return edge(t, dur, 1.12, 0.64) * (sine(phase) + 0.15 * sine(2 * phase))
    })
    s.noise(0, dur, 0.2, { low: 94, high: 910, attack: 1.03, release: 0.66 })
  }, false, 0.36],
  alarm_bell: [2, s => {
    s.roomNoise(0.39, 430, 4700)
    for (let strike = 0; strike < 54; strike++) {
      s.metal(strike / 27, 794 + 19 * sine(strike / 9), 0.75 + 0.16 * sine(strike / 6), 0.10)
    }
    s.layer(0, s.duration, t => 0.17 * sine(120 * t + 0.23 * sine(60 * t)))
  }, true],
  cell_alert: [3, s => {
    for (const [t, dur] of [[0.02, 0.43], [0.58, 0.43], [1.14, 0.43], [1.72, 1.13]]) {
      s.tone(t, dur, 655, 909, 0.71, { mod: 0.19, ratio: 2, attack: 0.025, release: 0.042, tremolo: 0.26 })
      s.tone(t + 0.018, dur - 0.018, 824, 1160, 0.53, { mod: 0.14, ratio: 2, attack: 0.025, release: 0.04 })
    }
  }],
  garbage_truck: [5.95, s => {
    // Opening phrase of Für Elise, through a small outdoor loudspeaker.
    const melody = [[0, 76], [1, 75], [2, 76], [3, 75], [4, 76], [5, 71], [6, 74], [7, 72], [8, 69],
      [10, 60], [11, 64], [12, 69], [13, 71], [15, 64], [16, 68], [17, 71], [18, 72]]
    const beat = 0.272
    for (const [step, midi] of melody) {
      const t = 0.22 + step * beat
      const hz = note(midi) * s.range(0.996, 1.009)
      const gain = 0.48 + 0.28 * sine((step + 2) / 48)
      s.modes(t, step === 18 ? 0.81 : 0.47, gain, [[hz, 1, 6], [hz * 2.006, 0.18, 12], [hz * 3, 0.075, 19]], 0.013)
      s.tone(t + 0.072, 0.31, hz, hz, gain * 0.14, { decay: 10, attack: 0.018 })
    }
    s.noise(0, s.duration, 0.14, { low: 140, high: 850, attack: 0.49, release: 0.47 })
  }, false, 0.43],
  footsteps_leather: [0.9, s => {
    for (const [t, gain] of [[0.026, 0.61], [0.52, 0.9]]) {
      s.impact(t, gain, 105)
      s.modes(t + 0.019, 0.17, gain * 0.42, [[438, 0.61, 25], [723, 0.31, 40]])
      s.noise(t + 0.063, 0.19, gain * 0.71, { low: 710, high: 4400, attack: 0.013, decay: 19 })
      s.noise(t + 0.093, 0.17, gain * 0.19, { low: 390, high: 1700, decay: 15 })
    }
  }],
  chair_roll: [0.88, s => chairCasters(s, 0.019, 0.83, 1)],
  plastic_bag: [0.94, s => {
    s.noise(0.01, 0.90, 0.45, { low: 920, high: 9700, attack: 0.10, release: 0.18, pulse: 19 })
    for (let t = 0.04; t < 0.84; t += s.range(0.022, 0.096)) {
      s.noise(t, s.range(0.032, 0.09), s.range(0.35, 0.92), {
        low: 1450, high: 8900, pulse: 83, attack: 0.005, decay: 23,
      })
    }
  }],
  cup_stab: [0.26, s => {
    s.noise(0.016, 0.08, 0.41, { low: 980, high: 6500, attack: 0.022, release: 0.034 })
    s.impact(0.086, 0.63, 189)
    s.modes(0.086, 0.13, 0.53, [[397, 0.84, 51], [932, 0.39, 71]])
  }],
  slurp: [0.99, s => {
    s.noise(0.011, 0.9, 0.87, { low: 430, high: 3200, pulse: 16.6, attack: 0.13, release: 0.19 })
    for (const [t, hz] of [[0.18, 230], [0.34, 344], [0.49, 259], [0.63, 418], [0.76, 311]]) {
      s.tone(t, 0.19, hz, hz * 0.64, 0.28, { attack: 0.019, decay: 15, mod: 0.34 })
      s.noise(t, 0.15, 0.24, { low: 1050, high: 5800, decay: 15 })
    }
  }],
  crowd_murmur: [2, s => {
    s.roomNoise(0.38, 340, 1850)
    const formants = [OO, EH, OH, AH]
    for (let i = 0; i < 21; i++) {
      const t = s.range(0, s.duration)
      const dur = s.range(0.13, 0.42)
      const pitch = s.range(92, 203)
      s.vowel(t, dur, pitch, pitch * s.range(0.83, 1.19), s.range(0.16, 0.46), formants[i % formants.length])
      s.noise(t, dur * 0.72, 0.18, { low: 850, high: 2700, release: 0.085 })
    }
  }, true],
  coin_spill: [1.48, s => {
    s.paper(0.023, 0.21, 0.46)
    s.impact(0.18, 0.46, 147)
    for (let i = 0; i < 34; i++) {
      const t = 0.16 + s.random() ** 1.8 * 0.79
      const pitch = s.range(780, 2510)
      const gain = s.range(0.20, 0.60) * (1.1 - t * 0.62)
      spinningCoin(s, t, pitch, gain, Math.floor(s.range(1, 5)))
    }
    s.metal(1.16, 1270, 0.17, 0.22)
  }],
  paper_slide: [0.54, s => {
    s.paper(0, 0.47, 0.78)
    s.noise(0.045, 0.39, 0.68, { low: 320, high: 1850, attack: 0.072, release: 0.12, pulse: 17 })
    s.paper(0.34, 0.14, 0.29, 29)
  }],
  thud_body: [0.66, s => {
    s.noise(0.014, 0.28, 0.78, { low: 220, high: 2400, attack: 0.053, release: 0.08 })
    s.tone(0.19, 0.24, 94, 48, 1, { attack: 0.009, decay: 23 })
    s.noise(0.19, 0.21, 0.83, { low: 82, high: 990, attack: 0.01, decay: 32 })
    s.paper(0.34, 0.26, 0.38, 13)
  }],
  siren_stop: [0.44, s => {
    s.tone(0.007, 0.34, 792, 360, 0.84, { attack: 0.013, release: 0.03, mod: 0.10, decay: 4.8 })
    s.noise(0.306, 0.084, 0.25, { low: 240, high: 1800, decay: 38 })
  }],
  amb_lobby: [6, s => {
    const dur = s.duration
    s.roomNoise(0.51, 43, 420)
    s.roomNoise(0.17, 270, 1230)
    s.layer(0, dur, t => (0.041 * sine(60 * t) + 0.018 * sine(120 * t)) *
      (0.93 + 0.07 * sine(2 * t / dur)))
    for (const t of [0.63, 0.73, 0.82, 0.91, 4.53, 4.64, 4.78]) keypadTap(s, t, 0.043, true)
    s.noise(2.68, 0.73, 0.083, { low: 120, high: 650, attack: 0.13, release: 0.14 })
    billFeed(s, 2.8, 0.53, 0.15, true)
    s.paper(1.64, 0.34, 0.066)
    s.paper(5.39, 0.31, 0.054)
  }, true],
  amb_street: [6, s => {
    s.roomNoise(0.7, 35, 480)
    s.roomNoise(0.23, 450, 2000)
    for (const [t, dur, pitch, gain] of [[0.6, 2.63, 115, 0.25], [2.83, 2.3, 149, 0.22], [5.12, 2.45, 126, 0.31]]) {
      let phase = 0
      s.layer(t, dur, x => {
        const near = 1 / (1 + ((x / dur - 0.44) * 5.8) ** 2)
        const hz = pitch * (1 + 0.16 * (1 - 2 * x / dur)) + 8 * sine(x * 1.2)
        phase += hz / s.rate
        const engine = sine(phase + 0.24 * sine(phase * 2)) + 0.25 * sine(phase * 0.5)
        return gain * engine * near * edge(x, dur, 0.49, 0.56)
      })
      s.noise(t, dur, gain * 0.75, { low: 105, high: 930, attack: dur * 0.37, release: dur * 0.5, pulse: 39 })
    }
  }, true],
  amb_crowd_angry: [6, s => {
    s.roomNoise(0.35, 100, 850)
    for (let i = 0; i < 37; i++) {
      const pitch = s.range(88, 218)
      s.vowel(s.range(0, s.duration), s.range(0.28, 0.87), pitch, pitch * s.range(0.73, 1.10),
        s.range(0.21, 0.48), [OH, AH, EH, OO][i % 4])
    }
    for (const t of [0.21, 1.95, 2.71, 3.8, 5.43]) s.noise(t, 0.21, 0.22, { low: 450, high: 2200, pulse: 24 })
  }, true],
}

// 亂丟亂砸的撞擊、人聲、環境音另外放一個檔
const late = mayhemSounds({ clap, whistle, spinningCoin, edge, OH, OO, AH, EH })
// 荒唐事件用的：滅火器噴氣（循環）、羊叫
Object.assign(late, {
  spray_hiss: [0.8, s => s.noise(0, 0.8, 1, { low: 1700, high: 9800, attack: 0.001, release: 0.001, pulse: 41, depth: 0.18 }), true, 0.45],
  goat_bleat: [0.66, s => { for (let i = 0; i < 6; i++) s.vowel(0.01 + i * 0.09, 0.13, 455 - i * 9, 440 - i * 12, 1, i % 2 ? AH : EH) }, false, 0.6],
  // 金庫裡的歌聲（自己編的調子，人聲故意走音）和打呼
  karaoke: [5.92, s => { [60, 64, 67, 69, 67, 64, 62, 60].forEach((m, i) => { const t = i * 0.74, hz = note(m - 7) * (1 + 0.035 * Math.sin(i * 2.3)); electricPiano(s, t, 0.7, m - 12, 0.5); electricPiano(s, t + 0.37, 0.35, m - 5, 0.3); s.noise(t + 0.37, 0.09, 0.2, { low: 2400, high: 8000, decay: 40 }); s.vowel(t, 0.66, hz * 0.94, hz * 1.03, 0.9, [OH, AH, OO, AH][i % 4]) }) }, true, 0.7],
  snore: [3.2, s => { s.noise(0.1, 1.1, 0.8, { low: 120, high: 900, attack: 0.5, release: 0.2, pulse: 27 }); s.vowel(0.2, 0.9, 62, 74, 0.8, OO); s.noise(1.7, 1.0, 0.35, { low: 700, high: 2600, attack: 0.1, release: 0.7 }) }, true, 0.6],
})
Object.assign(sounds, late)
// 這些不擋「開始上班」：進遊戲之後在背景慢慢算（sfx.js）
export const LATE_SOUNDS = new Set(Object.keys(late))

export const SOUND_NAMES = Object.freeze(Object.keys(sounds))

export const MUSIC_PITCH = Object.freeze({ piano: 60, bass: 36 })
const music = {
  piano: [1.15, s => electricPiano(s, 0, 1.15, MUSIC_PITCH.piano, 1)],
  bass: [0.68, s => {
    const hz = note(MUSIC_PITCH.bass)
    s.modes(0, 0.68, 1, [[hz, 1, 5], [hz * 2, 0.32, 7], [hz * 3, 0.16, 13], [hz * 4, 0.08, 18]])
    s.noise(0, 0.045, 0.11, { low: 260, high: 2100, decay: 71 })
  }],
  brush: [0.16, s => s.noise(0, 0.16, 1, { low: 2500, high: 10300, attack: 0.018, decay: 15 })],
  hat: [0.08, s => {
    s.noise(0, 0.08, 1, { low: 6100, high: 13200, attack: 0.003, decay: 37 })
    s.metal(0, 1855, 0.15, 0.07)
  }],
}

// These layers use lower resonances or distant sources, then interpolate to 32 kHz.
const softSpectrum = new Set([
  'amb_lobby', 'amb_street', 'amb_crowd_angry', 'crowd_gasp', 'crowd_cheer', 'crowd_boo',
  'applause', 'gate_down', 'gate_up', 'coins', 'ending_jingle',
  'queue_chime', 'microwave_hum', 'stomach_growl', 'water_dispenser', 'police_siren_far',
  'garbage_truck', 'chair_roll', 'crowd_murmur', 'thud_body', ...MAYHEM_SOFT,
])

// only：只算哪些（給 sfx.js 分兩批用）；不給就全部
export function* renderSounds(seed = 0x47554959, only = null) {
  for (const [library, definitions] of [['sfx', sounds], ['music', music]]) {
    for (const [name, [duration, build, loop, level]] of Object.entries(definitions)) {
      if (only && !only(name, library)) continue
      let soundSeed = seed
      for (const char of name) soundSeed = Math.imul(soundSeed ^ char.charCodeAt(0), 16777619)
      const rate = softSpectrum.has(name) ? SAMPLE_RATE / 2 : SAMPLE_RATE
      const sound = new Sound(duration, soundSeed, loop, rate)
      build(sound)
      yield [library, name, sound.finish(level)]
    }
  }
}
