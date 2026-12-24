"""真機器本來就是電子音的，用合成重做：蜂鳴片、對講機、喇叭音色照真的零件做，不是純正弦波。"""
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100
def t_(d): return np.arange(int(d * SR)) / SR
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def env(n, a=0.001, r=0.008):
    e = np.ones(n); i, j = max(1, int(a * SR)), max(1, int(r * SR)); e[:i] = np.linspace(0, 1, i); e[-j:] *= np.linspace(1, 0, j); return e
def place(parts, dur):
    out = np.zeros(int(dur * SR))
    for at, x in parts:
        i = int(at * SR); x = x[:max(0, len(out) - i)]; out[i:i + len(x)] += x
    return out
def room(x, sec, wet, lo=300, hi=5000, seed=1):
    """塑膠機殼（0.02 秒）或大廳（0.5 秒）的反射"""
    r = np.random.default_rng(seed); n = int(sec * 2 * SR); ir = bp(r.standard_normal(n) * np.exp(-np.arange(n) / SR * 6.9 / sec), lo, hi); ir /= np.sqrt((ir ** 2).sum())
    return np.r_[x, np.zeros(n)] + wet * fftconvolve(np.r_[x, np.zeros(1)], ir)[:len(x) + n]
def piezo(hz, dur, res=None, drift=0.0):
    """壓電蜂鳴片：方波推金屬片，2～4 kHz 有共振，起音有一點頻率爬升和喀聲"""
    t = t_(dur); f = hz * (1 - 0.012 * np.exp(-t * 400)) * (1 + drift * t); ph = np.cumsum(f) / SR
    x = sum(np.sin(2 * np.pi * k * ph) / k for k in (1, 3, 5, 7) if hz * k < 18000)
    res = res or hz * 1.15
    y = 0.45 * x + 1.0 * bp(x, res * 0.85, res * 1.2) + 0.35 * bp(x, 5500, 9000)
    return y * env(len(y), 0.0012, 0.006)
def speaker(x, lo=350, hi=4200, drive=1.6):
    """小喇叭：窄頻＋一點破音"""
    y = bp(x, lo, hi); y /= np.abs(y).max() + 1e-9; return bp(np.tanh(y * drive), lo * 0.8, hi * 1.3)
def ring(hz, dur, partials, gain=1):
    t = t_(dur); return gain * sum(a * np.sin(2 * np.pi * hz * m * t + i) * np.exp(-t * d) for i, (m, a, d) in enumerate(partials)) * env(len(t), 0.001, 0.02)
CHIME = [(1, 1, 3.2), (2.76, 0.42, 6), (5.4, 0.2, 13), (8.93, 0.08, 26)]  # 鋁片門鈴的泛音
def dingdong(hi=659.3, lo=523.3, hall=0.55, wet=0.5, top=6000):
    a = place([(0, ring(hi, 1.0, CHIME, 0.9)), (0.45, ring(lo, 1.2, CHIME))], 1.7)
    a[:int(.004 * SR)] += np.random.default_rng(3).standard_normal(int(.004 * SR)) * 0.25  # 敲槌
    return room(speaker(a, 260, top, 1.2), hall, wet)[:int(1.9 * SR)] * env(int(1.9 * SR), 0.001, 0.35)
def beeps(spec, dur, wet=0.35):
    return room(place([(at, piezo(hz, d)) for at, hz, d in spec], dur), 0.03, wet)[:int((dur + 0.04) * SR)]
def dtmf(keys='1108'):
    L = {'1': (697, 1209), '0': (941, 1336), '8': (852, 1336), '6': (770, 1477), '5': (770, 1336)}
    r = np.random.default_rng(5); parts = []
    for i, k in enumerate(keys):
        t = t_(0.11); a, b = L[k]; x = (np.sin(2 * np.pi * a * t) + 1.1 * np.sin(2 * np.pi * b * t)) * env(len(t), 0.003, 0.01)
        at = 0.0 + i * 0.2 + r.uniform(0, 0.03); parts += [(at, x)]
    return room(speaker(place(parts, 0.2 * len(keys) + 0.1), 400, 3400, 1.8), 0.03, 0.25)
def notify():
    """手機訊息：自己編的兩個音，玻璃片音色，手機小喇叭"""
    P = [(1, 1, 16), (2.01, 0.3, 24), (4.1, 0.22, 45), (6.8, 0.1, 80)]
    return room(speaker(place([(0, ring(1318.5, 0.3, P)), (0.09, ring(1975.5, 0.42, P))], 0.5), 600, 9000, 1.1), 0.04, 0.2)
def alert():
    """手機警報：自己編的節奏（三短一長），兩個不和諧的音一起叫，喇叭破音。不是任何真實系統的音檔"""
    parts = []
    for at, d in ((0, 0.4), (0.55, 0.4), (1.1, 0.4), (1.65, 1.25)):
        t = t_(d); x = sum(np.sign(np.sin(2 * np.pi * f * t)) * 0.5 + np.sin(2 * np.pi * f * t) for f in (905, 1012)) * (0.75 + 0.25 * np.sign(np.sin(2 * np.pi * 21 * t))); parts.append((at, x * env(len(t), 0.003, 0.012)))
    return room(speaker(place(parts, 2.95), 500, 6500, 2.6), 0.05, 0.25)[:int(3 * SR)]
def elise(dur, tempo=0.215):
    """《給愛麗絲》開頭（貝多芬，公有領域），車頂號角喇叭的電子音樂盒音色"""
    N = [(0, 76), (1, 75), (2, 76), (3, 75), (4, 76), (5, 71), (6, 74), (7, 72), (8, 69), (11, 60), (12, 64), (13, 69), (14, 71), (17, 64), (18, 68), (19, 71), (20, 72)]
    B = [(8, 45), (9, 52), (10, 57), (14, 40), (15, 52), (16, 56), (20, 45), (21, 52), (22, 57)]
    P = [(1, 1, 5), (2, 0.5, 6), (3, 0.35, 8), (4.0, 0.2, 12), (6, 0.1, 18)]; f = lambda m: 440 * 2 ** ((m - 69) / 12)
    parts = [(0.02 + s * tempo, ring(f(m), 0.75, P)) for s, m in N] + [(0.02 + s * tempo, ring(f(m), 0.6, P, 0.4)) for s, m in B]
    return room(speaker(place(parts, dur), 420, 3600, 2.4), 0.35, 0.35, 400, 3000)[:int(dur * SR)]
def mains(dur):
    """變壓器的 60 Hz 哼聲"""
    t = t_(dur); return sum(a * np.sin(2 * np.pi * f * t + f) for f, a in ((60, 0.5), (120, 1), (180, 0.3), (240, 0.45), (360, 0.2)))
def motor(dur):
    t = t_(dur); return sum(np.sin(2 * np.pi * 115 * k * t + k) / k for k in (1, 2, 3, 4)) * (1 + 0.1 * np.sin(2 * np.pi * 25 * t))
def buzzer(spec):
    """工業用電磁蜂鳴器：120 Hz 鐵片打在外殼上"""
    parts = []
    for at, d in spec:
        t = t_(d); s = np.sign(np.sin(2 * np.pi * 120 * t)) + 0.6 * np.sign(np.sin(2 * np.pi * 240 * t + 0.7)); x = bp(s, 300, 700) + 1.4 * bp(s, 1200, 2600) + 0.5 * bp(s, 3000, 6000); parts.append((at, np.tanh(x * 1.5) * env(len(t), 0.004, 0.012)))
    return room(place(parts, max(a + d for a, d in spec) + 0.02), 0.08, 0.35)
