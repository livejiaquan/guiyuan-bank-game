// 聲音有沒有真的觸發的證明（沒有人耳聽過，只證明「有播、播了哪幾個、多長、多大聲」）。
// node tools/sound-report.mjs [baseUrl=http://localhost:5304/] [--out 報告.md]
// 做法：在真的遊戲裡把每一種東西丟到人的頭／身體／腳、丟到各種材質、撞倒紅龍、連續命中，
// 每一項記下那段時間內 audio.play() 實際被叫到的聲音（名稱、音量、速度），
// 再用同一份聲音（有錄音用錄音，沒有用合成）把那幾層疊起來，算出長度、峰值、RMS（混音前、不含距離衰減和總線壓縮）。
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { renderSounds, SAMPLE_RATE } from '../src/audio/sfx-synthesis.js';
import { BANK } from '../src/audio/samples/bank.js';
import { FUN } from '../src/audio/samples/fun.js';
import { KINDS as THROWN } from '../src/game/mayhem/kinds.js';
globalThis.location ??= { search: '' }; globalThis.matchMedia ??= () => ({ matches: false });
const { OBJECT, SURFACE, DRIVE } = await import('../src/audio/impacts.js');

const base = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://localhost:5304/';
const outAt = process.argv.indexOf('--out');
const outFile = outAt > 0 ? process.argv[outAt + 1] : null;

const buffers = new Map();
for (const [lib, name, samples] of renderSounds()) if (lib === 'sfx') buffers.set(name, samples);
// 有錄音的換成錄音（第一個變化版），跟遊戲裡聽到的一致
let recorded = 0;
for (const [name, spec] of Object.entries({ ...BANK, ...FUN })) {
  const file = new URL(`../public/sfx/${spec.files[0]}.mp3`, import.meta.url).pathname;
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 });
  buffers.set(name, new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + (pcm.length & ~3))).map((v) => v * (spec.gain ?? 1))); recorded++;
}

