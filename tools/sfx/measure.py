#!/usr/bin/env python3
"""量音檔（沒有人耳，只有數字）：python tools/sfx/measure.py 檔案或資料夾... [--json 輸出]
sec 長度、peak 峰值 dBFS、loud K 加權最大 100 ms、t30 從最大聲掉 30 dB 要幾秒、sub <120 Hz／low 120～400／mid 400～2k／high >2k 各佔多少能量、
phone 手機喇叭（450 Hz 以下幾乎放不出來）聽到的響度比原本少幾 dB、crest 峰值比平均高多少。"""
import sys, os, json, subprocess, numpy as np
from scipy import signal
SR = 44100

def load(path):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(b, np.float32).astype(np.float64)

HP = signal.butter(2, 60, 'high', fs=SR, output='sos'); SHELF = signal.butter(1, 1500, 'high', fs=SR, output='sos'); PHONE = signal.butter(4, 450, 'high', fs=SR, output='sos')
def loud(x, w=0.1):
    y = signal.sosfilt(HP, x); y = y + 0.6 * signal.sosfilt(SHELF, y); n = int(SR * w)
    c = np.cumsum(np.r_[0, y ** 2, np.zeros(n)]); return 10 * np.log10(max((c[n:] - c[:-n]).max() / n, 1e-12))

def measure(x):
    if len(x) < 64: return None
    n = 220; k = len(x) // n + 1; e = 10 * np.log10((np.pad(x, (0, k * n - len(x))).reshape(k, n) ** 2).mean(1) + 1e-12); j = int(e.argmax()); q = np.nonzero(e[j:] < e[j] - 30)[0]
    S = np.abs(np.fft.rfft(x, max(len(x), 4096))) ** 2 + 1e-15; f = np.fft.rfftfreq(max(len(x), 4096), 1 / SR); band = lambda a, b: round(float(S[(f >= a) & (f < b)].sum() / S.sum() * 100))
    pk = 20 * np.log10(np.abs(x).max() + 1e-9); L = loud(x)
    return dict(sec=round(len(x) / SR, 2), peak=round(pk, 1), loud=round(L, 1), t30=round((q[0] if len(q) else k - j) * n / SR, 2), sub=band(0, 120), low=band(120, 400), mid=band(400, 2000), high=band(2000, 22050),
                phone=round(loud(signal.sosfilt(PHONE, x)) - L, 1), crest=round(pk - 10 * np.log10((x ** 2).mean() + 1e-12), 1))

if __name__ == '__main__':
    from concurrent.futures import ThreadPoolExecutor
    a = sys.argv[1:]; out = None
    if '--json' in a: i = a.index('--json'); out = a[i + 1]; a = a[:i] + a[i + 2:]
    files = [p for x in a for p in (sorted(os.path.join(x, f) for f in os.listdir(x) if f.endswith('.mp3')) if os.path.isdir(x) else [x])]
    with ThreadPoolExecutor(2) as P: rows = dict(zip((os.path.basename(f)[:-4] for f in files), P.map(lambda f: measure(load(f)), files)))
    if out: json.dump(rows, open(out, 'w'), indent=0)
    else:
        for k, m in rows.items(): print(f'{k:<22}', ' '.join(f'{a} {b}' for a, b in m.items()))
