// 音效試聽頁：舊檔和新檔並排，點了就聽。輸出是單獨的靜態資料夾，整包丟到任何網站都能開（手機也行）。
// node tools/build-sound-page.mjs [輸出資料夾=.preview/sound] [--base dea77a4] [--rec 錄音資料夾]
//   --base 拿哪個 commit 的 public/sfx 當「舊的」；--rec 裡面放 old/*.wav、new/*.wav（tools/sfx/rec-guns.mjs 錄的整段遊戲聲音）
// 每個聲音的名字和「改了什麼」在 tools/sfx/changes.json。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { SFX_NAMES } from './sfx-names.js';
import { BANK } from '../src/audio/samples/bank.js';
import { FUN } from '../src/audio/samples/fun.js';

const root = path.resolve(import.meta.dirname, '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
const base = opt('--base', 'dea77a4'), rec = opt('--rec', null), out = path.resolve(args[0] ?? path.join(root, '.preview/sound'));
const changes = JSON.parse(fs.readFileSync(path.join(root, 'tools/sfx/changes.json'), 'utf8'));
for (const d of ['old', 'new', 'rec']) fs.mkdirSync(path.join(out, d), { recursive: true });

const git = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 1 << 28 });
const table = async (file) => (await import('data:text/javascript;base64,' + git('show', `${base}:src/audio/samples/${file}`).toString('base64')));
const OLD = { ...(await table('bank.js')).BANK, ...(await table('fun.js')).FUN }, NEW = { ...BANK, ...FUN };

// 波形縮圖：60 根直條
function wave(file) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'], { maxBuffer: 1 << 27 }), n = b.length >> 2, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = b.readFloatLE(i * 4);
  const N = 60, bars = Array.from({ length: N }, (_, k) => { let p = 0; for (let i = Math.floor(k * n / N); i < Math.floor((k + 1) * n / N); i++) p = Math.max(p, Math.abs(x[i])); return Math.max(1, Math.round(p * 24)); });
  return { sec: n / 8000, d: bars.map((h, i) => `M${i * 2 + 1} ${13 - h / 2}v${h}`).join('') };
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const button = (dir, f, i, gain, label) => { const w = wave(path.join(out, dir, f)); return `<button class="${dir}" data-src="${dir}/${f}" data-gain="${gain}" aria-label="${esc(label)}"><svg viewBox="0 0 120 26" aria-hidden="true"><path d="${w.d}"/></svg><span>${i}　${w.sec.toFixed(w.sec < 10 ? 2 : 1)} 秒</span></button>`; };

let rows = '', group = '', count = 0;
for (const c of changes) {
  const name = c.name, info = SFX_NAMES[name] ?? [c.title ?? name], side = (dir, spec, get) => {
    if (!spec) return `<div class="side"><h4>${dir === 'old' ? '舊的' : '新的'}</h4><p class="none">${esc(dir === 'old' ? c.none ?? '原本沒有這個聲音' : '拿掉了')}</p></div>`;
    for (const f of spec.files) fs.writeFileSync(path.join(out, dir, f + '.mp3'), get(f));
    return `<div class="side"><h4>${dir === 'old' ? '舊的' : '新的'}${spec.files.length > 1 ? `<button class="all" data-all>連著聽</button>` : ''}</h4>${spec.files.map((f, i) => button(dir, f + '.mp3', i + 1, spec.gain ?? 1, `${info[0]} ${dir === 'old' ? '舊' : '新'} ${i + 1}`)).join('')}</div>`;
  };
  if (c.group !== group) { group = c.group; rows += `<h2>${esc(group)}</h2>`; }
  rows += `<article><h3>${esc(c.title ?? info[0])} <code>${name}</code></h3><p>${esc(c.now)}</p><div class="pair">${side('old', c.oldName === null ? null : OLD[c.oldName ?? name], (f) => git('show', `${base}:public/sfx/${f}.mp3`))}${side('new', NEW[name], (f) => fs.readFileSync(path.join(root, 'public/sfx', f + '.mp3')))}</div></article>`; count++;
}
// 整段錄音：真的在遊戲裡錄的
let whole = '';
if (rec) {
  const TITLE = { hits: ['開五槍，打到木頭、金屬、玻璃、布、磁磚', 0], shot: ['手槍一發', 1], rapid: ['手槍連開 8 發', 2], boom: ['霰彈槍一發', 3], booms: ['霰彈槍兩發（中間上膛）', 4], reload: ['空槍、退硬幣捲、塞硬幣捲、拉滑套', 5], longan: ['塞兩顆桂圓乾、上膛', 6], far: ['10 公尺外有人開槍', 7], show: ['開槍、換彈、再開槍打到四種東西', -1] };
  const has = (d, k) => fs.existsSync(path.join(rec, d, k + '.wav')), keys = Object.keys(TITLE).filter((k) => has('new', k)).sort((a, b) => TITLE[a][1] - TITLE[b][1]);
  for (const k of keys) {
    const one = (d) => { if (!has(d, k)) return `<div class="side"><h4>${d === 'old' ? '舊的' : '新的'}</h4><p class="none">舊版沒有這些聲音</p></div>`; const f = `${d}-${k}.mp3`; execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(rec, d, k + '.wav'), '-c:a', 'libmp3lame', '-b:a', '128k', path.join(out, 'rec', f)]); return `<div class="side"><h4>${d === 'old' ? '舊的' : '新的'}</h4>${button('rec', f, '整段', 1, `${TITLE[k][0]} ${d === 'old' ? '舊' : '新'}`).replace('class="rec"', `class="${d}"`)}</div>`; };
    whole += `<article><h3>${TITLE[k][0]}</h3><div class="pair">${one('old')}${one('new')}</div></article>`;
  }
  if (whole) whole = `<h2>遊戲裡錄下來的整段</h2><p class="lead">這幾段是遊戲實際送到喇叭的聲音，有回音、遠近和左右。戴耳機聽得出方向。</p>${whole}`;
}

fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html>
<html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>桂圓銀行音效：舊的和新的</title><link rel="icon" href="data:,">
<style>
:root{color-scheme:light;font:100%/1.5 system-ui,"Noto Sans TC",sans-serif;color:#17241d;background:#f3f5f1}
body{margin:0 auto;max-width:52rem;padding:0 1rem 5rem}
h1{font-size:1.4rem;margin:1.2rem 0 .3rem}h2{font-size:1.1rem;margin:2rem 0 .4rem}h3{font-size:1rem;margin:0}h4{font-size:.85rem;margin:0 0 .35rem;color:#4c5c53;display:flex;align-items:center;justify-content:space-between;min-height:2.75rem}
p{margin:.2rem 0 .5rem;color:#4c5c53;font-size:.92rem}code{font-size:.78rem;color:#67766d;font-weight:400}
article{background:#fff;border-radius:.6rem;padding:.8rem .9rem;margin:.6rem 0}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:.8rem}
button{font:inherit;display:block;width:100%;min-height:2.75rem;margin:0 0 .4rem;padding:.3rem .5rem;border:1px solid #aebdb3;border-radius:.5rem;background:#fff;color:inherit;text-align:left;touch-action:manipulation;cursor:pointer}
button svg{display:block;width:100%;height:1.6rem}button path{stroke:#8a9a90;stroke-width:1.3}button span{font-size:.78rem;color:#4c5c53}
button.new{border-color:#14573b}button.new path{stroke:#14573b}
button.on{background:#14573b;border-color:#14573b}button.on path{stroke:#fff}button.on span,button.all.on{color:#fff}
button.all{width:auto;margin:0;padding:0 .8rem;font-size:.85rem}.none{padding:.6rem 0;margin:0}
:focus-visible{outline:3px solid #2a8a63;outline-offset:2px}
</style></head><body>
<h1>桂圓銀行音效：舊的和新的</h1>
<p>點一下就播，再點一下停。同一個聲音有好幾個版本，遊戲裡每次會換一個，「連著聽」照順序播完。</p>
${whole}${rows}
<script>
const ctx = new (window.AudioContext || window.webkitAudioContext)(), cache = new Map(); let cur = null, turn = 0;
const load = (u) => cache.get(u) ?? cache.set(u, fetch(u).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).catch((e) => { cache.delete(u); throw e; })).get(u);
const stop = () => { turn++; if (cur) { cur.src.onended = null; cur.src.stop(); cur.btn.classList.remove('on'); cur.done?.(); cur = null; } document.querySelectorAll('.all.on').forEach((b) => b.classList.remove('on')); };
async function play(btn) { const mine = turn, buf = await load(btn.dataset.src); if (mine !== turn) return; return new Promise((done) => { const src = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = +btn.dataset.gain; src.buffer = buf; src.connect(g).connect(ctx.destination); btn.classList.add('on'); cur = { src, btn, done }; src.onended = () => { btn.classList.remove('on'); cur = null; done(); }; src.start(); }); }
document.addEventListener('click', async (e) => { const b = e.target.closest('button'); if (!b) return; ctx.resume(); const was = b.classList.contains('on'); stop(); if (was) return;
  if ('all' in b.dataset) { b.classList.add('on'); const mine = turn; for (const x of b.closest('.side').querySelectorAll('[data-src]')) { if (mine !== turn) return; await play(x); await new Promise((r) => setTimeout(r, 180)); } if (mine === turn) b.classList.remove('on'); } else play(b); });
</script></body></html>`);
const size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? size(path.join(d, f.name)) : fs.statSync(path.join(d, f.name)).size), 0);
console.log(`${count} 個聲音，${(size(out) / 1048576).toFixed(1)} MB：${out}`);