// 把同一個事件觸發的幾層疊起來（照音量、速度；detune 併進速度）
function mix(plays, raw = false, distance = false) {
  let len = 0;
  const parts = plays.map((p) => {
    const buf = buffers.get(p.name); if (!buf) return null;
    const rate = p.rate * 2 ** ((p.detune ?? 0) / 1200), start = Math.round((p.dt ?? 0) * SAMPLE_RATE), n = Math.floor(buf.length / rate);
    len = Math.max(len, start + n);
    return { buf, rate, start, n, vol: p.volume * (distance ? p.near ?? 1 : 1) };
  }).filter(Boolean);
  if (!parts.length) return null;
  const out = new Float32Array(len);
  if (raw) { for (const { buf, rate, start, n, vol } of parts) for (let i = 0; i < n; i++) out[start + i] += (buf[Math.floor(i * rate)] ?? 0) * vol; return out; }
  for (const { buf, rate, start, n, vol } of parts) for (let i = 0; i < n; i++) out[start + i] += (buf[Math.floor(i * rate)] ?? 0) * vol;
  let peak = 0, e = 0;
  for (const v of out) { peak = Math.max(peak, Math.abs(v)); e += v * v; }
  const db = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-inf');
  return { sec: (len / SAMPLE_RATE).toFixed(2), peak: db(peak), rms: db(Math.sqrt(e / len)) };
}

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
const errors = [];
page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) errors.push(e.message); });
await page.goto(base + '?shot=play&quality=low', { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__game?.shift, null, { timeout: 90000 });
await new Promise((r) => setTimeout(r, 1500));

const setup = await page.evaluate(async () => {
  const g = window.__game, s = g.shift;
  try { await g.audio.unlock(); await g.audio.lateReady; await g.audio.samplesReady; } catch { /* 沒有聲音裝置也照跑，只是不會真的出聲 */ }
  // 記下每一次真的叫到 audio.play 的聲音
  window.__plays = [];
  const orig = g.audio.play.bind(g.audio);
  // 真的有排進 Web Audio 的才算（沒有 buffer 或 context 沒在跑，引擎回的是靜音把手，上面有 setVolume）
  g.audio.play = (name, opts = {}) => { const h = orig(name, opts); if (!h.setVolume) { const P = g.player.pos, a = opts.at, d = a ? Math.hypot(a.x - P.x, (a.y ?? 1.6) - 1.62, a.z - P.z) : 0; window.__plays.push({ name, volume: +(opts.volume ?? 1).toFixed(3), rate: +(opts.rate ?? 1).toFixed(3), detune: Math.round(opts.detune ?? 0), t: s.react.mayhem.clock, near: +(d > 1.5 ? 1.5 / d : 1).toFixed(3) }); } return h; };
  // 報告只看聲音：不要讓警察中途把這一班結束
  s.police.incident = () => {}; s.police.call = () => {}; s.police.hit = () => {};
  g.advance(1);
  return { ctx: g.audio.ctx?.state ?? 'none', world: s.react.mayhem.world.count, posts: s.react.mayhem.breakables.posts.length };
});

// 一項測試：站哪、丟什麼、瞄哪。zone 有給就直接從旁邊丟到那個部位（繞過自動瞄準頭）
const shot = (o) => page.evaluate((o2) => {
  const g = window.__game, s = g.shift, P = g.player, m = s.react.mayhem, V = P.pos.constructor;
  const Obj = Object.getPrototypeOf(g.scene.constructor);
  s.projectiles.clear(); g.advance(0.3);
  let target = o2.look, cust = null;
  if (o2.person) {
    const arch = o2.arch ?? 'uncle';
    if (!s.svc?.arrived || s._arch !== arch || m.bodies.busy(s.svc.customer.person) || s.svc.customer.state !== 'at_window') { s.debugArch(arch, { fragile: !!o2.fragile }); s._arch = arch; g.advance(3.5); } // 等上一位走開，不然會先打到他
    const c = s.svc?.customer; if (!c) return { error: '叫不到客人' };
    cust = c;
    // 上一位（可能還倒在窗口前）請到旁邊，不然丟出去會先打到他
    for (const o of s.crowd.list) if (o !== c && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 1.6) { o.path = []; o.pos.set(o.pos.x + 9, 0, -30); }
    s.refreshTargets();
    m.streak = 0; m.streakT = 0;
    const h = c.person.getHeadPosition(new V());
    target = [h.x, o2.zone === 'body' ? 1.05 : o2.zone === 'legs' ? 0.35 : h.y, h.z];
  }
  P.pos.set(o2.stand?.[0] ?? 0, 0, o2.stand?.[1] ?? 1.05);
  const dx = target[0] - P.pos.x, dz = target[2] - P.pos.z;
  P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(target[1] - 1.62, Math.max(0.05, Math.hypot(dx, dz)));
  g.advance(0.05);
  const t0 = m.clock, n0 = window.__plays.length;
  for (let i = 0; i < (o2.times ?? 1); i++) {
    if ((o2.zone && o2.zone !== 'head') || o2.direct) {
      // 從大廳那一側平平地丟向那個高度（櫃檯這一側被檯面擋住）
      // 頭：從櫃檯這一側、他面前 0.6 公尺直接丟（不經過自動瞄準，確定打到的是這個人）
      const front = !o2.zone || o2.zone === 'head';
      const from = new V(target[0], target[1] + 0.05, target[2] + (front ? 0.6 : -0.7)), dir = new V(0, 0, front ? -1 : 1);
      s.projectiles.throw(m.meshFor(o2.kind) ?? new Obj(), from, dir, { kind: o2.kind, speed: 11 }).v.y = 0.6;
    } else {
      if (o2.kind !== 'ticket') s.held = { kind: o2.kind, mesh: new Obj() };
      P.onAction('throw');
    }
    g.advance(o2.gap ?? 0.5);
  }
  g.advance(o2.after ?? 1.6);
  // 只看亂丟亂砸這邊排出去的聲音（m.sound.log），並核對它們都真的進了 audio.play
  const mine = m.sound.log.filter((e) => e.t >= t0 - 0.002).map((e) => ({ ...e, dt: +(e.t - t0).toFixed(2) })); // log 有上限會往前擠，所以用時間切
  const real = window.__plays.slice(n0);
  const ok = mine.every((e) => real.some((p) => p.name === e.name && Math.abs(p.volume - e.volume) < 0.002));
  return { plays: mine, others: real.length - mine.length, ok, fragile: cust ? s.react.isFragileCust(cust) : null };
}, o);

const KINDS = ['ticket', 'dm', 'pen', 'passbook', 'stamp', 'calculator', 'folder', 'vouchers', 'bento', 'coinbag', 'orange'];
const tests = [];
for (const kind of KINDS) tests.push({ group: '砸到人（頭）', label: kind, kind, person: true, zone: 'head' });
for (const kind of ['ticket', 'passbook', 'stamp', 'coinbag']) tests.push({ group: '砸到人（身體）', label: kind, kind, person: true, zone: 'body' });
for (const kind of ['pen', 'stamp']) tests.push({ group: '砸到人（腳）', label: kind, kind, person: true, zone: 'legs' });
tests.push({ group: '砸到人（外送員戴安全帽）', label: 'stamp', kind: 'stamp', person: true, zone: 'head', arch: 'delivery', direct: true });
tests.push({ group: '弱勢的人（不搞笑，只有悶悶一聲）', label: 'stamp→阿嬤', kind: 'stamp', person: true, zone: 'head', arch: 'grandma', fragile: true, direct: true });
const SURF = [
  ['櫃檯玻璃', [0, 1.05], [1.5, 1.55, -0.15]], ['後牆', [0, 1.05], [0.1, 1.9, 4.6]], ['自己的螢幕', [0, 1.6], [0.62, 1.42, 0.3]],
  ['大廳地板', [0, -4], [0, 0, -7]], ['沙發', [0, -6.5], [0, 0.45, -9.8]], ['櫃檯正面', [0, -4], [0.75, 0.6, -0.56]],
  ['紅龍柱', [-0.1, -4.6], [-0.8, 0.6, -2.6]], ['大門玻璃', [0, -9], [3.2, 1.6, -14]],
];
for (const [name, stand, look] of SURF) for (const kind of ['ticket', 'stamp', 'calculator', 'coinbag', 'bento']) tests.push({ group: `砸到東西：${name}`, label: kind, kind, stand, look, after: 2.2 });
tests.push({ group: '連續命中（六下，同一個人）', label: 'passbook ×6', kind: 'passbook', person: true, zone: 'head', times: 6, gap: 0.55, after: 3, arch: 'rich' });

const rows = [];
for (const t of tests) {
  const r = await shot(t);
  if (r.error) { rows.push({ t, error: r.error }); continue; }
  rows.push({ t, r, m: mix(r.plays) });
}
// 壓力測試：站在大廳，2.8 秒內對著人堆和紅龍連丟 8 樣重的東西，記下這段時間所有進 audio.play 的聲音（含腳步、環境音、旁人反應）
const stress = await page.evaluate(() => {
  const g = window.__game, s = g.shift, P = g.player, m = s.react.mayhem, V = P.pos.constructor, Obj = Object.getPrototypeOf(g.scene.constructor);
  s.projectiles.clear(); g.advance(2);
  P.pos.set(0.4, 0, -4.4);
  const heads = s.crowd.list.filter((c) => c.pos.z < -5 && c.pos.z > -11).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)).slice(0, 5).map((c) => c.person.getHeadPosition(new V()));
  const targets = [...heads.map((h) => [h.x, h.y, h.z]), [-0.8, 0.6, -2.6], [0.8, 0.6, -2.6], [0, 1.2, -9.8]];
  const kinds = ['coinbag', 'stamp', 'bento', 'calculator', 'folder', 'vouchers', 'orange', 'coinbag'];
  const t0 = m.clock, n0 = window.__plays.length;
  kinds.forEach((kind, i) => {
    const t = targets[i % targets.length], dx = t[0] - P.pos.x, dz = t[2] - P.pos.z;
    P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(t[1] - 1.62, Math.max(0.05, Math.hypot(dx, dz)));
    g.advance(0.03, 1 / 30); s.held = { kind, mesh: new Obj() }; P.onAction('throw'); g.advance(0.32, 1 / 30);
  });
  g.advance(5, 1 / 30);
  return { plays: window.__plays.slice(n0).map((p) => ({ ...p, dt: +(p.t - t0).toFixed(3) })), targets: targets.length, people: heads.length, budget: m.sound.budget };
});
// 同時最多幾個聲音：每個聲音從開始到播完算一段，看最多幾段重疊
{
  const ev = [];
  for (const p of stress.plays) { const buf = buffers.get(p.name); if (!buf) continue; const d = buf.length / SAMPLE_RATE / (p.rate * 2 ** ((p.detune ?? 0) / 1200)); ev.push([p.dt, 1], [p.dt + d, -1]); }
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let n = 0; stress.maxVoices = 0; for (const [t, d] of ev) { n += d; if (n > stress.maxVoices) { stress.maxVoices = n; stress.maxAt = t; } }
}
// 最大音量：把這段時間的聲音全部疊起來，過跟遊戲一樣的總線（壓縮器 → 限幅器 → 總音量 0.85，數字照 src/audio/sfx.js），看輸出峰值。
// 算兩次：照玩家實際站的位置算距離衰減；以及完全不衰減（所有聲音都貼在耳邊，最壞情況）
{
  const db = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-inf');
  const bus = async (dry) => {
    let dryPeak = 0; for (const v of dry) dryPeak = Math.max(dryPeak, Math.abs(v));
    const wet = await page.evaluate(async ([arr, rate]) => {
      const ctx = new OfflineAudioContext(1, arr.length, rate);
      const buf = ctx.createBuffer(1, arr.length, rate); buf.getChannelData(0).set(arr);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.14;
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      const master = ctx.createGain(); master.gain.value = 0.85;
      src.connect(comp); comp.connect(lim); lim.connect(master); master.connect(ctx.destination); src.start();
      const out = (await ctx.startRendering()).getChannelData(0);
      let peak = 0, over = 0; for (const v of out) { const a = Math.abs(v); if (a > peak) peak = a; if (a > 1) over++; }
      return { peak, over, n: out.length };
    }, [Array.from(dry), SAMPLE_RATE]);
    return { dry: db(dryPeak), wet: db(wet.peak), over: wet.over, n: wet.n };
  };
  stress.real = await bus(mix(stress.plays, true, true));
  stress.worst = await bus(mix(stress.plays, true, false));
}
const amb = await page.evaluate(() => { const g = window.__game; g.advance(140, 1 / 15); return g.shift.react.mayhem.ambience.log; });
await browser.close();

