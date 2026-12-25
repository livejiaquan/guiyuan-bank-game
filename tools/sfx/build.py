#!/usr/bin/env python3
"""把原始錄音剪、疊、修成遊戲用的 mp3，順便產生 bank.js 和 CREDITS.md。需要 numpy、scipy、ffmpeg。
用法：python tools/sfx/build.py <原始檔資料夾> [音效名...]      （不寫音效名＝全部）
配方在 tools/sfx/recipe.py。響度對齊舊的合成音（tools/sfx/synth-levels.json：每個音效最大聲 50 ms 的 RMS）。"""
from concurrent.futures import ProcessPoolExecutor
import sys, os, json, glob, subprocess, functools, urllib.parse
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly, stft, istft

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = ROOT + '/public/sfx/'
SR = 44100

@functools.lru_cache(12)
def raw(folder, key):
    hit = [p for p in glob.glob(glob.escape(folder) + '/*.*') if key.lower() in os.path.basename(p).lower() and not p.endswith('.part')]
    assert len(hit) == 1, (key, hit)
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', hit[0], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).astype(np.float64), os.path.basename(hit[0])

def filt(x, kind, hz, order=2): return sosfilt(butter(order, hz, kind, fs=SR, output='sos'), x)

def denoise(x, noise, amount):
    """光譜閘：從同一卷錄音最安靜的地方學嘶聲長相，壓低 amount（0~1），不全拿掉，留一點味道"""
    n = 1024
    if len(noise) < n * 2 or len(x) < n: return x
    prof = np.median(np.abs(stft(noise, SR, nperseg=n)[2]), axis=1, keepdims=True)
    pad = np.concatenate([np.zeros(n), x, np.zeros(n)])
    Z = stft(pad, SR, nperseg=n)[2]; mag = np.abs(Z) + 1e-12
    g = np.clip(1 - 1.8 * prof / mag, 1 - amount, 1)
    g = (np.pad(g, ((0, 0), (1, 1)), 'edge')[:, :-2] + g + np.pad(g, ((0, 0), (1, 1)), 'edge')[:, 2:]) / 3
    y = istft(Z * g, SR, nperseg=n)[1][n:n + len(x)]
    return np.pad(y, (0, len(x) - len(y)))

def quiet(x, sec=0.4):
    n = int(sec * SR); h = n // 2
    if len(x) < n * 2: return x[:0]
    c = np.cumsum(np.r_[0, x * x]); e = [(c[i + n] - c[i], i) for i in range(0, len(x) - n, h)]
    e = [q for q in e if q[0] / n > 1e-11] or e  # 數位靜音不算
    i = min(e)[1]; return x[i:i + n]

def layer(folder, src, start, dur, at=0, gain=1, rate=1, hp=None, lp=None, fin=0.002, fout=0.03, dn=0.6, snap=True, decay=None, rev=False, bend=None, used=None):
    """src：檔名片段；start、dur：從原始檔哪裡剪多長；at：疊在第幾秒；rate：變速（連音高）；snap：對準起音"""
    x, name = raw(folder, src)
    if used is not None: used.append(name)
    a = int(start * SR); y = x[a:a + int(dur * SR)].copy()
    if dn: y = denoise(y, quiet(x), dn)
    if snap:
        p = np.abs(y).max(); i = int(np.argmax(np.abs(y) > p * 0.12)); y = y[max(0, i - int(0.002 * SR)):]
    if rev: y = y[::-1]
    if bend:  # 音高一路掉（或升）到 bend 倍
        r = np.cumsum(np.geomspace(1, bend, len(y) * 3)); r = r[r < len(y) - 1]; y = np.interp(r, np.arange(len(y)), y)
    if rate != 1:
        n = int(len(y) / rate); y = np.interp(np.arange(n) * rate, np.arange(len(y)), filt(y, 'low', min(20000, 20000 / rate), 4) if rate > 1 else y)
    if hp: y = filt(y, 'high', hp)
    if lp: y = filt(y, 'low', lp)
    y /= np.abs(y).max() + 1e-9
    t = np.arange(len(y)) / SR
    if decay: y *= np.exp(-t * decay)
    f = max(1, int(fin * SR)); y[:f] *= np.linspace(0, 1, f)
    f = min(len(y), int(fout * SR)); y[len(y) - f:] *= np.linspace(1, 0, f) ** 1.5
    return np.r_[np.zeros(int(at * SR)), y * gain]

def made(fn, gain=1, at=0):
    x = fn(); return np.r_[np.zeros(int(at * SR)), x / (np.abs(x).max() + 1e-9) * gain]

def mix(parts):
    out = np.zeros(max(map(len, parts)))
    for p in parts: out[:len(p)] += p
    return out

def loud(x, sr=SR):
    n = int(0.05 * sr); c = np.cumsum(np.r_[0, x * x]); return np.sqrt((c[n:] - c[:-n]).max() / n) if len(x) > n else np.sqrt((x * x).mean())

