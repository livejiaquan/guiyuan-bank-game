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

  finish() {
    let peak = 0
    for (const sample of this.samples) peak = Math.max(peak, Math.abs(sample))
    const scale = 0.8 / (peak || 1)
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

function counting(s, overdrive) {
  const run = overdrive ? 1.88 : 1.27
  s.tone(0, 0.19, 87, 172, 0.32, { mod: 0.09, ratio: 6 })
  s.tone(0.12, run - 0.09, 172, overdrive ? 630 : 181, 0.28, {
    attack: 0.045, mod: 0.16, ratio: 6, tremolo: 0.2,
  })
  s.noise(0.06, run, 0.2, { low: 170, high: 2000, pulse: 26 })
  for (let t = 0.11; t < run; t += 1 / (25 + (overdrive ? 9 * t * t : 0))) {
    s.paper(t + s.range(-0.002, 0.002), s.range(0.017, 0.028), s.range(0.48, 0.81))
    s.noise(t, 0.012, 0.19, { low: 1200, high: 8200, decay: 90 })
  }
  if (overdrive) {
    s.impact(1.91, 0.95, 260)
    s.tone(1.92, 0.19, 490, 115, 0.48, { mod: 0.2, decay: 15 })
    for (let i = 0; i < 16; i++) s.paper(s.range(1.97, 2.33), s.range(0.06, 0.16), s.range(0.12, 0.31), 30)
  } else {
    s.impact(1.28, 0.28, 210)
  }
}

function shutter(s, down) {
  const run = down ? 2.52 : 2.04
  s.tone(0, 0.24, 56, 116, 0.35, { mod: 0.18, ratio: 3 })
  s.tone(0.16, run - 0.15, 115, down ? 105 : 124, 0.31, {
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

const sounds = {
  dingdong: [1.6, s => {
    s.bell(0, note(88), 0.94)
    s.bell(0.37, note(84))
  }],
  number_beep: [0.108, s => s.tone(0, 0.098, 2020, 2020, 1, { mod: 0.08, release: 0.017 })],
  counting_machine: [1.44, s => counting(s, false)],
  counting_machine_overdrive: [2.5, s => counting(s, true)],
  stamp: [0.47, s => {
    s.impact(0.012, 0.35, 172)
    s.paper(0.03, 0.08, 0.19)
    s.impact(0.24, 1, 133)
    s.noise(0.24, 0.071, 0.42, { low: 540, high: 4100, decay: 52 })
    s.paper(0.37, 0.075, 0.17)
  }],
  stamp_face: [0.49, s => {
    s.impact(0.012, 0.26, 158)
    s.noise(0.18, 0.21, 0.75, { low: 260, high: 1300, pulse: 31, decay: 9 })
    s.tone(0.195, 0.23, 420, 85, 0.78, { mod: 0.24, decay: 12 })
    s.tone(0.32, 0.09, 320, 565, 0.28, { mod: 0.14, decay: 8 })
  }],
  gate_down: [2.8, s => shutter(s, true)],
  gate_up: [2.23, s => shutter(s, false)],
  passbook_printer: [2.12, s => {
    s.paper(0, 0.15, 0.35)
    s.impact(0.075, 0.32, 208)
    for (const t of [0.18, 0.61, 1.05, 1.48]) {
      s.tone(t, 0.30, 305, 356, 0.32, { mod: 0.30, ratio: 3, tremolo: 0.27 })
      s.noise(t, 0.27, 0.63, { low: 700, high: 6700, pulse: 124 })
      for (let j = 0; j < 8; j++) {
        s.noise(t + j * 0.033, s.range(0.012, 0.028), s.range(0.22, 0.58), { low: 980, high: 8100 })
      }
      s.tone(t + 0.31, 0.088, 325, 169, 0.33, { mod: 0.20 })
    }
    s.tone(1.87, 0.17, 265, 210, 0.35, { mod: 0.23, ratio: 4 })
    s.paper(1.88, 0.2, 0.49, 35)
  }],
  keyboard: [0.65, s => {
    for (const t of [0, 0.081, 0.152, 0.26, 0.35, 0.49]) {
      s.modes(t, 0.08, s.range(0.62, 1), [[s.range(560, 910), 0.75, 59], [1640, 0.4, 88]])
      s.noise(t, 0.051, 0.66, { low: 950, high: 7600, decay: 65 })
      s.noise(t + 0.037, 0.043, 0.31, { low: 550, high: 5300, decay: 62 })
    }
  }],
  cash_drawer: [0.97, s => {
    s.impact(0, 0.52, 160)
    s.noise(0.055, 0.42, 0.56, { low: 170, high: 4200, pulse: 25, attack: 0.06, release: 0.10 })
    s.metal(0.20, 500, 0.29, 0.16)
    s.impact(0.46, 0.72, 119)
    s.bell(0.39, 1660, 0.57, 0.57)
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
  phone_buzz: [0.87, s => {
    for (const t of [0, 0.43]) {
      s.tone(t, 0.31, 136, 149, 0.65, { mod: 0.14, ratio: 5, tremolo: 0.12, attack: 0.025, release: 0.065 })
      s.noise(t, 0.30, 0.36, { low: 160, high: 2900, pulse: 146, attack: 0.038, release: 0.06 })
    }
  }],
  phone_notify: [0.46, s => {
    s.tone(0, 0.17, 915, 955, 0.8, { mod: 0.13, decay: 8 })
    s.bell(0.125, 1270, 0.7, 0.32)
  }],
  door_chime: [1.48, s => {
    for (const [t, midi, gain] of [[0, 79, 0.75], [0.16, 83, 0.78], [0.36, 86, 0.9], [0.58, 84, 0.69]]) {
      s.bell(t, note(midi), gain, 0.88)
    }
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
  amb_lobby: [9, s => {
    const dur = s.duration
    s.roomNoise(0.52, 60, 410)
    s.roomNoise(0.28, 280, 1300)
    s.layer(0, dur, t => (0.042 * sine(60 * t) + 0.027 * sine(120 * t)) *
      (0.90 + 0.10 * sine(3 * t / dur)))
    for (let i = 0; i < 25; i++) {
      const pitch = s.range(103, 185)
      s.vowel(s.range(0, dur), s.range(0.16, 0.60), pitch, pitch * s.range(0.85, 1.13), 0.16, [OH, EH, OO][i % 3])
    }
    for (const t of [1.69, 2.22, 7.62, 8.14]) {
      s.tone(t, 0.17, 96, 66, 0.085, { attack: 0.023, decay: 22 })
      s.noise(t, 0.19, 0.13, { low: 92, high: 720, decay: 15 })
    }
  }, true],
  amb_street: [10, s => {
    s.roomNoise(0.7, 35, 480)
    s.roomNoise(0.23, 450, 2000)
    for (const [t, dur, pitch, gain] of [[0.85, 2.63, 115, 0.25], [4.5, 2.3, 149, 0.22], [8.65, 2.45, 126, 0.31]]) {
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
  amb_crowd_angry: [7.5, s => {
    s.roomNoise(0.35, 100, 850)
    for (let i = 0; i < 46; i++) {
      const pitch = s.range(88, 218)
      s.vowel(s.range(0, s.duration), s.range(0.28, 0.87), pitch, pitch * s.range(0.73, 1.10),
        s.range(0.21, 0.48), [OH, AH, EH, OO][i % 4])
    }
    for (const t of [0.21, 2.5, 3.31, 4.7, 6.8]) s.noise(t, 0.21, 0.22, { low: 450, high: 2200, pulse: 24 })
  }, true],
}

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
])

export function* renderSounds(seed = 0x47554959) {
  for (const [library, definitions] of [['sfx', sounds], ['music', music]]) {
    for (const [name, [duration, build, loop]] of Object.entries(definitions)) {
      let soundSeed = seed
      for (const char of name) soundSeed = Math.imul(soundSeed ^ char.charCodeAt(0), 16777619)
      const rate = softSpectrum.has(name) ? SAMPLE_RATE / 2 : SAMPLE_RATE
      const sound = new Sound(duration, soundSeed, loop, rate)
      build(sound)
      yield [library, name, sound.finish()]
    }
  }
}
