// 一句話的每個字該在錄音的第幾秒出現。
// 有錄音：看哪幾段真的有人聲，字只在有聲音的時候往前走，停頓就停；停頓再跟句子裡的標點對齊，不會越講越歪。
// 沒有錄音（瀏覽器代唸、只有字、測試快轉）：照字數分，標點多停一下。
const HOP = 0.02, PAUSE = 0.16;
const heard = new WeakMap();

// 錄音裡的人聲：on 第一聲、off 最後一聲（秒），sum[i] 到第 i 格為止講了幾秒，gaps 中間的停頓 { v: 停頓前講了幾秒 }
export function speech(buffer) {
  let r = heard.get(buffer); if (r) return r;
  const x = buffer.getChannelData(0), w = Math.max(1, Math.round(buffer.sampleRate * HOP)), n = Math.floor(x.length / w), e = new Float32Array(n);
  let top = 0;
  for (let i = 0; i < n; i++) { let q = 0; for (let k = i * w, z = k + w; k < z; k += 4) { const a = Math.abs(x[k]); if (a > q) q = a; } e[i] = q; if (q > top) top = q; }
  const on = [...e].findIndex((q) => q > top * 0.06); let off = n - 1; while (off > 0 && e[off] <= top * 0.06) off--;
  const sum = new Float32Array(n), gaps = []; let v = 0, quiet = 0;
  for (let i = 0; i < n; i++) {
    if (i >= on && i <= off && e[i] > top * 0.06) { if (quiet * HOP >= PAUSE) gaps.push({ v, len: quiet * HOP }); quiet = 0; v += HOP; } else if (i > on) quiet++;
    sum[i] = v;
  }
  heard.set(buffer, r = { on: Math.max(0, on) * HOP, off: (off + 1) * HOP, total: v, sum, gaps });
  return r;
}

// 每個字唸起來多長。（小聲）這種註記不唸；（叮咚）是蓋掉的髒話，算兩個字
function weigh(text) {
  const w = new Float32Array(text.length), stop = new Uint8Array(text.length); let inside = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '（') { if (text.startsWith('（叮咚）', i)) { w[i + 1] = w[i + 2] = 1; i += 3; continue; } inside = true; }
    if (!inside) { if (/[\u3400-\u9fff\u3100-\u312f0-9]/.test(c)) w[i] = 1; else if (/[A-Z]/.test(c)) w[i] = 0.8; else if (/[a-z]/i.test(c)) w[i] = 0.4; else if (/[，、。！？；：…,.!?—～]/.test(c)) stop[i] = /[。！？!?…]/.test(c) ? 2 : 1; }
    if (c === '）') inside = false;
  }
  return { w, stop };
}

export function marks(text, seconds, buffer) {
  const { w, stop } = weigh(text), N = text.length, at = new Float32Array(N), before = new Float32Array(N); let W = 0, last = -1;
  for (let i = 0; i < N; i++) { before[i] = W; W += w[i]; if (w[i]) last = i; }
  if (last < 0) return at; // 只有（肚子叫）：整句直接出來
  if (!buffer) {
    let t = 0; for (let i = 0; i < N; i++) { at[i] = t; t += w[i] + (stop[i] && i < last && !stop[i + 1] ? stop[i] * 0.9 : 0); }
    for (let i = 0; i < N; i++) at[i] *= seconds * 0.95 / t;
    return at;
  }
  const S = speech(buffer); if (!S.total) return at;
  // 停頓對標點：照順序，每個停頓找最近的標點（差太多就不對）
  const pins = [[0, 0]]; let from = 0;
  for (const g of S.gaps) {
    const want = g.v / S.total * W; let best = -1, d = Math.max(1.6, W * 0.12);
    for (let i = from; i < last; i++) if (stop[i] && !stop[i + 1] && Math.abs(before[i] - want) < d) { d = Math.abs(before[i] - want); best = i; }
    if (best >= 0 && before[best] > pins.at(-1)[0]) { pins.push([before[best], g.v]); from = best + 1; }
  }
  pins.push([W, S.total]);
  let p = 1, k = 0;
  for (let i = 0; i <= last; i++) {
    while (p < pins.length - 1 && before[i] > pins[p][0]) p++;
    if (w[i] && p < pins.length - 1 && before[i] === pins[p][0]) p++; // 停頓後的第一個字：等他再開口
    const [w0, v0] = pins[p - 1], [w1, v1] = pins[p], v = v0 + (v1 - v0) * (before[i] - w0) / Math.max(0.01, w1 - w0);
    while (k < S.sum.length - 1 && S.sum[k] < v + (w[i] ? HOP / 2 : 0)) k++;
    at[i] = i && !w[i] ? Math.max(at[i - 1], Math.min(k * HOP, at[i - 1] + 0.3)) : k * HOP;
  }
  for (let i = 0; i <= last; i++) at[i] = Math.max(at[i], S.on); // 句首的「……」（小聲）也等他出聲
  if (last > 0) at[last] = Math.max(at[last], S.off - 0.2); // 最後一個字和句尾的標點跟著聲音收
  for (let i = last + 1; i < N; i++) at[i] = Math.max(at[last], S.off - 0.06);
  for (let i = N - 2; i >= 0; i--) at[i] = Math.min(at[i], at[i + 1]);
  return at;
}

// 現在該露出幾個字。畫面一格一格更新，平均晚半格，所以早半格多一點（early，director.js 照這一格的長度給）
export function typed(line) {
  const m = line.marks, t = line.pos < 0 ? -1 : (line.pos ?? 0) + (line.early ?? 0); if (!m) return 0;
  let n = 0; while (n < m.length && m[n] <= t) n++;
  return n;
}