def limit(x, ceil):
    """前瞻限幅：只壓超過的尖峰，不要削平"""
    n = int(0.004 * SR); a = np.abs(x); p = np.lib.stride_tricks.sliding_window_view(np.pad(a, (n, n)), 2 * n + 1).max(1)
    g = np.minimum(1, ceil / np.maximum(p, 1e-9)); w = np.hanning(2 * n + 3)[1:-1]; return x * np.convolve(np.pad(g, (n, n), 'edge'), w / w.sum(), 'valid')

def loop_wrap(x, sec, cross=0.5):
    """頭尾交疊成無縫的一圈，再在前後各多留 0.1 秒"""
    n, c = int(sec * SR), int(cross * SR); assert len(x) >= n + c, (len(x) / SR, sec)
    y = x[:n].copy(); k = np.sin(np.linspace(0, np.pi / 2, c)); y[:c] = y[:c] * k + x[n:n + c] * k[::-1]
    m = int(0.1 * SR); return np.r_[y[-m:], y, y[:m]]

def encode(x, path, kbps, sr):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-ar', str(sr), '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', path], input=x.astype(np.float32).tobytes(), check=True)

def make(name, folder, level):
    from recipe import RECIPE
    spec = RECIPE[name]; kbps, sr = spec.get('kbps', 80), spec.get('sr', 44100); files = {}
    for i, v in enumerate(spec['takes'], 1):
        used = []
        x = v() if callable(v) else mix([made(*l) if callable(l[0]) else layer(folder, *l[:3], **(l[3] if len(l) > 3 else {}), used=used) for l in v])
        loop = spec.get('loop')
        x = limit(x * (level * 10 ** (spec.get('db', 0) / 20) / loud(x)), 0.72)
        if not loop:  # 按下去就要聽到：開頭的空白和太慢的爬升切掉
            cut = max(0, int(np.argmax(np.abs(x) > np.abs(x).max() * 0.12)) - int(0.004 * SR)); x = x[cut:]; n = min(len(x), int(0.002 * SR)); x[:n] *= np.linspace(0, 1, n)
        if loop: x = loop_wrap(x, loop, spec.get('cross', 0.5))
        encode(x, f'{OUT}{name}_{i}.mp3', kbps, sr); files[f'{name}_{i}'] = sorted(set(used))
    return name, files

def main():
    from recipe import RECIPE, SYNTH
    folder, only = sys.argv[1], sys.argv[2:]
    levels = json.load(open(HERE + '/synth-levels.json')); os.makedirs(OUT, exist_ok=True)
    credit_file = HERE + '/credits.json'; credits = json.load(open(credit_file)) if os.path.exists(credit_file) else {}
    todo = [n for n in RECIPE if not only or n in only]
    with ProcessPoolExecutor(int(os.environ.get('SFX_JOBS', 2))) as pool:
        for name, files in pool.map(make, todo, [folder] * len(todo), [levels[RECIPE[n].get('like', n)] for n in todo]): credits[name] = files
    dropped = set(credits) - set(RECIPE)
    credits = {k: credits[k] for k in RECIPE if k in credits}
    json.dump(credits, open(credit_file, 'w'), ensure_ascii=False, indent=1)
    for p in glob.glob(OUT + '*.mp3'):  # 配方拿掉的變化版一起清掉（只清自己產生過的名字）
        b = os.path.basename(p)[:-4]; n = b.rsplit('_', 1)[0]
        if (n in credits and b not in credits[n]) or (n in dropped): os.remove(p)
    # 對照表
    rows = ['// 銀行、機器、環境的錄音（來源見 public/sfx/CREDITS.md）。排前面的先載。這個檔由 tools/sfx/build.py 產生。', '// 音效名: { files, gain, vary, loop }；loop 填 true 或「一圈幾秒」（檔案頭尾多留的重疊會跳過）。synth：重做的合成音。', 'export const BANK = {']
    for name, spec in RECIPE.items():
        f = ', '.join(f"'{name}_{i + 1}'" for i in range(len(spec['takes'])))
        rows.append(f"  {name}: {{ files: [{f}], gain: {spec.get('gain', 1)}, vary: {spec.get('vary', 0.04)}{', loop: %s' % spec['loop'] if spec.get('loop') else ''}{', synth: true' if name in SYNTH else ''} }},")
    open(ROOT + '/src/audio/samples/bank.js', 'w').write('\n'.join(rows + ['}', '']))
    import credits as C; C.write()
    size = sum(os.path.getsize(f'{OUT}{f}.mp3') for c in credits.values() for f in c); print(f'{len(credits)} 個音效、{sum(map(len, credits.values()))} 個檔，共 {size / 1024:.0f} KB')

if __name__ == '__main__': main()