// ---------- 輸出 ----------
const L = [];
L.push('# 亂丟亂砸的聲音：實際觸發紀錄', '');
L.push(`- AudioContext：${setup.ctx}（running 才代表瀏覽器真的有在出聲）；碰撞三角形 ${setup.world}、紅龍柱 ${setup.posts} 根`);
L.push('- 每一列是真的在遊戲裡丟一次之後，亂丟亂砸這套排出去、而且核對過有進 `audio.play()` 的聲音（同時間的語音、叫號、腳步等其他聲音不列）。「長度／峰值／RMS」是把那幾層照音量和速度疊起來算的（dBFS，混音前，不含距離衰減和總線壓縮）。');
L.push(`- 目前有 ${recorded} 個音效用真實錄音（取第一個變化版計算），其餘是合成音。`);
L.push('- 音質好不好聽沒有人耳驗證過，這份只能證明有觸發、不是靜音、沒有爆音。', '');
let group = '';
for (const { t, r, m, error } of rows) {
  if (t.group !== group) { group = t.group; L.push('', `## ${group}`, '', '| 丟什麼 | 這一下觸發的聲音（音量 × 速度） | 之後的餘波 | 長度 s | 峰值 dB | RMS dB |', '|---|---|---|---|---|---|'); }
  if (error) { L.push(`| ${t.label} | （失敗：${error}） | | | | |`); continue; }
  // 出手後 0.6 秒內的算「這一下」，之後的是餘波（彈第二下、硬幣落地、人倒地、爬起來）
  const head = r.plays.filter((p) => p.dt <= 0.6), tail = r.plays.filter((p) => p.dt > 0.6);
  const names = head.map((p) => `${p.name} ${p.volume}×${p.rate}`).join('、') || '（沒有聲音）';
  const after = tail.length ? [...new Set(tail.map((p) => p.name))].join('、') + `（共 ${tail.length} 聲）` : '';
  L.push(`| ${t.label}${r.fragile ? '（弱勢）' : ''}${r.ok ? '' : ' ⚠沒進 audio.play'} | ${names} | ${after} | ${m?.sec ?? '-'} | ${m?.peak ?? '-'} | ${m?.rms ?? '-'} |`);
}
// 東西 × 材質對照表（程式裡的表，不是量出來的）
{
  const fam = {};
  for (const [kind, K] of Object.entries(THROWN)) if (OBJECT[K.snd]) (fam[K.snd] ??= []).push(kind);
  const surf = Object.keys(SURFACE);
  const len = (name) => { const b = buffers.get(name); return b ? (b.length / SAMPLE_RATE).toFixed(2) : '?'; };
  L.push('', '## 東西 × 材質：會疊哪兩層', '', '一次撞擊＝東西自己的聲音＋被打到的面的聲音。格子裡是面那一層的相對音量（面的基本音量 × 這種東西敲得多響）；實際音量再乘上力道和總音量 0.8，每次隨機變速 ±10% 左右。', '',
    `| 東西的聲音（哪些東西） | 東西那一層 | ${surf.join(' | ')} |`, `|---|---|${surf.map(() => '---').join('|')}|`);
  for (const [f, kinds] of Object.entries(fam)) {
    const [names, vol] = OBJECT[f];
    L.push(`| ${f}（${kinds.join('、')}） | ${names.join('／')} ${vol} | ${surf.map((sf) => (SURFACE[sf][1] * DRIVE[f]).toFixed(2)).join(' | ')} |`);
  }
  L.push('', '| 面 | 聲音 | 長度 s |', '|---|---|---|');
  for (const [sf, [names]] of Object.entries(SURFACE)) L.push(`| ${sf} | ${names.join('、')} | ${names.map(len).join('、')} |`);
  L.push('', '| 東西 | 聲音 | 長度 s |', '|---|---|---|');
  for (const [f, [names]] of Object.entries(OBJECT)) L.push(`| ${f} | ${names.join('、')} | ${names.map(len).join('、')} |`);
}
L.push('', '## 壓力測試：2.8 秒內連丟 8 樣重的東西', '',
  `- 丟向 ${stress.people} 個人和紅龍、沙發；之後再等 5 秒。這段時間進 audio.play 的聲音共 ${stress.plays.length} 個（含腳步、環境音、旁人反應）。`,
  `- 同時最多 ${stress.maxVoices} 個聲音在響（第 ${stress.maxAt?.toFixed(2)} 秒）。引擎上限 24 個，滿了會把最舊的擠掉；亂丟亂砸這套自己的節制是 ${stress.budget} 個以上就開始丟掉小聲的。`,
  '- 輸出峰值（過跟遊戲一樣的總線：壓縮器 -10 dB／6:1 → 限幅器 -3 dB／20:1 → 總音量 0.85）：', '',
  '| 怎麼算 | 疊起來（進總線前）峰值 dBFS | 輸出峰值 dBFS | 超過 0 dBFS 的取樣 |', '|---|---|---|---|',
  `| 照玩家站的位置算距離衰減 | ${stress.real.dry} | ${stress.real.wet} | ${stress.real.over}／${stress.real.n}${stress.real.over ? '（會破音）' : '（沒有破音）'} |`,
  `| 完全不衰減（全部貼在耳邊，最壞情況） | ${stress.worst.dry} | ${stress.worst.wet} | ${stress.worst.over}／${stress.worst.n}${stress.worst.over ? '（會破音）' : '（沒有破音）'} |`);
