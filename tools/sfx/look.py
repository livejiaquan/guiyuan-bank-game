#!/usr/bin/env python3
"""量錄下來的遊戲聲音：python tools/sfx/look.py 資料夾|檔案... [--png 圖]
peak 峰值、clip 碰到上限的取樣數、loud 最大 100 ms、t30 掉 30 dB 要多久、lr 左減右 dB；再列每 100 ms 的響度，看尾巴和連開有沒有糊成一片。"""
import sys, os, subprocess, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from measure import loud, SR
def st(p):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(b, np.float32).reshape(-1, 2).astype(np.float64)
db = lambda v: 10 * np.log10(np.maximum(v, 1e-12))
def main():
    a = sys.argv[1:]; png = None
    if '--png' in a: i = a.index('--png'); png = a[i + 1]; a = a[:i] + a[i + 2:]
    fs = [p for x in a for p in (sorted(os.path.join(x, f) for f in os.listdir(x) if f.endswith('.wav')) if os.path.isdir(x) else [x])]
    for f in fs:
        y = st(f); m = y.mean(1); e = db((y ** 2).mean(0)); n = SR // 10; k = len(m) // n; lv = db((m[:k * n].reshape(k, n) ** 2).mean(1)); w = SR // 100; q = len(m) // w; fine = db((m[:q * w].reshape(q, w) ** 2).mean(1)); j = int(fine.argmax()); u = np.nonzero(fine[j:] < fine[j] - 30)[0]
        print(f'{os.path.basename(f)[:-4]:<10} peak {20*np.log10(np.abs(y).max()+1e-9):.1f} clip {(np.abs(y) > .999).sum()} loud {loud(m):.1f} t30 {(u[0] if len(u) else q - j) / 100:.2f} lr {e[0]-e[1]:+.1f}  |', ' '.join(f'{v:.0f}' for v in lv[:44]))
    if png:
        import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
        fig, ax = plt.subplots(len(fs), 2, figsize=(16, 1.9 * len(fs)), squeeze=False, gridspec_kw=dict(width_ratios=[1, 1.3]))
        for (p, s), f in zip(ax, fs):
            m = st(f).mean(1); p.plot(np.arange(len(m)) / SR, m, lw=.4); p.set_ylim(-1, 1); p.set_title('/'.join(f.split('/')[-2:]), fontsize=8); s.specgram(m + 1e-9, NFFT=1024, Fs=SR, noverlap=768, vmin=-130, vmax=-35); s.set_yscale('symlog', linthresh=1000); s.set_ylim(60, 16000)
        plt.tight_layout(); plt.savefig(png, dpi=65)
if __name__ == '__main__': main()
