// 音效試聽頁（npm run dev 之後開 /tools/sfx-audition.html）。舊的用現有合成程式現算，新的讀 bank.js／fun.js。
import { SAMPLES } from '../src/audio/samples/index.js'
import { SOUND_NAMES, SAMPLE_RATE, renderSounds } from '../src/audio/sfx-synthesis.js'
import { SFX_NAMES, LISTEN_FIRST } from './sfx-names.js'

const $ = id => document.getElementById(id)
const KEY = 'guiyuan.sfx-bad'
const store = { get() { try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* 無痕模式 */ } } }
const bad = new Set(store.get())
const label = name => SFX_NAMES[name]?.[0] ?? SAMPLES[name]?.label ?? name
const category = name => SFX_NAMES[name]?.[1] ?? '其他'
const LOOP_START = 0.1
let ctx, playing, again
const clips = new Map(), synth = new Map(), turn = new Map()

function context() {
  ctx ??= new (window.AudioContext ?? window.webkitAudioContext)()
  ctx.resume()
  return ctx
}
function stop() {
  playing?.source.stop(); playing?.button.classList.remove('on'); playing = null
}
function oldBuffer(name) {
  if (!synth.has(name)) for (const [, n, samples] of renderSounds(undefined, (n, lib) => lib === 'sfx' && n === name)) {
    const buffer = ctx.createBuffer(1, samples.length, SAMPLE_RATE)
    buffer.getChannelData(0).set(samples); synth.set(n, buffer)
  }
  return synth.get(name)
}
function newBuffer(file) {
  if (!clips.has(file)) {
    const job = fetch(`${import.meta.env.BASE_URL}sfx/${file}.mp3`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer() }).then(b => ctx.decodeAudioData(b))
    job.catch(() => clips.delete(file)); clips.set(file, job)
  }
  return clips.get(file)
}
async function play(name, which, button) {
  context()
  const same = playing?.button === button
  stop()
  const spec = SAMPLES[name]
  if (same && spec?.loop) return // 循環音：再按一次就停
  let index = which
  if (which === 'new') { index = ((turn.get(name) ?? -1) + 1) % spec.files.length; turn.set(name, index) }
  const title = `${label(name)}：${which === 'old' ? '舊' : `新 ${index + 1}`}`
  $('status').textContent = `${title}…`
  try {
    const buffer = which === 'old' ? oldBuffer(name) : await newBuffer(spec.files[index])
    stop()
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = buffer
    gain.gain.value = 0.8 * (which === 'old' ? 1 : spec.gain ?? 1)
    if (spec?.loop) {
      source.loop = true
      if (which !== 'old' && typeof spec.loop === 'number') { source.loopStart = LOOP_START; source.loopEnd = LOOP_START + spec.loop }
    }
    source.connect(gain).connect(ctx.destination); source.start()
    const mine = playing = { source, button }
    button.classList.add('on')
    source.onended = () => { button.classList.remove('on'); if (playing === mine) playing = null }
    $('status').textContent = `${title}（${buffer.duration.toFixed(2)} 秒${spec?.loop ? '，循環，再按一次停' : ''}）`
    again = () => { stop(); play(name, which === 'new' ? index : which, button) }
    $('again').disabled = false
  } catch { $('status').textContent = `${title}：載不到` }
}
function key(text, cls, go) {
  const b = document.createElement('button')
  b.type = 'button'; b.textContent = text; b.className = cls; b.onclick = () => go(b)
  return b
}
function count() { $('copy').textContent = `複製清單（${bad.size}）` }
function row(name) {
  const spec = SAMPLES[name], el = document.createElement('div')
  el.className = 'row'; el.dataset.name = name; el.classList.toggle('bad', bad.has(name))
  const top = document.createElement('div'); top.className = 'top'
  const title = document.createElement('b'); title.textContent = label(name)
  const code = document.createElement('code'); code.textContent = name
  const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = !spec ? '沿用舊的合成音' : !SOUND_NAMES.includes(name) ? '新加的' : spec.synth ? '重做的合成音' : ''
  const wrap = document.createElement('label'), box = document.createElement('input')
  box.type = 'checkbox'; box.checked = bad.has(name)
  box.onchange = () => { bad[box.checked ? 'add' : 'delete'](name); store.set([...bad]); count(); for (const same of document.querySelectorAll(`[data-name="${name}"]`)) { same.classList.toggle('bad', box.checked); same.querySelector('input').checked = box.checked } }
  wrap.append(box, '不像'); top.append(title, code, tag, wrap)
  const btns = document.createElement('div'); btns.className = 'btns'
  if (SOUND_NAMES.includes(name)) btns.append(key('舊', '', b => play(name, 'old', b)))
  if (spec) {
    btns.append(key('新', 'new', b => play(name, 'new', b)))
    if (spec.files.length > 1) spec.files.forEach((_, i) => btns.append(key(String(i + 1), '', b => play(name, i, b))))
  }
  el.append(top, btns)
  return el
}
function draw() {
  const cat = $('cat').value, show = $('show').value, list = $('list')
  list.replaceChildren()
  const groups = new Map()
  const first = LISTEN_FIRST.filter(name => SAMPLES[name] && (show !== 'bad' || bad.has(name)))
  if (!cat && first.length) groups.set('先聽這幾個', first)
  for (const name of new Set([...Object.keys(SFX_NAMES), ...SOUND_NAMES])) {
    if (cat && category(name) !== cat) continue
    if (show === 'new' && !SAMPLES[name]) continue
    if (show === 'bad' && !bad.has(name)) continue
    if (!groups.has(category(name))) groups.set(category(name), [])
    groups.get(category(name)).push(name)
  }
  for (const [title, names] of groups) {
    const h = document.createElement('h2'); h.textContent = `${title}（${names.length}）`
    list.append(h, ...names.map(row))
  }
  if (!groups.size) list.textContent = '這裡沒有東西'
}
const cats = [...new Set([...Object.keys(SFX_NAMES), ...SOUND_NAMES].map(category))]
$('cat').append(new Option('全部分類', ''), ...cats.map(c => new Option(c, c)))
$('cat').onchange = $('show').onchange = draw
$('stop').onclick = stop
$('again').onclick = () => again?.()
// iPhone 開 http 網址時沒有 navigator.clipboard：用舊的 execCommand('copy')。一定要在按下去的當下做，前面不能先等別的
function copyNow(text) {
  const t = document.createElement('textarea')
  t.value = text; t.readOnly = true // readOnly：手機不會跳出鍵盤
  t.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;font-size:16px' // 小於 16px，iPhone 會把畫面放大
  document.body.append(t)
  t.focus({ preventScroll: true }); t.select(); t.setSelectionRange(0, text.length)
  let ok = false
  try { ok = document.execCommand('copy') } catch { /* 不支援 */ }
  t.remove()
  return ok
}
$('copy').onclick = async () => {
  const text = bad.size ? `不像的音效：\n${[...bad].map(n => `- ${label(n)}（${n}）`).join('\n')}` : '每個都可以', out = $('out')
  let ok = false
  if (navigator.clipboard) ok = await navigator.clipboard.writeText(text).then(() => true, () => false)
  if (!ok) ok = copyNow(text)
  out.hidden = ok
  if (!ok) { out.value = text; out.focus(); out.select() }
  $('status').textContent = ok ? '清單複製好了，貼給我就行' : '這個瀏覽器不能自動複製，請從框裡手動複製'
}
count(); draw()
