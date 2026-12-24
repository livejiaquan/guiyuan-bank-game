import { attachKit } from './kit.js'
// 錄音載入器：按「開始上班」之後才在背景抓 public/sfx/*.mp3。
// 抓到一個就用一個；還沒到、抓不到、解不開的，sfx.js 會自己用合成音，不會沒聲音。
import { BANK } from './bank.js'
import { FUN } from './fun.js'

export const SAMPLES = { ...BANK, ...FUN }
const LOOP_START = 0.1 // 環境音檔案開頭多留的重疊（秒）

// 載入順序：兩張表各自由前往後，交錯著抓
function order() {
  const a = Object.keys(BANK), b = Object.keys(FUN), out = new Set()
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.add(a[i])
    if (b[i]) out.add(b[i])
  }
  return [...out]
}

// 有些瀏覽器解 mp3 會在開頭留幾十毫秒空白：找到真正出聲的位置，從那裡開始播
function onset(buffer) {
  const data = buffer.getChannelData(0)
  let peak = 0
  for (const v of data) { const a = v < 0 ? -v : v; if (a > peak) peak = a }
  const limit = peak * 0.02
  let i = 0
  while (i < data.length && Math.abs(data[i]) < limit) i++
  return i === data.length ? 0 : Math.max(0, i / buffer.sampleRate - 0.002)
}

// bank：Map 音效名 → { clips: [{ buffer, offset }], gain, vary, last }；每多一個檔就叫一次 onClip(name)
export async function loadSamples(ctx, bank, onClip, audio, buses) {
  if (audio) attachKit(audio, ctx, buses, bank) // 槍聲分層、開槍時壓低別的聲音
  const base = import.meta.env.BASE_URL + 'sfx/'
  const report = { loaded: 0, failed: [] }
  const names = order()
  // 第一輪每個音效先抓一個，第二輪再補變化版
  const queue = [
    ...names.map(name => [name, SAMPLES[name].files[0]]),
    ...names.flatMap(name => SAMPLES[name].files.slice(1).map(file => [name, file])),
  ]
  const fetchOne = async ([name, file]) => {
    const response = await fetch(`${base}${file}.mp3`)
    if (!response.ok) throw new Error(`${response.status} ${file}`)
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer())
    const { gain = 1, vary = 0, loop = false, dry, roll } = SAMPLES[name]
    const clip = { buffer, offset: loop ? 0 : onset(buffer) }
    if (typeof loop === 'number') {
      clip.loopStart = LOOP_START
      clip.loopEnd = Math.min(buffer.duration, LOOP_START + loop)
    }
    const entry = bank.get(name) ?? { clips: [], gain, vary, dry, roll, last: -1 }
    entry.clips.push(clip)
    bank.set(name, entry)
    report.loaded++
    onClip?.(name)
  }
  const drain = async (list, failed) => {
    while (list.length) {
      const item = list.shift()
      try { await fetchOne(item) } catch { failed.push(item) }
    }
  }
  const retry = []
  await Promise.all(Array.from({ length: 4 }, () => drain(queue, retry)))
  if (retry.length) {
    await new Promise(resolve => setTimeout(resolve, 3000))
    await drain(retry, report.failed)
  }
  return report
}
