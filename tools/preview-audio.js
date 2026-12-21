import { GameAudio, SOUND_NAMES } from '../src/audio/sfx.js'

const audio = new GameAudio()
const unlock = document.querySelector('#unlock')
const status = document.querySelector('#status')
const music = document.querySelector('#music')
const tension = document.querySelector('#tension')
const tensionValue = document.querySelector('#tension-value')
const loopList = document.querySelector('#loops')
const soundList = document.querySelector('#sounds')
const playbackButtons = [music]
const refreshLoops = []
let prepared = false
let unlocking = false

function reflectContext() {
  const running = prepared && audio.ctx.state === 'running'
  unlock.disabled = running || unlocking
  for (const button of playbackButtons) button.disabled = !running
  if (prepared && !unlocking) status.textContent = running ? 'Audio ready.' : 'Audio paused. Unlock to resume.'
}

for (const name of SOUND_NAMES) {
  const looping = name.startsWith('amb_') || name === 'stars'
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = name
  button.disabled = true
  playbackButtons.push(button)
  if (looping) {
    let handle = null
    button.setAttribute('aria-pressed', 'false')
    refreshLoops.push(() => {
      if (handle && !handle.active) {
        handle = null
        button.setAttribute('aria-pressed', 'false')
      }
    })
    button.addEventListener('click', () => {
      if (handle?.active) {
        handle.stop()
        handle = null
      } else {
        handle = audio.loop(name)
      }
      button.setAttribute('aria-pressed', String(Boolean(handle?.active)))
    })
    loopList.append(button)
  } else {
    button.addEventListener('click', () => audio.play(name))
    soundList.append(button)
  }
}

music.addEventListener('click', () => {
  const playing = music.getAttribute('aria-pressed') === 'true'
  if (playing) audio.stopMusic()
  else audio.startMusic()
  music.setAttribute('aria-pressed', String(!playing))
  music.textContent = playing ? 'Start music' : 'Stop music'
})

function updateTension() {
  audio.setTension(tension.valueAsNumber / 100)
  tensionValue.value = `${tension.value}%`
}

tension.addEventListener('input', updateTension)
updateTension()

unlock.addEventListener('click', async () => {
  unlocking = true
  unlock.disabled = true
  status.textContent = prepared ? 'Resuming audio…' : 'Generating audio…'
  try {
    await audio.unlock()
    if (!prepared) audio.ctx.addEventListener('statechange', reflectContext)
    prepared = true
  } catch (error) {
    status.textContent = error.message
  } finally {
    unlocking = false
    reflectContext()
  }
})

let previous = performance.now()
function frame(time) {
  audio.update((time - previous) / 1000)
  for (const refresh of refreshLoops) refresh()
  previous = time
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
