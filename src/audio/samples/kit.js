// 槍聲分層和混音規則，跟錄音一起延後載入（不在首屏）。
// 一聲槍響＝近的爆聲（wp_shot／wp_boom，有遠近左右）＋機件聲＋大廳回音。每層各自挑變化版，連開不會每一聲都一樣。
// 做法照一般射擊遊戲：回音同時只留一條，新的一槍進來舊的就收掉，連開才不會糊成一片；
// 開槍那一下把別的音效、環境音和音樂壓低一下再放回來（說話那一路不壓）。有人在講話時回音自己小一半。

// tail：[哪個回音, 音量]；mech：[哪個機件聲, 音量, 慢幾秒]；duck：[別的聲音壓到幾成, 停幾秒, 回來多快（時間常數，秒）]
const KIT = {
  wp_shot: { tail: ['wp_tail', 1.1], mech: ['wp_mech', 0.3, 0.05], duck: [0.36, 0.09, 0.12] },
  wp_boom: { tail: ['wp_tail_big', 1.2], duck: [0.24, 0.16, 0.2] },
}

export function attachKit(audio, ctx, buses, samples) {
  const ear = ctx.listener
  let seed = 20261225
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647 // 不動到遊戲的 Math.random（固定種子的測試才重現得出來）
  const node = (output, value = 1) => { const n = ctx.createGain(); n.gain.value = value; n.connect(output); return n }
  // 一般音效先經過 hush 再到音效總音量；槍和子彈打到東西的聲音（表裡寫 dry）直接進總音量，不會被自己壓到
  const hush = node(buses.sfx), hushBed = node(buses.voiceDuck)
  for (const bus of [buses.ambience, buses.music]) { bus.disconnect(); bus.connect(hushBed) }
  buses.hush = hush
  let ringing = null, quietUntil = 0, floor = 1

  const layer = (name, output, volume, delay = 0) => {
    const entry = samples.get(name)
    if (!entry) return null
    let i = Math.floor(random() * entry.clips.length)
    if (i === entry.last) i = (i + 1) % entry.clips.length
    entry.last = i
    const { buffer, offset } = entry.clips[i], source = ctx.createBufferSource(), gain = node(output, volume * entry.gain)
    source.buffer = buffer
    source.playbackRate.value = 1 + entry.vary * (2 * random() - 1)
    source.connect(gain)
    source.onended = () => { source.disconnect(); gain.disconnect(); if (ringing?.source === source) ringing = null }
    source.start(ctx.currentTime + delay, offset)
    return { source, gain }
  }

  const duck = (to, holdSec, back) => {
    const now = ctx.currentTime
    if (now < quietUntil) to = Math.min(to, floor) // 連開：維持比較低的那一個，不要忽大忽小
    floor = to
    quietUntil = now + holdSec
    for (const { gain } of [hush, hushBed]) {
      const from = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(from, now)
      gain.linearRampToValueAtTime(to, now + 0.006)
      gain.setTargetAtTime(1, quietUntil, back)
    }
  }

  // 引擎播完「近的那一層」之後，這裡補其他層
  const play = audio.play
  audio.play = (name, opts = {}) => {
    const handle = play.call(audio, name, opts), kit = KIT[name]
    if (kit && ctx.state === 'running' && samples.has(name)) blast(kit, opts)
    return handle
  }
  function blast(kit, { at, volume = 1 }) {
    const d = at && ear.positionX ? Math.hypot(at.x - ear.positionX.value, at.y - ear.positionY.value, at.z - ear.positionZ.value) : 0
    const close = Math.min(1, 1.5 / Math.max(d, 0.01))
    duck(1 - (1 - kit.duck[0]) * Math.min(1, close * 2), kit.duck[1], kit.duck[2])
    if (kit.mech && d < 4) layer(kit.mech[0], buses.sfx, volume * kit.mech[1], kit.mech[2])
    if (ringing) {
      const { source, gain } = ringing, now = ctx.currentTime
      gain.gain.setTargetAtTime(0, now, 0.035)
      source.stop(now + 0.25)
    }
    // 回音是整個大廳在響：離得遠只小一點，所以遠處的槍聽起來回音比較多。走 voiceDuck：有人講話就自己小聲
    ringing = layer(kit.tail[0], buses.voiceDuck, volume * kit.tail[1] * buses.sfx.gain.value / (1 + d / 12))
  }
}
