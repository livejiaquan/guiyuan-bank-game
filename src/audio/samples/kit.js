// 槍聲分層和混音規則，跟錄音一起延後載入（不在首屏）。
// 一聲槍響＝近的爆聲（wp_shot／wp_boom，有遠近左右）＋機件聲＋大廳回音。每層各自挑變化版，連開不會每一聲都一樣。
// 做法照一般射擊遊戲：回音同時只留一條，新的一槍進來舊的就收掉，連開才不會糊成一片；
// 開槍那一下把別的音效、環境音和音樂壓低一下再放回來（說話那一路不壓）。有人在講話時回音自己小一半。

// tail：[哪個回音, 音量]；mech：[哪個機件聲, 音量, 慢幾秒]；duck：[別的聲音壓到幾成, 停幾秒, 回來多快（時間常數，秒）]；talk：有人講話時連開，第一、二、三發以後再乘多少
const KIT = {
  wp_shot: { tail: ['wp_tail', 1.1], mech: ['wp_mech', 0.3, 0.05], duck: [0.36, 0.09, 0.12], talk: [1, 0.48, 0.3] },
  wp_boom: { tail: ['wp_tail_big', 1.2], duck: [0.24, 0.16, 0.2], talk: [0.7, 0.35, 0.24] },
}

// 提示聲本來就該每次一樣，但群組洗版時每兩秒叮一次很煩：幾秒內又響，就小聲成幾倍
const AGAIN = { phone_notify: [4, 0.45], door_chime: [4, 0.5] }
const TALKING = 0.42 // 有人講話時，槍和子彈打到東西的聲音一起退到這麼大

export function attachKit(audio, ctx, buses, samples) {
  const ear = ctx.listener
  let seed = 20261225
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647 // 不動到遊戲的 Math.random（固定種子的測試才重現得出來）
  const node = (output, value = 1) => { const n = ctx.createGain(); n.gain.value = value; n.connect(output); return n }
  // 一般音效先經過 hush 再到音效總音量；槍和子彈打到東西的聲音（表裡寫 dry）走 loud，不會被自己壓到
  const hush = node(buses.sfx), hushBed = node(buses.voiceDuck)
  for (const bus of [buses.ambience, buses.music]) { bus.disconnect(); bus.connect(hushBed) }
  buses.hush = hush
  // 開槍之後才有人開口，也要讓：槍聲那一路跟著「有沒有人在講話」走，已經在響的一起退下去
  const loud = buses.loud = node(buses.sfx), update = audio.update
  let talking = false
  audio.update = (dt) => {
    update.call(audio, dt)
    const now = buses.voiceDuck.gain.value < 0.8
    if (now !== talking) loud.gain.setTargetAtTime((talking = now) ? TALKING : 1, ctx.currentTime, now ? 0.02 : 0.15)
  }
  audio.hushes = [hush, hushBed] // 量混音用（tools/sfx/mix-check.mjs）
  let ringing = null, quietUntil = 0, floor = 1, lastShot = -9, streak = 0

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
    const kit = KIT[name], again = AGAIN[name]
    if (again) {
      const now = ctx.currentTime
      if (now - (again.last ?? -99) < again[0]) opts = { ...opts, volume: (opts.volume ?? 1) * again[1] }
      again.last = now
    }
    if (kit && talking) { // 有人正在講話還一直開：一發比一發小，字才聽得到
      const now = ctx.currentTime
      streak = now - lastShot < 1.5 ? streak + 1 : 0
      lastShot = now
      opts = { ...opts, volume: (opts.volume ?? 1) * kit.talk[Math.min(streak, 2)] }
    }
    const handle = play.call(audio, name, opts)
    if (kit && ctx.state === 'running' && samples.has(name)) blast(kit, opts)
    return handle
  }
  function blast(kit, { at, volume = 1 }) {
    const d = at && ear.positionX ? Math.hypot(at.x - ear.positionX.value, at.y - ear.positionY.value, at.z - ear.positionZ.value) : 0
    const close = Math.min(1, 1.5 / Math.max(d, 0.01))
    duck(1 - (1 - kit.duck[0]) * Math.min(1, close * 2), kit.duck[1], kit.duck[2])
    if (kit.mech && d < 4) layer(kit.mech[0], loud, volume * kit.mech[1], kit.mech[2])
    if (ringing) {
      const { source, gain } = ringing, now = ctx.currentTime
      gain.gain.setTargetAtTime(0, now, 0.035)
      source.stop(now + 0.25)
    }
    // 回音是整個大廳在響：離得遠只小一點，所以遠處的槍聽起來回音比較多。走 voiceDuck：有人講話就自己小聲
    // 往槍的那一側偏：回音放正中間會把方向蓋掉，聽不出槍在左邊還是右邊
    let output = buses.voiceDuck
    if (d > 0.8 && ear.forwardX && ctx.createStereoPanner) {
      output = ctx.createStereoPanner()
      output.pan.value = 0.65 * Math.min(1, d / 3) * ((at.z - ear.positionZ.value) * ear.forwardX.value - (at.x - ear.positionX.value) * ear.forwardZ.value) / d
      output.connect(buses.voiceDuck)
      setTimeout(() => output.disconnect(), 4000)
    }
    ringing = layer(kit.tail[0], output, volume * kit.tail[1] * buses.sfx.gain.value / (1 + d / 12))
  }
}
