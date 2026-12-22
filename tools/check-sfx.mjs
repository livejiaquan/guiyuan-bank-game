import assert from 'node:assert/strict'
import { renderSounds, SAMPLE_RATE, SOUND_NAMES } from '../src/audio/sfx-synthesis.js'

const minimumRms = 0.002
const start = performance.now()
const rendered = Array.from(renderSounds())
const renderMs = performance.now() - start
let samplesRendered = 0
let effects = 0
let effectSamples = 0
const seen = new Set()

for (const [library, name, samples] of rendered) {
  const label = `${library}/${name}`
  assert(!seen.has(label), `${label} rendered more than once`)
  seen.add(label)
  assert(samples.length > 0, `${label} is empty`)
  assert(samples.length <= 6 * SAMPLE_RATE, `${label} exceeds 6 seconds`)

  let peak = 0
  let energy = 0
  for (const sample of samples) {
    assert(Number.isFinite(sample), `${label} contains a non-finite sample`)
    peak = Math.max(peak, Math.abs(sample))
    energy += sample * sample
  }
  const rms = Math.sqrt(energy / samples.length)
  assert(peak <= 1, `${label} clips (peak ${peak})`)
  assert(rms > minimumRms, `${label} is too quiet (RMS ${rms})`)
  console.log(`${label.padEnd(34)} ${(samples.length / SAMPLE_RATE).toFixed(3)} s  peak ${peak.toFixed(3)}  RMS ${rms.toFixed(3)}`)

  samplesRendered += samples.length
  if (library === 'sfx') {
    effects++
    effectSamples += samples.length
  }
}

assert.equal(effects, SOUND_NAMES.length)
for (const name of SOUND_NAMES) assert(seen.has(`sfx/${name}`), `Missing sfx/${name}`)
console.log(`${effects} effects, ${(effectSamples / SAMPLE_RATE).toFixed(3)} s. ` +
  `${rendered.length} buffers including music, ${(samplesRendered / SAMPLE_RATE).toFixed(3)} s, rendered in ${renderMs.toFixed(1)} ms.`)