L.push('', '## 分行環境音（放著不動 140 秒）', '', '| 什麼時候響 | 聲音 | 音量 | 次數 |', '|---|---|---|---|');
const tally = new Map();
for (const a of amb) { const k = `${a.why}|${a.name}|${a.volume}`; tally.set(k, (tally.get(k) ?? 0) + 1); }
for (const [k, n] of tally) { const [why, name, vol] = k.split('|'); L.push(`| ${why} | ${name} | ${vol} | ${n} |`); }
const silent = rows.filter((x) => !x.error && !x.r.plays.length).map((x) => `${x.t.group}/${x.t.label}`);
const clip = rows.filter((x) => x.m && +x.m.peak > 0).length;
L.push('', `合計 ${rows.length} 項：沒有聲音 ${silent.length} 項${silent.length ? `（${silent.slice(0, 8).join('、')}${silent.length > 8 ? '…' : ''}）` : ''}；疊起來峰值超過 0 dBFS 的 ${clip} 項（超過的交給總線壓縮器，見 src/audio/sfx.js）。`);
if (errors.length) L.push('', '頁面錯誤：', ...errors.map((e) => `- ${e}`));
const text = L.join('\n');
if (outFile) fs.writeFileSync(outFile, text + '\n');
console.log(text);
if (errors.length) process.exitCode = 1;
