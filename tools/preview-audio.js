import { GameAudio, SOUND_NAMES } from '../src/audio/sfx.js'

const audio = new GameAudio()
const unlock = document.querySelector('#unlock')
const status = document.querySelector('#status')
const music = document.querySelector('#music')
const tension = document.querySelector('#tension')
const tensionValue = document.querySelector('#tension-value')
const soundGroups = document.querySelector('#sound-groups')
const groups = [
  ['叫號/機器', [
    'dingdong', 'queue_chime', 'number_beep', 'ticket_print', 'counting_machine',
    'count_done_beep', 'counter_alarm', 'coin_counter', 'passbook_printer', 'dot_matrix',
  ]],
  ['櫃檯', [
    'stamp', 'stamp_face', 'keyboard', 'cash_drawer', 'coins', 'coin_single', 'coin_spill',
    'paper', 'paper_flutter', 'paper_slide', 'rubber_band', 'bill_strap', 'supervisor_beep',
    'drawer_open', 'pen_scribble',
  ]],
  ['ATM/大門', [
    'atm_key', 'atm_card_out', 'atm_cash', 'door_chime', 'gate_down', 'gate_up', 'amb_street',
  ]],
  ['電話/警察', [
    'phone_buzz', 'phone_notify', 'desk_phone_ring', 'phone_dial', 'phone_hangup',
    'walkie_talkie', 'police_siren_far', 'alarm_bell', 'cell_alert', 'siren_stop',
  ]],
  ['後面茶水間', [
    'microwave_hum', 'microwave_ding', 'chew', 'cracker_crunch', 'stomach_growl',
    'water_dispenser', 'newspaper', 'plastic_bag', 'cup_stab', 'slurp',
  ]],
  ['人群', [
    'amb_lobby', 'crowd_murmur', 'amb_crowd_angry', 'crowd_gasp', 'crowd_boo',
    'footstep', 'footsteps_leather', 'chair_roll', 'thud_body', 'garbage_truck',
  ]],
]
const loops = new Set([
  'amb_lobby', 'amb_street', 'amb_crowd_angry', 'stars', 'coin_counter',
  'atm_card_out', 'microwave_hum', 'alarm_bell', 'crowd_murmur',
])
const groupedNames = new Set(groups.flatMap(([, names]) => names))
groups.push(['(舊)遊戲音效', SOUND_NAMES.filter(name => !groupedNames.has(name))])
const playbackButtons = [music]
const refreshLoops = []
let prepared = false
let unlocking = false

function reflectContext() {
  const running = prepared && audio.ctx.state === 'running'
  unlock.disabled = running || unlocking
  for (const button of playbackButtons) button.disabled = !running
  if (prepared && !unlocking) {
    status.textContent = running ? '音訊已就緒。循環音效再按一次即可停止。' : '音訊已暫停。請重新啟用。'
  }
}

function createSoundButton(name) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = name
  button.disabled = true
  playbackButtons.push(button)
  if (loops.has(name)) {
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
  } else {
    button.addEventListener('click', () => audio.play(name))
  }
  return button
}

for (const [index, [label, names]] of groups.entries()) {
  const section = document.createElement('section')
  const heading = document.createElement('h2')
  heading.id = `sound-group-${index}`
  heading.textContent = label
  section.setAttribute('aria-labelledby', heading.id)
  const buttons = document.createElement('div')
  buttons.className = 'sounds'
  buttons.append(...names.map(createSoundButton))
  section.append(heading, buttons)
  soundGroups.append(section)
}

music.addEventListener('click', () => {
  const playing = music.getAttribute('aria-pressed') === 'true'
  audio.musicEnabled = !playing
  if (playing) audio.stopMusic()
  else audio.startMusic()
  music.setAttribute('aria-pressed', String(!playing))
  music.textContent = playing ? '播放背景音樂' : '停止背景音樂'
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
  status.textContent = prepared ? '正在恢復音訊…' : '正在合成音效…'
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
